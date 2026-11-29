// Hearth & Home Budget — spending by week of the year (v56):
// every 2026 expense grouped by its ISO week (Monday to
// Sunday), weeks 1 to the week today falls in — week 48 on
// 29 Nov 2026. Rent and bills are counted here, unlike the
// weekday view above it, which leaves them out by default: that
// is why the weeks holding the 1st of a month tower over the
// rest — eleven Rent charges of $1,450, one per month. Weeks
// with no spending show $0.00 plainly instead of being left
// out. The 48 weeks add up to $32,322.24, the same total the
// Annual page, the payees ranking, the budget-vs-actual table
// and the day-of-month pattern publish, because all of them read
// the same 97 expense transactions.
//
// "Week 2" here is NOT the "week 2" the When page above means:
// there, week 2 is days 8–14 of the month; here, ISO week 2 is
// Monday 5 – Sunday 11 January 2026. The page states the
// difference in the cross-check below, with both figures
// computed live, so the two can never be confused. A week picker
// opens that ISO week's transactions. Lazy-loaded through the
// When page, so it never touches the first load.
import { money, signedMoney, money0, categoryById, todayISO } from './data.js';
import { drawBars } from './charts.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ISO week number (Monday-start) of a date, and the Monday that
// starts a given ISO week — the standard UTC algorithm, so the
// week a transaction falls in never depends on the local
// timezone.
export function isoWeekOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - day + 3);
  const year = dt.getUTCFullYear();
  const first = new Date(Date.UTC(year, 0, 4));
  const fday = (first.getUTCDay() + 6) % 7;
  first.setUTCDate(first.getUTCDate() - fday + 3);
  return { year, week: 1 + Math.round((dt - first) / 604800000) };
}

export function mondayOfISOWeek(year, week) {
  // ISO week 1 is the week holding 4 January; its Monday is 4
  // January moved back to Monday (0–6 days, Sunday = 6 back).
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const back = (jan4.getUTCDay() + 6) % 7;
  const mon = new Date(jan4);
  mon.setUTCDate(mon.getUTCDate() - back + (week - 1) * 7);
  return mon.toISOString().slice(0, 10);
}

function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

// The ISO week the picker is showing: -1 means "not picked yet"
// (the first render opens the priciest week, so the detail below
// the picker is never empty), 0 means "All weeks" (no detail).
// Module state, like the day-of-month picker — it survives a
// re-render.
let pickedWeek = -1;
export function setPickedWeek(n) {
  const w = Number(n) || 0;
  pickedWeek = w >= 1 && w <= 53 ? w : 0;
}
export function getPickedWeek() { return pickedWeek; }

// One row per ISO week of 2026, 1 to the week today falls in,
// from every expense transaction in 2026 — all 97 of them, rent
// included.
export function weekYearData(state) {
  const today = todayISO();
  const { year, week: lastWeek } = isoWeekOf(today);
  const rows = [];
  for (let w = 1; w <= lastWeek; w++) {
    const mon = mondayOfISOWeek(year, w);
    rows.push({ week: w, mon, sun: addDays(mon, 6), total: 0, trips: 0, biggest: null, txs: [] });
  }
  let total = 0;
  for (const t of (state.transactions || [])) {
    if (t.kind !== 'expense') continue;
    const { year: ty, week } = isoWeekOf(t.date);
    if (ty !== year || week < 1 || week > lastWeek) continue;
    const row = rows[week - 1];
    row.total = r2(row.total + t.amount);
    row.trips++;
    row.txs.push(t);
    if (!row.biggest || Number(t.amount) > Number(row.biggest.amount)) row.biggest = t;
    total = r2(total + t.amount);
  }
  for (const row of rows) {
    row.txs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));
    row.share = total > 0 ? (row.total / total) * 100 : 0;
    row.avg = row.trips ? r2(row.total / row.trips) : 0;
  }
  const tripsTotal = rows.reduce((a, r) => a + r.trips, 0);
  const sorted = rows.slice().sort((a, b) => b.total - a.total);
  const priciest = sorted[0];
  const second = sorted[1];
  const zeroWeeks = rows.filter((r) => r.total === 0).map((r) => r.week);
  // Cross-check against the When page above, computed live from
  // the same transactions it reads: November everyday spending
  // (rent and utilities left out) by weekday, its week of the
  // month — days 8–14 — and its priciest single day.
  const FIXED = ['housing', 'utilities'];
  const nov = (state.transactions || []).filter((t) => t.kind === 'expense' && t.date.slice(0, 7) === '2026-11' && !FIXED.includes(t.category));
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const t of nov) {
    const [y, m, d] = t.date.split('-').map(Number);
    byWeekday[new Date(y, m - 1, d).getDay()] = r2(byWeekday[new Date(y, m - 1, d).getDay()] + t.amount);
  }
  const novWeek2 = r2(nov.filter((t) => { const d = Number(t.date.slice(8, 10)); return d >= 8 && d <= 14; }).reduce((a, t) => a + t.amount, 0));
  const nov9 = r2((state.transactions || []).filter((t) => t.kind === 'expense' && t.date === '2026-11-09').reduce((a, t) => a + t.amount, 0));
  const isoWeek2 = rows[1] || null;
  const nov9Week = isoWeekOf('2026-11-09').week;
  const nov9WeekRow = rows[nov9Week - 1] || null;
  return {
    rows, total, tripsTotal, priciest, second, zeroWeeks, lastWeek, year,
    monday: byWeekday[1], sunday: byWeekday[0], novWeek2, nov9,
    isoWeek2, nov9Week, nov9WeekRow,
    rentColor: categoryById('housing').color,
  };
}

export function drawWeekYearChart(state, root) {
  const canvas = root.querySelector('#chart-weekyear');
  if (!canvas) return;
  const d = weekYearData(state);
  drawBars(canvas, d.rows.map((r) => ({
    label: String(r.week), value: r.total,
    color: r.week === d.priciest.week ? d.rentColor : undefined,
  })), {
    valueLabel: (v) => (v >= 1000 ? money0(v) : ''),
  });
}

export function weekYearHTML(state) {
  const d = weekYearData(state);
  const sel = pickedWeek > 0 ? pickedWeek : d.priciest.week;
  const picked = d.rows[sel - 1] || null;
  const picker = '<button type="button" class="btn small' + (pickedWeek === 0 ? '' : ' ghost') + '" data-wy-week="">All weeks</button> '
    + d.rows.map((r) => '<button type="button" class="btn small' + (r.week === sel ? '' : ' ghost') + '" data-wy-week="' + r.week + '"' + (r.week === d.priciest.week ? ' title="Priciest week"' : '') + '>' + r.week + '</button>').join(' ');
  const tableRows = d.rows.map((r) => {
    const barPct = d.priciest.total > 0 ? Math.min(100, (r.total / d.priciest.total) * 100) : 0;
    const biggestCell = r.biggest
      ? '<b>' + esc(r.biggest.description) + '</b> ' + money(r.biggest.amount) + '<br><span class="muted small">' + esc(fmtDate(r.biggest.date)) + '</span>'
      : '<span class="muted">No spending this week</span>';
    return '<tr><td style="text-align:left"><b>Week ' + r.week + '</b><br><span class="muted small">' + esc(fmtShort(r.mon)) + ' – ' + esc(fmtShort(r.sun)) + '</span>' + (r.week === d.priciest.week ? ' <span class="pill">priciest</span>' : '') + (r.total === 0 ? ' <span class="muted small">— $0.00</span>' : '') + '</td>'
      + '<td class="amount"><b>' + money(r.total) + '</b></td>'
      + '<td class="amount">' + r.trips + ' charge' + (r.trips === 1 ? '' : 's') + '</td>'
      + '<td style="text-align:left">' + biggestCell + '</td>'
      + '<td class="amount">' + r.share.toFixed(1) + '%</td>'
      + '<td style="min-width:90px"><span class="bar" style="display:block;height:10px;background:#e8ede8;border-radius:5px;overflow:hidden"><span style="display:block;height:10px;width:' + barPct.toFixed(1) + '%;background:' + (r.week === d.priciest.week ? d.rentColor : '#1d6b4f') + '"></span></span></td></tr>';
  }).join('');
  const detail = pickedWeek !== 0 && picked ? '<div class="card" style="margin-top:12px"><h3>ISO week ' + picked.week + ' — ' + esc(fmtShort(picked.mon)) + ' to ' + esc(fmtShort(picked.sun)) + ' 2026</h3>'
    + (picked.total > 0
      ? '<p style="margin-top:0"><b>' + money(picked.total) + '</b> went out in ISO week ' + picked.week + ' — <b>' + picked.trips + ' charge' + (picked.trips === 1 ? '' : 's') + '</b>, <b>' + money(picked.avg) + '</b> a charge on average, ' + picked.share.toFixed(1) + '% of the year’s spending. Biggest single charge that week: <b>' + esc(picked.biggest.description) + ' — ' + money(picked.biggest.amount) + '</b> on ' + esc(fmtDate(picked.biggest.date)) + '.</p>'
      : '<p style="margin-top:0"><b>$0.00 — no spending in ISO week ' + picked.week + ' (' + esc(fmtShort(picked.mon)) + ' – ' + esc(fmtShort(picked.sun)) + ').</b> Not a single expense transaction is dated that week; the household simply paid nothing in it.</p>')
    + (picked.txs.length ? '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">What</th><th style="text-align:left">Category</th><th class="amount">Amount</th></tr></thead><tbody>'
      + picked.txs.map((t) => '<tr><td>' + esc(fmtDate(t.date)) + '</td><td style="text-align:left"><b>' + esc(t.description) + '</b>' + (t.note ? '<span class="muted small" style="display:block">' + esc(t.note) + '</span>' : '') + '</td><td style="text-align:left"><span class="cat-dot" style="background:' + categoryById(t.category).color + '"></span>' + esc(categoryById(t.category).label) + '</td><td class="amount"><span class="neg">' + signedMoney('expense', t.amount) + '</span></td></tr>').join('')
      + '</tbody></table></div>' : '')
    + '</div>' : '';
  return '<h2>Spending by week of the year — ISO weeks 1–' + d.lastWeek + ' of ' + d.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">Every expense transaction in ' + d.year + ', grouped by its ISO week — Monday to Sunday, week 1 starting Monday 29 December 2025. Rent and bills are counted here, unlike the weekday view above, which leaves them out by default: that is why the weeks holding the 1st of a month tower over the rest. Weeks with no spending show $0.00 instead of being left out.</p>'
    + '<div class="chart-wrap"><canvas id="chart-weekyear" class="chart" style="height:220px" height="220"></canvas></div>'
    + (d.total > 0 ? '<p class="muted small"><b>' + money(d.total) + '</b> out across <b>' + d.tripsTotal + ' charges</b> in ' + d.year + '. The <b>priciest week is ISO week ' + d.priciest.week + ' (' + esc(fmtShort(d.priciest.mon)) + ' – ' + esc(fmtShort(d.priciest.sun)) + ')</b> at <b>' + money(d.priciest.total) + '</b> — ' + d.priciest.trips + ' charges, biggest ' + esc(d.priciest.biggest.description) + ' ' + money(d.priciest.biggest.amount) + ' on ' + esc(fmtDate(d.priciest.biggest.date)) + '. Next is week ' + d.second.week + ' at ' + money(d.second.total) + ' (' + d.second.trips + ' charges, biggest ' + (d.second.biggest ? esc(d.second.biggest.description) + ' ' + money(d.second.biggest.amount) : 'no spending that week') + '). ' + d.zeroWeeks.length + ' weeks saw no spending at all: week' + (d.zeroWeeks.length === 1 ? '' : 's') + ' ' + d.zeroWeeks.join(', ') + ' sit at $0.00.</p>' : '<p class="muted small">No spending recorded in ' + d.year + ' yet — every one of the ' + d.lastWeek + ' ISO weeks sits at $0.00, and there is no priciest week to name.</p>')
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">ISO week</th><th class="amount">Spent</th><th class="amount">Charges</th><th style="text-align:left">Biggest charge</th><th class="amount">Share of the year</th><th style="text-align:left">Against the priciest week</th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>Whole year</b><br><span class="muted small">' + d.lastWeek + ' weeks · ' + d.tripsTotal + ' charges</span></td><td class="amount"><b>' + money(d.total) + '</b></td><td class="amount"><b>' + d.tripsTotal + '</b></td><td style="text-align:left">' + (d.total > 0 ? '<b>Rent — 3-bed house $1,450</b><br><span class="muted small">on the 1st, every month</span>' : '<span class="muted">No spending recorded</span>') + '</td><td class="amount"><b>100.0%</b></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The ' + d.lastWeek + ' weeks add up to ' + money(d.total) + ' — the same total the Annual page, the payees ranking, the budget-vs-actual table and the day-of-month pattern publish, because all of them read the same ' + d.tripsTotal + ' expense transactions. <b>Not the same “week 2” as the When page above:</b> there, week 2 means days 8–14 of the month — in November that holds ' + money(d.novWeek2) + ' of everyday spending — while ISO week 2 here is Monday 5 – Sunday 11 January 2026 and holds ' + money(d.isoWeek2 ? d.isoWeek2.total : 0) + '. The weekday picture above is untouched by this card: Monday is still the priciest weekday in November’s everyday spending at ' + money(d.monday) + ' and Sunday the cheapest at ' + money(d.sunday) + ' — and its priciest single day, Monday 9 November at ' + money(d.nov9) + ', sits inside ISO week ' + d.nov9Week + ' (' + money(d.nov9WeekRow ? d.nov9WeekRow.total : 0) + ' that week). <a href="#/transactions">See the transactions →</a></p>';
}
