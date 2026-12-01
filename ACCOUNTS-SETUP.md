# Student accounts: the class register, attendance, scores and birthdays

Everything is run from one Google Sheet, the **class register**
("Inspire Upper-Intermediate 1E — Class register" in the teacher's Drive).
Students sign in to the app with their **email** and a password from the register. Once signed in, they see
a **My account** page with their attendance, weekly scores and how long they keep full access.
On their birthday they get a "Happy birthday" card on Home.

## The register

| Tab | What it's for |
| --- | --- |
| **Attendance** | Students down the side (filled in from Students automatically), one column per class day: the month on top, then the weekday (Mon–Fri), then the date. In each cell type the **hours absent**: `0` = there all day, `1` = missed one hour, `0.5` = half an hour, up to `4`. Type `L` for leave the school approved (you can also shade those cells). Colours: **yellow** = a past class day still to fill in, grey = before a student started or after they finished, blue = leave, orange/red = hours missed, purple column = today. |
| **Students** | Name, Email, Password, Start date, End date, Birthday, Note for student, Student number (from Stars, to match the test scores). *Status*, *App access* and *Last sync* fill themselves in. |
| **Dashboard** | Live, no script needed: class days, hours expected, hours absent and attendance % for each student, with a coloured bar, next birthday, and a class summary (class attendance, students below 80%, hours missed this week, birthdays in the next 30 days). |
| **Days off** | Days with no class for anyone (public holidays, school closures). NSW public holidays to March 2027 are already in. |
| **Settings** | Hours per class day (4), class days (Mon–Fri), time zone, and the **link to the test score workbook**. |

### Everyday use

- **New student:** add a row in *Students* with their name, email and start date (the birthday is optional). They appear in
  Attendance by themselves. Then **Inspire → Create logins for new students** makes their password. Give them the password.
  They sign in with their email.
- **Student finishes, graduates or changes class:** type their **End date**. From the next day they show as *Finished*
  (crossed out), and at the next sync they move to the bottom of Students, Attendance and Dashboard, with their hours.
  They keep full access in the app for one more month. **Inspire → Move finished students to the bottom** does it straight away.
- **Forgotten password:** select their row in Students, then **Inspire → New password for selected student(s)**.
- **Running out of columns:** **Inspire → Add another month to Attendance**.
- Add new students in the first empty row of Students. Don't sort or delete rows by hand: use the Inspire menu, which
  moves a student's Students and Attendance rows together so hours never end up next to the wrong name.
- Cells shaded orange in Students were worked out from the test scores (start dates, graduation dates, leave, birthdays).
  Hover over them to see why, and correct anything that's wrong.

### Weekly scores

Scores come from the college's test score workbook ("UPPER INTERMEDIATE 1 EVENING New Test Score Spreadsheet 2026.xlsx").
Download it from SharePoint and upload it to Google Drive. **Settings → Scores spreadsheet link** points to it. When you upload a
newer copy **with the same file name**, the register finds it by itself, so the link never needs changing.

- Every "Test Scores <Month>" tab is read: each week's **Writing** % (W, out of 20) and **Exam** % (T, usually out of 50),
  labelled with the unit number and the Friday date. A week marked `A` (absent) is left out.
- A test score entered before the writing is marked shows as *Being marked* in the app until it's filled in.
- Students are matched by **Student number** (the Students tab, last column). If that's empty, the script tries the full name,
  then the first name if only one student has it. The sync message lists anyone it couldn't match.
- The "Monthly Report" tabs and the strengths / areas-to-improve comments are **not** sent to the app.
- Excel files are read through a temporary Google copy that's deleted straight away. The hourly sync only re-reads the
  file when it has changed. *Sync to the app now* always re-reads it.

### Automatic updates

**Inspire → Turn on automatic sync (every hour)**. Every hour the register sends new attendance, new scores
(Friday exams, and writing marks that come a few days later), new students and end dates to the app by itself.
**Inspire → Sync to the app now** does it straight away.

## One-time setup (about 5 minutes)

1. Open the register. **Extensions → Apps Script.** Delete what's there, paste in
   [`google-sheets/InspireAccounts.gs`](google-sheets/InspireAccounts.gs), and click **Save**.
2. Reload the spreadsheet. An **Inspire** menu appears. The first time, Google asks you to allow the script.
3. **Inspire → Connect to the app** and paste the sync key (you got it in the chat; it is never stored in this repository).
4. Fill in emails and start dates, then **Inspire → Create logins for new students**.
5. **Inspire → Turn on automatic sync (every hour).**

## Free and full access in the app

| Free | Students with an account |
| --- | --- |
| Dictionary, Sounds, Grammar hub, Collocations, Unit 1 | Everything: all units and course pages, Word practice, My mistakes, Speaking, Games, live quizzes, duels, the league, the daily mission, and their own attendance and scores |

Students keep full access until **one month after their end date**. The split only applies once you turn on
**Settings → Editing mode → Student accounts → Members-only features** in the app. Until then everyone has every feature,
and students can still sign in to see their attendance and scores.

## How attendance is worked out

For each student, from their **start date** to their **end date** (or today, if they're still studying):

- every class day counts for *Hours per class day* (4)
- *Days off* and the student's `L` (or shaded) days are left out
- hours absent come from the Attendance tab

**Attendance = (expected hours − hours absent) ÷ expected hours.**
Example: 2 weeks × 5 days × 4 hours = 40 hours; 1 hour absent → 39 ÷ 40 = 97.5%.
The Dashboard and the app use the same rule. The Dashboard can't see shaded cells, though, so use `L` for leave if you
want the two to match exactly.

## How it's built (for whoever maintains this)

- Supabase tables `acct_students`, `acct_sessions`, `acct_config`
  (migration: `supabase/migrations/20261201_student_accounts.sql`). Row-level security is on with
  **no policies**, so the app's public key can't read them.
- Edge function `account` (`supabase/functions/account/index.ts`, JWT check off like the other
  functions): `login`, `me`, `logout` for the app; `sync` and `prune` for the register, which need the sync key
  stored in `acct_config` (`id = 'sync-secret'`).
- Students sign in with their email. Internally each one also has a short username, made from their email
  by the script (`name-1a2b`).
- Passwords are stored only as PBKDF2 hashes. Five wrong tries lock that account for 15 minutes. The phone keeps
  a random session token (valid 180 days), and a new password signs out the student's old devices.
- The free/full split is enforced in the app. The course pages themselves are still public data, so it keeps casual
  visitors out but won't stop someone technical. Each student's attendance, scores and password are protected on the server.
- To make a new sync key: `update acct_config set value = to_jsonb(encode(extensions.gen_random_bytes(24),'hex')) where id = 'sync-secret';`
  then reconnect the register.
