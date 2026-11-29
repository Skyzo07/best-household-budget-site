// Hearth & Home Budget — audit history (v45): every run of the
// monthly audit, on record. The current run seeds the log the
// first time the audit page opens with an empty history (score,
// date, open findings, money at stake), and every Re-run appends
// a new entry — the findings themselves are never stored, only
// which ones were open that run, so a later run can say exactly
// what was on the table. Dismissing or marking a finding done and
// re-running moves the next run's score exactly as the audit
// arithmetic says (100 minus the open findings' money at stake as
// a share of a year's income), because every entry is the live
// auditFindings() result of that moment. The chart is the
// score-over-runs line, pinned to a fixed height. Lazy-loaded with
// the Monthly audit page, so it never touches the first load.
import { money, auditStore, saveState, todayISO } from './data.js';
import { drawScoreLine } from './charts.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// The history log, held on the audit's own store so it persists
// with the rest of the household's records. Entries are trimmed
// to what the page needs: date, score, open count, money at stake,
// and the open findings' ids and titles for the per-run detail.
export function auditHistoryStore(state) {
  const store = auditStore(state);
  if (!Array.isArray(store.history)) store.history = [];
  store.history = store.history.filter((e) => e && typeof e.date === 'string' && typeof e.score === 'number');
  for (const e of store.history) {
    if (typeof e.open !== 'number' || e.open < 0) e.open = 0;
    if (typeof e.atStake !== 'number' || e.atStake < 0) e.atStake = 0;
    if (!Array.isArray(e.findings)) e.findings = [];
    e.findings = e.findings.filter((f) => f && typeof f.id === 'string' && typeof f.title === 'string');
  }
  return store.history;
}

function auditRunEntry(audit) {
  return {
    date: todayISO(),
    score: audit.score,
    open: audit.open.length,
    atStake: audit.atStake,
    findings: audit.open.map((f) => ({ id: f.id, title: f.title })),
  };
}

// Seed the log with the run on screen, the first time the audit
// page opens with no history at all. Returns true when it seeded.
export function seedAuditHistory(state, audit) {
  const h = auditHistoryStore(state);
  if (h.length) return false;
  h.push(auditRunEntry(audit));
  saveState(state);
  return true;
}

// Append the run on screen — called by Re-run, and only by Re-run,
// so one entry means one audit run, never a page open. The detail
// follows the newest run: a re-run is made to be looked at.
export function appendAuditRun(state, audit) {
  const h = auditHistoryStore(state);
  h.push(auditRunEntry(audit));
  selectedRun = -1;
  saveState(state);
  return h.length;
}

// Which run's detail is open below the table. Module state only —
// it is a view choice, not a household record. -1 means the latest
// run, which is the one the page just computed.
let selectedRun = -1;
export function selectedAuditRun() { return selectedRun; }
export function setSelectedAuditRun(i) { selectedRun = Number(i); }

export function drawAuditHistoryChart(state, root) {
  const canvas = root.querySelector('#chart-audit-history');
  if (!canvas) return;
  const h = auditHistoryStore(state);
  const pts = h.map((e, i) => ({ key: e.date + '-' + i, label: fmtShort(e.date), value: e.score }));
  drawScoreLine(canvas, pts, {});
}

export function auditHistoryHTML(state, audit) {
  const h = auditHistoryStore(state);
  if (!h.length) return '';
  const sel = selectedRun < 0 || selectedRun >= h.length ? h.length - 1 : selectedRun;
  const selEntry = h[sel];
  const rows = h.map((e, i) => {
    const isSel = i === sel;
    return '<tr' + (isSel ? ' style="background:var(--surface-muted, #f2f5f2)"' : '') + '><td><b>' + esc(fmtLong(e.date)) + '</b></td>'
      + '<td class="amount"><b>' + e.score + ' / 100</b></td>'
      + '<td class="amount">' + e.open + ' open</td>'
      + '<td class="amount">' + money(e.atStake) + '</td>'
      + '<td><button type="button" class="btn small' + (isSel ? ' primary' : ' ghost') + '" data-audit-history-run="' + i + '">' + (isSel ? 'Showing' : 'Detail') + '</button></td></tr>';
  }).join('');
  const detail = selEntry.findings.length
    ? '<ul>' + selEntry.findings.map((f) => '<li><b>' + esc(f.title) + '</b></li>').join('') + '</ul>'
    : '<p class="empty">Nothing was open on that run — a clean audit.</p>';
  const best = h.reduce((b, e) => (e.score > b.score ? e : b), h[0]);
  const first = h[0];
  const move = h.length > 1 ? (selEntry.score - first.score) : 0;
  return '<div class="card" id="audit-history" style="margin-top:16px"><h2>Audit history — every run on record</h2>'
    + '<p class="muted small" style="margin-top:0">' + h.length + ' run' + (h.length === 1 ? '' : 's') + ' on record, from ' + esc(fmtLong(first.date)) + ' to ' + esc(fmtLong(h[h.length - 1].date)) + '. Best score so far ' + best.score + ' / 100 (' + esc(fmtLong(best.date)) + ').' + (h.length > 1 ? ' The run below is ' + (move > 0 ? '+' + move : String(move)) + ' points on the first run.' : ' Re-run the audit and the new run lands here, next to this one.') + '</p>'
    + '<canvas id="chart-audit-history" class="chart" style="height:180px" role="img" aria-label="Audit score over runs"></canvas>'
    + '<div class="table-scroll"><table><thead><tr><th>Run</th><th class="amount">Score</th><th class="amount">Open findings</th><th class="amount">Money at stake</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
    + '<h3 style="margin:16px 0 8px">What was open on the ' + esc(fmtLong(selEntry.date)) + ' run (' + selEntry.score + ' / 100)</h3>'
    + detail
    + '<p class="muted small">How a run is scored: 100 minus the open findings’ money at stake as a share of a year’s income (' + money(audit ? audit.yearIncome : 70200) + ' here — the audit’s own year-income figure, read live on the run). Mark a finding done or dismiss it and the next run’s score rises by exactly that finding’s share — nothing is ever re-scored by hand.</p></div>';
}
