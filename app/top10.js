// Hearth & Home Budget — Top 10 of 2026 + recurring creep (v34):
// two cards that deepen the Insights page, both computed live from
// the household's own records — nothing typed in by hand.
//   * Top 10: the year's ten biggest one-off buys. It judges a
//     purchase the same way the Timeline does — the rent is the
//     biggest line every month and tells the household nothing, and
//     the early months' aggregate rows ("Groceries — August") are
//     monthly totals, not single buys — so both are set aside and
//     the biggest that is left is School uniforms, $210 on 16 Sep,
//     exactly as the Timeline says. Each row carries the member it
//     is tagged to, its category and its date.
//   * Recurring creep: the bills and subscriptions whose price ROSE
//     during 2026. Only the two insurance policies carry last
//     year's price in this app, so only they can be checked for a
//     rise — car insurance +8.0% to $95 a month, home insurance
//     +9.7% to $68 — and the page says that limit plainly instead
//     of guessing rises for the rest. The internet win ($89 → $79
//     a month, won in October) is shown as a fall, not a rise, with
//     what it already saves. Every rise links to its Negotiate call
//     script, where one exists.
// Lazy-loaded through the Insights page, so it never touches the
// first load.
import { money, signedMoney, money0, monthLabel, monthTotals, categoryById, negotiateStore } from './data.js';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// v77: the month this card is cut to — 'YYYY-MM' for one month,
// 'all' for the v70 yearly table. Module state, like the other
// pickers: it survives re-renders and a trip to another page,
// and it never reaches the saved data. It opens on November
// 2026, the anchor month, because that is the month the
// household is living in.
let pickedTop10 = '2026-11';
let lastTop10State = null;
export function setTop10Month(v) { pickedTop10 = v || '2026-11'; }
export function top10Month() { return pickedTop10; }

// The picker is buttons inside this card's own slot, so this
// module listens for its clicks itself — the same self-contained
// pattern as the calendar by-item picker, without growing a
// first-load file. Guarded for node, where there is no document:
// the numbers script drives the picker through setTop10Month.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const btn = e && e.target && e.target.closest ? e.target.closest('[data-top10-month]') : null;
    if (!btn) return;
    pickedTop10 = btn.getAttribute('data-top10-month') || '2026-11';
    const slot = document.querySelector('#insight-top10-slot');
    if (slot && lastTop10State) slot.innerHTML = top10HTML(lastTop10State);
  });
}

// One month's biggest single charges. The rent is INCLUDED
// here, unlike the yearly table: a month's #1 is usually the
// rent, and the card says so in plain words instead of hiding
// it. The monthly lump lines ("Groceries — January") stay
// excluded — they are monthly totals, not single buys, the
// same rule as the yearly table — which is why January to
// August each have only the rent to rank: their spending sits
// inside five unnamed lump lines.
export function topMonthTransactions(state, key) {
  const list = (state.transactions || []).filter((t) => (
    t.kind === 'expense'
    && String(t.date).startsWith(key)
    && !isMonthlyAggregate(t.description)
  ));
  list.sort((a, b) => b.amount - a.amount || String(b.date).localeCompare(String(a.date)));
  return list.slice(0, 10);
}

// The lump lines a month's spending hides inside — counted
// live, so the card can say exactly how much of the month it
// cannot rank.
export function monthLumpLines(state, key) {
  const lumps = (state.transactions || []).filter((t) => (
    t.kind === 'expense'
    && String(t.date).startsWith(key)
    && isMonthlyAggregate(t.description)
  ));
  return { count: lumps.length, total: Math.round(lumps.reduce((a, t) => a + t.amount, 0) * 100) / 100, lines: lumps };
}

// Monthly aggregates are totals, not single buys — same rule as the
// Timeline and the Year in review, so the three pages agree.
function isMonthlyAggregate(desc) {
  return MONTH_NAMES.some((m) => String(desc).endsWith(' — ' + m));
}

// The year's biggest one-off buys, rent and monthly totals aside.
export function topTransactions(state, n) {
  const year = String(state.currentMonth).slice(0, 4);
  const list = (state.transactions || []).filter((t) => (
    t.kind === 'expense'
    && String(t.date).startsWith(year)
    && t.category !== 'housing'
    && !isMonthlyAggregate(t.description)
  ));
  list.sort((a, b) => b.amount - a.amount || String(b.date).localeCompare(String(a.date)));
  return list.slice(0, n || 10);
}

// Bills whose price rose during 2026, from the last-year price each
// insurance policy carries — plus the one win, shown as a fall.
export function recurringCreep(state) {
  const rises = [];
  for (const policy of (state.cover || [])) {
    const current = Number(policy.premium) || 0;
    const previous = Number(policy.lastYearPremium) || 0;
    if (!previous || current <= previous) continue;
    const riseMo = Math.round((current - previous) * 100) / 100;
    const risePct = ((current - previous) / previous) * 100;
    const bill = (state.bills || []).find((b) => b.id === policy.billId) || null;
    rises.push({
      name: policy.name, billId: policy.billId,
      current, previous, riseMo, risePct,
      riseYr: Math.round(riseMo * 12 * 100) / 100,
      renewal: policy.renewal || '',
      billName: bill ? bill.name : policy.name,
    });
  }
  rises.sort((a, b) => b.riseYr - a.riseYr);
  // The wins the household has already logged — a price that fell.
  const falls = [];
  const store = negotiateStore(state);
  for (const w of (store.wins || [])) {
    const bill = (state.bills || []).find((b) => b.id === w.billId) || null;
    const oldAmount = Number(w.oldAmount) || 0;
    const newAmount = Number(w.newAmount) || 0;
    if (!oldAmount || newAmount >= oldAmount) continue;
    falls.push({
      name: bill ? bill.name : w.billId,
      billId: w.billId, oldAmount, newAmount,
      savedMo: Math.round((oldAmount - newAmount) * 100) / 100,
      savedYr: Math.round((oldAmount - newAmount) * 12 * 100) / 100,
      date: w.date || '',
    });
  }
  const creepMo = Math.round(rises.reduce((a, r) => a + r.riseMo, 0) * 100) / 100;
  const creepYr = Math.round(rises.reduce((a, r) => a + r.riseYr, 0) * 100) / 100;
  const wonYr = Math.round(falls.reduce((a, f) => a + f.savedYr, 0) * 100) / 100;
  return { rises, falls, creepMo, creepYr, wonYr };
}

function memberName(state, who) {
  if (!who) return 'Household';
  const m = (state.members || []).find((x) => x.id === who);
  return m ? m.name : who;
}

export function yearTop10HTML(state) {
  const top = topTransactions(state, 10);
  const total = Math.round(top.reduce((a, t) => a + t.amount, 0) * 100) / 100;
  const rows = top.map((t, i) => '<li><span class="top10-rank">' + (i + 1) + '</span>'
    + '<span class="tx-main"><b>' + esc(t.description) + '</b><span>' + fmtDate(t.date) + ' · ' + esc(categoryById(t.category).label) + ' · ' + esc(memberName(state, t.who)) + (t.note ? ' · “' + esc(t.note) + '”' : '') + '</span></span>'
    + '<span class="tx-amt out">' + signedMoney('expense', t.amount) + '</span></li>').join('');
  return '<h2>Top 10 buys of 2026 <a href="#/transactions">All transactions →</a></h2>'
    + '<p class="chip-row no-print" style="margin-top:8px">' + pickerHTML() + '</p>'
    + '<p style="margin-top:0">The year’s ten biggest one-off buys — the rent is set aside (it wins every month and tells the household nothing) and so are the early months’ monthly totals, which are not single buys. The biggest thing the household actually chose to buy, in one go, is still <b>' + (top[0] ? esc(top[0].description) + ', ' + money(top[0].amount) + ' on ' + fmtDate(top[0].date) : '—') + '</b>.</p>'
    + (top.length
      ? '<ol class="top10-list">' + rows + '</ol>'
      : '<p class="empty">No one-off buys recorded for this year yet.</p>')
    + '<p class="muted small">The ten together come to <b>' + money(total) + '</b>. One-offs are the spending a household can actually move — a list like this is where next year’s budget starts, not with the rent.</p>';
}

export function creepHTML(state) {
  const c = recurringCreep(state);
  const riseRows = c.rises.map((r) => '<div class="mt-row"><span class="mt-ico flag">↑</span><div class="mt-body"><b>' + esc(r.name) + ' — up ' + r.risePct.toFixed(1) + '% (' + money(r.previous) + ' → ' + money(r.current) + ' a month, +' + money(r.riseMo) + '/mo · +' + money(r.riseYr) + '/yr)</b><span>Renews ' + (r.renewal ? fmtDate(r.renewal) : '—') + '. The rise itself is the argument — the Negotiate script asks for last year’s price back. <a href="#/negotiate">See the call script →</a></span></div></div>').join('');
  const fallRows = c.falls.map((f) => '<div class="mt-row"><span class="mt-ico ok">↓</span><div class="mt-body"><b>' + esc(f.name) + ' — down ' + money(f.oldAmount) + ' → ' + money(f.newAmount) + ' a month, saving ' + money(f.savedMo) + '/mo · ' + money(f.savedYr) + '/yr</b><span>Won ' + (f.date ? fmtDate(f.date) : '') + ' and already on the bill — this is a fall, not a rise, and it is the proof a call works. <a href="#/negotiate">See the win →</a></span></div></div>').join('');
  return '<h2>Recurring creep — what quietly got more expensive in 2026</h2>'
    + '<p style="margin-top:0">Bills and subscriptions whose price rose this year, read off the last-year price each one carries. ' + (c.rises.length
      ? 'Together the rises cost <b>+' + money(c.creepMo) + ' a month — ' + money(c.creepYr) + ' a year</b> — unless a call takes the price back.'
      : 'Nothing on file rose this year.') + '</p>'
    + (riseRows || '<p class="empty">No bill on file rose in price this year.</p>')
    + (fallRows || '')
    + '<p class="muted small">Only the two insurance policies carry last year’s price in this app, so only they can be checked for a rise — the other bills have no earlier price on file, and this page guesses none. ' + (c.falls.length ? 'The household has already won back <b>' + money(c.wonYr) + ' a year</b> by calling — the same script, one bill at a time.' : '') + '</p>';
}

// The month picker, shared by the monthly table and the
// yearly table — so picking "All 2026" never strands the
// household on the yearly table with no way back to a month.
function pickerHTML() {
  return MONTH_NAMES.slice(0, 11).map((m, i) => {
    const k = '2026-' + String(i + 1).padStart(2, '0');
    return '<button type="button" class="btn small' + (pickedTop10 === k ? '' : ' ghost') + '" data-top10-month="' + k + '">' + m.slice(0, 3) + '</button>';
  }).join(' ') + ' <button type="button" class="btn small' + (pickedTop10 === 'all' ? '' : ' ghost') + '" data-top10-month="all">All 2026</button>';
}

// One month's top 10, cut from that month's own charges. Each
// row carries its share of THAT month's spending — the month's
// own total out from monthTotals — so the shares add to the
// stated part of the month, never to a yearly figure.
export function monthTop10HTML(state, key) {
  const short = monthLabel(key).split(' ')[0];
  const full = monthLabel(key);
  const totals = monthTotals(state, key);
  const out = Math.round(totals.expense * 100) / 100;
  const top = topMonthTransactions(state, key);
  const total = Math.round(top.reduce((a, t) => a + t.amount, 0) * 100) / 100;
  const shareOfMonth = out > 0 ? (total / out) * 100 : 0;
  const lumps = monthLumpLines(state, key);
  const isRentFirst = top.length > 0 && top[0].category === 'housing';
  const picker = pickerHTML();
  const rows = top.map((t, i) => {
    const share = out > 0 ? (t.amount / out) * 100 : 0;
    return '<li><span class="top10-rank">' + (i + 1) + '</span>'
      + '<span class="tx-main"><b>' + esc(t.description) + '</b><span>' + fmtDate(t.date) + ' · ' + esc(categoryById(t.category).label) + ' · ' + esc(memberName(state, t.who)) + (t.note ? ' · “' + esc(t.note) + '”' : '') + '</span></span>'
      + '<span class="tx-amt out">' + signedMoney('expense', t.amount) + ' · ' + share.toFixed(1) + '% of ' + esc(short) + '</span></li>';
  }).join('');
  const firstLine = top.length === 0
    ? 'No single charges are recorded for ' + esc(full) + ' yet.'
    : isRentFirst
      ? 'The biggest single charge in ' + esc(full) + ' is the rent — <b>' + esc(top[0].description) + ', ' + money(top[0].amount) + ' on ' + fmtDate(top[0].date) + ', ' + (out > 0 ? (top[0].amount / out * 100).toFixed(1) : '0.0') + '% of everything the household spent that month</b>. That is not a discovery: the rent is the biggest line every month, and it tells the household nothing about what it chose to spend — the interesting rows are the ones below it.'
      : 'The biggest single charge in ' + esc(full) + ' is <b>' + esc(top[0].description) + ', ' + money(top[0].amount) + ' on ' + fmtDate(top[0].date) + ', ' + (out > 0 ? (top[0].amount / out * 100).toFixed(1) : '0.0') + '% of everything the household spent that month</b> — bigger than the rent this month, which is the month worth looking at, not the usual one.';
  const lumpLine = lumps.count > 0
    ? '<p>' + esc(short) + '’s spending mostly sits inside ' + lumps.count + ' unnamed monthly lump lines (' + lumps.lines.map((l) => esc(l.description) + ' ' + money(l.amount)).join(', ') + '), ' + money(lumps.total) + ' together, which are totals, not single buys, so they cannot rank here — only the ' + top.length + (top.length === 1 ? ' named charge' : ' named charges') + ' can. The month’s top 10 has ' + top.length + (top.length === 1 ? ' row' : ' rows') + ', not ten, and that thinness is the record’s, not the card’s: the detail for ' + esc(short) + ' lives in the lumps, un-itemised.</p>'
    : '';
  return '<h2>Top 10 buys — by month <a href="#/transactions">All transactions →</a></h2>'
    + '<p class="chip-row no-print" style="margin-top:8px">' + picker + '</p>'
    + '<p style="margin-top:8px">' + firstLine + '</p>'
    + (top.length
      ? '<ol class="top10-list">' + rows + '</ol>'
      : '<p class="empty">No one-off buys recorded for this month yet.</p>')
    + '<p class="muted small">The ' + top.length + ' together come to <b>' + money(total) + '</b> — ' + shareOfMonth.toFixed(1) + '% of ' + esc(full) + '’s ' + money(out) + ' out. The rest of the month is the smaller charges below the top ' + top.length + '.</p>'
    + lumpLine
    + '<h3 style="margin-top:16px">What a month’s top 10 cannot prove</h3><ul>'
    + '<li><b>A month’s #1 is usually the rent, not a choice.</b> The rent is $1,450.00 on the 1st of every month — about half of any month’s spending — so a month led by the rent says nothing about the household’s habits. Read the rows below it.</li>'
    + '<li><b>A single big charge can be a one-off, not a habit.</b> School uniforms were $210.00 once, on 16 September — the year’s biggest one-off buy — and never again. One month’s top 10 cannot say whether a charge repeats; only the yearly table and the category trends can.</li>'
    + '<li><b>January to August cannot rank at all beyond the rent.</b> Their spending sits inside unnamed monthly lump lines, so a month’s top 10 there has one row. September to November are itemised, and only those months can be ranked properly — compare like with like.</li>'
    + '</ul>'
    + '<p style="margin:12px 0 0"><button type="button" class="btn ghost" data-top10-month="all">Year’s top 10 — All 2026</button> <a class="btn ghost" href="#/transactions">Transactions →</a></p>';
}

// The card's entry point (main.js fills #insight-top10-slot
// with this): the picked month, or the v70 yearly table
// unchanged when "All 2026" is picked.
export function top10HTML(state) {
  lastTop10State = state;
  const picked = pickedTop10 || '2026-11';
  if (picked !== 'all') return monthTop10HTML(state, picked);
  return yearTop10HTML(state);
}
