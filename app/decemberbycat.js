// Hearth & Home Budget — December by category (v57): what
// December's plan allows in each category, against what
// November actually cost. One row per category: November 2026
// actual (from the live month/category totals), December 2026
// plan (from nextmonthPlan() — the same function the Next month
// page and the Dashboard's December preview read, so the three
// can never disagree), and the change in dollars and percent.
// The eight trimmed budgets are named with their from → to, the
// two kept budgets are named, and raised is none — all computed
// from the plan's own rows, never typed in. The totals must
// reconcile, and the page says the awkward part plainly:
// December's plan is MORE than November's actual, not less —
// the plan is built by rounding November's spend up, so it can
// never come in under the month it was built from. The $710.00
// freed is measured against the $3,800.00 budget, not against
// November. Lazy-loaded through the Forecast page (it is
// imported by forecast.js, itself lazy), so it never touches
// the first load.
import { categorySpend, money, monthLabel, monthTotals } from './data.js';
import { nextmonthPlan } from './nextmonth.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// One row per budgeted category: November actual, December plan,
// the change, and whether the plan trims, keeps or raises the
// budget it replaces. Shares and percents are kept raw and
// formatted once to 1 decimal at display (the v56 lesson:
// never round to 2dp and then format to 1dp).
export function decemberByCatData(state) {
  const plan = nextmonthPlan(state);
  const novKey = plan.key;
  const decKey = plan.nextKey;
  const novSpend = categorySpend(state, novKey);
  const novTotal = r2(monthTotals(state, novKey).expense);
  const rows = plan.budgetRows.map((r) => {
    const novActual = r2(novSpend[r.id] || 0);
    const decPlan = r2(r.suggested);
    const delta = r2(decPlan - novActual);
    return {
      id: r.id, label: r.label, color: r.color,
      novActual, budget: r2(r.budget), decPlan, delta,
      pct: novActual > 0 ? (delta / novActual) * 100 : null,
      status: decPlan < r.budget ? 'trimmed' : decPlan > r.budget ? 'raised' : 'kept',
    };
  });
  const planTotal = r2(plan.newTotal);
  const deltaTotal = r2(planTotal - novTotal);
  const trimmed = rows.filter((r) => r.status === 'trimmed');
  const kept = rows.filter((r) => r.status === 'kept');
  const raised = rows.filter((r) => r.status === 'raised');
  // December's income, split: the day-1 salaries, and whatever
  // else the recurring income rules bring in.
  const salaryIn = r2(plan.incomeRules.filter((r) => r.category === 'salary').reduce((a, r) => a + (Number(r.amount) || 0), 0));
  const otherIn = r2(plan.income - salaryIn);
  return {
    novKey, decKey, rows, novTotal, planTotal, deltaTotal,
    pctTotal: novTotal > 0 ? (deltaTotal / novTotal) * 100 : null,
    oldTotal: r2(plan.oldTotal), freed: r2(plan.freed),
    income: r2(plan.income), salaryIn, otherIn,
    projectedSaved: r2(plan.projectedSaved),
    saveRate: plan.income > 0 ? (plan.projectedSaved / plan.income) * 100 : 0,
    trimmed, kept, raised,
  };
}

function fmtChange(delta, pct) {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '';
  const d = sign + money(Math.abs(delta));
  const p = pct === null ? '—' : (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct).toFixed(1) + '%';
  return { d, p };
}

export function decemberByCatHTML(state) {
  const d = decemberByCatData(state);
  const rows = d.rows.map((r) => {
    const c = fmtChange(r.delta, r.pct);
    const tag = r.status === 'trimmed'
      ? ' <span class="pill">trimmed</span>'
      : r.status === 'raised'
        ? ' <span class="pill warn">raised</span>'
        : ' <span class="pill">kept</span>';
    return '<tr><td style="text-align:left"><span class="cat-dot" style="background:' + r.color + '"></span><b>' + esc(r.label) + '</b>' + tag + '</td>'
      + '<td class="num">' + money(r.novActual) + '</td>'
      + '<td class="num">' + money(r.decPlan) + '</td>'
      + '<td class="num">' + c.d + '</td>'
      + '<td class="num">' + c.p + '</td>'
      + '<td class="num muted small">' + money(r.budget) + '</td></tr>';
  }).join('');
  const tot = fmtChange(d.deltaTotal, d.pctTotal);
  const trimLine = d.trimmed.length
    ? d.trimmed.map((r) => esc(r.label) + ' ' + money(r.budget) + ' → ' + money(r.decPlan)).join(', ')
    : 'none trimmed';
  const keptLine = d.kept.length
    ? d.kept.map((r) => esc(r.label) + ' ' + money(r.budget)).join(', ')
    : 'none kept';
  const raisedLine = d.raised.length
    ? d.raised.map((r) => esc(r.label) + ' ' + money(r.budget) + ' → ' + money(r.decPlan)).join(', ')
    : 'none — no budget is raised for December';
  return '<div class="card" id="forecast-deccat-card" style="margin-top:16px"><h2>December by category — the plan against November’s actuals</h2>'
    + '<p class="muted small" style="margin-top:0">One row per category: what ' + esc(monthLabel(d.novKey)) + ' actually cost, what ' + esc(monthLabel(d.decKey)) + '’s plan allows (from nextmonthPlan() — the same function the <a href="#/nextmonth">Next month</a> page and the Dashboard’s December preview read, so the three can never disagree), and the change between them. The last column is the budget the plan replaces.</p>'
    + '<div class="tip"><strong>December’s plan is ' + money(d.planTotal) + ' — ' + money(Math.abs(d.deltaTotal)) + ' MORE than November’s actual ' + money(d.novTotal) + ', not less.</strong> That is not a mistake: eight budgets are trimmed to November’s spend rounded up to the next $10, so each of them lands a few dollars above what November actually cost, and the two kept budgets stay where they are. The plan can never come in under the month it was built from. The ' + money(d.freed) + ' freed is measured against the ' + money(d.oldTotal) + ' budget, not against November — ' + esc(monthLabel(d.decKey)) + ' income ' + money(d.income) + ' (salaries ' + money(d.salaryIn) + (d.otherIn > 0 ? ' + ' + money(d.otherIn) + ' of other recurring income' : '') + ') minus the ' + money(d.planTotal) + ' plan leaves <b>' + money(d.projectedSaved) + ' saved (' + d.saveRate.toFixed(1) + '%)</b> — the same ' + money(d.projectedSaved) + ' the Next month page projects.</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Category</th><th class="num">' + esc(monthLabel(d.novKey).split(' ')[0]) + ' actual</th><th class="num">' + esc(monthLabel(d.decKey).split(' ')[0]) + ' plan</th><th class="num">Change</th><th class="num">Change %</th><th class="num">Budget now</th></tr></thead><tbody>' + rows + '</tbody>'
    + '<tfoot><tr><td style="text-align:left"><b>All categories</b></td><td class="num"><b>' + money(d.novTotal) + '</b></td><td class="num"><b>' + money(d.planTotal) + '</b></td><td class="num"><b>' + tot.d + '</b></td><td class="num"><b>' + tot.p + '</b></td><td class="num"><b>' + money(d.oldTotal) + '</b></td></tr></tfoot></table></div>'
    + '<p style="margin-top:12px"><b>Trimmed for December (' + d.trimmed.length + '):</b> ' + trimLine + '.</p>'
    + '<p style="margin-top:0"><b>Kept (' + d.kept.length + '):</b> ' + keptLine + '. <b>Raised (' + d.raised.length + '):</b> ' + raisedLine + '.</p>'
    + '<p class="muted small">Reconciliation: November actual ' + money(d.novTotal) + ', ' + (d.deltaTotal >= 0 ? 'plus ' : 'minus ') + money(Math.abs(d.deltaTotal)) + ', = December plan ' + money(d.planTotal) + ' · December income ' + money(d.income) + ' − plan ' + money(d.planTotal) + ' = ' + money(d.projectedSaved) + ' saved (' + d.saveRate.toFixed(1) + '%) · old budgets ' + money(d.oldTotal) + ' − plan ' + money(d.planTotal) + ' = ' + money(d.freed) + ' freed. The payday plan below slices the same month differently — salaries ' + money(d.salaryIn) + ' only, envelope fills instead of budgets — so its unassigned figure is a different cut of the same month, not a different answer.</p></div>';
}
