// Hearth & Home Budget — audit by theme (v66): the monthly
// audit's open findings grouped by theme, so the household can
// see at a glance that Cover is most of the money at stake and
// Data is none of it. Every figure is the audit's OWN figure —
// this module never recomputes a finding. Each open finding
// sits in exactly one theme, so the theme totals add up to the
// audit's open total ($21,453.55 on the live state) and the
// per-theme score deductions add up to the audit's own deduction
// (100 − 69 = 31 points). A finding's money at stake is taken
// straight from auditFindings in audit.js; the only new
// arithmetic is the grouping and the deduction split, which uses
// largest-remainder rounding so the theme points always sum to
// the audit's total deduction, whatever is open or dismissed.
//
// Themes (one finding each, except where the audit's own finding
// already bundles two costs):
//   Spending — groceries envelope over ($41.85) + broken house
//     rules ($468.36/yr). The rules finding bundles the takeaway
//     excess ($19.05/mo) and the idle subscriptions ($19.98/mo);
//     it counts once, here — its idle half is the same two
//     subscriptions the Subscriptions theme prices for
//     cancelling, and the card says so plainly rather than
//     counting the same $239.76/yr twice.
//   Subscriptions — unused subscriptions ($491.34/yr).
//   Cover — emergency fund short ($1,650.00) + insurance gaps
//     ($17,550.00, three months of income) + car renewal
//     ($84.00/yr — the premium RISE on last year, not the
//     premium itself; the finding is a date, 22 Dec 2026, and
//     the card says the date carries no extra cost).
//   Saving & debt — 52-week challenge still to go ($1,168.00).
//   Data & proof — transactions with no note ($0.00 at stake —
//     the cost is proof, not cash).
// Findings marked done or dismissed are left OUT of the theme
// totals (the audit total counts open findings only) and are
// named below the table with the amount excluded, so the sum
// can always be checked. Imported by main.js through the same
// slot pattern as the goal funding priority, so it stays out of
// the first load.
import { money, subTotals } from './data.js';
import { daysUntil } from './cover.js';
import { houseRulesScore } from './rules.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtLong(iso) {
  const [y, m, day] = iso.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// One theme per row, in the order the audit's own findings run:
// the money the household spends, the subscriptions it keeps,
// the cover it holds, the saving it still owes itself, and the
// proof it keeps. A theme with no open finding still shows, at
// $0.00 — the table shape never changes, and "all clear" is a
// result worth seeing, not a missing row.
const THEMES = [
  {
    id: 'spending', name: 'Spending', findingIds: ['groceries-over', 'rules-broken'],
    blurb: 'What the household spends day to day — the envelope that ran over, and the house rules it broke.',
  },
  {
    id: 'subscriptions', name: 'Subscriptions', findingIds: ['unused-subs'],
    blurb: 'What the household pays every month without opening — the subscriptions the audit says to cancel or downgrade.',
  },
  {
    id: 'cover', name: 'Cover', findingIds: ['emergency-short', 'insurance-gaps', 'car-renewal'],
    blurb: 'What protects the household when income stops or a bill lands — the fund, the missing cover, and the renewal coming up.',
  },
  {
    id: 'saving', name: 'Saving & debt', findingIds: ['challenge-remaining'],
    blurb: 'What the household still owes itself — the 52-week challenge weeks not yet paid.',
  },
  {
    id: 'data', name: 'Data & proof', findingIds: ['notes-missing'],
    blurb: 'Whether the household can prove what it spent — the transactions with no note.',
  },
];

// Split a whole number of score points across the themes in
// proportion to their money at stake, largest-remainder first:
// every theme takes the floor of its exact share, and the
// leftover points go one each to the themes with the largest
// fractional parts (ties break toward the bigger at-stake total,
// then theme order). The theme points then ALWAYS add up to the
// audit's own deduction — plain round() per theme can drift by a
// point when the fractions line up badly, and a table whose
// column does not add up is a table nobody trusts.
function splitPoints(totalPoints, impacts) {
  const n = impacts.length;
  const raw = impacts.map((x) => (totalPoints * x) / impacts.reduce((a, b) => a + b, 0));
  const floors = raw.map((x) => Math.floor(x));
  let left = totalPoints - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => ({ i, frac: x - floors[i], impact: impacts[i] }))
    .sort((a, b) => b.frac - a.frac || b.impact - a.impact || a.i - b.i);
  const out = floors.slice();
  for (const o of order) {
    if (left <= 0) break;
    out[o.i] += 1;
    left -= 1;
  }
  return out;
}

// Everything the card needs, from the audit's own computed
// result `a` (auditFindings in audit.js). `a` is passed in —
// this module never imports audit.js, so there is no circular
// import — and every money figure below is one of `a`'s own
// per-finding impacts, only added up.
export function auditThemesData(a) {
  const yearIncome = a.yearIncome || 0;
  const totalDeduction = Math.max(0, 100 - a.score);
  const openById = {};
  for (const f of a.open) openById[f.id] = f;
  const themes = THEMES.map((t) => {
    const findings = t.findingIds.map((id) => openById[id]).filter(Boolean);
    const impact = r2(findings.reduce((sum, f) => sum + (Number(f.impact) || 0), 0));
    return { ...t, findings, impact, deduction: 0 };
  });
  const themeTotal = r2(themes.reduce((sum, t) => sum + t.impact, 0));
  const impacts = themes.map((t) => t.impact);
  const deductions = themeTotal > 0 && yearIncome > 0
    ? splitPoints(totalDeduction, impacts)
    : impacts.map(() => 0);
  themes.forEach((t, i) => { t.deduction = deductions[i]; });
  const closed = a.findings.filter((f) => f.status !== 'open');
  const closedImpact = r2(closed.reduce((sum, f) => sum + (Number(f.impact) || 0), 0));
  return {
    themes, themeTotal, totalDeduction, atStake: a.atStake, yearIncome,
    score: a.score, openCount: a.open.length, totalCount: a.total,
    closed, closedImpact,
    // The invariant the whole card stands on: the theme column
    // adds up to the audit's open total, and the deduction column
    // adds up to the audit's own deduction.
    sumsMatch: Math.abs(themeTotal - a.atStake) < 0.005
      && themes.reduce((sum, t) => sum + t.deduction, 0) === totalDeduction,
  };
}

export function auditThemesHTML(a, state) {
  const d = auditThemesData(a);
  // The car-renewal footnote is dated — the renewal is a date,
  // so its day count is computed live from the cover record,
  // never typed in. If the finding is closed it is named as
  // excluded instead.
  const car = state ? (state.cover || []).find((p) => p.kind === 'car') : null;
  const carOpen = d.themes.find((t) => t.id === 'cover').findings.find((f) => f.id === 'car-renewal');
  const rulesOpen = d.themes.find((t) => t.id === 'spending').findings.find((f) => f.id === 'rules-broken');
  // The overlap note is live too: the broken-rules finding's
  // idle-subs half is the same two subscriptions the unused-subs
  // finding prices for cancelling, so the note reads the rules
  // page's own idle cost and the subscription audit's own cancel
  // saving — on the live state both are $239.76 a year.
  const rules = state ? houseRulesScore(state) : null;
  const cancelSaving = state ? subTotals(state, state.currentMonth).cancelSaving : 0;
  const overlapNote = rulesOpen && rules && rules.idleCost > 0
    ? ' And one overlap, stated rather than hidden: the broken-rules finding counts the idle subscriptions at ' + money(rules.idleCost) + ' a month (' + money(r2(rules.idleCost * 12)) + ' a year) — the same subscriptions the Subscriptions theme prices for cancelling (' + money(cancelSaving) + ' a year). The audit counts the cost of breaking the rule and the saving from cancelling as two different things, and the themes inherit that; the money is counted once per finding, never twice.'
    : '';
  const carNote = car && carOpen
    ? '<b>The car renewal is a date, not a cost</b> — it renews ' + fmtLong(car.renewal) + ' (' + daysUntil(car.renewal) + ' days from today) — so its ' + money(carOpen.impact) + ' is only the premium rise on last year (' + money(car.premium) + ' a month against ' + money(car.lastYearPremium) + '), not the premium itself.'
    : car && !carOpen
      ? '<b>The car renewal finding is closed</b> (done or dismissed), so its premium-rise figure is not in the Cover total above — restore it and it joins the theme again.'
      : '';
  if (!d.totalCount) {
    return '<div class="card" id="audit-themes-card" style="margin-top:16px"><h2>Where the money at stake sits — by theme</h2>'
      + '<p class="empty">The audit raised no findings at all, so there is nothing to group by theme yet.</p></div>';
  }
  const biggest = d.themes.reduce((best, t) => (t.impact > (best ? best.impact : -1) ? t : best), null);
  const leadLine = d.atStake > 0 && biggest && biggest.impact > 0
    ? '<b>' + esc(biggest.name) + '</b> is most of it — <b>' + money(biggest.impact) + '</b> of the ' + money(d.atStake) + ' at stake (' + (d.atStake ? (biggest.impact / d.atStake * 100).toFixed(1) : '0.0') + '%).'
    : d.atStake > 0
      ? 'The money at stake is spread across the themes below.'
      : 'Nothing is at stake right now — every finding is done or dismissed.';
  const rows = d.themes.map((t) => {
    const findingCells = t.findings.length
      ? t.findings.map((f) => '<a href="' + f.fixHref + '">' + esc(f.title) + '</a> <span class="muted small">(' + money(f.impact) + ')</span>').join('<br>')
      : '<span class="muted">No open finding — all clear</span>';
    const share = d.atStake > 0 ? (t.impact / d.atStake * 100).toFixed(1) + '%' : '—';
    return '<tr>'
      + '<td style="text-align:left"><b>' + esc(t.name) + '</b><span class="muted small" style="display:block">' + esc(t.blurb) + '</span></td>'
      + '<td style="text-align:left">' + findingCells + '</td>'
      + '<td class="amount"><b>' + money(t.impact) + '</b></td>'
      + '<td class="amount">' + share + '</td>'
      + '<td class="amount">' + (t.deduction > 0 ? '−' + t.deduction + ' pts' : '—') + '</td></tr>';
  }).join('');
  const closedLine = d.closed.length
    ? '<p class="muted small">Not counted in the themes above — ' + d.closed.length + ' finding' + (d.closed.length === 1 ? '' : 's') + ' ' + (d.closed.length === 1 ? 'is' : 'are') + ' done or dismissed, worth ' + money(d.closedImpact) + ' at stake: '
      + d.closed.map((f) => esc(f.title) + ' (' + money(f.impact) + ', ' + f.status + ')').join('; ')
      + '. Restore one and it joins its theme again, and the totals move with it.</p>'
    : '<p class="muted small">Nothing is done or dismissed — all ' + d.totalCount + ' findings are open, so every one of them is in a theme above.</p>';
  return '<div class="card" id="audit-themes-card" style="margin-top:16px"><h2>Where the money at stake sits — by theme</h2>'
    + '<p class="muted small" style="margin-top:0">Every open finding in exactly one theme, so the theme totals add up to the audit total — <b>' + money(d.atStake) + '</b> — and the score costs add up to the audit’s own deduction, <b>' + d.totalDeduction + ' points</b> (score <b>' + d.score + ' / 100</b>). ' + leadLine + '</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Theme</th><th style="text-align:left">Open findings</th><th class="amount">At stake</th><th class="amount">Share</th><th class="amount">Score cost</th></tr></thead><tbody>'
    + rows
    + '<tr><td style="text-align:left"><b>All themes</b></td><td style="text-align:left"><b>' + d.openCount + ' open finding' + (d.openCount === 1 ? '' : 's') + '</b> of ' + d.totalCount + '</td><td class="amount"><b>' + money(d.themeTotal) + '</b></td><td class="amount"><b>100.0%</b></td><td class="amount"><b>−' + d.totalDeduction + ' pts</b></td></tr>'
    + '</tbody></table></div>'
    + closedLine
    + '<p class="muted small">Two things this table does not invent. ' + carNote + ' <b>The missing notes cost $0.00</b> — no money is directly at stake there; the cost is proof, not cash, so Data &amp; proof takes no score points.' + overlapNote + '</p>'
    + '<p class="muted small">How the score cost is split: each theme’s exact share of the deduction is its at-stake total divided by the audit total (' + money(d.atStake) + '), times the deduction (' + d.totalDeduction + ' points) — Cover’s exact share is ' + (d.atStake ? (d.themes.find((t) => t.id === 'cover').impact / d.atStake * d.totalDeduction).toFixed(2) : '0.00') + ' points — and the whole points left over after rounding down go one each to the themes with the largest fractions, so the column always adds up to ' + d.totalDeduction + ' points, whatever is open or dismissed. Dismiss a finding and re-run the audit, and its theme falls by exactly that finding’s money.</p>'
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/cover">Cover →</a> <a class="btn ghost" href="#/subscriptions">Subscriptions →</a> <a class="btn ghost" href="#/savings">Savings →</a></p></div>';
}
