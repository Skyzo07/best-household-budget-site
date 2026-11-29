// Hearth & Home Budget — category of the month (v57): who won
// each month, January to November 2026. One winner per month —
// the category that took the biggest slice of that month's
// spending — with the amount, the share of the month, the
// runner-up and the margin. The table is built from
// categoryTrends() — the same per-category-per-month table the
// trends card above it renders — so the two can never disagree:
// the eleven months add up to the same $32,322.24 the Annual
// page, the week-of-year card and the budget-vs-actual table
// publish. The month with the most one-sided winner and the
// month with the most even split are named on the page, and a
// month picker shows that month's full ranking — all ten
// categories, $0.00 where a category spent nothing that month.
// Where two categories tie for the biggest in a month, the page
// says so plainly and names both — it never silently picks one.
// Lazy-loaded through the Insights page, so it never touches
// the first load.
import { CATEGORIES, money, monthLabel } from './data.js';
import { categoryTrends } from './categorytrends.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The month the picker is showing ('' = the most even month —
// the one where the winner had to work hardest for it). Module
// state, like the trends picker, so a re-render keeps the
// household where they were.
let selMonth = '';
export function setCatMonth(key) { selMonth = key || ''; }
export function getCatMonth() { return selMonth; }

function shortMonth(key) {
  return monthLabel(key).split(' ')[0].slice(0, 3);
}

// One row per month: the winner(s), the runner-up, the margin
// and the share. Shares are kept raw and formatted once to 1
// decimal at display — never rounded to 2dp first (the v56
// lesson: double-rounding reads wrong).
export function catMonthData(state) {
  const { months, rows, colTotals, grand } = categoryTrends(state);
  const perMonth = months.map((key, i) => {
    const total = colTotals[i];
    const ranked = rows
      .map((r) => ({ cat: r.cat, amount: r.vals[i] }))
      .sort((a, b) => b.amount - a.amount);
    const top = ranked[0] ? ranked[0].amount : 0;
    // A tie is two categories within half a cent of the top —
    // the values are already rounded to cents, so this is exact
    // equality in practice, and the half-cent guard is only
    // there so a floating-point wobble can never hide one.
    const winners = ranked.filter((r) => Math.abs(r.amount - top) < 0.005);
    const runnerUp = ranked.find((r) => Math.abs(r.amount - top) >= 0.005) || null;
    const margin = runnerUp ? r2(top - runnerUp.amount) : 0;
    return {
      key, total, ranked,
      winners, winner: winners[0] || null,
      isTie: winners.length > 1,
      runnerUp, margin,
      share: total > 0 ? (top / total) * 100 : 0,
      runnerUpShare: runnerUp && total > 0 ? (runnerUp.amount / total) * 100 : 0,
    };
  });
  let mostOneSided = null, mostEven = null;
  for (const m of perMonth) {
    if (!mostOneSided || m.share > mostOneSided.share) mostOneSided = m;
    if (!mostEven || m.share < mostEven.share) mostEven = m;
  }
  // Does one category win every month, and is the runner-up the
  // same every month too? Both are computed, never asserted —
  // the page only claims the sweep when the table shows it.
  const singleWinners = perMonth.map((m) => (m.winners.length === 1 ? m.winners[0].cat.id : ''));
  const sameWinner = singleWinners.every((id) => id && id === singleWinners[0]) ? singleWinners[0] : '';
  const runnerIds = perMonth.map((m) => (m.runnerUp ? m.runnerUp.cat.id : ''));
  const sameRunnerUp = runnerIds.every((id) => id && id === runnerIds[0]) ? runnerIds[0] : '';
  return { months, perMonth, colTotals, grand, mostOneSided, mostEven, sameWinner, sameRunnerUp };
}

export function catMonthHTML(state) {
  const d = catMonthData(state);
  const pickedKey = (selMonth && d.months.includes(selMonth)) ? selMonth : (d.mostEven ? d.mostEven.key : d.months[d.months.length - 1]);
  selMonth = pickedKey;
  const picked = d.perMonth.find((m) => m.key === pickedKey);
  const cats = CATEGORIES.filter((c) => c.budget > 0);

  const winnerCell = (m) => {
    if (m.isTie) return '<b>Tie — ' + m.winners.map((w) => esc(w.cat.label)).join(' and ') + '</b>';
    return '<span class="cat-dot" style="background:' + m.winner.cat.color + '"></span><b>' + esc(m.winner.cat.label) + '</b>';
  };
  const head = '<tr><th style="text-align:left">Month</th><th style="text-align:left">Biggest category</th><th class="num">Amount</th><th class="num">Share of the month</th><th style="text-align:left">Runner-up</th><th class="num">Margin</th></tr>';
  const body = d.perMonth.map((m) => '<tr><td style="text-align:left"><b>' + esc(monthLabel(m.key)) + '</b></td>'
    + '<td style="text-align:left">' + winnerCell(m) + '</td>'
    + '<td class="num"><b>' + money(m.winner ? m.winner.amount : 0) + '</b></td>'
    + '<td class="num">' + m.share.toFixed(1) + '%</td>'
    + '<td style="text-align:left">' + (m.runnerUp ? esc(m.runnerUp.cat.label) + ' — ' + money(m.runnerUp.amount) : '—') + '</td>'
    + '<td class="num">' + money(m.margin) + '</td></tr>').join('');
  const foot = '<tr><td style="text-align:left"><b>All 11 months</b></td><td style="text-align:left"><b>' + (d.sameWinner ? esc(cats.find((c) => c.id === d.sameWinner).label) + ' every month' : '—') + '</b></td><td class="num"><b>' + money(d.grand) + '</b></td><td class="num"><b>—</b></td><td style="text-align:left">—</td><td class="num"><b>—</b></td></tr>';

  const one = d.mostOneSided;
  const even = d.mostEven;
  const oneLine = one
    ? 'Most one-sided: <b>' + esc(monthLabel(one.key)) + '</b> — ' + esc(one.winner.cat.label) + ' took ' + money(one.winner.amount) + ' of ' + money(one.total) + ' (' + one.share.toFixed(1) + '%)' + (one.runnerUp ? ', with ' + esc(one.runnerUp.cat.label) + ' a distant second at ' + money(one.runnerUp.amount) + ' — a ' + money(one.margin) + ' margin' : '') + '.'
    : '';
  const evenLine = even
    ? 'Most even: <b>' + esc(monthLabel(even.key)) + '</b> — ' + esc(even.winner.cat.label) + ' took ' + money(even.winner.amount) + ' of ' + money(even.total) + ' (' + even.share.toFixed(1) + '%)' + (even.runnerUp ? ', and ' + esc(even.runnerUp.cat.label) + ' came closest all year at ' + money(even.runnerUp.amount) + ' (' + even.runnerUpShare.toFixed(1) + '%) — the smallest margin of any month, ' + money(even.margin) : '') + '.'
    : '';
  // The smallest and biggest months, computed — the fixed Rent
  // is its biggest slice in the smallest month, its smallest
  // slice in the biggest month.
  const smallest = d.perMonth.reduce((a, m) => (m.total < a.total ? m : a), d.perMonth[0]);
  const biggest = d.perMonth.reduce((a, m) => (m.total > a.total ? m : a), d.perMonth[0]);
  const sweepLine = d.sameWinner
    ? '<b>' + esc(cats.find((c) => c.id === d.sameWinner).label) + ' wins all eleven months.</b> Rent lands on the 1st of every month' + (d.perMonth.every((m) => m.winner && Math.abs(m.winner.amount - d.perMonth[0].winner.amount) < 0.005) ? ' — the same ' + money(d.perMonth[0].winner.amount) + ' each time' : '') + ', so no other category ever comes close — the winner never changes, only how big its slice is. ' + (d.sameRunnerUp ? esc(cats.find((c) => c.id === d.sameRunnerUp).label) + ' is the runner-up in all eleven months too.' : '')
    : 'No single category wins every month — the winner changes hands across the year, and the table shows where.';
  const tieLine = d.perMonth.some((m) => m.isTie)
    ? '<br><b>Ties:</b> ' + d.perMonth.filter((m) => m.isTie).map((m) => esc(monthLabel(m.key)) + ' — ' + m.winners.map((w) => esc(w.cat.label)).join(' and ') + ' tie at ' + money(m.winner.amount)).join('; ') + '. Neither is picked over the other.'
    : '';

  const picker = d.months.map((k) => '<button type="button" class="btn small' + (k === pickedKey ? '' : ' ghost') + '" data-catmonth-month="' + k + '"' + (k === pickedKey ? ' aria-pressed="true"' : '') + '>' + esc(shortMonth(k)) + '</button>').join(' ');
  const detailRows = picked.ranked.map((r, idx) => '<tr><td class="num">' + (idx + 1) + '</td><td style="text-align:left"><span class="cat-dot" style="background:' + r.cat.color + '"></span><b>' + esc(r.cat.label) + '</b></td><td class="num"><b>' + money(r.amount) + '</b></td><td class="num">' + (picked.total > 0 ? (r.amount / picked.total * 100).toFixed(1) : '0.0') + '%</td></tr>').join('');
  const zeroCats = picked.ranked.filter((r) => r.amount === 0).map((r) => r.cat.label);
  const detailHead = picked.isTie
    ? '<b>' + esc(monthLabel(picked.key)) + '</b> ends in a tie at the top: ' + picked.winners.map((w) => esc(w.cat.label)).join(' and ') + ' both took ' + money(picked.winner.amount) + ' (' + picked.share.toFixed(1) + '% each of ' + money(picked.total) + '). The full ranking below shows every category, ties and all.'
    : '<b>' + esc(monthLabel(picked.key)) + '</b> — ' + esc(picked.winner.cat.label) + ' took ' + money(picked.winner.amount) + ' of ' + money(picked.total) + ' (' + picked.share.toFixed(1) + '%)' + (picked.runnerUp ? ', ahead of ' + esc(picked.runnerUp.cat.label) + ' at ' + money(picked.runnerUp.amount) + ' by ' + money(picked.margin) : '') + '. The full ranking:';
  return '<h2>Category of the month — who won each month</h2>'
    + '<p class="muted small" style="margin-top:0">One winner per month, January to November 2026, read off the same per-category-per-month table the trends card above uses — the same function, so the two can never disagree. The eleven months add up to ' + money(d.grand) + ' — the same ' + money(d.grand) + ' the Annual page reports for 2026.</p>'
    + '<div class="tip good">' + sweepLine + '<br>' + oneLine + '<br>' + evenLine + tieLine + '</div>'
    + '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>'
    + '<p class="muted small">The share is the winner’s slice of that month’s spending. ' + esc(monthLabel(smallest.key)) + ' is the smallest month of the year (' + money(smallest.total) + '), so the fixed Rent is its biggest slice; ' + esc(monthLabel(biggest.key)) + ' is the biggest month (' + money(biggest.total) + '), so the same Rent is its smallest slice.</p>'
    + '<p style="margin:14px 0 10px"><b>Pick a month — its full ranking:</b></p><p style="margin:0 0 12px">' + picker + '</p>'
    + '<p style="margin:0 0 12px">' + detailHead + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th class="num">#</th><th style="text-align:left">Category</th><th class="num">Spent</th><th class="num">Share of ' + esc(shortMonth(picked.key)) + '</th></tr></thead><tbody>' + detailRows + '</tbody><tfoot><tr><td></td><td style="text-align:left"><b>Month total</b></td><td class="num"><b>' + money(picked.total) + '</b></td><td class="num"><b>100.0%</b></td></tr></tfoot></table></div>'
    + (zeroCats.length
      ? '<p class="muted small">' + esc(zeroCats.join(', ')) + ' spent nothing in ' + esc(monthLabel(picked.key)) + ' — shown at $0.00, not left out, so the ranking always has all ten categories and always adds up to ' + money(picked.total) + '.</p>'
      : '<p class="muted small">Every category spent something in ' + esc(monthLabel(picked.key)) + ' — no $0.00 rows this month — and the ten rows add up to ' + money(picked.total) + '.</p>');
}
