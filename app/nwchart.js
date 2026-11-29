// Hearth & Home Budget — monthly net-worth line chart (v41): the
// same Jan–Nov 2026 net-worth series the Net worth page already
// works out from the transactions (kept cash minus the three debts,
// held flat because no debt payment is recorded yet), drawn as a
// line instead of bars so the crossing is visible at a glance: the
// year opens $7,438 under water, turns positive in April (+$886)
// and reaches $20,077.76 in November. The dashed line is the
// household's own target (default $25,000), and the month picker
// below the chart shows that month's owns / owes / net worth — the
// target line and the January 2027 date are the same figures the
// target card on this page already shows, so the two never
// disagree. Lazy-loaded through networth.js, so it never touches
// the first load.
import { money, money0, monthLabel, networthSummary } from './data.js';

// The month the picker is showing. Kept here, not in state, so a
// re-render of the page (typing a new target, for example) keeps
// the picker where the household left it.
let selKey = '';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

// The detail line for one month: what the household owned, owed
// and was worth that month, how much it saved that month, and how
// far that month's net worth stood from the target.
export function nwMonthDetailHTML(state, key) {
  const s = networthSummary(state);
  const row = s.months.find((r) => r.key === key) || s.months[s.months.length - 1];
  if (!row) return '';
  const gap = r2(s.target - row.net);
  const gapLine = gap > 0
    ? money(gap) + ' short of the ' + money(s.target) + ' target'
    : money(Math.abs(gap)) + ' past the ' + money(s.target) + ' target';
  return '<p style="font-size:1.05rem;margin:0 0 4px"><b>' + esc(row.label) + '</b> — net worth <b class="' + (row.net >= 0 ? 'pos' : 'neg') + '">' + (row.net >= 0 ? '' : '−') + money(Math.abs(row.net)) + '</b></p>'
    + '<p style="margin:0">Owns ' + money(row.assets) + ' · owes ' + money(s.liabilities) + ' · saved that month ' + money(row.saved) + ' · ' + gapLine + '.</p>'
    + (row.key === (s.firstPositive && s.firstPositive.key)
      ? '<p style="margin:6px 0 0"><span class="pill">turned positive</span> The month the kept cash passed the debts.</p>' : '');
}

export function nwChartHTML(state) {
  const s = networthSummary(state);
  const sel = selKey && s.months.some((r) => r.key === selKey) ? selKey : state.currentMonth;
  selKey = sel;
  const targetLine = s.gap <= 0
    ? 'Already past the ' + money(s.target) + ' target — raise it in the card below and this line moves with it.'
    : s.monthsTo > 0
      ? 'At the ' + money(s.pace) + '-a-month pace the household kept this year, net worth reaches ' + money(s.target) + ' in <b>' + esc(monthLabel(s.targetKey)) + '</b> — ' + s.monthsTo + ' month' + (s.monthsTo === 1 ? '' : 's') + ' from now.'
      : 'At the current pace the ' + money(s.target) + ' target has no date yet.';
  const picker = s.months.map((r) => '<button type="button" class="btn small" data-nw-month="' + r.key + '" aria-pressed="' + (r.key === sel ? 'true' : 'false') + '"' + (r.key === sel ? ' style="background:var(--green-deep);color:#fff;border-color:var(--green-deep)"' : '') + '>' + esc(r.short) + '</button>').join(' ');
  return '<div class="card" id="nw-monthly-chart" style="margin-top:16px"><h2>Net worth on a line — ' + s.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">The same monthly figures as the bars above, drawn as a line so the crossing shows: the year opens ' + money(Math.abs(s.months[0].net)) + ' under water, turns positive in ' + esc(s.firstPositive ? s.firstPositive.label : '—') + ' (' + (s.firstPositive ? '+' + money(s.firstPositive.net) : '—') + '), and reaches ' + money(s.net) + ' in ' + esc(monthLabel(state.currentMonth)) + '. Red dots are the months the household still owed more than it owned; green dots are the months it owned more. The dashed line is the ' + money(s.target) + ' target.</p>'
    + '<div class="chart-wrap"><canvas id="chart-nw-monthly" class="chart" height="260" style="height:260px" aria-label="Net worth by month, January to November 2026, with the target line"></canvas></div>'
    + '<p class="muted small">The debts are held flat in this line, exactly as in the bars above — no debt payment is recorded in Transactions yet, so the owed side does not move month to month. Record a payment and both the line and the bars move.</p>'
    + '<p style="margin:12px 0 6px"><b>Pick a month:</b></p><p style="margin:0 0 10px">' + picker + '</p>'
    + '<div id="nw-month-detail">' + nwMonthDetailHTML(state, sel) + '</div>'
    + '<p class="muted small" style="margin:12px 0 0">' + targetLine + ' The target line and this date are the same figures as the target card below — change the target there and both move together.</p></div>';
}

// ---- The line chart itself: hand-drawn Canvas 2D, same style as
// charts.js — no library, no network. The scale runs from below
// the January low to above the target, so the dashed target line
// and the zero line both sit inside the plot; the three anchor
// months are labelled in the canvas so a screenshot carries them.
// The canvas is pinned to 260px inline (the app's .chart CSS is
// width:100%; height:auto, which would otherwise stretch it tall).
export function drawNwChart(state, root) {
  const canvas = root ? root.querySelector('#chart-nw-monthly') : null;
  if (!canvas) return;
  const s = networthSummary(state);
  const rows = s.months;
  if (!rows.length) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600;
  const h = canvas.clientHeight || 260;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const lo = Math.min.apply(null, rows.map((r) => r.net).concat([0])) - 1500;
  const hi = Math.max.apply(null, rows.map((r) => r.net).concat([s.target])) + 1500;
  const padL = 62, padR = 14, padT = 30, padB = 28;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const y = (v) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
  const step = plotW / Math.max(rows.length - 1, 1);
  const x = (i) => padL + i * step;
  // Gridlines at round thousands, labelled on the left.
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const gridStart = Math.ceil(lo / 5000) * 5000;
  for (let g = gridStart; g <= hi; g += 5000) {
    ctx.strokeStyle = '#e8ede8';
    ctx.beginPath(); ctx.moveTo(padL, y(g)); ctx.lineTo(w - padR, y(g)); ctx.stroke();
    ctx.fillStyle = '#5d6d64';
    ctx.fillText((g < 0 ? '−' : '') + money0(Math.abs(g)), padL - 6, y(g) + 4);
  }
  // The zero line — the crossing the whole chart is about.
  ctx.strokeStyle = '#5d6d64'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(padL, y(0)); ctx.lineTo(w - padR, y(0)); ctx.stroke();
  ctx.lineWidth = 1;
  // The target line, dashed, with its label at the left.
  ctx.strokeStyle = '#b3382e'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(padL, y(s.target)); ctx.lineTo(w - padR, y(s.target)); ctx.stroke();
  ctx.setLineDash([]); ctx.lineWidth = 1;
  ctx.fillStyle = '#b3382e'; ctx.textAlign = 'left';
  ctx.fillText('Target ' + money0(s.target), padL + 4, y(s.target) - 6);
  // The line itself, then one dot per month: red while the
  // household is under water, green once it owns more than it owes.
  const pts = rows.map((r, i) => ({ x: x(i), y: y(r.net), net: r.net, key: r.key, short: r.short }));
  ctx.strokeStyle = '#1d6b4f'; ctx.lineWidth = 2.5; ctx.beginPath();
  pts.forEach((pt, i) => { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
  ctx.stroke();
  ctx.lineWidth = 1;
  pts.forEach((pt) => {
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = pt.net < 0 ? '#b3382e' : '#1d6b4f'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
    if (pt.key === selKey) {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#1d6b4f'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
    }
    ctx.fillStyle = '#5d6d64'; ctx.textAlign = 'center'; ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(pt.short, pt.x, h - 8);
  });
  // Anchor labels, in the canvas so they survive a screenshot:
  // January opens under water, April is the crossing, November is
  // where the household stands now. January's label sits above its
  // dot (the dot is low, so there is room); April's sits above its
  // dot too, and November's is right-aligned so it never clips.
  ctx.font = '700 12px system-ui, sans-serif';
  const jan = pts[0];
  const apr = pts.find((p) => s.firstPositive && p.key === s.firstPositive.key);
  const nov = pts[pts.length - 1];
  if (jan) {
    ctx.fillStyle = '#b3382e'; ctx.textAlign = 'center';
    ctx.fillText(jan.net < 0 ? '−' + money0(Math.abs(jan.net)) : jan.net > 0 ? '+' + money0(jan.net) : money0(0), jan.x, jan.y - 12);
  }
  if (apr) {
    ctx.fillStyle = '#1d6b4f'; ctx.textAlign = 'center';
    ctx.fillText('+' + money0(apr.net) + ' · turned positive', apr.x, apr.y - 12);
  }
  if (nov) {
    ctx.fillStyle = '#1e2a24'; ctx.textAlign = 'right';
    ctx.fillText(money0(nov.net), Math.min(nov.x, w - padR), nov.y - 12);
  }
  ctx.strokeStyle = '#dde5de'; ctx.beginPath();
  ctx.moveTo(padL, padT + plotH); ctx.lineTo(w - padR, padT + plotH); ctx.stroke();
}

// The month picker: swap the detail panel, move the pressed state
// between the buttons, and redraw so the ring follows the pick.
// No full re-render — the rest of the page stays exactly where it is.
export function pickNwMonth(state, root, key) {
  const s = networthSummary(state);
  if (!s.months.some((r) => r.key === key)) return;
  selKey = key;
  if (!root) return;
  const detail = root.querySelector('#nw-month-detail');
  if (detail) detail.innerHTML = nwMonthDetailHTML(state, key);
  root.querySelectorAll('[data-nw-month]').forEach((b) => {
    const on = b.dataset.nwMonth === key;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) b.style.cssText = 'background:var(--green-deep);color:#fff;border-color:var(--green-deep)';
    else b.style.cssText = '';
  });
  drawNwChart(state, root);
}
