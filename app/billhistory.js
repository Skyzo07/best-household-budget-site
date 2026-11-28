// Hearth & Home Budget — bill history (v35): what each bill cost,
// month by month, January to November 2026. The price in each month
// comes only from the records the household already keeps — never
// guessed:
//   * a dated negotiate win moves the price from the win's month
//     (internet $89 → $79, won 15 Oct 2026, so January–September
//     are $89 and October–November are $79);
//   * an insurance rise moves the price from its renewal month —
//     the bill due on the renewal date is the first at the new
//     price (car insurance $88 → $95 at the 22 Dec 2025 renewal, so
//     all of 2026 is already $95; home insurance $62 → $68 at the
//     25 Jan 2026 renewal, so all of 2026 is $68 — the old prices
//     were 2025's, and the card says so);
//   * any other bill has no earlier price on file, so its row shows
//     today's price flat for all eleven months, and the card says
//     plainly that no rise or fall is recorded — nothing is invented.
// December is not in the table: the month has not happened yet.
// Lazy-loaded through the Bills page, so it never touches the
// first load.
import { money, money0, monthLabel, categoryById, negotiateStore } from './data.js';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// The months the history covers: January of the current year up to
// the month on screen. December stays out until it happens.
export function historyMonths(state) {
  const year = String(state.currentMonth).slice(0, 4);
  const cur = Number(String(state.currentMonth).slice(5, 7));
  const keys = [];
  for (let m = 1; m <= cur; m++) keys.push(year + '-' + String(m).padStart(2, '0'));
  return keys;
}

// One bill's price story, from the records only. Returns the change
// (or null), plus the price that applied before it, if any.
function billChange(state, bill) {
  const wins = negotiateStore(state).wins || [];
  const win = wins.find((w) => w.billId === bill.id);
  if (win) {
    return {
      kind: 'win',
      from: Number(win.oldAmount),
      to: Number(win.newAmount),
      month: String(win.date).slice(0, 7),
      date: win.date,
      note: 'Won down on ' + fmtDate(win.date) + ' — ' + money(round2(Number(win.oldAmount) - Number(win.newAmount))) + ' a month lighter from that month.',
    };
  }
  const policy = (state.cover || []).find((p) => p.billId === bill.id);
  if (policy && Number(policy.lastYearPremium) > 0 && Number(policy.lastYearPremium) !== Number(bill.amount)) {
    const renewalMonth = String(policy.lastRenewed || '').slice(0, 7);
    return {
      kind: 'rise',
      from: Number(policy.lastYearPremium),
      to: Number(bill.amount),
      month: renewalMonth,
      date: policy.lastRenewed || '',
      renewal: policy.renewal || '',
      note: 'Rose from ' + money(policy.lastYearPremium) + ' to ' + money(bill.amount) + ' a month at the renewal on ' + fmtDate(policy.lastRenewed) + ' — the bill due on the renewal date is the first at the new price.',
    };
  }
  return null;
}

// The price a bill carried in one month: the old price before its
// change month, the new price from that month on. A bill with no
// recorded change simply costs its current amount every month.
export function billPriceInMonth(state, bill, key) {
  const change = billChange(state, bill);
  if (!change) return Number(bill.amount);
  return key < change.month ? change.from : change.to;
}

// The whole history: one row per bill, a total per month, and the
// year total. Paid months are counted from the bill's own paid
// record — and the records only start in September/October, so an
// early month shows the price that applied, not a payment record.
export function billHistory(state) {
  const months = historyMonths(state);
  const year = String(state.currentMonth).slice(0, 4);
  const rows = (state.bills || []).slice().sort((a, b) => a.day - b.day).map((bill) => {
    const change = billChange(state, bill);
    const prices = months.map((k) => billPriceInMonth(state, bill, k));
    const total = round2(prices.reduce((a, p) => a + p, 0));
    const paidCount = (bill.paidMonths || []).filter((m) => m >= year + '-01' && m <= months[months.length - 1]).length;
    const changedMonths = prices.filter((p, i) => i > 0 && p !== prices[i - 1]).length;
    return {
      id: bill.id,
      name: bill.name,
      category: categoryById(bill.category).label,
      day: bill.day,
      autoPay: bill.autoPay === true,
      amount: Number(bill.amount),
      change,
      hasEarlierPrice: !!change,
      prices,
      total,
      paidCount,
      changedMonths,
    };
  });
  const monthTotals = months.map((_, i) => round2(rows.reduce((a, r) => a + r.prices[i], 0)));
  const grandTotal = round2(monthTotals.reduce((a, t) => a + t, 0));
  const decEstimate = round2((state.bills || []).reduce((a, b) => a + Number(b.amount), 0));
  const changedCount = rows.filter((r) => r.change).length;
  return { months, year, rows, monthTotals, grandTotal, decEstimate, changedCount, flatCount: rows.length - changedCount };
}

// The detail panel for one bill, filled in when the picker moves.
export function billHistoryDetailHTML(state, billId) {
  const h = billHistory(state);
  const row = h.rows.find((r) => r.id === billId) || h.rows[0];
  if (!row) return '<p class="empty">No bills yet.</p>';
  const months = h.months.length;
  const first = row.prices[0];
  const last = row.prices[row.prices.length - 1];
  const priceLine = row.change
    ? (row.change.kind === 'win'
      ? '<b>' + money(row.change.from) + ' → ' + money(row.change.to) + ' a month</b> from ' + monthLabel(row.change.month) + ' — the win saved ' + money(round2((row.change.from - row.change.to) * (h.months.length - h.months.indexOf(row.change.month)))) + ' across the ' + (h.months.length - h.months.indexOf(row.change.month)) + ' month' + ((h.months.length - h.months.indexOf(row.change.month)) === 1 ? '' : 's') + ' at the new price, ' + money(round2((row.change.from - row.change.to) * 12)) + ' a year.'
      : '<b>' + money(row.change.from) + ' → ' + money(row.change.to) + ' a month</b> at the renewal on ' + fmtDate(row.change.date) + ' — the rise happened ' + (row.change.month < h.year + '-01' ? 'before this year' : 'in the first month of this year') + ', so every month of ' + h.year + ' is already at the new price. The ' + money(row.change.from) + ' price was the year before' + (row.change.renewal ? '; it renews again ' + fmtDate(row.change.renewal) + '.' : '.'))
    : '<b>' + money(row.amount) + ' a month, flat</b> — no earlier price is recorded for this bill, so the row shows today’s price for all ' + months + ' months. No rise or fall is guessed; if the price changes, the Negotiate win log (or the renewal) will record it.';
  const story = row.change
    ? (row.change.kind === 'win'
      ? row.change.note + ' <a href="#/negotiate">See the win on Negotiate →</a>'
      : row.change.note + ' <a href="#/negotiate">See the call script on Negotiate →</a> <a href="#/cover">Cover check →</a>')
    : 'Only the two insurance policies carry last year’s price in this app, and only the internet has a dated win — the other bills have no earlier price on file, and this page guesses none. <a href="#/negotiate">Open Negotiate →</a>';
  return '<h3 style="margin-top:0">' + esc(row.name) + ' — ' + money(row.total) + ' across ' + months + ' months</h3>'
    + '<p style="margin-top:0">' + esc(row.category) + ' · due day ' + row.day + ' · auto-pay ' + (row.autoPay ? 'on' : 'off') + ' · on record as paid in <b>' + row.paidCount + ' of ' + months + '</b> months. Paid months are only recorded from ' + (row.paidCount ? 'September/October' : 'recently') + ' — earlier months show the price that applied, not a payment record.</p>'
    + '<p>' + priceLine + '</p>'
    + '<p class="muted small">' + story + '</p>'
    + (row.change && row.change.kind === 'win'
      ? '<p class="muted small">At the old price the eleven months would have cost ' + money(round2(row.change.from * months)) + '; the win makes it ' + money(row.total) + ' — ' + money(round2(row.change.from * months - row.total)) + ' less across the year so far.</p>'
      : '');
}

// The history card: a bill picker, the month-by-month grid, and the
// detail panel. The internet is picked first — it is the only bill
// whose price actually moved inside the year.
export function billHistoryHTML(state) {
  const h = billHistory(state);
  const picked = h.rows.find((r) => r.id === 'bill-internet') || h.rows[0];
  const pickedId = picked ? picked.id : '';
  const picks = h.rows.map((r) => '<button class="btn small hist-pick' + (r.id === pickedId ? ' primary' : ' ghost') + '" data-bill-history="' + r.id + '"' + (r.id === pickedId ? ' aria-pressed="true"' : '') + '>' + esc(r.name.replace(' — ', ' · ')) + '</button>').join(' ');
  const head = '<tr><th>Bill</th>' + h.months.map((k) => '<th class="amount">' + SHORT_MONTHS[Number(k.slice(5, 7)) - 1] + '</th>').join('') + '<th class="amount">' + h.year + ' total</th></tr>';
  const body = h.rows.map((r) => {
    const cells = r.prices.map((p, i) => {
      const changed = i > 0 && p !== r.prices[i - 1];
      const cls = changed ? ' class="amount hist-changed" title="Changed here — ' + (r.change && r.change.kind === 'win' ? 'won down from ' + money(r.change.from) + ' to ' + money(r.change.to) + ' in ' + monthLabel(r.change.month) : 'price change') + '"' : ' class="amount"';
      return '<td' + cls + '>' + money0(p) + '</td>';
    }).join('');
    return '<tr data-hist-row="' + r.id + '"' + (r.id === pickedId ? ' class="hist-selected"' : '') + '><td><b>' + esc(r.name) + '</b><span class="muted small" style="display:block">' + esc(r.category) + ' · day ' + r.day + '</span></td>' + cells + '<td class="amount"><b>' + money(r.total) + '</b></td></tr>';
  }).join('');
  const totalRow = '<tr class="hist-total"><td><b>All bills</b></td>' + h.monthTotals.map((t) => '<td class="amount"><b>' + money(t) + '</b></td>').join('') + '<td class="amount"><b>' + money(h.grandTotal) + '</b></td></tr>';
  return '<h2>Bill history — what each bill cost, month by month in ' + h.year + '</h2>'
    + '<p style="margin-top:0">Eleven months of bills, from the records only. <b>' + h.changedCount + ' of the ' + h.rows.length + ' bills</b> carry a recorded earlier price — the internet, won down in October, and the two insurances, which rose at renewal. The other ' + h.flatCount + ' show today’s price flat for all eleven months, because no earlier price is on file — no rise or fall is guessed for them.</p>'
    + '<p class="muted small" style="margin-top:0">Pick a bill to read its story below the table — green cells are the months a price changed.</p>'
    + '<p class="hist-picks">' + picks + '</p>'
    + '<div class="table-scroll"><table class="hist-table"><thead>' + head + '</thead><tbody>' + body + totalRow + '</tbody></table></div>'
    + '<p class="muted small">Eleven months of bills come to <b>' + money(h.grandTotal) + '</b> — rent alone is ' + money(h.rows.find((r) => r.id === 'bill-rent') ? h.rows.find((r) => r.id === 'bill-rent').total : 0) + ' of it. The only bill that changed price inside the year is the internet: January–September at $89, October–November at $79. December is not in this table — the month has not happened yet; at today’s prices December’s bills would be ' + money(h.decEstimate) + '.</p>'
    + '<div id="bill-history-detail" class="hist-detail">' + billHistoryDetailHTML(state, pickedId) + '</div>';
}
