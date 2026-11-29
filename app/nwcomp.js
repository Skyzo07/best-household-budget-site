// Hearth & Home Budget — net worth by component (v67): the same
// Jan–Nov 2026 series the Net worth page already works out, split
// into its two components and drawn as two lines — what the
// household owns (the cash kept, month by month, $0.00 in January
// rising to $30,177.76 in November) against what it owes (the three
// debts, $10,100.00). The gap between the lines IS the net worth:
// −$7,438.00 in January, turning positive in April (+$886.00) and
// reaching $20,077.76 in November. The owes line is flat, and the
// card says so plainly: the debt records carry no monthly balance
// history — no debt payment is recorded in Transactions — so the
// chart shows the plan's flat $10,100.00, not a recorded monthly
// series. Record a payment and the owes line falls. The month
// picker below the chart shows that month's owns / owes / gap, and
// every month row links to the debt list (#/debtfree) and the
// savings milestones (#/savings), so the two sides of the gap can
// each be checked where they live. Lazy-loaded through
// networth.js, so it never touches the first load.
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
// and was worth that month, and how much it saved that month.
export function nwCompDetailHTML(state, key) {
  const s = networthSummary(state);
  const row = s.months.find((r) => r.key === key) || s.months[s.months.length - 1];
  if (!row) return '';
  const gap = row.assets - s.liabilities;
  return '<p style="font-size:1.05rem;margin:0 0 4px"><b>' + esc(row.label) + '</b> — owns <b>' + money(row.assets) + '</b> · owes <b>' + money(s.liabilities) + '</b> · net worth <b class="' + (row.net >= 0 ? 'pos' : 'neg') + '">' + (row.net >= 0 ? '' : '−') + money(Math.abs(row.net)) + '</b></p>'
    + '<p style="margin:0">Saved that month ' + money(row.saved) + ' · the gap that month is ' + money(Math.abs(gap)) + (gap >= 0 ? ' in the household’s favour' : ' still owed') + '.</p>'
    + (row.key === (s.firstPositive && s.firstPositive.key)
      ? '<p style="margin:6px 0 0"><span class="pill">turned positive</span> The month the kept cash passed the debts.</p>' : '');
}

export function nwCompHTML(state) {
  const s = networthSummary(state);
  const sel = selKey && s.months.some((r) => r.key === selKey) ? selKey : state.currentMonth;
  selKey = sel;
  const first = s.months[0];
  const last = s.months[s.months.length - 1];
  const picker = s.months.map((r) => '<button type="button" class="btn small" data-nwcomp-month="' + r.key + '" aria-pressed="' + (r.key === sel ? 'true' : 'false') + '"' + (r.key === sel ? ' style="background:var(--green-deep);color:#fff;border-color:var(--green-deep)"' : '') + '>' + esc(r.short) + '</button>').join(' ');
  const rows = s.months.map((r) => '<tr><td><b>' + esc(r.label) + '</b>' + (r.key === (s.firstPositive && s.firstPositive.key) ? ' <span class="pill">turned positive</span>' : '') + '</td>'
    + '<td class="amount">' + money(r.assets) + '</td>'
    + '<td class="amount">' + money(s.liabilities) + '</td>'
    + '<td class="amount"><b class="' + (r.net >= 0 ? 'pos' : 'neg') + '">' + (r.net >= 0 ? '' : '−') + money(Math.abs(r.net)) + '</b></td>'
    + '<td><a href="#/debtfree">Debts →</a> · <a href="#/savings">Milestones →</a></td></tr>').join('');
  return '<div class="card" id="nw-owns-owes" style="margin-top:16px"><h2>Owns vs owes, month by month — ' + s.year + '</h2>'
    + '<p class="muted small" style="margin-top:0">Two lines, one gap. The green line is what the household owns — the cash it kept, January to ' + esc(monthLabel(state.currentMonth)) + ', ' + money(first ? first.assets : 0) + ' in January rising to ' + money(last ? last.assets : 0) + ' in November. The red line is what it owes — the three debts, flat at ' + money(s.liabilities) + ' every month. The gap between them is the net worth: ' + (first ? (first.net >= 0 ? '+' : '−') + money(Math.abs(first.net)) : '—') + ' in January, turning positive in ' + esc(s.firstPositive ? s.firstPositive.label : '—') + ' (' + (s.firstPositive ? '+' + money(s.firstPositive.net) : '—') + '), reaching ' + money(s.net) + ' in ' + esc(monthLabel(state.currentMonth)) + '.</p>'
    + '<p class="muted small"><b>The owes line is flat because the debt records carry no monthly balance history.</b> No debt payment is recorded in Transactions yet, so the chart shows the plan’s flat ' + money(s.liabilities) + ', not a recorded monthly series — the same flat figure the net-worth bars and the line chart above already use. Record a payment as a transaction and the red line falls, month by month, and the gap opens sooner.</p>'
    + '<p class="muted small" style="margin-bottom:0"><span class="cat-dot" style="background:#1d6b4f"></span>Owns — cash kept &nbsp; <span class="cat-dot" style="background:#b3382e"></span>Owes — debts, flat at ' + money(s.liabilities) + '</p>'
    + '<div class="chart-wrap"><canvas id="chart-nw-owns-owes" class="chart" height="260" style="height:260px" aria-label="Owns versus owes by month, January to November 2026"></canvas></div>'
    + '<p style="margin:12px 0 6px"><b>Pick a month:</b></p><p style="margin:0 0 10px">' + picker + '</p>'
    + '<div id="nw-comp-detail">' + nwCompDetailHTML(state, sel) + '</div>'
    + '<div class="table-scroll"><table style="margin-top:12px"><thead><tr><th>Month</th><th class="amount">Owns</th><th class="amount">Owes</th><th class="amount">Net worth</th><th>See</th></tr></thead><tbody>' + rows
    + '<tr><td><b>Now — ' + esc(monthLabel(state.currentMonth)) + '</b></td><td class="amount"><b>' + money(s.assets) + '</b></td><td class="amount"><b>' + money(s.liabilities) + '</b></td><td class="amount"><b class="' + (s.net >= 0 ? 'pos' : 'neg') + '">' + (s.net >= 0 ? '' : '−') + money(Math.abs(s.net)) + '</b></td><td><a href="#/debtfree">Debts →</a> · <a href="#/savings">Milestones →</a></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">Every month’s gap above is the same figure the net-worth bars on this page show — owns minus owes, checked against the same series. The Debts link opens the debt list, where the three debts and their balances live; the Milestones link opens the savings milestones, where the kept cash lands month by month.</p></div>';
}

// ---- The two-line chart itself: hand-drawn Canvas 2D, same style
// as nwchart.js — no library, no network. The scale runs from $0
// to above the November owns figure, so the flat red owes line
// sits inside the plot and the green owns line crosses it in
// April. The canvas is pinned to 260px inline (the app's .chart
// CSS is width:100%; height:auto, which would otherwise stretch
// it tall).
export function drawNwCompChart(state, root) {
  const canvas = root ? root.querySelector('#chart-nw-owns-owes') : null;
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
  const hi = Math.max.apply(null, rows.map((r) => r.assets).concat([s.liabilities])) + 2000;
  const lo = 0;
  const padL = 62, padR = 14, padT = 30, padB = 28;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const y = (v) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
  const step = plotW / Math.max(rows.length - 1, 1);
  const x = (i) => padL + i * step;
  // Gridlines at round thousands, labelled on the left.
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'right';
  for (let g = 0; g <= hi; g += 5000) {
    ctx.strokeStyle = '#e8ede8';
    ctx.beginPath(); ctx.moveTo(padL, y(g)); ctx.lineTo(w - padR, y(g)); ctx.stroke();
    ctx.fillStyle = '#5d6d64';
    ctx.fillText(money0(g), padL - 6, y(g) + 4);
  }
  // The owes line — flat, red, dashed so it reads as a level, not
  // a series: the debts do not move month to month in this record.
  const owesY = y(s.liabilities);
  ctx.strokeStyle = '#b3382e'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(padL, owesY); ctx.lineTo(w - padR, owesY); ctx.stroke();
  ctx.setLineDash([]); ctx.lineWidth = 1;
  ctx.fillStyle = '#b3382e'; ctx.textAlign = 'left';
  ctx.fillText('Owes ' + money0(s.liabilities), padL + 4, owesY - 6);
  // The owns line, green, rising with the kept cash.
  const pts = rows.map((r, i) => ({ x: x(i), y: y(r.assets), assets: r.assets, key: r.key, short: r.short }));
  ctx.strokeStyle = '#1d6b4f'; ctx.lineWidth = 2.5; ctx.beginPath();
  pts.forEach((pt, i) => { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
  ctx.stroke();
  ctx.lineWidth = 1;
  pts.forEach((pt) => {
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#1d6b4f'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
    if (pt.key === selKey) {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#1d6b4f'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
    }
    ctx.fillStyle = '#5d6d64'; ctx.textAlign = 'center'; ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillText(pt.short, pt.x, h - 8);
  });
  // Anchor labels, in the canvas so they survive a screenshot:
  // January owns, the April crossing, November owns.
  ctx.font = '700 12px system-ui, sans-serif';
  const jan = pts[0];
  const apr = s.firstPositive ? pts.find((p) => p.key === s.firstPositive.key) : null;
  const nov = pts[pts.length - 1];
  if (jan) {
    ctx.fillStyle = '#1d6b4f'; ctx.textAlign = 'center';
    ctx.fillText('Owns ' + money0(jan.assets), jan.x, jan.y - 12);
  }
  if (apr) {
    ctx.fillStyle = '#1d6b4f'; ctx.textAlign = 'center';
    ctx.fillText('April: owns pass owes', apr.x, apr.y - 12);
  }
  if (nov) {
    ctx.fillStyle = '#1e2a24'; ctx.textAlign = 'right';
    ctx.fillText('Owns ' + money0(nov.assets), Math.min(nov.x, w - padR), nov.y - 12);
  }
  ctx.strokeStyle = '#dde5de'; ctx.beginPath();
  ctx.moveTo(padL, padT + plotH); ctx.lineTo(w - padR, padT + plotH); ctx.stroke();
}

// The month picker: swap the detail panel, move the pressed state
// between the buttons, and redraw so the ring follows the pick.
// No full re-render — the rest of the page stays exactly where it is.
export function pickNwCompMonth(state, root, key) {
  const s = networthSummary(state);
  const row = s.months.find((r) => r.key === key);
  if (!row) return;
  selKey = key;
  const detail = root ? root.querySelector('#nw-comp-detail') : null;
  if (detail) detail.innerHTML = nwCompDetailHTML(state, key);
  const btns = root ? root.querySelectorAll('[data-nwcomp-month]') : [];
  btns.forEach((b) => {
    const on = b.dataset.nwcompMonth === key;
    b.setAttribute('aria-pressed', String(on));
    b.style.cssText = on ? 'background:var(--green-deep);color:#fff;border-color:var(--green-deep)' : '';
  });
  drawNwCompChart(state, root);
}
