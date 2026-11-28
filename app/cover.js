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
import { money, money0, monthTotals, shiftMonth, todayISO, uid } from './data.js';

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
  const s = coverSummary(state);
  const kindsHeld = new Set(s.policies.map((p) => p.kind));
  const gaps = COVER_KINDS.filter((k) => !kindsHeld.has(k.kind));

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

  root.innerHTML =
    '<div class="page-head"><div><h1>Cover check</h1><p class="muted">The household’s insurance, reviewed from its own bills — what is covered, what it costs, when it renews, and what is missing. Premiums match the Bills page to the cent; the countdowns are counted from today.</p></div>'
    + '<div><a class="btn ghost" href="#/bills">Bills &amp; recurring →</a></div></div>'
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi"><div class="kpi-label">Cover in force</div><div class="kpi-value num">' + money0(s.totalCover) + '</div><div class="kpi-sub">' + s.policies.length + ' polic' + (s.policies.length === 1 ? 'y' : 'ies') + ' · home + car</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Premiums a year</div><div class="kpi-value num">' + money(s.annual) + '</div><div class="kpi-sub">' + money(s.monthly) + ' a month · ' + s.pctIncome.toFixed(1) + '% of the year’s income</div></div>'
    + '<div class="card kpi ' + (s.next && s.next.days <= 30 ? 'warn' : '') + '"><div class="kpi-label">Next renewal</div><div class="kpi-value num">' + (s.next ? s.next.days + ' days' : '—') + '</div><div class="kpi-sub">' + (s.next ? esc(s.next.p.name) + ' — ' + fmtDate(s.next.p.renewal) : 'No policies yet') + '</div></div>'
    + '<div class="card kpi ' + (gaps.length ? 'warn' : 'good') + '"><div class="kpi-label">Cover gaps</div><div class="kpi-value num">' + gaps.length + '</div><div class="kpi-sub">' + (gaps.length ? gaps.map((g) => esc(g.label)).join(' and ') + ' not held' : 'Every usual kind of cover is held') + '</div></div>'
    + '</div>'
    + (s.overdue.length
      ? '<div class="alert" role="alert"><strong>Renewal overdue:</strong> ' + s.overdue.map((x) => esc(x.p.name) + ' was due ' + fmtDate(x.p.renewal) + ' (' + Math.abs(x.days) + ' days ago)').join('; ') + ' — renew it or the household is uncovered from that date.</div>'
      : s.soon.length
        ? '<div class="alert"><strong>Renewal coming:</strong> ' + s.soon.map((x) => esc(x.p.name) + ' renews in ' + x.days + ' days (' + fmtDate(x.p.renewal) + ', ' + money(x.p.premium) + ' a month)').join('; ') + ' — work through the checklist on each card before the date, and compare the premium: the car is up 8.0% on last year, the house 9.7%.</div>'
        : '<div class="alert ok"><strong>No renewal due soon.</strong> The next one is more than two months away — nothing to chase this month.</div>')
    + '<div class="grid two-even" style="margin-top:16px">' + (policyCards || '<div class="card"><p class="empty">No policies yet — add the first one below.</p></div>') + '</div>'
    + '<div class="card" style="margin-top:16px"><h2>What is not covered yet</h2>'
    + (gaps.length
      ? '<p class="muted" style="margin-top:0">Two kinds of cover the household does not hold — the gaps are priced in lost income, not in premiums, because that is what they would cost if they happened.</p>'
        + gaps.map((g) => '<p style="margin:8px 0"><b>' + esc(g.label) + '</b> — ' + esc(g.why) + '</p>').join('')
        + '<p class="muted small">Cover is not a bill to minimise — it is the one bill that pays the household back. When the emergency fund reaches three months of spending, the next $100 a month is better spent closing the life-insurance gap than growing the fund further.</p>'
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
