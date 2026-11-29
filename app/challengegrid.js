// Hearth & Home Budget — 52-week challenge progress chart (v37):
// the whole challenge as one 52-cell grid, drawn from the LIVE
// challenge state — weeks 1–20 paid on the growing plan ($210.00),
// weeks 21–52 still to go ($1,168.00), a projected finish date if
// one week is paid every week from now, and the catch-up summary
// that agrees with the catch-up button above (28 slipped weeks,
// 21–48, $966.00 — the catch-up PLAN, not paid money). Pressing a
// cell shows that week below the grid: a paid week shows when it
// was paid, a remaining week shows its amount and a "Pay this week"
// button that pays it for real — the Savings page, the Dashboard
// and the Year-end checklist all read the same paid weeks, so they
// all move together — and Undo puts exactly that week back.
// Weeks paid before this page started keeping dates have no date
// on file, and the detail says so instead of inventing one.
// Loaded on demand, so it stays out of the first load.
import { money, money0, addDaysISO, todayISO } from './data.js';
import { challenges, weekAmount, challengeSaved, nextUnpaidWeek, missedWeeks, currentWeekOfYear } from './savings.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\"/g, '&quot;');
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// "21–23, 25" — missed weeks read as ranges, not a wall of numbers.
function weekRanges(weeks) {
  const out = [];
  let start = null, prev = null;
  const flush = () => { if (start !== null) out.push(start === prev ? String(start) : start + '–' + prev); };
  for (const w of weeks) {
    if (start === null) { start = w; prev = w; }
    else if (w === prev + 1) prev = w;
    else { flush(); start = w; prev = w; }
  }
  flush();
  return out.join(', ');
}

// The last week paid from this grid, so Undo removes exactly it.
let lastGridPaid = 0;
export function lastGridPaidWeek() { return lastGridPaid; }

// Pay one remaining week for real, and record today's date against
// it so the detail can say when it was paid. Returns false when the
// week is already paid or out of range.
export function payGridWeek(state, week) {
  const c = challenges(state).fiftyTwo;
  const w = Number(week);
  if (!Number.isFinite(w) || w < 1 || w > 52) return false;
  if (c.paid.includes(w)) return false;
  c.paid.push(w);
  c.paid.sort((a, b) => a - b);
  if (!c.paidOn || typeof c.paidOn !== 'object') c.paidOn = {};
  c.paidOn[w] = todayISO();
  lastGridPaid = w;
  state.sample = false;
  return true;
}

export function undoGridPay(state) {
  if (!lastGridPaid) return 0;
  const c = challenges(state).fiftyTwo;
  const w = lastGridPaid;
  c.paid = c.paid.filter((x) => x !== w);
  if (c.paidOn && typeof c.paidOn === 'object') delete c.paidOn[w];
  lastGridPaid = 0;
  state.sample = false;
  return w;
}

// When one week is paid every week from now, the last unpaid week
// lands this many weeks out. The rule is stated on the page, so the
// date is a projection, not a promise.
export function projectedFinish(state) {
  const ch = challengeSaved(state);
  const remaining = 52 - ch.weeksDone;
  if (remaining <= 0) return { remaining: 0, date: todayISO() };
  return { remaining, date: addDaysISO(todayISO(), remaining * 7) };
}

export function challengeGrid(state) {
  const ch = challengeSaved(state);
  const mode = ch.mode;
  const paid = new Set(challenges(state).fiftyTwo.paid);
  const missed = missedWeeks(state);
  const missedTotal = missed.reduce((a, w) => a + weekAmount(mode, w), 0);
  const remaining = [];
  let remainingTotal = 0;
  for (let w = 1; w <= 52; w++) {
    if (!paid.has(w)) { remaining.push(w); remainingTotal += weekAmount(mode, w); }
  }
  const finish = projectedFinish(state);
  const cw = currentWeekOfYear();
  return {
    saved: ch.saved, target: ch.target, weeksDone: ch.weeksDone, mode,
    remaining, remainingTotal, missed, missedTotal,
    finishDate: finish.date, finishWeeks: finish.remaining,
    currentWeek: cw.week, currentYear: cw.year,
  };
}

// The detail for one week, filled in place when its cell is pressed
// — no re-render, so the selection survives (the heatmap pattern).
export function weekDetailHTML(state, week) {
  const g = challengeGrid(state);
  const c = challenges(state).fiftyTwo;
  const w = Number(week);
  const mode = g.mode;
  const amount = weekAmount(mode, w);
  if (!Number.isFinite(w) || w < 1 || w > 52) {
    return '<p class="muted">Press any week in the grid to see it here.</p>';
  }
  const paid = c.paid.includes(w);
  const paidOn = c.paidOn && c.paidOn[w];
  const slipped = g.missed.includes(w);
  if (paid) {
    return '<p style="margin:0"><b>Week ' + w + ' — ' + money(amount) + ' — paid.</b></p>'
      + '<p class="muted small" style="margin:4px 0 0">'
      + (paidOn ? 'Paid on ' + fmtDate(paidOn) + '.' : 'Paid before this page started keeping payment dates, so no exact date is on file — the week is paid, the date was never recorded.')
      + ' It counts toward the ' + money(g.saved) + ' saved so far.</p>'
      + '<p style="margin:8px 0 0"><button type="button" class="btn small ghost" data-ch-week="' + w + '">Unmark week ' + w + ' — I need the money back</button></p>';
  }
  return '<p style="margin:0"><b>Week ' + w + ' — ' + money(amount) + ' — not paid yet.</b></p>'
    + '<p class="muted small" style="margin:4px 0 0">'
    + (slipped
      ? 'This week has slipped — it should have been paid by week ' + g.currentWeek + ' of ' + g.currentYear + '. It is part of the catch-up plan below (' + money(g.missedTotal) + ' for all ' + g.missed.length + ' slipped weeks).'
      : 'This week has not come round yet — week ' + g.currentWeek + ' is the current week, so week ' + w + ' is still ahead of you.')
    + ' Paying it now marks it paid for real: the challenge total, the Savings page and the Year-end checklist all move together.</p>'
    + '<p style="margin:8px 0 0"><button type="button" class="btn small primary" data-cg-pay="' + w + '">Pay week ' + w + ' (' + money(amount) + ')</button></p>';
}

export function challengeGridHTML(state) {
  const g = challengeGrid(state);
  const c = challenges(state).fiftyTwo;
  const mode = g.mode;
  const next = nextUnpaidWeek(state);
  const cells = [];
  for (let w = 1; w <= 52; w++) {
    const paid = c.paid.includes(w);
    const slipped = g.missed.includes(w);
    cells.push('<button type="button" class="cg-cell' + (paid ? ' paid' : '') + (slipped ? ' slipped' : '') + (w === next ? ' next' : '') + '" data-cg-week="' + w + '" aria-pressed="' + paid + '" title="Week ' + w + ' — deposit ' + money(weekAmount(mode, w)) + (paid ? ' (paid)' : slipped ? ' (slipped — in the catch-up plan)' : '') + '">'
      + '<span class="cg-num">' + w + '</span><span class="cg-amt">' + money0(weekAmount(mode, w)) + '</span></button>');
  }
  const finishLine = g.finishWeeks > 0
    ? 'One deposit a week from now, starting next week, pays the last week — week 52 — on <b>' + fmtDate(g.finishDate) + '</b>, ' + g.finishWeeks + ' weeks from today.'
    : 'Every week is paid — the challenge is finished.';
  const catchLine = g.missed.length
    ? 'Weeks ' + weekRanges(g.missed) + ' have slipped — ' + g.missed.length + ' weeks, ' + money(g.missedTotal) + ' to catch up. That is the catch-up <b>plan</b>: the money is not paid yet, it is what catching up would cost. The “Catch up” button above pays all ' + g.missed.length + ' at once; or pay them one at a time from this grid.'
    : 'No weeks have slipped — every week up to week ' + g.currentWeek + ' is paid.';
  return '<h2>The 52-week challenge, week by week <span class="pill">' + g.weeksDone + ' of 52 paid · ' + money(g.saved) + '</span></h2>'
    + '<p class="muted small" style="margin-top:0">Every cell is one week of the year, drawn from the challenge’s own paid weeks — green is paid, amber-ringed is slipped (it should have been paid by now and sits in the catch-up plan), the outlined cell is the next one due. Press any cell to see that week below the grid.</p>'
    + '<div class="grid kpis" style="margin-top:12px">'
    + '<div class="card kpi good"><div class="kpi-label">Paid so far</div><div class="kpi-value num">' + money(g.saved) + '</div><div class="kpi-sub">' + g.weeksDone + ' of 52 weeks · weeks 1–' + (g.weeksDone ? Math.max.apply(null, c.paid) : 0) + ' on the growing plan</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Still to go</div><div class="kpi-value num">' + money(g.remainingTotal) + '</div><div class="kpi-sub">' + g.remaining.length + ' weeks left · weeks ' + (g.remaining.length ? g.remaining[0] + '–' + g.remaining[g.remaining.length - 1] : '—') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Projected finish</div><div class="kpi-value num" style="font-size:1.15rem">' + fmtDate(g.finishDate) + '</div><div class="kpi-sub">' + finishLine + '</div></div>'
    + '</div>'
    + '<div class="cg-grid" role="group" aria-label="52 weeks of the challenge" style="margin-top:14px">' + cells.join('') + '</div>'
    + '<p class="muted small"><span class="cg-key"><i class="cg-key-paid"></i>Paid</span> <span class="cg-key"><i class="cg-key-slipped"></i>Slipped — in the catch-up plan</span> <span class="cg-key"><i class="cg-key-next"></i>Next due</span> · Each row is 13 weeks. Amounts follow the plan picked above (growing, reverse or flat) — change the plan and the grid re-prices at once.</p>'
    + '<div class="card cg-detail" id="cg-detail" style="margin-top:12px"><p class="muted">Press any week in the grid to see it here — its amount, whether it is paid, and what paying it would do.</p></div>'
    + '<p class="muted small" style="margin-top:12px"><b>Catch-up:</b> ' + catchLine + '</p>'
    + (g.missed.length ? '<p style="margin:8px 0 0"><button type="button" class="btn small" data-ch-catchup="1">Catch up ' + g.missed.length + ' missed weeks (' + money(g.missedTotal) + ')</button></p>' : '')
    + (lastGridPaid ? '<p style="margin:8px 0 0"><button type="button" class="btn small ghost" data-cg-undo="1">Undo — unmark week ' + lastGridPaid + ' (paid ' + money(weekAmount(mode, lastGridPaid)) + ')</button></p>' : '');
}
