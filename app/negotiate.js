// Hearth & Home Budget — negotiate bills: call scripts built from
// the household's own numbers, and a log of the wins. The six bills
// that can move are the ones with a provider on the other end of a
// phone: the two insurance policies, the fibre, the family mobile
// plan, the streaming and the gym. Rent, the utilities and the school
// fees are not negotiable by phone, so they are not on this page.
// Every figure is computed live from the bills and the cover
// policies — the premium, what it cost last year, the rise, the
// renewal date — so the script quotes the numbers the household
// actually pays. The ask has two honest rules, stated on the page:
// an insurance policy asks for last year's price back; anything
// else asks for a 10% loyalty discount. A logged win writes the new
// price into the bill itself (and into the cover policy, for the two
// insurances), so the Bills page, the Cover check and this page can
// never disagree — and removing a win puts the old price back.
// Lazy-loaded: it only loads when the Negotiate nav link is opened,
// so it never touches the first load.
import { money, money0, monthLabel, negotiateStore, todayISO, uid } from './data.js';
import { daysUntil } from './cover.js';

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

// The bills a phone call can move, in the order the household pays
// them. A bill that was deleted on the Bills page simply drops off
// this page — the list is read off the bills, never typed in.
export const NEGOTIABLE_BILL_IDS = [
  'bill-car-ins', 'bill-home-ins', 'bill-internet',
  'bill-phones', 'bill-streaming', 'bill-gym',
];

let negSort = 'saving';

export function setNegotiateSort(mode) {
  if (['saving', 'renewal'].includes(mode)) negSort = mode;
}

export function negotiateSort() { return negSort; }

// The bill the Cover check countdown pointed at (v55): set before
// navigating here, consumed by the next render — the card is
// marked and scrolled to once, then the focus is gone, so later
// renders (a win logged, a sort pressed) do not keep jumping.
let focusBillId = null;
export function setNegotiateFocus(billId) { focusBillId = billId || null; }
export function takeNegotiateFocus() {
  const f = focusBillId;
  focusBillId = null;
  return f;
}

// One renegotiable bill, with its target and its script. Insurance
// asks for last year's premium back — the rise is the argument.
// Everything else asks for a 10% loyalty discount — the ask is the
// household's own decision, and the page says so plainly.
export function negotiateTargets(state) {
  const store = negotiateStore(state);
  const wins = store.wins;
  const items = [];
  for (const billId of NEGOTIABLE_BILL_IDS) {
    const bill = (state.bills || []).find((b) => b.id === billId);
    if (!bill) continue;
    const policy = (state.cover || []).find((p) => p.billId === billId) || null;
    const current = Number(bill.amount) || 0;
    const isInsurance = !!policy;
    const lastYear = isInsurance ? (Number(policy.lastYearPremium) || current) : null;
    const risePct = isInsurance && lastYear > 0 ? ((current - lastYear) / lastYear) * 100 : 0;
    const target = isInsurance
      ? Math.round(lastYear * 100) / 100
      : Math.round(current * 0.9 * 100) / 100;
    const saveMo = Math.round((current - target) * 100) / 100;
    const saveYr = Math.round(saveMo * 12 * 100) / 100;
    const renewal = isInsurance ? policy.renewal : '';
    const days = renewal ? daysUntil(renewal) : null;
    const billWins = wins.filter((w) => w.billId === billId).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
    items.push({
      bill, policy, current, target, saveMo, saveYr, lastYear, risePct,
      renewal, days, isInsurance, wins: billWins,
    });
  }
  if (negSort === 'renewal') {
    items.sort((a, b) => {
      if (a.days === null && b.days === null) return b.saveYr - a.saveYr;
      if (a.days === null) return 1;
      if (b.days === null) return -1;
      return a.days - b.days || b.saveYr - a.saveYr;
    });
  } else {
    items.sort((a, b) => b.saveYr - a.saveYr);
  }
  return items;
}

// What the household has already won, added up across the log.
export function negotiateWon(state) {
  const wins = negotiateStore(state).wins;
  const perMo = Math.round(wins.reduce((a, w) => a + (Number(w.oldAmount) - Number(w.newAmount)), 0) * 100) / 100;
  return { wins: wins.length, perMo, perYr: Math.round(perMo * 12 * 100) / 100 };
}

// The call script for one bill, as plain lines — the same lines the
// page shows and the Copy button puts on the clipboard. A past win
// on the same bill earns a line of its own: the household has
// already proved the price can move once.
export function negotiateScriptLines(state, billId) {
  const item = negotiateTargets(state).find((x) => x.bill.id === billId);
  if (!item) return [];
  const { bill, policy, current, target, saveMo, saveYr, lastYear, risePct, renewal, days } = item;
  const lines = [];
  if (item.isInsurance) {
    const when = days !== null && days >= 0
      ? 'it renews on ' + fmtDate(renewal) + ' — ' + days + ' day' + (days === 1 ? '' : 's') + ' from now'
      : 'it renews on ' + fmtDate(renewal);
    lines.push('Hello, I\u2019m calling about our ' + bill.name.toLowerCase() + ' — ' + when + '.');
    lines.push('We pay ' + money(current) + ' a month, ' + money(current * 12) + ' a year, for ' + policy.coverLabel.toLowerCase() + ' with a ' + money0(policy.excess) + ' excess.'
      + (policy.kind === 'car' ? ' We\u2019ve had a claim-free year and hold a 40% no-claim bonus.' : ''));
    lines.push('Last year the same cover was ' + money(lastYear) + ' a month. That\u2019s up ' + Math.abs(risePct).toFixed(1) + '% — ' + money(Math.abs(current - lastYear) * 12) + ' more a year — and nothing about the ' + (policy.kind === 'car' ? 'car or the drivers' : 'house') + ' has changed.');
    lines.push('I\u2019d like the premium back to ' + money(target) + ' a month, ' + money(target * 12) + ' a year. That keeps us with you for another year, paying by direct debit as we do now.');
    lines.push('If ' + money(target) + ' isn\u2019t possible, what is the best you can do before the renewal date? If the price stays at ' + money(current) + ', I\u2019ll compare it against two other quotes before ' + fmtDate(renewal) + '.');
  } else {
    const past = item.wins.length
      ? ' We\u2019ve already negotiated once — the price came down from ' + money(item.wins[item.wins.length - 1].oldAmount) + ' to ' + money(item.wins[item.wins.length - 1].newAmount) + ' in ' + monthLabel(item.wins[item.wins.length - 1].date.slice(0, 7)) + ' — so I know there\u2019s room to move.'
      : '';
    const what = billId === 'bill-phones' ? 'our family mobile plan — four lines'
      : billId === 'bill-internet' ? 'our fibre internet'
      : billId === 'bill-streaming' ? 'our streaming and music'
      : 'our gym membership';
    lines.push('Hello, I\u2019m calling about ' + what + ' — we pay ' + money(current) + ' a month' + (bill.autoPay ? ' by direct debit, on time every month' : '') + '.' + past);
    lines.push('A 10% loyalty discount would take it to ' + money(target) + ' a month — ' + money(saveYr) + ' a year back in our budget'
      + (billId === 'bill-phones' ? ', and it keeps all four lines with you' : billId === 'bill-streaming' ? '. It\u2019s a small bill, but it\u2019s the one we use least some months' : '') + '.');
    lines.push('Can you apply the 10% loyalty discount from the next bill? If not, what can you do for a customer who pays on time every month'
      + (billId === 'bill-streaming' ? ' — or is there a cheaper tier with the same shows?' : billId === 'bill-gym' ? ' — or is there a cheaper off-peak membership with the same equipment?' : '?') + '');
    if (billId === 'bill-streaming') lines.push('If the price can\u2019t move, I\u2019ll pause it for a month and see whether we miss it.');
  }
  return lines;
}

export function negotiateScriptText(state, billId) {
  return negotiateScriptLines(state, billId).join('\n\n');
}

// Log a win: the new price goes into the bill (and the cover
// policy, for the two insurances) at once, and the old price is
// remembered so removing the win puts it back. Returns the win, or
// null with a reason when the figures do not add up.
export function logNegotiateWin(state, billId, newAmountRaw, dateRaw) {
  const bill = (state.bills || []).find((b) => b.id === billId);
  if (!bill) return { win: null, reason: 'no-bill' };
  const current = Number(bill.amount) || 0;
  const newAmount = Math.round(Number(newAmountRaw) * 100) / 100;
  const date = String(dateRaw || '');
  if (!Number.isFinite(newAmount) || newAmount <= 0) return { win: null, reason: 'amount' };
  if (newAmount >= current) return { win: null, reason: 'not-lower' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayISO()) return { win: null, reason: 'date' };
  const store = negotiateStore(state);
  if (store.originals[billId] === undefined) store.originals[billId] = current;
  const win = { id: uid('win'), billId, oldAmount: current, newAmount, date };
  store.wins.push(win);
  bill.amount = newAmount;
  const policy = (state.cover || []).find((p) => p.billId === billId);
  if (policy) policy.premium = newAmount;
  state.sample = false;
  return { win, reason: '' };
}

// Remove a win. The bill goes back to the newest win still standing
// for it — or to the price it had before any win, when none is left.
export function deleteNegotiateWin(state, winId) {
  const store = negotiateStore(state);
  const win = store.wins.find((w) => w.id === winId);
  if (!win) return false;
  store.wins = store.wins.filter((w) => w.id !== winId);
  const bill = (state.bills || []).find((b) => b.id === win.billId);
  const remaining = store.wins.filter((w) => w.billId === win.billId).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const backTo = remaining.length ? remaining[remaining.length - 1].newAmount : store.originals[win.billId];
  if (bill && typeof backTo === 'number') {
    bill.amount = backTo;
    const policy = (state.cover || []).find((p) => p.billId === win.billId);
    if (policy) policy.premium = backTo;
  }
  if (!remaining.length) delete store.originals[win.billId];
  state.sample = false;
  return true;
}

export function renderNegotiate(state, root) {
  const items = negotiateTargets(state);
  const won = negotiateWon(state);
  const totalMo = Math.round(items.reduce((a, x) => a + x.current, 0) * 100) / 100;
  const tableMo = Math.round(items.reduce((a, x) => a + x.saveMo, 0) * 100) / 100;
  const tableYr = Math.round(tableMo * 12 * 100) / 100;
  const nextRenewal = items.filter((x) => x.days !== null && x.days >= 0).sort((a, b) => a.days - b.days)[0] || null;
  const biggest = items[0] || null;
  const latestWin = negotiateStore(state).wins.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).pop() || null;
  const latestWinBill = latestWin ? (state.bills || []).find((b) => b.id === latestWin.billId) : null;
  const today = todayISO();

  const sortBtn = (mode, label) => '<button type="button" class="btn small' + (negSort === mode ? ' primary' : ' ghost') + '" data-neg-sort="' + mode + '"' + (negSort === mode ? ' aria-pressed="true"' : '') + '>' + label + '</button>';

  const focus = takeNegotiateFocus();
  const cards = items.map((item) => {
    const { bill, policy, current, target, saveMo, saveYr, lastYear, risePct, renewal, days } = item;
    const isFocus = focus === bill.id;
    const anchor = item.isInsurance
      ? 'Last year the same cover cost ' + money(lastYear) + ' a month — up ' + Math.abs(risePct).toFixed(1) + '% (' + money(Math.abs(current - lastYear)) + ' a month). The ask is last year\u2019s price back.'
      : 'No rise on record for this one — the ask is a 10% loyalty discount, the household\u2019s own decision, not a price another shop charges.';
    const when = item.isInsurance
      ? (days !== null && days >= 0 ? 'Renews ' + fmtDate(renewal) + ' — ' + days + ' day' + (days === 1 ? '' : 's') + ' from now. Call before then, while there is still time to switch.' : 'Renewal ' + fmtDate(renewal) + ' has passed — call now and ask for the new price from the next bill.')
      : 'Rolling monthly bill — no renewal date. Call any time; the saving starts on the next bill.';
    const script = negotiateScriptLines(state, bill.id).map((line) => '<p style="margin:0 0 8px">' + esc(line) + '</p>').join('');
    const winRows = item.wins.length
      ? '<ul>' + item.wins.map((w) => '<li><b>' + money(w.oldAmount) + ' → ' + money(w.newAmount) + ' a month</b> — won ' + fmtDate(w.date) + ', ' + money(Math.round((w.oldAmount - w.newAmount) * 100) / 100) + ' a month, ' + money(Math.round((w.oldAmount - w.newAmount) * 12 * 100) / 100) + ' a year. <button type="button" class="btn small plain" data-neg-win-del="' + w.id + '">Remove this win</button></li>').join('') + '</ul>'
      : '<p class="muted small">No win logged on this one yet — the first call is still to come.</p>';
    return '<div class="card" id="neg-card-' + esc(bill.id) + '"' + (isFocus ? ' style="outline:3px solid #2f6fed; outline-offset:2px"' : '') + '><div class="bar-top"><span><b>' + esc(bill.name) + '</b> <span class="muted">· due day ' + bill.day + ' · ' + (bill.autoPay ? 'direct debit' : 'paid by hand') + '</span></span><span class="pill">' + (item.isInsurance ? 'Insurance' : 'Monthly bill') + '</span></div>'
      + (isFocus ? '<p style="margin:12px 0 0"><span class="pill">Opened from the Cover check countdown — this is the script for this policy ↓</span></p>' : '')
      + '<p style="margin:8px 0">Now <b>' + money(current) + ' a month</b> · ' + money(current * 12) + ' a year. Ask for <b>' + money(target) + ' a month</b> — save <b>' + money(saveMo) + ' a month, ' + money(saveYr) + ' a year</b> if it lands.</p>'
      + '<p class="muted small" style="margin:0 0 8px">' + esc(anchor) + ' ' + esc(when) + (policy ? ' <a href="#/cover">See the policy on Cover check →</a>' : ' <a href="#/bills">See it on the Bills page →</a>') + '</p>'
      + '<div class="neg-script">' + script + '</div>'
      + '<p class="chip-row" style="margin:12px 0 0"><button type="button" class="btn small" data-neg-copy="' + bill.id + '">Copy this script</button></p>'
      + '<h3 style="margin:14px 0 4px">Log a win</h3>'
      + '<p class="muted small" style="margin:0 0 8px">The call worked — write down the new price and the date. The bill (and the cover policy, for the insurances) moves to it at once, so every page agrees.</p>'
      + '<div class="form-row"><label>New price a month ($) <input id="neg-new-' + bill.id + '" type="number" min="0.01" step="0.01" placeholder="' + target.toFixed(2) + '"></label>'
      + '<label>Date of the call <input id="neg-date-' + bill.id + '" type="date" value="' + today + '"></label></div>'
      + '<p class="form-error" id="neg-err-' + bill.id + '" hidden></p>'
      + '<p style="margin:8px 0 0"><button type="button" class="btn primary" data-neg-save="' + bill.id + '">Log this win</button></p>'
      + '<h3 style="margin:14px 0 4px">Wins on this bill</h3>' + winRows + '</div>';
  }).join('');

  root.innerHTML =
    '<div class="page-head"><div><h1>Negotiate bills</h1><p class="muted">Six bills, six phone calls, one script each — written from the numbers this household actually pays. A call that works is logged below, and the new price lands on the Bills page and the Cover check at once.</p></div>'
    + '<div><a class="btn ghost" href="#/cover">Cover check →</a></div></div>'
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi"><div class="kpi-label">Renegotiable every month</div><div class="kpi-value num">' + money(totalMo) + '</div><div class="kpi-sub">' + items.length + ' bills a call can move — insurance, fibre, phones, streaming, gym</div></div>'
    + '<div class="card kpi"><div class="kpi-label">On the table if every ask lands</div><div class="kpi-value num">' + money(tableYr) + '</div><div class="kpi-sub">' + money(tableMo) + ' a month — ' + (biggest ? 'biggest single ask is ' + esc(biggest.bill.name) + ' at ' + money(biggest.saveYr) + ' a year' : 'no bills to ask about') + '</div></div>'
    + '<div class="card kpi ' + (won.perMo > 0 ? 'good' : '') + '"><div class="kpi-label">Already won</div><div class="kpi-value num">' + money(won.perYr) + '</div><div class="kpi-sub">' + money(won.perMo) + ' a month across ' + won.wins + ' win' + (won.wins === 1 ? '' : 's') + (latestWin && latestWinBill ? ' — latest: ' + esc(latestWinBill.name) + ' came down ' + money(Math.round((latestWin.oldAmount - latestWin.newAmount) * 100) / 100) + ' a month in ' + monthLabel(latestWin.date.slice(0, 7)) : ' — log the first win below and this card starts counting') + '</div></div>'
    + '<div class="card kpi ' + (nextRenewal && nextRenewal.days <= 30 ? 'warn' : '') + '"><div class="kpi-label">Next renewal to call before</div><div class="kpi-value num">' + (nextRenewal ? nextRenewal.days + ' days' : '—') + '</div><div class="kpi-sub">' + (nextRenewal ? esc(nextRenewal.bill.name) + ' — ' + fmtDate(nextRenewal.renewal) + ', ' + money(nextRenewal.saveYr) + ' a year on the table' : 'No insurance renewal coming up') + '</div></div>'
    + '</div>'
    + '<div class="card" style="margin-bottom:16px"><h2>How the ask works</h2>'
    + '<p class="muted" style="margin-top:0">Two rules, and nothing else. <b>Insurance asks for last year\u2019s price back</b> — the premium rose and nothing about the household changed, so the rise itself is the argument. <b>Everything else asks for a 10% loyalty discount</b> — a round ask the household chose, not a price another provider charges, because this app holds no other provider\u2019s prices. Rent, utilities and school fees are not here: no phone call moves them. Call the soonest renewal first, read the script as written — it already has your figures in it — and log the win the same day, while the number is fresh.</p>'
    + '<p class="muted small" style="margin:0">Sort: ' + sortBtn('saving', 'Biggest saving first') + ' ' + sortBtn('renewal', 'Soonest renewal first') + '</p></div>'
    + '<div class="grid two-even">' + cards + '</div>'
    + '<p class="muted small" style="margin-top:12px">Negotiating is a planning view, not a promise — a provider can say no, and the saving only counts once the new price is on a bill. The script never quotes another provider\u2019s price, because this household holds none; the ask stands on its own numbers.</p>';
  if (focus) {
    const el = document.querySelector('#neg-card-' + focus);
    if (el) el.scrollIntoView({ block: 'start' });
  }
}
