// Hearth & Home Budget — auto-save, rule by rule (v60): the four
// auto-save rules split apart, on the Savings challenges page,
// underneath the 2027 projection (v44) that already totals them.
// The projection table shows each rule's 2027 figure beside its
// 2026 actual, but it never says which rule did the heavy lifting,
// which one fell behind, or what November looked like rule by
// rule — this card is that split. Every figure is read live off
// the rule records themselves, through the same projection2027()
// the card above uses, so the two can never disagree: a fixed
// rule's 2026 actual is its runs times its amount, the round-up
// rule's is its monthly ledger added up, and a fixed rule's 2027
// projection is its amount times twelve runs. The story the split
// tells is the washing-machine rule: the other two payday rules
// ran all eleven months of 2026, the washer rule ran only three
// times, so its 2027 projection ($960) is four times its 2026
// actual ($240) — a full year at its monthly rhythm, not a repeat
// of a part-year. One honest limit, stated on the card: the
// monthly ledgers record only November for the payday rules (and
// September for the round-ups), so the 2026 actuals are runs times
// amount, not dated month-by-month records — the card draws no
// per-month chart for a rule, because the record does not date
// the washer rule's three runs beyond November. Imported by
// savings.js, which is lazy-loaded itself, so this never touches
// the first load. It imports only data.js and autosave2027.js —
// never autosave.js, which imports savings.js, so there is no
// import cycle.
import { autosaveStore, money, monthLabel } from './data.js';
import { projection2027 } from './autosave2027.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The rule the picker is showing. Module state, like the other
// pickers — it survives a re-render. It opens on the washing
// machine rule, the one with the story: three runs in 2026
// against eleven for the other payday rules.
let pickedRule = 'as-washer';

export function setAutosaveRulePick(id) { pickedRule = id || ''; }
export function getAutosaveRulePick() { return pickedRule; }

function destName(state, row) {
  if (row.destKind === 'goal') {
    const g = (state.goals || []).find((x) => x.id === row.destId);
    return g ? g.name : 'a savings goal that no longer exists';
  }
  if (row.destKind === 'bigbuy') {
    const b = (state.bigbuys || []).find((x) => x.id === row.destId);
    return b ? b.name + ' pot' : 'a big purchase that no longer exists';
  }
  return '—';
}

function destNow(state, row) {
  if (row.destKind === 'goal') {
    const g = (state.goals || []).find((x) => x.id === row.destId);
    return g ? { saved: r2(Number(g.saved) || 0), target: r2(Number(g.target) || 0) } : null;
  }
  if (row.destKind === 'bigbuy') {
    const b = (state.bigbuys || []).find((x) => x.id === row.destId);
    return b ? { saved: r2(Number(b.saved) || 0), target: r2(Number(b.cost) || 0) } : null;
  }
  return null;
}

// One row per rule: the 2026 actual, its share of the year's
// auto-save, what it moved in the current month, and its 2027
// projection — all from the same projection2027() the card above
// reads, plus the destination the money lands in and the months
// the rule's own ledger actually records.
export function autosaveRuleData(state) {
  const p = projection2027(state);
  const rules = autosaveStore(state);
  const rows = p.rows.map((row) => {
    const rec = rules.find((r) => r.id === row.id) || {};
    const ledger = (rec.monthly && typeof rec.monthly === 'object') ? rec.monthly : {};
    const ledgerMonths = Object.keys(ledger).sort();
    const dest = destName(state, row);
    const now = destNow(state, row);
    // A fixed rule that ran every month so far would have moved
    // its amount once a month for each month of the year to date.
    // Eleven months have passed (January to November), so a
    // full-year-at-rhythm figure is amount × 11 — the washer
    // rule's shortfall against it is the gap this card names.
    const monthsElapsed = Number(state.currentMonth.slice(5, 7));
    const fullRhythm = row.kind === 'fixed' ? r2(row.amount * monthsElapsed) : null;
    const shortfall = fullRhythm === null ? null : r2(fullRhythm - row.moved2026);
    return {
      id: row.id, name: row.name, kind: row.kind, active: row.active,
      amount: row.amount, runs: row.runs, moved2026: row.moved2026,
      movedMonth: row.movedMonth, projected: row.projected,
      basis: row.basis, lastAmount: row.lastAmount,
      dest, destKind: row.destKind, now,
      share: p.actual2026 > 0 ? (row.moved2026 / p.actual2026 * 100) : 0,
      ledgerMonths, fullRhythm, shortfall,
    };
  });
  const biggest = rows.slice().sort((a, b) => b.moved2026 - a.moved2026)[0] || null;
  const roundup = rows.find((r) => r.kind === 'roundup') || null;
  const laggard = rows.filter((r) => r.kind === 'fixed').slice().sort((a, b) => (a.shortfall || 0) - (b.shortfall || 0)).pop() || null;
  return {
    rows, biggest, roundup, laggard,
    actual2026: p.actual2026, total2027: p.total2027,
    movedMonth: p.movedMonth, diff: p.diff, diffPct: p.diffPct,
    key: p.key, monthsElapsed: Number(state.currentMonth.slice(5, 7)),
  };
}

export function autosaveRuleHTML(state) {
  const d = autosaveRuleData(state);
  const sel = d.rows.some((r) => r.id === pickedRule) ? pickedRule : (d.laggard ? d.laggard.id : '');
  const picked = sel ? d.rows.find((r) => r.id === sel) : null;
  const picker = d.rows.map((r) => '<button type="button" class="btn small' + (r.id === sel ? '' : ' ghost') + '" data-asr-rule="' + r.id + '">' + esc(r.name.replace(/^Payday: /, '').replace(/^Round-ups to the /, 'Round-ups · ')) + '</button>').join(' ');
  const tableRows = d.rows.map((r) => {
    const projCell = r.projected === null
      ? '<span class="muted">— no projection</span>'
      : '<b>' + money(r.projected) + '</b>';
    const shareCell = r.moved2026 > 0 ? r.share.toFixed(1) + '%' : '0.0%';
    return '<tr><td style="text-align:left"><b>' + esc(r.name) + '</b>' + (r.active ? '' : ' <span class="pill over">Paused</span>') + '<span class="muted small" style="display:block">into ' + esc(r.dest) + '</span></td>'
      + '<td class="amount">' + (r.kind === 'fixed' ? r.runs + ' runs' : r.runs + ' sweep' + (r.runs === 1 ? '' : 's')) + '</td>'
      + '<td class="amount"><b>' + money(r.moved2026) + '</b></td>'
      + '<td class="amount">' + shareCell + '</td>'
      + '<td class="amount">' + money(r.movedMonth) + '</td>'
      + '<td class="amount">' + projCell + '</td>'
      + '<td><button type="button" class="btn small ghost" data-asr-rule="' + r.id + '">View</button></td></tr>';
  }).join('');
  const detail = picked ? (() => {
    const now = picked.now;
    const nowLine = now
      ? 'The ' + esc(picked.dest) + ' now holds <b>' + money(now.saved) + '</b> of its ' + money(now.target) + ' target.'
      : 'Its destination no longer exists, so the rule has nowhere to land.';
    let story = '';
    if (picked.kind === 'roundup') {
      story = 'The round-up rule has no fixed amount, so it has no 2027 projection — the card above says so too, and no number is invented here. Its one sweep so far was September’s <b>' + money(picked.moved2026) + '</b> into the holiday fund; October’s round-ups went to the round-up pot instead, because the pot was swept first that month, and November’s round-ups have not been swept yet — the rule moves them on 30 November, the last day of the month, unless the pot gets there first. The same cents are never saved twice.';
    } else if (picked.shortfall > 0) {
      story = 'This is the rule that fell behind. The other two payday rules ran all <b>' + d.monthsElapsed + ' months</b> of 2026 so far; this one ran only <b>' + picked.runs + ' times</b>, so it moved <b>' + money(picked.moved2026) + '</b> where a full year at its rhythm would have moved <b>' + money(picked.fullRhythm) + '</b> — <b>' + money(picked.shortfall) + ' short</b>. Its 2027 projection, <b>' + money(picked.projected) + '</b>, is a full twelve months at ' + money(picked.amount) + ' a month, which is why it is ' + (picked.moved2026 > 0 ? (picked.projected / picked.moved2026).toFixed(1) + '×' : 'far ahead of') + ' its 2026 actual: 2027 assumes it runs every month, and 2026 did not. '
        + (picked.id === 'as-washer' && now && now.saved === picked.moved2026
          ? 'Every cent in the washing-machine pot came from this rule — the pot holds ' + money(now.saved) + ' of the ' + money(now.target) + ' machine, and all ' + money(now.saved) + ' of it is the rule’s three runs.'
          : '');
    } else {
      story = 'This rule has not missed a month: <b>' + picked.runs + ' runs</b> in ' + d.monthsElapsed + ' months, <b>' + money(picked.moved2026) + '</b> moved, and its 2027 projection of <b>' + money(picked.projected) + '</b> is just twelve more months at the same ' + money(picked.amount) + ' a month — ' + money(picked.projected - picked.moved2026) + ' more than 2026, because 2027 has twelve paydays and 2026 has had eleven so far.';
    }
    const ledgerLine = picked.ledgerMonths.length
      ? 'The rule’s own monthly ledger records ' + picked.ledgerMonths.map((k) => monthLabel(k)).join(', ') + ' — ' + (picked.kind === 'roundup' ? 'September’s sweep is the only dated run; the months the pot swept first left nothing for the rule.' : 'November’s ' + money(picked.movedMonth) + ' is in it, and the earlier months are counted in the ' + picked.runs + ' runs, not dated one by one.')
      : 'The rule’s monthly ledger records no month at all — its ' + picked.runs + ' runs are counted, not dated.';
    return '<div class="card" style="margin-top:12px"><h3>' + esc(picked.name) + '</h3>'
      + '<p style="margin-top:0">' + story + '</p>'
      + '<p>' + nowLine + ' In ' + monthLabel(d.key) + ' it moved <b>' + money(picked.movedMonth) + '</b>.'
      + (picked.projected === null ? ' No 2027 projection: the sweep follows what the household actually spends.' : ' Projected for 2027: <b>' + money(picked.projected) + '</b> — ' + esc(picked.basis))
      + '</p>'
      + '<p class="muted small" style="margin-bottom:0">' + ledgerLine + '</p></div>';
  })() : '';
  return '<div class="card" id="autosave-rule-card" style="margin-top:16px"><h2>Auto-save, rule by rule</h2>'
    + '<p class="muted small" style="margin-top:0">The same four rules the projection above totals — split apart, so the heavy lifter and the one that fell behind are both visible. The 2026 actuals are the rules’ own records: a fixed rule’s runs times its amount, the round-up rule’s monthly ledger added up. The monthly ledgers record only November for the payday rules (and September for the round-ups), so no per-month chart is drawn here — the record does not date the washing-machine rule’s three runs beyond November, and a chart would be guessing.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi good"><div class="kpi-label">Biggest rule · 2026</div><div class="kpi-value num">' + money(d.biggest.moved2026) + '</div><div class="kpi-sub">' + esc(d.biggest.name) + ' — ' + d.biggest.share.toFixed(1) + '% of the ' + money(d.actual2026) + ' auto-saved</div></div>'
    + '<div class="card kpi"><div class="kpi-label">The gap · washing machine</div><div class="kpi-value num">' + money(d.laggard.shortfall) + '</div><div class="kpi-sub">' + d.laggard.runs + ' runs in ' + d.monthsElapsed + ' months, where a full rhythm would have moved ' + money(d.laggard.fullRhythm) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Round-ups · 2026</div><div class="kpi-value num">' + money(d.roundup.moved2026) + '</div><div class="kpi-sub">One sweep, September — no fixed amount, so no 2027 projection</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Moved in ' + monthLabel(d.key).split(' ')[0] + '</div><div class="kpi-value num">' + money(d.movedMonth) + '</div><div class="kpi-sub">' + money(d.movedMonth - d.roundup.movedMonth) + ' is the three payday rules’ November runs — the round-up rule moved ' + money(d.roundup.movedMonth) + ' in November so far</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Rule</th><th class="amount">Runs in 2026</th><th class="amount">Moved in 2026</th><th class="amount">Share</th><th class="amount">' + monthLabel(d.key).split(' ')[0] + '</th><th class="amount">2027 projection</th><th></th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>All four rules</b><br><span class="muted small">' + d.rows.length + ' rules · ' + d.rows.filter((r) => r.active).length + ' active</span></td><td class="amount"><b>' + d.rows.reduce((a, r) => a + r.runs, 0) + ' runs</b></td><td class="amount"><b>' + money(d.actual2026) + '</b></td><td class="amount"><b>100.0%</b></td><td class="amount"><b>' + money(d.movedMonth) + '</b></td><td class="amount"><b>' + money(d.total2027) + '</b></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The four 2026 actuals add up to <b>' + money(d.actual2026) + '</b> — ' + d.rows.map((r) => money(r.moved2026) + ' from ' + esc(r.name.replace(/^Payday: /, ''))).join(' + ') + ' — and the three fixed rules’ 2027 projections add up to <b>' + money(d.total2027) + '</b>, ' + money(d.diff) + ' more than 2026 (' + Math.abs(d.diffPct).toFixed(1) + '% ahead). Almost all of that gap is the washing-machine rule: its 2027 figure assumes twelve runs, and 2026 gave it three.</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<p style="margin:12px 0 0"><button type="button" class="btn primary" data-as-run-all="1">Run all active rules now</button> '
    + '<a class="btn ghost" href="#/autosave">Auto-save rules →</a></p></div>';
}
