// Hearth & Home Budget — 2027 auto-save projection (v44): what
// the four auto-save rules would put away in 2027 if they keep
// running exactly as they stand, on the Savings challenges page.
// The projection is worked out live from the rule records
// themselves — a fixed rule that runs once a month projects its
// amount times twelve runs; a paused rule projects $0 until it is
// resumed, and it drops out of the total at once; the round-up
// rule has no fixed amount and no fixed frequency in state, so it
// has no projection at all and the card says so plainly instead
// of inventing one for it. The 2026 actual beside it is the same
// maths the Auto-save page uses — fixed rules: runs times amount;
// the round-up rule: the months in its own ledger — so the
// comparison is between two figures from the same records. Running
// a rule ("Run all") does not change its 2027 projection — the
// amount and the monthly rhythm are the same — it moves this
// month's money now and raises the 2026 actual the projection is
// measured against, and the card shows that live: the "moved
// today" line is read off the rules' last-run dates, so a Run all
// this morning is already in the comparison by the afternoon.
// Imported by savings.js, which is lazy-loaded itself, so this
// never touches the first load. It imports only data.js — never
// autosave.js — so there is no import cycle with savings.js.
import { autosaveStore, money, monthLabel, todayISO } from './data.js';

function r2(n) {
  return Math.round(n * 100) / 100;
}

// What one rule has moved in 2026, from its own record — the same
// maths the Auto-save page uses: a fixed rule's runs times its
// amount, a round-up rule's monthly ledger added up.
function movedIn2026(rule) {
  if (!rule) return 0;
  if (rule.kind === 'roundup') {
    const ledger = (rule.monthly && typeof rule.monthly === 'object') ? rule.monthly : {};
    return r2(Object.values(ledger).reduce((a, v) => a + (Number(v) || 0), 0));
  }
  return r2((Number(rule.runs) || 0) * (Number(rule.amount) || 0));
}

// One rule's 2027 projection, from its record alone. A fixed rule
// runs once a month — twelve runs in 2027 at its amount today.
// A paused fixed rule projects nothing until it is resumed. A
// round-up rule has no fixed amount in state, so its projection
// is null: the card must say so, never invent a number for it.
export function ruleProjection2027(rule) {
  if (!rule) return { projected: null, runsPerYear: 0, basis: 'No rule on file.' };
  const amount = r2(Number(rule.amount) || 0);
  if (rule.kind === 'roundup') {
    return {
      projected: null, runsPerYear: 0, amount,
      basis: 'No fixed amount — the sweep follows the month’s card spending, so 2027 cannot be projected from this rule.',
    };
  }
  if (!rule.active) {
    return {
      projected: 0, runsPerYear: 0, amount,
      basis: 'Paused — $0 projected until the rule is resumed.',
    };
  }
  if (amount <= 0) {
    return {
      projected: null, runsPerYear: 0, amount,
      basis: 'No fixed amount on the rule — nothing to project from.',
    };
  }
  return {
    projected: r2(amount * 12), runsPerYear: 12, amount,
    basis: money(amount) + ' a month × 12 runs in 2027.',
  };
}

export function projection2027(state) {
  const rules = autosaveStore(state);
  const today = todayISO();
  const key = state.currentMonth;
  const rows = rules.map((r) => {
    const p = ruleProjection2027(r);
    const moved = movedIn2026(r);
    const movedMonth = r2(Number((r.monthly && typeof r.monthly === 'object' ? r.monthly : {})[key]) || 0);
    const ranToday = r.lastRun === today;
    return {
      id: r.id, name: r.name, kind: r.kind, active: r.active,
      amount: p.amount, runsPerYear: p.runsPerYear, projected: p.projected, basis: p.basis,
      moved2026: moved, runs: Number(r.runs) || 0, movedMonth, ranToday,
      lastAmount: r2(Number(r.lastAmount) || 0),
      destKind: r.destKind, destId: r.destId,
    };
  });
  const total2027 = r2(rows.reduce((a, r) => a + (typeof r.projected === 'number' ? r.projected : 0), 0));
  const actual2026 = r2(rows.reduce((a, r) => a + r.moved2026, 0));
  const movedMonth = r2(rows.reduce((a, r) => a + r.movedMonth, 0));
  const activeCount = rules.filter((r) => r.active).length;
  const fixedCount = rows.filter((r) => typeof r.projected === 'number' && r.projected > 0).length;
  const unprojected = rows.filter((r) => r.projected === null);
  // Money moved today, read off the rules' own last-run dates —
  // this is what a "Run all" this morning feeds into the
  // comparison: the 2026 actual above already includes it.
  const movedToday = r2(rows.filter((r) => r.ranToday).reduce((a, r) => a + r.lastAmount, 0));
  const ranTodayCount = rows.filter((r) => r.ranToday).length;
  const diff = r2(total2027 - actual2026);
  const diffPct = actual2026 > 0 ? r2(diff / actual2026 * 100) : null;
  return {
    rows, total2027, actual2026, movedMonth, movedToday, ranTodayCount,
    activeCount, ruleCount: rules.length, fixedCount, unprojected,
    diff, diffPct, key, today,
  };
}

export function projection2027HTML(state) {
  const p = projection2027(state);
  const diffLine = p.diffPct === null
    ? 'Nothing auto-saved in 2026 yet — the 2027 figure stands on its own.'
    : p.diff > 0
      ? money(Math.abs(p.diff)) + ' more than 2026’s actual — ' + Math.abs(p.diffPct).toFixed(1) + '% ahead'
      : p.diff < 0
        ? money(Math.abs(p.diff)) + ' less than 2026’s actual — ' + Math.abs(p.diffPct).toFixed(1) + '% behind'
        : 'the same as 2026’s actual — no change';
  const rowHtml = p.rows.map((r) => {
    const projCell = r.projected === null
      ? '<span class="muted">—</span>'
      : '<b>' + money(r.projected) + '</b>';
    const runsCell = r.projected === null
      ? '<span class="muted">—</span>'
      : r.runsPerYear > 0 ? r.runsPerYear + ' runs' : '0 runs';
    return '<tr><td><b>' + esc(r.name) + '</b>' + (r.active ? '' : ' <span class="pill over">Paused</span>') + '<span class="muted small" style="display:block">' + esc(r.basis) + '</span></td>'
      + '<td class="amount">' + money(r.amount) + '</td>'
      + '<td class="amount">' + runsCell + '</td>'
      + '<td class="amount">' + projCell + '</td>'
      + '<td class="amount">' + money(r.moved2026) + (r.kind === 'fixed' ? ' <span class="muted small">(' + r.runs + ' runs)</span>' : '') + '</td></tr>';
  }).join('');
  return '<div class="card" id="autosave-2027" style="margin-top:16px"><h2>2027 auto-save projection <span class="pill">' + p.ruleCount + ' rules · ' + p.activeCount + ' active</span></h2>'
    + '<p class="muted small" style="margin-top:0">If the rules keep running exactly as they stand — same amounts, same monthly rhythm — this is what 2027 puts away on its own, before anyone has to think about it. The 2026 actual beside it is the same maths the Auto-save page uses, so the comparison is between two figures from the same records.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi good"><div class="kpi-label">Projected auto-save · 2027</div><div class="kpi-value num">' + money(p.total2027) + '</div><div class="kpi-sub">' + p.fixedCount + ' fixed rule' + (p.fixedCount === 1 ? '' : 's') + ' at their monthly amounts</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Actually auto-saved · 2026</div><div class="kpi-value num">' + money(p.actual2026) + '</div><div class="kpi-sub">' + money(p.movedMonth) + ' of it moved in ' + monthLabel(p.key).split(' ')[0] + '</div></div>'
    + '<div class="card kpi ' + (p.diff >= 0 ? 'good' : '') + '"><div class="kpi-label">2027 vs 2026</div><div class="kpi-value num" style="font-size:1.2rem">' + (p.diff === 0 ? money(0) : (p.diff > 0 ? '+' : '−') + money(Math.abs(p.diff))) + '</div><div class="kpi-sub">' + diffLine + '</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th>Rule</th><th class="amount">Each month</th><th class="amount">Runs in 2027</th><th class="amount">2027 projection</th><th class="amount">Moved in 2026</th></tr></thead><tbody>' + rowHtml + '</tbody></table></div>'
    + '<p class="muted small">Total for 2027: <b>' + money(p.total2027) + '</b> — ' + p.rows.filter((r) => typeof r.projected === 'number' && r.projected > 0).map((r) => money(r.projected) + ' from ' + esc(r.name.replace(/^Payday: /, ''))).join(' + ') + '. '
    + (p.unprojected.length
      ? p.unprojected.map((r) => 'The ' + esc(r.name) + ' has no projection: it moved ' + money(r.moved2026) + ' in 2026 and its 2027 figure depends on what the household actually spends, so no number is invented for it.').join(' ')
      : 'Every rule has a fixed amount, so every rule projects.')
    + (() => {
        const washer = p.rows.find((r) => r.id === 'as-washer');
        if (!washer) return '';
        const others = p.rows.filter((r) => r.kind === 'fixed' && r.id !== 'as-washer');
        const mostRuns = others.length ? Math.max.apply(null, others.map((r) => r.runs)) : 0;
        return ' The washing-machine rule ran only ' + washer.runs + ' time' + (washer.runs === 1 ? '' : 's') + ' in 2026 against ' + mostRuns + ' for the other payday rules, so its 2027 projection (' + money(washer.projected || 0) + ') is far ahead of its 2026 actual — a full year at its monthly rhythm, not a repeat of a part-year.';
      })() + '</p>'
    + '<p class="muted small"><strong>How “Run all” feeds this projection:</strong> running a rule does not change its 2027 projection — the amount and the monthly rhythm are the same — it moves this month’s money now and raises the 2026 actual above, so the gap narrows live. '
    + (p.ranTodayCount > 0
      ? 'Run all moved <b>' + money(p.movedToday) + ' today</b> (' + p.ranTodayCount + ' rule' + (p.ranTodayCount === 1 ? '' : 's') + ') — the 2026 actual above already includes it, so 2027’s ' + money(p.total2027) + ' is now ' + money(Math.abs(p.diff)) + ' ' + (p.diff >= 0 ? 'ahead' : 'behind') + ' of it.'
      : 'Nothing has run today yet — press “Run all active rules now” and the 2026 actual above moves at once, while the 2027 projection stays ' + money(p.total2027) + '.')
    + ' Pause a rule on the Auto-save page and it drops out of the 2027 total at once; resume it and it is back in.</p>'
    + '<p style="margin:12px 0 0"><button type="button" class="btn primary" data-as-run-all="1">Run all active rules now</button> '
    + '<a class="btn ghost" href="#/autosave">Auto-save rules →</a></p></div>';
}

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
