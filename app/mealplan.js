// Hearth & Home Budget — meal-plan week calendar (v34): the week's
// seven dinners as a visual Mon–Sun calendar on the Groceries page,
// built from the plan the household already has — nothing invented.
//   * When the pantry auto-plan exists (v9: seven pantry dinners,
//     $102.00 for the week), the calendar shows THAT week: each day
//     names the dinner, its cost, and whether every ingredient it
//     needs is already on the grocery list or still missing (with the
//     missing price). The two missing ingredients and their $6.80
//     total come from missingPlanIngredients, the same count the plan
//     card below shows, so the two can never disagree.
//   * Before any auto-plan is made, the calendar shows the current
//     rotating week's dinners instead, with a button to plan next
//     week from the pantry — the calendar is never an empty box.
//   * "Cooked tonight" ticks a dinner done and stays ticked: the
//     tick is stored in state.grocery.cooked, so it survives a
//     reload. Cooking also uses up the dinner's ingredients — any of
//     them still on the grocery list are ticked off as used, and the
//     tick remembers which ones, so unticking a dinner puts exactly
//     those items back on the list. The week's progress (dinners
//     cooked, money cooked) is read off the same cooked map by the
//     Dashboard grocery strip, so the strip and the calendar agree.
// Lazy-loaded through grocery.js, so it never touches the first load.
import { money, money0, monthLabel, categoryById } from './data.js';
import { PANTRY_DISHES, weekMeals, weekStart, weekLabel, missingPlanIngredients } from './grocery.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function isoOf(y, m, d) {
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

// The cooked map: keys are "offset:index", values are the grocery-list
// item ids the cooking used up (so unticking restores exactly those).
export function cookedStore(state) {
  if (!state.grocery) state.grocery = { offset: 0, list: [], pantry: [], overrides: {} };
  if (!state.grocery.cooked || typeof state.grocery.cooked !== 'object') state.grocery.cooked = {};
  return state.grocery.cooked;
}

function isCooked(state, offset, index) {
  const c = (state.grocery && state.grocery.cooked) || {};
  return !!c[offset + ':' + index];
}

// The week the calendar shows: the auto-plan week when one exists,
// otherwise the week the grocery page is currently on.
export function mealPlanWeek(state) {
  const grocery = state.grocery || { offset: 0, list: [], pantry: [], overrides: {} };
  const plan = grocery.autoPlan;
  const list = grocery.list || [];
  if (plan) {
    const offset = plan.offset;
    const cooked = cookedStore(state);
    const dishes = plan.dishes.map((d, i) => {
      const needs = (PANTRY_DISHES[i] ? PANTRY_DISHES[i].needs : []).map((n) => ({
        name: n.name,
        price: n.price,
        inStock: list.some((x) => x.name === n.name && !x.checked),
      }));
      return { day: DAYS[i], dish: d.dish, cost: d.cost, index: i, needs, cooked: !!cooked[offset + ':' + i] };
    });
    const missing = missingPlanIngredients(state);
    const missingTotal = Math.round(missing.reduce((a, n) => a + n.price, 0) * 100) / 100;
    const weekCost = Math.round(dishes.reduce((a, d) => a + d.cost, 0) * 100) / 100;
    const cookedCount = dishes.filter((d) => d.cooked).length;
    const cookedCost = Math.round(dishes.filter((d) => d.cooked).reduce((a, d) => a + d.cost, 0) * 100) / 100;
    return { offset, isAuto: true, dishes, weekCost, cookedCount, cookedCost, missing, missingTotal };
  }
  const offset = grocery.offset || 0;
  const cooked = cookedStore(state);
  const dishes = weekMeals(state).map((m) => ({
    day: m.day, dish: m.dish, cost: m.cost, index: m.index, needs: [], cooked: !!cooked[offset + ':' + m.index],
  }));
  const weekCost = Math.round(dishes.reduce((a, d) => a + d.cost, 0) * 100) / 100;
  const cookedCount = dishes.filter((d) => d.cooked).length;
  const cookedCost = Math.round(dishes.filter((d) => d.cooked).reduce((a, d) => a + d.cost, 0) * 100) / 100;
  return { offset, isAuto: false, dishes, weekCost, cookedCount, cookedCost, missing: [], missingTotal: 0 };
}

// The week's progress, for the Dashboard grocery strip — read off
// the same cooked map the calendar ticks, so the two agree.
export function mealPlanProgress(state) {
  const w = mealPlanWeek(state);
  return {
    cooked: w.cookedCount, total: w.dishes.length,
    weekCost: w.weekCost, cookedCost: w.cookedCost,
    isAuto: w.isAuto, label: weekLabel(w.offset),
  };
}

// Tick a dinner cooked: mark it done, and tick off as used every
// ingredient of it that is still on the grocery list. Returns the
// item names that were used up (empty when the cupboard already held
// everything, or the plan has no ingredient list for the dish).
export function cookDinner(state, offset, index) {
  const w = mealPlanWeek(state);
  if (w.offset !== offset) return null;
  const dish = w.dishes[index];
  if (!dish || dish.cooked) return null;
  const cooked = cookedStore(state);
  const used = [];
  const list = (state.grocery && state.grocery.list) || [];
  for (const need of (dish.needs || [])) {
    const item = list.find((x) => x.name === need.name && !x.checked);
    if (item) { item.checked = true; used.push(item.id); }
  }
  cooked[offset + ':' + index] = { used };
  state.sample = false;
  return { dish: dish.dish, usedNames: used.map((id) => (list.find((x) => x.id === id) || {}).name).filter(Boolean) };
}

// Untick a dinner: the dinner is planned again, and exactly the
// items its cooking used up go back on the list.
export function uncookDinner(state, offset, index) {
  const cooked = cookedStore(state);
  const rec = cooked[offset + ':' + index];
  if (!rec) return null;
  const list = (state.grocery && state.grocery.list) || [];
  for (const id of (rec.used || [])) {
    const item = list.find((x) => x.id === id);
    if (item) item.checked = false;
  }
  delete cooked[offset + ':' + index];
  state.sample = false;
  return true;
}

// The calendar itself: seven day cards, Mon–Sun, each with its
// dinner, cost, pantry status per ingredient, and its cooked tick;
// then the week's progress and the missing-ingredients shopping list.
export function mealPlanHTML(state) {
  const w = mealPlanWeek(state);
  const start = weekStart(w.offset);
  const dayCards = w.dishes.map((d) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d.index);
    const iso = isoOf(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
    const needLines = d.needs.length
      ? d.needs.map((n) => '<span class="meal-need ' + (n.inStock ? 'in' : 'out') + '">' + (n.inStock ? '✓ ' : '✗ ') + esc(n.name) + (n.inStock ? ' — on the list' : ' — missing · ' + money(n.price)) + '</span>').join('')
      : '<span class="meal-need">Pantry check comes with the pantry plan — press “Plan next week” below.</span>';
    const missingCount = d.needs.filter((n) => !n.inStock).length;
    return '<div class="meal-day' + (d.cooked ? ' done' : '') + '">'
      + '<div class="meal-top"><b>' + d.day + '</b><span>' + fmtDay(iso).replace(/^[^,]+, /, '') + '</span></div>'
      + '<div class="meal-dish">' + esc(d.dish) + '</div>'
      + '<div class="meal-cost">' + money(d.cost) + ' · ' + money0(d.cost / 4) + ' a head</div>'
      + '<div class="meal-needs">' + needLines + '</div>'
      + '<button type="button" class="btn small' + (d.cooked ? '' : ' ghost') + '" data-meal-cook="' + d.index + '" data-meal-week="' + w.offset + '" aria-label="Mark ' + esc(d.dish) + ' cooked">' + (d.cooked ? '✓ Cooked tonight' : 'Cooked tonight?') + '</button>'
      + (missingCount ? '<div class="meal-flag">' + missingCount + ' ingredient' + (missingCount === 1 ? '' : 's') + ' still to buy</div>' : '')
      + '</div>';
  }).join('');
  const missingList = w.isAuto
    ? (w.missing.length
      ? '<p style="margin:8px 0 0"><b>Shopping list for this plan — ' + w.missing.length + ' item' + (w.missing.length === 1 ? '' : 's') + ' still to buy, ' + money(w.missingTotal) + ' in total:</b> ' + w.missing.map((n) => esc(n.name) + ' (' + money(n.price) + ')').join(', ') + '. The rest is already in the cupboard or on the list — add them from the plan card below.</p>'
      : '<p class="pos" style="margin:8px 0 0"><b>Every ingredient for this week is already on the grocery list.</b></p>')
    : '<p style="margin:8px 0 0">This is the rotating plan — the pantry check and the shopping list appear once next week is planned from the pantry.</p>';
  return '<h2>Meal-plan week — ' + weekLabel(w.offset) + (w.isAuto ? ' <span class="pill">Planned from the pantry</span>' : '') + '</h2>'
    + '<p style="margin-top:0">Seven dinners, one for each night — ' + (w.isAuto ? 'built from what the cupboard already holds, ' : '') + '<b>' + money(w.weekCost) + ' for the week</b> (' + money0(w.weekCost / 7) + ' a dinner). Tick a dinner cooked once it is on the table: the tick sticks, the ingredients it used leave the shopping list, and the Dashboard strip counts it.</p>'
    + '<div class="meal-progress"><span><b>' + w.cookedCount + ' of ' + w.dishes.length + ' dinners cooked</b> · ' + money(w.cookedCost) + ' of ' + money(w.weekCost) + ' cooked</span><span class="muted">' + (w.cookedCount === w.dishes.length ? 'The whole week is cooked — well fed.' : (w.dishes.length - w.cookedCount) + ' dinner' + (w.dishes.length - w.cookedCount === 1 ? '' : 's') + ' still to cook') + '</span></div>'
    + '<div class="meal-grid">' + dayCards + '</div>'
    + missingList
    + (w.isAuto ? '' : '<p style="margin:12px 0 0"><button class="btn small" data-auto-plan>Plan next week from the pantry</button></p>');
}
