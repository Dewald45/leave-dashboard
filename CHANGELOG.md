# Changelog

What changed in TimeOff, newest first.

## 2026-12-01 (you can no longer book leave over the closure)

### Fixed
The dashboard blocked out the year-end closure, but Apply didn't: you could
still pick those dates and they were charged as annual leave. That billed
people twice for the same days — five of the closure days are already held
back from everyone's annual leave as the reserved days, and the other five are
the company's gift.

The closure now behaves exactly like a public holiday when a request is
counted. Book 17 Dec to 8 Jan and it costs 5 days (the 17th, 18th, and the
6th, 7th and 8th), not the whole span. A request that falls entirely inside
the closure costs nothing and can't be submitted, with a line saying those
days are already yours.

The Apply calendar now shows closure days in green, the same as the dashboard,
and separately from the amber used for public holidays.

### Changed
- The closure rule (`CLOSURE`, `isClosureDay`) moved from `lib/dashboard` to
  `lib/leave`, where the other leave rules live, and is re-exported from its
  old home. New `freeDates()` merges public holidays with the closure for a
  date range.
- The leave import and the CSV exports deliberately keep counting the old way,
  on weekends and public holidays only. They read history, where the closure
  as it stands today may not have applied, and capping old records against
  today's shutdown would quietly drop them.

### Needs attention when deploying
- Nothing to set up. No database change.
- Existing requests are untouched. If anyone has already booked annual leave
  across this year's closure, those days are still charged — worth a look
  before the shutdown, and Admin → Adjust a balance can give the days back.

## 2026-12-01 (closure dates off by a day at both ends)

### Fixed
The year-end closure was being counted from 18 Dec to 6 Jan inclusive, but 18
Dec is the last day worked and everyone is back at their desk on 6 Jan. Both
were being shown as closure days, which took two working days a year away from
everybody. The office is now shut from **19 Dec to 5 Jan**, and the 18th and
the 6th are ordinary working days again.

This also moves the day the five days held back for the closure count as
spent, from 18 Dec to 19 Dec — so the dashboard's "earned so far" figure and
the Apply page's forecast now change over on the first day nobody is working,
not on the last day they are.

Apply used its own hard-coded copy of the 18 Dec date; it now reads the same
constant as everything else, so the two can't drift apart again. The closure
dates live in one place: `CLOSURE` in `src/lib/dashboard.ts`.

### Needs attention when deploying
- Nothing to set up. No database change.
- Worth a glance at the dashboard calendar for December and January after the
  deploy: 18 Dec and 6 Jan should be plain working days, 19 Dec – 5 Jan green.

## 2026-11-23 (no more "Next up")

### Changed
Dashboard: the "Next up" block is gone. Left column: the two leave cards and
the calendar. Right column: other leave totals, the year-end closure and
recent requests.

### Needs attention when deploying
Nothing.

## 2026-11-23 (fixed "of 10")

### Fixed
"You have used up X of 10 days" (and "of 10" on the Apply and Team pages) now
always shows the standard 10 days (15 less the 5 for the closure). Carry-over
and admin adjustments no longer change that number.

### Needs attention when deploying
Nothing.

## 2026-11-23 (used-of-10 card, same numbers everywhere)

### Changed
- Dashboard: two black cards on the left. "You are over / You have earned X
  days" (with back-to-0 date and next +1.25), and "You have used up X of 10
  days for the year". Next up and the other leave totals sit to the right,
  matching their heights. Bigger numbers, less text.
- Every page now uses the same annual-leave numbers: 10 bookable days per leave
  year (plus carry-over and adjustments), used, pending and left. Apply page,
  Team page and the approver panel all show "X of 10".
- "How your annual leave builds" lists the real 25th paydays.
- The apply page's "back to 0" date now counts the December closure days, the
  same as the dashboard.

### Needs attention when deploying
Nothing.

## 2026-11-23 (monthly leave on the 25th, leave history for admins)

### Changed — how annual leave is earned
Annual leave now lands as **1.25 days on the 25th of each month** (or the
Friday before, when the 25th is a weekend), instead of a little every day.
The dashboard card shows the leave you've earned so far and when the next
1.25 arrives. If you're in the negative, it tells you the date you'll be back
to 0. The December closure days come off that figure when the office closes.

What you may **book** hasn't changed: 10 days per leave year (15 less the 5
held for the closure), plus carried-over days and admin adjustments.

### New — Admin › Leave history
A new tab where admins pick an employee and see every leave request they've
ever made, grouped by leave year, with earned / taken / held / left per year.

### Needs attention when deploying
Nothing. The database update (`leave_accrued`) applies itself on boot.

## 2026-11-18 (leave cycle fixes, new calendar, real icons)

### Fixed — carried-over leave (please read)

Carried-over days were worked out **once**, the first time a leave cycle was
opened, and then never looked at again. Whatever the previous cycle happened to
look like at that moment was frozen in. Anything that arrived afterwards left
the figure wrong:

- past leave imported after the new cycle had already been opened,
- a request approved after the rollover,
- a corrected start date (every cycle boundary moves, the carry-over did not),
- the previous cycle having no row at all, because balances were only ever
  created for "today" — a year nobody signed in during left a hole in the chain.

Depending on which happened, people ended up with **too few days** (days they
were owed quietly disappeared) or **too many**.

What changed:

- Balances are now created for **every cycle from the employee's start date**,
  not just the one happening today, so the chain of cycles has no holes.
- Carry-over is settled **one cycle at a time, oldest first**. It used to be a
  single statement covering every cycle at once, which read them all from the
  same snapshot — so a run of cycles would all settle against nothing and years
  of carry-over vanished.
- A cycle now hands on **its own unused days only**, capped at one cycle's
  worth. Days that already expired cannot be handed on a second time.
- Pending requests are held back from what carries over.
- Correcting a start date re-derives the carry-over instead of leaving the old
  figure in place.
- **On the first boot after this release, every employee's carried-over leave
  is worked out again** from their start date and leave history. It runs once
  and writes an entry to the audit trail. Expect some balances to change —
  that is the point. Check a few against the audit trail.

### New

- **Adjust a balance (Admin → People → an employee):** add or take away days
  with a reason. Kept as a separate signed entry rather than editing what
  somebody was entitled to, so the entitlement stays intact and every
  correction keeps its reason, its author and its date. Reverse one by adding
  the opposite amount. Shows in the audit trail as `balance.adjusted`.
- **Recalculate leave cycles (same place):** rebuilds one person's cycles and
  carry-over from their start date and history. Use it after importing past
  leave or correcting a start date. Safe to run twice.
- **`npm run test:leave`** — 22 checks over the accrual, carry-over, expiry and
  adjustment rules, run against a throwaway database. Run it after touching
  anything in `db/schema.sql`.

### Changed

- **New dashboard calendar.** The year strip drew one 3-pixel square per
  working day: you could see the shape of a year but not read a date off it.
  It is now a row of month chips (the whole year, with a leave-day count per
  month) above a real month grid with dates, weekday headings, today marked,
  and a written list of what falls in the month — so the closure reads as
  "18 – 31 Dec 2026 · Office closed" rather than ten identical lines. The
  closure days now show on the calendar.
- **Import past leave** no longer charges weekends and public holidays as
  leave. Each entry is capped at the working days its dates actually hold, so a
  Friday-to-Monday entry costs 2 days rather than 4. It only ever corrects an
  over-count, never inflates a figure the report gave. The preview says how
  many entries were recounted, and entries falling entirely on weekends or
  public holidays are skipped.
- **Icons are icons.** Emoji and typed arrows (👋, 🎉, →, ↓) are replaced by a
  proper SVG set (`src/components/Icon.tsx`) drawn on one grid and inheriting
  the colour and size of their surroundings. Emails still use text, which is
  right for email.

### Needs attention when deploying

- Nothing to set up. The schema migrates itself on boot and the one-time
  carry-over repair runs with it.
- **Afterwards:** look at a few balances (Admin → People, or the balances
  export) and confirm they read correctly. The audit trail entry
  `leave.carry_resettled_v1` records how many employees were touched.
- Leave rules themselves are unchanged (15 days a cycle, 5 held back for the
  closure, carry-over expires after 6 months). Only the arithmetic that had
  drifted is fixed. Worth a word with Jono before this reaches everyone.

## 2026-10-28 (dashboard v2)

- **Your leave year at a glance:** a strip with one square per working day
  across your leave year, showing leave taken, booked, pending, public
  holidays and today.
- **Take a break nudge:** after 3+ months without leave (and nothing booked),
  the dashboard suggests the next public holiday you can turn into a long
  weekend, with a button that opens Apply with those days filled in.
- **Less text:** shorter header line, other leave types in one compact list,
  "Recent requests" shows the last three.
- **Year-end closure** is a one-line summary (tap for details) for most of the
  year, and the full card from October to December.
- The year strip doesn't show the closure days, because the app only knows
  how many there are, not the dates.

## 2026-10-28 (import past leave, edit names & start dates)

### New
- **Import past leave (Admin → Import past leave):** upload a "Leave
  Transactions Report" .xlsx (one or more files). Match each person to an
  existing employee or create a new one — with an editable **full name**, email
  and start date — then import. Each approved entry becomes a real leave
  request, so balances and history reflect it using the normal
  start-date / cycle / carry-over rules (no rule changes). "Waiting" entries are
  optional; re-imports skip duplicates.
- **Edit an employee's name and start date:** Admin → People now has **Full
  name** and **Start date** fields on each person. Changing the start date asks
  for a **reason** (recorded in the audit trail) and re-provisions their leave
  cycles (leave still resets on the start date), so balances update accordingly.
  Handy after an import that only carried surnames + initials.

### Needs attention when deploying
- None. The schema change is automatic on boot: a nullable
  `leave_requests.source` column (tags imported entries). No new environment
  variables.

## 2026-10-28 (sprint: New Recs 2)

### Dashboard
- **Going negative is now visible.** If you've booked more annual leave than you
  have, the number shows as negative (e.g. −3) in red, with "You're 3 days into
  next year's leave". Before, it just said 0.
- **Pending requests are spelled out:** "10 available now · 5 pending → 5 once
  approved", and the ring shows pending days as a faded section.
- **Next up:** a new card with your next booked or pending leave.
- **Use it or lose it:** a warning when carried-over days expire within 60 days.

### Apply
- **New calendar:** pick your first and last day on a month view. Weekends and
  public holidays are greyed out (holidays have a dot), since they're free.
- **Simpler leave calculator:** one sentence and a bar, e.g. "9 Nov → 13 Nov
  costs 5 days of leave. You'll have 5 of 10 left."

### My requests
- **Filters:** by status (All, Upcoming, Pending, Approved, Declined, Cancelled)
  and by leave type, with counts.
- **Cancelling:** approved leave can only be cancelled before it starts. Pending
  requests can still be withdrawn any time; admins can still cancel anything.

## 2026-10-23 (simpler dashboard, welcome tour, personal CSV export)

### Easier to read
- **Dashboard:** one big annual leave number with a ring, small cards for the
  other leave types, and "Recently attempted" underneath. The December closure
  explainer moves to the top right, with its original wording.
- **Apply:** shorter intro, and the live **Leave calculator** (working days, what
  you have, what's left after) is a clear block under the dates.

### New
- **Welcome tour:** first sign-in shows a short step-by-step (managers get an
  extra step on approvals). Skip any time; replay it from Account.
- **Export my leave days (CSV):** button on My requests. One row per working day
  of your leave for the year.

### Needs attention when deploying
- Nothing on the server: pull and redeploy, the database updates itself.
  People who already have an account won't see the tour.

## 2026-10-20 (shared parental leave, documents on any request)

### Parental leave is now shared
- **Maternity and parental leave are now one type: Parental Leave**, for
  everyone, whatever their gender. Parents share **four months and ten days**
  between them (the Constitutional Court's 2025 ruling), set at 100 working
  days. Admins can still change the default, or one person's allowance, on the
  Admin page.
- Applying for it needs a **letter signed by both parents** saying how
  they're splitting it (e.g. one month for one parent, three months and ten
  days for the other). The request can't be sent without it.
- Existing maternity requests and allowances moved across to Parental Leave
  automatically. Dads still on the old 10 days moved up to 100, unless their
  allowance had been set by hand.

### Attach a document to any request
- Every leave type now has an optional **Supporting document** upload (PDF
  or a photo, up to 5 MB) when applying, not just sick leave.

### Needs attention when deploying
- Nothing on the server: pull and redeploy, the database updates itself.

## 2026-10-16: deploy checklist for Bjorn

Today's release is the eight entries below, from "bulk import" down to the
audit fixes. All of them are on `main`. **Pull and redeploy**; the database
updates itself. No new server settings (environment variables) are needed.

Two jobs outside the server:
1. **Cloudflare:** turn on **SSL/TLS → Edge Certificates → Always Use HTTPS**.
   The site still answers on plain `http://`, login page included.
2. **Google Cloud** (the project behind TimeOff's Google sign-in), for the Gmail
   auto-reply:
   - Enable the **Gmail API**.
   - Add the scope `https://www.googleapis.com/auth/gmail.settings.basic` to
     the OAuth consent screen.
   - Check the consent screen's user type is **Internal**. If it's External,
     Google has to review the app before people can turn the auto-reply on.
     Everything else works either way.

## 2026-10-16 (bulk import)

### Add many people at once
- **Admin → People → Import a spreadsheet.** Fill in the template in Excel or
  Google Sheets, save as CSV, upload. You see every row with **Add** or
  **Skip** (and why) before anything is added.
- Columns: Full name, Email, Role, Manager email, Department, Job title,
  Gender, Start date. Only name and email are required. Dates can be
  2024-03-01 or 01/03/2024. Files saved with semicolons (Excel in a South
  African setup) work too.
- Rows are skipped, not guessed at, when: the email already has an account or
  appears twice, the role or gender isn't recognised, the date can't be read,
  or the manager isn't in TimeOff or in the same file (or their row is being
  skipped).
- A manager can be further down the same file. Everyone gets their leave
  balances straight away, and each person is in the audit trail.
- **Welcome email (on by default):** each new person gets a link to choose
  their own password, valid for 7 days. Nobody ever sees or shares a
  temporary password. After 7 days they can use "Forgot it?".
- Up to 500 people per file.

## 2026-10-16 (Gmail auto-reply)

### Gmail out-of-office, done for you
- **Account → Google Calendar → Gmail auto-reply** (for people who've
  connected Google): TimeOff can switch on Gmail's out-of-office reply for your
  next approved leave and switch it off when you're back. Gmail starts and
  stops replying on the right days by itself.
- The default reply says when you're back (the next working day, skipping
  weekends and public holidays). You can write your own message instead.
- It only ever switches off a reply TimeOff set. If you change your
  auto-reply in Gmail yourself, TimeOff leaves it alone.
- Cancelled or rejected leave moves or removes the reply straight away. Half
  days are skipped. Disconnecting Google switches TimeOff's reply off first.
- It's opt-in. Turning it on asks Google for one extra permission (changing
  Gmail settings); people who don't turn it on are never asked.

### Needs attention when deploying
- **Bjorn, in the Google Cloud project behind TimeOff's Google sign-in:**
  1. Enable the **Gmail API**.
  2. On the OAuth consent screen, add the scope
     `https://www.googleapis.com/auth/gmail.settings.basic`.
  3. Google counts this as a *restricted* scope. That's fine if the consent
     screen's user type is **Internal** (Media Rocket Google Workspace
     accounts only). If it's **External**, Google requires an app review
     before anyone outside the test-user list can turn this on.
- No new server settings.

## 2026-10-16 (install as an app)

### TimeOff on your phone
- TimeOff can be added to a phone's home screen with its own "off" icon. It
  then opens full screen like an app, without the browser bars. No app store.
- **Account → TimeOff on your phone** shows the right steps: an **Install
  TimeOff** button where the browser offers one (Chrome, Edge, Android), the
  Share → Add to Home Screen steps on iPhone, and nothing once it's installed.
- It still needs a connection; there's no offline mode. Phone notifications
  aren't part of this yet (they need server keys from Bjorn).

## 2026-10-16 (balance forecast)

### Plan ahead
- **Apply page, as you pick dates:** for annual leave it now says how much
  you'll have earned by your first day off, and whether the request books
  ahead of that ("This books 4.37 days ahead of what you've earned — that's
  allowed, and you'll have caught up by 31 Mar 2027").
- **"How your annual leave builds"** on the Apply page lists what you'll have
  earned by the end of each of the next few months and by the end of your
  leave year.
- Same rule as the balances: 15 days spread evenly over your leave year.
  Carried-over days are used first, so they don't count as booking ahead.

## 2026-10-16 (account page)

### Account
- The **Calendar** box (subscription link to copy into a calendar app) is gone
  from the Account page. Connecting **Google Calendar** is now the one way to
  get leave into your calendar. Request emails still carry the out-of-office
  invite for people who haven't connected Google.
- Subscription links that people already set up keep working, but nobody can
  create or replace one any more.

## 2026-10-16 (approve from email)

### Approve or decline straight from the email
- The "wants time off" email and the reminder / escalation emails now have
  **Approve** and **Decline** buttons. They open a short page with the request
  and an optional note; nothing is decided until you press Confirm (so email
  security scanners that open links can't approve anything by accident).
- No sign-in needed. Each approver gets their own link, it works once, and it
  expires after 14 days. It stops working as soon as the request is decided or
  cancelled, or if that person is no longer allowed to decide it.
- The audit trail notes when a decision came "from the email link". The
  employee is told exactly as before.
- Anyone the approver forwards the email to could use the link, so don't
  forward these.

### Needs attention when deploying
- Nothing on the server. The database adds a `decision_links` table on boot.

## 2026-10-16 (login protection)

### Security
- **Brakes on password guessing.** After 5 wrong passwords for one email
  address within 15 minutes, that address can't sign in for the rest of those
  15 minutes, even with the right password; the message says how long to wait
  and points to "Forgot it?". A connection that gets 20 wrong passwords in 15
  minutes (across any addresses) is paused the same way. A successful sign-in
  clears the count.
- **Password reset requests:** at most 10 per hour from one connection, and
  requests for addresses that have no account are now recorded in the audit
  trail. (Each account could already only be sent one reset email at a time.)
- The audit trail records the visitor's real address from Cloudflare instead
  of a header the visitor can fake.
- New audit entries: "Sign-in blocked" and "Password reset asked for an
  unknown address".

### Needs attention when deploying
- Nothing on the server.

## 2026-10-16

From an audit of the live site on laptop and phone.

### Security
- **Nobody approves their own leave any more, admins included.** An admin's
  request now goes to their line manager, or to another admin if they have
  none. If there is only one admin and they have no manager, their leave can't
  be approved until someone else is made an admin or set as their manager.
- The site now sends standard browser security headers: it can't be shown
  inside another site's frame (which stops click-tricking), browsers are told
  to stick to https, and pages don't leak their full address to other sites.

### Layout
- **Apply** and **Account → Password**: on short laptop screens the submit
  button stays pinned at the bottom of the card instead of hiding below it.
- **Dashboard** on short laptop screens (under 800px tall): tighter spacing,
  so "Recently attempted" shows more than one row.
- **Audit trail**: Download CSV sits with the results it exports, below the
  tabs, instead of above them.

### Phones
- **Account** is labelled next to your initials in the top bar instead of
  being a bare avatar.
- **Admin tabs** wrap onto a second line instead of scrolling sideways out of
  sight.
- Admin fields and buttons are full finger size (44px).
- Bottom-bar labels, request date chips and card badges are at least 11px.

### Accessibility
- Every field on the Admin page (Add employee, editing someone, password
  reset) is linked to its label, so screen readers announce it and tapping the
  label focuses the field.

### Needs attention when deploying
- Nothing on the server. Separately, Bjorn should turn on **Always Use HTTPS**
  in Cloudflare: the site still answers on plain `http://`, including the login
  page.

## 2026-10-15 (night)

### Every page fits on one screen
- On laptops and bigger (from 1024×640), every page now fits the window like
  the dashboard: the page itself doesn't scroll — lists, the conversation and
  long forms scroll inside their own panels. Phones still scroll normally.
- **Admin is split into tabs** — People · Leave defaults · Holidays · Exports ·
  Audit trail — each with its own link. People shows the employee list and the
  Add-employee form side by side.
- **Approvals** and **Team** show their two lists side by side.
- **Request page:** the conversation scrolls inside and opens at the newest
  message, with the reply box always visible.
- **Account:** two columns — calendars and reminders on the left, backup
  approver and password on the right.
- README, DEPLOY.md and CLAUDE.md updated for the Admin tabs, the one-screen
  layout conventions and why `APP_URL` must be the exact public address.

## 2026-10-15 (late)

### Fixed
- **Sign out ("Escape") and Connect Google Calendar sent people to a broken
  `https://0.0.0.0:3000/…` page** instead of back to the site. Redirects from
  the server now use the public address (`APP_URL`). Sign-out was affected
  before today's changes too. If you connected Google Calendar and hit the
  error, the connection itself was saved — refresh your Account page.

## 2026-10-15 (evening)

### Developer setup
- `npm run db:local` starts a local database with no Docker needed (PGlite,
  data in `.pglite/`). README and the new `CLAUDE.md` describe working from
  `~/Developer/leave-dashboard` on the work Mac mini.
- `npm run db:migrate` now reads `.env.local` itself.

### Fixed
- A brand-new install failed on first boot: the admin was seeded but the audit
  entry for it was rejected, stopping the container. Existing servers (which
  already have their admin) weren't affected.

## 2026-10-15 (later)

### Connect Google Calendar
- New **Connect Google Calendar** button on the Account page. Each person
  approves it once; after that their leave goes straight into their own Google
  Calendar as an **Out of office** event — marked pending when they apply,
  confirmed when approved, removed if rejected or cancelled. Meetings booked over
  it are declined for them. Upcoming leave is added the moment they connect.
- People who connect no longer get the `.ics` invite in their emails (no
  duplicates); everyone else still does. The subscription link stays as well.
- Disconnecting revokes TimeOff's access at Google. Connecting and disconnecting
  are recorded in the audit trail.
- Google access is stored encrypted.

### Needs attention when deploying
- Someone needs to create a Google OAuth client once (DEPLOY.md → "Google
  Calendar") and add `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in Portainer.
  Until then the button stays hidden and nothing changes.
- Tested end-to-end against a local stand-in for Google, not yet against Google
  itself.

## 2026-10-15

### Talk about a request
- Every request has its own page (`/requests/<id>`) with a conversation between
  the employee, their manager and anyone else involved. Each post emails the
  others. Request lists show a chat button with an unread dot.
- Files can be attached in the conversation.

### Sick notes and half days
- Sick leave longer than 2 days needs a medical certificate (PDF or photo, up
  to 5 MB) when applying. It can also be added later in the conversation.
  Only people who can see the request can open it.
- A single day can be booked as a morning or afternoon (half a day).

### Calendar
- Submitting leave emails you an out-of-office event for your calendar. It
  confirms itself when approved and disappears if rejected or cancelled.
  Outlook shows it as "Out of office"; Google Calendar shows a busy block.
- The new Account page has a personal calendar link to subscribe to. Managers'
  calendars include their team's approved leave.

### Approvals
- Approvers get a reminder after 3 days; after 5 days the request goes to the
  manager's backup approver, or the admins if none is set.
- While a manager is on leave, their backup approver can approve for them.
  Managers choose a backup on the Account page; admins can set it per person.
- Employees can now cancel approved leave as well as pending requests.

### Admin
- CSV exports: monthly leave taken per person (for payroll), all requests, and
  balances including carry-over.
- Public holidays move out of the code into the database, with an Admin
  section to add declared days (see "Public holidays update themselves").
- **Audit trail** (Admin → Audit trail): every submission, approval,
  rejection, cancellation, escalation, profile/role change, balance edit,
  deletion, holiday change, password event and sign-in, with who, when,
  before/after values and IP. Filter and download as CSV. Entries can't be
  edited or deleted, and they stay after an employee is removed.

### Public holidays update themselves
- South African public holidays are now calculated from the Public Holidays Act
  (the fixed days, Good Friday and Family Day from Easter, and a Sunday holiday
  moving to Monday — or the next free day, as with 27 December in 2016 and
  2022). Last year, this year and the next two are always filled in; new years
  appear on their own. Admins only add specially declared days, like elections.
- Holidays an admin removes stay removed. Added-by-admin days are labelled.

### Public holiday reminder emails
- A week before each public holiday everyone gets a heads-up to plan work
  around it, their annual leave left, and — when a Tuesday or Thursday holiday
  makes a 4-day weekend possible — a one-click link to book the bridge day
  (`/apply?type=&start=&end=` now prefills the form).
- Sent once per holiday, during working hours. Anyone can turn these off on
  their Account page.

### Leave allowances per person
- **Company leave defaults** (Admin): set how many days a year everyone gets per
  leave type, and how many annual days are held for the closure. Used for new
  employees and each new leave year; balances already running aren't changed.
  These defaults now survive redeploys (they used to be reset from code on
  every boot).
- **Add employee** shows each leave type prefilled with the company default
  (parental vs maternity follows the gender picked) and can be changed for that
  person. Their own numbers carry into every future leave year.
- On an employee's allocations, **"Also use this for future leave years"** makes
  a change permanent for that person instead of just this leave year.

### Accounts
- "Forgot it?" on the sign-in page emails a one-time reset link (1 hour).
- Change your password on the Account page; other devices are signed out.

### Still to come
- Parental leave: updating for the BCEA shared-parental-leave changes once Jono
  has walked us through what the company is adopting.

### Needs attention when deploying
- On first boot the audit trail is started and existing requests' history is
  rebuilt from their records (submitted and decided). Cancellation times were
  never stored, so those aren't backfilled.
- Public holidays fill in automatically on first boot (last year through two
  years ahead). Election days and other declared holidays still need adding.
- The first holiday reminder goes out a week before 16 December.
- `RESEND_API_KEY` must be set for any of the new emails (threads, invites,
  reminders, password resets) to go out.
- Optional new settings: `REMINDER_AFTER_DAYS`, `ESCALATE_AFTER_DAYS`,
  `HOLIDAY_REMINDER_DAYS`, `REMINDERS`, `CRON_SECRET` (see `.env.docker.example`).
- Company leave defaults now live in the database. If someone changes a
  default in `db/schema.sql` later, it only applies to brand-new leave types —
  change existing ones on the Admin page.
- For local testing without Resend, set `EMAIL_OUTBOX_DIR` to a folder and every
  email is saved there as an HTML file instead.

## 2026-10-12

### Renamed to TimeOff
- New "timeoff" wordmark (lowercase Rubik ExtraBold with an orange "off" tag) in
  the app and login page, and a matching favicon. Artwork is in `public/brand`.
- "Leave Dashboard" became "TimeOff" in the page title, emails, sender name,
  README, `.env` examples and `docker-compose.yml`. The repo and package are
  still called `leave-dashboard`.

### New look
- The dark top bar was replaced by a left sidebar of pill-shaped nav items that
  collapses to icons. On phones it is a floating bottom tab bar with Apply as
  the raised button in the middle.
- The app sits in one rounded shell on a grey page, with borderless rounded
  cards, pill buttons and plain page titles instead of black banners.
- Leave balance cards are pastel tints of each leave colour. Leave that is
  still locked shows as a grey card.
- The dashboard is a single-screen bento on laptops and larger (1024px wide,
  640px tall): greeting and closure, one card per leave type, recent requests.
  Smaller screens stack and scroll.

### Later the same day
- Pages fill the full width of the shell (the 5xl cap is gone). The apply page
  gained a "What you have left" panel beside the form.
- On phones the raised + opens a menu: apply for a specific leave type, and for
  managers and admins, review requests, see who's off and add an employee.
  `/apply?type=<id>` preselects a leave type.
- Team now lives under Approvals: the two pages share sub-tabs and one nav item.
- Request lists on phones and the dashboard history are a compact list with a
  date chip instead of a table; the team list is cards on phones.

### Leave rules
- **Leave years run from each employee's start date** instead of the calendar
  year, for annual, sick and family-responsibility leave.
- **Booking ahead of accrual is allowed** (arrears), capped at the leave year's
  maximum. The 5 days held for the December closure are reserved from day one
  and can never be booked.
- **Carry-over with a six-month expiry.** Unused bookable annual leave carries
  into the next leave year and expires six months in. Admins can correct each
  person's carried-over days on the Admin page.
- **Expiry reminder emails** to the employee at 90, 30 and 7 days before
  carried-over leave expires.

### Clearer numbers
- Sick leave shows the full 30-day cycle total, with how much is unlocked
  during the first six months, instead of the capped figure.
- The apply form shows days in hand and days left after the request, the
  confirmation repeats it, and balance cards count pending requests.
- The year-end closure is explained in plain English on the dashboard: +5 days
  gifted by the company, −5 days taken from annual leave.

### Fixed
- Saving a new employee's sick leave on the Admin page no longer overwrites
  their allocation with the first-six-months cap.
- Balances are found by the leave cycle in progress rather than the calendar
  year, so sick leave no longer disappears for cycles that began in an earlier year.

### Needs attention when deploying
- Existing annual balances were stored against the calendar year. After this
  release each record belongs to the leave year that starts in that year, so
  some people's remaining days will change. Check them after deploying.
- Everyone starts with zero carried-over days; enter real figures on the Admin
  page if anyone is owed leave from a previous year.
- The reminder emails have not been sent for real yet — only tested up to the
  point of sending. Test once with `RESEND_API_KEY` set.
- `next.config.mjs` now enables the instrumentation hook, which the reminders
  depend on.
