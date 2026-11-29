// Hearth & Home Budget — half-year plan (v54): the year in
// halves, 2026 actuals side by side with the 2027 plan. A household
// plans in quarters, but it *reviews* in halves — the mid-year
// review and the year-end review are the two moments the whole
// budget gets a proper look. This card is that view: H1 and H2
// 2026 against H1 and H2 2027, each half income / spending / saved /
// saving rate for both years plus the change between them.
//
// Nothing here is typed in: every half is the sum of its two
// quarters from quarterlyPlanData (H1 = Q1+Q2, H2 = Q3+Q4), so the
// halves can never disagree with the quarter-by-quarter card above
// them, and both halves together always add up to the Annual page's
// own year totals. The scenario picker on the quarterly card drives
// this card too — the same scenario switches the 2027 half-year
// columns the same way it switches the quarterly columns — because
// annual.js re-renders both cards on one picker press.
//
// H2 2026 is partial: Q3 is a full three months (Jul–Sep) but Q4
// covers Oct–Nov only, so H2 2026 is five months, Jul–Nov. Its
// change against a full 2027 half is the direction, not the size —
// the same like-for-like caveat the quarterly card states.
import { money, monthLabel } from './data.js';
import { quarterlyPlanData } from './quarterplan.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtChange(d) {
  if (Math.abs(d) < 0.005) return '—';
  return (d >= 0 ? '+' : '−') + money(Math.abs(d));
}

function fmtPct(p) {
  if (p === null || p === undefined || !isFinite(p)) return '—';
  return (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(1) + '%';
}

function shortName(key) {
  return monthLabel(key).split(' ')[0].slice(0, 3);
}

// One half, built by adding its two quarters. Rates and changes
// are recomputed from the summed halves, never averaged from the
// quarter rates — a rate of rates would not add up.
function buildHalf(n, qA, qB, year, nextYear) {
  const months = qA.months.concat(qB.months);
  const inc26 = r2(qA.inc26 + qB.inc26);
  const out26 = r2(qA.out26 + qB.out26);
  const saved26 = r2(inc26 - out26);
  const rate26 = inc26 ? r2((saved26 / inc26) * 1000) / 10 : 0;
  const inc27 = r2(qA.inc27 + qB.inc27);
  const out27 = r2(qA.out27 + qB.out27);
  const saved27 = r2(inc27 - out27);
  const rate27 = inc27 ? r2((saved27 / inc27) * 1000) / 10 : 0;
  const stronger = qA.saved26 >= qB.saved26 ? qA : qB;
  const weaker = qA.saved26 >= qB.saved26 ? qB : qA;
  return {
    h: n,
    label: 'H' + n,
    months,
    monthNames: months.length ? shortName(months[0]) + '–' + shortName(months[months.length - 1]) : '',
    partial: qA.partial || qB.partial,
    inc26, out26, saved26, rate26,
    inc27, out27, saved27, rate27,
    incChange: r2(inc27 - inc26),
    outChange: r2(out27 - out26),
    savedChange: r2(saved27 - saved26),
    rateChange: r2((rate27 - rate26) * 10) / 10,
    incPct: inc26 ? r2(((inc27 - inc26) / inc26) * 1000) / 10 : null,
    outPct: out26 ? r2(((out27 - out26) / out26) * 1000) / 10 : null,
    strongerQ: stronger.label,
    strongerSaved: stronger.saved26,
    weakerQ: weaker.label,
    weakerSaved: weaker.saved26,
  };
}

// The half-year comparison, computed live from the quarterly plan.
// The totals are the quarterly plan's own totals, so the halves
// and the quarters agree by construction.
export function halfYearData(state, scenarioId) {
  const qp = quarterlyPlanData(state, scenarioId);
  const halves = [
    buildHalf(1, qp.quarters[0], qp.quarters[1], qp.year, qp.nextYear),
    buildHalf(2, qp.quarters[2], qp.quarters[3], qp.year, qp.nextYear),
  ];
  const sum = (rows, key) => r2(rows.reduce((a, r) => a + r[key], 0));
  return {
    scenario: qp.scenario,
    scenarioLabel: qp.scenarioLabel,
    year: qp.year,
    nextYear: qp.nextYear,
    cur: qp.cur,
    halves,
    tot26: qp.tot26,
    tot27: qp.tot27,
    savedChange: qp.savedChange,
    rateChange: qp.rateChange,
    sumCheck: {
      inc26: sum(halves, 'inc26'), out26: sum(halves, 'out26'), saved26: sum(halves, 'saved26'),
      inc27: sum(halves, 'inc27'), out27: sum(halves, 'out27'), saved27: sum(halves, 'saved27'),
    },
  };
}

export function halfYearHTML(state, scenarioId) {
  const d = halfYearData(state, scenarioId);
  const rows = d.halves.map((h) => {
    const changeCls = (v, goodWhenDown) => (v > 0 ? (goodWhenDown ? 'pos' : 'neg') : v < 0 ? (goodWhenDown ? 'neg' : 'pos') : '');
    const note = h.partial ? ' <span class="pill warn">partial — ' + esc(h.monthNames) + ' only</span>' : '';
    const inside = h.strongerQ + ' was the stronger quarter (' + money(h.strongerSaved) + ' saved vs ' + h.weakerQ + '’s ' + money(h.weakerSaved) + ')';
    return '<tr><td style="text-align:left"><b>' + h.label + ' ' + d.year + '</b> vs <b>' + h.label + ' ' + d.nextYear + '</b><br><span class="muted small">' + esc(h.monthNames) + ' ' + d.year + note + '<br>' + esc(inside) + '</span></td>'
      + '<td class="amount">' + money(h.inc26) + '<br><b>' + money(h.inc27) + '</b><br><span class="' + changeCls(h.incChange, false) + '">' + fmtChange(h.incChange) + ' (' + fmtPct(h.incPct) + ')</span></td>'
      + '<td class="amount">' + money(h.out26) + '<br><b>' + money(h.out27) + '</b><br><span class="' + changeCls(h.outChange, true) + '">' + fmtChange(h.outChange) + ' (' + fmtPct(h.outPct) + ')</span></td>'
      + '<td class="amount"><b>' + money(h.saved26) + '</b><br><b>' + money(h.saved27) + '</b><br><span class="' + changeCls(h.savedChange, false) + '">' + fmtChange(h.savedChange) + '</span></td>'
      + '<td class="amount">' + h.rate26.toFixed(1) + '%<br><b>' + h.rate27.toFixed(1) + '%</b><br><span class="' + changeCls(h.rateChange, false) + '">' + (h.rateChange >= 0 ? '+' : '−') + Math.abs(h.rateChange).toFixed(1) + ' pts</span></td></tr>';
  }).join('');
  const totalRow = '<tr><td style="text-align:left"><b>Whole year</b><br><span class="muted small">' + d.year + ' is ' + d.cur + ' months so far · ' + d.nextYear + ' is a full twelve</span></td>'
    + '<td class="amount"><b>' + money(d.tot26.inc) + '</b><br><b>' + money(d.tot27.inc) + '</b><br><span class="pos">' + fmtChange(r2(d.tot27.inc - d.tot26.inc)) + '</span></td>'
    + '<td class="amount"><b>' + money(d.tot26.out) + '</b><br><b>' + money(d.tot27.out) + '</b><br><span class="' + (d.tot27.out - d.tot26.out > 0 ? 'neg' : 'pos') + '">' + fmtChange(r2(d.tot27.out - d.tot26.out)) + '</span></td>'
    + '<td class="amount"><b>' + money(d.tot26.saved) + '</b><br><b>' + money(d.tot27.saved) + '</b><br><span class="pos">' + fmtChange(d.savedChange) + '</span></td>'
    + '<td class="amount"><b>' + d.tot26.rate.toFixed(1) + '%</b><br><b>' + d.tot27.rate.toFixed(1) + '%</b><br><span class="' + (d.rateChange >= 0 ? 'pos' : 'neg') + '">' + (d.rateChange >= 0 ? '+' : '−') + Math.abs(d.rateChange).toFixed(1) + ' pts</span></td></tr>';
  const h2 = d.halves[1];
  return '<h2>' + d.year + ' vs ' + d.nextYear + ' — half by half</h2>'
    + '<p style="margin-top:0">The mid-year review and the year-end review, side by side. Each half of ' + d.nextYear + ' is two quarters of plan — <b>' + money(d.halves[0].inc27) + ' in · ' + money(d.halves[0].out27) + ' out · ' + money(d.halves[0].saved27) + ' saved</b> a half under “' + esc(d.scenarioLabel) + '” — and the ' + d.year + ' halves are the real months added up: H1 is the full first six months, H2 is ' + esc(h2.monthNames) + ' only, because December has not happened yet. Showing the <b>' + esc(d.scenarioLabel) + '</b> scenario — switch it on the quarter-by-quarter card above and both cards move together.</p>'
    + '<div class="grid kpis" style="margin-bottom:12px">'
    + '<div class="card kpi"><div class="kpi-label">First half ' + d.year + ' saved</div><div class="kpi-value num">' + money(d.halves[0].saved26) + '</div><div class="kpi-sub">' + d.halves[0].rate26.toFixed(1) + '% of ' + money(d.halves[0].inc26) + ' in · ' + d.nextYear + ' H1 plans ' + money(d.halves[0].saved27) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Second half ' + d.year + ' saved</div><div class="kpi-value num">' + money(d.halves[1].saved26) + '</div><div class="kpi-sub">' + d.halves[1].rate26.toFixed(1) + '% of ' + money(d.halves[1].inc26) + ' in · ' + d.nextYear + ' H2 plans ' + money(d.halves[1].saved27) + ' · partial, ' + esc(h2.monthNames) + ' only</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Which half saved more</div><div class="kpi-value num">' + esc(d.halves[0].saved26 >= d.halves[1].saved26 ? 'First half' : 'Second half') + '</div><div class="kpi-sub">H1 ' + money(d.halves[0].saved26) + ' vs H2 ' + money(d.halves[1].saved26) + ' — ' + money(Math.abs(d.halves[0].saved26 - d.halves[1].saved26)) + ' between them, before December lands</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Scenario</div><div class="kpi-value num" style="font-size:1.15rem">' + esc(d.scenarioLabel) + '</div><div class="kpi-sub">' + d.nextYear + ' saves ' + money(d.tot27.saved) + ' under this scenario, against ' + money(d.tot26.saved) + ' so far in ' + d.year + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Half</th><th class="amount">Income<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th><th class="amount">Spending<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th><th class="amount">Saved<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th><th class="amount">Saving rate<br><span class="muted small">' + d.year + ' · ' + d.nextYear + ' · change</span></th></tr></thead><tbody>'
    + rows + totalRow
    + '</tbody></table></div>'
    + '<p class="muted small">The two halves add up to the Annual page’s own totals — <b>' + money(d.tot26.inc) + ' in · ' + money(d.tot26.out) + ' out · ' + money(d.tot26.saved) + ' saved (' + d.tot26.rate.toFixed(1) + '%)</b> in ' + d.year + ' — because both read the same month totals through the quarterly plan. H2 ' + d.year + ' is five months, not six: Q3 is full (Jul–Sep) and Q4 is Oct–Nov only, so its change against a full ' + d.nextYear + ' half is a five-month half against six — read it as the direction, not the size. December, when it lands, goes into H2 and this card moves with it. <a href="#/forecast">Open the forecast →</a></p>';
}
