// Hearth & Home Budget — spending forecast: what next month will
// probably cost, worked out live from the household's own six-month
// history. Nothing here is typed in by hand: every figure is computed
// from state.transactions, so adding a transaction moves the forecast
// at once. Three ways to project — the 6-month trend (a straight line
// fitted through the last six months), the plain 6-month average, or
// the budgets themselves as the plan — and an "extra saving" box that
// pulls the emergency-fund date forward. Lazy-loaded: it only loads
// when the Forecast nav link is opened, so it never touches the
// first load.
import { CATEGORIES, categoryById, categorySpend, lastMonths, money, money0, monthLabel, monthTotals, shiftMonth } from './data.js';
import { drawBars } from './charts.js';
import { buildScenarios2027, scenariosStore, trimLines, SIDE_AMOUNT, TRIM_TOTAL } from './scenarios2027.js';
import { forecast2027HTML } from './forecast2027.js';
import { paydayPlanHTML } from './payday.js';
import { decemberByCatHTML } from './decemberbycat.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The forecast settings live on state so the chosen method and the
// extra-saving figure survive a reload. Older saves get the defaults.
export function forecastStore(state) {
  if (!state.forecast || typeof state.forecast !== 'object') state.forecast = { method: 'trend', extra: 0 };
  if (state.forecast.method !== 'average' && state.forecast.method !== 'budget') state.forecast.method = 'trend';
  if (typeof state.forecast.extra !== 'number' || state.forecast.extra < 0) state.forecast.extra = 0;
  return state.forecast;
}

const METHOD_LABELS = {
  trend: 'Trend — the last 6 months, extended',
  average: '6-month average',
  budget: 'Budget plan — what the limits say',
};

// One row per budgeted category: the six monthly spends, their mean,
// the projection for next month, and a confidence note from how jumpy
// the six months were (coefficient of variation). A flat line through
// steady months is worth trusting; a wild one is a rough guide only.
// methodOverride pins the method — the 2027 scenarios card calls
// with 'trend' so its base is always the verified trend projection,
// whatever method the page itself is showing.
export function forecastRows(state, methodOverride) {
  const keys = lastMonths(state.currentMonth, 6);
  const method = methodOverride || forecastStore(state).method;
  return CATEGORIES.filter((c) => c.budget > 0).map((c) => {
    const vals = keys.map((k) => categorySpend(state, k)[c.id] || 0);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    let projected;
    if (method === 'budget') {
      projected = state.budgets[c.id] || 0;
    } else if (method === 'average') {
      projected = avg;
    } else {
      // Least-squares line through the six months, read one step ahead.
      const n = vals.length;
      const mx = (n - 1) / 2;
      let num = 0, den = 0;
      for (let i = 0; i < n; i++) { num += (i - mx) * (vals[i] - avg); den += (i - mx) * (i - mx); }
      const slope = den ? num / den : 0;
      projected = avg + slope * (n - mx);
    }
    projected = Math.max(0, Math.round(projected * 100) / 100);
    const variance = vals.reduce((a, v) => a + (v - avg) * (v - avg), 0) / vals.length;
    const sd = Math.sqrt(variance);
    const cv = avg > 0 ? sd / avg : 1;
    let conf, confCls;
    if (avg === 0) { conf = 'No spending in 6 months — nothing to project'; confCls = ''; }
    else if (cv < 0.15) { conf = 'Steady — high confidence'; confCls = 'pos'; }
    else if (cv < 0.35) { conf = 'Fairly steady'; confCls = ''; }
    else { conf = 'Variable — rough guide only'; confCls = 'neg'; }
    return { cat: c, vals, avg: Math.round(avg * 100) / 100, projected, conf, confCls, budget: state.budgets[c.id] || 0,
      // Best / worst case: the projection moved one standard deviation
      // of the last six months either way — a steady category barely
      // moves, a jumpy one swings wide, and the page says which is which.
      sd: Math.round(sd * 100) / 100,
      best: Math.max(0, Math.round((projected - sd) * 100) / 100),
      worst: Math.round((projected + sd) * 100) / 100 };
  });
}

// Everything the page needs: the per-category rows, the projected
// income (mean of the last three months' income — salaries do not jump
// around, so three months is enough), the projected month-end, the
// yearly pace, and when the emergency fund reaches its target at that
// pace plus any extra saving the household types in.
export function forecastSummary(state, methodOverride) {
  const rows = forecastRows(state, methodOverride);
  const nextKey = shiftMonth(state.currentMonth, 1);
  const keys3 = lastMonths(state.currentMonth, 3);
  const incomeAvg = keys3.reduce((a, k) => a + monthTotals(state, k).income, 0) / keys3.length;
  const projectedSpend = rows.reduce((a, r) => a + r.projected, 0);
  const projectedIncome = Math.round(incomeAvg * 100) / 100;
  const projectedSaved = Math.round((projectedIncome - projectedSpend) * 100) / 100;
  // The range, added up the same way: if every category lands one
  // standard deviation under its projection the month is the best
  // case, one over and it is the worst — the month-end moves with it.
  const bestSpend = Math.round(rows.reduce((a, r) => a + r.best, 0) * 100) / 100;
  const worstSpend = Math.round(rows.reduce((a, r) => a + r.worst, 0) * 100) / 100;
  const bestSaved = Math.round((projectedIncome - bestSpend) * 100) / 100;
  const worstSaved = Math.round((projectedIncome - worstSpend) * 100) / 100;
  const extra = forecastStore(state).extra;
  const pace = Math.round((projectedSaved + extra) * 100) / 100;
  const yearlyPace = Math.round(pace * 12 * 100) / 100;
  const fund = (state.goals || []).find((g) => g.id === 'goal-emergency') || (state.goals || [])[0];
  let fundLine = '';
  if (fund) {
    const gap = Math.max(0, Math.round((fund.target - fund.saved) * 100) / 100);
    if (gap <= 0) fundLine = 'The ' + fund.name + ' is already fully funded — ' + money(fund.saved) + ' saved against a ' + money(fund.target) + ' target.';
    else if (pace <= 0) fundLine = 'The ' + fund.name + ' still needs ' + money(gap) + ', and at the current pace the household is not saving — raise the extra saving below, or trim a category, to give it a date.';
    else {
      const months = Math.ceil(gap / pace);
      fundLine = 'The ' + fund.name + ' needs ' + money(gap) + ' more. At ' + money(pace) + ' a month it reaches its ' + money(fund.target) + ' target in ' + monthLabel(shiftMonth(state.currentMonth, months)) + ' — ' + months + ' month' + (months === 1 ? '' : 's') + ' from now' + (extra > 0 ? ', including your extra ' + money(extra) + ' a month' : '') + '.';
    }
  }
  // Biggest riser: the category whose projection sits furthest above
  // its own six-month average — the one to look at first.
  let riser = null;
  for (const r of rows) {
    const rise = r.projected - r.avg;
    if (!riser || rise > riser.rise) riser = { label: r.cat.label, rise: Math.round(rise * 100) / 100, projected: r.projected, avg: r.avg };
  }
  return { rows, nextKey, projectedIncome, projectedSpend: Math.round(projectedSpend * 100) / 100, projectedSaved, pace, yearlyPace, fundLine, riser, method: methodOverride || forecastStore(state).method,
    bestSpend, worstSpend, bestSaved, worstSaved };
}

// ---- 2027 scenarios (v32) ----
// Four ways 2027 could go, on the December trend projection held
// flat: stay the course, trim $200 a month, add $300 a month of
// side income, or both. The base is always the trend projection —
// income $5,766.67, spending $3,109.67, saving $2,657.00 a month —
// so the card reads the same whatever method the page above is
// showing, and the Annual page's 2027 projection (which uses the
// same trend by default) agrees with it.
function scenariosCardHTML(state) {
  const trend = forecastSummary(state, 'trend');
  const sc = buildScenarios2027(state, { income: trend.projectedIncome, spend: trend.projectedSpend, saved: trend.projectedSaved });
  const store = scenariosStore(state);
  const cuts = trimLines(state);
  const cutLine = cuts.map((c) => esc(c.label) + ' −' + money(c.cut)).join(', ');
  const bothRow = sc.rows.find((r) => r.id === 'both');
  const rows = sc.rows.map((r) => {
    let action = '<span class="muted small">This is the plan as it stands.</span>';
    if (r.id === 'trim') {
      action = store.trimApplied
        ? '<span class="pill">Applied ✓</span> <button class="btn small ghost" data-sc-undo="trim">Undo trim</button>'
        : '<button class="btn small" data-sc-apply="trim">Apply trim</button>';
    } else if (r.id === 'side') {
      action = store.sideApplied
        ? '<span class="pill">Applied ✓</span> <button class="btn small ghost" data-sc-undo="side">Undo side income</button>'
        : '<button class="btn small" data-sc-apply="side">Apply side income</button>';
    } else if (r.id === 'both') {
      const bothApplied = store.trimApplied && store.sideApplied;
      action = bothApplied
        ? '<span class="pill">Both applied ✓</span> <button class="btn small ghost" data-sc-undo="both">Undo both</button>'
        : '<button class="btn small" data-sc-apply="both">Apply both</button>';
    }
    const hit = r.monthsTo > 0
      ? esc(monthLabel(r.targetKey)) + ' · ' + r.monthsTo + ' mo'
      : (r.monthsTo === 0 ? 'Already there ✓' : 'No date yet');
    return '<tr><td><b>' + esc(r.label) + '</b></td>'
      + '<td class="amount">' + money(r.incomeYr) + '</td>'
      + '<td class="amount">' + money(r.spendYr) + '</td>'
      + '<td class="amount"><b>' + money(r.savedYr) + '</b></td>'
      + '<td class="amount">' + (r.extraYr > 0 ? '<span class="pos">+' + money(r.extraYr) + '</span>' : '—') + '</td>'
      + '<td class="amount">' + money(r.savedMo) + '</td>'
      + '<td>' + hit + '</td>'
      + '<td class="amount">' + money(r.netWorthEnd) + '</td>'
      + '<td>' + action + '</td></tr>';
  }).join('');
  return '<div class="card" style="margin-top:16px"><h2>2027 scenarios — three ways next year could go</h2>'
    + '<p style="margin-top:0">Built on the December trend projection — income ' + money(trend.projectedIncome) + ' a month, spending ' + money(trend.projectedSpend) + ', saving ' + money(trend.projectedSaved) + ' — held flat for twelve months: <b>' + money(trend.projectedIncome * 12) + '</b> in, <b>' + money(trend.projectedSpend * 12) + '</b> out, <b>' + money(trend.projectedSaved * 12) + '</b> saved (' + (trend.projectedIncome ? (trend.projectedSaved / trend.projectedIncome * 100).toFixed(1) : '0') + '%). The trim and the side income stack: together they are <b>+' + money(bothRow.extraYr) + '</b> more saved in the year.</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Scenario</th><th class="amount">Income / yr</th><th class="amount">Spending / yr</th><th class="amount">Saving / yr</th><th class="amount">Extra vs base</th><th class="amount">Saving / mo</th><th>Hits ' + money(sc.target) + '</th><th class="amount">Net worth Dec 2027</th><th>Do it</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + (sc.rows[0].targetKey ? '<p class="muted small">The ' + money(sc.target) + ' net-worth target is only ' + money(sc.gap) + ' away from today’s ' + money(sc.net) + ', so every scenario reaches it in ' + esc(monthLabel(sc.rows[0].targetKey)) + ' — what differs is where the year ends: ' + money(sc.rows[0].netWorthEnd) + ' staying the course, ' + money(bothRow.netWorthEnd) + ' with both changes.</p>' : '<p class="muted small">The ' + money(sc.target) + ' net-worth target is ' + money(sc.gap) + ' away from today’s ' + money(sc.net) + ', and no scenario reaches it yet — the saving pace is $0.00 a month with no income or spending recorded. Record a month of transactions and the dates appear.</p>')
    + '<p style="margin-top:0"><b>The trim:</b> ' + cutLine + ' a month — Apply writes the lower limits into the <a href="#/budgets">Budgets</a> page (Dining out ' + money(cuts[0].from) + ' → ' + money(cuts[0].to) + ', Groceries ' + money(cuts[1].from) + ' → ' + money(cuts[1].to) + ', Fun &amp; family ' + money(cuts[2].from) + ' → ' + money(cuts[2].to) + '), and Undo puts all three back exactly.</p>'
    + '<p style="margin-top:0"><b>The side income:</b> +' + money(SIDE_AMOUNT) + ' a month — Apply adds a recurring income rule, “Extra side income — 2027 plan”, to <a href="#/bills">Bills &amp; recurring</a>, active and ready to post; Undo removes that rule and no other.</p>'
    + (store.trimApplied ? '<div class="tip"><strong>Trim applied.</strong> The budgets are ' + money(TRIM_TOTAL) + ' a month lower in total — see the Budgets page. The 2027 table above still shows the plan, so the “what-if” stays comparable; Undo restores the three limits exactly.</div>' : '')
    + (store.sideApplied ? '<div class="tip"><strong>Side income applied.</strong> The “Extra side income — 2027 plan” rule is on Bills &amp; recurring at +' + money(SIDE_AMOUNT) + ' a month — post it each month and the extra lands in Transactions. Undo removes the rule.</div>' : '')
    + '</div>';
}

export function renderForecast(state, root) {
  const s = forecastSummary(state);
  const methodBtns = Object.keys(METHOD_LABELS).map((m) =>
    '<button class="btn small' + (s.method === m ? ' primary' : ' ghost') + '" data-fc-method="' + m + '"' + (s.method === m ? ' aria-pressed="true"' : '') + '>' + esc(METHOD_LABELS[m].replace(/ —.*$/, '').replace(/^6-month average$/, '6-month average')) + '</button>'
  ).join(' ');
  const rows = s.rows.map((r) => {
    const over = r.projected > r.budget;
    return '<tr><td><span class="cat-dot" style="background:' + r.cat.color + '"></span><b>' + esc(r.cat.label) + '</b></td>'
      + '<td class="amount">' + money(r.avg) + '</td>'
      + '<td class="amount"><b>' + money(r.projected) + '</b></td>'
      + '<td class="amount">' + money(r.best) + ' – ' + money(r.worst) + '</td>'
      + '<td class="amount">' + money(r.budget) + (over ? ' <span class="pill warn">over plan</span>' : '') + '</td>'
      + '<td class="' + r.confCls + '">' + esc(r.conf) + '</td></tr>';
  }).join('');
  const bars = s.rows.filter((r) => r.projected > 0).sort((a, b) => b.projected - a.projected).slice(0, 8)
    .map((r) => ({ label: r.cat.label.split(' ')[0], value: r.projected, color: r.cat.color }));

  root.innerHTML =
    '<div class="page-head"><div><h1>Forecast — next month, from your own figures</h1><p class="muted">What ' + monthLabel(s.nextKey) + ' will probably cost, worked out from the last six months of this household’s spending. Change a transaction anywhere and this page moves — nothing here is typed in by hand.</p></div>'
    + '<div><button class="btn ghost" id="btn-add-tx">+ Add transaction</button></div></div>'
    + '<div class="card"><h2>How to read the forecast</h2><p style="margin-top:0">' + methodBtns + '</p>'
    + '<p class="muted small">“Trend” fits a straight line through the last six months and reads one month ahead — it catches a category that is creeping up. “6-month average” ignores the direction and takes the mean. “Budget plan” simply asks what the month costs if every limit is spent in full. Switch between them and every figure below recomputes.</p></div>'
    + '<div class="grid kpis" style="margin-top:16px">'
    + '<div class="card kpi good"><div class="kpi-label">Projected income · ' + monthLabel(s.nextKey) + '</div><div class="kpi-value num">' + money(s.projectedIncome) + '</div><div class="kpi-sub">Average of the last 3 months’ income</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Projected spending · ' + monthLabel(s.nextKey) + '</div><div class="kpi-value num">' + money(s.projectedSpend) + '</div><div class="kpi-sub">Across ' + s.rows.length + ' budgeted categories</div></div>'
    + '<div class="card kpi ' + (s.projectedSaved < 0 ? 'warn' : 'good') + '"><div class="kpi-label">Projected month-end</div><div class="kpi-value num">' + money(s.projectedSaved) + '</div><div class="kpi-sub">' + (s.projectedSaved >= 0 ? 'Left over at the end of ' + monthLabel(s.nextKey) : 'More going out than coming in — the plan needs a trim') + '</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">If you keep this pace · 2027</div><div class="kpi-value num">' + money(s.yearlyPace) + '</div><div class="kpi-sub">Saved across a full year at ' + money(s.pace) + ' a month</div></div>'
    + '</div>'
    + '<div class="card" style="margin-top:16px"><h2>Best case / worst case — ' + monthLabel(s.nextKey) + '</h2>'
    + '<p style="margin-top:0">The projection is the middle of the road. Move every category one standard deviation of its last six months either way and the month lands somewhere between <b>' + money(s.bestSaved) + '</b> and <b>' + money(s.worstSaved) + '</b> left over — spending between ' + money(s.bestSpend) + ' and ' + money(s.worstSpend) + ' against ' + money(s.projectedIncome) + ' coming in.</p>'
    + '<div class="grid three"><div><p class="muted small" style="margin:0">Best case — every category a standard deviation under</p><p style="font-size:1.15rem;margin:0"><b class="pos">' + money(s.bestSaved) + ' left</b></p><p class="muted small">Spending ' + money(s.bestSpend) + '</p></div>'
    + '<div><p class="muted small" style="margin:0">Central projection</p><p style="font-size:1.15rem;margin:0"><b>' + money(s.projectedSaved) + ' left</b></p><p class="muted small">Spending ' + money(s.projectedSpend) + '</p></div>'
    + '<div><p class="muted small" style="margin:0">Worst case — every category a standard deviation over</p><p style="font-size:1.15rem;margin:0"><b class="' + (s.worstSaved < 0 ? 'neg' : '') + '">' + money(s.worstSaved) + ' left</b></p><p class="muted small">Spending ' + money(s.worstSpend) + '</p></div></div>'
    + '<p class="muted small">The range is honest about what it is: the jumpiness of the last six months, measured per category. A steady category like Housing barely moves the range; a jumpy one like Kids &amp; school swings it. The table below shows the range category by category — plan the month on the worst case and the best case is a bonus.</p></div>'
    + '<div class="grid two" style="margin-top:16px">'
    + '<div class="card"><h2>Projected spending by category</h2><div class="chart-wrap"><canvas id="chart-forecast" class="chart" height="220"></canvas></div>'
    + '<p class="muted small">Housing is fixed — the bars that can actually move are the ones after it.</p></div>'
    + '<div class="card"><h2>When the emergency fund fills</h2><p style="margin-top:0">' + esc(s.fundLine) + '</p>'
    + '<label>Extra saving per month ($) <input type="number" min="0" step="10" value="' + forecastStore(state).extra + '" data-fc-extra aria-label="Extra saving per month"></label>'
    + '<p class="muted small">Type an extra amount — say the $50 you would save by cancelling one unused subscription — and the date above moves at once. The yearly pace moves with it.</p>'
    + (s.riser && s.riser.rise > 10 ? '<div class="tip"><strong>Watch ' + esc(s.riser.label) + '.</strong> It is projected at ' + money(s.riser.projected) + ' against a six-month average of ' + money(s.riser.avg) + ' — up ' + money(s.riser.rise) + '. If that rise is a one-off (a bill, a repair), ignore it; if it is a habit, set a tighter limit on the Budgets page.</div>' : '<div class="tip good"><strong>No category is running away.</strong> Every projection sits close to its own six-month average — next month looks like the last six.</div>')
    + '</div></div>'
    + '<div class="card" style="margin-top:16px"><h2>Category by category — ' + monthLabel(s.nextKey) + '</h2>'
    + '<p class="muted small" style="margin-top:0">Six-month average, the projection, the range it could land in, and the budget limit side by side. “Steady” means the last six months barely moved, so the projection is worth trusting; “Variable” means the months jumped around, so treat it as a rough guide.</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Category</th><th class="amount">6-mo average</th><th class="amount">Projected</th><th class="amount">Range — best to worst</th><th class="amount">Budget</th><th>Confidence</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<p class="muted small">Projected spending ' + money(s.projectedSpend) + ' · projected income ' + money(s.projectedIncome) + ' · projected month-end ' + money(s.projectedSaved) + '. Method: ' + esc(METHOD_LABELS[s.method]) + '. Add a transaction, change a budget, or switch the method above — the whole page recomputes from your own figures.</p></div>'
    + decemberByCatHTML(state)
    + scenariosCardHTML(state)
    + forecast2027HTML(state, forecastSummary(state, 'trend'))
    + paydayPlanHTML(state, s.projectedIncome);
  const fcCanvas = root.querySelector('#chart-forecast');
  if (fcCanvas && bars.length) drawBars(fcCanvas, bars, { valueLabel: (v) => money0(v) });
}
