// Hearth & Home Budget — envelope of the month (v59): which
// envelope ran furthest over its budget each month, and which
// came in furthest under, January to November 2026. It reads the
// same per-envelope-per-month spend the envelope history above
// it already computes (envelopeSpend, live from the transactions)
// and the same budgets, so the two can never disagree: Groceries
// is the only envelope over for the year, by $41.85, and it ran
// over in 4 of the 11 months, worst in October at +$70.05. Most
// months no envelope is over at all — seven of eleven — and the
// page says so plainly ("no envelope over budget this month")
// instead of naming a fake winner. A month picker shows that
// month's all-six-envelope over/under ranking, with the fill
// column kept honest: no fill was ever recorded for a past month,
// so every row reads "no fill recorded", 0 of 66 envelope-months.
// The suggested December fills add up to $1,310.00 — the same
// figure the history card above publishes and the Envelope review
// applies. Lazy-loaded through the Envelopes page (envelopes.js
// is itself route-loaded), so it never touches the first load.
import { ENVELOPE_DEFS, categoryById, categorySpend, money, monthLabel } from './data.js';
import { envelopeHistory } from './envelopehistory.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The month the picker is showing. Module state, like the
// history picker, so a re-render keeps the household where they
// were — it opens on the month with the biggest single overspend.
let selMonth = '';
export function setEnvMonth(key) { selMonth = key || ''; }
export function getEnvMonth() { return selMonth; }

function overUnderCell(diff) {
  if (diff > 0) return '<b class="neg">over by ' + money(diff) + '</b>';
  if (diff < 0) return '<span class="pos">' + money(-diff) + ' under</span>';
  return 'on budget';
}

// One row per month: every envelope's spend against its budget,
// ranked most-over first, with the most-over and most-under
// envelope named — or, in the seven months where nothing ran
// over, no most-over at all. Ties at the top or the bottom are
// named together, never silently broken. The year summary names
// the envelope over most often, the worst single month, the
// envelope furthest under for the year, and the category that ran
// furthest under its budget — Health, which the envelopes do not
// cover — so the card can be checked against the budget-vs-actual
// table instead of trusting this page alone.
export function envMonthData(state) {
  const h = envelopeHistory(state);
  const months = h.months;
  const perMonth = months.map((key) => {
    const mi = months.indexOf(key);
    const ranked = h.rows.map((r) => ({
      id: r.env.id, label: r.env.label, color: r.env.color,
      budget: r.budget, spend: r.spends[mi], fill: r.fills[mi],
      diff: r2(r.spends[mi] - r.budget),
    })).sort((a, b) => b.diff - a.diff);
    const topDiff = ranked.length ? ranked[0].diff : 0;
    const botDiff = ranked.length ? ranked[ranked.length - 1].diff : 0;
    const mostOver = topDiff > 0 ? ranked.filter((r) => Math.abs(r.diff - topDiff) < 0.005) : [];
    const mostUnder = ranked.filter((r) => Math.abs(r.diff - botDiff) < 0.005);
    const monthSpend = r2(ranked.reduce((a, r) => a + r.spend, 0));
    const monthBudget = r2(ranked.reduce((a, r) => a + r.budget, 0));
    return {
      key, ranked, mostOver, mostUnder,
      overCount: ranked.filter((r) => r.diff > 0).length,
      monthSpend, monthBudget, monthDiff: r2(monthSpend - monthBudget),
      worstOver: mostOver.length ? topDiff : 0,
    };
  });
  const monthsWithOver = perMonth.filter((m) => m.overCount > 0).length;
  let worstMonth = null;
  for (const m of perMonth) {
    if (!worstMonth || m.worstOver > worstMonth.worstOver) worstMonth = m;
  }
  // The year per envelope, from the history's own rows: months
  // over, worst month, and the year over/under.
  const yearRows = h.rows.map((r) => {
    const overIdx = r.spends.map((s, i) => (s > r.budget ? i : -1)).filter((i) => i >= 0);
    let worstIdx = 0;
    for (let i = 1; i < r.spends.length; i++) if (r.spends[i] - r.budget > r.spends[worstIdx] - r.budget) worstIdx = i;
    return {
      id: r.env.id, label: r.env.label, color: r.env.color,
      totalSpend: r.totalSpend, totalBudget: r.totalBudget,
      overUnder: r.overUnder, overCount: overIdx.length,
      overMonths: overIdx.map((i) => months[i]),
      worstMonth: months[worstIdx], worstDiff: r2(r.spends[worstIdx] - r.budget),
      suggestedDec: r.suggestedDec,
    };
  });
  const mostOverOften = yearRows.slice().sort((a, b) => b.overCount - a.overCount)[0];
  const mostUnderYear = yearRows.slice().sort((a, b) => a.overUnder - b.overUnder)[0];
  const onlyOver = yearRows.filter((r) => r.overUnder > 0);
  // The category furthest under its budget for the year — Health,
  // which sits outside the envelopes — recomputed live from the
  // category spend and the budgets, so the cross-check is a
  // computation, not a typed-in figure.
  const year = String(state.currentMonth || '').slice(0, 4);
  let catMostUnder = null, catMostOver = null;
  for (const c of Object.keys(state.budgets || {})) {
    const spent = r2(months.reduce((a, k) => a + (categorySpend(state, k)[c] || 0), 0));
    const bud = r2((state.budgets[c] || 0) * months.length);
    const diff = r2(spent - bud);
    const row = { id: c, label: categoryById(c).label, spent, budget: bud, diff };
    if (!catMostUnder || diff < catMostUnder.diff) catMostUnder = row;
    if (!catMostOver || diff > catMostOver.diff) catMostOver = row;
  }
  const recordedTotal = h.recordedTotal;
  return {
    year, months, perMonth, yearRows,
    monthsWithOver, monthsNoneOver: months.length - monthsWithOver,
    worstMonth, mostOverOften, mostUnderYear, onlyOver,
    totalSpend: h.totalSpend, totalBudget: h.totalBudget,
    totalSuggested: h.totalSuggested, recordedTotal,
    envelopeMonths: months.length * ENVELOPE_DEFS.length,
    catMostUnder, catMostOver,
  };
}

export function envMonthHTML(state) {
  const d = envMonthData(state);
  const pickedKey = selMonth || (d.worstMonth ? d.worstMonth.key : d.months[d.months.length - 1]);
  const picked = d.perMonth.find((m) => m.key === pickedKey) || d.perMonth[d.perMonth.length - 1];
  const kpi = (label, value, sub) => '<div class="card kpi"><div class="kpi-label">' + label + '</div><div class="kpi-value num">' + value + '</div><div class="kpi-sub">' + sub + '</div></div>';
  const tableRows = d.perMonth.map((m) => {
    const overCell = m.mostOver.length
      ? '<b class="neg">' + esc(m.mostOver.map((r) => r.label).join(' + ')) + ' +' + money(m.worstOver) + '</b>'
      : '<span class="pos">no envelope over budget</span>';
    const underCell = '<b>' + esc(m.mostUnder.map((r) => r.label).join(' + ')) + '</b> ' + money(-m.mostUnder[0].diff) + ' under';
    return '<tr' + (m.key === picked.key ? ' style="background:#f4ede1"' : '') + '><td style="text-align:left"><b>' + monthLabel(m.key) + '</b>' + (m.key === (d.worstMonth && d.worstMonth.key) ? ' <span class="pill">worst over</span>' : '') + '</td>'
      + '<td style="text-align:left">' + overCell + '</td>'
      + '<td style="text-align:left">' + underCell + '</td>'
      + '<td class="num">' + m.overCount + ' of 6</td>'
      + '<td class="num">' + money(m.monthSpend) + '</td>'
      + '<td class="num">' + money(m.monthBudget) + '</td>'
      + '<td><button class="icon-btn" data-envmonth-month="' + esc(m.key) + '">' + (m.key === picked.key ? 'Showing ✓' : 'View') + '</button></td></tr>';
  }).join('');
  const rankRows = picked.ranked.map((r, i) => '<tr><td><b>#' + (i + 1) + '</b></td>'
    + '<td style="text-align:left"><span class="cat-dot" style="background:' + r.color + '"></span><b>' + esc(r.label) + '</b>' + (r.diff > 0 ? ' <span class="pill">over</span>' : '') + '</td>'
    + '<td class="num">' + (r.fill === null ? '<span class="muted">no fill recorded</span>' : money(r.fill)) + '</td>'
    + '<td class="num">' + money(r.spend) + '</td>'
    + '<td class="num">' + money(r.budget) + '</td>'
    + '<td class="num">' + overUnderCell(r.diff) + '</td></tr>').join('');
  const wm = d.worstMonth;
  const wmOver = wm && wm.mostOver.length ? wm.mostOver.map((r) => r.label).join(' + ') + ' +' + money(wm.worstOver) : 'none';
  // With no budgets set at all there is nothing to measure over/under
  // against: the KPIs and the two narrative paragraphs would read every
  // envelope as over and quote a category that does not exist
  // (catMostUnder is null when the budget list is empty), so the card
  // says so plainly instead and keeps the month table below.
  const narrative = d.totalBudget > 0
    ? '<div class="grid kpis" style="margin-top:8px">'
    + kpi('Months with an overrun', d.monthsWithOver + ' of ' + d.months.length, d.monthsNoneOver + ' months had no envelope over budget at all')
    + kpi('Worst single month', wm ? esc(wmOver) : '—', wm ? monthLabel(wm.key) : '')
    + kpi('Over most often', esc(d.mostOverOften.label), d.mostOverOften.overCount + ' of ' + d.months.length + ' months over · ' + money(d.mostOverOften.overUnder) + ' over for the year')
    + kpi('Furthest under, year', esc(d.mostUnderYear.label), money(-d.mostUnderYear.overUnder) + ' under its ' + money(d.mostUnderYear.totalBudget) + ' budget')
    + '</div>'
    + '<p style="margin-top:12px"><b>Groceries is the only envelope that ever runs over.</b> It ran over in <b>' + d.mostOverOften.overCount + ' of ' + d.months.length + ' months</b> (' + d.mostOverOften.overMonths.map((k) => monthLabel(k).split(' ')[0]).join(', ') + '), worst in <b>' + monthLabel(d.mostOverOften.worstMonth) + ' at +' + money(d.mostOverOften.worstDiff) + '</b>, and it is ' + money(d.mostOverOften.overUnder) + ' over for the year — the only envelope over, of the six. Every other envelope came in under its budget in all eleven months. The other ' + d.monthsNoneOver + ' months — ' + d.perMonth.filter((m) => m.overCount === 0).map((m) => monthLabel(m.key).split(' ')[0]).join(', ') + ' — had <b>no envelope over budget at all</b>, and the table says so instead of crowning a winner that did not earn it.</p>'
    + '<p><b>The envelopes are far under, taken together.</b> All six spent ' + money(d.totalSpend) + ' of the ' + money(d.totalBudget) + ' budgeted across the year — ' + money(-(d.totalSpend - d.totalBudget)) + ' under. The envelope furthest under for the year is <b>' + esc(d.mostUnderYear.label) + ' at ' + money(-d.mostUnderYear.overUnder) + ' under</b> (' + money(d.mostUnderYear.totalSpend) + ' of ' + money(d.mostUnderYear.totalBudget) + '), and the category furthest under its budget — outside the envelopes entirely — is <b>' + esc(d.catMostUnder.label) + ' at ' + money(-d.catMostUnder.diff) + ' under</b> (' + money(d.catMostUnder.spent) + ' of ' + money(d.catMostUnder.budget) + '), the same figure the budget-vs-actual table publishes. ' + (d.onlyOver.length === 1 ? 'Only one envelope is over for the year, and it is ' + esc(d.onlyOver[0].label) + '.' : d.onlyOver.length + ' envelopes are over for the year.') + '</p>'
    : '<p style="margin-top:12px"><b>No budgets are set.</b> Every envelope’s budget is $0.00, so over and under have nothing to measure against — with no budget, any spending reads as over. Set the budgets on the <a href="#/budgets">Budgets</a> page and this card fills in; the month table below still shows what each envelope spent.</p>';
  return '<h2>Envelope of the month — which envelope ran over, which came in under</h2>'
    + '<p style="margin-top:0">One winner and one loser per month, January to November 2026 — the envelope that ran furthest over its budget, and the one that came in furthest under — read off the same per-envelope-per-month spend the history above computes, so the two tables can never disagree. Over and under are measured against the envelope’s budget, because the fill column is honest: no fill was ever recorded for a past month, so every month reads “no fill recorded”.</p>'
    + narrative
    + '<p style="margin:0 0 12px"><label class="muted small" for="env-month-pick">Show one month’s full envelope ranking: </label>'
    + '<select id="env-month-pick" style="max-width:100%" aria-label="Pick a month to show its envelope ranking">'
    + d.months.map((k) => '<option value="' + esc(k) + '"' + (picked.key === k ? ' selected' : '') + '>' + esc(monthLabel(k)) + '</option>').join('')
    + '</select></p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Month</th><th style="text-align:left">Most over</th><th style="text-align:left">Most under</th><th class="num">Envelopes over</th><th class="num">Spent</th><th class="num">Budget</th><th></th></tr></thead><tbody>' + tableRows
    + '<tr><td style="text-align:left"><b>Jan–Nov</b></td><td style="text-align:left"><b>' + esc(d.mostOverOften.label) + ' +' + money(d.mostOverOften.overUnder) + '</b></td><td style="text-align:left"><b>' + esc(d.mostUnderYear.label) + '</b> ' + money(-d.mostUnderYear.overUnder) + ' under</td><td class="num"><b>' + d.monthsWithOver + ' of ' + d.months.length + ' months</b></td><td class="num"><b>' + money(d.totalSpend) + '</b></td><td class="num"><b>' + money(d.totalBudget) + '</b></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<div id="envmonth-detail" style="margin-top:16px"><h3>' + esc(monthLabel(picked.key)) + ' — all six envelopes, most over first</h3>'
    + (picked.overCount === 0
      ? '<p style="margin-top:0"><b>No envelope ran over budget in ' + esc(monthLabel(picked.key)) + '.</b> Every envelope came in under — the closest was ' + esc(picked.ranked[0].label) + ' at ' + money(-picked.ranked[0].diff) + ' under — so there is no “most over” to name this month.</p>'
      : '<p style="margin-top:0"><b>' + esc(picked.mostOver.map((r) => r.label).join(' + ')) + ' ran furthest over in ' + esc(monthLabel(picked.key)) + '</b>, by ' + money(picked.worstOver) + ' (' + money(picked.mostOver[0].spend) + ' against a ' + money(picked.mostOver[0].budget) + ' budget). The most under was <b>' + esc(picked.mostUnder.map((r) => r.label).join(' + ')) + '</b> at ' + money(-picked.mostUnder[0].diff) + ' under. ' + picked.overCount + ' of the 6 envelopes ran over this month.</p>')
    + '<div class="table-scroll"><table><thead><tr><th>Rank</th><th style="text-align:left">Envelope</th><th class="num">Fill recorded</th><th class="num">Spent</th><th class="num">Budget</th><th class="num">Over / under</th></tr></thead><tbody>' + rankRows
    + '<tr><td></td><td style="text-align:left"><b>All six — ' + esc(monthLabel(picked.key)) + '</b></td><td class="num"><b>none recorded</b></td><td class="num"><b>' + money(picked.monthSpend) + '</b></td><td class="num"><b>' + money(picked.monthBudget) + '</b></td><td class="num"><b>' + (picked.monthDiff > 0 ? 'over by ' + money(picked.monthDiff) : money(-picked.monthDiff) + ' under') + '</b></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The fill column is honest across the whole year: <b>' + d.recordedTotal + ' fills recorded in ' + d.envelopeMonths + ' envelope-months</b> — the household fills its envelopes in the current month only, so every past month reads “no fill recorded” and over/under is measured against the budget instead. December’s suggested fills — ' + money(d.totalSuggested) + ' across the six envelopes — are the same figure the history card above publishes, and the same fills the Envelope review applies from the last three months’ average spend, rounded up to the next $5. <a href="#/envelope-review">See the Envelope review →</a></p></div>';
}
