// Hearth & Home Budget — goal progress timeline (v46): where each
// savings goal's money actually came from, month by month in 2026.
// Every row is a contribution with a dated record in the
// household's own data — nothing here is invented, and the page
// says so plainly where the record runs out:
//
//   * Banked unspent allowance (v15): one record per person per
//     month, into the emergency fund — Maya $60 in Sep 2026, then
//     Maya $85, Daniel $40, Sofia $15 and Liam $10 in Oct 2026.
//   * Payday auto-save (v19): the standing rules that move money
//     into a goal on the 1st — $100 a month into the emergency
//     fund, $50 a month into the car deposit, 11 runs each in 2026.
//     Only the last run's date is recorded, so the 11 runs are one
//     dated line, not eleven dated lines — the page says that.
//   * Round-ups swept (v19): the one sweep into the holiday fund,
//     $4.60 on 30 Sep 2026.
//   * From v46 on, every +$100 press, $100 top-up from unassigned
//     cash and round-up-pot move is dated and appended here, so the
//     timeline grows with a real record instead of guessing.
//
// What is NOT here: monthly goal balances. No monthly balance is
// recorded anywhere in state, so the timeline plots the dated
// contributions it has and then shows, per goal, how much of the
// goal's saved total arrived with no dated record — the gap between
// the recorded contributions and the balance on the Goals page.
// The totals always agree with the Goals page and the Net worth
// page, because they are the same goal records. Lazy-loaded with
// the Savings goals page, so it never touches the first load.
import { money, monthLabel, todayISO } from './data.js';
import { goalContribHTML } from './goalcontrib.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

// The goal the picker is showing. Module state, like the net-worth
// month picker — a re-render keeps the household where they were.
let selGoalId = '';

export function setSelectedGoal(id) {
  selGoalId = id;
}

// A dated contribution, as the page shows it: date (a full date
// or a month, when only the month is recorded), amount, and where
// it came from.
function derivedEvents(state) {
  const out = [];
  // Banked unspent allowance: 'maya|2026-09' → $60 into the
  // emergency fund. The month is the record — no day is invented.
  const banked = state.banked || {};
  for (const [key, rec] of Object.entries(banked)) {
    if (!rec || typeof rec.amount !== 'number') continue;
    const [person, month] = key.split('|');
    if (!person || !month) continue;
    out.push({
      date: month, sort: month + '-99',
      amount: r2(rec.amount), goalId: rec.goalId || '',
      source: 'Banked unspent allowance — ' + person.charAt(0).toUpperCase() + person.slice(1),
      dated: 'month',
    });
  }
  // Payday auto-save rules that land in a goal. A fixed rule's
  // record is its run count times its amount, dated on its last
  // run — the earlier runs' dates are not recorded, so they are
  // not plotted as separate months.
  for (const rule of state.autosave || []) {
    if (!rule || rule.destKind !== 'goal' || typeof rule.destId !== 'string') continue;
    if (rule.kind === 'fixed') {
      const runs = Number(rule.runs) || 0;
      const amount = r2(runs * (Number(rule.amount) || 0));
      if (runs <= 0 || amount <= 0) continue;
      out.push({
        date: rule.lastRun || '', sort: rule.lastRun || '',
        amount, goalId: rule.destId,
        source: 'Payday auto-save — ' + runs + ' runs × ' + money(Number(rule.amount) || 0),
        dated: 'last-run',
      });
    } else if (rule.kind === 'roundup') {
      const monthly = rule.monthly || {};
      const amount = r2(Object.values(monthly).reduce((a, v) => a + (Number(v) || 0), 0));
      const runs = Number(rule.runs) || 0;
      if (amount <= 0) continue;
      out.push({
        date: rule.lastRun || '', sort: rule.lastRun || '',
        amount, goalId: rule.destId,
        source: 'Round-ups swept — ' + runs + ' run' + (runs === 1 ? '' : 's'),
        dated: 'last-run',
      });
    }
  }
  return out;
}

// Contributions dated from v46 on: the +$100 button, the $100
// top-up from unassigned cash and the round-up-pot move each
// append one line here, dated today. Kept on state so the record
// survives a reload, like the audit history. From v56 each line
// also carries the member picked when it was pressed, so the
// contributions-by-member card can tag it; an older line with no
// member on it counts as household money.
export function recordGoalEvent(state, goalId, amount, source, member) {
  if (!goalId || !(amount > 0)) return;
  if (!Array.isArray(state.goalEvents)) state.goalEvents = [];
  const e = { date: todayISO(), amount: r2(amount), goalId, source: String(source || 'Contribution') };
  if (typeof member === 'string' && member) e.member = member;
  state.goalEvents.push(e);
  state.sample = false;
}

// Every dated contribution for one goal, oldest first: the records
// the household already has, plus anything dated since v46. The
// running balance is the running total of those records only — it
// stops short of the goal's saved total by exactly the amount
// that arrived with no dated record.
export function goalEventsFor(state, goalId) {
  const derived = derivedEvents(state).filter((e) => e.goalId === goalId);
  const added = (Array.isArray(state.goalEvents) ? state.goalEvents : [])
    .filter((e) => e && e.goalId === goalId && typeof e.amount === 'number' && typeof e.date === 'string')
    .map((e) => ({ date: e.date, sort: e.date, amount: r2(e.amount), goalId: e.goalId, source: e.source || 'Contribution', dated: 'day' }));
  const all = derived.concat(added).sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0));
  let running = 0;
  for (const e of all) { running = r2(running + e.amount); e.running = running; }
  return all;
}

// Milestone chips a goal has actually hit, from its live balance:
// 25 / 50 / 75 / 100% of its target, with the dollar amount each
// chip stands for. The same thresholds the goal cards show, so the
// chips here and the chips there can never disagree.
export function goalMilestonesHit(goal) {
  const pct = goal.target > 0 ? (goal.saved / goal.target) * 100 : 0;
  return [25, 50, 75, 100].map((m) => ({
    pct: m, amount: r2(goal.target * m / 100), hit: pct >= m,
  }));
}

export function goalTimelineHTML(state, goalId) {
  const goals = state.goals || [];
  if (!goals.length) return '';
  const sel = goals.find((g) => g.id === (goalId || selGoalId)) || goals[0];
  selGoalId = sel.id;
  const totalSaved = r2(goals.reduce((a, g) => a + (Number(g.saved) || 0), 0));
  const totalRecorded = r2(goals.reduce((a, g) => a + goalEventsFor(state, g.id).reduce((x, e) => x + e.amount, 0), 0));
  const picker = goals.map((g) => '<button type="button" class="btn small" data-goal-tl="' + g.id + '" aria-pressed="' + (g.id === sel.id ? 'true' : 'false') + '"' + (g.id === sel.id ? ' style="background:var(--green-deep);color:#fff;border-color:var(--green-deep)"' : '') + '>' + esc(g.name) + '</button>').join(' ');
  const events = goalEventsFor(state, sel.id);
  const recorded = events.length ? events[events.length - 1].running : 0;
  const unrecorded = r2(Math.max(0, sel.saved - recorded));
  const pct = sel.target > 0 ? (sel.saved / sel.target) * 100 : 0;
  const miles = goalMilestonesHit(sel);
  const mileChips = miles.map((m) => '<span class="mile-chip' + (m.hit ? ' done' : '') + '">' + (m.hit ? '✓ ' : '') + m.pct + '% · ' + money(m.amount) + '</span>').join('');
  const nextMile = miles.find((m) => !m.hit);
  const rows = events.map((e) => {
    const when = e.date.length === 7 ? monthLabel(e.date) : fmtDate(e.date);
    const whenNote = e.dated === 'month' ? 'month recorded' : e.dated === 'last-run' ? 'last run dated' : '';
    return '<tr><td>' + esc(when) + (whenNote ? ' <span class="muted small">(' + whenNote + ')</span>' : '') + '</td><td>' + esc(e.source) + '</td><td class="amount"><span class="pos">+' + money(e.amount) + '</span></td><td class="amount">' + money(e.running) + '</td></tr>';
  }).join('');
  return '<div class="card" id="goal-timeline" style="margin-top:16px"><h2>Goal progress timeline — 2026</h2>'
    + '<p class="muted small" style="margin-top:0">Every dated contribution to each goal, in the order it landed. This is a record of contributions, not a monthly balance series: no monthly goal balance is recorded anywhere in the household’s data, so a month with no dated contribution shows nothing here — and the gap at the bottom is the money that arrived with no dated record.</p>'
    + '<p style="margin:0 0 10px"><b>Pick a goal:</b></p><p style="margin:0 0 12px">' + picker + '</p>'
    + '<p style="font-size:1.05rem;margin:0 0 4px"><b>' + esc(sel.name) + '</b> — <b>' + money(sel.saved) + '</b> of ' + money(sel.target) + ' (' + Math.round(pct) + '%)' + (sel.date ? ' · by ' + fmtDate(sel.date) : '') + '</p>'
    + '<p class="mile-chips" style="margin:0 0 12px">' + mileChips + '</p>'
    + (nextMile
      ? '<p class="goal-mile" style="margin:0 0 12px">Next milestone: <b>' + nextMile.pct + '% (' + money(nextMile.amount) + ')</b> — ' + money(r2(nextMile.amount - sel.saved)) + ' to go.</p>'
      : '<p class="goal-mile" style="margin:0 0 12px">All milestones reached — 100% saved.</p>')
    + (events.length
      ? '<div class="table-scroll"><table><thead><tr><th>When</th><th>Contribution</th><th class="amount">Amount</th><th class="amount">Running total</th></tr></thead><tbody>' + rows + '</tbody>'
        + '<tfoot><tr><td colspan="2"><b>Recorded contributions</b></td><td class="amount"><b>' + money(recorded) + '</b></td><td class="amount"><b>' + money(recorded) + '</b></td></tr>'
        + '<tr><td colspan="2">Goal balance (Goals page)</td><td class="amount">' + money(sel.saved) + '</td><td class="amount">' + money(sel.saved) + '</td></tr>'
        + '<tr><td colspan="2">No dated record</td><td class="amount">' + money(unrecorded) + '</td><td class="amount">' + money(unrecorded) + '</td></tr></tfoot></table></div>'
      : '<p class="empty">No dated contribution is recorded for this goal yet — its ' + money(sel.saved) + ' arrived with no dated record. Press + $100 on its card and the contribution is dated from today.</p>')
    + '<p class="muted small">Why the running total stops short: ' + money(unrecorded) + ' of this goal’s ' + money(sel.saved) + ' was saved before these records began, or by a + $100 / top-up press made before v46 started dating contributions — the money is real and it is in the goal balance, it just has no date to plot. Auto-save runs are one line per rule, dated on the last run (' + (events.some((e) => e.dated === 'last-run') ? 'see “last run dated” above' : 'none for this goal') + '); the earlier runs happened, their dates were simply never recorded.</p>'
    + '<p class="muted small">All three goals together: <b>' + money(totalRecorded) + '</b> of dated contributions toward <b>' + money(totalSaved) + '</b> saved — ' + money(r2(totalSaved - totalRecorded)) + ' with no dated record. The ' + money(totalSaved) + ' is the same total the Goals page shows, and the same figure the Net worth page counts inside “owns”.</p></div>'
    // v56: who put the money in — the per-member breakdown of
    // the same dated contributions, in its own lazy module.
    + goalContribHTML(state, sel.id);
}

function fmtDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return String(iso);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
