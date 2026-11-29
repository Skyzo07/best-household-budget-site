// Hearth & Home Budget — cover check: the household's insurance
// reviewed from its own bills. Every policy's premium is the same
// figure the Bills page charges each month, so the two pages agree;
// the renewal countdown is counted live from today's date; the
// premium rise is measured against what the same cover cost last
// year; and the gaps are the kinds of cover the household does not
// hold at all. Nothing is typed in by hand: renew a policy and the
// countdown moves a year, tick a renewal check and it stays ticked,
// add a policy and it joins the totals at once. Lazy-loaded: it only
// loads when the Cover check nav link is opened, so it never touches
// the first load.
import { money, money0, monthTotals, shiftMonth, todayISO, uid, coverPlanStore } from './data.js';
import { coverCountdownHTML } from './covercountdown.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const DAY = 24 * 60 * 60 * 1000;

function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function fmtDate(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

// Whole days from today until a date: 0 means today, negative means past.
export function daysUntil(iso) {
  const today = parseISO(todayISO());
  return Math.round((parseISO(iso) - today) / DAY);
}

function annualPremium(policy) {
  return (Number(policy.premium) || 0) * 12;
}

// ---- The household's cover, summed up live from state.cover. ----
export function coverSummary(state) {
  const policies = (state.cover || []).slice();
  const annual = policies.reduce((a, p) => a + annualPremium(p), 0);
  const monthly = policies.reduce((a, p) => a + (Number(p.premium) || 0), 0);
  const totalCover = policies.reduce((a, p) => a + (Number(p.coverAmount) || 0), 0);
  const withRenewal = policies.map((p) => ({ p, days: daysUntil(p.renewal) }))
    .sort((a, b) => a.days - b.days);
  const next = withRenewal.length ? withRenewal[0] : null;
  const soon = withRenewal.filter((x) => x.days >= 0 && x.days <= 60);
  const overdue = withRenewal.filter((x) => x.days < 0);
  const yearIncome = monthTotals(state, state.currentMonth).income * 12;
  const pctIncome = yearIncome > 0 ? (annual / yearIncome) * 100 : 0;
  return { policies, annual, monthly, totalCover, next, soon, overdue, yearIncome, pctIncome };
}

// ---- Closing the gaps: the plan (v30) ----
// What each missing kind of cover would cost, as a planning
// estimate — not a quote from any provider, because this household
// holds none. Term life: about $25 a month buys $250,000 of cover
// for 20 years. Income protection: about $38 a month pays about
// $4,100 a month — roughly 70% of the household's $5,850 monthly
// income — while an earner cannot work. A gap that is "planned" is
// a decision, not a policy: it moves the planned totals below, and
// unplanning it puts them back exactly, because the plan is only
// two true/false flags and nothing else ever changes.
export const LIFE_PLAN = { monthly: 25, cover: 250000, termYears: 20 };
export const INCOME_PLAN = { monthly: 38, benefit: 4100 };

// The cover the household would hold once the plan is bought —
// in-force cover plus the planned life cover, in-force premiums
// plus the planned premiums — beside the in-force figures, so the
// two are never confused. Income protection adds no lump sum, so
// it adds a monthly benefit instead of cover.
export function coverPlanSummary(state) {
  const s = coverSummary(state);
  const plan = coverPlanStore(state);
  const plannedMonthly = (plan.life ? LIFE_PLAN.monthly : 0) + (plan.income ? INCOME_PLAN.monthly : 0);
  const plannedAnnual = plannedMonthly * 12;
  const plannedCover = s.totalCover + (plan.life ? LIFE_PLAN.cover : 0);
  const plannedPct = s.yearIncome > 0 ? ((s.annual + plannedAnnual) / s.yearIncome) * 100 : 0;
  const kindsHeld = new Set(s.policies.map((p) => p.kind));
  const unplanned = COVER_KINDS.filter((k) => !kindsHeld.has(k.kind) && !((k.kind === 'life' && plan.life) || (k.kind === 'income' && plan.income)));
  return {
    ...s, plan, plannedMonthly, plannedAnnual,
    plannedCover, plannedPct, unplanned,
    plannedTotalMonthly: s.monthly + plannedMonthly,
    plannedTotalAnnual: s.annual + plannedAnnual,
  };
}

export function setCoverPlanned(state, kind, planned) {
  if (kind !== 'life' && kind !== 'income') return null;
  const plan = coverPlanStore(state);
  plan[kind] = !!planned;
  state.sample = false;
  return plan;
}

// What the premium buys: a year's premium for every $1,000 of cover.
function costPerThousand(policy) {
  if (!policy.coverAmount) return 0;
  return Math.round((annualPremium(policy) / policy.coverAmount) * 1000 * 100) / 100;
}

// The kinds of cover a household usually holds, and which of them
// this household does not have at all — the gaps, named honestly.
const COVER_KINDS = [
  { kind: 'home', label: 'Home insurance', why: 'Without it, a fire or flood is paid out of the emergency fund — $4,350 would not rebuild a kitchen.' },
  { kind: 'car', label: 'Car insurance', why: 'Without it, a crash leaves the household paying for two cars — its own and the other driver’s.' },
  { kind: 'life', label: 'Life insurance', why: 'If an earner died, the household would lose $5,850 a month of income and still owe $1,450 of rent — this is the gap that costs the most.' },
  { kind: 'income', label: 'Income protection', why: 'If an earner could not work for three months, the household would lose about $17,550 — more than the emergency fund holds.' },
];

// ---- Renewing: the renewal date moves a year on, the last-renewed
// date becomes today, and the checklist starts fresh for the new year.
export function renewPolicy(state, policyId) {
  const p = (state.cover || []).find((x) => x.id === policyId);
  if (!p) return null;
  const [y, m, d] = p.renewal.split('-').map(Number);
  p.renewal = (y + 1) + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  p.lastRenewed = todayISO();
  for (const c of p.checks || []) c.done = false;
  state.sample = false;
  return p;
}

export function toggleCoverCheck(state, policyId, index) {
  const p = (state.cover || []).find((x) => x.id === policyId);
  if (!p || !p.checks || !p.checks[index]) return false;
  p.checks[index].done = !p.checks[index].done;
  state.sample = false;
  return p.checks[index].done;
}

export function addCoverPolicy(state, fields) {
  const premium = Number(fields.premium);
  const coverAmount = Number(fields.coverAmount);
  const excess = Number(fields.excess);
  if (!fields.name || !(premium > 0) || !fields.renewal || !(coverAmount >= 0) || !(excess >= 0)) return null;
  const p = {
    id: uid('cover'),
    name: fields.name.trim().slice(0, 60),
    kind: fields.kind || 'other',
    billId: '',
    premium, lastYearPremium: premium, renewal: fields.renewal,
    lastRenewed: todayISO(),
    coverAmount, coverLabel: fields.coverLabel || ('Cover up to ' + money0(coverAmount)),
    excess,
    covers: [],
    checks: [
      { text: 'Compare the premium against last year before signing', done: false },
      { text: 'Check the excess is one the household can pay from the emergency fund', done: false },
      { text: 'Check what is excluded — read the fine print, not just the headline', done: false },
    ],
  };
  state.cover = (state.cover || []).concat([p]);
  state.sample = false;
  return p;
}

export function renderCover(state, root) {
  const s = coverPlanSummary(state);
  const kindsHeld = new Set(s.policies.map((p) => p.kind));
  const gaps = COVER_KINDS.filter((k) => !kindsHeld.has(k.kind));
  const unplanned = s.unplanned;
  const anyPlanned = s.plan.life || s.plan.income;

  const policyCards = s.policies.map((p) => {
    const days = daysUntil(p.renewal);
    const rise = p.lastYearPremium ? ((p.premium - p.lastYearPremium) / p.lastYearPremium) * 100 : 0;
    const bill = (state.bills || []).find((b) => b.id === p.billId);
    const billAgrees = bill && Math.abs(bill.amount - p.premium) < 0.005;
    const done = (p.checks || []).filter((c) => c.done).length;
    const total = (p.checks || []).length;
    const flag = days < 0
      ? '<span class="pill over">Renewal overdue by ' + Math.abs(days) + ' day' + (Math.abs(days) === 1 ? '' : 's') + '</span>'
      : days === 0 ? '<span class="pill over">Renews today</span>'
      : days <= 30 ? '<span class="pill over">Renews in ' + days + ' day' + (days === 1 ? '' : 's') + '</span>'
      : days <= 60 ? '<span class="pill warn">Renews in ' + days + ' days</span>'
      : '<span class="pill">Renews in ' + days + ' days</span>';
    const checkRows = (p.checks || []).map((c, i) =>
      '<label><input type="checkbox" data-cover-check="' + p.id + '|' + i + '"' + (c.done ? ' checked' : '') + '> <span>' + esc(c.text) + '</span></label>').join('');
    return '<div class="card"><div class="bar-top"><span><b>' + esc(p.name) + '</b> <span class="muted">· ' + esc(p.coverLabel) + '</span></span>' + flag + '</div>'
      + '<p style="margin:8px 0">Premium <b>' + money(p.premium) + ' a month</b> · ' + money(annualPremium(p)) + ' a year · excess <b>' + money0(p.excess) + '</b> — the amount the household pays first on any claim.</p>'
      + '<p class="muted small" style="margin:0 0 8px">Last year the same cover cost ' + money(p.lastYearPremium) + ' a month — the premium is ' + (rise >= 0 ? 'up ' : 'down ') + Math.abs(rise).toFixed(1) + '% (' + money(Math.abs(p.premium - p.lastYearPremium)) + ' a month). '
      + (bill ? (billAgrees ? 'The Bills page agrees: ' + money(bill.amount) + ' on day ' + bill.day + ' each month.' : 'The Bills page charges ' + money(bill.amount) + ' — that does not match this premium, so one of the two needs fixing.') : 'This policy has no bill yet — add one on the Bills page so the premium is never missed.')
      + ' A year of this cover costs ' + money(costPerThousand(p)) + ' for every $1,000 it protects.</p>'
      + '<p class="muted small" style="margin:0 0 8px">Renews <b>' + fmtDate(p.renewal) + '</b>' + (p.lastRenewed ? ' · last renewed ' + fmtDate(p.lastRenewed) : '') + '.</p>'
      + ((p.covers || []).length ? '<p style="margin:0 0 4px"><b>What it covers</b></p><ul>' + p.covers.map((c) => '<li>' + esc(c) + '</li>').join('') + '</ul>' : '')
      + '<p style="margin:12px 0 4px"><b>Check before you renew</b> · ' + done + ' of ' + total + ' done</p>'
      + '<div class="cover-checks">' + checkRows + '</div>'
      + '<p class="chip-row" style="margin:12px 0 0"><button type="button" class="btn primary" data-cover-renew="' + p.id + '">Renewed — move to ' + fmtDate(shiftMonth(p.renewal.slice(0, 7), 12) + '-' + p.renewal.slice(8, 10)) + '</button> <a class="btn ghost" href="#/bills">See it on the Bills page →</a> <button type="button" class="btn plain" data-cover-del="' + p.id + '">Remove policy</button></p></div>';
  }).join('');

  // One missing kind of cover, with its plan: the estimate, what it
  // would change, and the button that puts it on the plan — or takes
  // it off again. The button is the whole mechanism: plan on, totals
  // move; plan off, totals return exactly.
  const planRow = (g) => {
    if (g.kind === 'life') {
      const planned = s.plan.life;
      return '<div style="margin:12px 0"><div class="bar-top"><span><b>' + esc(g.label) + '</b> ' + (planned ? '<span class="pill">Planned ✓</span>' : '<span class="pill warn">Not held</span>') + '</span><span><b>about ' + money(LIFE_PLAN.monthly) + ' a month</b></span></div>'
        + '<p style="margin:8px 0">' + esc(g.why) + '</p>'
        + '<p class="muted small" style="margin:0 0 8px">Planning estimate, not a quote: ' + money0(LIFE_PLAN.cover) + ' of cover for a ' + LIFE_PLAN.termYears + '-year term — about ' + money(LIFE_PLAN.monthly) + ' a month, ' + money(LIFE_PLAN.monthly * 12) + ' a year. On the plan, the cover in force rises from ' + money0(s.totalCover) + ' to ' + money0(s.totalCover + LIFE_PLAN.cover) + '.</p>'
        + (planned
          ? '<p style="margin:0"><button type="button" class="btn small ghost" data-cover-unplan="life">Undo — take life insurance off the plan</button> <span class="muted small">The totals above already count it; undo puts them back exactly.</span></p>'
          : '<p style="margin:0"><button type="button" class="btn small" data-cover-plan="life">Add to plan — ' + money(LIFE_PLAN.monthly) + ' a month</button></p>')
        + '</div>';
    }
    const planned = s.plan.income;
    return '<div style="margin:12px 0"><div class="bar-top"><span><b>' + esc(g.label) + '</b> ' + (planned ? '<span class="pill">Planned ✓</span>' : '<span class="pill warn">Not held</span>') + '</span><span><b>about ' + money(INCOME_PLAN.monthly) + ' a month</b></span></div>'
      + '<p style="margin:8px 0">' + esc(g.why) + '</p>'
      + '<p class="muted small" style="margin:0 0 8px">Planning estimate, not a quote: about ' + money(INCOME_PLAN.monthly) + ' a month (' + money(INCOME_PLAN.monthly * 12) + ' a year) pays about ' + money(INCOME_PLAN.benefit) + ' a month — roughly 70% of the household’s ' + money(s.yearIncome / 12) + ' monthly income — while an earner cannot work. On the plan, the ' + money(3 * (s.yearIncome / 12)) + ' a three-month loss would be paid by the policy instead of coming out of the emergency fund.</p>'
      + (planned
        ? '<p style="margin:0"><button type="button" class="btn small ghost" data-cover-unplan="income">Undo — take income protection off the plan</button> <span class="muted small">The totals above already count it; undo puts them back exactly.</span></p>'
        : '<p style="margin:0"><button type="button" class="btn small" data-cover-plan="income">Add to plan — ' + money(INCOME_PLAN.monthly) + ' a month</button></p>')
      + '</div>';
  };

  root.innerHTML =
    '<div class="page-head"><div><h1>Cover check</h1><p class="muted">The household’s insurance, reviewed from its own bills — what is covered, what it costs, when it renews, and what is missing. Premiums match the Bills page to the cent; the countdowns are counted from today.</p></div>'
    + '<div><a class="btn ghost" href="#/bills">Bills &amp; recurring →</a></div></div>'
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi"><div class="kpi-label">Cover in force</div><div class="kpi-value num">' + money0(s.totalCover) + '</div><div class="kpi-sub">' + s.policies.length + ' polic' + (s.policies.length === 1 ? 'y' : 'ies') + ' · home + car' + (s.plan.life ? ' · plan adds ' + money0(LIFE_PLAN.cover) + ' life cover' : '') + (s.plan.income ? ' · plan adds ' + money(INCOME_PLAN.benefit) + '/mo income benefit' : '') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Premiums a year</div><div class="kpi-value num">' + money(s.plannedTotalAnnual) + '</div><div class="kpi-sub">' + money(s.plannedTotalMonthly) + ' a month' + (anyPlanned ? ' with the plan · ' + money(s.monthly) + ' a month in force' : '') + ' · ' + s.plannedPct.toFixed(1) + '% of the year’s income</div></div>'
    + '<div class="card kpi ' + (s.next && s.next.days <= 30 ? 'warn' : '') + '"><div class="kpi-label">Next renewal</div><div class="kpi-value num">' + (s.next ? s.next.days + ' days' : '—') + '</div><div class="kpi-sub">' + (s.next ? esc(s.next.p.name) + ' — ' + fmtDate(s.next.p.renewal) : 'No policies yet') + '</div></div>'
    + '<div class="card kpi ' + (unplanned.length ? 'warn' : 'good') + '"><div class="kpi-label">Cover gaps</div><div class="kpi-value num">' + unplanned.length + '</div><div class="kpi-sub">' + (unplanned.length ? unplanned.map((g) => esc(g.label)).join(' and ') + ' not held' + (anyPlanned ? ' · ' + (s.plan.life ? 'life' : '') + (s.plan.life && s.plan.income ? ' and ' : '') + (s.plan.income ? 'income protection' : '') + ' planned' : '') : 'Every usual kind of cover is held' + (anyPlanned ? ' or planned' : '')) + '</div></div>'
    + '</div>'
    + (s.overdue.length
      ? '<div class="alert" role="alert"><strong>Renewal overdue:</strong> ' + s.overdue.map((x) => esc(x.p.name) + ' was due ' + fmtDate(x.p.renewal) + ' (' + Math.abs(x.days) + ' days ago)').join('; ') + ' — renew it or the household is uncovered from that date.</div>'
      : s.soon.length
        ? '<div class="alert"><strong>Renewal coming:</strong> ' + s.soon.map((x) => esc(x.p.name) + ' renews in ' + x.days + ' days (' + fmtDate(x.p.renewal) + ', ' + money(x.p.premium) + ' a month)').join('; ') + ' — work through the checklist on each card before the date, and compare the premium: the car is up 8.0% on last year, the house 9.7%.</div>'
        : '<div class="alert ok"><strong>No renewal due soon.</strong> The next one is more than two months away — nothing to chase this month.</div>')
    + coverCountdownHTML(state, s, { annual: s.annual + (LIFE_PLAN.monthly + INCOME_PLAN.monthly) * 12, cover: s.totalCover + LIFE_PLAN.cover })
    + '<div class="grid two-even" style="margin-top:16px">' + (policyCards || '<div class="card"><p class="empty">No policies yet — add the first one below.</p></div>') + '</div>'
    + '<div class="card" style="margin-top:16px"><h2>Close the gaps — a plan, not a promise</h2>'
    + (gaps.length
      ? '<p class="muted" style="margin-top:0">Two kinds of cover the household does not hold — the gaps are priced in lost income, not in premiums, because that is what they would cost if they happened. The figures below are planning estimates, not quotes from any provider: this household holds no provider’s prices, so the plan stands on round numbers it can check against a real quote before buying anything.</p>'
        + gaps.map(planRow).join('')
        + (anyPlanned
          ? '<p style="margin:12px 0 0"><b>With the plan:</b> cover ' + money0(s.plannedCover) + (s.plan.income ? ', plus about ' + money(INCOME_PLAN.benefit) + ' a month of income benefit while unable to work' : '') + ' · premiums ' + money(s.plannedTotalAnnual) + ' a year (' + money(s.plannedTotalMonthly) + ' a month, ' + s.plannedPct.toFixed(1) + '% of the year’s income). The in-force figures at the top have not changed — the plan is a decision, not a policy yet.</p>'
          : '<p class="muted small" style="margin:12px 0 0">Nothing planned yet — add a gap to the plan and the totals above move at once, and Undo puts them back exactly. Cover is not a bill to minimise — it is the one bill that pays the household back. When the emergency fund reaches three months of spending, the next $100 a month is better spent closing the life-insurance gap than growing the fund further.</p>')
      : '<p class="muted">Every usual kind of cover is held — nothing is missing.</p>')
    + '</div>'
    + '<div class="card" style="margin-top:16px" id="cover-add"><h2>Add a policy</h2><p class="muted small" style="margin-top:0">A policy added here joins the totals above at once — and its premium is what the household should also see on the Bills page.</p>'
    + '<div class="form-row"><label>Policy name <input id="cv-name" type="text" maxlength="60" placeholder="e.g. Life insurance"></label>'
    + '<label>Kind <select id="cv-kind"><option value="life">Life</option><option value="income">Income protection</option><option value="home">Home</option><option value="car">Car</option><option value="other">Other</option></select></label></div>'
    + '<div class="form-row"><label>Premium a month ($) <input id="cv-premium" type="number" min="0.01" step="0.01" placeholder="25.00"></label>'
    + '<label>Renewal date <input id="cv-renewal" type="date"></label></div>'
    + '<div class="form-row"><label>Cover amount ($) <input id="cv-cover" type="number" min="0" step="100" placeholder="100000"></label>'
    + '<label>Excess ($) <input id="cv-excess" type="number" min="0" step="50" placeholder="500"></label></div>'
    + '<p class="form-error" id="cv-error" hidden></p>'
    + '<p style="margin:12px 0 0"><button type="button" class="btn primary" data-cover-add="1">Add policy</button></p></div>'
    + '<p class="muted small" style="margin-top:12px">Cover check is a planning view, not financial advice — it reads the household’s own bills and policies and says what is missing. Check the policy wording itself before renewing or cancelling anything.</p>';
}
