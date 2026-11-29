// Hearth & Home Budget — spending by time of month (v59): which
// third of the month the money goes out in. Every 2026 expense is
// grouped by the day it landed on — early (days 1–10), mid (days
// 11–20) or late (days 21–31) — with the total, the charge count,
// the biggest charge and the share of the year's spending per
// third, so the three thirds add up to the same $32,322.24 across
// 97 charges the Annual page, the payees ranking and the
// day-of-month table publish. The heaviest third is early, and
// the card says why plainly instead of presenting it as a
// surprise: Rent — $1,450 on the 1st of every month, $15,950.00
// across the year — lands in the early third, so early was always
// going to lead. The thirds are a fixed 1–10 / 11–20 / 21–end
// split, and the card states how many days "late" covers: 11 in
// a 31-day month, 10 in a 30-day month, 8 in February 2026 —
// months are not all the same length, so the late third is not
// the same size twice. A third picker (or a row's View button)
// shows that third's own charges, newest first. Lazy-loaded
// through the Transactions page, so it never touches the first load.
import { categoryById, money, signedMoney, monthLabel } from './data.js';
import { dayPatternData } from './daypattern.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Days in a month, computed live — February 2026 has 28, so its
// late third is 8 days, not 11.
function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export const THIRDS = [
  { id: 'early', label: 'Early — days 1–10', short: 'Early (1–10)', lo: 1, hi: 10, blurb: 'Rent day, the 1st, and the first bills of the month.' },
  { id: 'mid', label: 'Mid — days 11–20', short: 'Mid (11–20)', lo: 11, hi: 20, blurb: 'The working middle of the month — groceries, transport, the 10th lump bills.' },
  { id: 'late', label: 'Late — days 21–31', short: 'Late (21–31)', lo: 21, hi: 31, blurb: 'The tail of the month — almost nothing is dated here.' },
];

function thirdIdForDay(d) {
  if (d <= 10) return 'early';
  if (d <= 20) return 'mid';
  return 'late';
}

// The third the picker is showing. Module state, like the income
// source picker, so a re-render keeps the household where they
// were — it opens on the heaviest third.
let selThird = 'early';
export function setThird(id) { if (THIRDS.some((t) => t.id === id)) selThird = id; }
export function getThird() { return selThird; }

// One row per third: total, charge count, biggest charge, share
// of the year's spending (kept raw, formatted once to 1 decimal
// — the v56 lesson), average per charge and average per calendar
// day, plus the current month's own split and the cross-check
// against the day-of-month table, which groups the same 97
// charges day by day instead of third by third.
export function thirdMonthData(state) {
  const year = String(state.currentMonth || '').slice(0, 4);
  const cur = Number(String(state.currentMonth || '').slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) months.push(year + '-' + String(m).padStart(2, '0'));
  const byId = {};
  for (const t of THIRDS) byId[t.id] = { id: t.id, total: 0, count: 0, biggest: null, txs: [] };
  let grandTotal = 0, grandCount = 0;
  for (const t of (state.transactions || [])) {
    if (t.kind !== 'expense' || String(t.date || '').slice(0, 4) !== year) continue;
    const id = thirdIdForDay(Number(t.date.slice(8, 10)));
    const row = byId[id];
    row.total = r2(row.total + Number(t.amount));
    row.count += 1;
    row.txs.push(t);
    if (!row.biggest || Number(t.amount) > Number(row.biggest.amount)) row.biggest = t;
    grandTotal = r2(grandTotal + Number(t.amount));
    grandCount += 1;
  }
  // Calendar days each third covers across the months so far:
  // early and mid are always 10 days a month; late is the rest.
  const daysCovered = { early: months.length * 10, mid: months.length * 10, late: 0 };
  for (const k of months) daysCovered.late += daysInMonth(k) - 20;
  const rows = THIRDS.map((t) => {
    const row = byId[t.id];
    const sorted = row.txs.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
    return {
      id: t.id, label: t.label, short: t.short, blurb: t.blurb,
      total: row.total, count: row.count, biggest: row.biggest,
      share: grandTotal > 0 ? (row.total / grandTotal) * 100 : 0,
      avg: row.count ? r2(row.total / row.count) : 0,
      days: daysCovered[t.id],
      perDay: daysCovered[t.id] ? r2(row.total / daysCovered[t.id]) : 0,
      txs: sorted,
    };
  });
  const heaviest = rows.slice().sort((a, b) => b.total - a.total)[0];
  const lightest = rows.slice().sort((a, b) => a.total - b.total)[0];
  // The current month's own thirds — November's late third is
  // empty, and the page says so instead of hiding it.
  const curKey = state.currentMonth;
  const curRows = THIRDS.map((t) => {
    const txs = (state.transactions || []).filter((x) => x.kind === 'expense' && String(x.date || '').slice(0, 7) === curKey && thirdIdForDay(Number(x.date.slice(8, 10))) === t.id);
    return { id: t.id, short: t.short, total: r2(txs.reduce((a, x) => a + Number(x.amount), 0)), count: txs.length };
  });
  const curTotal = r2(curRows.reduce((a, r) => a + r.total, 0));
  // Cross-check against the day-of-month table (v51): its 31
  // rows, grouped into the same three bands, must give exactly
  // these three totals — both read the same 97 charges.
  const dp = dayPatternData(state);
  const dpThirds = [
    r2(dp.rows.slice(0, 10).reduce((a, r) => a + r.total, 0)),
    r2(dp.rows.slice(10, 20).reduce((a, r) => a + r.total, 0)),
    r2(dp.rows.slice(20, 31).reduce((a, r) => a + r.total, 0)),
  ];
  const dpAgree = rows.every((r, i) => Math.abs(r.total - dpThirds[i]) < 0.005);
  const dpDay1 = dp.rows[0].total;
  const dpDay10 = dp.rows[9].total;
  const dpZeroDays = dp.zeroDays;
  // How many days "late" covers in the month being viewed, and
  // across the year so far — the calendar subtlety, stated with
  // numbers instead of a footnote.
  const curLateDays = daysInMonth(curKey) - 20;
  const lateDaysByMonth = months.map((k) => ({ key: k, days: daysInMonth(k) - 20 }));
  const rentTotal = r2((state.transactions || []).filter((t) => t.kind === 'expense' && String(t.date || '').slice(0, 4) === year && String(t.description || '').toLowerCase().includes('rent')).reduce((a, t) => a + Number(t.amount), 0));
  const rentCount = (state.transactions || []).filter((t) => t.kind === 'expense' && String(t.date || '').slice(0, 4) === year && String(t.description || '').toLowerCase().includes('rent')).length;
  return {
    year, months: months.length, rows, heaviest, lightest,
    grandTotal, grandCount,
    curKey, curRows, curTotal, curLateDays,
    dpThirds, dpAgree, dpDay1, dpDay10, dpZeroDays,
    lateDaysByMonth, rentTotal, rentCount,
  };
}

export function thirdMonthHTML(state) {
  const d = thirdMonthData(state);
  if (!d.rows.length || d.grandCount === 0) {
    return '<div class="card" id="tx-third-card" style="margin-top:16px"><h2>Spending by time of month — ' + esc(d.year) + '</h2>'
      + '<p class="muted">No expenses recorded in ' + esc(d.year) + ' yet — add the first one and its third appears here.</p></div>';
  }
  const h = d.heaviest;
  const kpi = (label, value, sub) => '<div class="card kpi"><div class="kpi-label">' + label + '</div><div class="kpi-value num">' + value + '</div><div class="kpi-sub">' + sub + '</div></div>';
  const tableRows = d.rows.map((r, i) => '<tr' + (selThird === r.id ? ' style="background:#f4ede1"' : '') + '><td><b>#' + (i + 1) + '</b></td>'
    + '<td style="text-align:left"><b>' + esc(r.label) + '</b>' + (r.id === d.heaviest.id ? ' <span class="pill">heaviest</span>' : '') + '<span class="muted small" style="display:block">' + esc(r.blurb) + '</span></td>'
    + '<td class="num"><b>' + money(r.total) + '</b></td>'
    + '<td class="num">' + r.count + '</td>'
    + '<td class="num">' + money(r.avg) + '</td>'
    + '<td class="num">' + money(r.perDay) + '</td>'
    + '<td class="num">' + r.share.toFixed(1) + '%</td>'
    + '<td style="text-align:left">' + (r.biggest ? '<b>' + esc(r.biggest.description) + '</b> ' + money(r.biggest.amount) + '<br><span class="muted small">' + esc(fmtLong(r.biggest.date)) + '</span>' : '<span class="muted">No spending</span>') + '</td>'
    + '<td><button class="icon-btn" data-third-pick="' + esc(r.id) + '">' + (selThird === r.id ? 'Showing ✓' : 'View') + '</button></td></tr>').join('');
  let detail = '';
  const sel = d.rows.find((r) => r.id === selThird) || d.rows[0];
  if (sel) {
    const txRows = sel.txs.map((t) => {
      const cat = categoryById(t.category);
      return '<tr><td class="num">' + esc(fmtLong(t.date)) + '</td><td><b>' + esc(t.description) + '</b></td><td><span class="cat-dot" style="background:' + cat.color + '"></span>' + esc(cat.label) + '</td><td class="num"><span class="neg">' + signedMoney('expense', t.amount) + '</span></td></tr>';
    }).join('');
    detail = '<div id="third-detail" style="margin-top:16px"><h3>' + esc(sel.label) + ' — ' + sel.count + ' charge' + (sel.count === 1 ? '' : 's') + ', ' + money(sel.total) + ' in ' + esc(d.year) + '</h3>'
      + '<p class="muted small" style="margin-top:0">' + money(sel.avg) + ' a charge on average · ' + money(sel.perDay) + ' a calendar day across its ' + sel.days + ' days · ' + sel.share.toFixed(1) + '% of the year’s spending · biggest charge ' + (sel.biggest ? '<b>' + esc(sel.biggest.description) + ' — ' + money(sel.biggest.amount) + '</b> on ' + esc(fmtLong(sel.biggest.date)) : 'none') + '. Newest first — these are the same transactions the table above counts.</p>'
      + (sel.txs.length ? '<div class="table-scroll"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="num">Amount</th></tr></thead><tbody>' + txRows + '</tbody></table></div>' : '<p class="muted">No charges fell in this third of any month in ' + esc(d.year) + '.</p>')
      + '</div>';
  }
  const curLine = d.curRows.map((r) => esc(r.short) + ' ' + money(r.total) + ' (' + r.count + ')').join(' · ');
  return '<div class="card" id="tx-third-card" style="margin-top:16px"><h2>Spending by time of month — ' + esc(d.year) + '</h2>'
    + '<p class="muted small" style="margin-top:0">Every expense in ' + esc(d.year) + ' grouped by which third of the month it landed in — early (days 1–10), mid (days 11–20) or late (days 21–31) — counted live from the transactions, so the three thirds add up to the year’s spending exactly.</p>'
    + '<div class="grid kpis" style="margin-top:8px">'
    + kpi('Heaviest third', esc(h.short), money(h.total) + ' · ' + h.share.toFixed(1) + '% · ' + h.count + ' charges')
    + kpi('Early vs late', money(d.rows[0].total) + ' vs ' + money(d.rows[2].total), 'early is ' + (d.rows[2].total > 0 ? (d.rows[0].total / d.rows[2].total).toFixed(1) : '—') + '× the late third')
    + kpi('Late third', money(d.rows[2].total), d.rows[2].count + ' charges in ' + d.rows[2].days + ' late days · ' + d.rows[2].share.toFixed(1) + '% of the year')
    + kpi('Whole year', money(d.grandTotal), d.grandCount + ' charges across the three thirds')
    + '</div>'
    + '<p style="margin-top:12px"><b>The early third leads, and that is not a surprise.</b> Rent — $1,450 on the 1st of every month, ' + money(d.rentTotal) + ' across ' + d.rentCount + ' charges — lands in the early third by definition, and it alone is ' + (d.grandTotal > 0 ? (d.rentTotal / d.grandTotal * 100).toFixed(1) : '0.0') + '% of everything the household spent all year. Strip the rent out and early falls to ' + money(r2(d.rows[0].total - d.rentTotal)) + ' — <b>behind</b> mid’s ' + money(d.rows[1].total) + ' by ' + money(r2(d.rows[1].total - (d.rows[0].total - d.rentTotal))) + '. Without rent, the mid third is the heaviest: the rent is the whole reason early leads. The mid third carries the most charges (' + d.rows[1].count + ' of ' + d.grandCount + ') at the smallest average (' + money(d.rows[1].avg) + ' a charge): it is the everyday-spending third. The late third is nearly empty — ' + money(d.rows[2].total) + ' in ' + d.rows[2].count + ' charges, ' + money(d.rows[2].perDay) + ' a day against early’s ' + money(d.rows[0].perDay) + ' — because the household pays its bills at the start of the month and almost nothing is dated after the 20th.</p>'
    + '<p><b>' + esc(monthLabel(d.curKey)) + ' so far:</b> ' + curLine + ' — ' + money(d.curTotal) + ' in total. November’s late third is <b>$0.00</b>: not one charge is dated after 20 November, so the month was fully spent by the 20th.</p>'
    + '<p><b>About the calendar.</b> The thirds are a fixed split — days 1–10, days 11–20, days 21 to the end of the month — so early and mid always cover exactly 10 days each, but “late” does not: it covers <b>11 days</b> in a 31-day month, <b>10 days</b> in a 30-day month and <b>8 days</b> in February 2026 (28 days, not a leap year). Across the ' + d.months + ' months so far that is ' + d.rows[0].days + ' early days, ' + d.rows[1].days + ' mid days and ' + d.rows[2].days + ' late days — the per-day figures above are divided by those counts, so a longer late third is not flattered for it. In ' + esc(monthLabel(d.curKey)) + ' the late third covers ' + d.curLateDays + ' days.</p>'
    + '<p style="margin:0 0 12px"><label class="muted small" for="third-pick">Show one third’s charges: </label>'
    + '<select id="third-pick" style="max-width:100%" aria-label="Pick a third of the month to show">'
    + d.rows.map((r) => '<option value="' + esc(r.id) + '"' + (selThird === r.id ? ' selected' : '') + '>' + esc(r.label) + ' — ' + r.count + ' charges, ' + money(r.total) + '</option>').join('')
    + '</select></p>'
    + '<div class="table-scroll"><table><thead><tr><th>Rank</th><th style="text-align:left">Third of the month</th><th class="num">Spent</th><th class="num">Charges</th><th class="num">Avg per charge</th><th class="num">Per day</th><th class="num">Share</th><th style="text-align:left">Biggest charge</th><th></th></tr></thead><tbody>' + tableRows
    + '<tr><td></td><td style="text-align:left"><b>Whole year — ' + esc(d.year) + '</b></td><td class="num"><b>' + money(d.grandTotal) + '</b></td><td class="num"><b>' + d.grandCount + '</b></td><td class="num"></td><td class="num"></td><td class="num"><b>100.0%</b></td><td style="text-align:left"><b>Rent — 3-bed house $1,450</b><br><span class="muted small">on the 1st, every month, in the early third</span></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">Early ' + money(d.rows[0].total) + ' + mid ' + money(d.rows[1].total) + ' + late ' + money(d.rows[2].total) + ' = ' + money(d.grandTotal) + ' across ' + d.grandCount + ' charges — the same ' + money(d.grandTotal) + ' the Annual page reports. Checked against the day-of-month table: its 31 rows grouped into the same three bands give ' + money(d.dpThirds[0]) + ' / ' + money(d.dpThirds[1]) + ' / ' + money(d.dpThirds[2]) + ' — ' + (d.dpAgree ? 'an exact match, live' : 'a mismatch — check the grouping') + '. The 1st alone is ' + money(d.dpDay1) + ' and the 10th ' + money(d.dpDay10) + '; the ' + d.dpZeroDays.map((x) => x + (x === 1 ? 'st' : x === 2 ? 'nd' : x === 3 ? 'rd' : 'th')).join(', ') + ' never saw a spend. <a href="#/when">See the day-of-month table →</a></p>'
    + detail + '</div>';
}
