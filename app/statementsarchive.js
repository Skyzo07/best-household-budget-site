// Hearth & Home Budget — monthly statements archive (v49): the
// Reports page already prints one monthly statement (v17) and one
// annual statement (v36) — but there is no way to open an earlier
// month's statement again without turning the month switcher back.
// This card is the archive: all eleven monthly statements of
// 2026, January to the current month, one row each with that
// month's in / out / saved and the running balance at the end of
// the month, and the year's totals underneath. Clicking a month
// opens that month's full statement — the same format as the
// monthly statement: every transaction in the order it happened,
// with a running balance, a spending-by-category table, and a
// sign-off — and the Print button prints just that statement, the
// same way the monthly statement's Print button prints just its
// own card.
//
// The numbers are not stored anywhere new: the archive reuses the
// v36 annual statement, which already computes every month's
// transactions, subtotals and running balance live from the
// transactions — so the archive's subtotals agree with the Annual
// page and with the annual statement by construction: $62,500.00
// in, $32,322.24 out, $30,177.76 saved, running balance $0.00 on
// 1 January to $30,177.76 at the end of November. A month's
// statement opens with the balance the previous month closed at
// ($0.00 for January) and closes at that month's own running
// balance. December shows as "not happened yet" rather than an
// empty statement — the month has no transactions to state.
//
// The opened month lives in this module, so it survives a
// re-render of the page — the same pattern as the annual
// statement's jump list. Lazy-loaded through the Reports page, so
// it never touches the first load.
import { categoryById, money, monthLabel } from './data.js';
import { annualStatement } from './annualstatement.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The month whose full statement is open, '' for none. Module
// state, like the other pickers — it survives a re-render.
let openedKey = '';

export function setOpenedMonth(key) { openedKey = key || ''; }
export function getOpenedMonth() { return openedKey; }

// The archive, pure: one entry per month of the year so far with
// that month's subtotals, the running balance at the end of the
// month, and the opening balance the month started at — the
// previous month's closing balance, $0.00 for January.
export function archiveData(state) {
  const a = annualStatement(state);
  let opening = 0;
  const rows = a.rows.map((row) => {
    const out = {
      key: row.key, income: row.income, expense: row.expense,
      saved: row.saved, runningEnd: row.runningEnd, count: row.count,
      opening, txs: row.txs,
    };
    opening = row.runningEnd;
    return out;
  });
  const decKey = a.year + '-12';
  const decHappened = Number(state.currentMonth.slice(5, 7)) >= 12;
  return {
    year: a.year, rows,
    yearIncome: a.yearIncome, yearExpense: a.yearExpense,
    yearSaved: a.yearSaved, totalTx: a.totalTx,
    runningEnd: a.runningEnd, decKey, decHappened,
  };
}

// One month's full statement, in the v17 monthly-statement
// format: transactions in the order they happened with a running
// balance, opening at the balance the previous month closed at,
// closing at this month's running balance, then the month total,
// a spending-by-category table, and the sign-off. The Print
// button prints just this card (body class print-archive-only,
// dropped again on afterprint, in the same pattern as the monthly
// and annual statements).
function monthStatementHTML(state, row) {
  const printedOn = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const opening = row.opening;
  let running = opening;
  const body = row.txs.map(({ tx }) => {
    running = r2(running + (tx.kind === 'income' ? tx.amount : -tx.amount));
    return '<tr><td>' + esc(tx.date) + '</td><td>' + esc(tx.description) + '</td><td>' + esc(categoryById(tx.category).label) + '</td><td class="amount">' + (tx.kind === 'income' ? money(tx.amount) : '—') + '</td><td class="amount">' + (tx.kind === 'expense' ? money(tx.amount) : '—') + '</td><td class="amount"><b>' + money(running) + '</b></td></tr>';
  }).join('');
  const spend = {};
  for (const { tx } of row.txs) {
    if (tx.kind === 'expense') spend[tx.category] = r2((spend[tx.category] || 0) + tx.amount);
  }
  const catRows = Object.entries(spend).sort((a, b) => b[1] - a[1]).map(([id, v]) => '<tr><td><span class="cat-dot" style="background:' + categoryById(id).color + '"></span>' + esc(categoryById(id).label) + '</td><td class="amount">' + money(v) + '</td></tr>').join('');
  const openLine = row.key.slice(5, 7) === '01'
    ? 'The balance starts at $0.00 on 1 January — it is the year’s own cash flow, money in minus money out, not a bank balance — and it ends at the month’s saved figure.'
    : 'The balance opens at ' + money(opening) + ', where ' + monthLabel(row.key.slice(0, 4) + '-' + String(Number(row.key.slice(5, 7)) - 1).padStart(2, '0')) + ' closed, and it ends at the month’s saved figure on top of that.';
  return '<div class="card" id="archive-statement-card" style="margin-top:16px"><h2>Statement — ' + monthLabel(row.key) + '</h2>'
    + '<p class="muted">' + openLine + ' Print just this statement with the button below, or close it to go back to the archive.</p>'
    + '<p><button class="btn primary" id="btn-print-archive">Print this statement</button> <button class="btn ghost" data-arch-close="1">Close — back to the archive</button></p>'
    + '<div class="table-scroll"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount">In</th><th class="amount">Out</th><th class="amount">Balance</th></tr></thead><tbody>'
    + body
    + '<tr><td></td><td><b>' + monthLabel(row.key) + ' total</b></td><td></td><td class="amount"><b>' + money(row.income) + '</b></td><td class="amount"><b>' + money(row.expense) + '</b></td><td class="amount"><b>' + money(row.runningEnd) + '</b></td></tr>'
    + '</tbody></table></div>'
    + '<div class="grid two-even" style="margin-top:14px"><div><h3>Spending by category</h3><table><thead><tr><th>Category</th><th class="amount">Spent</th></tr></thead><tbody>' + catRows + '<tr><td><b>Total</b></td><td class="amount"><b>' + money(row.expense) + '</b></td></tr></tbody></table></div>'
    + '<div><h3>Sign-off</h3><p>Checked by ____________________ on ' + printedOn + '.</p><p>The totals above agree with the monthly summary and the annual statement: income ' + money(row.income) + ', spent ' + money(row.expense) + ', saved ' + money(row.saved) + '. The running balance opens at ' + money(opening) + ' and closes at ' + money(row.runningEnd) + '.</p><p class="muted small">Hearth &amp; Home Budget · Hartono household · ' + row.count + ' transactions in ' + monthLabel(row.key) + '.</p></div></div></div>';
}

export function archiveHTML(state) {
  const d = archiveData(state);
  const rows = d.rows.map((row) => '<tr><td style="text-align:left"><b>' + monthLabel(row.key) + '</b></td>'
    + '<td class="amount">' + money(row.income) + '</td>'
    + '<td class="amount">' + money(row.expense) + '</td>'
    + '<td class="amount"><b>' + money(row.saved) + '</b></td>'
    + '<td class="amount">' + money(row.runningEnd) + '</td>'
    + '<td class="amount">' + row.count + '</td>'
    + '<td><button type="button" class="btn small' + (openedKey === row.key ? ' primary' : '') + '" data-arch-month="' + row.key + '">Open statement</button></td></tr>').join('');
  const decRow = d.decHappened
    ? ''
    : '<tr><td style="text-align:left"><b>December ' + d.year + '</b></td><td class="amount muted" colspan="5">Not happened yet — no statement to open.</td><td></td></tr>';
  let detail = '';
  if (openedKey) {
    const row = d.rows.find((r) => r.key === openedKey);
    if (row) detail = monthStatementHTML(state, row);
  }
  return '<div class="card" id="reports-archive" style="margin-top:16px"><h2>Monthly statements archive — ' + d.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">All eleven monthly statements of ' + d.year + ', January to ' + monthLabel(state.currentMonth) + ' — the same statement format as the one above, one row each. Click a month to open its full statement: every transaction in the order it happened, with a running balance that opens where the previous month closed and closes at that month’s saved figure. The subtotals below agree with the Annual page and the annual statement: <b>' + money(d.yearIncome) + ' in, ' + money(d.yearExpense) + ' out, ' + money(d.yearSaved) + ' saved</b>, running balance <b>$0.00 on 1 January → ' + money(d.runningEnd) + '</b> at the end of ' + monthLabel(state.currentMonth) + '.</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Month</th><th class="amount">In</th><th class="amount">Out</th><th class="amount">Saved</th><th class="amount">Balance after</th><th class="amount">Txns</th><th></th></tr></thead><tbody>'
    + rows
    + '<tr><td style="text-align:left"><b>' + d.year + ' total</b></td><td class="amount"><b>' + money(d.yearIncome) + '</b></td><td class="amount"><b>' + money(d.yearExpense) + '</b></td><td class="amount"><b>' + money(d.yearSaved) + '</b></td><td class="amount"><b>' + money(d.runningEnd) + '</b></td><td class="amount"><b>' + d.totalTx + '</b></td><td></td></tr>'
    + decRow
    + '</tbody></table></div>'
    + '<p class="muted small">December ' + d.year + ' shows as “not happened yet” rather than an empty statement — the month has no transactions to state. The annual statement below holds the same eleven months in one running balance.</p>'
    + '</div>'
    + detail;
}
