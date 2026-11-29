// Hearth & Home Budget — cover renewal countdown (v55): every
// policy counted down to its renewal, on its own row — the days
// left, the renewal date, what it costs now, what it cost last
// year and how much it rose, and the ask on the Negotiate page
// (last year's price back) with what that saves a year, plus a
// button that opens that policy's own call script. Nothing here
// is typed in: the day counts are counted live from today, the
// prices are the policies' own premiums — so a negotiate win
// logged on the Negotiate page shows up here at once, because
// logging a win writes the new price into the policy itself — and
// the 90-day line is the subscription renewal calendar's own
// count, quoted honestly: the two insurance renewals are not in
// that count (they are monthly bills, not subscriptions), but
// both fall inside the same 90 days. Lazy-loaded through
// cover.js, so it never touches the first load.
import { money, money0, negotiateStore, todayISO } from './data.js';
import { renewalCalendar } from './renewalcalendar.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;
const DAY = 24 * 60 * 60 * 1000;

function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function fmtDate(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

// Whole days from today until a date: 0 means today, negative
// means past. The same count cover.js uses, so the two cards can
// never disagree about a renewal.
export function countdownDaysUntil(iso) {
  const today = parseISO(todayISO());
  return Math.round((parseISO(iso) - today) / DAY);
}

// One policy's countdown, from its own record: the days left, the
// rise on last year, the negotiate ask (last year's price back),
// what the ask saves, and any win already logged on its bill —
// the wins come from the negotiate log, newest first, so a win
// logged yesterday shows the new price and the saving already
// banked, and the ask drops to nothing left to win.
export function coverCountdownData(state, plan, bothGaps) {
  const policies = (state.cover || []).slice();
  const wins = negotiateStore(state).wins || [];
  const rows = policies.map((p) => {
    const days = countdownDaysUntil(p.renewal);
    const premium = Number(p.premium) || 0;
    const lastYear = Number(p.lastYearPremium) || 0;
    const rise = lastYear > 0 ? r2(((premium - lastYear) / lastYear) * 1000) / 10 : 0;
    const saveMo = r2(premium - lastYear);
    const saveYr = r2(saveMo * 12);
    const policyWins = wins.filter((w) => w.billId === p.billId)
      .slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return {
      id: p.id,
      name: p.name,
      kind: p.kind,
      billId: p.billId || '',
      coverLabel: p.coverLabel || '',
      days,
      renewal: p.renewal,
      renewalLabel: fmtDate(p.renewal),
      premium,
      lastYear,
      rise,
      annual: r2(premium * 12),
      ask: lastYear,
      saveMo,
      saveYr,
      wins: policyWins,
      latestWin: policyWins.length ? policyWins[policyWins.length - 1] : null,
    };
  }).sort((a, b) => a.days - b.days);
  const cal90 = renewalCalendar(state, 90);
  const totalAnnual = r2(rows.reduce((a, r) => a + r.annual, 0));
  const totalAskYr = r2(rows.reduce((a, r) => a + Math.max(0, r.saveYr), 0));
  return {
    rows,
    soonest: rows.length ? rows[0] : null,
    totalAnnual,
    totalAskYr,
    cal90Due: cal90.dueCount,
    cal90Total: cal90.totalDue,
    plannedAnnual: plan ? plan.plannedTotalAnnual : null,
    plannedCover: plan ? plan.plannedCover : null,
    totalCover: plan ? plan.totalCover : null,
    anyPlanned: plan && plan.plan ? !!(plan.plan.life || plan.plan.income) : false,
    bothAnnual: bothGaps ? bothGaps.annual : null,
    bothCover: bothGaps ? bothGaps.cover : null,
  };
}

// The countdown card: the soonest renewal up top, then one row
// per policy — the days in big type, the date, the price now
// against last year, the ask and the saving, and the button that
// opens that policy's script on the Negotiate page. A policy with
// a logged win says so on its own row, with the new price it is
// already paying; a policy with nothing left to ask says that
// instead of showing a saving of $0.00. The 90-day line quotes
// the renewal calendar's own count and says plainly that the
// insurance renewals are not part of it.
export function coverCountdownHTML(state, plan, bothGaps) {
  const d = coverCountdownData(state, plan, bothGaps);
  if (!d.rows.length) return '';
  const soon = d.soonest;
  const rowsHtml = d.rows.map((r) => {
    const flag = r.days < 0
      ? '<span class="pill over">Renewal overdue by ' + Math.abs(r.days) + ' day' + (Math.abs(r.days) === 1 ? '' : 's') + '</span>'
      : r.days === 0 ? '<span class="pill over">Renews today</span>'
      : r.days <= 30 ? '<span class="pill over">Renews in ' + r.days + ' day' + (r.days === 1 ? '' : 's') + '</span>'
      : r.days <= 60 ? '<span class="pill warn">Renews in ' + r.days + ' days</span>'
      : '<span class="pill">Renews in ' + r.days + ' days</span>';
    const winLine = r.latestWin
      ? '<p style="margin:8px 0 0"><b>Already won:</b> ' + money(r.latestWin.oldAmount) + ' → ' + money(r.latestWin.newAmount) + ' a month, logged ' + fmtDate(r.latestWin.date) + ' — the household is already paying ' + money(r.premium) + ' a month, and the rise on last year is ' + (r.rise >= 0 ? 'up ' : 'down ') + Math.abs(r.rise).toFixed(1) + '%.</p>'
      : '';
    const askLine = r.saveYr > 0
      ? '<p style="margin:8px 0 0">The ask on the Negotiate page is last year’s price back — <b>' + money(r.ask) + ' a month</b> — which saves <b>' + money(r.saveMo) + ' a month, ' + money(r.saveYr) + ' a year</b> if it lands. The premium rose ' + Math.abs(r.rise).toFixed(1) + '% on last year (' + money(Math.abs(r.premium - r.lastYear)) + ' a month) and nothing about the ' + (r.kind === 'car' ? 'car or the drivers' : 'house') + ' has changed — that rise is the argument.</p>'
      : '<p style="margin:8px 0 0">Nothing left to ask on this one — the price is already at (or under) last year’s ' + money(r.lastYear) + ' a month, so the Negotiate page has no saving to chase on it.</p>';
    return '<div class="card"><div class="bar-top"><span><b>' + esc(r.name) + '</b> <span class="muted">· ' + esc(r.coverLabel) + '</span></span>' + flag + '</div>'
      + '<p style="margin:8px 0 0"><span style="font-size:1.6rem"><b>' + r.days + ' days</b></span> <span class="muted">until renewal — <b>' + esc(r.renewalLabel) + '</b></span></p>'
      + '<p style="margin:8px 0 0">Now <b>' + money(r.premium) + ' a month</b> · ' + money(r.annual) + ' a year · last year ' + money(r.lastYear) + ' a month (' + (r.rise >= 0 ? 'up ' : 'down ') + Math.abs(r.rise).toFixed(1) + '%, ' + money(Math.abs(r.premium - r.lastYear) * 12) + ' a year).</p>'
      + winLine + askLine
      + '<p class="chip-row" style="margin:12px 0 0">' + (r.billId
        ? '<button type="button" class="btn primary" data-cover-negotiate="' + esc(r.billId) + '">Open the call script on Negotiate bills →</button>'
        : '<a class="btn primary" href="#/negotiate">Open the call script on Negotiate bills →</a>')
      + ' <button type="button" class="btn ghost" data-cover-renew="' + esc(r.id) + '">Renewed — move to next year</button></p></div>';
  }).join('');
  return '<div class="card" id="cover-countdown-card" style="margin-top:16px"><h2>Renewal countdown — every policy, counted from today</h2>'
    + '<p class="muted" style="margin-top:0">The soonest renewal is the <b>' + esc(soon.name) + ' in ' + soon.days + ' day' + (soon.days === 1 ? '' : 's') + ' (' + esc(soon.renewalLabel) + ')</b> — call before then, while there is still time to switch. The two policies cost <b>' + money(d.totalAnnual) + ' a year</b> between them' + (d.totalAskYr > 0 ? ', and getting both back to last year’s prices saves <b>' + money(d.totalAskYr) + ' a year</b>' : '') + '. The day counts are counted live from today, so they move every morning; the prices are the policies’ own premiums, so a negotiate win logged on the Negotiate page shows the new price here at once.</p>'
    + '<div class="grid two-even">' + rowsHtml + '</div>'
    + '<p class="muted small" style="margin:12px 0 0">' + (() => {
      const inWindow = d.rows.filter((r) => r.days >= 0 && r.days <= 90);
      const windowNote = inWindow.length === d.rows.length && d.rows.length > 0
        ? 'but ' + (inWindow.length === 1 ? 'it falls' : 'both fall') + ' inside the same 90 days (' + inWindow.map((r) => esc(r.name) + ' ' + esc(r.renewalLabel)).join(', ') + '), so the household’s renewing bills in the window are those ' + d.cal90Due + ' plus ' + (inWindow.length === 1 ? 'this one' : 'these ' + inWindow.length)
        : inWindow.length > 0
          ? '— ' + inWindow.map((r) => esc(r.name) + ' ' + esc(r.renewalLabel)).join(', ') + ' fall' + (inWindow.length === 1 ? 's' : '') + ' inside that same 90 days, the rest fall' + (d.rows.length - inWindow.length === 1 ? 's' : '') + ' outside it'
          : '— none of the insurance renewals falls inside that 90 days';
      const plannedNote = d.anyPlanned && d.plannedAnnual !== null && d.plannedCover !== null
        ? '; with the plan so far, ' + money(d.plannedAnnual) + ' a year for ' + money0(d.plannedCover) + ' of cover'
        : d.bothAnnual !== null && d.bothCover !== null
          ? '; nothing is on the plan yet — adding both gaps would take it to ' + money(d.bothAnnual) + ' a year for ' + money0(d.bothCover) + ' of cover'
          : '';
      return 'The renewal calendar on Subscriptions counts <b>' + d.cal90Due + ' renewals totalling ' + money(d.cal90Total) + ' in the next 90 days</b> — the insurance renewals are not in that count, because they are monthly bills rather than subscriptions, ' + windowNote + '. Cover in force is ' + (d.totalCover !== null ? money0(d.totalCover) : '—') + ' at ' + money(d.totalAnnual) + ' a year' + plannedNote + '. Renewing a policy here moves its countdown a year on and starts its checklist fresh — the same button is on each policy card below.';
    })() + '</p></div>';
}
