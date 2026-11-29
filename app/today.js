// Hearth & Home Budget — "Today" card (v42): what today itself
// holds, read live off the records the household already keeps —
// the bills and subscription renewals the Money calendar puts on
// today, the money that actually moved today in Transactions, and
// the next bill or renewal still to come. Nothing is invented:
// a day with nothing due says so plainly, and a day with no
// transactions says the household spent and received nothing yet.
// Lazy-loaded through the Dashboard, so it never touches the
// first load — the Dashboard only carries an empty slot.
import { daysBetween, money, shiftMonth, todayISO } from './data.js';
import { calendarEvents } from './calendar.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

// "Sunday, November 29, 2026" — the full date, weekday included,
// so the card reads as today rather than as a month summary.
function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// A calendar event is a bill or renewal "due today" when it lands
// on today and carries an amount. A bill already marked paid for
// its month is listed as paid, not as due — its money went out
// earlier, so it does not count in what is still to pay today.
function dueToday(state) {
  const today = todayISO();
  const events = calendarEvents(state, today.slice(0, 7))
    .filter((e) => e.date === today && (e.kind === 'bill' || e.kind === 'sub') && e.amount !== null);
  const items = events.map((e) => ({
    label: e.label, amount: Math.abs(e.amount), href: e.href,
    kind: e.kind === 'bill' ? 'Bill' : 'Renewal',
    paid: e.kind === 'bill' && String(e.note || '').indexOf('Paid') === 0,
    note: e.note || '',
  }));
  const unpaid = items.filter((i) => !i.paid);
  return {
    today, items,
    dueTotal: r2(unpaid.reduce((a, i) => a + i.amount, 0)),
    paidTotal: r2(items.filter((i) => i.paid).reduce((a, i) => a + i.amount, 0)),
  };
}

// Money that actually moved today, from Transactions — not from
// the plan. A day with no transactions has $0.00 in and $0.00 out,
// and the card says so instead of guessing.
function todayMoney(state) {
  const today = todayISO();
  let inflow = 0, outflow = 0, count = 0;
  for (const t of (state.transactions || [])) {
    if (t.date !== today) continue;
    count++;
    if (t.kind === 'income') inflow += t.amount; else outflow += t.amount;
  }
  return { today, inflow: r2(inflow), outflow: r2(outflow), count };
}

// The next bill or renewal still to come: the earliest bill or
// subscription event dated after today, scanning this month and
// the months after it — bills recur every month, so the scan
// always lands within the next month, but it keeps looking rather
// than assuming. Paydays, saving runs and meetings are not bills,
// so they never answer this question — the next thing the
// household must pay is what the card names.
function nextDue(state) {
  const today = todayISO();
  let key = today.slice(0, 7);
  for (let i = 0; i < 12; i++) {
    const events = calendarEvents(state, key)
      .filter((e) => e.date > today && (e.kind === 'bill' || e.kind === 'sub') && e.amount !== null)
      .sort((a, b) => a.date.localeCompare(b.date) || Math.abs(b.amount) - Math.abs(a.amount));
    if (events.length) {
      const e = events[0];
      return {
        label: e.label, amount: Math.abs(e.amount), href: e.href,
        kind: e.kind === 'bill' ? 'Bill' : 'Renewal', date: e.date,
        daysAway: daysBetween(today, e.date),
      };
    }
    key = shiftMonth(key, 1);
  }
  return null;
}

export function todaySummary(state) {
  return { due: dueToday(state), moved: todayMoney(state), next: nextDue(state) };
}

export function todayHTML(state) {
  const s = todaySummary(state);
  const dueLines = s.due.items.length
    ? '<ul class="tx-list">' + s.due.items.map((i) => '<li><span class="tx-main"><b>' + esc(i.label) + '</b><span>' + esc(i.kind) + (i.paid ? ' · paid ✓' : ' · due today') + '</span></span><span class="tx-amt out">' + money(i.amount) + '</span><span><a href="' + esc(i.href) + '">' + (i.kind === 'Bill' ? 'Bills →' : 'Subscriptions →') + '</a></span></li>').join('') + '</ul>'
      + (s.due.items.some((i) => i.paid)
        ? '<p class="muted small">Paid items are already settled — they do not count in what is still to pay today.</p>' : '')
    : '<p style="margin:0">Nothing due today — no bill or subscription renewal lands on ' + esc(fmtShort(s.due.today)) + '.</p>';
  const movedLine = s.moved.count > 0
    ? '<p style="margin:0">Money in <b>' + money(s.moved.inflow) + '</b> · money out <b>' + money(s.moved.outflow) + '</b> · ' + s.moved.count + ' transaction' + (s.moved.count === 1 ? '' : 's') + ' recorded today. <a href="#/transactions">See today’s transactions →</a></p>'
    : '<p style="margin:0">Money in <b>$0.00</b> · money out <b>$0.00</b> — nothing recorded in Transactions today yet.</p>';
  const nextLine = s.next
    ? '<p style="margin:0">Next up: <b>' + esc(s.next.label) + '</b> — ' + money(s.next.amount) + ' on <b>' + esc(fmtLong(s.next.date)) + '</b> (' + (s.next.daysAway === 1 ? 'tomorrow' : 'in ' + s.next.daysAway + ' days') + '). <a href="' + esc(s.next.href) + '">' + (s.next.kind === 'Bill' ? 'Bills →' : 'Subscriptions →') + '</a></p>'
    : '<p style="margin:0">No bill or renewal is booked after today — the calendar has nothing coming up.</p>';
  return '<div class="card" id="dash-today" style="margin-top:16px"><h2>Today — ' + esc(fmtLong(s.due.today)) + ' <a href="#/calendar">Full calendar →</a></h2>'
    + '<p class="muted small" style="margin-top:0">Due today comes straight from the Money calendar — a bill on its due day, a renewal on the day of the month its subscription was last used. Money in and out is what Transactions actually recorded today, not the plan.</p>'
    + '<h3 style="margin:12px 0 6px">Due today' + (s.due.items.length ? ' — ' + money(s.due.dueTotal) + ' still to pay' : '') + '</h3>'
    + dueLines
    + '<h3 style="margin:12px 0 6px">Money today</h3>'
    + movedLine
    + '<h3 style="margin:12px 0 6px">Next bill or renewal</h3>'
    + nextLine
    + '</div>';
}
