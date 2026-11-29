// Hearth & Home Budget — app shell: routing, dialogs, add/edit/delete,
// CSV export and reset. State lives in data.js and persists to localStorage.
import { loadState, saveState, sampleState, CATEGORIES, categoryById, meetingForMonth, money, monthLabel, networthSummary, todayISO, uid, memberChallengeStore, shiftMonth, backupStore } from './data.js';
import { renderDashboard, renderTransactions, renderBudgets, renderGoals, renderInsights, setInsightCat, visibleTransactions } from './views.js';

let state = loadState();
let txFilter = { q: '', cat: 'all', kind: 'all', who: 'all', from: '', to: '', notes: 'all', noteQ: '' };
let editingTxId = null;
let editingGoalId = null;
// The transaction whose note is being edited inline (v32). Null
// when no editor is open; the editor lives in the table row itself,
// so this is the only extra state the notes feature needs.
let editingNoteTxId = null;

const $ = (sel, root) => (root || document).querySelector(sel);
const app = $('#app');

function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const base = h.split('/')[0];
  return ['score', 'cover', 'negotiate', 'backup', 'yearend', 'timeline', 'transactions', 'budgets', 'bills', 'grocery', 'members', 'goals', 'savings', 'envelopes', 'envelope-review', 'subscriptions', 'annual', 'insights', 'forecast', 'review', 'audit', 'networth', 'whatif', 'checkin', 'bigbuys', 'streaks', 'autosave', 'meeting', 'nextmonth', 'rules', 'reports', 'stores', 'debtfree', 'calendar', 'when'].includes(base) ? base : 'dashboard';
}

// Person id from a #/members/<id> hash, or '' on the members overview.
function currentMemberId() {
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/');
  return parts[0] === 'members' && parts[1] ? parts[1] : '';
}

// v65 — the "More pages" button shows the current page when it
// lives in the drop-down panel, so the bar always says where you
// are, and the panel closes on every navigation (a link click, a
// hashchange, or the initial load). Called from showView after
// the nav links' own .active toggling.
function syncMoreNavButton(route) {
  const btn = $('#more-nav-btn');
  const panel = $('#more-nav-panel');
  if (!btn || !panel) return;
  const link = panel.querySelector('[data-nav="' + route + '"]');
  btn.classList.toggle('active', !!link);
  btn.textContent = (link ? link.textContent : 'More pages') + ' ▾';
  panel.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
}

async function showView(route) {
  for (const name of ['dashboard', 'score', 'cover', 'negotiate', 'backup', 'yearend', 'timeline', 'transactions', 'budgets', 'bills', 'grocery', 'members', 'goals', 'savings', 'envelopes', 'envelope-review', 'subscriptions', 'annual', 'insights', 'forecast', 'review', 'audit', 'networth', 'whatif', 'checkin', 'bigbuys', 'streaks', 'autosave', 'meeting', 'nextmonth', 'rules', 'reports', 'stores', 'debtfree', 'calendar', 'when']) {
    $('#view-' + name).hidden = name !== route;
  }
  for (const a of document.querySelectorAll('[data-nav]')) {
    a.classList.toggle('active', a.dataset.nav === route);
  }
  // v65 — the "More pages" button shows the current page when it
  // lives in the drop-down, so the bar always says where you are,
  // and the panel closes on every navigation.
  syncMoreNavButton(route);
  $('#month-label').textContent = monthLabel(state.currentMonth);
  const root = $('#view-' + route);
  // Dashboard (v26): the score strip is filled in on demand — the
  // Dashboard stays first-load, and the strip is the same live score
  // the Money score page shows, dropped into its empty slot.
  if (route === 'dashboard') {
    renderDashboard(state, root);
    // Dashboard (v42): the Today card loads on demand into its
    // slot — the same pattern as the score strip below it. It
    // reads the calendar and today's transactions, so it always
    // agrees with the Money calendar and the Transactions page.
    const td = await import('./today.js');
    const tstrip = $('#dash-today-strip', root);
    if (tstrip) tstrip.innerHTML = td.todayHTML(state);
    const sc = await import('./score.js');
    const strip = $('#dash-score-strip', root);
    if (strip) strip.innerHTML = sc.scoreStripHTML(state);
    const ye = await import('./yearend.js');
    const yeStrip = $('#dash-yearend-strip', root);
    if (yeStrip) yeStrip.innerHTML = ye.yearendStripHTML(state);
    // Dashboard (v44): the December preview loads on demand
    // into its slot — the same pattern as the strips above it.
    // It reads the Next month plan and the Money calendar's
    // December, so it always agrees with both of those pages.
    const dc = await import('./december.js');
    const dStrip = $('#dash-december-strip', root);
    if (dStrip) dStrip.innerHTML = dc.decemberHTML(state);
    // Dashboard (v68): the top-3 money moves load on demand
    // into their slot — the same pattern as the strips above it.
    // Each move is the owning page's own figure, so cancelling a
    // subscription, raising the debt extra or winning a renewal
    // takes the move off this card at once.
    fillTopMovesSlot();
  }
  if (route === 'transactions') {
    renderTransactions(state, root, txFilter, editingNoteTxId);
    // Transactions (v40): the recurring detector loads on demand
    // into its slot — the same pattern as the Insights lazy cards.
    fillRecurringSlot();
    // Transactions (v72): the possible-duplicate detector loads
    // on demand into its own slot, right below the detector.
    fillDupesSlot();
    // Transactions (v43): the top-payees ranking loads on demand
    // into its own slot, right below the detector.
    fillPayeesSlot();
    // Transactions (v58): the income-by-source table loads on
    // demand into its own slot, below the payee ranking.
    fillIncomeSourceSlot();
    // Transactions (v59): the spending-by-third table loads on
    // demand into its own slot, below the income table.
    fillThirdSlot();
  }
  if (route === 'budgets') {
    renderBudgets(state, root);
    // Budgets (v41): the November pace alerts load on demand into
    // their slot — the same pattern as the Transactions detector.
    fillPaceSlot();
    // Budgets (v49): the budget-vs-actual year table loads on
    // demand into its slot — the same pattern as the pace card.
    fillBvaSlot();
  }
  if (route === 'goals') {
    renderGoals(state, root);
    // Goals (v46): the progress timeline loads on demand into its
    // slot — the same pattern as the Net worth line chart.
    fillGoalTimelineSlot();
    // Goals (v65): the funding-priority ranking loads on demand
    // into its slot, same pattern as the timeline above it.
    fillGoalFundSlot();
  }
  if (route === 'insights') {
    renderInsights(state, root);
    // Insights (v34): the Top 10 and the creep cards load on demand
    // — the Insights page stays first-load, and the cards are the
    // same live figures the Timeline and Negotiate pages show.
    const t10 = await import('./top10.js');
    const s1 = $('#insight-top10-slot', root);
    if (s1) s1.innerHTML = t10.top10HTML(state);
    const s2 = $('#insight-creep-slot', root);
    if (s2) s2.innerHTML = t10.creepHTML(state);
    // Insights (v39): the category monthly trends load on demand —
    // eleven months of every category, straight from the transactions.
    const ct = await import('./categorytrends.js');
    const s3 = $('#insight-trends-slot', root);
    if (s3) { s3.innerHTML = ct.trendsHTML(state); ct.drawTrendChart(state, root); }
    // Insights (v57): the category-of-the-month card loads on
    // demand — one winner per month, from the same trends table
    // the card above renders, so the two can never disagree.
    const cm = await import('./catmonth.js');
    const s4 = $('#insight-catmonth-slot', root);
    if (s4) s4.innerHTML = cm.catMonthHTML(state);
    // Insights (v48): the income-vs-spending bars load on demand
    // into their slot — the same pattern as the trends card.
    fillIncomeBarsSlot();
    // Insights (v71): the month-over-month card loads on demand
    // into its slot — the same pattern as the bars above it.
    fillMomSlot();
  }
  // New sections load on demand so the first load stays small.
  if (route === 'bills') {
    (await import('./bills.js')).renderBills(state, root);
    // Bills (v62): the bill-cost-per-day card loads on demand
    // into its slot, same pattern as the Subscriptions by-month
    // table — the picked month survives re-renders because it
    // lives in billperday.js module state.
    fillBillPerDaySlot();
  }
  if (route === 'grocery') (await import('./grocery.js')).renderGrocery(state, root);
  if (route === 'members') (await import('./members.js')).renderMembers(state, root, currentMemberId());
  if (route === 'annual') {
    (await import('./annual.js')).renderAnnual(state, root);
    // Annual (v63): the year-in-numbers card loads on demand into
    // its slot, same pattern as the bill-per-day card — every
    // figure on it is computed live from the same functions the
    // pages it links to already use.
    fillYearNumbersSlot();
  }
  if (route === 'savings') {
    (await import('./savings.js')).renderSavings(state, root);
    // Savings (v46): the savings-milestones card loads on demand
    // into its slot, same pattern as the Goals timeline.
    fillSaveMilestonesSlot();
  }
  if (route === 'envelopes') (await import('./envelopes.js')).renderEnvelopes(state, root);
  if (route === 'envelope-review') (await import('./envelopereview.js')).renderEnvelopeReview(state, root);
  if (route === 'score') (await import('./score.js')).renderScore(state, root);
  if (route === 'cover') (await import('./cover.js')).renderCover(state, root);
  if (route === 'negotiate') (await import('./negotiate.js')).renderNegotiate(state, root);
  if (route === 'backup') (await import('./backup.js')).renderBackup(state, root);
  if (route === 'yearend') (await import('./yearend.js')).renderYearend(state, root);
  if (route === 'timeline') (await import('./timeline.js')).renderTimeline(state, root);
  if (route === 'subscriptions') {
    (await import('./subscriptions.js')).renderSubscriptions(state, root);
    // Subscriptions (v42): the cost-per-use ranking loads on
    // demand into its slot, same pattern as the Budgets pace card.
    fillCpuSlot();
    // Subscriptions (v61): the spend-by-month table loads on
    // demand into its slot, same pattern as the ranking above it.
    fillSubMonthSlot();
    // Subscriptions (v64): the by-category split loads on demand
    // into its slot, same pattern as the table above it.
    fillSubByCatSlot();
  }
  if (route === 'reports') (await import('./reports.js')).renderReports(state, root);
  if (route === 'forecast') (await import('./forecast.js')).renderForecast(state, root);
  if (route === 'review') (await import('./review.js')).renderReview(state, root);
  if (route === 'audit') {
    (await import('./audit.js')).renderAudit(state, root);
    // Audit (v66): the by-theme grouping loads on demand into
    // its slot, same pattern as the goal funding priority.
    fillAuditThemesSlot();
  }
  if (route === 'networth') {
    (await import('./networth.js')).renderNetworth(state, root);
    // Net worth (v41): the monthly line chart loads on demand into
    // its slot, same pattern as the Budgets pace card.
    fillNwChartSlot();
    // Net worth (v67): the owns-vs-owes chart loads on demand into
    // its slot, same pattern as the line chart above it.
    fillNwCompSlot();
  }
  if (route === 'whatif') (await import('./whatif.js')).renderWhatif(state, root);
  if (route === 'checkin') (await import('./checkin.js')).renderCheckin(state, root);
  if (route === 'bigbuys') {
    (await import('./bigbuys.js')).renderBigbuys(state, root);
    // Big purchases (v48): the funding countdown loads on demand
    // into its slot — the same pattern as the Net worth line chart.
    fillBbCountdownSlot();
  }
  if (route === 'streaks') (await import('./streaks.js')).renderStreaks(state, root);
  if (route === 'autosave') (await import('./autosave.js')).renderAutosave(state, root);
  if (route === 'meeting') {
    (await import('./meeting.js')).renderMeeting(state, root);
    // Meeting (v53): the history card loads on demand into its
    // slot — the same pattern as the Transactions payee ranking.
    fillMeetingHistorySlot();
  }
  if (route === 'nextmonth') (await import('./nextmonth.js')).renderNextmonth(state, root);
  if (route === 'rules') (await import('./rules.js')).renderRules(state, root);
  if (route === 'stores') {
    (await import('./stores.js')).renderStores(state, root);
    // Stores (v53): the visit-frequency table loads on demand
    // into its slot — the same pattern as the payee ranking.
    fillStoresFrequencySlot();
    // Stores (v58): the store-of-the-month table loads on demand
    // into its slot, below the frequency table.
    fillStoreMonthSlot();
  }
  if (route === 'debtfree') (await import('./debtfree.js')).renderDebtfree(state, root);
  if (route === 'calendar') {
    (await import('./calendar.js')).renderCalendar(state, root);
    // Calendar (v69): the reconciliation card loads on demand
    // into its slot — the same pattern as the Dashboard's Top 3
    // money moves.
    fillCalReconSlot();
    // Calendar (v70): the by-item card loads the same way.
    fillCalItemsSlot();
  }
  if (route === 'when') (await import('./when.js')).renderWhen(state, root);
  window.scrollTo(0, 0);
}

function rerender() { showView(currentRoute()); }

// Recurring detector (v40): fills the Transactions page's slot
// from the lazy recurring.js module. Called both on a full route
// render and on a live re-render (filter typing, note edits),
// because re-rendering the view replaces the slot's contents —
// the import is cached after the first load, so the refill is
// cheap, and the detector always reads the current transactions.
async function fillRecurringSlot() {
  if (currentRoute() !== 'transactions') return;
  const rc = await import('./recurring.js');
  const slot = $('#tx-recurring-slot', $('#view-transactions'));
  if (slot) slot.innerHTML = rc.recurringHTML(state);
}

// Possible duplicates (v72): fills the Transactions page's slot
// from the lazy dupes.js module. Called both on a full route
// render and on a live re-render, because re-rendering the view
// replaces the slot's contents — the import is cached after the
// first load, and the detector always reads the current
// transactions, so an added or deleted charge moves the card at
// once. Dismissals survive because they live in state.dupes.
async function fillDupesSlot() {
  if (currentRoute() !== 'transactions') return;
  const dp = await import('./dupes.js');
  const slot = $('#tx-dupes-slot', $('#view-transactions'));
  if (slot) slot.innerHTML = dp.dupesHTML(state);
}

// Top 3 money moves (v68): fills the Dashboard's slot from the
// lazy topmoves.js module. Called on a full route render; the
// card reads the audit, the meeting decisions and the negotiate
// targets live, so a change on any of those pages moves this
// card the next time the Dashboard renders — cancelling the
// flagged subscriptions drops it to the two remaining moves.
async function fillTopMovesSlot() {
  if (currentRoute() !== 'dashboard') return;
  const tm = await import('./topmoves.js');
  const slot = $('#dash-topmoves-strip', $('#view-dashboard'));
  if (slot) slot.innerHTML = tm.topMovesHTML(state);
}

// Calendar vs actual (v69): fills the Money calendar's slot
// from the lazy calrecon.js module. Called on a full route
// render and on a live re-render, because re-rendering the view
// replaces the slot's contents — the import is cached after the
// first load, and the card reads the calendar's own events and
// the month's transactions live, so marking a bill paid or
// adding a transaction moves the reconciliation at once.
async function fillCalReconSlot() {
  if (currentRoute() !== 'calendar') return;
  const rc = await import('./calrecon.js');
  const slot = $('#cal-recon-slot', $('#view-calendar'));
  if (slot) slot.innerHTML = rc.calReconHTML(state);
}

// Planned vs actual by item (v70): fills the Money calendar's
// second slot from the lazy calitems.js module. Same pattern as
// the reconciliation slot above — called on a full route render
// and on a live re-render, because re-rendering the view
// replaces the slot's contents.
async function fillCalItemsSlot() {
  if (currentRoute() !== 'calendar') return;
  const ci = await import('./calitems.js');
  const slot = $('#cal-items-slot', $('#view-calendar'));
  if (slot) slot.innerHTML = ci.calItemsHTML(state);
}

// Re-render just the Transactions view (used after opening,
// saving or cancelling a note editor, and while typing in the
// filters — so the list never jumps back to the top of the page).
function renderTransactionsLive() {
  if (currentRoute() !== 'transactions') return;
  renderTransactions(state, $('#view-transactions'), txFilter, editingNoteTxId);
  fillRecurringSlot();
  fillDupesSlot();
  fillPayeesSlot();
  fillIncomeSourceSlot();
  fillThirdSlot();
}

// Top payees (v43): fills the Transactions page's slot from the
// lazy payees.js module. Called on a full route render and on a
// live re-render, because re-rendering the view replaces the
// slot's contents — the import is cached after the first load,
// and the picked payee lives in payees.js, so the detail
// survives the refill.
async function fillPayeesSlot() {
  if (currentRoute() !== 'transactions') return;
  const py = await import('./payees.js');
  const slot = $('#tx-payees-slot', $('#view-transactions'));
  if (slot) slot.innerHTML = py.payeeHTML(state);
}

// Meeting history (v53): fills the Meeting page's slot from the
// lazy meetinghistory.js module. Called on a full route render
// and on a live re-render, because re-rendering the view
// replaces the slot's contents — the same pattern as the payee
// ranking above it.
async function fillMeetingHistorySlot() {
  if (currentRoute() !== 'meeting') return;
  const mh = await import('./meetinghistory.js');
  const slot = $('#meeting-history-slot', $('#view-meeting'));
  if (slot) slot.innerHTML = mh.meetingHistoryHTML(state);
}

// Income by source (v58): fills the Transactions page's slot
// from the lazy incomesource.js module. Called on a full route
// render and on a live re-render, because re-rendering the view
// replaces the slot's contents — the import is cached after the
// first load, and the picked source lives in incomesource.js, so
// the detail survives the refill.
async function fillIncomeSourceSlot() {
  if (currentRoute() !== 'transactions') return;
  const ic = await import('./incomesource.js');
  const slot = $('#tx-income-slot', $('#view-transactions'));
  if (slot) slot.innerHTML = ic.incomeSourceHTML(state);
}

// Spending by time of month (v59): fills the Transactions
// page's slot from the lazy thirdmonth.js module. Called on a
// full route render and on a live re-render, because re-rendering
// the view replaces the slot's contents — the import is cached
// after the first load, and the picked third lives in
// thirdmonth.js, so the detail survives the refill.
async function fillThirdSlot() {
  if (currentRoute() !== 'transactions') return;
  const tm = await import('./thirdmonth.js');
  const slot = $('#tx-third-slot', $('#view-transactions'));
  if (slot) slot.innerHTML = tm.thirdMonthHTML(state);
}

// Store visit frequency (v53): fills the Stores page's slot
// from the lazy storefrequency.js module. Called on a full route
// render and on a live re-render — the picked shop and the sort
// live in storefrequency.js, so the detail survives the refill.
async function fillStoresFrequencySlot() {
  if (currentRoute() !== 'stores') return;
  const sf = await import('./storefrequency.js');
  const slot = $('#stores-frequency-slot', $('#view-stores'));
  if (slot) slot.innerHTML = sf.storeFrequencyHTML(state);
}

// Store of the month (v58): fills the Stores page's slot from
// the lazy storemonth.js module. Called on a full route render
// and on a live re-render — the picked month lives in
// storemonth.js, so the detail survives the refill.
async function fillStoreMonthSlot() {
  if (currentRoute() !== 'stores') return;
  const sm = await import('./storemonth.js');
  const slot = $('#stores-month-slot', $('#view-stores'));
  if (slot) slot.innerHTML = sm.storeMonthHTML(state);
}

// November pace alerts (v41): fills the Budgets page's slot from
// the lazy pace.js module. Called on a full route render and after
// a budget edit, because a new limit moves every prorated figure
// on the card — the import is cached after the first load, so the
// refill is cheap, and the card always reads the current budgets.
async function fillPaceSlot() {
  if (currentRoute() !== 'budgets') return;
  const pc = await import('./pace.js');
  const slot = $('#budgets-pace-slot', $('#view-budgets'));
  if (slot) slot.innerHTML = pc.paceHTML(state);
}

// Budget vs actual by month (v49): fills the Budgets page's slot
// from the lazy budgetvsactual.js module. Called on a full route
// render and after a budget edit, because a new limit moves every
// cell in the year table — the import is cached after the first
// load, and the picked category survives because it lives in
// budgetvsactual.js.
async function fillBvaSlot() {
  if (currentRoute() !== 'budgets') return;
  const bva = await import('./budgetvsactual.js');
  const slot = $('#budgets-bva-slot', $('#view-budgets'));
  if (slot) slot.innerHTML = bva.budgetVsActualHTML(state);
}

// Cost per use (v42): fills the Subscriptions page's slot from
// the lazy costperuse.js module. Called on a full route render;
// every subscription action re-renders the whole view, so the
// ranking always reads the current subscriptions and usage log —
// cancelling one drops it from the ranking, "I used it" adds a
// use and moves it.
async function fillCpuSlot() {
  if (currentRoute() !== 'subscriptions') return;
  const cpu = await import('./costperuse.js');
  const slot = $('#sub-costperuse-slot', $('#view-subscriptions'));
  if (slot) slot.innerHTML = cpu.costPerUseHTML(state);
}

// Subscription spend by month (v61): fills the Subscriptions
// page's slot from the lazy subbymonth.js module. Called on a
// full route render; every subscription action re-renders the
// whole view, so the table always reads the current
// subscriptions — cancelling one drops it from every month,
// adding one adds it to every month, and the picked month
// survives because it lives in subbymonth.js.
async function fillSubMonthSlot() {
  if (currentRoute() !== 'subscriptions') return;
  const sbm = await import('./subbymonth.js');
  const slot = $('#sub-bymonth-slot', $('#view-subscriptions'));
  if (slot) slot.innerHTML = sbm.subByMonthHTML(state);
}

// Subscriptions by category (v64): fills the Subscriptions
// page's slot from the lazy subbycat.js module. Called on a full
// route render; every subscription action re-renders the whole
// view, so the split always reads the current subscriptions —
// cancelling one takes its category down by exactly its monthly
// amount, and the picked category survives because it lives in
// subbycat.js.
async function fillSubByCatSlot() {
  if (currentRoute() !== 'subscriptions') return;
  const sbc = await import('./subbycat.js');
  const slot = $('#sub-bycat-slot', $('#view-subscriptions'));
  if (slot) slot.innerHTML = sbc.subByCatHTML(state);
}

// Year in numbers (v63): fills the Annual page's slot from the
// lazy yearnumbers.js module. Called on a full route render; the
// card reads the current transactions, so a new transaction or an
// edited budget moves every figure on it at once; the card has no
// picker, only live figures.
async function fillYearNumbersSlot() {
  if (currentRoute() !== 'annual') return;
  const yn = await import('./yearnumbers.js');
  const slot = $('#annual-yearnumbers-slot', $('#view-annual'));
  if (slot) slot.innerHTML = yn.yearNumbersHTML(state);
}

// Bill cost per day (v62): fills the Bills page's slot from
// the lazy billperday.js module. Called on a full route render;
// every bill action re-renders the whole view, so the per-day
// figures always read the current bills — deleting one drops it
// from every month, and the picked month survives because it
// lives in billperday.js.
async function fillBillPerDaySlot() {
  if (currentRoute() !== 'bills') return;
  const bpd = await import('./billperday.js');
  const slot = $('#bill-perday-slot', $('#view-bills'));
  if (slot) slot.innerHTML = bpd.billPerDayHTML(state);
}

// Goal progress timeline (v46): fills the Goals page's slot from
// the lazy goaltimeline.js module. Called on a full route render
// and on a live re-render — a +$100 press re-renders the page,
// which would otherwise wipe the timeline, and the picker
// selection survives because it lives in goaltimeline.js.
async function fillGoalTimelineSlot() {
  if (currentRoute() !== 'goals') return;
  const gt = await import('./goaltimeline.js');
  const slot = $('#goal-timeline-slot', $('#view-goals'));
  if (slot) slot.innerHTML = gt.goalTimelineHTML(state);
}

// Audit by theme (v66): fills the Monthly audit page's slot
// from the lazy auditthemes.js module. Called on a full route
// render and on a live re-render; the grouping reads the audit's
// own computed findings, so dismissing a finding moves its
// theme's total by exactly that finding's money at stake.
async function fillAuditThemesSlot() {
  if (currentRoute() !== 'audit') return;
  const audit = await import('./audit.js');
  const at = await import('./auditthemes.js');
  const slot = $('#audit-themes-slot', $('#view-audit'));
  if (slot) slot.innerHTML = at.auditThemesHTML(audit.auditFindings(state), state);
}

// Goal funding priority (v65): fills the Goals page's slot from
// the lazy goalfund.js module. Called on a full route render; a
// +$100 press re-renders the whole view, so the order always reads
// the current balances — the distance to the next milestone moves
// by exactly $100 with every press.
async function fillGoalFundSlot() {
  if (currentRoute() !== 'goals') return;
  const gf = await import('./goalfund.js');
  const slot = $('#goal-fund-slot', $('#view-goals'));
  if (slot) slot.innerHTML = gf.goalFundHTML(state);
}

// Savings milestones (v46): fills the Savings page's slot from
// the lazy savemilestones.js module.
async function fillSaveMilestonesSlot() {
  if (currentRoute() !== 'savings') return;
  const sm = await import('./savemilestones.js');
  const slot = $('#save-milestones-slot', $('#view-savings'));
  if (slot) slot.innerHTML = sm.saveMilestonesHTML(state);
}

// Monthly net-worth line chart (v41): fills the Net worth page's
// slot from the lazy nwchart.js module and draws the chart. Called
// on a full route render and on a live re-render — typing a target
// re-renders the page, which would otherwise wipe the chart, and
// the picker selection survives because it lives in nwchart.js.
async function fillNwChartSlot() {
  if (currentRoute() !== 'networth') return;
  const nc = await import('./nwchart.js');
  const slot = $('#nw-chart-slot', $('#view-networth'));
  if (slot) slot.innerHTML = nc.nwChartHTML(state);
  nc.drawNwChart(state, $('#view-networth'));
}

// Owns vs owes (v67): fills the Net worth page's second slot from
// the lazy nwcomp.js module and draws the two-line chart. Called
// on a full route render and on a live re-render, next to the
// v41 chart fill above it — the picker selection survives because
// it lives in nwcomp.js.
async function fillNwCompSlot() {
  if (currentRoute() !== 'networth') return;
  const nc = await import('./nwcomp.js');
  const slot = $('#nw-comp-slot', $('#view-networth'));
  if (slot) slot.innerHTML = nc.nwCompHTML(state);
  nc.drawNwCompChart(state, $('#view-networth'));
}

// Big-purchase funding countdown (v48): fills the Big purchases
// page's slot from the lazy bigbuycountdown.js module. Called on a
// full route render and on a live re-render — a + $25 press
// re-renders the page, which would otherwise wipe the countdown,
// and the Undo record survives because it lives in bigbuys.js.
async function fillBbCountdownSlot() {
  if (currentRoute() !== 'bigbuys') return;
  const cd = await import('./bigbuycountdown.js');
  const slot = $('#bb-countdown-slot', $('#view-bigbuys'));
  if (slot) slot.innerHTML = cd.countdownHTML(state);
}

// Month over month (v71): fills the Insights page's slot
// from the lazy mom.js module. Called on a full route render
// and on a live re-render — the picked month survives because
// it lives in mom.js.
async function fillMomSlot() {
  if (currentRoute() !== 'insights') return;
  const mm = await import('./mom.js');
  const slot = $('#insight-mom-slot', $('#view-insights'));
  if (slot) slot.innerHTML = mm.momHTML(state);
}

// Income vs spending bars (v48): fills the Insights page's slot
// from the lazy incomebars.js module and draws the chart. Called on
// a full route render and on a live re-render — picking a month
// re-renders the page, which would otherwise wipe the chart, and
// the picked month survives because it lives in incomebars.js.
async function fillIncomeBarsSlot() {
  if (currentRoute() !== 'insights') return;
  const ib = await import('./incomebars.js');
  const slot = $('#insight-incomebars-slot', $('#view-insights'));
  if (slot) slot.innerHTML = ib.incomeBarsHTML(state);
  const canvas = $('#chart-income-spending', $('#view-insights'));
  if (canvas) ib.drawIncomeBars(canvas, ib.incomeBarsData(state).months);
}

// Re-render just the Meeting view (used after changing the next date).
async function renderMeetingLive() {
  if (currentRoute() !== 'meeting') return;
  (await import('./meeting.js')).renderMeeting(state, $('#view-meeting'));
  fillMeetingHistorySlot();
}

// Re-render just the Next month view (used after adopting or undoing).
async function renderNextmonthLive() {
  if (currentRoute() !== 'nextmonth') return;
  (await import('./nextmonth.js')).renderNextmonth(state, $('#view-nextmonth'));
}

// Re-render just the House rules view (used after adding or deleting a rule).
async function renderRulesLive() {
  if (currentRoute() !== 'rules') return;
  (await import('./rules.js')).renderRules(state, $('#view-rules'));
}

// Re-render just the Where we shop view (used after sorting, expanding
// a shop, or picking another usual grocery shop).
async function renderStoresLive() {
  if (currentRoute() !== 'stores') return;
  (await import('./stores.js')).renderStores(state, $('#view-stores'));
  fillStoresFrequencySlot();
  fillStoreMonthSlot();
}

// Re-render just the Debt-free calendar view (used after changing the
// extra payment, the payoff order, the one-off extra, or opening a
// month's per-debt split).
async function renderDebtfreeLive() {
  if (currentRoute() !== 'debtfree') return;
  (await import('./debtfree.js')).renderDebtfree(state, $('#view-debtfree'));
}

// Re-render just the When we spend view (used after changing the
// scope or the rent-and-bills switch).
async function renderWhenLive() {
  if (currentRoute() !== 'when') return;
  (await import('./when.js')).renderWhen(state, $('#view-when'));
}

// Re-render just the Envelope review view (used after applying or
// undoing suggested fills, or taking one envelope's suggestion).
async function renderEnvelopeReviewLive() {
  if (currentRoute() !== 'envelope-review') return;
  (await import('./envelopereview.js')).renderEnvelopeReview(state, $('#view-envelope-review'));
}

// Re-render just the Money score view (used after paying challenge
// weeks from the score page, which moves the momentum factor).
async function renderScoreLive() {
  if (currentRoute() !== 'score') return;
  (await import('./score.js')).renderScore(state, $('#view-score'));
}

// Re-render just the Cover check view (used after ticking a renewal
// check, renewing a policy, or adding or removing one).
async function renderCoverLive() {
  if (currentRoute() !== 'cover') return;
  (await import('./cover.js')).renderCover(state, $('#view-cover'));
}

// Re-render just the Money timeline view (used after changing the
// filter, opening a month, or pinning or removing a milestone).
async function renderTimelineLive() {
  if (currentRoute() !== 'timeline') return;
  (await import('./timeline.js')).renderTimeline(state, $('#view-timeline'));
}

// Re-render just the Negotiate bills view (used after changing the
// sort, logging a win, or removing one).
async function renderNegotiateLive() {
  if (currentRoute() !== 'negotiate') return;
  (await import('./negotiate.js')).renderNegotiate(state, $('#view-negotiate'));
}

// Re-render just the Backup & restore view (used after exporting a
// backup, importing one, or clearing the history).
async function renderBackupLive() {
  if (currentRoute() !== 'backup') return;
  (await import('./backup.js')).renderBackup(state, $('#view-backup'));
}

// Re-render just the Year-end checklist view (used after ticking
// an item, resetting the list, or exporting a backup — the backup
// tick unlocks the moment the export lands in the history).
async function renderYearendLive() {
  if (currentRoute() !== 'yearend') return;
  (await import('./yearend.js')).renderYearend(state, $('#view-yearend'));
}

// Re-render just the Money calendar view (used after picking a day,
// filtering by kind, or marking a bill paid / running an auto-save
// rule from the open day's detail).
async function renderCalendarLive() {
  if (currentRoute() !== 'calendar') return;
  (await import('./calendar.js')).renderCalendar(state, $('#view-calendar'));
  // v69: the live re-render replaces the reconciliation slot
  // too — refill it, or the card vanishes on the first day pick.
  fillCalReconSlot();
  // v70: same for the by-item slot.
  fillCalItemsSlot();
}

// Re-render just the Reports view (used while typing in the payoff planner).
async function renderReportsLive() {
  if (currentRoute() !== 'reports') return;
  (await import('./reports.js')).renderReports(state, $('#view-reports'));
}

// Re-render just the Forecast view (used while typing the extra saving).
async function renderForecastLive() {
  if (currentRoute() !== 'forecast') return;
  (await import('./forecast.js')).renderForecast(state, $('#view-forecast'));
}

// Re-render just the Year in review view (used while typing a target).
async function renderReviewLive() {
  if (currentRoute() !== 'review') return;
  (await import('./review.js')).renderReview(state, $('#view-review'));
}

// Re-render just the Monthly audit view (used after dismissing,
// marking done, restoring or re-running a finding).
async function renderAuditLive() {
  if (currentRoute() !== 'audit') return;
  (await import('./audit.js')).renderAudit(state, $('#view-audit'));
  // v66: the live re-render replaces the themes slot too — refill
  // it, or the theme table vanishes on the first dismiss.
  fillAuditThemesSlot();
}

// Re-render just the Net worth view (used while typing a target).
async function renderNetworthLive() {
  if (currentRoute() !== 'networth') return;
  (await import('./networth.js')).renderNetworth(state, $('#view-networth'));
  // v41: the live re-render replaces the chart slot too — refill
  // it, or the line chart vanishes on the first keystroke.
  fillNwChartSlot();
  // v67: the live re-render replaces the owns-vs-owes slot too.
  fillNwCompSlot();
}

// Re-render just the What-if view (used while typing a lever).
async function renderWhatifLive() {
  if (currentRoute() !== 'whatif') return;
  (await import('./whatif.js')).renderWhatif(state, $('#view-whatif'));
}

// Re-render just the Members view (used while typing a challenge target).
async function renderMembersLive() {
  if (currentRoute() !== 'members') return;
  (await import('./members.js')).renderMembers(state, $('#view-members'), currentMemberId());
}

function persist() { saveState(state); }

// ---- CSV export ----
// From the Transactions page the export follows the filters on
// screen — search, category, type, person, date range, notes — so
// a filtered list exports exactly the rows it shows. From anywhere
// else it exports the whole month. The file names the month and says
// "filtered" when a filter narrowed it, and the Spent-by column names
// who each row belongs to. The rows come from views.js's
// visibleTransactions, the same list the page shows, so the file
// and the screen can never disagree.
function filteredTransactions(filter) {
  const f = filter || { q: '', cat: 'all', kind: 'all', who: 'all', from: '', to: '' };
  return visibleTransactions(state, f).slice().sort((a, b) => a.date.localeCompare(b.date));
}

function exportCSV(filter) {
  const list = filter ? filteredTransactions(filter) : state.transactions.slice().sort((a, b) => a.date.localeCompare(b.date));
  const whoName = (t) => {
    if (!t.who) return 'Household (shared)';
    const a = (state.allowances || []).find((x) => x.id === t.who);
    return a ? a.who : t.who;
  };
  const rows = [['Date', 'Description', 'Category', 'Type', 'Amount', 'Spent by', 'Note']];
  for (const t of list) {
    rows.push([t.date, t.description, categoryById(t.category).label, t.kind, t.amount.toFixed(2), whoName(t), t.note || '']);
  }
  const csv = rows.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hearth-home-budget-' + state.currentMonth + (filter ? '-filtered' : '') + '.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Transaction dialog ----
const txDialog = $('#tx-dialog');
const txForm = $('#tx-form');
function fillCategorySelect(select, selected) {
  select.innerHTML = CATEGORIES.map((c) => '<option value="' + c.id + '"' + (c.id === selected ? ' selected' : '') + '>' + c.label + '</option>').join('');
}
// Set by an "Add spending" button on a member's page so the dialog opens
// already tagged to that person; cleared on save.
let pendingWho = '';
function fillWhoSelect(select, selected) {
  const opts = ['<option value="">Household (shared)</option>'].concat((state.allowances || []).map((a) => '<option value="' + a.id + '"' + (a.id === selected ? ' selected' : '') + '>' + a.who + '</option>'));
  select.innerHTML = opts.join('');
}
// Set by an "Add spending" button on an envelope card so the dialog
// opens already tagged to that envelope's first category; cleared on save.
let pendingCategory = '';
function openTxDialog(tx) {
  editingTxId = tx ? tx.id : null;
  $('#tx-dialog-title').textContent = tx ? 'Edit transaction' : 'Add transaction';
  $('#tx-error').hidden = true;
  fillCategorySelect($('#tx-category'), tx ? tx.category : (pendingCategory || 'groceries'));
  fillWhoSelect($('#tx-who'), tx ? (tx.who || '') : (pendingWho || ''));
  $('#tx-desc').value = tx ? tx.description : '';
  $('#tx-amount').value = tx ? tx.amount : '';
  $('#tx-kind').value = tx ? tx.kind : 'expense';
  $('#tx-date').value = tx ? tx.date : (state.currentMonth + '-01' <= todayISO() ? todayISO().slice(0, 7) === state.currentMonth ? todayISO() : state.currentMonth + '-01' : state.currentMonth + '-01');
  $('#tx-note').value = tx ? (tx.note || '') : '';
  txDialog.showModal();
}
txForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const desc = $('#tx-desc').value.trim();
  const amount = Number($('#tx-amount').value);
  const date = $('#tx-date').value;
  const err = $('#tx-error');
  if (!desc) { err.textContent = 'Please give the transaction a description.'; err.hidden = false; return; }
  if (!amount || amount <= 0) { err.textContent = 'Amount must be more than $0.'; err.hidden = false; return; }
  if (!date) { err.textContent = 'Please pick a date.'; err.hidden = false; return; }
  const data = { description: desc, amount: Math.round(amount * 100) / 100, kind: $('#tx-kind').value, category: $('#tx-category').value, date, note: $('#tx-note').value.trim(), who: $('#tx-who').value || '' };
  if (editingTxId) {
    const tx = state.transactions.find((t) => t.id === editingTxId);
    if (tx) Object.assign(tx, data);
  } else {
    state.transactions.push(Object.assign({ id: uid('tx') }, data));
    state.currentMonth = data.date.slice(0, 7);
  }
  pendingWho = '';
  pendingCategory = '';
  state.sample = false;
  persist();
  txDialog.close();
  rerender();
});
$('#tx-cancel').addEventListener('click', () => txDialog.close());

// ---- Goal dialog ----
const goalDialog = $('#goal-dialog');
const goalForm = $('#goal-form');
function openGoalDialog(goal) {
  editingGoalId = goal ? goal.id : null;
  $('#goal-dialog-title').textContent = goal ? 'Edit savings goal' : 'New savings goal';
  $('#goal-error').hidden = true;
  $('#goal-name').value = goal ? goal.name : '';
  $('#goal-target').value = goal ? goal.target : '';
  $('#goal-saved').value = goal ? goal.saved : 0;
  $('#goal-date').value = goal ? (goal.date || '') : '';
  goalDialog.showModal();
}
goalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#goal-name').value.trim();
  const target = Number($('#goal-target').value);
  const saved = Number($('#goal-saved').value) || 0;
  const err = $('#goal-error');
  if (!name) { err.textContent = 'Please name the goal.'; err.hidden = false; return; }
  if (!target || target <= 0) { err.textContent = 'Target must be more than $0.'; err.hidden = false; return; }
  if (saved < 0 || saved > target * 5) { err.textContent = 'Saved amount looks wrong — check it.'; err.hidden = false; return; }
  const data = { name, target, saved, date: $('#goal-date').value || '' };
  if (editingGoalId) {
    const g = state.goals.find((x) => x.id === editingGoalId);
    if (g) Object.assign(g, data);
  } else {
    state.goals.push(Object.assign({ id: uid('goal') }, data));
  }
  state.sample = false;
  persist();
  goalDialog.close();
  rerender();
});
$('#goal-cancel').addEventListener('click', () => goalDialog.close());

// ---- Bill dialog ----
const billDialog = $('#bill-dialog');
const billForm = $('#bill-form');
let editingBillId = null;
function openBillDialog(bill) {
  editingBillId = bill ? bill.id : null;
  $('#bill-dialog-title').textContent = bill ? 'Edit bill' : 'Add bill';
  $('#bill-error').hidden = true;
  fillCategorySelect($('#bill-category'), bill ? bill.category : 'utilities');
  $('#bill-name').value = bill ? bill.name : '';
  $('#bill-amount').value = bill ? bill.amount : '';
  $('#bill-day').value = bill ? bill.day : '';
  billDialog.showModal();
}
billForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#bill-name').value.trim();
  const amount = Number($('#bill-amount').value);
  const day = Number($('#bill-day').value);
  const err = $('#bill-error');
  if (!name) { err.textContent = 'Please name the bill.'; err.hidden = false; return; }
  if (!amount || amount <= 0) { err.textContent = 'Amount must be more than $0.'; err.hidden = false; return; }
  if (!day || day < 1 || day > 31) { err.textContent = 'Due day must be 1–31.'; err.hidden = false; return; }
  const data = { name, amount: Math.round(amount * 100) / 100, day, category: $('#bill-category').value };
  if (editingBillId) {
    const b = state.bills.find((x) => x.id === editingBillId);
    if (b) Object.assign(b, data);
  } else {
    state.bills.push(Object.assign({ id: uid('bill'), paidMonths: [] }, data));
  }
  state.sample = false;
  persist();
  billDialog.close();
  rerender();
});
$('#bill-cancel').addEventListener('click', () => billDialog.close());

// ---- Recurring-rule dialog ----
const ruleDialog = $('#rule-dialog');
const ruleForm = $('#rule-form');
let editingRuleId = null;
function openRuleDialog(rule) {
  editingRuleId = rule ? rule.id : null;
  $('#rule-dialog-title').textContent = rule ? 'Edit recurring rule' : 'Add recurring rule';
  $('#rule-error').hidden = true;
  fillCategorySelect($('#rule-category'), rule ? rule.category : 'utilities');
  $('#rule-name').value = rule ? rule.name : '';
  $('#rule-amount').value = rule ? rule.amount : '';
  $('#rule-kind').value = rule ? rule.kind : 'expense';
  $('#rule-day').value = rule ? rule.day : '';
  ruleDialog.showModal();
}
ruleForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#rule-name').value.trim();
  const amount = Number($('#rule-amount').value);
  const day = Number($('#rule-day').value);
  const err = $('#rule-error');
  if (!name) { err.textContent = 'Please name the rule.'; err.hidden = false; return; }
  if (!amount || amount <= 0) { err.textContent = 'Amount must be more than $0.'; err.hidden = false; return; }
  if (!day || day < 1 || day > 31) { err.textContent = 'Day must be 1–31.'; err.hidden = false; return; }
  const data = { name, amount: Math.round(amount * 100) / 100, kind: $('#rule-kind').value, category: $('#rule-category').value, day };
  if (editingRuleId) {
    const r = state.recurring.find((x) => x.id === editingRuleId);
    if (r) Object.assign(r, data);
  } else {
    state.recurring.push(Object.assign({ id: uid('rule'), active: true, lastPosted: '' }, data));
  }
  state.sample = false;
  persist();
  ruleDialog.close();
  rerender();
});
$('#rule-cancel').addEventListener('click', () => ruleDialog.close());

// ---- Debt dialog ----
const debtDialog = $('#debt-dialog');
const debtForm = $('#debt-form');
debtForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#debt-name').value.trim();
  const balance = Number($('#debt-balance').value);
  const apr = Number($('#debt-apr').value);
  const min = Number($('#debt-min').value);
  const err = $('#debt-error');
  if (!name) { err.textContent = 'Please name the debt.'; err.hidden = false; return; }
  if (!balance || balance <= 0) { err.textContent = 'Balance must be more than $0.'; err.hidden = false; return; }
  if (apr < 0) { err.textContent = 'APR cannot be negative.'; err.hidden = false; return; }
  if (!min || min <= 0) { err.textContent = 'Minimum payment must be more than $0.'; err.hidden = false; return; }
  state.debts.push({ id: uid('debt'), name, balance, apr, minPayment: min });
  state.sample = false;
  persist();
  debtDialog.close();
  rerender();
});
$('#debt-cancel').addEventListener('click', () => debtDialog.close());

// ---- Grocery-item dialog ----
const grocDialog = $('#groc-dialog');
const grocForm = $('#groc-form');
grocForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#groc-name').value.trim();
  const qty = Number($('#groc-qty').value);
  const price = Number($('#groc-price').value);
  const err = $('#groc-error');
  if (!name) { err.textContent = 'Please name the item.'; err.hidden = false; return; }
  if (!qty || qty < 1) { err.textContent = 'Quantity must be at least 1.'; err.hidden = false; return; }
  if (!price || price <= 0) { err.textContent = 'Price must be more than $0.'; err.hidden = false; return; }
  if (!state.grocery) state.grocery = { offset: 0, list: [], pantry: [], overrides: {} };
  state.grocery.list.push({ id: uid('groc'), name, qty, price: Math.round(price * 100) / 100, checked: false, pantryId: '' });
  state.sample = false;
  persist();
  grocDialog.close();
  rerender();
});
$('#groc-cancel').addEventListener('click', () => grocDialog.close());

// ---- Member dialog ----
const memberDialog = $('#member-dialog');
const memberForm = $('#member-form');
memberForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#member-name').value.trim();
  const role = $('#member-role').value.trim();
  const monthly = Number($('#member-monthly').value);
  const err = $('#member-error');
  if (!name) { err.textContent = 'Please give the member a name.'; err.hidden = false; return; }
  if (!monthly || monthly <= 0) { err.textContent = 'Monthly allowance must be more than $0.'; err.hidden = false; return; }
  const members = await import('./members.js');
  const m = members.addMember(state, name, role, Math.round(monthly * 100) / 100);
  persist();
  memberDialog.close();
  location.hash = '#/members/' + m.id;
  rerender();
});
$('#member-cancel').addEventListener('click', () => memberDialog.close());

// ---- Delegated clicks ----
app.addEventListener('click', async (e) => {
  const t = e.target;
  if (t.id === 'btn-add-tx') { openTxDialog(null); return; }
  if (t.id === 'btn-add-goal') { openGoalDialog(null); return; }
  if (t.id === 'btn-add-bill') { openBillDialog(null); return; }
  if (t.id === 'btn-add-rule') { openRuleDialog(null); return; }
  if (t.id === 'btn-add-debt') {
    $('#debt-dialog-title').textContent = 'Add a debt';
    $('#debt-error').hidden = true;
    $('#debt-name').value = ''; $('#debt-balance').value = ''; $('#debt-apr').value = ''; $('#debt-min').value = '';
    debtDialog.showModal();
    return;
  }
  const methodBtn = t.closest('[data-payoff-method]');
  if (methodBtn) {
    const m = methodBtn.dataset.payoffMethod;
    if (m === 'avalanche' || m === 'snowball') {
      state.payoffMethod = m;
      state.sample = false;
      persist();
      rerender();
    }
    return;
  }
  // ---- Forecast method switch (trend / 6-month average / budget plan) ----
  const fcMethodBtn = t.closest('[data-fc-method]');
  if (fcMethodBtn) {
    const m = fcMethodBtn.dataset.fcMethod;
    if (m === 'trend' || m === 'average' || m === 'budget') {
      if (!state.forecast || typeof state.forecast !== 'object') state.forecast = { method: 'trend', extra: 0 };
      state.forecast.method = m;
      state.sample = false;
      persist();
      rerender();
    }
    return;
  }
  // ---- 2027 month-by-month picker (v47): switch the scenario the
  // 2027 table shows, then re-render the Forecast page. The pick
  // lives in forecast2027.js module state, so it survives the
  // re-render — the same pattern as the goal-timeline picker.
  const f27Btn = t.closest('[data-f27-scenario]');
  if (f27Btn) {
    const f27 = await import('./forecast2027.js');
    f27.setSelectedScenario(f27Btn.dataset.f27Scenario);
    renderForecastLive();
    return;
  }
  // ---- 2027 scenarios (v32): Apply trim / side income / both, Undo.
  // Apply writes real changes — lower budgets, or a recurring
  // income rule — and Undo puts each one back exactly, so the
  // alert names the figures that moved and where they show.
  const scApplyBtn = t.closest('[data-sc-apply]');
  if (scApplyBtn) {
    const sc = await import('./scenarios2027.js');
    const which = scApplyBtn.dataset.scApply;
    let trimLines = null;
    let sideRule = null;
    if (which === 'trim' || which === 'both') trimLines = sc.applyTrim(state);
    if (which === 'side' || which === 'both') sideRule = sc.applySideIncome(state);
    if (trimLines || sideRule) {
      persist();
      renderForecastLive();
      const trimMsg = trimLines ? 'Trim applied: ' + trimLines.map((l) => l.label + ' ' + money(l.from) + ' → ' + money(l.to)).join(', ') + ' — budgets down $200.00 a month. The Budgets page already shows it.' : '';
      const sideMsg = sideRule ? 'Side income applied: the “Extra side income — 2027 plan” rule (+$300.00 a month) is now on Bills & recurring — post it each month and the extra lands in Transactions.' : '';
      window.alert([trimMsg, sideMsg].filter(Boolean).join(' ') + ' Undo is on the 2027 scenarios card if you change your mind.');
    }
    return;
  }
  const scUndoBtn = t.closest('[data-sc-undo]');
  if (scUndoBtn) {
    const sc = await import('./scenarios2027.js');
    const which = scUndoBtn.dataset.scUndo;
    // Read the pre-trim budgets before Undo restores them, so the
    // alert names the figures that actually came back — not the
    // sample defaults, in case the household had changed a limit
    // before applying the trim.
    const prevBudgets = (which === 'trim' || which === 'both') && state.scenarios2027 && state.scenarios2027.trimPrev
      ? state.scenarios2027.trimPrev : null;
    let undidTrim = false;
    let undidSide = false;
    if (which === 'trim' || which === 'both') undidTrim = sc.undoTrim(state);
    if (which === 'side' || which === 'both') undidSide = sc.undoSideIncome(state);
    if (undidTrim || undidSide) {
      persist();
      renderForecastLive();
      const trimMsg = undidTrim ? 'The three budgets are back where they were' + (prevBudgets ? ' (Dining out ' + money(prevBudgets.dining) + ', Groceries ' + money(prevBudgets.groceries) + ', Fun & family ' + money(prevBudgets.fun) + ').' : '.') : '';
      const sideMsg = undidSide ? 'The side-income rule is gone from Bills & recurring.' : '';
      window.alert('Undone — ' + [trimMsg, sideMsg].filter(Boolean).join(' '));
    }
    return;
  }
  // ---- Year in review targets (v10) ----
  const autoTightenBtn = t.closest('[data-review-autotargets]');
  if (autoTightenBtn) {
    const review = await import('./review.js');
    const s = review.reviewSummary(state);
    if (!state.review2027 || typeof state.review2027 !== 'object') state.review2027 = { save: 0, groceries: 0, dining: 0 };
    state.review2027.save = Math.round(s.paceSave * 1.05);
    state.review2027.groceries = Math.round(s.paceGroceries * 0.95);
    state.review2027.dining = Math.round(s.paceDining * 0.9);
    state.sample = false;
    persist();
    rerender();
    window.alert('Targets tightened: save ' + money(state.review2027.save) + ' a month, groceries ' + money(state.review2027.groceries) + ', dining out ' + money(state.review2027.dining) + ' — measured from this year’s own pace.');
    return;
  }
  if (t.closest('[data-review-reset]')) {
    if (!state.review2027 || typeof state.review2027 !== 'object') state.review2027 = { save: 0, groceries: 0, dining: 0 };
    state.review2027.save = 0;
    state.review2027.groceries = 0;
    state.review2027.dining = 0;
    state.sample = false;
    persist();
    rerender();
    return;
  }
  // ---- Saving-rate trend (v38): pick a month to see its own
  // income, spending, saved $ and rate. The picker is module
  // state in review.js, so the choice survives a re-render.
  const trendBtn = t.closest('[data-trend-month]');
  if (trendBtn) {
    const review = await import('./review.js');
    review.setTrendMonth(trendBtn.dataset.trendMonth);
    renderReviewLive();
    return;
  }
  // ---- Monthly audit (v38): Dismiss / Mark done take a finding
  // out of the open list and out of the score; Restore puts it
  // back; Undo puts the last action back where it was; Re-run
  // stamps today's date on the audit. None of these touch the
  // figures — the findings are recomputed live on every render.
  const auditActBtn = t.closest('[data-audit-dismiss],[data-audit-done],[data-audit-restore],[data-audit-undo],[data-audit-rerun]');
  if (auditActBtn) {
    const audit = await import('./audit.js');
    if (auditActBtn.dataset.auditDismiss !== undefined) {
      audit.dismissFinding(state, auditActBtn.dataset.auditDismiss);
      persist();
      renderAuditLive();
      return;
    }
    if (auditActBtn.dataset.auditDone !== undefined) {
      audit.markFindingDone(state, auditActBtn.dataset.auditDone);
      persist();
      renderAuditLive();
      return;
    }
    if (auditActBtn.dataset.auditRestore !== undefined) {
      audit.restoreFinding(state, auditActBtn.dataset.auditRestore);
      persist();
      renderAuditLive();
      return;
    }
    if (auditActBtn.dataset.auditUndo !== undefined) {
      audit.undoAuditAction(state);
      persist();
      renderAuditLive();
      return;
    }
    if (auditActBtn.dataset.auditRerun !== undefined) {
      audit.rerunAudit(state);
      persist();
      renderAuditLive();
      window.alert('Audit re-run — last audited ' + todayISO() + '. Every finding is computed live from the records, so anything that changed since the last run is already in the list.');
      return;
    }
  }
  // ---- Audit history (v45): open one run's detail below the
  // table — which findings were open that run. Module state only;
  // the entries themselves are the audit's own persisted log.
  const ahRun = t.closest('[data-audit-history-run]');
  if (ahRun) {
    const ah = await import('./audithistory.js');
    ah.setSelectedAuditRun(Number(ahRun.dataset.auditHistoryRun));
    renderAuditLive();
    return;
  }
  // ---- Goal progress timeline (v46): pick a goal — swap the
  // timeline in its slot only, no full re-render, so the scroll
  // position and the rest of the page stay where they are.
  const goalTlBtn = t.closest('[data-goal-tl]');
  if (goalTlBtn) {
    const gt = await import('./goaltimeline.js');
    gt.setSelectedGoal(goalTlBtn.dataset.goalTl);
    fillGoalTimelineSlot();
    return;
  }
  // ---- Goal funding priority (v65): a row's "Timeline ↓" button
  // picks that goal in the timeline below and scrolls to it. A
  // plain anchor would change the hash and re-render the view,
  // losing the scroll — so the pick and the scroll happen here,
  // and the timeline's scroll-margin keeps its heading clear of
  // the sticky topbar.
  const gfBtn = t.closest('[data-goalfund-goal]');
  if (gfBtn) {
    const gt = await import('./goaltimeline.js');
    gt.setSelectedGoal(gfBtn.dataset.goalfundGoal);
    fillGoalTimelineSlot();
    const tl = document.getElementById('goal-timeline');
    if (tl) tl.scrollIntoView({ block: 'start' });
    return;
  }
  // ---- Goal contributions by member (v56): pick a goal for the
  // breakdown — it follows the same goal as the timeline above
  // it, so the two pickers can never disagree — or pick a member
  // to see that member's contributions across all three goals.
  const goalContribBtn = t.closest('[data-goal-contrib]');
  if (goalContribBtn) {
    const gt = await import('./goaltimeline.js');
    const gc = await import('./goalcontrib.js');
    gt.setSelectedGoal(goalContribBtn.dataset.goalContrib);
    gc.setSelectedContribGoal(goalContribBtn.dataset.goalContrib);
    fillGoalTimelineSlot();
    return;
  }
  const goalMemberBtn = t.closest('[data-goal-member]');
  if (goalMemberBtn) {
    const gc = await import('./goalcontrib.js');
    gc.setSelectedContribMember(goalMemberBtn.dataset.goalMember);
    fillGoalTimelineSlot();
    return;
  }
  // ---- Cost per use (v42): an "Audit row →" link jumps to the
  // same subscription's audit row on this page. A plain anchor
  // would change the hash and re-render the view, losing the
  // scroll — so the click is caught here and the row is scrolled
  // into view instead, with a brief outline so it is easy to spot.
  const cpuAuditBtn = t.closest('[data-cpu-audit]');
  if (cpuAuditBtn) {
    e.preventDefault();
    const row = document.getElementById('audit-' + cpuAuditBtn.dataset.cpuAudit);
    if (row) {
      row.scrollIntoView({ block: 'center' });
      row.style.outline = '2px solid var(--green-deep)';
      setTimeout(() => { row.style.outline = ''; }, 1600);
    }
    return;
  }
  // ---- Top payees (v43): a row's "View" button, or the picker's
  // "Clear", opens that payee's charges under the ranking. The
  // detail fills in place — no re-render, so the picker choice
  // survives and the page never jumps back to the top.
  const payeePickBtn = t.closest('[data-payee-pick]');
  if (payeePickBtn) {
    const py = await import('./payees.js');
    py.setSelectedPayee(payeePickBtn.dataset.payeePick);
    await fillPayeesSlot();
    const detail = document.querySelector('#payee-detail');
    if (detail) detail.scrollIntoView({ block: 'start' });
    return;
  }
  if (t.closest('[data-payee-clear]')) {
    const py = await import('./payees.js');
    py.setSelectedPayee('');
    await fillPayeesSlot();
    return;
  }
  // ---- Possible duplicates (v72): a pair's "View" jumps the
  // month switcher to the first charge's month and puts the
  // payee in the search box, so both charges show side by side
  // in the list above the card. Dismiss / Restore / Undo move
  // the pair in and out of the open count and the at-stake total
  // — the audit-dismiss pattern — and the slot is refilled in
  // place, so the page never jumps.
  const dupeViewBtn = t.closest('[data-dupe-view]');
  if (dupeViewBtn) {
    const dp = await import('./dupes.js');
    const pair = dp.detectDupes(state).pairs.find((p) => p.id === dupeViewBtn.dataset.dupeView);
    if (pair) {
      txFilter.q = pair.label;
      txFilter.cat = 'all'; txFilter.kind = 'all'; txFilter.who = 'all';
      txFilter.from = ''; txFilter.to = ''; txFilter.notes = 'all'; txFilter.noteQ = '';
      state.currentMonth = pair.first.date.slice(0, 7);
      persist();
      rerender();
      const list = document.querySelector('#view-transactions .table-scroll');
      if (list) list.scrollIntoView({ block: 'start' });
    }
    return;
  }
  const dupeActBtn = t.closest('[data-dupe-dismiss],[data-dupe-restore],[data-dupe-undo]');
  if (dupeActBtn) {
    const dp = await import('./dupes.js');
    if (dupeActBtn.dataset.dupeDismiss !== undefined) dp.dismissPair(state, dupeActBtn.dataset.dupeDismiss);
    else if (dupeActBtn.dataset.dupeRestore !== undefined) dp.restorePair(state, dupeActBtn.dataset.dupeRestore);
    else dp.undoDupeAction(state);
    persist();
    await fillDupesSlot();
    return;
  }
  // ---- Meeting history (v53): a carried-over decision's
  // "See it on the decision tracker" button jumps to that
  // decision's row in the tracker at the top of this page — a
  // plain anchor would change the hash and re-render the view,
  // losing the scroll, so the click is caught here and the row
  // is scrolled into view instead, like the cost-per-use links.
  const mtTrackerBtn = t.closest('[data-mt-tracker]');
  if (mtTrackerBtn) {
    e.preventDefault();
    const row = document.getElementById('tracker-' + mtTrackerBtn.dataset.mtTracker);
    if (row) {
      row.scrollIntoView({ block: 'center' });
      row.style.outline = '2px solid var(--green-deep)';
      setTimeout(() => { row.style.outline = ''; }, 1600);
    }
    return;
  }
  // ---- Store visit frequency (v53): a row's "View" button, the
  // picker's "Clear", or a sort button opens that shop's charges
  // under the table. A slot refill, not a full re-render, so the
  // picker choice survives and the page never jumps back to the top.
  const freqPickBtn = t.closest('[data-freq-pick]');
  if (freqPickBtn) {
    const sf = await import('./storefrequency.js');
    sf.setFreqStore(freqPickBtn.dataset.freqPick);
    await fillStoresFrequencySlot();
    const detail = document.querySelector('#freq-detail');
    if (detail) detail.scrollIntoView({ block: 'start' });
    return;
  }
  if (t.closest('[data-freq-clear]')) {
    const sf = await import('./storefrequency.js');
    sf.setFreqStore('');
    await fillStoresFrequencySlot();
    return;
  }
  const freqSortBtn = t.closest('[data-freq-sort]');
  if (freqSortBtn) {
    const sf = await import('./storefrequency.js');
    sf.setFreqSort(freqSortBtn.dataset.freqSort);
    await fillStoresFrequencySlot();
    return;
  }
  // ---- Store of the month (v58): pick a month and see its full
  // nineteen-shop ranking. The picked month lives in
  // storemonth.js module state, so it survives the refill — a
  // slot refill, not a full re-render, so the page never jumps
  // back to the top.
  const storeMonthBtn = t.closest('[data-storemonth-month]');
  if (storeMonthBtn) {
    const sm = await import('./storemonth.js');
    sm.setStoreMonth(storeMonthBtn.dataset.storemonthMonth);
    await fillStoreMonthSlot();
    return;
  }
  // ---- Income by source (v58): a row's "View" button, or the
  // picker's "Clear", opens that source's charges under the
  // table. A slot refill, not a full re-render, so the picker
  // choice survives and the page never jumps back to the top.
  const incSrcPickBtn = t.closest('[data-incsrc-pick]');
  if (incSrcPickBtn) {
    const ic = await import('./incomesource.js');
    ic.setIncomeSource(incSrcPickBtn.dataset.incsrcPick);
    await fillIncomeSourceSlot();
    const detail = document.querySelector('#incsrc-detail');
    if (detail) detail.scrollIntoView({ block: 'start' });
    return;
  }
  if (t.closest('[data-incsrc-clear]')) {
    const ic = await import('./incomesource.js');
    ic.setIncomeSource('');
    await fillIncomeSourceSlot();
    return;
  }
  // ---- Spending by time of month (v59): a row's "View" button
  // opens that third's charges under the table. A slot refill,
  // not a full re-render, so the picker choice survives and the
  // page never jumps back to the top.
  const thirdPickBtn = t.closest('[data-third-pick]');
  if (thirdPickBtn) {
    const tm = await import('./thirdmonth.js');
    tm.setThird(thirdPickBtn.dataset.thirdPick);
    await fillThirdSlot();
    const detail = document.querySelector('#third-detail');
    if (detail) detail.scrollIntoView({ block: 'start' });
    return;
  }
  // ---- Net-worth month picker (v41) ----
  const nwMonthBtn = t.closest('[data-nw-month]');
  if (nwMonthBtn) {
    const nc = await import('./nwchart.js');
    nc.pickNwMonth(state, $('#view-networth'), nwMonthBtn.dataset.nwMonth);
    return;
  }
  // ---- Owns-vs-owes month picker (v67) ----
  const nwCompBtn = t.closest('[data-nwcomp-month]');
  if (nwCompBtn) {
    const nc = await import('./nwcomp.js');
    nc.pickNwCompMonth(state, $('#view-networth'), nwCompBtn.dataset.nwcompMonth);
    return;
  }
  // ---- Net worth target (v11) ----
  const nwAimBtn = t.closest('[data-nw-aim]');
  if (nwAimBtn) {
    const data = await import('./data.js');
    const s = data.networthSummary(state);
    if (!state.networth || typeof state.networth !== 'object') state.networth = { target: 0 };
    state.networth.target = s.net < 25000 ? 25000 : s.milestone;
    state.sample = false;
    persist();
    rerender();
    const s2 = data.networthSummary(state);
    window.alert('Net-worth target set to ' + money(state.networth.target) + (s2.targetKey ? ' — at the current pace it lands in ' + monthLabel(s2.targetKey) + '.' : ' — no date yet, the saving pace is ' + money(s2.pace) + ' a month with no spending recorded.'));
    return;
  }
  if (t.closest('[data-nw-reset]')) {
    if (!state.networth || typeof state.networth !== 'object') state.networth = { target: 0 };
    state.networth.target = 0;
    state.sample = false;
    persist();
    rerender();
    return;
  }
  // ---- What-if planner (v12): presets, apply, undo ----
  const wiPresetBtn = t.closest('[data-wi-preset]');
  if (wiPresetBtn) {
    const wi = await import('./whatif.js');
    wi.applyPreset(state, wiPresetBtn.dataset.wiPreset);
    persist();
    rerender();
    return;
  }
  if (t.closest('[data-wi-apply]')) {
    const wi = await import('./whatif.js');
    const applied = wi.applyWhatif(state);
    persist();
    rerender();
    if (applied) {
      const cutTotal = Object.values(applied.cuts || {}).reduce((a, b) => a + b, 0);
      window.alert('Plan applied: budgets down ' + money(cutTotal) + ' a month, payoff extra up ' + money(applied.extraDebt) + ', forecast extra saving up ' + money(applied.extraSave) + '. The Budgets, Reports and Forecast pages already show it — Undo puts it all back.');
    }
    return;
  }
  if (t.closest('[data-wi-undo]')) {
    const wi = await import('./whatif.js');
    if (wi.undoWhatif(state)) {
      persist();
      rerender();
      window.alert('Undone — budgets, payoff extra and forecast extra are back where they were.');
    }
    return;
  }
  // ---- Weekly check-in (v13): week buttons, save, remove ----
  const ciWeekBtn = t.closest('[data-checkin-week]');
  if (ciWeekBtn) {
    const ci = await import('./checkin.js');
    ci.setCheckinWeek(ciWeekBtn.dataset.checkinWeek);
    rerender();
    return;
  }
  if (t.closest('[data-checkin-save]')) {
    const ci = await import('./checkin.js');
    const picked = document.querySelector('input[name="checkin-action"]:checked');
    if (!picked) { window.alert('Pick one action for next week first — the list is the one tied to this week’s over categories.'); return; }
    const noteEl = document.querySelector('#checkin-note');
    if (ci.saveCheckin(state, ci.currentCheckinWeek(state), picked.value, noteEl ? noteEl.value : '')) {
      persist();
      rerender();
      window.alert('Check-in saved — see it in the history below. The action is your job for next week.');
    }
    return;
  }
  const ciDelBtn = t.closest('[data-checkin-del]');
  if (ciDelBtn) {
    const ci = await import('./checkin.js');
    if (window.confirm('Remove this check-in from the history?')) {
      ci.deleteCheckin(state, ciDelBtn.dataset.checkinDel);
      persist();
      rerender();
    }
    return;
  }
  // ---- Insights month over month (v71): pick a month and
  // compare it with the month before it. The picked month
  // lives in mom.js module state, so it survives the re-render.
  const momBtn = t.closest('[data-mom-month]');
  if (momBtn) {
    const mm = await import('./mom.js');
    mm.setMomMonth(momBtn.dataset.momMonth);
    rerender();
    return;
  }
  // ---- Insights category drill-down (v13) ----
  const insightBtn = t.closest('[data-insight-cat]');
  if (insightBtn) {
    setInsightCat(insightBtn.dataset.insightCat);
    rerender();
    return;
  }
  if (t.closest('[data-insight-close]')) {
    setInsightCat('');
    rerender();
    return;
  }
  // ---- Decisions tracker (v39): mark a decision's status by hand.
  // It only counts as Done when the state backs it up — the tracker
  // itself decides the effective status from live state.
  const dtBtn = t.closest('[data-dt-status]');
  if (dtBtn) {
    const dt = await import('./decisiontracker.js');
    const [id, st] = dtBtn.dataset.dtStatus.split(':');
    dt.setTrackerStatus(state, id, st);
    persist();
    rerender();
    return;
  }
  // ---- Insights category monthly trends (v39): pick a category and
  // draw its eleven months; close returns to the table.
  const catTrendBtn = t.closest('[data-trend-cat]');
  if (catTrendBtn) {
    const ct = await import('./categorytrends.js');
    ct.setTrendCat(catTrendBtn.dataset.trendCat);
    rerender();
    return;
  }
  if (t.closest('[data-trend-close]')) {
    const ct = await import('./categorytrends.js');
    ct.setTrendCat('');
    rerender();
    return;
  }
  // ---- Insights category of the month (v57): pick a month and
  // see its full ten-category ranking. The picked month lives in
  // catmonth.js module state, so it survives the re-render — the
  // same pattern as the trends picker above it.
  const catMonthBtn = t.closest('[data-catmonth-month]');
  if (catMonthBtn) {
    const cm = await import('./catmonth.js');
    cm.setCatMonth(catMonthBtn.dataset.catmonthMonth);
    rerender();
    return;
  }
  // ---- Budget vs actual by month (v49): pick a category ----
  // The picked category lives in budgetvsactual.js module state,
  // so it survives the re-render — the same pattern as the trend
  // picker and the income-bars month picker.
  const bvaBtn = t.closest('[data-bva-cat]');
  if (bvaBtn) {
    const bva = await import('./budgetvsactual.js');
    bva.setBvaCat(bvaBtn.dataset.bvaCat);
    rerender();
    return;
  }
  // ---- Grocery spend trend (v50): pick a month ----
  // The picked month lives in grocerytrend.js module state, so
  // it survives the re-render — the same pattern as the
  // budget-vs-actual picker above it.
  const gtBtn = t.closest('[data-gt-month]');
  if (gtBtn) {
    const gt = await import('./grocerytrend.js');
    gt.setGroceryTrendMonth(gtBtn.dataset.gtMonth);
    rerender();
    return;
  }
  // ---- Grocery spend by store (v60): pick a store ----
  // The picked store lives in grocerystore.js module state, so
  // it survives the re-render — the same pattern as the trend
  // picker above it.
  const gsBtn = t.closest('[data-gs-store]');
  if (gsBtn) {
    const gs = await import('./grocerystore.js');
    gs.setGroceryStorePick(gsBtn.dataset.gsStore);
    rerender();
    return;
  }
  // ---- Auto-save, rule by rule (v60): pick a rule ----
  // The picked rule lives in autosaverule.js module state, so
  // it survives the re-render — the same pattern as the pickers
  // above it.
  const asrBtn = t.closest('[data-asr-rule]');
  if (asrBtn) {
    const asr = await import('./autosaverule.js');
    asr.setAutosaveRulePick(asrBtn.dataset.asrRule);
    rerender();
    return;
  }
  // ---- Subscription spend by month (v61): pick a month ----
  // The picked month lives in subbymonth.js module state, so it
  // survives the re-render — the same pattern as the pickers
  // above it.
  const sbmBtn = t.closest('[data-sbm-month]');
  if (sbmBtn) {
    const sbm = await import('./subbymonth.js');
    sbm.setSubByMonthPick(sbmBtn.dataset.sbmMonth);
    rerender();
    return;
  }
  // ---- Subscriptions by category (v64): pick a category ----
  // The picked category lives in subbycat.js module state, so it
  // survives the re-render — the same pattern as the pickers
  // above it. A whole table row carries the same attribute as its
  // View button, so click-a-row and the chip picker do the same
  // thing.
  const sbcBtn = t.closest('[data-sbc-cat]');
  if (sbcBtn) {
    const sbc = await import('./subbycat.js');
    sbc.setSubByCatPick(sbcBtn.dataset.sbcCat);
    rerender();
    return;
  }
  // ---- Bill cost per day (v62): pick a month ----
  // The picked month lives in billperday.js module state, so it
  // survives the re-render — the same pattern as the pickers
  // above it.
  const bpdBtn = t.closest('[data-bpd-month]');
  if (bpdBtn) {
    const bpd = await import('./billperday.js');
    bpd.setBillPerDayPick(bpdBtn.dataset.bpdMonth);
    rerender();
    return;
  }
  // ---- House rule detail (v51): pick a rule ----
  // The picked rule lives in ruledetail.js module state, so it
  // survives the re-render — the same pattern as the pickers
  // above it. An empty id closes the detail and shows the board.
  const rdBtn = t.closest('[data-rule-detail]');
  if (rdBtn) {
    const rd = await import('./ruledetail.js');
    rd.setSelectedRule(rdBtn.dataset.ruleDetail);
    rerender();
    return;
  }
  // ---- Day-of-month pattern (v51): pick a day ----
  // The picked day lives in daypattern.js module state, so it
  // survives the re-render — the same pattern as the pickers
  // above it. 0 (or an empty id) shows all 31 days.
  const domBtn = t.closest('[data-dom-day]');
  if (domBtn) {
    const dp = await import('./daypattern.js');
    dp.setPickedDay(domBtn.dataset.domDay);
    rerender();
    return;
  }
  // ---- Spending by ISO week of the year (v56): pick a week ----
  // The picked week lives in weekyear.js module state, so it
  // survives the re-render — the same pattern as the picker
  // above it. An empty id shows all weeks with no detail.
  const wyBtn = t.closest('[data-wy-week]');
  if (wyBtn) {
    const wy = await import('./weekyear.js');
    wy.setPickedWeek(wyBtn.dataset.wyWeek);
    rerender();
    return;
  }
  // ---- Income vs spending bars (v48): pick a month ----
  // The picked month lives in incomebars.js module state, so it
  // survives the re-render — the same pattern as the trend picker.
  const ibBtn = t.closest('[data-ib-month]');
  if (ibBtn) {
    const ib = await import('./incomebars.js');
    ib.setSelectedMonth(ibBtn.dataset.ibMonth);
    rerender();
    return;
  }
  // ---- Big purchases planner (v14): add to a pot, add, remove ----
  const bbPotBtn = t.closest('[data-bb-pot]');
  if (bbPotBtn) {
    const bb = await import('./bigbuys.js');
    const [id, amt] = bbPotBtn.dataset.bbPot.split(':');
    const added = bb.addToPot(state, id, Number(amt));
    if (added > 0) bb.recordPotAdd(state, id, added);
    persist();
    rerender();
    if (added > 0) {
      const b = state.bigbuys.find((x) => x.id === id);
      const left = b ? Math.max(0, Math.round((b.cost - bb.effectiveSaved(state, b)) * 100) / 100) : 0;
      window.alert('Added ' + money(added) + ' to the pot — ' + money(left) + ' still to save for that one.');
    }
    return;
  }
  // ---- Funding countdown (v48): Undo the last set-aside ----
  // Puts the exact amount back into the pot (or the linked goal)
  // it came from, then re-renders so the countdown shows the
  // restored funded months.
  if (t.closest('[data-bb-pot-undo]')) {
    const bb = await import('./bigbuys.js');
    const before = bb.lastPotAdd();
    if (before && bb.undoPotAdd(state)) {
      persist();
      rerender();
      window.alert('Undone — ' + money(before.amount) + ' taken back out of ' + before.name + '. The countdown is back where it was.');
    }
    return;
  }
  const bbDelBtn = t.closest('[data-bb-del]');
  if (bbDelBtn) {
    const bb = await import('./bigbuys.js');
    const b = state.bigbuys.find((x) => x.id === bbDelBtn.dataset.bbDel);
    if (b && window.confirm('Remove "' + b.name + '" (' + money(b.cost) + ') from the big-purchases plan?')) {
      bb.removeBigBuy(state, b.id);
      persist();
      rerender();
    }
    return;
  }
  if (t.closest('[data-bb-add]')) {
    const bb = await import('./bigbuys.js');
    const added = bb.addBigBuy(state, $('#bb-add-name').value, $('#bb-add-cost').value, $('#bb-add-target').value, $('#bb-add-saved').value, $('#bb-add-goal').value);
    persist();
    rerender();
    if (added) {
      const plan = bb.bigbuyPlan(state);
      const row = plan.rows.find((r) => r.b.id === added.id);
      window.alert('Planned: ' + added.name + ' — ' + money(added.cost) + ' by ' + added.target + '. Set aside ' + money(row ? row.needed : 0) + ' a month and it is ready on time.');
    }
    return;
  }
  // ---- Auto-save rules (v16): run now, run all, toggle, add, delete ----
  const asRunBtn = t.closest('[data-as-run]');
  if (asRunBtn) {
    const as = await import('./autosave.js');
    const res = as.runRule(state, asRunBtn.dataset.asRun);
    persist();
    rerender();
    if (res.moved > 0) window.alert('Moved ' + money(res.moved) + ' into the ' + res.dest + '. The destination page already shows it.');
    else if (res.reason === 'today') window.alert('That rule already ran today — a rule runs once a day.');
    else if (res.reason === 'swept') window.alert('Nothing to move — this month’s round-ups were already swept into the round-up pot, so the same cents are not saved twice.');
    else if (res.reason === 'paused') window.alert('That rule is paused — resume it first.');
    else if (res.reason === 'nothing') window.alert('Nothing to move yet — there are no round-ups to sweep this month, or the amount is $0.');
    else window.alert('That rule has nowhere to move money to any more — its destination was deleted.');
    return;
  }
  if (t.closest('[data-as-run-all]')) {
    const as = await import('./autosave.js');
    const res = as.runAllActive(state);
    persist();
    rerender();
    if (res.ran.length) window.alert('Ran ' + res.ran.length + ' rule' + (res.ran.length === 1 ? '' : 's') + ' — moved ' + money(res.total) + ' in total: ' + res.ran.map((r) => r.name + ' ' + money(r.moved)).join(', ') + '.' + (res.skipped.length ? ' Skipped ' + res.skipped.length + ' (' + res.skipped.map((s2) => s2.name + ': ' + s2.why).join(', ') + ').' : ''));
    else window.alert('Nothing ran — every active rule already ran today, is paused, or has nothing to move.');
    return;
  }
  const asToggleBtn = t.closest('[data-as-toggle]');
  if (asToggleBtn) {
    const as = await import('./autosave.js');
    as.toggleRule(state, asToggleBtn.dataset.asToggle);
    persist();
    rerender();
    return;
  }
  const asDelBtn = t.closest('[data-as-del]');
  if (asDelBtn) {
    const as = await import('./autosave.js');
    const r = (state.autosave || []).find((x) => x.id === asDelBtn.dataset.asDel);
    if (r && window.confirm('Delete the rule "' + r.name + '"? What it already moved stays moved — only the future runs stop.')) {
      as.deleteRule(state, r.id);
      persist();
      rerender();
    }
    return;
  }
  if (t.closest('[data-as-add]')) {
    const as = await import('./autosave.js');
    const added = as.addRule(state, $('#as-add-name').value, $('#as-add-kind').value, $('#as-add-amount').value, $('#as-add-dest').value, $('#as-add-day').value);
    persist();
    rerender();
    if (added) window.alert('Rule added: ' + added.name + ' — ' + (added.kind === 'roundup' ? 'round-ups sweep on the last day of the month' : money(added.amount) + ' on day ' + (added.day === 0 ? 'last' : added.day) + ' of every month') + '. Press “Run now” to move the first one today.');
    else window.alert('That rule is missing something — give it a name, pick a destination, and (for a fixed rule) an amount above $0.');
    return;
  }
  // ---- Next month plan (v18): adopt, undo, print ----
  if (t.closest('[data-nm-adopt]')) {
    const nm = await import('./nextmonth.js');
    const res = nm.adoptNextmonth(state);
    persist();
    rerender();
    if (res.adopted) window.alert('Plan adopted for ' + monthLabel(res.plan.nextKey) + ' — budgets now total ' + money(res.plan.newTotal) + ' (was ' + money(res.plan.oldTotal) + '), and ' + monthLabel(res.plan.nextKey) + '’s envelope fills are ' + money(res.plan.envTotal) + '. The Budgets and Envelopes pages already show it — Undo puts it all back.');
    else window.alert('That plan is already adopted — the budgets and fills are already in place.');
    return;
  }
  if (t.closest('[data-nm-undo]')) {
    const nm = await import('./nextmonth.js');
    if (nm.undoNextmonth(state)) {
      persist();
      rerender();
      window.alert('Undone — the budgets and envelope fills are back where they were before the plan.');
    }
    return;
  }
  if (t.closest('[data-nm-print]')) { window.print(); return; }
  // ---- House rules (v19): add, delete ----
  if (t.closest('[data-rule-add]')) {
    const rules = await import('./rules.js');
    const err = $('#hr-error');
    const added = rules.addHouseRule(state, $('#hr-text').value, $('#hr-kind').value, $('#hr-limit').value, $('#hr-cat').value, $('#hr-goal').value);
    if (added) {
      persist();
      rerender();
      window.alert('Rule added: “' + added.text + '” — the page is already checking it against ' + monthLabel(state.currentMonth) + '’s records.');
    } else if (err) {
      err.textContent = 'That rule is missing something — give it a name, pick a kind, and a limit above 0 (a spending cap also needs a category, a save rate needs 100 or less).';
      err.hidden = false;
    }
    return;
  }
  const ruleDelBtn = t.closest('[data-rule-del]');
  if (ruleDelBtn) {
    const rules = await import('./rules.js');
    const r = (state.houseRules || []).find((x) => x.id === ruleDelBtn.dataset.ruleDel);
    if (r && window.confirm('Delete the rule “' + r.text + '”? It stops being checked from now on.')) {
      rules.deleteHouseRule(state, r.id);
      persist();
      rerender();
    }
    return;
  }
  // ---- Where we shop (v20): sort the shops, open a shop's receipts,
  // pick another usual grocery shop (the select itself is handled in
  // the change listener below). ----
  const storeSortBtn = t.closest('[data-store-sort]');
  if (storeSortBtn) {
    const stores = await import('./stores.js');
    stores.setStoreSort(storeSortBtn.dataset.storeSort);
    renderStoresLive();
    return;
  }
  const storeDetailBtn = t.closest('[data-store-detail]');
  if (storeDetailBtn) {
    const stores = await import('./stores.js');
    stores.toggleStoreDetail(storeDetailBtn.dataset.storeDetail);
    renderStoresLive();
    return;
  }
  // ---- Debt-free calendar (v21): open a month's per-debt split,
  // book a one-off extra payment in the first month, clear it. ----
  const dfMonthBtn = t.closest('[data-df-month]');
  if (dfMonthBtn) {
    const df = await import('./debtfree.js');
    df.toggleDebtfreeMonth(dfMonthBtn.dataset.dfMonth);
    renderDebtfreeLive();
    return;
  }
  // ---- Per-debt breakdown (v55): pick a debt, see its own road
  // to zero — milestones, months as the payoff target, what a
  // $500 extra would do to it. Module state only.
  const debtPickBtn = t.closest('[data-debt-pick]');
  if (debtPickBtn) {
    const dl = await import('./debtlist.js');
    dl.setSelectedDebtId(debtPickBtn.dataset.debtPick);
    renderDebtfreeLive();
    return;
  }
  if (t.closest('[data-df-oneoff-apply]')) {
    const df = await import('./debtfree.js');
    const amount = Number(($('#df-oneoff-amount') || {}).value);
    if (!Number.isFinite(amount) || amount <= 0) { window.alert('Give the extra payment an amount above $0 first.'); return; }
    const before = df.buildSchedule(state.debts, Number(state.payoffExtra) || 0, 0, state.payoffMethod, state.currentMonth);
    const store = df.debtfreeStore(state);
    store.oneOff = Math.round(amount * 100) / 100;
    state.sample = false;
    persist();
    renderDebtfreeLive();
    const after = df.buildSchedule(state.debts, Number(state.payoffExtra) || 0, store.oneOff, state.payoffMethod, state.currentMonth);
    const monthsSaved = Math.max(0, before.months - after.months);
    const interestSaved = Math.max(0, Math.round((before.interest - after.interest) * 100) / 100);
    window.alert('Booked: ' + money(store.oneOff) + ' extra in ' + monthLabel(after.rows[0] ? after.rows[0].key : state.currentMonth) + ' — the plan now ends ' + (monthsSaved ? monthsSaved + ' month' + (monthsSaved === 1 ? '' : 's') + ' sooner' : 'on the same date') + ' and saves ' + money(interestSaved) + ' of interest (' + after.months + ' months, ' + money(after.interest) + ' in total).');
    return;
  }
  if (t.closest('[data-df-oneoff-clear]')) {
    const df = await import('./debtfree.js');
    df.debtfreeStore(state).oneOff = 0;
    state.sample = false;
    persist();
    renderDebtfreeLive();
    return;
  }
  // ---- Debt-free simulator (v31): Apply the slider's extra, Undo
  // it. Apply books the slider value as the one-off extra in the
  // first month (the same slot the "Pay extra this month" card
  // edits, so the calendar and the Reports planner agree at once)
  // and remembers the value it replaced, so Undo puts that exact
  // value back. Both persist and re-render the calendar.
  if (t.closest('[data-df-sim-apply]')) {
    const df = await import('./debtfree.js');
    const slider = $('#df-sim-slider');
    const value = slider ? Math.max(0, Math.min(500, Math.round(Number(slider.value) / 10) * 10)) : (df.simDraftValue() || 0);
    const store = df.debtfreeStore(state);
    const before = df.simulatorResults(state, 0);
    const prevOneOff = Number(store.oneOff) || 0;
    df.setSimPrev(prevOneOff);
    store.oneOff = value;
    df.clearSimDraft();
    state.sample = false;
    persist();
    renderDebtfreeLive();
    const after = df.simulatorResults(state, value);
    const monthsSaved = Math.max(0, before.ava.months - after.ava.months);
    const interestSaved = Math.max(0, Math.round((before.ava.interest - after.ava.interest) * 100) / 100);
    window.alert(value > 0
      ? 'Booked: ' + money(value) + ' extra in ' + monthLabel(after.firstKey) + ' — the plan now ends ' + monthLabel(after.ava.payoffKey) + ', ' + after.ava.months + ' months, ' + money(after.ava.interest) + ' of interest' + (monthsSaved ? ' (' + monthsSaved + ' month' + (monthsSaved === 1 ? '' : 's') + ' sooner, ' + money(interestSaved) + ' saved)' : '') + '. Undo is on the simulator if you change your mind.'
      : 'Extra cleared — the plan is back to minimums plus the ' + money(Number(state.payoffExtra) || 0) + ' a month (' + after.ava.months + ' months, ' + money(after.ava.interest) + ' of interest).');
    return;
  }
  if (t.closest('[data-df-sim-undo]')) {
    const df = await import('./debtfree.js');
    const prev = df.simPrevValue();
    if (prev === null || prev === undefined) return;
    df.debtfreeStore(state).oneOff = prev;
    df.setSimPrev(null);
    df.clearSimDraft();
    state.sample = false;
    persist();
    renderDebtfreeLive();
    const after = df.simulatorResults(state, prev);
    window.alert('Undone — the extra payment is back to ' + money(prev) + ' in ' + monthLabel(after.firstKey) + ' (' + after.ava.months + ' months, ' + money(after.ava.interest) + ' of interest).');
    return;
  }
  // ---- Money calendar (v22): open a day, filter the grid by kind,
  // step between months, jump back to this month, add a transaction
  // already dated to the open day. ----
  const calDayBtn = t.closest('[data-cal-day]');
  if (calDayBtn) {
    const cal = await import('./calendar.js');
    cal.setCalDay(calDayBtn.dataset.calDay);
    renderCalendarLive();
    return;
  }
  const calFilterBtn = t.closest('[data-cal-filter]');
  if (calFilterBtn) {
    const cal = await import('./calendar.js');
    cal.setCalFilter(calFilterBtn.dataset.calFilter);
    renderCalendarLive();
    return;
  }
  if (t.closest('[data-cal-prev]') || t.closest('[data-cal-next]')) {
    const delta = t.closest('[data-cal-prev]') ? -1 : 1;
    state.currentMonth = shiftMonth(state.currentMonth, delta);
    persist();
    rerender();
    return;
  }
  // ---- Calendar vs actual (v69): a month row's "Calendar →"
  // jumps the Money calendar to that month — the same month
  // shift its own Prev/Next buttons do — and "Statement →"
  // opens that month in the statements archive on Reports, the
  // same open-month call the archive's own buttons use.
  const reconMonthBtn = t.closest('[data-calrecon-month]');
  if (reconMonthBtn) {
    state.currentMonth = reconMonthBtn.dataset.calreconMonth;
    persist();
    location.hash = '#/calendar';
    rerender();
    return;
  }
  const reconStmtBtn = t.closest('[data-calrecon-stmt]');
  if (reconStmtBtn) {
    const sa = await import('./statementsarchive.js');
    sa.setOpenedMonth(reconStmtBtn.dataset.calreconStmt);
    location.hash = '#/reports';
    rerender();
    return;
  }
  // ---- December preview (v44): "December on the Money
  // calendar" jumps the calendar to next month — the same month
  // shift its own Next button does — then opens the calendar on
  // December itself, so the card's events are right there.
  if (t.closest('[data-dec-cal]')) {
    state.currentMonth = shiftMonth(state.currentMonth, 1);
    persist();
    location.hash = '#/calendar';
    rerender();
    return;
  }
  if (t.closest('[data-cal-today]')) {
    state.currentMonth = todayISO().slice(0, 7);
    persist();
    rerender();
    return;
  }
  if (t.closest('[data-cal-add-tx]')) {
    const cal = await import('./calendar.js');
    openTxDialog(null);
    const day = cal.calOpenDay();
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) $('#tx-date').value = day;
    return;
  }
  // ---- When we spend (v23): scope buttons and the rent-and-bills
  // switch re-measure the whole page from the same transactions. ----
  const whenScopeBtn = t.closest('[data-when-scope]');
  if (whenScopeBtn) {
    const w = await import('./when.js');
    w.setWhenScope(whenScopeBtn.dataset.whenScope);
    renderWhenLive();
    return;
  }
  const whenFixedBtn = t.closest('[data-when-fixed]');
  if (whenFixedBtn) {
    const w = await import('./when.js');
    w.setWhenFixed(whenFixedBtn.dataset.whenFixed === 'true');
    renderWhenLive();
    return;
  }
  // ---- Transactions date range (v23): clear both dates. ----
  if (t.id === 'btn-clear-dates') {
    txFilter.from = '';
    txFilter.to = '';
    rerender();
    return;
  }
  // ---- Bills: pay all due (v20) — one press, one confirm, every
  // bill still unpaid for the month is marked paid. ----
  if (t.id === 'btn-pay-all-bills') {
    const bills = await import('./bills.js');
    const unpaid = bills.billsForMonth(state, state.currentMonth).filter((b) => !b.paid);
    if (!unpaid.length) { window.alert('Nothing left to pay — every bill for ' + monthLabel(state.currentMonth) + ' is already paid.'); return; }
    const total = unpaid.reduce((a, b) => a + b.amount, 0);
    if (window.confirm('Mark all ' + unpaid.length + ' unpaid bills paid for ' + monthLabel(state.currentMonth) + ' — ' + money(total) + ' in total (' + unpaid.map((b) => b.name + ' ' + money(b.amount)).join(', ') + ')?')) {
      const paid = bills.payAllDueBills(state, state.currentMonth);
      persist();
      rerender();
      window.alert('Paid ' + paid.length + ' bill' + (paid.length === 1 ? '' : 's') + ' — ' + money(total) + ' in total. Every bill for ' + monthLabel(state.currentMonth) + ' is now paid.');
    }
    return;
  }
  // ---- Monthly money meeting (v17): decisions, done, reopen ----
  const mtDecideBtn = t.closest('[data-mt-decide]');
  if (mtDecideBtn) {
    const mt = await import('./meeting.js');
    const [id, choice] = mtDecideBtn.dataset.mtDecide.split(':');
    const res = mt.applyDecision(state, id, choice);
    persist();
    rerender();
    if (!res.changed && res.choice) window.alert('That decision is already set to “' + res.choice + '” — pick another one to change it.');
    else if (res.changed && res.effect) window.alert(res.effect + (choice === 'yes' ? ' The decision is recorded on the meeting page.' : ''));
    else if (res.changed) window.alert('Recorded: ' + choice + '. Nothing moves on a no or a later — the question comes back at the next meeting.');
    return;
  }
  if (t.closest('[data-mt-done]')) {
    const m = meetingForMonth(state, state.currentMonth);
    m.doneOn = todayISO();
    state.sample = false;
    persist();
    rerender();
    window.alert('Meeting done — ' + monthLabel(state.currentMonth) + '’s decisions are recorded. Next meeting: ' + (m.nextDate || 'the first Sunday of next month') + '.');
    return;
  }
  if (t.closest('[data-mt-reopen]')) {
    const m = meetingForMonth(state, state.currentMonth);
    m.doneOn = '';
    state.sample = false;
    persist();
    rerender();
    return;
  }
  // ---- Bills year grid: jump the month switcher to that month (v10) ----
  const gotoMonthBtn = t.closest('[data-bill-goto-month]');
  if (gotoMonthBtn) {
    const k = gotoMonthBtn.dataset.billGotoMonth;
    if (/^\d{4}-\d{2}$/.test(k)) {
      state.currentMonth = k;
      persist();
      rerender();
    }
    return;
  }
  if (t.id === 'btn-print') { window.print(); return; }
  if (t.id === 'btn-print-statement') {
    document.body.classList.add('print-statement-only');
    window.print();
    return;
  }
  if (t.id === 'btn-print-annual') {
    document.body.classList.add('print-annual-only');
    window.print();
    return;
  }
  // ---- Statements archive (v49): print the opened month's
  // statement alone ---- the same pattern as the monthly and
  // annual statement Print buttons: add the body class, print,
  // afterprint takes it off again.
  if (t.id === 'btn-print-archive') {
    document.body.classList.add('print-archive-only');
    window.print();
    return;
  }
  // ---- Annual statement (v36): jump to a month ----
  const annJump = t.closest('[data-annstmt-jump]');
  if (annJump) {
    const el = document.getElementById('annstmt-' + annJump.dataset.annstmtJump);
    if (el) {
      el.scrollIntoView({ block: 'start' });
      const tb = document.querySelector('.topbar');
      window.scrollBy(0, -((tb ? tb.getBoundingClientRect().height : 64) + 12));
    }
    return;
  }
  // ---- Monthly statements archive (v49): open a month's full
  // statement, or close it back to the archive ---- the opened
  // month lives in statementsarchive.js module state, so it
  // survives the re-render — the same pattern as the other
  // pickers.
  const archBtn = t.closest('[data-arch-month]');
  if (archBtn) {
    const sa = await import('./statementsarchive.js');
    sa.setOpenedMonth(archBtn.dataset.archMonth);
    rerender();
    return;
  }
  if (t.closest('[data-arch-close]')) {
    const sa = await import('./statementsarchive.js');
    sa.setOpenedMonth('');
    rerender();
    return;
  }
  if (t.id === 'btn-post-due') {
    const bills = await import('./bills.js');
    const posted = bills.postAllDue(state, state.currentMonth);
    persist();
    rerender();
    if (posted.length) window.alert(posted.length + ' recurring item' + (posted.length === 1 ? '' : 's') + ' posted into Transactions for ' + monthLabel(state.currentMonth) + '.');
    else window.alert('Nothing due to post — every active rule is already posted for this month.');
    return;
  }
  if (t.id === 'btn-add-groc') {
    $('#groc-dialog-title').textContent = 'Add grocery item';
    $('#groc-error').hidden = true;
    $('#groc-name').value = ''; $('#groc-qty').value = 1; $('#groc-price').value = '';
    grocDialog.showModal();
    return;
  }
  if (t.id === 'btn-add-member') {
    $('#member-error').hidden = true;
    $('#member-name').value = ''; $('#member-role').value = ''; $('#member-monthly').value = '';
    memberDialog.showModal();
    return;
  }
  const memberSpend = t.closest('[data-member-spend]');
  if (memberSpend) {
    const a = (state.allowances || []).find((x) => x.id === memberSpend.dataset.memberSpend);
    if (a) { pendingWho = a.id; openTxDialog(null); }
    return;
  }
  const memberDel = t.closest('[data-member-del]');
  if (memberDel) {
    const a = (state.allowances || []).find((x) => x.id === memberDel.dataset.memberDel);
    if (a && window.confirm('Remove ' + a.who + ' from the household? Their tagged transactions stay in the records, but the allowance and page go away.')) {
      state.allowances = (state.allowances || []).filter((x) => x.id !== a.id);
      state.sample = false;
      persist();
      if (currentRoute() === 'members' && currentMemberId() === a.id) location.hash = '#/members';
      rerender();
    }
    return;
  }
  if (t.id === 'btn-buy-list' || t.id === 'btn-buy-list-2') {
    const grocery = await import('./grocery.js');
    const tx = grocery.buyGroceryList(state);
    persist();
    rerender();
    if (tx) window.alert('Posted: weekly grocery shop — ' + money(tx.amount) + ' into Transactions for ' + monthLabel(state.currentMonth) + '.');
    else window.alert('Nothing left to buy — every item on the list is already ticked off.');
    return;
  }
  if (t.id === 'btn-clear-bought') {
    if (state.grocery) {
      const n = state.grocery.list.filter((i) => i.checked).length;
      state.grocery.list = state.grocery.list.filter((i) => !i.checked);
      state.sample = false;
      persist();
      rerender();
      if (n === 0) window.alert('No bought items to clear yet — tick items off as you shop.');
    }
    return;
  }
  const weekBtn = t.closest('[data-week]');
  if (weekBtn) {
    if (!state.grocery) state.grocery = { offset: 0, list: [], pantry: [], overrides: {} };
    state.grocery.offset = (state.grocery.offset || 0) + Number(weekBtn.dataset.week);
    state.sample = false;
    persist();
    rerender();
    return;
  }
  // ---- Auto-plan next week from the pantry (v9) ----
  const autoPlanBtn = t.closest('[data-auto-plan]');
  if (autoPlanBtn) {
    const grocery = await import('./grocery.js');
    const plan = grocery.autoPlanNextWeek(state);
    const planCost = plan.dishes.reduce((a, d) => a + d.cost, 0);
    persist();
    rerender();
    window.alert('Next week is planned from the pantry — 7 dinners, ' + money(planCost) + ' for the week. Flip to next week to see them, or add the missing ingredients below.');
    return;
  }
  const autoIngBtn = t.closest('[data-auto-ingredients]');
  if (autoIngBtn) {
    const grocery = await import('./grocery.js');
    const added = grocery.autoPlanIngredients(state);
    persist();
    rerender();
    if (added.length) window.alert('Added to the list: ' + added.map((i) => i.name).join(', ') + '.');
    else window.alert('Every ingredient is already on the list — nothing to add.');
    return;
  }
  if (t.closest('[data-auto-clear]')) {
    const grocery = await import('./grocery.js');
    grocery.clearAutoPlan(state);
    persist();
    rerender();
    return;
  }
  const pantryBtn = t.closest('[data-pantry-add]');
  if (pantryBtn) {
    const grocery = await import('./grocery.js');
    const added = grocery.pantryAdd(state, pantryBtn.dataset.pantryAdd);
    persist();
    rerender();
    if (added) window.alert('Added to the list: ' + added.name + ' — ' + money(added.price) + '.');
    return;
  }
  const grocDel = t.closest('[data-groc-del]');
  if (grocDel) {
    if (state.grocery) {
      const item = state.grocery.list.find((x) => x.id === grocDel.dataset.grocDel);
      if (item && window.confirm('Remove "' + item.name + '" from the grocery list?')) {
        state.grocery.list = state.grocery.list.filter((x) => x.id !== item.id);
        state.sample = false;
        persist();
        rerender();
      }
    }
    return;
  }
  if (t.id === 'btn-export') {
    // A filter only counts when it actually narrows something —
    // an untouched filter bar exports the whole file, not a
    // "filtered" one with the same rows in it.
    const filterActive = currentRoute() === 'transactions'
      && (txFilter.q || txFilter.cat !== 'all' || txFilter.kind !== 'all' || txFilter.who !== 'all' || txFilter.from || txFilter.to || txFilter.notes !== 'all' || txFilter.noteQ);
    exportCSV(filterActive ? txFilter : null);
    return;
  }
  if (t.id === 'btn-reset') {
    if (window.confirm('Reset to the sample household data? Your changes will be replaced.')) {
      state = sampleState();
      persist();
      rerender();
    }
    return;
  }
  // ---- Transaction notes (v32): open the inline editor, save the
  // note onto the transaction, or cancel. Saving persists at once,
  // so the Transactions header count and the Year-end receipts item
  // move together — and the note rides the backup file, because it
  // lives on the transaction itself. The list re-renders in place,
  // never jumping back to the top of the page.
  const noteEditBtn = t.closest('[data-note-edit]');
  if (noteEditBtn) {
    const tx = state.transactions.find((x) => x.id === noteEditBtn.dataset.noteEdit);
    if (tx) {
      editingNoteTxId = tx.id;
      renderTransactionsLive();
      const input = document.querySelector('#tx-note-input');
      if (input) { input.focus(); try { input.setSelectionRange(input.value.length, input.value.length); } catch { /* text inputs only */ } }
    }
    return;
  }
  const noteSaveBtn = t.closest('[data-note-save]');
  if (noteSaveBtn) {
    const notes = await import('./txnotes.js');
    const input = document.querySelector('#tx-note-input');
    const saved = notes.setTxNote(state, noteSaveBtn.dataset.noteSave, input ? input.value : '');
    editingNoteTxId = null;
    if (saved !== null) persist();
    renderTransactionsLive();
    return;
  }
  if (t.closest('[data-note-cancel]')) {
    editingNoteTxId = null;
    renderTransactionsLive();
    return;
  }
  const editBtn = t.closest('[data-edit]');
  if (editBtn) {
    const tx = state.transactions.find((x) => x.id === editBtn.dataset.edit);
    if (tx) openTxDialog(tx);
    return;
  }
  const delBtn = t.closest('[data-del]');
  if (delBtn) {
    const tx = state.transactions.find((x) => x.id === delBtn.dataset.del);
    if (tx && window.confirm('Delete "' + tx.description + '" (' + money(tx.amount) + ')?')) {
      state.transactions = state.transactions.filter((x) => x.id !== tx.id);
      state.sample = false;
      persist();
      rerender();
    }
    return;
  }
  const addGoal = t.closest('[data-add-goal]');
  if (addGoal) {
    const g = state.goals.find((x) => x.id === addGoal.dataset.addGoal);
    if (g) {
      g.saved = Math.round((g.saved + 100) * 100) / 100;
      // v46: date the contribution on the goal timeline. v56:
      // tag it to the member picked in the contributions card,
      // so the per-member breakdown moves at once.
      const gc56 = await import('./goalcontrib.js');
      (await import('./goaltimeline.js')).recordGoalEvent(state, g.id, 100, '+ $100 contribution', gc56.selectedContribMember());
      state.sample = false; persist(); rerender();
    }
    return;
  }
  // ---- Goals top-up from unassigned cash (v19): move $100 of the
  // cash sitting unassigned in the main account into a goal, one
  // press. The Net worth page is where that cash comes from — it is
  // what the household kept minus goals, challenge, pot and
  // envelopes — so the goal balance and the unassigned figure move
  // together and can never disagree.
  const topupBtn = t.closest('[data-goal-topup]');
  if (topupBtn) {
    const g = state.goals.find((x) => x.id === topupBtn.dataset.goalTopup);
    const unassigned = networthSummary(state).unassigned;
    if (!g) return;
    if (unassigned < 100) { window.alert('Only ' + money(Math.max(0, unassigned)) + ' of unassigned cash is left — less than the $100 top-up. Save more this month and it grows again.'); return; }
    g.saved = Math.round((g.saved + 100) * 100) / 100;
    // v46: date the contribution on the goal timeline. v56: tag
    // it to the member picked in the contributions card.
    const gc56b = await import('./goalcontrib.js');
    (await import('./goaltimeline.js')).recordGoalEvent(state, g.id, 100, 'Top-up $100 from unassigned cash', gc56b.selectedContribMember());
    state.sample = false;
    persist();
    rerender();
    window.alert('Moved $100.00 of unassigned cash into ' + g.name + ' — it now holds ' + money(g.saved) + ', and ' + money(networthSummary(state).unassigned) + ' is still unassigned.');
    return;
  }
  const editGoal = t.closest('[data-edit-goal]');
  if (editGoal) {
    const g = state.goals.find((x) => x.id === editGoal.dataset.editGoal);
    if (g) openGoalDialog(g);
    return;
  }
  const goalNew = t.closest('[data-goal-new]');
  if (goalNew) { openGoalDialog(null); return; }
  const delGoal = t.closest('[data-del-goal]');
  if (delGoal) {
    const g = state.goals.find((x) => x.id === delGoal.dataset.delGoal);
    if (g && window.confirm('Delete the goal "' + g.name + '"?')) {
      state.goals = state.goals.filter((x) => x.id !== g.id);
      state.sample = false;
      persist();
      rerender();
    }
    return;
  }
  // ---- Savings challenges (loaded on demand) ----
  const savings = await import('./savings.js');
  const chWeekBtn = t.closest('[data-ch-week]');
  if (chWeekBtn) {
    savings.toggleWeek(state, Number(chWeekBtn.dataset.chWeek));
    persist();
    rerender();
    return;
  }
  // ---- 52-week challenge grid (v37): press a cell to see that week
  // in place — no re-render, so the selection survives (the heatmap
  // pattern). Pay marks the week paid for real and re-renders, so
  // the Savings page, the Dashboard and the Year-end checklist all
  // move together; Undo puts exactly that week back.
  const cg = await import('./challengegrid.js');
  const cgWeekBtn = t.closest('[data-cg-week]');
  if (cgWeekBtn) {
    const detail = document.querySelector('#cg-detail');
    if (detail) detail.innerHTML = cg.weekDetailHTML(state, Number(cgWeekBtn.dataset.cgWeek));
    for (const c of document.querySelectorAll('[data-cg-week]')) c.classList.toggle('sel', c === cgWeekBtn);
    return;
  }
  const cgPayBtn = t.closest('[data-cg-pay]');
  if (cgPayBtn) {
    const week = Number(cgPayBtn.dataset.cgPay);
    const paid = cg.payGridWeek(state, week);
    persist();
    rerender();
    if (paid) {
      const ch = savings.challengeSaved(state);
      window.alert('Week ' + week + ' paid — ' + money(ch.saved) + ' saved in the challenge now, ' + (52 - ch.weeksDone) + ' weeks to go. Undo is on the grid card if you need it back.');
    } else window.alert('Week ' + week + ' is already paid.');
    return;
  }
  if (t.closest('[data-cg-undo]')) {
    const undone = cg.undoGridPay(state);
    persist();
    rerender();
    if (undone) window.alert('Week ' + undone + ' is unpaid again — the challenge total is back where it was.');
    else window.alert('Nothing to undo — no week was paid from the grid.');
    return;
  }
  if (t.closest('[data-ch-pay-next]')) {
    const next = savings.nextUnpaidWeek(state);
    if (next) { savings.toggleWeek(state, next); persist(); rerender(); }
    return;
  }
  if (t.closest('[data-ch-catchup]')) {
    const caught = savings.catchUpMissed(state);
    persist();
    rerender();
    if (caught.count) window.alert('Caught up ' + caught.count + ' missed weeks — ' + money(caught.amount) + ' added to the challenge, ' + money(savings.challengeSaved(state).saved) + ' saved now.');
    else window.alert('No weeks have slipped — every week up to this one is already paid.');
    return;
  }
  if (t.closest('[data-ch-catchup-undo]')) {
    const undone = savings.undoCatchUp(state);
    persist();
    rerender();
    if (undone) window.alert('Catch-up undone — ' + undone + ' week' + (undone === 1 ? '' : 's') + ' back to unpaid.');
    return;
  }
  const modeBtn = t.closest('[data-ch-mode]');
  if (modeBtn) {
    savings.setChallengeMode(state, modeBtn.dataset.chMode);
    persist();
    rerender();
    return;
  }
  const noSpendBtn = t.closest('[data-nospend-day]');
  if (noSpendBtn) {
    savings.toggleNoSpend(state, state.currentMonth, Number(noSpendBtn.dataset.nospendDay));
    persist();
    rerender();
    return;
  }
  if (t.closest('[data-roundup-sweep]')) {
    const swept = savings.sweepRoundUp(state, state.currentMonth);
    persist();
    rerender();
    if (swept > 0) window.alert('Swept ' + money(swept) + ' of round-ups into the pot.');
    else window.alert('Nothing to sweep — this month is already swept, or has no round-ups.');
    return;
  }
  if (t.closest('[data-pot-to-goal]')) {
    const moved = savings.movePotToGoal(state);
    // v46: date the pot move on the goal timeline — it lands in
    // the emergency fund (or the first goal, if there is none).
    if (moved > 0) {
      const dest = (state.goals || []).find((x) => /emergency/i.test(x.name)) || (state.goals || [])[0];
      // v56: tag the pot move to the member picked in the
      // contributions card, like the +$100 and top-up presses.
      const gc56c = await import('./goalcontrib.js');
      if (dest) (await import('./goaltimeline.js')).recordGoalEvent(state, dest.id, moved, 'Round-up pot moved into the goal', gc56c.selectedContribMember());
    }
    persist();
    rerender();
    if (moved > 0) window.alert('Moved ' + money(moved) + ' from the pot into the emergency fund goal.');
    else window.alert('The pot is empty — sweep this month’s round-ups first.');
    return;
  }
  // ---- Meal-plan week (v34): tick a dinner cooked — or untick it.
  // Cooking uses up the dinner's ingredients on the grocery list;
  // unticking puts exactly those items back. The tick persists.
  const mealCook = t.closest('[data-meal-cook]');
  if (mealCook) {
    const mp = await import('./mealplan.js');
    const off = Number(mealCook.dataset.mealWeek);
    const idx = Number(mealCook.dataset.mealCook);
    const w = mp.mealPlanWeek(state);
    const dish = w.dishes[idx];
    if (dish && dish.cooked) {
      mp.uncookDinner(state, off, idx);
      persist();
      rerender();
      window.alert('Back on the plan: ' + dish.dish + ' — its ingredients are back on the grocery list.');
    } else if (dish) {
      const res = mp.cookDinner(state, off, idx);
      persist();
      rerender();
      window.alert('Cooked: ' + dish.dish + (res && res.usedNames.length ? ' — used up from the list: ' + res.usedNames.join(', ') + '.' : ' — everything it needed was already in the cupboard.'));
    }
    return;
  }
  // ---- No-spend heatmap (v33): click a day, see that day. The
  // detail fills in place — no re-render, so the selection survives.
  const heatBtn = t.closest('[data-heat-day]');
  if (heatBtn) {
    const hm = await import('./heatmap.js');
    const detail = document.querySelector('#heat-detail');
    if (detail) detail.innerHTML = hm.dayDetailHTML(state, heatBtn.dataset.heatDay);
    for (const c of document.querySelectorAll('[data-heat-day]')) c.classList.toggle('sel', c === heatBtn);
    return;
  }
  // ---- Streaks & wins (v15): mark today a no-spend day, pay the next
  // 52-week deposit — both do real work and re-render the streaks.
  const sk = await import('./streaks.js');
  if (t.closest('[data-streak-nospend]')) {
    const marked = sk.markTodayNoSpend(state);
    persist();
    rerender();
    window.alert(marked ? 'Today is marked a no-spend day — the calendar on the Savings page shows it too.' : 'Today is already marked — unmark it on the Savings page if the day did not stay quiet.');
    return;
  }
  if (t.closest('[data-streak-pay-week]')) {
    const week = sk.payNextWeek(state);
    persist();
    rerender();
    if (week) {
      const ch = savings.challengeSaved(state);
      window.alert('Week ' + week + ' paid — ' + money(ch.saved) + ' saved in the challenge now, ' + (52 - ch.weeksDone) + ' weeks to go.');
    } else window.alert('All 52 weeks are paid — the challenge is complete.');
    return;
  }
  // ---- Subscription audit (loaded on demand) ----
  const subBtn = t.closest('[data-sub-cancel],[data-sub-restore],[data-sub-downgrade],[data-sub-undowngrade],[data-sub-used],[data-sub-cancel-flagged],[data-sub-reset],[data-sub-add]');
  if (subBtn) {
    const subs = await import('./subscriptions.js');
    if (subBtn.dataset.subCancel !== undefined) { subs.cancelSub(state, subBtn.dataset.subCancel); persist(); rerender(); return; }
    if (subBtn.dataset.subRestore !== undefined) { subs.restoreSub(state, subBtn.dataset.subRestore); persist(); rerender(); return; }
    if (subBtn.dataset.subDowngrade !== undefined) { subs.downgradeSub(state, subBtn.dataset.subDowngrade); persist(); rerender(); return; }
    if (subBtn.dataset.subUndowngrade !== undefined) { subs.undoDowngrade(state, subBtn.dataset.subUndowngrade); persist(); rerender(); return; }
    if (subBtn.dataset.subUsed !== undefined) { subs.markUsed(state, subBtn.dataset.subUsed); persist(); rerender(); return; }
    if (subBtn.dataset.subCancelFlagged !== undefined) {
      const n = subs.cancelFlagged(state);
      persist();
      rerender();
      if (n) window.alert('Cancelled ' + n + ' unused subscription' + (n === 1 ? '' : 's') + ' — see the Cancelled list below for what you now save.');
      else window.alert('Nothing flagged to cancel — the audit is clean.');
      return;
    }
    if (subBtn.dataset.subReset !== undefined) {
      if (window.confirm('Reset the subscriptions back to the sample household’s list? Your cancels, downgrades and added subscriptions go away.')) {
        subs.resetSubs(state);
        persist();
        rerender();
      }
      return;
    }
    if (subBtn.dataset.subAdd !== undefined) {
      const added = subs.addSub(state, $('#sub-add-name').value, $('#sub-add-cost').value, $('#sub-add-cat').value, $('#sub-add-used').value, $('#sub-add-billed').value, $('#sub-add-day') ? $('#sub-add-day').value : 1);
      persist();
      rerender();
      if (added) window.alert('Added: ' + added.name + ' — ' + money(added.monthly) + ' a month. The audit has already judged it.');
      return;
    }
  }
  // ---- Renewal calendar (v37): Pause takes a subscription out of
  // the coming-due total without cancelling it; Restore and Undo
  // bring it straight back. Goto scrolls to the subscription's own
  // audit row above and highlights it — no re-render, so the page
  // stays exactly where the calendar is.
  const renewBtn = t.closest('[data-renew-pause],[data-renew-restore],[data-renew-undo]');
  if (renewBtn) {
    const rc = await import('./renewalcalendar.js');
    if (renewBtn.dataset.renewPause !== undefined) {
      const s = (state.subscriptions || []).find((x) => x.id === renewBtn.dataset.renewPause);
      rc.pauseSub(state, renewBtn.dataset.renewPause);
      persist();
      rerender();
      if (s) window.alert('Paused ' + s.name + ' — its renewals are out of the coming-due total until you restore it. Undo is on the calendar card.');
      return;
    }
    if (renewBtn.dataset.renewRestore !== undefined) {
      const s = (state.subscriptions || []).find((x) => x.id === renewBtn.dataset.renewRestore);
      rc.restorePausedSub(state, renewBtn.dataset.renewRestore);
      persist();
      rerender();
      if (s) window.alert('Restored ' + s.name + ' — its renewals count toward the coming-due total again.');
      return;
    }
    if (renewBtn.dataset.renewUndo !== undefined) {
      const id = rc.undoPause(state);
      const s = (state.subscriptions || []).find((x) => x.id === id);
      persist();
      rerender();
      if (s) window.alert('Pause undone — ' + s.name + ' counts toward the coming-due total again.');
      else window.alert('Nothing to undo — no subscription was paused from the calendar.');
      return;
    }
  }
  const renewGoto = t.closest('[data-renew-goto]');
  if (renewGoto) {
    const row = document.getElementById('audit-' + renewGoto.dataset.renewGoto);
    if (row) {
      row.scrollIntoView({ block: 'center' });
      row.classList.add('flash');
      setTimeout(() => row.classList.remove('flash'), 1600);
    }
    return;
  }
  // ---- Bank unspent allowance into the emergency fund (members) ----
  const bankBtn = t.closest('[data-bank-unspent]');
  if (bankBtn) {
    const members = await import('./members.js');
    const goalSel = document.querySelector('[data-bank-goal]');
    const goalId = goalSel ? goalSel.value : '';
    const banked = members.bankUnspent(state, bankBtn.dataset.bankUnspent, state.currentMonth, goalId);
    persist();
    rerender();
    if (banked > 0) {
      const g = (state.goals || []).find((x) => x.id === (goalId || 'goal-emergency')) || (state.goals || [])[0];
      window.alert('Banked ' + money(banked) + ' of unspent allowance into the ' + (g ? g.name : 'savings') + ' goal.');
    }
    else window.alert('Nothing to bank — this month’s allowance is already spent, or already banked.');
    return;
  }
  // ---- Cash envelopes (loaded on demand) ----
  const envelopes = await import('./envelopes.js');
  const envDetail = t.closest('[data-env-detail]');
  if (envDetail) {
    envelopes.toggleEnvDetail(envDetail.dataset.envDetail);
    rerender();
    return;
  }
  if (t.closest('[data-env-move]')) {
    const amount = Number($('#env-move-amount').value);
    const from = $('#env-move-from').value;
    const to = $('#env-move-to').value;
    envelopes.tryMoveMoney(state, state.currentMonth, from, to, amount);
    persist();
    rerender();
    return;
  }
  if (t.closest('[data-env-reset]')) {
    if (window.confirm('Reset this month’s envelope fills back to budgets plus rollovers? Your typed fills and transfers for this month go away.')) {
      envelopes.resetEnvelopesMonth(state, state.currentMonth);
      persist();
      rerender();
    }
    return;
  }
  const envRoll = t.closest('[data-env-roll]');
  if (envRoll) {
    envelopes.toggleEnvRollover(state, envRoll.dataset.envRoll);
    persist();
    rerender();
    return;
  }
  // ---- Envelope history (v36): pick an envelope ----
  const envHist = t.closest('[data-envhist-env]');
  if (envHist) {
    envelopes.setEnvelopeHistoryEnv(envHist.dataset.envhistEnv);
    rerender();
    return;
  }
  // ---- Envelope of the month (v59): pick a month and see its
  // full six-envelope over/under ranking. The picked month lives
  // in envmonth.js module state; a full re-render, like the
  // history picker above it.
  const envMonthBtn = t.closest('[data-envmonth-month]');
  if (envMonthBtn) {
    envelopes.setEnvelopeMonth(envMonthBtn.dataset.envmonthMonth);
    rerender();
    return;
  }
  const envAdd = t.closest('[data-env-add]');
  if (envAdd) {
    pendingCategory = envAdd.dataset.envAdd;
    openTxDialog(null);
    return;
  }
  // ---- Envelope review (v24, loaded on demand) ----
  const envRevApply = t.closest('[data-envrev-apply]');
  if (envRevApply) {
    const envReview = await import('./envelopereview.js');
    envReview.applySuggestedFills(state, state.currentMonth, [envRevApply.dataset.envrevApply]);
    persist();
    renderEnvelopeReviewLive();
    return;
  }
  if (t.closest('[data-envrev-apply-all]')) {
    const envReview = await import('./envelopereview.js');
    envReview.applySuggestedFills(state, state.currentMonth, ['groceries', 'dining', 'transport', 'kids', 'fun', 'household']);
    persist();
    renderEnvelopeReviewLive();
    return;
  }
  if (t.closest('[data-envrev-undo]')) {
    const envReview = await import('./envelopereview.js');
    envReview.undoAppliedFills(state);
    persist();
    renderEnvelopeReviewLive();
    return;
  }
  // ---- Money score (v25, loaded on demand) ----
  // Pay the next few 52-week challenge weeks from the score page:
  // the weeks are paid for real (the challenge and the Streaks page
  // agree), the score's momentum factor moves at once, and the page
  // re-renders so the new figure is on screen.
  const scorePay = t.closest('[data-score-pay-weeks]');
  if (scorePay) {
    const n = Number(scorePay.dataset.scorePayWeeks) || 0;
    const streaks = await import('./streaks.js');
    let paid = 0;
    for (let i = 0; i < n; i++) if (streaks.payNextWeek(state)) paid++;
    if (paid) { persist(); renderScoreLive(); }
    return;
  }
  // ---- Money-score simulator (v45, loaded on demand) ----
  // Tick a move: the projection re-renders from the module's
  // ticked set — the live score never moves. Apply writes the real
  // change through the same write paths the rest of the app uses
  // (cancel/downgrade on the Subscriptions page, the goal balance
  // the Goals dialog edits, the debt-free one-off extra, paying
  // challenge weeks) and the live score follows at once — except
  // the debt extra, which books the payment in the December plan
  // and moves the score when the money is actually paid.
  const simTog = t.closest('[data-sim-toggle]');
  if (simTog) {
    const sim = await import('./scoresim.js');
    sim.simToggle(simTog.dataset.simToggle);
    renderScoreLive();
    return;
  }
  const simApply = t.closest('[data-sim-apply]');
  if (simApply) {
    const sim = await import('./scoresim.js');
    const act = sim.simActions(state).find((a) => a.id === simApply.dataset.simApply);
    if (!act) return;
    if (act.id === 'cancel-unused') {
      const subs = await import('./subscriptions.js');
      const n = subs.cancelFlagged(state);
      sim.simDrop(act.id);
      persist();
      renderScoreLive();
      window.alert(n ? 'Cancelled ' + n + ' unused subscription' + (n === 1 ? '' : 's') + ' — ' + act.subs.map((s) => s.name).join(', ') + '. The broken “unused subscriptions” rule is fixed, so the score’s house-rules factor moves at once.' : 'Nothing flagged to cancel — the audit is clean.');
      return;
    }
    if (act.id === 'downgrade') {
      const subs = await import('./subscriptions.js');
      let n = 0;
      for (const s of act.subs) if (subs.downgradeSub(state, s.id)) n++;
      sim.simDrop(act.id);
      persist();
      renderScoreLive();
      window.alert(n ? 'Downgraded ' + n + ' subscription' + (n === 1 ? '' : 's') + ' to the cheaper tier — ' + act.subs.map((s) => s.name).join(', ') + '. The saving is real money; the score does not move, because it does not price the subscription bill.' : 'Nothing left to downgrade.');
      return;
    }
    if (act.id === 'emergency-topup') {
      const g = (state.goals || []).find((x) => x.id === 'goal-emergency');
      const unassigned = networthSummary(state).unassigned;
      if (!g || unassigned < act.toGo) {
        window.alert('Only ' + money(Math.max(0, unassigned)) + ' of unassigned cash is sitting free — less than the ' + money(act.toGo) + ' this needs. Save more this month and the top-up opens up.');
        return;
      }
      if (!window.confirm('Move ' + money(act.toGo) + ' of unassigned cash (' + money(unassigned) + ' sitting free) into the emergency fund, taking it to ' + money(g.target) + ' — 100%?')) return;
      g.saved = g.target;
      state.sample = false;
      sim.simDrop(act.id);
      persist();
      renderScoreLive();
      window.alert('Emergency fund is now ' + money(g.saved) + ' — 100% of its ' + money(g.target) + ' target. The score’s emergency-cover factor moves at once.');
      return;
    }
    if (act.id === 'debt-500') {
      const df = await import('./debtfree.js');
      const before = df.simulatorResults(state, 0);
      const prevOneOff = Number(df.debtfreeStore(state).oneOff) || 0;
      df.setSimPrev(prevOneOff);
      df.debtfreeStore(state).oneOff = 500;
      state.sample = false;
      sim.simDrop(act.id);
      persist();
      renderScoreLive();
      const after = df.simulatorResults(state, 500);
      const monthsSaved = Math.max(0, before.ava.months - after.ava.months);
      const interestSaved = Math.max(0, Math.round((before.ava.interest - after.ava.interest) * 100) / 100);
      window.alert('Booked: $500.00 extra in ' + monthLabel(after.firstKey) + ' — the plan now ends ' + monthLabel(after.ava.payoffKey) + ', ' + after.ava.months + ' months, ' + money(after.ava.interest) + ' of interest' + (monthsSaved ? ' (' + monthsSaved + ' month' + (monthsSaved === 1 ? '' : 's') + ' sooner, ' + money(interestSaved) + ' saved)' : '') + '. The live score does not move yet — it reads the balances, and they move when the $500 is actually paid. Undo is on the debt-free simulator if you change your mind.');
      return;
    }
    if (act.id === 'finish-challenge') {
      if (!window.confirm('Pay all ' + act.weeksLeft + ' remaining weeks of the 52-week challenge now — ' + money(act.cost) + '?')) return;
      const streaks = await import('./streaks.js');
      let paid = 0;
      while (streaks.payNextWeek(state)) paid++;
      sim.simDrop(act.id);
      persist();
      renderScoreLive();
      const done = (await import('./savings.js')).challengeSaved(state);
      window.alert(paid ? 'Paid ' + paid + ' weeks — ' + money(act.cost) + '. The challenge is ' + done.weeksDone + ' of 52 paid, ' + money(done.saved) + ' saved, and the score’s momentum factor moves at once.' : 'The challenge is already fully paid.');
      return;
    }
  }
  // ---- Money-score history (v31) ----
  // Pick a month: the history's breakdown below the chart switches
  // to that month's six factors. Module state only — nothing is
  // saved, the picker just changes what the page shows.
  const scoreMonth = t.closest('[data-score-month]');
  if (scoreMonth) {
    const sh = await import('./scorehistory.js');
    sh.setSelectedScoreMonth(scoreMonth.dataset.scoreMonth);
    renderScoreLive();
    return;
  }
  // ---- Money-score quarters (v54) ----
  // Pick a quarter: the quarters card below the history shows
  // that quarter's months with their six-factor breakdowns.
  // Module state only — nothing is saved.
  const scoreQuarter = t.closest('[data-score-quarter]');
  if (scoreQuarter) {
    const sq = await import('./scorequarters.js');
    sq.setSelectedScoreQuarter(scoreQuarter.dataset.scoreQuarter);
    renderScoreLive();
    return;
  }
  // ---- Cover check (v26, loaded on demand) ----
  // Tick a renewal check: it stays ticked, and the "done of total"
  // count on the card moves at once.
  const coverCheck = t.closest('[data-cover-check]');
  if (coverCheck) {
    const cover = await import('./cover.js');
    const [pid, idx] = coverCheck.dataset.coverCheck.split('|');
    cover.toggleCoverCheck(state, pid, Number(idx));
    persist();
    renderCoverLive();
    return;
  }
  // ---- Cover countdown (v55): open one policy's call script on
  // the Negotiate page — the countdown sets the focus, the
  // hash change renders the page, the script card is marked and
  // scrolled to once.
  const coverNeg = t.closest('[data-cover-negotiate]');
  if (coverNeg) {
    const neg = await import('./negotiate.js');
    neg.setNegotiateFocus(coverNeg.dataset.coverNegotiate);
    location.hash = '#/negotiate';
    return;
  }
  // Renewed: the renewal date moves a year on and the checklist
  // starts fresh for the new year.
  const coverRenew = t.closest('[data-cover-renew]');
  if (coverRenew) {
    const cover = await import('./cover.js');
    const p = cover.renewPolicy(state, coverRenew.dataset.coverRenew);
    persist();
    renderCoverLive();
    if (p) window.alert(p.name + ' renewed — the next renewal is now ' + p.renewal + '. The checklist starts fresh for the new year.');
    return;
  }
  const coverDel = t.closest('[data-cover-del]');
  if (coverDel) {
    const p = (state.cover || []).find((x) => x.id === coverDel.dataset.coverDel);
    if (p && window.confirm('Remove the policy "' + p.name + '" (' + money(p.premium) + ' a month)?')) {
      state.cover = (state.cover || []).filter((x) => x.id !== p.id);
      state.sample = false;
      persist();
      renderCoverLive();
    }
    return;
  }
  const coverAdd = t.closest('[data-cover-add]');
  if (coverAdd) {
    const cover = await import('./cover.js');
    const err = $('#cv-error');
    const added = cover.addCoverPolicy(state, {
      name: $('#cv-name').value,
      kind: $('#cv-kind').value,
      premium: $('#cv-premium').value,
      renewal: $('#cv-renewal').value,
      coverAmount: $('#cv-cover').value,
      excess: $('#cv-excess').value,
    });
    if (!added) {
      if (err) { err.textContent = 'Fill in a policy name, a premium above $0, a renewal date, a cover amount and an excess.'; err.hidden = false; }
      return;
    }
    persist();
    renderCoverLive();
    window.alert('Added: ' + added.name + ' — ' + money(added.premium) + ' a month, renewing ' + added.renewal + '.');
    return;
  }
  // ---- Cover plan (v30): put a missing kind of cover on the plan,
  // or take it off again. The totals move with the plan and come
  // back exactly when it is undone — the plan is only two flags.
  const coverPlanBtn = t.closest('[data-cover-plan]');
  if (coverPlanBtn) {
    const cover = await import('./cover.js');
    cover.setCoverPlanned(state, coverPlanBtn.dataset.coverPlan, true);
    persist();
    renderCoverLive();
    return;
  }
  const coverUnplanBtn = t.closest('[data-cover-unplan]');
  if (coverUnplanBtn) {
    const cover = await import('./cover.js');
    cover.setCoverPlanned(state, coverUnplanBtn.dataset.coverUnplan, false);
    persist();
    renderCoverLive();
    return;
  }
  // ---- Year-end checklist (v30): start the list again. The ticks
  // go; the figures stay, because they are computed live.
  if (t.closest('[data-ye-reset]')) {
    if (window.confirm('Untick every item on the year-end checklist? The figures stay — only the ticks go.')) {
      const { yearendStore } = await import('./data.js');
      yearendStore(state).done = {};
      state.sample = false;
      persist();
      renderYearendLive();
    }
    return;
  }
  // ---- Money timeline (v27, loaded on demand) ----
  // Filter the line, open a month's detail, pin a milestone of the
  // household's own, or take a pinned one off the line again.
  const tlFilterBtn = t.closest('[data-tl-filter]');
  if (tlFilterBtn) {
    const tl = await import('./timeline.js');
    tl.setTimelineFilter(tlFilterBtn.dataset.tlFilter);
    renderTimelineLive();
    return;
  }
  const tlMonthBtn = t.closest('[data-tl-month]');
  if (tlMonthBtn) {
    const tl = await import('./timeline.js');
    tl.toggleTimelineMonth(tlMonthBtn.dataset.tlMonth);
    renderTimelineLive();
    return;
  }
  const tlMarkDel = t.closest('[data-tl-mark-del]');
  if (tlMarkDel) {
    const tl = await import('./timeline.js');
    if (window.confirm('Remove this milestone from the timeline?')) {
      tl.deleteTimelineMark(state, tlMarkDel.dataset.tlMarkDel);
      persist();
      renderTimelineLive();
    }
    return;
  }
  if (t.closest('[data-tl-mark-add]')) {
    const tl = await import('./timeline.js');
    const err = $('#tl-mark-error');
    const added = tl.addTimelineMark(state, $('#tl-mark-date').value, $('#tl-mark-text').value, $('#tl-mark-kind').value);
    if (!added) {
      if (err) { err.textContent = 'Give the milestone a date and a line of text first.'; err.hidden = false; }
      return;
    }
    persist();
    renderTimelineLive();
    window.alert('Pinned: ' + added.text + ' — ' + added.date + '. It now sits on the line in date order.');
    return;
  }
  // ---- Negotiate bills (v28): sort the cards, copy a script,
  // log a win (which moves the bill and the cover policy at once),
  // or remove a win (which puts the old price back). ----
  const negSortBtn = t.closest('[data-neg-sort]');
  if (negSortBtn) {
    const neg = await import('./negotiate.js');
    neg.setNegotiateSort(negSortBtn.dataset.negSort);
    renderNegotiateLive();
    return;
  }
  const negCopyBtn = t.closest('[data-neg-copy]');
  if (negCopyBtn) {
    const neg = await import('./negotiate.js');
    const text = neg.negotiateScriptText(state, negCopyBtn.dataset.negCopy);
    const b = state.bills.find((x) => x.id === negCopyBtn.dataset.negCopy);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); copied = true; }
    } catch { /* fall through to the textarea way */ }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      ta.remove();
    }
    window.alert(copied ? 'Script copied — paste it into the call notes, or read it straight off the page.' : 'Copy didn\u2019t work in this browser — the script is on the page, read it straight from there.');
    return;
  }
  if (t.closest('[data-neg-save]')) {
    const neg = await import('./negotiate.js');
    const billId = t.closest('[data-neg-save]').dataset.negSave;
    const b = state.bills.find((x) => x.id === billId);
    const err = document.querySelector('#neg-err-' + billId);
    const res = neg.logNegotiateWin(state, billId, (document.querySelector('#neg-new-' + billId) || {}).value, (document.querySelector('#neg-date-' + billId) || {}).value);
    if (!res.win) {
      if (err) {
        err.textContent = res.reason === 'not-lower'
          ? 'That price is not lower than the ' + money(b ? b.amount : 0) + ' a month the household pays now — a win has to move the price down.'
          : res.reason === 'date'
            ? 'Give the call a real date, and not one in the future — a win is something that already happened.'
            : 'Give the win a new price above $0 first.';
        err.hidden = false;
      }
      return;
    }
    persist();
    renderNegotiateLive();
    const savedMo = Math.round((res.win.oldAmount - res.win.newAmount) * 100) / 100;
    window.alert('Logged: ' + (b ? b.name : 'that bill') + ' is now ' + money(res.win.newAmount) + ' a month — ' + money(savedMo) + ' a month less, ' + money(Math.round(savedMo * 12 * 100) / 100) + ' a year. The Bills page' + (neg.negotiateTargets(state).find((x) => x.bill.id === billId && x.isInsurance) ? ' and the Cover check' : '') + ' already show the new price.');
    return;
  }
  const negWinDelBtn = t.closest('[data-neg-win-del]');
  if (negWinDelBtn) {
    const neg = await import('./negotiate.js');
    const w = (state.negotiate && state.negotiate.wins || []).find((x) => x.id === negWinDelBtn.dataset.negWinDel);
    if (w && window.confirm('Remove this win (' + money(w.oldAmount) + ' → ' + money(w.newAmount) + ' a month)? The bill goes back to the price it had before the win.')) {
      neg.deleteNegotiateWin(state, w.id);
      persist();
      renderNegotiateLive();
    }
    return;
  }
  // ---- Backup & restore (v29): export the whole household as a
  // JSON download, reset to the sample household, or clear the
  // backup history. Import itself is a file input, handled in the
  // change listener below — the file is checked before anything is
  // replaced, so a bad file can never wipe the data.
  if (t.closest('[data-bk-export]')) {
    const bk = await import('./backup.js');
    const json = bk.buildBackupJSON(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hearth-home-backup-' + todayISO() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const counts = bk.backupCounts(state);
    bk.logBackupEvent(state, 'export', counts.total, json.length, 'Exported ' + counts.total + ' records in ' + counts.rows.length + ' sections');
    persist();
    renderBackupLive();
    renderYearendLive();
    window.alert('Backup downloaded — ' + counts.total + ' records, ' + bk.backupSize(json.length) + '. Keep the file somewhere safe; it holds every transaction, bill, goal and setting.');
    return;
  }
  if (t.closest('[data-bk-reset]')) {
    if (window.confirm('Reset to the sample household data? Your changes will be replaced. Export a backup first if you want to keep them.')) {
      const bk = await import('./backup.js');
      state = sampleState();
      const counts = bk.backupCounts(state);
      bk.logBackupEvent(state, 'reset', counts.total, 0, 'Reset to the sample household');
      persist();
      rerender();
      window.alert('Back to the sample household — ' + counts.total + ' records, as it was on the first day.');
    }
    return;
  }
  if (t.closest('[data-bk-clear-log]')) {
    if (window.confirm('Clear the backup history? The backup files you downloaded stay downloaded — only the list on this page goes.')) {
      backupStore(state).entries = [];
      state.sample = false;
      persist();
      renderBackupLive();
    }
    return;
  }
  // ---- Where we shop (v28): the staple comparison table shows the
  // saving per week or per month. ----
  const storeSaveBtn = t.closest('[data-store-savemode]');
  if (storeSaveBtn) {
    const stores = await import('./stores.js');
    stores.setStoreSaveMode(storeSaveBtn.dataset.storeSavemode);
    renderStoresLive();
    return;
  }
  const priceAdd = t.closest('[data-price-add]');
  if (priceAdd) {
    const grocery = await import('./grocery.js');
    const added = grocery.addPriceItem(state, priceAdd.dataset.priceAdd);
    persist();
    rerender();
    if (added) window.alert('Added to the grocery list: ' + added.name + ' — ' + money(added.price) + ' (November price).');
    else window.alert('That staple is already on the grocery list — tick it off in the store first.');
    return;
  }
  // ---- Bills & recurring (loaded on demand) ----
  const bills = await import('./bills.js');
  const billPaid = t.closest('[data-bill-paid]');
  if (billPaid) {
    bills.toggleBillPaid(state, billPaid.dataset.billPaid, state.currentMonth);
    persist();
    rerender();
    return;
  }
  // ---- Bills auto-pay switch (v16): on = the bill pays itself on its
  // due day; off = the household pays it by hand. ----
  const billAutoBtn = t.closest('[data-bill-autopay]');
  if (billAutoBtn) {
    const on = bills.toggleBillAutoPay(state, billAutoBtn.dataset.billAutopay);
    persist();
    rerender();
    if (on !== null) {
      const b = state.bills.find((x) => x.id === billAutoBtn.dataset.billAutopay);
      window.alert(on ? ('Auto-pay is on for ' + (b ? b.name : 'that bill') + ' — it pays itself on its due day from now on.') : ('Auto-pay is off for ' + (b ? b.name : 'that bill') + ' — pay it by hand before its due day.'));
    }
    return;
  }
  const billEdit = t.closest('[data-bill-edit]');
  if (billEdit) {
    const b = state.bills.find((x) => x.id === billEdit.dataset.billEdit);
    if (b) openBillDialog(b);
    return;
  }
  const billDel = t.closest('[data-bill-del]');
  if (billDel) {
    const b = state.bills.find((x) => x.id === billDel.dataset.billDel);
    if (b && window.confirm('Delete the bill "' + b.name + '" (' + money(b.amount) + ')?')) {
      state.bills = state.bills.filter((x) => x.id !== b.id);
      state.sample = false;
      persist();
      rerender();
    }
    return;
  }
  const rulePost = t.closest('[data-rule-post]');
  if (rulePost) {
    const r = state.recurring.find((x) => x.id === rulePost.dataset.rulePost);
    if (r) {
      const tx = bills.postRule(state, r, state.currentMonth);
      persist();
      rerender();
      if (tx) window.alert('Posted: ' + r.name + ' — ' + money(tx.amount) + ' into Transactions.');
    }
    return;
  }
  const ruleToggle = t.closest('[data-rule-toggle]');
  if (ruleToggle) {
    const r = state.recurring.find((x) => x.id === ruleToggle.dataset.ruleToggle);
    if (r) { r.active = !r.active; state.sample = false; persist(); rerender(); }
    return;
  }
  const ruleEdit = t.closest('[data-rule-edit]');
  if (ruleEdit) {
    const r = state.recurring.find((x) => x.id === ruleEdit.dataset.ruleEdit);
    if (r) openRuleDialog(r);
    return;
  }
  const ruleDel = t.closest('[data-rule-del]');
  if (ruleDel) {
    const r = state.recurring.find((x) => x.id === ruleDel.dataset.ruleDel);
    if (r && window.confirm('Delete the recurring rule "' + r.name + '"?')) {
      state.recurring = state.recurring.filter((x) => x.id !== r.id);
      state.sample = false;
      persist();
      rerender();
    }
  }
});

// ---- Delegated inputs (filters + budget edits) ----
app.addEventListener('input', (e) => {
  const t = e.target;
  // Meeting notes save as you type — no re-render, so the cursor stays put.
  if (t.id === 'mt-notes') {
    meetingForMonth(state, state.currentMonth).notes = t.value;
    state.sample = false;
    persist();
    return;
  }
  if (t.id === 'f-q') { txFilter.q = t.value; }
  if (t.id === 'f-note-q') { txFilter.noteQ = t.value; }
  if (t.id === 'f-cat') { txFilter.cat = t.value; }
  if (t.id === 'f-kind') { txFilter.kind = t.value; }
  if (t.id === 'f-who') { txFilter.who = t.value; }
  if (t.id === 'f-notes') { txFilter.notes = t.value; }
  if (t.id === 'f-q' || t.id === 'f-note-q' || t.id === 'f-cat' || t.id === 'f-kind' || t.id === 'f-who' || t.id === 'f-notes') {
    const keepFocus = t.id;
    // Live re-render, not a bare renderTransactions: the live
    // version refills the recurring-detector slot (v40), which a
    // bare re-render would wipe on every keystroke.
    renderTransactionsLive();
    const el = document.getElementById(keepFocus);
    if (el && (keepFocus === 'f-q' || keepFocus === 'f-note-q')) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    return;
  }
  if (t.dataset && t.dataset.budget) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      state.budgets[t.dataset.budget] = v;
      state.sample = false;
      persist();
      // v41: a new limit moves every prorated figure on the pace
      // card — refill the slot so it tracks the edit as it is typed.
      fillPaceSlot();
      // v49: a new limit moves every cell in the budget-vs-actual
      // year table too — refill that slot on the same edit.
      fillBvaSlot();
    }
  }
  if (t.dataset && t.dataset.envFill) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      import('./envelopes.js').then((env) => {
        env.setEnvFill(state, state.currentMonth, t.dataset.envFill, v);
        persist();
      });
    }
  }
  if (t.dataset && t.dataset.allowance) {
    const v = Number(t.value);
    const a = state.allowances.find((x) => x.id === t.dataset.allowance);
    if (a && Number.isFinite(v) && v >= 0) {
      a.monthly = v;
      state.sample = false;
      persist();
    }
  }
  if (t.dataset && t.dataset.debt) {
    const [id, field] = t.dataset.debt.split(':');
    const v = Number(t.value);
    const d = state.debts.find((x) => x.id === id);
    if (d && Number.isFinite(v) && v >= 0) {
      d[field] = v;
      state.sample = false;
      persist();
      // Recompute the payoff plan without losing the input's focus.
      const pos = t.selectionStart;
      renderReportsLive();
      const el = document.querySelector('[data-debt="' + t.dataset.debt + '"]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
    }
  }
  if (t.dataset && (t.dataset.mealDish !== undefined || t.dataset.mealCost !== undefined)) {
    const isDish = t.dataset.mealDish !== undefined;
    const idx = Number(isDish ? t.dataset.mealDish : t.dataset.mealCost);
    const field = isDish ? 'mealDish' : 'mealCost';
    const pos = t.selectionStart;
    const typed = isDish ? t.value : Number(t.value);
    import('./grocery.js').then((g) => {
      const m = g.weekMeals(state)[idx];
      if (!m) return;
      const dish = isDish ? (String(typed).trim() || m.dish) : m.dish;
      const cost = isDish ? m.cost : (Number.isFinite(typed) && typed >= 0 ? typed : m.cost);
      g.setMealOverride(state, (state.grocery && state.grocery.offset) || 0, idx, dish, cost);
      persist();
      rerender();
      const el = document.querySelector('[data-' + field + '="' + idx + '"]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
    });
    return;
  }
  if (t.dataset && t.dataset.extra) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      state.payoffExtra = v;
      state.sample = false;
      persist();
      const pos = t.selectionStart;
      renderReportsLive();
      const el = document.querySelector('[data-extra]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
    }
  }
  // Debt-free calendar's own extra box: same figure as the Reports
  // planner, but the calendar re-renders instead of the Reports page.
  if (t.dataset && t.dataset.dfExtra !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      state.payoffExtra = v;
      state.sample = false;
      persist();
      const pos = t.selectionStart;
      renderDebtfreeLive();
      const el = document.querySelector('[data-df-extra]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
    }
  }
  // Debt-free simulator slider (v31): recompute the plan live as it
  // is dragged — no re-render, so the drag never breaks. The draft
  // is kept in the module; only Apply books it into the saved data.
  if (t.id === 'df-sim-slider') {
    const v = Math.max(0, Math.min(500, Math.round(Number(t.value) / 10) * 10));
    import('./debtfree.js').then((df) => {
      df.setSimDraft(v);
      const box = document.querySelector('#df-sim-results');
      if (box) box.innerHTML = df.simulatorHTML(state, v);
      const val = document.querySelector('#df-sim-value');
      if (val) val.textContent = money(v);
      const apply = document.querySelector('#df-sim-apply');
      if (apply) apply.textContent = 'Apply this extra — ' + money(v) + ' in ' + monthLabel(shiftMonth(state.currentMonth, 1));
    });
    return;
  }
  if (t.dataset && t.dataset.fcExtra !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      if (!state.forecast || typeof state.forecast !== 'object') state.forecast = { method: 'trend', extra: 0 };
      state.forecast.extra = v;
      state.sample = false;
      persist();
      const pos = t.selectionStart;
      renderForecastLive();
      const el = document.querySelector('[data-fc-extra]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
    }
  }
  if (t.dataset && t.dataset.nwTarget !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      if (!state.networth || typeof state.networth !== 'object') state.networth = { target: 0 };
      state.networth.target = v;
      state.sample = false;
      persist();
      const pos = t.selectionStart;
      renderNetworthLive();
      const el = document.querySelector('[data-nw-target]');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
    }
  }
  if (t.dataset && t.dataset.wiCut !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      const id = t.dataset.wiCut;
      const pos = t.selectionStart;
      import('./whatif.js').then((wi) => {
        const w = wi.whatifStore(state);
        w.cuts[id] = Math.round(v * 100) / 100;
        state.sample = false;
        persist();
        renderWhatifLive();
        const el = document.querySelector('[data-wi-cut="' + id + '"]');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
      });
    }
    return;
  }
  if (t.dataset && t.dataset.wiExtraSave !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      const pos = t.selectionStart;
      import('./whatif.js').then((wi) => {
        const w = wi.whatifStore(state);
        w.extraSave = Math.round(v * 100) / 100;
        state.sample = false;
        persist();
        renderWhatifLive();
        const el = document.querySelector('[data-wi-extra-save]');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
      });
    }
    return;
  }
  if (t.dataset && t.dataset.wiExtraDebt !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      const pos = t.selectionStart;
      import('./whatif.js').then((wi) => {
        const w = wi.whatifStore(state);
        w.extraDebt = Math.round(v * 100) / 100;
        state.sample = false;
        persist();
        renderWhatifLive();
        const el = document.querySelector('[data-wi-extra-debt]');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
      });
    }
    return;
  }
  if (t.dataset && t.dataset.mchTarget !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      const id = t.dataset.mchTarget;
      const chs = memberChallengeStore(state);
      if (chs[id]) {
        chs[id].target = Math.round(v * 100) / 100;
        state.sample = false;
        persist();
        const pos = t.selectionStart;
        renderMembersLive();
        const el = document.querySelector('[data-mch-target="' + id + '"]');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
      }
    }
    return;
  }
  if (t.dataset && t.dataset.reviewTarget !== undefined) {
    const v = Number(t.value);
    if (Number.isFinite(v) && v >= 0) {
      if (!state.review2027 || typeof state.review2027 !== 'object') state.review2027 = { save: 0, groceries: 0, dining: 0 };
      const which = t.dataset.reviewTarget;
      if (which === 'save' || which === 'groceries' || which === 'dining') {
        state.review2027[which] = v;
        state.sample = false;
        persist();
        const pos = t.selectionStart;
        renderReviewLive();
        const el = document.querySelector('[data-review-target="' + which + '"]');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* number inputs have no selection */ } }
      }
    }
  }
});
app.addEventListener('change', (e) => {
  // Backup import (v29): read the picked file, check it is really a
  // Hearth & Home backup, and only then — after one more confirm —
  // replace the data on screen. A file that fails the check leaves
  // the current data exactly as it was, and says why on the page.
  if (e.target.id === 'bk-file') {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const input = e.target;
    const reader = new FileReader();
    reader.onload = async () => {
      const bk = await import('./backup.js');
      const err = document.querySelector('#bk-import-error');
      const res = bk.validateBackup(String(reader.result || ''));
      if (!res.ok) {
        if (err) { err.textContent = res.error; err.hidden = false; }
        input.value = '';
        return;
      }
      if (!window.confirm('Replace all current data with the backup' + (res.exportedOn ? ' from ' + res.exportedOn : '') + ' — ' + res.counts.total + ' records? Your current data is replaced. Export a backup first if you want to keep it.')) {
        input.value = '';
        return;
      }
      state = res.data;
      bk.logBackupEvent(state, 'import', res.counts.total, res.bytes, 'Imported ' + res.counts.total + ' records from ' + file.name);
      persist();
      rerender();
      window.alert('Imported — ' + res.counts.total + ' records are now live. Every page already shows the file’s figures.');
    };
    reader.readAsText(file);
    return;
  }
  if (e.target.id === 'store-pref') {
    import('./stores.js').then((s) => {
      if (s.setPreferredStore(state, e.target.value)) {
        persist();
        renderStoresLive();
      }
    });
    return;
  }
  if (e.target.id === 'mt-next-date') {
    const v = e.target.value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      meetingForMonth(state, state.currentMonth).nextDate = v;
      state.sample = false;
      persist();
      renderMeetingLive();
    }
    return;
  }
  // Top payees (v43): picking a payee in the ranking's picker
  // shows that payee's charges under the table — a slot refill,
  // not a full re-render, so the filter bar above keeps its text.
  if (e.target.id === 'payee-pick') {
    import('./payees.js').then(async (py) => {
      py.setSelectedPayee(e.target.value);
      await fillPayeesSlot();
      const detail = document.querySelector('#payee-detail');
      if (detail) detail.scrollIntoView({ block: 'start' });
    });
    return;
  }
  // Store visit frequency (v53): picking a shop in the
  // frequency table's picker shows that shop's charges under the
  // table — a slot refill, not a full re-render, so the sort
  // above keeps its state.
  if (e.target.id === 'store-freq-pick') {
    import('./storefrequency.js').then(async (sf) => {
      sf.setFreqStore(e.target.value);
      await fillStoresFrequencySlot();
      const detail = document.querySelector('#freq-detail');
      if (detail) detail.scrollIntoView({ block: 'start' });
    });
    return;
  }
  // Income by source (v58): picking a source in the income
  // table's picker shows that source's charges under the table
  // — a slot refill, not a full re-render, so the filter bar
  // above keeps its text.
  if (e.target.id === 'income-src-pick') {
    import('./incomesource.js').then(async (ic) => {
      ic.setIncomeSource(e.target.value);
      await fillIncomeSourceSlot();
      const detail = document.querySelector('#incsrc-detail');
      if (detail) detail.scrollIntoView({ block: 'start' });
    });
    return;
  }
  // Spending by time of month (v59): picking a third in the
  // thirds table's picker shows that third's charges under the
  // table — a slot refill, like the income picker above it.
  if (e.target.id === 'third-pick') {
    import('./thirdmonth.js').then(async (tm) => {
      tm.setThird(e.target.value);
      await fillThirdSlot();
      const detail = document.querySelector('#third-detail');
      if (detail) detail.scrollIntoView({ block: 'start' });
    });
    return;
  }
  // Envelope of the month (v59): picking a month in the
  // envelope-of-the-month picker shows that month's full
  // six-envelope ranking — a full re-render, like the history
  // picker on the same page.
  if (e.target.id === 'env-month-pick') {
    import('./envmonth.js').then((em) => {
      em.setEnvMonth(e.target.value);
      rerender();
    });
    return;
  }
  if (e.target.id === 'f-cat' || e.target.id === 'f-kind' || e.target.id === 'f-who' || e.target.id === 'f-notes') rerender();
  // Transactions date range (v23): a date only counts when it is a
  // real date; an empty box means "no limit on that side".
  if (e.target.id === 'f-from' || e.target.id === 'f-to') {
    const v = e.target.value;
    if (e.target.id === 'f-from') txFilter.from = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    else txFilter.to = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    rerender();
    return;
  }
  // Year-end checklist (v30): tick or untick one item. The change
  // event carries the checkbox's new state, so the toggle reads it
  // rather than flipping blindly — and a gated item (the backup
  // box, locked until a backup really exists) cannot be ticked at
  // all, so a refused toggle puts the box back how it was.
  if (e.target.dataset && e.target.dataset.yeCheck !== undefined) {
    const box = e.target;
    import('./yearend.js').then((ye) => {
      const res = ye.toggleYearendItem(state, box.dataset.yeCheck);
      if (res === null) box.checked = false;
      else { box.checked = res; persist(); }
      renderYearendLive();
    });
    return;
  }
  if (e.target.dataset && e.target.dataset.envFill) { rerender(); return; }
  if (e.target.dataset && e.target.dataset.grocCheck) {
    const item = state.grocery && state.grocery.list.find((x) => x.id === e.target.dataset.grocCheck);
    if (item) {
      item.checked = e.target.checked;
      state.sample = false;
      persist();
      rerender();
    }
  }
  if (e.target.dataset && e.target.dataset.wiGoal !== undefined) {
    const goalId = e.target.value;
    import('./whatif.js').then((wi) => {
      const w = wi.whatifStore(state);
      w.goalId = goalId;
      state.sample = false;
      persist();
      renderWhatifLive();
    });
  }
});

// ---- Month switcher ----
$('#month-prev').addEventListener('click', () => {
  const [y, m] = state.currentMonth.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  state.currentMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  persist();
  rerender();
});
$('#month-next').addEventListener('click', () => {
  const [y, m] = state.currentMonth.split('-').map(Number);
  const d = new Date(y, m, 1);
  state.currentMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  persist();
  rerender();
});

// ---- "More pages" drop-down (v65) ----
// Toggles the panel; an outside click or Escape closes it, and a
// navigation closes it too (syncMoreNavButton in showView). The
// button's own click stops propagation so the document listener
// below does not close the panel in the same click that opened
// it. The panel's links are plain anchors, so Tab reaches them
// while the panel is open and Enter follows them like any link.
const moreNavBtn = $('#more-nav-btn');
const moreNavPanel = $('#more-nav-panel');
if (moreNavBtn && moreNavPanel) {
  moreNavBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = moreNavPanel.classList.toggle('open');
    moreNavBtn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', (e) => {
    if (moreNavPanel.classList.contains('open') && !e.target.closest('#more-nav-panel') && !e.target.closest('#more-nav-btn')) {
      moreNavPanel.classList.remove('open');
      moreNavBtn.setAttribute('aria-expanded', 'false');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && moreNavPanel.classList.contains('open')) {
      moreNavPanel.classList.remove('open');
      moreNavBtn.setAttribute('aria-expanded', 'false');
      moreNavBtn.focus();
    }
  });
}

window.addEventListener('hashchange', () => showView(currentRoute()));
// After printing only a statement, drop the print-only class again.
window.addEventListener('afterprint', () => document.body.classList.remove('print-statement-only', 'print-annual-only', 'print-archive-only'));
showView(currentRoute());
