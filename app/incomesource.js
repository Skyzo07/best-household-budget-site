// Hearth & Home Budget — income by source (v58): where the
// 2026 income comes from, read off the income transactions
// themselves. One row per source — the combined payday that ran
// January to August, Maya's salary and Daniel's salary from
// September, and the weekend market stall — with the total, the
// charge count and the share of the year's income, plus the
// salaries subtotal against the other income, so the table adds
// up to the same $62,500.00 the Annual page publishes for 2026.
// A source picker (or a row's View button) shows that source's
// own charges with their dates, newest first. The card states
// its cross-checks plainly: the three salary sources are the
// recurring detector's three income patterns above it (the stall
// is not a pattern — two charges is below the detector's
// three-charge minimum, so it sits under "seen twice" instead),
// November's $5,850.00 is the two salary lines plus the stall's
// $200.00, and the Forecast page's $5,766.67 a month is a
// three-month plan figure, not the year's actual other-income
// average — the stall only started in October, so the year's
// real other-income average is far lower. Lazy-loaded through
// the Transactions page, so it never touches the first load.
import { categoryById, money, monthLabel, monthTotals, shiftMonth } from './data.js';
import { detectRecurring } from './recurring.js';
import { nextmonthPlan } from './nextmonth.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Which source an income charge came from, read off the
// transaction's own words — the same description-first rule the
// store grouping uses. The combined payday names no one ("May
// salaries"); the split lines name Maya or Daniel ("November
// salary — Maya"); the stall is the craft sales. A salary charge
// that names no one, or side income that is not the stall, falls
// back to its category, so a new charge still lands somewhere
// instead of vanishing.
export function incomeSourceForTx(tx) {
  const d = String(tx.description || '').toLowerCase();
  if (d.includes('salary — maya')) return 'maya';
  if (d.includes('salary — daniel')) return 'daniel';
  if (d.includes('salaries')) return 'combined';
  if (d.includes('market stall')) return 'stall';
  return tx.category === 'salary' ? 'salary' : 'side';
}

export const INCOME_SOURCES = {
  combined: { label: 'Both salaries — one combined payday', group: 'Salaries', blurb: 'January to August 2026: one payday a month for both salaries together, before the household split them into two lines.' },
  maya: { label: 'Maya’s salary', group: 'Salaries', blurb: 'September to November 2026: Maya’s own salary line, paid on the 1st of the month.' },
  daniel: { label: 'Daniel’s salary', group: 'Salaries', blurb: 'September to November 2026: Daniel’s part-time salary, paid on the 1st of the month.' },
  stall: { label: 'Weekend market stall', group: 'Other income', blurb: 'Craft sales at the weekend market — two charges so far, October and November. Not a monthly pattern yet.' },
  salary: { label: 'Salary — other', group: 'Salaries', blurb: 'A salary charge that names no one.' },
  side: { label: 'Side income — other', group: 'Other income', blurb: 'Other income that is not the market stall.' },
};

// The source the picker is showing ('' = table only, no detail).
// Module state, like the payee picker's, so a re-render keeps the
// household where they were.
let selSource = 'combined';
export function setIncomeSource(id) { selSource = id || ''; }
export function getIncomeSource() { return selSource; }

// One row per source: total, charge count, share of the year's
// income (kept raw, formatted once to 1 decimal — the v56
// lesson), first and last charge — plus the group subtotals, the
// current month's split, the forecast's three-month average
// against the year's actual other-income average, and the
// recurring detector's own verdict on each source, so the card
// can be checked against the detector above it instead of
// trusting this page alone.
export function incomeSourceData(state) {
  const year = String(state.currentMonth || '').slice(0, 4);
  const cur = Number(String(state.currentMonth || '').slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) months.push(year + '-' + String(m).padStart(2, '0'));
  const inc = (state.transactions || []).filter((t) => t.kind === 'income' && String(t.date || '').slice(0, 4) === year);
  const grandTotal = r2(inc.reduce((a, t) => a + Number(t.amount), 0));
  const byId = {};
  for (const t of inc) {
    const id = incomeSourceForTx(t);
    if (!byId[id]) byId[id] = { id, total: 0, count: 0, txs: [] };
    byId[id].total = r2(byId[id].total + Number(t.amount));
    byId[id].count += 1;
    byId[id].txs.push(t);
  }
  const rows = Object.values(byId).map((r) => {
    const meta = INCOME_SOURCES[r.id] || INCOME_SOURCES.side;
    const sorted = r.txs.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
    return {
      id: r.id, label: meta.label, group: meta.group, blurb: meta.blurb,
      total: r.total, count: r.count,
      share: grandTotal > 0 ? (r.total / grandTotal) * 100 : 0,
      first: sorted[sorted.length - 1].date, last: sorted[0].date,
      avg: r.count ? r2(r.total / r.count) : 0,
      txs: sorted,
    };
  }).sort((a, b) => (b.total - a.total) || (b.count - a.count));
  const salaryRows = rows.filter((r) => r.group === 'Salaries');
  const otherRows = rows.filter((r) => r.group !== 'Salaries');
  const salaryTotal = r2(salaryRows.reduce((a, r) => a + r.total, 0));
  const salaryCount = salaryRows.reduce((a, r) => a + r.count, 0);
  const otherTotal = r2(otherRows.reduce((a, r) => a + r.total, 0));
  const otherCount = otherRows.reduce((a, r) => a + r.count, 0);
  // The current month's income, split the same way — the same
  // $5,850.00 the Transactions list shows for the month.
  const curKey = state.currentMonth;
  const curInc = inc.filter((t) => String(t.date || '').slice(0, 7) === curKey);
  const curSalary = r2(curInc.filter((t) => incomeSourceForTx(t) !== 'stall' && incomeSourceForTx(t) !== 'side').reduce((a, t) => a + Number(t.amount), 0));
  const curOther = r2(curInc.reduce((a, t) => a + Number(t.amount), 0) - curSalary);
  const curTotal = r2(curInc.reduce((a, t) => a + Number(t.amount), 0));
  // The forecast's projected monthly income, recomputed from the
  // same inputs it uses — the average of the last three months'
  // income — and what the other income inside those three months
  // averages, against what the year's other income actually
  // averages over the months so far.
  const last3 = [shiftMonth(curKey, -2), shiftMonth(curKey, -1), curKey];
  const last3Income = last3.map((k) => r2(monthTotals(state, k).income));
  const last3Avg = r2(last3Income.reduce((a, n) => a + n, 0) / 3);
  const last3Other = last3.map((k) => r2(inc.filter((t) => String(t.date || '').slice(0, 7) === k && t.category === 'side').reduce((a, t) => a + Number(t.amount), 0)));
  const last3OtherAvg = r2(last3Other.reduce((a, n) => a + n, 0) / 3);
  const yearOtherAvg = months.length ? r2(otherTotal / months.length) : 0;
  // December's plan, from the same nextmonthPlan() the Next
  // month page reads: the two live salary lines plus whatever
  // else the recurring income rules bring in.
  const plan = nextmonthPlan(state);
  const decSalary = r2(plan.incomeRules.filter((r) => r.category === 'salary').reduce((a, r) => a + (Number(r.amount) || 0), 0));
  const decOther = r2(plan.income - decSalary);
  // The recurring detector's own verdict: its income patterns,
  // matched to the salary sources by amount and charge count, and
  // whether the stall is sitting under "seen twice".
  const rec = detectRecurring(state);
  const incPatterns = rec.patterns.filter((p) => p.kind === 'income');
  const patternMatch = rows.filter((r) => r.group === 'Salaries').map((r) => ({
    id: r.id,
    matched: incPatterns.some((p) => Math.abs(p.amount - r.avg) < 0.005 && p.count === r.count),
  }));
  const stallTwice = rec.twice.some((t) => String(t.payee || '').includes('market stall'));
  return {
    year, months: months.length, rows, salaryRows, otherRows,
    grandTotal, grandCount: inc.length,
    salaryTotal, salaryCount, otherTotal, otherCount,
    curKey, curTotal, curSalary, curOther,
    last3, last3Income, last3Avg, last3Other, last3OtherAvg, yearOtherAvg,
    decKey: plan.nextKey, decIncome: r2(plan.income), decSalary, decOther, decSaved: r2(plan.projectedSaved),
    incPatterns, patternMatch, stallTwice,
  };
}

export function incomeSourceHTML(state) {
  const d = incomeSourceData(state);
  if (!d.rows.length) {
    return '<div class="card" id="tx-income-card" style="margin-top:16px"><h2>Where the income comes from — ' + esc(d.year) + '</h2>'
      + '<p class="muted">No income recorded in ' + esc(d.year) + ' yet — add the first payday and its source appears here.</p></div>';
  }
  const biggest = d.rows[0];
  const combined = d.rows.find((r) => r.id === 'combined');
  const maya = d.rows.find((r) => r.id === 'maya');
  const daniel = d.rows.find((r) => r.id === 'daniel');
  const combinedLine = combined
    ? 'The household was paid together from ' + esc(fmtLong(combined.first)) + ' to ' + esc(fmtLong(combined.last)) + ' (' + money(combined.total) + ' across ' + combined.count + ' paydays, ' + money(combined.avg) + ' a month), then split into two lines from September' + (maya && daniel ? ': Maya ' + money(maya.avg) + ' and Daniel ' + money(daniel.avg) + ', ' + money(maya.avg + daniel.avg) + ' together — the same ' + money(combined.avg) + ' a month, just itemised.' : '.')
    : 'The salary lines are itemised from September: Maya and Daniel are paid separately, on the 1st of the month.';
  const kpi = (label, value, sub) => '<div class="card kpi"><div class="kpi-label">' + label + '</div><div class="kpi-value num">' + value + '</div><div class="kpi-sub">' + sub + '</div></div>';
  const tableRows = d.rows.map((r, i) => '<tr' + (selSource === r.id ? ' style="background:#f4ede1"' : '') + '><td><b>#' + (i + 1) + '</b></td>'
    + '<td style="text-align:left"><b>' + esc(r.label) + '</b><span class="muted small" style="display:block">' + esc(r.blurb) + '</span></td>'
    + '<td>' + esc(r.group) + '</td>'
    + '<td class="num">' + r.count + '</td>'
    + '<td class="num"><b>' + money(r.total) + '</b></td>'
    + '<td class="num">' + r.share.toFixed(1) + '%</td>'
    + '<td class="num">' + money(r.avg) + '</td>'
    + '<td class="num">' + esc(fmtShort(r.first)) + (r.first === r.last ? '' : ' – ' + esc(fmtShort(r.last))) + '</td>'
    + '<td><button class="icon-btn" data-incsrc-pick="' + esc(r.id) + '">' + (selSource === r.id ? 'Showing ✓' : 'View') + '</button></td></tr>').join('');
  const matchedAll = d.patternMatch.length > 0 && d.patternMatch.every((m) => m.matched);
  const patternBits = d.incPatterns.map((p) => esc(p.label) + ' ' + money(p.amount) + ' × ' + p.count + ' (' + p.status + ')').join('; ');
  const recLine = matchedAll
    ? 'The recurring detector above lists <b>' + d.incPatterns.length + ' income pattern' + (d.incPatterns.length === 1 ? '' : 's') + '</b> — one for each salary source here (' + patternBits + ') — matched by amount and charge count, live, not by hand.'
    : 'The recurring detector above lists ' + d.incPatterns.length + ' income pattern' + (d.incPatterns.length === 1 ? '' : 's') + ' (' + patternBits + ') — check it against the salary rows here; a source whose amount or charge count moved would stop matching.';
  const stallRow = d.rows.find((r) => r.id === 'stall');
  const stallLine = d.stallTwice && stallRow
    ? 'The market stall is <b>not</b> a pattern: ' + stallRow.count + ' charges is below the detector’s three-charge minimum, so it sits under “seen twice” instead — ' + esc(fmtLong(stallRow.first)) + ' and ' + esc(fmtLong(stallRow.last)) + ' only.'
    : 'The market stall is not a recurring pattern on the detector above — check there for where it sits.';
  let detail = '';
  if (selSource) {
    const r = d.rows.find((x) => x.id === selSource);
    if (r) {
      const txRows = r.txs.map((t) => {
        const cat = categoryById(t.category);
        return '<tr><td class="num">' + esc(fmtLong(t.date)) + '</td><td><b>' + esc(t.description) + '</b></td><td><span class="cat-dot" style="background:' + cat.color + '"></span>' + esc(cat.label) + '</td><td class="num"><span class="pos">+' + money(t.amount) + '</span></td></tr>';
      }).join('');
      detail = '<div id="incsrc-detail" style="margin-top:16px"><h3>' + esc(r.label) + ' — ' + r.count + ' charge' + (r.count === 1 ? '' : 's') + ', ' + money(r.total) + ' in ' + esc(d.year) + '</h3>'
        + '<p class="muted small" style="margin-top:0">' + money(r.avg) + ' a charge on average · ' + r.share.toFixed(1) + '% of the year’s income · first ' + esc(fmtLong(r.first)) + ' · last ' + esc(fmtLong(r.last)) + '. Newest first — these are the same transactions the table above counts.</p>'
        + '<div class="table-scroll"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="num">Amount</th></tr></thead><tbody>' + txRows + '</tbody></table></div></div>';
    }
  }
  return '<div class="card" id="tx-income-card" style="margin-top:16px"><h2>Where the income comes from — ' + esc(d.year) + '</h2>'
    + '<p class="muted small" style="margin-top:0">Every dollar of ' + esc(d.year) + '’s income grouped by where it came from, counted live from the income transactions — the same figures the Annual page publishes for the year, so the two can never disagree.</p>'
    + '<div class="grid kpis" style="margin-top:8px">'
    + kpi('Income · ' + esc(d.year), money(d.grandTotal), d.grandCount + ' charges between them in ' + esc(d.year))
    + kpi('Salaries', money(d.salaryTotal), d.salaryCount + ' charges · ' + (d.grandTotal > 0 ? (d.salaryTotal / d.grandTotal * 100).toFixed(1) : '0.0') + '% of the year’s income')
    + kpi('Other income', money(d.otherTotal), d.otherCount + ' charge' + (d.otherCount === 1 ? '' : 's') + ' · ' + (d.grandTotal > 0 ? (d.otherTotal / d.grandTotal * 100).toFixed(1) : '0.0') + '% of the year’s income')
    + kpi('Biggest source', esc(biggest.label), money(biggest.total) + ' · ' + biggest.share.toFixed(1) + '% · ' + biggest.count + ' charges')
    + '</div>'
    + '<p style="margin-top:12px"><b>Almost all of it is pay.</b> Salaries are ' + money(d.salaryTotal) + ' of the ' + money(d.grandTotal) + ' — ' + (d.grandTotal > 0 ? (d.salaryTotal / d.grandTotal * 100).toFixed(1) : '0.0') + '%. ' + combinedLine + ' Everything else the household earned all year is the market stall: ' + money(d.otherTotal) + ' in ' + d.otherCount + ' charge' + (d.otherCount === 1 ? '' : 's') + '.</p>'
    + '<p><b>' + esc(monthLabel(d.curKey)) + ':</b> ' + money(d.curTotal) + ' in — ' + money(d.curSalary) + ' salaries + ' + money(d.curOther) + ' other income — the same ' + money(d.curTotal) + ' the Transactions list and the Annual page show for the month.</p>'
    + '<p>' + recLine + ' ' + stallLine + '</p>'
    + '<p><b>Do not confuse the forecast with the actuals.</b> The Forecast page projects ' + money(d.last3Avg) + ' of income a month — the average of ' + d.last3.map((k, i) => esc(monthLabel(k)) + ' ' + money(d.last3Income[i])).join(', ') + '. In those three months the stall brought in ' + money(d.last3Other.reduce((a, n) => a + n, 0)) + ' (' + d.last3Other.map((n) => money(n)).join(' + ') + '), so that projection quietly assumes about ' + money(d.last3OtherAvg) + ' a month of other income. Over the ' + d.months + ' months of ' + esc(d.year) + ' so far the household actually averaged ' + money(d.yearOtherAvg) + ' a month of other income (' + money(d.otherTotal) + ' ÷ ' + d.months + ') — the stall only started in October. ' + money(d.last3OtherAvg) + ' is a three-month plan figure; ' + money(d.yearOtherAvg) + ' is the year’s actual.</p>'
    + '<p>December’s plan counts on ' + money(d.decIncome) + ' of income — the two live salary lines (' + money(d.decSalary) + ') plus the stall’s ' + money(d.decOther) + ', the same ' + money(d.decOther) + ' November brought in — and the Next month page projects ' + money(d.decSaved) + ' saved on it. If the stall skips December, the plan is ' + money(d.decOther) + ' short before the month starts.</p>'
    + '<p style="margin:0 0 12px"><label class="muted small" for="income-src-pick">Show one source’s charges: </label>'
    + '<select id="income-src-pick" style="max-width:100%" aria-label="Pick an income source to show"><option value=""' + (selSource === '' ? ' selected' : '') + '>All sources — table only</option>'
    + d.rows.map((r) => '<option value="' + esc(r.id) + '"' + (selSource === r.id ? ' selected' : '') + '>' + esc(r.label) + ' — ' + r.count + ' charges, ' + money(r.total) + '</option>').join('')
    + '</select>' + (selSource ? ' <button class="btn small ghost" data-incsrc-clear>Clear</button>' : '') + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Rank</th><th style="text-align:left">Source</th><th>Group</th><th class="num">Charges</th><th class="num">Total</th><th class="num">Share</th><th class="num">Avg per charge</th><th class="num">First – last</th><th></th></tr></thead><tbody>' + tableRows
    + '<tr><td></td><td style="text-align:left"><b>Salaries — subtotal</b></td><td>Salaries</td><td class="num"><b>' + d.salaryCount + '</b></td><td class="num"><b>' + money(d.salaryTotal) + '</b></td><td class="num"><b>' + (d.grandTotal > 0 ? (d.salaryTotal / d.grandTotal * 100).toFixed(1) : '0.0') + '%</b></td><td class="num"></td><td class="num"></td><td></td></tr>'
    + '<tr><td></td><td style="text-align:left"><b>Other income — subtotal</b></td><td>Other income</td><td class="num"><b>' + d.otherCount + '</b></td><td class="num"><b>' + money(d.otherTotal) + '</b></td><td class="num"><b>' + (d.grandTotal > 0 ? (d.otherTotal / d.grandTotal * 100).toFixed(1) : '0.0') + '%</b></td><td class="num"></td><td class="num"></td><td></td></tr>'
    + '<tr><td></td><td style="text-align:left"><b>All income — ' + esc(d.year) + '</b></td><td></td><td class="num"><b>' + d.grandCount + '</b></td><td class="num"><b>' + money(d.grandTotal) + '</b></td><td class="num"><b>100.0%</b></td><td class="num"></td><td class="num"></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">A source is read off the charge’s own words — the combined payday names no one, the split lines name Maya or Daniel, the stall is the craft sales — with the category as the fallback, so a new charge still lands somewhere. Salaries plus other income is the year’s income: ' + money(d.salaryTotal) + ' + ' + money(d.otherTotal) + ' = ' + money(d.grandTotal) + ' across ' + d.grandCount + ' charges — ' + d.salaryCount + ' salary charges and ' + d.otherCount + ' other — the same ' + money(d.grandTotal) + ' the Annual page reports.</p>'
    + detail + '</div>';
}
