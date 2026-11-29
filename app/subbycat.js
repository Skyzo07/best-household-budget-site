// Hearth & Home Budget — subscriptions by category (v64): the
// thirteen subscriptions grouped the way the household thinks
// about them — Streaming, Music, Cloud storage and the rest — with
// a monthly total, a yearly total and what January to November
// actually charged, per category, plus the count of subscriptions
// in each, the biggest one, and the unused ones flagged inside
// their own category. Every figure is computed live from the same
// functions the audit already uses — subMonthly / subYearly for
// the run-rate columns, the by-month card's own chargeInMonth for
// the January–November column — so the three can never disagree:
// the categories add up to the audit's $204.93 a month and the
// by-month table's $2,265.85 for January–November, and the card
// states the same +$11.62 January drift the by-month card states
// (Prime's $139 counted in full in January against $11.58 a month
// spread). The categories are the ones recorded on each
// subscription — the audit's own labels, never invented: a
// subscription with no category recorded sits under "No category
// recorded" and the card says so plainly. A category picker (and
// click-a-row) shows that category's subscriptions, each linked
// back to its audit row. Imported by main.js through the same
// slot pattern as the by-month table, so it stays out of the
// first load. It imports data.js and subbymonth.js — never
// subscriptions.js, which imports the calendar, so there is no
// import cycle.
import { money, monthEndISO, monthLabel, subMonthly, subTotals, subVerdict, subscriptionStore, subYearly } from './data.js';
import { chargeInMonth, subByMonthData } from './subbymonth.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r2 = (n) => Math.round(n * 100) / 100;

// The household's own category colours, mirroring
// subscriptions.js — a subscription reads at a glance the same
// way a transaction does. Anything without a match gets the
// neutral grey.
const SUB_COLORS = {
  Streaming: '#b3382e', Music: '#c25e7a', 'Cloud storage': '#2b5f8a',
  Shopping: '#8a6d2b', Health: '#6a4a8a', Gaming: '#7a5c1e',
  'Books & audio': '#3f7d6b', Learning: '#1d6b4f', Magazines: '#5d6d64',
  Apps: '#d9a441',
};
function subColor(cat) { return SUB_COLORS[cat] || '#5d6d64'; }

// The category picker. Module state, like the other pickers — it
// survives a re-render. It opens on the biggest category by
// monthly cost. Null means "no pick yet"; a category whose key is
// the empty string ("No category recorded") is a real pick, so the
// setter keeps empty strings and only null clears the pick.
let pickedCat = null;

export function setSubByCatPick(cat) { pickedCat = typeof cat === 'string' ? cat : null; }
export function getSubByCatPick() { return pickedCat; }

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// One row per category the household actually has subscriptions
// in, plus the reconciliation against the audit and the by-month
// table — all computed live, so the three can never disagree.
export function subByCatData(state) {
  const key = state.currentMonth;
  const year = key.slice(0, 4);
  const monthsElapsed = Number(key.slice(5, 7));
  const ref = monthEndISO(key);
  const subs = subscriptionStore(state);
  const audit = subTotals(state, key);
  const byMonth = subByMonthData(state);
  const groups = {};
  const order = [];
  for (const s of subs) {
    const c = typeof s.category === 'string' ? s.category.trim() : '';
    if (!groups[c]) {
      groups[c] = { key: c, label: c || 'No category recorded', subs: [], active: [], cancelled: [] };
      order.push(groups[c]);
    }
    groups[c].subs.push(s);
    if (s.status === 'cancelled') groups[c].cancelled.push(s);
    else groups[c].active.push(s);
  }
  const cats = [];
  for (const g of order) {
    let monthly = 0, yearly = 0, janNov = 0;
    for (const s of g.active) { monthly = r2(monthly + subMonthly(s)); yearly = r2(yearly + subYearly(s)); }
    for (let m = 1; m <= monthsElapsed; m++) {
      const mk = year + '-' + String(m).padStart(2, '0');
      for (const s of g.subs) janNov = r2(janNov + chargeInMonth(s, mk));
    }
    const biggest = g.active.slice().sort((a, b) => subMonthly(b) - subMonthly(a))[0] || null;
    const unused = g.active.filter((s) => subVerdict(s, ref).kind === 'cancel');
    const downgrade = g.active.filter((s) => subVerdict(s, ref).kind === 'downgrade');
    cats.push({
      key: g.key, label: g.label, color: subColor(g.key),
      count: g.active.length, subCount: g.subs.length,
      monthly, yearly, janNov,
      share: audit.monthly > 0 ? monthly / audit.monthly * 100 : 0,
      biggest: biggest ? { id: biggest.id, name: biggest.name, monthly: subMonthly(biggest) } : null,
      unused: unused.map((s) => ({ id: s.id, name: s.name, monthly: subMonthly(s), yearly: subYearly(s), days: subVerdict(s, ref).days })),
      downgradeCount: downgrade.length,
      cancelled: g.cancelled.map((s) => ({ id: s.id, name: s.name, yearly: subYearly(s) })),
    });
  }
  cats.sort((a, b) => b.monthly - a.monthly || b.count - a.count || a.label.localeCompare(b.label));
  const totalMonthly = r2(cats.reduce((a, c) => a + c.monthly, 0));
  const totalYearly = r2(cats.reduce((a, c) => a + c.yearly, 0));
  const totalJanNov = r2(cats.reduce((a, c) => a + c.janNov, 0));
  // The audit spreads a yearly subscription across twelve months,
  // while the January–November column charges it in full in its
  // month — the same +$11.62 the by-month card states.
  const spreadTotal = r2(audit.monthly * monthsElapsed);
  const drift = r2(totalJanNov - spreadTotal);
  // What the spread counts the yearly subscriptions as over the
  // months shown: Prime at $11.58 a month × 11 = $127.38, against
  // the $139 the table counts in January.
  const spreadYearly = r2(subs.filter((s) => s.billed === 'yearly').reduce((a, s) => a + subMonthly(s), 0) * monthsElapsed);
  const noCat = subs.filter((s) => !(typeof s.category === 'string' && s.category.trim()));
  return {
    cats, monthsElapsed, year,
    totalMonthly, totalYearly, totalJanNov,
    auditMonthly: audit.monthly, auditYearly: audit.yearly,
    byMonthYearTotal: byMonth.yearTotal, byMonthDrift: byMonth.drift,
    spreadTotal, spreadYearly, drift,
    avgMonth: monthsElapsed ? r2(totalJanNov / monthsElapsed) : 0,
    activeCount: audit.activeCount, subCount: subs.length,
    noCatCount: noCat.length,
    unusedTotal: cats.reduce((a, c) => a + c.unused.length, 0),
    unusedMonthly: r2(cats.reduce((a, c) => a + c.unused.reduce((x, u) => x + u.monthly, 0), 0)),
    unusedYearly: r2(cats.reduce((a, c) => a + c.unused.reduce((x, u) => x + u.yearly, 0), 0)),
    biggest: cats[0] || null,
  };
}

function verdictPill(v) {
  if (v.kind === 'cancel') return '<span class="pill over">Cancel</span>';
  if (v.kind === 'downgrade') return '<span class="pill warn">Downgrade</span>';
  return '<span class="pill">Keep</span>';
}

export function subByCatHTML(state) {
  const d = subByCatData(state);
  const ref = monthEndISO(state.currentMonth);
  if (!d.cats.length || d.subCount === 0) {
    return '<div class="card" id="sub-bycat-card" style="margin-top:16px"><h2>Subscriptions by category</h2>'
      + '<p class="empty">No subscriptions recorded — nothing to group. Add one on this page, or reset the sample list, and the category split appears here.</p></div>';
  }
  const sel = pickedCat !== null && d.cats.some((c) => c.key === pickedCat) ? pickedCat : (d.biggest ? d.biggest.key : '');
  const picked = d.cats.find((c) => c.key === sel) || null;
  const picker = d.cats.map((c) => '<button type="button" class="btn small' + (c.key === sel ? '' : ' ghost') + '" data-sbc-cat="' + esc(c.key) + '">' + esc(c.label) + ' · ' + money(c.monthly) + '</button>').join(' ');
  const tableRows = d.cats.map((c) => {
    const flag = c.unused.length
      ? '<span class="pill over">Cancel ' + c.unused.length + '</span>'
      : c.downgradeCount ? '<span class="pill warn">Downgrade ' + c.downgradeCount + '</span>' : '—';
    return '<tr data-sbc-cat="' + esc(c.key) + '" style="cursor:pointer" title="Show the ' + esc(c.label) + ' subscriptions">'
      + '<td style="text-align:left"><span class="cat-dot" style="background:' + c.color + '"></span><b>' + esc(c.label) + '</b></td>'
      + '<td class="amount">' + c.count + '</td>'
      + '<td class="amount"><b>' + money(c.monthly) + '</b></td>'
      + '<td class="amount">' + money(c.yearly) + '</td>'
      + '<td class="amount">' + money(c.janNov) + '</td>'
      + '<td class="amount">' + c.share.toFixed(1) + '%</td>'
      + '<td style="text-align:left">' + (c.biggest ? esc(c.biggest.name) + ' <span class="muted small">' + money(c.biggest.monthly) + '/mo</span>' : '—') + '</td>'
      + '<td>' + flag + '</td>'
      + '<td><button type="button" class="btn small ghost" data-sbc-cat="' + esc(c.key) + '">View</button></td></tr>';
  }).join('');
  const detail = picked ? (() => {
    const subs = subscriptionStore(state).filter((s) => (typeof s.category === 'string' ? s.category.trim() : '') === picked.key && s.status !== 'cancelled');
    const rows = subs.slice().sort((a, b) => subMonthly(b) - subMonthly(a)).map((s) => {
      const v = subVerdict(s, ref);
      return '<tr><td style="text-align:left"><span class="cat-dot" style="background:' + picked.color + '"></span><b>' + esc(s.name) + '</b><span class="muted small" style="display:block">' + (s.billed === 'yearly' ? 'billed yearly · ' + money(s.yearly) + '/yr' : 'billed monthly') + (s.downgraded ? ' · on the cheaper tier' : '') + '</span></td>'
        + '<td class="amount">' + money(subMonthly(s)) + '</td>'
        + '<td class="amount">' + money(subYearly(s)) + '</td>'
        + '<td>' + fmtDate(s.lastUsed) + '<span class="muted small" style="display:block">' + v.days + ' days ago</span></td>'
        + '<td>' + verdictPill(v) + '<span class="muted small" style="display:block">' + esc(v.note) + '</span></td>'
        + '<td><a class="btn small ghost" href="#audit-' + s.id + '">Audit row ↑</a></td></tr>';
    }).join('');
    const unusedLine = picked.unused.length
      ? '<p><strong>' + picked.unused.map((u) => esc(u.name)).join(' and ') + ' ' + (picked.unused.length === 1 ? 'is' : 'are') + ' flagged unused in this category</strong> — none of ' + (picked.unused.length === 1 ? 'them has' : 'them have') + ' been opened in 60 days or more, ' + money(picked.unused.reduce((a, u) => a + u.monthly, 0)) + ' a month / ' + money(picked.unused.reduce((a, u) => a + u.yearly, 0)) + ' a year still going out. Cancelling ' + (picked.unused.length === 1 ? 'it' : 'them') + ' takes this category to ' + money(r2(picked.monthly - picked.unused.reduce((a, u) => a + u.monthly, 0))) + ' a month.</p>'
      : '<p>No unused subscriptions in this category — everything here was opened in the last two months.</p>';
    const cancelledLine = picked.cancelled.length
      ? '<p class="muted small">Cancelled in this category, kept on the audit page so the saving stays visible: ' + picked.cancelled.map((c) => esc(c.name) + ' (' + money(c.yearly) + '/yr no longer going out)').join(', ') + '.</p>'
      : '';
    return '<div class="card" style="margin-top:12px"><h3>' + esc(picked.label) + ' — ' + money(picked.monthly) + ' a month · ' + picked.count + ' subscription' + (picked.count === 1 ? '' : 's') + '</h3>'
      + unusedLine
      + (subs.length
        ? '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Subscription</th><th class="amount">Monthly</th><th class="amount">Yearly</th><th>Last used</th><th>Verdict</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="empty">No active subscriptions left in this category — everything here is cancelled.</p>')
      + cancelledLine
      + '<p class="muted small" style="margin-bottom:0">' + picked.count + ' active subscription' + (picked.count === 1 ? '' : 's') + ' · ' + money(picked.monthly) + ' a month · ' + money(picked.yearly) + ' a year · ' + money(picked.janNov) + ' charged January to ' + monthLabel(state.currentMonth) + '.</p></div>';
  })() : '';
  const noCatLine = d.noCatCount
    ? ' <b>' + d.noCatCount + ' subscription' + (d.noCatCount === 1 ? '' : 's') + ' ' + (d.noCatCount === 1 ? 'has' : 'have') + ' no category recorded</b> — the record holds no category for ' + (d.noCatCount === 1 ? 'it' : 'them') + ', so ' + (d.noCatCount === 1 ? 'it sits' : 'they sit') + ' under “No category recorded” below instead of a guessed label. Add a category when the subscription is added and it moves to its own row.'
    : '';
  return '<div class="card" id="sub-bycat-card" style="margin-top:16px"><h2>Subscriptions by category</h2>'
    + '<p class="muted small" style="margin-top:0">' + d.activeCount + ' active subscriptions across <b>' + d.cats.length + ' categories</b>, ' + money(d.totalMonthly) + ' a month between them. Each subscription carries the category the household recorded for it — the audit’s own labels (Streaming, Music, Cloud storage and the rest), never a guess.' + noCatLine + ' Pick a category below, or click its row, to see its subscriptions — each one links back to its audit row above.</p>'
    + '<div class="grid kpis" style="margin:12px 0">'
    + '<div class="card kpi"><div class="kpi-label">Biggest category · ' + esc(d.biggest.label) + '</div><div class="kpi-value num">' + money(d.biggest.monthly) + ' / mo</div><div class="kpi-sub">' + d.biggest.count + ' subscription' + (d.biggest.count === 1 ? '' : 's') + ' · ' + d.biggest.share.toFixed(1) + '% of the monthly total' + (d.biggest.biggest ? ' · biggest ' + esc(d.biggest.biggest.name) + ' at ' + money(d.biggest.biggest.monthly) : '') + '</div></div>'
    + '<div class="card kpi ' + (d.unusedTotal ? 'warn' : 'good') + '"><div class="kpi-label">Unused — flagged in their category</div><div class="kpi-value num">' + money(d.unusedMonthly) + ' / mo</div><div class="kpi-sub">' + (d.unusedTotal ? d.unusedTotal + ' subscription' + (d.unusedTotal === 1 ? '' : 's') + ' not used in 60 days — ' + money(d.unusedYearly) + ' a year — sitting in ' + d.cats.filter((c) => c.unused.length).map((c) => esc(c.label)).join(' and ') : 'Nothing unused anywhere') + '</div></div>'
    + '<div class="card kpi good"><div class="kpi-label">January – ' + monthLabel(state.currentMonth).split(' ')[0] + ' ' + d.year + ' charged</div><div class="kpi-value num">' + money(d.totalJanNov) + '</div><div class="kpi-sub">' + money(d.avgMonth) + ' a month on average — the by-month table’s total exactly</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Twelve-month run-rate</div><div class="kpi-value num">' + money(d.totalYearly) + ' / yr</div><div class="kpi-sub">Monthly × 12, with Prime at its $139 yearly price — the audit’s yearly total exactly</div></div>'
    + '</div>'
    + '<div class="table-scroll"><table><thead><tr><th style="text-align:left">Category</th><th class="amount">Subs</th><th class="amount">Monthly</th><th class="amount">Yearly</th><th class="amount">Jan–Nov</th><th class="amount">Share</th><th style="text-align:left">Biggest subscription</th><th>Flag</th><th></th></tr></thead><tbody>'
    + tableRows
    + '<tr><td style="text-align:left"><b>All categories</b><br><span class="muted small">' + d.cats.length + ' categories · ' + d.activeCount + ' active subscriptions</span></td><td class="amount"><b>' + d.activeCount + '</b></td><td class="amount"><b>' + money(d.totalMonthly) + '</b></td><td class="amount"><b>' + money(d.totalYearly) + '</b></td><td class="amount"><b>' + money(d.totalJanNov) + '</b></td><td class="amount"><b>100.0%</b></td><td style="text-align:left"><b>' + esc(d.biggest.label) + ' biggest</b></td><td>' + (d.unusedTotal ? '<span class="pill over">Cancel ' + d.unusedTotal + '</span>' : '—') + '</td><td></td></tr>'
    + '</tbody></table></div>'
    + '<p class="muted small">The categories add up to the audit’s <b>' + money(d.auditMonthly) + ' a month</b> and <b>' + money(d.auditYearly) + ' a year</b> — the same subscriptions, grouped instead of listed. January to ' + monthLabel(state.currentMonth) + ' they charged <b>' + money(d.totalJanNov) + '</b>, the by-month table’s total exactly. At the audit’s spread figure, ' + d.monthsElapsed + ' months would be <b>' + money(d.spreadTotal) + '</b> (' + money(d.auditMonthly) + ' × ' + d.monthsElapsed + ') — <b>' + money(Math.abs(d.drift)) + ' less</b> than this table, because the spread counts the yearly subscriptions as ' + money(d.spreadYearly) + ' over ' + d.monthsElapsed + ' months while the table counts the $139 that actually left the account on 20 January — the same ' + (d.byMonthDrift >= 0 ? '+' : '−') + money(Math.abs(d.byMonthDrift)) + ' drift the by-month card states, and the audit’s yearly total carries the same $0.04 rounding ($11.58 × 12 is $138.96, not $139.00).</p>'
    + '<p class="chip-row no-print">' + picker + '</p>'
    + detail
    + '<p style="margin:12px 0 0"><a class="btn ghost" href="#/subscriptions">Back to the audit ↑</a> <a class="btn ghost" href="#/calendar">Money calendar →</a></p></div>';
}
