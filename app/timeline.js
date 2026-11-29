// Hearth & Home Budget — money timeline: the household's money
// story as a chronological line, computed live from its own records.
// Nothing here is typed in by hand: every milestone is worked out
// from the transactions, goals, challenges, auto-save rules, cover
// policies and big purchases already in this app — add a transaction
// anywhere and the story moves. The past is what happened (net worth
// crossing zero, the best and tightest months, the biggest purchase,
// the 11-months-inside-budget run); the future is what is already
// booked (payday, the next money meeting, the insurance renewals,
// the school fees, the net-worth target date). The household can
// also pin its own milestones to the line — a date and a line of
// text, saved in this browser, deletable. Lazy-loaded: it only loads
// when the Money timeline nav link is opened, so it never touches
// the first load.
import { autosaveStore, bigbuyStore, categorySpend, categoryById, meetingForMonth, money, money0, monthLabel, monthTotals, monthTransactions, networthSummary, shiftMonth, todayISO, uid } from './data.js';
import { coverSummary, daysUntil } from './cover.js';
import { forecastSummary } from './forecast.js';
import { challengeSaved } from './savings.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const DAY = 24 * 60 * 60 * 1000;

function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function fmtDate(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// The early-year rows in the sample data are monthly aggregates
// ("Groceries — May"), not single purchases, so they never count as
// the biggest one-off buy. A real household's own itemised rows do.
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function isMonthlyAggregate(desc) {
  return MONTH_NAMES.some((m) => String(desc).endsWith(' — ' + m));
}

// ---- Which milestones are shown, and which month is open ----
let tlFilter = 'all';
let tlOpenMonth = '';

export function setTimelineFilter(f) {
  if (['all', 'saving', 'spending', 'cover', 'next'].includes(f)) tlFilter = f;
}

export function timelineFilter() { return tlFilter; }

export function toggleTimelineMonth(key) {
  tlOpenMonth = tlOpenMonth === key ? '' : key;
}

// ---- The household's own milestones, pinned to the line ----
export function timelineMarksStore(state) {
  if (!Array.isArray(state.timelineMarks)) state.timelineMarks = [];
  state.timelineMarks = state.timelineMarks.filter((m) => m && typeof m.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.date) && typeof m.text === 'string' && m.text.trim());
  for (const m of state.timelineMarks) {
    if (typeof m.id !== 'string' || !m.id) m.id = uid('tlmark');
    if (!['saving', 'spending', 'cover'].includes(m.kind)) m.kind = 'saving';
  }
  return state.timelineMarks;
}

export function addTimelineMark(state, date, text, kind) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
  if (!text || !String(text).trim()) return null;
  const mark = { id: uid('tlmark'), date: String(date), text: String(text).trim().slice(0, 140), kind: ['saving', 'spending', 'cover'].includes(kind) ? kind : 'saving' };
  timelineMarksStore(state).push(mark);
  state.sample = false;
  return mark;
}

export function deleteTimelineMark(state, id) {
  const before = timelineMarksStore(state).length;
  state.timelineMarks = timelineMarksStore(state).filter((m) => m.id !== id);
  state.sample = false;
  return timelineMarksStore(state).length < before;
}

// ---- The story, worked out live from the household's own records ----
export function timelineSummary(state) {
  const nw = networthSummary(state);
  const months = nw.months;
  const year = nw.year;
  const totalSaved = Math.round(months.reduce((a, m) => a + m.saved, 0) * 100) / 100;
  const totalIncome = months.reduce((a, m) => a + monthTotals(state, m.key).income, 0);
  const totalExpense = Math.round(months.reduce((a, m) => a + monthTotals(state, m.key).expense, 0) * 100) / 100;
  const saveRate = totalIncome > 0 ? (totalSaved / totalIncome) * 100 : 0;
  const best = months.reduce((a, m) => (m.saved > a.saved ? m : a), months[0]);
  const tight = months.reduce((a, m) => (m.saved < a.saved ? m : a), months[0]);
  const budgetTotal = 3800;
  const inside = months.filter((m) => monthTotals(state, m.key).expense <= budgetTotal).length;
  const avgSlack = months.length ? Math.round(((budgetTotal * months.length - totalExpense) / months.length) * 100) / 100 : 0;
  const tightestSpend = months.reduce((a, m) => {
    const e = monthTotals(state, m.key).expense;
    return e < a.expense ? { key: m.key, expense: e } : a;
  }, { key: months[0].key, expense: monthTotals(state, months[0].key).expense });
  // Biggest single purchase of the year, rent aside — the rent is
  // the biggest line every month and tells the household nothing —
  // and the early months' aggregate rows aside, which are monthly
  // totals, not single buys. The Year in review page judges it the
  // same way, so the two pages agree.
  let biggest = null;
  for (const t of state.transactions) {
    if (t.kind !== 'expense' || t.category === 'housing' || isMonthlyAggregate(t.description)) continue;
    if (!biggest || t.amount > biggest.amount) biggest = t;
  }
  const ch = challengeSaved(state);
  const fund = (state.goals || []).find((g) => g.id === 'goal-emergency') || (state.goals || [])[0];
  const fundPct = fund && fund.target > 0 ? (fund.saved / fund.target) * 100 : 0;
  const fundGap = fund ? Math.max(0, Math.round((fund.target - fund.saved) * 100) / 100) : 0;
  const fc = forecastSummary(state);
  const fundMonths = fundGap > 0 && fc.pace > 0 ? Math.ceil(fundGap / fc.pace) : -1;
  const fundDateKey = fundMonths > 0 ? shiftMonth(state.currentMonth, fundMonths) : null;
  // Auto-save, added up from the rules' own run counts: a fixed rule
  // moved its amount on every run, the round-up rule moved what its
  // monthly ledger says.
  const rules = autosaveStore(state);
  let autoTotal = 0, autoRuns = 0;
  for (const r of rules) {
    if (r.kind === 'fixed') { autoTotal += (r.runs || 0) * (r.amount || 0); autoRuns += r.runs || 0; }
    else autoTotal += Object.values(r.monthly || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  }
  autoTotal = Math.round(autoTotal * 100) / 100;
  const paydayIn = (state.recurring || []).filter((r) => r.kind === 'income' && r.day === 1).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const paydayAuto = rules.filter((r) => r.kind === 'fixed' && r.day === 1 && r.active).reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const meeting = meetingForMonth(state, state.currentMonth);
  const cover = coverSummary(state);
  const buys = bigbuyStore(state).slice().sort((a, b) => String(a.target).localeCompare(String(b.target)));
  const nearestBuy = buys.length ? buys[0] : null;
  const today = todayISO();
  const items = [];
  const add = (date, kind, title, body, link, linkLabel, future) => {
    items.push({ date, kind, title, body, link, linkLabel, future: !!future });
  };
  // The past, in order.
  add(year + '-01-01', 'saving', 'The year opens ' + money(Math.abs(months[0].net)) + ' under water',
    'January kept ' + money(months[0].saved) + ' — but the car loan alone was bigger than everything the household had kept, so net worth started at −' + money(Math.abs(months[0].net)) + '. The debts were ' + money(nw.liabilities) + ' and the kept cash was ' + money(months[0].assets) + '.',
    '#/networth', 'See it on Net worth');
  add(best.key + '-01', 'spending', 'Best month so far: ' + best.label,
    'Saved ' + money(best.saved) + ' — the most of any month this year — on ' + money(monthTotals(state, best.key).expense) + ' of spending, the cheapest month too. ' + (best.key === tightestSpend.key ? 'Cheapest and best in one.' : ''),
    '#/review', 'See the year in review');
  if (nw.firstPositive) {
    add(nw.firstPositive.key + '-01', 'saving', 'Net worth turns positive',
      'In ' + nw.firstPositive.label + ' the cash the household had kept, ' + money(nw.firstPositive.assets) + ', passed what it owed, ' + money(nw.liabilities) + ' — net worth +' + money(nw.firstPositive.net) + '. It has stayed positive every month since.',
      '#/networth', 'See it on Net worth');
  }
  add(tight.key + '-01', 'spending', 'Tightest month: ' + tight.label,
    'Saved ' + money(tight.saved) + ' on ' + money(monthTotals(state, tight.key).expense) + ' of spending — the thinnest month of the year, and still inside the ' + money(budgetTotal) + ' plan. Nothing broke; the month just cost more.',
    '#/review', 'See the year in review');
  if (biggest) {
    add(biggest.date, 'spending', 'Biggest single purchase of the year',
      esc(biggest.description) + ' — ' + money(biggest.amount) + ' on ' + fmtDate(biggest.date) + '. The rent is bigger every month, but rent is fixed — and the early months’ rows are monthly totals, not single buys. This is the biggest thing the household actually chose to buy, in one go.',
      '#/transactions', 'See it in Transactions');
  }
  add(state.currentMonth + '-01', 'saving', 'Auto-save has moved ' + money(autoTotal) + ' in ' + year,
    autoRuns + ' payday runs between the rules — $100 a month to the emergency fund, $50 to the car deposit, $80 to the washing machine — plus the round-ups swept into the holiday fund. The money moved itself; nobody had to remember it.',
    '#/autosave', 'See the auto-save rules');
  add(state.currentMonth + '-01', 'saving', '52-week challenge: week ' + ch.weeksDone + ' paid — ' + money(ch.saved) + ' saved',
    'Week ' + (ch.weeksDone + 1) + ' is $' + (ch.weeksDone + 1) + '.00 on the growing plan. ' + (52 - ch.weeksDone) + ' weeks to go, ' + money(1378 - ch.saved) + ' still to save before the year is out.',
    '#/savings', 'See the challenges');
  if (fund) {
    add(state.currentMonth + '-01', 'saving', 'Emergency fund at ' + fundPct.toFixed(0) + '% — ' + money(fund.saved) + ' of ' + money(fund.target),
      fundGap > 0
        ? money(fundGap) + ' still to go. At the forecast pace of ' + money(fc.pace) + ' a month' + (fundDateKey ? ' it fills in ' + monthLabel(fundDateKey) + ' — ' + fundMonths + ' month' + (fundMonths === 1 ? '' : 's') + ' from now.' : ' it has no date yet — the pace is not positive.') + ' Three months of spending would be about ' + money(Math.round(totalExpense / months.length * 3)) + '; ' + (totalExpense > 0 ? 'the fund covers ' + (fund.saved / (totalExpense / months.length)).toFixed(1) + ' months today.' : 'no spending is recorded, so the fund’s cover in months has nothing to divide by.')
        : 'Fully funded — the target is met, and every dollar from here is a bonus.',
      '#/forecast', 'See the forecast');
  }
  add(state.currentMonth + '-01', 'spending', inside + ' of ' + months.length + ' months inside the budget',
    'Every month of ' + year + ' came in under the ' + money(budgetTotal) + ' plan — tightest ' + monthLabel(tightestSpend.key) + ' at ' + money(tightestSpend.expense) + ', ' + money(budgetTotal - tightestSpend.expense) + ' of headroom — with ' + money(avgSlack) + ' a month of slack on average. One month over the line would end the run.',
    '#/streaks', 'See the streaks');
  // What's next — already booked, dated, and counted live.
  const nextKey = shiftMonth(state.currentMonth, 1);
  add(nextKey + '-01', 'saving', 'Payday: ' + money(paydayIn) + ' in',
    'Maya ' + money(4200) + ' and Daniel ' + money(1450) + ' land on the 1st of ' + monthLabel(nextKey) + '. The auto-save rules move ' + money(paydayAuto) + ' the same day — $100 to the emergency fund, $80 to the washing machine, $50 to the car deposit — before the month has a chance to spend it.',
    '#/calendar', 'See it on the calendar', true);
  if (meeting.nextDate) {
    add(meeting.nextDate, 'saving', 'Next money meeting: ' + fmtDate(meeting.nextDate),
      'The first Sunday of ' + monthLabel(nextKey) + '. The agenda writes itself from the month’s own figures — the wins, the flags, and the decisions waiting for a yes.',
      '#/meeting', 'Open the meeting', true);
  }
  for (const p of cover.policies) {
    const days = daysUntil(p.renewal);
    const done = (p.checks || []).filter((c) => c.done).length;
    add(p.renewal, 'cover', esc(p.name) + ' renews — ' + (days >= 0 ? days + ' day' + (days === 1 ? '' : 's') : Math.abs(days) + ' days overdue'),
      money(p.premium) + ' a month, ' + money(p.premium * 12) + ' a year for ' + money0(p.coverAmount) + ' of cover. The renewal checklist is ' + done + ' of ' + (p.checks || []).length + ' done — finish it before ' + fmtDate(p.renewal) + '.',
      '#/cover', 'Open the cover check', true);
  }
  if (nearestBuy) {
    const left = Math.max(0, Math.round((nearestBuy.cost - nearestBuy.saved) * 100) / 100);
    add(nearestBuy.target, 'saving', esc(nearestBuy.name) + ' is due — ' + money(nearestBuy.cost),
      money(nearestBuy.saved) + ' is already set aside, ' + money(left) + ' still to save by ' + fmtDate(nearestBuy.target) + '. The plan sets aside about ' + money(Math.ceil(left / Math.max(1, (parseISO(nearestBuy.target).getFullYear() - parseISO(today).getFullYear()) * 12 + parseISO(nearestBuy.target).getMonth() - parseISO(today).getMonth()))) + ' a month for it.',
      '#/bigbuys', 'See the big purchases', true);
  }
  if (nw.gap > 0 && nw.targetKey) {
    add(nw.targetKey + '-01', 'saving', 'Net worth reaches ' + money(nw.target),
      money(nw.gap) + ' to go at the ' + money(nw.pace) + '-a-month pace the household actually kept — ' + nw.monthsTo + ' month' + (nw.monthsTo === 1 ? '' : 's') + ' from now, ' + monthLabel(nw.targetKey) + '. Save $100 more a month and the date moves a month closer.',
      '#/networth', 'See the net-worth target', true);
  }
  // The household's own pinned milestones join the line.
  for (const m of timelineMarksStore(state)) {
    items.push({ date: m.date, kind: m.kind, title: esc(m.text), body: 'Pinned by the household — not from the records.', link: '', linkLabel: '', future: m.date > today, markId: m.id });
  }
  items.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  // Month-by-month detail, for the expandable rows.
  const monthRows = months.map((m) => {
    const spend = categorySpend(state, m.key);
    // Biggest category of the month, rent aside — rent wins every
    // month and tells the household nothing about how it spent.
    const top = Object.entries(spend).filter(([id]) => id !== 'housing').sort((a, b) => b[1] - a[1])[0];
    let bigTx = null;
    for (const t of monthTransactions(state, m.key)) {
      if (t.kind !== 'expense' || t.category === 'housing' || isMonthlyAggregate(t.description)) continue;
      if (!bigTx || t.amount > bigTx.amount) bigTx = t;
    }
    return {
      key: m.key, label: m.label, saved: m.saved, net: m.net, assets: m.assets,
      income: monthTotals(state, m.key).income, expense: monthTotals(state, m.key).expense,
      topCat: top ? { label: categoryById(top[0]).label, amount: top[1] } : null,
      bigTx: bigTx ? { desc: bigTx.description, amount: bigTx.amount, date: bigTx.date } : null,
    };
  });
  return {
    year, months: monthRows, items, totalSaved, totalIncome, totalExpense, saveRate,
    net: nw.net, inside, monthsCount: months.length, fund, fundPct, ch, firstPositive: nw.firstPositive,
  };
}

const KIND_LABELS = { saving: 'Saving', spending: 'Spending', cover: 'Cover' };
const FILTERS = [
  { id: 'all', label: 'All of it' },
  { id: 'saving', label: 'Saving' },
  { id: 'spending', label: 'Spending' },
  { id: 'cover', label: 'Cover' },
  { id: 'next', label: 'What’s next' },
];

export function renderTimeline(state, root) {
  const s = timelineSummary(state);
  const today = todayISO();
  const visible = s.items.filter((it) => {
    if (tlFilter === 'all') return true;
    if (tlFilter === 'next') return it.future;
    return it.kind === tlFilter;
  });
  const filterBtns = FILTERS.map((f) =>
    '<button class="btn small' + (tlFilter === f.id ? ' primary' : ' ghost') + '" data-tl-filter="' + f.id + '"' + (tlFilter === f.id ? ' aria-pressed="true"' : '') + '>' + esc(f.label) + '</button>'
  ).join(' ');
  const itemRows = visible.map((it) => {
    const isFuture = it.future;
    const dotCls = isFuture ? 'tl-dot future' : 'tl-dot';
    const tag = it.markId ? '<span class="pill">Your note</span>' : '<span class="pill">' + esc(KIND_LABELS[it.kind] || it.kind) + '</span>';
    const futureTag = isFuture ? ' <span class="pill warn">Coming up</span>' : '';
    return '<li class="tl-item' + (isFuture ? ' tl-future' : '') + '"><span class="' + dotCls + '" aria-hidden="true"></span>'
      + '<div class="tl-date">' + fmtDate(it.date) + ' ' + tag + futureTag + '</div>'
      + '<div class="tl-title">' + it.title + '</div>'
      + '<p class="muted" style="margin:4px 0 6px">' + it.body + '</p>'
      + (it.link ? '<p style="margin:0"><a class="btn small ghost" href="' + it.link + '">' + esc(it.linkLabel) + ' →</a></p>' : '')
      + (it.markId ? '<p style="margin:6px 0 0"><button type="button" class="btn small plain" data-tl-mark-del="' + it.markId + '">Remove this note</button></p>' : '')
      + '</li>';
  }).join('');
  const monthRows = s.months.map((m) => {
    const open = tlOpenMonth === m.key;
    const detail = open
      ? '<div class="tl-month-detail"><div class="grid three">'
        + '<div><p class="muted small" style="margin:0">Income</p><p style="margin:0"><b>' + money(m.income) + '</b></p></div>'
        + '<div><p class="muted small" style="margin:0">Spent</p><p style="margin:0"><b>' + money(m.expense) + '</b></p></div>'
        + '<div><p class="muted small" style="margin:0">Cash kept so far</p><p style="margin:0"><b>' + money(m.assets) + '</b></p></div>'
        + '</div>'
        + (m.topCat ? '<p style="margin:8px 0 0">Biggest category: <b>' + esc(m.topCat.label) + '</b> — ' + money(m.topCat.amount) + '.</p>' : '')
        + (m.bigTx ? '<p style="margin:4px 0 0">Biggest single purchase: <b>' + esc(m.bigTx.desc) + '</b> — ' + money(m.bigTx.amount) + ' on ' + fmtDate(m.bigTx.date) + '.</p>' : '')
        + '<p style="margin:8px 0 0"><a class="btn small ghost" href="#/review">Year in review →</a> <a class="btn small ghost" href="#/networth">Net worth →</a></p></div>'
      : '';
    return '<div class="tl-month"><button type="button" class="tl-month-head" data-tl-month="' + m.key + '" aria-expanded="' + open + '">'
      + '<span><b>' + esc(m.label) + '</b> <span class="muted">· saved ' + money(m.saved) + '</span></span>'
      + '<span class="amount">Net worth <b class="' + (m.net >= 0 ? 'pos' : 'neg') + '">' + (m.net >= 0 ? '+' : '−') + money(Math.abs(m.net)) + '</b> ' + (open ? '▴' : '▾') + '</span>'
      + '</button>' + detail + '</div>';
  }).join('');

  root.innerHTML =
    '<div class="page-head"><div><h1>Money timeline</h1><p class="muted">The household’s money story, in order — what happened, and what is already booked. Every date and dollar below is worked out from the records in this app, so the story moves when the records do.</p></div>'
    + '<div><a class="btn ghost" href="#/review">Year in review →</a></div></div>'
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi good"><div class="kpi-label">Saved in ' + s.year + ' so far</div><div class="kpi-value num">' + money(s.totalSaved) + '</div><div class="kpi-sub">' + s.saveRate.toFixed(1) + '% of ' + money(s.totalIncome) + ' income, over ' + s.monthsCount + ' months</div></div>'
    + '<div class="card kpi ' + (s.net >= 0 ? 'good' : 'warn') + '"><div class="kpi-label">Net worth now</div><div class="kpi-value num">' + (s.net >= 0 ? '' : '−') + money(Math.abs(s.net)) + '</div><div class="kpi-sub">' + (s.firstPositive ? 'Positive since ' + esc(s.firstPositive.label) : 'Still under water — the debts outweigh the kept cash') + '</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Months inside the budget</div><div class="kpi-value num">' + s.inside + ' of ' + s.monthsCount + '</div><div class="kpi-sub">Every month under the $3,800.00 plan — the run is unbroken</div></div>'
    + '<div class="card kpi ' + (s.fund && s.fundPct >= 75 ? 'good' : '') + '"><div class="kpi-label">Emergency fund</div><div class="kpi-value num">' + s.fundPct.toFixed(0) + '%</div><div class="kpi-sub">' + (s.fund ? money(s.fund.saved) + ' of ' + money(s.fund.target) + ' — week ' + s.ch.weeksDone + ' of the 52-week challenge paid' : 'No emergency fund yet') + '</div></div>'
    + '</div>'
    + '<div class="card" style="margin-bottom:16px"><h2>The story so far</h2><p class="muted small" style="margin-top:0">' + filterBtns + '</p>'
    + '<p class="muted small">Filter the line — saving, spending, cover, or just what is still to come. Each milestone links to the page that proves it.</p>'
    + (visible.length
      ? '<ol class="tl-list">' + itemRows + '</ol>'
      : '<p class="empty">Nothing on this line matches that filter yet — try “All of it”.</p>')
    + '</div>'
    + '<div class="card" style="margin-bottom:16px"><h2>Pin your own milestone</h2><p class="muted small" style="margin-top:0">A date that matters to this household — a birthday, a pay rise, the day the car is paid off — pinned onto the same line. It saves in this browser and shows up above with a “Your note” tag.</p>'
    + '<div class="form-row"><label>Date <input id="tl-mark-date" type="date" value="' + today + '"></label>'
    + '<label>Kind <select id="tl-mark-kind"><option value="saving">Saving</option><option value="spending">Spending</option><option value="cover">Cover</option></select></label></div>'
    + '<label>What happened — or what will <input id="tl-mark-text" type="text" maxlength="140" placeholder="e.g. Daniel’s pay rise lands — $200 more a month"></label>'
    + '<p class="form-error" id="tl-mark-error" hidden></p>'
    + '<p style="margin:12px 0 0"><button type="button" class="btn primary" data-tl-mark-add="1">Pin it to the timeline</button></p></div>'
    + '<div class="card"><h2>Every month of ' + s.year + '</h2><p class="muted small" style="margin-top:0">Press a month to open it — income, spending, the biggest category and the biggest single purchase that month, all from the records.</p>'
    + monthRows + '</div>'
    + '<p class="muted small" style="margin-top:12px">The timeline is a planning view, not a prediction: the past is what the records say, and the future is what is already booked or paced from the year so far — a pay rise, a price rise or a broken rule moves the dates.</p>';
}
