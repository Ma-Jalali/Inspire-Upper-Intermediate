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
| **Scores** | Exam and Writing scores (out of 100) for each Friday. See *Weekly scores* below. |
| **Students** | Name, Email, Password, Start date, End date, Birthday, Note for student, Student number (from Stars, to match the test scores), Preferred name (a nickname such as *Janey*; the app greets the student by it, or by their first name if it's empty). *Status*, *App access* and *Last sync* fill themselves in. |
| **Dashboard** | Live, no script needed: class days, hours expected, hours absent and attendance % for each student, with a coloured bar, next birthday, and a class summary (class attendance, students below 80%, hours missed this week, birthdays in the next 30 days). |
| **Days off** | Days with no class for anyone (public holidays, college closures): the date, and the reason. NSW public holidays to January 2028 and the 2026 Christmas closure (24 Dec – 3 Jan) are already in. The reason is what students see in the app ("Good Friday"), holiday columns in Attendance turn teal, and these days never count towards attendance. |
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

Scores live in the register's own **Scores** tab: the same students as Attendance, in the same order, and two columns
for each Friday, **Exam** and **Writing**, out of 100. September to November are already filled in from the college's
test score file. Each week, copy the new marks across from SharePoint:

- type the score out of 100 (for example `86`), or `A` if the student was absent. The app then tells them kindly that
  they were away that Friday and that it doesn't count in their average
- leave Writing empty until it's marked: the app shows *Being marked* until you fill it in
- the unit number goes in the row under the Friday date. When a student studies a unit for the second time (they
  started mid-book and went round again), the app shows their scores in rounds and compares the two exams for that unit
- **Whole-school test:** type `School test` in that Friday's unit row instead of a unit number and leave the marks empty.
  The column turns purple, and students see "Whole-school test, no Friday test this week" instead of a missing score
- colours: green 80 and above, amber 65–79, red below 65, grey = absent, **yellow = still to fill in**

The register sends the scores to the app at the next sync, every hour once automatic sync is on.
(The script can still read the college's Excel file through **Settings**, but the Scores tab comes first.)

### Ideas from students

Students can write an idea for the app in **My account → Me → Ideas for the app**. Each sync copies new ideas
into the register's **Ideas** tab (made the first time one arrives): when it was sent, who sent it, and the idea.
Only new ideas are added, so you can write in the **Your notes** column freely.

### Homework

Students do their homework inside the app, in **Profile → Today**. Nothing needs to be typed for it. Each homework day
(Monday to Thursday, not on days off) is **15 minutes in three parts** of about five minutes. Each part is opened and sent on its own:

| | Part 1: the topic | Part 2 | Part 3: read |
| --- | --- | --- | --- |
| **Mon** | Vocabulary | Fix my mistakes | The unit's other reading, first half |
| **Tue** | Reading, first half | Fix my mistakes | The same reading, second half |
| **Wed** | Grammar point 1 | Fix my mistakes | Monday's reading, second half |
| **Thu** | Grammar point 2 | Fix my mistakes | A short new text |

- **Fix my mistakes** uses the student's own homework mistakes first, then units where their last exam was under 65, then the unit before.
- The questions come from the unit's own pages in the app (Vocabulary, Extra Reading, Grammar), for the unit the class is on that week.
  The app works the unit out from the last Friday test (one unit a week; weeks without at least three classes don't count).
- It opens at **5 pm** on the day. It is on time until the next class starts at 5 pm, and it **counts in full until Sunday 11:59 pm**.
  After Sunday it can still be opened as practice, but nothing is saved.
- Each student gets their own mix of questions, shuffled, and new questions when they repeat a unit (and the other reading).
- Every question must be answered before it can be sent. The answers are shown only after sending, and **only the first try counts**.
  After that they can practise again as often as they like; it doesn't change the score.
- While a part is waiting, the same quizzes in the unit pages ask the student to do the homework first. *Fix my mistakes* never locks anything.
- The answers are kept and marked on the server, so a score can't be changed on the phone.
- **The start day** for homework in parts is the `hw-parts` row in the private `acct_config` table, for example `{"from":"2027-01-11"}`.
  Days before it keep the old single homework. Without that row only the demo login has parts.
- **Thursday's short texts** are ten hidden pages, one in each unit's Extra Reading, called "Short text: …". Read a text, correct it
  if you like, then **show the page: that approves it**. Until then, students get a second set of review questions that day.

Each sync rebuilds the register's **Homework** tab: one row per student, the last six weeks of homework days across the top (newest first).
`90% · 2/3` means 90% on the first try at the main part, with two of the three parts sent. `–` means no score yet, `so far` means half of
the reading is still to do, `late` means something was sent after the next class started (it still counts), and `⚡` means finished very
fast. An empty cell means nothing is sent yet. Homework from before the change shows only its score.
To see the parts, the script from January 2027 must be pasted in once (step 1 of the setup below). The old script keeps working and shows the score only.
Hover over a score to see when it was sent and how long it took.

### Messages to students

Write messages in the register's **Messages** tab (made on the first sync):

| To | Message | Days |
|---|---|---|
| All | Bring your book on Monday please. We start Unit 5. | 3 |
| Jungsoo | Great improvement this week! | 7 |

Pick **All** or a student's name in column A, write the message in column B, choose in column C how many days it stays
in the app (1, 2, 3, 5, 7, 14 or 30; empty = 14), then **Inspire → Sync to the app now**.
- When a student opens the app and has a message they haven't read, it **opens by itself** as a postcard coming out of an
  envelope, with a **Got it** button (several unread messages show one after another). Tapping **Got it** marks it as
  read in your register. **Later** closes it, and it opens again the next time they open the app.
- Students also see the newest unread message at the top of the app's **Home** page, from **Mark**, with a "Got it" button.
  Messages also show in **My account → Me** as postcards: students see only the **newest 3**, and each one disappears
  by itself when its days are up. Students don't see how many days are left; that is only for you.
  If they turned notifications on, a new message also arrives on their phone.
- What is in the tab is what students see: edit a message and sync to change it; delete the row and sync to remove it early.
- **Sent** and **Seen** are filled in by each sync: when it was sent and until when it is in the app, then
  "Seen by 9 of 12" or when one student read it. The hidden column F is the message's id; leave it.
- A Messages tab made before the Days column gets the column by itself on the next sync, with 14 days for the old messages.

### This week in class (optional tab)

The app's Home page shows **This week in class** by itself: the unit, its vocabulary topics, the reading, the two grammar
points and the Friday test, taken from the unit pages (one unit a week, counting on from the last Friday test).
The register's **This week** tab (made on the first sync) is only for changes: type a **Unit** (1 to 10) when the class is on a
different unit that week, and a **Note for students** if you want to tell the class something. The same unit is used for homework.

### What students can do in My account

- **My goal**: they choose one goal (Friday exam average, attendance, or homework) and see how close they are.
- **My course journey**: week of the course, start and last day, units studied, Friday tests and homework done.
- **Achievements**: small badges for homework, attendance and exams, with the next one to aim for.
- **I'll be away**: they tell you which days they'll miss. Each sync adds new notes to the register's **Away** tab.
  It doesn't change attendance: mark approved leave in the Attendance tab as usual.
- **Just for you**: practice made from their own homework mistakes (only practice; nothing is recorded).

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

## The teacher's own sign-in

Only one account can edit or delete the course. In the app: **Settings → Teacher sign in** (at the bottom), then **Editing mode**
appears at the top of Settings, and students' messages appear on Home. The device stays signed in until you sign out. There is no PIN any more.

- **First time, or a forgotten password:** a private link (`…/#teacher=…`) lets you choose the password yourself. It works once,
  for 3 days, and using it signs out every other device.
- **To make a link** (whoever maintains this): make a random token of 43 letters and numbers, store only its SHA-256, and send the link to the teacher's own email:
  `insert into acct_config values ('teacher-setup', jsonb_build_object('hash', '<sha-256 of the token, hex>', 'until', now() + interval '3 days')) on conflict (id) do update set value = excluded.value;`
  The teacher's email is in `acct_config` (`id = 'teacher'`). Never put the email, a token or a password in this repository.
- **What the database enforces:** `is_teacher()` (table `teachers`) is needed for every change to the course, its backups, pictures and videos.
  Without it a phone can write only the rows named in `student_key()`: progress, exit tickets, duels, live-quiz answers, reminders and the class blog.
  Those have no login behind them, so someone technical could still change a blog post or a progress row, but never the course.
- Edge function `teacher` (JWT check off, it checks the sign-in itself): the private link, and the teacher's side of Messages.
- Migrations: `20261231_teacher_account.sql` first, then the app, then `20270101_teacher_only_writes.sql` once the teacher has signed in.

## Free and full access in the app

| Free | Students with an account |
| --- | --- |
| Dictionary, Sounds, Grammar hub, Collocations, Unit 1 | Everything: all units and course pages, Word practice, My mistakes, Speaking, Games, live quizzes, duels, the league, the daily mission, and their own attendance and scores |

Students keep full access until **one month after their end date**. The split only applies once you turn on
**Settings → Editing mode → Student accounts → Members-only features** in the app (signed in as the teacher). Until then everyone has every feature,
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

- Supabase tables `acct_students`, `acct_sessions`, `acct_config`, and from January 2027 `acct_hw_parts` and `acct_push` (`20261230_homework_parts.sql`)
  (migration: `supabase/migrations/20261201_student_accounts.sql`). Row-level security is on with
  **no policies**, so the app's public key can't read them.
- Edge function `account` (`supabase/functions/account/index.ts`, JWT check off like the other
  functions): `login`, `me`, `logout` for the app; `sync` and `prune` for the register, which need the sync key
  stored in `acct_config` (`id = 'sync-secret'`). `avatar` saves the student's own picture (column `avatar`):
  a built-in avatar, their initial in a colour, or a small square photo (about 30 KB, cropped on the phone).
  The register's sync never touches it.
- Students sign in with their email. Internally each one also has a short username, made from their email
  by the script (`name-1a2b`).
- Passwords are stored only as PBKDF2 hashes. Five wrong tries lock that account for 15 minutes. The phone keeps
  a random session token (valid 180 days), and a new password signs out the student's old devices.
- The free/full split is enforced in the app. The course pages themselves are still public data, so it keeps casual
  visitors out but won't stop someone technical. Each student's attendance, scores and password are protected on the server.
- Teacher test logins (to see the app as a student does) are added by hand in `acct_students` with a username
  starting `demo:` (the register can't make one with a colon). The register's sync never removes them. There is one
  now: **demo@inspire.test**, made-up attendance and scores from 1 Sep 2026. Remove it with
  `delete from acct_students where username like 'demo:%';`.
- To make a new sync key: `update acct_config set value = to_jsonb(encode(extensions.gen_random_bytes(24),'hex')) where id = 'sync-secret';`
  then reconnect the register.
