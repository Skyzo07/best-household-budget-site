// Hearth & Home Budget — meeting history (v53): every money
// meeting the household has actually held, in one place. The
// records only store the choices — the wins, the flags and the
// decisions are recomputed live for each month, from that month's
// own figures, so a history row can never disagree with the
// meeting page it came from. Right now that is exactly one row:
// November 2026, the first meeting in the new format, and the
// card says so plainly instead of dressing it up as a habit.
// Under the history, the decisions that are still open are
// carried over to the next meeting — each one checked live
// against the decision tracker, so a decision only stops being
// carried when the thing it asked for has actually happened.
// Lazy-loaded through the Meeting page, so it never touches the
// first load.
import { categorySpend, daysBetween, meetingStore, money, monthEndISO, monthLabel, networthSummary, subscriptionStore, subVerdict, todayISO } from './data.js';
import { decisionDefs, firstSundayNextMonth } from './meeting.js';
import { trackerSummary } from './decisiontracker.js';
import { weekRanges, weekSummary } from './checkin.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function fmtLong(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// A meeting record counts as held when it holds anything at all:
// a note, a done date, a decision, a receipt, a tracker mark. A
// blank record — one the month switcher created just by visiting
// a month — is not a meeting and never appears in the history.
export function meetingRecorded(m) {
  if (!m || typeof m !== 'object') return false;
  if (String(m.notes || '').trim()) return true;
  if (m.doneOn) return true;
  if (m.decisions && Object.keys(m.decisions).length) return true;
  if (m.receipts && Object.keys(m.receipts).length) return true;
  if (m.tracker && Object.keys(m.tracker).length) return true;
  return false;
}

// One month's meeting, recomputed from that month's own figures.
// The wins are counted the way the meeting page builds them —
// one line each for the budget streak, the challenge, the
// auto-save, the no-spend run and the best month, plus one more
// when the net worth has turned positive — and the flags the way
// the meeting page raises them: groceries nearly out of slack, a
// week over its share, a bill past its due day, a subscription
// the audit says cancel, and the dearest debt. The decisions
// come from the live agenda for that month, and the all-yes
// value is the same two sums the meeting page quotes: the yearly
// saving from the subscription decisions and the interest the
// debt decision saves. state.currentMonth is borrowed for the
// computation and put back exactly as it was.
export function meetingHistoryStats(state, key) {
  const store = meetingStore(state);
  const m = store[key];
  if (!m) return null;
  const prev = state.currentMonth;
  state.currentMonth = key;
  try {
    const defs = decisionDefs(state);
    const subSaving = r2(defs.reduce((a, d) => a + (d.yearlySaving || 0), 0));
    const interestSaving = r2(defs.reduce((a, d) => a + (d.interestSaving || 0), 0));
    const nw = networthSummary(state);
    const wins = 5 + (nw.firstPositive ? 1 : 0);
    let flags = 0;
    const spend = categorySpend(state, key);
    const grocBudget = Number(state.budgets.groceries) || 0;
    if (grocBudget > 0) {
      const slack = r2(grocBudget - r2(spend.groceries || 0));
      if (slack < 20) flags += 1;
    }
    const weekSums = weekRanges(key).map((w) => weekSummary(state, w.key)).filter(Boolean);
    if (weekSums.some((s) => s.flexDiff > 0)) flags += 1;
    const todayDay = Number(todayISO().slice(8, 10));
    const overdue = (state.bills || []).filter((b) => !(b.paidMonths || []).includes(key) && Number(b.day) < todayDay);
    if (overdue.length) flags += 1;
    const ref = monthEndISO(key);
    if (subscriptionStore(state).some((s) => s.status !== 'cancelled' && subVerdict(s, ref).kind === 'cancel')) flags += 1;
    if ((state.debts || []).length) flags += 1;
    const decided = defs.filter((d) => m.decisions[d.id]);
    const yes = defs.filter((d) => m.decisions[d.id] === 'yes').length;
    const no = defs.filter((d) => m.decisions[d.id] === 'no').length;
    const later = defs.filter((d) => m.decisions[d.id] === 'later').length;
    const tr = trackerSummary(state, defs, m);
    const nextDate = m.nextDate || firstSundayNextMonth(key);
    return {
      key,
      label: monthLabel(key),
      wins,
      flags,
      decisions: defs.length,
      decided: decided.length,
      yes,
      no,
      later,
      subSaving,
      interestSaving,
      doneOn: m.doneOn || '',
      notes: m.notes || '',
      nextDate,
      daysToNext: daysBetween(todayISO(), nextDate),
      trackerDone: tr.doneCount,
      trackerTotal: tr.total,
      carried: tr.total - tr.doneCount,
      trackerRows: tr.rows,
    };
  } finally {
    state.currentMonth = prev;
  }
}

// Every recorded meeting, oldest first, plus the next meeting
// the latest one points at. The next meeting is the latest
// record's own date — the one the household can change on the
// meeting page — falling back to the first Sunday of next month.
export function meetingHistoryData(state) {
  const keys = Object.keys(meetingStore(state)).sort();
  const entries = [];
  for (const key of keys) {
    const m = meetingStore(state)[key];
    if (!meetingRecorded(m)) continue;
    const st = meetingHistoryStats(state, key);
    if (st) entries.push(st);
  }
  const latest = entries.length ? entries[entries.length - 1] : null;
  return { entries, latest, count: entries.length };
}

export function meetingHistoryHTML(state) {
  const data = meetingHistoryData(state);
  const today = todayISO();
  if (!data.entries.length) {
    return '<div class="card" id="meeting-history-card" style="margin-top:16px"><h2>Meeting history</h2>'
      + '<p class="muted">No money meeting has been recorded yet — the first one is the first Sunday of next month. When the household sits down, the meeting lands here with its wins, its flags and its decisions.</p></div>';
  }
  const latest = data.latest;
  const days = latest.daysToNext;
  const nextLine = days === 0
    ? 'Next meeting ' + fmtLong(latest.nextDate) + ' — today'
    : days === 1
      ? 'Next meeting ' + fmtLong(latest.nextDate) + ' — tomorrow'
      : days > 1
        ? 'Next meeting ' + fmtLong(latest.nextDate) + ' — in ' + days + ' days'
        : 'Next meeting was ' + fmtLong(latest.nextDate) + ' — ' + Math.abs(days) + ' days ago, set a new date on the meeting page';
  const countLine = data.count === 1
    ? 'Only one meeting is recorded so far — the household has met once, in the new format, and the habit is one month old.'
    : data.count + ' meetings are recorded so far — oldest first, newest last.';
  const rows = data.entries.map((e) => {
    const allYes = e.subSaving > 0 || e.interestSaving > 0
      ? money(e.subSaving) + ' a year' + (e.interestSaving > 0 ? ' + ' + money(e.interestSaving) + ' less interest' : '')
      : '—';
    return '<tr><td><b>' + esc(e.label) + '</b></td>'
      + '<td class="amount">' + e.wins + '</td>'
      + '<td class="amount">' + e.flags + '</td>'
      + '<td class="amount">' + e.decisions + '</td>'
      + '<td class="amount">' + e.decided + ' (' + e.yes + ' yes · ' + e.no + ' no · ' + e.later + ' later)</td>'
      + '<td class="amount"><b>' + esc(allYes) + '</b></td>'
      + '<td>' + (e.doneOn ? 'Done ' + fmtLong(e.doneOn) : 'Not marked done yet') + '</td></tr>';
  }).join('');
  // ---- Decisions carried over ----
  // A decision is carried when the tracker cannot yet call it
  // Done — the subscription is still active, the extra payment
  // is still where it was, the week is still unpaid. A decision
  // the state cannot speak for (the washing-machine move has
  // only its receipt, the groceries commitment runs to December)
  // says so in its own note instead of being guessed.
  const pill = (st) => st === 'done' ? '<span class="pill">Done ✓</span>' : st === 'progress' ? '<span class="pill warn">In progress</span>' : '<span class="pill over">Not started</span>';
  const carryRows = latest.trackerRows.map(({ def: d, st }) => {
    const carried = st.status !== 'done';
    return '<div class="mt-row" id="history-' + esc(d.id) + '"><span class="mt-ico ' + (st.status === 'done' ? 'good' : st.status === 'progress' ? 'flag' : '') + '">' + (st.status === 'done' ? '✓' : st.status === 'progress' ? '…' : '○') + '</span>'
      + '<div class="mt-body"><b>' + esc(d.title) + ' ' + pill(st.status) + '</b>'
      + '<span>' + esc(st.note) + '</span>'
      + '<span class="muted small">' + (carried ? 'Carried over to the ' + fmtLong(latest.nextDate) + ' meeting — it comes back with fresh figures.' : 'Settled — it does not carry over.') + ' <button type="button" class="btn small ghost" data-mt-tracker="' + esc(d.id) + '">See it on the decision tracker ↑</button></span></div></div>';
  }).join('');
  const carryLine = latest.carried === latest.trackerTotal
    ? 'Nothing is settled yet — all ' + latest.trackerTotal + ' of ' + latest.label + '’s decisions are still open, so all ' + latest.trackerTotal + ' carry over to the ' + fmtLong(latest.nextDate) + ' meeting.'
    : latest.carried === 0
      ? 'Every decision from ' + latest.label + ' is done — nothing carries over to the ' + fmtLong(latest.nextDate) + ' meeting.'
      : latest.trackerDone + ' of ' + latest.trackerTotal + ' decisions from ' + latest.label + ' are done, and ' + latest.carried + ' carry over to the ' + fmtLong(latest.nextDate) + ' meeting.';
  return '<div class="card" id="meeting-history-card" style="margin-top:16px"><h2>Meeting history — every meeting so far</h2>'
    + '<p class="muted small" style="margin-top:0">' + esc(countLine) + ' The figures in each row are that month’s own numbers, recomputed from its records — the same wins, flags and decisions the meeting page shows for the month, so the history and the page can never disagree. ' + esc(nextLine) + '.</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Meeting</th><th class="amount">Wins</th><th class="amount">Flags</th><th class="amount">Decisions</th><th class="amount">Decided</th><th class="amount">All-yes value</th><th>Held</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<p class="muted small">All-yes value is what the month’s decisions are worth if every one of them goes yes — the yearly saving from the subscription decisions, plus the interest the debt decision saves.' + (latest.decided === 0 ? ' The ' + esc(latest.label) + ' meeting is still open: nothing is decided yet, so its all-yes value is the full ' + money(latest.subSaving) + ' a year' + (latest.interestSaving > 0 ? ' and ' + money(latest.interestSaving) + ' less interest' : '') + '.' : '') + '</p>'
    + '<h3 style="margin-top:16px">Decisions carried over to the next meeting</h3>'
    + '<p class="muted small" style="margin-top:0">' + esc(carryLine) + ' Each row is checked live against the decision tracker above — a cancel only stops carrying when the subscription shows cancelled, a paid week only when the challenge shows it paid.</p>'
    + '<div>' + carryRows + '</div>'
    + '<p class="muted small">The tracker itself lives at the top of this page, under “Decisions tracker — following up”. A yes already happened stays happened: changing it to no or later records the change, but does not undo what moved.</p></div>';
}
