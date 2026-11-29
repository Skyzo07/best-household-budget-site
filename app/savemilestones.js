// Hearth & Home Budget — savings milestones (v46): the road to
// $30,177.76 saved, one $5,000 milestone at a time. Each threshold
// is crossed in the first month the household's cumulative saving
// reaches it — the SAME cumulative-saved monthly series the
// v41 net-worth chart already plots (it opens −$7,438 in January,
// turns positive in April 2026 at +$886, and reaches $20,077.76
// of net worth in November), so the crossing months here and the
// anchors there are the same arithmetic and can never disagree.
// Each row shows the month crossed, what was saved that month,
// and how much the household had saved by then; the foot of the
// table shows the next milestone and how much is still to go,
// live from today.
//
// One distinction is kept visible on purpose: these milestones
// are SAVINGS crossed (income kept, month by month). The Net worth
// page's $25,000 target is a different measure — net worth is
// owns minus owes — so the household crossed $25,000 in savings
// in October 2026 while its net worth only reaches $25,000 in
// January 2027. Both figures are on this page so they cannot be
// confused. Lazy-loaded with the Savings challenges page, so it
// never touches the first load.
import { money, monthLabel, networthSummary, shiftMonth } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

export const MILESTONE_THRESHOLDS = [5000, 10000, 15000, 20000, 25000, 30000];

// The crossing of each $5,000 threshold, worked out live from the
// cumulative-saved series: the first month whose cumulative total
// reaches the threshold, what was saved that month, and the
// cumulative total that month. A threshold not reached yet has no
// month — it is the next one, with the amount still to go.
export function saveMilestoneSummary(state) {
  const s = networthSummary(state);
  const rows = MILESTONE_THRESHOLDS.map((t) => {
    const row = s.months.find((m) => m.assets >= t);
    if (!row) return { threshold: t, crossed: false, key: null, label: null, savedThatMonth: 0, cum: 0 };
    return { threshold: t, crossed: true, key: row.key, label: row.label, savedThatMonth: r2(row.saved), cum: r2(row.assets) };
  });
  const next = (Math.floor(s.assets / 5000) + 1) * 5000;
  const toGo = r2(next - s.assets);
  const monthsToNext = s.pace > 0 ? Math.ceil(toGo / s.pace) : -1;
  const nextKey = monthsToNext > 0 ? shiftMonth(state.currentMonth, monthsToNext) : null;
  return {
    rows, assets: r2(s.assets), next, toGo, monthsToNext, nextKey,
    pace: r2(s.pace), net: r2(s.net), liabilities: r2(s.liabilities),
    netTarget: s.target, netTargetKey: s.targetKey, netMonthsTo: s.monthsTo,
    year: s.year, firstNet: s.months.length ? r2(s.months[0].net) : 0,
    firstLabel: s.months.length ? s.months[0].label : '',
  };
}

export function saveMilestonesHTML(state) {
  const m = saveMilestoneSummary(state);
  const scale = m.next; // bars run to the next milestone, so every bar is comparable
  const rows = m.rows.map((r) => {
    if (!r.crossed) {
      return '<tr><td><b>' + money(r.threshold) + '</b></td><td>Not yet crossed</td><td class="amount">—</td><td class="amount">—</td><td><div class="bar" role="img" aria-label="Not yet crossed"><i style="width:0%"></i></div></td></tr>';
    }
    const pct = Math.min(100, Math.round((r.cum / scale) * 100));
    return '<tr data-save-milestone="' + r.threshold + '"><td><b>' + money(r.threshold) + '</b></td><td>' + esc(r.label) + '</td><td class="amount">' + money(r.savedThatMonth) + '</td><td class="amount">' + money(r.cum) + '</td><td><div class="bar" role="img" aria-label="' + money(r.cum) + ' saved by ' + esc(r.label) + '"><i style="width:' + pct + '%"></i></div></td></tr>';
  }).join('');
  const crossed = m.rows.filter((r) => r.crossed);
  const lastCrossed = crossed[crossed.length - 1];
  const nextLine = m.monthsToNext > 0
    ? 'Next milestone <b>' + money(m.next) + '</b> — <b>' + money(m.toGo) + '</b> to go. At the ' + money(m.pace) + '-a-month pace the household kept this year, that lands in <b>' + esc(monthLabel(m.nextKey)) + '</b> — ' + m.monthsToNext + ' month' + (m.monthsToNext === 1 ? '' : 's') + ' from now.'
    : 'Next milestone <b>' + money(m.next) + '</b> — <b>' + money(m.toGo) + '</b> to go.';
  return '<div class="card" id="save-milestones" style="margin-top:16px"><h2>Savings milestones — the road to ' + money(m.assets) + '</h2>'
    + '<p class="muted small" style="margin-top:0">Every $5,000 of saving the household kept, and the month it was crossed. The crossings come from the same monthly saving the Net worth page adds up — net worth itself opened ' + money(Math.abs(m.firstNet)) + ' under water in ' + esc(m.firstLabel) + ', but the saving only ever grows — so the months below and the net-worth line agree by construction.</p>'
    + '<div class="table-scroll"><table><thead><tr><th>Milestone</th><th>Crossed</th><th class="amount">Saved that month</th><th class="amount">Saved by then</th><th>Progress</th></tr></thead><tbody>' + rows + '</tbody>'
    + '<tfoot><tr><td colspan="2"><b>Saved so far (' + esc(monthLabel(state.currentMonth)) + ')</b></td><td class="amount"></td><td class="amount"><b>' + money(m.assets) + '</b></td><td></td></tr></tfoot></table></div>'
    + '<p style="margin:12px 0 0">' + nextLine + '</p>'
    + (lastCrossed
      ? '<p class="muted small">Latest crossing: <b>' + money(lastCrossed.threshold) + '</b> in ' + esc(lastCrossed.label) + ' — ' + money(lastCrossed.savedThatMonth) + ' saved that month, ' + money(lastCrossed.cum) + ' saved by then.</p>'
      : '')
    + '<div class="goal-mile"><b>$25,000 — two different measures, do not mix them up.</b> In <i>savings</i> (money kept, month by month) the household crossed $25,000 in <b>' + esc((m.rows.find((r) => r.threshold === 25000) || {}).label || '—') + '</b>. The Net worth page’s $25,000 target is <i>net worth</i> — owns minus owes — which today is ' + money(m.assets) + ' − ' + money(m.liabilities) + ' = <b>' + money(m.net) + '</b>, and at the same pace it is reached in <b>' + esc(m.netTargetKey ? monthLabel(m.netTargetKey) : '—') + '</b>. Savings crossed first; net worth is still catching up. <a href="#/networth">See the Net worth page →</a></div></div>';
}
