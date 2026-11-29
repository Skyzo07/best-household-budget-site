// Hearth & Home Budget — cost per use (v42): every subscription
// judged a second way — not by when it was last used, like the
// audit above, but by what each use actually costs. Monthly cost
// divided by the uses recorded in the v14 usage log, ranked best
// value first. A subscription with no uses logged is never ranked
// on invented data: it sits in its own unranked list that says so
// plainly. Cancelled subscriptions cost $0 a month now, so they
// are not ranked either — the note says that instead of ranking
// them at $0.00 a use. Each row links to the same subscription's
// audit row above, where the cancel and downgrade buttons live.
// Lazy-loaded through the Subscriptions page, so it never touches
// the first load.
import { money, monthEndISO, subMonthly, subTotals, subVerdict, subYearly, subscriptionStore } from './data.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

function fmtShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Cost per use, worked out from the subscription's own records:
// its current monthly price (a downgraded one costs half, exactly
// as the audit counts it) divided by the uses in its log. The log
// starts 1 June 2026 — the v14 log is seeded from the last-used
// date back in roughly monthly steps — so "uses" means the dates
// recorded since then, and the row shows the span they cover.
export function costPerUseSummary(state) {
  const key = state.currentMonth;
  const ref = monthEndISO(key);
  const t = subTotals(state, key);
  const all = subscriptionStore(state);
  const active = all.filter((s) => s.status !== 'cancelled');
  const cancelled = all.filter((s) => s.status === 'cancelled');
  const ranked = [];
  const unranked = [];
  for (const s of active) {
    const uses = Array.isArray(s.uses) ? s.uses.slice() : [];
    const monthly = subMonthly(s);
    const v = subVerdict(s, ref);
    const saving = v.kind === 'cancel' ? subYearly(s) : v.kind === 'downgrade' && !s.downgraded ? r2(subYearly(s) / 2) : 0;
    const row = {
      id: s.id, name: s.name, category: s.category, monthly,
      uses: uses.length, firstUse: uses.length ? uses[uses.length - 1] : '',
      lastUse: uses.length ? uses[0] : '',
      cpu: uses.length ? monthly / uses.length : null,
      verdict: v.kind, verdictNote: v.note, saving,
      downgraded: !!s.downgraded,
    };
    if (uses.length === 0) unranked.push(row);
    else ranked.push(row);
  }
  // Best value first — cheapest per use wins. Ties share a rank
  // (competition ranking: 1, 2, 2, 4), and a shared rank is named
  // on the row so a tie never looks like a miscount.
  ranked.sort((a, b) => (a.cpu - b.cpu) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  let lastCpu = null, lastRank = 0;
  ranked.forEach((r, i) => {
    if (lastCpu === null || Math.abs(r.cpu - lastCpu) > 0.000001) { lastRank = i + 1; lastCpu = r.cpu; }
    r.rank = lastRank;
    r.tied = ranked.some((o) => o !== r && Math.abs(o.cpu - r.cpu) <= 0.000001);
  });
  const sameUses = ranked.length > 0 && ranked.every((r) => r.uses === ranked[0].uses);
  return {
    ranked, unranked, cancelled,
    totalMonthly: t.monthly, totalSaving: t.totalSaving,
    activeCount: active.length, sameUses, usesEach: sameUses ? ranked[0].uses : 0,
    best: ranked[0] || null, worst: ranked.length ? ranked[ranked.length - 1] : null,
  };
}

function verdictPill(r) {
  if (r.verdict === 'cancel') return '<span class="pill over">Cancel</span>';
  if (r.verdict === 'downgrade') return '<span class="pill warn">Downgrade</span>';
  return '<span class="pill">Keep</span>';
}

export function costPerUseHTML(state) {
  const s = costPerUseSummary(state);
  if (!s.ranked.length && !s.unranked.length) {
    return '<div class="card" id="sub-costperuse" style="margin-top:16px"><h2>Cost per use</h2>'
      + '<p class="muted">No active subscriptions — nothing to rank. Add one above, or restore a cancelled one, and its cost per use appears here.</p></div>';
  }
  const head = '<div class="card" id="sub-costperuse" style="margin-top:16px"><h2>Cost per use — best value first</h2>'
    + '<p class="muted small" style="margin-top:0">Monthly cost ÷ the uses recorded in each subscription’s usage log (the log starts 1 June 2026 — every use since then is one of the dates the audit shows). ' + s.activeCount + ' active subscription' + (s.activeCount === 1 ? '' : 's') + ', ' + money(s.totalMonthly) + ' a month between them. The audit above would save ' + money(s.totalSaving) + ' a year — each row below links to that subscription’s audit row, where the cancel and downgrade buttons live.</p>'
    + (s.best && s.worst
      ? '<p style="margin:0 0 12px">Best value: <b>' + esc(s.best.name) + ' — ' + money(r2(s.best.cpu)) + ' a use</b> (' + money(s.best.monthly) + ' a month ÷ ' + s.best.uses + ' uses). Worst value: <b>' + esc(s.worst.name) + ' — ' + money(r2(s.worst.cpu)) + ' a use</b> (' + money(s.worst.monthly) + ' a month ÷ ' + s.worst.uses + ' uses).</p>' : '')
    + (s.sameUses
      ? '<p class="muted small">Every subscription has exactly ' + s.usesEach + ' uses logged, so this ranking follows the monthly price — the cheapest subscription is the best value per use by definition here. Log another use with “I used it — keep” on the audit row and the ranking moves.</p>' : '');
  const rows = s.ranked.map((r) => {
    const span = r.firstUse === r.lastUse
      ? fmtShort(r.lastUse)
      : fmtShort(r.firstUse) + ' – ' + fmtShort(r.lastUse);
    const saveLine = r.saving > 0
      ? '<span class="muted small" style="display:block">Worth ' + money(r.saving) + ' a year if ' + (r.verdict === 'cancel' ? 'cancelled' : 'downgraded') + '</span>'
      : (r.downgraded ? '<span class="muted small" style="display:block">Already on the cheaper tier</span>' : '');
    return '<tr><td><b>#' + r.rank + '</b>' + (r.tied ? ' <span class="muted small">tied</span>' : '') + '</td>'
      + '<td style="text-align:left"><b>' + esc(r.name) + '</b><span class="muted small" style="display:block">' + esc(r.category) + (r.downgraded ? ' · on the cheaper tier' : '') + '</span></td>'
      + '<td class="amount">' + money(r.monthly) + '<span class="muted small" style="display:block">/ month</span></td>'
      + '<td class="amount">' + r.uses + '<span class="muted small" style="display:block">' + esc(span) + '</span></td>'
      + '<td class="amount"><b>' + money(r2(r.cpu)) + '</b><span class="muted small" style="display:block">per use</span></td>'
      + '<td>' + verdictPill(r) + saveLine + '</td>'
      + '<td><a href="#/subscriptions" data-cpu-audit="' + esc(r.id) + '">Audit row →</a></td></tr>';
  }).join('');
  const table = '<div class="table-scroll"><table><thead><tr><th>Rank</th><th style="text-align:left">Subscription</th><th class="amount">Monthly</th><th class="amount">Uses logged</th><th class="amount">Cost per use</th><th>Verdict</th><th>Audit row</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  const unrankedBlock = s.unranked.length
    ? '<h3 style="margin-top:16px">Not ranked — no usage logged</h3>'
      + '<p class="muted small" style="margin-top:0">These subscriptions have no uses in the log at all, so there is nothing to divide by — ranking them would invent a cost per use. Log a use from the audit row (“I used it — keep”) and the subscription joins the ranking.</p>'
      + '<ul class="tx-list">' + s.unranked.map((r) => '<li><span class="tx-main"><b>' + esc(r.name) + '</b><span>' + money(r.monthly) + ' a month · no usage logged</span></span><span><a href="#/subscriptions" data-cpu-audit="' + esc(r.id) + '">Audit row →</a></span></li>').join('') + '</ul>'
    : '';
  const cancelledNote = s.cancelled.length
    ? '<p class="muted small">' + s.cancelled.length + ' cancelled subscription' + (s.cancelled.length === 1 ? '' : 's') + ' cost' + (s.cancelled.length === 1 ? 's' : '') + ' $0.00 a month now, so ' + (s.cancelled.length === 1 ? 'it is' : 'they are') + ' not ranked. Restore one from the Cancelled list above and it joins the ranking.</p>'
    : '';
  return head + table + unrankedBlock + cancelledNote + '</div>';
}
