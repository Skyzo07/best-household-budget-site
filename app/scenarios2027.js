// Hearth & Home Budget — 2027 scenarios: three ways next year could
// go, built on the Forecast page's own December trend projection
// held flat for twelve months. Stay the course is the projection
// as it stands; trim $200 a month off the moveable budgets; add
// $300 a month of side income; or do both at once. Every scenario
// shows the same columns — income, spending and saving for the
// year, the extra saving against staying the course, the month the
// net-worth target lands, and where net worth stands at the end of
// 2027 — so the four rows compare like for like. Nothing here is
// typed in by hand: the base comes from the forecast, the target
// and today's net worth from the Net worth page, and the two Apply
// buttons write real changes (budgets, or a recurring income rule)
// that the Budgets and Bills pages show at once — with Undo
// putting each one back exactly. Lazy-loaded through forecast.js,
// so it never touches the first load.
import { uid, shiftMonth, networthSummary } from './data.js';

// The $200-a-month trim, split across the three budgets the
// household can actually move without touching the rent or the
// bills: dining out gives up the most, groceries and fun the rest.
// The split is fixed, so Apply and Undo always agree about it.
export const TRIM_CUTS = { dining: 80, groceries: 60, fun: 60 };
export const TRIM_TOTAL = 200;
export const SIDE_AMOUNT = 300;
export const SIDE_RULE_NAME = 'Extra side income — 2027 plan';

// The scenario record on state: whether each change is applied,
// what the budgets were before the trim (so Undo restores them
// exactly), and which recurring rule the side income added (so
// Undo removes that rule and no other). Older saves get the
// defaults — nothing applied, nothing to undo.
export function scenariosStore(state) {
  if (!state.scenarios2027 || typeof state.scenarios2027 !== 'object') {
    state.scenarios2027 = { trimApplied: false, trimPrev: null, sideApplied: false, sideRuleId: null };
  }
  const s = state.scenarios2027;
  if (typeof s.trimApplied !== 'boolean') s.trimApplied = false;
  if (typeof s.sideApplied !== 'boolean') s.sideApplied = false;
  return s;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// The four scenarios from one monthly base — the December trend
// projection's income, spending and saving a month. Each row
// carries the yearly figures, the extra saving against staying
// the course, and the net-worth target date: the gap to the target
// (the Net worth page's own target and today's net worth) divided
// by that scenario's monthly saving, rounded up to whole months.
// The target is only $4,922.24 away on the sample household, so
// every scenario clears it in January 2027 — the rows differ on
// what the year ends with, not on when the target lands, and the
// card says so plainly instead of pretending otherwise.
export function buildScenarios2027(state, base) {
  const income = round2(Number(base.income) || 0);
  const spend = round2(Number(base.spend) || 0);
  const saved = round2(Number(base.saved) || 0);
  const nw = networthSummary(state);
  const target = nw.target;
  const gap = Math.max(0, round2(target - nw.net));
  const defs = [
    { id: 'base', label: 'Stay the course', income, spend, saved },
    { id: 'trim', label: 'Trim $200 a month', income, spend: round2(spend - TRIM_TOTAL), saved: round2(saved + TRIM_TOTAL) },
    { id: 'side', label: 'Side income +$300 a month', income: round2(income + SIDE_AMOUNT), spend, saved: round2(saved + SIDE_AMOUNT) },
    { id: 'both', label: 'Both — trim and side income', income: round2(income + SIDE_AMOUNT), spend: round2(spend - TRIM_TOTAL), saved: round2(saved + TRIM_TOTAL + SIDE_AMOUNT) },
  ];
  const rows = defs.map((d) => {
    const yearlyIncome = round2(d.income * 12);
    const yearlySpend = round2(d.spend * 12);
    const yearlySaved = round2(d.saved * 12);
    const monthsTo = gap <= 0 ? 0 : (d.saved > 0 ? Math.ceil(gap / d.saved) : -1);
    return {
      id: d.id,
      label: d.label,
      incomeMo: d.income,
      spendMo: d.spend,
      savedMo: d.saved,
      incomeYr: yearlyIncome,
      spendYr: yearlySpend,
      savedYr: yearlySaved,
      extraYr: round2(yearlySaved - round2(saved * 12)),
      monthsTo,
      targetKey: monthsTo > 0 ? shiftMonth(state.currentMonth, monthsTo) : (gap <= 0 ? state.currentMonth : null),
      netWorthEnd: round2(nw.net + yearlySaved),
    };
  });
  return { rows, baseSavedYr: round2(saved * 12), target, net: nw.net, gap, baseSavedMo: saved };
}

// The trim as a list of "Dining out $240 → $160" lines, read off
// the budgets as they stand when the trim is not applied, or off
// the remembered pre-trim budgets once it is — so the card always
// shows the real change, before and after.
export function trimLines(state) {
  const store = scenariosStore(state);
  const prev = store.trimApplied && store.trimPrev ? store.trimPrev : null;
  return Object.keys(TRIM_CUTS).map((id) => {
    const label = id === 'dining' ? 'Dining out' : id === 'groceries' ? 'Groceries' : 'Fun & family';
    const from = prev ? prev[id] : (Number(state.budgets[id]) || 0);
    return { id, label, from, cut: TRIM_CUTS[id], to: Math.max(0, round2(from - TRIM_CUTS[id])) };
  });
}

// Apply the trim: write the three lower budgets in, remembering
// what they were. Returns the cut lines, or null when the trim is
// already applied. The Budgets page shows the new limits at once.
export function applyTrim(state) {
  const store = scenariosStore(state);
  if (store.trimApplied) return null;
  const prev = {};
  for (const id of Object.keys(TRIM_CUTS)) prev[id] = Number(state.budgets[id]) || 0;
  store.trimPrev = prev;
  for (const id of Object.keys(TRIM_CUTS)) {
    state.budgets[id] = Math.max(0, round2(prev[id] - TRIM_CUTS[id]));
  }
  store.trimApplied = true;
  state.sample = false;
  return trimLines(state);
}

// Undo the trim: put the three budgets back to exactly what they
// were. Returns true when something was undone, false when the
// trim was never applied.
export function undoTrim(state) {
  const store = scenariosStore(state);
  if (!store.trimApplied || !store.trimPrev) return false;
  for (const id of Object.keys(TRIM_CUTS)) {
    if (typeof store.trimPrev[id] === 'number') state.budgets[id] = store.trimPrev[id];
  }
  store.trimApplied = false;
  store.trimPrev = null;
  state.sample = false;
  return true;
}

// Apply the side income: add a recurring income rule of $300 a
// month, the same kind of rule the Bills page already lists, so it
// shows up there at once — active, not yet posted for this month,
// ready for "Post now" like any other rule. Returns the rule, or
// null when it is already applied.
export function applySideIncome(state) {
  const store = scenariosStore(state);
  if (store.sideApplied) return null;
  if (!Array.isArray(state.recurring)) state.recurring = [];
  const rule = {
    id: uid('rule'),
    name: SIDE_RULE_NAME,
    kind: 'income',
    category: 'side',
    amount: SIDE_AMOUNT,
    day: 14,
    active: true,
    lastPosted: '',
  };
  state.recurring.push(rule);
  store.sideApplied = true;
  store.sideRuleId = rule.id;
  state.sample = false;
  return rule;
}

// Undo the side income: remove exactly the rule Apply added, and
// no other — a rule the household added by hand with the same name
// is left alone, because the undo goes by id, not by name.
export function undoSideIncome(state) {
  const store = scenariosStore(state);
  if (!store.sideApplied || !store.sideRuleId) return false;
  const before = (state.recurring || []).length;
  state.recurring = (state.recurring || []).filter((r) => r.id !== store.sideRuleId);
  if (state.recurring.length === before) return false;
  store.sideApplied = false;
  store.sideRuleId = null;
  state.sample = false;
  return true;
}
