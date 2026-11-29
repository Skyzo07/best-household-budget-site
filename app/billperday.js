// Hearth & Home Budget — bill cost per day (v62): what the
// household's bills cost for every single day, on the Bills page
// underneath the bill-history table. The bills list totals
// $2,249.59 a month, but a month is not a day: November's bills
// cost $74.99 a day (thirty days) while October's cost $72.57 a
// day (thirty-one days, the same $2,249.59) — and January costs
// $72.89 a day, because the internet was still $89 then and the
// month's bills were $2,259.59. February is the priciest month
// per day at $80.70: the same bills spread over only 28 days
// (2026 is not a leap year). Every figure is computed live from
// the bill-history prices — the same per-month price the history
// table shows, divided by the real days in that month — so the
// eleven months add up to the history's $24,835.49 grand total,
// and the year average is that total spread across all 365 days
// of the year, $68.04 a day. Two limits, stated on the card.
// First, no bill here is billed once a year — every one of the
// ten is a monthly amount, so no annual spreading is needed; if
// a bill were billed yearly, its daily cost would be its yearly
// price ÷ 365, the same 365 the year average uses. Second, the
// per-bill daily costs are rounded to the cent, so they can sit
// a cent either side of the household total. Imported by main.js
// through the same slot pattern as the subscription-by-month
// card, so it stays out of the first load. It imports only
// data.js and billhistory.js — the history's own prices, so the
// two cards can never disagree.
import { money, monthLabel } from './data.js';
import { billHistory, billPriceInMonth } from './billhistory.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The real days in a month, from the calendar — never assumed:
// February 2026 has 28 days, November 30, January 31.
export function daysInMonth(key) {
  const [y, m] = String(key).split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

// The month the picker is showing. Module state, like the other
// pickers — it survives a re-render. It opens on the current
// month, November, the month the household is living in.
let pickedMonth = '';

export function setBillPerDayPick(key) { pickedMonth = key || ''; }
export function getBillPerDayPick() { return pickedMonth; }

// One row per month, January to the current month: that month's
// bills at their history prices, the real days in the month, and
// the daily cost. Plus the per-bill daily costs inside the
// picked month, priciest first, and the year average spread over
// 365 days — all computed live, so the table can never disagree
// with the bill-history card above it.
export function billPerDayData(state) {
  const h = billHistory(state);
  const bills = (state.bills || []).slice().sort((a, b) => a.day - b.day);
  const rows = h.months.map((key, i) => {
    const days = daysInMonth(key);
    const total = h.monthTotals[i];
    return { key, label: monthLabel(key), total, days, perDay: days > 0 ? r2(total / days) : 0 };
  });
  const yearTotal = h.grandTotal;
  const elapsedDays = rows.reduce((a, r) => a + r.days, 0);
  const yearAvg365 = r2(yearTotal / 365);
  const yearAvgElapsed = elapsedDays > 0 ? r2(yearTotal / elapsedDays) : 0;
  const nonEmpty = rows.filter((r) => r.total > 0);
  const priciestMonth = nonEmpty.slice().sort((a, b) => b.perDay - a.perDay)[0] || null;
  const cheapestMonth = nonEmpty.slice().sort((a, b) => a.perDay - b.perDay)[0] || null;
  const sel = (pickedMonth && rows.some((r) => r.key === pickedMonth)) ? pickedMonth : (state.currentMonth || (rows.length ? rows[rows.length - 1].key : ''));
  const picked = rows.find((r) => r.key === sel) || null;
  // The picked month's per-bill daily costs: each bill's price
  // that month (the history's price, so the internet is $89
  // before October and $79 after) divided by the month's days.
  const perBill = picked ? bills.map((b) => {
    const monthly = billPriceInMonth(state, b, picked.key);
    return { id: b.id, name: b.name, day: b.day, monthly, perDay: picked.days > 0 ? r2(monthly / picked.days) : 0 };
  }).sort((a, b) => b.perDay - a.perDay) : [];
  const priciestBill = perBill[0] || null;
  const perBillSum = r2(perBill.reduce((a, b) => a + b.perDay, 0));
  // December has not happened yet, so it is not in the table —
  // but at today's prices it would cost the flat monthly total
  // over 31 days.
  const decDays = 31;
  const decPerDay = r2(h.decEstimate / decDays);
  return {
    rows, yearTotal, elapsedDays, yearAvg365, yearAvgElapsed,
    priciestMonth, cheapestMonth, picked, perBill, priciestBill, perBillSum,
    decEstimate: h.decEstimate, decPerDay, decDays,
    billCount: bills.length, monthsElapsed: h.months.length,
  };
}

export function billPerDayHTML(state) {
  const d = billPerDayData(state);
  if (!d.rows.length || d.billCount === 0) {
    return '<div class="card" id="bill-perday-card" style="margin-top:16px"><h2>Bill cost per day</h2>'
      + '<p class="empty">No bills recorded — nothing is due in any month, so there is no daily cost to show. Add a bill on this page and the per-day table appears here.</p></div>';
  }
  const picker = d.rows.map((r) => '<button type="button" class="btn small' + (d.picked && r.key === d.picked.key ? '' : ' ghost') + '" data-bpd-month="' + r.key + '">' + esc(r.label.split(' ')[0]) + '</button>').join(' ');
  const tableRows = d.rows.map((r) => '<tr><td style="text-align:left"><b>' + esc(r.label) + '</b>' + (d.priciestMonth && r.key === d.priciestMonth.key ? '<span class="muted small" style="display:block">Priciest month per day — only ' + r.days + ' days</span>' : '') + (d.cheapestMonth && r.key === d.cheapestMonth.key ? '<span class="muted small" style="display:block">Cheapest month per day</span>' : '') + '</td>'
    + '<td class="amount">' + money(r.total) + '</td>'
    + '<td class="amount">' + r.days + '</td>'
    + '<td class="amount"><b>' + money(r.perDay) + '</b></td></tr>').join('');
  const picked = d.picked;
  const jan = d.rows[0] || null;
  const oct = d.rows.find((r) => r.key.slice(5, 7) === '10') || null;
  const nov = d.rows[d.rows.length - 1] || null;
  const billRows = d.perBill.map((b) => '<tr><td style="text-align:left"><b>' + esc(b.name) + '</b><span class="muted small" style="display:block">Due day ' + b.day + '</span></td>'
    + '<td class="amount">' + money(b.monthly) + '</td>'
    + '<td class="amount"><b>' + money(b.perDay) + '</b></td></tr>').join('');
  const detail = picked ? '<div class="card" style="margin-top:12px"><h3>' + esc(picked.label) + ' — ' + money(picked.perDay) + ' a day</h3>'
    + '<p style="margin-top:0">' + (d.priciestBill
      ? 'The priciest bill per day is <b>' + esc(d.priciestBill.name) + '</b> at <b>' + money(d.priciestBill.perDay) + ' a day</b> (' + money(d.priciestBill.monthly) + ' over ' + picked.days + ' days) — ' + (picked.total > 0 ? ((d.priciestBill.monthly / picked.total) * 100).toFixed(1) : '0.0') + '% of everything the household pays that month. Every bill below is that month’s price at its history rate, divided by the ' + picked.days + ' days of ' + esc(picked.label.split(' ')[0]) + '.'
      : 'No bills are priced for this month, so there is no daily cost to break down.')
    + '</p>'
    + (d.perBill.length
      ? '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Bill</th><th class="amount">That month</th><th class="amount">Per day</th></tr></thead><tbody>' + billRows + '</tbody></table></div>'
        + '<p class="muted small" style="margin-bottom:0">The per-bill daily costs add to <b>' + money(d.perBillSum) + '</b> — ' + (d.perBillSum === picked.perDay ? 'exactly the household’s ' + money(picked.perDay) + ' a day.' : 'a cent ' + (d.perBillSum > picked.perDay ? 'over' : 'under') + ' the household’s ' + money(picked.perDay) + ' a day, because each bill’s daily cost is rounded to the cent.') + '</p>'
      : '')
    + '</div>' : '';
  return '<div class="card" id="bill-perday-card" style="margin-top:16px"><h2>Bill cost per day</h2>'
    + '<p class="muted small" style="margin-top:0">A month is not a day. The bills total ' + money(nov ? nov.total : 0) + ' a month, but ' + (nov ? 'November’s bills cost <b>' + money(nov.perDay) + ' a day</b> (' + nov.days + ' days)' : 'this month’s bills are priced per day below') + (oct ? ' while October’s cost <b>' + money(oct.perDay) + ' a day</b> (' + oct.days + ' days, the same ' + money(oct.total) + ')' : '') + (jan ? ' — and January costs <b>' + money(jan.perDay) + ' a day</b>, because the internet was still $89 then and the month’s bills were ' + money(jan.total) + '.' : '.') + ' Each figure below is that month’s bills at the history’s own prices, divided by the real days in the month being viewed. No bill here is billed once a year — all ' + d.billCount + ' are monthly amounts, so no annual spreading is needed; if a bill were billed yearly, its daily cost would be its yearly price ÷ 365, the same 365 the year average below uses.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">' + esc(picked ? picked.label : '') + ' — per day</div><div class="kpi-value num">' + money(picked ? picked.perDay : 0) + '</div><div class="kpi-sub">' + money(picked ? picked.total : 0) + ' over ' + (picked ? picked.days : 0) + ' days</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Priciest bill per day · ' + esc(picked ? picked.label.split(' ')[0] : '') + '</div><div class="kpi-value num">' + money(d.priciestBill ? d.priciestBill.perDay : 0) + '</div><div class="kpi-sub">' + esc(d.priciestBill ? d.priciestBill.name : 'No bills priced') + ' — ' + money(d.priciestBill ? d.priciestBill.monthly : 0) + ' a month</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Priciest month per day</div><div class="kpi-value num">' + money(d.priciestMonth ? d.priciestMonth.perDay : 0) + '</div><div class="kpi-sub">' + esc(d.priciestMonth ? d.priciestMonth.label : '—') + ' — the same bills over only ' + (d.priciestMonth ? d.priciestMonth.days : 0) + ' days (2026 is not a leap year)</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Year average · 365 days</div><div class="kpi-value num">' + money(d.yearAvg365) + '</div><div class="kpi-sub">' + money(d.yearTotal) + ' across ' + d.monthsElapsed + ' months, spread over all 365 days of the year</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Month</th><th class="amount">Bills that month</th><th class="amount">Days</th><th class="amount">Per day</th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>January – November</b><br><span class="muted small">' + d.monthsElapsed + ' months · ' + d.elapsedDays + ' days so far</span></td><td class="amount"><b>' + money(d.yearTotal) + '</b></td><td class="amount"><b>' + d.elapsedDays + '</b></td><td class="amount"><b>' + money(d.yearAvgElapsed) + '</b></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The eleven months add up to <b>' + money(d.yearTotal) + '</b> — the bill-history card’s grand total exactly, because these are the same months at the same prices. Over the ' + d.elapsedDays + ' days that have passed that is <b>' + money(d.yearAvgElapsed) + ' a day</b>; spread across all 365 days of the year it is <b>' + money(d.yearAvg365) + ' a day</b>, December included — December has not happened yet, but at today’s prices its bills would be ' + money(d.decEstimate) + ' over 31 days, or <b>' + money(d.decPerDay) + ' a day</b>. ' + (d.cheapestMonth ? 'The cheapest month per day is ' + esc(d.cheapestMonth.label) + ' at ' + money(d.cheapestMonth.perDay) + '; the priciest is ' + esc(d.priciestMonth.label) + ' at ' + money(d.priciestMonth.perDay) + ' — the same bills, fewer days.' : '') + '</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/bills">Back to the bills ↑</a> <a class="btn ghost" href="#/calendar">Money calendar →</a></p></div>';
}
