# TODO

## Where we left off (18 Dec 2026): dead Torn keys (NOT committed or deployed)

- **Why:** Torn's API terms say a key Torn rejects or disables must be removed; repeated requests with a dead key can get the Pi's IP banned. The Pi used to ask Torn again every 15 minutes (about 192 times a day across events and company refresh).
- **What:** if Torn answers with error 1, 2, 13 or 18, the server forgets the key (`Store.forget_torn_key`), records only the error code in settings (`tornKeyRejected`), and stops asking. This also applies to the manual Import button. Saving a new key clears the note. Settings shows why the key is gone. Other errors (rate limit and so on) keep the key.
- **Tests:** `tests/test_dead_key.py` (11 tests). Server suite 16 pass, node suite 89 pass. The Settings notice was checked by test of its text only, not looked at in a browser.
- **To do:** review, commit, then deploy with `./deploy/deploy.sh` only when you say so.

## Where we left off (29 Nov 2026)

- **Job advice follows who is on Torn now.** Before, the Best line-up only changed after a
  manual Import, so leavers stayed in and joiners were missing. Now the Pi saves Torn's staff
  list every 15 minutes and the Role advisor, Best for each job, Suggested job column and New
  hire check use it. Joiners show as *Not imported*; leavers drop out and show *Left on Torn*
  in the staff table. Pay records still only change through Import (owner chose this).
- Tests: 88 pass. Pi and browser roster output compared on the same input: identical.
  Checked on a local copy of the live data with a fake leaver and joiner. Not checked
  visually (headless screenshot failed) or at phone width.
- An old snapshot without a roster falls back to the saved records, so nothing changes
  until the Pi's first refresh after deploy (within 15 minutes).
- Deployed 29 Nov. The live Pi saved a roster of 10 straight away and spotted a real
  change: 1 joined and 1 left on Torn since the last import (run Import from Torn).
- Follow-up fix (29 Nov): **Best for each job** only listed people who meet a job's stats, so
  new staff below every job (e.g. a joiner 55 MAN short of Cleaner) never showed. It now
  lists everyone: those who meet it first, then the rest closest first, tagged *Below stats*
  with the shortfall. 89 tests pass; checked on a copy of the live data.
- Gotcha: `deploy/deploy.sh` loses its execute bit through Google Drive sync on Linux; run
  it as `bash deploy/deploy.sh`.

## Where we left off (23 Nov 2026, later)

- **Best line-up** added to the top of the Role advisor (Dashboard and Employees): each job
  that has people, its names closest-first, and how far short anyone below stats is. The
  "Best fit" column in the By role table now shows everyone with their shortfall too.
  Answers "who are my best 3 Sexperts?" without asking Claude.
- It respects chosen jobs (LittleIsLittle is pinned to Store Manager), so Sexpert today is
  fujiwaranovari, raedwulf, DexXoO, all below the 10,000 INT bar.
- Deployed 23 Nov. Checked on a throwaway copy on the Pi (8011). Phone width not checked (owner
  said no need). Tip: Chrome forces https on the Pi's IP; use `ssh -L 8011:localhost:8011`.

## Earlier on 23 Nov 2026

All committed, pushed and deployed.
- **New hire check** (Employees page): enter MAN/INT/END, see their job, who they replace,
  knock-on moves, and who to let go if the company is full (10/10 today).
- **Role advisor** moves say who each move replaces.
- **Fill the line-up:** a job limit is now a target. If too few meet a limited job's stats, the
  closest people fill it, marked *below stats* (unlimited jobs are never filled this way).
- Live job limits (set 23 Nov): **Sexpert 3, Store Manager 1, Sales Assistant 6**, Cleaner /
  Receptionist / Marketing Manager / HR Officer 0. (Before: specials 1 each, rest unlimited.)
- With those limits the advisor suggested one swap on 23 Nov: a Sales Assistant ↔ a Sexpert
  (the Sales Assistant is closer to Sexpert's stats).
- Tests: 84 pass. Checked on a throwaway copy of the real data (Pi port 8011). Phone width
  not checked.
- Gotcha: the Pi has no `sqlite3` CLI. Copy the DB with Python's `sqlite3` backup, not `cp`
  (a plain copy missed recent changes still in the WAL file).

Idea: the fill uses trains-to-meet with that job's gains, so a Sexpert spot can go to someone
who's below stats everywhere. Fine for now; revisit with effectiveness data.

## Where we left off (17 Nov 2026)

**Sold the Music Store; now running an Adult Novelties company.** The app now works for any
of Torn's 39 company types (branch `any-company-type`):
- Job tables come from Torn (`torn?selections=companies`) on Import, saved as
  `settings.companyType`. No company's jobs are hard-coded any more.
- The Pi snapshot records `typeId`; the Dashboard says when the type doesn't match the saved
  table. Importing a new type swaps positions, resets limits and clears dead chosen jobs.
- Music-note logo and training icon replaced (briefcase, dumbbell).
- Checked on a throwaway copy on the Pi (port 8011, copy of the real data) before deploying.

Data: the live app was already reset and set up for the new company on 17 Nov (9 staff
imported). **The Music Store's full history** (23 staff, 24 trainings, 13 payments, 31 days of
logs) is kept outside the 5-day backup rotation at
`~/torn-company-manager/archive/music-store-final-2026-11-17.db` on the Pi, plus a copy in
`backups/` on the PC (git-ignored).

Facts learned:
- Torn API keys belong to the **player**, not the company: the same key follows you to a
  new company.
- Torn job tables: every job needs exactly two stats; 34 of 39 types have two jobs with
  the same main requirement (hence the tie-break in `byDifficulty`).
- The Pi log shows Torn "code 5" (too many requests) on events polls: the 100/min limit is
  shared by every key on the account, so another tool using it can starve this one.

## Earlier (5 Nov 2026)

Everything is committed, pushed to GitHub and deployed to the Pi. Nothing is half-finished.

Shipped today:
- **Sales & customers panel** on the dashboard: daily and weekly figures from Torn, plus this
  month, the last 7 days and totals by month from the daily log. The log now also saves
  `dailyCustomers`.
- **Chosen job picker:** for anyone whose stats meet 2+ jobs. It counts toward job limits, a
  stale pick falls back to automatic with a warning, and a move on Torn clears it.
- **Employees count** now shows current staff only and says how many who left are hidden.
- **Delete training from the employee profile** (removes the trains, the money owed and any
  linked payment).
- **Renamed away from the old business name** everywhere, the Pi included: folder and service
  `torn-company-manager`, files `company.db` / `company-YYYY-MM-DD.db`. The safety copy has
  been deleted. Rule: no real business name in the repo. Use "Your Business Name Here" in
  examples.

Facts to remember:
- Torn's `daily_income` / `daily_customers` are for **yesterday's full day**, not today so
  far.
- Torn's daily effectiveness/addiction update is at about 18:09 TCT, and the Pi re-reads at
  18:11.
- Torn parsing exists twice: `js/torn.js` (browser) and `server/server.py` (Pi). Change both.
  This PC has no Python, so check `server.py` on the Pi over SSH.

## Next up

1. **Addiction vs income.** The daily log restarted with the new company on 17 Nov, so wait
   until it has a few weeks (about mid-December), then compare addiction against daily sales.

## Shipped 13 Nov 2026

- **Role advisor** (Employees page + Dashboard box): best fit, also-meets, closest two and
  suggested moves per role. Deployed to the Pi. Phone-width layout not checked yet.
- **Employees status filter:** "All statuses" removed; staff who left only show under "Left".

## Ideas (not started)

- **Company stock and specials** from Torn (same `companies` data: stock cost/RRP, special
  abilities by star rating). Could show margins per item.
- **Several companies in one app**, if you ever run two at once. Today: one company per copy.

- **Role advisor: weigh effectiveness/addiction** alongside stats, once there's enough log.

- **Record actual salary payments** to compare against the estimate.
- **Employment periods** for people who leave and come back. Today one start date covers it
  all.
- **Reminder to back up** the double-click copy (the Pi backs itself up daily).
- **Payment reminders** / Discord messages for people who owe money.
- **Sales charts:** a line chart of daily sales and customers over time.
- **Employee performance scoring** and automatic monthly reports.

## Done (older)

- Multi-device access: solved by the Pi server (`server/server.py`) rather than a hosted
  backend.
- Automatic train payments from Torn "sent you $" messages.
- Effectiveness and addiction tracking with a daily log (since 17 Oct 2026).
- Job fit, job suggestions and per-job limits.
