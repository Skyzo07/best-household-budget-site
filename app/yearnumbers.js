// Hearth & Home Budget — 2026 at a glance (v63): one card on the
// Annual overview that puts the whole year in numbers. Every figure
// is computed live from the same functions the pages that own it
// already use — monthTotals for the money, topTransactions for the
// biggest buy, payeeSummary for the top payee, storeFrequency for
// the most-visited shop, moneyScore for the score, networthSummary
// for the net worth — so this card can never disagree with them.
// Each row links to the page that owns it. The year is partial
// (January to the month being viewed), and the card says so plainly
// instead of pretending December has happened. Lazy-loaded through
// the Annual page, so it never touches the first load.
import { money, monthLabel, monthTotals, networthSummary } from './data.js';
import { yearMonths } from './annual.js';
import { moneyScore } from './score.js';
import { payeeSummary } from './payees.js';
import { storeFrequency } from './storefrequency.js';
import { topTransactions } from './top10.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Everything the card needs, worked out from the household's own
// records. Nulls where a list is empty, so the card renders a plain
// "nothing recorded" line instead of crashing on a thin year.
export function yearNumbersData(state) {
  const year = String(state.currentMonth || '').slice(0, 4);
  const keys = yearMonths(state);
  const months = keys.map((k) => {
    const t = monthTotals(state, k);
    return {
      key: k, label: monthLabel(k), short: monthLabel(k).split(' ')[0].slice(0, 3),
      name: monthLabel(k).split(' ')[0],
      income: t.income, expense: t.expense, saved: t.saved,
      rate: t.income ? (t.saved / t.income) * 100 : 0,
    };
  });
  const txs = (state.transactions || []).filter((t) => String(t.date || '').startsWith(year));
  const charges = txs.filter((t) => t.kind === 'expense');
  const incomeTx = txs.filter((t) => t.kind === 'income');
  const totIncome = Math.round(months.reduce((a, r) => a + r.income, 0) * 100) / 100;
  const totExpense = Math.round(months.reduce((a, r) => a + r.expense, 0) * 100) / 100;
  const totSaved = Math.round((totIncome - totExpense) * 100) / 100;
  const rate = totIncome ? (totSaved / totIncome) * 100 : 0;
  const best = months.length ? months.slice().sort((a, b) => b.saved - a.saved)[0] : null;
  const tightest = months.length ? months.slice().sort((a, b) => a.rate - b.rate)[0] : null;
  const biggest = topTransactions(state, 1)[0] || null;
  const payees = payeeSummary(state);
  const topPayee = payees.rows[0] || null;
  const freq = storeFrequency(state);
  const mostVisited = freq.mostVisited || null;
  const score = moneyScore(state);
  const nw = networthSummary(state);
  return {
    year, months: months.length,
    firstMonth: months.length ? months[0].name : '',
    lastMonth: months.length ? months[months.length - 1].name : '',
    txCount: txs.length, chargeCount: charges.length, incomeCount: incomeTx.length,
    totIncome, totExpense, totSaved, rate,
    best, tightest, biggest, topPayee, mostVisited,
    score: score.rounded, net: nw.net,
  };
}

export function yearNumbersHTML(state) {
  const d = yearNumbersData(state);
  const head = '<div class="card" id="year-numbers-card"><h2>2026 at a glance — the year in numbers</h2>'
    + '<p class="muted small" style="margin-top:0">' + esc(d.firstMonth) + ' to ' + esc(d.lastMonth) + ' ' + esc(d.year)
    + ' — ' + d.months + ' of 12 months. December hasn’t happened yet, so none of these figures count it; '
    + 'every number below is worked out live from the same records as the page it links to, so the card and the page can never disagree.</p>';
  if (!d.txCount) {
    return head + '<p>No transactions recorded in ' + esc(d.year) + ' yet — add one on the <a href="#/transactions">Transactions</a> page and this card fills in.</p></div>';
  }
  const row = (label, figure, detail, href, linkText) =>
    '<tr><td>' + esc(label) + '</td><td class="amount"><b>' + figure + '</b></td><td class="muted small">' + detail + '</td>'
    + '<td><a href="' + href + '">' + esc(linkText) + ' →</a></td></tr>';
  return head + '<div class="table-scroll"><table><thead><tr><th>Figure</th><th class="amount">Value</th><th>Detail</th><th></th></tr></thead><tbody>'
    + row('Transactions', String(d.txCount), d.chargeCount + ' charges · ' + d.incomeCount + ' income', '#/transactions', 'Transactions')
    + row('Money in', money(d.totIncome), d.months + ' months, ' + money(Math.round(d.totIncome / Math.max(1, d.months) * 100) / 100) + ' a month on average', '#/review', 'Year in review')
    + row('Money out', money(d.totExpense), d.months + ' months, ' + money(Math.round(d.totExpense / Math.max(1, d.months) * 100) / 100) + ' a month on average', '#/review', 'Year in review')
    + row('Saved', money(d.totSaved), d.rate.toFixed(1) + '% saving rate · ' + money(Math.round(d.totSaved / Math.max(1, d.months) * 100) / 100) + ' a month on average', '#/review', 'Year in review')
    + (d.best
      ? row('Best month', esc(d.best.short) + ' · ' + money(d.best.saved) + ' saved', 'Saved the most · ' + d.best.rate.toFixed(1) + '% of that month’s income', '#/review', 'Year in review')
      : '')
    + (d.tightest
      ? row('Tightest month', esc(d.tightest.short) + ' · ' + d.tightest.rate.toFixed(1) + '% saved', 'Kept the least · ' + money(d.tightest.saved) + ' saved of ' + money(d.tightest.income) + ' in', '#/review', 'Year in review')
      : '')
    + (d.biggest
      ? row('Biggest single purchase', esc(d.biggest.description) + ' · ' + money(d.biggest.amount), fmtDate(d.biggest.date) + ' · rent and monthly totals set aside, same rule as the Top 10', '#/insights', 'Top 10 of 2026')
      : row('Biggest single purchase', '—', 'No one-off buys recorded yet', '#/insights', 'Top 10 of 2026'))
    + (d.mostVisited
      ? row('Most-visited store', esc(d.mostVisited.name) + ' · ' + d.mostVisited.visits + ' visits', money(d.mostVisited.total) + ' spent there in ' + esc(d.year), '#/stores', 'Where we shop')
      : row('Most-visited store', '—', 'No store visits recorded yet', '#/stores', 'Where we shop'))
    + (d.topPayee
      ? row('Top payee', esc(d.topPayee.label) + ' · ' + money(d.topPayee.total), d.topPayee.count + ' charges · ' + d.topPayee.share.toFixed(1) + '% of all spending', '#/transactions', 'Transactions')
      : row('Top payee', '—', 'No payees yet', '#/transactions', 'Transactions'))
    + row('Money score', String(d.score) + ' / 100', 'The live score from the Money score page', '#/score', 'Money score')
    + row('Net worth', money(d.net), 'What the household owns minus what it owes', '#/networth', 'Net worth')
    + '</tbody></table></div></div>';
}
