// Hearth & Home Budget — goal funding priority (v65): which goal
// the next $100 should go to, ranked by how close each goal is to
// its next milestone chip. The goal cards already show a milestone
// line each, but they sit in target order and never say which one
// is closest to a win — this card ranks them, nearest milestone
// first, so the household can see at a glance that the emergency
// fund is $150.00 from its 75% chip while the car deposit is
// $1,850.00 from its 50% chip, and fund the one about to turn.
//
// Every figure is computed live from the goal records and the
// timeline's own dated contributions — the milestone chips come
// from goaltimeline.js's goalMilestonesHit, the same thresholds
// the goal cards and the timeline show, and the recorded /
// no-dated-record split comes from goalEventsFor, so this card,
// the timeline and the Goals page can never disagree: Emergency
// $1,310.00 recorded / $3,040.00 with no dated record, Holiday
// $4.60 / $975.40, Car $550.00 / $1,600.00, all goals $1,864.60
// recorded of $7,480.00 saved, $5,615.40 with no dated record.
// Press + $100 on a goal card above and the order re-computes —
// the distance moves by exactly $100 with every press — because
// main.js refills this slot on every goals re-render. A fully
// funded goal has no next milestone, so it sorts last, not first.
// Imported by main.js through the same slot pattern as the
// timeline, so it stays out of the first load.
import { money } from './data.js';
import { goalEventsFor, goalMilestonesHit } from './goaltimeline.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// One ranked row per goal: % funded, amount saved, shortfall to
// the target, and the distance to the next milestone chip —
// nearest first. The distance is the sort key; a goal with no
// next milestone (fully funded, or no target set) sorts last.
export function goalFundData(state) {
  const goals = state.goals || [];
  const rows = goals.map((g) => {
    const saved = r2(Number(g.saved) || 0);
    const target = r2(Number(g.target) || 0);
    const pct = target > 0 ? (saved / target) * 100 : 0;
    const miles = goalMilestonesHit(g);
    const next = target > 0 ? miles.find((m) => !m.hit) || null : null;
    const distance = next ? r2(next.amount - saved) : null;
    const recorded = r2(goalEventsFor(state, g.id).reduce((a, e) => a + e.amount, 0));
    const unrecorded = r2(Math.max(0, saved - recorded));
    return {
      id: g.id, name: g.name, saved, target, pct,
      shortfall: r2(Math.max(0, target - saved)),
      next, distance, recorded, unrecorded,
      funded: target > 0 && saved >= target,
      date: g.date || '',
    };
  });
  rows.sort((a, b) => {
    const da = a.distance === null ? Infinity : a.distance;
    const db = b.distance === null ? Infinity : b.distance;
    return da - db || b.pct - a.pct || a.name.localeCompare(b.name);
  });
  const totalSaved = r2(rows.reduce((a, r) => a + r.saved, 0));
  const totalTarget = r2(rows.reduce((a, r) => a + r.target, 0));
  const totalRecorded = r2(rows.reduce((a, r) => a + r.recorded, 0));
  const totalUnrecorded = r2(totalSaved - totalRecorded);
  const first = rows[0] || null;
  return {
    rows, totalSaved, totalTarget, totalRecorded, totalUnrecorded,
    first, fundedCount: rows.filter((r) => r.funded).length,
  };
}

function monthsAt100(distance) {
  if (distance === null || distance <= 0) return '';
  const m = Math.max(1, Math.ceil(distance / 100));
  return ' · about ' + m + ' month' + (m === 1 ? '' : 's') + ' at $100 a month';
}

export function goalFundHTML(state) {
  const d = goalFundData(state);
  if (!d.rows.length) {
    return '<div class="card" id="goal-fund-card" style="margin-top:16px"><h2>Which goal gets the next $100?</h2>'
      + '<p class="empty">No savings goals yet — add one above and the funding order appears here, nearest milestone first.</p></div>';
  }
  const first = d.first;
  const firstLine = first && first.distance !== null
    ? '<b>' + esc(first.name) + '</b> is closest — <b>' + money(first.distance) + '</b> from its ' + first.next.pct + '% chip (' + money(first.next.amount) + ')' + monthsAt100(first.distance) + '.'
    : first
      ? '<b>' + esc(first.name) + '</b> is fully funded — every milestone reached.'
      : '';
  const tableRows = d.rows.map((r, i) => {
    const nextCell = r.funded
      ? 'Fully funded — all milestones reached'
      : r.next
        ? '<b>' + r.next.pct + '% · ' + money(r.next.amount) + '</b>'
        : 'No target set';
    const distCell = r.funded
      ? '—'
      : r.distance !== null
        ? '<b>' + money(r.distance) + '</b><span class="muted small" style="display:block">' + monthsAt100(r.distance).replace(/^ · /, '') + '</span>'
        : '—';
    return '<tr>'
      + '<td class="amount"><b>#' + (i + 1) + '</b></td>'
      + '<td style="text-align:left"><b>' + esc(r.name) + '</b>' + (r.date ? '<span class="muted small" style="display:block">by ' + esc(r.date) + '</span>' : '') + '</td>'
      + '<td class="amount"><b>' + money(r.saved) + '</b><span class="muted small" style="display:block">of ' + money(r.target) + '</span></td>'
      + '<td class="amount">' + r.pct.toFixed(1) + '%</td>'
      + '<td class="amount">' + money(r.shortfall) + '</td>'
      + '<td>' + nextCell + '</td>'
      + '<td class="amount">' + distCell + '</td>'
      + '<td><button type="button" class="btn small ghost" data-goalfund-goal="' + esc(r.id) + '">Timeline ↓</button></td></tr>';
  }).join('');
  const recLine = d.rows.map((r) => esc(r.name) + ' <b>' + money(r.recorded) + '</b> recorded / <b>' + money(r.unrecorded) + '</b> with no dated record').join('; ');
  return '<div class="card" id="goal-fund-card" style="margin-top:16px"><h2>Which goal gets the next $100?</h2>'
    + '<p class="muted small" style="margin-top:0">Ordered <b>nearest milestone first</b>: the goal closest to its next 25 / 50 / 75 / 100% chip is at the top, because a chip about to turn is the win the household can bank soonest. The milestones are the same ones the goal cards and the timeline show, so the three can never disagree. ' + firstLine + '</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Fund first</div><div class="kpi-value num">' + (first ? esc(first.name) : '—') + '</div><div class="kpi-sub">' + (first && first.distance !== null ? money(first.distance) + ' to its ' + first.next.pct + '% chip' : first ? 'Fully funded' : '') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">All goals saved</div><div class="kpi-value num">' + money(d.totalSaved) + '</div><div class="kpi-sub">of ' + money(d.totalTarget) + ' in targets · ' + (d.totalTarget ? Math.round(d.totalSaved / d.totalTarget * 100) : 0) + '% of the way there' + (d.fundedCount ? ' · ' + d.fundedCount + ' fully funded' : '') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Recorded contributions</div><div class="kpi-value num">' + money(d.totalRecorded) + '</div><div class="kpi-sub">' + money(d.totalUnrecorded) + ' of the saved total arrived with no dated record — the same split the timeline below shows</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th class="amount">#</th><th style="text-align:left">Goal</th><th class="amount">Saved</th><th class="amount">% funded</th><th class="amount">Shortfall</th><th>Next milestone</th><th class="amount">To next milestone</th><th></th></tr></thead><tbody>'
    + tableRows
    + '<tr><td></td><td style="text-align:left"><b>All goals</b></td><td class="amount"><b>' + money(d.totalSaved) + '</b></td><td class="amount"><b>' + (d.totalTarget ? (d.totalSaved / d.totalTarget * 100).toFixed(1) : '0.0') + '%</b></td><td class="amount"><b>' + money(r2(d.totalTarget - d.totalSaved)) + '</b></td><td></td><td></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The timeline agrees, goal by goal: ' + recLine + ' — <b>' + money(d.totalRecorded) + '</b> recorded of <b>' + money(d.totalSaved) + '</b> saved, <b>' + money(d.totalUnrecorded) + '</b> with no dated record. Press <strong>+ $100</strong> on a goal card above and the order re-computes — the distance to its next milestone falls by exactly $100, and a goal that crosses a chip moves down the list.</p>'
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/savings">Savings challenges →</a> <a class="btn ghost" href="#/networth">Net worth →</a></p></div>';
}
