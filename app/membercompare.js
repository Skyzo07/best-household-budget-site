// Hearth & Home Budget — member comparison: the four members
// side by side on their 2026 spending against their annual
// allowance, drawn as grouped bars with a household-average line,
// plus a "most inside allowance" ranking. Every figure comes from
// memberYearReview in yearreview.js — the same function the 2026
// in review cards above it use — so the comparison and the cards
// agree by construction, dollar for dollar. The figures are
// ANNUAL: each person's monthly allowance times the 11 months of
// the year so far (January–November), and their tagged spending
// for the whole year — the page says so, because the November
// monthly anchors on the cards above are different numbers.
// Daniel has nothing tagged yet, and the ranking says so plainly
// instead of crowning him: he leads on paper only, and with real
// spending Maya is the most inside her allowance. Lazy-loaded
// through members.js, so it never touches the first load.
import { money, money0 } from './data.js';
import { memberYearReview } from './yearreview.js';

const COLORS = { maya: '#1d6b4f', daniel: '#2b5f8a', sofia: '#c25e7a', liam: '#7a5c1e' };

function r2(n) {
  return Math.round(n * 100) / 100;
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function pct1(n) {
  return (Math.round(n * 10) / 10).toFixed(1);
}

// One row per member, from the same year-review figures as the
// cards above — plus the exact (unrounded) share of allowance used
// for the ranking, the money left, and the household averages.
export function memberCompare(state) {
  const rows = (state.allowances || []).map((a) => {
    const r = memberYearReview(state, a.id);
    if (!r) return null;
    return {
      id: r.id, who: r.who, role: r.role, monthly: r.monthly,
      spent: r.spent, annualAllow: r.annualAllow,
      pctExact: r.annualAllow > 0 ? (r.spent / r.annualAllow) * 100 : 0,
      left: r2(r.annualAllow - r.spent),
      monthsInside: r.monthsInside, monthCount: r.monthCount,
      hasTagged: r.hasTagged,
      color: COLORS[r.id] || '#5d6d64',
    };
  }).filter(Boolean);
  const n = Math.max(rows.length, 1);
  const avgSpent = r2(rows.reduce((a, r) => a + r.spent, 0) / n);
  const avgAllow = r2(rows.reduce((a, r) => a + r.annualAllow, 0) / n);
  const avgPct = rows.reduce((a, r) => a + r.pctExact, 0) / n;
  const ranking = rows.slice().sort((a, b) => a.pctExact - b.pctExact);
  return { rows, avgSpent, avgAllow, avgPct, ranking };
}

export function memberCompareHTML(state) {
  const c = memberCompare(state);
  const year = Number(state.currentMonth.slice(0, 4));
  const monthCount = Number(state.currentMonth.slice(5, 7));
  const tableRows = c.rows.map((r) => {
    const rank = c.ranking.findIndex((x) => x.id === r.id) + 1;
    return '<tr><td style="text-align:left"><a href="#/members/' + r.id + '"><b>' + esc(r.who) + '</b></a><br><span class="muted small">' + esc(r.role) + '</span></td>'
      + '<td class="num"><b>' + money(r.spent) + '</b></td>'
      + '<td class="num">' + money(r.annualAllow) + '</td>'
      + '<td class="num">' + money(r.left) + '</td>'
      + '<td class="num">' + pct1(r.pctExact) + '%</td>'
      + '<td class="num">' + r.monthsInside + ' of ' + r.monthCount + '</td>'
      + '<td class="num"><b>#' + rank + '</b>' + (rank === 1 ? ' — most inside' : '') + '</td></tr>';
  }).join('');
  const rankLine = c.ranking.map((r, i) => (i + 1) + '. ' + r.who + ' — ' + pct1(r.pctExact) + '% of allowance used').join(' · ');
  const firstReal = c.ranking.find((r) => r.hasTagged);
  const danielNote = c.ranking[0] && !c.ranking[0].hasTagged && firstReal
    ? ' ' + esc(c.ranking[0].who) + ' leads only on paper — nothing is tagged to ' + esc(c.ranking[0].who) + ' yet, so with real spending ' + esc(firstReal.who) + ' (' + pct1(firstReal.pctExact) + '%) is the most inside ' + (firstReal.who === 'Maya' ? 'her' : 'their') + ' allowance.'
    : '';
  return '<div class="card" id="member-compare"><h2>Members side by side — ' + year + ' spending vs allowance</h2>'
    + '<p style="margin-top:0">Annual figures — each person’s monthly allowance × ' + monthCount + ' months (January–November ' + year + '), and their tagged spending for the whole year. These are the same figures as the 2026 in review cards above, dollar for dollar — the November monthly anchors on those cards are different numbers, for one month only.</p>'
    + '<div class="chart-wrap"><canvas id="chart-member-compare" class="chart" height="220" style="height:220px" aria-label="Spent versus annual allowance, per member, with the household average"></canvas></div>'
    + '<p class="muted small">Each pair is what the person spent (colour) against their whole annual allowance (grey). The spent bars are small on purpose — everyone is far inside their allowance. The dashed line is the household average spent, ' + money(c.avgSpent) + ' — the $ labels give the exact figures.</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Member</th><th class="num">Spent in ' + year + '</th><th class="num">Annual allowance</th><th class="num">Left</th><th class="num">Used</th><th class="num">Months inside</th><th class="num">Most inside</th></tr></thead><tbody>' + tableRows + '</tbody></table></div>'
    + '<p style="margin:12px 0 0"><b>Most inside allowance:</b> ' + esc(rankLine) + '.' + danielNote + '</p>'
    + '<p class="muted small">Household average: ' + money(c.avgSpent) + ' spent of ' + money(c.avgAllow) + ' allowance (' + pct1(c.avgPct) + '% used) — that is the dashed line on the chart. ' + (c.rows.every((r) => r.monthsInside === r.monthCount) ? 'Every member is inside their allowance in all ' + monthCount + ' months so far.' : 'Not every member is inside every month — the months-inside column shows who slipped.') + '</p></div>';
}

// ---- Grouped bars: spent (colour) against annual allowance
// (grey) per member, with a dashed line at the household average
// spent. Same hand-drawn Canvas 2D style as charts.js — no
// library, no network. The scale is dollars, shared by both
// series, so the small spent bars are an honest picture of how far
// inside the allowance everyone is; the $ labels carry the exact
// figures the table below also shows.
export function drawMemberCompare(state, root) {
  const canvas = root ? root.querySelector('#chart-member-compare') : null;
  if (!canvas) return;
  const c = memberCompare(state);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600;
  const h = canvas.clientHeight || 220;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const max = Math.max.apply(null, c.rows.map((r) => r.annualAllow).concat([1]));
  // Top padding leaves room for the legend row (y 6–18) plus the
  // tallest bar's value label above it — with the canvas pinned to
  // 220px (see the canvas tag), a 26px pad puts the $1,650 label
  // on top of the legend text.
  const padL = 8, padR = 8, padT = 36, padB = 28;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const step = plotW / Math.max(c.rows.length, 1);
  const bw = Math.min(34, step * 0.26);
  const gap = 6;
  const baseY = padT + plotH;
  // Household-average spent line, dashed, with its label.
  const avgY = baseY - (c.avgSpent / max) * plotH;
  ctx.strokeStyle = '#b3382e';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padL, avgY);
  ctx.lineTo(w - padR, avgY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  // The line sits only a few pixels above the baseline (the average
  // spent is small against the allowances), so its label goes at the
  // top-right of the chart, clear of every bar label — the line
  // itself is what the eye follows down. On a narrow canvas the
  // legend already fills the top row, so the label is left out there
  // and the caption under the chart names the average instead.
  if (w >= 500) {
    ctx.fillStyle = '#b3382e';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Household average spent ' + money0(c.avgSpent), w - padR, 16);
  }
  ctx.font = '600 11px system-ui, sans-serif';
  c.rows.forEach((r, i) => {
    const cx = padL + i * step + step / 2;
    const spentH = Math.max(2, (r.spent / max) * plotH);
    const allowH = Math.max(2, (r.annualAllow / max) * plotH);
    // Allowance bar (grey, behind) and spent bar (colour).
    ctx.fillStyle = '#dfe6df';
    ctx.beginPath();
    ctx.roundRect(cx + gap / 2, baseY - allowH, bw, allowH, [4, 4, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cx + gap / 2, baseY - allowH, bw, allowH, [4, 4, 0, 0]);
    ctx.stroke();
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.roundRect(cx - bw - gap / 2, baseY - spentH, bw, spentH, [4, 4, 0, 0]);
    ctx.fill();
    // Value labels above each bar; the spent label sits above the
    // spent bar even when the bar is only a couple of pixels tall.
    ctx.fillStyle = '#1e2a24';
    ctx.textAlign = 'center';
    ctx.fillText(money0(r.spent), cx - bw / 2 - gap / 2, baseY - spentH - 6);
    ctx.fillStyle = '#5d6d64';
    ctx.fillText(money0(r.annualAllow), cx + bw / 2 + gap / 2, baseY - allowH - 6);
    ctx.fillStyle = '#1e2a24';
    ctx.fillText(r.who, cx, h - 10);
  });
  ctx.strokeStyle = '#dde5de';
  ctx.beginPath();
  ctx.moveTo(padL, baseY);
  ctx.lineTo(w - padR, baseY);
  ctx.stroke();
  // Legend, drawn in-canvas so it survives a screenshot.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1d6b4f';
  ctx.fillRect(padL, 6, 12, 12);
  ctx.fillStyle = '#1e2a24';
  ctx.fillText('Spent in 2026', padL + 17, 16);
  ctx.fillStyle = '#dfe6df';
  ctx.fillRect(padL + 122, 6, 12, 12);
  ctx.strokeStyle = '#5d6d64';
  ctx.strokeRect(padL + 122, 6, 12, 12);
  ctx.fillStyle = '#1e2a24';
  ctx.fillText('Annual allowance', padL + 139, 16);
}
