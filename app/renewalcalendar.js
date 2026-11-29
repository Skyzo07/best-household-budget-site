// Hearth & Home Budget — subscription renewal calendar (v37): the
// next 90 days of subscription charges, worked out live from each
// subscription's own billing day and cycle — never a fixed list.
// Every renewal shows its date, its subscription, its charge and a
// running total of what is coming due. Renewals are grouped by week
// (Monday to Sunday), each row jumps to that subscription's audit row
// above, and Pause takes a subscription out of the coming-due total
// until Restore brings it back. Cancelled subscriptions do not renew
// at all, and a downgraded one charges half — the same charge the
// audit's own totals use, so the two pages can never disagree.
// Loaded on demand, so it stays out of the first load.
import { money, renewalsInWindow, subscriptionStore, todayISO, addDaysISO, daysBetween, nextRenewalISO } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;'); 
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// The Monday of the week an ISO date falls in.
function weekMonday(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // Monday = 0
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt.toISOString().slice(0, 10);
}

// The last subscription paused from the calendar, so the card can
// offer Undo for exactly that pause — the same pattern as the
// catch-up Undo on the Savings page.
let lastPausedId = '';
export function lastPausedSub() { return lastPausedId; }

export function pauseSub(state, id) {
  const s = (state.subscriptions || []).find((x) => x.id === id);
  if (!s || s.status === 'cancelled' || s.paused) return false;
  s.paused = true;
  lastPausedId = id;
  state.sample = false;
  return true;
}

export function restorePausedSub(state, id) {
  const s = (state.subscriptions || []).find((x) => x.id === id);
  if (!s || !s.paused) return false;
  s.paused = false;
  if (lastPausedId === id) lastPausedId = '';
  state.sample = false;
  return true;
}

export function undoPause(state) {
  if (!lastPausedId) return '';
  const id = lastPausedId;
  if (restorePausedSub(state, id)) return id;
  lastPausedId = '';
  return '';
}

// The calendar's own numbers, recomputed from the live state so the
// verify script can check them against the subscription records
// without rendering anything.
export function renewalCalendar(state, days) {
  const windowDays = days || 90;
  const from = todayISO();
  const end = addDaysISO(from, windowDays);
  const all = renewalsInWindow(state, windowDays);
  const due = all.filter((r) => !r.paused);
  const pausedRows = all.filter((r) => r.paused);
  const round = (n) => Math.round(n * 100) / 100;
  const totalDue = round(due.reduce((a, r) => a + r.amount, 0));
  const totalPaused = round(pausedRows.reduce((a, r) => a + r.amount, 0));
  const week = renewalsInWindow(state, 7).filter((r) => !r.paused);
  const weekTotal = round(week.reduce((a, r) => a + r.amount, 0));
  return {
    from, end, windowDays,
    renewals: all, dueCount: due.length, totalDue,
    pausedCount: pausedRows.length, totalPaused,
    weekCount: week.length, weekTotal, week,
    activeCount: subscriptionStore(state).filter((s) => s.status !== 'cancelled').length,
  };
}

export function renewalCalendarHTML(state) {
  const cal = renewalCalendar(state, 90);
  const subs = subscriptionStore(state);
  const active = subs.filter((s) => s.status !== 'cancelled');
  if (!active.length) {
    return '<h2>Renewal calendar — the next 90 days</h2>'
      + '<p class="empty">No active subscriptions — nothing renews. Add one above, or reset the sample list.</p>';
  }
  // Group the due + paused renewals by their Monday, in date order,
  // carrying the running total of what is still coming due.
  const groups = [];
  const byMonday = {};
  for (const r of cal.renewals) {
    const mon = weekMonday(r.date);
    if (!byMonday[mon]) { byMonday[mon] = []; groups.push(mon); }
    byMonday[mon].push(r);
  }
  let running = 0;
  const groupHTML = groups.map((mon) => {
    const rows = byMonday[mon].map((r) => {
      const s = r.sub;
      const charge = money(r.amount);
      const billed = s.billed === 'yearly' ? 'yearly charge' : 'monthly charge';
      if (r.paused) {
        return '<tr class="renew-paused"><td>' + fmtDate(r.date) + '</td>'
          + '<td><b>' + esc(s.name) + '</b><span class="muted small" style="display:block">' + billed + ' · paused</span></td>'
          + '<td class="amount">' + charge + '</td><td class="amount muted">not counted</td>'
          + '<td><button type="button" class="btn small ghost" data-renew-restore="' + s.id + '">Restore</button></td></tr>';
      }
      running = Math.round((running + r.amount) * 100) / 100;
      const daysAway = daysBetween(todayISO(), r.date);
      const when = daysAway === 0 ? 'today' : daysAway === 1 ? 'tomorrow' : 'in ' + daysAway + ' days';
      return '<tr><td>' + fmtDate(r.date) + '<span class="muted small" style="display:block">' + when + '</span></td>'
        + '<td><button type="button" class="linklike" data-renew-goto="' + s.id + '" title="Jump to this subscription in the audit above">' + esc(s.name) + '</button>'
        + '<span class="muted small" style="display:block">' + billed + (s.downgraded ? ' · on the cheaper tier' : '') + '</span></td>'
        + '<td class="amount">' + charge + '</td><td class="amount"><b>' + money(running) + '</b></td>'
        + '<td><button type="button" class="btn small ghost" data-renew-pause="' + s.id + '">Pause</button></td></tr>';
    }).join('');
    const sunday = addDaysISO(mon, 6);
    return '<h3 class="renew-week-head">Week of ' + fmtShort(mon) + ' – ' + fmtShort(sunday) + '</h3>'
      + '<div class="table-scroll"><table><thead><tr><th>Renews</th><th>Subscription</th><th class="amount">Charge</th><th class="amount">Running total due</th><th>Pause it</th></tr></thead><tbody>'
      + rows + '</tbody></table></div>';
  }).join('');

  const weekLine = cal.week.length
    ? cal.week.map((r) => esc(r.sub.name) + ' ' + money(r.amount) + ' on ' + fmtShort(r.date)).join(' · ')
    : 'Nothing renews in the next 7 days.';
  const pausedNote = cal.pausedCount
    ? '<p class="muted small">Paused: ' + cal.pausedCount + ' renewal' + (cal.pausedCount === 1 ? '' : 's') + ' worth ' + money(cal.totalPaused) + ' left out of the total — Restore on any paused row brings it straight back.</p>'
    : '';
  const undoBtn = lastPausedId
    ? ' <button type="button" class="btn small ghost" data-renew-undo="1">Undo pause</button>'
    : '';
  return '<h2>Renewal calendar — the next 90 days</h2>'
    + '<p class="muted small" style="margin-top:0">Every charge landing between ' + fmtShort(cal.from) + ' and ' + fmtShort(cal.end) + ', worked out from each subscription’s own billing day — the day its charge lands on the statement — and its billing cycle. A monthly subscription renews three times in the window; Prime, billed yearly, renews once, on ' + fmtShort(nextPrimeDate(subs)) + '. Pause takes a subscription out of the coming-due total without cancelling it — a paused renewal stays listed, greyed out, until it is restored. Press a subscription’s name to jump to its audit row above.</p>'
    + '<div class="grid kpis" style="margin-top:12px">'
    + '<div class="card kpi"><div class="kpi-label">Coming due in 90 days</div><div class="kpi-value num">' + money(cal.totalDue) + '</div><div class="kpi-sub">' + cal.dueCount + ' renewals · ' + cal.activeCount + ' active subscriptions</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Renewing this week</div><div class="kpi-value num">' + money(cal.weekTotal) + '</div><div class="kpi-sub">' + weekLine + '</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Paused — not counted</div><div class="kpi-value num">' + money(cal.totalPaused) + '</div><div class="kpi-sub">' + (cal.pausedCount ? cal.pausedCount + ' renewal' + (cal.pausedCount === 1 ? '' : 's') + ' paused' + undoBtn : 'Nothing paused — every renewal counts toward the total') + '</div></div>'
    + '</div>'
    + pausedNote
    + groupHTML
    + '<p class="muted small">The running total is what is still coming due after each renewal — paused renewals never add to it. Cancelling a subscription in the audit above removes its renewals from this calendar at once; downgrading one halves its charge here too.</p>';
}

function nextPrimeDate(subs) {
  const prime = subs.find((s) => s.billed === 'yearly' && s.status !== 'cancelled');
  if (!prime) return '';
  return nextRenewalISO(prime, todayISO());
}
