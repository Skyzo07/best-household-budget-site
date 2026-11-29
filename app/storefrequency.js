// Hearth & Home Budget — store visit frequency (v53): how
// often the household shops where, counted live from the year's
// own transactions. A "store visit" is an expense charge at a
// shop the household actually goes to — the weekly supermarket
// run, a pizza night, fuel, a haircut. Five payees are NOT store
// visits and are named as such, with their charges and totals,
// so the table still reconciles exactly to the year's spending:
// visit charges plus not-a-visit charges equal the 97 charges
// and $32,322.24 the payees ranking shows. Salaries never appear
// here at all — they are income, not spending. The most-visited
// shop and the biggest-spend shop are named at the top, and a
// picker shows one shop's own charges, newest first — including
// its November slice, which is the same figure the shop's card
// on the Stores page above shows for the month. Lazy-loaded
// through the Stores page, so it never touches the first load.
import { categoryById, money, signedMoney, monthLabel } from './data.js';
import { storeById, storeForTx } from './stores.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Payees that took money in 2026 but are not a trip to a shop:
// the rent is a transfer to the landlord, the utilities are
// monthly bills, the school fees are a term bill, and the
// streaming is a subscription with nothing to visit.
export const STORE_VISIT_EXCLUDED = {
  lettings: 'Rent — a monthly transfer to the landlord, not a trip to a shop.',
  'city-power': 'Electricity — a monthly utility bill, paid, not visited.',
  'city-water': 'Water — a monthly utility bill, paid, not visited.',
  school: 'School fees — a term bill, not a shop visit.',
  streambox: 'StreamBox — a monthly streaming subscription, nothing to visit.',
};

let freqSortMode = 'spend';
let freqSelected = 'supermart';
export function getFreqStore() { return freqSelected; }
export function setFreqStore(id) {
  freqSelected = id || '';
  return true;
}
export function setFreqSort(mode) {
  if (['spend', 'trips'].includes(mode)) freqSortMode = mode;
}

// One row per shop the household actually visited this year:
// visits (charge count), total spent, average per visit, biggest
// single charge, and the first and last visit — plus the shop's
// slice of the current month, so the table can be checked
// against the Stores page above it.
export function storeFrequency(state) {
  const year = String(state.currentMonth || '').slice(0, 4);
  const key = state.currentMonth;
  const exp = (state.transactions || []).filter((t) => String(t.date || '').slice(0, 4) === year && t.kind === 'expense');
  const grandTotal = r2(exp.reduce((a, t) => a + (Number(t.amount) || 0), 0));
  const byId = {};
  for (const t of exp) {
    const id = storeForTx(t);
    if (!byId[id]) byId[id] = { id, visits: 0, total: 0, biggest: null, first: t.date, last: t.date, txs: [] };
    const r = byId[id];
    const amt = Number(t.amount) || 0;
    r.visits += 1;
    r.total = r2(r.total + amt);
    if (!r.biggest || amt > Number(r.biggest.amount)) r.biggest = t;
    if (t.date < r.first) r.first = t.date;
    if (t.date > r.last) r.last = t.date;
    r.txs.push(t);
  }
  const excludedRows = Object.keys(STORE_VISIT_EXCLUDED).map((id) => {
    const meta = storeById(id);
    const r = byId[id];
    return {
      id,
      name: meta ? meta.name : id,
      reason: STORE_VISIT_EXCLUDED[id],
      charges: r ? r.visits : 0,
      total: r ? r.total : 0,
    };
  }).filter((r) => r.charges > 0);
  const exclCount = excludedRows.reduce((a, r) => a + r.charges, 0);
  const exclTotal = r2(excludedRows.reduce((a, r) => a + r.total, 0));
  const rows = Object.values(byId)
    .filter((r) => !STORE_VISIT_EXCLUDED[r.id])
    .map((r) => {
      const meta = storeById(r.id);
      const novTxs = r.txs.filter((t) => String(t.date || '').slice(0, 7) === key);
      return {
        id: r.id,
        name: meta ? meta.name : r.id,
        kind: meta ? meta.kind : '',
        visits: r.visits,
        total: r.total,
        avg: r.visits ? r2(r.total / r.visits) : 0,
        biggest: r.biggest,
        first: r.first,
        last: r.last,
        txs: r.txs.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))),
        novVisits: novTxs.length,
        novTotal: r2(novTxs.reduce((a, t) => a + (Number(t.amount) || 0), 0)),
      };
    });
  const visitTotal = r2(rows.reduce((a, r) => a + r.total, 0));
  const visitCount = rows.reduce((a, r) => a + r.visits, 0);
  for (const r of rows) r.share = visitTotal > 0 ? (r.total / visitTotal) * 100 : 0;
  if (freqSortMode === 'trips') rows.sort((a, b) => (b.visits - a.visits) || (b.total - a.total));
  else rows.sort((a, b) => (b.total - a.total) || (b.visits - a.visits));
  const mostVisited = rows.slice().sort((a, b) => (b.visits - a.visits) || (b.total - a.total))[0] || null;
  const biggestSpend = rows.slice().sort((a, b) => (b.total - a.total) || (b.visits - a.visits))[0] || null;
  return {
    year,
    key,
    rows,
    shops: rows.length,
    visits: visitCount,
    total: visitTotal,
    grandTotal,
    grandCount: exp.length,
    excludedRows,
    exclCount,
    exclTotal,
    mostVisited,
    biggestSpend,
  };
}

export function storeFrequencyHTML(state) {
  const f = storeFrequency(state);
  if (!f.rows.length) {
    return '<div class="card" id="stores-frequency-card" style="margin-top:16px"><h2>How often we shop where</h2>'
      + '<p class="muted">No expenses recorded in ' + esc(f.year) + ' yet — add the first transaction and its shop appears here.</p></div>';
  }
  const mv = f.mostVisited;
  const bs = f.biggestSpend;
  const sortBtn = (mode, label) => '<button type="button" class="btn small' + (freqSortMode === mode ? ' primary' : ' ghost') + '" data-freq-sort="' + mode + '"' + (freqSortMode === mode ? ' aria-pressed="true"' : '') + '>' + label + '</button>';
  const tableRows = f.rows.map((r, i) => {
    const span = r.first === r.last ? fmtShort(r.first) : fmtShort(r.first) + ' – ' + fmtShort(r.last);
    return '<tr' + (freqSelected === r.id ? ' style="background:#f4ede1"' : '') + '><td><b>#' + (i + 1) + '</b></td>'
      + '<td style="text-align:left"><b>' + esc(r.name) + '</b></td>'
      + '<td>' + esc(r.kind) + '</td>'
      + '<td class="amount">' + r.visits + '</td>'
      + '<td class="amount"><b>' + money(r.total) + '</b></td>'
      + '<td class="amount">' + money(r.avg) + '</td>'
      + '<td class="amount">' + r.share.toFixed(1) + '%</td>'
      + '<td class="amount">' + money(r.biggest.amount) + '<span class="muted small" style="display:block">' + esc(fmtShort(r.biggest.date)) + '</span></td>'
      + '<td class="amount">' + esc(span) + '</td>'
      + '<td><button class="icon-btn" data-freq-pick="' + esc(r.id) + '">' + (freqSelected === r.id ? 'Showing ✓' : 'View') + '</button></td></tr>';
  }).join('');
  const exclLines = f.excludedRows.map((r) => '<b>' + esc(r.name) + '</b> — ' + money(r.total) + ' across ' + r.charges + ' charge' + (r.charges === 1 ? '' : 's') + ': ' + esc(r.reason)).join(' ');
  let detail = '';
  if (freqSelected) {
    const r = f.rows.find((x) => x.id === freqSelected);
    if (r) {
      const txRows = r.txs.map((t) => {
        const cat = categoryById(t.category);
        return '<tr><td class="num">' + esc(fmtLong(t.date)) + '</td><td><b>' + esc(t.description) + '</b></td><td><span class="cat-dot" style="background:' + cat.color + '"></span>' + esc(cat.label) + '</td><td class="amount"><span class="neg">' + signedMoney('expense', t.amount) + '</span></td></tr>';
      }).join('');
      const novLine = r.novVisits > 0
        ? 'In ' + monthLabel(f.key) + ': <b>' + r.novVisits + ' charge' + (r.novVisits === 1 ? '' : 's') + ', ' + money(r.novTotal) + '</b> — the same figure the ' + esc(r.name) + ' card above shows for ' + monthLabel(f.key) + '.'
        : 'No charges at ' + esc(r.name) + ' in ' + monthLabel(f.key) + ' — so it has no card on this month’s Stores page above.';
      detail = '<div id="freq-detail" style="margin-top:16px"><h3>' + esc(r.name) + ' — ' + r.visits + ' visit' + (r.visits === 1 ? '' : 's') + ', ' + money(r.total) + ' in ' + esc(f.year) + '</h3>'
        + '<p class="muted small" style="margin-top:0">Average ' + money(r.avg) + ' a visit · biggest single charge ' + money(r.biggest.amount) + ' on ' + esc(fmtLong(r.biggest.date)) + ' · ' + r.share.toFixed(1) + '% of the year’s shop spending · first ' + esc(fmtLong(r.first)) + ' · last ' + esc(fmtLong(r.last)) + '. ' + novLine + ' Newest first — these are the same transactions the table above counts.</p>'
        + '<div class="table-scroll"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount">Amount</th></tr></thead><tbody>' + txRows + '</tbody></table></div></div>';
    }
  }
  return '<div class="card" id="stores-frequency-card" style="margin-top:16px"><h2>How often we shop where — ' + esc(f.year) + '</h2>'
    + '<p class="muted small" style="margin-top:0">Every expense charge in ' + esc(f.year) + ' grouped by the shop it went to, counted live from the transactions — the same shop rules the Stores page above uses, so a charge never lands in two places. Ranked by total spent, biggest first.</p>'
    + '<div class="grid kpis" style="margin-top:8px">'
    + '<div class="card kpi"><div class="kpi-label">Shops visited</div><div class="kpi-value num">' + f.shops + '</div><div class="kpi-sub">' + f.visits + ' visits between them in ' + esc(f.year) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Spent at shops</div><div class="kpi-value num">' + money(f.total) + '</div><div class="kpi-sub">' + money(f.total / f.visits) + ' a visit on average, across ' + f.visits + ' visits</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Most-visited shop</div><div class="kpi-value num">' + esc(mv.name) + '</div><div class="kpi-sub">' + mv.visits + ' visits · ' + money(mv.total) + ' spent there</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Biggest-spend shop</div><div class="kpi-value num">' + esc(bs.name) + '</div><div class="kpi-sub">' + money(bs.total) + ' · ' + bs.share.toFixed(1) + '% of the year’s shop spending' + (bs.id === mv.id ? ' — the same shop as the most-visited one' : '') + '</div></div>'
    + '</div>'
    + '<p style="margin-top:12px"><b>What counts as a store visit:</b> an expense charge at a shop the household goes to — the supermarket, the market, a restaurant, the fuel station, the pharmacy, the cinema. <b>What does not:</b> ' + exclLines + ' Those ' + f.exclCount + ' charges (' + money(f.exclTotal) + ') are not visits, and salaries are never here at all — pay is income, not spending. It still reconciles exactly: ' + f.visits + ' visit charges (' + money(f.total) + ') + ' + f.exclCount + ' not-a-visit charges (' + money(f.exclTotal) + ') = ' + f.grandCount + ' charges (' + money(f.grandTotal) + ') — the year’s spending, the same ' + money(f.grandTotal) + ' the payees ranking shows.</p>'
    + '<p class="muted small">Sort: ' + sortBtn('spend', 'Most spent') + ' ' + sortBtn('trips', 'Most visits') + '</p>'
    + '<p style="margin:0 0 12px"><label class="muted small" for="store-freq-pick">Show one shop’s charges: </label>'
    + '<select id="store-freq-pick" aria-label="Pick a shop to show"><option value=""' + (freqSelected === '' ? ' selected' : '') + '>All shops — table only</option>'
    + f.rows.map((r) => '<option value="' + esc(r.id) + '"' + (freqSelected === r.id ? ' selected' : '') + '>' + esc(r.name) + ' — ' + r.visits + ' visits, ' + money(r.total) + '</option>').join('')
    + '</select>' + (freqSelected ? ' <button class="btn small ghost" data-freq-clear>Clear</button>' : '') + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Rank</th><th style="text-align:left">Shop</th><th>Kind</th><th class="amount">Visits</th><th class="amount">Total spent</th><th class="amount">Avg per visit</th><th class="amount">Share</th><th class="amount">Biggest charge</th><th class="amount">First – last</th><th></th></tr></thead><tbody>' + tableRows + '</tbody></table></div>'
    + '<p class="muted small">A shop’s “first – last” is the span its charges cover in ' + esc(f.year) + ' — SuperMart runs January to November because the weekly shop never stops; a one-off like the zoo shows a single day. The two grocery shops with no recorded visit this year, Bakery Corner and the Fish Market, are not in the table — the household’s grocery notes never sent a shop there.</p>'
    + detail + '</div>';
}
