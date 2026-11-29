// Hearth & Home Budget — decisions tracker: the money meeting's
// eight decisions, followed up. A decision is not finished when the
// household says yes — it is finished when the thing it asked for
// shows up where it lives: the cancelled subscription on the
// Subscriptions page, the raised extra payment in the debt plan, the
// paid week in the challenge run. This tracker reads that state live
// and says, per decision, whether it is Done, In progress, or Not
// started — and it says plainly where the outcome cannot be checked
// from the state at all (a one-off move leaves no receipt in the
// pots; a December commitment cannot be judged in November). The
// household can also mark a decision Done by hand, but a hand-marked
// Done only counts when the state backs it up: marking the Duolingo
// cancel Done while Duolingo is still active leaves the tracker at
// In progress and says the action is still open. Lazy-loaded: it
// only loads with the meeting page, so it never touches the first load.
import { categorySpend, daysBetween, money, monthLabel, subscriptionStore, todayISO } from './data.js';
import { weekRun } from './streaks.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function subIdFor(def) {
  if (def.id.startsWith('mt-cancel-')) return 'sub-' + def.id.slice('mt-cancel-'.length);
  if (def.id.startsWith('mt-downgrade-')) return 'sub-' + def.id.slice('mt-downgrade-'.length);
  return null;
}

function subFor(state, def) {
  const id = subIdFor(def);
  return id ? subscriptionStore(state).find((s) => s.id === id) || null : null;
}

// ---- A decision's stable $ value ----
// The live agenda recomputes a decision's figures from current
// state, so a downgrade that already happened would report half
// the saving (half of the halved price). The tracker keeps the
// figure the decision was worth when it was made: a downgrade
// saves half the FULL yearly price, a cancel saves the full yearly
// price, the debt extra saves the interest the decision computed.
export function defValue(state, def) {
  if (def.kind === 'downgrade') {
    const s = subFor(state, def);
    if (s) {
      const full = s.billed === 'yearly' && Number(s.yearly) > 0 ? Number(s.yearly) : Number(s.monthly) * 12;
      return { yearly: Math.round(full / 2 * 100) / 100, interest: def.interestSaving || 0 };
    }
  }
  return { yearly: def.yearlySaving || 0, interest: def.interestSaving || 0 };
}

// ---- The tracker's decision list: the live agenda, plus any
// decision that already left it ----
// Saying yes can retire a decision from the agenda — the debt
// extra vanishes once the extra payment reaches $100, a funded
// purchase leaves the table — but the tracker still has to show
// it, Done, with the figure it was worth. A decision with a
// receipt in this meeting's record is restored from the receipt's
// snapshot (title and $ frozen at the moment the yes landed). The
// challenge is the exception: its live decision is always "pay
// the NEXT week", so a paid week does not retire it — the tracker
// row keeps the frozen title of the week that was paid instead.
export function trackerDefs(state, defs, m) {
  const live = defs.slice();
  const liveIds = new Set(live.map((d) => d.id));
  const receipts = (m && m.receipts) || {};
  for (const id of Object.keys(receipts)) {
    if (liveIds.has(id)) continue;
    const r = receipts[id];
    if (!r || !r.title) continue;
    live.push({ id, kind: r.kind || '', title: r.title, yearlySaving: r.yearlySaving || 0, interestSaving: r.interestSaving || 0, link: r.link || '#/meeting', linkLabel: r.linkLabel || 'Money meeting →', retired: true });
  }
  return live;
}

// The title a tracker row shows: for the challenge, the frozen
// title of the week that was actually paid, not the next week's.
function rowTitle(state, def, m) {
  if (def.kind === 'challenge') {
    const r = (m && m.receipts) ? m.receipts[def.id] : null;
    if (r && r.title && typeof r.week === 'number') return r.title;
  }
  return def.title;
}

// ---- What the state says about one decision ----
// Returns { status, verified, note }. verified is true only when the
// outcome is visible in live state. A decision the state cannot
// speak for gets verified: false and a note that says so in plain
// words — never a guessed Done.
export function trackerStatus(state, def, m) {
  const rec = (m && m.decisions) || {};
  const choice = rec[def.id] || '';
  const manual = (m && m.tracker) ? (m.tracker[def.id] || '') : '';
  const receipts = (m && m.receipts) || {};
  const receipt = receipts[def.id] || null;

  if (def.kind === 'cancel') {
    const s = subFor(state, def);
    if (!s) return { status: 'not-started', verified: false, note: 'The subscription is gone from the list, so there is nothing left to cancel — the decision has left the agenda.' };
    if (s.status === 'cancelled' || s.paused) {
      return { status: 'done', verified: true, note: 'Verified on the Subscriptions page — ' + s.name + ' shows ' + (s.status === 'cancelled' ? 'cancelled' : 'paused') + ', and the ' + money(def.yearlySaving || 0) + ' a year stops.' };
    }
    if (manual === 'done') return { status: 'progress', verified: false, note: 'Marked done, but ' + s.name + ' is still active — the action is still open. Cancel it on the Subscriptions page.' };
    if (manual === 'progress' || choice === 'yes') return { status: 'progress', verified: false, note: 'Decided yes, but ' + s.name + ' is active again — the action is still open. It can be cancelled on the Subscriptions page.' };
    return { status: 'not-started', verified: false, note: choice === 'no' ? 'Decided no at the meeting — the subscription stays, and the ' + money(def.yearlySaving || 0) + ' a year keeps going out.' : choice === 'later' ? 'Put off at the meeting — the question comes back next time, and the ' + money(def.yearlySaving || 0) + ' a year keeps going out until then.' : 'Not decided yet — ' + s.name + ' costs ' + money(def.yearlySaving || 0) + ' a year while it runs.' };
  }

  if (def.kind === 'downgrade') {
    const s = subFor(state, def);
    if (!s) return { status: 'not-started', verified: false, note: 'The subscription is gone from the list, so there is nothing left to downgrade.' };
    // The saving is half the FULL price: once downgraded, the live
    // agenda recomputes from the halved price and would report half
    // the saving. The tracker keeps the real figure.
    const saving = defValue(state, def).yearly;
    if (s.downgraded) {
      return { status: 'done', verified: true, note: 'Verified on the Subscriptions page — ' + s.name + ' shows the cheaper tier, saving ' + money(saving) + ' a year.' };
    }
    if (manual === 'done') return { status: 'progress', verified: false, note: 'Marked done, but ' + s.name + ' is still on the full-price tier — the action is still open. Downgrade it on the Subscriptions page.' };
    if (manual === 'progress' || choice === 'yes') return { status: 'progress', verified: false, note: 'Decided yes, but ' + s.name + ' is back at full price — the action is still open. It can be downgraded on the Subscriptions page.' };
    return { status: 'not-started', verified: false, note: choice === 'no' ? 'Decided no at the meeting — the full-price tier stays.' : choice === 'later' ? 'Put off at the meeting — the question comes back next time.' : 'Not decided yet — the cheaper tier would save ' + money(saving) + ' a year.' };
  }

  if (def.kind === 'debt') {
    const extra = Number(state.payoffExtra) || 0;
    if (extra >= 100) {
      return { status: 'done', verified: true, note: 'Verified in the debt plan — the extra payment is ' + money(extra) + ' a month, and the Reports page shows the new debt-free date.' };
    }
    if (manual === 'done') return { status: 'progress', verified: false, note: 'Marked done, but the extra payment is still ' + money(extra) + ' a month — the action is still open. Raise it on the Reports page.' };
    if (manual === 'progress' || choice === 'yes') return { status: 'progress', verified: false, note: 'Decided yes, but the extra payment is back at ' + money(extra) + ' a month — raise it on the Reports page.' };
    return { status: 'not-started', verified: false, note: choice === 'no' ? 'Decided no at the meeting — the extra payment stays at ' + money(extra) + ' a month.' : choice === 'later' ? 'Put off at the meeting — the question comes back next time.' : 'Not decided yet — raising it to $100.00 a month would save ' + money(def.interestSaving || 0) + ' of interest.' };
  }

  if (def.kind === 'move') {
    // A one-off move leaves no marker in the pots — the money is
    // fungible, and the washing-machine pot does not remember where
    // a dollar came from. The meeting's own receipt is the record.
    if (receipt) {
      return { status: 'done', verified: true, note: 'Done — the $100.00 moved on ' + fmtDate(receipt.on) + '. The transfer itself cannot be re-checked from the pots (money is fungible), so the meeting receipt is the record.' };
    }
    if (manual === 'done') return { status: 'progress', verified: false, note: 'Marked done, but there is no receipt for the move in this meeting’s record — the action is still open.' };
    if (manual === 'progress' || choice === 'yes') return { status: 'progress', verified: false, note: 'Decided yes, but no move is recorded for this meeting — move it from the Goals page or say yes again at the table.' };
    return { status: 'not-started', verified: false, note: choice === 'no' ? 'Decided no at the meeting — the $100.00 stays in the holiday fund.' : choice === 'later' ? 'Put off at the meeting — the question comes back next time.' : 'Not decided yet — $100.00 from the holiday fund would put the washing machine $100.00 closer.' };
  }

  if (def.kind === 'commit') {
    // A commitment to hold a budget through December cannot be
    // judged while November is still the current month — December
    // has not happened yet. In December, the spending says it.
    const key = state.currentMonth;
    const grocBudget = Number(state.budgets.groceries) || 0;
    if (key === '2026-12') {
      const spent = Math.round(((categorySpend(state, key).groceries || 0)) * 100) / 100;
      if (spent <= grocBudget) {
        return { status: 'done', verified: true, note: 'Verified — December groceries closed at ' + money(spent) + ' against the ' + money(grocBudget) + ' budget. The commitment held.' };
      }
      return { status: 'progress', verified: false, note: 'December groceries ran to ' + money(spent) + ' against the ' + money(grocBudget) + ' budget — the commitment did not hold.' };
    }
    if (manual === 'done' || choice === 'yes') {
      return { status: 'progress', verified: false, note: 'Committed at the meeting — it runs to 31 Dec 2026, and December has not happened yet, so the outcome cannot be checked from the state. It turns Done when December closes inside the ' + money(grocBudget) + ' budget.' };
    }
    return { status: 'not-started', verified: false, note: choice === 'no' ? 'Decided no at the meeting — no commitment for December.' : choice === 'later' ? 'Put off at the meeting — the question comes back next time.' : 'Not decided yet — the commitment would hold groceries at ' + money(grocBudget) + ' for December.' };
  }

  if (def.kind === 'challenge') {
    const wk = weekRun(state);
    if (receipt && typeof receipt.week === 'number' && wk.weeksDone >= receipt.week) {
      return { status: 'done', verified: true, note: 'Verified — week ' + receipt.week + ' was paid on ' + fmtDate(receipt.on) + ', and the challenge is at week ' + wk.weeksDone + ' now, ' + money(wk.saved) + ' saved.' };
    }
    if (receipt) {
      return { status: 'progress', verified: false, note: 'A payment is recorded for week ' + receipt.week + ', but the challenge run does not show it yet — the action is still open.' };
    }
    if (manual === 'done') return { status: 'progress', verified: false, note: 'Marked done, but no week payment is recorded for this meeting — the action is still open.' };
    if (manual === 'progress' || choice === 'yes') return { status: 'progress', verified: false, note: 'Decided yes, but the week is not paid yet — pay it on the Streaks page.' };
    return { status: 'not-started', verified: false, note: choice === 'no' ? 'Decided no at the meeting — the week stays unpaid.' : choice === 'later' ? 'Put off at the meeting — the question comes back next time.' : 'Not decided yet — paying the next week keeps the run going.' };
  }

  return { status: 'not-started', verified: false, note: 'This decision’s outcome cannot be checked from the state.' };
}

// ---- The summary: how far the eight decisions have got ----
export function trackerSummary(state, defs, m) {
  const list = trackerDefs(state, defs, m);
  const rows = list.map((d) => ({ def: d, st: trackerStatus(state, d, m) }));
  const done = rows.filter((r) => r.st.status === 'done');
  const val = (d) => defValue(state, d);
  const totalYearly = Math.round(list.reduce((a, d) => a + val(d).yearly, 0) * 100) / 100;
  const totalInterest = Math.round(list.reduce((a, d) => a + val(d).interest, 0) * 100) / 100;
  const doneYearly = Math.round(done.reduce((a, r) => a + val(r.def).yearly, 0) * 100) / 100;
  const doneInterest = Math.round(done.reduce((a, r) => a + val(r.def).interest, 0) * 100) / 100;
  const doneOneOff = done.filter((r) => r.def.kind === 'move' || r.def.kind === 'challenge').length;
  const open = rows.filter((r) => r.st.status !== 'done');
  const openYearly = Math.round(open.reduce((a, r) => a + val(r.def).yearly, 0) * 100) / 100;
  const openInterest = Math.round(open.reduce((a, r) => a + val(r.def).interest, 0) * 100) / 100;
  return { rows, doneCount: done.length, total: list.length, totalYearly, totalInterest, doneYearly, doneInterest, doneOneOff, openCount: open.length, openYearly, openInterest, aging: trackerAging(state, defs, m, rows) };
}

// ---- Decision aging (v73): how long each decision has sat on
// the table, and what is still on it before the next meeting ----
// The age counts from the day the meeting was held — the record's
// doneOn, the same date the meeting-history card prints. This
// November's meeting has not been marked done yet (doneOn is
// blank in the record), so there is no held date to count from:
// the age counts from the first day of the meeting month instead,
// and the strip says so in plain words rather than inventing a
// date. The next meeting is the record's nextDate (6 Dec 2026).
// The "still on the table" totals recompute from the OPEN rows
// only, so a decision the state verifies as Done drops out of
// them at once. Verifiability is per kind: a cancel, downgrade,
// debt extra or challenge week is checkable today on its outcome
// page; the one-off move only from the meeting receipt (the pots
// cannot re-check it); the groceries commitment only when
// December closes.
export function verifiableLabel(def) {
  if (def.kind === 'move') return { short: 'Receipt only', long: 'only checkable from the meeting receipt — the pots cannot re-check a one-off move' };
  if (def.kind === 'commit') return { short: 'Checkable when December closes', long: 'only checkable when December closes' };
  return { short: 'Checkable today', long: 'checkable today on its outcome page' };
}

export function trackerAging(state, defs, m, rows) {
  const key = state.currentMonth || '';
  const doneOn = (m && m.doneOn) || '';
  const startISO = doneOn || (key ? key + '-01' : todayISO());
  const ageDays = Math.max(0, daysBetween(startISO, todayISO()));
  const nextISO = (m && m.nextDate) || '';
  const daysToNext = nextISO ? daysBetween(todayISO(), nextISO) : null;
  const open = (rows || []).filter((r) => r.st.status !== 'done');
  const today = open.filter((r) => ['cancel', 'downgrade', 'debt', 'challenge'].includes(r.def.kind)).length;
  const receipt = open.filter((r) => r.def.kind === 'move').length;
  const december = open.filter((r) => r.def.kind === 'commit').length;
  return { startISO, doneOn, ageDays, nextISO, daysToNext, openCount: open.length, today, receipt, december };
}

// ---- Mark a decision's status by hand (persisted in the meeting
// record). It only ever counts as Done when the state backs it up —
// trackerStatus decides the effective status, this only records the
// household's own mark. ----
export function setTrackerStatus(state, id, status) {
  if (status !== 'done' && status !== 'progress' && status !== 'not-started') return false;
  const m = state.meetings && state.meetings[state.currentMonth];
  if (!m) return false;
  if (!m.tracker || typeof m.tracker !== 'object') m.tracker = {};
  m.tracker[id] = status;
  state.sample = false;
  return true;
}

// ---- The receipt: written when a yes actually moves something, so
// a one-off action has a record even though the pots forget. The
// receipt also snapshots the decision itself — title and $ value —
// so the tracker can keep showing a decision that has left the
// live agenda, Done, with the figure it was worth. ----
export function recordReceipt(state, def, effect, extra) {
  const m = state.meetings && state.meetings[state.currentMonth];
  if (!m || !def) return;
  if (!m.receipts || typeof m.receipts !== 'object') m.receipts = {};
  m.receipts[def.id] = Object.assign({
    on: todayISO(),
    effect: effect || '',
    kind: def.kind || '',
    title: def.title || '',
    yearlySaving: def.yearlySaving || 0,
    interestSaving: def.interestSaving || 0,
    link: def.link || '#/meeting',
    linkLabel: def.linkLabel || 'Money meeting →',
  }, extra || {});
  state.sample = false;
}

export function trackerHTML(state, defs, m) {
  const sum = trackerSummary(state, defs, m);
  const nextDefault = (m && m.nextDate) || '';
  const nextISO = nextDefault;
  const days = nextISO ? daysBetween(todayISO(), nextISO) : null;
  const nextLine = nextISO
    ? 'Next meeting ' + fmtDate(nextISO) + (days === 0 ? ' — today' : days === 1 ? ' — tomorrow' : days > 1 ? ' — in ' + days + ' days' : ' — ' + Math.abs(days) + ' days ago, set a new date below')
    : 'Next meeting: the first Sunday of next month.';
  const pill = (st) => st === 'done' ? '<span class="pill">Done ✓</span>' : st === 'progress' ? '<span class="pill warn">In progress</span>' : '<span class="pill over">Not started</span>';
  const valueOf = (d) => {
    const v = defValue(state, d);
    if (v.yearly > 0) return money(v.yearly) + ' a year';
    if (v.interest > 0) return money(v.interest) + ' less interest';
    if (d.kind === 'move') return '$100.00 one-off';
    if (d.kind === 'challenge') return 'one week paid';
    return '—';
  };
  const rows = sum.rows.map(({ def: d, st }) => {
    const cur = ((m && m.tracker) || {})[d.id] || '';
    const btn = (val, label) => '<button type="button" class="btn small ' + (cur === val ? 'primary' : 'ghost') + '" data-dt-status="' + d.id + ':' + val + '"' + (cur === val ? ' aria-pressed="true"' : '') + '>' + label + '</button>';
    const ver = verifiableLabel(d);
    const ageLine = 'On the table ' + sum.aging.ageDays + ' day' + (sum.aging.ageDays === 1 ? '' : 's') + (sum.aging.daysToNext === null ? '' : ' · ' + (sum.aging.daysToNext === 0 ? 'next meeting today' : sum.aging.daysToNext === 1 ? '1 day left until the next meeting' : sum.aging.daysToNext > 1 ? sum.aging.daysToNext + ' days left until the next meeting' : 'next meeting ' + Math.abs(sum.aging.daysToNext) + ' days ago')) + ' · ' + ver.short;
    return '<div class="mt-row" id="tracker-' + esc(d.id) + '"><span class="mt-ico ' + (st.status === 'done' ? 'good' : st.status === 'progress' ? 'flag' : '') + '">' + (st.status === 'done' ? '✓' : st.status === 'progress' ? '…' : '○') + '</span>'
      + '<div class="mt-body"><b>' + esc(rowTitle(state, d, m)) + ' ' + pill(st.status) + '</b>'
      + '<span>' + esc(st.note) + '</span>'
      + '<span class="muted small">' + esc(ageLine) + '</span>'
      + '<span class="muted small">Worth ' + esc(valueOf(d)) + ' · <a href="' + d.link + '">' + esc(d.linkLabel) + '</a></span>'
      + '<span>' + btn('done', 'Mark done') + ' ' + btn('progress', 'In progress') + ' ' + btn('not-started', 'Not started') + '</span></div></div>';
  }).join('');
  const doneLine = sum.doneCount === sum.total
    ? 'Every decision is done — the full ' + money(sum.totalYearly) + ' a year' + (sum.totalInterest > 0 ? ' and ' + money(sum.totalInterest) + ' less interest' : '') + ' is banked.'
    : sum.doneCount > 0
      ? money(sum.doneYearly) + ' a year' + (sum.doneInterest > 0 ? ' and ' + money(sum.doneInterest) + ' less interest' : '') + ' banked so far, of ' + money(sum.totalYearly) + ' a year' + (sum.totalInterest > 0 ? ' and ' + money(sum.totalInterest) + ' less interest' : '') + ' if every decision goes yes.'
      : 'Nothing banked yet — ' + money(sum.totalYearly) + ' a year' + (sum.totalInterest > 0 ? ' and ' + money(sum.totalInterest) + ' less interest' : '') + ' is on the table if every decision goes yes.';
  return '<div class="card" id="decision-tracker" style="margin-top:16px"><h2>Decisions tracker — following up</h2>'
    + '<p class="muted small" style="margin-top:0">Saying yes at the table is the start, not the finish. Each decision below is checked against the page it lands on — a cancel only counts as Done when the subscription shows cancelled, a hand-marked Done with the subscription still active stays In progress and says so. ' + esc(nextLine) + '</p>'
    + '<div class="grid kpis" style="margin-top:8px">'
    + '<div class="card kpi' + (sum.doneCount === sum.total ? ' good' : '') + '"><div class="kpi-label">Decisions done</div><div class="kpi-value num">' + sum.doneCount + ' of ' + sum.total + '</div><div class="kpi-sub">' + esc(doneLine) + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Next meeting</div><div class="kpi-value num">' + esc(fmtDate(nextISO)) + '</div><div class="kpi-sub">' + esc(nextLine) + '</div></div>'
    + '</div>'
    + '<div class="card" id="decision-aging" style="margin-top:12px"><h3 style="margin-top:0">Before the next meeting — ' + esc(fmtDate(nextISO)) + (sum.aging.daysToNext === null ? '' : sum.aging.daysToNext === 0 ? ', today' : sum.aging.daysToNext === 1 ? ', tomorrow' : sum.aging.daysToNext > 1 ? ', in ' + sum.aging.daysToNext + ' days' : ', ' + Math.abs(sum.aging.daysToNext) + ' days ago') + '</h3>'
    + '<p style="margin-bottom:4px"><b>' + sum.aging.openCount + ' of ' + sum.total + ' decisions still open — ' + money(sum.openYearly) + ' a year' + (sum.openInterest > 0 ? ' and ' + money(sum.openInterest) + ' less interest' : '') + ' still on the table.</b></p>'
    + '<p style="margin-bottom:4px">' + sum.aging.today + ' of them ' + (sum.aging.today === 1 ? 'is' : 'are') + ' checkable today on ' + (sum.aging.today === 1 ? 'its' : 'their') + ' outcome page' + (sum.aging.receipt > 0 ? '; ' + sum.aging.receipt + ' (the washing-machine move) only from the meeting receipt' : '') + (sum.aging.december > 0 ? '; ' + sum.aging.december + ' (the groceries commitment) only when December closes' : '') + '.</p>'
    + '<p class="muted small" style="margin-bottom:0">These decisions have been on the table ' + sum.aging.ageDays + ' day' + (sum.aging.ageDays === 1 ? '' : 's') + (sum.aging.doneOn ? ', since the meeting was held on ' + fmtDate(sum.aging.doneOn) + '.' : ', since the November meeting month began on ' + fmtDate(sum.aging.startISO) + ' — the meeting has not been marked done, so no held date is recorded and the age counts from the month instead.') + ' A decision marked Done by hand but not backed by its outcome page still counts as In progress and banks $0.00.</p></div>'
    + '<div style="margin-top:12px">' + rows + '</div>'
    + '<p class="muted small">A decision whose outcome the state cannot check says so in plain words — the washing-machine move has only the meeting receipt, and the groceries commitment cannot be judged until December closes. Nothing here is guessed.</p></div>';
}
