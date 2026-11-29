// Hearth & Home Budget — month over month (v71): one month
// against the month before it, computed live from the same
// monthTotals / categorySpend figures the Annual page, the
// category trends and the income bars already use, so the three
// can never disagree. The picker covers January–November 2026
// and defaults to November vs October; the picked month lives
// in module state, so it survives the re-render — the same
// pattern as the trends and income-bars pickers. Nothing is
// typed in by hand: a new November transaction or an edited
// November budget moves this card the next time Insights
// renders. Lazy-loaded: it only loads with the Insights page,
// so it never touches the first load.
import { CATEGORIES, categorySpend, money, monthLabel, monthTotals, networthSummary, shiftMonth, signedDiff } from './data.js';
import { scoreHistory } from './scorehistory.js';
import { moneyScore } from './score.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;
const r1 = (n) => Math.round(n * 10) / 10;

const MONTHS2026 = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];

// The month the picker shows. Module state only — it never
// touches the saved data. Defaults to the current month when
// that is inside 2026, else November 2026.
let selKey = '2026-11';
export function setMomMonth(key) {
  if (MONTHS2026.includes(key)) selKey = key;
}
export function getMomMonth() {
  return selKey;
}
export function momMonth(state) {
  if (state && MONTHS2026.includes(state.currentMonth)) return state.currentMonth;
  return selKey;
}

function rateOf(t) {
  return t.income > 0 ? r1(t.saved / t.income * 100) : null;
}

function pctOf(delta, prev) {
  if (prev === 0) return delta === 0 ? 0 : null;
  return r1(delta / prev * 100);
}

function pctLabel(p, delta) {
  if (p === null) return delta === 0 ? '0.0%' : 'new';
  if (p === 0) return '0.0%';
  return (p > 0 ? '+' : '−') + Math.abs(p).toFixed(1) + '%';
}

// ---- The comparison, computed live from the records ----
export function momData(state, key) {
  const curKey = key || momMonth(state);
  const prevKey = shiftMonth(curKey, -1);
  const cur = monthTotals(state, curKey);
  const prev = monthTotals(state, prevKey);
  const hasPrev = prev.income !== 0 || prev.expense !== 0;
  const curRate = rateOf(cur);
  const prevRate = rateOf(prev);
  const rows = CATEGORIES.filter((c) => c.budget > 0).map((c) => {
    const p = r2(categorySpend(state, prevKey)[c.id] || 0);
    const v = r2(categorySpend(state, curKey)[c.id] || 0);
    const delta = r2(v - p);
    return { cat: c, prev: p, cur: v, delta, pct: pctOf(delta, p) };
  }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const mover = rows.find((r) => Math.abs(r.delta) > 0.004) || null;
  const saver = rows.filter((r) => r.delta < -0.004).sort((a, b) => a.delta - b.delta)[0] || null;
  // Money score, month by month: the history's own series —
  // November is the live score, earlier months are the same
  // series the Score page shows, so the two can never disagree.
  const live = state.currentMonth === '2026-11' ? moneyScore(state) : null;
  const hist = scoreHistory(state, live);
  const scoreCur = (hist.find((h) => h.key === curKey) || {}).rounded;
  const scorePrev = (hist.find((h) => h.key === prevKey) || {}).rounded;
  // Net worth, month by month: the same series the net-worth
  // chart draws. The debts are held flat, so a net-worth move
  // is the month's own saved cash, to the cent.
  const nw = networthSummary(state);
  const nwCur = (nw.months.find((m) => m.key === curKey) || {}).net;
  const nwPrev = (nw.months.find((m) => m.key === prevKey) || {}).net;
  // November spending against November's own budget total —
  // this is the one figure an edited budget moves, so a budget
  // edit shows up here at once.
  const budgetTotal = r2(Object.values(state.budgets || {}).reduce((a, b) => a + (Number(b) || 0), 0));
  return {
    key: curKey, prevKey, hasPrev,
    cur: { income: r2(cur.income), expense: r2(cur.expense), saved: r2(cur.saved), rate: curRate },
    prev: { income: r2(prev.income), expense: r2(prev.expense), saved: r2(prev.saved), rate: prevRate },
    dIncome: r2(cur.income - prev.income), dExpense: r2(cur.expense - prev.expense),
    dSaved: r2(cur.saved - prev.saved),
    dRate: curRate === null || prevRate === null ? null : r1(curRate - prevRate),
    rows, mover, saver, scoreCur, scorePrev,
    nwCur: nwCur === undefined ? null : nwCur, nwPrev: nwPrev === undefined ? null : nwPrev,
    nwDelta: nwCur === undefined || nwPrev === undefined ? null : r2(nwCur - nwPrev),
    budgetTotal, headroom: r2(budgetTotal - cur.expense),
  };
}

export function momHTML(state) {
  const d = momData(state, selKey);
  const curL = monthLabel(d.key);
  const prevL = monthLabel(d.prevKey);
  const short = (k) => monthLabel(k).split(' ')[0].slice(0, 3);
  const picker = MONTHS2026.map((k) => '<button type="button" class="btn small' + (k === d.key ? '' : ' ghost') + '" data-mom-month="' + k + '">' + short(k) + '</button>').join(' ');
  const noPrev = '<p class="muted small" style="margin-top:0">' + esc(prevL) + ' is outside the records, so ' + esc(curL.split(' ')[0]) + ' has no month before it to compare with — the figures below are the month on its own.</p>';
  const rateCell = (v) => v === null ? '—' : v.toFixed(1) + '%';
  const head = '<tr><th style="text-align:left"></th><th class="num">' + esc(prevL) + '</th><th class="num">' + esc(curL) + '</th><th class="num">Change</th></tr>';
  const headRow = (label, p, c, delta, pct) => '<tr><td style="text-align:left"><b>' + label + '</b></td><td class="num">' + p + '</td><td class="num"><b>' + c + '</b></td><td class="num">' + delta + (pct !== undefined ? '<br><span class="muted small">' + pct + '</span>' : '') + '</td></tr>';
  const headline = '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>'
    + headRow('Income', money(d.prev.income), money(d.cur.income), d.hasPrev ? signedDiff(d.dIncome) : '—', d.hasPrev ? pctLabel(pctOf(d.dIncome, d.prev.income), d.dIncome) : undefined)
    + headRow('Spending', money(d.prev.expense), money(d.cur.expense), d.hasPrev ? signedDiff(d.dExpense) : '—', d.hasPrev ? pctLabel(pctOf(d.dExpense, d.prev.expense), d.dExpense) : undefined)
    + headRow('Saved', money(d.prev.saved), money(d.cur.saved), d.hasPrev ? signedDiff(d.dSaved) : '—', d.hasPrev ? pctLabel(pctOf(d.dSaved, d.prev.saved), d.dSaved) : undefined)
    + headRow('Saving rate', rateCell(d.prev.rate), rateCell(d.cur.rate), d.hasPrev && d.dRate !== null ? (d.dRate === 0 ? '0.0 pts' : (d.dRate > 0 ? '+' : '−') + Math.abs(d.dRate).toFixed(1) + ' pts') : '—')
    + '</tbody></table></div>';
  const catHead = '<tr><th style="text-align:left">Category</th><th class="num">' + esc(prevL) + '</th><th class="num">' + esc(curL) + '</th><th class="num">$ change</th><th class="num">% change</th></tr>';
  const catBody = d.rows.map((r) => '<tr><td style="text-align:left"><b>' + esc(r.cat.label) + '</b></td><td class="num">' + money(r.prev) + '</td><td class="num"><b>' + money(r.cur) + '</b></td><td class="num">' + signedDiff(r.delta) + '</td><td class="num">' + pctLabel(r.pct, r.delta) + '</td></tr>').join('');
  const catFoot = '<tr><td style="text-align:left"><b>All spending</b></td><td class="num"><b>' + money(d.prev.expense) + '</b></td><td class="num"><b>' + money(d.cur.expense) + '</b></td><td class="num"><b>' + (d.hasPrev ? signedDiff(d.dExpense) : '—') + '</b></td><td class="num"><b>' + (d.hasPrev ? pctLabel(pctOf(d.dExpense, d.prev.expense), d.dExpense) : '—') + '</b></td></tr>';
  const moverLine = d.mover
    ? 'Biggest mover: <b>' + esc(d.mover.cat.label) + '</b> moved ' + money(Math.abs(d.mover.delta)) + ' ' + (d.mover.delta >= 0 ? 'up' : 'down') + ' (' + money(d.mover.prev) + ' → ' + money(d.mover.cur) + ').'
    : 'No category moved at all — both months spent the same in every category.';
  const saverLine = d.saver
    ? 'Biggest saver: <b>' + esc(d.saver.cat.label) + '</b> fell ' + money(Math.abs(d.saver.delta)) + ' (' + money(d.saver.prev) + ' → ' + money(d.saver.cur) + ').'
    : 'No category spent less than the month before — nothing fell to save on.';
  const scoreLine = d.scoreCur !== undefined && d.scorePrev !== undefined
    ? 'Money score <b>' + d.scorePrev + ' → ' + d.scoreCur + '</b>' + (d.scoreCur === d.scorePrev ? ' — unchanged.' : ' — ' + (d.scoreCur > d.scorePrev ? 'up ' : 'down ') + Math.abs(d.scoreCur - d.scorePrev) + ' point' + (Math.abs(d.scoreCur - d.scorePrev) === 1 ? '' : 's') + '.')
    : 'Money score — no score on record for one of these months.';
  const nwLine = d.nwCur !== null && d.nwPrev !== null
    ? 'Net worth <b>' + money(d.nwPrev) + ' → ' + money(d.nwCur) + '</b> (' + signedDiff(d.nwDelta) + ') — the debts are held flat, so the move is ' + esc(curL.split(' ')[0]) + '’s own saved cash, ' + money(d.cur.saved) + ', to the cent.'
    : 'Net worth — no net-worth month on record for one of these months.';
  const budgetLine = 'Against the plan: ' + esc(curL) + ' spent <b>' + money(d.cur.expense) + '</b> of a <b>' + money(d.budgetTotal) + '</b> budget — <b>' + money(d.headroom) + '</b> of headroom. Edit a budget and this line moves at once.';
  const groc = d.rows.find((r) => r.cat.id === 'groceries') || { prev: 0, cur: 0 };
  const grocPrevName = prevL.split(' ')[0];
  const grocCurName = curL.split(' ')[0];
  const caveat = groc.prev > groc.cur
    ? 'What this comparison cannot prove: a one-off in either month moves the delta without any habit changing. ' + grocPrevName + '’s groceries were ' + money(groc.prev) + ' — well above ' + grocCurName + '’s ' + money(groc.cur) + ' — so part of ' + grocCurName + '’s grocery fall is ' + grocPrevName + ' being a big month, not ' + grocCurName + ' being frugal. One month against the month before it is a nudge to look closer, not a verdict on the household.'
    : 'What this comparison cannot prove: a one-off in either month moves the delta without any habit changing. A single big shop, a repair or a bill landing in one month and not the other moves the delta on its own — one month against the month before it is a nudge to look closer, not a verdict on the household.';
  return '<div id="mom-card"><h2>Month over month — ' + esc(curL.split(' ')[0]) + ' vs ' + esc(prevL.split(' ')[0]) + ' 2026</h2>'
    + '<p class="muted small" style="margin-top:0">Pick a month; the card compares it with the month before it, from the same transactions the Annual page and the category trends add up.</p>'
    + '<p>' + picker + '</p>'
    + (d.hasPrev ? '' : noPrev)
    + headline
    + '<p style="margin:10px 0 0">' + moverLine + '<br>' + saverLine + '</p>'
    + '<h3 style="margin-top:16px">Every category, ' + esc(prevL.split(' ')[0]) + ' → ' + esc(curL.split(' ')[0]) + '</h3>'
    + '<div class="table-scroll"><table><thead>' + catHead + '</thead><tbody>' + catBody + '</tbody><tfoot>' + catFoot + '</tfoot></table></div>'
    + '<p class="muted small">Ranked by the size of the move, biggest first. A month with no spend in a category shows $0.00; “new” means nothing was spent there the month before.</p>'
    + '<p style="margin:10px 0 0">' + scoreLine + '<br>' + nwLine + '<br>' + budgetLine + '</p>'
    + '<p class="muted small" style="margin-top:10px">' + esc(caveat) + '</p></div>';
}
