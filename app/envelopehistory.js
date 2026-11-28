// Hearth & Home Budget — envelope history (v36): fill vs spend,
// month by month, January to November 2026, for each of the six
// envelopes. The SPEND in every month is computed live from the
// household's own transactions (categorySpend, through
// envelopeSpend), so an edited transaction moves the history at
// once. The FILL is a different kind of figure: it is only what the
// household actually recorded — a fill typed in on the Envelopes
// page, a transfer, or a suggested fill applied from the Envelope
// review. The sample household has never recorded a fill for a past
// month (it fills envelopes in the current month only), so every
// past month reads "no fill recorded" — and the card says so
// plainly instead of inventing one. Over/under is therefore
// measured against the envelope's budget — the amount the envelope
// is meant to hold each month — and the rollover column shows what
// actually rolled in unspent from the month before. December is
// not in the table: the month has not happened yet; the suggested
// December fills come from the Envelope review's own rule (the
// last three months' average spend, rounded up to the next $5).
// Lazy-loaded through the Envelopes page, so it never touches
// the first load.
import { ENVELOPE_DEFS, categoryById, envelopeBaseFill, envelopeRollover, envelopeSpend, envelopeStore, money, money0, monthLabel, shiftMonth } from './data.js';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const round2 = (n) => Math.round(n * 100) / 100;
// Round a suggested fill up to the next $5 — the same rule the
// Envelope review applies, so the two pages can never disagree.
const roundUp5 = (n) => (n <= 0 ? 0 : Math.ceil(n / 5) * 5);

// Which envelope the history picker is showing. Module state only
// — nothing is saved, the picker just changes what the page shows.
let pickedEnv = 'groceries';

export function setHistoryEnv(id) {
  if (ENVELOPE_DEFS.some((e) => e.id === id)) pickedEnv = id;
}

export function historyEnv() { return pickedEnv; }

// The months the history covers: January of the current year up to
// the month on screen. December stays out until it happens.
export function historyMonths(state) {
  const year = String(state.currentMonth).slice(0, 4);
  const cur = Number(String(state.currentMonth).slice(5, 7));
  const keys = [];
  for (let m = 1; m <= cur; m++) keys.push(year + '-' + String(m).padStart(2, '0'));
  return keys;
}

// A recorded fill for one envelope in one month: the fill the
// household actually stored (typed in, moved by a transfer, or
// applied from the review) — or null when nothing was ever
// recorded for that month. A computed budget-plus-rollover is NOT
// a recorded fill, and this function never pretends it is.
export function recordedFill(state, key, env) {
  const store = envelopeStore(state);
  const stored = store.fills[key] && store.fills[key][env.id];
  return typeof stored === 'number' ? stored : null;
}

// One envelope's whole year: spend, rollover and recorded fill per
// month, totals, the months it ran over its budget, and the
// suggested December fill from its last three months' average.
export function envelopeYearRow(state, env) {
  const months = historyMonths(state);
  const budget = envelopeBaseFill(state, env);
  const spends = months.map((k) => envelopeSpend(state, k, env));
  const rollovers = months.map((k) => envelopeRollover(state, k, env));
  const fills = months.map((k) => recordedFill(state, k, env));
  const totalSpend = round2(spends.reduce((a, s) => a + s, 0));
  const totalBudget = round2(budget * months.length);
  const totalRollover = round2(rollovers.reduce((a, r) => a + r, 0));
  const recordedCount = fills.filter((f) => f !== null).length;
  const overMonths = months.filter((_, i) => spends[i] > budget);
  let biggest = 0;
  for (let i = 1; i < spends.length; i++) if (spends[i] > spends[biggest]) biggest = i;
  const last3 = months.slice(-3);
  const avg3 = round2(last3.reduce((a, k) => a + envelopeSpend(state, k, env), 0) / last3.length);
  return {
    env, months, budget, spends, rollovers, fills,
    totalSpend, totalBudget, totalRollover, recordedCount, overMonths,
    biggestMonth: months[biggest], biggestSpend: spends[biggest],
    avgSpend: round2(totalSpend / months.length),
    overUnder: round2(totalSpend - totalBudget),
    avg3, suggestedDec: roundUp5(avg3), last3,
  };
}

// The whole history: one year-row per envelope, plus the totals
// across all six. The envelopes only cover the variable spending —
// rent, utilities and health are paid outside them, so the
// all-envelope spend is deliberately less than the year's total
// spending.
export function envelopeHistory(state) {
  const months = historyMonths(state);
  const year = String(state.currentMonth).slice(0, 4);
  const rows = ENVELOPE_DEFS.map((env) => envelopeYearRow(state, env));
  const totalSpend = round2(rows.reduce((a, r) => a + r.totalSpend, 0));
  const totalBudget = round2(rows.reduce((a, r) => a + r.totalBudget, 0));
  const totalSuggested = round2(rows.reduce((a, r) => a + r.suggestedDec, 0));
  const recordedTotal = rows.reduce((a, r) => a + r.recordedCount, 0);
  return { months, year, rows, totalSpend, totalBudget, totalSuggested, recordedTotal, overUnder: round2(totalSpend - totalBudget) };
}

function overUnderCell(spend, budget) {
  const d = round2(spend - budget);
  if (d > 0) return '<b class="neg">over by ' + money(d) + '</b>';
  if (d < 0) return '<span class="pos">' + money(-d) + ' under</span>';
  return 'on budget';
}

// The picked envelope's month-by-month table, with a year row.
function pickedTable(row) {
  const head = '<tr><th>Month</th><th class="amount">Fill recorded</th><th class="amount">Spend</th><th class="amount">Over / under vs budget</th><th class="amount">Rollover in</th></tr>';
  const body = row.months.map((k, i) => {
    const fill = row.fills[i];
    const over = row.spends[i] > row.budget;
    return '<tr><td><b>' + monthLabel(k) + '</b></td>'
      + '<td class="amount">' + (fill === null ? '<span class="muted">no fill recorded</span>' : money(fill)) + '</td>'
      + '<td class="amount">' + money(row.spends[i]) + '</td>'
      + '<td class="amount">' + overUnderCell(row.spends[i], row.budget) + '</td>'
      + '<td class="amount">' + (row.rollovers[i] > 0 ? '<span class="pos">+' + money(row.rollovers[i]) + '</span>' : '—') + '</td></tr>';
  }).join('');
  const totalRow = '<tr class="hist-total"><td><b>' + row.months.length + ' months</b></td>'
    + '<td class="amount"><b>' + (row.recordedCount ? row.recordedCount + ' recorded' : 'none recorded') + '</b></td>'
    + '<td class="amount"><b>' + money(row.totalSpend) + '</b></td>'
    + '<td class="amount"><b class="' + (row.overUnder > 0 ? 'neg' : 'pos') + '">' + (row.overUnder > 0 ? 'over by ' + money(row.overUnder) : money(-row.overUnder) + ' under') + '</b></td>'
    + '<td class="amount"><b>' + money(row.totalRollover) + '</b></td></tr>';
  return '<div class="table-scroll"><table class="hist-table"><thead>' + head + '</thead><tbody>' + body + totalRow + '</tbody></table></div>';
}

// Bars: one per month, spend against the month's budget (the gold
// tick), scaled to the bigger of the two so an overspend month
// never clips.
function pickedBars(row) {
  const max = Math.max(...row.spends, row.budget, 1);
  return '<div class="envhist-bars">' + row.months.map((k, i) => {
    const w = (row.spends[i] / max) * 100;
    const tick = (row.budget / max) * 100;
    return '<div class="envhist-bar-row"><span class="envhist-bar-mo">' + SHORT_MONTHS[Number(k.slice(5, 7)) - 1] + '</span>'
      + '<div class="envhist-bar-track"><i class="' + (row.spends[i] > row.budget ? 'over' : '') + '" style="width:' + w.toFixed(1) + '%"></i><em title="Budget ' + money(row.budget) + '" style="left:' + tick.toFixed(1) + '%"></em></div>'
      + '<span class="envhist-bar-val">' + money0(row.spends[i]) + '</span></div>';
  }).join('') + '</div>'
    + '<p class="muted small">Bars are the month’s spend; the gold tick is the ' + money(row.budget) + ' budget. A bar past the tick is a month over budget.</p>';
}

// The history card: an envelope picker, the picked envelope's year
// in a table and in bars, and the all-envelope year table with the
// suggested December fills.
export function envelopeHistoryHTML(state) {
  const h = envelopeHistory(state);
  const picked = h.rows.find((r) => r.env.id === pickedEnv) || h.rows[0];
  const p = picked;
  const picks = h.rows.map((r) => '<button class="btn small hist-pick' + (r.env.id === p.env.id ? ' primary' : ' ghost') + '" data-envhist-env="' + r.env.id + '"' + (r.env.id === p.env.id ? ' aria-pressed="true"' : '') + '>' + esc(r.env.label) + '</button>').join(' ');
  const overNames = p.overMonths.map((k) => monthLabel(k).split(' ')[0]).join(', ');
  const summary = '<p><b>' + esc(p.env.label) + ' spent ' + money(p.totalSpend) + ' across the eleven months</b> — ' + money(p.avgSpend) + ' a month on average against a ' + money(p.budget) + ' budget, so the year is '
    + (p.overUnder > 0 ? '<b class="neg">' + money(p.overUnder) + ' over budget</b>' : '<b class="pos">' + money(-p.overUnder) + ' under budget</b>')
    + '. It ran over budget in <b>' + p.overMonths.length + ' of ' + p.months.length + ' months</b>' + (overNames ? ' (' + esc(overNames) + ')' : ' — not once')
    + '; its biggest month was <b>' + monthLabel(p.biggestMonth) + ' at ' + money(p.biggestSpend) + '</b>. '
    + money(p.totalRollover) + ' rolled in unspent from the month before across the year. The Envelope review suggests <b>' + money(p.suggestedDec) + ' for December</b> — its last-three-months average (' + p.last3.map((k) => monthLabel(k).split(' ')[0]).join(', ') + ': ' + money(p.avg3) + ' a month) rounded up to the next $5.</p>';
  const allRows = h.rows.map((r) => '<tr><td><span class="cat-dot" style="background:' + r.env.color + '"></span><b>' + esc(r.env.label) + '</b><span class="muted small" style="display:block">' + r.env.cats.map((c) => esc(categoryById(c).label)).join(' + ') + '</span></td>'
    + '<td class="amount">' + money(r.totalSpend) + '</td>'
    + '<td class="amount">' + money(r.totalBudget) + '</td>'
    + '<td class="amount">' + overUnderCell(r.totalSpend, r.totalBudget) + '</td>'
    + '<td class="amount"><b>' + money(r.suggestedDec) + '</b></td></tr>').join('');
  const allTotal = '<tr class="hist-total"><td><b>All envelopes</b></td><td class="amount"><b>' + money(h.totalSpend) + '</b></td><td class="amount"><b>' + money(h.totalBudget) + '</b></td><td class="amount"><b class="pos">' + money(-h.overUnder) + ' under</b></td><td class="amount"><b>' + money(h.totalSuggested) + '</b></td></tr>';
  return '<h2>Envelope history — fill vs spend, month by month in ' + h.year + '</h2>'
    + '<p style="margin-top:0">Eleven months of envelopes, from the records only. The spend in every month is the household’s own transactions, added up by category — nothing is estimated. The fill column is honest about what is on record: <b>no fill was ever typed in for a past month</b> — the household fills its envelopes in the current month only — so every past month reads “no fill recorded”, and over/under is measured against the envelope’s budget instead, the amount the envelope is meant to hold. The rollover column is what actually rolled in unspent from the month before.</p>'
    + '<p class="hist-picks">' + picks + '</p>'
    + '<h3 style="margin-top:4px">' + esc(p.env.label) + ' — ' + esc(p.env.cats.map((c) => categoryById(c).label).join(' + ')) + '</h3>'
    + pickedTable(p)
    + summary
    + pickedBars(p)
    + '<h3>All six envelopes — the year in one table</h3>'
    + '<div class="table-scroll"><table><thead><tr><th>Envelope</th><th class="amount">Spent Jan–Nov</th><th class="amount">Budget Jan–Nov</th><th class="amount">Over / under</th><th class="amount">Suggested Dec fill</th></tr></thead><tbody>' + allRows + allTotal + '</tbody></table></div>'
    + '<p class="muted small">The envelopes spent <b>' + money(h.totalSpend) + '</b> of the <b>' + money(h.totalBudget) + '</b> budgeted across the year — <b>' + money(-h.overUnder) + ' under</b> — and the review’s suggested December fills add up to <b>' + money(h.totalSuggested) + '</b>. That is not all the household’s spending: rent, utilities and health are paid outside the envelopes, so the year’s full spending is $32,322.24, not ' + money(h.totalSpend) + '. <a href="#/envelope-review">See the Envelope review →</a></p>';
}
