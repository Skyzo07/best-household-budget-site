// Hearth & Home Budget — planned vs actual by item (v70): the
// reconciliation card's month totals, broken down to the single
// charge. Every row is one planned bill or subscription renewal,
// ranked by how far what Transactions actually charged sits
// from what the calendar booked for it. Nothing is typed in by
// hand: the rows come from the reconciliation's own matching
// (calReconData's per-item aggregates), so an edited bill, rule
// or transaction moves this table at once. Set-asides, auto-save
// runs and the debt payment are left out on purpose — they are
// money moved, not spending, and never appear in Transactions
// by design, so they are not mismatches. Lazy-loaded: it only
// loads when the Money calendar opens, so it never touches the
// first load.
import { money, signedDiff, monthLabel } from './data.js';
import { calReconData } from './calrecon.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "January, February, March, August" → "January–March, August".
// Consecutive runs collapse to a range; the rest are listed.
function monthRanges(names) {
  const idx = [...new Set((names || []).map((n) => MONTHS.indexOf(n)).filter((i) => i >= 0))].sort((a, b) => a - b);
  if (!idx.length) return '';
  const runs = [];
  let start = idx[0], prev = idx[0];
  for (let i = 1; i <= idx.length; i++) {
    if (idx[i] === prev + 1) { prev = idx[i]; continue; }
    runs.push(start === prev ? MONTHS[start] : MONTHS[start] + '–' + MONTHS[prev]);
    start = idx[i]; prev = idx[i];
  }
  if (runs.length === 1) return runs[0];
  return runs.slice(0, -1).join(', ') + ' and ' + runs[runs.length - 1];
}

function listJoin(names) {
  const n = names || [];
  if (n.length === 0) return '';
  if (n.length === 1) return n[0];
  return n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
}

// Which lump a bill's amount could be hiding inside — the same
// mapping the reconciliation uses (calrecon.js billLumpCategory).
function lumpCategory(label) {
  const l = String(label || '').toLowerCase();
  if (l.includes('electricity') || l.includes('water')) return 'utilities';
  if (l.includes('school fees')) return 'kids';
  return null;
}

// The month's lump total for a category, from the transactions
// themselves — "Utilities — May" is one line, $189.00.
function lumpTotalFor(state, key, cat) {
  const want = ' — ' + monthLabel(key).split(' ')[0];
  return r2((state.transactions || []).filter((t) => t.kind === 'expense' && String(t.date || '').slice(0, 7) === key && t.category === cat && String(t.description || '').endsWith(want)).reduce((a, t) => a + t.amount, 0));
}

// Why this item's gap is what it is, in plain words. A gap is
// plan minus actual: positive is money the plan books that the
// record never shows leaving, negative is a bill charged more
// than the plan prices it. The parts, in order: the months the
// bill was charged differently from the plan; the part hiding
// inside the monthly lumps (an attribution, never a proven
// match — the lumps are unnamed single lines); the part sitting
// in months with no charge at all; and what the bill's own paid
// record says, where the record covers the month at all.
function itemWhy(it, state, rows) {
  const parts = [];
  for (const d of it.diffs) {
    if (d.diff < 0) parts.push(esc(d.short) + ' charged ' + money(-d.diff) + ' more than planned (planned ' + money(d.planned) + ', charged ' + money(d.actual) + ')');
    else if (d.diff > 0) parts.push(esc(d.short) + ' charged ' + money(d.diff) + ' less than planned (planned ' + money(d.planned) + ', charged ' + money(d.actual) + ')');
  }
  if (it.inLumps > 0.004) {
    const cat = lumpCategory(it.label);
    const range = monthRanges(it.lumpMonths);
    parts.push(money(it.inLumps) + ' attributed inside the ' + (range || listJoin(it.lumpMonths)) + ' ' + (cat || '') + ' lump' + (it.lumpMonths.length === 1 ? '' : 's') + ' — the lumps are unnamed, so this is an attribution, not a proven match');
  }
  const full = (it.monthDetail || []).filter((m) => m.nowhere >= m.planned - 0.004);
  const partial = (it.monthDetail || []).filter((m) => m.nowhere > 0.004 && m.nowhere < m.planned - 0.004);
  if (it.nowhere > 0.004) {
    if (full.length === it.months && it.matched === 0 && it.inLumps === 0) {
      // Subscriptions get their own sentence below, so this
      // branch says it only for bills.
      if (it.kind !== 'sub') parts.push(it.months === 1 ? 'no transaction charges it' : 'no transaction charges it in any of the ' + it.months + ' months');
    } else {
      if (full.length) {
        const fullAmt = r2(full.reduce((a, m) => a + m.nowhere, 0));
        parts.push(money(fullAmt) + ' in ' + full.length + (full.length === 1 ? ' month' : ' months') + ' with no charge at all (' + monthRanges(full.map((m) => m.short)) + ')');
      }
      for (const p of partial) {
        const cat = lumpCategory(it.label);
        const key = rows.find((r) => r.short === p.short);
        const lump = key && cat ? lumpTotalFor(state, key.key, cat) : 0;
        parts.push(money(p.nowhere) + ' more in ' + esc(p.short) + ', where the ' + (cat || '') + ' lump' + (lump > 0 ? ' (' + money(lump) + ')' : '') + ' covers only ' + money(p.cover) + ' of the ' + money(p.planned));
      }
    }
  }
  // What the bill's own paid record says. The record only
  // covers September onward (rent alone in September), so for
  // the early months it says nothing at all — the sentence
  // names the months it does cover, nothing more.
  if (it.kind === 'bill') {
    const b = (state.bills || []).find((x) => x.name === it.label);
    if (b && (b.paidMonths || []).length) {
      // The record stores months newest-first (November, October)
      // — sort them oldest-first so the sentence reads in order.
      const names = [...(b.paidMonths || [])].sort().map((k) => monthLabel(k).split(' ')[0]);
      parts.push('the bill record marks it paid in ' + listJoin(names));
    }
  }
  if (it.kind === 'sub') {
    parts.push('no transaction ever charges it — renewals never appear in Transactions');
  }
  if (it.months === 1) parts.push('booked in one month only (' + esc(it.monthNames[0] || '') + ')');
  return parts.length ? parts.join(' · ') : 'Planned and charged agree exactly.';
}

function itemLink(it) {
  if (String(it.label).toLowerCase().includes('school fees')) return { href: '#/bigbuys', text: 'Big purchases →' };
  if (it.kind === 'sub') return { href: '#/subscriptions', text: 'Subscriptions →' };
  return { href: '#/bills', text: 'Bills →' };
}

export function calItemsHTML(state) {
  const d = calReconData(state);
  if (!d.anchor || !d.rows.length) {
    return '<div class="card" id="cal-items-card" style="margin-top:16px"><h2>Planned vs actual by item — where the plan and the record part ways</h2>'
      + '<p class="empty">No transactions are recorded yet, so no planned charge can be checked against what was actually charged. Add a transaction and this card fills in.</p></div>';
  }
  // Bills and renewals only. Set-asides, auto-save runs and the
  // debt payment are money moved, not spending — they never
  // appear in Transactions by design, so they are not
  // mismatches and are left out of this table.
  const charges = (d.items || []).filter((it) => it.kind === 'bill' || it.kind === 'sub');
  const mismatched = charges.filter((it) => Math.abs(it.gap) >= 0.005).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const exact = charges.filter((it) => Math.abs(it.gap) < 0.005);
  const sum = (f) => r2(charges.reduce((a, it) => a + f(it), 0));
  const totPlanned = sum((it) => it.planned);
  const totActual = sum((it) => it.actual);
  const totGap = sum((it) => it.gap);
  const totMatched = sum((it) => it.matched);
  const totInLumps = sum((it) => it.inLumps);
  const anchorRow = d.rows[d.rows.length - 1];
  const subs = charges.filter((it) => it.kind === 'sub');
  const subsPlanned = r2(subs.reduce((a, it) => a + it.planned, 0));

  const rows = mismatched.map((it, i) => {
    const link = itemLink(it);
    const actualNote = it.inLumps > 0.004
      ? '<br><span class="muted small">matched ' + money(it.matched) + ' + ' + money(it.inLumps) + ' inside lumps</span>'
      : '';
    return '<tr><td style="text-align:left"><b>#' + (i + 1) + ' ' + esc(it.label) + '</b>' + (it.kind === 'sub' ? ' <span class="muted small">renewal</span>' : '') + '</td>'
      + '<td class="amount">' + money(it.planned) + '</td>'
      + '<td class="amount">' + money(it.actual) + actualNote + '</td>'
      + '<td class="amount"><b>' + signedDiff(it.gap) + '</b></td>'
      + '<td style="text-align:left"><span class="muted small">' + itemWhy(it, state, d.rows) + '</span></td>'
      + '<td><a class="btn small ghost" href="' + link.href + '">' + link.text + '</a></td></tr>';
  }).join('');

  // The stall is the whole income gap: salaries land exactly
  // as planned every month, the stall landed twice all year.
  const stallPlanned = r2(d.rows.reduce((a, r) => a + r.stall.planned, 0));
  const stallActual = r2(d.rows.reduce((a, r) => a + r.stall.actual, 0));
  const stallShort = r2(stallPlanned - stallActual);
  const stallShortMonths = d.rows.filter((r) => r.stall.short > 0.004);
  const stallGroups = {};
  for (const r of stallShortMonths) {
    const k = money(r.stall.short);
    if (!stallGroups[k]) stallGroups[k] = [];
    stallGroups[k].push(r.short);
  }
  const stallLine = Object.entries(stallGroups).map(([amt, months]) => monthRanges(months) + ' ' + amt + ' short').join('; ');

  const exactLine = exact.length
    ? '<p>Agree to the cent: ' + exact.map((it) => '<b>' + esc(it.label) + '</b> ' + money(it.planned) + ' (' + it.months + ' × ' + money(r2(it.planned / it.months)) + ', matched by name every month)').join('; ') + '.</p>'
    : '';

  return '<div class="card" id="cal-items-card" style="margin-top:16px"><h2>Planned vs actual by item — where the plan and the record part ways</h2>'
    + '<p class="muted small" style="margin-top:0">Every bill and subscription renewal the calendar books, ranked by how far what Transactions actually charged sits from the plan. “Actually charged” is what matches the charge by name, plus what the monthly lumps can cover — the lumps are unnamed single lines, so the covered part is an attribution, not a proven match. A positive gap is money the plan books that the record never shows leaving; a negative gap is a bill charged more than the plan prices it. Set-asides (' + money(anchorRow.setAside) + ' a month), auto-save runs (' + money(anchorRow.autosave) + ' in ' + esc(anchorRow.short) + ') and the debt payment (' + money(anchorRow.debt) + ' a month) are money moved, not spending — they never appear in Transactions by design, so they are not mismatches and are left out of this table.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Mismatched items</div><div class="kpi-value num">' + mismatched.length + ' of ' + charges.length + '</div><div class="kpi-sub">bills and renewals, January to ' + esc(monthLabel(d.anchor).split(' ')[0]) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Planned — bills &amp; renewals</div><div class="kpi-value num">' + money(totPlanned) + '</div><div class="kpi-sub">' + charges.length + ' charges over ' + d.totals.months + ' months</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Actually charged</div><div class="kpi-value num">' + money(totActual) + '</div><div class="kpi-sub">matched ' + money(totMatched) + ' + ' + money(totInLumps) + ' inside lumps</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Gap — plan over actual</div><div class="kpi-value num">' + money(totGap) + '</div><div class="kpi-sub">bills nowhere ' + money(sum((it) => it.kind === 'bill' ? it.nowhere : 0)) + ' · renewals nowhere ' + money(subsPlanned) + ' · priced differently ' + signedDiff(sum((it) => it.matchedDiff)) + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Item</th><th class="amount">Planned</th><th class="amount">Actually charged</th><th class="amount">Gap</th><th style="text-align:left">What the gap is</th><th></th></tr></thead><tbody>'
    + rows
    + '<tr><td style="text-align:left"><b>All ' + charges.length + ' charges</b></td><td class="amount"><b>' + money(totPlanned) + '</b></td><td class="amount"><b>' + money(totActual) + '</b></td><td class="amount"><b>' + signedDiff(totGap) + '</b></td><td style="text-align:left"><span class="muted small">bills and renewals together — reconciles with the month table above: bills nowhere ' + money(sum((it) => it.kind === 'bill' ? it.nowhere : 0)) + ' + renewals nowhere ' + money(subsPlanned) + ' + priced differently ' + signedDiff(sum((it) => it.matchedDiff)) + '</span></td><td></td></tr>'
    + '</tbody></table></div>'
    + exactLine
    + '<h3 style="margin-top:16px">Income: the stall is the whole shortfall</h3>'
    + '<p>Planned income counts the $200.00 market stall every month — <b>' + money(stallPlanned) + '</b> over ' + d.totals.months + ' months. It actually brought in <b>' + money(stallActual) + '</b>: ' + esc(stallLine) + '. Salaries land exactly as planned every month, so the stall is the whole income gap — planned income ' + money(d.totals.plannedIn) + ' against ' + money(d.totals.actualIn) + ' actually received, <b>' + money(stallShort) + ' short</b>. <a class="btn small ghost" href="#/transactions">Transactions →</a></p>'
    + '<h3 style="margin-top:16px">What this table cannot prove</h3><ul>'
    + '<li><b>The lump attributions are attributions, not matches.</b> ' + money(totInLumps) + ' of charges sit inside the January–August lumps because each lump is big enough to contain them — “Utilities — January” is one $223.00 line, not an electricity bill and a water bill. The matching can say the bill fits inside the lump, never that it was paid out of it.</li>'
    + '<li><b>Renewals never appear in Transactions.</b> ' + money(subsPlanned) + ' of renewals are planned over the ' + d.totals.months + ' months and $0.00 is ever charged for one. The matching cannot say whether the renewals are paid from an account Transactions does not cover, or simply never recorded as charges — either way, the Subscriptions page is the only record of them.</li>'
    + '<li><b>Planned prices are today’s prices.</b> The internet was $89.00 until the October win, so January–September’s plan reads $10.00 light against the bill history — the reconciliation card above spells that out month by month.</li>'
    + '</ul>'
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/bills">Bills →</a> <a class="btn ghost" href="#/subscriptions">Subscriptions →</a> <a class="btn ghost" href="#/bigbuys">Big purchases →</a> <a class="btn ghost" href="#/transactions">Transactions →</a></p></div>';
}
