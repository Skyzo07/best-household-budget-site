// Hearth & Home Budget — recurring detector: what charges every
// month, found by reading the transactions themselves instead of
// trusting the household's memory. The rule is stated on the page
// in plain words and applied exactly as stated: the same payee
// charging the same amount at least 3 times, roughly monthly
// (25–35 days between charges). A payee whose amount changes every
// month — the electricity bill, the weekly shop — is a bill, not a
// fixed recurring charge, and the page names those near-misses so
// the detector can be checked. One-off repeats (two charges) are
// below the minimum and are named too. Each detected charge links
// to its matching subscription or bill where one exists; where none
// matches it is flagged "unknown recurring — not in subscriptions
// or bills". The next expected date is one calendar month after the
// last charge, same day of the month; a pattern whose next date has
// passed is overdue, and one whose next date passed more than a
// month ago has ended — the combined salaries are the live example,
// replaced in September by two separate salary lines. Lazy-loaded:
// it only loads with the Transactions page, so it never touches
// the first load.
import { money, todayISO, daysBetween } from './data.js';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MIN_CHARGES = 3;
const GAP_MIN = 25;
const GAP_MAX = 35;
const ENDED_AFTER_DAYS = 35;

function r2(n) {
  return Math.round(n * 100) / 100;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// The payee behind a description: any leading month name ("January
// salaries" is the January pay run, not a payee called January),
// and anything after " — " ("Rent — 3-bed house" is Rent, and
// "September salary — Maya" is the salary line — the amount is what
// keeps Maya's and Daniel's apart). Lower-cased so "Rent" and
// "rent" are the same payee.
export function payeeKey(description) {
  let d = String(description || '').toLowerCase().trim();
  for (const m of MONTHS) {
    if (d.startsWith(m + ' ')) { d = d.slice(m.length + 1); break; }
  }
  const cut = d.indexOf(' — ');
  if (cut >= 0) d = d.slice(0, cut);
  return d.trim();
}

// One calendar month after a date, same day of the month, clamped
// to the month's length (a 31st lands on the 30th in a 30-day month).
export function addMonthISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  let ny = y, nm = m + 1;
  if (nm > 12) { nm = 1; ny++; }
  const lastDay = new Date(ny, nm, 0).getDate();
  const nd = Math.min(d, lastDay);
  return ny + '-' + String(nm).padStart(2, '0') + '-' + String(nd).padStart(2, '0');
}

function dayGap(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// ---- The detection itself, from the raw transactions ----
export function detectRecurring(state) {
  const today = todayISO();
  const txs = (state.transactions || []).slice();
  // Group by payee + amount + kind: the amount is part of the key,
  // so Maya's $4,200 salary and Daniel's $1,450 salary never merge
  // into one "salary" pattern.
  const groups = {};
  for (const t of txs) {
    const k = payeeKey(t.description) + '|' + Number(t.amount).toFixed(2) + '|' + t.kind;
    (groups[k] = groups[k] || []).push(t);
  }
  // Group by payee + kind for the near-miss check: a payee that
  // charges 3+ times with a different amount every time.
  const byPayee = {};
  for (const t of txs) {
    const k = payeeKey(t.description) + '|' + t.kind;
    (byPayee[k] = byPayee[k] || []).push(t);
  }
  const patterns = [];
  const patternPayees = new Set();
  for (const k of Object.keys(groups)) {
    const list = groups[k].slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    if (list.length < MIN_CHARGES) continue;
    const gaps = [];
    for (let i = 1; i < list.length; i++) gaps.push(dayGap(list[i - 1].date, list[i].date));
    if (!gaps.every((g) => g >= GAP_MIN && g <= GAP_MAX)) continue;
    const [payee, amountStr, kind] = k.split('|');
    const amount = Number(amountStr);
    const last = list[list.length - 1];
    const next = addMonthISO(last.date);
    const daysToNext = daysBetween(today, next);
    const total = r2(list.reduce((a, t) => a + t.amount, 0));
    let status, statusNote;
    if (daysToNext > 0) {
      status = 'live';
      statusNote = 'Due ' + fmtLong(next) + ' — in ' + daysToNext + ' day' + (daysToNext === 1 ? '' : 's');
    } else {
      const overdue = daysBetween(next, today);
      if (overdue <= ENDED_AFTER_DAYS) {
        status = 'overdue';
        statusNote = 'Was due ' + fmtLong(next) + ' — ' + overdue + ' day' + (overdue === 1 ? '' : 's') + ' overdue';
      } else {
        status = 'ended';
        statusNote = 'Ended — no charge since ' + fmtLong(last.date) + ' (' + overdue + ' days since it was next due)';
      }
    }
    // Match against the household's own subscriptions and bills:
    // same amount and the payee's name inside the record's name.
    // The name check matters — Daniel's $1,450 salary must not
    // match the $1,450 rent bill just because the amounts agree.
    const bill = (state.bills || []).find((b) => Number(b.amount) === amount && String(b.name).toLowerCase().includes(payee));
    const sub = !bill && (state.subscriptions || []).find((s) => Number(s.monthly) === amount && String(s.name).toLowerCase().includes(payee));
    patterns.push({
      payee, amount, kind, count: list.length,
      first: list[0].date, last: last.date, next, status, statusNote,
      total, label: last.description,
      medianGap: gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length / 2)],
      match: bill ? { type: 'bill', name: bill.name, href: '#/bills' }
        : sub ? { type: 'subscription', name: sub.name, href: '#/subscriptions' } : null,
    });
    patternPayees.add(payee + '|' + kind);
  }
  patterns.sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1) || b.total - a.total);
  // Near-misses: 3+ charges from one payee, amounts that change.
  // A payee that already produced a pattern is not a near-miss —
  // the salary lines are two patterns, not one varying payee.
  const nearMisses = [];
  for (const k of Object.keys(byPayee)) {
    const [payee, kind] = k.split('|');
    if (patternPayees.has(k)) continue;
    const list = byPayee[k].slice().sort((a, b) => a.date.localeCompare(b.date));
    if (list.length < MIN_CHARGES) continue;
    const amounts = [...new Set(list.map((t) => Number(t.amount).toFixed(2)))];
    if (amounts.length <= 1) continue;
    const nums = list.map((t) => t.amount);
    nearMisses.push({
      payee, kind, count: list.length,
      min: Math.min.apply(null, nums), max: Math.max.apply(null, nums),
      label: list[list.length - 1].description,
    });
  }
  nearMisses.sort((a, b) => b.count - a.count || a.payee.localeCompare(b.payee));
  // Seen twice only — below the 3-charge minimum.
  const twice = [];
  for (const k of Object.keys(byPayee)) {
    const [payee, kind] = k.split('|');
    const list = byPayee[k].slice().sort((a, b) => a.date.localeCompare(b.date));
    if (list.length !== 2) continue;
    twice.push({ payee, kind, label: list[list.length - 1].description, amounts: list.map((t) => t.amount) });
  }
  twice.sort((a, b) => a.payee.localeCompare(b.payee));
  return { patterns, nearMisses, twice, today };
}

// ---- The card: the detected charges, their matches, and what
// was deliberately not counted ----
export function recurringHTML(state) {
  const { patterns, nearMisses, twice } = detectRecurring(state);
  const liveOut = patterns.filter((p) => p.status === 'live' && p.kind === 'expense');
  const liveIn = patterns.filter((p) => p.status === 'live' && p.kind === 'income');
  const ended = patterns.filter((p) => p.status === 'ended');
  const overdue = patterns.filter((p) => p.status === 'overdue');
  const liveOutMo = r2(liveOut.reduce((a, p) => a + p.amount, 0));
  const liveInMo = r2(liveIn.reduce((a, p) => a + p.amount, 0));
  const summaryBits = [];
  if (liveOut.length) summaryBits.push(liveOut.length + ' live charge' + (liveOut.length === 1 ? '' : 's') + ' out (' + money(liveOutMo) + ' a month)');
  if (liveIn.length) summaryBits.push(liveIn.length + ' live charge' + (liveIn.length === 1 ? '' : 's') + ' in (' + money(liveInMo) + ' a month)');
  if (overdue.length) summaryBits.push(overdue.length + ' overdue');
  if (ended.length) summaryBits.push(ended.length + ' ended');
  const rows = patterns.map((p) => {
    const matchCell = p.match
      ? '<a href="' + p.match.href + '">' + (p.match.type === 'bill' ? 'Bill' : 'Subscription') + ': ' + esc(p.match.name) + ' →</a>'
      : '<span class="pill warn">Unknown recurring — not in subscriptions or bills</span>'
        + (p.kind === 'income' ? '<br><span class="muted small">Money in — nothing to cancel.</span>' : '<br><span class="muted small">Check whether this should be a bill or a subscription, or cancel it.</span>');
    return '<tr><td style="text-align:left"><b>' + esc(p.label) + '</b><br><span class="muted small">' + (p.kind === 'income' ? 'Money in' : 'Money out') + ' · every ' + p.medianGap + ' days</span></td>'
      + '<td class="num"><b>' + money(p.amount) + '</b></td>'
      + '<td class="num">Monthly</td>'
      + '<td class="num">' + p.count + '×</td>'
      + '<td class="num">' + fmtLong(p.last) + '</td>'
      + '<td class="num">' + esc(p.statusNote) + '</td>'
      + '<td class="num">' + money(p.total) + '</td>'
      + '<td style="text-align:left">' + matchCell + '</td></tr>';
  }).join('');
  const missLine = nearMisses.length
    ? nearMisses.map((m) => esc(m.label) + ' (' + m.count + '×, ' + money(m.min) + '–' + money(m.max) + ')').join(' · ')
    : 'None — every payee that charges 3+ times charges the same amount.';
  const twiceLine = twice.length
    ? twice.map((t) => esc(t.label) + ' (2×, ' + t.amounts.map((a) => money(a)).join(' and ') + ')').join(' · ')
    : 'None.';
  // An ended pattern stays on the list so a change is visible
  // instead of silently vanishing. When an ended pattern's amount
  // is exactly the sum of live patterns under the same payee — the
  // combined salaries split into Maya's and Daniel's lines in
  // September — the page says so, because the detector can see the
  // replacement, not just the gap.
  let endedLine = '';
  if (ended.length) {
    const bits = ended.map((p) => {
      let extra = '';
      if (p.payee === 'salaries') {
        const repl = patterns.filter((q) => q.status === 'live' && q.payee === 'salary');
        const replSum = r2(repl.reduce((a, q) => a + q.amount, 0));
        if (repl.length > 1 && replSum === p.amount) {
          extra = ' — the same ' + money(p.amount) + ' now arrives as ' + repl.length + ' separate salary lines (' + repl.map((q) => esc(q.label.replace(/^.*salary — /i, '')) + ' ' + money(q.amount)).join(' + ') + '), both detected above';
        }
      }
      return esc(p.label) + ' — last charged ' + fmtLong(p.last) + ', next was due ' + fmtLong(p.next) + extra;
    });
    endedLine = '<p class="muted small"><b>Ended patterns stay on the list</b> so a change is visible instead of silently vanishing: ' + bits.join('; ') + '.</p>';
  }
  return '<div class="card" id="recurring-detector"><h2>Recurring charges — detected from your transactions</h2>'
    + '<p style="margin-top:0">The rule, in plain words: a charge counts as recurring when <b>the same payee charges the same amount at least 3 times, roughly monthly</b> (25–35 days between charges). The detector reads the year’s transactions and applies that rule — nothing here is typed in by hand. One-off repeats do not count, and neither does a bill whose amount changes every month.</p>'
    + '<p style="margin-top:0"><b>' + patterns.length + ' recurring charge' + (patterns.length === 1 ? '' : 's') + ' found</b> — ' + esc(summaryBits.join(' · ')) + '.</p>'
    + (patterns.length
      ? '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Payee</th><th class="num">Amount</th><th class="num">Every</th><th class="num">Charges</th><th class="num">Last charged</th><th class="num">Next expected</th><th class="num">Paid in 2026</th><th style="text-align:left">Matched to</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
      : '<p class="empty">No payee passes the rule yet — add a third charge at the same amount and the detector picks it up.</p>')
    + '<p class="muted small" style="margin:12px 0 0"><b>Not counted as recurring</b> — the amount changes every time, so these are spending, not a fixed charge: ' + missLine + '</p>'
    + '<p class="muted small"><b>Seen twice only</b> — below the 3-charge minimum, so not counted yet: ' + twiceLine + ' If a third charge lands at the same amount, the detector picks it up.</p>'
    + endedLine + '</div>';
}
