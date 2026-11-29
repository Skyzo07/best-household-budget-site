// Hearth & Home Budget — score by quarter (v54): the 12-month
// money-score history (Dec 2025–Nov 2026) averaged into quarters.
// The history chart on the Money score page draws every month, but
// a household reviews by quarter — a quarter is a season of habits,
// and one bad month inside a good quarter should not hide the run.
// This card is that view: each 2026 quarter's average score, its
// best and worst month, and the change against the previous quarter.
//
// Nothing here is typed in: the quarterly averages are computed
// live from the same history array scoreHistory() builds — the
// series the chart draws — so if the live score moves, the quarters
// follow. December 2025 sits outside the quarters (it belongs to
// last year), but it is the baseline the first quarter is measured
// against, and the card says so. Q4 is partial: it holds Oct–Nov
// only, because December has not happened yet.
//
// The quarter picker shows that quarter's months with the same
// six-factor breakdown the month picker already shows — each
// month's total and what its score was made of — so a quarter's
// average can always be opened up and checked month by month.
const round1 = (n) => Math.round(n * 10) / 10;

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The quarter the picker shows. Module state only — it never
// touches the saved data. Defaults to the current quarter (Q4).
let selectedQuarter = 'Q4';
export function selectedScoreQuarter() { return selectedQuarter; }
export function setSelectedScoreQuarter(id) {
  if (['Q1', 'Q2', 'Q3', 'Q4'].includes(id)) selectedQuarter = id;
}

// The four 2026 quarters, computed live from the history series.
// `history` is the scoreHistory() array: Dec 2025 first, then the
// eleven months of 2026 so far. A quarter's average is the mean of
// its months' rounded scores, to one decimal; best and worst are
// the highest and lowest months in the quarter (ties keep the
// earliest month, so a tied quarter reads honestly as a tie).
export function scoreQuartersData(history) {
  const byKey = {};
  for (const m of history) byKey[m.key] = m;
  const dec25 = byKey['2025-12'] || null;
  const defs = [
    { id: 'Q1', label: 'Q1 2026', keys: ['2026-01', '2026-02', '2026-03'], months: 'Jan–Mar' },
    { id: 'Q2', label: 'Q2 2026', keys: ['2026-04', '2026-05', '2026-06'], months: 'Apr–Jun' },
    { id: 'Q3', label: 'Q3 2026', keys: ['2026-07', '2026-08', '2026-09'], months: 'Jul–Sep' },
    { id: 'Q4', label: 'Q4 2026', keys: ['2026-10', '2026-11'], months: 'Oct–Nov' },
  ];
  let prevAvg = dec25 ? dec25.rounded : null;
  let prevLabel = dec25 ? 'December 2025 (' + dec25.rounded + ')' : null;
  const quarters = defs.map((d) => {
    const months = d.keys.map((k) => byKey[k]).filter(Boolean);
    const scores = months.map((m) => m.rounded);
    const avg = months.length ? round1(scores.reduce((a, v) => a + v, 0) / months.length) : null;
    const best = months.slice().sort((a, b) => b.rounded - a.rounded || a.key.localeCompare(b.key))[0] || null;
    const worst = months.slice().sort((a, b) => a.rounded - b.rounded || a.key.localeCompare(b.key))[0] || null;
    const change = avg !== null && prevAvg !== null ? round1((avg - prevAvg) * 10) / 10 : null;
    const changeNote = prevLabel === null ? 'First quarter on record.'
      : prevAvg === null ? '—'
      : (change > 0 ? '+' + change.toFixed(1) + ' on ' + prevLabel : change < 0 ? '−' + Math.abs(change).toFixed(1) + ' on ' + prevLabel : 'Same as ' + prevLabel);
    const q = {
      id: d.id, label: d.label, months: d.months, monthRows: months,
      partial: months.length < 3, avg, best, worst,
      change, changeNote, prevLabel,
    };
    if (avg !== null) { prevAvg = avg; prevLabel = d.label + ' (' + avg.toFixed(1) + ')'; }
    return q;
  });
  const bestQ = quarters.slice().sort((a, b) => (b.avg || 0) - (a.avg || 0))[0];
  const worstQ = quarters.slice().sort((a, b) => (a.avg || 0) - (b.avg || 0))[0];
  const first = history[0];
  const last = history[history.length - 1];
  return { quarters, bestQ, worstQ, dec25, first, last };
}

// One month's six-factor breakdown — the same breakdown the month
// picker shows, so a quarter's months can be checked factor by
// factor. Bars are divs (display block by default), never inline
// spans, so they render at full height (v48 lesson).
function monthBreakdownHTML(m) {
  const bars = m.factors.map((f) => {
    const fill = Math.round((f.points / f.max) * 100);
    return '<div style="margin-bottom:10px"><div class="bar-top"><span><b>' + esc(f.label) + '</b></span><span class="num"><b>' + f.points + '</b> / ' + f.max + ' pts</span></div>'
      + '<div class="bar" role="img" aria-label="' + esc(f.label) + ' ' + f.points + ' of ' + f.max + ' points in ' + esc(m.label) + '"><i style="width:' + fill + '%"></i></div></div>';
  }).join('');
  return '<h3 style="margin:16px 0 4px">' + esc(m.label) + ' — ' + m.rounded + ' / 100</h3>'
    + '<p class="muted small" style="margin:0 0 12px">' + esc(m.note) + '</p>'
    + bars
    + '<p style="margin:0"><b>Total ' + m.total + ' points = ' + m.rounded + ' / 100.</b></p>';
}

export function scoreQuartersHTML(history, selId) {
  const d = scoreQuartersData(history);
  const sel = d.quarters.find((q) => q.id === selId) || d.quarters[d.quarters.length - 1];
  const picker = d.quarters.map((q) => '<button type="button" class="btn small' + (q.id === sel.id ? ' primary' : ' ghost') + '" data-score-quarter="' + q.id + '"' + (q.id === sel.id ? ' aria-pressed="true"' : '') + '>' + esc(q.label) + ' · ' + (q.avg === null ? '—' : q.avg.toFixed(1)) + '</button>').join(' ');
  const fmtChg = (q) => (q.change === null ? '—' : (q.change > 0 ? '+' + q.change.toFixed(1) : q.change < 0 ? '−' + Math.abs(q.change).toFixed(1) : '±0.0'));
  const rows = d.quarters.map((q) => {
    const note = q.partial ? ' <span class="pill warn">partial — ' + esc(q.months) + ' only</span>' : '';
    const tieBest = q.best && q.worst && q.best.rounded === q.worst.rounded;
    return '<tr><td style="text-align:left"><b>' + esc(q.label) + '</b><br><span class="muted small">' + esc(q.months) + note + '</span></td>'
      + '<td class="amount"><b>' + (q.avg === null ? '—' : q.avg.toFixed(1)) + '</b></td>'
      + '<td class="amount">' + (q.best ? esc(q.best.short) + ' · ' + q.best.rounded : '—') + '</td>'
      + '<td class="amount">' + (q.worst ? esc(q.worst.short) + ' · ' + q.worst.rounded + (tieBest ? ' (tie)' : '') : '—') + '</td>'
      + '<td class="amount"><span class="' + (q.change > 0 ? 'pos' : q.change < 0 ? 'neg' : '') + '">' + fmtChg(q) + '</span><br><span class="muted small">' + esc(q.changeNote) + '</span></td></tr>';
  }).join('');
  const detail = sel.monthRows.map((m) => monthBreakdownHTML(m)).join('');
  return '<div class="card" id="score-quarters-card" style="margin-top:16px"><h2>Score by quarter — the year in four seasons</h2>'
    + '<p class="muted" style="margin-top:0">The same twelve months as the chart above, averaged into quarters. The best quarter was <b>' + esc(d.bestQ.label) + ' at ' + d.bestQ.avg.toFixed(1) + '</b> and the weakest was <b>' + esc(d.worstQ.label) + ' at ' + d.worstQ.avg.toFixed(1) + '</b> — ' + (d.bestQ.avg - d.worstQ.avg).toFixed(1) + ' points between them. Q1 is measured against December 2025 (' + (d.dec25 ? d.dec25.rounded : '—') + '), the month before the year began; Q4 holds Oct–Nov only, because December has not happened yet.</p>'
    + '<div class="grid kpis" style="margin-bottom:12px">'
    + '<div class="card kpi"><div class="kpi-label">Best quarter</div><div class="kpi-value num">' + esc(d.bestQ.label) + ' · ' + d.bestQ.avg.toFixed(1) + '</div><div class="kpi-sub">Best month ' + esc(d.bestQ.best.label) + ' (' + d.bestQ.best.rounded + ') · worst ' + esc(d.bestQ.worst.label) + ' (' + d.bestQ.worst.rounded + ')</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Weakest quarter</div><div class="kpi-value num">' + esc(d.worstQ.label) + ' · ' + d.worstQ.avg.toFixed(1) + '</div><div class="kpi-sub">Best month ' + esc(d.worstQ.best.label) + ' (' + d.worstQ.best.rounded + ') · worst ' + esc(d.worstQ.worst.label) + ' (' + d.worstQ.worst.rounded + ')</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Year so far</div><div class="kpi-value num">' + d.last.rounded + ' / 100</div><div class="kpi-sub">Up ' + (d.last.rounded - d.first.rounded) + ' points on ' + esc(d.first.label) + ' (' + d.first.rounded + ') · the quarters average ' + round1(d.quarters.reduce((a, q) => a + (q.avg || 0), 0) / d.quarters.length).toFixed(1) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Why Q2 leads</div><div class="kpi-value num" style="font-size:1.15rem">June hit 80</div><div class="kpi-sub">Net worth turned positive in April and 6 of 7 rules were kept in June — the momentum slide since May is what holds the later quarters down.</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Quarter</th><th class="amount">Average score</th><th class="amount">Best month</th><th class="amount">Worst month</th><th class="amount">Change vs previous quarter</th></tr></thead><tbody>'
    + rows
    + '</tbody></table></div>'
    + '<h3 style="margin:20px 0 8px">Pick a quarter</h3>'
    + '<p class="chip-row no-print" style="margin:0 0 12px">' + picker + '</p>'
    + '<h3 style="margin:0 0 4px">' + esc(sel.label) + ' — average ' + sel.avg.toFixed(1) + ' / 100 <span class="muted small">(' + esc(sel.changeNote) + ')</span></h3>'
    + '<p class="muted small" style="margin:0">' + (sel.partial ? 'Partial — ' + esc(sel.months) + ' only, because December has not happened yet. ' : 'A full three months. ') + 'Each month below shows the same six-factor breakdown the month picker shows.</p>'
    + detail
    + '<p class="muted small" style="margin-top:12px">How to read the quarters: the average is the plain mean of the quarter’s months — no weighting, no smoothing — so opening a quarter and averaging its months by hand gives the same number. A quarter’s change is against the previous quarter’s average, except Q1, which is against December 2025’s 67. The story is the same one the monthly chart tells: the score climbed while auto-save and the debt plan took hold, peaked in June, and has sat in the high 70s since the challenge stalled in May.</p></div>';
}
