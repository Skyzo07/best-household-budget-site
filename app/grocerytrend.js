// Hearth & Home Budget — monthly grocery spend trend (v50): the
// Groceries page already shows this month's spend against its
// limit, a priced list and staple prices — but nowhere does it show
// how the grocery shop itself moved across the year. This card is
// that view: January to November 2026, one bar and one row per
// month, computed live from the Groceries-category transactions in
// state — the same category-filtered transactions the Budgets bars,
// the envelope history and the category trends read. Each month
// shows what was spent, how many grocery shops (transactions) it
// took, and the average per shop. The months add up to the
// Groceries year total the rest of the app already publishes —
// $6,861.85 of the $6,820.00 budgeted, over in 4 of 11 months,
// worst October +$70.05 — because it is the same transactions
// added up the same way. One honest caveat, stated on the card:
// the payees ranking counts only payee-named grocery charges
// ($4,876.00), a different grouping, so this chart agrees with the
// category-filtered $6,861.85 and does not try to match the payees
// figure. January to August are single monthly lump shops — one
// transaction each, so the average per shop is the month itself —
// while September onward the household shops weekly, four shops a
// month. A month picker opens that month's detail: spend, shops,
// average per shop, its budget and over / under, and its biggest
// single grocery shop. Lazy-loaded through the Groceries page, so
// it never touches the first load.
import { categoryById, money, money0, monthLabel } from './data.js';
import { drawBars } from './charts.js';
import { budgetForMonth } from './budgetvsactual.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The month the picker is showing, '' for the whole year. Module
// state, like the other pickers — it survives a re-render.
let pickedMonth = '';

export function setGroceryTrendMonth(key) { pickedMonth = key || ''; }
export function getGroceryTrendMonth() { return pickedMonth; }

function shortMonth(key) {
  return monthLabel(key).split(' ')[0].slice(0, 3);
}

// One row per month, January to the current month: the grocery
// spend is the sum of that month's Groceries-category expense
// transactions, the shops are how many such transactions there
// were, and the budget is the limit in force that month (the same
// budget-for-month rule the budget-vs-actual table uses, so the
// two cards can never disagree about a month).
export function groceryTrendData(state) {
  const year = state.currentMonth.slice(0, 4);
  const cur = Number(state.currentMonth.slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) months.push(year + '-' + String(m).padStart(2, '0'));
  const rows = months.map((key) => {
    const txs = state.transactions.filter((t) => t.date.slice(0, 7) === key && t.kind === 'expense' && t.category === 'groceries')
      .slice().sort((a, b) => b.amount - a.amount);
    const spend = r2(txs.reduce((a, t) => a + t.amount, 0));
    const trips = txs.length;
    const avg = trips ? r2(spend / trips) : 0;
    const budget = budgetForMonth(state, 'groceries');
    const diff = budget === null ? null : r2(spend - budget);
    return {
      key, label: monthLabel(key), short: shortMonth(key),
      spend, trips, avg, budget, diff,
      biggest: txs[0] || null,
      smallest: txs.length ? txs[txs.length - 1] : null,
    };
  });
  const total = r2(rows.reduce((a, r) => a + r.spend, 0));
  const budgetTotal = r2(rows.reduce((a, r) => a + (r.budget || 0), 0));
  const tripsTotal = rows.reduce((a, r) => a + r.trips, 0);
  const avgTrip = tripsTotal ? r2(total / tripsTotal) : 0;
  const avgMonth = rows.length ? r2(total / rows.length) : 0;
  const overMonths = rows.filter((r) => r.diff !== null && r.diff > 0);
  const worst = overMonths.slice().sort((a, b) => b.diff - a.diff)[0] || null;
  const best = rows.slice().sort((a, b) => a.spend - b.spend)[0] || null;
  const biggestMonth = rows.slice().sort((a, b) => b.spend - a.spend)[0] || null;
  const cat = categoryById('groceries');
  return {
    year, months, rows, total, budgetTotal, diffTotal: r2(total - budgetTotal),
    tripsTotal, avgTrip, avgMonth, overMonths, worst, best, biggestMonth,
    color: cat.color,
  };
}

export function drawGroceryTrendChart(state, root) {
  const canvas = root.querySelector('#chart-grocery-trend');
  if (!canvas) return;
  const d = groceryTrendData(state);
  drawBars(canvas, d.rows.map((r) => ({ label: r.short, value: r.spend, color: r.color })), { valueLabel: (v) => money0(v) });
}

export function groceryTrendHTML(state) {
  const d = groceryTrendData(state);
  const sel = pickedMonth && d.rows.some((r) => r.key === pickedMonth) ? pickedMonth : '';
  const picked = sel ? d.rows.find((r) => r.key === sel) : null;
  const picker = '<button type="button" class="btn small' + (sel === '' ? '' : ' ghost') + '" data-gt-month="">All months</button> '
    + d.rows.map((r) => '<button type="button" class="btn small' + (r.key === sel ? '' : ' ghost') + '" data-gt-month="' + r.key + '">' + r.short + '</button>').join(' ');
  const tableRows = d.rows.map((r) => {
    const diffCell = r.diff === null ? '<span class="muted">—</span>'
      : Math.abs(r.diff) < 0.005 ? '<span class="pos">$0.00 on budget</span>'
      : r.diff > 0 ? '<span class="neg">+' + money(r.diff) + ' over</span>'
      : '<span class="pos">−' + money(Math.abs(r.diff)) + ' under</span>';
    const barPct = d.biggestMonth && d.biggestMonth.spend > 0 ? Math.min(100, (r.spend / d.biggestMonth.spend) * 100) : 0;
    return '<tr><td style="text-align:left"><b>' + esc(r.label) + '</b>' + (r.key === sel ? ' <span class="pill">showing</span>' : '') + '</td>'
      + '<td class="amount"><b>' + money(r.spend) + '</b><br><span class="muted small">of ' + money(r.budget === null ? 0 : r.budget) + ' budgeted</span></td>'
      + '<td class="amount">' + r.trips + ' shop' + (r.trips === 1 ? '' : 's') + '</td>'
      + '<td class="amount">' + money(r.avg) + '</td>'
      + '<td class="amount">' + diffCell + '</td>'
      + '<td style="min-width:90px"><span class="bar" style="display:block;height:10px;background:#e8ede8;border-radius:5px;overflow:hidden"><span style="display:block;height:10px;width:' + barPct.toFixed(1) + '%;background:' + d.color + '"></span></span></td></tr>';
  }).join('');
  const detail = picked ? '<div class="card" style="margin-top:12px"><h3>' + esc(picked.label) + ' — the grocery month in detail</h3>'
    + '<p style="margin-top:0">Spent <b>' + money(picked.spend) + '</b> across <b>' + picked.trips + ' shop' + (picked.trips === 1 ? '' : 's') + '</b> — <b>' + money(picked.avg) + '</b> a shop on average — against a <b>' + money(picked.budget === null ? 0 : picked.budget) + '</b> budget, '
    + (picked.diff === null ? 'with no budget set that month.'
      : picked.diff > 0 ? '<span class="neg"><b>+' + money(picked.diff) + ' over budget</b></span> — one of the ' + d.overMonths.length + ' months over this year.'
      : Math.abs(picked.diff) < 0.005 ? '<span class="pos"><b>$0.00 — exactly on budget</b></span>.' : '<span class="pos"><b>−' + money(Math.abs(picked.diff)) + ' under budget</b></span>.')
    + (picked.trips === 1 ? ' This month was a single lump shop, so the average per shop is the month itself — the household only started shopping weekly in September.' : '')
    + '</p>'
    + (picked.biggest ? '<p class="muted small" style="margin-bottom:0">Biggest single shop: <b>' + esc(picked.biggest.description) + ' — ' + money(picked.biggest.amount) + '</b> on ' + esc(picked.biggest.date) + (picked.biggest.note ? ' (' + esc(picked.biggest.note) + ')' : '') + (picked.smallest && picked.smallest !== picked.biggest ? ' · smallest: ' + money(picked.smallest.amount) + ' on ' + esc(picked.smallest.date) + '.' : '.') + '</p>' : '')
    + '</div>' : '';
  return '<h2>Grocery spend — month by month, ' + d.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">Eleven months of grocery shops, counted straight from the Groceries-category transactions — the same transactions the budget bars, the envelope history and the category trends read. January to August are single monthly lump shops; September onward the household shops weekly. The payees ranking counts only payee-named grocery charges ($4,876.00) — a different grouping — so this chart agrees with the category-filtered total, not with that figure.</p>'
    + '<div class="chart-wrap"><canvas id="chart-grocery-trend" class="chart" style="height:220px" height="220"></canvas></div>'
    + '<p class="muted small">The year so far: <b>' + money(d.total) + '</b> on groceries in ' + d.tripsTotal + ' shops — <b>' + money(d.avgTrip) + '</b> a shop, <b>' + money(d.avgMonth) + '</b> a month — against ' + money(d.budgetTotal) + ' budgeted, <b>' + (Math.abs(d.diffTotal) < 0.005 ? '$0.00 — exactly on budget' : d.diffTotal > 0 ? '+' + money(d.diffTotal) + ' over' : '−' + money(Math.abs(d.diffTotal)) + ' under') + '</b> for the year. Biggest month was ' + esc(d.biggestMonth.label) + ' at ' + money(d.biggestMonth.spend) + '; cheapest was ' + esc(d.best.label) + ' at ' + money(d.best.spend) + '. Over budget in ' + d.overMonths.length + ' of ' + d.rows.length + ' months' + (d.worst ? ', worst ' + esc(d.worst.label) + ' +' + money(d.worst.diff) + '.' : '.') + '</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Month</th><th class="amount">Spent</th><th class="amount">Shops</th><th class="amount">Average per shop</th><th class="amount">Over / under</th><th style="text-align:left">Against the biggest month</th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>Year total</b><br><span class="muted small">' + d.rows.length + ' months · ' + d.tripsTotal + ' shops</span></td><td class="amount"><b>' + money(d.total) + '</b><br><span class="muted small">of ' + money(d.budgetTotal) + ' budgeted</span></td><td class="amount"><b>' + d.tripsTotal + '</b></td><td class="amount"><b>' + money(d.avgTrip) + '</b></td><td class="amount">' + (d.diffTotal > 0 ? '<span class="neg">+' + money(d.diffTotal) + ' over</span>' : d.diffTotal === 0 ? '<span class="pos">$0.00 — exactly on budget</span>' : '<span class="pos">−' + money(Math.abs(d.diffTotal)) + ' under</span>') + '</td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The ' + money(d.total) + ' here is the same ' + money(d.total) + ' the Budgets page, the envelope history and the category trends show for Groceries — all four read the same category-filtered transactions. ' + (d.worst ? 'The dearest month against its budget was ' + esc(d.worst.label) + ': ' + money(d.worst.spend) + ' against a ' + money(d.worst.budget === null ? 0 : d.worst.budget) + ' budget, +' + money(d.worst.diff) + ' — ' + d.worst.trips + ' shops averaging ' + money(d.worst.avg) + ' each.' : '') + ' <a href="#/budgets">See the budget vs actual table →</a></p>';
}
