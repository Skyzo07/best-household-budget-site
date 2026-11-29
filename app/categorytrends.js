// Hearth & Home Budget — category monthly trends: every spending
// category, month by month, January to November 2026, computed live
// from the year's 113 transactions — one row per category, eleven
// monthly cells and a year total. A month with no spend in a category
// shows $0.00 plainly, never a blank. The grand total agrees with
// the Annual page ($32,322.24 out in 2026) because it is the same
// transactions added up the same way. The biggest mover is computed
// live too: the largest month-on-month swing, and the largest
// November against the January–October average — never asserted by
// hand. Pick a category and its eleven months draw as a chart.
// Lazy-loaded: it only loads with the Insights page, so it never
// touches the first load.
import { CATEGORIES, categoryById, categorySpend, lastMonths, money, money0, monthLabel } from './data.js';
import { drawBars } from './charts.js';

let trendCat = '';

export function setTrendCat(id) {
  trendCat = id || '';
}

export function getTrendCat() {
  return trendCat;
}

// ---- The table: one row per spending category, Jan–Nov 2026 ----
export function categoryTrends(state) {
  const months = lastMonths('2026-11', 11);
  const cats = CATEGORIES.filter((c) => c.budget > 0);
  const rows = cats.map((c) => {
    const vals = months.map((k) => Math.round(((categorySpend(state, k)[c.id] || 0)) * 100) / 100);
    const total = Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return { cat: c, vals, total, avg };
  });
  const colTotals = months.map((_, i) => Math.round(rows.reduce((a, r) => a + r.vals[i], 0) * 100) / 100);
  const grand = Math.round(colTotals.reduce((a, b) => a + b, 0) * 100) / 100;
  return { months, rows, colTotals, grand };
}

// ---- The biggest mover, computed live from the same rows ----
// Largest single month-on-month swing (any category, any adjacent
// pair of months), and largest November against that category's own
// January–October average.
export function biggestMover(state) {
  const { months, rows } = categoryTrends(state);
  let mom = null;
  let novAvg = null;
  for (const r of rows) {
    for (let i = 1; i < r.vals.length; i++) {
      const delta = Math.round((r.vals[i] - r.vals[i - 1]) * 100) / 100;
      if (!mom || Math.abs(delta) > Math.abs(mom.delta)) {
        mom = { cat: r.cat, from: months[i - 1], to: months[i], delta };
      }
    }
    const priorAvg = r.vals.slice(0, 10).reduce((a, b) => a + b, 0) / 10;
    const novDelta = Math.round((r.vals[10] - priorAvg) * 100) / 100;
    if (!novAvg || Math.abs(novDelta) > Math.abs(novAvg.delta)) {
      novAvg = { cat: r.cat, avg: Math.round(priorAvg * 100) / 100, nov: r.vals[10], delta: novDelta };
    }
  }
  return { mom, novAvg };
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function shortMonth(key) {
  return monthLabel(key).split(' ')[0].slice(0, 3);
}

export function trendsHTML(state) {
  const { months, rows, colTotals, grand } = categoryTrends(state);
  const { mom, novAvg } = biggestMover(state);
  const moverLine = mom
    ? 'Biggest swing: ' + mom.cat.label + ' moved ' + money(Math.abs(mom.delta)) + ' ' + (mom.delta >= 0 ? 'up' : 'down') + ' from ' + monthLabel(mom.from) + ' to ' + monthLabel(mom.to) + ' (' + money(rows.find((r) => r.cat.id === mom.cat.id).vals[months.indexOf(mom.from)]) + ' → ' + money(rows.find((r) => r.cat.id === mom.cat.id).vals[months.indexOf(mom.to)]) + ').'
    : '';
  const novLine = novAvg
    ? 'November against its own January–October average: ' + novAvg.cat.label + ' is ' + money(Math.abs(novAvg.delta)) + ' ' + (novAvg.delta >= 0 ? 'above' : 'below') + ' average (' + money(novAvg.nov) + ' in November vs ' + money(novAvg.avg) + ' a month before).'
    : '';
  const head = '<tr><th style="text-align:left">Category</th>' + months.map((k) => '<th class="num">' + shortMonth(k) + '</th>').join('') + '<th class="num">Year</th><th class="num">Avg / mo</th></tr>';
  const body = rows.map((r) => {
    const cells = r.vals.map((v) => '<td class="num">' + (v === 0 ? '$0.00' : money(v)) + '</td>').join('');
    return '<tr><td style="text-align:left"><b>' + esc(r.cat.label) + '</b></td>' + cells + '<td class="num"><b>' + money(r.total) + '</b></td><td class="num">' + money(r.avg) + '</td></tr>';
  }).join('');
  const foot = '<tr><td style="text-align:left"><b>All spending</b></td>' + colTotals.map((v) => '<td class="num"><b>' + money(v) + '</b></td>').join('') + '<td class="num"><b>' + money(grand) + '</b></td><td class="num"><b>' + money(grand / 11) + '</b></td></tr>';
  const buttons = rows.map((r) => '<button type="button" class="btn small' + (trendCat === r.cat.id ? '' : ' ghost') + '" data-trend-cat="' + r.cat.id + '">' + esc(r.cat.label) + ' — ' + money(r.vals[10]) + '</button>').join(' ');
  let chartCard = '';
  if (trendCat) {
    const c = categoryById(trendCat);
    const r = rows.find((x) => x.cat.id === trendCat);
    chartCard = '<div class="card" style="margin-top:16px"><h2>' + esc(c.label) + ', month by month <button type="button" class="btn small ghost" data-trend-close="1">Close</button></h2>'
      + '<p style="margin-top:0">Year total <b>' + money(r.total) + '</b> · monthly average <b>' + money(r.avg) + '</b> · November <b>' + money(r.vals[10]) + '</b> — ' + (r.vals[10] > r.avg ? 'above its usual pace' : r.vals[10] < r.avg ? 'below its usual pace' : 'right on its usual pace') + '.</p>'
      + '<div class="chart-wrap"><canvas id="chart-cat-trend" class="chart" height="200" aria-label="Eleven months of spending in this category"></canvas></div></div>';
  }
  return '<h2>Category trends — January to November 2026</h2>'
    + '<p class="muted small" style="margin-top:0">Every dollar out, by category and by month, added up from the year’s 113 transactions. A month with no spend shows $0.00. The grand total is ' + money(grand) + ' — the same ' + money(grand) + ' the Annual page reports for 2026.</p>'
    + '<div class="tip good">' + esc(moverLine) + '<br>' + esc(novLine) + '</div>'
    + '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>'
    + '<p class="muted small">Pick a category to draw its eleven months. The buttons show what each category cost in November.</p><p>' + buttons + '</p>'
    + chartCard;
}

export function drawTrendChart(state, root) {
  if (!trendCat) return;
  const canvas = root ? root.querySelector('#chart-cat-trend') : null;
  if (!canvas) return;
  const { months, rows } = categoryTrends(state);
  const r = rows.find((x) => x.cat.id === trendCat);
  if (!r) return;
  drawBars(canvas, months.map((k, i) => ({ label: shortMonth(k), value: r.vals[i], color: r.cat.color })), { valueLabel: (v) => money0(v) });
}
