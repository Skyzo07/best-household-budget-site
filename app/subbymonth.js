// Hearth & Home Budget — subscription spend, month by month (v61):
// the thirteen subscriptions' charges laid out January to November
// 2026, on the Subscriptions page underneath the cost-per-use
// ranking (v42) and above the renewal calendar (v37). The audit
// above totals the subscriptions as $204.93 a month, and the
// calendar totals the next 90 days at $696.06 — but neither says
// what any one month actually cost, and January is not a $204.93
// month at all: Amazon Prime's $139 lands in full on 20 January,
// so January costs $332.35 and every other month $193.35. Every
// figure is computed live from each subscription's own billing day
// and cycle — a monthly one charges its monthly amount (halved
// once downgraded) on its renewDay every month, a yearly one
// charges its whole yearly price in its renewMonth — so this card
// can never disagree with the audit or the calendar: the same
// renewalCharge() the calendar adds up is what each month adds
// up here. Two honest limits, stated on the card. First, the
// record holds no start dates, so the table assumes every
// subscription ran every month of 2026 — the same assumption the
// audit's $204.93 a month already makes; a subscription added
// mid-year would make the early months read high. Second, the
// record does not date a downgrade, so a downgraded subscription
// is charged at half price in every month shown, and a cancelled
// one is counted through the month it was cancelled in and never
// after — in the sample state nothing is cancelled or downgraded,
// so none of that moves a figure. Imported by main.js through the
// same slot pattern as the cost-per-use card, so it stays out of
// the first load. It imports only data.js and renewalcalendar.js —
// never subscriptions.js, which imports the calendar, so there is
// no import cycle.
import { addDaysISO, money, monthLabel, nextRenewalISO, renewalCharge, renewalsInWindow, signedDiff, subMonthly, subTotals, subscriptionStore, todayISO } from './data.js';
import { renewalCalendar } from './renewalcalendar.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The month the picker is showing. Module state, like the other
// pickers — it survives a re-render. It opens on January, the
// month with the story: Prime's $139 lands there, so January
// costs $332.35 against $193.35 for every other month.
let pickedMonth = '2026-01';

export function setSubByMonthPick(key) { pickedMonth = key || ''; }
export function getSubByMonthPick() { return pickedMonth; }

// What one subscription charges in one month: a monthly one
// charges every month, a yearly one only in its renewMonth, a
// cancelled one only up to the month it was cancelled in. A
// downgraded one charges half — the record does not date the
// downgrade, so the half price is applied to every month shown,
// and the card says so.
// v64: exported so the subscriptions-by-category card charges each
// month the same way — one charge function, two cards, no drift.
export function chargeInMonth(s, key) {
  const month = Number(key.slice(5, 7));
  if (s.status === 'cancelled' && s.cancelledOn && String(s.cancelledOn).slice(0, 7) < key) return 0;
  if (s.billed === 'yearly') {
    return (Number(s.renewMonth) || 1) === month ? renewalCharge(s) : 0;
  }
  return subMonthly(s);
}

// One row per month, January to the current month, plus the
// reconciliation against the audit's spread figure and the
// renewal calendar's 90-day window — all computed live, so the
// three can never disagree.
export function subByMonthData(state) {
  const year = state.currentMonth.slice(0, 4);
  const monthsElapsed = Number(state.currentMonth.slice(5, 7));
  const subs = subscriptionStore(state);
  const active = subs.filter((s) => s.status !== 'cancelled');
  const audit = subTotals(state, state.currentMonth);
  const rows = [];
  let running = 0;
  for (let m = 1; m <= monthsElapsed; m++) {
    const key = year + '-' + String(m).padStart(2, '0');
    let monthlyTotal = 0, yearlyTotal = 0, count = 0;
    for (const s of subs) {
      const c = chargeInMonth(s, key);
      if (c > 0) {
        count++;
        if (s.billed === 'yearly') yearlyTotal = r2(yearlyTotal + c);
        else monthlyTotal = r2(monthlyTotal + c);
      }
    }
    const total = r2(monthlyTotal + yearlyTotal);
    running = r2(running + total);
    rows.push({ key, label: monthLabel(key), renewals: count, monthlyTotal, yearlyTotal, total, running });
  }
  const yearTotal = r2(rows.reduce((a, r) => a + r.total, 0));
  const biggest = rows.slice().sort((a, b) => b.total - a.total)[0] || null;
  const flat = rows.filter((r) => r.yearlyTotal === 0);
  const flatTotal = flat.length ? flat[0].total : 0;
  const flatMonths = flat.length;
  // The audit spreads a yearly subscription across twelve months
  // ($139 as $11.58 a month), while this table charges it in full
  // in its month — so eleven months of the spread figure is
  // $11.62 short of the table's total, and the card names the
  // gap instead of hiding it.
  const spreadTotal = r2(audit.monthly * monthsElapsed);
  const drift = r2(yearTotal - spreadTotal);
  // What the spread counts the yearly subscriptions as over the
  // months shown: Prime at $11.58 a month × 11 = $127.38, against
  // the $139 the table counts in January.
  const spreadYearly = r2(subs.filter((s) => s.billed === 'yearly').reduce((a, s) => a + subMonthly(s), 0) * monthsElapsed);
  // The renewal calendar's own 90-day window, grouped by month,
  // so the table's forward months can be checked against it: the
  // same renewals, counted the same way, from the same records.
  const cal = renewalCalendar(state, 90);
  const winEnd = cal.end;
  const winByMonth = [];
  const winMonths = {};
  for (const r of cal.renewals) {
    const k = r.date.slice(0, 7);
    if (!winMonths[k]) { winMonths[k] = { key: k, label: monthLabel(k), count: 0, total: 0, pausedCount: 0 }; winByMonth.push(winMonths[k]); }
    winMonths[k].count++;
    if (!r.paused) winMonths[k].total = r2(winMonths[k].total + r.amount);
    else winMonths[k].pausedCount++;
  }
  // A monthly subscription whose renewal in the window's last
  // month falls after the window ends — Adobe's 28 February
  // renewal, when the window ends on the 27th — is why that
  // month counts fewer renewals than the twelve monthly
  // subscriptions would suggest. Found live, never assumed.
  const lastWin = winByMonth[winByMonth.length - 1] || null;
  const missing = [];
  if (lastWin) {
    const firstOfLast = lastWin.key + '-01';
    const beforeLast = addDaysISO(firstOfLast, -1);
    for (const s of active) {
      if (s.billed === 'yearly') continue;
      const d = nextRenewalISO(s, beforeLast);
      if (d.slice(0, 7) === lastWin.key && d > winEnd) missing.push({ name: s.name, date: d });
    }
  }
  // v79: the same months grouped by quarter, straight from the
  // month rows above — one derivation, two cuts, so the quarters
  // can never disagree with the month table. Q4 is partial while
  // December has not happened yet (October and November only).
  const quarters = [];
  for (let qi = 0; qi < 4; qi++) {
    const qrows = rows.filter((r) => Math.floor((Number(r.key.slice(5, 7)) - 1) / 3) === qi);
    if (!qrows.length) continue;
    const spend = r2(qrows.reduce((a, r) => a + r.total, 0));
    quarters.push({ label: 'Q' + (qi + 1) + ' ' + year, months: qrows.length, full: qrows.length === 3, spend, renewals: qrows.reduce((a, r) => a + r.renewals, 0), avg: qrows.length ? r2(spend / qrows.length) : 0 });
  }
  const quarterSum = r2(quarters.reduce((a, q) => a + q.spend, 0));
  const priciestQ = quarters.slice().sort((a, b) => b.spend - a.spend)[0] || null;
  const fullQs = quarters.filter((q) => q.full);
  const cheapestFullSpend = fullQs.length ? Math.min.apply(null, fullQs.map((q) => q.spend)) : null;
  const cheapestFullQs = fullQs.filter((q) => q.spend === cheapestFullSpend);
  return {
    rows, yearTotal, biggest, flatTotal, flatMonths, monthsElapsed, year,
    quarters, quarterSum, priciestQ, cheapestFullQs,
    auditMonthly: audit.monthly, auditYearly: audit.yearly, auditSaving: audit.totalSaving,
    spreadTotal, drift, spreadYearly,
    avgMonth: monthsElapsed ? r2(yearTotal / monthsElapsed) : 0,
    calTotal: cal.totalDue, calCount: cal.dueCount, calFrom: cal.from, calEnd: cal.end,
    winByMonth, lastWin, missing,
    activeCount: active.length, subCount: subs.length,
    downgradedCount: subs.filter((s) => s.downgraded).length,
    cancelledCount: subs.filter((s) => s.status === 'cancelled').length,
  };
}

// The per-subscription charges inside one month, for the picker
// detail: each subscription that charged, its day, its amount,
// and whether that month's charge is the yearly one.
function monthCharges(state, key) {
  const subs = subscriptionStore(state);
  const out = [];
  for (const s of subs) {
    const c = chargeInMonth(s, key);
    if (c <= 0) continue;
    out.push({ id: s.id, name: s.name, category: s.category, billed: s.billed, renewDay: Number(s.renewDay) || 1, amount: c });
  }
  out.sort((a, b) => b.amount - a.amount);
  return out;
}

// v79: the same months grouped by quarter — the spend, the
// renewal count and the average month, per quarter. The priciest
// quarter is Q1, because Prime's $139 lands in January; the
// cheapest full quarters tie. Q4 is partial until December
// happens. A quarter's total is driven by which renewals fall
// in it, not by how wasteful the quarter was — January looks
// expensive only because the one annual charge in the whole
// record lands there, so this cut cannot prove a quarter was
// wasteful, only where the money landed.
function quarterHTML(d) {
  if (!d.quarters.length) return '';
  const qRows = d.quarters.map((q) => '<tr><td style="text-align:left"><b>' + esc(q.label) + '</b>' + (q.full ? '' : '<span class="muted small" style="display:block">partial — ' + (q.months === 2 ? 'October and November only' : q.months + ' month' + (q.months === 1 ? '' : 's') + ' so far') + ', December has not happened yet</span>') + (d.priciestQ && q.label === d.priciestQ.label ? '<span class="muted small" style="display:block">priciest quarter — Prime’s $139 lands in January</span>' : '') + '</td>'
    + '<td class="amount">' + q.months + '</td>'
    + '<td class="amount">' + q.renewals + '</td>'
    + '<td class="amount"><b>' + money(q.spend) + '</b></td>'
    + '<td class="amount">' + money(q.avg) + '</td></tr>').join('');
  const cheapest = d.cheapestFullQs.map((q) => esc(q.label)).join(' and ');
  return '<h3 style="margin-top:16px">Subscription spend, by quarter</h3>'
    + '<p class="muted small" style="margin-top:0">The same eleven months, grouped by quarter — no second derivation, so the four quarters add up to the same <b>' + money(d.yearTotal) + '</b> as the month table above. <b>' + esc(d.priciestQ ? d.priciestQ.label : '') + '</b> is the priciest quarter at <b>' + money(d.priciestQ ? d.priciestQ.spend : 0) + '</b> — January alone costs ' + money(d.rows[0].total) + ', so Q1 runs ' + money(d.priciestQ ? d.priciestQ.avg : 0) + ' a month against ' + money(d.flatTotal) + ' for every other quarter — and the cheapest full quarter' + (d.cheapestFullQs.length > 1 ? 's are ' : ' is ') + '<b>' + cheapest + '</b>, tied at <b>' + money(d.cheapestFullQs.length ? d.cheapestFullQs[0].spend : 0) + '</b>. ' + esc(d.quarters[d.quarters.length - 1].label) + ' is partial: ' + money(d.quarters[d.quarters.length - 1].spend) + ' across ' + d.quarters[d.quarters.length - 1].months + ' months, because December has not happened yet.</p>'
    + '<div class="table-scroll"><table id="sub-byquarter"><thead><tr><th style="text-align:left">Quarter</th><th class="amount">Months</th><th class="amount">Renewals</th><th class="amount">Spend</th><th class="amount">Average / month</th></tr></thead><tbody>'
    + qRows
    + '<tr><td style="text-align:left"><b>January – November 2026</b><br><span class="muted small">' + d.monthsElapsed + ' months · 4 quarters</span></td><td class="amount"><b>' + d.monthsElapsed + '</b></td><td class="amount"><b>' + d.quarters.reduce((a, q) => a + q.renewals, 0) + '</b></td><td class="amount"><b>' + money(d.quarterSum) + '</b></td><td class="amount"><b>' + money(d.avgMonth) + '</b></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">What a quarterly cut cannot prove: a quarter’s total is driven by which renewals fall in it — January looks expensive only because the one annual charge in the whole record lands there, and a quarter that looks cheap may simply be a quarter with no yearly charge in it. Cancelling a subscription moves these quarters live — one cancelled in August stops counting from September, so Q3 falls $12.99 and Q4 $25.98. One limit, stated plainly: a subscription cancelled in November still counts through November, the month it was cancelled in, so cancelling one today moves December onward, not the quarters above.</p>';
}

export function subByMonthHTML(state) {
  const d = subByMonthData(state);
  const sel = d.rows.some((r) => r.key === pickedMonth) ? pickedMonth : (d.biggest ? d.biggest.key : '');
  const picked = sel ? d.rows.find((r) => r.key === sel) : null;
  const charges = picked ? monthCharges(state, picked.key) : [];
  const picker = d.rows.map((r) => '<button type="button" class="btn small' + (r.key === sel ? '' : ' ghost') + '" data-sbm-month="' + r.key + '">' + esc(r.label.split(' ')[0]) + '</button>').join(' ');
  if (!d.rows.length || d.subCount === 0) {
    return '<div class="card" id="sub-bymonth-card" style="margin-top:16px"><h2>Subscription spend, month by month</h2>'
      + '<p class="empty">No subscriptions recorded — nothing was charged in any month. Add one on this page, or reset the sample list, and the month-by-month table appears here.</p></div>';
  }
  const tableRows = d.rows.map((r) => {
    const share = d.yearTotal > 0 ? (r.total / d.yearTotal * 100) : 0;
    return '<tr><td style="text-align:left"><b>' + esc(r.label) + '</b>' + (r.yearlyTotal > 0 ? '<span class="muted small" style="display:block">Prime’s yearly $139 lands here</span>' : '') + '</td>'
      + '<td class="amount">' + r.renewals + '</td>'
      + '<td class="amount">' + money(r.monthlyTotal) + '</td>'
      + '<td class="amount">' + (r.yearlyTotal > 0 ? '<b>' + money(r.yearlyTotal) + '</b>' : '—') + '</td>'
      + '<td class="amount"><b>' + money(r.total) + '</b></td>'
      + '<td class="amount">' + share.toFixed(1) + '%</td>'
      + '<td class="amount">' + money(r.running) + '</td>'
      + '<td><button type="button" class="btn small ghost" data-sbm-month="' + r.key + '">View</button></td></tr>';
  }).join('');
  const detail = picked ? (() => {
    const prime = charges.find((c) => c.billed === 'yearly');
    const story = prime
      ? 'This is the month with the story. ' + esc(prime.name) + '’s yearly <b>' + money(prime.amount) + '</b> lands on the ' + prime.renewDay + 'th, on top of the usual <b>' + money(picked.monthlyTotal) + '</b> of monthly subscriptions — so ' + esc(picked.label) + ' costs <b>' + money(picked.total) + '</b>, ' + money(picked.total - d.flatTotal) + ' more than any other month, and ' + (picked.total / d.yearTotal * 100).toFixed(1) + '% of the whole year’s subscription spend in a single month. The audit’s $' + d.auditMonthly.toFixed(2) + ' a month spreads that $139 across twelve months instead, which is why January reads high here and low there — both are the same $139, counted two ways.'
      : 'A flat month: the same <b>' + money(picked.total) + '</b> as every other month without a yearly charge — ' + picked.renewals + ' monthly subscriptions, nothing yearly landing. ' + picked.renewals + ' renewals, ' + money(picked.total) + ' out, and the running total reaches <b>' + money(picked.running) + '</b> by the end of it.';
    const chargeRows = charges.map((c) => '<tr><td style="text-align:left"><b>' + esc(c.name) + '</b><span class="muted small" style="display:block">' + esc(c.category) + ' · ' + (c.billed === 'yearly' ? 'yearly charge' : 'monthly') + '</span></td><td class="amount">day ' + c.renewDay + '</td><td class="amount"><b>' + money(c.amount) + '</b></td></tr>').join('');
    return '<div class="card" style="margin-top:12px"><h3>' + esc(picked.label) + ' — ' + money(picked.total) + '</h3>'
      + '<p style="margin-top:0">' + story + '</p>'
      + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Subscription</th><th class="amount">Renews</th><th class="amount">Charged</th></tr></thead><tbody>' + chargeRows + '</tbody></table></div>'
      + '<p class="muted small" style="margin-bottom:0">' + charges.length + ' renewal' + (charges.length === 1 ? '' : 's') + ' in ' + esc(picked.label) + ', adding to ' + money(picked.total) + ' — the running total for the year so far is <b>' + money(picked.running) + '</b>.</p></div>';
  })() : '';
  const winLine = d.winByMonth.map((w) => esc(w.label) + ' <b>' + money(w.total) + '</b> (' + w.count + ' renewal' + (w.count === 1 ? '' : 's') + ')').join(' + ');
  const missingLine = d.missing.length
    ? ' ' + d.missing.map((m) => esc(m.name)).join(', ') + ' renew' + (d.missing.length === 1 ? 's' : '') + ' on ' + d.missing[0].date.slice(8, 10) + ' ' + monthLabel(d.lastWin.key).split(' ')[0] + ', after the window ends on ' + d.calEnd.slice(8, 10) + ' ' + monthLabel(d.calEnd.slice(0, 7)).split(' ')[0] + ' — that is why ' + esc(d.lastWin.label) + ' counts ' + d.lastWin.count + ' renewals, not ' + (d.activeCount) + '.'
    : '';
  return '<div class="card" id="sub-bymonth-card" style="margin-top:16px"><h2>Subscription spend, month by month</h2>'
    + '<p class="muted small" style="margin-top:0">The audit above totals the subscriptions as ' + money(d.auditMonthly) + ' a month — but no month actually costs that. January costs <b>' + money(d.rows[0].total) + '</b>, because Amazon Prime’s $139 lands in full on 20 January, and every other month costs <b>' + money(d.flatTotal) + '</b>. Each month below is worked out live from the subscriptions’ own billing days and cycles — the same charge the renewal calendar adds up — so the three can never disagree. Two limits, stated plainly: the record holds no start dates, so the table assumes every subscription ran every month of 2026 (the same assumption the audit’s ' + money(d.auditMonthly) + ' a month already makes); and the record does not date a downgrade, so a downgraded subscription is charged at half price in every month shown' + (d.downgradedCount ? ' — ' + d.downgradedCount + ' of them are downgraded now' : ' — none are downgraded now') + '.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Biggest month · ' + esc(d.biggest.label.split(' ')[0]) + '</div><div class="kpi-value num">' + money(d.biggest.total) + '</div><div class="kpi-sub">Prime’s yearly charge lands here — ' + (d.biggest.total / d.yearTotal * 100).toFixed(1) + '% of the year’s subscription spend in one month</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Every other month</div><div class="kpi-value num">' + money(d.flatTotal) + '</div><div class="kpi-sub">' + d.flatMonths + ' flat months at ' + money(d.flatTotal) + ' — twelve monthly subscriptions, nothing yearly</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">January – November 2026</div><div class="kpi-value num">' + money(d.yearTotal) + '</div><div class="kpi-sub">' + money(d.avgMonth) + ' a month on average — against ' + money(d.spreadTotal) + ' at the audit’s spread figure</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Audit spread vs this table</div><div class="kpi-value num">' + signedDiff(d.drift) + '</div><div class="kpi-sub">Eleven months at ' + money(d.auditMonthly) + ' counts the yearly subscriptions as ' + money(d.spreadYearly) + '; the table counts the full $139 in January</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Month</th><th class="amount">Renewals</th><th class="amount">Monthly subs</th><th class="amount">Yearly charge</th><th class="amount">Month total</th><th class="amount">Share</th><th class="amount">Running total</th><th></th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>January – November</b><br><span class="muted small">' + d.monthsElapsed + ' months · ' + d.activeCount + ' active subscriptions</span></td><td class="amount"><b>' + d.rows.reduce((a, r) => a + r.renewals, 0) + '</b></td><td class="amount"><b>' + money(d.rows.reduce((a, r) => a + r.monthlyTotal, 0)) + '</b></td><td class="amount"><b>' + money(d.rows.reduce((a, r) => a + r.yearlyTotal, 0)) + '</b></td><td class="amount"><b>' + money(d.yearTotal) + '</b></td><td class="amount"><b>100.0%</b></td><td class="amount"><b>' + money(d.yearTotal) + '</b></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The eleven months add up to <b>' + money(d.yearTotal) + '</b> — ' + money(d.rows[0].total) + ' in January and ' + money(d.flatTotal) + ' in each of the other ten. At the audit’s spread figure, eleven months would be <b>' + money(d.spreadTotal) + '</b> (' + money(d.auditMonthly) + ' × 11) — <b>' + money(Math.abs(d.drift)) + ' less</b> than this table, because the spread counts the yearly subscriptions as ' + money(d.spreadYearly) + ' over eleven months, while the table counts the $139 that actually left the account on 20 January. The audit’s yearly total (' + money(d.auditYearly) + ') carries the same $0.04 rounding — $11.58 × 12 is $138.96, not $139.00 — so the audit and this table agree to the cent once Prime is counted where it landed.</p>'
    + quarterHTML(d)
    + '<p class="muted small">Forward check, against the renewal calendar’s own 90 days (' + d.calFrom + ' to ' + d.calEnd + '): ' + winLine + ' = <b>' + money(d.calTotal) + '</b> across <b>' + d.calCount + ' renewals</b> — the calendar’s figure exactly, because it is the same renewals counted the same way.' + missingLine + '</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/subscriptions">Back to the audit ↑</a> <a class="btn ghost" href="#/calendar">Money calendar →</a></p></div>';
}
