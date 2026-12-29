# Student profile update: design

**Status:** step 1 approved by the teacher on 29 December 2026. Steps 2 and 3 still need their own designs.
**Marks:** *(agreed)* = the teacher asked for it or said yes to it. *(my call)* = proposed here, please check.


> **Changed after the first pictures (29 Dec 2026, teacher).** These lines win over the text below:
> the bottom bar stays as it is, with no Profile button; the profile opens from the student's picture and the Homework row on Home.
> The tabs are **Today, Progress, Reports, Library, Me**, and Reports stays exactly as it is.
> Notes from the teacher keep the postcard and envelope design. Public holidays show in "This week" with their name, and
> after a Monday without homework, Wednesday starts that week's story. The Library shows no numbers and no boxes of icons.

## Why

Students open their profile far more than the units, but the profile mostly reports results. It rarely gives them
something to do. Most of them work full time, finish class at 9 pm and start work early, so few finish their homework.
Those who do it score well, so the problem is time and habit, not difficulty.

**Aim:** a student with a phone and a few minutes always knows what to do next, and improves from it, without daily
work for the teacher.

### Goals
- The profile becomes the centre of the app: rich inside, short on the first screen. *(agreed)*
- 15 minutes of homework a night, Monday to Thursday, that fits around a job. *(agreed: 15 minutes; per night is my reading)*
- About 90% automatic. The teacher adds something for one student when they want to. *(agreed)*
- Units that are fuller and easier to move around. *(agreed)*
- Everything designed for phones first. *(agreed)*

### Not part of this
- A new app, new logins, or moving away from the class register.
- Marking writing or speaking by computer.
- Changing how attendance and Friday scores are counted.

### What would make it a failure
- The first screen becomes a long page of cards.
- The teacher has to set or mark something for the app to work.
- A student feels labelled as weak.
- Existing scores, homework or sign-ins are lost.

## Approaches

| | What it means | Trade-off |
| --- | --- | --- |
| **In steps, inside the current app (chosen)** | Profile and homework, then extra help, then units | Students keep everything and each step can be corrected. The full picture arrives over several releases. |
| Everything at once | One big release | Feels like a launch, but takes longer to reach students and problems are harder to find. |
| A separate profile app | Build the profile fresh | Cleanest start, but students would have two apps and the units, words and audio would have to be copied. Ruled out. |

The teacher saw the first two and asked for the design in steps.

| Step | Contents | This document |
| --- | --- | --- |
| **1. Profile and homework** | Today, Progress, Library, Me; 15-minute homework; reminders | Full design |
| **2. Extra help** | Automatic support; work for one student | Main rules only |
| **3. Units** | Navigation, Listening, filling the gaps | Main rules only |

Steps 2 and 3 each get a short design of their own, approved before they are built.

---

# Step 1: Profile and homework

## 1.1 Getting to the profile

Today the profile opens only from a small button at the top of Home. It gets its own place in the bottom bar:
**Home · Profile · Dictionary · Cards · Settings**. *(my call)* A dot shows when there is homework to do or something
new from the teacher. A visitor who isn't signed in sees the sign-in page there, as now. The button on Home stays.

## 1.2 The four tabs *(agreed)*

The card with the student's picture, name and three numbers stays, but becomes smaller so Today's first task is
visible without scrolling on a small phone (375 × 667). Its numbers still open the page they come from.

| New tab | What it holds | Comes from |
| --- | --- | --- |
| **Today** | What to do now | new |
| **Progress** | Attendance, Scores, Reports: three buttons at the top, one shown at a time | the three tabs with those names, unchanged inside |
| **Library** | Everything to study, by skill | new page, existing material |
| **Me** | Notes, my weeks, my goal, achievements, ideas, my details | Me, unchanged inside |

- The profile always opens on **Today**. Moving between tabs within a visit works as now, including swiping.
- "I'll be away" stays with Attendance.
- Links elsewhere in the app that open an old tab go to its new place.

### Today

```
┌──────────────────────────────┐
│ (pic) Hi, Janey      92% 78 9│
├──────────────────────────────┤
│ TONIGHT'S HOMEWORK · 15 min  │
│ 1 Unit 8 vocabulary   ✓ 90%  │
│ 2 Fix my mistakes    [Start] │
│ 3 Reading             5 min  │
│ Best before class tomorrow   │
├──────────────────────────────┤
│ FROM MARK   Bring your book… │
├──────────────────────────────┤
│ THIS WEEK    M● T◐ W○ T○ F–  │
│ Monday: 1 part left     [Do] │
├──────────────────────────────┤
│ Today | Progress | Library | Me
└──────────────────────────────┘
```

(The tabs are drawn at the bottom only to save space. They stay under the student card, as now.)

Never more than three cards, in this order. A card with nothing to say isn't shown.

1. **One main card**, the first of these that applies:
   1. today's homework, if it is open and unfinished
   2. unfinished parts from earlier this week, newest day first
   3. today's homework isn't open yet: "Opens at 5 pm", with a 5-minute warm-up from *Fix my mistakes*
   4. all done, or no homework today: "You're done for today", with one optional extra: word cards that are due,
      otherwise *Fix my mistakes*, otherwise a page from this week's unit
2. **From Mark:** unread notes and unread chat messages, newest first, two at most. In step 2, work set for one
   student appears here too.
3. **This week:** Monday to Friday. Each day shows none, some or all parts done; Friday shows the test. Tapping a day
   opens that day's homework. **All my homework** opens a page with what the Homework tab has today: this week,
   *Just for you*, homework done this month, and how homework works. *(my call)*

A new monthly report shows as a dot on Progress, not as a card. *(my call)*

### Library

Six large buttons, each opening a list sorted by unit with this week's unit first. *(my call on the grouping)*

| Skill | What's in it at the start |
| --- | --- |
| Listening | the podcasts, then the units' listening parts after step 3 |
| Reading | Extra Reading from all units |
| Grammar | grammar pages, the grammar check |
| Words | vocabulary pages, word cards, extra collocations |
| Speaking | speaking practice, Sounds |
| Songs and games | units that have a song, the games |

Each item shows whether the student has finished it, as the unit pages do. Empty items don't appear. The Library only
links to existing pages, so nothing has to be updated twice. Free and full access rules stay the same.

### Home

Home keeps its look. Its homework row shows "1 of 3 parts done" and opens the next part. The separate *Today's
mission* row is hidden for signed-in students, because homework now does that job; visitors still see it. *(my call)*
Streaks and points count homework parts as well as the other activities.

## 1.3 Homework: 15 minutes in three parts *(agreed)*

| | Part 1: tonight's topic | Part 2: fix my mistakes | Part 3: read or listen |
| --- | --- | --- | --- |
| **Mon** | Vocabulary | Review | The unit's other reading, first half of its questions |
| **Tue** | Reading: the text and first half of its questions | Review | The same text, second half of its questions |
| **Wed** | Grammar 1 | Review | Monday's text, second half of its questions |
| **Thu** | Grammar 2 | Review | A short new text |

- Every unit already has two readings of about 450 to 600 words with 8 or 9 questions. "The unit's other reading" is
  the one Tuesday doesn't use. A student repeating a unit gets the two the other way round, as now.
- **Size:** part 1 is about 10 points (on Tuesday, 4 or 5 questions and the text), part 2 is about 8 points, part 3
  has 4 or 5 questions. Each should take
  about 5 minutes. After two weeks we check the real times and adjust the sizes. *(my call)*
- **Any order.** Each part is opened, answered and sent on its own. Answers in a part that isn't sent yet are kept on
  that phone, so closing the app loses nothing.
- As now, every question in a part must be answered before it is sent, the right answers appear straight after, only
  the first try counts, and marking happens on the server.
- The questions in each part stay the same every time that student opens it.

### Part 2: how review questions are chosen
In this order, until there are about 8 points:
1. The student's own homework mistakes from the last 10 weeks, oldest first, not asked in the last 3 days.
2. Questions from units where their latest Friday exam was under 65.
3. Vocabulary and grammar from the unit before this week's, new questions first.

A mistake answered correctly in part 2 leaves the list. If it is wrong again, it stays. The existing *Just for you*
practice uses the same list, but leaves out questions that are waiting in a part 2 not sent yet, because it shows the
answers. A new student with no history gets questions from number 3.

Reading questions are never used in part 2, because they make no sense without their text. *(my call)*

### Part 3 on Thursday: new texts
Ten short texts are needed, one per unit: 150 to 220 words, on the unit's topic, with 5 questions. I write them and the
teacher reads them before students see them. *(my call)* Each one is a normal page in its unit, hidden from students at
first. The teacher can read and correct it in the app, and **showing the page approves it**. From then on it is used in
homework and appears in the Library. If a unit has no approved text yet, Thursday's part 3 is
a second review set. Listening exercises take this place, unit by unit, once the teacher adds them in step 3.

### When it opens and closes
- Opens at 5 pm on the class day, as now.
- **On time:** sent before the next class starts at 5 pm. The app asks for this in friendly words.
- **Counts in full until Sunday 11:59 pm** of the same week, class time (Sydney), on time or not. *(my suggestion; the
  teacher asked for the design with it)* This replaces today's "late for a week" rule.
- After Sunday it can still be opened as practice. Practice isn't saved: no score, no change in the register, badges or
  review list. The day keeps showing the parts sent by Sunday, never a red "failed". *(my call)*
- No homework on Fridays, days off or approved leave, as now.
- In the unit pages, a quiz that is in part 1 or a reading part stays locked until that part is sent or Sunday passes.
  Review questions never lock anything.

### Scores and what the teacher sees
- **The homework score is part 1's first try**, so new scores can be compared with old ones. On Tuesday the reading's
  questions are in parts 1 and 3, so the score covers both. Until both are sent it shows the first half's score with
  "so far". *(my call)*
- The other parts count as done or not done. Their results are kept, but aren't in the score.
- A day is **done** when all three parts are sent, and **on time** when all three were sent on time.
- "Homework done this month" and the homework goal count **parts**, so two of three still counts for something.
- Homework badges count **days**: 20 homework means 20 days done, and *Perfect homework* means a day done with a score of
  100%. This keeps them as hard as they are now. Badges already earned are kept. *(my call)*
- The register's Homework tab keeps its percentage and gains the parts, for example `90% · 2/3`. Sent after the next
  class still shows `late`, for information only. A day with only part 2 or 3 sent shows `– · 1/3`.
- The new column text needs the updated register script pasted in once. Until then the tab keeps working as today
  and shows part 1.

### Changing over
- The new homework starts on a Monday the teacher agrees to. Days before it keep the old single homework and the old
  deadline.
- Every earlier homework result stays and counts as a complete day, with all three parts done.
- The demo login can use the new homework before students do, so the teacher can try it first.

## 1.4 Reminders

- After a student sends their first part, the app asks once: "Want a reminder when homework is waiting?" with
  **Yes** and **Not now**. "Not now" is remembered for two weeks. It asks three times at most. *(my call)*
- On an iPhone, reminders work only after the app is added to the Home Screen, so there the app shows how to do that
  first.
- With reminders on, a student gets **one message a day at most**, at a time they choose. The suggested time is
  12:30 pm, a lunch break, because evenings are class time. *(my call)*
- Homework reminders go out only when a part is waiting, and say which day and how many minutes. On Sunday at the same
  time there is one last reminder if anything is open. They take the place of the study-streak reminder for signed-in students.
- No homework reminders on days off, on approved leave, or after a student's course ends.
- Messages from the teacher are separate and work as now.
- A signed-in student who already has reminders on gets homework reminders at the time they chose before.
- Which student a phone belongs to is kept in the private tables, not in the app's public storage, where reminder
  records are kept now. Old reminder records are moved and then removed. *(my call)*

## 1.5 Look and feel

- Same fonts, colours and calm style as the current profile, in light and dark. The move is towards fewer, larger
  things: one filled button per screen, everything else quieter.
- Tap areas at least 44 px. Nothing scrolls sideways at 360 px wide. Text sizes set in Settings are respected.
- Movement stays short and is off for people who turn motion off on their phone.
- When the internet is slow or off, Today shows the last saved version at once. Sending needs internet: if it fails,
  the answers stay and the student can try again.
- **Before the full build, the teacher sees pictures of Today, Library and a homework part on a phone** and can change
  the look. *(my call)*

## 1.6 How we'll know it works

Compare the four weeks after launch with the weeks before, using class totals:
- how many students send at least one part a week (the main number)
- how many parts are sent out of those set
- how long each part really takes, compared with 5 minutes
- how many students turned reminders on

## 1.7 Checks before release
- Which card Today shows, for each case in the list above.
- Opening, on time, Sunday night, days off, leave, course start and end, and clock changes in Sydney.
- First try only, for each part. Two phones sending the same part.
- Mistakes leaving and staying on the review list.
- Old homework, old badges and the old register script still working.
- The main screens at 360, 375 and 430 px, and on a tablet, light and dark.

---

# Step 2: Extra help (main rules)

**Who gets it, worked out automatically.** *(my call on the numbers)* Any one of:
- attendance under 80%
- latest Friday exam under 65, or 15 or more below the average of the three before it
- fewer than half of the homework parts sent in the last two weeks

**What the student gets: easier, never more.** Part 2 becomes shorter, with choosing and matching instead of typing.
Today suggests one small step. The student never sees a label such as "at risk", and it ends by itself when the reason
is gone.

**What the teacher gets:** a short list of who needs help and why, and a way to set work for one student: a page, a
quiz or a listening, with a short note and an optional date. It appears under *From Mark* and shows the teacher when it is done.

**Needed from the teacher before this step:** where the teacher's dashboard is. It isn't in this project. If it can't
be changed, both parts can go in the class register instead.

# Step 3: Units (main rules)

- **Opening a unit** shows one **Continue** button to the next unfinished part, then the parts with their progress.
  Inside a part, a slim bar moves to the previous or next part without going back.
- **Home** shows this week's unit first and large. The other nine are smaller, below it.
- **Every unit has the same parts in the same order:** Vocabulary, Grammar, Reading, Listening, Songs, Writing.
  A part with nothing in it is hidden from students and shown to the teacher as "empty".
- **Listening** starts with the podcasts already in the app, matched to each unit's topic. The teacher can add a recording
  and questions as they do on other pages. Those questions can then be used in Thursday's part 3.
- **Gaps today:** songs are only in Units 3, 9 and 10; Writing is only in Unit 8; Unit 3 Vocabulary has only 7 questions,
  so it needs more before the class reaches Unit 3 again.
- **Permission:** course pages can be read by anyone with the link. Recordings or exercises from published books, and
  full song lyrics, need permission first. Links to official videos and podcasts are fine.

---

# For whoever builds it

**Today's structure.** The app is one file, `index.html`. The server part is `supabase/functions/account/index.ts`
with private `acct_` tables; reminders are in `supabase/functions/push`. The register script is
`google-sheets/InspireAccounts.gs`. Setup is described in `ACCOUNTS-SETUP.md`, which must be updated with step 1.

**Must hold**
- The homework calls never send the answers before a part is sent. (Unit quizzes load with their answers, as now, so
  someone technical could still find them. Changing that isn't part of this update.)
- Private tables stay closed to the app's public key. Nothing new about a named student goes in public storage. The
  class league already keeps the names students typed there; that isn't changed in step 1.
- Database changes only add things, and an app version still open on a phone during the release keeps working.
- The register and existing sign-ins keep working with no action from the teacher.

**Left to the builder:** how parts are stored, function names, the split of the code, animations, and exact wording in
simple English (about B1).

**Worth knowing:** the `chat` function used by Messages is live but its code isn't in this repository. Step 1 only reads
the unread count the app already has, so it doesn't need to change.
