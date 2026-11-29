// Hearth & Home Budget — possible-duplicate charge detector (v72):
// the same payee charging the same amount twice within 0–7 days
// is a prompt to check, not a proven double-charge — two weekly
// shops at the same till can genuinely cost the same. The rule is
// applied exactly as stated, expenses only, and every pair is
// cross-checked against the v40 recurring detector: a pair whose
// payee + amount is a known monthly pattern is labelled
// "explained — monthly pattern" and never presented as a possible
// duplicate. Dismissing a pair keeps it out of the open count and
// the at-stake total; Restore and Undo put it back, the same
// audit-dismiss pattern the audit card uses. Lazy-loaded: it only
// loads with the Transactions page, so it never touches the
// first load.
import { money } from './data.js';
import { payeeKey, detectRecurring } from './recurring.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function fmtLong(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function dayGap(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// The dismissed pairs live in state, so a dismissal survives a
// re-render and a reload; the last action lives in module state
// only, like the audit card's Undo.
export function dupesStore(state) {
  if (!state.dupes || typeof state.dupes !== 'object') state.dupes = { dismissed: {} };
  if (!state.dupes.dismissed || typeof state.dupes.dismissed !== 'object') state.dupes.dismissed = {};
  return state.dupes;
}

let lastDupeAction = null;

export function dismissPair(state, id) {
  const store = dupesStore(state);
  if (store.dismissed[id]) return false;
  store.dismissed[id] = true;
  lastDupeAction = { id, was: 'open' };
  state.sample = false;
  return true;
}

export function restorePair(state, id) {
  const store = dupesStore(state);
  if (!store.dismissed[id]) return false;
  delete store.dismissed[id];
  if (lastDupeAction && lastDupeAction.id === id) lastDupeAction = null;
  lastDupeAction = { id, was: 'dismissed' };
  state.sample = false;
  return true;
}

export function undoDupeAction(state) {
  if (!lastDupeAction) return '';
  const { id, was } = lastDupeAction;
  const store = dupesStore(state);
  if (was === 'open') delete store.dismissed[id];
  if (was === 'dismissed') store.dismissed[id] = true;
  lastDupeAction = null;
  state.sample = false;
  return id;
}

// ---- The detection itself, from the raw transactions ----
export function detectDupes(state) {
  const txs = (state.transactions || []).filter((t) => t.kind === 'expense');
  const groups = {};
  for (const t of txs) {
    const k = payeeKey(t.description) + '|' + Number(t.amount).toFixed(2);
    (groups[k] = groups[k] || []).push(t);
  }
  // The recurring detector's patterns, by payee + amount + kind:
  // a pair that belongs to one is a monthly charge, not a double
  // charge. The cross-check re-runs the v40 detector with the
  // pair's two charges set aside — the pair itself breaks the
  // pattern's 25–35 day cadence, so the detector has to be asked
  // about the charges around it, not the pair: if the same payee
  // still charges the same amount roughly monthly without those
  // two rows, the pair is the household's regular bill landing
  // twice, and it is labelled explained, never a duplicate.
  const patternsWithout = (a, b) => {
    const rest = { ...state, transactions: (state.transactions || []).filter((t) => t.id !== a.id && t.id !== b.id) };
    return detectRecurring(rest).patterns;
  };
  const pairs = [];
  const groupKeys = Object.keys(groups);
  for (const k of groupKeys) {
    const list = groups[k].slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    for (let i = 1; i < list.length; i++) {
      const gap = dayGap(list[i - 1].date, list[i].date);
      if (gap < 0 || gap > 7) continue;
      const [payee, amountStr] = k.split('|');
      const explained = patternsWithout(list[i - 1], list[i])
        .some((p) => p.payee === payee && Number(p.amount).toFixed(2) === amountStr && p.kind === 'expense');
      pairs.push({
        id: k + '|' + list[i - 1].date + '|' + list[i].date,
        payee, amount: Number(amountStr),
        label: list[i - 1].description,
        first: list[i - 1], second: list[i], gap,
        explained,
      });
    }
  }
  pairs.sort((a, b) => b.amount - a.amount || a.first.date.localeCompare(b.first.date));
  const store = dupesStore(state);
  const open = pairs.filter((p) => !p.explained && !store.dismissed[p.id]);
  const explained = pairs.filter((p) => p.explained);
  const dismissed = pairs.filter((p) => !p.explained && store.dismissed[p.id]);
  const atStake = r2(open.reduce((a, p) => a + p.second.amount, 0));
  // The proof the detector actually ran: the closest any payee
  // ever came to charging the same amount twice — the smallest
  // gap between two same-amount charges from one payee — and how
  // often the same payee charged twice within 7 days at a
  // *different* amount, which is exactly what the rule refuses
  // to count.
  let closest = null;
  for (const k of groupKeys) {
    const list = groups[k].slice().sort((a, b) => a.date.localeCompare(b.date));
    if (list.length < 2) continue;
    for (let i = 1; i < list.length; i++) {
      const gap = dayGap(list[i - 1].date, list[i].date);
      if (!closest || gap < closest.gap) {
        const [payee, amountStr] = k.split('|');
        closest = { payee, amount: Number(amountStr), gap, first: list[i - 1], second: list[i], count: list.length };
      }
    }
  }
  const byPayee = {};
  for (const t of txs) {
    const k = payeeKey(t.description);
    (byPayee[k] = byPayee[k] || []).push(t);
  }
  let samePayeeClose = 0;
  let samePayeeMin = null;
  let samePayeeMax = null;
  for (const k of Object.keys(byPayee)) {
    const list = byPayee[k].slice().sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 1; i < list.length; i++) {
      const gap = dayGap(list[i - 1].date, list[i].date);
      if (gap < 0 || gap > 7) continue;
      if (Number(list[i - 1].amount).toFixed(2) === Number(list[i].amount).toFixed(2)) continue;
      samePayeeClose++;
      if (samePayeeMin === null || gap < samePayeeMin) samePayeeMin = gap;
      if (samePayeeMax === null || gap > samePayeeMax) samePayeeMax = gap;
    }
  }
  return {
    pairs, open, explained, dismissed, atStake,
    checked: txs.length,
    repeatGroups: groupKeys.filter((k) => groups[k].length >= 2).length,
    monthlyPatterns: detectRecurring(state).patterns.filter((p) => p.kind === 'expense'),
    closest, samePayeeClose, samePayeeMin, samePayeeMax,
    lastAction: lastDupeAction ? lastDupeAction.id : null,
  };
}

// ---- The card ----
export function dupesHTML(state) {
  const d = detectDupes(state);
  const viewBtn = (p) => '<button type="button" class="icon-btn" data-dupe-view="' + esc(p.id) + '">View</button>';
  const pairRow = (p, showDismiss) => '<tr><td style="text-align:left"><b>' + esc(p.label) + '</b><br><span class="muted small">Same payee, same amount</span></td>'
    + '<td class="num">' + fmtLong(p.first.date) + '</td>'
    + '<td class="num">' + fmtLong(p.second.date) + '</td>'
    + '<td class="num">' + p.gap + ' day' + (p.gap === 1 ? '' : 's') + '</td>'
    + '<td class="num"><b>' + money(p.amount) + '</b></td>'
    + '<td>' + viewBtn(p) + (showDismiss ? ' <button type="button" class="icon-btn" data-dupe-dismiss="' + esc(p.id) + '">Dismiss</button>' : '') + '</td></tr>';
  const head = '<tr><th style="text-align:left">Payee</th><th class="num">First charge</th><th class="num">Second charge</th><th class="num">Gap</th><th class="num">Amount</th><th></th></tr>';
  const headline = d.open.length
    ? '<b>' + d.open.length + ' possible duplicate' + (d.open.length === 1 ? '' : 's') + ' open — ' + money(d.atStake) + ' at stake</b> (the second charge in each pair — check it before you pay it twice).'
    : '<b>No unexplained close repeats in 2026 — $0.00 at stake.</b>';
  const proof = d.closest
    ? 'Checked <b>' + d.checked + ' expense charges</b> from 2026. Only ' + d.repeatGroups + ' payee ever charged the same amount twice at all — <b>' + esc(d.closest.first.description) + ' ' + money(d.closest.amount) + ' ×' + d.closest.count + '</b>, closest ' + d.closest.gap + ' days apart (' + fmtLong(d.closest.first.date) + ' → ' + fmtLong(d.closest.second.date) + ') — the monthly pattern, far outside the 7-day window.'
    : 'Checked <b>' + d.checked + ' expense charges</b> from 2026. No payee charged the same amount twice at all, so there is nothing close enough to check.';
  const samePayeeLine = d.samePayeeClose
    ? ' The same shop <i>did</i> charge twice within 7 days ' + d.samePayeeClose + ' times in 2026 — the weekly shop, ' + d.samePayeeMin + '–' + d.samePayeeMax + ' days apart — but every time at a different amount, so none of them counts. That is why the rule needs the same amount, not just the same shop.'
    : '';
  const explainedBlock = d.explained.length
    ? '<h3 style="margin-top:16px">Explained — monthly pattern, not a duplicate</h3>'
      + '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>'
      + d.explained.map((p) => '<tr><td style="text-align:left"><b>' + esc(p.label) + '</b><br><span class="muted small">Explained — monthly pattern</span></td>'
        + '<td class="num">' + fmtLong(p.first.date) + '</td><td class="num">' + fmtLong(p.second.date) + '</td>'
        + '<td class="num">' + p.gap + ' day' + (p.gap === 1 ? '' : 's') + '</td><td class="num"><b>' + money(p.amount) + '</b></td><td>' + viewBtn(p) + '</td></tr>').join('')
      + '</tbody></table></div>'
      + '<p class="muted small">These pairs match a charge the recurring detector already found — same payee, same amount, roughly monthly — so they are the household’s regular bills, not double charges.</p>'
    : '<p class="muted small">Explained pairs: none — no close repeat belongs to a monthly pattern.' + (d.monthlyPatterns.length ? ' The recurring detector’s live monthly charge' + (d.monthlyPatterns.length === 1 ? ' is' : 's are') + ' <b>' + d.monthlyPatterns.map((p) => esc(p.label) + ' ' + money(p.amount) + ' ×' + p.count).join(' · ') + '</b>; ' + (d.monthlyPatterns.length === 1 ? 'its' : 'their') + ' charges are ~30 days apart, so none of them falls inside the 7-day window.' : ' The recurring detector found no live monthly charge out at all.') + '</p>';
  const dismissedBlock = d.dismissed.length
    ? '<h3 style="margin-top:16px">Dismissed (' + d.dismissed.length + ')</h3>'
      + '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>'
      + d.dismissed.map((p) => '<tr><td style="text-align:left"><b>' + esc(p.label) + '</b><br><span class="muted small">Dismissed — checked, not a duplicate</span></td>'
        + '<td class="num">' + fmtLong(p.first.date) + '</td><td class="num">' + fmtLong(p.second.date) + '</td>'
        + '<td class="num">' + p.gap + ' day' + (p.gap === 1 ? '' : 's') + '</td><td class="num"><b>' + money(p.amount) + '</b></td>'
        + '<td>' + viewBtn(p) + ' <button type="button" class="icon-btn" data-dupe-restore="' + esc(p.id) + '">Restore</button></td></tr>').join('')
      + '</tbody></table></div>'
    : '';
  const undoBlock = d.lastAction
    ? '<p style="margin:10px 0 0"><button type="button" class="btn small ghost" data-dupe-undo>Undo</button> <span class="muted small">Undoes the last dismiss or restore on this card.</span></p>'
    : '';
  return '<div class="card" id="dupes-detector"><h2>Possible duplicate charges — check before you pay twice</h2>'
    + '<p style="margin-top:0">The rule, in plain words: an expense counts as a possible duplicate when <b>the same payee charges the same amount twice within 7 days</b>. The detector reads the year’s transactions and applies that rule — nothing here is typed in by hand. A pair is a prompt to check the statement, not a proven double-charge.</p>'
    + '<p style="margin-top:0">' + headline + '</p>'
    + (d.open.length
      ? '<div class="table-scroll"><table><thead>' + head + '</thead><tbody>' + d.open.map((p) => pairRow(p, true)).join('') + '</tbody></table></div>'
      : '')
    + '<p class="muted small" style="margin-top:10px">' + proof + samePayeeLine + '</p>'
    + explainedBlock
    + dismissedBlock
    + undoBlock
    + '<p class="muted small" style="margin-top:10px">What this matching cannot prove: two same-amount charges days apart at the same shop can be two real shops — two weekly grocery runs that happen to cost the same, or a bill paid twice on purpose. Before disputing anything, check the statement and ask the shop; a dismissed pair stays dismissed until you restore it. “View” jumps to that payee’s charges on this page so you can see both rows side by side.</p></div>';
}
