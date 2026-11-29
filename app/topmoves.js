// Hearth & Home Budget — top 3 money moves (v68): the three
// highest-value actions the household can take right now, ranked
// biggest first, on the Dashboard where they are seen first. Every
// figure is the owning page's OWN figure — this module never
// invents one, so the card and the page it links to can never
// disagree:
//   #1 Cancel the unused subscriptions — the monthly audit's open
//     'unused-subs' finding (audit.js), $491.34 a year on the live
//     state. That figure is the finding's own impact: cancelling
//     the 2 unused subscriptions saves $239.76 a year, and the
//     same finding prices downgrading the 3 barely-used ones at
//     $251.58 a year more — the card says both parts plainly
//     rather than letting $491.34 read as the cancels alone.
//   #2 Pay extra on the highest-APR debt — the money meeting's
//     own debt decision (meeting.js decisionDefs, kind 'debt'):
//     raising the monthly extra from $50 to $100 saves $207.25
//     of interest over the life of the plan. The debt-free
//     calendar's one-off simulator offers the same lever as a
//     single payment — $500 in December saves $160.38 of
//     interest and finishes a month sooner — and the card names
//     both, with their own figures, because they are two
//     different levers and only one of them is $207.25.
//   #3 Negotiate the insurance renewals — the negotiate page's
//     own targets (negotiate.js), insurance policies only: car
//     $95 back to last year's $88 ($84 a year) and home $68 back
//     to $62 ($72 a year), $156.00 a year together.
// The three together are worth $854.59 — but only two of them
// pay every year. The $207.25 is interest saved over the life of
// the debt plan, not cash this year, and the card says so in
// plain words next to the total: the yearly cash is $647.34 a
// year, and the debt move banks $207.25 of interest on top.
// Resolving a move takes it off the card at once, because each
// move is only shown while its source is still open: cancel the
// 2 flagged subscriptions and the audit finding closes, so the
// card falls to the remaining two moves ($363.25); raise the debt
// extra to $100 and the meeting decision leaves the agenda; win
// both insurance renewals and there is nothing left to ask for.
// What is already banked is named below the table, with its own
// figure, so the card never reads as if a finished move was
// forgotten. Imported by main.js through the same slot pattern
// as the other Dashboard strips, so it stays out of the first load.
import { money, monthEndISO, monthLabel, negotiateStore, subscriptionStore, subTotals, subVerdict, subYearly } from './data.js';
import { auditFindings } from './audit.js';
import { decisionDefs } from './meeting.js';
import { negotiateTargets } from './negotiate.js';
import { simulatePayoff } from './debt.js';
import { simulatorResults } from './debtfree.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// One row per open move, in the order the task ranks them:
// biggest value first. A move is only present while its source
// is still open — an audit finding closed by a cancel, a meeting
// decision retired by raising the extra, a renewal already won.
export function topMovesData(state) {
  const moves = [];
  const key = state.currentMonth;

  // #1 — the audit's open unused-subscriptions finding. The
  // finding only exists while at least one subscription is
  // flagged cancel, and only while it is still open (not marked
  // done or dismissed), so cancelling the flagged ones — or
  // dismissing the finding — takes this move off the card.
  const audit = auditFindings(state);
  const subFinding = audit.open.find((f) => f.id === 'unused-subs');
  if (subFinding) {
    const t = subTotals(state, key);
    const ref = monthEndISO(key);
    const stale = subscriptionStore(state).filter((s) => s.status === 'active' && subVerdict(s, ref).kind === 'cancel');
    const downs = subscriptionStore(state).filter((s) => s.status === 'active' && !s.downgraded && subVerdict(s, ref).kind === 'downgrade');
    const staleNames = stale.map((s) => esc(s.name) + ' (' + money(s.monthly) + ' a month, last used ' + s.lastUsed + ')').join(', ');
    const downNames = downs.map((s) => esc(s.name)).join(', ');
    moves.push({
      id: 'subs',
      title: 'Cancel the ' + t.cancelCount + ' unused subscription' + (t.cancelCount === 1 ? '' : 's'),
      amount: r2(subFinding.impact),
      unit: 'a year',
      yearly: true,
      detail: staleNames + ' — nothing coming back for ' + money(t.cancelSaving) + ' a year. The same audit finding also prices downgrading the ' + t.downgradeCount + ' barely-used (' + downNames + ') at ' + money(t.downgradeSaving) + ' a year more — ' + money(t.totalSaving) + ' a year together.',
      href: '#/subscriptions',
      linkLabel: 'Subscription audit →',
    });
  }

  // #2 — the meeting's debt decision: raise the monthly extra to
  // $100. The decision only sits on the agenda while the extra is
  // under $100, so raising it retires the decision and this move
  // leaves the card. The figure is the decision's own
  // interestSaving, recomputed here from the same simulatePayoff
  // the meeting uses, so the two can never disagree.
  const debtDef = decisionDefs(state).find((d) => d.kind === 'debt');
  if (debtDef) {
    const extra = Number(state.payoffExtra) || 0;
    const debts = state.debts || [];
    const now = simulatePayoff(debts, extra, 'avalanche', key);
    const raised = simulatePayoff(debts, 100, 'avalanche', key);
    const saving = r2(Math.max(0, now.interest - raised.interest));
    const monthsSooner = Math.max(0, now.months - raised.months);
    const oneOff = simulatorResults(state, 500);
    const oneOffSaves = r2(Math.max(0, oneOff.base.interest - oneOff.ava.interest));
    const oneOffMonths = Math.max(0, oneOff.base.months - oneOff.ava.months);
    const card = debts.slice().sort((a, b) => (Number(b.apr) || 0) - (Number(a.apr) || 0))[0];
    const cardName = card ? card.name : 'the dearest debt';
    const nowLine = now.payoffKey
      ? 'At ' + money(extra) + ' extra a month the plan is ' + now.months + ' months, ' + money(now.interest) + ' of interest, debt-free ' + monthLabel(now.payoffKey) + '; at $100 it is ' + raised.months + ' months, ' + money(raised.interest) + ', debt-free ' + monthLabel(raised.payoffKey) + ' — ' + money(saving) + ' less interest, ' + monthsSooner + ' month' + (monthsSooner === 1 ? '' : 's') + ' sooner.'
      : 'At ' + money(extra) + ' extra a month the minimums never clear these debts — raise the extra and the plan appears.';
    moves.push({
      id: 'debt',
      title: 'Pay extra on ' + cardName + ' — the highest APR',
      amount: saving,
      unit: 'less interest',
      yearly: false,
      detail: nowLine + ' The same calendar offers it as one payment instead: $500 once in ' + monthLabel(oneOff.firstKey) + ' saves ' + money(oneOffSaves) + ' of interest and finishes ' + oneOffMonths + ' month' + (oneOffMonths === 1 ? '' : 's') + ' sooner.',
      href: '#/debtfree',
      linkLabel: 'Debt-free calendar →',
    });
  }

  // #3 — the insurance renewals only, from the negotiate page's
  // own targets: the other negotiable bills (fibre, phones,
  // streaming, gym) are not insurance renewals and are not in
  // this move. A renewal already won prices at $0 and drops out
  // of the move; both won and the move leaves the card.
  const ins = negotiateTargets(state).filter((x) => x.isInsurance && x.saveYr > 0);
  if (ins.length) {
    const total = r2(ins.reduce((a, x) => a + x.saveYr, 0));
    const bits = ins.map((x) => {
      const when = x.days !== null && x.days >= 0
        ? 'renews ' + fmtDate(x.renewal) + ', in ' + x.days + ' day' + (x.days === 1 ? '' : 's')
        : 'renews ' + fmtDate(x.renewal);
      return esc(x.bill.name) + ' ' + money(x.current) + ' → ask ' + money(x.target) + ' (' + when + ') — saves ' + money(x.saveYr) + ' a year';
    }).join('; ');
    moves.push({
      id: 'insurance',
      title: 'Negotiate the insurance renewals',
      amount: total,
      unit: 'a year',
      yearly: true,
      detail: bits + '. Both ask for last year’s price back — the premium rose and nothing about the car or the house changed.',
      href: '#/negotiate',
      linkLabel: 'Negotiate →',
    });
  }

  moves.sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
  moves.forEach((m, i) => { m.rank = i + 1; });
  const total = r2(moves.reduce((a, m) => a + m.amount, 0));
  const yearlyCash = r2(moves.filter((m) => m.yearly).reduce((a, m) => a + m.amount, 0));
  const interest = r2(moves.filter((m) => !m.yearly).reduce((a, m) => a + m.amount, 0));

  // What is already banked, so a finished move reads as done
  // rather than forgotten. Only named when its move is off the
  // card — a move still on the card has nothing banked yet.
  const banked = [];
  const hasSubsMove = moves.some((m) => m.id === 'subs');
  if (!hasSubsMove) {
    const cancelled = subscriptionStore(state).filter((s) => s.status === 'cancelled');
    if (cancelled.length) {
      const stopped = r2(cancelled.reduce((a, s) => a + subYearly(s), 0));
      banked.push(cancelled.map((s) => s.name).join(' + ') + ' cancelled — ' + money(stopped) + ' a year stopped');
    }
    const t = subTotals(state, key);
    if (t.downgradeCount > 0 && t.downgradeSaving > 0) {
      banked.push('downgrading the ' + t.downgradeCount + ' barely-used subscription' + (t.downgradeCount === 1 ? '' : 's') + ' is still open at ' + money(t.downgradeSaving) + ' a year — the audit prices it on the Subscriptions page');
    }
  }
  const hasDebtMove = moves.some((m) => m.id === 'debt');
  if (!hasDebtMove && (Number(state.payoffExtra) || 0) >= 100) {
    banked.push('debt extra raised to ' + money(Number(state.payoffExtra) || 0) + ' a month');
  }
  const hasInsMove = moves.some((m) => m.id === 'insurance');
  if (!hasInsMove) {
    const wins = negotiateStore(state).wins || [];
    const wonIns = wins.filter((w) => w.billId === 'bill-car-ins' || w.billId === 'bill-home-ins');
    if (wonIns.length) {
      const wonYr = r2(wonIns.reduce((a, w) => a + (Number(w.oldAmount) - Number(w.newAmount)) * 12, 0));
      banked.push('insurance renewals negotiated — ' + money(wonYr) + ' a year won');
    }
  }
  return { moves, total, yearlyCash, interest, banked };
}

export function topMovesHTML(state) {
  const d = topMovesData(state);
  if (!d.moves.length) {
    return '<div class="card" id="top-moves-card" style="margin-top:16px"><h2>Top money moves</h2>'
      + '<p class="empty">Nothing on the table — every move is banked. ' + (d.banked.length ? esc(d.banked.join('; ')) + '.' : 'The audit, the meeting and the negotiate page all agree there is nothing left to chase.') + '</p></div>';
  }
  const rows = d.moves.map((m) => {
    return '<tr>'
      + '<td class="amount"><b>#' + m.rank + '</b></td>'
      + '<td style="text-align:left"><b>' + esc(m.title) + '</b><span class="muted small" style="display:block">' + m.detail + '</span></td>'
      + '<td class="amount"><b>' + money(m.amount) + '</b><span class="muted small" style="display:block">' + esc(m.unit) + '</span></td>'
      + '<td><a class="btn small ghost" href="' + m.href + '">' + esc(m.linkLabel) + '</a></td></tr>';
  }).join('');
  const totalNote = d.interest > 0
    ? 'Two of the three pay every year; the <b>' + money(d.interest) + '</b> is interest saved over the life of the debt plan, not cash this year. Yearly cash: <b>' + money(d.yearlyCash) + ' a year</b> — plus ' + money(d.interest) + ' of interest banked over the plan, ' + money(d.total) + ' of value together.'
    : 'Every move here pays every year — ' + money(d.total) + ' a year together.';
  return '<div class="card" id="top-moves-card" style="margin-top:16px"><h2>Top 3 money moves</h2>'
    + '<p class="muted small" style="margin-top:0">The three highest-value actions right now, biggest first — each one is the owning page’s own figure, so the card and the page it links to can never disagree. Do one and it leaves this list at once. ' + totalNote + '</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">On the table</div><div class="kpi-value num">' + money(d.total) + '</div><div class="kpi-sub">' + d.moves.length + ' move' + (d.moves.length === 1 ? '' : 's') + ' open' + (d.interest > 0 ? ' · ' + money(d.yearlyCash) + ' of it yearly cash' : '') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Biggest single move</div><div class="kpi-value num">' + money(d.moves[0].amount) + '</div><div class="kpi-sub">' + esc(d.moves[0].title) + ' · ' + esc(d.moves[0].unit) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Yearly cash</div><div class="kpi-value num">' + money(d.yearlyCash) + '</div><div class="kpi-sub">a year, every year' + (d.interest > 0 ? ' · plus ' + money(d.interest) + ' of interest over the debt plan' : '') + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th class="amount">#</th><th style="text-align:left">Move</th><th class="amount">Worth</th><th></th></tr></thead><tbody>'
    + rows
    + '<tr><td></td><td style="text-align:left"><b>All open moves</b></td><td class="amount"><b>' + money(d.total) + '</b></td><td></td></tr>'
    + '</tbody></table></div>'
    + (d.banked.length ? '<p class="muted small">Already banked: ' + esc(d.banked.join('; ')) + '.</p>' : '')
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/audit">Monthly audit →</a> <a class="btn ghost" href="#/meeting">Money meeting →</a></p></div>';
}
