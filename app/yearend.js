// Hearth & Home Budget — year-end checklist: December 2026, closed
// out properly. Ten items, and every one of them is tied to a figure
// the household already holds — the two insurance renewals with
// their live countdowns, the 52-week challenge with its paid weeks
// and what is left to save, the subscription audit's saving, the
// emergency fund's gap, the big purchases still to fund, the
// negotiation asks still on the table, the money-meeting decisions
// still open, and the year's receipts. Nothing here is typed in by
// hand: tick an item and it stays ticked (local storage, like the
// rest of the app), and the Dashboard carries the same count so the
// household sees the close-out coming every time it opens the app.
// One item is gated on purpose: the backup tick only counts once a
// backup has really been exported — a checklist that lets itself be
// ticked for a backup nobody made would be a lie. Lazy-loaded: it
// only loads when the Year-end nav link is opened, so it never
// touches the first load.
import { money, money0, yearendStore, backupStore, subTotals, meetingForMonth, bigbuyStore } from './data.js';
import { daysUntil } from './cover.js';
import { negotiateTargets, negotiateWon } from './negotiate.js';
import { decisionDefs } from './meeting.js';
import { effectiveSaved } from './bigbuys.js';
import { noteStats } from './txnotes.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseISO(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function fmtDate(iso) {
  return parseISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// What one paid week is worth, on the challenge's own plan: the
// growing plan pays the week number, the reverse plan pays it
// backwards, the flat plan pays $10 a week.
function weekAmount(mode, week) {
  if (mode === 'reverse') return 53 - week;
  if (mode === 'flat') return 10;
  return week;
}

// The 52-week challenge, worked out from its own paid weeks — the
// same maths the Savings page uses, so the two pages can never
// disagree: how many weeks are paid, what they saved, how many
// weeks are left, and what those weeks still need.
export function challengeYearEnd(state) {
  const c = (state.challenges && state.challenges.fiftyTwo) || { mode: 'grow', paid: [] };
  const paid = Array.isArray(c.paid) ? c.paid : [];
  const mode = c.mode || 'grow';
  let saved = 0;
  for (const w of paid) saved += weekAmount(mode, w);
  let full = 0;
  for (let w = 1; w <= 52; w++) full += weekAmount(mode, w);
  const weeksLeft = Math.max(0, 52 - paid.length);
  return { weeksPaid: paid.length, saved, weeksLeft, toGo: Math.max(0, full - saved), full };
}

// Has the household really made a backup — an export (or an import
// of one) in the backup history? A reset alone does not count: it
// proves nothing was saved. The history is written the moment an
// export lands, so a backup made this session counts at once.
export function backupEligible(state) {
  const entries = backupStore(state).entries;
  return entries.some((e) => e.kind === 'export' || e.kind === 'import');
}

export function lastBackup(state) {
  const entries = backupStore(state).entries.filter((e) => e.kind === 'export' || e.kind === 'import');
  return entries.length ? entries[0] : null;
}

// The ten close-out items, each with its live figures. The backup
// item carries its gate: when no backup exists yet it cannot be
// ticked, and the page says so instead of letting the household
// tick a backup it never made.
export function yearendItems(state) {
  const key = state.currentMonth;
  const car = (state.cover || []).find((p) => p.kind === 'car') || null;
  const home = (state.cover || []).find((p) => p.kind === 'home') || null;
  const ch = challengeYearEnd(state);
  const subs = subTotals(state, key);
  const emergency = (state.goals || []).find((g) => g.id === 'goal-emergency') || null;
  const buys = bigbuyStore(state);
  const buyCost = buys.reduce((a, b) => a + (Number(b.cost) || 0), 0);
  const buySaved = buys.reduce((a, b) => a + effectiveSaved(state, b), 0);
  const targets = negotiateTargets(state);
  const tableMo = Math.round(targets.reduce((a, x) => a + (Number(x.saveMo) || 0), 0) * 100) / 100;
  const tableYr = Math.round(tableMo * 12 * 100) / 100;
  const won = negotiateWon(state);
  const defs = decisionDefs(state);
  const meeting = meetingForMonth(state, key);
  const decided = defs.filter((d) => meeting.decisions[d.id]).length;
  const year = key.slice(0, 4);
  // Receipts (v32): the note count comes from txnotes.js — the same
  // count the Transactions page header shows — so adding a note
  // there moves this item at once: "9 of 113 noted" becomes
  // "10 of 113 noted" the moment the tenth note is saved.
  const notes = noteStats(state, year);
  const noNote = notes.missing;
  const backupOk = backupEligible(state);
  const last = lastBackup(state);

  return [
    {
      id: 'car-renewal',
      title: 'Car insurance renews ' + (car ? fmtDate(car.renewal) : '—'),
      detail: car
        ? 'In ' + daysUntil(car.renewal) + ' days — ' + money(car.premium) + ' a month, up ' + Math.abs(((car.premium - car.lastYearPremium) / car.lastYearPremium) * 100).toFixed(1) + '% on last year. Work the renewal checklist before the date, or the household pays the rise without asking.'
        : 'No car policy on file — add one on the Cover check first.',
      link: '#/cover', linkLabel: 'Cover check →',
    },
    {
      id: 'home-renewal',
      title: 'Home insurance renews ' + (home ? fmtDate(home.renewal) : '—'),
      detail: home
        ? 'In ' + daysUntil(home.renewal) + ' days — ' + money(home.premium) + ' a month. It is the dearer cover (' + money0(home.coverAmount) + ' of buildings and contents), so read the exclusions before signing again.'
        : 'No home policy on file — add one on the Cover check first.',
      link: '#/cover', linkLabel: 'Cover check →',
    },
    {
      id: 'fifty-two',
      title: 'Finish the 52-week challenge — ' + ch.weeksPaid + ' of 52 weeks paid',
      detail: money(ch.saved) + ' saved so far; ' + ch.weeksLeft + ' weeks and ' + money(ch.toGo) + ' still to go for the full ' + money(ch.full) + '. The last weeks are the dearest — week 52 alone is $52 — so pay them before the year runs out.',
      link: '#/savings', linkLabel: 'Savings challenges →',
    },
    {
      id: 'sub-audit',
      title: 'Subscription audit — save ' + money(subs.totalSaving) + ' a year',
      detail: subs.totalSaving > 0
        ? 'Cancel the ' + subs.cancelCount + ' unused (' + money(subs.cancelSaving) + '/yr) and downgrade the ' + subs.downgradeCount + ' barely-used (' + money(subs.downgradeSaving) + '/yr). Nothing the household actually uses is on the list.'
        : 'The audit is clean — every subscription earned its place this year.',
      link: '#/subscriptions', linkLabel: 'Subscription audit →',
    },
    {
      id: 'emergency',
      title: 'Emergency fund to 100% — ' + (emergency ? Math.round((emergency.saved / emergency.target) * 100) + '%' : 'no fund yet'),
      detail: emergency
        ? money(emergency.saved) + ' of ' + money(emergency.target) + ' set aside; ' + money(Math.max(0, emergency.target - emergency.saved)) + ' still to go. At the payday auto-save of $100 a month, that is ' + Math.ceil(Math.max(0, emergency.target - emergency.saved) / 100) + ' more paydays.'
        : 'No emergency fund goal yet — add one on the Savings goals page.',
      link: '#/goals', linkLabel: 'Savings goals →',
    },
    {
      id: 'bigbuys',
      title: 'Big purchases ready — ' + money(buySaved) + ' of ' + money(buyCost) + ' set aside',
      detail: buys.length
        ? money(Math.max(0, buyCost - buySaved)) + ' still to find across ' + buys.length + ' planned purchases — the dearest is ' + buys.slice().sort((a, b) => b.cost - a.cost)[0].name + ' at ' + money(buys.slice().sort((a, b) => b.cost - a.cost)[0].cost) + '. The school fees land first, 31 January.'
        : 'No big purchases planned yet.',
      link: '#/bigbuys', linkLabel: 'Big purchases →',
    },
    {
      id: 'negotiate',
      title: 'Negotiate follow-ups — ' + money(tableMo) + ' a month on the table',
      detail: money(tableYr) + ' a year if every ask lands, across ' + targets.length + ' bills. Already won this year: ' + money(won.perYr) + ' a year (' + won.wins + ' win' + (won.wins === 1 ? '' : 's') + '). The car renewal is the call to make first — it is due soonest and asks for last year’s price back.',
      link: '#/negotiate', linkLabel: 'Negotiate bills →',
    },
    {
      id: 'backup',
      title: 'Run a backup before the year turns',
      detail: backupOk
        ? 'Backed up ' + (last ? last.date : 'before') + ' — ' + (last ? last.records + ' records, ' + last.kind : '') + '. Tick this once the file is safely downloaded; the tick only counts because a backup really exists.'
        : 'No backup in the history yet — export one from the Backup page first. This box stays locked until a backup really exists, so the list can never claim the household is backed up when it is not.',
      link: '#/backup', linkLabel: 'Backup & restore →',
      gated: !backupOk,
    },
    {
      id: 'meeting',
      title: 'Confirm the money-meeting decisions — ' + decided + ' of ' + defs.length + ' decided',
      detail: defs.length - decided > 0
        ? (defs.length - decided) + ' decision' + (defs.length - decided === 1 ? '' : 's') + ' still open for ' + key.slice(0, 4) + '-' + key.slice(5, 7) + ' — the subscription calls and the debt extra among them. The next meeting is ' + (meeting.nextDate ? fmtDate(meeting.nextDate) : 'not set yet') + '.'
        : 'Every decision on this month’s agenda is settled. The next meeting is ' + (meeting.nextDate ? fmtDate(meeting.nextDate) : 'not set yet') + ' — set the date at the meeting if it moves.',
      link: '#/meeting', linkLabel: 'Money meeting →',
    },
    {
      id: 'receipts',
      title: 'Tax-prep — tidy the year’s receipts',
      detail: notes.noted + ' of ' + notes.total + ' noted in ' + year + '; ' + noNote + ' of them carry no note at all. A note is the receipt when the paper one is gone — give the untagged ones a line each before the year’s figures go to the tax return. The Transactions page has a “Missing a note” filter that lists them all.',
      link: '#/transactions', linkLabel: 'Transactions →',
    },
  ];
}

export function yearendProgress(state) {
  const items = yearendItems(state);
  const done = yearendStore(state).done;
  const doneCount = items.filter((i) => done[i.id]).length;
  return { done: doneCount, total: items.length, pct: items.length ? Math.round((doneCount / items.length) * 100) : 0 };
}

// Tick (or untick) one item. Returns the new state — true when the
// item is now done, false when it is now undone, null when nothing
// changed: an unknown id, or the gated backup item with no backup
// behind it. The caller saves; this only touches the record.
export function toggleYearendItem(state, id) {
  const items = yearendItems(state);
  const item = items.find((i) => i.id === id);
  if (!item) return null;
  if (item.gated) return null;
  const done = yearendStore(state).done;
  if (done[id]) delete done[id];
  else done[id] = true;
  state.sample = false;
  return !!done[id];
}

// The Dashboard strip: the same count the Year-end page shows, in
// one card with a progress bar — the close-out is visible every
// time the household opens the app, not only when it goes looking.
export function yearendStripHTML(state) {
  const p = yearendProgress(state);
  const car = (state.cover || []).find((x) => x.kind === 'car') || null;
  const days = car ? daysUntil(car.renewal) : null;
  return '<div class="card" style="margin-bottom:16px"><div class="bar-top"><span><b>Year-end checklist</b> <span class="muted">· December 2026 close-out</span></span><span><b>' + p.done + ' of ' + p.total + ' done</b> <a href="#/yearend">Open the list →</a></span></div>'
    + '<div class="bar" role="progressbar" aria-valuenow="' + p.pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Year-end checklist progress"><i style="width:' + p.pct + '%"></i></div>'
    + '<p class="muted small" style="margin:8px 0 0">' + (p.done === p.total
      ? 'Every close-out item is done — the year ends tidy.'
      : (p.total - p.done) + ' item' + (p.total - p.done === 1 ? '' : 's') + ' left to close the year.' + (days !== null && days >= 0 ? ' The car insurance renews first, in ' + days + ' days.' : '')) + '</p></div>';
}

export function renderYearend(state, root) {
  const items = yearendItems(state);
  const p = yearendProgress(state);
  const done = yearendStore(state).done;
  const key = state.currentMonth;
  const subs = subTotals(state, key);
  const targets = negotiateTargets(state);
  const tableMo = Math.round(targets.reduce((a, x) => a + (Number(x.saveMo) || 0), 0) * 100) / 100;
  const tableYr = Math.round(tableMo * 12 * 100) / 100;
  const onTable = Math.round((subs.totalSaving + tableYr) * 100) / 100;
  const emergency = (state.goals || []).find((g) => g.id === 'goal-emergency') || null;
  const emergencyPct = emergency && emergency.target > 0 ? Math.round((emergency.saved / emergency.target) * 100) : 0;
  const car = (state.cover || []).find((x) => x.kind === 'car') || null;
  const carDays = car ? daysUntil(car.renewal) : null;

  const rows = items.map((item) => {
    const checked = !!done[item.id];
    const box = item.gated
      ? '<input type="checkbox" data-ye-check="' + item.id + '" disabled aria-label="' + esc(item.title) + ' (locked until a backup exists)">' 
      : '<input type="checkbox" data-ye-check="' + item.id + '"' + (checked ? ' checked' : '') + '>';
    return '<div class="ye-row"><label>' + box
      + '<span><b class="ye-title">' + esc(item.title) + '</b>'
      + '<span class="muted small" style="display:block">' + esc(item.detail) + ' <a href="' + item.link + '">' + esc(item.linkLabel) + '</a></span></span></label></div>';
  }).join('');

  root.innerHTML =
    '<div class="page-head"><div><h1>Year-end checklist</h1><p class="muted">December 2026, closed out properly. Ten items, each one read off the household’s own records — renewals, the challenge, the audit, the fund, the purchases, the calls still to make, the meeting, the backup and the receipts. Tick them as they happen; the count follows you back to the Dashboard.</p></div>'
    + '<div><a class="btn ghost" href="#/backup">Backup &amp; restore →</a></div></div>'
    + '<div class="grid kpis" style="margin-bottom:16px">'
    + '<div class="card kpi ' + (p.done === p.total ? 'good' : '') + '"><div class="kpi-label">Close-out done</div><div class="kpi-value num">' + p.done + ' of ' + p.total + '</div><div class="kpi-sub">' + p.pct + '% through the list' + (p.done === p.total ? ' — the year ends tidy' : '') + '</div></div>'
    + '<div class="card kpi ' + (carDays !== null && carDays <= 30 ? 'warn' : '') + '"><div class="kpi-label">First renewal</div><div class="kpi-value num">' + (carDays !== null ? carDays + ' days' : '—') + '</div><div class="kpi-sub">' + (car ? 'Car insurance — ' + fmtDate(car.renewal) + ', ' + money(car.premium) + ' a month' : 'No car policy on file') + '</div></div>'
    + '<div class="card kpi"><div class="kpi-label">Money on the table</div><div class="kpi-value num">' + money(onTable) + ' / yr</div><div class="kpi-sub">Subscription audit ' + money(subs.totalSaving) + ' + negotiation asks ' + money(tableYr) + ' — both still to collect</div></div>'
    + '<div class="card kpi ' + (emergencyPct >= 100 ? 'good' : 'warn') + '"><div class="kpi-label">Emergency fund</div><div class="kpi-value num">' + emergencyPct + '%</div><div class="kpi-sub">' + (emergency ? money(emergency.saved) + ' of ' + money(emergency.target) + ' · ' + money(Math.max(0, emergency.target - emergency.saved)) + ' to go' : 'No emergency fund goal yet') + '</div></div>'
    + '</div>'
    + (p.done === p.total
      ? '<div class="alert ok"><strong>The year is closed.</strong> Every item on the list is done — renewals checked, challenge finished, audit acted on, fund full, backup made. January starts from a clean page.</div>'
      : '<div class="alert"><strong>' + (p.total - p.done) + ' item' + (p.total - p.done === 1 ? '' : 's') + ' left.</strong> The car renewal is the urgent one — it lands before Christmas. The backup box stays locked until a backup really exists, so tick it last, after the file is downloaded.</div>')
    + '<div class="card" style="margin-top:16px"><h2>The list — ' + p.done + ' of ' + p.total + ' done</h2>'
    + '<div class="bar" role="progressbar" aria-valuenow="' + p.pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Year-end checklist progress" style="margin:8px 0 16px"><i style="width:' + p.pct + '%"></i></div>'
    + rows
    + '<p style="margin:16px 0 0"><button type="button" class="btn small ghost" data-ye-reset="1">Start the list again</button> <span class="muted small">Unticks everything — the figures stay, only the ticks go.</span></p></div>'
    + '<p class="muted small" style="margin-top:12px">The list is a planning view, not a deadline the app enforces — a tick is the household saying it happened, and the figures beside each item are the reason it matters. The backup tick is the one exception: it only counts once a backup file really exists.</p>';
}
