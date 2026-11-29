// Hearth & Home Budget — who put the money in (v56): the goal
// contributions broken down by member, for each savings goal.
// The v46 timeline already plots every dated contribution; this
// card answers the next question — whose money was it? Every
// figure is read off the same records the timeline plots, so the
// two can never disagree:
//
//   * Member-tagged: banked unspent allowance (v15) — one record
//     per person per month, into the emergency fund: Maya $60 in
//     Sep 2026, then Maya $85, Daniel $40, Sofia $15 and Liam $10
//     in Oct 2026 — $210.00 between them. Plus, from v56 on, every
//     +$100 press, $100 top-up and round-up-pot move, tagged to
//     the member picked below at the moment it is pressed.
//   * Household, not member-tagged: payday auto-save (v19) —
//     $100 a month into the emergency fund, $50 a month into the
//     car deposit, 11 runs each in 2026 — and the one round-up
//     sweep into the holiday fund, $4.60 on 30 Sep 2026. Those
//     rules move household money on the 1st; no one person is
//     named on them, and the page says so instead of guessing.
//
// The breakdown reconciles exactly with the timeline above it:
// Emergency recorded $1,310.00 (member-tagged $210.00 + household
// $1,100.00) of $4,350.00 saved; Holiday recorded $4.60
// (household round-ups) of $980.00; Car recorded $550.00
// (household auto-save) of $2,150.00; all three goals $1,864.60
// recorded of $7,480.00 saved, $5,615.40 with no dated record.
// A goal picker switches the breakdown between the three goals;
// a member picker shows that member's contributions across all
// three goals. Lazy-loaded through the Goals page, so it never
// touches the first load.
import { money, monthLabel } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

function capId(id) {
  const s = String(id || '');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Unknown';
}

function fmtDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return String(iso);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// The goal the breakdown is showing ('' = follow the timeline
// picker's goal) and the member the picker — and new +$100 /
// top-up / pot-move presses — are tagged to. Module state, like
// the timeline picker, so a re-render keeps the household where
// they were. Maya is the default member: she has the largest
// member-tagged total, and the household's +$100 presses are
// usually hers to log.
let selContribGoal = '';
let selMember = 'maya';
export function setSelectedContribGoal(id) { selContribGoal = id || ''; }
export function setSelectedContribMember(id) {
  if (typeof id === 'string' && id) selMember = id;
}
export function selectedContribMember() { return selMember; }

// The household's members, from the allowances — the same four
// people the Members page and the banked records name.
export function contribMembers(state) {
  const list = (state.allowances || []).filter((a) => a && typeof a.id === 'string');
  if (list.length) return list.map((a) => ({ id: a.id, who: a.who || capId(a.id) }));
  return ['maya', 'daniel', 'sofia', 'liam'].map((id) => ({ id, who: capId(id) }));
}

function memberName(state, id) {
  const m = contribMembers(state).find((x) => x.id === id);
  return m ? m.who : capId(id);
}

// Every contribution behind one goal, split into member-tagged
// and household, with the source of each line kept so the table
// can say where the money came from. The recorded total is the
// same sum the v46 timeline plots for the goal — the two read the
// same records, so they agree by construction.
export function goalContribData(state) {
  const goals = state.goals || [];
  const members = contribMembers(state);
  const perGoal = {};
  for (const g of goals) {
    perGoal[g.id] = {
      goal: g, saved: r2(Number(g.saved) || 0),
      byMember: {}, memberTotal: 0,
      household: [], householdTotal: 0,
      recorded: 0, gap: 0,
    };
    for (const m of members) perGoal[g.id].byMember[m.id] = 0;
  }
  const addMember = (goalId, memberId, amount, source, when) => {
    const row = perGoal[goalId];
    if (!row || !(amount > 0)) return;
    if (!(memberId in row.byMember)) row.byMember[memberId] = 0;
    row.byMember[memberId] = r2(row.byMember[memberId] + amount);
    row.memberTotal = r2(row.memberTotal + amount);
    row.memberLines = row.memberLines || [];
    row.memberLines.push({ memberId, amount: r2(amount), source, when: when || '' });
  };
  const addHousehold = (goalId, amount, source, when) => {
    const row = perGoal[goalId];
    if (!row || !(amount > 0)) return;
    row.householdTotal = r2(row.householdTotal + amount);
    row.household.push({ amount: r2(amount), source, when: when || '' });
  };
  // Banked unspent allowance: 'maya|2026-09' → $60 into the
  // emergency fund. The person on the record is who banked it.
  const banked = state.banked || {};
  for (const [key, rec] of Object.entries(banked)) {
    if (!rec || typeof rec.amount !== 'number') continue;
    const [person, month] = key.split('|');
    if (!person || !month || !rec.goalId) continue;
    addMember(rec.goalId, person, rec.amount,
      'Banked unspent allowance — ' + memberName(state, person), monthLabel(month));
  }
  // Payday auto-save rules that land in a goal. A fixed rule's
  // record is its run count times its amount; a round-up rule's
  // is the sum of its monthly sweeps. Household money — the rule
  // names no member, so no member is guessed.
  for (const rule of state.autosave || []) {
    if (!rule || rule.destKind !== 'goal' || typeof rule.destId !== 'string') continue;
    if (rule.kind === 'fixed') {
      const runs = Number(rule.runs) || 0;
      const amount = r2(runs * (Number(rule.amount) || 0));
      if (runs <= 0 || amount <= 0) continue;
      addHousehold(rule.destId, amount,
        'Payday auto-save — ' + runs + ' runs × ' + money(Number(rule.amount) || 0),
        rule.lastRun ? fmtDate(rule.lastRun) : '');
    } else if (rule.kind === 'roundup') {
      const monthly = rule.monthly || {};
      const amount = r2(Object.values(monthly).reduce((a, v) => a + (Number(v) || 0), 0));
      const runs = Number(rule.runs) || 0;
      if (amount <= 0) continue;
      addHousehold(rule.destId, amount,
        'Round-ups swept — ' + runs + ' run' + (runs === 1 ? '' : 's'),
        rule.lastRun ? fmtDate(rule.lastRun) : '');
    }
  }
  // Contributions dated from v46 on: the +$100 button, the $100
  // top-up from unassigned cash and the round-up-pot move. From
  // v56 each carries the member picked when it was pressed; an
  // older one with no member on it counts as household money.
  for (const e of Array.isArray(state.goalEvents) ? state.goalEvents : []) {
    if (!e || !e.goalId || typeof e.amount !== 'number' || !(e.amount > 0)) continue;
    const when = typeof e.date === 'string' ? fmtDate(e.date) : '';
    if (typeof e.member === 'string' && e.member) {
      addMember(e.goalId, e.member, e.amount, String(e.source || 'Contribution'), when);
    } else {
      addHousehold(e.goalId, e.amount, String(e.source || 'Contribution'), when);
    }
  }
  let totalRecorded = 0, totalSaved = 0, totalMember = 0, totalHousehold = 0;
  for (const g of goals) {
    const row = perGoal[g.id];
    row.recorded = r2(row.memberTotal + row.householdTotal);
    row.gap = r2(Math.max(0, row.saved - row.recorded));
    totalRecorded = r2(totalRecorded + row.recorded);
    totalSaved = r2(totalSaved + row.saved);
    totalMember = r2(totalMember + row.memberTotal);
    totalHousehold = r2(totalHousehold + row.householdTotal);
  }
  return {
    perGoal, members, totalRecorded, totalSaved,
    totalMember, totalHousehold, totalGap: r2(Math.max(0, totalSaved - totalRecorded)),
  };
}

// One member's contributions across all three goals.
export function memberAcrossGoals(state, memberId) {
  const d = goalContribData(state);
  const rows = (state.goals || []).map((g) => {
    const row = d.perGoal[g.id];
    const amount = row ? r2(row.byMember[memberId] || 0) : 0;
    const lines = (row && row.memberLines ? row.memberLines : []).filter((l) => l.memberId === memberId);
    return { goal: g, amount, lines, recorded: row ? row.recorded : 0 };
  });
  const total = r2(rows.reduce((a, r) => a + r.amount, 0));
  // Kept raw — rounding to 2dp first and then formatting to 1dp
  // double-rounds (40/210 = 19.0476% would read 19.1% via 19.05);
  // the display formats this raw figure once, to 1 decimal.
  return { rows, total, share: d.totalMember > 0 ? (total / d.totalMember) * 100 : 0, totalMember: d.totalMember };
}

export function goalContribHTML(state, goalId) {
  const goals = state.goals || [];
  if (!goals.length) return '';
  const d = goalContribData(state);
  const sel = goals.find((g) => g.id === (goalId || selContribGoal)) || goals[0];
  selContribGoal = sel.id;
  const row = d.perGoal[sel.id];
  const member = d.members.find((m) => m.id === selMember) || d.members[0];
  if (member) selMember = member.id;
  const goalPicker = goals.map((g) => '<button type="button" class="btn small" data-goal-contrib="' + g.id + '" aria-pressed="' + (g.id === sel.id ? 'true' : 'false') + '"' + (g.id === sel.id ? ' style="background:var(--green-deep);color:#fff;border-color:var(--green-deep)"' : '') + '>' + esc(g.name) + '</button>').join(' ');
  const memberRows = d.members.map((m) => {
    const amount = r2(row.byMember[m.id] || 0);
    // Raw share, formatted once to 1 decimal at display — see
    // memberAcrossGoals for why it must not be rounded twice.
    const share = row.recorded > 0 ? (amount / row.recorded) * 100 : 0;
    const lines = (row.memberLines || []).filter((l) => l.memberId === m.id);
    const detail = lines.map((l) => esc(l.source) + ' — ' + money(l.amount) + (l.when ? ' (' + esc(l.when) + ')' : '')).join('<br>');
    return '<tr><td style="text-align:left"><b>' + esc(m.who) + '</b>' + (amount > 0 && detail ? '<br><span class="muted small">' + detail + '</span>' : '') + '</td>'
      + '<td class="amount"><b>' + money(amount) + '</b></td>'
      + '<td class="amount">' + share.toFixed(1) + '%</td></tr>';
  }).join('');
  const householdLines = row.household.map((h) => esc(h.source) + ' — ' + money(h.amount) + (h.when ? ' (last run ' + esc(h.when) + ')' : '')).join('<br>');
  const memberPicker = d.members.map((m) => '<button type="button" class="btn small" data-goal-member="' + m.id + '" aria-pressed="' + (m.id === selMember ? 'true' : 'false') + '"' + (m.id === selMember ? ' style="background:var(--green-deep);color:#fff;border-color:var(--green-deep)"' : '') + '>' + esc(m.who) + '</button>').join(' ');
  const across = memberAcrossGoals(state, selMember);
  const acrossRows = across.rows.map((r) => '<tr><td style="text-align:left"><b>' + esc(r.goal.name) + '</b>' + (r.amount > 0 && r.lines.length ? '<br><span class="muted small">' + r.lines.map((l) => esc(l.source) + ' — ' + money(l.amount) + (l.when ? ' (' + esc(l.when) + ')' : '')).join('<br>') + '</span>' : '') + '</td><td class="amount"><b>' + money(r.amount) + '</b></td><td class="amount">' + (r.recorded > 0 ? (r.amount / r.recorded * 100).toFixed(1) : '0.0') + '% of that goal’s recorded ' + money(r.recorded) + '</td></tr>').join('');
  return '<div class="card" id="goal-contrib" style="margin-top:16px"><h2>Who put the money in — contributions by member</h2>'
    + '<p class="muted small" style="margin-top:0">The same dated contributions the timeline above plots, split by who put them in. Two kinds of money, kept apart on purpose: <b>member-tagged</b> — banked unspent allowance, where the record names the person, and (from v56) +$100 presses, top-ups and pot moves, tagged to the member picked below at the moment they are pressed — and <b>household</b> — payday auto-save and round-up sweeps, which move household money on the 1st and name no one person, so no member is guessed for them.</p>'
    + '<p style="margin:0 0 10px"><b>Pick a goal:</b></p><p style="margin:0 0 12px">' + goalPicker + '</p>'
    + '<p style="font-size:1.05rem;margin:0 0 12px"><b>' + esc(sel.name) + '</b> — <b>' + money(row.recorded) + '</b> recorded of <b>' + money(row.saved) + '</b> saved (' + money(row.gap) + ' with no dated record)</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Who put it in</th><th class="amount">Amount</th><th class="amount">Share of recorded</th></tr></thead><tbody>'
    + memberRows
    + '<tr><td style="text-align:left"><b>Household — auto-save &amp; round-ups</b><br><span class="muted small">Not tagged to one person: ' + (householdLines || 'no household contribution is recorded for this goal') + '</span></td><td class="amount"><b>' + money(row.householdTotal) + '</b></td><td class="amount">' + (row.recorded > 0 ? (row.householdTotal / row.recorded * 100).toFixed(1) : '0.0') + '%</td></tr>'
    + '</tbody><tfoot><tr><td style="text-align:left"><b>Recorded contributions</b></td><td class="amount"><b>' + money(row.recorded) + '</b></td><td class="amount"><b>100.0%</b></td></tr>'
    + '<tr><td style="text-align:left">Member-tagged</td><td class="amount">' + money(row.memberTotal) + '</td><td class="amount">' + (row.recorded > 0 ? (row.memberTotal / row.recorded * 100).toFixed(1) : '0.0') + '%</td></tr>'
    + '<tr><td style="text-align:left">Goal balance (Goals page)</td><td class="amount">' + money(row.saved) + '</td><td class="amount">—</td></tr>'
    + '<tr><td style="text-align:left">No dated record</td><td class="amount">' + money(row.gap) + '</td><td class="amount">—</td></tr></tfoot></table></div>'
    + '<p class="muted small">Member-tagged ' + money(row.memberTotal) + ' + household ' + money(row.householdTotal) + ' = recorded ' + money(row.recorded) + ' — the same recorded total the timeline above shows for ' + esc(sel.name) + ', because both read the same records.</p>'
    + '<p style="margin:14px 0 10px"><b>Pick a member — across all three goals:</b></p><p style="margin:0 0 12px">' + memberPicker + '</p>'
    + '<p style="margin:0 0 12px"><b>' + esc(member.who) + '</b> has put <b>' + money(across.total) + '</b> into the goals with a dated record — ' + across.share.toFixed(1) + '% of the ' + money(across.totalMember) + ' the household has member-tagged altogether.</p>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Goal</th><th class="amount">' + esc(member.who) + ' put in</th><th style="text-align:left">Share of that goal</th></tr></thead><tbody>' + acrossRows
    + '</tbody><tfoot><tr><td style="text-align:left"><b>All three goals</b></td><td class="amount"><b>' + money(across.total) + '</b></td><td style="text-align:left"><b>' + across.share.toFixed(1) + '% of all member-tagged money</b></td></tr></tfoot></table></div>'
    + '<p class="muted small">New +$100, top-up and pot-move presses are tagged to the member picked here (' + esc(member.who) + ' right now) — pick who is putting the money in before pressing +$100 on a goal card, and this breakdown moves at once. All three goals together: <b>' + money(d.totalRecorded) + '</b> recorded of <b>' + money(d.totalSaved) + '</b> saved — member-tagged ' + money(d.totalMember) + ', household ' + money(d.totalHousehold) + ', ' + money(d.totalGap) + ' with no dated record.</p></div>';
}
