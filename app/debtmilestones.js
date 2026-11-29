// Hearth & Home Budget — debt payoff milestones (v47): the four
// moments on the way to debt-free — a quarter of the debt gone,
// half, three quarters, and the last payment. Each milestone is
// read off the same month-by-month amortisation the Debt-free
// calendar and the extra-payment simulator use (interest, then
// minimums, then the extra to the target debt), so the milestone
// months, the balances and the interest paid so far can never
// disagree with the calendar below: the 25% milestone is simply
// the first month the calendar's balance column falls to or below
// $7,575.00 (three quarters of the $10,100.00 owed still standing),
// and so on.
//
// Two plans are shown side by side. Avalanche is the plan as it
// stands — highest APR first, with whatever extra payment is
// booked in December 2026 — so pressing Apply on the simulator
// moves these months at once, and Undo puts them back exactly.
// Snowball is the same extra payment under the smallest-balance-
// first order, so the two tables compare like for like; the note
// underneath keeps the no-extra anchors visible too (avalanche
// 40 months / $1,238.76 / March 2030, snowball 41 months /
// $1,316.02 / April 2030).
//
// One rounding note, stated on the page rather than hidden: the
// "interest paid so far" adds up the calendar's own per-month
// interest figures, which are rounded to cents month by month.
// On the final milestone that sum lands $0.02 under the plan
// total ($1,238.74 against $1,238.76), so the 100% row shows the
// plan total instead — the same total the calendar's own total
// row shows. Lazy-loaded through debtfree.js, so it never touches
// the first load.
import { money, monthLabel } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

export const PAYOFF_MILESTONE_PCTS = [25, 50, 75, 100];

// The milestones of one payoff schedule: the first month the
// balance falls to or below what is still owed at that share paid
// off. Interest so far is the running sum of the schedule's own
// per-month interest figures — except on the 100% milestone,
// where the plan total is shown (see the header note: the rounded
// monthly figures drift $0.02 under it by the last payment).
export function payoffMilestones(sched) {
  if (!sched || !sched.rows || !sched.rows.length || sched.months < 0) return [];
  const total = sched.totalOwed;
  let cumInterest = 0;
  let next = 0;
  const out = [];
  const targets = PAYOFF_MILESTONE_PCTS.map((pct) => ({
    pct,
    remaining: r2(total * (1 - pct / 100)),
  }));
  for (let i = 0; i < sched.rows.length && next < targets.length; i++) {
    const row = sched.rows[i];
    cumInterest = r2(cumInterest + row.interest);
    while (next < targets.length && row.balance <= targets[next].remaining + 0.005) {
      const t = targets[next];
      const isFinal = t.pct === 100;
      out.push({
        pct: t.pct,
        key: row.key,
        label: row.label,
        monthNo: i + 1,
        balance: row.balance,
        paidOff: r2(total - row.balance),
        interestSoFar: isFinal ? sched.interest : cumInterest,
      });
      next++;
    }
  }
  return out;
}

function milestoneTableHTML(sched, prefix, title, note) {
  const ms = payoffMilestones(sched);
  if (!ms.length) return '';
  const rows = ms.map((m) => {
    return '<tr data-debt-milestone="' + prefix + '-' + m.pct + '"><td><b>' + m.pct + '% paid off</b></td>'
      + '<td>' + esc(m.label) + ' <span class="muted small">(' + m.monthNo + ' mo in)</span></td>'
      + '<td class="amount">' + money(m.balance) + '</td>'
      + '<td class="amount">' + money(m.paidOff) + '</td>'
      + '<td class="amount">' + money(m.interestSoFar) + '</td></tr>';
  }).join('');
  return '<h3 style="margin:12px 0 4px">' + esc(title) + '</h3>'
    + '<p class="muted small" style="margin:0 0 8px">' + esc(note) + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Milestone</th><th>Month</th><th class="amount">Balance then</th><th class="amount">Paid off by then</th><th class="amount">Interest paid so far</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

export function debtMilestonesHTML(state, simRes, simZero, oneOff) {
  const ava = simRes.ava;
  const snow = simRes.snow;
  if (ava.months < 0 || snow.months < 0) return '';
  const total = ava.totalOwed;
  const extraLine = oneOff > 0
    ? 'With the <b>' + money(oneOff) + '</b> extra booked in ' + esc(monthLabel(simRes.firstKey)) + ' — Apply a different extra on the simulator above and these months move; Undo puts them back exactly.'
    : 'No extra payment booked yet — these are the plan as it stands (minimums plus ' + money(Number(state.payoffExtra) || 0) + ' a month). Apply an extra on the simulator above and these months move; Undo puts them back exactly.';
  return '<div class="card" id="debt-milestones" style="margin-top:16px"><h2>Payoff milestones — the road to debt-free</h2>'
    + '<p style="margin-top:0">' + extraLine + ' Each milestone is the first month the calendar’s balance falls to that share paid off — read off the same schedule as the calendar below, so the months, balances and interest here and there agree to the cent.</p>'
    + milestoneTableHTML(ava, 'ava', 'Avalanche — ' + ava.months + ' months, ' + money(ava.interest) + ' of interest, debt-free ' + esc(monthLabel(ava.payoffKey)),
      'Highest APR first. ' + money(total) + ' owed: 25% paid off means ' + money(r2(total * 0.75)) + ' still standing, 50% means ' + money(r2(total * 0.5)) + ', 75% means ' + money(r2(total * 0.25)) + '.')
    + milestoneTableHTML(snow, 'snow', 'Snowball — ' + snow.months + ' months, ' + money(snow.interest) + ' of interest, debt-free ' + esc(monthLabel(snow.payoffKey)),
      'Smallest balance first, same extra payment. The 25% milestone lands a month later than avalanche — the cheap order pays the balance down faster.')
    + '<p class="muted small">With no extra payment at all, avalanche is ' + simZero.ava.months + ' months / ' + money(simZero.ava.interest) + ' / ' + esc(monthLabel(simZero.ava.payoffKey)) + ' and snowball ' + simZero.snow.months + ' months / ' + money(simZero.snow.interest) + ' / ' + esc(monthLabel(simZero.snow.payoffKey)) + '. The interest-so-far column adds the calendar’s per-month interest figures; on the 100% row it shows the plan total instead — the rounded monthly figures land $0.02 under it by the last payment.</p></div>';
}
