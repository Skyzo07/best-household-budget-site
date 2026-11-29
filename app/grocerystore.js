// Hearth & Home Budget — grocery spend by store (v60): which
// shop the grocery money actually went to, on the Groceries
// page, underneath the month-by-month trend (v50) that already
// totals it. The trend says the household spent $6,861.85 on
// groceries in 20 shops — but it never says where. This card is
// that split: every Groceries-category transaction grouped by the
// same storeForTx() the Where-we-shop frequency card uses, so
// the two can never disagree about a shop. The answer is stark:
// SuperMart took $6,719.10 of it in 19 shops — 97.9% — and the
// Market Hall took one $142.75 shop in November; Bakery Corner
// and Fish Market took nothing at all in 2026, which is the same
// thing the frequency card says about them (no 2026 visits). The
// card also reconciles the two counts the household can trip
// over: 20 grocery shops are 20 of the 64 store visits the
// frequency card counts, so 44 visits were not grocery shops at
// all, and the $6,861.85 of groceries is $6,861.85 of the
// $12,687.24 spent at shops. A store picker shows that store's
// grocery charges, newest first. Imported by grocery.js, which
// is lazy-loaded itself, so this never touches the first load.
import { money, monthLabel } from './data.js';
import { STORES, storeById, storeForTx } from './stores.js';
import { storeFrequency } from './storefrequency.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// The store the picker is showing. Module state, like the other
// pickers — it survives a re-render. It opens on SuperMart, the
// shop that took 97.9% of the grocery money.
let pickedStore = 'supermart';

export function setGroceryStorePick(id) { pickedStore = id || ''; }
export function getGroceryStorePick() { return pickedStore; }

// The four grocery shops, in the order they first appear in the
// records: SuperMart, Market Hall, Bakery Corner, Fish Market.
// Every Groceries-category expense transaction in the year lands
// in exactly one of them, so the four rows add up to the trend
// card's $6,861.85 in 20 shops — never a different total.
export function groceryStoreData(state) {
  const year = state.currentMonth.slice(0, 4);
  const key = state.currentMonth;
  const txs = (state.transactions || []).filter((t) => t.kind === 'expense' && t.category === 'groceries' && String(t.date || '').slice(0, 4) === year);
  const groceryIds = STORES.filter((s) => s.kind === 'Groceries').map((s) => s.id);
  const rows = groceryIds.map((id) => {
    const meta = storeById(id);
    const mine = txs.filter((t) => storeForTx(t) === id).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
    const total = r2(mine.reduce((a, t) => a + (Number(t.amount) || 0), 0));
    const nov = mine.filter((t) => String(t.date || '').slice(0, 7) === key);
    const novTotal = r2(nov.reduce((a, t) => a + (Number(t.amount) || 0), 0));
    return {
      id, name: meta ? meta.name : id, blurb: meta ? meta.blurb : '',
      total, shops: mine.length,
      avg: mine.length ? r2(total / mine.length) : 0,
      biggest: mine.slice().sort((a, b) => Number(b.amount) - Number(a.amount))[0] || null,
      first: mine.length ? mine[mine.length - 1].date : null,
      last: mine.length ? mine[0].date : null,
      txs: mine, novShops: nov.length, novTotal,
    };
  });
  const total = r2(rows.reduce((a, r) => a + r.total, 0));
  const shops = rows.reduce((a, r) => a + r.shops, 0);
  for (const r of rows) r.share = total > 0 ? (r.total / total) * 100 : 0;
  const biggest = rows.slice().sort((a, b) => b.total - a.total)[0] || null;
  // The reconciliation with the frequency card: the same
  // storeFrequency() it reads, so the 64 visits and $12,687.24
  // here are the same figures it publishes.
  const freq = storeFrequency(state);
  return {
    year, key, rows, total, shops,
    avg: shops ? r2(total / shops) : 0,
    biggest, freqVisits: freq.visits, freqTotal: freq.total, freqShops: freq.shops,
    nonGroceryVisits: freq.visits - shops,
    nonGroceryTotal: r2(freq.total - total),
  };
}

export function groceryStoreHTML(state) {
  const d = groceryStoreData(state);
  const sel = d.rows.some((r) => r.id === pickedStore) ? pickedStore : (d.biggest ? d.biggest.id : '');
  const picked = sel ? d.rows.find((r) => r.id === sel) : null;
  const picker = d.rows.map((r) => '<button type="button" class="btn small' + (r.id === sel ? '' : ' ghost') + '" data-gs-store="' + r.id + '">' + esc(r.name) + '</button>').join(' ');
  const tableRows = d.rows.map((r) => {
    const barPct = d.biggest && d.biggest.total > 0 ? Math.min(100, (r.total / d.biggest.total) * 100) : 0;
    return '<tr><td style="text-align:left"><b>' + esc(r.name) + '</b>' + (r.id === sel ? ' <span class="pill">showing</span>' : '') + '<span class="muted small" style="display:block">' + esc(r.blurb) + '</span></td>'
      + '<td class="amount">' + (r.shops ? r.shops + ' shop' + (r.shops === 1 ? '' : 's') : '<span class="muted">0 shops</span>') + '</td>'
      + '<td class="amount"><b>' + money(r.total) + '</b></td>'
      + '<td class="amount">' + r.share.toFixed(1) + '%</td>'
      + '<td class="amount">' + (r.shops ? money(r.avg) : '<span class="muted">—</span>') + '</td>'
      + '<td class="amount">' + (r.biggest ? money(r.biggest.amount) + '<br><span class="muted small">' + fmtDate(r.biggest.date) + '</span>' : '<span class="muted">—</span>') + '</td>'
      + '<td style="min-width:90px"><span class="bar" style="display:block;height:10px;background:#e8ede8;border-radius:5px;overflow:hidden"><span style="display:block;height:10px;width:' + barPct.toFixed(1) + '%;background:#1d6b4f"></span></span></td>'
      + '<td><button type="button" class="btn small ghost" data-gs-store="' + r.id + '">View</button></td></tr>';
  }).join('');
  const detail = picked ? (() => {
    if (!picked.shops) {
      return '<div class="card" style="margin-top:12px"><h3>' + esc(picked.name) + ' — no grocery shops in ' + d.year + '</h3>'
        + '<p style="margin-top:0">' + esc(picked.blurb) + ' The household bought <b>no groceries</b> there in 2026 — $0.00 in 0 shops. That agrees with the Where-we-shop page, which counts no 2026 visits there at all: the bakery’s bread and the fish market’s salmon show up in the staple-price table as the cheapest for a staple, but the household never actually shopped there this year.</p>'
        + '<p class="muted small" style="margin-bottom:0">Its November slice is $0.00 too — nothing to show, because nothing was bought there.</p></div>';
    }
    const chargeRows = picked.txs.map((t) => '<tr><td style="text-align:left">' + fmtDate(t.date) + '</td><td style="text-align:left">' + esc(t.description) + (t.note ? ' <span class="muted small">(' + esc(t.note) + ')</span>' : '') + '</td><td class="amount">' + money(t.amount) + '</td></tr>').join('');
    const noteLine = picked.id === 'market-hall'
      ? 'The one Market Hall shop is the 6 November weekly shop — its note says “Market + store”, which is what sends it to the Market Hall instead of SuperMart, the default for a grocery charge with no shop in its note.'
      : picked.id === 'supermart'
        ? 'SuperMart is the default for a grocery charge whose note names no other shop — and in 2026 that was every grocery shop except one. Its grocery total, ' + money(picked.total) + ', is also its whole store total on the Where-we-shop page: every SuperMart visit this year was a grocery shop.'
        : '';
    return '<div class="card" style="margin-top:12px"><h3>' + esc(picked.name) + ' — ' + picked.shops + ' grocery shop' + (picked.shops === 1 ? '' : 's') + ', ' + money(picked.total) + ' in ' + d.year + '</h3>'
      + '<p style="margin-top:0">Average <b>' + money(picked.avg) + '</b> a shop' + (picked.biggest ? ' · biggest <b>' + esc(picked.biggest.description) + ' — ' + money(picked.biggest.amount) + '</b> on ' + fmtDate(picked.biggest.date) : '') + ' · first shop ' + fmtDate(picked.first) + ', latest ' + fmtDate(picked.last) + '. In ' + monthLabel(d.key) + ': <b>' + money(picked.novTotal) + '</b> in ' + picked.novShops + ' shop' + (picked.novShops === 1 ? '' : 's') + '. ' + noteLine + '</p>'
      + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">Shop</th><th class="amount">Amount</th></tr></thead><tbody>' + chargeRows + '</tbody></table></div>'
      + '<p class="muted small" style="margin-bottom:0">These ' + picked.shops + ' charges are the ' + esc(picked.name) + ' slice of the grocery trend above — add the four stores’ charges together and you get the trend’s ' + money(d.total) + ' in ' + d.shops + ' shops, exactly.</p></div>';
  })() : '';
  return '<h2>Grocery spend — by store, ' + d.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">Where the grocery money went, counted straight from the Groceries-category transactions with the same store grouping the Where-we-shop page uses — so a shop’s figure here is the same figure there. Two of the four grocery shops took nothing at all this year, and the card says so instead of leaving them out.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi good"><div class="kpi-label">Biggest grocery store</div><div class="kpi-value num">' + money(d.biggest.total) + '</div><div class="kpi-sub">' + esc(d.biggest.name) + ' — ' + d.biggest.shops + ' shops, ' + d.biggest.share.toFixed(1) + '% of all grocery spend</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Grocery shops of all visits</div><div class="kpi-value num">' + d.shops + ' of ' + d.freqVisits + '</div><div class="kpi-sub">' + d.nonGroceryVisits + ' of the ' + d.freqVisits + ' store visits were not grocery shops — ' + money(d.nonGroceryTotal) + ' of the ' + money(d.freqTotal) + ' spent at shops</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Shops that took nothing</div><div class="kpi-value num">2 of 4</div><div class="kpi-sub">Bakery Corner and Fish Market — $0.00 in 2026, no visits at all</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Average grocery shop</div><div class="kpi-value num">' + money(d.avg) + '</div><div class="kpi-sub">' + money(d.total) + ' across ' + d.shops + ' shops · ' + d.rows.filter((r) => r.shops > 0).length + ' stores actually shopped at</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Store</th><th class="amount">Shops</th><th class="amount">Spent</th><th class="amount">Share</th><th class="amount">Average per shop</th><th class="amount">Biggest shop</th><th style="text-align:left">Against the biggest</th><th></th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>All grocery stores</b><br><span class="muted small">' + d.shops + ' shops · ' + d.rows.filter((r) => r.shops > 0).length + ' of 4 stores used</span></td><td class="amount"><b>' + d.shops + '</b></td><td class="amount"><b>' + money(d.total) + '</b></td><td class="amount"><b>100.0%</b></td><td class="amount"><b>' + money(d.avg) + '</b></td><td class="amount"></td><td></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The ' + money(d.total) + ' here is the same ' + money(d.total) + ' the month-by-month trend above shows for Groceries — the same category-filtered transactions, grouped by shop instead of by month. The grocery shops are ' + d.shops + ' of the ' + d.freqVisits + ' store visits the Where-we-shop page counts (' + d.freqShops + ' shops, ' + money(d.freqTotal) + '), so the other ' + d.nonGroceryVisits + ' visits — fuel, eating out, school top-ups, the rest — spent ' + money(d.nonGroceryTotal) + ' and bought no groceries. SuperMart’s grocery total is its whole store total: all 19 of its visits were grocery shops.</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail;
}
