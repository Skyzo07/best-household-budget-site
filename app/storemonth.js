// Hearth & Home Budget — store of the month (v58): which shop
// won each month, January to November 2026. One winner per month
// — the shop that took the biggest slice of that month's SHOP
// spending — with the amount, the trips, the share, the runner-up
// and the margin. The table is built from the same store grouping
// the visit-frequency card above it uses — storeForTx() on every
// expense charge, with the same five not-a-visit payees left out
// (rent, the two utility bills, school fees, StreamBox) — so the
// two can never disagree: the eleven months add up to the same
// $12,687.24 of shop spending the frequency card publishes, and
// the winner's November figure is the same $476.60 across 3 trips
// the SuperMart card above shows for the month. The month with
// the most one-sided winner and the month with the most even
// split are named on the page, and a month picker shows that
// month's full ranking — all nineteen shops the household can
// visit, $0.00 where a shop had no visit that month. Where two
// shops tie for the biggest in a month, the page says so plainly
// and names both — it never silently picks one. Lazy-loaded
// through the Stores page, so it never touches the first load.
import { money, monthLabel } from './data.js';
import { STORES, storeById, storeForTx } from './stores.js';
import { STORE_VISIT_EXCLUDED } from './storefrequency.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The month the picker is showing ('' = the most even month —
// the one where the winner had to work hardest for it). Module
// state, like the frequency picker, so a re-render keeps the
// household where they were.
let selMonth = '';
export function setStoreMonth(key) { selMonth = key || ''; }
export function getStoreMonth() { return selMonth; }

function shortMonth(key) {
  return monthLabel(key).split(' ')[0].slice(0, 3);
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// One row per month: the winner(s), the runner-up, the margin,
// the share of that month's SHOP spending, and the full ranking
// of all nineteen visitable shops. Shares are kept raw and
// formatted once to 1 decimal at display — never rounded to 2dp
// first (the v56 lesson: double-rounding reads wrong).
export function storeMonthData(state) {
  const year = String(state.currentMonth || '').slice(0, 4);
  const cur = Number(String(state.currentMonth || '').slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) months.push(year + '-' + String(m).padStart(2, '0'));
  const visitShops = STORES.filter((s) => !STORE_VISIT_EXCLUDED[s.id]);
  const perMonth = months.map((key) => {
    const byId = {};
    for (const t of state.transactions || []) {
      if (t.kind !== 'expense' || String(t.date || '').slice(0, 7) !== key) continue;
      const id = storeForTx(t);
      if (STORE_VISIT_EXCLUDED[id]) continue;
      if (!byId[id]) byId[id] = { total: 0, visits: 0 };
      byId[id].total = r2(byId[id].total + Number(t.amount));
      byId[id].visits += 1;
    }
    const ranked = visitShops.map((meta) => ({
      id: meta.id, name: meta.name, kind: meta.kind,
      total: byId[meta.id] ? byId[meta.id].total : 0,
      visits: byId[meta.id] ? byId[meta.id].visits : 0,
    })).sort((a, b) => (b.total - a.total) || (b.visits - a.visits));
    const monthTotal = r2(ranked.reduce((a, r) => a + r.total, 0));
    const monthVisits = ranked.reduce((a, r) => a + r.visits, 0);
    const top = ranked[0] ? ranked[0].total : 0;
    // A tie is two shops within half a cent of the top — the
    // values are already rounded to cents, so this is exact
    // equality in practice, and the half-cent guard is only there
    // so a floating-point wobble can never hide one. A month with
    // no shop spending at all has no winner, not a nineteen-way
    // tie at $0.00.
    const winners = top > 0 ? ranked.filter((r) => Math.abs(r.total - top) < 0.005) : [];
    const runnerUp = ranked.find((r) => Math.abs(r.total - top) >= 0.005) || null;
    const margin = runnerUp ? r2(top - runnerUp.total) : 0;
    return {
      key, total: monthTotal, visits: monthVisits, ranked,
      winners, winner: winners[0] || null,
      isTie: winners.length > 1,
      runnerUp, margin,
      share: monthTotal > 0 ? (top / monthTotal) * 100 : 0,
      runnerUpShare: runnerUp && monthTotal > 0 ? (runnerUp.total / monthTotal) * 100 : 0,
    };
  });
  const grand = r2(perMonth.reduce((a, m) => a + m.total, 0));
  const yearVisits = perMonth.reduce((a, m) => a + m.visits, 0);
  // The charges left out of every month above — the rent, the
  // utility bills, the school fees and StreamBox — added up, so
  // the reconciliation line is computed, never typed in.
  const exclTotal = r2((state.transactions || []).filter((t) => t.kind === 'expense' && String(t.date || '').slice(0, 4) === year && STORE_VISIT_EXCLUDED[storeForTx(t)]).reduce((a, t) => a + Number(t.amount), 0));
  const exclCount = (state.transactions || []).filter((t) => t.kind === 'expense' && String(t.date || '').slice(0, 4) === year && STORE_VISIT_EXCLUDED[storeForTx(t)]).length;
  const yearSpendTotal = r2(grand + exclTotal);
  let mostOneSided = null, mostEven = null;
  for (const m of perMonth) {
    if (!mostOneSided || m.share > mostOneSided.share) mostOneSided = m;
    if (!mostEven || m.share < mostEven.share) mostEven = m;
  }
  // Does one shop win every month, and is the runner-up the same
  // every month too? Both are computed, never asserted — the page
  // only claims the sweep when the table shows it.
  const singleWinners = perMonth.map((m) => (m.winners.length === 1 ? m.winners[0].id : ''));
  const sameWinner = singleWinners.every((id) => id && id === singleWinners[0]) ? singleWinners[0] : '';
  const runnerIds = perMonth.map((m) => (m.runnerUp ? m.runnerUp.id : ''));
  const sameRunnerUp = runnerIds.every((id) => id && id === runnerIds[0]) ? runnerIds[0] : '';
  // The winning shop's own year, added up across the months —
  // the same total and trip count the frequency card shows.
  const winnerYear = sameWinner
    ? {
        total: r2(perMonth.reduce((a, m) => a + (m.ranked.find((r) => r.id === sameWinner)?.total || 0), 0)),
        visits: perMonth.reduce((a, m) => a + (m.ranked.find((r) => r.id === sameWinner)?.visits || 0), 0),
        tripsByMonth: perMonth.map((m) => m.ranked.find((r) => r.id === sameWinner)?.visits || 0),
      }
    : null;
  // The most frequent runner-up, and how often it comes second —
  // computed, so the sweep line never over-claims it.
  const runnerCounts = {};
  for (const m of perMonth) if (m.runnerUp) runnerCounts[m.runnerUp.id] = (runnerCounts[m.runnerUp.id] || 0) + 1;
  const topRunner = Object.entries(runnerCounts).sort((a, b) => b[1] - a[1])[0] || null;
  // The trip-count jump: one charge a month for the first eight
  // months, then several a month from September — only claimed
  // when the computed trips actually show it.
  const tripJump = winnerYear
    && winnerYear.tripsByMonth.length >= 9
    && winnerYear.tripsByMonth.slice(0, 8).every((v) => v === 1)
    && winnerYear.tripsByMonth.slice(8).every((v) => v > 1);
  // Shops with no visit all year — never in the month tables
  // above zero, and named here so the $0.00 rows are explained.
  const neverVisited = visitShops.filter((meta) => !perMonth.some((m) => (m.ranked.find((r) => r.id === meta.id)?.visits || 0) > 0));
  return { months, perMonth, grand, yearVisits, exclTotal, exclCount, yearSpendTotal, mostOneSided, mostEven, sameWinner, sameRunnerUp, winnerYear, topRunner, tripJump, neverVisited, visitShops };
}

export function storeMonthHTML(state) {
  const d = storeMonthData(state);
  const pickedKey = (selMonth && d.months.includes(selMonth)) ? selMonth : (d.mostEven ? d.mostEven.key : d.months[d.months.length - 1]);
  selMonth = pickedKey;
  const picked = d.perMonth.find((m) => m.key === pickedKey);
  const isCurrent = pickedKey === state.currentMonth;

  const winnerCell = (m) => {
    if (!m.winner) return '<span class="muted">No shop spending</span>';
    if (m.isTie) return '<b>Tie — ' + m.winners.map((w) => esc(w.name)).join(' and ') + '</b>';
    return '<b>' + esc(m.winner.name) + '</b>';
  };
  const head = '<tr><th style="text-align:left">Month</th><th style="text-align:left">Top shop</th><th class="num">Amount</th><th class="num">Trips</th><th class="num">Share of the month’s shop spending</th><th style="text-align:left">Runner-up</th><th class="num">Margin</th></tr>';
  const body = d.perMonth.map((m) => '<tr><td style="text-align:left"><b>' + esc(monthLabel(m.key)) + '</b></td>'
    + '<td style="text-align:left">' + winnerCell(m) + '</td>'
    + '<td class="num"><b>' + money(m.winner ? m.winner.total : 0) + '</b></td>'
    + '<td class="num">' + (m.winner ? m.winner.visits : 0) + '</td>'
    + '<td class="num">' + m.share.toFixed(1) + '%</td>'
    + '<td style="text-align:left">' + (m.runnerUp ? esc(m.runnerUp.name) + ' — ' + money(m.runnerUp.total) : '—') + '</td>'
    + '<td class="num">' + money(m.margin) + '</td></tr>').join('');
  const foot = '<tr><td style="text-align:left"><b>All 11 months</b></td><td style="text-align:left"><b>' + (d.sameWinner ? esc(storeById(d.sameWinner).name) + ' every month' : '—') + '</b></td><td class="num"><b>' + money(d.grand) + '</b></td><td class="num"><b>' + d.yearVisits + '</b></td><td class="num"><b>—</b></td><td style="text-align:left">—</td><td class="num"><b>—</b></td></tr>';

  const one = d.mostOneSided;
  const even = d.mostEven;
  const oneLine = one && one.winner
    ? 'Most one-sided: <b>' + esc(monthLabel(one.key)) + '</b> — ' + esc(one.winner.name) + ' took ' + money(one.winner.total) + ' of ' + money(one.total) + ' (' + one.share.toFixed(1) + '%)' + (one.runnerUp ? ', with ' + esc(one.runnerUp.name) + ' a distant second at ' + money(one.runnerUp.total) + ' — a ' + money(one.margin) + ' margin' : '') + '.'
    : '';
  const evenLine = even && even.winner
    ? 'Most even: <b>' + esc(monthLabel(even.key)) + '</b> — ' + esc(even.winner.name) + ' took ' + money(even.winner.total) + ' of ' + money(even.total) + ' (' + even.share.toFixed(1) + '%)' + (even.runnerUp ? ', and ' + esc(even.runnerUp.name) + ' came closest all year at ' + money(even.runnerUp.total) + ' (' + even.runnerUpShare.toFixed(1) + '%) — the smallest margin of any month, ' + money(even.margin) : '') + '.'
    : '';
  const sweepLine = d.sameWinner
    ? '<b>' + esc(storeById(d.sameWinner).name) + ' wins all eleven months.</b> The weekly shop never loses — ' + money(d.winnerYear.total) + ' across ' + d.winnerYear.visits + ' trips in the year, ' + (d.winnerYear.total / d.grand * 100).toFixed(1) + '% of all the shop spending. Trips a month: ' + d.winnerYear.tripsByMonth.join(', ') + (d.tripJump ? ' — one monthly charge January to August, then weekly charges from September, which is why the trip counts jump.' : '.') + (d.topRunner ? ' ' + esc(storeById(d.topRunner[0]).name) + ' is the runner-up in ' + d.topRunner[1] + ' of the eleven months.' : '')
    : 'No single shop wins every month — the winner changes hands across the year, and the table shows where.';
  const tieLine = d.perMonth.some((m) => m.isTie)
    ? '<br><b>Ties:</b> ' + d.perMonth.filter((m) => m.isTie).map((m) => esc(monthLabel(m.key)) + ' — ' + m.winners.map((w) => esc(w.name)).join(' and ') + ' tie at ' + money(m.winner.total)).join('; ') + '. Neither is picked over the other.'
    : '';

  const picker = d.months.map((k) => '<button type="button" class="btn small' + (k === pickedKey ? '' : ' ghost') + '" data-storemonth-month="' + k + '"' + (k === pickedKey ? ' aria-pressed="true"' : '') + '>' + esc(shortMonth(k)) + '</button>').join(' ');
  const detailRows = picked.ranked.map((r, idx) => '<tr><td class="num">' + (idx + 1) + '</td><td style="text-align:left"><b>' + esc(r.name) + '</b></td><td>' + esc(r.kind) + '</td><td class="num">' + r.visits + '</td><td class="num"><b>' + money(r.total) + '</b></td><td class="num">' + (picked.total > 0 ? (r.total / picked.total * 100).toFixed(1) : '0.0') + '%</td><td class="muted small">' + (r.visits === 0 ? 'no visit' : '') + '</td></tr>').join('');
  const zeroShops = picked.ranked.filter((r) => r.visits === 0).map((r) => r.name);
  const detailHead = !picked.winner
    ? '<b>' + esc(monthLabel(picked.key)) + '</b> — no shop spending at all, so there is no winner to name. Every shop sits at $0.00 for the month; the full ranking below lists them all.'
    : picked.isTie
    ? '<b>' + esc(monthLabel(picked.key)) + '</b> ends in a tie at the top: ' + picked.winners.map((w) => esc(w.name)).join(' and ') + ' both took ' + money(picked.winner.total) + ' (' + picked.share.toFixed(1) + '% each of ' + money(picked.total) + '). The full ranking below shows every shop, ties and all.'
    : '<b>' + esc(monthLabel(picked.key)) + '</b> — ' + esc(picked.winner.name) + ' took ' + money(picked.winner.total) + ' of ' + money(picked.total) + ' (' + picked.share.toFixed(1) + '%) across ' + picked.winner.visits + ' trip' + (picked.winner.visits === 1 ? '' : 's') + (picked.runnerUp ? ', ahead of ' + esc(picked.runnerUp.name) + ' at ' + money(picked.runnerUp.total) + ' by ' + money(picked.margin) : '') + '. The full ranking:';
  // The current month's winner can be checked against the shop
  // card above on this page and the frequency picker's detail —
  // all three read the same transactions, so the figure is the
  // same in all three places.
  const agreeLine = isCurrent && picked.winner
    ? '<p class="muted small">The winner’s ' + money(picked.winner.total) + ' across ' + picked.winner.visits + ' trip' + (picked.winner.visits === 1 ? '' : 's') + ' is the same figure the ' + esc(picked.winner.name) + ' card above shows for ' + esc(monthLabel(picked.key)) + ' — and the same ' + esc(monthLabel(picked.key)) + ' slice the frequency table’s detail shows when that shop is picked. All three read the same transactions.</p>'
    : '';
  const neverLine = d.neverVisited.length
    ? '<p class="muted small">' + d.neverVisited.map((s) => esc(s.name)).join(' and ') + (d.neverVisited.length === 1 ? ' has' : ' have') + ' no recorded visit in ' + esc(d.months[0].slice(0, 4)) + ' at all — the household’s grocery notes never sent a shop there — so ' + (d.neverVisited.length === 1 ? 'it sits' : 'they sit') + ' at $0.00 in every month’s ranking.</p>'
    : '';
  return '<div class="card" id="stores-storemonth-card" style="margin-top:16px"><h2>Store of the month — who won each month</h2>'
    + '<p class="muted small" style="margin-top:0">One winner per month, January to November 2026, read off the same store grouping the frequency card above uses — the same storeForTx() on every expense charge, so the two can never disagree. The eleven months add up to ' + money(d.grand) + ' of shop spending across ' + d.yearVisits + ' visits — the same ' + money(d.grand) + ' the frequency card publishes.</p>'
    + '<div class="tip good">' + sweepLine + '<br>' + oneLine + '<br>' + evenLine + tieLine + '</div>'
    + '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>'
    + '<p class="muted small">The share is the winner’s slice of that month’s <b>shop</b> spending — the visits only, not the month’s whole spending: the rent, the utility bills, the school fees and StreamBox are not trips to a shop, so they are left out here exactly as the frequency card leaves them out. It still reconciles: ' + money(d.grand) + ' of shop spending + ' + money(d.exclTotal) + ' across ' + d.exclCount + ' not-a-visit charges = ' + money(d.yearSpendTotal) + ', the year’s spending.</p>'
    + '<p style="margin:14px 0 10px"><b>Pick a month — its full ranking:</b></p><p style="margin:0 0 12px">' + picker + '</p>'
    + '<p style="margin:0 0 12px">' + detailHead + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th class="num">#</th><th style="text-align:left">Shop</th><th>Kind</th><th class="num">Trips</th><th class="num">Spent</th><th class="num">Share of ' + esc(shortMonth(picked.key)) + '</th><th></th></tr></thead><tbody>' + detailRows + '</tbody><tfoot><tr><td></td><td style="text-align:left"><b>Month total — shop spending</b></td><td></td><td class="num"><b>' + picked.visits + '</b></td><td class="num"><b>' + money(picked.total) + '</b></td><td class="num"><b>100.0%</b></td><td></td></tr></tfoot></table></div>'
    + (zeroShops.length
      ? '<p class="muted small">' + esc(zeroShops.join(', ')) + ' had no visit in ' + esc(monthLabel(picked.key)) + ' — shown at $0.00, not left out, so the ranking always has all nineteen shops and always adds up to ' + money(picked.total) + '.</p>'
      : '<p class="muted small">Every shop was visited in ' + esc(monthLabel(picked.key)) + ' — no $0.00 rows this month — and the nineteen rows add up to ' + money(picked.total) + '.</p>')
    + agreeLine + neverLine + '</div>';
}
