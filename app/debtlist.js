// Hearth & Home Budget — per-debt breakdown (v55): each debt on
// its own row, with the balance, APR, minimum payment, share of
// what is still owed, its place in the payoff order, and the month
// it clears under the plan as it stands — plus a picker that opens
// one debt's own milestones. Nothing here is typed in: every
// figure is read off the same month-by-month amortisation the
// Debt-free calendar uses (interest, then minimums, then the extra
// to the target debt), from the schedules debtfree.js already
// builds, so the per-debt months, balances and interest can never
// disagree with the calendar — the balances sum to the $10,100.00
// still owed, the per-debt clear months are the calendar's own
// clear months, and the interest on the three debts adds up to the
// plan's interest, give or take the cent the rounded monthly
// figures drift by (the page says so, as the milestones card does).
// The second schedule is the same extra payment under the other
// payoff order, so each debt's row also says when it would clear
// if the household switched orders. Lazy-loaded through
// debtfree.js, so it never touches the first load.
import { money, monthLabel } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;
const r1 = (n) => Math.round(n * 10) / 10;

// The debt the picker shows. Module state only — it never touches
// the saved data. Null means the default: the highest-APR debt,
// the one the avalanche plan (and any one-off extra) hits first.
let pickedDebtId = null;
export function selectedDebtId() { return pickedDebtId; }
export function setSelectedDebtId(id) { pickedDebtId = id || null; }

// One debt's figures, read off one payoff schedule's own rows.
// A row's detail holds that month's interest, principal and
// balance left per debt, so the clear month is the first row whose
// balance is gone, the interest is the sum of that debt's monthly
// interest, and a milestone is the first month its balance falls
// to or below what is still owed at that share paid off — the
// same balance-based reading the milestones card uses for the
// whole plan, so the 100% milestone is the clear month itself.
function perDebtFromSchedule(sched, debt) {
  if (!sched || !sched.rows || !sched.rows.length || sched.months < 0) return null;
  const start = Math.max(0, Number(debt.balance) || 0);
  const min = Math.max(0, Number(debt.minPayment) || 0);
  let cumInterest = 0;
  let clear = null;
  let targetFirst = null;
  let targetLast = null;
  const milestones = [];
  const targets = [25, 50, 75, 100].map((pct) => ({
    pct,
    remaining: pct === 100 ? 0.01 : r2(start * (1 - pct / 100)),
  }));
  let next = 0;
  for (let i = 0; i < sched.rows.length; i++) {
    const row = sched.rows[i];
    const det = row.detail.find((x) => x.name === debt.name);
    if (!det) continue;
    cumInterest = r2(cumInterest + det.interest);
    // The extra lands on the target debt, so a month where this
    // debt pays more principal than its minimum is a month it is
    // the target — the first and last of those bound its turn.
    if (det.principal > min + 0.005) {
      if (targetFirst === null) targetFirst = i + 1;
      targetLast = i + 1;
    }
    while (next < targets.length && det.balance <= targets[next].remaining + 0.005) {
      const t = targets[next];
      milestones.push({
        pct: t.pct,
        monthNo: i + 1,
        key: row.key,
        label: row.label,
        balance: det.balance,
        interestSoFar: cumInterest,
      });
      next++;
    }
    if (clear === null && det.balance <= 0.01) {
      clear = { monthNo: i + 1, key: row.key, label: row.label, interest: cumInterest };
    }
  }
  return {
    clear,
    interest: r2(cumInterest),
    milestones,
    targetFirst,
    targetLast,
  };
}

// The per-debt table's rows, from the current plan's schedule and
// the other order's schedule at the same extra payment. The
// current plan is whichever order the household has picked, so
// the "clears" column always matches the calendar above it; the
// other order's column is the comparison. Shares are one-decimal
// percentages of the total still owed.
export function debtListData(state, sched, otherSched) {
  const debts = (state.debts || []).filter((d) => Number(d.balance) > 0);
  const totalOwed = sched ? sched.totalOwed : r2(debts.reduce((a, d) => a + Number(d.balance), 0));
  const method = state.payoffMethod === 'snowball' ? 'snowball' : 'avalanche';
  const otherMethod = method === 'avalanche' ? 'snowball' : 'avalanche';
  const rows = debts.map((d) => {
    const cur = perDebtFromSchedule(sched, d);
    const oth = perDebtFromSchedule(otherSched, d);
    const rank = sched && sched.order ? sched.order.indexOf(d.name) + 1 : 0;
    const otherRank = otherSched && otherSched.order ? otherSched.order.indexOf(d.name) + 1 : 0;
    return {
      id: d.id,
      name: d.name,
      short: String(d.name).split(' — ')[0],
      balance: r2(Number(d.balance) || 0),
      share: totalOwed > 0 ? r1((Number(d.balance) || 0) / totalOwed * 100) : 0,
      apr: Number(d.apr) || 0,
      min: r2(Number(d.minPayment) || 0),
      rank,
      otherRank,
      clear: cur ? cur.clear : null,
      interest: cur ? cur.interest : 0,
      milestones: cur ? cur.milestones : [],
      targetFirst: cur ? cur.targetFirst : null,
      targetLast: cur ? cur.targetLast : null,
      otherClear: oth ? oth.clear : null,
      otherInterest: oth ? oth.interest : 0,
    };
  });
  const perDebtInterest = r2(rows.reduce((a, r) => a + r.interest, 0));
  const highest = rows.slice().sort((a, b) => b.apr - a.apr || b.balance - a.balance)[0] || null;
  const picked = rows.find((r) => r.id === pickedDebtId) || highest || rows[0] || null;
  return {
    rows,
    totalOwed,
    method,
    otherMethod,
    perDebtInterest,
    planInterest: sched ? sched.interest : 0,
    drift: sched ? r2(sched.interest - perDebtInterest) : 0,
    highest,
    picked,
    extra: Number(state.payoffExtra) || 0,
  };
}

// The per-debt card: the table, the picker, and the picked debt's
// own milestones. The table's total row is the check the page
// makes on itself — the three balances add to the $10,100.00 the
// net-worth page owes, and the three interests add to the plan's
// interest. The detail is the picked debt's milestones read off
// the same schedule, its months as the payoff target, and what a
// $500 one-off extra in December 2026 would do to it — the extra
// lands on the highest-APR debt first, so that debt moves most.
export function debtListHTML(state, sched, otherSched, sim500) {
  const d = debtListData(state, sched, otherSched);
  if (!d.rows.length || !sched || sched.months < 0) return '';
  const picked = d.picked;
  const picked500 = picked && sim500 ? perDebtFromSchedule(sim500, { name: picked.name, balance: picked.balance, minPayment: picked.min }) : null;
  const otherLabel = d.otherMethod === 'avalanche' ? 'Avalanche' : 'Snowball';
  const curLabel = d.method === 'avalanche' ? 'Avalanche' : 'Snowball';
  const picker = d.rows.map((r) => '<button type="button" class="btn small' + (picked && r.id === picked.id ? ' primary' : ' ghost') + '" data-debt-pick="' + esc(r.id) + '"' + (picked && r.id === picked.id ? ' aria-pressed="true"' : '') + '>' + esc(r.short) + ' · ' + money(r.balance) + '</button>').join(' ');
  const tableRows = d.rows.map((r) => {
    const clearCell = r.clear
      ? '<b>' + esc(r.clear.label) + '</b><br><span class="muted small">' + r.clear.monthNo + ' mo in · ' + money(r.interest) + ' interest</span>'
      : '—';
    const otherCell = r.otherClear
      ? esc(r.otherClear.label) + '<br><span class="muted small">' + r.otherClear.monthNo + ' mo · ' + money(r.otherInterest) + ' interest</span>'
      : '—';
    return '<tr><td style="text-align:left"><b>' + esc(r.name) + '</b><br><span class="muted small">Payoff order #' + r.rank + ' under ' + curLabel.toLowerCase() + ' · #' + r.otherRank + ' under ' + d.otherMethod + '</span></td>'
      + '<td class="amount"><b>' + money(r.balance) + '</b><br><span class="muted small">' + r.share.toFixed(1) + '% of what is owed</span></td>'
      + '<td class="amount"><b>' + r.apr + '%</b>' + (d.highest && r.id === d.highest.id ? '<br><span class="pill">highest APR</span>' : '') + '</td>'
      + '<td class="amount">' + money(r.min) + ' / mo</td>'
      + '<td class="amount">' + clearCell + '</td>'
      + '<td class="amount">' + otherCell + '</td></tr>';
  }).join('');
  const msRows = (picked ? picked.milestones : []).map((m) => '<tr><td><b>' + m.pct + '% paid off</b></td>'
    + '<td>' + esc(m.label) + ' <span class="muted small">(' + m.monthNo + ' mo in)</span></td>'
    + '<td class="amount">' + money(m.balance) + '</td>'
    + '<td class="amount">' + money(m.interestSoFar) + '</td></tr>').join('');
  const targetLine = picked
    ? (d.extra > 0 && picked.targetFirst !== null
      ? 'It is the payoff target from month ' + picked.targetFirst + ' to month ' + picked.targetLast + ' — while it is the target it pays <b>' + money(picked.min + d.extra) + ' a month</b> (minimum ' + money(picked.min) + ' + the ' + money(d.extra) + ' extra), except its last month, when only what is still owed is due; before and after its turn, it pays its minimum only.'
      : 'No extra payment is on the plan, so this debt pays its minimum of ' + money(picked.min) + ' a month and nothing more — add an extra on the planner above and the extra lands here first while it is the target.')
    : '';
  const fiveHundredLine = picked500 && picked500.clear && sim500
    ? 'With a $500 extra in December 2026 — the extra the simulator above prices — the ' + esc(picked.short.toLowerCase()) + ' clears in ' + esc(picked500.clear.label) + ' (' + picked500.clear.monthNo + ' months in, ' + money(picked500.interest) + ' of interest on this one), against ' + (picked.clear ? esc(picked.clear.label) + ' (' + picked.clear.monthNo + ' months)' : '—') + ' as the plan stands. The whole plan under that extra is ' + sim500.months + ' months, ' + money(sim500.interest) + ' of interest, debt-free ' + esc(monthLabel(sim500.payoffKey)) + '.'
    : '';
  return '<div class="card" id="debt-list-card" style="margin-top:16px"><h2>Every debt on its own — balance, APR, minimum, and when it clears</h2>'
    + '<p class="muted" style="margin-top:0">The three debts the household owes, each on its own row — read off the same calendar below, so the clear months and the interest are the calendar’s own figures, not a second set of sums. The balances add to <b>' + money(d.totalOwed) + '</b>, the same total the net-worth page owes; the interest on the three debts adds to <b>' + money(d.perDebtInterest) + '</b>, against the plan total of <b>' + money(d.planInterest) + '</b>' + (d.drift !== 0 ? ' — ' + money(Math.abs(d.drift)) + ' apart, because the per-debt figures are the calendar’s own monthly figures rounded to cents (the milestones card carries the same note).' : '.')
    + ' The highest APR is the <b>' + (d.highest ? esc(d.highest.name) + ' at ' + d.highest.apr + '%</b> — under avalanche the extra payment, and any one-off extra, lands there first' : '—') + '.</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Debt</th><th class="amount">Balance · share</th><th class="amount">APR</th><th class="amount">Minimum</th><th class="amount">Clears under ' + curLabel.toLowerCase() + '</th><th class="amount">Clears under ' + d.otherMethod + '</th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>Total still owed</b></td><td class="amount"><b>' + money(d.totalOwed) + '</b><br><span class="muted small">shares are 1-decimal, so they add to ' + r1(d.rows.reduce((a, r) => a + r.share, 0)).toFixed(1) + '%</span></td><td class="amount">—</td><td class="amount"><b>' + money(d.rows.reduce((a, r) => a + r.min, 0)) + ' / mo</b></td><td class="amount"><b>' + (sched.payoffKey ? esc(monthLabel(sched.payoffKey)) : '—') + '</b><br><span class="muted small">' + sched.months + ' months · ' + money(d.planInterest) + ' interest</span></td><td class="amount">' + (otherSched && otherSched.payoffKey ? '<b>' + esc(monthLabel(otherSched.payoffKey)) + '</b><br><span class="muted small">' + otherSched.months + ' months · ' + money(otherSched.interest) + ' interest</span>' : '—') + '</td></tr>'
    + '</tbody></table></div>'
    + '<h3 style="margin:20px 0 8px">Pick a debt — its own road to zero</h3>'
    + '<p class="chip-row no-print" style="margin:0 0 12px">' + picker + '</p>'
    + (picked ? '<h3 style="margin:0 0 4px">' + esc(picked.name) + ' — ' + money(picked.balance) + ' at ' + picked.apr + '% APR</h3>'
      + '<p style="margin:0 0 8px">Clears <b>' + (picked.clear ? esc(picked.clear.label) + ' (' + picked.clear.monthNo + ' months in)</b> under ' + curLabel.toLowerCase() + ', for ' + money(picked.interest) + ' of interest on this one' : '—') + ' — under ' + d.otherMethod + ' it clears ' + (picked.otherClear ? '<b>' + esc(picked.otherClear.label) + ' (' + picked.otherClear.monthNo + ' months)</b> for ' + money(picked.otherInterest) + ' of interest' : '—') + '. It is payoff order #' + picked.rank + ' under ' + curLabel.toLowerCase() + ' and #' + picked.otherRank + ' under ' + d.otherMethod + '; it holds ' + picked.share.toFixed(1) + '% of what the household owes.</p>'
      + '<p style="margin:0 0 8px">' + targetLine + '</p>'
      + (msRows
        ? '<div class="table-scroll"><table><thead><tr><th>Milestone</th><th>Month</th><th class="amount">Balance then</th><th class="amount">Interest paid so far on this debt</th></tr></thead><tbody>' + msRows + '</tbody></table></div>'
        : '<p class="muted small">No milestones on the current plan — the minimums never clear this debt.</p>')
      + (fiveHundredLine ? '<p class="muted small" style="margin:12px 0 0">' + fiveHundredLine + '</p>' : '')
      : '<p class="muted">Pick a debt above to see its own milestones.</p>')
    + '<p class="muted small" style="margin-top:12px">' + (() => {
      const smallest = d.rows.slice().sort((a, b) => a.balance - b.balance)[0];
      const gap = otherSched ? r2(otherSched.interest - sched.interest) : 0;
      const hi = d.highest;
      const hiLater = hi && hi.clear && hi.otherClear ? hi.otherClear.monthNo - hi.clear.monthNo : 0;
      if (!smallest || !hi || !hi.clear || !hi.otherClear || !smallest.otherClear) {
        return 'How to read the table: the clear month is the first month the calendar’s balance column for that debt hits zero — the same month the calendar below marks it cleared. Edit any balance, APR or minimum on the Reports page and every figure here moves with the calendar.';
      }
      const orderNote = d.method === 'avalanche'
        ? 'Snowball clears the ' + esc(smallest.short.toLowerCase()) + ' first (smallest balance, ' + esc(smallest.otherClear.label) + ') and the ' + esc(hi.short.toLowerCase()) + ' ' + (hiLater > 0 ? hiLater + ' month' + (hiLater === 1 ? '' : 's') + ' later than avalanche (' + esc(hi.otherClear.label) + ' against ' + esc(hi.clear.label) + ')' : 'at the same time as avalanche')
        : 'Avalanche clears the ' + esc(hi.short.toLowerCase()) + ' first (highest APR, ' + esc(hi.otherClear.label) + ') while snowball clears the ' + esc(smallest.short.toLowerCase()) + ' first (smallest balance, ' + esc(smallest.clear.label) + ')';
      const gapNote = gap > 0
        ? ', which is why ' + curLabel.toLowerCase() + ' costs ' + money(gap) + ' less interest on the same payments'
        : gap < 0
          ? ', and ' + curLabel.toLowerCase() + ' costs ' + money(Math.abs(gap)) + ' more interest than the other order on the same payments'
          : ', and the two orders cost the same interest here';
      return 'How to read the table: the clear month is the first month the calendar’s balance column for that debt hits zero — the same month the calendar below marks it cleared. ' + orderNote + gapNote + '. Edit any balance, APR or minimum on the Reports page and every figure here moves with the calendar.';
    })() + '</p></div>';
}
