// Hearth & Home Budget — one house rule, in detail (v51): the
// Rules page already says which rules November kept and which it
// broke, and what the broken ones cost together — but a rule that
// is only a row on a board never gets fixed. This is the detail
// behind one row: the rule in its own words, its kept-or-broken
// verdict with the exact evidence, what breaking it costs where
// the household's own records price it, and the page that fixes
// it. Two costs are priced, and they are the two the v38 audit
// prices: the takeaway rule costs the dining spend over the $40
// line ($19.05 in November — Family dinner out $46.80 and Lunch
// with friends $52.25), and the idle-subscriptions rule costs a
// month of the subscriptions sitting untouched ($19.98 — Duolingo
// Plus $12.99 and National Geographic $6.99). Together $39.03 a
// month, which is the board's own total, because both read the
// same verdicts. Any other rule's break has no cost recorded —
// the detail says so plainly instead of inventing one. The fix
// is honest about what it can and cannot do: cancelling the idle
// subscriptions flips that rule to kept the next time the page
// renders, because the verdict counts the live subscriptions
// list — but November's dinners are already in the transactions,
// so the takeaway rule can only be kept in December, and the
// detail says that instead of pretending a button fixes the past.
// Lazy-loaded through the Rules page, so it never touches the
// first load.
import { houseRulesScore, rulesRefDate } from './rules.js';
import { money, monthLabel } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The rule the detail view is showing, '' for the whole board.
// Module state, like the other pickers — it survives a re-render.
let selectedRuleId = '';
export function setSelectedRule(id) { selectedRuleId = id || ''; }
export function getSelectedRule() { return selectedRuleId; }

function daysBetween(fromISO, toISO) {
  return Math.floor((new Date(toISO + 'T00:00:00') - new Date(fromISO + 'T00:00:00')) / 86400000);
}

// Where a kept rule is watched: the page that reads the same
// records the verdict reads, so the link never goes stale.
const WATCH = {
  payday: { href: '#/autosave', label: 'Watch it on the auto-save page' },
  cap: { href: '#/budgets', label: 'Watch it on the Budgets page' },
  nospend: { href: '#/savings', label: 'Watch it on the Savings page' },
  takeaway: { href: '#/transactions', label: 'Watch it on the Transactions page' },
  saverate: { href: '#/annual', label: 'Watch it on the Annual page' },
  subunused: { href: '#/subscriptions', label: 'Watch it on the Subscriptions page' },
};

// Everything the detail card shows for one rule. `cost` is a
// number only for the two kinds the audit prices — takeaway
// excess over the line, and a month of the idle subscriptions.
// Every other kind reports null, and the card says "no cost
// recorded" for it, because no record prices it.
export function ruleDetailData(state, ruleId) {
  const key = state.currentMonth;
  const rules = houseRulesScore(state);
  const found = rules.verdicts.find((x) => x.rule.id === ruleId);
  if (!found) return null;
  const { rule, v } = found;
  const ref = rulesRefDate(state);
  let cost = null, costNote = '';
  let overTxns = [];
  let staleSubs = [];
  if (rule.kind === 'takeaway') {
    overTxns = (state.transactions || []).filter((t) => t.date.slice(0, 7) === key && t.kind === 'expense' && t.category === 'dining' && Number(t.amount) > (Number(rule.limit) || 0)).sort((a, b) => b.amount - a.amount);
    cost = r2(overTxns.reduce((a, t) => a + (Number(t.amount) - (Number(rule.limit) || 0)), 0));
    costNote = 'the dining spend over the ' + money(rule.limit) + ' line in ' + monthLabel(key);
  } else if (rule.kind === 'subunused') {
    staleSubs = (state.subscriptions || []).filter((s) => s.status === 'active' && s.lastUsed && daysBetween(s.lastUsed, ref) > (Number(rule.limit) || 0)).sort((a, b) => daysBetween(a.lastUsed, ref) - daysBetween(b.lastUsed, ref));
    cost = r2(staleSubs.reduce((a, s) => a + (Number(s.monthly) || 0), 0));
    costNote = 'a month of the subscriptions sitting untouched for over ' + rule.limit + ' days';
  }
  // Whether fixing it flips the verdict live, and what the fix is.
  // Only the subscriptions rule flips at once: cancelling an idle
  // subscription changes the list the verdict counts. A no-spend
  // rule can flip while its month is still running, by marking a
  // day. Everything else reads a month that is already recorded,
  // so the fix lands next month — the card says so plainly.
  let flip = 'next-month';
  let flipNote = '';
  if (!v.pass && rule.kind === 'subunused') {
    flip = 'live';
    flipNote = 'Cancel the idle subscription' + (staleSubs.length === 1 ? '' : 's') + ' in the audit and this rule flips to kept the next time the page renders — the verdict counts the live subscriptions list, so the fix shows up at once, and the ' + money(cost === null ? 0 : cost) + ' a month stops with them.';
  } else if (!v.pass && rule.kind === 'nospend') {
    flip = 'live';
    flipNote = 'Mark a no-spend day on the Savings page and the count moves at once — while ' + monthLabel(key) + ' is still running. Once the month ends, the verdict is fixed and the rule can only be kept next month.';
  } else if (!v.pass && rule.kind === 'takeaway') {
    flipNote = 'This one cannot be fixed after the fact — the dinners are already in ' + monthLabel(key) + '’s transactions, so nothing you click now un-spends them. The rule can only be kept in December: talk about it at the next money meeting, and keep the next dinner under ' + money(rule.limit) + '. The dining envelope and the pace alerts on the Budgets page show the dining spend before it breaks the line.';
  } else if (!v.pass && rule.kind === 'cap') {
    flipNote = monthLabel(key) + '’s spending is already recorded — trimming the budget now only changes next month. Set the new limit on the Next month page and the verdict moves with December.';
  } else if (!v.pass && rule.kind === 'payday') {
    flipNote = 'Payday already passed, and the auto-save ledger for ' + monthLabel(key) + ' is written. The fix is next month’s payday run — check the auto-save rules before it.';
  } else if (!v.pass && rule.kind === 'saverate') {
    flipNote = monthLabel(key) + ' saved what it saved — the rate is the month’s income and spending divided, and both are already in. The rate moves with December’s income and spending, not with a button.';
  } else {
    flipNote = 'Kept in ' + monthLabel(key) + ' — nothing to fix. The link below is where the rule is watched, so a break shows up the month it happens.';
  }
  const watch = WATCH[rule.kind] || { href: '#/rules', label: 'Back to the rules' };
  return {
    rule, verdict: v, ref, cost, costNote, overTxns, staleSubs,
    flip, flipNote, watch, board: rules,
    position: rules.verdicts.findIndex((x) => x.rule.id === ruleId) + 1,
  };
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return n + 'th';
}

export function ruleDetailHTML(state) {
  if (!selectedRuleId) return '';
  const d = ruleDetailData(state, selectedRuleId);
  if (!d) return '';
  const key = state.currentMonth;
  const { rule, verdict: v } = d;
  const badge = v.pass ? '<span class="pill">✓ Kept</span>' : '<span class="pill over">✗ Broken</span>';
  const costLine = !v.pass && d.cost !== null
    ? '<p><b>What breaking it costs: ' + money(d.cost) + ' a month</b> — ' + esc(d.costNote) + '.'
    : !v.pass
      ? '<p><b>What breaking it costs: no cost recorded.</b> The audit prices only the takeaway excess and the idle subscriptions, and this rule is neither — so no figure is invented for it. What it costs is the habit, not a number in the records.'
      : d.cost !== null
        ? '<p><b>What breaking it would cost: ' + money(d.cost) + ' a month</b> — ' + esc(d.costNote) + '. Kept this month, so nothing is due — but that is the figure if it breaks.'
        : '<p><b>What breaking it would cost: no cost recorded.</b> The audit prices only the takeaway excess and the idle subscriptions, and this rule is neither — so no figure is invented for it.';
  const overList = d.overTxns.length
    ? '<p class="muted small" style="margin-bottom:0">The spends that broke it: ' + d.overTxns.map((t) => '“' + esc(t.description) + '” ' + money(t.amount) + ' on ' + esc(t.date) + ' (' + money(r2(Number(t.amount) - (Number(rule.limit) || 0))) + ' over the line)').join(', ') + '.</p>'
    : '';
  const staleList = d.staleSubs.length
    ? '<p class="muted small" style="margin-bottom:0">Sitting idle: ' + d.staleSubs.map((s) => esc(s.name) + ' — ' + money(s.monthly) + ' a month, untouched ' + daysBetween(s.lastUsed, d.ref) + ' days (last opened ' + esc(s.lastUsed) + ')').join(', ') + '.</p>'
    : '';
  const fixLine = !v.pass
    ? '<p>What to do: <a href="' + v.fixHref + '">' + esc(v.fix) + '</a>' + (rule.kind === 'takeaway' ? ' · <a href="#/budgets">pace alerts on the Budgets page</a> · <a href="#/envelopes">the Dining out envelope</a>' : '') + (rule.kind === 'subunused' ? ' · <a href="#/subscriptions">the subscriptions audit</a>' : '') + '</p>'
    : '<p>Kept — no fix needed. <a href="' + d.watch.href + '">' + esc(d.watch.label) + '</a></p>';
  return '<div class="card" id="rule-detail-card" style="margin-bottom:16px"><div class="rule-top"><h2 style="margin:0">Rule in detail — “' + esc(rule.text) + '”</h2>' + badge + '</div>'
    + '<p class="muted small" style="margin-top:4px">' + ordinal(d.position) + ' of ' + d.board.total + ' house rules · checked ' + esc(d.ref) + ' · ' + monthLabel(key) + ': ' + d.board.kept + ' of ' + d.board.total + ' kept, ' + d.board.broken + ' broken, costing ' + money(d.board.cost) + ' a month' + (v.pass ? ' — this rule is one of the kept ones.' : ' — this rule is one of the broken ones.') + '</p>'
    + '<p>' + esc(v.detail) + '</p>'
    + costLine
    + overList
    + staleList
    + fixLine
    + '<p class="muted">' + esc(d.flipNote) + '</p>'
    + '<div class="goal-actions"><button type="button" class="btn small ghost" data-rule-detail="">← All ' + d.board.total + ' rules</button></div></div>';
}
