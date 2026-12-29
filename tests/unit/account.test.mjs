import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTree } from './course.mjs';
import { buildPart, dayEntry, dayOut, hasParts, hwResults, monthTotals, openPart, registerDays, sendPart, waitingQids } from '../../supabase/functions/account/homework.ts';

const MON = '2027-01-11', THU = '2027-01-14';
const cfg = { classDays: [1, 2, 3, 4, 5], daysOff: [], tz: 'Australia/Sydney', partsFrom: MON };
const st = { username: 'made-up', start_date: '2026-10-26', end_date: null, leave_days: [], scores: [] };
const tree = makeTree();

/* a tiny stand-in for the database */
function makeDb() {
  const rows = [];
  return { rows,
    async get(username, day, part) { const r = rows.find((x) => x.username === username && x.day === day && x.part === part); return r ? structuredClone(r) : null; },
    async create(row) { if (!rows.some((x) => x.username === row.username && x.day === row.day && x.part === row.part)) rows.push({ id: rows.length + 1, submitted_at: null, answers: null, correct: null, total: null, late: null, seconds: null, ...structuredClone(row) }); },
    async finish(id, fields) { const r = rows.find((x) => x.id === id); if (r.submitted_at) return false; Object.assign(r, structuredClone(fields)); return true; } };
}
const ctx = (now, over = {}) => { const c = { st, cfg, day: MON, part: 1, now, at: '2027-01-11T07:00:00.000Z', ...over };
  return { ...c, build: () => buildPart({ tree, username: c.st.username, day: c.day, part: c.part, unit: 2, round: 0, used: new Set(), mistakes: [], scores: [] }) }; };
const at = (day, min) => ({ day, min });
const EVENING = at(MON, 1200);
const rightAnswers = (db, i = 0) => db.rows[i].items.list.map((it) => it.pub.k === 'mc' ? it.key.correct : it.key.show);
const wrongAnswers = (db, i = 0) => db.rows[i].items.list.map((it) => it.pub.k === 'mc' ? (it.key.correct + 1) % 3 : it.key.show.map(() => 'no'));

test('sends once and keeps the first score', async () => {
  const db = makeDb();
  await openPart(db, ctx(EVENING));
  const one = await sendPart(db, ctx(EVENING, { at: '2027-01-11T07:04:00.000Z' }), rightAnswers(db));
  assert.equal(one.result.correct, one.result.total); assert.equal(one.seconds, 240); assert.equal(one.late, false);
  const two = await sendPart(db, ctx(EVENING), wrongAnswers(db));
  assert.equal(two.already, true); assert.equal(two.result.correct, one.result.correct);
});
test('two sends at the same moment give both callers the first result', async () => {
  const db = makeDb(); await openPart(db, ctx(EVENING));
  const [a, b] = await Promise.all([sendPart(db, ctx(EVENING), rightAnswers(db)), sendPart(db, ctx(EVENING), wrongAnswers(db))]);
  assert.deepEqual(a.result, b.result); assert.equal(a.result.correct, a.result.total);
});
test('opened before midnight, sent after: 409 and nothing saved', async () => {
  const db = makeDb(); await openPart(db, ctx(at('2027-01-17', 1439)));
  const r = await sendPart(db, ctx(at('2027-01-18', 0)), rightAnswers(db));
  assert.deepEqual(r, { error: 'This homework closed on Sunday. You can still use it as practice.', closed: true, status: 409 });
  assert.equal(db.rows[0].submitted_at, null); assert.equal(db.rows[0].answers, null);
});
test('after sunday it opens as practice, with the answers, and saves nothing', async () => {
  const db = makeDb(); const r = await openPart(db, ctx(at('2027-01-18', 600)));
  assert.equal(r.practiceOnly, true); assert.equal(r.result.res.length, r.items.length); assert.equal(db.rows.length, 0);
});
test('answers are not in an open part', async () => {
  const text = JSON.stringify(await openPart(makeDb(), ctx(EVENING)));
  for (const word of ['"key":', '"right":', '"explain":', '"result":', '"correct":']) assert.ok(!text.includes(word), word);
});
test('every question must be answered', async () => {
  const db = makeDb(); await openPart(db, ctx(EVENING));
  const r = await sendPart(db, ctx(EVENING), rightAnswers(db).slice(1));
  assert.equal(r.status, 400); assert.equal(db.rows[0].submitted_at, null);
});
test('a part cannot be opened before 5 pm or sent before it is opened', async () => {
  assert.equal((await openPart(makeDb(), ctx(at(MON, 1019)))).status, 400);
  assert.equal((await sendPart(makeDb(), ctx(EVENING), [])).status, 400);
});
test('sent at 16:59 next class day is on time, 17:00 is late', async () => {
  for (const [min, late] of [[1019, false], [1020, true]]) {
    const db = makeDb(); await openPart(db, ctx(EVENING));
    assert.equal((await sendPart(db, ctx(at('2027-01-12', min)), rightAnswers(db))).late, late);
  }
});
test('friday is a day off: thursday is on time until monday 17:00, but still closes on sunday', async () => {
  const off = { ...cfg, daysOff: ['2027-01-15'] };
  const c = (now) => ctx(now, { cfg: off, day: THU });
  const db = makeDb(); const r = await openPart(db, c(at(THU, 1100)));
  assert.equal(r.due, '2027-01-18'); assert.equal(r.closes, '2027-01-17');
  assert.equal((await sendPart(db, c(at('2027-01-17', 1400)), rightAnswers(db))).late, false);
  const db2 = makeDb(); await openPart(db2, c(at(THU, 1100)));
  assert.equal((await sendPart(db2, c(at('2027-01-18', 60)), rightAnswers(db2))).status, 409);
});
test('leave and days off have no parts', async () => {
  assert.equal(dayOut(st, cfg, MON), null);
  assert.equal(dayOut({ ...st, leave_days: [MON] }, cfg, MON), 'leave');
  assert.equal(dayOut(st, { ...cfg, daysOff: [MON] }, MON), 'off');
  assert.equal(dayOut({ ...st, start_date: '2027-01-12' }, cfg, MON), 'out');
  assert.equal(dayOut({ ...st, end_date: '2027-01-08' }, cfg, MON), 'out');
  const db = makeDb();
  assert.equal((await openPart(db, ctx(EVENING, { st: { ...st, leave_days: [MON] } }))).status, 400);
  assert.equal(db.rows.length, 0);
});
test('an old app without part gets part 1', async () => {
  const r = await openPart(makeDb(), ctx(EVENING, { part: undefined }));
  assert.equal(r.part, 1); assert.equal(r.kind, 'vocab');
});
test('a part that does not exist is refused', async () => {
  for (const part of [0, 4, '1; drop', 1.5]) assert.equal((await openPart(makeDb(), ctx(EVENING, { part }))).status, 400);
});
test('parts begin on the start day, and the demo login has them now', () => {
  assert.equal(hasParts(st, cfg, MON), true);
  assert.equal(hasParts(st, cfg, '2027-01-08'), false);
  assert.equal(hasParts(st, { ...cfg, partsFrom: undefined }, MON), false);
  assert.equal(hasParts({ ...st, username: 'demo:x' }, { ...cfg, partsFrom: undefined }, '2026-12-14'), true);
});

/* ---------- what the profile shows ---------- */
const row = (day, part, kind, over = {}) => ({ day, part, unit: 2, kind, items: { title: 'T' + part, list: [] }, answers: [], correct: 9, total: 10, late: false, seconds: 60, submitted_at: day + 'T09:00:00Z', ...over });
const entry = (rows, now = EVENING, over = {}) => dayEntry({ st, cfg, day: MON, now, rows, built: (n) => ({ kind: n === 1 ? 'vocab' : 'review', title: 'B' + n }), ...over });
test('a day shows its three parts, its score and when it closes', () => {
  const e = entry([row(MON, 1, 'vocab')]);
  assert.equal(e.s, 'started'); assert.equal(e.doneParts, 1); assert.equal(e.closes, '2027-01-17'); assert.equal(e.due, '2027-01-12');
  assert.deepEqual([e.correct, e.total, e.soFar], [9, 10, false]);
  assert.deepEqual(e.parts.map((p) => [p.n, p.kind, p.title, p.min, p.s]), [[1, 'vocab', 'T1', 5, 'done'], [2, 'review', 'B2', 5, 'open'], [3, 'review', 'B3', 5, 'open']]);
});
test('a part the course has no questions for is not set', () => {
  const e = entry([], EVENING, { built: (n) => n === 3 ? null : { kind: 'vocab', title: 'x' } });
  assert.deepEqual(e.parts.map((p) => p.n), [1, 2]);
});
test('a day off has no parts to show', () => {
  const e = entry([], EVENING, { cfg: { ...cfg, daysOff: [MON] } });
  assert.equal(e.s, 'off'); assert.equal(e.parts, undefined); assert.equal(e.n, undefined);
});
test('a public holiday shows its name', () => {
  const e = entry([], EVENING, { cfg: { ...cfg, daysOff: [MON], holidayNames: { [MON]: 'Australia Day' } } });
  assert.equal(e.s, 'off'); assert.equal(e.n, 'Australia Day');
});
test('the month counts parts, and an old day is three of three', () => {
  const m = monthTotals({ st, cfg, now: at('2027-01-13', 1200), rows: [row(MON, 1, 'vocab'), row(MON, 2, 'review'), row('2027-01-13', 1, 'grammar1')],
    old: (d) => d === '2027-01-04' ? 'done' : d === '2027-01-05' ? 'missed' : 'out' });
  assert.deepEqual(m, { done: 6, set: 13 });   // old 3 of 6; Monday 2 of 3; Tuesday 0 of 3; tonight 1 of 1 so far
});
test('questions waiting in a part not sent yet are known', () => {
  const list = [{ qid: 'a' }], open = { ...row(MON, 2, 'review'), items: { list }, submitted_at: null };
  assert.deepEqual([...waitingQids([open], EVENING)], ['a']);
  assert.deepEqual([...waitingQids([open], at('2027-01-18', 0))], []);
  assert.deepEqual([...waitingQids([{ ...open, submitted_at: 'x' }], EVENING)], []);
});

/* ---------- the register ---------- */
const reg = (rows, v, old = []) => registerDays(old, rows.map((r) => ({ username: 'made-up', ...r })), v);
test('the register gets one line a day, with parts when it asks for them', () => {
  const rows = [row(MON, 1, 'vocab'), row(MON, 2, 'review', { late: true, submitted_at: MON + 'T10:00:00Z' })];
  assert.deepEqual(reg(rows, 2), [{ username: 'made-up', day: MON, kind: 'vocab', unit: 2, correct: 9, total: 10, seconds: 60, late: true, at: MON + 'T10:00:00Z', points: 10, partsDone: 2, partsSet: 3, soFar: false }]);
  assert.equal('partsDone' in reg(rows)[0], false);
});
test('a day with no score goes only to the new register script', () => {
  const rows = [row(MON, 2, 'review')];
  assert.deepEqual(reg(rows), []);
  assert.equal(reg(rows, 2)[0].total, null); assert.equal(reg(rows, 2)[0].kind, 'vocab');
});
test('old homework in the register is a full day', () => {
  const old = [{ username: 'made-up', day: '2026-12-14', kind: 'vocab', unit: 7, correct: 8, total: 10, seconds: 300, late: false, submitted_at: 'z', items: [{ pts: 10 }] }];
  assert.deepEqual(reg([], undefined, old), [{ username: 'made-up', day: '2026-12-14', kind: 'vocab', unit: 7, correct: 8, total: 10, seconds: 300, late: false, at: 'z', points: 10 }]);
  const o = reg([], 2, old)[0]; assert.deepEqual([o.partsDone, o.partsSet, o.old], [3, 3, true]);
});
test('marking an unanswered practice copy never throws', () => {
  const p = buildPart({ tree, username: 'x', day: MON, part: 1, unit: 2, round: 0, used: new Set(), mistakes: [], scores: [] });
  assert.equal(hwResults(p.items, []).correct, 0);
});
