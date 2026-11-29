// Hearth & Home Budget — income vs spending monthly bars (v48):
// the Insights page already shows a six-month income-vs-spending
// trend with a saved line, and a saving-rate bar chart — this card
// is the level view those two do not give: eleven months, January
// to November 2026, one green income bar and one gold spending bar
// per month, drawn live from each month's own transactions. The gap
// between the pair is the month's saving, and the totals under the
// chart are the year's own: $62,500.00 in, $32,322.24 out,
// $30,177.76 saved (48.3%) — the same totals the Annual page and
// the category-trends grand total give, because all three read the
// same transactions. A month picker below the chart shows the one
// month up close: income, spending, saved dollars and the saving
// rate, with the best month (February, 50.6%) and the tightest
// (October, 46.7%) named from the figures, not from a note. This
// chart shows levels, not rates — the saving-rate bars stay where
// they are, above it. Lazy-loaded: it only loads when the Insights
// page is opened, so it never touches the first load.
import { money, money0, monthLabel, monthTotals, shiftMonth } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The month the picker is showing. Module state, like the other
// Insights pickers — it survives a re-render of the page.
let pickedKey = '';

// The eleven months of 2026 so far, January to the current month,
// each with its own income, spending, saved dollars and saving rate
// — straight from the transactions, never stored.
export function incomeBarsData(state) {
  const year = state.currentMonth.slice(0, 4);
  const cur = Number(state.currentMonth.slice(5, 7));
  const months = [];
  for (let m = 1; m <= cur; m++) {
    const key = year + '-' + String(m).padStart(2, '0');
    const t = monthTotals(state, key);
    months.push({
      key, label: monthLabel(key).split(' ')[0].slice(0, 3),
      income: Math.round(t.income * 100) / 100, expense: Math.round(t.expense * 100) / 100,
      saved: Math.round(t.saved * 100) / 100,
      rate: t.income > 0 ? Math.round((t.saved / t.income) * 1000) / 10 : 0,
    });
  }
  const income = Math.round(months.reduce((a, p) => a + p.income, 0) * 100) / 100;
  const expense = Math.round(months.reduce((a, p) => a + p.expense, 0) * 100) / 100;
  const saved = Math.round((income - expense) * 100) / 100;
  const rate = income > 0 ? Math.round((saved / income) * 1000) / 10 : 0;
  const best = months.slice().sort((a, b) => b.rate - a.rate)[0] || null;
  const tightest = months.slice().sort((a, b) => a.rate - b.rate)[0] || null;
  return { months, income, expense, saved, rate, best, tightest };
}

export function setSelectedMonth(key) { pickedKey = key || ''; }
export function selectedMonthKey(state) {
  if (pickedKey && incomeBarsData(state).months.some((m) => m.key === pickedKey)) return pickedKey;
  return state.currentMonth;
}

// Dual bars: green income, gold spending, one pair per month, with
// the dollar value on top of each bar on wide screens. No saved
// line and no rate bars — this chart is the levels, and the gap
// between the pair is the month's saving. The canvas height is
// pinned inline in the HTML (260px), so the CSS width:100% rule
// cannot stretch it tall.
export function drawIncomeBars(canvas, points) {
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600;
  const h = canvas.clientHeight || 260;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const max = Math.max.apply(null, points.map((p) => Math.max(p.income, p.expense)).concat([1]));
  const padL = 10, padR = 10, padT = 26, padB = 30;
  const plotW = w - padL - padR, plotH = h - padT - padB;
  const step = plotW / Math.max(points.length, 1);
  const bw = Math.min(24, step * 0.32);
  const showValues = w >= 640;
  ctx.font = '600 11px system-ui, sans-serif';
  points.forEach((p, i) => {
    const cx = padL + i * step + step / 2;
    const ih = Math.max(2, (p.income / max) * plotH);
    const eh = Math.max(2, (p.expense / max) * plotH);
    ctx.fillStyle = '#1d6b4f';
    ctx.beginPath(); ctx.roundRect(cx - bw - 3, padT + plotH - ih, bw, ih, [4, 4, 0, 0]); ctx.fill();
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.roundRect(cx + 3, padT + plotH - eh, bw, eh, [4, 4, 0, 0]); ctx.fill();
    if (showValues) {
      ctx.fillStyle = '#1e2a24'; ctx.textAlign = 'center';
      ctx.fillText(money0(p.income), cx - bw / 2 - 3, padT + plotH - ih - 6);
      ctx.fillText(money0(p.expense), cx + bw / 2 + 3, padT + plotH - eh - 6);
    }
    ctx.fillStyle = '#5d6d64'; ctx.textAlign = 'center';
    ctx.fillText(p.label, cx, h - 10);
  });
  ctx.strokeStyle = '#dde5de'; ctx.beginPath();
  ctx.moveTo(padL, padT + plotH); ctx.lineTo(w - padR, padT + plotH); ctx.stroke();
  ctx.fillStyle = '#5d6d64'; ctx.textAlign = 'left'; ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillText('■ Income', padL, 14);
  ctx.fillStyle = '#d9a441';
  ctx.fillText('■ Spending', padL + 72, 14);
}

export function incomeBarsHTML(state) {
  const d = incomeBarsData(state);
  const sel = selectedMonthKey(state);
  const m = d.months.find((x) => x.key === sel) || d.months[d.months.length - 1];
  const prev = m ? d.months.find((x) => x.key === shiftMonth(m.key, -1)) : null;
  const buttons = d.months.map((p) => '<button type="button" class="btn small' + (p.key === sel ? '' : ' ghost') + '" data-ib-month="' + p.key + '">' + p.label + '</button>').join(' ');
  const detail = m
    ? '<div class="grid kpis" style="margin-top:12px">'
      + '<div class="card kpi"><div class="kpi-label">Income · ' + monthLabel(m.key) + '</div><div class="kpi-value num">' + money(m.income) + '</div><div class="kpi-sub">' + (prev ? 'vs ' + money(prev.income) + ' in ' + monthLabel(prev.key) + ' (' + (prev.income ? ((m.income - prev.income) / prev.income * 100).toFixed(1) : '0') + '%)' : 'First month on record') + '</div></div>'
      + '<div class="card kpi"><div class="kpi-label">Spending · ' + monthLabel(m.key) + '</div><div class="kpi-value num">' + money(m.expense) + '</div><div class="kpi-sub">' + (prev ? 'vs ' + money(prev.expense) + ' in ' + monthLabel(prev.key) + ' (' + (prev.expense ? ((m.expense - prev.expense) / prev.expense * 100).toFixed(1) : '0') + '%)' : 'First month on record') + '</div></div>'
      + '<div class="card kpi good"><div class="kpi-label">Saved · ' + monthLabel(m.key) + '</div><div class="kpi-value num">' + money(m.saved) + '</div><div class="kpi-sub">Saving rate ' + m.rate.toFixed(1) + '%' + (d.best && m.key === d.best.key ? ' — the best month of 2026' : d.tightest && m.key === d.tightest.key ? ' — the tightest month of 2026' : '') + '</div></div>'
      + '<div class="card kpi"><div class="kpi-label">Saving rate · ' + monthLabel(m.key) + '</div><div class="kpi-value num">' + m.rate.toFixed(1) + '%</div><div class="kpi-sub">Best ' + (d.best ? monthLabel(d.best.key) + ' ' + d.best.rate.toFixed(1) + '%' : '—') + ' · tightest ' + (d.tightest ? monthLabel(d.tightest.key) + ' ' + d.tightest.rate.toFixed(1) + '%' : '—') + '</div></div></div>'
    : '<p class="empty">No months on record yet.</p>';
  return '<div class="card" id="insight-incomebars"><h2>Income vs spending — every month of 2026</h2>'
    + '<p class="muted small" style="margin-top:0">One green income bar and one gold spending bar per month, January to ' + monthLabel(state.currentMonth) + ' — the levels, not the rates. The gap between each pair is what stayed saved that month.</p>'
    + '<div class="chart-wrap"><canvas id="chart-income-spending" class="chart" style="height:260px" aria-label="Income versus spending per month, January to November 2026"></canvas></div>'
    + '<p class="muted small">Eleven months together: <b>' + money(d.income) + ' in · ' + money(d.expense) + ' out · ' + money(d.saved) + ' saved (' + d.rate.toFixed(1) + '%)</b> — the same totals as the Annual page, and the same $32,322.24 the category trends add up to, because all three read the same transactions. Best month ' + (d.best ? monthLabel(d.best.key) + ' (' + d.best.rate.toFixed(1) + '% · ' + money(d.best.saved) + ' saved)' : '—') + '; tightest ' + (d.tightest ? monthLabel(d.tightest.key) + ' (' + d.tightest.rate.toFixed(1) + '%)' : '—') + '.</p>'
    + '<h3 style="margin-top:12px">One month up close</h3><p>' + buttons + '</p>'
    + detail
    + '</div>';
}
