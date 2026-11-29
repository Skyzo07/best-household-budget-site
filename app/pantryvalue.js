// Hearth & Home Budget — pantry value (v43): what the food
// already in the house is worth, worked out live from the
// records the household keeps — the 8 pantry staples at their
// restock price, plus the grocery-list items already bought and
// not yet cooked with. The method is stated on the page, and
// nothing is guessed: the stock notes give no exact fraction
// ("half a bottle", "a splash left"), so no fraction is ever
// applied — a staple counts at its full restock price, and the
// page says so. The same honesty rules the cover figures: only
// a staple with a countable stock AND a weekly use recorded in
// the pantry plan gets a "weeks of cover" number; the rest say
// plainly that no weekly use is recorded. Cooking a dinner uses
// up its countable pantry ingredients — one tin of beans per
// bean chilli — so the value falls by exactly that tin's price
// and comes back in full when the dinner is unticked.
// Lazy-loaded through grocery.js, so it never touches the first load.
import { money } from './data.js';
import { PANTRY_DISHES } from './grocery.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

const WORD_NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// A countable stock is a stock note that names a number of
// whole units — "Two tins left". "Half a bottle", "a splash
// left" and "plenty left" name no count, so they return null
// instead of an invented fraction. The check runs on the stock
// note only, never on the name — "flour" contains "low", and
// must never count as running low on that account.
export function stockUnits(pantryItem) {
  const stock = String((pantryItem && pantryItem.stock) || '');
  const m = stock.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+tins?\b/i);
  if (!m) return null;
  const raw = m[1].toLowerCase();
  return /^\d+$/.test(raw) ? Number(raw) : (WORD_NUMBERS[raw] || null);
}

// "Running low" is what the stock note itself says — "running
// low", "low", "nearly out" — matched as whole words, so
// "About 1 kg left" never counts: "about" holds "out" inside
// it, and the flour is not running low on that account. A note
// that only says how much is left ("About 1 kg left", "Half a
// box left", "Plenty left") is not running low.
export function isRunningLow(pantryItem) {
  return /\blow\b|\bout\b/i.test(String((pantryItem && pantryItem.stock) || ''));
}

// How many times a week the pantry plan cooks with a staple:
// the pantry dishes that name it as an ingredient. Tinned
// beans appears in one dish a week (bean chilli); soy sauce in
// one (stir-fry) — but a splash a week is no countable use, so
// only a staple with countable units ever gets a cover figure.
export function weeklyUses(name) {
  let n = 0;
  for (const d of PANTRY_DISHES) {
    if ((d.needs || []).some((x) => x.name === name)) n += 1;
  }
  return n;
}

// The tins, bottles and packs the cooking has already used up:
// every cooked dinner in the pantry-plan week, and each of its
// ingredients that matches a countable pantry staple. Derived
// from the cooked map every render, so unticking a dinner
// restores its ingredients exactly — nothing is stored twice.
export function cookedDeductions(state) {
  const grocery = state.grocery || {};
  const plan = grocery.autoPlan;
  const pantry = grocery.pantry || [];
  if (!plan || !Array.isArray(plan.dishes)) return [];
  const cooked = grocery.cooked || {};
  const out = [];
  for (const key of Object.keys(cooked)) {
    const parts = key.split(':');
    if (parts.length !== 2) continue;
    const off = Number(parts[0]), idx = Number(parts[1]);
    if (off !== plan.offset || !Number.isInteger(idx)) continue;
    const dish = PANTRY_DISHES[idx];
    if (!dish) continue;
    for (const need of (dish.needs || [])) {
      const staple = pantry.find((p) => p.name === need.name);
      if (!staple || stockUnits(staple) === null) continue;
      out.push({ dish: plan.dishes[idx] ? plan.dishes[idx].dish : dish.dish, ingredient: need.name, amount: r2(need.price) });
    }
  }
  return out;
}

export function pantryValueSummary(state) {
  const grocery = state.grocery || {};
  const pantry = Array.isArray(grocery.pantry) ? grocery.pantry : [];
  const list = Array.isArray(grocery.list) ? grocery.list : [];
  // Grocery items the cooking already used up: their ids sit in
  // the cooked map, so they are no longer on hand even though
  // the tick that marked them bought is still set.
  const usedIds = {};
  const cooked = grocery.cooked || {};
  for (const key of Object.keys(cooked)) {
    for (const id of ((cooked[key] || {}).used || [])) usedIds[id] = true;
  }
  const staples = pantry.map((p) => {
    const units = stockUnits(p);
    const uses = weeklyUses(p.name);
    return {
      id: p.id, name: p.name, stock: p.stock || '', price: r2(Number(p.price) || 0),
      low: isRunningLow(p), units,
      coverWeeks: units !== null && uses > 0 ? units / uses : null,
      usesPerWeek: uses,
    };
  });
  const staplesTotal = r2(staples.reduce((a, s) => a + s.price, 0));
  const bought = list
    .filter((i) => i.checked && !usedIds[i.id])
    .map((i) => ({ id: i.id, name: i.name, qty: i.qty || 1, price: r2(Number(i.price) || 0), line: r2((Number(i.price) || 0) * (i.qty || 1)) }));
  const boughtTotal = r2(bought.reduce((a, b) => a + b.line, 0));
  const deductions = cookedDeductions(state);
  const cookedTotal = r2(deductions.reduce((a, d) => a + d.amount, 0));
  const low = staples.filter((s) => s.low);
  const lowTotal = r2(low.reduce((a, s) => a + s.price, 0));
  return {
    staples, staplesTotal, bought, boughtTotal,
    deductions, cookedTotal, low, lowTotal,
    total: r2(staplesTotal + boughtTotal - cookedTotal),
  };
}

export function pantryValueHTML(state) {
  const s = pantryValueSummary(state);
  const head = '<div class="card" id="grocery-pantry-value" style="margin-top:16px"><h2>What the pantry is worth — ' + money(s.total) + ' on hand</h2>'
    + '<p class="muted small" style="margin-top:0">The food already in the house, priced from the household’s own records — not a guess. '
    + '<b>' + money(s.staplesTotal) + '</b> is the ' + s.staples.length + ' pantry staples below at their restock price (what a full replacement of each one costs), plus '
    + '<b>' + money(s.boughtTotal) + '</b> of grocery-list items already bought and not yet cooked with'
    + (s.cookedTotal > 0 ? ', less <b>' + money(s.cookedTotal) + '</b> already cooked with this week' : '')
    + '. The stock notes give no exact fraction — “half a bottle”, “a splash left” — so no fraction is ever applied: a staple counts at its full restock price, and the page says so instead of inventing a half-price bottle.</p>'
    + '<div class="grid kpis" style="margin-bottom:12px">'
    + '<div class="card kpi"><div class="kpi-label">Pantry value</div><div class="kpi-value num">' + money(s.total) + '</div><div class="kpi-sub">' + s.staples.length + ' staples + ' + s.bought.length + ' bought item' + (s.bought.length === 1 ? '' : 's') + ' on hand</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Pantry staples</div><div class="kpi-value num">' + money(s.staplesTotal) + '</div><div class="kpi-sub">Restock price of all ' + s.staples.length + ' staples</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Bought, on hand</div><div class="kpi-value num">' + money(s.boughtTotal) + '</div><div class="kpi-sub">' + (s.bought.length ? s.bought.map((b) => esc(b.name)).join(', ') : 'Nothing bought yet this week') + '</div></div>'
    + '<div class="card kpi' + (s.low.length ? ' warn' : ' good') + '"><div class="kpi-label">Running low</div><div class="kpi-value num">' + s.low.length + ' staple' + (s.low.length === 1 ? '' : 's') + '</div><div class="kpi-sub">' + money(s.lowTotal) + ' to restock them all</div></div>'
    + '</div>';
  const stapleRows = s.staples.length
    ? s.staples.map((p) => {
        const cover = p.coverWeeks !== null
          ? '<b>' + p.coverWeeks + ' week' + (p.coverWeeks === 1 ? '' : 's') + '</b><span class="muted small" style="display:block">' + p.units + ' tin' + (p.units === 1 ? '' : 's') + ' on hand · 1 tin a week in the pantry plan</span>'
          : '<span class="muted">No weekly use recorded</span><span class="muted small" style="display:block">' + (p.units === null ? 'No countable stock and no usual weekly use — no cover figure is guessed.' : 'A weekly use is recorded, but the stock is not countable (“' + esc(p.stock) + '”).') + '</span>';
        return '<tr><td style="text-align:left"><b>' + esc(p.name) + '</b>' + (p.low ? ' <span class="pill warn">Running low</span>' : '') + '</td>'
          + '<td>' + esc(p.stock) + '</td>'
          + '<td class="amount">' + money(p.price) + '<span class="muted small" style="display:block">to restock</span></td>'
          + '<td>' + cover + '</td>'
          + '<td><button class="icon-btn" data-pantry-add="' + esc(p.id) + '">Add to list</button></td></tr>';
      }).join('')
    : '';
  const stapleTable = '<h3>Pantry staples — ' + s.staples.length + ' on the shelf, ' + money(s.staplesTotal) + ' to replace them all</h3>'
    + (stapleRows
      ? '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Staple</th><th>Stock as recorded</th><th class="amount">Restock price</th><th>Weeks of cover</th><th></th></tr></thead><tbody>' + stapleRows + '</tbody></table></div>'
      : '<p class="empty">No pantry staples recorded — add the first one and its restock price appears here.</p>');
  const boughtBlock = '<h3 style="margin-top:16px">Already bought, still on hand — ' + money(s.boughtTotal) + '</h3>'
    + (s.bought.length
      ? '<ul class="tx-list">' + s.bought.map((b) => '<li><span class="tx-main"><b>' + esc(b.name) + '</b><span>' + (b.qty > 1 ? b.qty + ' × ' : '') + money(b.price) + ' each</span></span><span class="tx-amt">' + money(b.line) + '</span></li>').join('') + '</ul>'
        + '<p class="muted small">These are the grocery-list items ticked bought and not yet cooked with. Tick a bought item off in the list above and it leaves this total; cook a dinner that uses it and it leaves too.</p>'
      : '<p class="muted small">Nothing bought yet this week — tick items off on the grocery list above (or press “Buy this list”) and their value lands here.</p>');
  const lowBlock = '<h3 style="margin-top:16px">Running low — ' + s.low.length + ' staple' + (s.low.length === 1 ? '' : 's') + ', ' + money(s.lowTotal) + ' to restock</h3>'
    + (s.low.length
      ? '<ul class="tx-list">' + s.low.map((p) => '<li><span class="tx-ico" style="background:#8a2b2b22;color:#8a2b2b">!</span><span class="tx-main"><b>' + esc(p.name) + '</b><span>' + esc(p.stock) + ' · ' + money(p.price) + ' to restock</span></span><button class="icon-btn" data-pantry-add="' + esc(p.id) + '">Add to list</button></li>').join('') + '</ul>'
        + '<p class="muted small">“Running low” is what the stock note itself says — a note that only says how much is left (“About 1 kg left”, “Plenty left”) is not running low. “Add to list” puts the restock on the grocery list at its usual price.</p>'
      : '<p class="muted small">Nothing is running low — every staple’s stock note says there is enough for now.</p>');
  const cookedBlock = s.deductions.length
    ? '<h3 style="margin-top:16px">Already cooked with this week — −' + money(s.cookedTotal) + '</h3>'
      + '<ul class="tx-list">' + s.deductions.map((d) => '<li><span class="tx-main"><b>' + esc(d.dish) + '</b><span>Used up one ' + esc(d.ingredient) + ' from the pantry</span></span><span class="tx-amt">−' + money(d.amount) + '</span></li>').join('') + '</ul>'
      + '<p class="muted small">Only ingredients with a countable stock are deducted when cooked — tinned beans: two tins on hand, one tin per bean chilli, ' + money(2.60) + ' a tin. The other pantry ingredients are part-used by cooking (a splash of soy sauce, a pinch of spice) in amounts the household never recorded, so cooking those dinners leaves the value unchanged rather than guessing a fraction. Untick a dinner and its ingredients come back in full.</p>'
    : '<p class="muted small" style="margin-top:16px">Cook a dinner from the pantry plan above and its countable pantry ingredients leave this total — one tin of beans per bean chilli (' + money(2.60) + '). Untick the dinner and the tin comes back.</p>';
  return head + stapleTable + boughtBlock + lowBlock + cookedBlock + '</div>';
}
