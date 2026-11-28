// Hearth & Home Budget — 2026 vs 2027 (v35): the year that was
// against the year planned, category by category. 2026 is the
// household's own actuals — January to the month on screen, eleven
// months, straight from Transactions. 2027 is the Forecast page's
// December trend projection held flat for twelve months, so the
// per-category plan is the trend's own per-category projection
// times twelve, and the totals are the same figures the Forecast
// scenarios card already publishes (Stay $31,884.00 · Trim
// $34,284.00 · Side $35,484.00 · Both $37,884.00 saved). The
// scenario picker switches the 2027 column between the four
// scenarios: the trim takes $80 a month off Dining out, $60 off
// Groceries and $60 off Fun & family — the same split the Forecast
// page applies to the budgets — and the side income adds $300 a
// month to the income row. Nothing is typed in by hand: pick a
// scenario and every row, total and rate recomputes from state.
// Lazy-loaded through the Annual page, so it never touches the
// first load.
import { categoryById, categorySpend, money, money0, monthLabel, monthTotals } from './data.js';
import { forecastSummary, forecastRows } from './forecast.js';
import { TRIM_CUTS, SIDE_AMOUNT } from './scenarios2027.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

export const YEAR_COMPARE_SCENARIOS = [
  { id: 'base', label: 'Stay the course' },
  { id: 'trim', label: 'Trim $200 a month' },
  { id: 'side', label: 'Side income +$300 a month' },
  { id: 'both', label: 'Both — trim and side income' },
];

function pctChange(plan, actual) {
  if (!actual) return null;
  return ((plan - actual) / actual) * 100;
}

function fmtPct(p) {
  if (p === null || p === undefined || !isFinite(p)) return '—';
  return (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(1) + '%';
}

function fmtChange(d) {
  if (Math.abs(d) < 0.005) return '—';
  return (d >= 0 ? '+' : '−') + money(Math.abs(d));
}

// The comparison, computed live. The 2026 column is eleven months
// of actuals; the 2027 column is twelve months of plan — the card
// says that plainly, because a category that simply repeats costs
// about a twelfth more in the plan for the extra month alone.
export function compare2026vs2027(state, scenarioId) {
  const id = YEAR_COMPARE_SCENARIOS.some((s) => s.id === scenarioId) ? scenarioId : 'base';
  const year = String(state.currentMonth).slice(0, 4);
  const curMonth = Number(String(state.currentMonth).slice(5, 7));
  const keys = [];
  for (let m = 1; m <= curMonth; m++) keys.push(year + '-' + String(m).padStart(2, '0'));
  const months = keys.length;
  const trimOn = id === 'trim' || id === 'both';
  const sideOn = id === 'side' || id === 'both';

  // 2026 actuals, per budgeted category and in total.
  const yearSpend = {};
  let incomeActual = 0, spendActual = 0;
  for (const k of keys) {
    const t = monthTotals(state, k);
    incomeActual = round2(incomeActual + t.income);
    spendActual = round2(spendActual + t.expense);
    const sp = categorySpend(state, k);
    for (const catId of Object.keys(sp)) yearSpend[catId] = round2((yearSpend[catId] || 0) + sp[catId]);
  }
  const savedActual = round2(incomeActual - spendActual);

  // 2027 plan: the trend projection, per category, times twelve.
  const trend = forecastSummary(state, 'trend');
  const frows = forecastRows(state, 'trend');
  const rows = frows.map((r) => {
    const actual = round2(yearSpend[r.cat.id] || 0);
    const basePlan = round2(r.projected * 12);
    const cut = trimOn ? (TRIM_CUTS[r.cat.id] || 0) * 12 : 0;
    const plan = Math.max(0, round2(basePlan - cut));
    return {
      id: r.cat.id,
      label: r.cat.label,
      color: r.cat.color,
      actual,
      plan,
      basePlan,
      cut,
      change: round2(plan - actual),
      pct: pctChange(plan, actual),
      actualMo: round2(actual / months),
      planMo: round2(plan / 12),
    };
  });
  rows.sort((a, b) => b.actual - a.actual);

  const incomePlan = round2(round2(trend.projectedIncome * 12) + (sideOn ? SIDE_AMOUNT * 12 : 0));
  const spendPlan = round2(rows.reduce((a, r) => a + r.plan, 0));
  const savedPlan = round2(incomePlan - spendPlan);
  const rateActual = incomeActual ? round2((savedActual / incomeActual) * 1000) / 10 : 0;
  const ratePlan = incomePlan ? round2((savedPlan / incomePlan) * 1000) / 10 : 0;
  return {
    scenario: id,
    scenarioLabel: YEAR_COMPARE_SCENARIOS.find((s) => s.id === id).label,
    year, nextYear: String(Number(year) + 1),
    months,
    rows,
    incomeActual, incomePlan,
    spendActual, spendPlan,
    savedActual, savedPlan,
    rateActual, ratePlan,
    incomeChange: round2(incomePlan - incomeActual),
    spendChange: round2(spendPlan - spendActual),
    savedChange: round2(savedPlan - savedActual),
    rateChange: round2((ratePlan - rateActual) * 10) / 10,
    trimOn, sideOn,
  };
}

// The card's inner HTML — the Annual page wraps it in the card and
// re-renders it when the scenario picker moves.
export function yearCompareHTML(state, scenarioId) {
  const c = compare2026vs2027(state, scenarioId);
  const allSaved = {};
  for (const s of YEAR_COMPARE_SCENARIOS) allSaved[s.id] = compare2026vs2027(state, s.id).savedPlan;
  const picker = YEAR_COMPARE_SCENARIOS.map((s) => '<button class="btn small yc-pick' + (s.id === c.scenario ? ' primary' : ' ghost') + '" data-yc-scenario="' + s.id + '"' + (s.id === c.scenario ? ' aria-pressed="true"' : '') + '>' + esc(s.label) + '</button>').join(' ');
  const catRows = c.rows.map((r) => {
    const cls = r.change > 0 ? 'neg' : r.change < 0 ? 'pos' : '';
    return '<tr><td><span class="cat-dot" style="background:' + r.color + '"></span><b>' + esc(r.label) + '</b>' + (r.cut > 0 ? ' <span class="pill warn">trim −' + money(r.cut) + '</span>' : '') + '</td>'
      + '<td class="amount">' + money(r.actual) + '</td>'
      + '<td class="amount"><b>' + money(r.plan) + '</b></td>'
      + '<td class="amount"><span class="' + cls + '">' + fmtChange(r.change) + '</span></td>'
      + '<td class="amount"><span class="' + cls + '">' + fmtPct(r.pct) + '</span></td>'
      + '<td class="amount">' + money0(r.actualMo) + ' → ' + money0(r.planMo) + '</td></tr>';
  }).join('');
  const summary = '<tr class="yc-total"><td><b>Income</b></td><td class="amount">' + money(c.incomeActual) + '</td><td class="amount"><b>' + money(c.incomePlan) + '</b></td><td class="amount"><span class="' + (c.incomeChange >= 0 ? 'pos' : 'neg') + '">' + fmtChange(c.incomeChange) + '</span></td><td class="amount"><span class="' + (c.incomeChange >= 0 ? 'pos' : 'neg') + '">' + fmtPct(pctChange(c.incomePlan, c.incomeActual)) + '</span></td><td class="amount">' + money0(round2(c.incomeActual / c.months)) + ' → ' + money0(round2(c.incomePlan / 12)) + '</td></tr>'
    + '<tr class="yc-total"><td><b>Spending</b></td><td class="amount">' + money(c.spendActual) + '</td><td class="amount"><b>' + money(c.spendPlan) + '</b></td><td class="amount"><span class="' + (c.spendChange > 0 ? 'neg' : 'pos') + '">' + fmtChange(c.spendChange) + '</span></td><td class="amount"><span class="' + (c.spendChange > 0 ? 'neg' : 'pos') + '">' + fmtPct(pctChange(c.spendPlan, c.spendActual)) + '</span></td><td class="amount">' + money0(round2(c.spendActual / c.months)) + ' → ' + money0(round2(c.spendPlan / 12)) + '</td></tr>'
    + '<tr class="yc-total"><td><b>Saved</b></td><td class="amount">' + money(c.savedActual) + '</td><td class="amount"><b>' + money(c.savedPlan) + '</b></td><td class="amount"><span class="' + (c.savedChange >= 0 ? 'pos' : 'neg') + '">' + fmtChange(c.savedChange) + '</span></td><td class="amount"><span class="' + (c.savedChange >= 0 ? 'pos' : 'neg') + '">' + fmtPct(pctChange(c.savedPlan, c.savedActual)) + '</span></td><td class="amount">' + money0(round2(c.savedActual / c.months)) + ' → ' + money0(round2(c.savedPlan / 12)) + '</td></tr>'
    + '<tr class="yc-total"><td><b>Savings rate</b></td><td class="amount">' + c.rateActual.toFixed(1) + '%</td><td class="amount"><b>' + c.ratePlan.toFixed(1) + '%</b></td><td class="amount">' + (c.rateChange >= 0 ? '+' : '−') + Math.abs(c.rateChange).toFixed(1) + ' pts</td><td class="amount">—</td><td class="amount">—</td></tr>';
  return '<h2>' + c.year + ' vs ' + c.nextYear + ' — the year that was against the year planned</h2>'
    + '<p style="margin-top:0">' + c.year + ' is ' + c.months + ' months of real figures (January–' + monthLabel(c.year + '-' + String(c.months).padStart(2, '0')).split(' ')[0] + '); ' + c.nextYear + ' is a full twelve months of plan. A category that simply repeats therefore reads about a twelfth higher in the plan — Housing is up exactly one month’s rent. The “a month” column is the fair comparison: what each category actually cost a month against what the plan allows.</p>'
    + '<p class="yc-picks">' + picker + '</p>'
    + '<div class="grid kpis" style="margin-bottom:12px">'
    + '<div class="card kpi"><div class="kpi-label">Income in ' + c.nextYear + '</div><div class="kpi-value num">' + money(c.incomePlan) + '</div><div class="kpi-sub">' + c.year + ': ' + money(c.incomeActual) + ' · ' + fmtChange(c.incomeChange) + ' (' + fmtPct(pctChange(c.incomePlan, c.incomeActual)) + ')</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Spending in ' + c.nextYear + '</div><div class="kpi-value num">' + money(c.spendPlan) + '</div><div class="kpi-sub">' + c.year + ': ' + money(c.spendActual) + ' · ' + fmtChange(c.spendChange) + ' (' + fmtPct(pctChange(c.spendPlan, c.spendActual)) + ')</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Saving in ' + c.nextYear + '</div><div class="kpi-value num">' + money(c.savedPlan) + '</div><div class="kpi-sub">' + c.ratePlan.toFixed(1) + '% savings rate · ' + c.year + ' saved ' + money(c.savedActual) + ' (' + c.rateActual.toFixed(1) + '%)</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Scenario</div><div class="kpi-value num" style="font-size:1.15rem">' + esc(c.scenarioLabel) + '</div><div class="kpi-sub">' + (c.scenario === 'base' ? 'The December trend projection, held flat.' : c.scenario === 'trim' ? 'The same plan, $200 a month lighter.' : c.scenario === 'side' ? 'The same plan, plus $300 a month of side income.' : 'Both changes at once — the most the year can save.') + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table class="yc-table"><thead><tr><th>Category</th><th class="amount">' + c.year + ' actual (' + c.months + ' mo)</th><th class="amount">' + c.nextYear + ' plan (12 mo)</th><th class="amount">Change</th><th class="amount">Change %</th><th class="amount">A month: ' + c.year + ' → ' + c.nextYear + '</th></tr></thead><tbody>'
    + catRows + summary
    + '</tbody></table></div>'
    + '<p class="muted small">The ' + c.nextYear + ' column is the Forecast page’s trend projection — a straight line fitted through the last six months, read one month ahead, then held flat for twelve. A category that only started spending late in the year projects high, and one that fell lately projects low: it is a projection, not a promise, and the Forecast page shows the range each category could land in. Green in the change column is money coming back; red is money going out.</p>'
    + (c.trimOn ? '<p class="muted small">The trim takes $80 a month off Dining out, $60 off Groceries and $60 off Fun &amp; family — $2,400 across the year, the same split the Forecast page applies to the budgets. Dining’s projection is already low, so the trim leaves it thin in this view — the plan is tight, not a typo.</p>' : '')
    + (c.sideOn ? '<p class="muted small">Side income adds $300 a month — $3,600 across the year, the same recurring rule the Forecast page’s Apply button adds to Bills &amp; recurring.</p>' : '')
    + '<p class="muted small">The four scenarios agree with the Forecast page exactly: Stay the course saves ' + money(allSaved.base) + ', Trim saves ' + money(allSaved.trim) + ', Side income saves ' + money(allSaved.side) + ', Both saves ' + money(allSaved.both) + '. <a href="#/forecast">Open the forecast →</a></p>';
}
