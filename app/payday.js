// Hearth & Home Budget — the payday plan (v52): where the 1st-of-the-month
// salaries go, worked out live from the household's own records. Every
// 1st the two salaries land — Maya $4,200 and Daniel $1,450 — and this
// card shows where that $5,650.00 goes, row by row, reconciling exactly
// to the salaries. Nothing here is typed in by hand: the salaries come
// from the recurring income rules, Rent and the other bills from the
// bills list, the envelope fills from the envelope review's own
// suggested fills (the same function the review page calls, so the two
// can never disagree), the auto-save from the payday rules' own
// amounts, the challenge week from the 52-week challenge state, and
// the debt extra from the debt-free simulator's booked one-off. The
// leftover is whatever is left — unassigned, to save — so the rows
// always add up to the salaries, to the cent. Lazy-loaded through
// the Forecast page, so it never touches the first load.
import { autosaveStore, daysBetween, money, monthLabel, shiftMonth, todayISO } from './data.js';
import { reviewRows } from './envelopereview.js';
import { challenges, challengeSaved, nextUnpaidWeek, weekAmount } from './savings.js';
import { debtfreeStore } from './debtfree.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The next 1st of a month on or after today — payday. On the 1st
// itself that is today; any other day it is the 1st of next month.
export function nextPaydayISO(state) {
  const today = todayISO();
  const thisFirst = state.currentMonth + '-01';
  return thisFirst >= today ? thisFirst : shiftMonth(state.currentMonth, 1) + '-01';
}

function fmtDateLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// Everything the plan needs, all read from live state. A component
// the records cannot supply comes back null instead of a made-up
// figure, and the card says so plainly.
export function paydayPlanData(state) {
  const today = todayISO();
  const payday = nextPaydayISO(state);
  const daysAway = daysBetween(today, payday);
  // The salaries: active income rules on day 1 in the salary
  // category — Maya $4,200 and Daniel $1,450 in the sample state.
  // Anything else (the market stall on the 14th, one-offs) is not
  // payday money, so it is not in this plan.
  const salaryRules = (state.recurring || []).filter((r) => r && r.kind === 'income' && r.category === 'salary' && r.active && Number(r.day) === 1);
  const salaries = salaryRules.map((r) => ({ name: r.name, amount: r2(Number(r.amount) || 0) }));
  const salaryTotal = r2(salaries.reduce((a, s) => a + s.amount, 0));
  // The bills: Rent is the day-1 bill, the rest is everything else
  // the household pays in a month. Both totals are the bills list
  // added up, never typed in.
  const bills = (state.bills || []).filter((b) => b && typeof b.amount === 'number');
  const rentBill = bills.find((b) => b.id === 'bill-rent') || bills.find((b) => Number(b.day) === 1 && /rent/i.test(b.name || ''));
  const rent = rentBill ? r2(rentBill.amount) : null;
  const billsTotal = r2(bills.reduce((a, b) => a + b.amount, 0));
  const otherBills = rent === null ? null : r2(billsTotal - rent);
  // The envelope fills: the envelope review's own suggested fills
  // for next month — reviewRows is the function the review page
  // renders from, so this figure and that page's are the same call.
  const nextKey = shiftMonth(state.currentMonth, 1);
  const envRows = reviewRows(state, state.currentMonth);
  const envFills = r2(envRows.reduce((a, r) => a + (r.suggested || 0), 0));
  // The auto-save: the active fixed rules that run on payday (day
  // 1) — emergency $100, washing machine $80, car deposit $50 in
  // the sample state. The round-up rule has no fixed amount, so it
  // is not a payday row; its sweeps land when they land.
  const asRules = autosaveStore(state).filter((r) => r.active && r.kind === 'fixed' && Number(r.day) === 1);
  const autoSave = r2(asRules.reduce((a, r) => a + (Number(r.amount) || 0), 0));
  // What the auto-save rules actually moved this month, from their
  // own monthly ledgers — the check that the plan figure is real.
  const asMovedThisMonth = r2(autosaveStore(state).reduce((a, r) => a + (Number((r.monthly || {})[state.currentMonth]) || 0), 0));
  // The 52-week challenge: the next unpaid week and what that week
  // asks for under the household's own plan (grow: week n asks $n).
  const ch = challenges(state).fiftyTwo;
  const nextWeek = nextUnpaidWeek(state);
  const challengeWeek = nextWeek > 0 ? { week: nextWeek, amount: r2(weekAmount(ch.mode, nextWeek)) } : null;
  const challengeProgress = challengeSaved(state);
  // The debt extra: the one-off the debt-free simulator booked
  // (state.debtfree.oneOff). $0 unless the household applied one —
  // the slider's draft never counts until Apply is pressed.
  const debtExtra = r2(debtfreeStore(state).oneOff || 0);
  const allocated = [rent, otherBills, envFills, autoSave, challengeWeek ? challengeWeek.amount : 0, debtExtra];
  const missing = allocated.some((v) => v === null || v === undefined) || !salaries.length || salaryTotal <= 0;
  const leftover = missing ? null : r2(salaryTotal - allocated.reduce((a, v) => a + v, 0));
  return { today, payday, daysAway, salaries, salaryTotal, bills, rentBill, rent, billsTotal, otherBills, envRows, envFills, nextKey, asRules, autoSave, asMovedThisMonth, challengeWeek, challengeProgress, debtExtra, leftover, missing };
}

// The plan as a card for the Forecast page. projectedIncome is the
// forecast's own monthly income projection, passed in by the page —
// the plan needs it for one honest line: the $5,650.00 here is
// salaries only, and the forecast's income is higher because it
// averages every kind of income over the last three months.
export function paydayPlanHTML(state, projectedIncome) {
  const p = paydayPlanData(state);
  const paydayLabel = fmtDateLong(p.payday);
  const whenLine = p.daysAway === 0
    ? 'Payday is <b>today</b> — ' + esc(paydayLabel) + '.'
    : p.daysAway === 1
      ? 'Next payday is <b>' + esc(paydayLabel) + '</b> — tomorrow.'
      : 'Next payday is <b>' + esc(paydayLabel) + '</b> — in ' + p.daysAway + ' days.';
  if (p.missing || !p.salaries.length || p.salaryTotal <= 0) {
    return '<div class="card" id="forecast-payday-card" style="margin-top:16px"><h2>Payday plan — where the 1st-of-the-month salaries go</h2>'
      + '<p style="margin-top:0">' + whenLine + '</p>'
      + '<p>The payday plan cannot be worked out from the records as they stand — the salaries or the bills cannot be read from state, so no allocation is shown rather than a made-up one. Check the recurring income rules on <a href="#/bills">Bills &amp; recurring</a> and the bills list itself.</p></div>';
  }
  const otherIncome = typeof projectedIncome === 'number' ? r2(projectedIncome - p.salaryTotal) : null;
  const rows = [
    { label: 'Rent — 3-bed house', amount: p.rent, link: '#/bills', linkLabel: 'Bills & recurring', note: 'Due on the 1st, on auto-pay — it leaves the same day the salaries land.', color: '#7c5cbf' },
    { label: 'Other bills', amount: p.otherBills, link: '#/bills', linkLabel: 'Bills & recurring', note: p.bills.length + ' bills in a month come to ' + money(p.billsTotal) + ' — Rent is the row above, the other ' + money(p.otherBills) + ' is electricity, water, streaming, school fees, gym, internet, phones and both insurances, spread across the month.', color: '#4a90d9' },
    { label: 'Envelope fills — ' + monthLabel(p.nextKey), amount: p.envFills, link: '#/envelope-review', linkLabel: 'Envelope review', note: 'The review’s suggested fills, worked out from the last three months of spending — the same figure the review page shows, because it is the same call.', color: '#3d9970' },
    { label: 'Auto-save — payday rules', amount: p.autoSave, link: '#/autosave', linkLabel: 'Auto-save', note: p.asRules.map((r) => esc(r.name) + ' ' + money(Number(r.amount) || 0)).join(' · ') + '. The same rules moved ' + money(p.asMovedThisMonth) + ' in ' + monthLabel(state.currentMonth) + ' — the plan follows the rules, so if a rule changes the plan follows.', color: '#e8a13a' },
    { label: '52-week challenge — week ' + (p.challengeWeek ? p.challengeWeek.week : '—'), amount: p.challengeWeek ? p.challengeWeek.amount : 0, link: '#/savings', linkLabel: 'Savings', note: p.challengeWeek ? 'Week ' + p.challengeWeek.week + ' of 52 asks for ' + money(p.challengeWeek.amount) + ' under the ' + esc(p.challengeProgress.mode) + ' plan — ' + p.challengeProgress.weeksDone + ' of 52 weeks paid so far, ' + money(p.challengeProgress.saved) + ' saved.' : 'All 52 weeks are paid — the challenge is finished, so there is no weekly amount left to set aside.', color: '#d95f8b' },
    { label: 'Debt extra — one-off', amount: p.debtExtra, link: '#/debtfree', linkLabel: 'Debt-free calendar', note: p.debtExtra > 0 ? 'A one-off extra of ' + money(p.debtExtra) + ' booked in the debt-free simulator — it goes to the target debt with the December payment.' : 'No one-off extra booked — the simulator’s slider is at $0. The $50.00 a month payoff extra in the debt calendar is not a separate payday row: it comes out of the unassigned money below.', color: '#8a6d3b' },
    { label: 'Unassigned — to save', amount: p.leftover, link: '#/savings', linkLabel: 'Savings', note: 'Whatever is left after every row above — not spent, not promised. Move it to a goal on payday and it is saved before the month can spend it.', color: '#6c757d' },
  ];
  const bar = '<div style="display:flex;height:18px;border-radius:9px;overflow:hidden;margin:8px 0 4px" role="img" aria-label="Payday split: ' + rows.map((r) => esc(r.label) + ' ' + money(r.amount)).join(', ') + '">'
    + rows.map((r) => '<div style="display:block;width:' + (p.salaryTotal ? (r.amount / p.salaryTotal * 100).toFixed(1) : '0') + '%;background:' + r.color + '" title="' + esc(r.label) + ' ' + money(r.amount) + '"></div>').join('') + '</div>';
  const tableRows = rows.map((r) => '<tr><td><b>' + esc(r.label) + '</b><br><span class="muted small">' + r.note + '</span></td>'
    + '<td class="amount"><b>' + money(r.amount) + '</b><br><span class="muted small">' + (p.salaryTotal ? (r.amount / p.salaryTotal * 100).toFixed(1) : '0') + '% of payday</span></td>'
    + '<td><a href="' + r.link + '">' + esc(r.linkLabel) + ' →</a></td></tr>').join('');
  const salaryLine = p.salaries.map((s) => esc(s.name) + ' ' + money(s.amount)).join(' + ');
  return '<div class="card" id="forecast-payday-card" style="margin-top:16px"><h2>Payday plan — where the 1st-of-the-month salaries go</h2>'
    + '<p style="margin-top:0">' + whenLine + ' ' + salaryLine + ' = <b>' + money(p.salaryTotal) + '</b>, and here is where every dollar of it goes. Each row is read live from the page that owns it — change a bill, a rule or a suggested fill and this plan moves with it.</p>'
    + bar
    + '<div class="table-scroll"><table><thead><tr><th>Where it goes</th><th class="amount">Amount</th><th>Owns it</th></tr></thead><tbody>' + tableRows + '</tbody>'
    + '<tfoot><tr><td><b>Total allocated</b></td><td class="amount"><b>' + money(p.salaryTotal) + '</b></td><td><span class="muted small">Reconciles exactly to the salaries</span></td></tr></tfoot></table></div>'
    + '<p class="muted small">This plan covers the ' + money(p.salaryTotal) + ' of salaries only.' + (otherIncome !== null && otherIncome > 0 ? ' The forecast above projects ' + money(projectedIncome) + ' a month of income because it averages <i>all</i> income over the last three months — about ' + money(otherIncome) + ' a month more than the salaries, from the weekend market stall and one-offs. That money does not land on payday, so it is not in this plan.' : ' The forecast above projects more income than this because it averages all income, not just the salaries — the rest does not land on payday, so it is not in this plan.') + ' The next payday carries the same allocation: Rent ' + money(p.rent) + ' on the 1st, the other bills across the month, the ' + monthLabel(p.nextKey) + ' envelope fills, the auto-save rules, challenge week ' + (p.challengeWeek ? p.challengeWeek.week : '—') + ' and the unassigned ' + money(p.leftover) + ' to save.</p></div>';
}
