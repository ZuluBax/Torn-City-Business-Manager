# Torn Company Manager

A self-hosted management app for a company in Torn City. It tracks employees, salaries,
training ("trains"), payments, other income and expenses, and profit. It works for **any
of Torn's 39 company types**: the jobs and their stat requirements are loaded from Torn
for whichever company you direct.

- **Works offline:** open `index.html` and data is saved in your browser.
- **Or run it on a home server** (for example a Raspberry Pi) so every device shares one copy.
- **Optional Torn API** (Limited Access key): import employees and company figures, and
  record train payments automatically from "sent you $" messages.
- **No accounts, no analytics.** Your data and key never leave your machines, except for
  calls to `api.torn.com`.

Set your company name, train price and dashboard banner in **Settings**.

---

## Running it

1. Open the project folder.
2. Double-click **`index.html`**. It opens in your default browser. That's it.

Use the **same browser** every time (Chrome or Edge is best). Each browser keeps its own
separate copy of the data.

**Optional: run it as a local website.** If double-clicking ever gives you trouble, run
this from the `DMS` folder and open http://localhost:8080:

```powershell
npx --yes http-server -p 8080 -c-1
```

> ⚠️ The data is tied to the address you open. Data saved under `file:///…/index.html` will
> **not** appear under `http://localhost:8080`, and the other way round. Pick one way and
> stick with it, or move the data across with Export → Import.

### Running the tests

```powershell
node --test tests/*.test.js
```

These tests cover the money maths: balances, part payments, refunds, overpayment blocking,
salary changes, profit and date ranges.

The Pi server has its own tests (standard library only), which check that web pages on other
sites can't change or read your data through your browser (cross-site posts and DNS rebinding):

```bash
python3 -m unittest discover -s tests -p "test_*.py"
```

The server only answers to an IP address, `localhost` or a `.local` name. To use another name,
set `DMS_ALLOWED_HOSTS=name1,name2` in the service's environment.

---

## Running on a Raspberry Pi / home server (always on, shared by every device)

**Setup:** copy `deploy/pi.env.example` to `deploy/pi.env` and set `PI=user@your-pi.local`.
This file is git-ignored, so your address stays private. You need SSH key login and
passwordless `sudo` on the Pi, plus `python3` and `curl`. Then run `./deploy/deploy.sh` and
open `http://your-pi.local:8010` on any device on your network.

When the app is opened from the Pi, it stores data **on the Pi** (SQLite at
`~/torn-company-manager/data/company.db`) instead of in the browser. Your PC, phone and tablet
then all see the same data. Opening `index.html` by double-click still works as before,
but that copy keeps its own separate browser data.

| What | Detail |
|---|---|
| Server | `server/server.py`. Uses only Python's standard library, so nothing to install. Runs as the systemd service `torn-company-manager` as your SSH user, on port 8010. It starts on boot and restarts if it crashes. |
| Backups | A copy is saved to `~/torn-company-manager/backups/company-YYYY-MM-DD.db` every day, and the last 5 are kept (older ones are deleted automatically). |
| Torn | The Pi holds the API key (browsers only see "a key is set"). It refreshes company funds, trains available, each employee's "last active" time, their working stats and their effectiveness/addiction every 15 minutes, plus an extra refresh at 18:11 TCT because Torn updates stats daily at 18:10. It also saves one effectiveness reading per Torn day (see "Effectiveness and addiction"). Position, wage and joins/leaves still need the import button, because they affect money. If Torn says "too many requests", it retries once a minute later. |
| Several devices | Other devices pick up changes within about 15 seconds. If two devices edit at once, the later save is refused and the page refreshes, so nothing is overwritten by accident. |
| Security | Home network only, with no login. Anyone on your Wi-Fi can open it. **Don't port-forward it.** For access away from home, use Tailscale. |

**Deploy an update** (from Git Bash in the DMS folder):

```bash
./deploy/deploy.sh             # runs the tests, uploads, restarts, health-checks (rolls back automatically if unhealthy)
./deploy/deploy.sh --rollback  # put the previous version back
./deploy/deploy.sh --status    # service status, recent logs, latest backups
```

Deploys only replace `~/torn-company-manager/app`. The `data/` and `backups/` folders are never
touched.
**Restore a nightly backup on the Pi:**
`sudo systemctl stop torn-company-manager`, then copy the backup file over
`~/torn-company-manager/data/company.db`, delete `company.db-wal` and `company.db-shm` if they exist,
then `sudo systemctl start torn-company-manager`.

**Move data from a browser to the Pi:** in the old copy, go to Settings → Export backup.
Then open the Pi address and go to Settings → Import backup.

## Import from Torn (optional, needs internet)

1. In Torn, go to Settings → API Keys and create a **Limited Access** key. You must be the company director.
2. In the app, go to **Settings → Torn API**, paste the key and press **Save key**.
3. Press **Import from Torn**. It's on Settings, Employees and the Dashboard. You'll get a **preview**, and
   nothing is saved until you tick items and press Import.

What it can bring in:
- **New employees:** name, Torn ID, position, daily wage, working stats. The start date is worked
  out as today minus their days in the company.
- **Changes** to existing staff (matched by Torn ID): a new position, a new wage (recorded as a
  salary change from today), updated stats, or someone being back in the company.
- **Staff no longer in your Torn company.** These are offered as "mark as Left" and are unticked
  by default.
- **Money already spent, once only:** deposits − withdrawals − funds left. This is only offered
  while the company has had no income and Torn's news still goes back to the day it was
  founded. Otherwise the sum would be wrong, so it isn't shown.
- **Company figures** (funds, trains available, staff, daily income) are shown on the Dashboard
  and Training page. They only change when you import again.

### Automatic train payments from Torn messages

When an employee sends you money in Torn with a message like **`train 1`**, the app can
record it for you. The Pi checks your Torn events every 15 minutes. A double-clicked copy
checks while it's open.

| Situation | What happens |
|---|---|
| The sender is an employee, the message has a train count, the amount = trains × current price, and they **owe** that much | The payment is recorded against their oldest unpaid training |
| Same as above, but they **owe nothing** | A paid training record **and** its payment are recorded together |
| An employee sent money, but the amount doesn't match, there's no train count, or it's more than they owe | It goes to **Payments → Payments to check**, with buttons for *Training + payment*, *Payment only* or *Dismiss* |
| The sender isn't an employee, or it's a faction gift ("gave $X to you from …") | Ignored |

Each Torn event is used **once**. Its id is stored in the `tornEvents` list, so reloading
the page or having several devices open never adds a payment twice. Train counts are read
from phrasings like `train 1`, `train x2`, `2 trains` and `trains: 3`.

> The "sent you" wording is matched loosely, because the exact Torn text wasn't confirmed
> when this was written. If a real payment shows up in *Payments to check* with "Could not
> read this message", the parser in `js/torn.js` (`parseMoneyEvent`) needs adjusting.

Things it does **not** do: it doesn't import what you paid to start the company. Enter that
yourself.

The key is stored only in this browser. It is never included in backup files, and it is
kept when you import a backup. The app only talks to `api.torn.com` when you press the
button. The import logic is in `js/torn.js` (`buildPlan` is pure and has unit tests).

## Back up your data (important)

Your data lives **only in this browser's storage**. It is lost if you clear browsing data,
reset the browser, or use a private/incognito window.

- **Settings → Export backup** downloads `your-company-name-backup-YYYY-MM-DD.json` to your
  Downloads folder. Copy it somewhere safe. The `backups/` folder here is a good place
  (the browser can't save there by itself).
- **Settings → Import backup** checks the file, shows what's in it, asks you to confirm,
  then **replaces everything** with the backup.
- **Settings → Reset all data** deletes everything. You must type `RESET` to confirm.

Before importing, the file is checked carefully. It must be one of this app's backups,
every record must have an id, all links between records must be valid, and every
employee's balance must add up. A broken file is rejected and your current data is left
untouched.

Each backup has a `backupVersion` number (currently `1`). If a future version of the app
changes the format, `migrate()` in `js/backup.js` upgrades old backups before importing.

---

## How the money works

| Thing | Rule |
|---|---|
| Training charge | `trains × price per train`. The price is saved on each record, so changing the default price in Settings never changes old records. |
| Free / Director trains | Default price is $0, so they cost nothing and are never outstanding. You can type a price to override this. |
| Paying when you record training | Pick *Paid in full* or *Part paid*. The app creates a matching payment record linked to that training. |
| Balances | Never typed in. They are always worked out as **charges − payments**. |
| Payments linked to a training record | Count against that record only. |
| Payments not linked | Pay off the **oldest** unpaid training first. |
| Refunds | Reduce what has been paid (newest records first if not linked). |
| "Other" payments | Counted as other income. They don't change training balances. |
| Editing a fully paid record | If the record has exactly one linked payment that covers it in full, changing the count or price updates that payment to the new total too. Part-paid records, or records with more than one linked payment, aren't changed automatically. |
| Paid but not given yet | Each training record has **Trains given so far** (e.g. 0 of 5), tracked separately from payment. Hand-entered records start fully given; trains recorded automatically from a Torn payment start at 0. The ✓ button on the Training page marks them all given, and the dashboard's *Trains to give* card shows what's still owed. Records from before this existed count as fully given. |
| Deleting a training record | Its linked payments (and refunds) are deleted with it, and the confirmation lists them first. Blocked if unlinked payments were covering it, because they would then be an overpayment. |
| Overpaying | Blocked. A payment can't be more than is owed. Editing or deleting records that would cause an overpayment is also blocked. |
| Salary cost (estimate) | Salary per day × days employed. Both the start and end days count. If someone's pay changed, each day uses the rate that applied on that day. Inactive staff still count until they get an end date. This does **not** copy Torn's exact payout rules. |
| Training revenue | Counted when training is **recorded**, paid or not. "Cash collected" and "Outstanding" are shown next to it, so unpaid money is never hidden. |
| Net profit | Total income − total expenses. |

---

## Job fit and job suggestions (any company type)

Each employee's working stats (MAN / INT / END) are compared with the **recommended stats**
for each job in **your** company type. Staff below the recommended stats can still work;
they're just less efficient.

**Where the jobs come from.** Torn publishes every company type's jobs, the stats each one
needs and the stats gained per train (`torn?selections=companies`). When you press
**Import from Torn**, the app checks your company's type and, if it hasn't got that type's
job list yet, fetches it and saves it in Settings (`companyType`). It's re-read
automatically once a month in case Torn rebalances jobs, and never otherwise, so normal
imports make no extra Torn calls. Until the first import there are no jobs, and the job
columns and panels just say to import.

**Changing company** (you sold one and run another): the Pi's 15-minute refresh notices the
new company type and the Dashboard shows *"Torn shows a different company type…"*. Press
Import from Torn. The preview shows the switch (e.g. *Music Store → Adult Novelties*) and,
when you import:
- the positions list becomes the new company's jobs (plus any position still on an employee
  record, so old history stays filterable),
- job limits reset to the defaults (1 each for the special-ability jobs: Cleaner, Secretary,
  Manager, Trainer and Marketer roles),
- chosen jobs that don't exist in the new company are cleared.

Jobs are ordered easiest → hardest by their main (larger) stat requirement. Many types have
two jobs with the same main requirement, so ties go to the smaller total, then the name.

**Where you see it (Employees page):**
- **Job now** and **Suggested job** columns. The suggestion is **bold** when it differs from
  the job they have now.
- **Job fit** badge: *Right job*, *Move to X*, *Below stats · Suggest X*, or *No open job fits*.
  Hover over it to see why, for example "Cleaner goes to Strongest1".
- **Best for each job** panel (under the staff table): pick a job to see everyone who meets
  it, ranked by the main stat, then the second stat, followed by everyone else, closest
  first, tagged *Below stats* with how far short they are. So new staff always show, even
  before they meet any job.
- **Role advisor** panel (Employees page, and a short version on the Dashboard): answers "who
  in the business suits which role?" in one place.
  - *Suggested moves*: who should change job (hardest destination first), tagged *Below
    stats now* or *Your choice*, plus anyone who meets no job yet and how far off they are.
  - *By role* (Employees page only): for each job, the best fit, others who also meet it,
    the two closest who don't yet (with the shortfall and rough trains), and who's in it on
    Torn now. *Unfilled* means people meet the job but are suggested elsewhere (a harder
    job or your chosen job); *Nobody qualifies yet* means nobody meets it.
  - A move into a job with a limit says who it **replaces** (whoever holds that job on Torn
    now and is suggested elsewhere). Someone who meets a job but finds every job they meet
    full shows as *No place left · Jobs full*.
  - It uses exactly the same rules as the Suggested job column, so the two never disagree.
    It doesn't weigh effectiveness or addiction.
  - **Follows who is on Torn now.** The Pi saves Torn's staff list with each 15-minute
    refresh (`roster` in the company snapshot). The Role advisor, Best for each job, the
    Suggested job column and the New hire check use it, so someone who leaves drops out and a
    new joiner appears (tagged *Not imported*) before you import. A note says "Torn shows N
    joined and N left since your last import". Pay records still only change through Import
    from Torn. Staff who left on Torn show *Left on Torn* in the Job fit column. Logic:
    `lineUpStaff` in `js/jobs.js` (unit tested); the roster is built in both `js/torn.js`
    and `server/server.py`, which must stay in step.
- **New hire check** panel (Employees page, under the Role advisor): type a newcomer's MAN,
  INT and END (and a name if you like). It works out the job they'd get, who they replace,
  any knock-on moves, and the full move list with them in. If the company is full on Torn
  (staff = capacity), it names the **weakest fit** to let go: someone with no place first,
  then the lowest job, then the lowest stats for that job. That can be the newcomer, which
  means hiring them won't help. Nothing is saved; once they're hired, Import from Torn adds
  them. Logic: `previewHire` in `js/jobs.js` (unit tested).
- Each profile shows the same details, including how far short they are and roughly how many
  trains it will take to catch up.

**Job limits (Settings → Job limits):** how many people you want in each job (your line-up).
Jobs with a special ability start at **1**. Leave a box empty for no limit, or use
**0** to never suggest that job. Torn itself doesn't cap these; it's your own rule.

**How suggestions are picked:**
1. Jobs are filled hardest first (the top job down to the entry job).
2. A job with a limit goes to the **strongest** people who meet it, even if someone else holds
   it today. Everyone else who meets it drops to their next-best job.
3. If too few people meet a limited job, the remaining places are **filled anyway** by the
   people closest to its stats (fewest trains), and marked *below stats*. Torn lets people
   work below the recommended stats, just less effectively. Since 23 Nov 2026.
4. A job with no limit takes everyone left who meets it, and is never filled below stats.
5. So the line-up stays full, with the strongest people in the hardest jobs.

**Choosing the job yourself:** when someone's stats meet two or more jobs, the Suggested job
column (and their profile) shows a dropdown. *Automatic* uses the rules above. Picking a job
keeps them in it: it's placed before the automatic rules, counts toward that job's limit
(even past it), and the badge reads *Right job* once Torn shows them in it. If their stats
later drop below the chosen job, the app falls back to the automatic suggestion and shows
*Chosen job no longer fits*. If Import from Torn finds them moved to a different job, the
choice is cleared, because Torn wins.

Staff who have left, and anyone without working stats, get no suggestion. Suggestions are
advice only: the app never changes anyone's position for you. On the Pi, working stats
refresh by themselves every 15 minutes and just after Torn's daily update (18:10 TCT).

Nothing in the code hard-codes a company's jobs. `js/jobs.js` turns Torn's data into a job
table (`fromTorn`) and every job function works on whichever table is loaded
(`DMB.jobs.forTable(settings.companyType)`). The tests run against a saved copy of Torn's
real data for all 39 types (`tests/fixtures/torn-company-types.json`, taken 17 Nov 2026).

---

## Effectiveness and addiction

Torn gives each employee an **effectiveness** score, and lower effectiveness means less
daily income. One part of it is an **addiction** penalty (from drug use), which Torn shows
as a negative number. Both come from the same Torn call the app already makes, so there
are no extra API calls.

- **Addiction column** (Employees page): *None* (green), *-1 to -4* (amber), *-5 or worse*
  (red). The -5 line is our own choice, not a Torn rule. Hover to see total effectiveness.
- **Effectiveness line** on each profile: total score and addiction.
- **Effectiveness history** on each profile: one row per Torn day for the last 30 days, with
  effectiveness, addiction and the company's daily income, so you can line them up.

How the daily log works:
1. Torn recalculates effectiveness once a day at about **18:09 TCT**. The Pi refreshes at
   18:11 TCT, so new numbers show within minutes.
2. Each reading is filed under the **Torn day** it belongs to. A reading at 02:00 counts as
   the previous day, because it's still the same tick.
3. One record per day, keyed by date. A later reading that day replaces the earlier one, so
   retries never create duplicates, and unchanged numbers aren't saved again.
4. Readings between **18:00 and 18:11 TCT are skipped**, because they could fall either
   side of the tick and put today's numbers under yesterday's date.

Torn leaves out the addiction field when there's no penalty, so the app treats a missing
value as 0. On the Pi the log is written by the background refresh. In the double-click
copy it's only written when you press Import from Torn. History starts on 17 Oct 2026, the
day this was added.

---

## Sales and customers (dashboard)

The **Sales & customers** panel shows:
- **Daily** and **weekly** sales and customers, straight from Torn. These are for the last
  *finished* day and week, not today so far.
- **This month** so far, plus a **Last 7 days** table and a **By month** table.

Torn has no monthly figure, so months are added up from the daily log above. Each log row
saves that day's `dailyIncome` and `dailyCustomers`. That means:
- A day the app didn't log (Pi off, or no Torn key) isn't counted. The *Days logged* column
  shows how complete each month is.
- Sales history starts when the log did (17 Oct 2026). Customers start from the version that
  added this panel.
- A row is filed under the date it was read, so it holds the day that had just finished.

---

## Features (Version 1)

- **Dashboard:** summary cards, a Sales & customers panel (daily, weekly, monthly; see
  "Sales and customers"), financial and training summaries, who owes money (with a quick
  "Pay" button), employee overview and recent activity. Every box can be moved and resized
  with **Arrange**.
- **Employees:** add, edit, search (by name or Torn ID), filter by status or position, and
  sort by name, salary, start date or amount owed. The count shows current staff; people
  who left are hidden by default (pick *Left* in the status filter to see them). Duplicate
  Torn IDs are blocked. Mark someone as *Left* (history is kept) or re-activate them. You
  can only permanently delete an employee who has no history. Job fit, suggested job (with
  a chosen-job picker) and a "Best for each job" ranking (see "Job fit and job suggestions").
- **Employee profile:** details, money summary, net value to the company, and history of
  training, payments, salary changes and daily effectiveness/addiction. Training can be
  edited or deleted right there. Deleting removes the trains, the money owed and any linked
  payment, for example when someone never paid. Quick actions are on the profile too.
- **Training:** summary cards, a record form with a live total, upfront payment, filters
  (employee, dates, payment status, train type) and a totals row.
- **Payments:** record train payments, other payments and refunds. You can link a payment to
  one training record, and the form shows the balance before and after. Filters and totals
  are included.
- **Finances:** pick a date range to see income, expenses and profit. There's a month-by-month
  chart, salary estimates (daily, weekly, monthly, all time), and other income and expense
  entries.
- **Reports:** training revenue, employee salary, outstanding payments (as of any date),
  profit by month and employee training. Filter by date, employee or category, then
  **export to CSV** or **print**.
- **Settings:** company name, currency, default train price, positions, expense and income
  categories, job limits, a dark or light theme, backup and restore, demo data, and reset.
- **Other:** clear error messages next to each form field (no pop-up alerts), and safe
  confirmation dialogs before anything destructive. Money can be typed in Torn shorthand
  (`420k`, `1.5m`). It works on desktop, tablet and phone (the menu collapses and wide
  tables scroll), and prints cleanly. No analytics, nothing is sent anywhere, and all icons
  and charts are built in.

**Demo data:** Settings → *Load demo data* adds records labelled `[DEMO]`. *Remove demo data*
deletes only those records.

---

## Project structure

```
index.html            App shell and the order scripts load in
css/styles.css        All styling. Colours are CSS variables; light theme via [data-theme]
js/util.js            Dates, money formatting and parsing, escaping (pure, no DOM)
js/torn.js            Torn API fetch + import plan (preview before saving)
js/calc.js            ALL financial maths: ledger, salary, summaries, sales by month (pure, unit-tested)
js/jobs.js            Job tables from Torn (any company type), job fit, ranking, suggestions with job limits and the role advisor (pure, unit-tested)
js/db.js              IndexedDB storage with an in-memory copy and atomic multi-record saves
js/services.js        Business rules: validation, data rules, activity log. The only writer.
js/ui.js              Shared UI pieces: modal, confirm, toast, tables, badges, icons, filters
js/forms.js           Employee, training, payment and income/expense forms (used on many pages)
js/backup.js          Export, import (with validation and migration hook), demo data, reset
js/views/*.js         One file per page
js/app.js             Start-up, hash router (#/employees/<id>), re-draws when data changes
js/layout.js          Rearrangeable dashboard grid (saved order and widths)
server/server.py      Pi server: SQLite store, /api, Torn polling, daily backups (stdlib only)
deploy/               deploy.sh (test, upload, health check, auto-rollback) and the systemd unit
tests/calc.test.js    Node unit tests for calc.js and util.js
tests/jobs.test.js    Node unit tests for jobs.js
tests/torn*.test.js   Node unit tests for torn.js (import plan, daily log, payment messages, company type changes)
tests/fixtures/       Real Torn job tables for all 39 company types, used by the tests
backups/              Somewhere to keep exported backup files
TODO.md               Where we left off, and what's next
```

**Why plain scripts and not ES modules?** Browsers block modules on pages opened straight
from disk (`file://`). Plain scripts sharing one `window.DMB` namespace let the app open
with a double-click.

**Data flow:** view → `services` (checks the input) → `db.commit` (saves everything in one
go, or nothing) → change event → the page re-draws using `calc` on the saved data.

---

## Data model (IndexedDB database `torn-company-manager`)

Every record has a random `id`, plus `createdAt` and `updatedAt` timestamps. Dates are
stored as `YYYY-MM-DD` text. Money is stored in whole dollars. Records point to each
other by **id**, never by name. Demo records also have `isDemo: true`.

| Store | Fields |
|---|---|
| `employees` | `name, tornId, position, status (active/inactive/left), startDate, endDate, reasonForLeaving, workingStats, notes, chosenJob (null = automatic), salaryHistory[{effectiveFrom, salaryPerDay}]` |
| `training` | `employeeId, date, trainCount, trainType (paid/free/director/other), pricePerTrain, totalAmount, notes` |
| `payments` | `employeeId, trainingId (optional), date, amount, paymentType (train/other/refund), notes` |
| `expenses` | `date, category, description, amount, notes` |
| `income` | `date, category, description, amount, notes` |
| `settings` | One record (`key: 'app'`): `companyName, currency, trainPrice, positions[], expenseCategories[], incomeCategories[], theme, jobLimits{jobName: maxPeople}` (a job missing from `jobLimits` has no limit), `companyType{id, name, fetchedAt, jobs[{name, needs{STAT: n}, gains{STAT: n}, special}]}` (null until the first import; checked by `cleanTable` before use because it can arrive from a backup) |
| `activity` | `at, type, message`. Only the newest 300 are kept. |
| `effectivenessLog` | One per Torn day, `id` = `date` (`YYYY-MM-DD`): `takenAt, dailyIncome, dailyCustomers, employees{tornId: {total, addiction}}`. Written by the app, not typed in. |

The latest effectiveness and "last active" figures live in `settings.tornCompany`
(`effectiveness`, `lastActive`), not on the employee records, and are replaced on every
refresh.

A note on two choices that differ from the original spec:
- **No `salaryPerDay` field on employees.** The app keeps `salaryHistory` instead, so a pay
  rise doesn't change past salary costs. The current salary is the latest entry.
- **No stored "payment status" on training.** Paid, Partial, Unpaid and Free are always
  worked out from the payments, so they can't get out of sync.
- `totalAmount` on training is saved only so it shows up in exports. The app always works it
  out again.

---

## Known limits

- One period of employment per person. If someone leaves and is re-activated, the salary
  estimate counts the time they were away. Edit their start date if that matters.
- Statuses are fixed (Active, Inactive, Left) because the maths depends on them.
- Salary is an estimate, not actual Torn payouts.
- One company at a time. If you run two Torn companies, use a second copy of the app.
- Changing company type doesn't separate the money history. Export a backup and reset
  first if you want a clean start (the Music Store's final data is archived on the Pi at
  `~/torn-company-manager/archive/music-store-final-2026-11-17.db`).
- Data is saved per browser and per address (see "Running it").
- Effectiveness history only covers days when the Pi (or an import) took a reading. Missed
  days stay blank, and nothing from before 17 Oct 2026 can be recovered.
- Monthly sales and customers come from that same log, so they have the same gaps. Customers
  only count from 5 Nov 2026.
- `chosenJob` is a choice made in this app only. It never changes anyone's job on Torn.

## Ideas for later

The backlog and "where we left off" notes live in [TODO.md](TODO.md).
