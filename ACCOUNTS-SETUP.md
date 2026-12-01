# Student accounts: logins, attendance and weekly scores

Students can sign in to the app and see a **My account** page with their attendance,
weekly scores and how long they keep full access. You run everything from one Google Sheet.

## What students see

- **Signed in:** a "My account" page (tap the round letter at the top of Home, or Settings → My account)
  - attendance as a percentage and in hours ("216 of 232 hours"), week by week, plus the days they missed hours
  - weekly scores with an average
  - their access: *Full access*, *Full access until …* (after they finish) or *Free access*
  - a short note from you, if you add one
- **Not signed in:** the free version, once you turn on *Members-only features* (see below).

| Free | Students with an account |
| --- | --- |
| Dictionary, Sounds, Grammar hub, Collocations, Unit 1 | Everything: all units and course pages, Word practice, My mistakes, Speaking, Games, live quizzes, duels, the league, the daily mission, and their own attendance and scores |

Students keep full access until **one month after their end date**, then the app switches them to the free version.

## One-time setup (about 5 minutes)

1. Open (or create) the class Google Sheet.
2. **Extensions → Apps Script.** Delete what's there, paste in the contents of
   [`google-sheets/InspireAccounts.gs`](google-sheets/InspireAccounts.gs), and click **Save**.
3. Reload the spreadsheet. An **Inspire** menu appears (the first time, Google asks you to allow the script).
4. **Inspire → Set up tabs.** This adds the tabs below and leaves any tab you already have alone.
5. **Inspire → Connect to the app** and paste the sync key (you got it in the chat; it is never stored in this repository).
6. Optional: **Inspire → Turn on automatic sync (every hour).**

## Everyday use

- **New student:** add their Name, Email and Start date in *Students*, then **Inspire → Create logins for new students**.
  The Username and Password columns fill themselves in. Give the student those two.
- **Student finishes, graduates or moves level:** type their End date. They keep full access for one more month.
- **Forgotten password:** select their row, then **Inspire → New password for selected student(s)**.
- **Remove a student from the app:** delete their row and sync. Their account is deleted from the app.
- After changing attendance or scores, use **Inspire → Sync to the app now** (or let the hourly sync do it).
  The Students tab then shows each student's attendance %, hours, and access.

## The tabs

| Tab | What goes in it |
| --- | --- |
| **Students** | Name, Email, Username, Password, Start date, End date, Note (shown to the student). The last four columns are filled in by the sync. |
| **Attendance** | One row per student (same name as in Students), one column per class day with the date as the header. Empty cell = present. A code or a number = hours missed (see Codes and Settings). **A shaded cell = the school excused that day** (holiday or leave), so it isn't counted. |
| **Scores** | One row per student, one column per week. Row 2 can say "Out of" with the maximum for each week. |
| **Days off** | Days with no class for anyone (public holidays). A range is fine: Date + Until. |
| **Leave** | Leave for one student (Name, From, To), as well as, or instead of, shading cells. |
| **Codes** | What each attendance code means in hours missed, e.g. `A = all`, `L = 0.5`. |
| **Settings** | Hours per class day (4), class days (Mon–Fri), time zone, whether numbers in Attendance mean hours *present* or *absent*, and an optional link to a different spreadsheet that holds the attendance. |

## How attendance is worked out

For each student, from their **start date** to their **end date** (or today, if they're still studying):

- every class day counts for *Hours per class day* (4)
- class days in **Days off**, and days the school excused (shaded cells or the **Leave** tab), are left out
- hours missed come from the Attendance tab

**Attendance = (expected hours − hours missed) ÷ expected hours.**
Example: 2 weeks × 5 days × 4 hours = 40 hours; 1 hour missed → 39 ÷ 40 = 97.5%.

## Turning on the free/full split

In the app: **Settings → Editing mode → Student accounts → Members-only features.**
Leave it off until your students have their logins. While it's off, everyone has every feature, and
students can still sign in to see their attendance and scores.

## How it's built (for whoever maintains this)

- Supabase tables `acct_students`, `acct_sessions`, `acct_config`
  (migration: `supabase/migrations/20261201_student_accounts.sql`). Row-level security is on with
  **no policies**, so the app's public key can't read them.
- Edge function `account` (`supabase/functions/account/index.ts`, JWT check off like the other
  functions): `login`, `me`, `logout` for the app; `sync` and `prune` for the sheet, which need the sync key
  stored in `acct_config` (`id = 'sync-secret'`).
- Passwords are stored only as PBKDF2 hashes. Five wrong tries lock that account for 15 minutes. The phone keeps
  a random session token (valid 180 days), and a new password signs out the student's old devices.
- The free/full split is enforced in the app. The course pages themselves are still public
  data, so it keeps casual visitors out but won't stop someone technical. Each student's attendance, scores and
  password are protected on the server.
- To make a new sync key: `update acct_config set value = to_jsonb(encode(extensions.gen_random_bytes(24),'hex')) where id = 'sync-secret';`
  then reconnect the sheet.
