// Hearth & Home Budget — top payees of 2026 (v43): who the
// household actually paid, ranked by what each payee took over
// the year. Every expense transaction in the year is grouped by
// its payee — the description before the " — " qualifier, using
// the same payeeKey the recurring detector already uses, so
// "Rent — 3-bed house" and "Rent" count as one payee, Rent, and
// "Groceries — May" counts as Groceries. Income never appears
// here: these are payees, people and places the household paid.
// The rows add up to the year's spending exactly — the same
// $32,322.24 the Annual page shows — and a payee picker, or a
// click on a row, opens that payee's own charges underneath.
// Lazy-loaded through the Transactions page, so it never touches
// the first load.
import { money, signedMoney, categoryById } from './data.js';
import { payeeKey } from './recurring.js';

// The payee the reader picked, kept in this module so it
// survives a slot refill — the same pattern as the net-worth
// month picker. Empty means no payee is picked: ranking only.
let selectedPayee = '';
export function getSelectedPayee() { return selectedPayee; }
export function setSelectedPayee(key) { selectedPayee = key || ''; }

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

// "rent" -> "Rent", "weekly groceries" -> "Weekly groceries".
export function payeeLabel(key) {
  if (!key) return '';
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Group the year's expense transactions by payee, best paid
// first. Ties share a rank (competition ranking: 1, 2, 2, 4),
// and a shared rank is named on the row so a tie never looks
// like a miscount. Every row carries its own charges, newest
// first, so the detail view needs no second pass over the data.
export function payeeSummary(state) {
  const year = String(state.currentMonth || '').slice(0, 4);
  const exp = (state.transactions || []).filter((t) => String(t.date || '').slice(0, 4) === year && t.kind === 'expense');
  const total = r2(exp.reduce((a, t) => a + (Number(t.amount) || 0), 0));
  const byKey = {};
  for (const t of exp) {
    const k = payeeKey(t.description);
    if (!byKey[k]) byKey[k] = { key: k, label: payeeLabel(k), count: 0, total: 0, biggest: 0, biggestDate: '', first: t.date, last: t.date, txs: [] };
    const r = byKey[k];
    const amt = Number(t.amount) || 0;
    r.count += 1;
    r.total = r2(r.total + amt);
    if (amt > r.biggest) { r.biggest = amt; r.biggestDate = t.date; }
    if (t.date < r.first) r.first = t.date;
    if (t.date > r.last) r.last = t.date;
    r.txs.push(t);
  }
  const rows = Object.values(byKey);
  for (const r of rows) r.txs.sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  rows.sort((a, b) => (b.total - a.total) || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  let lastTotal = null, lastRank = 0;
  rows.forEach((r, i) => {
    if (lastTotal === null || Math.abs(r.total - lastTotal) > 0.005) { lastRank = i + 1; lastTotal = r.total; }
    r.rank = lastRank;
    r.tied = rows.some((o) => o !== r && Math.abs(o.total - r.total) <= 0.005);
    r.share = total > 0 ? (r.total / total) * 100 : 0;
  });
  return { year, rows, total, count: exp.length };
}

export function payeeDetail(state, key) {
  const s = payeeSummary(state);
  const row = s.rows.find((r) => r.key === key);
  if (!row) return null;
  return { year: s.year, row, grandTotal: s.total };
}

export function payeeHTML(state) {
  const s = payeeSummary(state);
  if (!s.rows.length) {
    return '<div class="card" id="tx-payees" style="margin-top:16px"><h2>Top payees of ' + esc(s.year) + '</h2>'
      + '<p class="muted">No expenses recorded in ' + esc(s.year) + ' yet — add the first transaction above and its payee appears here.</p></div>';
  }
  const top = s.rows[0];
  const head = '<div class="card" id="tx-payees" style="margin-top:16px"><h2>Top payees of ' + esc(s.year) + ' — who got the money</h2>'
    + '<p class="muted small" style="margin-top:0">Every expense in ' + esc(s.year) + ' grouped by payee — the description before the “ — ” qualifier, so “Rent — 3-bed house” and “Rent” count as one payee, and the monthly “Groceries — May” lines count as Groceries. '
    + s.rows.length + ' payees, ' + s.count + ' charges, <b>' + money(s.total) + '</b> between them — exactly the year’s spending on the <a href="#/annual">Annual</a> page. '
    + 'Biggest of all: <b>' + esc(top.label) + ' — ' + money(top.total) + '</b> in ' + top.count + ' charges (' + top.share.toFixed(1) + '% of the year’s spending).</p>'
    + '<p style="margin:0 0 12px"><label class="muted small" for="payee-pick">Show one payee’s charges: </label>'
    + '<select id="payee-pick" aria-label="Pick a payee to show"><option value=""' + (selectedPayee === '' ? ' selected' : '') + '>All payees — ranking only</option>'
    + s.rows.map((r) => '<option value="' + esc(r.key) + '"' + (selectedPayee === r.key ? ' selected' : '') + '>#' + r.rank + ' ' + esc(r.label) + ' — ' + money(r.total) + '</option>').join('')
    + '</select>' + (selectedPayee ? ' <button class="btn small ghost" data-payee-clear>Clear</button>' : '') + '</p>';
  const rows = s.rows.map((r) => {
    const span = r.first === r.last ? fmtShort(r.first) : fmtShort(r.first) + ' – ' + fmtShort(r.last);
    return '<tr' + (selectedPayee === r.key ? ' style="background:#f4ede1"' : '') + '><td><b>#' + r.rank + '</b>' + (r.tied ? ' <span class="muted small">tied</span>' : '') + '</td>'
      + '<td style="text-align:left"><b>' + esc(r.label) + '</b></td>'
      + '<td class="amount">' + r.count + '</td>'
      + '<td class="amount"><b>' + money(r.total) + '</b></td>'
      + '<td class="amount">' + r.share.toFixed(1) + '%</td>'
      + '<td class="amount">' + money(r.biggest) + '<span class="muted small" style="display:block">' + esc(fmtShort(r.biggestDate)) + '</span></td>'
      + '<td class="amount">' + esc(span) + '</td>'
      + '<td><button class="icon-btn" data-payee-pick="' + esc(r.key) + '">' + (selectedPayee === r.key ? 'Showing ✓' : 'View') + '</button></td></tr>';
  }).join('');
  const table = '<div class="table-scroll"><table><thead><tr><th>Rank</th><th style="text-align:left">Payee</th><th class="amount">Charges</th><th class="amount">Total paid</th><th class="amount">Share</th><th class="amount">Biggest charge</th><th class="amount">First – last</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<p class="muted small">Payees ranked by total paid, biggest first. A payee’s “first – last” is the span its charges cover in ' + esc(s.year) + ' — Rent runs January to November because the rent is paid every month; a one-off like School uniforms shows a single day.</p>';
  let detail = '';
  if (selectedPayee) {
    const d = payeeDetail(state, selectedPayee);
    if (d) {
      const r = d.row;
      const txRows = r.txs.map((t) => {
        const cat = categoryById(t.category);
        return '<tr><td class="num">' + esc(fmtLong(t.date)) + '</td><td><b>' + esc(t.description) + '</b></td><td><span class="cat-dot" style="background:' + cat.color + '"></span>' + esc(cat.label) + '</td><td class="amount"><span class="neg">' + signedMoney('expense', t.amount) + '</span></td></tr>';
      }).join('');
      detail = '<div id="payee-detail" style="margin-top:16px"><h3>' + esc(r.label) + ' — ' + r.count + ' charge' + (r.count === 1 ? '' : 's') + ', ' + money(r.total) + ' in ' + esc(s.year) + '</h3>'
        + '<p class="muted small" style="margin-top:0">Biggest single charge ' + money(r.biggest) + ' on ' + esc(fmtLong(r.biggestDate)) + ' · first ' + esc(fmtLong(r.first)) + ' · last ' + esc(fmtLong(r.last)) + ' · ' + r.share.toFixed(1) + '% of the year’s spending. Newest first — these are the same transactions the list above shows, filtered to this payee.</p>'
        + '<div class="table-scroll"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount">Amount</th></tr></thead><tbody>' + txRows + '</tbody></table></div></div>';
    }
  }
  return head + table + detail + '</div>';
}
