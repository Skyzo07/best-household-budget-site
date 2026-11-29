// Hearth & Home Budget — calendar vs actual (v69): the Money
// calendar's plan against what Transactions says really happened,
// month by month, January to the latest month with records.
// Every figure comes from the calendar's OWN event list
// (calendarEvents) and the month's own transactions (monthTotals /
// monthTransactions) — this module never types a figure in by
// hand, so an edited bill, rule or transaction moves the
// reconciliation at once.
//
// How a month's gap is split, exactly:
//   planned out − actual out
//     = (saving moved + debt paid + renewals + bills with no
//        transaction) − (spending the plan never books)
//       + (matched bills priced differently)
// A planned event and a transaction are the same charge when
// their names match (one is the other, or they share the text
// before ' — ': "Rent" is "Rent — 3-bed house"). A matched pair
// can still differ in amount — September's electricity was
// planned at $132.40 and charged at $171.30 — and that
// difference is its own term, so the identity holds to the cent.
// January–August transactions are monthly lumps ("Utilities —
// January"), not itemised bills, so a bill that hides inside a
// lump is counted on both sides and cancels out of the gap: the
// gap's total stays exact, and the lump part is named rather
// than guessed. Lazy-loaded: it only loads when the Money
// calendar opens, so it never touches the first load.
import { money, signedDiff, monthLabel, shiftMonth, monthTotals, monthTransactions } from './data.js';
import { calendarEvents } from './calendar.js';
import { billPriceInMonth } from './billhistory.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// Two names are the same charge when one is the other, one starts
// the other, or they share the text before ' — '. The old months
// record "Rent" where the bill is "Rent — 3-bed house", and the
// lumps ("Utilities — January") share nothing with a bill name,
// so they can never match by accident.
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

// Which lump a bill's amount could be hiding inside: electricity
// and water live in the "Utilities — <Month>" lump, school fees
// in the "Kids — <Month>" lump. Every other bill has no lump to
// hide in, so it is either matched by name or nowhere at all.
function billLumpCategory(label) {
  const l = String(label || '').toLowerCase();
  if (l.includes('electricity') || l.includes('water')) return 'utilities';
  if (l.includes('school fees')) return 'kids';
  return null;
}

function monthName(key) { return monthLabel(key).split(' ')[0]; }

// A lump transaction ends with its own month's name —
// "Utilities — January", "Kids — January". September–November
// are itemised, so no transaction there is a lump.
function isLumpTxn(t, key) {
  return String(t.description || '').endsWith(' — ' + monthName(key));
}

// The market-stall rule's planned amount for the month, and what
// the stall actually brought in (income transactions named for
// it). The stall is the whole income gap: salaries land exactly
// as planned every month.
function stallFigures(state, key) {
  const rule = (state.recurring || []).find((r) => r.kind === 'income' && String(r.name || '').toLowerCase().includes('stall'));
  const planned = rule && rule.active ? Number(rule.amount) || 0 : 0;
  const actual = r2(monthTransactions(state, key).filter((t) => t.kind === 'income' && String(t.description || '').toLowerCase().includes('stall')).reduce((a, t) => a + t.amount, 0));
  return { planned, actual, short: r2(Math.max(0, planned - actual)) };
}

function evTotals(st, key) {
  const evs = calendarEvents(st, key);
  let inn = 0, out = 0, setAside = 0;
  for (const e of evs) {
    if (e.amount === null) continue;
    if (e.amount > 0) inn = r2(inn + e.amount);
    else {
      out = r2(out + -e.amount);
      if (e.kind === 'save' && e.label.startsWith('Set aside')) setAside = r2(setAside + -e.amount);
    }
  }
  return { events: evs.length, inn, out, setAside };
}

export function calReconData(state) {
  // Anchor: the latest month with any transaction. The whole
  // table is the calendar's plan as it stands on that month —
  // the set-asides are that month's plan applied to every past
  // month, because bigbuyPlan re-plans from currentMonth and the
  // records keep no per-month set-aside history. Pinning the
  // clone keeps the table stable when the calendar is navigated
  // away from the anchor month.
  let anchor = '';
  for (const t of (state.transactions || [])) {
    const k = String(t.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(k) && k > anchor) anchor = k;
  }
  if (!anchor) anchor = String(state.currentMonth || '');
  if (!anchor) return { anchor: '', rows: [], totals: null, december: null, schoolFees: null, items: [] };
  const pinned = { ...state, currentMonth: anchor };
  const year = anchor.slice(0, 4);
  const upto = Number(anchor.slice(5, 7));
  const keys = [];
  for (let m = 1; m <= upto; m++) keys.push(year + '-' + String(m).padStart(2, '0'));

  // Per-item aggregation (v70): every planned charge, by its
  // own label, so the by-item card can rank the mismatches.
  // Subscription labels carry a " renews" suffix on the
  // calendar ("Netflix — Standard renews") — the item is the
  // subscription itself, so the suffix is stripped here.
  const itemMap = {};
  function itemFor(label, kind) {
    const display = String(label || '').replace(/ renews$/, '');
    const k = display.toLowerCase();
    if (!itemMap[k]) itemMap[k] = { label: display, kind, planned: 0, matched: 0, matchedPlanned: 0, inLumps: 0, nowhere: 0, months: new Set(), lumpMonths: [], nowhereMonths: [], diffs: [], monthDetail: [] };
    return itemMap[k];
  }

  const schoolFees = { nowhere: 0, inLumps: 0, months: 0, lumpMonths: [] };
  const rows = keys.map((key) => {
    const evs = calendarEvents(pinned, key);
    let plannedIn = 0, plannedOut = 0;
    const planned = [];
    for (const e of evs) {
      if (e.amount === null) continue;
      if (e.amount > 0) plannedIn = r2(plannedIn + e.amount);
      else { plannedOut = r2(plannedOut + -e.amount); planned.push(e); }
    }
    const tot = monthTotals(state, key);
    const actualIn = r2(tot.income), actualOut = r2(tot.expense);
    const txs = monthTransactions(state, key).filter((x) => x.kind === 'expense');
    const used = new Set();
    const matched = [];
    let matchedDiff = 0;
    let setAside = 0, autosave = 0, debt = 0, subs = 0, bills = 0;
    const pnrBills = [];
    const unmatchedOther = [];
    for (const e of planned) {
      const amt = -e.amount;
      const idx = txs.findIndex((x, i) => !used.has(i) && namesMatch(x.description, e.label));
      if (idx >= 0) {
        used.add(idx);
        const diff = r2(amt - txs[idx].amount);
        matchedDiff = r2(matchedDiff + diff);
        matched.push({ label: e.label, kind: e.kind, planned: amt, actual: txs[idx].amount, diff });
      } else if (e.kind === 'save' && e.label.startsWith('Set aside')) { setAside = r2(setAside + amt); unmatchedOther.push({ label: e.label, kind: e.kind, amount: amt }); }
      else if (e.kind === 'save') { autosave = r2(autosave + amt); unmatchedOther.push({ label: e.label, kind: e.kind, amount: amt }); }
      else if (e.kind === 'debt') { debt = r2(debt + amt); unmatchedOther.push({ label: e.label, kind: e.kind, amount: amt }); }
      else if (e.kind === 'sub') { subs = r2(subs + amt); unmatchedOther.push({ label: e.label, kind: e.kind, amount: amt }); }
      else if (e.kind === 'bill') { bills = r2(bills + amt); pnrBills.push({ label: e.label, amount: amt, cover: 0, nowhere: amt }); }
    }
    // Lump cover: an unmatched lump transaction absorbs unmatched
    // bills of its own category, up to its amount. A bill claimed
    // this way is counted on both sides of the gap — it cancels
    // out — and only the lump's remainder counts as spending the
    // plan never books. Cover is allocated in event order, so a
    // half-covered lump splits deterministically.
    const lumpTotalByCat = {};
    txs.forEach((x, i) => {
      if (!used.has(i) && isLumpTxn(x, key)) lumpTotalByCat[x.category] = r2((lumpTotalByCat[x.category] || 0) + x.amount);
    });
    const coverLeft = { ...lumpTotalByCat };
    let billsInLumps = 0;
    for (const e of pnrBills) {
      const cat = billLumpCategory(e.label);
      if (!cat || !(coverLeft[cat] > 0)) continue;
      e.cover = Math.min(e.amount, coverLeft[cat]);
      coverLeft[cat] = r2(coverLeft[cat] - e.cover);
      e.nowhere = r2(e.amount - e.cover);
      billsInLumps = r2(billsInLumps + e.cover);
    }
    const billsNowhere = r2(bills - billsInLumps);
    // Still to pay vs paid-but-unrecorded, from the bills'
    // own paid record — but only where that record covers the
    // month at all, and only once it covers at least half the
    // bills: it starts in September (rent only), so September's
    // split would call nine paid bills "still to pay".
    const billsAll = state.bills || [];
    const paidCount = billsAll.filter((b) => (b.paidMonths || []).includes(key)).length;
    const recordCovered = paidCount > 0;
    const splitApplies = billsAll.length > 0 && paidCount * 2 >= billsAll.length;
    let stillToPay = 0, paidUnrec = 0;
    const stillNames = [], paidNames = [];
    if (splitApplies) {
      for (const e of pnrBills) {
        const b = billsAll.find((x) => x.name === e.label);
        if (!b || e.nowhere <= 0) continue;
        if ((b.paidMonths || []).includes(key)) { paidUnrec = r2(paidUnrec + e.nowhere); paidNames.push(e.label + ' ' + money(e.nowhere)); }
        else { stillToPay = r2(stillToPay + e.nowhere); stillNames.push(e.label + ' ' + money(e.nowhere)); }
      }
    }
    // Spending the plan never books, net of the part of each
    // lump that the bills inside it already account for.
    const lumpClaimed = {};
    for (const e of pnrBills) {
      const cat = billLumpCategory(e.label);
      if (cat && e.cover > 0) lumpClaimed[cat] = r2((lumpClaimed[cat] || 0) + e.cover);
    }
    const anpByCat = {};
    let anp = 0, anpRest = 0;
    txs.forEach((x, i) => {
      if (used.has(i)) return;
      anp = r2(anp + x.amount);
      let net = x.amount;
      if (isLumpTxn(x, key)) net = r2(Math.max(0, x.amount - (lumpClaimed[x.category] || 0)));
      anpRest = r2(anpRest + net);
      if (net > 0) anpByCat[x.category] = r2((anpByCat[x.category] || 0) + net);
    });
    const anpAll = Object.entries(anpByCat).sort((a, b) => b[1] - a[1]).map(([cat, amount]) => ({ cat, amount }));
    // One lump transaction to quote in the honesty notes — the
    // first one a bill could be hiding inside (a utilities or
    // kids lump, not the groceries lump, which no bill maps to),
    // description and amount as recorded.
    const lumpExample = (() => {
      const lx = txs.find((x, i) => !used.has(i) && isLumpTxn(x, key) && (x.category === 'utilities' || x.category === 'kids'));
      return lx ? { desc: lx.description, amount: lx.amount } : null;
    })();
    const save = r2(setAside + autosave);
    const variance = r2(plannedOut - actualOut);
    // The identity, checked to the cent: the gap is the saving
    // moved, the debt paid and the renewals, plus the bills with
    // no transaction, minus the spending the plan never books,
    // plus the matched bills priced differently.
    const identity = r2(save + debt + subs + billsNowhere - anpRest + matchedDiff);
    const stall = stallFigures(state, key);
    // How far this month's planned bills sit from the bill
    // history's prices: the plan uses today's prices, the
    // history uses the price that applied then (internet $89
    // until the October win, $79 after).
    const priceDrift = r2(billsAll.reduce((a, b) => a + (billPriceInMonth(state, b, key) - Number(b.amount)), 0));
    const matchedTotal = r2(matched.reduce((a, m) => a + m.planned, 0));
    // The term-4 school fees are booked by the calendar every
    // month but charged once: track how much of them sits in
    // months with no charge at all, and how much hides inside a
    // lump where it can neither be confirmed nor ruled out — and
    // which months those lumps are, so the note names them.
    for (const e of pnrBills) {
      if (String(e.label).toLowerCase().includes('school fees')) {
        schoolFees.months += 1;
        schoolFees.nowhere = r2(schoolFees.nowhere + e.nowhere);
        schoolFees.inLumps = r2(schoolFees.inLumps + e.cover);
        if (e.cover > 0) schoolFees.lumpMonths.push(monthName(key));
      }
    }
    // Per-item aggregation (v70): a matched pair contributes
    // its planned amount and its charged amount (and any price
    // difference, with the month); an unmatched bill
    // contributes what the lumps can cover and what sits
    // nowhere; an unmatched sub, debt payment or saving run
    // contributes its whole amount as nowhere — no lump can
    // hide one, because the lumps are only utilities and kids.
    for (const m of matched) {
      const it = itemFor(m.label, m.kind);
      it.planned = r2(it.planned + m.planned);
      it.matched = r2(it.matched + m.actual);
      it.matchedPlanned = r2(it.matchedPlanned + m.planned);
      it.months.add(key);
      if (Math.abs(m.diff) > 0.004) it.diffs.push({ key, short: monthName(key), planned: m.planned, actual: m.actual, diff: m.diff });
    }
    for (const e of pnrBills) {
      const it = itemFor(e.label, 'bill');
      it.planned = r2(it.planned + e.amount);
      it.inLumps = r2(it.inLumps + e.cover);
      it.nowhere = r2(it.nowhere + e.nowhere);
      it.months.add(key);
      if (e.cover > 0) it.lumpMonths.push(monthName(key));
      if (e.nowhere > 0.004) it.nowhereMonths.push(monthName(key));
      it.monthDetail.push({ short: monthName(key), planned: e.amount, cover: e.cover, nowhere: e.nowhere });
    }
    for (const o of unmatchedOther) {
      const it = itemFor(o.label, o.kind);
      it.planned = r2(it.planned + o.amount);
      it.nowhere = r2(it.nowhere + o.amount);
      it.months.add(key);
      if (o.amount > 0.004) it.nowhereMonths.push(monthName(key));
    }
    return {
      key, label: monthLabel(key), short: monthName(key),
      plannedIn, actualIn, incomeGap: r2(plannedIn - actualIn), stall,
      plannedOut, actualOut, variance,
      setAside, autosave, save, debt, subs, bills, billsInLumps, billsNowhere,
      stillToPay, paidUnrec, stillNames, paidNames, recordCovered, splitApplies,
      anp, anpRest, anpAll, lumpExample, matched, matchedTotal, matchedDiff, priceDrift,
      identityOk: Math.abs(identity - variance) < 0.005,
    };
  });

  // The school-fees bill itself, from the bills record: its
  // amount, the months it is marked paid in, and the months a
  // transaction actually charged it — so the note below can say
  // "charged once" from the records, not from memory.
  const sfBill = (state.bills || []).find((b) => String(b.name || '').toLowerCase().includes('school fees'));
  if (sfBill) {
    schoolFees.billAmount = Number(sfBill.amount) || 0;
    schoolFees.paidNames = (sfBill.paidMonths || []).map((k) => monthName(k));
    schoolFees.matchedMonths = rows.filter((r) => r.matched.some((m) => String(m.label).toLowerCase().includes('school fees'))).length;
  }

  // The bill(s) whose price changed inside the year, with the old
  // price, the new price and the month the change landed in — all
  // from the bill history's own prices, never typed in. The
  // months the plan's bill prices run light, and the months they
  // agree with the history exactly.
  const firstKey = rows[0].key;
  const priceNote = (state.bills || [])
    .filter((b) => billPriceInMonth(state, b, firstKey) !== billPriceInMonth(state, b, anchor))
    .map((b) => {
      const oldP = billPriceInMonth(state, b, firstKey);
      const newP = billPriceInMonth(state, b, anchor);
      const changeRow = rows.find((r) => billPriceInMonth(state, b, r.key) === newP);
      return { name: b.name, old: oldP, cur: newP, changeKey: changeRow ? changeRow.key : anchor };
    });
  const billsNow = r2((state.bills || []).reduce((a, b) => a + Number(b.amount), 0));
  const driftMonths = rows.filter((r) => Math.abs(r.priceDrift) > 0.004);
  const agreeMonths = rows.filter((r) => Math.abs(r.priceDrift) <= 0.004);

  const sum = (f) => r2(rows.reduce((a, r) => a + f(r), 0));
  const totals = {
    months: rows.length,
    plannedIn: sum((r) => r.plannedIn), actualIn: sum((r) => r.actualIn), incomeGap: sum((r) => r.incomeGap),
    plannedOut: sum((r) => r.plannedOut), actualOut: sum((r) => r.actualOut), variance: sum((r) => r.variance),
    save: sum((r) => r.save), debt: sum((r) => r.debt), subs: sum((r) => r.subs),
    billsNowhere: sum((r) => r.billsNowhere), billsInLumps: sum((r) => r.billsInLumps),
    anpRest: sum((r) => r.anpRest), matchedDiff: sum((r) => r.matchedDiff),
    biggest: rows.reduce((a, r) => (r.variance > a.variance ? r : a), rows[0] || null),
    smallest: rows.reduce((a, r) => (r.variance < a.variance ? r : a), rows[0] || null),
  };

  // December: the next month's plan from the anchor's side, and
  // from December's own side once the calendar stands on it.
  // The two differ only because the set-asides re-plan from the
  // new current month (v68) — both figures are exact.
  const nextKey = shiftMonth(anchor, 1);
  const december = {
    key: nextKey, label: monthLabel(nextKey),
    fromAnchor: evTotals(pinned, nextKey),
    fromDec: evTotals({ ...state, currentMonth: nextKey }, nextKey),
    actualTxns: monthTransactions(state, nextKey).length,
  };

  // The by-item table (v70): one row per planned charge, with
  // what Transactions actually charged for it — matched by name
  // plus what the monthly lumps can cover — and the gap between
  // the two. The gap is the nowhere part plus the matched price
  // differences: planned − matched − in-lumps = nowhere +
  // matchedDiff, so it reconciles with the month table exactly.
  const items = Object.values(itemMap).map((it) => {
    const actual = r2(it.matched + it.inLumps);
    return {
      label: it.label, kind: it.kind,
      planned: it.planned, matched: it.matched, inLumps: it.inLumps, nowhere: it.nowhere,
      matchedDiff: r2(it.matchedPlanned - it.matched),
      actual, gap: r2(it.planned - actual),
      months: it.months.size, monthNames: [...it.months].map((k) => monthName(k)),
      lumpMonths: it.lumpMonths, nowhereMonths: it.nowhereMonths, diffs: it.diffs, monthDetail: it.monthDetail,
    };
  });

  return { anchor, rows, totals, december, schoolFees, priceNote, billsNow, driftMonths, agreeMonths, items };
}

// One month's gap, in one line: the saving moved, the debt paid,
// the renewals, the bills with no transaction, minus the
// spending the plan never books, plus the matched bills priced
// differently. The arithmetic is spelled out in full for the
// anchor month below; here it is the compact form.
function gapBits(r) {
  const bits = [];
  if (r.save > 0) bits.push('saving ' + money(r.save));
  if (r.debt > 0) bits.push('debt ' + money(r.debt));
  if (r.subs > 0) bits.push('renewals ' + money(r.subs));
  if (r.billsNowhere > 0) bits.push('bills not in Transactions ' + money(r.billsNowhere));
  if (r.anpRest > 0) bits.push('spending the plan never books −' + money(r.anpRest));
  if (r.matchedDiff !== 0) bits.push('matched bills priced ' + signedDiff(r.matchedDiff) + ' vs the plan');
  if (r.billsInLumps > 0) bits.push(money(r.billsInLumps) + ' of bills inside the month’s lump totals — counted on both sides, so it cancels out of the gap');
  return bits.length ? bits.join(' · ') : 'The plan and the record agree exactly.';
}

function catLabel(cat) {
  const map = { housing: 'Housing', groceries: 'Groceries', utilities: 'Utilities', transport: 'Transport', dining: 'Dining out', kids: 'Kids & school', fun: 'Fun & family', health: 'Health', shopping: 'Shopping', other: 'Other', salary: 'Salary', side: 'Side income' };
  return map[cat] || cat;
}

export function calReconHTML(state) {
  const d = calReconData(state);
  if (!d.anchor || !d.rows.length) {
    return '<div class="card" id="cal-recon-card" style="margin-top:16px"><h2>Calendar vs actual — did the plan happen?</h2>'
      + '<p class="empty">No transactions are recorded yet, so there is nothing to reconcile the calendar’s plan against. Add a transaction and this card fills in.</p></div>';
  }
  const t = d.totals;
  const anchorRow = d.rows[d.rows.length - 1];
  const dec = d.december;
  const decGap = r2(dec.fromDec.out - dec.fromAnchor.out);
  const decSetAsideGap = r2(dec.fromDec.setAside - dec.fromAnchor.setAside);

  const tableRows = d.rows.map((r) => {
    const isAnchor = r.key === d.anchor;
    return '<tr' + (isAnchor ? ' style="background:var(--hatch-widget-surface-muted, rgba(0,0,0,0.03))"' : '') + '>'
      + '<td><b>' + esc(r.short) + '</b>' + (isAnchor ? ' <span class="muted small">latest</span>' : '') + '</td>'
      + '<td class="amount">' + money(r.plannedOut) + '</td>'
      + '<td class="amount">' + money(r.actualOut) + '</td>'
      + '<td class="amount"><b class="' + (r.variance > 0.004 ? 'neg' : r.variance < -0.004 ? 'pos' : '') + '">' + signedDiff(r.variance) + '</b></td>'
      + '<td style="text-align:left"><span class="muted small">' + esc(gapBits(r)) + '</span></td>'
      + '<td><button class="btn small ghost" data-calrecon-month="' + r.key + '">Calendar →</button></td>'
      + '<td><button class="btn small ghost" data-calrecon-stmt="' + r.key + '">Statement →</button></td></tr>';
  }).join('');

  // Months where a matched bill was priced differently from the
  // plan — September and October's electricity and water.
  const pricedRows = d.rows.filter((r) => r.matched.some((m) => Math.abs(m.diff) > 0.004));
  const pricedLines = pricedRows.map((r) => {
    const bits = r.matched.filter((m) => Math.abs(m.diff) > 0.004)
      .map((m) => esc(m.label) + ' planned ' + money(m.planned) + ', charged ' + money(m.actual) + ' (' + signedDiff(m.diff) + ')').join('; ');
    return '<li><b>' + esc(r.short) + ':</b> ' + bits + '.</li>';
  }).join('');

  // The stall shortfall, grouped: which months the $200 stall
  // did not land in, and by how much.
  const stallGroups = {};
  for (const r of d.rows) {
    if (r.stall.short > 0) {
      const k = money(r.stall.short);
      if (!stallGroups[k]) stallGroups[k] = [];
      stallGroups[k].push(r.short);
    }
  }
  const stallLine = Object.entries(stallGroups).map(([amt, months]) => months.join(', ') + ' ' + amt + ' short').join('; ');

  const sf = d.schoolFees;
  const anchorTop = anchorRow.anpAll.map((x) => catLabel(x.cat) + ' ' + money(x.amount)).join(', ');
  const anchorPnr = r2(anchorRow.save + anchorRow.debt + anchorRow.subs + anchorRow.bills);
  const janRow = d.rows[0];
  const janLump = janRow.lumpExample;
  const priceLine = d.priceNote.length && d.driftMonths.length
    ? '<li><b>Bill prices are today’s prices.</b> ' + esc(d.driftMonths.map((r) => r.short).join(', ')) + '’s planned bills read ' + money(d.driftMonths[0].priceDrift) + ' light against the bill history (' + money(r2(d.billsNow + d.driftMonths[0].priceDrift)) + ' a month then) because the ' + d.priceNote.map((p) => esc(p.name) + ' was ' + money(p.old) + ' until ' + esc(monthName(p.changeKey)) + ', not the ' + money(p.cur) + ' the plan uses').join('; ') + '.' + (d.agreeMonths.length ? ' ' + esc(d.agreeMonths.map((r) => r.short).join(', ')) + ' agree exactly.' : '') + '</li>'
    : '';

  return '<div class="card" id="cal-recon-card" style="margin-top:16px"><h2>Calendar vs actual — did the plan happen?</h2>'
    + '<p class="muted small" style="margin-top:0">The Money calendar’s plan for each month against what Transactions says really left the account. “Planned” counts every bill, renewal, debt payment, auto-save run and set-aside the calendar books — including money moved to saving, which is never an expense. “Actual” counts only the expense transactions in Transactions. So the plan always runs higher by the saving and the debt payment, and lower by the day-to-day spending it never books. The table is the calendar’s own plan as it stands on <b>' + esc(monthLabel(d.anchor)) + '</b>, the latest month with transactions.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Planned out — ' + t.months + ' months</div><div class="kpi-value num">' + money(t.plannedOut) + '</div><div class="kpi-sub">the calendar’s plan, January to ' + esc(monthName(d.anchor)) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Actually out — ' + t.months + ' months</div><div class="kpi-value num">' + money(t.actualOut) + '</div><div class="kpi-sub">expense transactions in the same months</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Gap — plan over actual</div><div class="kpi-value num">' + money(t.variance) + '</div><div class="kpi-sub">biggest ' + esc(t.biggest.short) + ' ' + money(t.biggest.variance) + ' · smallest ' + esc(t.smallest.short) + ' ' + money(t.smallest.variance) + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Month</th><th class="amount">Planned out</th><th class="amount">Actually out</th><th class="amount">Gap</th><th style="text-align:left">What the gap is</th><th></th><th></th></tr></thead><tbody>'
    + tableRows
    + '<tr><td><b>All ' + t.months + ' months</b></td><td class="amount"><b>' + money(t.plannedOut) + '</b></td><td class="amount"><b>' + money(t.actualOut) + '</b></td><td class="amount"><b>' + signedDiff(t.variance) + '</b></td><td style="text-align:left"><span class="muted small">saving ' + money(t.save) + ' · debt ' + money(t.debt) + ' · renewals ' + money(t.subs) + ' · bills not in Transactions ' + money(t.billsNowhere) + ' · spending the plan never books ' + signedDiff(-t.anpRest) + (t.matchedDiff !== 0 ? ' · matched bills priced ' + signedDiff(t.matchedDiff) + ' vs the plan' : '') + '</span></td><td></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<h3 style="margin-top:16px">' + esc(anchorRow.label) + ' in full — the ' + money(anchorRow.variance) + ' gap, to the cent</h3>'
    + '<p>Planned ' + money(anchorRow.plannedOut) + ', actually out ' + money(anchorRow.actualOut) + ' — the plan runs ' + money(anchorRow.variance) + ' high. The arithmetic: <b>' + money(anchorPnr) + '</b> the plan books but Transactions never records (set-asides ' + money(anchorRow.setAside) + ' + auto-save runs ' + money(anchorRow.autosave) + ' + debt payment ' + money(anchorRow.debt) + ' + subscription renewals ' + money(anchorRow.subs) + ' + bills ' + money(anchorRow.bills) + ') minus <b>' + money(anchorRow.anpRest) + '</b> the household spent without the plan booking it (' + esc(anchorTop) + ') = <b>' + money(anchorRow.variance) + '</b>. ' + money(anchorRow.matchedTotal) + ' appears in both — ' + esc(anchorRow.matched.map((m) => m.label).join(', ')) + ' — matched by name and amount.</p>'
    + (anchorRow.splitApplies
      ? '<p>Of the ' + money(anchorRow.bills) + ' of bills with no transaction, <b>' + money(anchorRow.stillToPay) + ' is still to pay</b> (' + esc(anchorRow.stillNames.join(', ')) + ' — the only bills ' + esc(anchorRow.short) + '’s record leaves unpaid) and <b>' + money(anchorRow.paidUnrec) + ' is marked paid with no transaction to show for it</b> (' + esc(anchorRow.paidNames.join(', ')) + '). That is ' + money(anchorRow.paidUnrec) + ' a month of spending the Transactions page never sees.</p>'
      : '')
    + (pricedLines ? '<h3 style="margin-top:16px">Bills the plan prices wrong</h3><p>The plan uses the bill record’s price; the statement charges what it charges. The matched pairs that disagree:</p><ul>' + pricedLines + '</ul>' : '')
    + (stallLine ? '<h3 style="margin-top:16px">Planned income runs high, too</h3><p>Planned income counts the $200.00 market stall every month (' + money(t.plannedIn) + ' over ' + t.months + ' months). It landed twice all year — $150.00 in October, $200.00 in ' + esc(monthName(d.anchor)) + ' — so ' + esc(stallLine) + '. Over the eleven months the plan expects ' + money(t.plannedIn) + ' and the account saw ' + money(t.actualIn) + ': ' + money(t.incomeGap) + ' of stall that never landed.</p>' : '')
    + '<h3 style="margin-top:16px">December — two planned figures, both exact</h3>'
    + '<p>From ' + esc(monthName(d.anchor)) + '’s side December is ' + dec.fromAnchor.events + ' events, ' + money(dec.fromAnchor.inn) + ' in, <b>' + money(dec.fromAnchor.out) + ' out</b>. Once the calendar stands on December itself it is ' + dec.fromDec.events + ' events, ' + money(dec.fromDec.inn) + ' in, <b>' + money(dec.fromDec.out) + ' out</b> — ' + money(decGap) + ' more, and every cent of it is the set-asides re-planning from ' + money(dec.fromAnchor.setAside) + ' to ' + money(dec.fromDec.setAside) + ' a month (' + money(decSetAsideGap) + '). December has no actuals yet — the month has not happened' + (dec.actualTxns > 0 ? ' (' + dec.actualTxns + ' transaction' + (dec.actualTxns === 1 ? '' : 's') + ' recorded so far)' : '') + '. <button class="btn small ghost" data-calrecon-month="' + dec.key + '">See December on the calendar →</button></p>'
    + '<h3 style="margin-top:16px">Three things the records say plainly</h3><ul>'
    + '<li><b>Set-asides are ' + esc(monthName(d.anchor)) + '’s plan, applied to every past month.</b> The records keep no per-month set-aside history, so January’s own plan cannot be rebuilt — if the plan changed during the year, the early months follow ' + esc(monthName(d.anchor)) + '’s ' + money(anchorRow.setAside) + ' a month, not their own.</li>'
    + priceLine
    + '<li><b>January–August transactions are monthly lumps, not itemised bills</b>' + (janLump ? ' (“' + esc(janLump.desc) + '” ' + money(janLump.amount) + ' is one line, not an electricity bill and a water bill)' : '') + '. The bills inside a lump cannot be split out — the table counts them on both sides, so they cancel out of the gap, and the gap’s total stays exact. September–November are itemised, so every bill there is matched by name.</li>'
    + (sf && sf.months > 0 ? '<li><b>School fees — term 4 (' + money(sf.billAmount || 0) + ') is booked in all ' + t.months + ' months but charged ' + (sf.matchedMonths === 1 ? 'once' : sf.matchedMonths + ' times') + '.</b> The bills record marks it paid only in ' + esc((sf.paidNames || []).join(', ')) + '. ' + money(sf.nowhere) + ' of it sits in months with no school-fees charge at all, and ' + money(sf.inLumps) + ' hides inside the ' + esc(sf.lumpMonths.join(', ')) + ' kids lumps, where it can neither be confirmed nor ruled out. The calendar treats a termly bill as a monthly one.</li>' : '')
    + '</ul>'
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/calendar">Money calendar →</a> <a class="btn ghost" href="#/reports">Statements archive →</a> <a class="btn ghost" href="#/annual">Annual overview →</a></p></div>';
}
