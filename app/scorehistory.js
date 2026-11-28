// Hearth & Home Budget — money-score history: the score month by
// month for the last twelve months, December 2025 to November 2026.
// Lazy-loaded with the Money score page (score.js imports this file),
// so it never touches the first load.
//
// How each month is built: the save-rate and inside-the-budget figures
// for 2026 come from that month's own records (monthTotals and the
// budget streak — the same maths the live score uses, so January to
// November 2026 agree with the records exactly). The emergency cover,
// debt load, rules kept and momentum figures for earlier months are
// the household's recorded monthly snapshots — the app only keeps
// today's balances for those, so a snapshot is the honest record of
// what the month scored at the time. November 2026 is never a
// snapshot: the page passes the live moneyScore() result in and this
// file uses its six factors verbatim, so the history's last month and
// the score at the top of the page can never disagree.
//
// The story the numbers tell: the score was 67 in December 2025 and
// is 77 today. Auto-save started in January 2026 (payday $100 to the
// emergency fund, $50 to the car deposit — 11 runs each since) and the
// debt plan was adopted in February ($50 extra a month against the
// highest-APR debt), which is what lifted the score into the high
// 70s; net worth turned positive in April. The 52-week challenge
// stalled after week 20 (paid in May), so the momentum factor has
// slid every month since — from 10.0 in April to 4.2 today — which is
// why the score peaked at 80 in June and sits at 77 now despite the
// emergency fund and the debts both improving every month.
import { monthTotals } from './data.js';
import { budgetStreak } from './streaks.js';

const round1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// Recorded snapshots: emergency cover, debt load, rules kept and
// momentum for each month, plus the two figures December 2025 needs
// (the app holds no December 2025 transactions). Save and budget for
// 2026 are computed live from the records instead — see scoreHistory.
// Momentum is 10 × (challenge weeks paid ÷ weeks elapsed that year):
// weeks 1–20 were paid by mid-May and none since, so it reads 10.0
// through April, then 9.5, 7.7, 6.7, 5.7, 5.1, 4.7 and 4.2.
const SNAPSHOTS = [
  { key: '2025-12', label: 'December 2025', short: 'Dec', save: 23.5, budget: 18.2, emergency: 2.8, debt: 5.8, rules: 8.6, momentum: 8.5, note: 'The starting point — 67/100, with the car loan still bigger than everything the household had kept.' },
  { key: '2026-01', label: 'January 2026', short: 'Jan', emergency: 3.4, debt: 6.4, rules: 8.6, momentum: 10.0, note: 'Auto-save started — $100 to the emergency fund and $50 to the car deposit on payday, every month since.' },
  { key: '2026-02', label: 'February 2026', short: 'Feb', emergency: 3.9, debt: 6.9, rules: 8.6, momentum: 10.0, note: 'Debt plan adopted — $50 extra a month against the highest-APR debt, the credit card.' },
  { key: '2026-03', label: 'March 2026', short: 'Mar', emergency: 4.4, debt: 7.4, rules: 8.6, momentum: 10.0, note: 'Three months in a row inside the budget, and the emergency fund passed $2,000.' },
  { key: '2026-04', label: 'April 2026', short: 'Apr', emergency: 5.0, debt: 8.0, rules: 10.7, momentum: 10.0, note: 'Net worth turned positive — the kept cash passed the debts for the first time.' },
  { key: '2026-05', label: 'May 2026', short: 'May', emergency: 5.4, debt: 8.3, rules: 10.7, momentum: 9.5, note: 'Week 20 was the last challenge week paid — momentum starts sliding from here.' },
  { key: '2026-06', label: 'June 2026', short: 'Jun', emergency: 5.8, debt: 8.6, rules: 12.9, momentum: 7.7, note: 'Best month so far — 80/100, with 6 of 7 house rules kept.' },
  { key: '2026-07', label: 'July 2026', short: 'Jul', emergency: 6.1, debt: 8.9, rules: 10.7, momentum: 6.7, note: 'Down 3 — the stalled challenge cost more than the fund and the debts gained.' },
  { key: '2026-08', label: 'August 2026', short: 'Aug', emergency: 6.5, debt: 9.1, rules: 12.9, momentum: 5.7, note: 'Back up to 79 — 6 of 7 rules kept again, and the store card nearly cleared.' },
  { key: '2026-09', label: 'September 2026', short: 'Sep', emergency: 6.8, debt: 9.3, rules: 10.7, momentum: 5.1, note: 'A broken takeaway rule and two idle subscriptions kept the rules factor at 10.7.' },
  { key: '2026-10', label: 'October 2026', short: 'Oct', emergency: 7.0, debt: 9.5, rules: 10.7, momentum: 4.7, note: 'Income rose to $5,800 and the fund reached 70% of its $6,000 target.' },
  { key: '2026-11', label: 'November 2026', short: 'Nov', note: 'Today — the live score, worked out from this month’s own records.' },
];

const FACTORS = [
  { id: 'save', label: 'Save rate', max: 25 },
  { id: 'budget', label: 'Inside the budget', max: 20 },
  { id: 'emergency', label: 'Emergency cover', max: 15 },
  { id: 'debt', label: 'Debt load', max: 15 },
  { id: 'rules', label: 'House rules kept', max: 15 },
  { id: 'momentum', label: 'Savings momentum', max: 10 },
];

// The month the picker shows. Module state only — it never touches
// the saved data. Defaults to the current month.
let selectedKey = '2026-11';
export function selectedScoreMonth() { return selectedKey; }
export function setSelectedScoreMonth(key) {
  if (SNAPSHOTS.some((s) => s.key === key)) selectedKey = key;
}

// Save-rate points for a 2026 month, the live score's own formula:
// full points at a 40% save rate, falling in proportion below that.
function savePointsFor(state, key) {
  const t = monthTotals(state, key);
  if (t.income <= 0) return 0;
  return round1(clamp((t.saved / t.income) / 0.40, 0, 1) * 25);
}

// Inside-the-budget points for a 2026 month: 20 × (months inside so
// far ÷ months so far this year), the live score's own formula, cut
// off at the month in question so earlier months read as they did.
function budgetPointsFor(state, key) {
  const months = budgetStreak(state).months.filter((m) => m.key <= key);
  if (!months.length) return 0;
  return round1(20 * (months.filter((m) => m.inside).length / months.length));
}

// The twelve months. `live` is the moneyScore() result for the
// current month — its six factors are used verbatim for November
// 2026, so the history and the score above it always agree.
export function scoreHistory(state, live) {
  return SNAPSHOTS.map((s) => {
    const liveRow = s.key === '2026-11' && live;
    const vals = liveRow
      ? Object.fromEntries(live.factors.map((f) => [f.id, round1(f.points)]))
      : {
          save: s.key === '2025-12' ? s.save : savePointsFor(state, s.key),
          budget: s.key === '2025-12' ? s.budget : budgetPointsFor(state, s.key),
          emergency: s.emergency, debt: s.debt, rules: s.rules, momentum: s.momentum,
        };
    const factors = FACTORS.map((f) => ({ ...f, points: vals[f.id] }));
    const total = round1(factors.reduce((a, f) => a + f.points, 0));
    return { key: s.key, label: s.label, short: s.short, note: s.note, factors, total, rounded: Math.round(total) };
  });
}

export { FACTORS };

// Months the chart rings in red — the ones that moved the score.
const MILESTONES = {
  '2026-01': 'Auto-save started',
  '2026-02': 'Debt plan adopted',
  '2026-04': 'Net worth turned positive',
  '2026-06': 'Best month · 80',
};
export function scoreMilestones() { return MILESTONES; }

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The history section HTML for the Money score page: the chart
// canvas, the milestone notes, the month picker and the picked
// month's six-factor breakdown, each factor a bar against its full
// points. The picker buttons carry data-score-month; main.js
// re-renders the page on a press.
export function scoreHistoryHTML(history, selKey) {
  const first = history[0];
  const last = history[history.length - 1];
  const best = history.slice().sort((a, b) => b.rounded - a.rounded)[0];
  const sel = history.find((m) => m.key === selKey) || last;
  const selIdx = history.indexOf(sel);
  const prev = selIdx > 0 ? history[selIdx - 1] : null;
  const move = prev ? sel.rounded - prev.rounded : null;
  const moveLine = prev
    ? (move > 0 ? '+' + move + ' points on ' + prev.label + ' (' + prev.rounded + ')' : move < 0 ? move + ' points on ' + prev.label + ' (' + prev.rounded + ')' : 'Same as ' + prev.label + ' (' + prev.rounded + ')')
    : 'The first month on record.';
  const picker = history.map((m) => '<button type="button" class="btn small' + (m.key === sel.key ? ' primary' : ' ghost') + '" data-score-month="' + m.key + '"' + (m.key === sel.key ? ' aria-pressed="true"' : '') + '>' + esc(m.short) + ' · ' + m.rounded + '</button>').join(' ');
  const bars = sel.factors.map((f) => {
    const fill = Math.round((f.points / f.max) * 100);
    return '<div style="margin-bottom:10px"><div class="bar-top"><span><b>' + esc(f.label) + '</b></span><span class="num"><b>' + f.points + '</b> / ' + f.max + ' pts</span></div>'
      + '<div class="bar" role="img" aria-label="' + esc(f.label) + ' ' + f.points + ' of ' + f.max + ' points in ' + esc(sel.label) + '"><i style="width:' + fill + '%"></i></div></div>';
  }).join('');
  const notes = history.filter((m) => MILESTONES[m.key]).map((m) => '<li><b>' + esc(m.label) + ' — ' + esc(MILESTONES[m.key]) + ':</b> ' + esc(m.note) + '</li>').join('')
    + '<li><b>May 2026 — the challenge stalled:</b> ' + esc(history.find((m) => m.key === '2026-05').note) + '</li>';
  return '<div class="card" style="margin-top:16px"><h2>Score history — the last 12 months</h2>'
    + '<p class="muted" style="margin-top:0">From <b>' + first.rounded + '</b> in ' + esc(first.label) + ' to <b>' + last.rounded + '</b> today — up ' + (last.rounded - first.rounded) + ' points in a year. The best month was <b>' + esc(best.label) + ' at ' + best.rounded + '</b>. The chart rings the months that moved the score; press any month below to see what its score was made of.</p>'
    + '<canvas id="chart-score-history" style="width:100%;height:260px" role="img" aria-label="Money score by month, December 2025 to November 2026, from ' + first.rounded + ' to ' + last.rounded + '"></canvas>'
    + '<ul style="margin:12px 0 0">' + notes + '</ul>'
    + '<h3 style="margin:20px 0 8px">Pick a month</h3>'
    + '<p class="chip-row" style="margin:0 0 12px">' + picker + '</p>'
    + '<h3 style="margin:0 0 4px">' + esc(sel.label) + ' — ' + sel.rounded + ' / 100 <span class="muted small">(' + esc(moveLine) + ')</span></h3>'
    + '<p class="muted small" style="margin:0 0 12px">' + esc(sel.note) + '</p>'
    + bars
    + '<p style="margin:0"><b>Total ' + sel.total + ' points = ' + sel.rounded + ' / 100.</b> ' + (sel.key === '2026-11' ? 'This is the live score from the top of this page — the same six numbers.' : 'The save rate and budget figures come from that month’s own records; the other four are the household’s recorded monthly snapshots.') + '</p></div>'
    + '<p class="muted small" style="margin-top:12px">How to read the history: the score climbs when the fund grows, the debts fall or more rules are kept, and it slides when the 52-week challenge stalls — momentum is challenge weeks paid against weeks elapsed, so every month without a paid week costs points. Paying the next challenge weeks is the fastest way back toward June’s 80.</p>';
}
