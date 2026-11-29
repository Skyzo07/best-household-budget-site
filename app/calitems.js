// Hearth & Home Budget — planned vs actual by item (v70): the
// reconciliation card's month totals, broken down to the single
// charge. Every row is one planned bill or subscription renewal,
// ranked by how far what Transactions actually charged sits
// from what the calendar booked for it. Nothing is typed in by
// hand: the rows come from the reconciliation's own matching
// (calReconData's per-item aggregates), so an edited bill, rule
// or transaction moves this table at once. Set-asides, auto-save
// runs and the debt payment are left out on purpose — they are
// money moved, not spending, and never appear in Transactions
// by design, so they are not mismatches. Lazy-loaded: it only
// loads when the Money calendar opens, so it never touches the
// first load.
//
// v75: the same card, cut by month. A picker (January–November
// 2026, default the anchor month, plus "All 2026") re-cuts the
// SAME per-item matching for the picked month only —
// monthItemRows re-runs the reconciliation's own rules
// (namesMatch, lump cover, paid record) on that month's events
// and transactions, and the numbers script proves it agrees
// with the reconciliation table for all 11 months, not just
// November. The picker lives in this module on purpose: the
// picked month is module state, so a calendar month-jump or a
// live re-render leaves the card pinned at the picked month,
// and main.js — a first-load file, with the dossier 19 B from
// its text cap — is never touched.
import { money, signedDiff, monthLabel, monthTransactions } from './data.js';
import { calReconData } from './calrecon.js';
import { calendarEvents } from './calendar.js';

// The month this card is cut to: '' means the anchor month
// (November 2026), a 'YYYY-MM' key means that month, 'all'
// means the v70 yearly table. Module state, not sample state —
// it never reaches the saved data, and it survives re-renders.
let pickedMonth = '';
let lastState = null;
export function setCalItemsMonth(v) { pickedMonth = v || ''; }
export function calItemsMonth() { return pickedMonth; }

// The picker is a plain <select> inside this card's own slot,
// so this module listens for its change itself — the same
// slot-refill the other pickers get from main.js, without
// growing a first-load file. Guarded for node, where there is
// no document: the numbers script drives the picker through
// setCalItemsMonth instead.
if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    if (e && e.target && e.target.id === 'cal-items-month') {
      pickedMonth = e.target.value || '';
      const slot = document.querySelector('#cal-items-slot');
      if (slot && lastState) slot.innerHTML = calItemsHTML(lastState);
    }
  });
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "January, February, March, August" → "January–March, August".
// Consecutive runs collapse to a range; the rest are listed.
function monthRanges(names) {
  const idx = [...new Set((names || []).map((n) => MONTHS.indexOf(n)).filter((i) => i >= 0))].sort((a, b) => a - b);
  if (!idx.length) return '';
  const runs = [];
  let start = idx[0], prev = idx[0];
  for (let i = 1; i <= idx.length; i++) {
    if (idx[i] === prev + 1) { prev = idx[i]; continue; }
    runs.push(start === prev ? MONTHS[start] : MONTHS[start] + '–' + MONTHS[prev]);
    start = idx[i]; prev = idx[i];
  }
  if (runs.length === 1) return runs[0];
  return runs.slice(0, -1).join(', ') + ' and ' + runs[runs.length - 1];
}

function listJoin(names) {
  const n = names || [];
  if (n.length === 0) return '';
  if (n.length === 1) return n[0];
  return n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
}

// Which lump a bill's amount could be hiding inside — the same
// mapping the reconciliation uses (calrecon.js billLumpCategory).
function lumpCategory(label) {
  const l = String(label || '').toLowerCase();
  if (l.includes('electricity') || l.includes('water')) return 'utilities';
  if (l.includes('school fees')) return 'kids';
  return null;
}

// The month's lump total for a category, from the transactions
// themselves — "Utilities — May" is one line, $189.00.
function lumpTotalFor(state, key, cat) {
  const want = ' — ' + monthLabel(key).split(' ')[0];
  return r2((state.transactions || []).filter((t) => t.kind === 'expense' && String(t.date || '').slice(0, 7) === key && t.category === cat && String(t.description || '').endsWith(want)).reduce((a, t) => a + t.amount, 0));
}

// Two names are the same charge when one is the other, one starts
// the other, or they share the text before ' — ' — the same rule
// the reconciliation uses, so a month cut can never match a
// charge the reconciliation would not match (and the lumps,
// "Utilities — January", share nothing with a bill name).
function namesMatch(a, b) {
  const x = String(a || '').trim().toLowerCase();
  const y = String(b || '').trim().toLowerCase();
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.startsWith(y) || y.startsWith(x)) return true;
  const fx = x.split(' — ')[0];
  const fy = y.split(' — ')[0];
  return fx !== '' && fx === fy;
}

// A lump transaction ends with its own month's name —
// "Utilities — January", "Kids — January". September–November
// are itemised, so no transaction there is a lump.
function isLumpTxn(t, key) {
  return String(t.description || '').endsWith(' — ' + monthLabel(key).split(' ')[0]);
}

// One month's planned-vs-actual by item, re-cut from the same
// matching the reconciliation runs: the month's own planned
// events (the anchor month's plan, as the reconciliation pins
// it) against the month's own expense transactions, with the
// same lump cover for unmatched bills. The month's rows sum to
// the reconciliation row's bills-plus-renewals, and the eleven
// months sum to the yearly items — both proved in the numbers
// script, so the card can never drift from the table above it.
export function monthItemRows(state, d, key) {
  const pinned = { ...state, currentMonth: d.anchor };
  const evs = calendarEvents(pinned, key);
  const txs = monthTransactions(state, key).filter((x) => x.kind === 'expense');
  const used = new Set();
  const map = {};
  function itemFor(label, kind) {
    const display = String(label || '').replace(/ renews$/, '');
    const k = display.toLowerCase();
    if (!map[k]) map[k] = { label: display, kind, planned: 0, matched: 0, inLumps: 0, nowhere: 0, diffs: [] };
    return map[k];
  }
  const pnr = [];
  for (const e of evs) {
    if (e.amount === null || e.amount >= 0) continue;
    if (e.kind !== 'bill' && e.kind !== 'sub') continue;
    const amt = -e.amount;
    const idx = txs.findIndex((x, i) => !used.has(i) && namesMatch(x.description, e.label));
    if (idx >= 0) {
      used.add(idx);
      const it = itemFor(e.label, e.kind);
      it.planned = r2(it.planned + amt);
      it.matched = r2(it.matched + txs[idx].amount);
      if (Math.abs(r2(amt - txs[idx].amount)) > 0.004) it.diffs.push({ planned: amt, actual: txs[idx].amount, diff: r2(amt - txs[idx].amount) });
    } else if (e.kind === 'sub') {
      const it = itemFor(e.label, 'sub');
      it.planned = r2(it.planned + amt);
      it.nowhere = r2(it.nowhere + amt);
    } else {
      pnr.push({ label: e.label, amount: amt, cover: 0, nowhere: amt });
    }
  }
  // Lump cover, in event order, exactly as the reconciliation
  // allocates it: an unmatched lump absorbs unmatched bills of
  // its own category, up to its amount.
  const lumpByCat = {};
  txs.forEach((x, i) => {
    if (!used.has(i) && isLumpTxn(x, key)) lumpByCat[x.category] = r2((lumpByCat[x.category] || 0) + x.amount);
  });
  const left = { ...lumpByCat };
  for (const e of pnr) {
    const cat = lumpCategory(e.label);
    if (!cat || !(left[cat] > 0)) continue;
    e.cover = Math.min(e.amount, left[cat]);
    left[cat] = r2(left[cat] - e.cover);
    e.nowhere = r2(e.amount - e.cover);
  }
  for (const e of pnr) {
    const it = itemFor(e.label, 'bill');
    it.planned = r2(it.planned + e.amount);
    it.inLumps = r2(it.inLumps + e.cover);
    it.nowhere = r2(it.nowhere + e.nowhere);
  }
  return Object.values(map).map((it) => ({
    label: it.label, kind: it.kind,
    planned: it.planned, matched: it.matched, inLumps: it.inLumps, nowhere: it.nowhere,
    actual: r2(it.matched + it.inLumps), gap: r2(it.planned - it.matched - it.inLumps),
    diffs: it.diffs,
  }));
}

// Why one item's gap in one month is what it is, in plain words.
// The paid record only speaks where it covers the month at all —
// the reconciliation's splitApplies gate — so an early month
// never calls a bill "still to pay" on a record that starts in
// September.
function monthItemWhy(it, row, short) {
  const parts = [];
  for (const df of it.diffs) {
    if (df.diff < 0) parts.push('charged ' + money(-df.diff) + ' more than planned (planned ' + money(df.planned) + ', charged ' + money(df.actual) + ')');
    else if (df.diff > 0) parts.push('charged ' + money(df.diff) + ' less than planned (planned ' + money(df.planned) + ', charged ' + money(df.actual) + ')');
  }
  if (it.inLumps > 0.004) {
    parts.push(money(it.inLumps) + ' attributed inside the ' + short + ' ' + (lumpCategory(it.label) || '') + ' lump — the lumps are unnamed, so this is an attribution, not a proven match');
  }
  if (it.nowhere > 0.004) {
    if (it.kind === 'sub') parts.push('no transaction ever charges it — renewals never appear in Transactions');
    else if (it.matched === 0 && it.inLumps === 0) parts.push('no transaction charges it in ' + short);
    else parts.push(money(it.nowhere) + ' with no charge in ' + short + (it.inLumps > 0 ? ', where the lump covers only ' + money(it.inLumps) + ' of the ' + money(it.planned) : ''));
  }
  if (it.kind === 'bill' && row.splitApplies && it.nowhere > 0.004) {
    if (row.stillNames.some((n) => n.startsWith(it.label + ' '))) parts.push('still to pay in ' + short + ' — the bill record does not mark it paid');
    else if (row.paidNames.some((n) => n.startsWith(it.label + ' '))) parts.push('marked paid, but no transaction records the payment');
  }
  if (it.planned === 0) parts.push('not booked in ' + short + ' — no charge was planned, so there is nothing to match');
  else if (it.gap === 0 && it.matched > 0) parts.push('charged ' + money(it.matched) + ', exactly as planned');
  return parts.length ? parts.join(' · ') : 'Planned and charged agree exactly.';
}

// The month picker: every month the reconciliation covers, plus
// "All 2026" for the v70 yearly table. The select is capped at
// the card's width so it cannot overflow a phone.
function pickerHTML(d, picked) {
  const opts = ['<option value="all"' + (picked === 'all' ? ' selected' : '') + '>All 2026</option>']
    .concat(d.rows.map((r) => '<option value="' + r.key + '"' + (picked === r.key ? ' selected' : '') + '>' + esc(r.label) + '</option>')).join('');
  return '<p style="margin:8px 0 0"><label for="cal-items-month"><b>Month:</b> </label><select id="cal-items-month" style="max-width:100%">' + opts + '</select> <span class="muted small">Cut the table below to one month, or keep the whole year.</span></p>';
}

// One month's card, cut from the same matching as the
// reconciliation table above it. The headline is the month's
// own reconciliation row — planned out, actually spent, gap —
// and the item rows are that month's bills and renewals only,
// every charge the year knows, ranked by |gap|, with $0.00
// planned where the month books nothing for it.
function monthlyItemsHTML(state, d, row) {
  const monthRows = monthItemRows(state, d, row.key);
  const byLabel = {};
  for (const it of monthRows) byLabel[it.label.toLowerCase()] = it;
  // Every charge the year knows, so a charge the month does not
  // book still shows — at $0.00 planned, never an invented
  // figure (Amazon Prime renews in January only; in every other
  // month it is $0.00 here).
  const all = (d.items || []).filter((it) => it.kind === 'bill' || it.kind === 'sub').map((yr) => {
    const m = byLabel[yr.label.toLowerCase()];
    return m || { label: yr.label, kind: yr.kind, planned: 0, matched: 0, inLumps: 0, nowhere: 0, actual: 0, gap: 0, diffs: [] };
  }).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || a.label.localeCompare(b.label));
  const sum = (f) => r2(all.reduce((a, it) => a + f(it), 0));
  const totPlanned = sum((it) => it.planned);
  const totActual = sum((it) => it.actual);
  const totGap = sum((it) => it.gap);
  const plannedNotRecorded = r2(row.setAside + row.autosave + row.debt + row.subs + row.billsNowhere);
  const exact = all.filter((it) => it.planned > 0 && it.gap === 0);
  const rows = all.map((it, i) => {
    const link = itemLink(it);
    const actualNote = it.inLumps > 0.004
      ? '<br><span class="muted small">matched ' + money(it.matched) + ' + ' + money(it.inLumps) + ' inside lumps</span>'
      : '';
    return '<tr><td style="text-align:left"><b>#' + (i + 1) + ' ' + esc(it.label) + '</b>' + (it.kind === 'sub' ? ' <span class="muted small">renewal</span>' : '') + '</td>'
      + '<td class="amount">' + money(it.planned) + '</td>'
      + '<td class="amount">' + money(it.actual) + actualNote + '</td>'
      + '<td class="amount"><b>' + signedDiff(it.gap) + '</b></td>'
      + '<td style="text-align:left"><span class="muted small">' + monthItemWhy(it, row, row.short) + '</span></td>'
      + '<td><a class="btn small ghost" href="' + link.href + '">' + link.text + '</a></td></tr>';
  }).join('');
  const topAnp = row.anpAll.slice(0, 3).map((c) => c.cat + ' ' + money(c.amount)).join(', ');
  const stillLine = row.splitApplies
    ? 'Of the ' + money(row.billsNowhere) + ' of bills with no transaction, <b>' + money(row.stillToPay) + ' is still to pay</b> (' + row.stillNames.map((n) => esc(n)).join(', ') + ') and <b>' + money(row.paidUnrec) + ' is marked paid with no transaction</b> (' + row.paidNames.map((n) => esc(n)).join(', ') + ').'
    : 'The bill record does not cover ' + esc(row.short) + ' well enough to split the ' + money(row.billsNowhere) + ' of bills with no transaction into still-to-pay and paid-but-unrecorded — it only starts in September, with rent alone.';
  const sf = all.find((it) => it.label.toLowerCase().includes('school fees'));
  const sfLine = sf
    ? (sf.inLumps > 0.004
      ? 'School fees in ' + esc(row.short) + ': ' + money(sf.inLumps) + ' attributed inside the ' + esc(row.short) + ' kids lump and ' + money(sf.nowhere) + ' nowhere — the lump is one unnamed line, so the ' + money(sf.inLumps) + ' is an attribution, not a proven match, and this month cannot say whether the kids lump IS a school-fee payment.'
      : (sf.matched > 0
        ? 'School fees in ' + esc(row.short) + ' are the exception: the ' + money(sf.matched) + ' charge is matched by name, on the record — but the ' + money(d.schoolFees.inLumps) + ' inside the ' + listJoin(d.schoolFees.lumpMonths) + ' kids lumps stays an attribution, never a proven match, because those lumps are unnamed single lines.'
        : 'School fees in ' + esc(row.short) + ': ' + money(sf.nowhere) + ' nowhere, no lump to hide in — booked every month, charged once all year.'))
    : '';
  const priceLine = Math.abs(row.priceDrift) <= 0.004
    ? esc(row.short) + '’s planned prices agree with the bill history exactly — no bill’s price changed inside the year for this month.'
    : esc(row.short) + '’s planned prices run ' + money(row.priceDrift) + ' against the bill history — the plan uses today’s prices, the history uses the price that applied then.';
  const exactLine = exact.length
    ? '<p>Agree to the cent in ' + esc(row.short) + ': ' + exact.map((it) => '<b>' + esc(it.label) + '</b> ' + money(it.planned)).join('; ') + '.</p>'
    : '';
  return '<div class="card" id="cal-items-card" style="margin-top:16px"><h2>Planned vs actual by item — where the plan and the record part ways</h2>'
    + pickerHTML(d, row.key)
    + '<p class="muted small" style="margin-top:8px">' + esc(row.label) + ', cut from the same matching as the reconciliation table above — the month’s own planned events against the month’s own transactions. A positive gap is money the plan books that the record never shows leaving; a negative gap is a bill charged more than the plan prices it.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Planned out — ' + esc(row.short) + '</div><div class="kpi-value num">' + money(row.plannedOut) + '</div><div class="kpi-sub">' + row.events + ' planned events</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Actually spent — ' + esc(row.short) + '</div><div class="kpi-value num">' + money(row.actualOut) + '</div><div class="kpi-sub">what Transactions records</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Gap — plan over actual</div><div class="kpi-value num">' + money(row.variance) + '</div><div class="kpi-sub">planned ' + money(row.plannedOut) + ' − spent ' + money(row.actualOut) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Matched in both</div><div class="kpi-value num">' + money(row.matchedTotal) + '</div><div class="kpi-sub">charged exactly as booked, by name</div></div>'
    + '</div>'
    + '<p>The gap is <b>' + money(plannedNotRecorded) + ' the plan books but the record never shows leaving</b> (set-asides ' + money(row.setAside) + ' + auto-save ' + money(row.autosave) + ' + the debt payment ' + money(row.debt) + ' + renewals ' + money(row.subs) + ' + bills with no transaction ' + money(row.billsNowhere) + '), minus <b>' + money(row.anpRest) + ' of spending the plan never books</b>' + (topAnp ? ' (mostly ' + esc(topAnp) + ')' : '') + ', plus ' + signedDiff(row.matchedDiff) + ' of matched bills priced differently — ' + money(row.setAside) + ' + ' + money(row.autosave) + ' + ' + money(row.debt) + ' + ' + money(row.subs) + ' + ' + money(row.billsNowhere) + ' − ' + money(row.anpRest) + ' + ' + signedDiff(row.matchedDiff) + ' = <b>' + money(row.variance) + '</b>, the reconciliation row’s own figure. ' + stillLine + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Item</th><th class="amount">Planned</th><th class="amount">Actually charged</th><th class="amount">Gap</th><th style="text-align:left">What the gap is</th><th></th></tr></thead><tbody>'
    + rows
    + '<tr><td style="text-align:left"><b>All ' + all.length + ' charges</b></td><td class="amount"><b>' + money(totPlanned) + '</b></td><td class="amount"><b>' + money(totActual) + '</b></td><td class="amount"><b>' + signedDiff(totGap) + '</b></td><td style="text-align:left"><span class="muted small">bills and renewals in ' + esc(row.short) + ' — the item gap ' + money(totGap) + ' is the bills nowhere ' + money(row.billsNowhere) + ' + renewals nowhere ' + money(row.subs) + ' + priced differently ' + signedDiff(row.matchedDiff) + ', and it reconciles with the month table above: ' + money(totGap) + ' + set-asides ' + money(row.setAside) + ' + auto-save ' + money(row.autosave) + ' + debt ' + money(row.debt) + ' − unplanned ' + money(row.anpRest) + ' = ' + money(row.variance) + '</span></td><td></td></tr>'
    + '</tbody></table></div>'
    + exactLine
    + '<h3 style="margin-top:16px">What this month cannot prove</h3><ul>'
    + '<li><b>The lump attributions are attributions, not matches.</b> ' + sfLine + '</li>'
    + '<li><b>Renewals never appear in Transactions.</b> ' + money(row.subs) + ' of renewals are planned in ' + esc(row.short) + ' and $0.00 is ever charged for one. The matching cannot say whether the renewals are paid from an account Transactions does not cover, or simply never recorded as charges — either way, the Subscriptions page is the only record of them.</li>'
    + '<li><b>Planned prices are today’s prices.</b> ' + priceLine + '</li>'
    + '<li><b>A month cut cannot prove a yearly pattern.</b> An item at $0.00 planned was simply not booked in ' + esc(row.short) + ' — each bill runs on its own rhythm (Amazon Prime renews in January only), and a $0.00 here is not a missing charge, only a month with nothing booked.</li>'
    + '</ul>'
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/bills">Bills →</a> <a class="btn ghost" href="#/subscriptions">Subscriptions →</a> <a class="btn ghost" href="#/bigbuys">Big purchases →</a> <a class="btn ghost" href="#/transactions">Transactions →</a></p></div>';
}

// Why this item's gap is what it is, in plain words. A gap is
// plan minus actual: positive is money the plan books that the
// record never shows leaving, negative is a bill charged more
// than the plan prices it. The parts, in order: the months the
// bill was charged differently from the plan; the part hiding
// inside the monthly lumps (an attribution, never a proven
// match — the lumps are unnamed single lines); the part sitting
// in months with no charge at all; and what the bill's own paid
// record says, where the record covers the month at all.
function itemWhy(it, state, rows) {
  const parts = [];
  for (const d of it.diffs) {
    if (d.diff < 0) parts.push(esc(d.short) + ' charged ' + money(-d.diff) + ' more than planned (planned ' + money(d.planned) + ', charged ' + money(d.actual) + ')');
    else if (d.diff > 0) parts.push(esc(d.short) + ' charged ' + money(d.diff) + ' less than planned (planned ' + money(d.planned) + ', charged ' + money(d.actual) + ')');
  }
  if (it.inLumps > 0.004) {
    const cat = lumpCategory(it.label);
    const range = monthRanges(it.lumpMonths);
    parts.push(money(it.inLumps) + ' attributed inside the ' + (range || listJoin(it.lumpMonths)) + ' ' + (cat || '') + ' lump' + (it.lumpMonths.length === 1 ? '' : 's') + ' — the lumps are unnamed, so this is an attribution, not a proven match');
  }
  const full = (it.monthDetail || []).filter((m) => m.nowhere >= m.planned - 0.004);
  const partial = (it.monthDetail || []).filter((m) => m.nowhere > 0.004 && m.nowhere < m.planned - 0.004);
  if (it.nowhere > 0.004) {
    if (full.length === it.months && it.matched === 0 && it.inLumps === 0) {
      // Subscriptions get their own sentence below, so this
      // branch says it only for bills.
      if (it.kind !== 'sub') parts.push(it.months === 1 ? 'no transaction charges it' : 'no transaction charges it in any of the ' + it.months + ' months');
    } else {
      if (full.length) {
        const fullAmt = r2(full.reduce((a, m) => a + m.nowhere, 0));
        parts.push(money(fullAmt) + ' in ' + full.length + (full.length === 1 ? ' month' : ' months') + ' with no charge at all (' + monthRanges(full.map((m) => m.short)) + ')');
      }
      for (const p of partial) {
        const cat = lumpCategory(it.label);
        const key = rows.find((r) => r.short === p.short);
        const lump = key && cat ? lumpTotalFor(state, key.key, cat) : 0;
        parts.push(money(p.nowhere) + ' more in ' + esc(p.short) + ', where the ' + (cat || '') + ' lump' + (lump > 0 ? ' (' + money(lump) + ')' : '') + ' covers only ' + money(p.cover) + ' of the ' + money(p.planned));
      }
    }
  }
  // What the bill's own paid record says. The record only
  // covers September onward (rent alone in September), so for
  // the early months it says nothing at all — the sentence
  // names the months it does cover, nothing more.
  if (it.kind === 'bill') {
    const b = (state.bills || []).find((x) => x.name === it.label);
    if (b && (b.paidMonths || []).length) {
      // The record stores months newest-first (November, October)
      // — sort them oldest-first so the sentence reads in order.
      const names = [...(b.paidMonths || [])].sort().map((k) => monthLabel(k).split(' ')[0]);
      parts.push('the bill record marks it paid in ' + listJoin(names));
    }
  }
  if (it.kind === 'sub') {
    parts.push('no transaction ever charges it — renewals never appear in Transactions');
  }
  if (it.months === 1) parts.push('booked in one month only (' + esc(it.monthNames[0] || '') + ')');
  return parts.length ? parts.join(' · ') : 'Planned and charged agree exactly.';
}

function itemLink(it) {
  if (String(it.label).toLowerCase().includes('school fees')) return { href: '#/bigbuys', text: 'Big purchases →' };
  if (it.kind === 'sub') return { href: '#/subscriptions', text: 'Subscriptions →' };
  return { href: '#/bills', text: 'Bills →' };
}

export function calItemsHTML(state) {
  lastState = state;
  const d = calReconData(state);
  if (!d.anchor || !d.rows.length) {
    return '<div class="card" id="cal-items-card" style="margin-top:16px"><h2>Planned vs actual by item — where the plan and the record part ways</h2>'
      + '<p class="empty">No transactions are recorded yet, so no planned charge can be checked against what was actually charged. Add a transaction and this card fills in.</p></div>';
  }
  // The month cut (v75): the picker defaults to the anchor
  // month; "All 2026" falls through to the v70 yearly table
  // below, unchanged.
  const picked = pickedMonth || d.anchor;
  if (picked !== 'all') {
    const row = d.rows.find((r) => r.key === picked);
    if (row) return monthlyItemsHTML(state, d, row);
  }
  // Bills and renewals only. Set-asides, auto-save runs and the
  // debt payment are money moved, not spending — they never
  // appear in Transactions by design, so they are not
  // mismatches and are left out of this table.
  const charges = (d.items || []).filter((it) => it.kind === 'bill' || it.kind === 'sub');
  const mismatched = charges.filter((it) => Math.abs(it.gap) >= 0.005).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const exact = charges.filter((it) => Math.abs(it.gap) < 0.005);
  const sum = (f) => r2(charges.reduce((a, it) => a + f(it), 0));
  const totPlanned = sum((it) => it.planned);
  const totActual = sum((it) => it.actual);
  const totGap = sum((it) => it.gap);
  const totMatched = sum((it) => it.matched);
  const totInLumps = sum((it) => it.inLumps);
  const anchorRow = d.rows[d.rows.length - 1];
  const subs = charges.filter((it) => it.kind === 'sub');
  const subsPlanned = r2(subs.reduce((a, it) => a + it.planned, 0));

  const rows = mismatched.map((it, i) => {
    const link = itemLink(it);
    const actualNote = it.inLumps > 0.004
      ? '<br><span class="muted small">matched ' + money(it.matched) + ' + ' + money(it.inLumps) + ' inside lumps</span>'
      : '';
    return '<tr><td style="text-align:left"><b>#' + (i + 1) + ' ' + esc(it.label) + '</b>' + (it.kind === 'sub' ? ' <span class="muted small">renewal</span>' : '') + '</td>'
      + '<td class="amount">' + money(it.planned) + '</td>'
      + '<td class="amount">' + money(it.actual) + actualNote + '</td>'
      + '<td class="amount"><b>' + signedDiff(it.gap) + '</b></td>'
      + '<td style="text-align:left"><span class="muted small">' + itemWhy(it, state, d.rows) + '</span></td>'
      + '<td><a class="btn small ghost" href="' + link.href + '">' + link.text + '</a></td></tr>';
  }).join('');

  // The stall is the whole income gap: salaries land exactly
  // as planned every month, the stall landed twice all year.
  const stallPlanned = r2(d.rows.reduce((a, r) => a + r.stall.planned, 0));
  const stallActual = r2(d.rows.reduce((a, r) => a + r.stall.actual, 0));
  const stallShort = r2(stallPlanned - stallActual);
  const stallShortMonths = d.rows.filter((r) => r.stall.short > 0.004);
  const stallGroups = {};
  for (const r of stallShortMonths) {
    const k = money(r.stall.short);
    if (!stallGroups[k]) stallGroups[k] = [];
    stallGroups[k].push(r.short);
  }
  const stallLine = Object.entries(stallGroups).map(([amt, months]) => monthRanges(months) + ' ' + amt + ' short').join('; ');

  const exactLine = exact.length
    ? '<p>Agree to the cent: ' + exact.map((it) => '<b>' + esc(it.label) + '</b> ' + money(it.planned) + ' (' + it.months + ' × ' + money(r2(it.planned / it.months)) + ', matched by name every month)').join('; ') + '.</p>'
    : '';

  return '<div class="card" id="cal-items-card" style="margin-top:16px"><h2>Planned vs actual by item — where the plan and the record part ways</h2>'
    + pickerHTML(d, 'all')
    + '<p class="muted small" style="margin-top:0">Every bill and subscription renewal the calendar books, ranked by how far what Transactions actually charged sits from the plan. “Actually charged” is what matches the charge by name, plus what the monthly lumps can cover — the lumps are unnamed single lines, so the covered part is an attribution, not a proven match. A positive gap is money the plan books that the record never shows leaving; a negative gap is a bill charged more than the plan prices it. Set-asides (' + money(anchorRow.setAside) + ' a month), auto-save runs (' + money(anchorRow.autosave) + ' in ' + esc(anchorRow.short) + ') and the debt payment (' + money(anchorRow.debt) + ' a month) are money moved, not spending — they never appear in Transactions by design, so they are not mismatches and are left out of this table.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Mismatched items</div><div class="kpi-value num">' + mismatched.length + ' of ' + charges.length + '</div><div class="kpi-sub">bills and renewals, January to ' + esc(monthLabel(d.anchor).split(' ')[0]) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Planned — bills &amp; renewals</div><div class="kpi-value num">' + money(totPlanned) + '</div><div class="kpi-sub">' + charges.length + ' charges over ' + d.totals.months + ' months</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Actually charged</div><div class="kpi-value num">' + money(totActual) + '</div><div class="kpi-sub">matched ' + money(totMatched) + ' + ' + money(totInLumps) + ' inside lumps</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Gap — plan over actual</div><div class="kpi-value num">' + money(totGap) + '</div><div class="kpi-sub">bills nowhere ' + money(sum((it) => it.kind === 'bill' ? it.nowhere : 0)) + ' · renewals nowhere ' + money(subsPlanned) + ' · priced differently ' + signedDiff(sum((it) => it.matchedDiff)) + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Item</th><th class="amount">Planned</th><th class="amount">Actually charged</th><th class="amount">Gap</th><th style="text-align:left">What the gap is</th><th></th></tr></thead><tbody>'
    + rows
    + '<tr><td style="text-align:left"><b>All ' + charges.length + ' charges</b></td><td class="amount"><b>' + money(totPlanned) + '</b></td><td class="amount"><b>' + money(totActual) + '</b></td><td class="amount"><b>' + signedDiff(totGap) + '</b></td><td style="text-align:left"><span class="muted small">bills and renewals together — reconciles with the month table above: bills nowhere ' + money(sum((it) => it.kind === 'bill' ? it.nowhere : 0)) + ' + renewals nowhere ' + money(subsPlanned) + ' + priced differently ' + signedDiff(sum((it) => it.matchedDiff)) + '</span></td><td></td></tr>'
    + '</tbody></table></div>'
    + exactLine
    + '<h3 style="margin-top:16px">Income: the stall is the whole shortfall</h3>'
    + '<p>Planned income counts the $200.00 market stall every month — <b>' + money(stallPlanned) + '</b> over ' + d.totals.months + ' months. It actually brought in <b>' + money(stallActual) + '</b>: ' + esc(stallLine) + '. Salaries land exactly as planned every month, so the stall is the whole income gap — planned income ' + money(d.totals.plannedIn) + ' against ' + money(d.totals.actualIn) + ' actually received, <b>' + money(stallShort) + ' short</b>. <a class="btn small ghost" href="#/transactions">Transactions →</a></p>'
    + '<h3 style="margin-top:16px">What this table cannot prove</h3><ul>'
    + '<li><b>The lump attributions are attributions, not matches.</b> ' + money(totInLumps) + ' of charges sit inside the January–August lumps because each lump is big enough to contain them — “Utilities — January” is one $223.00 line, not an electricity bill and a water bill. The matching can say the bill fits inside the lump, never that it was paid out of it.</li>'
    + '<li><b>Renewals never appear in Transactions.</b> ' + money(subsPlanned) + ' of renewals are planned over the ' + d.totals.months + ' months and $0.00 is ever charged for one. The matching cannot say whether the renewals are paid from an account Transactions does not cover, or simply never recorded as charges — either way, the Subscriptions page is the only record of them.</li>'
    + '<li><b>Planned prices are today’s prices.</b> The internet was $89.00 until the October win, so January–September’s plan reads $10.00 light against the bill history — the reconciliation card above spells that out month by month.</li>'
    + '</ul>'
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/bills">Bills →</a> <a class="btn ghost" href="#/subscriptions">Subscriptions →</a> <a class="btn ghost" href="#/bigbuys">Big purchases →</a> <a class="btn ghost" href="#/transactions">Transactions →</a></p></div>';
}
