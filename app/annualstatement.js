// Hearth & Home Budget — annual statement (v36): every
// transaction of 2026, month by month, with one running balance.
// It is built in the style of the monthly statement (v17): the
// balance starts at $0.00 on 1 January — it is the year's own cash
// flow, money in minus money out, not a bank balance — and it ends
// at the year's saved total, $30,177.76. Every month's subtotal is
// computed live from the transactions, so the statement can never
// disagree with the Annual page: $62,500.00 in, $32,322.24 out,
// $30,177.76 saved (48.3%) across 113 transactions. December is
// not in the statement: the month has not happened yet. A month
// jump list scrolls to any month, and the Print button prints only
// this statement (the body class print-annual-only, dropped again
// on afterprint, in the same pattern as the monthly statement).
// Lazy-loaded through the Reports page, so it never touches the
// first load.
import { categoryById, money, monthLabel } from './data.js';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const round2 = (n) => Math.round(n * 100) / 100;

// The whole statement, pure: one entry per month with that month's
// transactions in the order they happened, the month's subtotals,
// and the running balance at the end of the month — carried across
// months, so January's ending balance is February's opening one.
export function annualStatement(state) {
  const year = String(state.currentMonth).slice(0, 4);
  const cur = Number(String(state.currentMonth).slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) months.push(year + '-' + String(m).padStart(2, '0'));
  let running = 0;
  let yearIncome = 0, yearExpense = 0, totalTx = 0;
  const rows = months.map((key) => {
    const txs = state.transactions
      .filter((tx) => tx.date.slice(0, 7) === key)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
    let income = 0, expense = 0;
    const withBalance = txs.map((tx) => {
      running = round2(running + (tx.kind === 'income' ? tx.amount : -tx.amount));
      if (tx.kind === 'income') income = round2(income + tx.amount);
      else expense = round2(expense + tx.amount);
      return { tx, balance: running };
    });
    yearIncome = round2(yearIncome + income);
    yearExpense = round2(yearExpense + expense);
    totalTx += txs.length;
    return { key, txs: withBalance, income, expense, saved: round2(income - expense), runningEnd: running, count: txs.length };
  });
  return {
    year, months, rows,
    yearIncome, yearExpense,
    yearSaved: round2(yearIncome - yearExpense),
    totalTx, runningEnd: running,
  };
}

// One month's block: heading, subtotal line, the transactions with
// the running balance, and the month total row.
function monthBlock(row) {
  const body = row.txs.map(({ tx, balance }) => '<tr><td>' + esc(tx.date) + '</td><td>' + esc(tx.description) + '</td><td>' + esc(categoryById(tx.category).label) + '</td><td class="amount">' + (tx.kind === 'income' ? money(tx.amount) : '—') + '</td><td class="amount">' + (tx.kind === 'expense' ? money(tx.amount) : '—') + '</td><td class="amount"><b>' + money(balance) + '</b></td></tr>').join('');
  return '<div class="annstmt-month" id="annstmt-' + row.key + '"><h3>' + monthLabel(row.key) + '</h3>'
    + '<p class="muted small" style="margin-top:0">In ' + money(row.income) + ' · out ' + money(row.expense) + ' · saved ' + money(row.saved) + ' · ' + row.count + ' transaction' + (row.count === 1 ? '' : 's') + ' · balance after ' + SHORT_MONTHS[Number(row.key.slice(5, 7)) - 1] + ' <b>' + money(row.runningEnd) + '</b></p>'
    + '<div class="table-scroll"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="amount">In</th><th class="amount">Out</th><th class="amount">Balance</th></tr></thead><tbody>' + body
    + '<tr class="hist-total"><td></td><td><b>' + monthLabel(row.key) + ' total</b></td><td></td><td class="amount"><b>' + money(row.income) + '</b></td><td class="amount"><b>' + money(row.expense) + '</b></td><td class="amount"><b>' + money(row.runningEnd) + '</b></td></tr>'
    + '</tbody></table></div></div>';
}

// The annual statement card: jump list, one block per month, and
// the year footer with the sign-off.
export function annualStatementHTML(state) {
  const a = annualStatement(state);
  const rate = a.yearIncome ? (a.yearSaved / a.yearIncome * 100).toFixed(1) : '0';
  const printedOn = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const jumps = a.rows.map((r) => '<button type="button" class="btn small ghost" data-annstmt-jump="' + r.key + '">' + SHORT_MONTHS[Number(r.key.slice(5, 7)) - 1] + (r.saved > 0.004 ? ' +' + money(r.saved) : r.saved < -0.004 ? ' −' + money(Math.abs(r.saved)) : ' $0.00') + '</button>').join(' ');
  return '<div class="card" id="annual-statement-card" style="margin-top:16px"><h2>Annual statement — ' + a.year + '</h2>'
    + '<p class="muted">All <b>' + a.totalTx + ' transactions of ' + a.year + '</b>, month by month, with one running balance from <b>$0.00 on 1 January</b> to <b>' + money(a.runningEnd) + ' saved</b> at the end of November. The balance is the year’s own cash flow — money in minus money out, not a bank balance. The month subtotals below agree with the Annual page: <b>' + money(a.yearIncome) + ' in, ' + money(a.yearExpense) + ' out, ' + money(a.yearSaved) + ' saved (' + rate + '%)</b>. December is not in the statement — the month has not happened yet. Print just this statement with the button at the top of the page.</p>'
    + '<p class="chip-row no-print">' + jumps + '</p>'
    + a.rows.map(monthBlock).join('')
    + '<div class="grid two-even" style="margin-top:14px"><div><h3>' + a.year + ' totals</h3><table><tbody>'
    + '<tr><td><b>Income</b></td><td class="amount"><b>' + money(a.yearIncome) + '</b></td></tr>'
    + '<tr><td><b>Spending</b></td><td class="amount"><b>' + money(a.yearExpense) + '</b></td></tr>'
    + '<tr><td><b>Saved</b></td><td class="amount"><b>' + money(a.yearSaved) + '</b></td></tr>'
    + '<tr><td>Savings rate</td><td class="amount">' + rate + '% of income</td></tr>'
    + '<tr><td>Transactions</td><td class="amount">' + a.totalTx + '</td></tr>'
    + '</tbody></table></div>'
    + '<div><h3>Sign-off</h3><p>Checked by ____________________ on ' + printedOn + '.</p><p>The totals above agree with the Annual page and the monthly statements: income ' + money(a.yearIncome) + ', spent ' + money(a.yearExpense) + ', saved ' + money(a.yearSaved) + ' (' + rate + '% of income). The running balance starts at $0.00 and ends at ' + money(a.runningEnd) + ' — the same number the household saved across the year.</p><p class="muted small">Hearth &amp; Home Budget · Hartono household · ' + a.totalTx + ' transactions in ' + a.year + '.</p></div></div></div>';
}
