// Hearth & Home Budget — no-spend heatmap (v33): the whole of 2026
// as one GitHub-style contribution grid, every cell computed live
// from the household's own transactions — nothing typed in by hand.
//   * One cell per day, January to the month being viewed. A day's
//     colour is its outcome: nothing spent at all (quiet), spent
//     within that day's share of the monthly plan (inside), spent
//     more than that day's share (over), or not happened yet (no data).
//     The day's share is the household's total budget divided by the
//     days in that month, so a rent day lands over and an ordinary
//     quiet Tuesday lands quiet — the grid is honest about that.
//   * The streaks on this page are read off the SAME day table the
//     grid draws from, so the heatmap and the streak cards cannot
//     disagree: the current quiet run, the longest quiet run of the
//     year, the quiet-day count and the months-inside-budget count
//     all come from buildDayTable, not from a second count.
//   * Clicking a day opens that day's detail below the grid: what
//     was spent, what came in, and every transaction on the day.
//   * Days a person marked on the no-spend calendar carry a gold
//     ring, so the recorded days and the quiet days can be compared
//     at a glance. Lazy-loaded through streaks.js, so it never
//     touches the first load.
import { money, signedMoney, money0, monthLabel, categoryById, todayISO } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function isoOf(y, m, d) {
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

function daysInMonth(y, m) {
  return new Date(y, m, 0).getDate();
}

function fmtDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// One row per day of the year so far, plus the streaks read off it.
// A day's class: 'quiet' (nothing spent), 'inside' (spent, but no
// more than that day's share of the monthly plan), 'over' (spent
// more than the day's share), 'future' (after today — no data yet).
export function buildDayTable(state) {
  const year = Number(state.currentMonth.slice(0, 4));
  const lastMonth = Number(state.currentMonth.slice(5, 7));
  const today = todayISO();
  const totalBudget = Object.values(state.budgets || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  const byDate = {};
  for (const t of (state.transactions || [])) {
    if (!String(t.date).startsWith(String(year))) continue;
    const rec = byDate[t.date] || (byDate[t.date] = { spent: 0, income: 0, txs: [] });
    if (t.kind === 'expense') rec.spent = Math.round((rec.spent + t.amount) * 100) / 100;
    else rec.income = Math.round((rec.income + t.amount) * 100) / 100;
    rec.txs.push(t);
  }
  // Days recorded on the no-spend calendar, as ISO dates.
  const marked = new Set();
  const ns = (state.challenges && state.challenges.noSpend) || {};
  for (const k of Object.keys(ns)) {
    for (const day of (ns[k] || [])) marked.add(k + '-' + String(day).padStart(2, '0'));
  }
  const days = [];
  const endDay = daysInMonth(year, lastMonth);
  for (let m = 1; m <= lastMonth; m++) {
    for (let d = 1; d <= daysInMonth(year, m); d++) {
      const iso = isoOf(year, m, d);
      const rec = byDate[iso];
      const spent = rec ? rec.spent : 0;
      const income = rec ? rec.income : 0;
      const dailyShare = Math.round((totalBudget / daysInMonth(year, m)) * 100) / 100;
      const cls = iso > today ? 'future' : spent === 0 ? 'quiet' : spent <= dailyShare ? 'inside' : 'over';
      days.push({ iso, month: m, day: d, spent, income, dailyShare, cls, marked: marked.has(iso), txs: rec ? rec.txs : [] });
    }
  }
  // Streaks read off this same table (days up to today only).
  const past = days.filter((x) => x.iso <= today);
  const counts = { quiet: 0, inside: 0, over: 0, future: 0 };
  for (const x of days) counts[x.cls]++;
  let longestRun = 0, longestEnd = '', run = 0, longestStart = '';
  let runStart = '';
  for (const x of past) {
    if (x.cls === 'quiet') {
      if (run === 0) runStart = x.iso;
      run++;
      if (run > longestRun) { longestRun = run; longestEnd = x.iso; longestStart = runStart; }
    } else run = 0;
  }
  let currentRun = 0;
  for (let i = past.length - 1; i >= 0; i--) {
    if (past[i].cls !== 'quiet') break;
    currentRun++;
  }
  // Months inside the budget, summed from the same day table.
  const months = [];
  for (let m = 1; m <= lastMonth; m++) {
    const key = isoOf(year, m, 1).slice(0, 7);
    const spent = Math.round(days.filter((x) => x.month === m).reduce((a, x) => a + x.spent, 0) * 100) / 100;
    months.push({ key, label: monthLabel(key), spent, inside: spent <= totalBudget });
  }
  const monthsInside = months.filter((x) => x.inside).length;
  return {
    year, today, totalBudget, days, pastCount: past.length, counts,
    currentRun, longestRun, longestStart, longestEnd,
    months, monthsInside, monthCount: months.length,
    markedCount: days.filter((x) => x.marked).length,
  };
}

// The summary alone, for checks and for pages that only need the
// numbers (the shared year-in-review card reuses the quiet days).
export function dayStats(state) {
  const t = buildDayTable(state);
  return {
    year: t.year, today: t.today, totalBudget: t.totalBudget,
    daysCounted: t.pastCount, quietDays: t.counts.quiet,
    insideDays: t.counts.inside, overDays: t.counts.over,
    futureDays: t.counts.future, currentRun: t.currentRun,
    longestRun: t.longestRun, longestStart: t.longestStart,
    longestEnd: t.longestEnd, monthsInside: t.monthsInside,
    monthCount: t.monthCount, markedCount: t.markedCount,
  };
}

function classLabel(cls) {
  return cls === 'quiet' ? 'No-spend day' : cls === 'inside' ? 'Inside the daily budget' : cls === 'over' ? 'Over the daily budget' : 'No data yet';
}

// No-spend days by month (v74): one row per month, read off the
// SAME day table the grid draws from — never a second count — so
// the table and the heatmap cannot disagree. A month's quiet
// share divides by the days that have actually happened in that
// month, not by the days in the month: November's share is quiet
// ÷ 29, the days elapsed so far, and the one day still to come
// (30 Nov) sits in the future column, not in the denominator.
// The marked column counts the gold-ring days on the no-spend
// calendar, so marking or unmarking a day moves its month's row
// even though the day's quiet/inside/over class does not change.
export function monthlyQuietRows(t) {
  const rows = [];
  for (let m = 1; m <= t.months.length; m++) {
    const days = t.days.filter((x) => x.month === m);
    const c = { quiet: 0, inside: 0, over: 0, future: 0, marked: 0 };
    let elapsed = 0;
    for (const x of days) {
      c[x.cls]++;
      if (x.marked) c.marked++;
      if (x.iso <= t.today) elapsed++;
    }
    rows.push({
      month: m, label: monthLabel(t.year + '-' + String(m).padStart(2, '0')).split(' ')[0],
      daysInMonth: days.length, elapsed,
      quiet: c.quiet, inside: c.inside, over: c.over, future: c.future, marked: c.marked,
      share: elapsed > 0 ? Math.round(c.quiet / elapsed * 1000) / 10 : 0,
      insideBudget: t.months[m - 1].inside,
    });
  }
  const total = rows.reduce((a, r) => ({ quiet: a.quiet + r.quiet, inside: a.inside + r.inside, over: a.over + r.over, future: a.future + r.future, marked: a.marked + r.marked }), { quiet: 0, inside: 0, over: 0, future: 0, marked: 0 });
  const elapsedAll = rows.reduce((a, r) => a + r.elapsed, 0);
  total.share = elapsedAll > 0 ? Math.round(total.quiet / elapsedAll * 1000) / 10 : 0;
  total.elapsed = elapsedAll;
  total.daysInMonth = rows.reduce((a, r) => a + r.daysInMonth, 0);
  const best = Math.max.apply(null, rows.map((r) => r.quiet));
  const worst = Math.max.apply(null, rows.map((r) => r.over));
  return {
    rows, total,
    bestMonths: rows.filter((r) => r.quiet === best).map((r) => r.label),
    bestQuiet: best,
    worstMonths: rows.filter((r) => r.over === worst).map((r) => r.label),
    worstOver: worst,
  };
}

// The monthly table itself, with the best/worst months named in
// plain words and the streaks the page already states reconciled
// against it — the longest run must sit inside the month its
// dates fall in, and the totals row must sum exactly to the
// heatmap's own counts above.
export function monthlyQuietHTML(t) {
  const q = monthlyQuietRows(t);
  const bestLine = q.bestMonths.length === 1
    ? 'Best month: <b>' + q.bestMonths[0] + '</b> — ' + q.bestQuiet + ' quiet days, the most of any month.'
    : 'Best months, tied: <b>' + q.bestMonths.join(', ') + '</b> — ' + q.bestQuiet + ' quiet days each, the most of any month.';
  const worstLine = q.worstMonths.length === 1
    ? 'Worst month: <b>' + q.worstMonths[0] + '</b> — ' + q.worstOver + ' days over the daily budget, the most of any month.'
    : 'Worst months, tied: <b>' + q.worstMonths.join(', ') + '</b> — ' + q.worstOver + ' days over the daily budget each.';
  const startMonth = t.longestStart ? monthLabel(t.longestStart.slice(0, 7)).split(' ')[0] : '';
  const endMonth = t.longestEnd ? monthLabel(t.longestEnd.slice(0, 7)).split(' ')[0] : '';
  const runLine = t.longestRun > 0
    ? (startMonth === endMonth
      ? 'The year’s longest quiet run — <b>' + t.longestRun + ' days, ' + fmtDay(t.longestStart) + ' to ' + fmtDay(t.longestEnd) + '</b> — sits entirely inside ' + startMonth + '’s row above.'
      : 'The year’s longest quiet run — <b>' + t.longestRun + ' days, ' + fmtDay(t.longestStart) + ' to ' + fmtDay(t.longestEnd) + '</b> — runs from ' + startMonth + ' into ' + endMonth + '.')
    : 'There is no quiet run yet this year.';
  const body = q.rows.map((r) => '<tr><td>' + r.label + '</td><td class="num">' + r.daysInMonth + '</td><td class="num"><b>' + r.quiet + '</b></td><td class="num">' + r.inside + '</td><td class="num">' + r.over + '</td><td class="num">' + r.future + '</td><td class="num">' + r.marked + '</td><td class="num">' + r.share.toFixed(1) + '%</td></tr>').join('');
  return '<div id="heat-monthly" style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px">'
    + '<h3 style="margin-top:0">No-spend days by month</h3>'
    + '<p style="margin-top:0">The same days as the grid above, added up month by month — quiet days are the days nothing was recorded as spent. ' + bestLine + ' ' + worstLine + '</p>'
    + '<div class="table-scroll"><table id="heat-monthly-table"><thead><tr><th>Month</th><th>Days</th><th>Quiet</th><th>Inside</th><th>Over</th><th>Future</th><th>Marked</th><th>Quiet share</th></tr></thead><tbody>'
    + body
    + '<tr><td><b>All of 2026</b></td><td class="num"><b>' + q.total.daysInMonth + '</b></td><td class="num"><b>' + q.total.quiet + '</b></td><td class="num"><b>' + q.total.inside + '</b></td><td class="num"><b>' + q.total.over + '</b></td><td class="num"><b>' + q.total.future + '</b></td><td class="num"><b>' + q.total.marked + '</b></td><td class="num"><b>' + q.total.share.toFixed(1) + '%</b></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">Quiet share is quiet days ÷ days elapsed in that month — November divides by ' + q.rows[q.rows.length - 1].elapsed + ' of ' + q.rows[q.rows.length - 1].daysInMonth + ' days, because ' + fmtDay(t.today) + ' is today and the rest of the month has not happened yet. The totals row adds up to the heatmap above: ' + q.total.quiet + ' quiet, ' + q.total.inside + ' inside, ' + q.total.over + ' over, ' + q.total.future + ' future.</p>'
    + '<p class="muted small">Against the streaks above: <b>' + t.monthsInside + ' of ' + t.monthCount + ' months inside</b> the ' + money(t.totalBudget) + ' plan, <b>' + t.currentRun + ' quiet days in a row</b> into today. ' + runLine + '</p>'
    + '<p class="muted small">What this table cannot prove: a “quiet” day means no transaction was recorded that day — it is not proof nothing was spent. Cash spending leaves no record, so a quiet month can still hide cash out. The marked column is the other check: days the household actually recorded on the no-spend calendar, gold ring and all.</p>'
    + '</div>';
}

// The detail panel for one day: what happened on it, transaction
// by transaction. Future days and days outside the year say so.
export function dayDetailHTML(state, iso) {
  const t = buildDayTable(state);
  const day = t.days.find((x) => x.iso === iso);
  if (!day) {
    return '<p class="muted" style="margin:0">That day is outside ' + t.year + ' — the heatmap only covers January to ' + monthLabel(state.currentMonth) + '.</p>';
  }
  if (day.cls === 'future') {
    return '<h3 style="margin-top:0">' + fmtDay(iso) + '</h3><p style="margin-bottom:0">This day has not happened yet — there is nothing to show for it. Come back after it passes and the cell will colour itself from what was actually spent.</p>';
  }
  const rows = day.txs.length
    ? '<ul class="tx-list">' + day.txs.map((x) => '<li><span class="tx-ico" style="background:' + categoryById(x.category).color + '22;color:' + categoryById(x.category).color + '">' + (x.kind === 'income' ? '+' : '−') + '</span><span class="tx-main"><b>' + esc(x.description) + '</b><span>' + esc(categoryById(x.category).label) + (x.who ? ' · tagged to ' + esc(x.who) : ' · household') + (x.note ? ' · “' + esc(x.note) + '”' : '') + '</span></span><span class="tx-amt ' + (x.kind === 'income' ? 'pos' : 'neg') + '">' + signedMoney(x.kind, x.amount) + '</span></li>').join('') + '</ul>'
    : '<p class="muted">Nothing recorded at all — no spending and no income. A genuinely quiet day.</p>';
  return '<h3 style="margin-top:0">' + fmtDay(iso) + ' — ' + classLabel(day.cls) + '</h3>'
    + '<p style="margin-top:0">Spent <b>' + money(day.spent) + '</b>' + (day.income > 0 ? ' · income <b>' + money(day.income) + '</b>' : '') + ' · the day’s share of the ' + money(t.totalBudget) + ' monthly plan was <b>' + money(day.dailyShare) + '</b>' + (day.marked ? ' · <span class="pill">Marked a no-spend day</span>' : '') + '</p>'
    + rows;
}

// The heatmap section: readouts, legend, the week-column grid with
// month labels, and the click-a-day detail slot. Weeks run Sunday
// to Saturday, GitHub-style; days before 1 January are blank pads.
export function heatmapHTML(state) {
  const t = buildDayTable(state);
  const first = new Date(t.year, 0, 1);
  const startPad = first.getDay(); // 0 = Sunday
  const cols = Math.ceil((t.days.length + startPad) / 7);
  const byIso = {};
  for (const d of t.days) byIso[d.iso] = d;
  // Walk the grid Sunday-first: column c, row r.
  const cells = [];
  for (let c = 0; c < cols; c++) {
    const week = [];
    for (let r = 0; r < 7; r++) {
      const idx = c * 7 + r - startPad;
      if (idx < 0 || idx >= t.days.length) { week.push('<span class="heat-day pad" aria-hidden="true"></span>'); continue; }
      const d = t.days[idx];
      const label = fmtDay(d.iso) + ' — ' + classLabel(d.cls) + ' · spent ' + money(d.spent) + (d.income > 0 ? ' · income ' + money(d.income) : '') + (d.marked ? ' · marked a no-spend day' : '');
      week.push('<button type="button" class="heat-day ' + d.cls + (d.marked ? ' marked' : '') + '" data-heat-day="' + d.iso + '" title="' + esc(label) + '" aria-label="' + esc(label) + '"></button>');
    }
    cells.push('<div class="heat-week">' + week.join('') + '</div>');
  }
  // Month labels sit over the column where that month's 1st falls.
  const labels = [];
  for (let c = 0; c < cols; c++) {
    let lab = '';
    for (let r = 0; r < 7; r++) {
      const idx = c * 7 + r - startPad;
      if (idx >= 0 && idx < t.days.length && t.days[idx].day === 1) { lab = monthLabel(t.days[idx].iso.slice(0, 7)).split(' ')[0]; break; }
    }
    labels.push('<span>' + lab + '</span>');
  }
  const longestLine = t.longestRun > 0
    ? 'Longest quiet run of the year: <b>' + t.longestRun + ' days</b> (' + fmtDay(t.longestStart) + ' – ' + fmtDay(t.longestEnd) + ')'
    : 'No quiet run yet this year.';
  return '<h2>2026 at a glance — the no-spend heatmap <a href="#/transactions">Transactions →</a></h2>'
    + '<p style="margin-top:0">Every day of ' + t.year + ' so far, coloured by what actually happened to the money that day — read off the same transactions the streaks above are counted from, so the two can never disagree: <b>' + t.monthsInside + ' of ' + t.monthCount + ' months inside</b> the ' + money(t.totalBudget) + ' plan, <b>' + t.currentRun + ' quiet days in a row</b> into today, and the year’s longest quiet run below.</p>'
    + '<div class="heat-stats">'
    + '<div class="heat-stat"><b>' + t.counts.quiet + '</b><span>quiet days of ' + t.pastCount + ' so far (' + Math.round(t.counts.quiet / Math.max(t.pastCount, 1) * 100) + '%)</span></div>'
    + '<div class="heat-stat"><b>' + t.counts.inside + '</b><span>days spent inside the daily budget</span></div>'
    + '<div class="heat-stat"><b>' + t.counts.over + '</b><span>days over the daily budget — rent days and big monthly shops land here</span></div>'
    + '<div class="heat-stat"><b>' + t.longestRun + ' days</b><span>longest quiet run' + (t.longestRun > 0 ? ' — ' + fmtDay(t.longestStart) + ' to ' + fmtDay(t.longestEnd) : '') + '</span></div>'
    + '</div>'
    + '<p class="heat-legend"><span><i style="background:var(--green)"></i>No-spend day</span><span><i style="background:#8fbf9a"></i>Inside the daily budget</span><span><i style="background:#d96a5f"></i>Over the daily budget</span><span><i style="background:#e8ede8;border:1px dashed #cfd8cf"></i>No data yet (future day)</span><span><i style="background:var(--green);outline:2px solid var(--gold);outline-offset:-1px"></i>Gold ring — marked on the no-spend calendar (' + t.markedCount + ' days)</span></p>'
    + '<div class="heat-scroll"><div style="min-width:760px"><div class="heat-labels" style="grid-template-columns:repeat(' + cols + ',13px)">' + labels.join('') + '</div>'
    + '<div class="heat-grid" style="grid-template-columns:repeat(' + cols + ',13px)">' + cells.join('') + '</div></div></div>'
    + '<p class="muted small">A day’s budget is the ' + money(t.totalBudget) + ' monthly plan divided by the days in that month (' + money(Math.round(t.totalBudget / 31 * 100) / 100) + '–' + money(Math.round(t.totalBudget / 28 * 100) / 100) + ' a day). ' + longestLine + ' Click any day to see its transactions.</p>'
    + '<div id="heat-detail" class="heat-detail"><p class="muted" style="margin:0">Pick a day above — its spending, income and transactions will show here. Try ' + fmtDay(t.today) + ' (today, ' + t.currentRun + ' quiet days in a row) or the 1st of any month (rent day).</p></div>'
    + monthlyQuietHTML(t);
}
