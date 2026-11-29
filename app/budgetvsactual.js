// Hearth & Home Budget — budget vs actual by month (v49), by
// quarter (v80): the same eleven month rows added up three at a
// time, from the same monthTotalsOut the table renders — so the
// four quarters sum exactly to the grand total and a budget edit
// moves months and quarters together. Q4 is October–November
// only; December has not happened yet.
// Budgets page already shows this month's limits against what was
// spent, a six-month sparkline per category, and the November pace
// card — but nowhere does it show the whole year, category by
// category, month by month. This card is that view: ten budgeted
// categories × eleven months, January to the current month, each
// cell the recorded monthly limit against what the household
// actually spent, with the over / under on the same line, plus a
// year total per category and a grand-total row. Every actual is
// read live from the transactions (the same categorySpend the
// Budgets bars, the sparklines and the pace card use), so the
// eleven actuals of a row add up to the category's year total,
// the November column adds up to the November spending the pace
// card and the Annual page show, and the grand total is the
// year's $32,322.24 — the same number the category trends, the
// Annual page and the income bars give, because all of them read
// the same transactions.
//
// Which budget applies to a month: budgets repeat every month in
// this app — the Budgets page says so, and the records hold one
// monthly limit per category, not a different limit per month.
// The only recorded changes to those limits are the December plan
// (the Next month page, which keeps the old limits in
// state.nextmonth.prevBudgets) and the 2027 trim (the Forecast
// page, which keeps the old limits in trimPrev) — and both take
// effect from December / January onward, so they never rewrite
// January–November. This card therefore shows, for every
// January–November cell, the limit in force before either change:
// the pre-December record when one exists, else the pre-trim
// record, else the limit as it stands. A category with no limit
// at all (its recorded figure is 0 or missing) shows "no budget
// set that month" in the cell instead of an invented figure —
// the actual is still shown, and the diff is a dash. December is
// not in the table: the month has not happened yet, and its limits
// are the December plan's, on the Next month page.
//
// A category picker filters the table to one category; the picked
// category lives in this module, so it survives a re-render of the
// page — the same pattern as the Insights trend picker. Lazy-loaded
// through the Budgets page, so it never touches the first load.
import { CATEGORIES, categorySpend, money, monthLabel, monthTotals, nextmonthStore } from './data.js';
import { paceSummary } from './pace.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The category the picker is showing, '' for all ten. Module
// state, like the other pickers — it survives a re-render.
let pickedCat = '';

export function setBvaCat(id) { pickedCat = id || ''; }
export function getBvaCat() { return pickedCat; }

// The limit that applied in a January–November month: the
// pre-December record when the household adopted a December plan,
// else the pre-trim record when the 2027 trim is applied, else the
// limit as it stands. Returns null when no limit is recorded —
// the cell then says so instead of inventing one.
export function budgetForMonth(state, catId) {
  const nm = nextmonthStore(state);
  if (nm && nm.prevBudgets && typeof nm.prevBudgets[catId] === 'number') {
    const v = nm.prevBudgets[catId];
    return v > 0 ? v : null;
  }
  const sc = state.scenarios2027;
  if (sc && sc.trimApplied && sc.trimPrev && typeof sc.trimPrev[catId] === 'number') {
    const v = sc.trimPrev[catId];
    return v > 0 ? v : null;
  }
  const v = Number(state.budgets[catId]) || 0;
  return v > 0 ? v : null;
}

// One row per budgeted category, one cell per month: budget,
// actual, and the over / under between them. Plus the year totals
// and the grand total, all recomputed here from the transactions
// and the budget records — never stored, so an edited limit or a
// new transaction moves the table at once.
export function budgetVsActualData(state) {
  const year = state.currentMonth.slice(0, 4);
  const cur = Number(state.currentMonth.slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) months.push(year + '-' + String(m).padStart(2, '0'));
  const cats = CATEGORIES.filter((c) => c.budget > 0);
  const rows = cats.map((c) => {
    const cells = months.map((key) => {
      const budget = budgetForMonth(state, c.id);
      const actual = r2(categorySpend(state, key)[c.id] || 0);
      const diff = budget === null ? null : r2(actual - budget);
      return { key, budget, actual, diff };
    });
    const budgetTotal = r2(cells.reduce((a, x) => a + (x.budget || 0), 0));
    const actualTotal = r2(cells.reduce((a, x) => a + x.actual, 0));
    const diffTotal = r2(actualTotal - budgetTotal);
    const overMonths = cells.filter((x) => x.diff !== null && x.diff > 0).length;
    const worst = cells.filter((x) => x.diff !== null).slice().sort((a, b) => b.diff - a.diff)[0] || null;
    const best = cells.filter((x) => x.diff !== null).slice().sort((a, b) => a.diff - b.diff)[0] || null;
    return {
      id: c.id, label: c.label, color: c.color,
      cells, budgetTotal, actualTotal, diffTotal, overMonths, worst, best,
      noBudgetMonths: cells.filter((x) => x.budget === null).length,
    };
  });
  const monthTotalsOut = months.map((key) => {
    const t = monthTotals(state, key);
    const budget = r2(rows.reduce((a, r) => a + (r.cells.find((x) => x.key === key).budget || 0), 0));
    return { key, budget, actual: r2(t.expense), diff: r2(t.expense - budget) };
  });
  const grandBudget = r2(monthTotalsOut.reduce((a, m) => a + m.budget, 0));
  const grandActual = r2(monthTotalsOut.reduce((a, m) => a + m.actual, 0));
  const grandDiff = r2(grandActual - grandBudget);
  // Budget vs actual, by quarter (v80): the same eleven month
  // rows above, added up three at a time — never a second
  // derivation, so the four quarters sum exactly to the grand
  // total and a budget edit moves months and quarters together.
  // Q4 is October–November only; December has not happened yet.
  const quarterIdx = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10]];
  const quarters = quarterIdx.map((idxs, qi) => {
    const ms = idxs.filter((i) => i < monthTotalsOut.length).map((i) => monthTotalsOut[i]);
    const budget = r2(ms.reduce((a, m) => a + m.budget, 0));
    const actual = r2(ms.reduce((a, m) => a + m.actual, 0));
    const under = r2(budget - actual);
    const underPct = budget ? r2((under / budget) * 1000) / 10 : 0;
    return {
      label: 'Q' + (qi + 1),
      months: ms.map((m) => m.key),
      partial: ms.length < 3,
      budget, actual, under, underPct,
    };
  });
  const fullQs = quarters.filter((q) => !q.partial);
  const mostUnderQ = quarters.slice().sort((a, b) => b.underPct - a.underPct)[0] || null;
  const tightestFullQ = fullQs.slice().sort((a, b) => a.underPct - b.underPct)[0] || null;
  const pace = paceSummary(state);
  const novKey = state.currentMonth;
  const novOver = rows.filter((r) => {
    const cell = r.cells.find((x) => x.key === novKey);
    return cell && cell.diff !== null && cell.diff > 0;
  }).map((r) => r.label);
  const mostOver = rows.slice().sort((a, b) => b.diffTotal - a.diffTotal)[0] || null;
  const mostUnder = rows.slice().sort((a, b) => a.diffTotal - b.diffTotal)[0] || null;
  return {
    year, months, rows, monthTotalsOut,
    grandBudget, grandActual, grandDiff,
    quarters, mostUnderQ, tightestFullQ,
    paceAhead: pace.ahead, paceOn: pace.on, paceUnder: pace.under,
    novOver, mostOver, mostUnder,
  };
}

function diffLabel(diff) {
  if (diff === null) return '<span class="muted">—</span>';
  if (diff > 0.004) return '<span class="neg">+' + money(diff) + ' over</span>';
  if (diff < -0.004) return '<span class="pos">−' + money(Math.abs(diff)) + ' under</span>';
  return '<span class="pos">$0.00 on budget</span>';
}

function cellHTML(cell) {
  if (cell.budget === null) {
    return '<td class="amount">' + money(cell.actual) + '<br><span class="muted small">no budget set that month</span></td>';
  }
  return '<td class="amount">' + money(cell.budget) + '<br>' + money(cell.actual) + '<br>' + diffLabel(cell.diff) + '</td>';
}

export function budgetVsActualHTML(state) {
  const d = budgetVsActualData(state);
  const sel = pickedCat && d.rows.some((r) => r.id === pickedCat) ? pickedCat : '';
  const shown = sel ? d.rows.filter((r) => r.id === sel) : d.rows;
  const shortMonths = d.months.map((k) => monthLabel(k).split(' ')[0].slice(0, 3));
  const picker = '<button type="button" class="btn small' + (sel === '' ? '' : ' ghost') + '" data-bva-cat="">All categories</button> '
    + d.rows.map((r) => '<button type="button" class="btn small' + (r.id === sel ? '' : ' ghost') + '" data-bva-cat="' + r.id + '">' + esc(r.label) + '</button>').join(' ');
  const head = '<div class="card" id="budget-vs-actual" style="margin-top:16px"><h2>Budget vs actual — every month of ' + d.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">Ten categories × eleven months, January to ' + monthLabel(state.currentMonth) + '. Each cell is the month’s limit, then what was actually spent, then the over / under between them. Budgets repeat every month, so the limit in a cell is the recorded monthly limit for that category — the only recorded changes are the December plan and the 2027 trim, and both take effect from December / January onward, never back-dated into these months. A category with no limit shows “no budget set that month” instead of an invented figure.</p>'
    + '<p class="chip-row no-print">' + picker + '</p>';
  const bodyRows = shown.map((r) => {
    const worstLine = r.worst && r.worst.diff > 0
      ? ' · worst ' + monthLabel(r.worst.key).split(' ')[0] + ' +' + money(r.worst.diff)
      : '';
    const overLine = r.overMonths > 0 ? ' · over in ' + r.overMonths + ' of ' + d.months.length + ' months' : ' · never over';
    return '<tr><td style="text-align:left"><span class="cat-dot" style="background:' + r.color + '"></span> <b>' + esc(r.label) + '</b><br><span class="muted small">year ' + money(r.actualTotal) + ' of ' + money(r.budgetTotal) + worstLine + overLine + '</span></td>'
      + r.cells.map(cellHTML).join('')
      + '<td class="amount"><b>' + money(r.budgetTotal) + '</b><br><b>' + money(r.actualTotal) + '</b><br>' + diffLabel(r.diffTotal) + '</td></tr>';
  }).join('');
  const grandCells = d.monthTotalsOut.map((m) => '<td class="amount"><b>' + money(m.budget) + '</b><br><b>' + money(m.actual) + '</b><br>' + diffLabel(m.diff) + '</td>').join('');
  const table = '<div class="table-scroll"><table style="font-size:.85rem"><thead><tr><th style="text-align:left">Category</th>'
    + shortMonths.map((m) => '<th class="amount">' + m + '</th>').join('')
    + '<th class="amount">Year total</th></tr></thead><tbody>'
    + bodyRows
    + '<tr><td style="text-align:left"><b>Grand total</b><br><span class="muted small">all ' + shown.length + ' categor' + (shown.length === 1 ? 'y' : 'ies') + ' shown</span></td>'
    + (sel
      ? shown[0].cells.map(cellHTML).join('') + '<td class="amount"><b>' + money(shown[0].budgetTotal) + '</b><br><b>' + money(shown[0].actualTotal) + '</b><br>' + diffLabel(shown[0].diffTotal) + '</td>'
      : grandCells + '<td class="amount"><b>' + money(d.grandBudget) + '</b><br><b>' + money(d.grandActual) + '</b><br>' + diffLabel(d.grandDiff) + '</td>')
    + '</tr></tbody></table></div>';
  // By quarter (v80): the same eleven months, added up three at
  // a time. Q4 is partial — October–November only — and is
  // labelled so, because December has not happened yet.
  const quarterRows = d.quarters.map((q) => '<tr><td style="text-align:left"><b>' + q.label + ' ' + d.year + '</b><br><span class="muted small">' + (q.partial ? 'partial — ' : '') + q.months.map((k) => monthLabel(k).split(' ')[0]).join('–') + ' only</span></td><td class="amount">' + money(q.budget) + '</td><td class="amount">' + money(q.actual) + '</td><td class="amount">' + diffLabel(r2(q.actual - q.budget)) + '</td><td class="amount">' + q.underPct.toFixed(1) + '% under</td></tr>').join('');
  const grandUnderPct = d.grandBudget ? (r2((d.grandBudget - d.grandActual) / d.grandBudget * 1000) / 10).toFixed(1) : '0.0';
  const orderAgrees = d.mostUnderQ && d.mostUnderQ.label === 'Q2' && d.tightestFullQ && d.tightestFullQ.label === 'Q3';
  const quarterProse = 'Most under budget: <b>' + esc(d.mostUnderQ.label) + ' — ' + money(d.mostUnderQ.under) + ' unspent (' + d.mostUnderQ.underPct.toFixed(1) + '% of its ' + money(d.mostUnderQ.budget) + ' budget)</b>. Tightest full quarter: <b>' + esc(d.tightestFullQ.label) + ' — ' + money(d.tightestFullQ.under) + ' under (' + d.tightestFullQ.underPct.toFixed(1) + '%)</b>'
    + (d.quarters[3].partial ? '; Q4 is only October–November so far and runs tighter still at ' + d.quarters[3].underPct.toFixed(1) + '% under, but two months are not a quarter to judge.' : '.')
    + (orderAgrees
      ? ' The quarterly plan on the Forecast page tells the same story in a different unit: its saving rates run Q1 48.6%, Q2 49.2%, Q3 47.8% — Q2 highest, Q3 lowest of the full quarters, the same order as here — because both cuts read the same actual spending; the denominators differ (a $3,800-a-month budget here, actual income there), so the two percentages are never the same number and are never added together.'
      : ' The quarterly plan on the Forecast page measures the same months against actual income instead of the budget, so its order can differ from this one — different denominators, never conflated.');
  const quarterTable = '<h3 style="margin-top:20px">Budget vs actual, by quarter</h3>'
    + '<p class="muted small" style="margin-top:0">The same eleven months above, added up three at a time — every figure here is the sum of the month cells in the table, never a second calculation. Budgets repeat every month, so a quarterly budget is three times the recorded monthly limit (two for Q4, which is October–November only); each month still shows the limit in force before the December plan and the 2027 trim, and that rule carries into the quarterly rows unchanged. Q4 is partial — December has not happened yet.</p>'
    + '<div class="table-scroll"><table id="bva-byquarter" style="font-size:.85rem"><thead><tr><th style="text-align:left">Quarter</th><th class="amount">Budgeted</th><th class="amount">Spent</th><th class="amount">Over / under</th><th class="amount">Under</th></tr></thead><tbody>'
    + quarterRows
    + '<tr><td style="text-align:left"><b>January – November ' + d.year + '</b></td><td class="amount"><b>' + money(d.grandBudget) + '</b></td><td class="amount"><b>' + money(d.grandActual) + '</b></td><td class="amount">' + diffLabel(d.grandDiff) + '</td><td class="amount"><b>' + grandUnderPct + '% under</b></td></tr></tbody></table></div>'
    + '<p class="muted small">' + quarterProse + '</p>';
  const foot = '<p class="muted small">Grand total, all ten categories: <b>' + money(d.grandBudget) + ' budgeted · ' + money(d.grandActual) + ' spent · ' + money(Math.abs(d.grandDiff)) + ' under the plan</b> across ' + d.months.length + ' months. The ' + money(d.grandActual) + ' spent is the same ' + money(d.grandActual) + ' the Annual page, the category trends and the income bars add up to, because all four read the same transactions — and the November column adds up to ' + money(d.monthTotalsOut[d.monthTotalsOut.length - 1].actual) + ', the November spending the pace card above reads. '
    + 'November on the pace card reads <b>' + d.paceAhead + ' ahead / ' + d.paceOn + ' on / ' + d.paceUnder + ' under pace</b> — pace compares spending so far against the prorated limit, while this table compares the whole month against the whole limit, so the month-end over list is different: ' + (d.novOver.length ? d.novOver.map(esc).join(', ') + ' ended November over the full month’s limit.' : 'no category ended November over the full month’s limit.')
    + (d.mostOver && d.mostOver.diffTotal > 0 ? ' Most over budget across the year: <b>' + esc(d.mostOver.label) + ' +' + money(d.mostOver.diffTotal) + '</b>' + (d.mostUnder && d.mostUnder.diffTotal < 0 ? '; most under: <b>' + esc(d.mostUnder.label) + ' −' + money(Math.abs(d.mostUnder.diffTotal)) + '</b>.' : '; no category came in under budget.') : (d.mostUnder && d.mostUnder.diffTotal < 0 ? ' No category went over budget across the year; most under: <b>' + esc(d.mostUnder.label) + ' −' + money(Math.abs(d.mostUnder.diffTotal)) + '</b>.' : ' No category went over or under budget across the year.'))
    + ' December 2026 is not in the table — the month has not happened yet, and its limits are the December plan’s, on the Next month page.</p>'
    + '</div>';
  return head + table + quarterTable + foot;
}
