// Hearth & Home Budget — backup & restore: the household's whole
// money file, out and back in again. Export writes every record the
// app holds — transactions, bills, goals, subscriptions, the lot —
// into one JSON file the household downloads and keeps wherever it
// likes. Import reads a file like that back, checks it is really a
// Hearth & Home backup (and that every transaction in it has a date,
// a kind and an amount above $0), and only then replaces the data on
// screen — a file that fails the check leaves the current data
// exactly as it was, and says why. Reset puts the sample household
// back, after a confirm, the same way the Dashboard's reset does.
// Every export, import and reset is written into the backup log, so
// the page can say when the last backup was made and how big it was.
// Lazy-loaded: it only loads when the Backup nav link is opened, so
// it never touches the first load.
import { todayISO, uid, backupStore, ensureV29 } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// How big a file is, in the words a household reads: bytes under a
// kilobyte, kilobytes above it.
export function backupSize(bytes) {
  const n = Math.max(0, Math.round(Number(bytes) || 0));
  return n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB';
}

// What a backup holds, section by section — counted live off the
// state, so the table can never disagree with the file the Export
// button downloads. The total is the same number the history log
// records for the export.
export function backupCounts(state) {
  const s = state || {};
  const n = (v) => (Array.isArray(v) ? v.length : 0);
  const fills = (s.envelopes && s.envelopes.fills && typeof s.envelopes.fills === 'object')
    ? Object.values(s.envelopes.fills).reduce((a, m) => a + (m && typeof m === 'object' ? Object.keys(m).length : 0), 0)
    : 0;
  const weeks = (s.challenges && s.challenges.fiftyTwo && Array.isArray(s.challenges.fiftyTwo.paid))
    ? s.challenges.fiftyTwo.paid.length : 0;
  const noSpendDays = (s.challenges && s.challenges.noSpend && typeof s.challenges.noSpend === 'object')
    ? Object.values(s.challenges.noSpend).reduce((a, d) => a + (Array.isArray(d) ? d.length : 0), 0)
    : 0;
  const rows = [
    ['Transactions', n(s.transactions)],
    ['Bills', n(s.bills)],
    ['Recurring rules', n(s.recurring)],
    ['Savings goals', n(s.goals)],
    ['Subscriptions', n(s.subscriptions)],
    ['Household members', n(s.allowances)],
    ['Debts', n(s.debts)],
    ['Grocery list items', s.grocery && Array.isArray(s.grocery.list) ? s.grocery.list.length : 0],
    ['Pantry items', s.grocery && Array.isArray(s.grocery.pantry) ? s.grocery.pantry.length : 0],
    ['52-week challenge weeks paid', weeks],
    ['No-spend days marked', noSpendDays],
    ['Cash envelope fills set by hand', fills],
    ['Auto-save rules', n(s.autosave)],
    ['House rules', n(s.houseRules)],
    ['Big purchases', n(s.bigbuys)],
    ['Weekly check-ins', n(s.checkins)],
    ['Money meetings held', s.meetings && typeof s.meetings === 'object' ? Object.keys(s.meetings).length : 0],
    ['Insurance policies', n(s.cover)],
    ['Negotiate wins logged', s.negotiate && Array.isArray(s.negotiate.wins) ? s.negotiate.wins.length : 0],
    ['Pinned timeline milestones', n(s.timelineMarks)],
  ];
  const total = rows.reduce((a, r) => a + r[1], 0);
  return { rows, total };
}

// The backup file itself: a wrapper that says what it is and when it
// was made, around the whole state. The wrapper is what Import checks
// first — a file from another app, or a half-saved download, fails
// there and never reaches the data.
export function buildBackupJSON(state) {
  const counts = backupCounts(state);
  const doc = {
    format: 'hearth-home-backup',
    version: 1,
    app: 'Hearth & Home Budget',
    exportedOn: todayISO(),
    records: counts.total,
    data: state,
  };
  return JSON.stringify(doc, null, 2);
}

// Read a backup file back. Returns { ok, data, error, counts,
// exportedOn, bytes }. A file that is not JSON, is not a backup, or
// holds a transaction without a date, a kind or an amount is refused
// with the reason — and the current data is untouched, because the
// caller only replaces state when ok is true. A bare state object
// (a file saved without the wrapper) is accepted too, as long as it
// carries its transactions. Missing sections are filled in from the
// sample defaults by ensureV29, so an older backup still opens.
export function validateBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not JSON — it may be a half-saved download. Export a fresh backup and try that file.' };
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'That file does not hold a backup — it should be one JSON object, not a list.' };
  }
  if (obj.format !== undefined && obj.format !== 'hearth-home-backup') {
    return { ok: false, error: 'That file is not a Hearth & Home backup — its format says "' + String(obj.format).slice(0, 40) + '".' };
  }
  const data = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) ? obj.data : obj;
  if (!Array.isArray(data.transactions)) {
    return { ok: false, error: 'That file holds no transactions — a backup always carries the transaction list.' };
  }
  for (let i = 0; i < data.transactions.length; i++) {
    const t = data.transactions[i];
    if (!t || typeof t !== 'object') return { ok: false, error: 'Transaction ' + (i + 1) + ' in the file is not a record at all.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''))) return { ok: false, error: 'Transaction ' + (i + 1) + ' has no usable date (' + String(t.date || 'missing') + ') — a backup needs a real date on every row.' };
    if (t.kind !== 'income' && t.kind !== 'expense') return { ok: false, error: 'Transaction ' + (i + 1) + ' is neither income nor an expense.' };
    if (!Number.isFinite(Number(t.amount)) || Number(t.amount) <= 0) return { ok: false, error: 'Transaction ' + (i + 1) + ' has no amount above $0.' };
    if (typeof t.description !== 'string' || !t.description.trim()) return { ok: false, error: 'Transaction ' + (i + 1) + ' has no description.' };
  }
  for (const key of ['bills', 'goals', 'subscriptions', 'allowances', 'debts', 'recurring']) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      return { ok: false, error: 'The file’s ' + key + ' should be a list, but it is not one.' };
    }
  }
  ensureV29(data);
  data.sample = false;
  const counts = backupCounts(data);
  return { ok: true, data, counts, exportedOn: typeof obj.exportedOn === 'string' ? obj.exportedOn : '', bytes: String(text).length };
}

// Write one line into the backup log — newest first, twenty kept.
export function logBackupEvent(state, kind, records, bytes, note) {
  const store = backupStore(state);
  store.entries.unshift({ id: uid('bk'), date: todayISO(), kind, records: Math.max(0, Math.round(Number(records) || 0)), bytes: Math.max(0, Math.round(Number(bytes) || 0)), note: String(note || '') });
  if (store.entries.length > 20) store.entries.length = 20;
  return store.entries[0];
}

export function renderBackup(state, root) {
  const counts = backupCounts(state);
  const json = buildBackupJSON(state);
  const bytes = json.length;
  const log = backupStore(state).entries;
  const last = log[0] || null;
  const kindLabel = (k) => k === 'export' ? 'Export' : k === 'import' ? 'Import' : k === 'reset' ? 'Reset to sample' : k;

  const countRows = counts.rows.map(([label, n]) => '<tr><td>' + esc(label) + '</td><td class="amount"><b>' + n + '</b></td></tr>').join('');
  const logRows = log.length
    ? log.map((e) => '<tr><td>' + esc(e.date) + '</td><td>' + esc(kindLabel(e.kind)) + '</td><td class="amount">' + e.records + '</td><td class="amount">' + esc(backupSize(e.bytes)) + '</td><td>' + esc(e.note) + '</td></tr>').join('')
    : '<tr><td colspan="5" class="muted">No backup yet — export one below and the first line appears here.</td></tr>';

  root.innerHTML =
    '<div class="page-head"><div><h1>Backup &amp; restore</h1><p class="muted">The household’s whole money file, out and back in again. A backup is one JSON file with every transaction, bill, goal and setting in it — download it, keep it somewhere safe, and bring it back any time. Nothing leaves this browser except the file you download.</p></div>'
    + '<div><button class="btn primary" data-bk-export>Download a backup (.json)</button></div></div>'
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi"><div class="kpi-label">Records in this backup</div><div class="kpi-value num">' + counts.total + '</div><div class="kpi-sub">' + counts.rows.length + ' sections — every transaction, bill, goal and setting the app holds</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Backup file size</div><div class="kpi-value num">' + esc(backupSize(bytes)) + '</div><div class="kpi-sub">One JSON file, named hearth-home-backup-' + todayISO() + '.json</div></div>'
    + '<div class="card kpi ' + (last ? 'good' : '') + '"><div class="kpi-label">Last backup</div><div class="kpi-value num">' + (last ? esc(last.date) : 'Never yet') + '</div><div class="kpi-sub">' + (last ? esc(kindLabel(last.kind)) + ' — ' + last.records + ' records, ' + esc(backupSize(last.bytes)) : 'Export one now and this card starts counting') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Where the file lives</div><div class="kpi-value num">Your device</div><div class="kpi-sub">The file is a download — the app keeps no copy on any server, because there is no server</div></div>'
    + '</div>'
    + '<div class="grid two-even">'
    + '<div class="card"><h2>What’s in the backup</h2><p class="muted small" style="margin-top:0">Counted live off the data on screen — the file the Export button downloads holds exactly these rows.</p><div class="table-scroll"><table><thead><tr><th>Section</th><th class="amount">Records</th></tr></thead><tbody>' + countRows + '<tr><td><b>Total</b></td><td class="amount"><b>' + counts.total + '</b></td></tr></tbody></table></div></div>'
    + '<div><div class="card" style="margin-bottom:16px"><h2>Export</h2><p class="muted" style="margin-top:0">One press downloads the whole household as a JSON file. Do it before a big change — a new phone, a reset, a month of edits you might want back.</p><p style="margin:0"><button class="btn primary" data-bk-export>Download a backup (.json)</button></p></div>'
    + '<div class="card" style="margin-bottom:16px"><h2>Import a backup</h2><p class="muted" style="margin-top:0">Pick a backup file made by this app. It is checked first — the file must be a Hearth &amp; Home backup, and every transaction in it must carry a date, a kind and an amount — and only then does it replace the data on screen. A file that fails the check leaves everything exactly as it was.</p><p style="margin:0"><label class="bk-file-label">Choose a backup file <input id="bk-file" type="file" accept="application/json,.json"></label></p><p class="form-error" id="bk-import-error" hidden></p></div>'
    + '<div class="card"><h2>Start again</h2><p class="muted" style="margin-top:0">Put the sample Hartono household back — every change you made goes away. Export a backup first if you want to keep what you have.</p><p style="margin:0"><button class="btn ghost" data-bk-reset>Reset to the sample household</button></p></div></div>'
    + '</div>'
    + '<div class="card" style="margin-top:16px"><h2>Backup history</h2><p class="muted small" style="margin-top:0">Every export, import and reset, newest first — the last twenty are kept.</p><div class="table-scroll"><table><thead><tr><th>Date</th><th>What</th><th class="amount">Records</th><th class="amount">Size</th><th>Note</th></tr></thead><tbody>' + logRows + '</tbody></table></div>'
    + (log.length ? '<p style="margin:12px 0 0"><button class="btn small ghost" data-bk-clear-log>Clear this history</button> <span class="muted small">The backups you downloaded stay downloaded — only the list here goes.</span></p>' : '')
    + '</div>'
    + '<p class="muted small" style="margin-top:12px">A backup is a planning file, not a bank statement — it holds what the household typed in, nothing it did not. Keep the file somewhere only the household can reach it: anyone holding it can read every transaction in it.</p>';
}
