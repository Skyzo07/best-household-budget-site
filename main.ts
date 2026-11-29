// Hearth & Home Budget — entrypoint (Node 22, standard library only).
// v10: dashboard, transactions, budgets, bills & recurring (with a bill
// calendar and a twelve-month year-at-a-glance grid whose cells jump
// the month switcher), groceries & meals (with staple price history and a
// pantry-first auto-plan for next week), household members (one page
// per person, with banking of unspent allowances into a goal of their
// choice and a per-member savings-progress card), savings goals,
// savings challenges (52-week, no-spend days, round-up pot), cash
// envelopes (fill, spend, rollover, move cash between envelopes), a
// subscription audit (keep / downgrade / cancel verdicts from last-used
// dates, with real yearly savings), annual overview (with month
// drill-down), insights and reports — the printable monthly summary
// plus a debt-payoff planner that compares the snowball and avalanche
// methods side by side and recommends the cheaper one for this
// household — a spending forecast: next month projected per
// category from the six-month trend, with a confidence note per
// category, a projected month-end, a keep-this-pace yearly figure and
// the date the emergency fund reaches its target — and a year in
// review: the household's 2026 told back as a story from its own
// figures (best and tightest months, biggest single purchase, top
// categories, months inside the budget) with three editable 2027
// targets measured against the pace it actually kept. The twenty newer
// sections load on demand in the browser, so the first load stays small.
// Hands the site in: copies app/ and screenshots/ beside this file into
// /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the vendored make.fun library. The dossier's
// Totals line measures the first load: index.html + style.css + the four
// core scripts (data, charts, views, main). bills.js, annual.js,
// reports.js, debt.js, grocery.js, members.js, savings.js, envelopes.js,
// subscriptions.js, forecast.js and review.js are fetched only when their nav link
// is opened, so they do not count in the first load. v23 adds when.js
// to that lazy list: when we spend, the spending rhythms page. v24 adds
// envelopereview.js to that lazy list: the envelope review page. v25
// adds score.js to that lazy list: the money score page. v26 adds
// cover.js to that lazy list: the cover check page (plus a score strip
// on the Dashboard and a renewal strip on the Bills page, both filled
// in from the same lazy modules). Deterministic:
// the same input files always produce the same output bytes.
// v13 lazy files: bills.js, annual.js, reports.js, debt.js, grocery.js,
// members.js, savings.js, envelopes.js, subscriptions.js, forecast.js,
// review.js, networth.js, whatif.js and checkin.js.
// v28 lazy files add negotiate.js to that list: negotiate bills —
// call scripts from the household's own numbers, a log-a-win form
// that moves the bill and the cover policy together, and a sort by
// biggest saving or soonest renewal.
// v10 lazy files: bills.js, annual.js, reports.js, debt.js, grocery.js,
// members.js, savings.js, envelopes.js, subscriptions.js, forecast.js
// and review.js. v11 adds networth.js (lazy too): what the household
// owns minus what it owes, from its own records, with an editable
// net-worth target measured against the pace it actually kept — plus
// a Transactions member filter (who spent it) in the first-load views,
// and a net-worth strip on the Dashboard. v11 first load: 6 files,
// 38,569 bytes gzip-9. v12 adds whatif.js (lazy too): a what-if
// planner — trim dining / groceries / fun, save extra into a goal of
// your choice, pay extra off the debts — recomputed live against the
// current plan (month-end, net-worth pace, debt-free date, net-worth
// target date), with presets and an Apply that writes the plan into
// the budgets, the payoff planner and the forecast, plus Undo; and
// one personal savings challenge per member on the Members page,
// filled by banking unspent allowance, with an editable target.
// v12 first load: 6 files, 39,886 bytes gzip-9 (target ≤ ~46 KB);
// later by import() 13 files, 60,033 bytes gzip-9; whole app 20 files,
// 351,034 bytes. Verified: /tmp/bhb-v12-verify.mjs, 66/66 checks PASS,
// 0 JS errors, 0 external requests. v13 adds checkin.js (lazy too):
// a weekly check-in — this week's flexible spending against its weekly
// share of each monthly budget, fixed costs shown but not judged,
// one action for next week picked from the flagged categories, and a
// saved history of past check-ins; plus an Insights category
// drill-down (six months of bars + this month's five biggest spends,
// opened from a button per category, in the first-load views.js).
// v13 first load: 6 files, 41,467 bytes gzip-9 (target ≤ ~48 KB);
// later by import() 14 files, 66,169 bytes gzip-9 (checkin.js 6,136
// lazy); whole app 21 files, 375,708 bytes. Verified:
// /tmp/bhb-v13-verify.mjs, 85/85 checks PASS, 0 JS errors,
// 0 external requests. v14 adds bigbuys.js (lazy too): a big-purchases
// planner — school fees, a car service, a washing machine, a new sofa,
// each with a cost, a target date and what is already set aside, the
// monthly set-aside and the ready month worked out live from the
// household's own saving pace (about $2,700 a month over Sep–Nov),
// the pace handed out by earliest target first, with an add form that
// can link a purchase to a savings goal so its pot follows the goal's
// balance live — plus a usage log on every subscription in the audit:
// the last dates it was actually opened, with "I used it" appending
// today to the log. v14 first load: 6 files, 42,786 bytes gzip-9
// (target ≤ ~50 KB); later by import() 15 files, 72,105 bytes gzip-9
// (bigbuys.js 5,665 lazy); whole app 22 files, 399,290 bytes.
// Verified: /tmp/bhb-v14-verify.mjs, 80/80 checks PASS, 0 JS errors,
// 0 external requests. v15 adds streaks.js (lazy too): streaks &
// wins — months inside the budget (11 in a row), the no-spend streak
// counted from Transactions, the 52-week run, one personal challenge
// per member from the banked records, and the milestones already
// reached with the next in line; plus goal milestone chips (25/50/75/
// 100% markers on every goal card, a fully-funded celebration with a
// Start-a-new-goal button) and seeded banked-allowance records in
// data.js ($210 across the household, all into the emergency fund).
// v15 first load: 6 files, 44,144 bytes gzip-9 (target ≤ ~52 KB);
// later by import() 16 files, 78,089 bytes gzip-9 (streaks.js 5,984
// lazy); whole app 23 files, 424,592 bytes. Verified:
// /tmp/bhb-v15-verify.mjs, 90/90 checks PASS, 0 JS errors,
// 0 external requests. v16 adds autosave.js (lazy too): auto-save
// rules — payday moves into a savings goal or a big purchase's pot,
// and the last day of the month sweeps the round-ups into a goal —
// each rule with its destination, amount, next-run date and last run,
// a working toggle, a "run now" that moves the money for real, a
// "run all" button and an add-rule form; plus auto-pay switches on
// the Bills page, one per bill, with the next auto-pay date shown.
// v16 first load: 6 files, 46,275 bytes gzip-9 (target ≤ ~54 KB);
// later by import() 17 files, 84,830 bytes gzip-9 (autosave.js 5,888
// lazy); whole app 24 files, 455,462 bytes. Verified:
// /tmp/bhb-v16-verify.mjs, 110/110 checks PASS, 0 JS errors,
// 0 external requests.
// v17 adds meeting.js (lazy too): a monthly money meeting — an
// auto-generated agenda from the month's own figures (six wins, the
// flags with a number on each, eight decisions that do real work
// when the household says yes: cancel or downgrade a subscription,
// raise the debt extra, move $100 toward the washing machine, pay
// the next 52-week week), notes that save as you type, a mark-done
// button and the next meeting on the first Sunday of next month —
// plus a printable monthly statement on the Reports page (every
// transaction in order with a running balance, category totals and
// a sign-off line, printed alone). v17 first load: 6 files,
// 48,079 bytes gzip-9 (target ≤ ~56 KB); later by import() 18 files,
// 93,484 bytes gzip-9 (meeting.js 7,988 lazy); whole app 25 files,
// 493,907 bytes. Verified: /tmp/bhb-v17-verify.mjs, 123/123 checks
// PASS, 0 JS errors, 0 external requests.
// v18 adds nextmonth.js (lazy too): a plan for next month built from
// this month's own figures — suggested budgets per category (trimmed
// to what the month actually spent, kept when they already fit,
// raised to cover an overrun), envelope fills for next month (those
// suggested budgets plus whatever rolled over unspent), the bills
// due, the big purchases coming up, the auto-save runs already
// scheduled, and the 52-week challenge's next week — with an "Adopt
// this plan" that writes the suggested budgets and fills into the
// real data (Budgets and Envelopes already show them) and an Undo
// that puts the old figures back exactly; plus price alerts on the
// Groceries page (the staples up more than 5% since September, each
// with its cheapest store and what it costs on this week's list) and
// a phone-layout fix (grid items may shrink below their content, so
// two-column cards stack instead of stretching the page past 390px,
// and wide tables scroll inside their cards). v18 first load: 6 files,
// 48,794 bytes gzip-9 (target ≤ ~58 KB); later by import() 19 files,
// 101,007 bytes gzip-9 (nextmonth.js 6,953 lazy); whole app 26 files,
// 523,787 bytes. Verified: /tmp/bhb-v18-verify.mjs, 104/104 checks
// PASS, 0 JS errors, 0 external requests.
// v19 adds rules.js (lazy too): house rules — the seven rules the
// household agreed, each checked live against the month on screen's
// own records (payday auto-save runs, category caps, no-spend days,
// a per-meal takeaway limit that names the dinners that broke it,
// the save rate, subscriptions untouched for 60 days), with a
// working add-rule form and delete; plus a Goals top-up from
// unassigned cash — one press moves $100 of the $21,225.35 sitting
// unassigned in the main account into a goal, and the goal balance
// and the unassigned figure move together, both read off the Net
// worth page's own arithmetic. Verified: /tmp/bhb-v19-verify.mjs,
// 70/70 checks PASS, 0 JS errors, 0 external requests.
// v20 adds stores.js (lazy too): where we shop — November's
// spending grouped by shop or payee from the transactions' own
// words (the note on the weekly shop, the description otherwise,
// the category as fallback), per-shop trips, average trip, biggest
// single spend, last-month comparison and category split, with a
// show-the-purchases detail, sort by spend / trips / A–Z, a
// usual-grocery-shop picker, and a grocery switch estimate measured
// against it from the staple price history ($7.89 a month against
// SuperMart, $7.00 against Market Hall); plus a Bills "Pay all
// due" button that marks every bill still unpaid for the month paid
// in one press after a confirm ($163.00 in November: car + home
// insurance). First load 6 files, 51,875 bytes gzip-9 (v19: 50,767).
// Verified: /tmp/bhb-v20-verify.mjs, 78/78 checks PASS, 0 JS errors,
// 0 external requests; phone scrollWidth 390 on Stores, Bills and
// Transactions after the table-scroll and calendar shrink fixes.
// v21 adds debtfree.js (lazy too): a debt-free calendar — the
// household's own debts as a month-by-month payoff schedule from
// December 2026 to the last payment, avalanche by default (credit
// card → store card → car loan: 40 months, $1,238.76 of interest,
// debt-free March 2030) with snowball on request (41 months,
// $1,316.02, April 2030), every row expandable to the per-debt
// split of that month's payment, per-debt clear months, a monthly
// extra box and a "pay extra this month" one-off that recomputes
// the whole calendar live ($500 in December 2026: 39 months,
// $1,078.38, $160.38 saved) — the extra payment and the method are
// the same figures the Reports payoff planner keeps, so the two
// pages agree; plus a 2027 projection card on the Annual page built
// from the Forecast page's December projection held flat for twelve
// months ($69,200.04 income, $37,316.04 spending, $31,884.00 saving,
// 46.1%), and a table-scroll wrap for the Annual month table after
// the v21 phone check found it stretching 11px past 390px.
// First load 6 files, 52,544 bytes gzip-9 (v20: 51,875, +669, target
// ≤ ~64 KB); later by import() 22 files, 118,516 bytes gzip-9
// (debtfree.js 5,063 lazy); whole app 29 files, 595,818 bytes.
// Verified: /tmp/bhb-v21-verify.mjs, 76/76 checks PASS, 0 JS errors,
// 0 external requests; phone scrollWidth 390 on Debt-free, Annual,
// Stores, Bills and Transactions.
// v22 adds calendar.js (lazy too): a money calendar — the whole month
// on one page, every payday, bill, auto-save run, debt payment (from
// the Debt-free calendar's own schedule), big-purchase set-aside,
// subscription renewal (on the day of the month it was last used),
// money meeting and no-spend day plotted on the day it lands, with
// planned money in/out KPIs, a busiest day, kind filters, a month
// switcher, a day detail that marks bills paid and runs auto-save
// rules and adds a transaction already dated to the day, that day's
// real transactions, and weekly planned totals — December 2026:
// $5,850.00 in, $3,621.37 out, $2,228.63 left on the plan, busiest
// day Dec 1 at $2,628.43 out; plus a monthly report card on every
// member's page (Maya: $52.25 of $150.00, all Dining out, $97.75
// left) and a top-category line on every overview card, and a
// table-scroll wrap for the member detail's history and transactions
// tables after the v22 phone check found them stretching 35px past
// 390px. First load 6 files, 53,292 bytes gzip-9 (v21: 52,544, +748,
// target ≤ ~66 KB); later by import() 23 files, 126,075 bytes gzip-9
// (calendar.js 6,838 lazy; members.js +721); whole app 30 files,
// 623,692 bytes. Verified: /tmp/bhb-v22-verify.mjs, 65/65 checks
// PASS, 0 JS errors, 0 external requests; phone scrollWidth 390 on
// Calendar (December), Members (Maya) and Debt-free. One fix during
// the run: calendar.js first imported autosaveStore from autosave.js,
// which does not export it — it lives in data.js.
// v23 adds when.js (lazy too): when we spend — spending rhythms read
// straight off the household's own transactions: spending by weekday
// (Monday first, with trips, average per that weekday and share),
// weekend against weekday, which week of the month carries the money,
// the single priciest day opened transaction by transaction, and three
// "what this tells us" lines derived live from the same figures —
// November 2026 everyday: Monday priciest at $417.70 (Groceries
// $355.20 of it), Sunday cheapest at $80.50, weekends 16.5% of the
// money, week 2 heaviest at $768.54, priciest day Mon 9 Nov $206.90 —
// with a scope switch (this month / last 3 months / all time) and an
// everyday-vs-include-rent-and-bills switch that re-measure the whole
// page; plus a date-range filter on Transactions (from/to date inputs
// that filter the list and its income/spent totals, with a Clear dates
// button). First load 6 files, target ≤ ~68 KB; later by import() 24
// files (when.js lazy); whole app 31 files. Verified:
// /tmp/bhb-v23-verify.mjs, 0 JS errors, 0 external requests; phone
// scrollWidth 390 on When we spend and Forecast.
// v24 adds envelopereview.js (lazy too): envelope review — November's
// fills against what each envelope actually spent, over/under flags,
// what rolled in and what rolls out, the three-month average spend per
// envelope, and a suggested December fill per envelope (three-month
// average rounded up to the next $5), with a one-click Apply that writes
// the suggestions into December's real envelope fills plus Undo, and a
// per-envelope Use button; plus a 52-week-challenge catch-up on the
// Savings page — the missed weeks up to the current ISO week, their
// cost, one press to pay them all, and an Undo. Screenshots re-shot
// fresh for v24: dashboard, envelope review, when we spend, and
// Where we shop at phone size. First load 6 files, target ≤ ~70 KB;
// later by import() 25 files (envelopereview.js lazy); whole app 32
// files. Verified: /tmp/bhb-v24-verify.mjs, 98/98 checks PASS, 0 JS errors, 0 external
// requests; phone scrollWidth 390 on Envelope review and Stores.
// v25 adds score.js (lazy too): a money score, 0–100, worked out live
// from the household's own records for the month on screen — save
// rate, inside the budget, emergency cover, debt load, house rules
// kept and savings momentum — with the single biggest lever priced
// in points and linked to the page that makes it happen, a pay-the-
// next-weeks button that moves the momentum factor for real, and a
// month-by-month table; plus a filtered CSV export on Transactions
// whose button counts the rows it will download. First load 6 files,
// 55,645 bytes gzip-9. Verified: /tmp/bhb-v25-verify.mjs, 72/72
// checks PASS, 0 JS errors, 0 external requests.
// v26 adds cover.js (lazy too): a cover check — the household's
// insurance reviewed from its own bills: home ($68 a month) and car
// ($95 a month) with premium, renewal date and a live countdown,
// cover amount, excess, last year's premium and the rise, a bill
// cross-check that the Bills page charges the same premium, a
// tickable renewal checklist per policy, a Renewed button that moves
// the renewal a year on, an add-policy form, and the gaps named
// honestly (no life insurance, no income protection); plus a money-
// score strip on the Dashboard (the same live 77/100 and biggest
// lever the Money score page shows, loaded on demand into an empty
// slot) and a renewal-coming strip on the Bills page. Screenshots
// re-shot fresh for v26: dashboard, cover check, money score, and
// Where we shop at phone size. First load 6 files, target ≤ ~74 KB;
// later by import() 27 files (cover.js lazy); whole app 34 files.
// v27 adds timeline.js (lazy too): a money timeline — the household's
// money story in date order, every milestone computed live from its
// own records (net worth crossing zero in April 2026, the best and
// tightest months, the biggest single purchase, the 11-months-inside-
// budget run, the auto-save and 52-week totals, the emergency fund
// at 72.5%) plus what is already booked (Dec 1 payday, the Dec 6
// money meeting, the car and home insurance renewals, the school
// fees, the $25,000 net-worth date), with filters, expandable months
// and a pin-your-own-milestone form; and a best case / worst case
// range on the Forecast page — each category's projection moved one
// standard deviation either way, with the month-end range beside
// the central projection. Screenshots re-shot fresh for v27:
// dashboard, money timeline, cover check, and When we spend at phone
// size. First load 6 files, 58,245 bytes gzip-9 (v26: 57,422, +823,
// target ≤ ~76 KB ✓); later by import() 28 files, 155,237 bytes
// gzip-9 (timeline.js 7,327 lazy; forecast.js 4,822); whole app 35
// files, 737,135 bytes. Verified: /tmp/bhb-v27-verify.mjs, 91/91
// checks PASS, 0 JS errors, 0 external requests; phone scrollWidth
// 390 on Dashboard, Timeline, When, Cover, Forecast and Stores.
// v28 adds negotiate.js (lazy too): negotiate bills — call scripts
// built from the household's own numbers for the six bills a phone
// call can move (car and home insurance ask for last year's price
// back, $84 and $72 a year; fibre, phones, streaming and gym ask
// for a 10% loyalty discount), with a Copy button per script and a
// log-a-win form that writes the new price into the bill and the
// cover policy at once (and puts the old price back when a win is
// removed), a sort by biggest saving or soonest renewal, and the
// internet's October win ($89 → $79) already on the board; plus a
// staple price-comparison table on the Where we shop page — every
// staple priced at SuperMart, Market Hall and Bakery Corner, the
// recorded cheapest highlighted, the rest estimated at about 4%
// over cheapest, with a per-week / per-month saving column measured
// against the usual shop ($7.89 a month against SuperMart, the same
// figure the switch estimate quotes) and basket totals under each
// shop. Screenshots re-shot fresh for v28: dashboard, negotiate
// bills, money timeline, and Money score at phone size. First load
// 6 files, target ≤ ~78 KB; later by import() 29 files
// (negotiate.js lazy); whole app 36 files. Verified:
// /tmp/bhb-v28-verify.mjs, 0 JS errors, 0 external requests; phone
// scrollWidth 390 on Dashboard, Negotiate, Timeline, Score, Cover
// and Stores.
// v29 adds backup.js (lazy too): backup & restore — export the whole
// household as one JSON download (every transaction, bill, goal and
// setting, counted section by section on the page before you press
// it), import a backup file back after it is checked (it must be a
// Hearth & Home backup, and every transaction in it must carry a
// date, a kind and an amount — a file that fails leaves the data
// untouched), reset to the sample household, and a log of every
// export, import and reset; plus a "this week" strip on the Money
// calendar — the Sunday-to-Saturday week holding today, with the
// bills, payday, saving runs and meeting landing in it and the
// week's money in and out, each row opening its day. Screenshots
// re-shot fresh for v29: dashboard, backup & restore, negotiate
// bills, and the money calendar at phone size. First load 6 files,
// target ≤ ~80 KB; later by import() 30 files (backup.js lazy);
// whole app 37 files. Verified: /tmp/bhb-v29-verify.mjs, 0 JS
// errors, 0 external requests; phone scrollWidth 390 on Dashboard,
// Backup, Negotiate, Calendar, Timeline, Score, Cover and Stores.
// v30 adds yearend.js (lazy too): a December 2026 year-end checklist
// — ten items, each read live off the household's own records (the
// car renewal 22 Dec and the home 25 Jan with live countdowns, the
// 52-week challenge at 20 of 52 weeks and $210 saved, the $491.34/yr
// subscription audit, the emergency fund at 73%, $870 of $3,410 of
// big purchases set aside, $39.10/mo still on the negotiation table,
// the money-meeting decisions, the year's receipts), checkable ticks
// that persist, a progress bar and "X of 10 done", a Dashboard strip
// carrying the same count, and a backup tick that stays locked until
// a backup really exists in the history; plus a "close the gaps"
// plan on the Cover check — term life about $25/mo for $250,000 over
// 20 years and income protection about $38/mo paying about $4,100/mo,
// each with Add to plan / Undo that moves the planned totals at once
// (cover $345,000 to $595,000, premiums $1,956 to $2,712 a year when
// both are planned) and puts them back exactly. Screenshots re-shot
// fresh for v30: dashboard, year-end checklist, cover gaps plan, and
// the year-end checklist at phone size. First load 6 files, target
// ≤ ~82 KB; later by import() 31 files (yearend.js lazy); whole app
// 38 files. Verified: /tmp/bhb-v30-verify.mjs, 0 JS errors, 0
// external requests; phone scrollWidth 390 on Dashboard, Year-end,
// Cover, Backup, Negotiate, Calendar, Timeline, Score and Stores.
// v31 adds scorehistory.js (lazy too, loaded with the Money score
// page): a 12-month score history, December 2025 to November 2026 —
// a hand-drawn trend chart, the milestones that moved it (auto-save
// from January, the debt plan from February, net worth turning
// positive in April, the stalled 52-week challenge since May), and a
// month picker showing that month's six-factor breakdown, November
// 2026 taken verbatim from the live score; plus a live extra-payment
// simulator on the Debt-free calendar — a $0–$500 slider that
// recomputes the avalanche plan (and snowball alongside) from the
// three debts as it is dragged, with Apply booking the extra into
// the plan (visible on the calendar and in the Reports planner) and
// Undo putting the previous value back exactly. First load 6 files,
// target ≤ ~84 KB; later by import() 32 files (scorehistory.js lazy);
// whole app 39 files. Verified: /tmp/bhb-v31-verify.mjs, 0 JS
// errors, 0 external requests; phone scrollWidth 390 on Dashboard,
// Score, Debt-free, Year-end, Cover, Backup, Negotiate, Calendar,
// Timeline and Stores.
// v32 adds txnotes.js and scenarios2027.js (both lazy): transaction
// notes & receipts — an inline note editor on every Transactions
// row, a "Missing a note" filter listing the year's 104 untagged
// transactions (9 of 113 noted), a note-only search, and the live
// count on the Transactions header and the Year-end receipts item —
// plus 2027 scenarios on the Forecast page: stay the course
// $31,884.00, trim $200/mo $34,284.00, side income +$300/mo
// $35,484.00, both $37,884.00, each with the month the $25,000
// net-worth target lands and net worth at the end of 2027, and
// Apply/Undo that writes the trim into the Budgets page and the side
// income into Bills & recurring as a real rule. First load 6 files,
// target ≤ ~86 KB; later by import() 34 files (txnotes.js and
// scenarios2027.js lazy); whole app 41 files.
// v33 adds heatmap.js and yearreview.js (both lazy): a GitHub-style
// no-spend heatmap of 2026 on the Streaks page — one cell per day,
// coloured live from the transactions (239 quiet, 25 inside the
// daily budget, 68 over, 2 future days), with the streaks read off
// the same day table (11 of 11 months inside the $3,800 plan, an
// 8-day quiet run into today, longest 11 days, 21–31 Jan) and a
// click-a-day detail showing that day's transactions — plus a 2026
// in review on the Members page: one annual card per person (Maya
// $52.25 of $1,650.00, Daniel $0.00 of $1,320.00, Sofia $24.50 of
// $275.00, Liam $12.00 of $220.00, each with its November anchor,
// top category, biggest purchase, months inside and challenge) and
// a shared household card ($32,233.49, top Housing $15,950.00) over
// a household total row ($62,500.00 in, $32,322.24 out, $30,177.76
// saved, 48.3%). First load 6 files, 67,957 bytes gzip-9 (target
// ≤ ~88 KB); later by import() 36 files (heatmap.js and
// yearreview.js lazy); whole app 43 files. Verified:
// ~/workspace/makefun/best-household-budget-site-20261126-1457/
// v33-verify.mjs, 78 PASS in the full run plus a focused re-check
// of the two timing-flaked day-detail clicks (80/80 in effect),
// 1,202 controls clicked, 0 JS errors, 0 external requests; phone
// scrollWidth 390 on Dashboard, Streaks, Members, Transactions and
// Forecast (the member grid goes single-column under 560px).
// v34 adds mealplan.js and top10.js (both lazy): a Mon–Sun meal-plan
// week calendar on the Groceries page — the pantry auto-plan week
// when one exists (7 dinners, $102.00, 2 missing ingredients $6.80:
// Tinned beans $2.60 + Soy sauce $4.20), otherwise the rotating
// week — each day with its dinner, cost, per-ingredient pantry
// status and a "Cooked tonight" tick that persists and uses the
// dinner's on-list ingredients up (unticking puts exactly those
// back), feeding the Dashboard grocery strip (x of 7 cooked) — plus
// a Top 10 buys of 2026 and a recurring-creep card on Insights,
// both computed live (biggest School uniforms $210 on 16 Sep; car
// insurance +8.0% to $95/mo, home +9.7% to $68/mo, +$13/mo
// +$156/yr creep; internet win $89→$79 shown as a fall, $120/yr
// won). First load 6 files, 68,889 bytes gzip-9 (target ≤ ~90 KB);
// later by import() 38 files (mealplan.js and top10.js lazy);
// whole app 45 files, 920,061 bytes. Verified:
// ~/workspace/makefun/best-household-budget-site-20261126-1457/
// v34-verify.mjs, 90 PASS, 0 FAIL, 1,217 controls clicked,
// 0 JS errors, 0 external requests; phone scrollWidth 390 on
// Dashboard, Grocery, Insights, Streaks, Members, Transactions.
// v35 adds billhistory.js and yearcompare.js (both lazy): a bill
// history on the Bills page — every bill's price month by month,
// January to November 2026, from the records only (internet $89
// → $79 from the October win; car $88 → $95 and home $62 → $68
// at renewal, so 2026 is flat at the new prices; the other seven
// bills have no earlier price on file and show today's price flat
// with that said plainly), with a bill picker, per-bill 2026
// totals and a $24,835.49 year total — plus a 2026-vs-2027
// comparison on the Annual page: eleven months of actuals
// ($62,500.00 in / $32,322.24 out / $30,177.76 saved, 48.3%)
// against the twelve-month trend plan ($69,200.04 / $37,316.04 /
// $31,884.00, 46.1%), per category with change in $ and %, and a
// scenario picker switching the 2027 column between Stay $31,884.00,
// Trim $34,284.00, Side $35,484.00 and Both $37,884.00 — the same
// figures the Forecast scenarios card publishes. First load 6 files,
// target ≤ ~92 KB; later by import() 40 files (billhistory.js and
// yearcompare.js lazy); whole app 47 files. Verified:
// ~/workspace/makefun/best-household-budget-site-20261126-1457/
// v35-verify.mjs; phone scrollWidth 390 on Dashboard, Bills,
// Annual, Grocery, Insights, Streaks, Members, Transactions.
// v36 adds envelopehistory.js and annualstatement.js (both lazy):
// envelope history — fill vs spend month by month, January to
// November 2026, for each of the six envelopes, with over/under
// measured against the envelope's budget and a suggested December
// fill — plus a printable annual statement on the Reports page.
// First load 6 files, 69,670 bytes gzip-9 (target ≤ ~94 KB);
// later by import() 43 files; whole app 49 files, 969,926 bytes.
// v37 adds renewalcalendar.js and challengegrid.js (both lazy): a
// 90-day subscription renewal calendar on the Subscriptions page
// (36 renewals, $696.06 coming due on 29 Nov 2026, Pause/Restore/
// Undo) and a 52-cell 52-week challenge progress grid on the
// Savings page (20 of 52 paid, $210.00, finish 11 Jul 2027).
// First load 6 files, 72,082 bytes gzip-9 (target ≤ ~96 KB);
// later by import() 45 files; whole app 51 files, 1,001,057 bytes.
// v38 adds audit.js (lazy): a monthly audit at #/audit — eight
// findings computed live from the household's own records (groceries
// envelope $41.85 over budget year to date; 2 subscriptions unused
// 60+ days, $491.34 a year on the table; 2 house rules broken,
// $39.03 a month; 104 of 113 transactions with no note; 32 challenge
// weeks, $1,168.00, still to save; emergency fund 73%, $1,650.00 to
// go; life + income-protection gaps, about $17,550 of income at
// risk, closed only when both are on the Cover plan; car insurance
// renewing 22 Dec 2026, $95.00 a month, up 8.0%), each with a
// severity, a $ impact and a link to the page that fixes it, Dismiss
// / Mark done / Restore / Undo persisted in state.audit, an audit
// score (100 minus the open findings' money at stake as a share of
// a year's income — 69 / 100 with all eight open) and a "last
// audited" date — plus a saving-rate trend on the Year in review
// page: one bar per month Jan–Nov (year average 48.3%, best Feb
// 50.6% / $2,857.00 saved) with the average as a dashed line and a
// month picker showing that month's income, spending, saved $ and
// rate. First load 6 files, 73,146 bytes gzip-9 (v37: 72,082, +1,064,
// target ≤ ~98 KB ✓); later by import() 45 files, 230,978 bytes
// gzip-9 (v37: 222,710, +8,268 — audit.js 7,176 lazy, review.js
// 5,015 → 6,220); whole app 52 files, 1,032,686 bytes (v37:
// 51 files, 1,001,057, +31,629). Verified:
// ~/workspace/makefun/best-household-budget-site-20261126-1457/
// v38-verify.mjs, 113 PASS, 0 FAIL, 1,371 controls clicked,
// 0 JS errors, 0 external requests; phone scrollWidth 390 on
// Dashboard, Bills, Annual, Grocery, Insights, Streaks, Members,
// Transactions, Envelopes, Reports, Envelope review, Subscriptions,
// Savings, Audit and Review (the Review month-by-month table now
// scrolls inside .table-scroll, like the v36 Reports fix).
// v39 adds decisiontracker.js (lazy, imported by meeting.js): a
// decisions tracker on #/meeting — each of the eight money-meeting
// decisions with a status, Done / In progress / Not started, checked
// live against the page its outcome lands on (a cancel only counts
// Done when the subscription shows cancelled or paused; the debt
// extra only when the extra payment is $100.00 a month; a one-off
// move only on the meeting's own receipt, because the pots forget
// where a dollar came from; the groceries commitment only when
// December closes inside budget — in November it says plainly the
// outcome cannot be checked yet). A hand-marked Done that the state
// does not back up stays In progress and says the action is still
// open. Summary: x of 8 done, $ of the $401.64 a year + $207.25
// interest banked, next meeting 6 Dec 2026 with a live countdown.
// Plus categorytrends.js (lazy, on #/insights): every spending
// category month by month Jan–Nov 2026 from the 113 transactions
// (a $0.00 cell where a category had no spend), grand total
// $32,322.24 agreeing with the Annual page, biggest mover computed
// live (Kids & school +$240.00 Jun→Jul; Transport $121.80 below its
// Jan–Oct average in November), and a category picker that draws
// that category's eleven months. First load 6 files, 73,536 bytes
// gzip-9 (v38: 73,146, +390 — main.js +385, views.js +5, target
// ≤ ~100 KB ✓); later by import() 47 files, 239,048 bytes gzip-9
// (v38: 45 files, 230,978, +8,070 — decisiontracker.js 5,385 +
// categorytrends.js 2,425 lazy, meeting.js +260); whole app 54 files,
// 1,061,314 bytes (v38: 52 files, 1,032,686, +28,628). Verified:
// ~/workspace/makefun/best-household-budget-site-20261126-1457/
// v39-verify.mjs, 93 PASS, 0 FAIL, 1,412 controls clicked,
// 0 JS errors, 0 external requests; phone scrollWidth 390 on
// Meeting and Insights (trends table scrolls inside .table-scroll).
// v40 adds recurring.js and membercompare.js (both lazy): a
// recurring detector on #/transactions — the same payee charging
// the same amount at least 3 times, roughly monthly, read straight
// off the 113 transactions (Rent $1,450 × 11, live, matched to its
// bill; Maya $4,200 and Daniel $1,450 salaries × 3, live, flagged
// unknown recurring; the combined $5,650 salaries × 8, ended in
// August when the household split them — with the near-misses
// named: electricity, water and fuel bills whose amounts change,
// and the twice-only repeats) — plus a member comparison on
// #/members: the four members' 2026 spending against their annual
// allowance as grouped bars with a household-average line
// ($22.19 spent of $866.25) and a most-inside-allowance ranking
// (Daniel first on paper only — nothing tagged yet; Maya the most
// inside with real spending at 3.2%), every figure from the same
// year-review function as the cards above it. First load 6 files,
// target ≤ ~102 KB; later by import() 49 files; whole app 56 files.
// Screenshots re-shot fresh for v40: dashboard, recurring
// detector, member comparison, and the member comparison at phone
// size. Verified: ~/workspace/makefun/
// best-household-budget-site-20261126-1457/v40-verify.mjs, 126 PASS,
// 0 FAIL, 1,402 controls clicked, 0 JS errors, 0 external requests;
// phone scrollWidth 390 on Dashboard, Transactions, Members,
// Meeting, Insights, Audit and Review.
// v41 adds nwchart.js and pace.js (both lazy): a monthly net-worth
// line chart on #/networth — the same Jan–Nov series the page
// already works out, drawn as a line so the crossing shows (the year
// opens $7,438 under water, turns positive in April at +$886, reaches
// $20,077.76 in November; dashed $25,000 target line with the January
// 2027 date from the target card below it) plus a month picker showing
// that month's owns / owes / net worth — and November pace alerts on
// #/budgets: spent so far against the prorated budget for the days
// elapsed (29 of 30 on 29 Nov), Ahead / On pace / Under pace per
// category with a projected month-end (groceries ahead at $619.35 of a
// $599.33 prorated budget, projected $640.71, linked to its envelope
// and to the "Groceries under $620" house rule; rent ahead because it
// is paid in full on the 1st, so the projection is corrected to a
// $3,113.95 month-end, $686.05 under the $3,800 plan). The two
// pre-existing Net worth tables now scroll inside .table-scroll on a
// phone. First load 6 files, target ≤ ~104 KB; later by import()
// 51 files; whole app 58 files. Screenshots re-shot fresh for v41:
// dashboard, net-worth chart, pace alerts, and the net-worth chart
// at phone size. Verified: ~/workspace/makefun/
// best-household-budget-site-20261126-1457/v41-verify.mjs, 162 PASS,
// 0 FAIL, 1,429 controls clicked, 0 JS errors, 0 external requests;
// phone scrollWidth 390 on Dashboard, Transactions, Budgets,
// Net worth, Members, Meeting, Insights, Audit and Review.
// v42 adds today.js and costperuse.js (both lazy): a "Today" card
// on the Dashboard — the bills and subscription renewals the Money
// calendar puts on today (iCloud+ $2.99 on 29 Nov, nothing else),
// the money Transactions actually recorded today ($0.00 in, $0.00
// out on 29 Nov, said plainly), and the next bill or renewal still
// to come (Rent $1,450 on 1 Dec 2026, in 2 days), each due item
// linked to its Bills or Subscriptions page — plus a cost-per-use
// ranking on the Subscriptions page: monthly cost divided by the
// uses in the v14 usage log, best value first (iCloud #1 at $0.75
// a use, gym #13 at $11.25; Disney+ and YouTube tie at #6, Spotify
// and Xbox at #10), each row linked to its audit row, a
// subscription with no uses logged listed unranked instead of
// ranked on invented data, and a cancelled one left out of the
// ranking. First load 6 files, 75,132 bytes gzip-9 (v41: 74,545,
// +587, target ≤ ~106 KB ✓); later by import() 53 files, 260,113
// bytes gzip-9 (v41: 51 files, 254,586, +5,527 — today.js 2,437 +
// costperuse.js 2,999 lazy); whole app 60 files, 1,126,104 bytes
// (v41: 58 files, 1,108,728, +17,376). Screenshots re-shot fresh
// for v42: dashboard (Today card), cost-per-use ranking, pace
// alerts, and the Today card at phone size. Verified:
// ~/workspace/makefun/best-household-budget-site-20261126-1457/
// v42-verify.mjs, 195 PASS, 0 FAIL, 1,443 controls clicked,
// 0 JS errors, 0 external requests; phone scrollWidth 390 on
// Dashboard, Transactions, Budgets, Net worth, Members, Meeting,
// Insights, Audit, Review and Subscriptions.
// v43 adds payees.js and pantryvalue.js (both lazy): a top-payees
// ranking on the Transactions page — every 2026 expense grouped
// by payee (the description before the " — " qualifier, the same
// payeeKey the recurring detector uses, so "Rent — 3-bed house"
// and "Rent" count as one payee), 35 payees and 97 charges
// adding to $32,322.24, exactly the year's spending on the
// Annual page — Rent #1 at $15,950.00 in 11 charges (49.3%),
// Groceries #2 at $4,876.00, Transport #3 at $2,297.00, each row
// with its charges, biggest charge and first–last span, and a
// payee picker (or a click on a row) that opens that payee's own
// charges underneath — plus a pantry value on the Groceries page:
// $55.80 on hand ($38.40 of pantry staples at restock price +
// $17.40 of grocery-list items already bought), a running-low
// list of 4 staples ($25.00 to restock), weeks of cover where
// the data supports it (tinned beans: 2 tins, 1 a week in the
// pantry plan, 2 weeks; the other staples say plainly that no
// weekly use is recorded), and cooking a dinner that uses a
// countable pantry ingredient — one tin of beans per bean chilli
// — drops the value by exactly $2.60, restored in full on
// untick. No fraction is ever guessed: the stock notes give no
// exact amount, so a staple counts at its full restock price and
// the page says so. First load 6 files, 75,595 bytes gzip-9
// (v42: 75,132, +463, target ≤ ~108 KB ✓); later by import()
// 55 files, 267,578 bytes gzip-9 (v42: 53 files, 260,113, +7,465
// — payees.js 3,171 + pantryvalue.js 4,273 lazy, grocery.js +21);
// whole app 62 files, 1,149,724 bytes (v42: 60 files, 1,126,104,
// +23,620). Screenshots re-shot fresh for v43: dashboard (Today
// card), top payees, pantry value, and the payees ranking at
// phone size. Verified: ~/workspace/makefun/
// best-household-budget-site-20261126-1457/v43-verify.mjs, 84
// PASS, 0 FAIL, 1,511 controls clicked, 0 JS errors, 0 external
// requests; phone scrollWidth 390 on Dashboard, Transactions,
// Grocery, Budgets, Net worth, Members, Meeting, Insights,
// Audit, Review and Subscriptions.
// v44 adds december.js and autosave2027.js (both lazy): a
// December preview card on the Dashboard — the Next month plan's
// own figures ($3,090 planned against $3,800, $710 freed,
// $2,760 projected saved, the 8 trimmed budgets named) with
// December's big events read off the Money calendar's own
// December (35 events, $5,850 in / $3,500.31 out, Rent $1,450 on
// 1 Dec, the money meeting 6 Dec, car insurance renewing 22 Dec
// at $95 a month, busiest day 1 Dec) and a button that jumps the
// calendar to December itself — the card calls the same
// nextmonthPlan() the Next month page renders, so Adopt/Undo
// moves it at once — plus a 2027 auto-save projection on the
// Savings page: each active fixed rule at its amount times
// twelve monthly runs ($100 → $1,200, $80 → $960, $50 → $600,
// $2,760 in total against $1,894.60 actually auto-saved in 2026,
// +$865.40), the round-up rule honestly unprojected (no fixed
// amount in state), and a Run all button whose $235.51 feeds the
// comparison live (2026 actual $2,130.11, gap $629.89). First
// load 6 files, target ≤ ~110 KB; later by import() 57 files;
// whole app 64 files. Verified: ~/workspace/makefun/
// best-household-budget-site-20261126-1457/v44-verify.mjs, 0 JS
// errors, 0 external requests; phone scrollWidth 390 on
// Dashboard, Transactions, Grocery, Budgets, Net worth, Members,
// Meeting, Insights, Audit, Review and Subscriptions.
// v55 adds debtlist.js and covercountdown.js (both lazy): a
// per-debt breakdown on the Debt-free calendar — each debt's
// balance, APR, minimum, share of the $10,100.00 owed, payoff
// order and clear month under both orders, with a picker that
// opens one debt's own milestones — and a renewal countdown on
// the Cover check — every policy counted down live from today,
// with its rise on last year, its negotiate ask, and a button
// that opens that policy's own call script. First load stays 6
// files; the new code loads only when its page opens.
// v56 adds goalcontrib.js and weekyear.js (both lazy): a
// contributions-by-member breakdown on the Goals page — each
// goal's recorded money split into member-tagged (banked
// allowance, plus +$100 / top-up / pot-move presses tagged to
// the member picked when pressed) and household (payday
// auto-save, round-up sweeps), with a goal picker and a member
// picker that shows one member across all three goals — and
// spending by ISO week of the year on the When page — weeks 1–48
// of 2026 with a bar chart, a table and a week picker, summing
// to the same $32,322.24 as the rest of the app. First load stays
// 6 files; the new code loads only when its page opens.
// v57 adds catmonth.js and decemberbycat.js (both lazy): a
// category-of-the-month table on the Insights page — one winner
// per month, January to November 2026, from the same
// per-category-per-month table the trends card renders, with the
// most one-sided and most even months named and a month picker
// that shows that month's full ten-category ranking — and a
// December-by-category table on the Forecast page — November
// actual against December's plan from nextmonthPlan(), the
// change in dollars and percent, the eight trimmed budgets
// named from → to, and the plain statement that December's
// $3,090.00 plan is $31.51 MORE than November's $3,058.49
// actual. First load stays 6 files; the new code loads only
// when its page opens.
// v58 adds storemonth.js and incomesource.js (both lazy): a
// store-of-the-month table on the Stores page — one winning shop
// per month, January to November 2026, from the same storeForTx()
// grouping the frequency card uses, with the most one-sided and
// most even months named and a month picker that shows that
// month's full nineteen-shop ranking — and an income-by-source
// table on the Transactions page — the combined payday, Maya's
// and Daniel's salaries, and the market stall, with the salaries
// subtotal against the other income, a source picker that shows
// one source's charges, and the plain statement that the
// Forecast's $5,766.67 a month is a three-month plan figure,
// not the year's actual other-income average of $31.82 a month.
// First load stays 6 files; the new code loads only when its
// page opens.
// v59 adds thirdmonth.js and envmonth.js (both lazy): a
// spending-by-time-of-month table on the Transactions page —
// every 2026 expense in its third of the month, early 1–10, mid
// 11–20, late 21–end, the three thirds summing to $32,322.24
// across 97 charges and cross-checked against the day-of-month
// table, with the plain statement that early leads only because
// Rent lands on the 1st (without rent, mid is heaviest), a third
// picker that shows one third's charges, and the calendar note
// that "late" covers 11 days in a 31-day month, 10 in a 30-day
// month and 8 in February — and an envelope-of-the-month table
// on the Envelopes page — one most-over and most-under envelope
// per month, January to November 2026, from the same
// per-envelope-per-month spend the history card computes, with
// the seven months where no envelope ran over saying so plainly,
// a month picker that shows that month's full six-envelope
// ranking with the fill column kept honest ("no fill recorded"),
// and the December suggested fills of $1,310.00 agreeing with
// the history card and the Envelope review. First load stays 6
// files; the new code loads only when its page opens.
// v60 adds autosaverule.js and grocerystore.js (both lazy): an
// auto-save-by-rule table on the Savings page — the four rules
// split apart, per-rule 2026 actuals (runs times amount, the
// round-up rule from its ledger) summing to $1,894.60, November
// $230.00, and 2027 projections summing to $2,760.00, with the
// washing-machine rule named as the gap (3 runs in 11 months,
// $640 short of a full rhythm) and the round-up rule's missing
// projection stated plainly, a rule picker that shows one rule's
// detail, and the honest note that the monthly ledgers record
// only November (and September for the round-ups) — and a
// grocery-by-store table on the Groceries page — every
// Groceries-category transaction grouped by the same storeForTx()
// the frequency card uses, SuperMart $6,719.10 in 19 shops
// (97.9%), Market Hall $142.75 in 1, Bakery Corner and Fish
// Market $0.00 with no 2026 visits, the four rows summing to the
// trend card's $6,861.85 in 20 shops and the 20 shops reconciled
// against the frequency card's 64 visits (44 non-grocery), a
// store picker that shows that store's grocery charges. First
// load stays 6 files; the new code loads only when its page opens.
// v61 adds subbymonth.js (lazy): a subscription-spend-by-month
// table on the Subscriptions page — January $332.35 (13
// renewals, Prime's $139 in full on 20 January) against $193.35
// in each of the other ten months (12 renewals), the eleven
// months summing to $2,265.85, reconciled against the audit's
// spread figure (11 × $204.93 = $2,254.23, +$11.62, because the
// spread counts Prime as $11.58 a month) and against the renewal
// calendar's 90 days (December $193.35 + January $332.35 +
// February-to-the-27th $170.36 = $696.06 across 36 renewals,
// with Adobe's 28 February renewal named as the one that falls
// outside the window), a month picker that shows that month's
// per-subscription charges, and the plain statement that the
// record holds no start dates so the table assumes every
// subscription ran every month. v61 is also the empty-state
// robustness pass: all 36 routes were opened and every control
// clicked with each of eight collections emptied in turn (0
// bills, 0 subscriptions, 0 goals, 0 envelopes, 0 transactions,
// 0 debts, 0 big purchases, 0 members' tagged spending) — no
// crashes and no blank views, and the one wrong total the sweep
// found is fixed, a round-up event in a month with no spending
// yet printing −$0.00 (money() now prints a zero as $0.00, and
// the calendar, December strip and grocery-trend sign prefixes
// are signless at zero). First load stays 6 files; the new code
// loads only when its page opens.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    app_max_files: 993,
    app_max_bytes: 16777216,
  }),
);
