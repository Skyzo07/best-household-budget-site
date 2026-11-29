// Hearth & Home Budget — 2027 month by month (v47): the four
// 2027 scenarios from the Forecast page's scenarios card, laid out
// as a twelve-month table instead of one yearly row. Every month
// shows the income, the spending, what is saved, the saving added
// up so far in 2027, and the projected net worth. Nothing here is
// typed in by hand: the monthly figures come from
// buildScenarios2027 (the same builder the scenarios card uses),
// so the yearly totals on this table and the card's rows agree
// exactly, and the December 2026 opening row is the Forecast
// page's own trend projection (income $5,766.67, spending
// $3,109.67, month-end $2,657.00).
//
// The net-worth column needs one convention stated plainly. The
// table starts from today's net worth ($20,077.76) and adds
// December 2026's projected $2,657.00 month-end first, so the year
// opens at $22,734.76 — and January 2027 is the month the $25,000
// net-worth target is crossed, the same month the Net worth page
// and the scenarios card give. That is why this table's December
// 2027 net worth sits exactly $2,657.00 above the scenarios card's
// "Net worth Dec 2027": the card adds twelve months of saving to
// today's net worth (December 2026 through November 2027), while
// this table adds the calendar year January-December 2027 on top
// of December 2026's projected month-end. Same arithmetic,
// different start date — the note on the page says so, so the two
// figures can never be mistaken for a disagreement.
//
// The scenario picker switches the whole table: Stay the course,
// Trim $200 a month, Side income +$300 a month, or Both. The pick
// lives in this module (like the goal-timeline picker), so it
// survives a re-render of the Forecast page. Lazy-loaded through
// forecast.js, so it never touches the first load.
import { money, monthLabel, shiftMonth, networthSummary } from './data.js';
import { buildScenarios2027 } from './scenarios2027.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

export const FORECAST2027_SCENARIOS = ['base', 'trim', 'side', 'both'];

// The picker selection lives here, in module state — it is a
// view choice, not saved data, so a reload goes back to Stay the
// course and nothing in state disagrees with it.
let selected = 'base';
export function selectedScenario() { return selected; }
export function setSelectedScenario(id) {
  if (FORECAST2027_SCENARIOS.includes(id)) selected = id;
  return selected;
}

// The whole table, computed live: the opening (today's net worth
// plus December 2026's projected month-end), one row per month of
// 2027 for the chosen scenario, the year totals, and the month
// the net-worth target is crossed. The trend argument is the
// December trend projection forecastSummary(state, 'trend') —
// passed in from forecast.js so this module never imports it back.
export function forecast2027Summary(state, trend) {
  const nw = networthSummary(state);
  const sc = buildScenarios2027(state, {
    income: trend.projectedIncome,
    spend: trend.projectedSpend,
    saved: trend.projectedSaved,
  });
  const openingNet = r2(nw.net + trend.projectedSaved);
  const decKey = shiftMonth(state.currentMonth, 1);
  const scenarios = {};
  for (const row of sc.rows) {
    let cum = 0;
    let hitKey = null;
    const months = [];
    for (let m = 0; m < 12; m++) {
      const key = '2027-' + String(m + 1).padStart(2, '0');
      cum = r2(cum + row.savedMo);
      const netWorth = r2(openingNet + cum);
      if (hitKey === null && netWorth >= sc.target) hitKey = key;
      months.push({
        key, label: monthLabel(key),
        income: row.incomeMo, spend: row.spendMo, saved: row.savedMo,
        cum, netWorth, hit: hitKey === key,
      });
    }
    scenarios[row.id] = {
      id: row.id, label: row.label,
      incomeMo: row.incomeMo, spendMo: row.spendMo, savedMo: row.savedMo,
      incomeYr: row.incomeYr, spendYr: row.spendYr, savedYr: row.savedYr,
      extraYr: row.extraYr, months, hitKey,
      netWorthEnd: r2(openingNet + row.savedYr),
      cardNetWorthEnd: row.netWorthEnd,
    };
  }
  return {
    scenarios,
    selected: scenarios[selected] || scenarios.base,
    target: sc.target, net: nw.net, gap: sc.gap,
    openingNet, decKey, decLabel: monthLabel(decKey),
    decIncome: trend.projectedIncome, decSpend: trend.projectedSpend, decSaved: trend.projectedSaved,
  };
}

export function forecast2027HTML(state, trend) {
  const s = forecast2027Summary(state, trend);
  const cur = s.selected;
  const picker = FORECAST2027_SCENARIOS.map((id) => {
    const sc = s.scenarios[id];
    return '<button class="btn small' + (cur.id === id ? ' primary' : ' ghost') + '" data-f27-scenario="' + id + '"' + (cur.id === id ? ' aria-pressed="true"' : '') + '>' + esc(sc.label) + '</button>';
  }).join(' ');
  const rows = cur.months.map((m) => {
    return '<tr data-f27-month="' + m.key + '"' + (m.hit ? ' class="hit-row"' : '') + '><td><b>' + esc(m.label) + '</b>' + (m.hit ? ' <span class="pill">target hit ✓</span>' : '') + '</td>'
      + '<td class="amount">' + money(m.income) + '</td>'
      + '<td class="amount">' + money(m.spend) + '</td>'
      + '<td class="amount"><b>' + money(m.saved) + '</b></td>'
      + '<td class="amount">' + money(m.cum) + '</td>'
      + '<td class="amount"><b>' + money(m.netWorth) + '</b></td></tr>';
  }).join('');
  const hitLine = cur.hitKey
    ? 'The <b>' + money(s.target) + '</b> net-worth target is crossed in <b>' + esc(monthLabel(cur.hitKey)) + '</b> — net worth ' + money((cur.months.find((m) => m.key === cur.hitKey) || {}).netWorth || 0) + ' that month, up from ' + money(s.net) + ' today.'
    : 'At this pace the ' + money(s.target) + ' net-worth target is not crossed in 2027.';
  return '<div class="card" id="forecast-2027" style="margin-top:16px"><h2>2027 month by month — ' + esc(cur.label) + '</h2>'
    + '<p style="margin-top:0">' + picker + '</p>'
    + '<p class="muted small" style="margin-top:0">The same four scenarios as the card above, month by month. Income, spending and saving are held flat at the December trend projection — the trim takes $200 a month off spending, the side income adds $300 a month, both together add $500 a month to what is saved. Pick another scenario and every row below recomputes.</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Month</th><th class="amount">Income</th><th class="amount">Spending</th><th class="amount">Saved</th><th class="amount">Saved in 2027 so far</th><th class="amount">Projected net worth</th></tr></thead><tbody>'
    + '<tr class="opening-row"><td><b>' + esc(s.decLabel) + ' — projected</b></td>'
    + '<td class="amount">' + money(s.decIncome) + '</td>'
    + '<td class="amount">' + money(s.decSpend) + '</td>'
    + '<td class="amount">' + money(s.decSaved) + '</td>'
    + '<td class="amount muted">opening</td>'
    + '<td class="amount"><b>' + money(s.openingNet) + '</b></td></tr>'
    + rows
    + '<tr><td><b>2027 total</b></td><td class="amount"><b>' + money(cur.incomeYr) + '</b></td><td class="amount"><b>' + money(cur.spendYr) + '</b></td><td class="amount"><b>' + money(cur.savedYr) + '</b></td><td class="amount"><b>' + money(cur.savedYr) + '</b></td><td class="amount"><b>' + money(cur.netWorthEnd) + '</b></td></tr>'
    + '</tbody></table></div>'
    + '<p style="margin:12px 0 0">' + hitLine + '</p>'
    + '<p class="muted small">Opening: net worth today ' + money(s.net) + ' plus December 2026’s projected ' + money(s.decSaved) + ' month-end = <b>' + money(s.openingNet) + '</b> at the end of ' + esc(s.decLabel) + '. The year then adds ' + money(cur.savedMo) + ' a month — ' + money(cur.savedYr) + ' across 2027 — ending at <b>' + money(cur.netWorthEnd) + '</b>. That is ' + money(r2(cur.netWorthEnd - cur.cardNetWorthEnd)) + ' above the scenarios card’s “Net worth Dec 2027” (' + money(cur.cardNetWorthEnd) + '): the card adds twelve months of saving to today’s net worth, while this table adds the calendar year on top of December’s projected month-end. Same arithmetic, different start date — the Annual page’s 2027 projection (' + money(cur.incomeYr) + ' in, ' + money(cur.spendYr) + ' out, ' + money(cur.savedYr) + ' saved) agrees with the totals row above.</p>'
    + '<p class="muted small" style="margin:0">Stay the course saves ' + money(s.scenarios.base.savedYr) + ' in 2027; the trim saves ' + money(s.scenarios.trim.savedYr) + ' (+' + money(s.scenarios.trim.extraYr) + '), the side income ' + money(s.scenarios.side.savedYr) + ' (+' + money(s.scenarios.side.extraYr) + '), both together ' + money(s.scenarios.both.savedYr) + ' (+' + money(s.scenarios.both.extraYr) + '). Every scenario crosses the ' + money(s.target) + ' target in ' + esc(s.scenarios.base.hitKey ? monthLabel(s.scenarios.base.hitKey) : '—') + ' — what differs is where the year ends.</p></div>';
}
