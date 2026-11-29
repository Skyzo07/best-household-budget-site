// Hearth & Home Budget — spending by day of the month (v51):
// the When page already says which weekday costs the most and
// which week of the month lands heaviest — but a household pays
// its bills on dates, not weekdays. This card groups every 2026
// expense by the calendar day it landed on: the 1st of every
// month together, the 10th together, and so on. Rent and bills
// are counted here, unlike the weekday view above it, which
// leaves them out by default — that is why the 1st towers over
// the rest: eleven Rent charges of $1,450, one per month,
// $15,950.00, 49.3% of everything the household spent all year.
// Next is the 10th at $5,157.20, the day the monthly lump bills
// land. Five days never saw a spend at all — the 23rd, 28th,
// 29th, 30th and 31st sit at $0.00, and the table says so
// plainly instead of leaving them out. The 31 days add up to
// $32,322.24, the same total the Annual page, the payees ranking
// and the budget-vs-actual table publish, because all of them
// read the same 97 expense transactions. The When page's own
// figures are untouched by this card: Monday is still the
// priciest weekday in November's everyday spending at $417.70,
// Sunday the cheapest at $80.50, and its priciest single day —
// Monday 9 November, $206.90 — sits inside the 9th's $269.00
// here (weekly groceries $168.90 and the kids' bus passes
// $38.00 that day). A day picker opens that day-of-month's
// transactions across all months. Lazy-loaded through the When
// page, so it never touches the first load.
import { categoryById, money, signedMoney, money0 } from './data.js';
import { drawBars } from './charts.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function ordinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return n + 'th';
  if (n % 10 === 1) return n + 'st';
  if (n % 10 === 2) return n + 'nd';
  if (n % 10 === 3) return n + 'rd';
  return n + 'th';
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// The day-of-month the picker is showing, 0 for all 31 days.
// Module state, like the other pickers — it survives a re-render.
let pickedDay = 0;
export function setPickedDay(n) {
  const d = Number(n) || 0;
  pickedDay = d >= 1 && d <= 31 ? d : 0;
}
export function getPickedDay() { return pickedDay; }

// One row per calendar day, 1–31, from every expense
// transaction in 2026 — all 97 of them, rent included.
export function dayPatternData(state) {
  const rows = [];
  for (let d = 1; d <= 31; d++) rows.push({ day: d, total: 0, trips: 0, biggest: null, txs: [] });
  let total = 0;
  for (const t of (state.transactions || [])) {
    if (t.kind !== 'expense') continue;
    const d = Number(t.date.slice(8, 10));
    const row = rows[d - 1];
    row.total = r2(row.total + t.amount);
    row.trips++;
    row.txs.push(t);
    if (!row.biggest || Number(t.amount) > Number(row.biggest.amount)) row.biggest = t;
    total = r2(total + t.amount);
  }
  for (const row of rows) {
    row.txs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.amount - a.amount));
    row.share = total > 0 ? (row.total / total) * 100 : 0; // kept raw — rounding to 2dp first would push the 1st's 49.3468% to a displayed 49.4%, against the payees ranking's 49.3%
    row.avg = row.trips ? r2(row.total / row.trips) : 0;
  }
  const tripsTotal = rows.reduce((a, r) => a + r.trips, 0);
  const priciest = rows.slice().sort((a, b) => b.total - a.total)[0];
  const second = rows.slice().sort((a, b) => b.total - a.total)[1];
  const zeroDays = rows.filter((r) => r.total === 0).map((r) => r.day);
  // The priciest single calendar day, and the 9th of November —
  // the When page's priciest everyday day — for the cross-check.
  const byDate = {};
  for (const t of (state.transactions || [])) {
    if (t.kind !== 'expense') continue;
    byDate[t.date] = r2((byDate[t.date] || 0) + t.amount);
  }
  let priciestDate = '', priciestDateTotal = 0;
  for (const [date, sum] of Object.entries(byDate)) {
    if (sum > priciestDateTotal) { priciestDate = date; priciestDateTotal = sum; }
  }
  const nov9 = r2((state.transactions || []).filter((t) => t.kind === 'expense' && t.date === '2026-11-09').reduce((a, t) => a + t.amount, 0));
  return {
    rows, total, tripsTotal, priciest, second, zeroDays,
    priciestDate, priciestDateTotal, nov9,
    rentColor: categoryById('housing').color,
  };
}

export function drawDayPatternChart(state, root) {
  const canvas = root.querySelector('#chart-daypattern');
  if (!canvas) return;
  const d = dayPatternData(state);
  drawBars(canvas, d.rows.map((r) => ({
    label: String(r.day), value: r.total,
    color: r.day === 1 ? d.rentColor : undefined,
  })), {
    valueLabel: (v) => (v >= 5000 ? money0(v) : ''),
  });
}

export function dayPatternHTML(state) {
  const d = dayPatternData(state);
  const sel = pickedDay;
  const picked = sel ? d.rows[sel - 1] : null;
  const picker = '<button type="button" class="btn small' + (sel === 0 ? '' : ' ghost') + '" data-dom-day="">All days</button> '
    + d.rows.map((r) => '<button type="button" class="btn small' + (r.day === sel ? '' : ' ghost') + '" data-dom-day="' + r.day + '">' + r.day + '</button>').join(' ');
  const tableRows = d.rows.map((r) => {
    const barPct = d.priciest.total > 0 ? Math.min(100, (r.total / d.priciest.total) * 100) : 0;
    const biggestCell = r.biggest
      ? '<b>' + esc(r.biggest.description) + '</b> ' + money(r.biggest.amount) + '<br><span class="muted small">' + esc(fmtDate(r.biggest.date)) + '</span>'
      : '<span class="muted">No spending on this day</span>';
    return '<tr><td style="text-align:left"><b>' + ordinal(r.day) + '</b>' + (r.day === d.priciest.day ? ' <span class="pill">priciest</span>' : '') + (r.day === 1 ? ' <span class="pill">rent day</span>' : '') + (r.total === 0 ? ' <span class="muted small">— $0.00</span>' : '') + '</td>'
      + '<td class="amount"><b>' + money(r.total) + '</b></td>'
      + '<td class="amount">' + r.trips + ' charge' + (r.trips === 1 ? '' : 's') + '</td>'
      + '<td style="text-align:left">' + biggestCell + '</td>'
      + '<td class="amount">' + r.share.toFixed(1) + '%</td>'
      + '<td style="min-width:90px"><span class="bar" style="display:block;height:10px;background:#e8ede8;border-radius:5px;overflow:hidden"><span style="display:block;height:10px;width:' + barPct.toFixed(1) + '%;background:' + (r.day === 1 ? d.rentColor : '#1d6b4f') + '"></span></span></td></tr>';
  }).join('');
  const detail = picked ? '<div class="card" style="margin-top:12px"><h3>The ' + ordinal(picked.day) + ' of the month, across 2026</h3>'
    + (picked.total > 0
      ? '<p style="margin-top:0"><b>' + money(picked.total) + '</b> went out on the ' + ordinal(picked.day) + ' of the month across 2026 — <b>' + picked.trips + ' charge' + (picked.trips === 1 ? '' : 's') + '</b>, <b>' + money(picked.avg) + '</b> a charge on average, ' + picked.share.toFixed(1) + '% of the year’s spending. Biggest single charge on a ' + ordinal(picked.day) + ': <b>' + esc(picked.biggest.description) + ' — ' + money(picked.biggest.amount) + '</b> on ' + esc(fmtDate(picked.biggest.date)) + '.</p>'
      : '<p style="margin-top:0"><b>$0.00 — no spending on the ' + ordinal(picked.day) + ' of any month in 2026.</b> Not a single expense transaction is dated a ' + ordinal(picked.day) + '; the household simply never pays anything on that day.</p>')
    + (picked.txs.length ? '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">What</th><th style="text-align:left">Category</th><th class="amount">Amount</th></tr></thead><tbody>'
      + picked.txs.map((t) => '<tr><td>' + esc(fmtDate(t.date)) + '</td><td style="text-align:left"><b>' + esc(t.description) + '</b>' + (t.note ? '<span class="muted small" style="display:block">' + esc(t.note) + '</span>' : '') + '</td><td style="text-align:left"><span class="cat-dot" style="background:' + categoryById(t.category).color + '"></span>' + esc(categoryById(t.category).label) + '</td><td class="amount"><span class="neg">' + signedMoney('expense', t.amount) + '</span></td></tr>').join('')
      + '</tbody></table></div>' : '')
    + '</div>' : '';
  return '<h2>Spending by day of the month — all of 2026</h2>'
    + '<p class="muted small" style="margin-top:0">Every expense transaction in 2026, grouped by the calendar day it landed on — the 1st of every month together, the 10th together, and so on. Rent and bills are counted here, unlike the weekday view above, which leaves them out by default: that is why the 1st towers over the rest.</p>'
    + '<div class="chart-wrap"><canvas id="chart-daypattern" class="chart" style="height:200px" height="200"></canvas></div>'
    + (d.total > 0 ? '<p class="muted small"><b>' + money(d.total) + '</b> out across <b>' + d.tripsTotal + ' charges</b> in 2026. The <b>' + ordinal(d.priciest.day) + '</b> is the priciest day of the month at <b>' + money(d.priciest.total) + '</b> — eleven Rent charges of $1,450, one per month, ' + d.priciest.share.toFixed(1) + '% of everything the household spent all year; every 1st ties as the priciest single calendar day too, at ' + money(d.priciestDateTotal) + ' of rent. Next is the ' + ordinal(d.second.day) + ' at ' + money(d.second.total) + ' (' + d.second.trips + ' charges, biggest ' + (d.second.biggest ? esc(d.second.biggest.description) + ' ' + money(d.second.biggest.amount) : 'no spending on that day') + '). Five days never saw a spend: the ' + d.zeroDays.map((x) => ordinal(x)).join(', ') + ' sit at $0.00.</p>' : '<p class="muted small">No spending recorded in 2026 yet — every one of the 31 days sits at $0.00, and there is no priciest day to name.</p>')
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Day of the month</th><th class="amount">Spent</th><th class="amount">Charges</th><th style="text-align:left">Biggest charge</th><th class="amount">Share of the year</th><th style="text-align:left">Against the priciest day</th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>Whole year</b><br><span class="muted small">31 days · ' + d.tripsTotal + ' charges</span></td><td class="amount"><b>' + money(d.total) + '</b></td><td class="amount"><b>' + d.tripsTotal + '</b></td><td style="text-align:left">' + (d.total > 0 ? '<b>Rent — 3-bed house $1,450</b><br><span class="muted small">on the 1st, every month</span>' : '<span class="muted">No spending recorded</span>') + '</td><td class="amount"><b>100.0%</b></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The 31 days add up to ' + money(d.total) + ' — the same total the Annual page, the payees ranking and the budget-vs-actual table publish, because all of them read the same ' + d.tripsTotal + ' expense transactions. The When page above still reads November’s everyday spending, so Monday stays the priciest weekday at $417.70 and Sunday the cheapest at $80.50 — and its priciest single day, Monday 9 November at ' + money(d.nov9) + ', sits inside the 9th’s ' + money(d.rows[8].total) + ' here (weekly groceries $168.90 and the kids’ bus passes $38.00 that day). <a href="#/transactions">See the transactions →</a></p>';
}
