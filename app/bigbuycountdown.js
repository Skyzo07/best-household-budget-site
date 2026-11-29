// Hearth & Home Budget — big-purchase funding countdown (v48):
// the other half of the Big purchases plan. The plan page works out
// what has to be set aside every month; this card answers the
// question the household actually asks next — when is each purchase
// fully funded? The set-aside rate is the plan's own monthly total
// ($437 a month across the four purchases, worked out live from what
// is still to save and the months until each target date), and the
// money is handed out in funding order, earliest target first: the
// school fees are finished before a cent goes to the sofa. Each
// month's $437 goes to the first purchase still short, and the month
// its pot fills is its funded month. Counting starts in the current
// month — the same convention the plan page uses when it counts the
// months to a target — and the funded month is always checked
// against the purchase's own target date, so a purchase funded after
// its date is marked late in plain words instead of hidden. Set
// money aside with the + $25 / + $50 buttons and the countdown moves
// at once; Undo puts the last set-aside back exactly. Nothing here
// is stored: change a target date, a cost, or a pot, and every
// funded month moves with it. Lazy-loaded: it only loads when the
// Big purchases page is opened, so it never touches the first load.
import { bigbuyPlan, lastPotAdd } from './bigbuys.js';
import { money, monthLabel, shiftMonth } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The household's monthly set-aside rate: the plan's own monthly
// total for this set of purchases ($437 a month across the four —
// $80 school fees, $110 car, $122 washing machine, $125 sofa —
// worked out live from what is still to save and the months until
// each target date). It is the household's standing commitment, so
// it is held steady while the pots fill: a lump sum into one pot
// does not cut the monthly set-aside, it brings that purchase's
// funded month forward. The rate is therefore memoized per plan
// shape (the purchases, their costs and their target dates) within
// the session and recomputed live the moment the plan itself
// changes — a purchase added, removed, repriced or re-dated —
// while a set-aside or an Undo leaves it exactly where it was.
// A fresh load recomputes it from the state as loaded.
let cachedRate = null;
let cachedShape = '';

export function setAsideRate(state) {
  const plan = bigbuyPlan(state);
  const shape = plan.rows.map((r) => r.b.id + ':' + r.b.cost + ':' + r.b.target).sort().join('|');
  if (shape !== cachedShape) {
    cachedShape = shape;
    cachedRate = plan.totalNeeded;
  }
  return cachedRate;
}

// The funding countdown, worked out live. The rate is the plan's
// monthly set-aside total; the order is the plan's order (earliest
// target first). The waterfall: each month, the whole rate goes to
// the first purchase still short, then the next. A purchase already
// fully saved is funded in the current month. Returns the rows in
// funding order with their funded month, plus the totals.
export function fundingCountdown(state) {
  const plan = bigbuyPlan(state);
  const rate = setAsideRate(state);
  const rows = plan.rows.map((r, i) => ({
    b: r.b, saved: r.saved, remaining: r.remaining, pct: r.pct,
    targetKey: r.targetKey, order: i + 1, fundedKey: null, onTime: r.remaining <= 0,
  }));
  let monthKey = state.currentMonth;
  let monthBudget = rate;
  let guard = 0;
  for (const row of rows) {
    if (row.remaining <= 0) { row.fundedKey = state.currentMonth; row.onTime = true; continue; }
    if (rate <= 0) continue;
    let left = row.remaining;
    while (left > 0 && guard < 600) {
      guard++;
      const take = Math.min(monthBudget, left);
      left = Math.round((left - take) * 100) / 100;
      monthBudget = Math.round((monthBudget - take) * 100) / 100;
      if (left <= 0) { row.fundedKey = monthKey; break; }
      if (monthBudget <= 0) { monthKey = shiftMonth(monthKey, 1); monthBudget = rate; }
    }
  }
  for (const row of rows) {
    if (row.fundedKey) row.onTime = row.fundedKey <= row.targetKey;
  }
  return {
    rate, totalCost: plan.totalCost, totalSaved: plan.totalSaved,
    totalRemaining: plan.totalRemaining, rows,
    allOnTime: rows.length > 0 && rows.every((r) => r.onTime),
    lastFundedKey: rows.length ? rows[rows.length - 1].fundedKey : null,
  };
}

// Months from the current month to a funded month, for the "N months
// early" line: a funded month equal to the current month is 0.
export function monthsEarly(state, fundedKey, targetKey) {
  const [cy, cm] = state.currentMonth.split('-').map(Number);
  const [fy, fm] = String(fundedKey || '').split('-').map(Number);
  const [ty, tm] = String(targetKey || '').split('-').map(Number);
  if (!fy || !ty) return null;
  return (ty - fy) * 12 + (tm - fm);
}

const ORDER_WORDS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];

export function countdownHTML(state) {
  const cd = fundingCountdown(state);
  const undo = lastPotAdd();
  if (cd.rows.length === 0) {
    return '<div class="card" id="bb-countdown"><h2>Funding countdown</h2><p class="empty">No big purchases planned yet — add the first one on this page and the countdown works out when it is fully funded.</p></div>';
  }
  if (cd.rate <= 0) {
    return '<div class="card" id="bb-countdown"><h2>Funding countdown</h2><p>Every purchase is fully saved, so there is nothing left to fund — the set-aside rate is $0 a month and every pot is full. Add a new purchase below and the countdown starts again.</p></div>';
  }
  const head = '<div class="card" id="bb-countdown"><h2>Funding countdown — when is each one paid for?</h2>'
    + '<p style="margin-top:0">At <b>' + money(cd.rate) + ' a month</b> set aside — the plan’s own monthly total for this set of purchases — handed out in funding order, earliest target first: the school fees are finished before a cent goes to the sofa. Counting starts this month (' + monthLabel(state.currentMonth) + '), the same way the plan counts the months to a target. A lump sum into one pot does not cut the monthly set-aside — it brings that purchase’s funded month forward, and the purchases behind it too. <b>' + money(cd.totalRemaining) + ' still to set aside</b> across ' + cd.rows.length + ' purchases, ' + money(cd.totalSaved) + ' of ' + money(cd.totalCost) + ' already in the pots.</p>'
    + (cd.allOnTime
      ? '<div class="alert ok"><strong>All ready on time.</strong> Every purchase is fully funded before its target date — the last one, ' + esc(cd.rows[cd.rows.length - 1].b.name) + ', lands in ' + (cd.lastFundedKey ? monthLabel(cd.lastFundedKey) : '—') + '.</div>'
      : '<div class="alert" role="alert"><strong>One slips past its date.</strong> At ' + money(cd.rate) + ' a month the money runs out before a purchase’s target — the late one is marked below. Set aside more, or push its date out, and the countdown moves at once.</div>');
  const rowsHtml = cd.rows.map((r, i) => {
    const early = monthsEarly(state, r.fundedKey, r.targetKey);
    const fundedLine = !r.fundedKey
      ? 'No funded month — the set-aside rate does not cover this one'
      : r.remaining <= 0
        ? 'Already fully saved'
        : 'Fully funded <b>' + monthLabel(r.fundedKey) + '</b>' + (r.onTime
          ? (early > 0 ? ' — ' + early + ' month' + (early === 1 ? '' : 's') + ' before the ' + monthLabel(r.targetKey) + ' target' : ' — in the target month')
          : ' — after the ' + monthLabel(r.targetKey) + ' target');
    const pill = !r.fundedKey ? '<span class="pill over">Unfunded</span>'
      : r.onTime ? '<span class="pill">On time</span>' : '<span class="pill over">Late</span>';
    return '<tr><td><b>' + (ORDER_WORDS[i] || ('#' + (i + 1))) + ' — ' + esc(r.b.name) + '</b>'
      + '<span class="muted small" style="display:block">Needed by ' + monthLabel(r.targetKey) + ' · ' + money(r.saved) + ' of ' + money(r.b.cost) + ' set aside</span>'
      + '<span class="bar-row" style="display:block;margin-top:6px"><span class="bar" style="display:block"><i style="width:' + r.pct + '%;background:#1d6b4f"></i></span></span></td>'
      + '<td class="amount">' + money(r.remaining) + '<span class="muted small" style="display:block">' + r.pct + '% saved</span></td>'
      + '<td>' + fundedLine + '<span class="muted small" style="display:block">' + pill + '</span></td></tr>';
  }).join('');
  const undoLine = undo
    ? '<p style="margin-top:12px"><button type="button" class="btn small ghost" data-bb-pot-undo="1">Undo — take ' + money(undo.amount) + ' back out of ' + esc(undo.name) + '</button> <span class="muted small">Puts the last set-aside back exactly where it was.</span></p>'
    : '';
  return head
    + '<div class="table-scroll"><table><thead><tr><th>Funding order</th><th class="amount">Still to save</th><th>Fully funded</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
    + '<p class="muted small">The order is the purchase dates: the earliest target is funded first. Press + $25 or + $50 on a purchase above and its funded month moves earlier at once — and the purchases behind it move earlier too, because the months they were waiting for are freed.</p>'
    + undoLine
    + '</div>';
}
