// Hearth & Home Budget — money score: one number, 0–100, for how the
// household's money is doing, worked out live from its own records
// for the month on screen. Six factors, each with its points, the
// exact figure behind them, and what moves them — plus the single
// change worth the most points next, the "biggest lever", with the
// dollars and the page that makes it happen. Nothing is typed in by
// hand: an edited transaction, a paid bill or a kept rule moves the
// score at once, and the month switcher moves the score with it.
// Lazy-loaded: it only loads when the Money score nav link is opened,
// so it never touches the first load.
import { lastMonths, money, monthLabel, monthTotals } from './data.js';
import { budgetStreak } from './streaks.js';
import { houseRulesScore } from './rules.js';
import { drawScoreLine } from './charts.js';
import { scoreHistory, scoreHistoryHTML, scoreMilestones, selectedScoreMonth } from './scorehistory.js';
import { scoreQuartersHTML, selectedScoreQuarter } from './scorequarters.js';
import { simulatorHTML } from './scoresim.js';
import { challengeSaved, currentWeekOfYear, nextUnpaidWeek, weekAmount } from './savings.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th');

// ---- The six factors, each scored from the household's own records ----

// Save rate: saving 40% of income or more earns the full 25 points;
// below that the points fall in proportion to the rate.
function saveRatePoints(income, saved) {
  if (income <= 0) return 0;
  return clamp((saved / income) / 0.40, 0, 1) * 25;
}

// Emergency cover: the emergency fund against one average month of
// spending (the last three months). Three months of cover earns the
// full 15 points; below that the points fall in proportion.
function coverPoints(emergencySaved, avgExpense) {
  if (avgExpense <= 0) return 15;
  return clamp((emergencySaved / avgExpense) / 3, 0, 1) * 15;
}

// Debt load: all debts together against one month of income. Owing a
// month of income or less earns the full 15 points; the points fall
// to zero at three months of income.
function debtPoints(totalDebt, income) {
  if (income <= 0) return 0;
  const ratio = totalDebt / income;
  if (ratio <= 1) return 15;
  if (ratio >= 3) return 0;
  return 15 * (3 - ratio) / 2;
}

export function moneyScore(state) {
  const key = state.currentMonth;
  const t = monthTotals(state, key);
  const streak = budgetStreak(state);
  const rules = houseRulesScore(state);
  const avgExpense3 = lastMonths(key, 3).reduce((a, k) => a + monthTotals(state, k).expense, 0) / 3;
  const emergency = (state.goals || []).find((g) => g.id === 'goal-emergency');
  const emergencySaved = emergency ? emergency.saved : 0;
  const totalDebt = (state.debts || []).reduce((a, d) => a + (Number(d.balance) || 0), 0);
  const highestApr = (state.debts || []).slice().sort((a, b) => (b.apr || 0) - (a.apr || 0))[0] || null;
  const challenge = challengeSaved(state);
  const week = currentWeekOfYear();
  const weeksElapsed = week.week || 48;

  const saveRate = t.income > 0 ? t.saved / t.income : 0;
  const coverMonths = avgExpense3 > 0 ? emergencySaved / avgExpense3 : 0;
  const debtRatio = t.income > 0 ? totalDebt / t.income : 0;

  const factors = [
    {
      id: 'save', label: 'Save rate', max: 25,
      points: saveRatePoints(t.income, t.saved),
      figure: Math.round(saveRate * 1000) / 10 + '% of income saved',
      detail: 'Saved ' + money(t.saved) + ' of ' + money(t.income) + ' in ' + monthLabel(key) + ' — the full 25 points need a 40% save rate.',
      moves: 'Saving another $100 a month is worth up to +' + round1(saveRatePoints(t.income, t.saved + 100) - saveRatePoints(t.income, t.saved)) + ' points.',
      href: '#/whatif', cta: 'Try it in the What-if planner',
    },
    {
      id: 'budget', label: 'Inside the budget', max: 20,
      points: streak.count ? 20 * (streak.insideCount / streak.count) : 0,
      figure: streak.insideCount + ' of ' + streak.count + ' months inside',
      detail: 'Spent ' + money(t.expense) + ' against a ' + money(streak.totalBudget) + ' monthly budget in ' + monthLabel(key) + ' — ' + money(round2(streak.totalBudget - t.expense)) + ' of headroom — and ' + streak.insideCount + ' of the ' + streak.count + ' months of 2026 so far stayed inside.',
      moves: 'One more month inside the budget keeps the run at ' + streak.current + ' months.',
      href: '#/budgets', cta: 'Check the budgets',
    },
    {
      id: 'emergency', label: 'Emergency cover', max: 15,
      points: coverPoints(emergencySaved, avgExpense3),
      figure: round1(coverMonths) + ' months of spending covered',
      detail: 'The emergency fund holds ' + money(emergencySaved) + ' against an average month of ' + money(round2(avgExpense3)) + ' spending — three months of cover earns the full 15 points.',
      moves: 'Another $500 in the fund is worth +' + round1(coverPoints(emergencySaved + 500, avgExpense3) - coverPoints(emergencySaved, avgExpense3)) + ' points.',
      href: '#/goals', cta: 'Open the savings goals',
    },
    {
      id: 'debt', label: 'Debt load', max: 15,
      points: debtPoints(totalDebt, t.income),
      figure: money(totalDebt) + ' owed · ' + round1(debtRatio * 100) / 100 + '× one month’s income',
      detail: 'Three debts total ' + money(totalDebt) + ' — the heaviest is ' + (highestApr ? '“' + highestApr.name + '” at ' + highestApr.apr + '% APR, ' + money(highestApr.balance) + ' owed' : 'none') + '. Owing a month of income or less earns the full 15 points.',
      moves: '$500 off the highest-APR debt is worth +' + round1(debtPoints(totalDebt - 500, t.income) - debtPoints(totalDebt, t.income)) + ' points.',
      href: '#/debtfree', cta: 'Open the debt-free calendar',
    },
    {
      id: 'rules', label: 'House rules kept', max: 15,
      points: rules.total ? 15 * (rules.kept / rules.total) : 0,
      figure: rules.kept + ' of ' + rules.total + ' rules kept',
      detail: 'Five rules kept in ' + monthLabel(key) + ' and ' + rules.broken + ' broken — the breaks cost ' + money(rules.cost) + ' this month. Every rule is checked live on the House rules page.',
      moves: 'Fixing one broken rule is worth +' + (rules.total ? round1(15 / rules.total) : 0) + ' points.',
      href: '#/rules', cta: 'See the broken rules',
    },
    {
      id: 'momentum', label: 'Savings momentum', max: 10,
      points: weeksElapsed ? 10 * (challenge.weeksDone / weeksElapsed) : 0,
      figure: challenge.weeksDone + ' of ' + weeksElapsed + ' challenge weeks paid',
      detail: 'The 52-week challenge has ' + money(challenge.saved) + ' saved of its ' + money(challenge.target) + ' target — ' + challenge.weeksDone + ' weeks paid, and week ' + weeksElapsed + ' is the week we are in.',
      moves: 'Paying the next 4 weeks is worth +' + round1((weeksElapsed ? 10 * (Math.min(challenge.weeksDone + 4, weeksElapsed) / weeksElapsed) : 0) - (weeksElapsed ? 10 * (challenge.weeksDone / weeksElapsed) : 0)) + ' points.',
      href: '#/savings', cta: 'Open the savings challenges',
    },
  ];

  const total = factors.reduce((a, f) => a + f.points, 0);
  const grade = total >= 85 ? { word: 'Excellent', line: 'The household’s money is in strong shape — the job now is holding the run.' }
    : total >= 70 ? { word: 'Getting there', line: 'Solid habits with clear gaps — the lever below is the fastest way up.' }
    : total >= 50 ? { word: 'Wobbly', line: 'The basics are there but the gaps are costing real points — start with the lever below.' }
    : { word: 'Needs a plan', line: 'The score is low because a few big things are undone — the lever below is the place to start.' };
  return { key, total, rounded: Math.round(total), grade, factors, streak, rules, challenge, weeksElapsed, t, avgExpense3, emergencySaved, totalDebt, highestApr, coverMonths };
}

// ---- The biggest lever: one concrete step per factor, priced in points ----

function leverCandidates(state, score) {
  const { t, rules, challenge, weeksElapsed, emergencySaved, avgExpense3, totalDebt } = score;
  const out = [];
  const broken = (rules.verdicts || []).filter((v) => !v.v.pass);
  if (broken.length) {
    // Of the broken rules, the one whose break costs the most a month
    // is the lever — its fix is named, priced and linked.
    const priced = broken.map((v) => {
      const cost = v.rule.kind === 'subunused' ? (rules.idleCost || 0)
        : v.rule.kind === 'takeaway' ? (rules.takeawayExcess || 0) : 0;
      return { v, cost };
    }).sort((a, b) => b.cost - a.cost)[0];
    out.push({
      id: 'rules', gain: rules.total ? 15 / rules.total : 0,
      title: 'Fix the broken rule: “' + priced.v.rule.text + '”',
      detail: priced.v.v.detail + (priced.cost > 0 ? ' That is ' + money(priced.cost) + ' a month the household keeps paying for nothing.' : ''),
      action: priced.v.v.fix || 'Sort it out',
      href: priced.v.v.fixHref || '#/rules',
    });
  }
  const nextWeeks = [];
  let w = nextUnpaidWeek(state);
  for (let i = 0; i < 4 && w; i++) { nextWeeks.push(w); w = nextUnpaidWeek({ challenges: { fiftyTwo: { mode: challenge.mode, paid: (state.challenges.fiftyTwo.paid || []).concat(nextWeeks) } } }); }
  const momentumGain = weeksElapsed ? 10 * (Math.min(challenge.weeksDone + nextWeeks.length, weeksElapsed) / weeksElapsed) - 10 * (challenge.weeksDone / weeksElapsed) : 0;
  if (nextWeeks.length) {
    const cost = nextWeeks.reduce((a, wk) => a + weekAmount(challenge.mode, wk), 0);
    out.push({
      id: 'momentum', gain: momentumGain,
      title: 'Pay the next ' + nextWeeks.length + ' weeks of the 52-week challenge (weeks ' + nextWeeks.join(', ') + ')',
      detail: 'That puts in ' + money(cost) + ' and takes the challenge to ' + (challenge.weeksDone + nextWeeks.length) + ' weeks paid of ' + weeksElapsed + ' so far.',
      action: 'Pay weeks ' + nextWeeks.join(', ') + ' now — ' + money(cost),
      href: '', payWeeks: nextWeeks.length,
    });
  }
  out.push({
    id: 'emergency', gain: coverPoints(emergencySaved + 500, avgExpense3) - coverPoints(emergencySaved, avgExpense3),
    title: 'Move another $500 into the emergency fund',
    detail: 'Cover rises from ' + round1(score.coverMonths) + ' months of spending to ' + round1((emergencySaved + 500) / avgExpense3) + ' months — three months is the full 15 points.',
    action: 'Open the savings goals', href: '#/goals',
  });
  out.push({
    id: 'debt', gain: debtPoints(totalDebt - 500, t.income) - debtPoints(totalDebt, t.income),
    title: 'Put $500 extra against the highest-APR debt',
    detail: (score.highestApr ? '“' + score.highestApr.name + '” at ' + score.highestApr.apr + '% APR, ' + money(score.highestApr.balance) + ' owed — ' : '') + 'the total owed falls to ' + money(totalDebt - 500) + '.',
    action: 'Open the debt-free calendar', href: '#/debtfree',
  });
  out.push({
    id: 'save', gain: saveRatePoints(t.income, t.saved + 100) - saveRatePoints(t.income, t.saved),
    title: 'Save another $100 next month',
    detail: t.income > 0 ? 'The save rate rises from ' + Math.round((t.saved / t.income) * 1000) / 10 + '% to ' + Math.round(((t.saved + 100) / t.income) * 1000) / 10 + '% of income.' : 'No income recorded, so the save rate has nothing to divide by.',
    action: 'Try it in the What-if planner', href: '#/whatif',
  });
  return out.filter((c) => c.gain > 0.05).sort((a, b) => b.gain - a.gain);
}

// What the next four challenge weeks cost, so the button can say so
// before it is pressed. Zero when the challenge is caught up.
export function nextFourWeeks(state) {
  const ch = challengeSaved(state);
  const weeks = [];
  let w = nextUnpaidWeek(state);
  const paid = (state.challenges && state.challenges.fiftyTwo && state.challenges.fiftyTwo.paid) || [];
  for (let i = 0; i < 4 && w; i++) {
    weeks.push(w);
    const probe = { challenges: { fiftyTwo: { mode: ch.mode, paid: paid.concat(weeks) } } };
    w = nextUnpaidWeek(probe);
  }
  const cost = weeks.reduce((a, wk) => a + weekAmount(ch.mode, wk), 0);
  return { weeks, cost };
}

export function renderScore(state, root) {
  const score = moneyScore(state);
  const lever = leverCandidates(state, score)[0] || null;
  const next4 = nextFourWeeks(state);
  const history = scoreHistory(state, score);
  const historyHTML = scoreHistoryHTML(history, selectedScoreMonth());
  const quartersHTML = scoreQuartersHTML(history, selectedScoreQuarter());
  const pct = Math.round(score.total);
  // The two factors furthest from their full points, named in the
  // hero line so the summary always matches the numbers below.
  const gaps = score.factors.map((f) => ({ label: f.label.toLowerCase(), lost: round1(f.max - f.points) }))
    .filter((g) => g.lost > 0).sort((a, b) => b.lost - a.lost).slice(0, 2);
  const monthRows = score.streak.months.map((mo) => {
    const mt = monthTotals(state, mo.key);
    const rate = mt.income > 0 ? Math.round((mt.saved / mt.income) * 1000) / 10 : 0;
    return '<tr><td>' + esc(mo.label) + '</td><td class="amount">' + rate + '%</td><td class="amount">' + money(mo.spent) + '</td><td class="amount">' + (mo.inside ? '<span class="pos">Inside · ' + money(mo.headroom) + ' left</span>' : '<span class="neg">Over by ' + money(-mo.headroom) + '</span>') + '</td></tr>';
  }).join('');

  const factorCards = score.factors.map((f) => {
    const fill = Math.round((f.points / f.max) * 100);
    return '<div class="card"><div class="bar-top"><span><b>' + esc(f.label) + '</b></span><span class="num"><b>' + round1(f.points) + '</b> / ' + f.max + ' pts</span></div>'
      + '<div class="bar" role="img" aria-label="' + esc(f.label) + ' ' + round1(f.points) + ' of ' + f.max + ' points"><i style="width:' + fill + '%"></i></div>'
      + '<p style="margin:8px 0 4px"><b>' + esc(f.figure) + '</b></p>'
      + '<p class="muted small" style="margin:0 0 8px">' + esc(f.detail) + '</p>'
      + '<p class="muted small" style="margin:0 0 8px">' + esc(f.moves) + '</p>'
      + '<p style="margin:0"><a class="btn small ghost" href="' + f.href + '">' + esc(f.cta) + ' →</a></p></div>';
  }).join('');

  root.innerHTML =
    '<div class="page-head"><div><h1>Money score</h1><p class="muted">One number for how the household’s money is doing in ' + monthLabel(score.key) + ' — worked out live from its own income, spending, budgets, debts, goals, rules and savings challenges. Edit anything anywhere in the app and this score moves with it. The score follows the month switcher at the top.</p></div>'
    + '<div><a class="btn ghost" href="#/review">Year in review →</a></div></div>'
    + '<div class="grid two-even"><div class="card score-hero"><div class="score-ring" style="--p:' + pct + '"><span class="score-num">' + score.rounded + '</span><span class="score-of">/ 100</span></div>'
    + '<div><h2 style="margin-top:0">' + esc(score.grade.word) + '</h2><p class="muted" style="margin:0">' + esc(score.grade.line) + '</p>'
    + '<p style="margin:12px 0 0">In ' + monthLabel(score.key) + ' the household saved ' + money(score.t.saved) + ' of ' + money(score.t.income) + ' (' + (score.t.income > 0 ? Math.round((score.t.saved / score.t.income) * 1000) / 10 + '%' : 'no income recorded') + '), ' + (score.streak.current > 0 ? 'stayed inside its ' + money(score.streak.totalBudget) + ' budget for the ' + ordinal(score.streak.current) + ' month in a row, and ' : 'came in over its ' + money(score.streak.totalBudget) + ' budget this month, and ') + 'kept ' + score.rules.kept + ' of ' + score.rules.total + ' house rules.' + (gaps.length ? ' The points left on the table are mostly ' + gaps.map((g) => g.label + ' (' + g.lost + ' points short)').join(' and ') + '.' : ' Nothing is short of full points.') + '</p></div></div>'
    + (lever
      ? '<div class="card score-lever"><h2 style="margin-top:0">Biggest lever · +' + round1(lever.gain) + ' points</h2>'
        + '<p style="margin:0 0 8px"><b>' + esc(lever.title) + '</b></p>'
        + '<p class="muted" style="margin:0 0 12px">' + esc(lever.detail) + '</p>'
        + '<p style="margin:0 0 12px">Doing it takes the score from <b>' + score.rounded + '</b> to about <b>' + Math.round(score.total + lever.gain) + '</b> — the largest single step available right now.</p>'
        + (lever.payWeeks
          ? '<p class="chip-row" style="margin:0"><button type="button" class="btn primary" data-score-pay-weeks="' + lever.payWeeks + '">' + esc(lever.action) + '</button> <a class="btn ghost" href="#/savings">See the challenge →</a></p>'
          : '<p class="chip-row" style="margin:0"><a class="btn primary" href="' + lever.href + '">' + esc(lever.action) + ' →</a></p>')
        + '</div>'
      : '<div class="card score-lever"><h2 style="margin-top:0">Biggest lever</h2><p class="muted">Every factor is at its full points — there is no single step left worth more than a fraction of a point. Holding the run is the work now.</p></div>')
    + '</div>'
    + '<h2 style="margin:24px 0 12px">The six factors</h2>'
    + '<div class="grid two-even">' + factorCards + '</div>'
    + simulatorHTML(state)
    + (next4.weeks.length
      ? '<div class="card" style="margin-top:16px"><h2>Keep the momentum going</h2><p class="muted" style="margin-top:0">The 52-week challenge is ' + score.challenge.weeksDone + ' weeks paid of ' + score.weeksElapsed + ' weeks so far this year. The next weeks are ' + next4.weeks.join(', ') + ' — ' + money(next4.cost) + ' between them — and paying them now moves the momentum factor today.</p>'
        + '<p class="chip-row" style="margin:0"><button type="button" class="btn primary" data-score-pay-weeks="' + next4.weeks.length + '">Pay weeks ' + next4.weeks.join(', ') + ' — ' + money(next4.cost) + '</button> <a class="btn ghost" href="#/savings">Open the savings challenges →</a></p></div>'
      : '')
    + '<div class="card" style="margin-top:16px"><h2>Month by month in 2026</h2>'
    + '<p class="muted small" style="margin-top:0">Save rate and budget discipline for every month of the year so far — the two factors that change month to month. The emergency fund, the debts and the rules are scored on the month on screen.</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Month</th><th class="amount">Save rate</th><th class="amount">Spent</th><th class="amount">Against the budget</th></tr></thead><tbody>' + monthRows + '</tbody></table></div></div>'
    + historyHTML
    + quartersHTML
    + '<p class="muted small" style="margin-top:12px">How the points work: save rate 25 (full points at 40% saved), inside the budget 20 (every month of the year inside), emergency cover 15 (full points at three months of spending), debt load 15 (full points owing a month of income or less), house rules kept 15 (each rule worth the same), savings momentum 10 (challenge weeks paid against weeks elapsed this year). Debt and emergency figures are today’s balances; monthly factors use that month’s own records.</p>';
  const chart = root.querySelector('#chart-score-history');
  if (chart) drawScoreLine(chart, history.map((m) => ({ key: m.key, label: m.short, value: m.rounded })), { milestones: scoreMilestones() });
}

// ---- Dashboard strip (v26): the score at a glance on the Dashboard.
// The Dashboard itself stays first-load — main.js loads this file on
// demand and drops the strip into the #dash-score-strip slot the
// Dashboard renders empty. The ring, the word and the biggest lever
// are the same live figures the Money score page shows, so the two
// pages can never disagree.
export function scoreStripHTML(state) {
  const score = moneyScore(state);
  const lever = leverCandidates(state, score)[0] || null;
  const pct = Math.round(score.total);
  return '<div class="card score-hero"><div class="score-ring" style="--p:' + pct + '"><span class="score-num">' + score.rounded + '</span><span class="score-of">/ 100</span></div>'
    + '<div><h2 style="margin-top:0">Money score · ' + esc(score.grade.word) + ' <a href="#/score">Full score →</a></h2>'
    + '<p class="muted" style="margin:0">' + esc(score.grade.line) + ' In ' + monthLabel(score.key) + ' the household saved ' + money(score.t.saved) + ' of ' + money(score.t.income) + ' and kept ' + score.rules.kept + ' of ' + score.rules.total + ' house rules.</p>'
    + (lever
      ? '<p style="margin:8px 0 0">Biggest lever · <b>+' + round1(lever.gain) + ' points</b> — ' + esc(lever.title) + ' <a href="' + (lever.href || '#/score') + '">Do it →</a></p>'
      : '<p style="margin:8px 0 0">Every factor is at its full points — holding the run is the work now.</p>')
    + '</div></div>';
}
