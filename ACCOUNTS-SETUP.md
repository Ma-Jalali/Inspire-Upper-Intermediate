# Student accounts: the class register, attendance, scores and birthdays

Everything is run from one Google Sheet, the **class register**
("Inspire Upper-Intermediate 1E — Class register" in the teacher's Drive).
Students sign in to the app with their **email** and a password from the register. Once signed in, they see
a **My account** page with their attendance, weekly scores and how long they keep full access.
On their birthday they get a "Happy birthday" card on Home.

## The register

| Tab | What it's for |
| --- | --- |
| **Attendance** | Students down the side (filled in from Students automatically), one column per weekday, grouped by month. In each cell type the **hours absent**: `0` = there all day, `1` = missed one hour, `0.5` = half an hour, up to `4`. Type `L` for leave the school approved (a 1–3 week holiday, say); you can also shade those cells. Both are left out of the student's attendance. Days before a student started or after they finished turn grey. |
| **Students** | Name, Email, Password, Start date, End date, Birthday, Note for student. *Status*, *App access* and *Last sync* fill themselves in. |
| **Dashboard** | Live, no script needed: class days, hours expected, hours absent and attendance % for each student, with a coloured bar, next birthday, and a class summary (class attendance, students below 80%, hours missed this week, birthdays in the next 30 days). |
| **Days off** | Days with no class for anyone (public holidays, school closures). NSW public holidays to March 2027 are already in. |
| **Settings** | Hours per class day (4), class days (Mon–Fri), time zone, and the **link to the scores sheet**. |

### Everyday use

- **New student:** add a row in *Students* with their name, email and start date (the birthday is optional). They appear in
  Attendance by themselves. Then **Inspire → Create logins for new students** makes their password. Give them the password.
  They sign in with their email.
- **Student finishes, graduates or changes class:** type their **End date**. From the next day they show as *Finished*:
  greyed out, and hidden from Attendance and Dashboard at the next sync. They keep full access in the app for one more month.
- **Forgotten password:** select their row in Students, then **Inspire → New password for selected student(s)**.
- **Running out of columns:** **Inspire → Add another month to Attendance**.
- Always add new students **at the bottom** of Students. Don't sort or delete rows. The Attendance rows follow the
  Students rows in order, so moving them would put hours next to the wrong name.

### Weekly scores

Put the link to the scores spreadsheet in **Settings → Scores spreadsheet link**. Each week has two scores out of 100:
**Writing** and the written **Exam** (listening, reading, and so on). The script understands either headers like
`Week 3 Writing` / `Week 3 Exam`, or a week (or date) on one row with `Writing` / `Exam` under it. A writing score that
isn't marked yet shows as *Marking* in the app until it is. Without a link, the app keeps whatever scores it already has.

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
