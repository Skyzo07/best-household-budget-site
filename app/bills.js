// Hearth & Home Budget — bills & recurring: due-date list with paid
// toggles, recurring rules that post real transactions, and pocket-money
// allowances per person. All figures come from state; nothing is faked.
import { categoryById, money, signedMoney, money0, monthLabel, monthTransactions, shiftMonth, uid, todayISO } from './data.js';
import { coverSummary } from './cover.js';
import { billHistoryHTML, billHistoryDetailHTML } from './billhistory.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function daySuffix(day) {
  if (day >= 11 && day <= 13) return day + 'th';
  const last = day % 10;
  return day + (last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th');
}

// ---- Bills: paid state is a list of month keys on each bill. ----
export function billPaidIn(bill, key) {
  return Array.isArray(bill.paidMonths) && bill.paidMonths.includes(key);
}

export function billsForMonth(state, key) {
  const today = todayISO();
  const todayDay = Number(today.slice(8, 10));
  const inMonth = today.slice(0, 7) === key;
  // A bill due on the 31st falls on the last day of a shorter
  // month — November has no 31st, so the bill is due on the 30th
  // there (v62 boundary sweep: a day-31 bill vanished from
  // November's calendar entirely and the table read "31st Nov",
  // a date that does not exist). The recorded day stays as it is;
  // showDay is only where the bill lands this month — the same
  // clamping nextAutoPayDate already does for auto-pay.
  const [y, m] = key.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  return (state.bills || []).slice().sort((a, b) => a.day - b.day).map((bill) => {
    const paid = billPaidIn(bill, key);
    const showDay = Math.min(Math.max(1, Number(bill.day) || 1), daysInMonth);
    const overdue = !paid && inMonth && showDay < todayDay;
    const dueIn = !paid && inMonth ? showDay - todayDay : null;
    return Object.assign({}, bill, { paid, overdue, dueIn, showDay });
  });
}

export function billsTotals(state, key) {
  const list = billsForMonth(state, key);
  let due = 0, paid = 0, unpaid = 0;
  for (const b of list) {
    due += b.amount;
    if (b.paid) paid += b.amount; else unpaid += b.amount;
  }
  const next = list.find((b) => !b.paid) || null;
  return { due, paid, unpaid, count: list.length, paidCount: list.filter((b) => b.paid).length, next };
}

export function toggleBillPaid(state, billId, key) {
  const bill = (state.bills || []).find((b) => b.id === billId);
  if (!bill) return;
  bill.paidMonths = Array.isArray(bill.paidMonths) ? bill.paidMonths.slice() : [];
  const i = bill.paidMonths.indexOf(key);
  if (i === -1) bill.paidMonths.push(key); else bill.paidMonths.splice(i, 1);
  state.sample = false;
}

// ---- Pay all due (v20): one press, one confirm, every bill still
// unpaid for the month is marked paid. It only touches this month —
// a bill already paid stays paid, and next month starts unpaid
// again, so the same press can never pay a bill twice. Returns the
// bills it marked, so the caller can say exactly what it did.
export function payAllDueBills(state, key) {
  const unpaid = billsForMonth(state, key).filter((b) => !b.paid);
  for (const b of unpaid) {
    const bill = (state.bills || []).find((x) => x.id === b.id);
    if (!bill) continue;
    bill.paidMonths = Array.isArray(bill.paidMonths) ? bill.paidMonths.slice() : [];
    if (!bill.paidMonths.includes(key)) bill.paidMonths.push(key);
  }
  if (unpaid.length) state.sample = false;
  return unpaid;
}

// ---- Auto-pay (v16): the switch that says a bill pays itself. ----
// A bill on auto-pay is one the household set up with the bank, so the
// money leaves on its due day without anyone remembering it. The
// switch only records the setup — the paid toggle still marks the
// payment when it lands, so the records stay honest. Returns the new
// state (true = on), or null when there is no such bill.
export function toggleBillAutoPay(state, billId) {
  const bill = (state.bills || []).find((b) => b.id === billId);
  if (!bill) return null;
  bill.autoPay = bill.autoPay !== true;
  state.sample = false;
  return bill.autoPay;
}

// The next date an auto-pay bill goes out: the first coming due day
// of its month that is not already marked paid. A bill paid this
// month shows next month; a bill whose due day already passed this
// month and is still unpaid shows next month too — it did not go out.
export function nextAutoPayDate(bill, key) {
  if (!bill || bill.autoPay !== true) return null;
  const today = todayISO();
  const todayDay = Number(today.slice(8, 10));
  let m = key;
  for (let i = 0; i < 24; i++) {
    const inCurrentMonth = m === today.slice(0, 7);
    const dueYet = !inCurrentMonth || bill.day >= todayDay;
    if (dueYet && !(bill.paidMonths || []).includes(m)) {
      const lastDay = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate();
      return m + '-' + String(Math.min(bill.day, lastDay)).padStart(2, '0');
    }
    m = shiftMonth(m, 1);
  }
  return null;
}

// ---- Recurring rules: posting one writes a real transaction. ----
export function rulePostedIn(rule, key) {
  return rule.lastPosted === key;
}

export function postRule(state, rule, key) {
  if (!rule || !rule.active || rulePostedIn(rule, key)) return null;
  const date = key + '-' + String(Math.min(rule.day, 28)).padStart(2, '0');
  const tx = {
    id: uid('tx'),
    date,
    kind: rule.kind,
    category: rule.category,
    amount: Math.round(rule.amount * 100) / 100,
    description: rule.name + ' (recurring)',
    note: 'Posted automatically from Bills & recurring',
  };
  state.transactions.push(tx);
  rule.lastPosted = key;
  state.sample = false;
  return tx;
}

export function postAllDue(state, key) {
  const today = todayISO();
  const todayDay = Number(today.slice(8, 10));
  const inMonth = today.slice(0, 7) === key;
  const posted = [];
  for (const rule of state.recurring || []) {
    if (!rule.active || rulePostedIn(rule, key)) continue;
    if (inMonth && rule.day > todayDay) continue;
    const tx = postRule(state, rule, key);
    if (tx) posted.push(tx);
  }
  return posted;
}

// ---- Allowances: spent comes from transactions tagged with who. ----
export function allowanceSpent(state, key, whoId) {
  let spent = 0;
  for (const t of monthTransactions(state, key)) {
    if (t.kind === 'expense' && t.who === whoId) spent += t.amount;
  }
  return spent;
}

// ---- Bill calendar: the month as a grid, one chip per bill on its due day. ----
// A chip is a real button — pressing it marks that bill paid (or undoes it),
// so the calendar is a working view of the month, not a picture of one.
export function billCalendar(state, key) {
  const [y, m] = key.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const bills = billsForMonth(state, key);
  const byDay = {};
  for (const b of bills) (byDay[b.showDay] = byDay[b.showDay] || []).push(b);
  let cells = '';
  for (let i = 0; i < firstWeekday; i++) cells += '<div class="cal-cell blank"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const list = byDay[d] || [];
    const chips = list.map((b) => {
      const cls = b.paid ? 'paid' : b.overdue ? 'over' : 'due';
      const mark = b.paid ? ' ✓' : '';
      return '<button class="cal-chip ' + cls + '" data-bill-paid="' + b.id + '" title="' + esc(b.name) + ' — ' + money(b.amount) + (b.day !== b.showDay ? ' (due day ' + b.day + ' — ' + monthLabel(key).split(' ')[0] + ' has no ' + daySuffix(b.day) + ', so it lands on the ' + daySuffix(b.showDay) + ')' : '') + (b.paid ? ' (paid, press to undo)' : ' (press to mark paid)') + '">' + esc(b.name.length > 22 ? b.name.slice(0, 21) + '…' : b.name) + ' · ' + money0(b.amount) + mark + '</button>';
    }).join('');
    cells += '<div class="cal-cell' + (list.length ? ' has-bills' : '') + '"><span class="cal-day">' + d + '</span>' + chips + '</div>';
  }
  const weekHeads = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => '<div class="cal-head">' + w + '</div>').join('');
  return '<div class="card" style="margin-top:16px"><h2>Bill calendar — ' + monthLabel(key) + '</h2>'
    + '<p class="muted small" style="margin-top:0">Every bill on the day it falls due. Green is paid, gold is still to pay, red is overdue. Press any chip to mark that bill paid — or undo it.</p>'
    + '<div class="cal-grid">' + weekHeads + cells + '</div>'
    + '<p class="muted small">Bills due after today still show as “due in Nd” in the table below; the calendar is the quickest way to see which week of the month carries the most money.</p></div>';
}

// ---- Year at a glance (v10): twelve months of bills in one grid. ----
// Each cell is a real button: press it and the month switcher jumps
// to that month. Months before the first month any bill records a
// payment for are honest about it — "not tracked" — instead of
// pretending those bills were missed, and a future month reads
// "not yet due". Paid months show what was paid against what was due.
export function billYearGrid(state, key) {
  const year = key.slice(0, 4);
  const curMonth = Number(key.slice(5, 7));
  // The first month any bill records a payment for is where the
  // household's bill records start; earlier months were never tracked.
  let firstTracked = null;
  for (const b of state.bills || []) {
    for (const m of b.paidMonths || []) {
      if (!firstTracked || m < firstTracked) firstTracked = m;
    }
  }
  let yearDue = 0, yearPaid = 0, trackedMonths = 0, cleanMonths = 0;
  const cells = [];
  for (let m = 1; m <= 12; m++) {
    const k = year + '-' + String(m).padStart(2, '0');
    const monthName = monthLabel(k).split(' ')[0];
    const due = (state.bills || []).reduce((a, b) => a + b.amount, 0);
    const paidBills = (state.bills || []).filter((b) => (b.paidMonths || []).includes(k));
    const paid = paidBills.reduce((a, b) => a + b.amount, 0);
    const unpaid = (state.bills || []).length - paidBills.length;
    let cls, line;
    if (m > curMonth) {
      cls = 'flat';
      line = 'Not yet due · ' + money(due) + ' due';
    } else if (firstTracked && k < firstTracked) {
      cls = 'flat';
      line = 'Not tracked — records start ' + monthLabel(firstTracked);
    } else {
      trackedMonths++;
      yearDue += due;
      yearPaid += paid;
      if (unpaid === 0) { cls = 'ok'; cleanMonths++; line = 'All ' + (state.bills || []).length + ' paid ✓ · ' + money(paid); }
      else { cls = 'warn'; line = unpaid + ' unpaid · ' + money(due - paid) + ' still to pay'; }
    }
    cells.push('<button class="year-cell ' + cls + (k === key ? ' current' : '') + '" data-bill-goto-month="' + k + '" title="Open ' + monthName + ' ' + year + '"><b>' + monthName + '</b><span class="muted">' + line + '</span></button>');
  }
  return '<div class="card" style="margin-top:16px"><h2>The whole year of bills — ' + year + '</h2>'
    + '<p class="muted small" style="margin-top:0">Twelve months, one press each: green is every bill paid, gold still has money to pay, grey is not tracked yet (or not due). Press any month to open it.</p>'
    + '<div class="year-grid">' + cells.join('') + '</div>'
    + '<p class="muted small">Across the ' + trackedMonths + ' tracked months so far: ' + money(yearDue) + ' due, ' + money(yearPaid) + ' paid, ' + cleanMonths + ' month' + (cleanMonths === 1 ? '' : 's') + ' with every bill paid. ' + (cleanMonths === trackedMonths && trackedMonths > 0 ? 'Not one bill has been missed since the records began.' : 'The months in gold are the ones to finish first — oldest first, so nothing goes overdue twice.') + '</p></div>';
}

export function renderBills(state, root) {
  const key = state.currentMonth;
  const totals = billsTotals(state, key);
  const bills = billsForMonth(state, key);
  const rules = (state.recurring || []).slice().sort((a, b) => a.day - b.day);
  const dueCount = rules.filter((r) => r.active && !rulePostedIn(r, key)).length;

  const billRows = bills.map((b) => {
    const cat = categoryById(b.category);
    const nextAuto = nextAutoPayDate(b, key);
    const status = b.paid
      ? '<span class="pill">Paid ✓</span>'
      : b.overdue
        ? '<span class="pill over">Overdue ' + (0 - b.dueIn) + 'd</span>'
        : b.dueIn === 0
          ? '<span class="pill warn">Due today</span>'
          : b.dueIn > 0
            ? '<span class="pill warn">Due in ' + b.dueIn + 'd</span>'
            : '<span class="pill warn">Due ' + daySuffix(b.showDay) + '</span>';
    return '<tr><td><b>' + esc(b.name) + '</b><span class="muted small" style="display:block">' + esc(cat.label) + '</span></td>'
      + '<td class="num">' + daySuffix(b.showDay) + ' ' + monthLabel(key).split(' ')[0] + (b.day !== b.showDay ? '<span class="muted small" style="display:block">due ' + daySuffix(b.day) + '</span>' : '') + '</td>'
      + '<td class="amount"><b>' + money(b.amount) + '</b></td>'
      + '<td>' + status + '</td>'
      + '<td><button class="icon-btn' + (b.autoPay ? ' on' : '') + '" data-bill-autopay="' + b.id + '">' + (b.autoPay ? 'Auto-pay: on' : 'Auto-pay: off') + '</button>'
      + (b.autoPay && nextAuto ? '<span class="muted small" style="display:block">next ' + fmtDate(nextAuto) + '</span>' : '')
      + '</td>'
      + '<td><button class="icon-btn" data-bill-paid="' + b.id + '">' + (b.paid ? 'Undo' : 'Mark paid') + '</button> '
      + '<button class="icon-btn" data-bill-edit="' + b.id + '">Edit</button> '
      + '<button class="icon-btn" data-bill-del="' + b.id + '">Delete</button></td></tr>';
  }).join('');

  const ruleRows = rules.map((r) => {
    const cat = categoryById(r.category);
    const posted = rulePostedIn(r, key);
    // 2027 plan (v32): the side-income rule the Forecast page's
    // scenarios added wears a pill, so the household can see at a
    // glance which rule the plan put here — and Undo on the
    // Forecast page removes exactly this rule, by id.
    const isPlan = !!(state.scenarios2027 && state.scenarios2027.sideApplied && state.scenarios2027.sideRuleId === r.id);
    return '<li><span class="tx-ico" style="background:' + cat.color + '22;color:' + cat.color + '">' + cat.icon + '</span>'
      + '<span class="tx-main"><b>' + esc(r.name) + '</b>' + (isPlan ? ' <span class="pill">2027 plan</span>' : '') + '<span>' + (r.kind === 'income' ? 'Income' : 'Expense') + ' · ' + esc(cat.label) + ' · every month, day ' + r.day + ' · ' + (r.active ? 'active' : 'paused') + (isPlan ? ' · added by the 2027 scenarios on the Forecast page' : '') + '</span></span>'
      + '<span class="tx-amt ' + (r.kind === 'income' ? 'in' : 'out') + '">' + signedMoney(r.kind, r.amount) + '</span>'
      + '<span class="rule-actions"><button class="icon-btn" data-rule-post="' + r.id + '"' + (posted || !r.active ? ' disabled' : '') + '>' + (posted ? 'Posted ✓' : 'Post now') + '</button> '
      + '<button class="icon-btn" data-rule-toggle="' + r.id + '">' + (r.active ? 'Pause' : 'Resume') + '</button> '
      + '<button class="icon-btn" data-rule-edit="' + r.id + '">Edit</button> '
      + '<button class="icon-btn" data-rule-del="' + r.id + '">Delete</button></span></li>';
  }).join('');

  const allowanceRows = (state.allowances || []).map((a) => {
    const spent = allowanceSpent(state, key, a.id);
    const left = Math.max(0, a.monthly - spent);
    const pct = a.monthly ? Math.min(100, (spent / a.monthly) * 100) : 0;
    return '<div class="bar-row"><div class="bar-top"><span><b>' + esc(a.who) + '</b> <span class="muted">· ' + esc(a.role) + '</span></span>'
      + '<span class="budget-edit">$<input type="number" min="0" step="5" value="' + a.monthly + '" data-allowance="' + a.id + '" aria-label="Monthly allowance for ' + esc(a.who) + '"> / mo · spent ' + money(spent) + ' · ' + money(left) + ' left</span></div>'
      + '<div class="bar"><i class="' + (pct > 100 ? 'over' : pct > 85 ? 'amber' : '') + '" style="width:' + pct.toFixed(1) + '%"></i></div></div>';
  }).join('');

  // ---- Auto-pay (v16): how much of the month pays itself. ----
  const autoPayBills = bills.filter((b) => b.autoPay);
  const autoPayCovered = Math.round(autoPayBills.reduce((a, b) => a + b.amount, 0) * 100) / 100;
  const nextAuto = autoPayBills.map((b) => ({ b, date: nextAutoPayDate(b, key) })).filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date))[0] || null;

  // ---- Renewal coming (v26): the insurance renewals due within
  // 60 days, read off the Cover page's own figures — the same
  // countdown, so the two pages can never disagree. ----
  const cover = coverSummary(state);
  const renewalStrip = cover.soon.length || cover.overdue.length
    ? '<div class="card" style="margin-bottom:16px"><h2>Insurance renewal coming <a href="#/cover">Cover check →</a></h2><div class="savings-strip"><p style="margin:0">'
      + (cover.overdue.length ? '<b>' + cover.overdue.map((x) => esc(x.p.name)).join(', ') + '</b> ' + (cover.overdue.length > 1 ? 'are' : 'is') + ' overdue — renew now or the household is uncovered.' : '')
      + (cover.soon.length ? (cover.overdue.length ? ' ' : '') + '<b>' + cover.soon.map((x) => esc(x.p.name) + ' in ' + x.days + ' days').join(', ') + '</b> — work through the renewal checklist before the date.' : '')
      + '</p><p style="margin:0">Premiums ' + money(cover.monthly) + ' a month · ' + money(cover.annual) + ' a year</p><p style="margin:0"><a class="btn small ghost" href="#/cover">Open the cover check</a></p></div></div>'
    : '';

  root.innerHTML =
    '<div class="page-head"><div><h1>Bills &amp; recurring</h1><p class="muted">Every regular bill for ' + monthLabel(key) + ', with its due date — plus the rules that post themselves so nothing is forgotten.</p></div>'
    + '<div><button class="btn primary" id="btn-add-bill">+ Add bill</button> <button class="btn ghost" id="btn-add-rule">+ Add recurring rule</button></div></div>'
    + renewalStrip
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi"><div class="kpi-label">Due this month</div><div class="kpi-value num">' + money(totals.due) + '</div><div class="kpi-sub">' + totals.count + ' bills</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Already paid</div><div class="kpi-value num">' + money(totals.paid) + '</div><div class="kpi-sub">' + totals.paidCount + ' of ' + totals.count + ' bills</div></div>'
    + '<div class="card kpi ' + (totals.unpaid > 0 ? 'warn' : '') + '"><div class="kpi-label">Still to pay</div><div class="kpi-value num">' + money(totals.unpaid) + '</div><div class="kpi-sub">' + (totals.next ? 'Next: ' + esc(totals.next.name) + ' — ' + money(totals.next.amount) + ' on day ' + totals.next.day : 'Nothing left this month') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Recurring not yet posted</div><div class="kpi-value num">' + dueCount + '</div><div class="kpi-sub">' + (dueCount ? 'Press “Post all due” below to write them into Transactions.' : 'Everything due is already in Transactions.') + '</div></div>'
    + '</div>'
    + billCalendar(state, key)
    + billYearGrid(state, key)
    + '<div class="card" id="bill-history-card" style="margin-top:16px">' + billHistoryHTML(state) + '</div>'
    + '<div id="bill-perday-slot"></div>'
    + '<div class="card" style="margin-top:16px"><h2>Bills due in ' + monthLabel(key) + '</h2>'
    + (bills.length ? '<div class="table-scroll"><table><thead><tr><th>Bill</th><th>Due</th><th class="amount">Amount</th><th>Status</th><th>Auto-pay</th><th></th></tr></thead><tbody>' + billRows + '</tbody></table></div>'
      : '<p class="empty">No bills yet — add the first one above.</p>')
    + '<p style="margin-top:12px">' + (totals.unpaid > 0
      ? '<button class="btn primary" id="btn-pay-all-bills">Pay all due — ' + money(totals.unpaid) + ' (' + (totals.count - totals.paidCount) + ' bill' + ((totals.count - totals.paidCount) === 1 ? '' : 's') + ')</button> '
      : '<button class="btn primary" id="btn-pay-all-bills" disabled>Pay all due — nothing left to pay</button> ')
    + '<span class="muted small">One press, one confirm, and every bill still unpaid for ' + monthLabel(key) + ' is marked paid' + (totals.unpaid > 0 ? ' — ' + bills.filter((b) => !b.paid).map((b) => esc(b.name) + ' (' + money(b.amount) + ')').join(', ') + ' are the ones left.' : ' — everything is already paid.') + '</span></p>'
    + '<p class="muted small">Auto-pay is on for ' + autoPayBills.length + ' of ' + bills.length + ' bills — ' + money(autoPayCovered) + ' of the ' + money(totals.due) + ' due this month leaves on its own. ' + (nextAuto ? 'Next auto-pay: ' + esc(nextAuto.b.name) + ' — ' + money(nextAuto.b.amount) + ' on ' + fmtDate(nextAuto.date) + '.' : 'No auto-pay is set up — switch a bill on and its next date shows under the switch.') + ' A bill on auto-pay still needs its paid toggle pressed when the money lands, so the records stay honest.</p>'
    + '<p class="muted small">Tip: pay the big fixed bills (rent, insurance) the day payday lands, and keep the due dates spread across the month so one week never carries everything.</p></div>'
    + '<div class="grid two" style="margin-top:16px"><div class="card"><h2>Recurring rules</h2><p class="muted small">A rule posts one real transaction into the current month — once per month, never twice. Pause a rule instead of deleting it when a subscription is on hold.</p>'
    + '<ul class="tx-list">' + (ruleRows || '<li class="empty">No recurring rules yet.</li>') + '</ul>'
    + '<p style="margin-top:12px"><button class="btn" id="btn-post-due">Post all due now</button></p></div>'
    + '<div class="card"><h2>Pocket money &amp; allowances <a href="#/members">Everyone’s page →</a></h2><p class="muted small">Each person gets a monthly amount to spend freely — no questions asked, no category to justify. Spent is counted from transactions tagged with that person.</p>'
    + allowanceRows
    + '<p class="muted small">Amounts save as you type. Kids learn the limit by seeing what is left; parents keep their own fun money separate from the household plan.</p></div></div>';

  // Bill history picker (v35): bound once on the view root, so
  // re-renders keep it. Picking a bill highlights its row and fills
  // the detail panel below the table — no reload, no state change.
  if (!root.dataset.billHistoryBound) {
    root.dataset.billHistoryBound = '1';
    root.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-bill-history]');
      if (!pick) return;
      const id = pick.dataset.billHistory;
      for (const b of root.querySelectorAll('.hist-pick')) {
        const on = b.dataset.billHistory === id;
        b.classList.toggle('primary', on);
        b.classList.toggle('ghost', !on);
        if (on) b.setAttribute('aria-pressed', 'true'); else b.removeAttribute('aria-pressed');
      }
      for (const row of root.querySelectorAll('[data-hist-row]')) row.classList.toggle('hist-selected', row.dataset.histRow === id);
      const detail = root.querySelector('#bill-history-detail');
      if (detail) detail.innerHTML = billHistoryDetailHTML(state, id);
    });
  }
}
