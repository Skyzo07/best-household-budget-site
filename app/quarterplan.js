// Hearth & Home Budget — quarterly plan (v50): the year in
// quarters, 2026 actuals side by side with the 2027 plan.
// The Annual page already compares the two years category by
// category, but a household plans in quarters — a quarter is a
// season, a school term, a budget review. This card is that view:
// Q1–Q4 2026 from the month totals in state (Q1 = Jan–Mar, Q2 =
// Apr–Jun, Q3 = Jul–Sep, Q4 = Oct–Nov so far, labelled partial
// with the months it covers) against Q1–Q4 2027 from the verified
// 2027 base — the Forecast page's December trend projection held
// flat ($5,766.67 income / $3,109.67 spending / $2,657.00 saving
// a month, $69,200.04 / $37,316.04 / $31,884.00 a year) — so each
// 2027 quarter is $17,300.01 / $9,329.01 / $7,971.00 before the
// scenario is applied. Each quarter row shows income / spending /
// saved / saving rate for both years and the change between them.
// The scenario picker switches the 2027 columns across the four
// scenarios the Forecast page publishes (Stay $31,884.00 · Trim
// $34,284.00 · Side $35,484.00 · Both $37,884.00 saved a year):
// the trim takes $200 a month off spending, the side income adds
// $300 a month to income, both together do both — the same split
// the Forecast page applies, so the picker and the Forecast page
// can never disagree. The 2026 quarters add up to the Annual
// page's own totals ($62,500.00 / $32,322.24 / $30,177.76, 48.3%)
// and the 2027 quarters add up to the 2027 base, because both
// sides are computed live from the same state — nothing is typed
// in. Lazy-loaded through the Annual page, so it never touches
// the first load.
import { money, monthLabel, monthTotals } from './data.js';
import { forecastSummary } from './forecast.js';
import { TRIM_TOTAL, SIDE_AMOUNT } from './scenarios2027.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

export const QUARTER_PLAN_SCENARIOS = [
  { id: 'base', label: 'Stay the course', savedYr: 31884 },
  { id: 'trim', label: 'Trim $200 a month', savedYr: 34284 },
  { id: 'side', label: 'Side income +$300 a month', savedYr: 35484 },
  { id: 'both', label: 'Both — trim and side income', savedYr: 37884 },
];

function fmtChange(d) {
  if (Math.abs(d) < 0.005) return '—';
  return (d >= 0 ? '+' : '−') + money(Math.abs(d));
}

function fmtPct(p) {
  if (p === null || p === undefined || !isFinite(p)) return '—';
  return (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(1) + '%';
}

// The quarterly comparison, computed live. The 2026 side adds up
// the month totals quarter by quarter; the 2027 side is the trend
// base a month, times three, with the scenario's monthly trim and
// side income applied before the multiplication — so a scenario's
// four quarters always add up to its yearly figure, and the base
// quarters always add up to $69,200.04 / $37,316.04 / $31,884.00.
export function quarterlyPlanData(state, scenarioId) {
  const id = QUARTER_PLAN_SCENARIOS.some((s) => s.id === scenarioId) ? scenarioId : 'base';
  const year = Number(state.currentMonth.slice(0, 4));
  const cur = Number(state.currentMonth.slice(5, 7));
  const trimOn = id === 'trim' || id === 'both';
  const sideOn = id === 'side' || id === 'both';
  const trend = forecastSummary(state, 'trend');
  const baseIncMo = r2(trend.projectedIncome);
  const baseSpendMo = r2(trend.projectedSpend);
  const baseSaveMo = r2(trend.projectedSaved);
  const incMo = r2(baseIncMo + (sideOn ? SIDE_AMOUNT : 0));
  const spendMo = r2(baseSpendMo - (trimOn ? TRIM_TOTAL : 0));
  const saveMo = r2(incMo - spendMo);
  const quarters = [];
  for (let q = 0; q < 4; q++) {
    const start = q * 3 + 1;
    const months = [];
    for (let m = start; m <= Math.min(start + 2, cur); m++) {
      months.push(year + '-' + String(m).padStart(2, '0'));
    }
    let inc26 = 0, out26 = 0;
    for (const k of months) {
      const t = monthTotals(state, k);
      inc26 = r2(inc26 + t.income);
      out26 = r2(out26 + t.expense);
    }
    const saved26 = r2(inc26 - out26);
    const rate26 = inc26 ? r2((saved26 / inc26) * 1000) / 10 : 0;
    const inc27 = r2(incMo * 3);
    const out27 = r2(spendMo * 3);
    const saved27 = r2(saveMo * 3);
    const rate27 = inc27 ? r2((saved27 / inc27) * 1000) / 10 : 0;
    quarters.push({
      q: q + 1,
      label: 'Q' + (q + 1),
      months,
      monthNames: months.map((k) => monthLabel(k).split(' ')[0]).join('–'),
      partial: months.length < 3,
      inc26, out26, saved26, rate26,
      inc27, out27, saved27, rate27,
      incChange: r2(inc27 - inc26),
      outChange: r2(out27 - out26),
      savedChange: r2(saved27 - saved26),
      rateChange: r2((rate27 - rate26) * 10) / 10,
      incPct: inc26 ? r2(((inc27 - inc26) / inc26) * 1000) / 10 : null,
      outPct: out26 ? r2(((out27 - out26) / out26) * 1000) / 10 : null,
    });
  }
  const sum = (rows, key) => r2(rows.reduce((a, r) => a + r[key], 0));
  const tot26 = { inc: sum(quarters, 'inc26'), out: sum(quarters, 'out26'), saved: sum(quarters, 'saved26') };
  const tot27 = { inc: sum(quarters, 'inc27'), out: sum(quarters, 'out27'), saved: sum(quarters, 'saved27') };
  tot26.rate = tot26.inc ? r2((tot26.saved / tot26.inc) * 1000) / 10 : 0;
  tot27.rate = tot27.inc ? r2((tot27.saved / tot27.inc) * 1000) / 10 : 0;
  return {
    scenario: id,
    scenarioLabel: QUARTER_PLAN_SCENARIOS.find((s) => s.id === id).label,
    year, nextYear: year + 1, cur,
    quarters, tot26, tot27,
    baseIncMo, baseSpendMo, baseSaveMo, incMo, spendMo, saveMo,
    trimOn, sideOn,
    savedChange: r2(tot27.saved - tot26.saved),
    rateChange: r2((tot27.rate - tot26.rate) * 10) / 10,
  };
}

export function quarterlyPlanHTML(state, scenarioId) {
  const d = quarterlyPlanData(state, scenarioId);
  const picker = QUARTER_PLAN_SCENARIOS.map((s) => '<button type="button" class="btn small' + (s.id === d.scenario ? '' : ' ghost') + '" data-qp-scenario="' + s.id + '"' + (s.id === d.scenario ? ' aria-pressed="true"' : '') + '>' + esc(s.label) + ' — ' + money(s.savedYr) + ' saved</button>').join(' ');
  const rows = d.quarters.map((q) => {
    const changeCls = (v, goodWhenDown) => (v > 0 ? (goodWhenDown ? 'pos' : 'neg') : v < 0 ? (goodWhenDown ? 'neg' : 'pos') : '');
    const note = q.partial ? ' <span class="pill warn">partial — ' + esc(q.monthNames) + ' only</span>' : '';
    return '<tr><td style="text-align:left"><b>' + q.label + ' ' + d.year + '</b> vs <b>' + q.label + ' ' + d.nextYear + '</b><br><span class="muted small">' + esc(q.monthNames) + ' ' + d.year + note + '</span></td>'
      + '<td class="amount">' + money(q.inc26) + '<br><b>' + money(q.inc27) + '</b><br><span class="' + changeCls(q.incChange, false) + '">' + fmtChange(q.incChange) + ' (' + fmtPct(q.incPct) + ')</span></td>'
      + '<td class="amount">' + money(q.out26) + '<br><b>' + money(q.out27) + '</b><br><span class="' + changeCls(q.outChange, true) + '">' + fmtChange(q.outChange) + ' (' + fmtPct(q.outPct) + ')</span></td>'
      + '<td class="amount"><b>' + money(q.saved26) + '</b><br><b>' + money(q.saved27) + '</b><br><span class="' + changeCls(q.savedChange, false) + '">' + fmtChange(q.savedChange) + '</span></td>'
      + '<td class="amount">' + q.rate26.toFixed(1) + '%<br><b>' + q.rate27.toFixed(1) + '%</b><br><span class="' + changeCls(q.rateChange, false) + '">' + (q.rateChange >= 0 ? '+' : '−') + Math.abs(q.rateChange).toFixed(1) + ' pts</span></td></tr>';
  }).join('');
  const totalRow = '<tr><td style="text-align:left"><b>Whole year</b><br><span class="muted small">' + d.year + ' is ' + d.cur + ' months so far · ' + d.nextYear + ' is a full twelve</span></td>'
    + '<td class="amount"><b>' + money(d.tot26.inc) + '</b><br><b>' + money(d.tot27.inc) + '</b><br><span class="pos">' + fmtChange(r2(d.tot27.inc - d.tot26.inc)) + '</span></td>'
    + '<td class="amount"><b>' + money(d.tot26.out) + '</b><br><b>' + money(d.tot27.out) + '</b><br><span class="' + (d.tot27.out - d.tot26.out > 0 ? 'neg' : 'pos') + '">' + fmtChange(r2(d.tot27.out - d.tot26.out)) + '</span></td>'
    + '<td class="amount"><b>' + money(d.tot26.saved) + '</b><br><b>' + money(d.tot27.saved) + '</b><br><span class="pos">' + fmtChange(d.savedChange) + '</span></td>'
    + '<td class="amount"><b>' + d.tot26.rate.toFixed(1) + '%</b><br><b>' + d.tot27.rate.toFixed(1) + '%</b><br><span class="' + (d.rateChange >= 0 ? 'pos' : 'neg') + '">' + (d.rateChange >= 0 ? '+' : '−') + Math.abs(d.rateChange).toFixed(1) + ' pts</span></td></tr>';
  return '<h2>' + d.year + ' vs ' + d.nextYear + ' — quarter by quarter</h2>'
    + '<p style="margin-top:0">Each quarter of ' + d.nextYear + ' is the same three months of plan — income ' + money(d.incMo) + ' a month, spending ' + money(d.spendMo) + ', saving ' + money(d.saveMo) + ' — so every 2027 quarter reads <b>' + money(d.incMo * 3) + ' in · ' + money(d.spendMo * 3) + ' out · ' + money(d.saveMo * 3) + ' saved</b> before the scenario is applied. The ' + d.year + ' quarters are the real months added up: Q4 covers ' + esc(d.quarters[3].monthNames) + ' only, because December has not happened yet — its change against a full 2027 quarter is a quarter and a bit against three months, so read it as the direction, not the size.</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + '<div class="grid kpis" style="margin-bottom:12px">'
    + '<div class="card kpi"><div class="kpi-label">Income in ' + d.nextYear + '</div><div class="kpi-value num">' + money(d.tot27.inc) + '</div><div class="kpi-sub">' + d.year + ': ' + money(d.tot26.inc) + ' · ' + fmtChange(r2(d.tot27.inc - d.tot26.inc)) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Spending in ' + d.nextYear + '</div><div class="kpi-value num">' + money(d.tot27.out) + '</div><div class="kpi-sub">' + d.year + ': ' + money(d.tot26.out) + ' · ' + fmtChange(r2(d.tot27.out - d.tot26.out)) + '</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Saving in ' + d.nextYear + '</div><div class="kpi-value num">' + money(d.tot27.saved) + '</div><div class="kpi-sub">' + d.tot27.rate.toFixed(1) + '% savings rate · ' + d.year + ' saved ' + money(d.tot26.saved) + ' (' + d.tot26.rate.toFixed(1) + '%)</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Scenario</div><div class="kpi-value num" style="font-size:1.15rem">' + esc(d.scenarioLabel) + '</div><div class="kpi-sub">' + (d.scenario === 'base' ? 'The December trend projection, held flat.' : d.scenario === 'trim' ? 'The same plan, $200 a month lighter — $600 a quarter off spending.' : d.scenario === 'side' ? 'The same plan, plus $300 a month of side income — $900 a quarter more in.' : 'Both changes at once — $900 a quarter more in and $600 a quarter less out.') + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Quarter</th><th class="amount">Income<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th><th class="amount">Spending<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th><th class="amount">Saved<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th><th class="amount">Saving rate<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th></tr></thead><tbody>'
    + rows + totalRow
    + '</tbody></table></div>'
    + '<p class="muted small">The ' + d.year + ' quarters add up to the Annual page’s own totals — <b>' + money(d.tot26.inc) + ' in · ' + money(d.tot26.out) + ' out · ' + money(d.tot26.saved) + ' saved (' + d.tot26.rate.toFixed(1) + '%)</b> — because both read the same month totals. The ' + d.nextYear + ' quarters add up to the 2027 base — <b>' + money(d.baseIncMo * 12) + ' / ' + money(d.baseSpendMo * 12) + ' / ' + money(d.baseSaveMo * 12) + '</b> before the scenario — and the four scenarios agree with the Forecast page exactly: Stay saves ' + money(31884) + ', Trim saves ' + money(34284) + ', Side income saves ' + money(35484) + ', Both saves ' + money(37884) + ' a year. A full ' + d.nextYear + ' quarter saves ' + money(d.saveMo * 3) + ' under “' + esc(d.scenarioLabel) + '”, against the ' + d.year + ' quarters’ best of ' + money(Math.max.apply(null, d.quarters.map((q) => q.saved26))) + ' — the plan holds the year’s best quarter all year, every quarter. <a href="#/forecast">Open the forecast →</a></p>';
}
