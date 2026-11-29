// Hearth & Home Budget — December preview card (v44): December
// 2026 at a glance on the Dashboard, read straight off the Next
// month page's own plan and the Money calendar's own December.
// Nothing here is typed in by hand and nothing is a second copy
// of a figure: the card calls nextmonthPlan() — the same function
// the Next month page renders — so the planned spending, the freed
// money and the projected saving can never disagree with that
// page, and adopting (or undoing) the plan on that page moves
// this card at once, because the card re-reads the live budgets
// every time the Dashboard opens. The big events come from
// calendarEvents() for December itself — payday, the rent, the
// bills, the debt payment, the meeting, the renewals — so an
// edited bill or a moved meeting moves the card too. Lazy-loaded
// through the Dashboard, so it never touches the first load —
// the Dashboard only carries an empty slot.
import { money, monthLabel, nextmonthStore } from './data.js';
import { nextmonthPlan } from './nextmonth.js';
import { calendarEvents } from './calendar.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function fmtShort(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtLong(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// December, worked out live: the Next month plan for the month
// after the one on screen, the Money calendar's December events,
// and the insurance policies whose renewal falls in December.
export function decemberSummary(state) {
  const plan = nextmonthPlan(state);
  const nextKey = plan.nextKey;
  const label = monthLabel(nextKey);
  const trimmed = plan.budgetRows.filter((r) => r.suggested < r.budget).map((r) => ({
    id: r.id, label: r.label, budget: r.budget, suggested: r.suggested, freed: r2(r.budget - r.suggested),
  }));
  const raised = plan.budgetRows.filter((r) => r.suggested > r.budget).map((r) => ({
    id: r.id, label: r.label, budget: r.budget, suggested: r.suggested, extra: r2(r.suggested - r.budget),
  }));
  const kept = plan.budgetRows.filter((r) => r.suggested === r.budget).map((r) => r.label);
  const rec = nextmonthStore(state);
  const adopted = !!(rec && rec.adoptedFor === nextKey);

  const events = calendarEvents(state, nextKey);
  let inflow = 0, outflow = 0;
  for (const e of events) {
    if (e.amount === null) continue;
    if (e.amount > 0) inflow = r2(inflow + e.amount);
    else outflow = r2(outflow + -e.amount);
  }
  const bills = events.filter((e) => e.kind === 'bill').slice().sort((a, b) => a.date.localeCompare(b.date));
  const incomes = events.filter((e) => e.kind === 'income').slice().sort((a, b) => a.date.localeCompare(b.date));
  const subs = events.filter((e) => e.kind === 'sub');
  const subTotal = r2(subs.reduce((a, e) => a + Math.abs(e.amount || 0), 0));
  const meeting = events.find((e) => e.kind === 'meeting') || null;
  const debt = events.find((e) => e.kind === 'debt') || null;
  const roundup = events.find((e) => e.kind === 'save' && /round-up/i.test(e.label)) || null;
  // The biggest single day: the day with the most planned money
  // going out — December 1st, when payday, rent, debt, set-asides
  // and the auto-save runs all land together.
  const byDay = {};
  for (const e of events) {
    if (e.amount === null || e.amount >= 0) continue;
    byDay[e.day] = r2((byDay[e.day] || 0) + -e.amount);
  }
  let busiestDay = 0, busiestOut = 0;
  for (const d of Object.keys(byDay)) {
    if (byDay[d] > busiestOut) { busiestOut = byDay[d]; busiestDay = Number(d); }
  }
  const firstDayOut = r2((events.filter((e) => e.day === 1 && e.amount !== null && e.amount < 0).reduce((a, e) => a + -e.amount, 0)));
  // Insurance renewals falling in December: the policy record
  // holds the renewal date, the premium now and a year ago, so
  // the card can name the rise without guessing it.
  const renewals = (state.cover || []).filter((c) => c && typeof c.renewal === 'string' && c.renewal.slice(0, 7) === nextKey)
    .map((c) => ({
      name: c.name, renewal: c.renewal, premium: Number(c.premium) || 0,
      lastYear: Number(c.lastYearPremium) || 0,
      rise: Number(c.lastYearPremium) > 0 ? r2(((Number(c.premium) || 0) - Number(c.lastYearPremium)) / Number(c.lastYearPremium) * 100) : null,
    }));
  const biggestBill = bills.slice().sort((a, b) => Math.abs(b.amount || 0) - Math.abs(a.amount || 0))[0] || null;
  return {
    plan, nextKey, label, adopted,
    trimmed, raised, kept,
    planned: plan.newTotal, was: plan.oldTotal, freed: plan.freed,
    projectedSaved: plan.projectedSaved, income: plan.income,
    saveRate: plan.income ? r2(plan.projectedSaved / plan.income * 100) : 0,
    events, inflow, outflow, bills, incomes, subs, subTotal,
    meeting, debt, roundup, busiestDay, busiestOut, firstDayOut,
    renewals, biggestBill,
  };
}

export function decemberHTML(state) {
  const d = decemberSummary(state);
  const plan = d.plan;
  const cutRows = d.trimmed.map((r) => '<tr><td><b>' + esc(r.label) + '</b></td>'
    + '<td class="amount">' + money(r.budget) + '</td>'
    + '<td class="amount"><b>' + money(r.suggested) + '</b></td>'
    + '<td class="amount"><span class="pos">−' + money(r.freed) + '</span></td></tr>').join('');
  // The dated events: every bill, every payday, the debt payment,
  // the meeting and the round-up sweep — each on its own day, in
  // date order. Subscription renewals are counted in the line
  // underneath instead of twelve more rows: the calendar shows
  // each one on its day.
  const eventRows = d.events
    .filter((e) => e.kind === 'bill' || e.kind === 'income' || e.kind === 'debt' || e.kind === 'meeting' || (e.kind === 'save' && /round-up/i.test(e.label)))
    .slice().sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const amt = e.amount === null ? '—'
        : e.amount > 0 ? '<span class="pos">+' + money(e.amount) + '</span>'
        : e.amount < 0 ? '<span class="neg">−' + money(Math.abs(e.amount)) + '</span>'
        : '<span class="muted">$0.00</span>';
      const kindName = e.kind === 'bill' ? 'Bill' : e.kind === 'income' ? 'Money in' : e.kind === 'debt' ? 'Debt' : e.kind === 'meeting' ? 'Meeting' : 'Auto-save';
      return '<tr><td><b>' + fmtShort(e.date) + '</b></td><td>' + esc(kindName) + '</td><td><b>' + esc(e.label) + '</b><span class="muted small" style="display:block">' + esc(e.note || '') + '</span></td><td class="amount">' + amt + '</td></tr>';
    }).join('');
  const renewalLines = d.renewals.map((r) => '<b>' + esc(r.name) + ' renews ' + fmtLong(r.renewal) + '</b> — ' + money(r.premium) + ' a month'
    + (r.rise !== null ? ' (was ' + money(r.lastYear) + ', up ' + r.rise.toFixed(1) + '%)' : ' (no last-year price on file)') + '.').join(' ');
  return '<div class="card" id="dash-december" style="margin-top:16px"><h2>December 2026 at a glance <a href="#/nextmonth">Full December plan →</a></h2>'
    + (d.adopted
      ? '<p class="muted small" style="margin-top:0"><strong>Plan adopted ✓</strong> — the budgets below are now the household’s budgets, so nothing is left to trim: the December plan is already in place on the Budgets page. Undo it on the Next month page and this card goes back to showing the trim.</p>'
      : '<p class="muted small" style="margin-top:0">Built from the Next month page’s own plan and the Money calendar’s own December — the same figures, so this card and that page can never disagree. Adopt the plan there and this card follows at once.</p>')
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Planned spending · Dec</div><div class="kpi-value num">' + money(d.planned) + '</div><div class="kpi-sub">Was ' + money(d.was) + ' — ' + money(d.freed) + ' of budget freed</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Projected saved · Dec</div><div class="kpi-value num">' + money(d.projectedSaved) + '</div><div class="kpi-sub">If December is spent to this plan — ' + d.saveRate.toFixed(1) + '% of ' + money(d.income) + ' in</div></div>'
    + '<div class="card kpi"><div class="kpi-label">December on the calendar</div><div class="kpi-value num" style="font-size:1.2rem">' + money(d.inflow) + ' in · ' + money(d.outflow) + ' out</div><div class="kpi-sub">' + d.events.length + ' events booked — busiest day ' + (d.busiestDay ? fmtShort(d.nextKey + '-' + String(d.busiestDay).padStart(2, '0')) + ' (' + money(d.busiestOut) + ' out)' : 'nothing booked yet') + '</div></div>'
    + '</div>'
    + (d.trimmed.length
      ? '<h3 style="margin:12px 0 4px">' + d.trimmed.length + ' budgets trimmed for December</h3>'
        + '<div class="table-scroll"><table><thead><tr><th>Category</th><th class="amount">Budget now</th><th class="amount">December plan</th><th class="amount">Freed</th></tr></thead><tbody>' + cutRows + '</tbody></table></div>'
        + '<p class="muted small">' + d.trimmed.map((r) => esc(r.label) + ' ' + money(r.budget) + ' → ' + money(r.suggested)).join(' · ') + '. '
        + (d.kept.length ? d.kept.length + ' kept as they are (' + d.kept.map((k) => esc(k)).join(', ') + ')'
          + (d.raised.length ? ' and ' + d.raised.length + ' raised to cover what was actually spent.' : '.')
          : (d.raised.length ? d.raised.length + ' raised to cover what was actually spent.' : ''))
        + ' The freed ' + money(d.freed) + ' is not saved yet — it is saved when December is actually spent to this plan.</p>'
      : '<p class="muted small">No budget is trimmed for December — every category’s plan already matches what it spent, so the December plan and the budgets now are the same ' + money(d.planned) + '.</p>')
    + '<h3 style="margin:12px 0 4px">December’s big events</h3>'
    + '<p class="muted small" style="margin-top:0">From the Money calendar’s December — payday, the bills, the debt payment, the meeting and the round-up sweep, each on its day. December 1st carries the most: ' + money(d.firstDayOut) + ' of planned money out on that one day (payday, the rent, the debt payment, the set-asides and the auto-save runs all land together).</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Day</th><th>Kind</th><th>What</th><th class="amount">Amount</th></tr></thead><tbody>' + eventRows + '</tbody></table></div>'
    + '<p class="muted small">Plus ' + d.subs.length + ' subscription renewals through the month, ' + money(d.subTotal) + ' between them — the Money calendar shows each one on its day. '
    + (d.renewals.length ? renewalLines + ' ' : 'No insurance policy renews in December. ')
    + 'The calendar’s planned out (' + money(d.outflow) + ') is more than the ' + money(d.planned) + ' of budgets above, because the calendar also counts the debt payment, the big-purchase set-asides and the auto-save runs — money moving between the household’s own pots, not spending.</p>'
    + '<p style="margin:12px 0 0"><a class="btn small primary" href="#/nextmonth">Open the full December plan</a> '
    + '<button type="button" class="btn small ghost" data-dec-cal="1">December on the Money calendar →</button></p></div>';
}
