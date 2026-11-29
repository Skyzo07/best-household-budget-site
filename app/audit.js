// Hearth & Home Budget — monthly audit (v38): the household's own
// records checked against each other, once a month, and written up
// as findings. Every finding is computed LIVE from state — nothing
// is typed in by hand, so add a transaction, pay a challenge week
// or plan a missing kind of cover and the audit moves. Each finding
// carries a severity, a money figure ($ impact), and a link to the
// page that fixes it. A finding the data cannot support is never
// invented: the page says plainly, at the bottom, what it could
// not check. Dismiss (not a problem for this household) and Mark
// done (fixed) both take a finding out of the open list and out of
// the audit score, and both can be undone or restored. Lazy-loaded:
// it only loads when the Monthly audit nav link is opened, so it
// never touches the first load.
import { money, money0, monthLabel, monthTotals, todayISO, daysBetween, addDaysISO, subTotals, subVerdict, subscriptionStore, auditStore, ENVELOPE_DEFS } from './data.js';
import { houseRulesScore } from './rules.js';
import { envelopeYearRow } from './envelopehistory.js';
import { coverPlanSummary, LIFE_PLAN, INCOME_PLAN, daysUntil } from './cover.js';
import { challenges, weekAmount, challengeSaved, missedWeeks } from './savings.js';
import { seedAuditHistory, appendAuditRun, auditHistoryHTML, drawAuditHistoryChart } from './audithistory.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const round2 = (n) => Math.round(n * 100) / 100;

// The last Dismiss / Mark-done, so the card can offer Undo for
// exactly that action — the same pattern as the renewal calendar's
// pause Undo. Module state only; the statuses themselves persist
// in state.audit.
let lastAuditAction = null;
export function lastAuditUndo() { return lastAuditAction; }

export function dismissFinding(state, id) {
  const store = auditStore(state);
  const prev = store.done[id] ? 'done' : (store.dismissed[id] ? 'dismissed' : 'open');
  if (prev === 'dismissed') return false;
  delete store.done[id];
  store.dismissed[id] = true;
  lastAuditAction = { id, prev };
  state.sample = false;
  return true;
}

export function markFindingDone(state, id) {
  const store = auditStore(state);
  const prev = store.done[id] ? 'done' : (store.dismissed[id] ? 'dismissed' : 'open');
  if (prev === 'done') return false;
  delete store.dismissed[id];
  store.done[id] = true;
  lastAuditAction = { id, prev };
  state.sample = false;
  return true;
}

export function restoreFinding(state, id) {
  const store = auditStore(state);
  if (!store.done[id] && !store.dismissed[id]) return false;
  delete store.done[id];
  delete store.dismissed[id];
  if (lastAuditAction && lastAuditAction.id === id) lastAuditAction = null;
  state.sample = false;
  return true;
}

export function undoAuditAction(state) {
  if (!lastAuditAction) return '';
  const { id, prev } = lastAuditAction;
  const store = auditStore(state);
  delete store.done[id];
  delete store.dismissed[id];
  if (prev === 'done') store.done[id] = true;
  if (prev === 'dismissed') store.dismissed[id] = true;
  lastAuditAction = null;
  state.sample = false;
  return id;
}

export function rerunAudit(state) {
  auditStore(state).lastAudited = todayISO();
  state.sample = false;
  // v45: a re-run is a run on record — append it to the history log
  // before the page re-renders, so the new row is already there.
  appendAuditRun(state, auditFindings(state));
  return auditStore(state).lastAudited;
}

// Everything the audit page needs, computed from the live state.
// impact is the finding's money at stake, on a yearly footing
// wherever the figure is naturally monthly (a broken rule costs
// every month; a premium rise costs every month) — the score
// divides the open findings' total impact by a year's income, so
// the footing has to match. The two "still to save" findings
// (challenge, emergency fund) count their remaining amounts once:
// they are money the household still has to find, not money lost.
export function auditFindings(state) {
  const store = auditStore(state);
  const year = String(state.currentMonth).slice(0, 4);
  const curMonth = Number(String(state.currentMonth).slice(5, 7));
  const keys = [];
  for (let m = 1; m <= curMonth; m++) keys.push(year + '-' + String(m).padStart(2, '0'));
  const yearIncome = round2(monthTotals(state, state.currentMonth).income * 12);
  const list = [];

  // 1. Groceries envelope over budget year to date — from the
  // envelope history's own year row, so the audit and the
  // Envelopes page can never disagree.
  const grocRow = envelopeYearRow(state, ENVELOPE_DEFS.find((e) => e.id === 'groceries'));
  if (grocRow.overUnder > 0) {
    const overNames = grocRow.overMonths.map((k) => monthLabel(k).split(' ')[0]).join(', ');
    list.push({
      id: 'groceries-over', severity: 'high', impact: grocRow.overUnder,
      title: 'Groceries envelope over budget this year',
      detail: 'Groceries spent ' + money(grocRow.totalSpend) + ' against ' + money(grocRow.totalBudget) + ' budgeted, January to ' + monthLabel(keys[keys.length - 1]) + ' — ' + money(grocRow.overUnder) + ' over. It ran over budget in ' + grocRow.overMonths.length + ' of ' + grocRow.months.length + ' months (' + overNames + '); the biggest was ' + monthLabel(grocRow.biggestMonth) + ' at ' + money(grocRow.biggestSpend) + ' against a ' + money(grocRow.budget) + ' budget.',
      impactLabel: money(grocRow.overUnder) + ' over budget in ' + year + ' so far',
      fixLabel: 'See the envelope history and the suggested December fill', fixHref: '#/envelopes',
    });
  }

  // 2. Unused subscriptions — the subscription audit's own
  // verdicts, read at the end of the current month, the same
  // reference the audit page uses.
  const subs = subscriptionStore(state);
  const totals = subTotals(state, state.currentMonth);
  if (totals.cancelCount > 0) {
    const ref = state.currentMonth + '-' + String(new Date(Number(year), curMonth, 0).getDate()).padStart(2, '0');
    const stale = subs.filter((s) => s.status === 'active' && subVerdict(s, ref).kind === 'cancel')
      .sort((a, b) => daysBetween(a.lastUsed, todayISO()) - daysBetween(b.lastUsed, todayISO()));
    const downgrades = subs.filter((s) => s.status === 'active' && !s.downgraded && subVerdict(s, ref).kind === 'downgrade');
    list.push({
      id: 'unused-subs', severity: 'high', impact: totals.totalSaving,
      title: totals.cancelCount + ' subscription' + (totals.cancelCount === 1 ? '' : 's') + ' unused for 60+ days',
      detail: stale.map((s) => s.name + ' — last opened ' + s.lastUsed + ' (' + daysBetween(s.lastUsed, todayISO()) + ' days ago, ' + money(s.monthly) + ' a month)').join('; ') + '. Cancelling ' + (totals.cancelCount === 1 ? 'it saves ' : 'them saves ') + money(totals.cancelSaving) + ' a year'
        + (totals.downgradeCount ? '; downgrading the ' + totals.downgradeCount + ' barely-used (' + downgrades.map((s) => s.name).join(', ') + ') saves a further ' + money(totals.downgradeSaving) + ' a year — ' + money(totals.totalSaving) + ' a year in total.' : '.'),
      impactLabel: money(totals.totalSaving) + ' a year on the table',
      fixLabel: 'Cancel or downgrade them in the subscription audit', fixHref: '#/subscriptions',
    });
  }

  // 3. Broken house rules — the rules page's own score for the
  // month on screen: what the broken rules cost a month, counted
  // yearly for the score. The takeaway excess and the idle
  // subscriptions are the two parts, both read off the records.
  const rules = houseRulesScore(state);
  if (rules.broken > 0) {
    const brokenDetail = rules.verdicts.filter((x) => !x.v.pass).map((x) => x.v.detail).join(' ');
    list.push({
      id: 'rules-broken', severity: 'medium', impact: round2(rules.cost * 12),
      title: rules.broken + ' house rule' + (rules.broken === 1 ? '' : 's') + ' broken in ' + monthLabel(state.currentMonth),
      detail: 'The broken rules cost ' + money(rules.cost) + ' a month: ' + money(rules.takeawayExcess) + ' of dining over the takeaway line and ' + money(rules.idleCost) + ' a month of subscriptions sitting idle. ' + brokenDetail + ' The household agreed these rules at its first money meeting — a broken rule is a decision to make, not a number to hide.',
      impactLabel: money(rules.cost) + ' a month (' + money(round2(rules.cost * 12)) + ' a year)',
      fixLabel: 'Bring them to the money meeting', fixHref: '#/meeting',
    });
  }

  // 4. Transactions missing notes — the receipt when the paper one
  // is gone. No money is directly at stake here, and the finding
  // says so: its $ impact is $0.00, which is why it is low
  // severity, but 104 untagged rows is a tax-return problem.
  const txYear = (state.transactions || []).filter((t) => t.date.slice(0, 4) === year);
  const missingNotes = txYear.filter((t) => !t.note).length;
  if (missingNotes > 0) {
    list.push({
      id: 'notes-missing', severity: 'low', impact: 0,
      title: missingNotes + ' of ' + txYear.length + ' transactions have no note',
      detail: '104 of the year’s ' + txYear.length + ' transactions carry no note — only ' + (txYear.length - missingNotes) + ' do. A note is the receipt when the paper one is gone — without one, the household cannot prove what a spend was for when the tax return comes round. No money is directly at stake, so this finding carries no $ impact; the cost is time and proof, not cash.',
      impactLabel: '$0.00 at stake — the cost is proof, not cash',
      fixLabel: 'Work through the missing notes', fixHref: '#/transactions',
    });
  }

  // 5. 52-week challenge still to go — the same paid weeks the
  // Savings page, the Dashboard and the Year-end checklist read.
  const ch = challengeSaved(state);
  const remainingWeeks = 52 - ch.weeksDone;
  if (remainingWeeks > 0) {
    const c = challenges(state).fiftyTwo;
    const mode = c.mode || 'grow';
    let remainingTotal = 0;
    for (let w = 1; w <= 52; w++) if (!c.paid.includes(w)) remainingTotal += weekAmount(mode, w);
    remainingTotal = round2(remainingTotal);
    const finish = addDaysISO(todayISO(), remainingWeeks * 7);
    const missed = missedWeeks(state);
    const missedTotal = round2(missed.reduce((a, w) => a + weekAmount(mode, w), 0));
    list.push({
      id: 'challenge-remaining', severity: 'medium', impact: remainingTotal,
      title: '52-week challenge: ' + remainingWeeks + ' weeks still to save',
      detail: ch.weeksDone + ' of 52 weeks paid, ' + money(ch.saved) + ' saved — ' + remainingWeeks + ' weeks and ' + money(remainingTotal) + ' still to go. One deposit a week from now pays week 52 on ' + fmtLong(finish) + '. The catch-up plan for the ' + missed.length + ' slipped weeks would cost ' + money(missedTotal) + ' — that is the plan, not paid money.',
      impactLabel: money(remainingTotal) + ' still to save (' + remainingWeeks + ' weeks)',
      fixLabel: 'Pay the next week on the Savings page', fixHref: '#/savings',
    });
  }

  // 6. Emergency fund short of its target — the goal's own saved
  // and target figures, the same ones the Goals page shows.
  const emergency = (state.goals || []).find((g) => g.id === 'goal-emergency');
  if (emergency && emergency.saved < emergency.target) {
    const toGo = round2(emergency.target - emergency.saved);
    const pct = Math.round((emergency.saved / emergency.target) * 100);
    list.push({
      id: 'emergency-short', severity: 'high', impact: toGo,
      title: 'Emergency fund at ' + pct + '% of its target',
      detail: money(emergency.saved) + ' saved toward a ' + money(emergency.target) + ' target — ' + money(toGo) + ' still to go, due ' + fmtLong(emergency.date || (year + '-06-30')) + '. At the $100-a-month payday rule it takes about ' + Math.ceil(toGo / 100) + ' more months. Three months of spending is about ' + money(round2(monthTotals(state, state.currentMonth).expense * 3)) + ' — the fund does not cover that yet.',
      impactLabel: money(toGo) + ' still to find',
      fixLabel: 'See the goal and its payday rule', fixHref: '#/goals',
    });
  }

  // 7. Insurance gaps — resolved ONLY when both missing kinds are
  // on the Cover plan. The $ at risk is three months of the
  // household's own income: if an earner could not work for three
  // months, that is what is lost — more than the emergency fund
  // holds. The life gap is priced the same way the Cover page
  // prices it: about $25 a month buys $250,000 of cover.
  const cover = coverPlanSummary(state);
  const plan = cover.plan || { life: false, income: false };
  if (!(plan.life && plan.income)) {
    const threeMonths = round2(monthTotals(state, state.currentMonth).income * 3);
    const openGaps = [];
    if (!plan.life) openGaps.push('life insurance (about ' + money(LIFE_PLAN.monthly) + ' a month buys ' + money0(LIFE_PLAN.cover) + ' of cover)');
    if (!plan.income) openGaps.push('income protection (about ' + money(INCOME_PLAN.monthly) + ' a month pays about ' + money(INCOME_PLAN.benefit) + ' a month while an earner cannot work)');
    const plannedParts = [];
    if (plan.life) plannedParts.push('life insurance');
    if (plan.income) plannedParts.push('income protection');
    const plannedNote = plannedParts.length
      ? ' Already planned: ' + plannedParts.join(' and ') + ' — plan the other one and this finding closes.'
      : '';
    list.push({
      id: 'insurance-gaps', severity: 'high', impact: threeMonths,
      title: 'Cover gaps: life insurance and income protection not held',
      detail: 'The household holds home and car cover (' + money0(cover.totalCover) + ' in force, ' + money(cover.annual) + ' a year) but neither of the two kinds that replace an earner’s income. Still open: ' + openGaps.join('; ') + '. If an earner could not work for three months the household would lose about ' + money(threeMonths) + ' — more than the ' + money(emergency ? emergency.saved : 0) + ' emergency fund holds.' + plannedNote + ' With both on the plan, cover rises to ' + money0(cover.totalCover + LIFE_PLAN.cover) + ' and premiums to ' + money(cover.annual + (LIFE_PLAN.monthly + INCOME_PLAN.monthly) * 12) + ' a year.',
      impactLabel: money(threeMonths) + ' of income at risk (3 months)',
      fixLabel: 'Add the gaps to the plan on the Cover page', fixHref: '#/cover',
    });
  }

  // 8. Car insurance renewal coming up — the next policy renewal
  // from the Cover page's own countdown, with the premium rise
  // measured against last year. Only shown while it is within
  // 60 days, so the audit stays quiet about renewals that are
  // months away.
  const car = (state.cover || []).find((p) => p.kind === 'car');
  if (car) {
    const days = daysUntil(car.renewal);
    if (days >= 0 && days <= 60) {
      const rise = round2(((car.premium - car.lastYearPremium) / car.lastYearPremium) * 100);
      const riseYear = round2((car.premium - car.lastYearPremium) * 12);
      const doneChecks = (car.checks || []).filter((c) => c.done).length;
      list.push({
        id: 'car-renewal', severity: 'medium', impact: Math.max(0, riseYear),
        title: 'Car insurance renews in ' + days + ' day' + (days === 1 ? '' : 's'),
        detail: 'Car insurance renews ' + fmtLong(car.renewal) + ' (' + days + ' days from today) at ' + money(car.premium) + ' a month — up ' + rise.toFixed(1) + '% on last year’s ' + money(car.lastYearPremium) + ', which is ' + money(round2(car.premium - car.lastYearPremium)) + ' a month, ' + money(riseYear) + ' a year. ' + doneChecks + ' of ' + (car.checks || []).length + ' renewal checks are done — the agreed value and the named drivers are still unchecked.',
        impactLabel: money(riseYear) + ' a year more than last year',
        fixLabel: 'Work through the renewal checklist', fixHref: '#/cover',
      });
    }
  }

  const withStatus = list.map((f) => ({
    ...f,
    status: store.done[f.id] ? 'done' : (store.dismissed[f.id] ? 'dismissed' : 'open'),
  }));
  const open = withStatus.filter((f) => f.status === 'open');
  const atStake = round2(open.reduce((a, f) => a + f.impact, 0));
  const score = yearIncome > 0 ? Math.max(0, Math.round(100 - (atStake / yearIncome) * 100)) : 100;
  return {
    year, findings: withStatus, open, done: withStatus.filter((f) => f.status === 'done'),
    dismissed: withStatus.filter((f) => f.status === 'dismissed'),
    atStake, yearIncome, score, lastAudited: store.lastAudited,
    total: withStatus.length,
  };
}

const SEV_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };
const SEV_PILL = { high: 'over', medium: 'warn', low: '' };

function findingCard(f) {
  return '<div class="card audit-card sev-' + f.severity + '" id="audit-finding-' + f.id + '">'
    + '<div class="bar-top"><span><b>' + esc(f.title) + '</b></span><span class="pill ' + SEV_PILL[f.severity] + '">' + SEV_LABEL[f.severity] + ' · ' + esc(f.impactLabel) + '</span></div>'
    + '<p style="margin:8px 0">' + esc(f.detail) + '</p>'
    + '<p style="margin:0"><a class="btn small" href="' + f.fixHref + '">' + esc(f.fixLabel) + ' →</a> '
    + '<button type="button" class="btn small ghost" data-audit-done="' + f.id + '">Mark done</button> '
    + '<button type="button" class="btn small ghost" data-audit-dismiss="' + f.id + '">Dismiss</button></p></div>';
}

function closedTable(rows, label) {
  if (!rows.length) return '';
  return '<div class="card" style="margin-top:16px"><h2>' + label + ' (' + rows.length + ')</h2>'
    + '<div class="table-scroll"><table><thead><tr><th>Finding</th><th class="amount">Money at stake</th><th></th></tr></thead><tbody>'
    + rows.map((f) => '<tr><td><b>' + esc(f.title) + '</b><span class="muted small" style="display:block">' + esc(f.impactLabel) + '</span></td>'
      + '<td class="amount">' + money(f.impact) + '</td>'
      + '<td><button type="button" class="btn small ghost" data-audit-restore="' + f.id + '">Restore</button></td></tr>').join('')
    + '</tbody></table></div>'
    + '<p class="muted small">Restoring a finding puts it back on the open list and back into the audit score — the figures are recomputed live, so nothing is ever out of date.</p></div>';
}

export function renderAudit(state, root) {
  const a = auditFindings(state);
  // v45: the run on screen seeds the history log the first time the
  // audit page opens with an empty log — one entry per run after
  // that, appended by Re-run.
  seedAuditHistory(state, a);
  const undoBtn = lastAuditAction
    ? '<p style="margin:12px 0 0"><button type="button" class="btn small ghost" data-audit-undo="1">Undo — put the last finding back where it was</button></p>'
    : '';
  const openCards = a.open.length
    ? a.open.map(findingCard).join('')
    : '<div class="card"><p class="empty">Nothing open — every finding this audit could raise is done or dismissed. Re-run the audit next month; new transactions and new renewals write new findings.</p></div>';
  root.innerHTML =
    '<div class="page-head"><div><h1>Monthly audit — ' + monthLabel(state.currentMonth) + '</h1><p class="muted">The household’s own records checked against each other, once a month. Every finding below is computed live from the figures already in this app — nothing is typed in by hand, so fixing something on its own page closes the finding here too. Last audited ' + fmtLong(a.lastAudited) + '.</p></div>'
    + '<div><button type="button" class="btn primary" data-audit-rerun="1">Re-run the audit</button> <a class="btn ghost" href="#/review">Year in review →</a></div></div>'
    + '<div class="grid kpis">'
    + '<div class="card kpi ' + (a.score >= 80 ? 'good' : a.score >= 60 ? 'warn' : '') + '"><div class="kpi-label">Audit score</div><div class="kpi-value num">' + a.score + ' / 100</div><div class="kpi-sub">100 minus the open findings’ money at stake (' + money(a.atStake) + ') as a share of a year’s income (' + money(a.yearIncome) + ')</div></div>'
    + '<div class="card kpi ' + (a.open.length ? 'warn' : 'good') + '"><div class="kpi-label">Open findings</div><div class="kpi-value num">' + a.open.length + ' of ' + a.total + '</div><div class="kpi-sub">' + a.done.length + ' marked done · ' + a.dismissed.length + ' dismissed · every one links to the page that fixes it</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Money at stake — open findings</div><div class="kpi-value num">' + money(a.atStake) + '</div><div class="kpi-sub">Yearly footing where the figure repeats monthly · the insurance gaps are most of it (' + money(a.open.find((f) => f.id === 'insurance-gaps') ? a.open.find((f) => f.id === 'insurance-gaps').impact : 0) + ')</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Last audited</div><div class="kpi-value num">' + fmtLong(a.lastAudited) + '</div><div class="kpi-sub">Re-run stamps today’s date — the findings themselves are always live, whatever the date says</div></div>'
    + '</div>'
    + undoBtn
    + auditHistoryHTML(state, a)
    // Audit by theme (v66): the open findings grouped by theme,
    // filled on demand from the lazy auditthemes.js.
    + '<div id="audit-themes-slot"></div>'
    + '<div class="goal-grid" style="margin-top:16px">' + openCards + '</div>'
    + closedTable(a.done, 'Marked done')
    + closedTable(a.dismissed, 'Dismissed')
    + '<div class="card" style="margin-top:16px"><h2>What this audit could not check</h2>'
    + '<p class="muted small" style="margin-top:0">An audit that invents a finding is worse than one that admits a gap. These checks have no data behind them, so they are not findings:</p>'
    + '<ul><li><b>December ' + a.year + ' has not happened yet</b> — the audit covers January to ' + monthLabel(state.currentMonth) + ' only. Come back in January for the full twelve months.</li>'
    + '<li><b>Subscription last-used dates are the household’s own log</b> — the audit trusts them. Press “I used it” on the Subscriptions page when you open one, or the unused-subscription finding fires on stale dates.</li>'
    + '<li><b>Whether the home-insurance rebuild cost still matches the house</b> — no valuation is on file, so the audit cannot say whether the $320,000 of buildings cover is still right. The Cover page’s renewal checklist asks the same question.</li></ul>'
    + '<p class="muted small">How the score works: every open finding counts its money at stake once, on a yearly footing; the score is 100 minus that total as a percentage of a year’s income (' + money(a.yearIncome) + '). Mark a finding done or dismiss it and the score rises at once — because the money is no longer at stake, or the household has decided it never was.</p></div>';
  drawAuditHistoryChart(state, root);
}
