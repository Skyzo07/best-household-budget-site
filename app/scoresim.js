// Hearth & Home Budget — score simulator (v45): "what if" for the
// money score. Five concrete moves, each priced LIVE by running the
// score's own moneyScore() on a copy of the household state with
// that move applied — never an invented point value. Tick a move
// and the projection below is the score that copy earns, factor by
// factor; tick them all and it is the combined score. The live
// score at the top of the page never moves while you tick boxes —
// only the projection moves. An Apply button writes the real change
// where the app already supports it (cancel, downgrade, top-up,
// booked debt extra, paid challenge weeks) and the live score
// follows at once — except the debt extra, which books the payment
// in the December plan and moves the score when the money is
// actually paid, because the score reads the balances, not the
// plan. Lazy-loaded with the Money score page, so it never touches
// the first load.
import { addDaysISO, money, monthEndISO, monthLabel, networthSummary, subTotals, subVerdict, subscriptionStore, todayISO } from './data.js';
import { moneyScore } from './score.js';
import { challengeSaved, weekAmount } from './savings.js';
import { debtfreeStore, simulatorResults } from './debtfree.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const cloneState = (state) => JSON.parse(JSON.stringify(state));

// Which moves are on the table right now, read live off state.
// A move whose work is already done (subscriptions already
// cancelled, fund already full, challenge already finished, extra
// already booked) is not offered — the list is the work that is
// still open, so the simulator can never offer a move twice.
export function simActions(state) {
  const ref = monthEndISO(state.currentMonth);
  const subs = subscriptionStore(state);
  const t = subTotals(state, state.currentMonth);
  const live = moneyScore(state);
  const out = [];

  const cancelSubs = subs.filter((s) => s.status === 'active' && subVerdict(s, ref).kind === 'cancel');
  if (cancelSubs.length) {
    const names = cancelSubs.map((s) => s.name + ' (' + money(s.monthly) + ' a month, last opened ' + s.lastUsed + ')').join('; ');
    out.push({
      id: 'cancel-unused', applyKind: 'cancel-unused',
      title: 'Cancel the ' + cancelSubs.length + ' unused subscription' + (cancelSubs.length === 1 ? '' : 's'),
      detail: names + '. Cancelling them saves ' + money(t.cancelSaving) + ' a year — and it fixes the broken “unused subscriptions” house rule, which is the part the score prices.',
      costLine: 'Saves ' + money(t.cancelSaving) + ' a year',
      applyLabel: 'Cancel ' + (cancelSubs.length === 1 ? 'it' : 'them') + ' now',
      subs: cancelSubs.map((s) => ({ id: s.id, name: s.name })),
      simulate(clone) {
        for (const s of cancelSubs) {
          const c = (clone.subscriptions || []).find((x) => x.id === s.id);
          if (c) { c.status = 'cancelled'; c.cancelledOn = monthEndISO(clone.currentMonth); }
        }
      },
    });
  }

  const downSubs = subs.filter((s) => s.status === 'active' && !s.downgraded && subVerdict(s, ref).kind === 'downgrade');
  if (downSubs.length) {
    const names = downSubs.map((s) => s.name + ' (' + money(s.monthly) + ' a month, last opened ' + s.lastUsed + ')').join('; ');
    out.push({
      id: 'downgrade', applyKind: 'downgrade',
      title: 'Downgrade the ' + downSubs.length + ' barely-used subscription' + (downSubs.length === 1 ? '' : 's'),
      detail: names + '. A cheaper tier keeps the bits that are used and saves ' + money(t.downgradeSaving) + ' a year. Honest warning: the score does not price the subscription bill itself, so this move is worth +0.0 points — the saving is real money, it just is not score points.',
      costLine: 'Saves ' + money(t.downgradeSaving) + ' a year · +0.0 points',
      applyLabel: 'Downgrade ' + (downSubs.length === 1 ? 'it' : 'them') + ' now',
      subs: downSubs.map((s) => ({ id: s.id, name: s.name })),
      simulate(clone) {
        for (const s of downSubs) {
          const c = (clone.subscriptions || []).find((x) => x.id === s.id);
          if (c) c.downgraded = true;
        }
      },
    });
  }

  const emergency = (state.goals || []).find((g) => g.id === 'goal-emergency');
  if (emergency && emergency.saved < emergency.target) {
    const toGo = round2(emergency.target - emergency.saved);
    const pct = Math.round((emergency.saved / emergency.target) * 100);
    const unassigned = networthSummary(state).unassigned;
    const coverNow = round1(live.coverMonths);
    const coverFull = round1(emergency.target / (live.avgExpense3 || 1));
    out.push({
      id: 'emergency-topup', applyKind: 'emergency',
      title: 'Top up the emergency fund to 100%',
      detail: money(emergency.saved) + ' saved toward a ' + money(emergency.target) + ' target — ' + money(toGo) + ' to go (' + pct + '% now), due ' + (emergency.date || 'no date set') + '. The fund covers about ' + coverNow + ' months of spending today; at 100% it covers about ' + coverFull + ' months — three months is the full 15 points.',
      costLine: money(toGo) + ' to go · from unassigned cash (' + money(unassigned) + ' sitting unassigned)',
      applyLabel: 'Move ' + money(toGo) + ' into the fund now',
      canApply: unassigned >= toGo,
      applyBlockedNote: 'Only ' + money(Math.max(0, unassigned)) + ' of unassigned cash is sitting free — less than the ' + money(toGo) + ' this needs. Save more this month and the top-up opens up; until then this stays a simulation.',
      toGo,
      simulate(clone) {
        const g = (clone.goals || []).find((x) => x.id === 'goal-emergency');
        if (g) g.saved = g.target;
      },
    });
  }

  const debts = (state.debts || []).slice().sort((a, b) => (b.apr || 0) - (a.apr || 0));
  const heaviest = debts[0] || null;
  const booked = Number((state.debtfree && state.debtfree.oneOff) || debtfreeStore(state).oneOff || 0);
  if (heaviest && booked < 500) {
    const sim500 = simulatorResults(state, 500);
    const sim0 = simulatorResults(state, 0);
    out.push({
      id: 'debt-500', applyKind: 'debt-500',
      title: 'Pay a $500 one-off extra on the highest-APR debt',
      detail: '“' + heaviest.name + '” at ' + heaviest.apr + '% APR, ' + money(heaviest.balance) + ' owed. The debt-free simulator prices the same $500 at ' + sim500.ava.months + ' months and ' + money(sim500.ava.interest) + ' of interest, debt-free ' + monthLabel(sim500.ava.payoffKey) + ' — against ' + sim0.ava.months + ' months and ' + money(sim0.ava.interest) + ' with no extra. The score prices it as $500 less owed; the Apply books it in the December plan, and the live score moves when the $500 is actually paid.',
      costLine: '$500.00 once, in December 2026 · saves ' + money(round2(sim0.ava.interest - sim500.ava.interest)) + ' of interest',
      applyLabel: 'Book the $500 extra now',
      simulate(clone) {
        const ds = (clone.debts || []).slice().sort((a, b) => (b.apr || 0) - (a.apr || 0));
        if (ds[0]) ds[0].balance = Math.max(0, round2((Number(ds[0].balance) || 0) - 500));
      },
    });
  }

  const ch = challengeSaved(state);
  const remaining = 52 - ch.weeksDone;
  if (remaining > 0) {
    const mode = ch.mode || 'grow';
    const paid = new Set((state.challenges && state.challenges.fiftyTwo && state.challenges.fiftyTwo.paid) || []);
    let cost = 0;
    for (let w = 1; w <= 52; w++) if (!paid.has(w)) cost += weekAmount(mode, w);
    cost = round2(cost);
    // Same finish date the audit quotes: one deposit a week from
    // now, so the same addDaysISO the audit uses — the two pages
    // can never disagree about it.
    const finish = addDaysISO(todayISO(), remaining * 7);
    out.push({
      id: 'finish-challenge', applyKind: 'challenge',
      title: 'Finish the 52-week challenge',
      detail: ch.weeksDone + ' of 52 weeks paid, ' + money(ch.saved) + ' saved — ' + remaining + ' weeks and ' + money(cost) + ' still to go. One deposit a week from now pays week 52 on ' + finish + '. Paying every week takes the momentum factor past its 10-point cap (52 weeks paid against ' + live.weeksElapsed + ' elapsed), and the projection below shows exactly what the score’s own maths does with that.',
      costLine: money(cost) + ' across ' + remaining + ' weeks',
      applyLabel: 'Pay all ' + remaining + ' weeks now — ' + money(cost),
      weeksLeft: remaining,
      cost,
      simulate(clone) {
        if (!clone.challenges) clone.challenges = {};
        if (!clone.challenges.fiftyTwo) clone.challenges.fiftyTwo = { mode: ch.mode || 'grow', paid: [] };
        clone.challenges.fiftyTwo.paid = [];
        for (let w = 1; w <= 52; w++) clone.challenges.fiftyTwo.paid.push(w);
      },
    });
  }

  return out;
}

// The projected score with a set of moves applied — the real
// moneyScore() run on a copy of state, never a hand-added delta.
export function simProjection(state, ids) {
  const clone = cloneState(state);
  const acts = simActions(state);
  for (const id of ids || []) {
    const a = acts.find((x) => x.id === id);
    if (a) a.simulate(clone);
  }
  return moneyScore(clone);
}

// What one move alone is worth, priced the same way.
export function simSoloProjection(state, id) {
  return simProjection(state, [id]);
}

// ---- Best value: points per $100 of cash (v76) ----
// The ranking re-uses the SAME priced deltas simSoloProjection
// already computed — never a second, hand-typed figure. Cash cost
// is what the move takes out of the household's pocket: a one-off
// outlay for the top-up, the debt extra and the challenge; a
// yearly saving (negative cost) for cancelling or downgrading,
// because those moves pay the household instead of costing it.
// Points per $100 is delta / cost * 100, only for moves that cost
// cash and gain points. A move that gains points while costing
// nothing (or saving money) is labelled "free points" — dividing
// by zero would print Infinity, so it is never computed. A move
// that gains 0 points has no points-per-$100 at all and ranks
// last, however much cash it saves.
export function simValueRows(state) {
  const live = moneyScore(state);
  const t = subTotals(state, state.currentMonth);
  const acts = simActions(state);
  const rows = acts.map((a) => {
    const solo = simSoloProjection(state, a.id);
    const delta = round1(solo.total - live.total);
    let cost = 0;
    let costText = '';
    if (a.id === 'cancel-unused') { cost = -round2(t.cancelSaving); costText = 'Saves ' + money(t.cancelSaving) + ' a year'; }
    else if (a.id === 'downgrade') { cost = -round2(t.downgradeSaving); costText = 'Saves ' + money(t.downgradeSaving) + ' a year'; }
    else if (a.id === 'emergency-topup') { cost = a.toGo; costText = money(a.toGo) + ' once'; }
    else if (a.id === 'debt-500') { cost = 500; costText = '$500.00 once'; }
    else if (a.id === 'finish-challenge') { cost = a.cost; costText = money(a.cost) + ' across ' + a.weeksLeft + ' weeks'; }
    const pp100 = (cost > 0 && delta > 0) ? round2((delta / cost) * 100) : null;
    const kind = (delta > 0 && cost <= 0) ? 'free' : (delta <= 0 ? 'zero' : 'paid');
    return { id: a.id, title: a.title, delta, cost, costText, pp100, kind, soloRounded: solo.rounded };
  });
  // Best value first: free points, then highest points per $100,
  // then the moves that buy no points at all.
  const rankOf = (r) => (r.kind === 'free' ? 0 : (r.kind === 'paid' ? 1 : 2));
  rows.sort((x, y) => rankOf(x) - rankOf(y) || (y.pp100 || 0) - (x.pp100 || 0) || y.delta - x.delta);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}

// Which moves are ticked in the simulator. Module state only —
// ticking a box is a "what if", not a change to the household, so
// it is never saved.
const simOn = new Set();
export function simSelected() { return Array.from(simOn); }
export function simToggle(id) {
  if (simOn.has(id)) simOn.delete(id);
  else simOn.add(id);
}
export function simDrop(id) { simOn.delete(id); }
export function simClearGone(state) {
  const live = new Set(simActions(state).map((a) => a.id));
  for (const id of Array.from(simOn)) if (!live.has(id)) simOn.delete(id);
}

function factorRow(f, proj) {
  const p = proj.factors.find((x) => x.id === f.id);
  const delta = round1(p.points - f.points);
  const deltaTxt = delta > 0 ? '+' + delta : (delta < 0 ? String(delta) : '0.0');
  const overCap = p.points > p.max;
  return '<tr><td><b>' + esc(f.label) + '</b></td>'
    + '<td class="amount">' + round1(f.points) + ' / ' + f.max + '</td>'
    + '<td class="amount"><b>' + round1(p.points) + ' / ' + p.max + '</b>' + (overCap ? ' <span class="pill warn">over the cap</span>' : '') + '</td>'
    + '<td class="amount">' + (delta > 0 ? '<span class="pos">' + deltaTxt + '</span>' : deltaTxt) + '</td></tr>';
}

export function simulatorHTML(state) {
  simClearGone(state);
  const live = moneyScore(state);
  const acts = simActions(state);
  const selected = simSelected();
  const proj = simProjection(state, selected);
  const totalDelta = round1(proj.total - live.total);
  const anyOn = selected.length > 0;

  const rows = acts.map((a) => {
    const solo = simSoloProjection(state, a.id);
    const soloDelta = round1(solo.total - live.total);
    const on = simOn.has(a.id);
    const soloTxt = soloDelta > 0 ? '+' + soloDelta + ' points alone · score ' + solo.rounded : (soloDelta < 0 ? soloDelta + ' points alone · score ' + solo.rounded : '±0.0 points alone · score stays ' + solo.rounded);
    return '<div class="card sim-row" id="sim-' + a.id + '">'
      + '<div class="bar-top"><span><b>' + esc(a.title) + '</b></span><span class="num">' + esc(a.costLine) + '</span></div>'
      + '<p class="muted small" style="margin:8px 0">' + esc(a.detail) + '</p>'
      + '<p style="margin:0 0 8px"><b>Alone: ' + esc(soloTxt) + '.</b></p>'
      + '<p class="chip-row" style="margin:0"><button type="button" class="btn small' + (on ? ' primary' : '') + '" data-sim-toggle="' + a.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? 'Simulating ✓ — untick to drop it' : 'Simulate this move') + '</button> '
      + (a.canApply === false
        ? '<span class="muted small">' + esc(a.applyBlockedNote || 'No write path for this one yet — simulation only.') + '</span>'
        : '<button type="button" class="btn small" data-sim-apply="' + a.id + '">' + esc(a.applyLabel) + '</button>')
      + '</p></div>';
  }).join('');

  const overCapNote = proj.factors.some((f) => f.points > f.max)
    ? '<p class="muted small">Momentum is over its 10-point cap in this projection: the score counts weeks paid (' + proj.challenge.weeksDone + ') against weeks elapsed this year (' + proj.weeksElapsed + '), and paying all 52 weeks overshoots it. That is the score’s own maths, not a rounding error — the factor itself never pays more than the weeks that have happened, but the score does not clamp it.</p>'
    : '';
  const valueRows = simValueRows(state);
  const downSaving = subTotals(state, state.currentMonth).downgradeSaving;
  // Caveat figures, read live off state (not off the action list,
  // so they stay true even after a move is applied and drops out).
  const chNow = challengeSaved(state);
  let challengeCost = 0;
  {
    const paidSet = new Set((state.challenges && state.challenges.fiftyTwo && state.challenges.fiftyTwo.paid) || []);
    for (let w = 1; w <= 52; w++) if (!paidSet.has(w)) challengeCost += weekAmount(chNow.mode || 'grow', w);
    challengeCost = round2(challengeCost);
  }
  const interestSaved500 = round2(simulatorResults(state, 0).ava.interest - simulatorResults(state, 500).ava.interest);
  const valueSection = valueRows.length
    ? '<h3 style="margin:20px 0 8px">Best value — points per $100 of cash</h3>'
      + '<p class="muted" style="margin:0 0 8px">The same five moves, ranked by what each score point costs — cheapest points first. Points gained and cash cost both come from the live pricing above, so the ranking moves when the household changes: apply a move and it drops out of the list, and the rest re-price.</p>'
      + '<div class="table-scroll"><table id="sim-value-rank"><thead><tr><th>Rank</th><th>Move</th><th class="amount">Points gained</th><th class="amount">Cash it costs</th><th class="amount">Points per $100</th></tr></thead><tbody>'
      + valueRows.map((r) => '<tr data-value-id="' + r.id + '"><td><b>#' + r.rank + '</b>' + (r.rank === 1 ? ' — best value' : '') + '</td>'
        + '<td>' + esc(r.title) + '</td>'
        + '<td class="amount"><b>' + (r.delta > 0 ? '+' + r.delta : '±0.0') + '</b> (score ' + r.soloRounded + ')</td>'
        + '<td class="amount">' + esc(r.costText) + '</td>'
        + '<td class="amount">' + (r.kind === 'free' ? '<b>free points</b> — it saves cash and still gains ' + r.delta + ' points' : (r.kind === 'zero' ? '— no points to price' : '<b>' + r.pp100.toFixed(2) + '</b>')) + '</td></tr>').join('')
      + '</tbody></table></div>'
      + '<p class="muted small">Downgrading ranks last on points because it buys 0 of them — but it still saves ' + money(downSaving) + ' a year in real cash, so last on this table does not mean worthless. Cancelling is the only move that is free points: it saves ' + money(subTotals(state, state.currentMonth).cancelSaving) + ' a year and gains points on top. Note the time basis is not like-for-like — the two subscription moves save money every year, while the other three are one-off cash — so treat the ranking as a guide to the cheapest points, not as a price list.</p>'
      + '<p class="muted small"><b>What this ranking cannot prove:</b> points are the score’s own maths, not money — the cheapest points are not necessarily the best use of cash. Finishing the challenge puts ' + money(challengeCost) + ' into savings, money the household cannot spend that month, while the $500 debt extra cuts ' + money(interestSaved500) + ' of interest instead. Spend on the household’s real needs first; use the ranking only to see which move buys score points cheapest.</p>'
    : '';
  const downgradeNote = selected.includes('downgrade') || acts.some((a) => a.id === 'downgrade')
    ? '<p class="muted small">Downgrading moves no score factor at all: the score prices the rules (an unused subscription breaks one), the balances and the challenge — not the subscription bill itself. The ' + money(downSaving) + ' a year it saves is real money; it just is not score points.</p>'
    : '';

  return '<div class="card" id="score-simulator" style="margin-top:16px"><h2>Score simulator — try the moves before making them</h2>'
    + '<p class="muted" style="margin-top:0">Five concrete moves, each priced live by the score’s own six factors — tick one and the projection below is the score a household that had already made that move would earn. The live score above (' + live.rounded + ' / 100) never moves while you tick boxes; only the projection moves. An Apply writes the real change and the live score follows at once — except the debt extra, which books the payment in the December plan and moves the score when the $500 is actually paid.</p>'
    + (acts.length ? '<div class="goal-grid">' + rows + '</div>' : '<p class="empty">Every move on this list is already done — the household has cancelled the unused subscriptions, downgraded the barely-used ones, filled the emergency fund, booked the debt extra and finished the challenge. Holding the run is the work now.</p>')
    + valueSection
    + '<h3 style="margin:20px 0 8px">Projected score' + (anyOn ? ' — ' + selected.length + ' move' + (selected.length === 1 ? '' : 's') + ' ticked' : ' — nothing ticked yet') + '</h3>'
    + '<p style="margin:0 0 8px">Live <b>' + live.rounded + ' / 100 · ' + esc(live.grade.word) + '</b>' + (anyOn ? ' → projected <b>' + proj.rounded + ' / 100 · ' + esc(proj.grade.word) + '</b> (' + (totalDelta > 0 ? '+' + totalDelta : String(totalDelta)) + ' points)' : ' — tick a move above to see the projection.') + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Factor</th><th class="amount">Now</th><th class="amount">Projected</th><th class="amount">Change</th></tr></thead><tbody>'
    + live.factors.map((f) => factorRow(f, proj)).join('')
    + '<tr><td><b>Total</b></td><td class="amount"><b>' + live.rounded + ' / 100</b></td><td class="amount"><b>' + proj.rounded + ' / 100</b></td><td class="amount"><b>' + (totalDelta > 0 ? '<span class="pos">+' + totalDelta + '</span>' : String(totalDelta)) + '</b></td></tr>'
    + '</tbody></table></div>'
    + overCapNote + downgradeNote
    + '<p class="muted small">How the projection is worked out: each ticked move is applied to a copy of the household’s own records — subscriptions cancelled or downgraded, the fund filled, $500 off the highest-APR debt, every challenge week paid — and moneyScore() is run on that copy. No point value is typed in by hand anywhere on this page.</p></div>';
}
