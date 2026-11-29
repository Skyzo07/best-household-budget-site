// Hearth & Home Budget — 2026 in review (v33): one annual card
// per household member, plus the shared household card and a
// household total row — every figure recomputed live from the
// household's own 2026 transactions, nothing typed in by hand.
//   * A member's year is their TAGGED spending only: transactions
//     with their name on them. Their annual allowance is their
//     monthly allowance times the months of the year so far.
//     Top category, biggest single purchase, months inside their
//     allowance and November no-spend days all come from the same
//     tagged set, and each card also shows the November anchor
//     (what they spent of that month's allowance) so it agrees
//     with the monthly card above it.
//   * Honest limit, stated on the page: spending has only been
//     tagged to a person since November 2026, so the earlier months
//     show $0 tagged — that is $0 tagged, not $0 spent. Daniel has
//     no tagged spending at all yet, and his card says so plainly
//     instead of dressing it up.
//   * The shared card counts everything with nobody tagged on it
//     (rent, bills, the weekly shop), and the household row totals
//     the whole year: income, spending, saving, and the tagged
//     versus shared split. The shared card reuses the heatmap's own
//     day table for its quiet days and months inside, so the two
//     pages cannot disagree. Lazy-loaded through members.js, so it
//     never touches the first load.
import { money, monthLabel, categoryById, todayISO, memberChallengeStore } from './data.js';
import { buildDayTable } from './heatmap.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function bankedAmount(entry) {
  if (typeof entry === 'number') return entry;
  if (entry && typeof entry.amount === 'number') return entry.amount;
  return 0;
}

export function memberBankedYear(state, whoId) {
  if (!state.banked) return 0;
  let total = 0;
  for (const k of Object.keys(state.banked)) {
    if (k.startsWith(whoId + '|')) total += bankedAmount(state.banked[k]);
  }
  return r2(total);
}

// One person's whole year, from their tagged transactions.
export function memberYearReview(state, whoId) {
  const year = Number(state.currentMonth.slice(0, 4));
  const monthCount = Number(state.currentMonth.slice(5, 7));
  const a = (state.allowances || []).find((x) => x.id === whoId);
  if (!a) return null;
  const monthly = a.monthly;
  const annualAllow = r2(monthly * monthCount);
  let spent = 0;
  const byCat = {};
  let biggest = null;
  const byMonth = {};
  for (const t of (state.transactions || [])) {
    if (t.kind !== 'expense' || t.who !== whoId || !String(t.date).startsWith(String(year))) continue;
    spent = r2(spent + t.amount);
    byCat[t.category] = r2((byCat[t.category] || 0) + t.amount);
    if (!biggest || t.amount > biggest.amount) biggest = t;
    const mk = t.date.slice(0, 7);
    byMonth[mk] = r2((byMonth[mk] || 0) + t.amount);
  }
  let topCat = null;
  for (const id of Object.keys(byCat)) {
    if (!topCat || byCat[id] > topCat.amount) topCat = { id, label: categoryById(id).label, amount: byCat[id] };
  }
  let monthsInside = 0;
  for (let m = 1; m <= monthCount; m++) {
    const key = year + '-' + String(m).padStart(2, '0');
    if ((byMonth[key] || 0) <= monthly) monthsInside++;
  }
  // November no-spend days: days of the current month so far with
  // no expense tagged to this person.
  const todayDay = Math.min(Number(todayISO().slice(8, 10)), new Date(year, monthCount, 0).getDate());
  const spentDays = new Set();
  for (const t of (state.transactions || [])) {
    if (t.kind === 'expense' && t.who === whoId && t.date.startsWith(state.currentMonth)) spentDays.add(Number(t.date.slice(8, 10)));
  }
  let novQuiet = 0;
  for (let d = 1; d <= todayDay; d++) if (!spentDays.has(d)) novQuiet++;
  const novSpent = r2(byMonth[state.currentMonth] || 0);
  const chs = memberChallengeStore(state);
  const ch = chs[whoId] || { target: 100, name: a.who + '’s challenge' };
  const banked = memberBankedYear(state, whoId);
  const chPct = ch.target > 0 ? Math.min(100, Math.round((banked / ch.target) * 100)) : 0;
  return {
    id: whoId, who: a.who, role: a.role, monthly, annualAllow, spent,
    pct: annualAllow > 0 ? Math.min(100, Math.round((spent / annualAllow) * 100)) : 0,
    topCat, biggest, monthsInside, monthCount,
    novSpent, novQuiet, todayDay, banked,
    challenge: { name: ch.name, target: ch.target, pct: chPct, done: banked >= ch.target },
    hasTagged: spent > 0,
  };
}

// Everything nobody is tagged on: rent, bills, the weekly shop.
export function sharedYearReview(state) {
  const year = Number(state.currentMonth.slice(0, 4));
  const monthCount = Number(state.currentMonth.slice(5, 7));
  let spent = 0;
  const byCat = {};
  let biggest = null;
  for (const t of (state.transactions || [])) {
    if (t.kind !== 'expense' || t.who || !String(t.date).startsWith(String(year))) continue;
    spent = r2(spent + t.amount);
    byCat[t.category] = r2((byCat[t.category] || 0) + t.amount);
    if (!biggest || t.amount > biggest.amount) biggest = t;
  }
  let topCat = null;
  for (const id of Object.keys(byCat)) {
    if (!topCat || byCat[id] > topCat.amount) topCat = { id, label: categoryById(id).label, amount: byCat[id] };
  }
  // Months inside and quiet days come from the heatmap's own day
  // table, so this card and the Streaks heatmap agree by construction.
  const table = buildDayTable(state);
  const totalBudget = table.totalBudget;
  return {
    spent, topCat, biggest, monthsInside: table.monthsInside,
    monthCount, quietDays: table.counts.quiet, daysCounted: table.pastCount,
    currentRun: table.currentRun, longestRun: table.longestRun,
    totalBudget, year,
  };
}

// The household's whole year: everything in, everything out.
export function householdYearReview(state) {
  const year = Number(state.currentMonth.slice(0, 4));
  const monthCount = Number(state.currentMonth.slice(5, 7));
  let income = 0, spent = 0, tagged = 0, count = 0;
  for (const t of (state.transactions || [])) {
    if (!String(t.date).startsWith(String(year))) continue;
    count++;
    if (t.kind === 'income') income = r2(income + t.amount);
    else {
      spent = r2(spent + t.amount);
      if (t.who) tagged = r2(tagged + t.amount);
    }
  }
  const totalAllowAnnual = r2((state.allowances || []).reduce((a, p) => a + p.monthly, 0) * monthCount);
  return {
    year, monthCount, count, income, spent, saved: r2(income - spent),
    savePct: income > 0 ? Math.round(((income - spent) / income) * 1000) / 10 : 0,
    tagged, shared: r2(spent - tagged), totalAllowAnnual,
  };
}

function memberYearCard(r) {
  const color = r.id === 'maya' ? '#1d6b4f' : r.id === 'daniel' ? '#2b5f8a' : r.id === 'sofia' ? '#c25e7a' : '#7a5c1e';
  const novLeft = r2(r.monthly - r.novSpent);
  return '<div class="card member-card"><div class="member-top"><span class="member-ava" style="background:' + color + '22;color:' + color + '">' + esc(r.who.charAt(0)) + '</span>'
    + '<div><h3>' + esc(r.who) + '’s 2026</h3><p class="muted small" style="margin:0">' + esc(r.role) + ' · ' + money(r.monthly) + ' a month</p></div>'
    + '<span class="pill">' + r.monthsInside + ' of ' + r.monthCount + ' months inside</span></div>'
    + '<p style="margin:12px 0 4px"><b>' + money(r.spent) + '</b> spent of <b>' + money(r.annualAllow) + '</b> annual allowance · ' + r.pct + '%</p>'
    + '<div class="bar"><i style="width:' + r.pct + '%;background:' + color + '"></i></div>'
    + '<p class="muted small" style="margin:10px 0 4px">November anchor: <b>' + money(r.novSpent) + '</b> of ' + money(r.monthly) + ' — ' + money(Math.max(0, novLeft)) + ' left this month.</p>'
    + (r.hasTagged
      ? '<p class="muted small" style="margin:4px 0">Top category: <b>' + esc(r.topCat.label) + '</b> — ' + money(r.topCat.amount) + (r.spent > 0 ? ' (' + Math.round(r.topCat.amount / r.spent * 100) + '% of the year’s tagged spending)' : '') + '</p>'
        + '<p class="muted small" style="margin:4px 0">Biggest single purchase: ' + esc(r.biggest.description) + ' — ' + money(r.biggest.amount) + ' (' + monthLabel(r.biggest.date.slice(0, 7)) + ' ' + Number(r.biggest.date.slice(8, 10)) + ').</p>'
      : '<p class="muted small" style="margin:4px 0">Nothing tagged to ' + esc(r.who) + ' in ' + r.monthCount + ' months yet — the allowance is untouched on paper. Tag spending to ' + esc(r.who) + ' from the Transactions page and this card fills in.</p>')
    + '<p class="muted small" style="margin:4px 0">' + r.novQuiet + ' no-spend days in November (of ' + r.todayDay + ' days so far) · ' + r.monthsInside + ' of ' + r.monthCount + ' months inside the allowance.</p>'
    + '<div class="bar-row" style="margin-top:10px"><div class="bar-top"><span><b>Challenge: ' + esc(r.challenge.name) + '</b></span><span>' + money(r.banked) + ' of ' + money(r.challenge.target) + ' · ' + r.challenge.pct + '%</span></div>'
    + '<div class="bar"><i style="width:' + r.challenge.pct + '%;background:' + color + '"></i></div></div>'
    + '<p style="margin:10px 0 0"><a class="btn small ghost" href="#/members/' + r.id + '">Open ' + esc(r.who) + '’s page →</a></p>'
    + '</div>';
}

export function yearReviewHTML(state) {
  const people = (state.allowances || []).map((a) => memberYearReview(state, a.id)).filter(Boolean);
  const shared = sharedYearReview(state);
  const hh = householdYearReview(state);
  const cards = people.map(memberYearCard).join('');
  const sharedCard = '<div class="card member-card"><div class="member-top"><span class="member-ava" style="background:#1d6b4f22;color:#1d6b4f">H</span>'
    + '<div><h3>Shared — the household</h3><p class="muted small" style="margin:0">Rent, bills, the weekly shop · nobody tagged</p></div>'
    + '<span class="pill">' + shared.monthsInside + ' of ' + shared.monthCount + ' months inside</span></div>'
    + '<p style="margin:12px 0 4px"><b>' + money(shared.spent) + '</b> spent in ' + shared.year + ' with nobody tagged — ' + Math.round(shared.spent / Math.max(hh.spent, 1) * 100) + '% of everything the household spent.</p>'
    + '<div class="bar"><i style="width:' + Math.round(shared.spent / Math.max(hh.spent, 1) * 100) + '%"></i></div>'
    + (shared.spent > 0
      ? '<p class="muted small" style="margin:10px 0 4px">Top category: <b>' + esc(shared.topCat.label) + '</b> — ' + money(shared.topCat.amount) + ' (' + Math.round(shared.topCat.amount / shared.spent * 100) + '% of shared spending).</p>'
      + '<p class="muted small" style="margin:4px 0">Biggest single purchase: ' + esc(shared.biggest.description) + ' — ' + money(shared.biggest.amount) + ' (' + monthLabel(shared.biggest.date.slice(0, 7)) + ' ' + Number(shared.biggest.date.slice(8, 10)) + ').</p>'
      : '<p class="muted small" style="margin:10px 0 4px">No shared spending recorded in ' + shared.year + ' yet — no top category and no biggest purchase to name.</p>')
    + '<p class="muted small" style="margin:4px 0">' + shared.quietDays + ' no-spend days in ' + shared.year + ' so far (of ' + shared.daysCounted + ' days) · longest quiet run ' + shared.longestRun + ' days · ' + shared.currentRun + ' quiet days in a row into today — the same count the Streaks heatmap shows.</p>'
    + '<p style="margin:10px 0 0"><a class="btn small ghost" href="#/streaks">See the no-spend heatmap →</a></p>'
    + '</div>';
  return '<div class="card" style="margin-top:16px"><h2>2026 in review — one year, one card each <a href="#/annual">Annual review →</a></h2>'
    + '<p style="margin-top:0">The whole year so far, per person — every number counted from that person’s own tagged transactions. One honest limit: spending has only been tagged to a person since November 2026, so the earlier months show $0 tagged, not $0 spent. The shared card counts everything with nobody tagged, and the household row below totals the year.</p>'
    + '<div class="member-grid">' + cards + sharedCard + '</div>'
    + '<div class="grid kpis" style="margin-top:16px">'
    + '<div class="card kpi"><div class="kpi-label">Household income ' + hh.year + '</div><div class="kpi-value num">' + money(hh.income) + '</div><div class="kpi-sub">' + hh.count + ' transactions in ' + hh.year + ' so far</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Household spending ' + hh.year + '</div><div class="kpi-value num">' + money(hh.spent) + '</div><div class="kpi-sub">' + money(hh.tagged) + ' tagged to a person · ' + money(hh.shared) + ' shared</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">Saved in ' + hh.year + '</div><div class="kpi-value num">' + money(hh.saved) + '</div><div class="kpi-sub">' + hh.savePct + '% of income kept · ' + hh.monthCount + ' months counted</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Annual allowances</div><div class="kpi-value num">' + money(hh.totalAllowAnnual) + '</div><div class="kpi-sub">Across everyone, ' + hh.monthCount + ' months · ' + money(hh.tagged) + ' of it actually spent tagged</div></div>'
    + '</div></div>';
}
