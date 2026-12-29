import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTree } from './course.mjs';
import * as H from '../../supabase/functions/account/homework.ts';
const { buildPart, pickReview, mistakesFrom, lowUnits, partState, lastDay, dayState, dayScore, totals } = H;

const MON = '2027-01-11', TUE = '2027-01-12', WED = '2027-01-13', THU = '2027-01-14';
const tree = makeTree();
const part = (day, n, over = {}) => buildPart({ tree, username: 'made-up', day, part: n, unit: 2, round: 0, used: new Set(), mistakes: [], scores: [], ...over });
const qids = (b) => b.items.map((i) => i.qid);
const pts = (items) => items.reduce((n, i) => n + i.pts, 0);
const item = (qid) => ({ qid, quiz: 'z', instr: '', explain: '', pts: 1, pub: { k: 'mc', prompt: qid, options: ['a', 'b'] }, key: { correct: 0 } });
const mistake = (qid, day, kind = 'vocab') => ({ item: item(qid), unit: 1, kind, day });
const review = (over = {}) => pickReview({ mistakes: [], lowUnits: [], tree, unit: 2, day: MON, skip: new Set(), used: new Set(), seed: 'x', target: 8, ...over });
const sent = (n, correct, total, over = {}) => ({ day: MON, part: n, unit: 2, kind: n === 1 ? 'vocab' : n === 2 ? 'review' : 'reading', items: {}, answers: [],
  correct, total, late: false, seconds: 60, submitted_at: '2027-01-11T09:00:00Z', ...over });

/* ---------- which questions ---------- */
test('monday: vocabulary, then the other reading, first half', () => {
  const p1 = part(MON, 1), p3 = part(MON, 3);
  assert.equal(p1.kind, 'vocab'); assert.equal(p1.lesson, 'u2v');
  assert.ok(pts(p1.items) >= 10 && qids(p1).every((q) => q.startsWith('u2voc')));
  assert.equal(p3.kind, 'reading');
  assert.deepEqual(qids(p3), [1, 2, 3, 4, 5].map((i) => 'u2r2q-' + i));
  assert.deepEqual(p3.reading, { title: 'Story u2r2', block: 'u2r2-text', page: 'u2r' });
});
test('when monday had no homework, wednesday gives the first half of that reading', () => {
  assert.deepEqual(qids(part(WED, 3, { noMonday: true })), qids(part(MON, 3)));
  assert.notDeepEqual(qids(part(WED, 3)), qids(part(MON, 3)));
});
test('tuesday: one reading, first half then second half', () => {
  assert.deepEqual(qids(part(TUE, 1)), [1, 2, 3, 4].map((i) => 'u2r1q-' + i));
  assert.deepEqual(qids(part(TUE, 3)), [5, 6, 7, 8].map((i) => 'u2r1q-' + i));
});
test('wednesday: first grammar point, then the second half of monday\'s reading', () => {
  const p1 = part(WED, 1);
  assert.equal(p1.kind, 'grammar1'); assert.ok(qids(p1).every((q) => q.startsWith('u2ga-')));
  assert.deepEqual(qids(part(WED, 3)), [6, 7, 8, 9].map((i) => 'u2r2q-' + i));
});
test('thursday: second grammar point, then the short text', () => {
  const p1 = part(THU, 1), p3 = part(THU, 3);
  assert.equal(p1.kind, 'grammar2'); assert.ok(qids(p1).every((q) => q.startsWith('u2gb-')));
  assert.equal(p3.kind, 'text'); assert.equal(p3.items.length, 5);
  assert.deepEqual(p3.reading, { title: 'Story u2s', block: 'u2s-text', page: 'u2st' });
});
test('a hidden short text gives a second review that does not repeat part 2', () => {
  const p2 = part(THU, 2, { unit: 3 }), p3 = part(THU, 3, { unit: 3 });
  assert.equal(p3.kind, 'review'); assert.ok(p3.items.length > 0);
  assert.deepEqual(qids(p3).filter((q) => qids(p2).includes(q)), []);
});
test('a review keeps away from questions already waiting in saved parts', () => {
  const first = qids(part(MON, 2));
  assert.deepEqual(qids(part(MON, 2, { taken: new Set(first) })).filter((q) => first.includes(q)), []);
});
test('repeating a unit swaps the two readings', () => {
  assert.ok(qids(part(TUE, 1, { round: 1 }))[0].startsWith('u2r2q'));
  assert.ok(qids(part(MON, 3, { round: 1 }))[0].startsWith('u2r1q'));
});
test('a part is the same every time, and different for another student', () => {
  assert.deepEqual(part(MON, 1), part(MON, 1));
  assert.deepEqual(part(MON, 2), part(MON, 2));
  assert.notDeepEqual(part(MON, 1), part(MON, 1, { username: 'someone-else' }));
});
test('part 1 takes new questions before used ones', () => {
  const used = new Set(qids(part(MON, 1)));
  const again = qids(part(MON, 1, { used }));
  const fresh = again.filter((q) => !used.has(q));
  assert.ok(fresh.length > 0);
  assert.deepEqual(again.slice(0, fresh.length), fresh);
});
test('a small unit uses what it has, and an empty one sets nothing', () => {
  assert.equal(part(MON, 1, { unit: 3 }).items.length, 7);
  const bare = makeTree(); bare.pages[2].children[0].blocks = [];
  assert.equal(part(MON, 1, { tree: bare }), null);
  assert.equal(part(MON, 1, { unit: 9 }), null);
  assert.equal(part('2027-01-15', 1), null);   // Friday
});

/* ---------- review ---------- */
test('a new student always gets a review, from the unit before', () => {
  const got = review();
  assert.ok(pts(got) >= 8);
  assert.ok(got.every((i) => /^u1(voc|g)/.test(i.qid)));
});
test('the unit before unit 1 is unit 10', () => {
  const t = makeTree(); t.pages[3].title = 'Unit 10 — Topic';
  assert.ok(review({ tree: t, unit: 1 }).every((i) => i.qid.startsWith('u3')));
});
test('review takes mistakes first, oldest first', () => {
  const got = review({ mistakes: [mistake('new', '2027-01-06'), mistake('old', '2026-12-08')] });
  assert.deepEqual(got.slice(0, 2).map((i) => i.qid), ['old', 'new']);
});
test('a mistake asked in the last 3 days waits, even as a normal question', () => {
  const all = ['voc', 'voc2', 'ga', 'gb'].flatMap((k) => Array.from({ length: 14 }, (_, i) => `u1${k}-${i + 1}`));
  const wait = all.slice(0, 14);
  const got = review({ day: '2027-01-14', mistakes: [...wait.map((q) => mistake(q, '2027-01-12')), mistake('ready', '2027-01-11')], target: 60 }).map((i) => i.qid);
  assert.ok(got.includes('ready'));
  assert.deepEqual(got.filter((q) => wait.includes(q)), []);
});
test('mistakes older than 70 days do not count', () => {
  assert.ok(!review({ mistakes: [mistake('ancient', '2026-11-01')] }).some((i) => i.qid === 'ancient'));
  assert.ok(review({ mistakes: [mistake('edge', '2026-11-02')] }).some((i) => i.qid === 'edge'));
});
test('review never uses reading or text questions', () => {
  const got = review({ mistakes: [mistake('r', '2027-01-04', 'reading'), mistake('t', '2027-01-04', 'text')] }).map((i) => i.qid);
  assert.ok(!got.includes('r') && !got.includes('t') && got.every((q) => !/^u\d(r|s)/.test(q)));
});
test('review never uses that day\'s part 1', () => {
  const p1 = part(MON, 1), all = p1.items.map((it) => ({ item: it, unit: 2, kind: 'vocab', day: '2026-12-14' }));
  assert.deepEqual(qids(part(MON, 2, { mistakes: all })).filter((q) => qids(p1).includes(q)), []);
});
test('a unit with a low exam comes before last week\'s unit', () => {
  assert.ok(review({ lowUnits: [3] }).every((i) => i.qid.startsWith('u3')));
});
test('review takes new questions before used ones', () => {
  const used = new Set(review().map((i) => i.qid));
  assert.ok(review({ used }).every((i) => !used.has(i.qid)));
});
test('low units look at the latest exam of each unit', () => {
  assert.deepEqual(lowUnits([
    { unit: '4', date: '2026-11-06', exam: 50 }, { unit: '4', date: '2027-01-08', exam: 70 },
    { unit: '5', date: '2026-11-13', exam: 64 }, { unit: '6', date: '2026-11-20', exam: 65 },
    { unit: '7', date: '2026-11-27', exam: null }, { unit: '', date: '2026-11-27', exam: 10 }]), [5]);
  assert.deepEqual(lowUnits(undefined), []);
});
test('the newest answer decides if a question is still a mistake', () => {
  const row = (day, ...a) => ({ day, unit: 1, kind: 'vocab', items: { list: [item('p'), item('q')] }, answers: a });
  assert.deepEqual(mistakesFrom([row('2027-01-04', 1, 1), row('2027-01-08', 0, 1)]).map((m) => [m.item.qid, m.day]), [['q', '2027-01-08']]);
  assert.deepEqual(mistakesFrom([row('2027-01-08', 0, 1), row('2027-01-04', 1, 1)]).map((m) => m.item.qid), ['q']);
  assert.deepEqual(mistakesFrom([{ ...row('2027-01-04', 1, 0), items: [item('p'), item('q')] }]).map((m) => m.item.qid), ['p']);
});
test('a mistake made in a review keeps the unit it came from', () => {
  const p2 = part(MON, 2);
  const m = mistakesFrom([{ day: MON, unit: 2, kind: 'review', items: { list: p2.items }, answers: p2.items.map((i) => i.pub.k === "mc" ? -1 : ["no"]) }]);
  assert.equal(m.length, p2.items.length);
  assert.ok(m.every((x) => x.unit === 1));
});

/* ---------- time ---------- */
test('sunday night is the end', () => {
  assert.equal(lastDay('2027-01-11'), '2027-01-17');
  assert.equal(partState('2027-01-11', undefined, { day: '2027-01-11', min: 1019 }), 'soon');
  assert.equal(partState('2027-01-11', undefined, { day: '2027-01-11', min: 1020 }), 'open');
  assert.equal(partState('2027-01-11', undefined, { day: '2027-01-17', min: 1439 }), 'open');
  assert.equal(partState('2027-01-11', undefined, { day: '2027-01-18', min: 0 }), 'over');
});
test('an opened part is started, a sent part stays done', () => {
  const row = sent(1, null, null, { submitted_at: null });
  assert.equal(partState(MON, row, { day: TUE, min: 0 }), 'started');
  assert.equal(partState(MON, row, { day: '2027-01-18', min: 0 }), 'over');
  assert.equal(partState(MON, sent(1, 5, 10), { day: '2027-02-18', min: 0 }), 'done');
});
test('the state of a day comes from its parts', () => {
  const s = (...x) => dayState(x.map((s) => ({ s })));
  assert.equal(s('soon', 'soon', 'soon'), 'soon');
  assert.equal(s('open', 'open', 'open'), 'open');
  assert.equal(s('done', 'open', 'open'), 'started');
  assert.equal(s('started', 'open', 'open'), 'started');
  assert.equal(s('done', 'done', 'done'), 'done');
  assert.equal(s('done', 'over', 'over'), 'over');
});

/* ---------- scores ---------- */
test('tuesday score covers both halves', () => {
  assert.deepEqual(dayScore('reading', [sent(1, 3, 4)]), { correct: 3, total: 4, soFar: true });
  assert.deepEqual(dayScore('reading', [sent(1, 3, 4), sent(3, 4, 4)]), { correct: 7, total: 8, soFar: false });
  assert.equal(dayScore('vocab', [sent(2, 8, 8)]), null);
  assert.equal(dayScore('reading', [sent(3, 4, 4)]), null);
  assert.equal(dayScore('vocab', [sent(1, null, null, { submitted_at: null })]), null);
  assert.deepEqual(dayScore('vocab', [sent(1, 9, 10), sent(3, 1, 5)]), { correct: 9, total: 10, soFar: false });
});
test('badges count days, old homework is a whole day', () => {
  const old = [{ correct: 9, total: 10, late: false }];
  assert.deepEqual(totals(old, [sent(1, 10, 10), sent(2, 1, 8)]), { done: 1, onTime: 1, perfect: 0 });
  assert.deepEqual(totals(old, [sent(1, 10, 10), sent(2, 1, 8), sent(3, 2, 4)]), { done: 2, onTime: 2, perfect: 1 });
});
test('a day is on time only when every part was, and a perfect tuesday needs both halves', () => {
  const tue = (n, c, t, late = false) => sent(n, c, t, { day: TUE, kind: n === 2 ? 'review' : 'reading', late });
  assert.deepEqual(totals([], [tue(1, 4, 4), tue(2, 8, 8), tue(3, 3, 4, true)]), { done: 1, onTime: 0, perfect: 0 });
  assert.deepEqual(totals([], [tue(1, 4, 4), tue(2, 0, 8), tue(3, 4, 4)]), { done: 1, onTime: 1, perfect: 1 });
});
test('a story\'s quiz is locked before its part opens too, so the first try is a first try', () => {
  const it = (quiz) => ({ quiz }), P = (n, kind, s) => ({ n, kind, s });
  const items = { '2027-01-11|1': [it('voc')], '2027-01-11|3': [it('storyA')], '2027-01-12|1': [it('storyB'), it('storyB')], '2027-01-12|2': [it('old')], '2027-01-13|1': [it('gram')], '2027-01-14|3': [it('short')] };
  const week = [{ d: '2027-01-11', parts: [P(1, 'vocab', 'done'), P(3, 'reading', 'open')] }, { d: '2027-01-12', parts: [P(1, 'reading', 'soon'), P(2, 'review', 'soon')] },
    { d: '2027-01-13', parts: [P(1, 'grammar1', 'soon')] }, { d: '2027-01-14', parts: [P(3, 'text', 'soon')] }, { d: '2027-01-15', s: 'off' }];
  assert.deepEqual(H.homeworkLocks(week, (d, n) => items[d + '|' + n] || []), { locks: ['storyA', 'storyB', 'short'], opens: { storyB: '2027-01-12', short: '2027-01-14' } });
  /* a quiz that is in an open part and in a later one is simply homework now */
  assert.deepEqual(H.homeworkLocks([{ d: '2027-01-11', parts: [P(3, 'reading', 'started')] }, { d: '2027-01-13', parts: [P(3, 'reading', 'soon')] }], () => [it('same')]), { locks: ['same'], opens: {} });
});
