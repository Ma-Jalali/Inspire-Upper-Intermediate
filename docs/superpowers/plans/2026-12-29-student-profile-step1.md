# Student Profile and 15-Minute Homework (Step 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the profile into the centre of the app (Today, Progress, Library, Me), with 15 minutes of homework a night in three separate parts and reminders that follow it.

**Architecture:** Homework rules move into a pure module, `homework.ts`, that Node can test and the `account` function uses. Parts live in a new table, so old homework rows are never changed. The app stays one file, `index.html`; its new screens are tested in Chromium with every network call faked. Reminders for signed-in students move to a private table.

**Tech Stack:** Plain JavaScript in `index.html`; Supabase edge functions (Deno, TypeScript); Postgres; Google Apps Script; tests with Node 22 `node --test` (runs erasable TypeScript directly) and the pre-installed Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-student-profile-update-design.md`

## Global Constraints

- Phone first: no sideways scrolling at 360 px; tap areas at least 44 px; Today's first task visible without scrolling at 375 × 667.
- The homework calls never send answers before a part is sent or Sunday has passed.
- New tables have row-level security on, no policies, and all rights revoked from `anon` and `authenticated`.
- Database changes only add. An old copy of the app still open on a phone keeps working, and so does the old register script.
- Student text is simple English (about B1). No "failed", "at risk" or red for undone homework.
- Class time is `Australia/Sydney`, from the class settings. Class starts 17:00. Homework counts until Sunday 23:59.
- Motion only when `motionOK()`; light and dark; respect the text size setting.
- Tests use made-up students and never call live services. This repository is public: no student data, keys or class results in it.
- Nothing is deployed, and no live content is written, before Task 10.

## File map

| File | Responsibility |
| --- | --- |
| `supabase/functions/account/homework.ts` (new) | Pure homework rules: questions, parts, review choice, states, totals. No database, no `Deno`. |
| `supabase/functions/account/index.ts` | Reads and writes rows, calls `homework.ts`, answers the app and the register |
| `supabase/functions/push/index.ts` | Sends homework reminders to private subscriptions |
| `supabase/migrations/20261230_homework_parts.sql` (new) | `acct_hw_parts`, `acct_push` |
| `index.html` | Profile tabs, Today, Library, homework page and sheet, bottom bar, reminder question |
| `google-sheets/InspireAccounts.gs` | Parts in the Homework tab |
| `content/short-texts.json` (new) | The ten Thursday texts |
| `tests/unit/*.test.mjs`, `tests/app/*.test.mjs`, `tests/app/harness.mjs` (new) | Rule tests; screen tests; fake server and profiles |

Run everything with `node --test tests/unit/*.test.mjs tests/app/*.test.mjs`.

## Review Focus

1. **A part opened before Sunday midnight and sent after it:** nothing is saved, the student keeps their answers and is told kindly that it is now practice. (Task 3, Task 6)
2. **The same part sent from two phones, or a double tap:** the first one counts and both phones show that result. (Task 3)
3. **A new student with no mistakes, no scores and a unit with few questions (Unit 3 has 7 vocabulary questions):** every part still opens with questions, or isn't set at all; never an empty part. (Task 2)
4. **The saved profile on the phone is from the old version (no `parts`):** the profile opens without an error and fills in when the new one arrives. (Task 5)
5. **Another student signs in on the same phone:** kept answers and reminders of the first student never show for the second. (Task 6, Task 7)

---

### Task 1: Pictures for the teacher (approval needed)

**Files:** Create in the scratchpad only: `mock/today.html`, `mock/library.html`, `mock/part.html`. Nothing here is product code.

- [ ] **Step 1:** Draw Today (homework open, and all done), Library and one homework part at 390 × 844, using the app's own fonts, colour variables and card styles copied from `index.html`, in light and dark. Use the made-up name "Janey".
- [ ] **Step 2:** Take screenshots at `deviceScaleFactor: 2`, look at each one, and fix crowding or cut text.
- [ ] **Step 3:** Send the pictures to the teacher and ask for changes. **Do not start Task 5 until the look is approved.** Tasks 2 to 4 don't depend on it.

### Task 2: Homework rules

**Files:** Create `supabase/functions/account/homework.ts`, `tests/unit/homework.test.mjs`. Modify `supabase/functions/account/index.ts` (import what moves).

**Interfaces, produced:**

```ts
export type Item = { qid: string; quiz: string; instr: string; explain: string; pts: number; pub: any; key: any };
export type PartN = 1 | 2 | 3;
export type PartKind = "vocab" | "reading" | "grammar1" | "grammar2" | "review" | "text";
export type PartRow = { day: string; part: PartN; unit: number; kind: PartKind; items: any; answers: any[] | null;
  correct: number | null; total: number | null; late: boolean | null; seconds: number | null; submitted_at: string | null };
export type Built = { kind: PartKind; title: string; unit: number; lesson: string | null; reading: any; items: Item[] };
export type PartState = "soon" | "open" | "started" | "done" | "over";
export type Mistake = { item: Item; unit: number; kind: string; day: string };
export type Now = { day: string; min: number };

export function buildPart(a: { tree: any; username: string; day: string; part: PartN; unit: number; round: number;
  used: Set<string>; mistakes: Mistake[]; scores: any[] }): Built | null;
export function pickReview(a: { mistakes: Mistake[]; lowUnits: number[]; tree: any; unit: number; day: string;
  skip: Set<string>; used: Set<string>; seed: string; target: number }): Item[];
export function mistakesFrom(rows: { day: string; unit: number; kind: string; items: any; answers: any[] }[]): Mistake[];
export function lowUnits(scores: any[]): number[];
export function partState(day: string, row: PartRow | undefined, now: Now): PartState;
export function lastDay(day: string): string;                       // the Sunday of that week
export function dayState(parts: { s: PartState }[]): "soon" | "open" | "started" | "done" | "over";
export function dayScore(kind: string, rows: PartRow[]): { correct: number; total: number; soFar: boolean } | null;
export function totals(oldRows: any[], partRows: PartRow[]): { done: number; onTime: number; perfect: number };
```

Move unchanged into this file and export: `seedOf`, `rng`, `shuffled`, `makeItem`, `quizzesIn`, `quizzesInPage`, `grammarPart`, `unitPage`, `childPage`, `hwResults`, `hwAllAnswered`, and the date helpers they need.

**Rules the tests pin:**
- Part 1 and part 3 by day: Mon `vocab` / other reading, first half. Tue `reading` first half / same reading, second half. Wed `grammar1` / Monday's reading, second half. Thu `grammar2` / `text`. Part 2 is always `review`.
- Tuesday uses reading `round % 2`; the other reading is `(round + 1) % 2`. First half = `Math.ceil(n / 2)` questions, in page order.
- The seed is `username|day|part`, so the same part is the same every time.
- Thursday's text is the first `reading` block in a child page of the unit's Extra Reading page whose title starts with `Short text`, only when that page isn't `hidden`. Otherwise part 3 is a second review set that doesn't repeat part 2.
- Review target is 8 points. Order: mistakes oldest first, last asked at least 3 days before `day`; then units whose latest exam is under 65; then the unit before this week's (Unit 1 goes to Unit 10), unused questions first. Never `reading` or `text` questions, never a question from that day's part 1.
- A mistake's newest answer decides: right removes it, wrong keeps it. Mistakes older than 70 days don't count.
- If part 1 has fewer than 10 points in the unit, it uses what exists; if a part has no question at all, `buildPart` returns `null` and that part isn't set.

- [ ] **Step 1: Write the failing tests** with a small made-up course of three units (two readings of 8 and 9 questions, two grammar points, one hidden and one visible short text). One test per rule above, plus:

```js
test('sunday night is the end', () => {
  assert.equal(lastDay('2027-01-11'), '2027-01-17');                                   // Monday
  assert.equal(partState('2027-01-11', undefined, {day:'2027-01-11', min:1019}), 'soon');
  assert.equal(partState('2027-01-11', undefined, {day:'2027-01-11', min:1020}), 'open');
  assert.equal(partState('2027-01-11', undefined, {day:'2027-01-17', min:1439}), 'open');
  assert.equal(partState('2027-01-11', undefined, {day:'2027-01-18', min:0}), 'over');
});
test('tuesday score covers both halves', () => {
  assert.deepEqual(dayScore('reading', [sent(1, 3, 4)]), {correct:3, total:4, soFar:true});
  assert.deepEqual(dayScore('reading', [sent(1, 3, 4), sent(3, 4, 4)]), {correct:7, total:8, soFar:false});
  assert.equal(dayScore('vocab', [sent(2, 8, 8)]), null);                              // review only: no score
});
test('badges count days, old homework is a whole day', () => {
  const old = [{correct:9, total:10, late:false}];
  assert.deepEqual(totals(old, [sent(1,10,10), sent(2,1,8)]), {done:1, onTime:1, perfect:0});
  assert.deepEqual(totals(old, [sent(1,10,10), sent(2,1,8), sent(3,2,4)]), {done:2, onTime:2, perfect:1});
});
test('a new student always gets a review', () => {
  assert.ok(pickReview({mistakes:[], lowUnits:[], tree, unit:2, day:'2027-01-11', skip:new Set(), used:new Set(), seed:'x', target:8}).length > 0);
});
```

- [ ] **Step 2:** Run `node --test tests/unit/homework.test.mjs`. Expected: fails, module not found.
- [ ] **Step 3:** Write `homework.ts`. Only erasable TypeScript, no imports from `jsr:` or `npm:`.
- [ ] **Step 4:** Run again. Expected: all pass. Run `npx -y deno check supabase/functions/account/index.ts` (or `tsc --noEmit` on `homework.ts` if Deno can't be fetched). Expected: no errors.
- [ ] **Step 5:** Commit: "Homework rules in their own file, with tests".

### Task 3: Storing, opening and sending parts

**Files:** Create `supabase/migrations/20261230_homework_parts.sql`, `tests/unit/account.test.mjs`. Modify `supabase/functions/account/index.ts` and `homework.ts`.

**Database:**
- `acct_hw_parts`: `id`, `username`, `day date`, `part smallint check (part between 1 and 3)`, `unit int`, `kind text`, `items jsonb`, `started_at`, `submitted_at`, `answers jsonb`, `correct int`, `total int`, `seconds int`, `late boolean`, `unique (username, day, part)`, index on `day`.
- `acct_push`: `device text primary key`, `username text` referencing `acct_students` with cascade on delete and update, `sub jsonb`, `is_on boolean`, `at_time text default '12:30'`, `sent_day date`, `updated_at`.
- `acct_hw` stays as it is.

**Start day:** `acct_config` row `hw-parts`, value `{"from":"YYYY-MM-DD"}` (its own row, because each register sync rewrites `class`). No row means no student has parts yet. `demo:` logins have them now. Days before `from` keep today's rules in every way, including the old late week.

**Interfaces, produced (all take `token`):**
- `hw {day, part?}` returns today's shape plus `part`, `closes`, `practiceOnly`. On a day with parts, a missing `part` means 1, for old copies of the app. After Sunday it returns the questions **with** `result` and `practiceOnly:true`, and saves nothing.
- `hwSubmit {day, part?, answers}` returns the same plus `hw`. After Sunday: status 409, `{error:"This homework closed on Sunday. You can still use it as practice.", closed:true}`.
- `profile.hw.week[i]` keeps `d, kind, title, s, due, correct, total, late` and adds `closes`, `parts: [{n, kind, title, min:5, s, late}]`, `doneParts`, `soFar`. `profile.hw.month` counts parts (`{done, set}`, an old day is 3 and 3) and `profile.hw.ever` counts days.
- `homework {secret, after, v?}`: `v:2` adds `partsDone`, `partsSet`, `soFar` and includes days with no score. Without `v`, days with no score are left out so the old script doesn't show 0%.
- `practice` leaves out questions waiting in a review that isn't sent.
- `profile.hw.locks`: quizzes in parts of kind `vocab`, `grammar1`, `grammar2`, `reading` or `text` that are open and not sent.

- [ ] **Step 1: Write the failing tests** against a tiny in-memory stand-in for the database. To allow this, `homework.ts` also exports `openPart(db, ctx)` and `sendPart(db, ctx, answers)`, where `db` has `get(username, day, part)`, `create(row)` (does nothing if it exists) and `finish(id, fields)` (only if not sent yet; returns whether it saved). Tests: `sends once and keeps the first score`, `two sends at the same moment give both callers the first result`, `opened before midnight, sent after: 409 and nothing saved`, `answers are not in an open part` (`JSON.stringify(result)` has no `key`, `right` or `explain`), `sent at 16:59 next class day is on time, 17:00 is late`, `Friday is a day off: Thursday is on time until Monday 17:00, but still closes on Sunday`, `leave and days off have no parts`, `an old app without part gets part 1`.
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Write the migration and the server code.
- [ ] **Step 4:** Run all unit tests and the type check. Expected: pass.
- [ ] **Step 5:** Commit: "Homework in three parts on the server".

### Task 4: Reminders on the server

**Files:** Modify `supabase/functions/account/index.ts`, `supabase/functions/push/index.ts`, `homework.ts`. Create `tests/unit/reminders.test.mjs`.

**Interfaces, produced:**
- `pushSave {token, device, sub, on, time}` returns `{ok}`: saves to `acct_push` under the token's own student and deletes the public `push:<device>` and `pushsent:<device>` rows.
- `pushDrop {token, device}` returns `{ok}`: only for that student's own device.
- `waiting {secret}` returns `{waiting: {[username]: {day, parts, minutes, last}}}`: called by `push`, which reads the same secret from `acct_config`.
- `homework.ts`: `reminderFor(a: {active: boolean; dayOff: boolean; leave: boolean; now: Now; days: {d: string; parts: {s: PartState}[]}[]}): {day: string; parts: number; minutes: number; last: boolean} | null`
- `homework.ts`: `reminderText(r): {title: string; body: string}`

**Rules:** newest day with open parts first; `minutes = parts * 5`, counting all open parts this week; class days and Sunday only (nothing on Saturday); `last` on Sunday; `null` for a day off, leave, a finished course or nothing waiting. One a day per device through `sent_day`, claimed before sending. Signed-in devices get no streak reminder. Class news and teacher messages go to both kinds of subscription, once per device.

**Copy:** "15 minutes of homework is waiting" / "Monday's vocabulary, whenever you have a break." On Sunday: "Last day for this week's homework" / "10 minutes left to do. It counts until tonight."

- [ ] **Step 1:** Write failing tests for every rule and both texts.
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Implement. A failed `waiting` call sends no homework reminders and doesn't stop the others.
- [ ] **Step 4:** Run all unit tests. Expected: pass.
- [ ] **Step 5:** Commit: "Homework reminders, kept private".

### Task 5: The profile's new tabs, Today and the bottom bar

**Files:** Modify `index.html` (account page, home homework row, `renderTabBar`, `TAB_ORDER`, `render`, `statusPillsHTML`, `quickGridHTML`, styles). Create `tests/app/harness.mjs`, `tests/app/profile.test.mjs`.

**Interfaces, produced:**
- `harness.mjs`: `openApp({profile, width = 375, height = 667, dark = false, now, replies = {}})` returns `{page, calls, close}`. It serves the repository locally, fakes every network address, signs in a made-up student and records the calls. Any address it doesn't know fails the test.
- `ACCT_TABS = [['today','Today'],['prog','Progress'],['lib','Library'],['me','Me']]`; `acctSub` is `'att' | 'scores' | 'rep'`, saved as `acct-sub`.
- `acctGo(place, sel?)`: opens a place from anywhere. `att`, `scores`, `rep` open Progress with that part; `hw` opens the homework page; `today`, `lib`, `me` open the tab. It replaces every direct change of `acctTab` and the calls to `acctJump`.
- `todayMain(p, extra)` returns `{k:'tonight'|'catchup'|'soon'|'done', day?, next?, optional?}`, a pure function where `extra = {cardsDue:number, unitPage:string|null}`. `optional` is `'cards'`, `'practice'`, `'unit'` or `null`, in that order of choice.
- `hwEntry(p, day)`: the week entry for a day, for old and new profiles.
- `selectedTab === 'homework'` draws `renderHomeworkPage()`: this week, still open from before, *Just for you*, parts done this month, how homework works.

- [ ] **Step 1: Write the failing tests:** each result of `todayMain`, including old days still open from before the change; the profile always opens on Today; at most three cards on Today; Start is above the bottom bar at 375 × 667; "From Mark" shows two items at most, notes and chat together; Progress shows the three old panels; a tap on Attendance, Last exam and Course week opens the right place; an old link to homework opens the homework page; an old saved profile without `parts` opens with no error; no sideways scroll at 360; the bottom bar has five items and a visitor's Profile shows sign-in; Home hides Today's mission when signed in and shows it when not.
- [ ] **Step 2:** Run `node --test tests/app/profile.test.mjs`. Expected: fails.
- [ ] **Step 3:** Build it to match the approved pictures. The student card gets smaller; Attendance, Scores, Reports and Me keep their content. The dot on Profile shows for open homework, unread notes or an unseen report. "Course week" opens Me at the journey card.
- [ ] **Step 4:** Run the tests. Expected: pass. Take screenshots at 360, 375, 430 and 820 wide, light and dark, largest text size, and look at every one.
- [ ] **Step 5:** Commit: "Profile: Today, Progress, Library and Me".

(Library shows a simple list of its six buttons here; Task 8 fills it.)

### Task 6: Doing a part

**Files:** Modify `index.html` (homework sheet `acctHw*`). Create `tests/app/homework.test.mjs`.

**Interfaces:** `acctHwOpen(day, part?)`. `hwKeep(day, part, answers)`, `hwKept(day, part, items)`, `hwKeepClear()`: answers on this phone under `hw-keep`, as `{user, parts: {'2027-01-11|1': {sig, answers}}}`. `sig` is the joined question texts, so answers never land on different questions. Entries for closed weeks are removed.

- [ ] **Step 1: Write the failing tests:** close and reopen keeps answers; sending clears them; a failed send keeps them and shows "Could not send"; a 409 with `closed` keeps the answers, changes to practice and shows the server's words; a different student on the phone gets empty answers; after sending, the button offers the next part, or "Done for today"; the title reads "Part 2 of 3 · Fix my mistakes · 5 min"; a practice-only part shows no score; part 3 on Tuesday shows the text; double tapping Send makes one call; one sent part adds one `homework` activity for the streak and points.
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Implement. Reading parts show the text above the questions, foldable, open at first.
- [ ] **Step 4:** Run all app tests. Expected: pass. Look at screenshots of each question type at 360 wide.
- [ ] **Step 5:** Commit: "Homework: three short parts, answers kept until sent".

### Task 7: The reminder question

**Files:** Modify `index.html` (reminders, Settings row, sign-out). Create `tests/app/reminders.test.mjs`.

**Interfaces:** `hwRemindAsk()` is called after a part is sent. `hw-remind` on the phone keeps `{user, asked:number, next:number}`. `pushSync()` calls `pushSave` when signed in and keeps the public record only for visitors. `acctSignOut()` calls `pushDrop` first.

- [ ] **Step 1: Write the failing tests:** asks after the first sent part; Not now waits 14 days; three times at most; never when already on or not supported; on an iPhone in the browser it opens the Home Screen steps; Yes saves with `12:30` unless this student had chosen a time; Settings shows homework wording when signed in; the public record is never written when signed in; signing out calls `pushDrop`, and a new student on the phone is asked fresh.
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Implement. Copy: "Want a reminder when homework is waiting?" **Yes** / **Not now**.
- [ ] **Step 4:** Run all app tests. Expected: pass.
- [ ] **Step 5:** Commit: "Ask once about homework reminders".

### Task 8: Library

**Files:** Modify `index.html`. Create `tests/app/library.test.mjs`.

**Interfaces:** `libGroups()` returns `[{k, title, items:[{title, unit, open, done}]}]` for `listen, read, grammar, words, speak, fun`, worked out from `state.pages` each time. `libOpen(k)` draws one list inside the tab; the phone's back button returns to the six buttons.

- [ ] **Step 1: Write the failing tests:** this week's unit is first; hidden and empty pages (such as a Songs page with no blocks) don't appear; hidden short texts don't appear and visible ones do; a finished page has its tick; a locked page for a free visitor still asks for an account; a group with no items has no button; back returns to the six buttons.
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Implement, matching the approved picture.
- [ ] **Step 4:** Run all app tests. Expected: pass; look at screenshots.
- [ ] **Step 5:** Commit: "Library: everything to study, by skill".

### Task 9: Short texts, register and guide

**Files:** Create `content/short-texts.json`, `tests/unit/texts.test.mjs`, `tests/unit/register.test.mjs`. Modify `google-sheets/InspireAccounts.gs` (`copyHomework`), `ACCOUNTS-SETUP.md`, `PUSH-SETUP.md`, `sw.js` (next cache name).

**Interfaces:** `[{unit, title, text:[paragraphs], questions:[5 in the app's own quiz format: qid, kind, prompt, options, correct, explain]}]`. In the `.gs` file: `homeworkCell(h)` returns `{text, note, colour}`.

- [ ] **Step 1: Write failing tests.** Texts: one for each of Units 1 to 10; 150 to 220 words; 5 questions; each question accepted by `makeItem`; ids unique. Register: `90% · 2/3`; `90% late · 3/3`; `– · 1/3`; `75% so far · 1/3`; an old day shows `90%` as before.
- [ ] **Step 2:** Run. Expected: fails.
- [ ] **Step 3:** Write ten original texts on each unit's topic, at the level of the existing readings. Update `copyHomework` to send `v:2`. Update both guides: parts, Sunday, reminders, the start day, pasting the script once, showing a page to approve a text.
- [ ] **Step 4:** Run everything. Expected: pass. Check every answer by reading the text again.
- [ ] **Step 5:** Commit: "Short texts, register and guide".

### Task 10: Review, demo, then students (approval needed)

- [ ] **Step 1:** Run all tests; fresh review of the whole branch; fix what is real. Push and mark the pull request ready.
- [ ] **Step 2: Ask the teacher before touching anything live.** With their yes: apply the migration, deploy `account`, then `push`. No `hw-parts` row yet, so students see no change in homework. Check that the current live app still signs in and opens homework with the demo login.
- [ ] **Step 3:** Save a dated copy of the course content the way earlier copies were made, then add the ten hidden `Short text` pages. Read them back and confirm nothing else changed.
- [ ] **Step 4:** The teacher merges. Try all four tabs and three parts with the demo login on the live app. The teacher tries it, reads the texts and shows the ones they approve.
- [ ] **Step 5:** The teacher chooses the start Monday (suggested: 11 January 2027, one week after class returns). Add the `hw-parts` row **before 5 pm on that Monday** (better: the weekend before), so nobody has already sent the old homework that day. The teacher pastes the register script.
- [ ] **Step 6:** On the first evening, check class totals and server errors. **To go back:** remove the `hw-parts` row; the old homework returns and sent parts stay saved.

After two weeks, compare the real minutes for each part with 5 and adjust the sizes. After four weeks, report the measures in section 1.6 of the design.
