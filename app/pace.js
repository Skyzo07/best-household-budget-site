// Hearth & Home Budget — November pace alerts (v41): how each
// category is running against its monthly budget with the days
// elapsed in the month, not against the whole month. Spent so far
// is read off the November transactions; the prorated budget is
// the monthly limit × days elapsed ÷ days in the month; the
// projected month-end is spent so far ÷ days elapsed × days in
// the month — it assumes the pace holds, and the page says so. A
// category is Ahead of pace when it has already spent more than
// its prorated budget, On pace when it is within 10% below it, and
// Under pace when it is further behind. Categories ahead of pace
// link to their cash envelope and to the house rule that caps them,
// where one exists. Rent reads ahead on purpose: it is paid in
// full on the 1st, so the whole month's rent is already out — the
// page names that instead of letting the projection pretend rent
// will be charged again. Lazy-loaded through the Budgets page, so
// it never touches the first load.
import { CATEGORIES, ENVELOPE_DEFS, categorySpend, houseRulesStore, money, monthLabel, monthTotals, monthTransactions, todayISO } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

// Days elapsed in the current month, counted live from today —
// 29 of 30 on 29 November, 30 of 30 once the month is over. A
// month the household has not reached yet has 0 days elapsed, so
// the card says so instead of dividing by zero.
export function paceDays(state) {
  const key = state.currentMonth;
  const [y, m] = key.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const today = todayISO();
  const todayKey = today.slice(0, 7);
  let daysElapsed;
  if (todayKey === key) daysElapsed = Number(today.slice(8, 10));
  else if (todayKey > key) daysElapsed = daysInMonth;
  else daysElapsed = 0;
  return { key, daysInMonth, daysElapsed, label: monthLabel(key) };
}

// One pace row per budgeted category, plus the totals. Every figure
// is recomputed here from the transactions and the budget records
// — the same categorySpend the Budgets page's own bars and
// six-month sparklines use, so the three never disagree.
export function paceSummary(state) {
  const d = paceDays(state);
  const spend = categorySpend(state, d.key);
  const totals = monthTotals(state, d.key);
  const rules = houseRulesStore(state);
  const rows = CATEGORIES.filter((c) => c.budget > 0).map((c) => {
    const budget = state.budgets[c.id] || 0;
    const spent = r2(spend[c.id] || 0);
    const prorated = d.daysElapsed > 0 ? r2(budget * d.daysElapsed / d.daysInMonth) : 0;
    const projected = d.daysElapsed > 0 ? r2(spent / d.daysElapsed * d.daysInMonth) : 0;
    const status = d.daysElapsed === 0 ? 'not-started'
      : spent > prorated ? 'ahead'
      : spent >= 0.9 * prorated ? 'on' : 'under';
    // Paid in full early: the whole month's money for this category
    // went out in a single charge in the first three days — rent on
    // the 1st is the one that qualifies. Its projection is the pace
    // maths, not a forecast: it will not be charged again.
    const txs = monthTransactions(state, d.key).filter((t) => t.kind === 'expense' && t.category === c.id);
    const paidInFull = txs.length === 1 && Number(txs[0].date.slice(8, 10)) <= 3 && spent >= 0.95 * budget;
    const env = ENVELOPE_DEFS.find((e) => e.cats.indexOf(c.id) >= 0) || null;
    const rule = rules.find((r) => r.kind === 'cap' && r.category === c.id) || null;
    return {
      id: c.id, label: c.label, color: c.color, budget, spent, prorated,
      projected, over: r2(projected - budget), status, paidInFull,
      paidDate: paidInFull ? txs[0].date : '',
      env: env ? { id: env.id, label: env.label } : null,
      rule: rule ? { id: rule.id, text: rule.text } : null,
    };
  });
  const budgetTotal = r2(rows.reduce((a, r) => a + r.budget, 0));
  const spentTotal = r2(totals.expense);
  const proratedTotal = r2(rows.reduce((a, r) => a + r.prorated, 0));
  const projectedTotal = r2(rows.reduce((a, r) => a + r.projected, 0));
  // The rent correction: paid-in-full-early categories end the month
  // at what they have already spent, not at their pace projection —
  // so the honest month-end total counts them at the real figure.
  const fullEarlyOver = r2(rows.filter((r) => r.paidInFull).reduce((a, r) => a + (r.projected - r.spent), 0));
  const adjustedProjected = r2(projectedTotal - fullEarlyOver);
  return {
    days: d, rows, budgetTotal, spentTotal, proratedTotal, projectedTotal,
    adjustedProjected, fullEarlyOver,
    ahead: rows.filter((r) => r.status === 'ahead').length,
    on: rows.filter((r) => r.status === 'on').length,
    under: rows.filter((r) => r.status === 'under').length,
  };
}

function statusPill(r) {
  if (r.status === 'ahead') return '<span class="pill over">Ahead of pace</span>';
  if (r.status === 'on') return '<span class="pill">On pace</span>';
  if (r.status === 'not-started') return '<span class="pill">Not started</span>';
  return '<span class="pill" style="background:#e8ede8;color:#5d6d64">Under pace</span>';
}

export function paceHTML(state) {
  const p = paceSummary(state);
  const d = p.days;
  if (d.daysElapsed === 0) {
    return '<div class="card" id="nov-pace" style="margin-top:16px"><h2>' + esc(d.label) + ' pace — not started yet</h2>'
      + '<p class="muted">Today is before ' + esc(d.label) + ', so no days have elapsed and there is no pace to measure yet. Come back once the month has started.</p></div>';
  }
  const head = '<div class="card" id="nov-pace" style="margin-top:16px"><h2>' + esc(d.label) + ' pace — ' + d.daysElapsed + ' of ' + d.daysInMonth + ' days in</h2>'
    + '<p class="muted small" style="margin-top:0">Spent <b>' + money(p.spentTotal) + '</b> of the ' + money(p.budgetTotal) + ' plan so far, against <b>' + money(p.proratedTotal) + '</b> prorated for the days elapsed. Prorated means the monthly limit × ' + d.daysElapsed + ' ÷ ' + d.daysInMonth + ' — what the household should have spent by today if spending ran evenly. Projected month-end is spent so far ÷ ' + d.daysElapsed + ' × ' + d.daysInMonth + ': it assumes the pace holds, nothing more.</p>'
    + '<p style="margin:0 0 12px"><b>' + p.ahead + ' ahead of pace · ' + p.on + ' on pace · ' + p.under + ' under pace.</b> Ahead means already past the prorated figure; on pace means within 10% below it; under pace means further behind — with one day left, under pace is the month finishing under budget, not a warning.</p>';
  const rows = p.rows.map((r) => {
    const links = [];
    if (r.status === 'ahead') {
      if (r.env) links.push('<a href="#/envelopes">Envelope: ' + esc(r.env.label) + ' →</a>');
      if (r.rule) links.push('<a href="#/rules">House rule: ' + esc(r.rule.text) + ' →</a>');
    }
    const note = r.paidInFull
      ? '<br><span class="muted small">Paid in full on ' + r.paidDate.slice(8, 10) + ' ' + esc(d.label.split(' ')[0]) + ' — the whole month is already out, so it reads ahead; it will not rise again before next month.</span>'
      : '';
    const over = r.over > 0
      ? '<span class="neg">' + money(r.over) + ' over</span>'
      : '<span class="pos">' + money(Math.abs(r.over)) + ' under</span>';
    return '<tr><td style="text-align:left"><span class="cat-dot" style="background:' + r.color + '"></span> <b>' + esc(r.label) + '</b>' + note + '</td>'
      + '<td class="amount">' + money(r.spent) + '</td>'
      + '<td class="amount">' + money(r.prorated) + '</td>'
      + '<td>' + statusPill(r) + (links.length ? '<br><span class="small">' + links.join(' · ') + '</span>' : '') + '</td>'
      + '<td class="amount">' + money(r.projected) + '</td>'
      + '<td class="amount">' + over + '</td></tr>';
  }).join('');
  const totalOver = r2(p.projectedTotal - p.budgetTotal);
  const adjOver = r2(p.adjustedProjected - p.budgetTotal);
  const rentNote = p.fullEarlyOver > 0
    ? '<p class="muted small">One correction to the straight projection: ' + p.rows.filter((r) => r.paidInFull).map((r) => esc(r.label)).join(', ') + ' is paid in full early, so its projection overstates the month by ' + money(p.fullEarlyOver) + '. Counting it at what it has really cost, ' + esc(d.label) + ' is on course to end at <b>' + money(p.adjustedProjected) + '</b> — ' + money(Math.abs(adjOver)) + ' under the ' + money(p.budgetTotal) + ' plan.</p>'
    : '';
  return head
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Category</th><th class="amount">Spent so far</th><th class="amount">Prorated budget</th><th>Pace</th><th class="amount">Projected month-end</th><th class="amount">vs budget</th></tr></thead><tbody>'
    + rows
    + '<tr><td style="text-align:left"><b>Total</b></td><td class="amount"><b>' + money(p.spentTotal) + '</b></td><td class="amount"><b>' + money(p.proratedTotal) + '</b></td><td></td><td class="amount"><b>' + money(p.projectedTotal) + '</b></td><td class="amount"><b>' + (totalOver > 0 ? '<span class="neg">' + money(totalOver) + ' over</span>' : '<span class="pos">' + money(Math.abs(totalOver)) + ' under</span>') + '</b></td></tr>'
    + '</tbody></table></div>'
    + rentNote
    + '<p class="muted small">The six-month sparklines below read the same November spending — ' + money(p.spentTotal) + ' out this month — so the pace card, the bars above and the history below all tell the same story. Change a limit in Edit limits and the prorated figures move with it.</p></div>';
}
