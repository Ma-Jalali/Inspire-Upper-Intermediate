import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
/* the words in a unit are the same size as the same kind of words in Extra Collocations and IELTS Speaking */
const quiz = { id: 'zq', type: 'quiz', title: 'Check', questions: [
  { qid: 'z1', kind: 'mc', instr: 'Choose the best answer.', prompt: 'What does it mean?', options: ['Yes', 'No'], correct: [0] },
  { qid: 'z2', kind: 'match', instr: 'Match each word (1-2) with its meaning (A-B).', prompt: 'Match each word (1-2) with its meaning (A-B).', items: ['chat', 'boast'], options: ['talk', 'be proud'], answers: [0, 1] },
  { qid: 'z3', kind: 'dd', prompt: 'I [*go,goes] home.' }] };
const tog = (id, title, blocks) => ({ id, type: 'toggle', title, open: false, blocks });
const course = () => { const c = makeCourse(), u = c.pages.find((p) => p.id === 'u8'); u.children[0].blocks = [1, 2].flatMap((n) => [{ id: 'h' + n, type: 'heading', level: 2, text: n < 2 ? 'Talking about Change' : 'Dare to Disagree' }, { id: 't' + n, type: 'text', text: 'Read the lesson first.' },
  tog('l' + n, 'Lesson', [{ id: 'g' + n, type: 'text', text: '<b>alter</b>: to change a part' }]), tog('p' + n, 'Practice A: What does it mean?', [{ ...quiz, id: 'zq' + n }])]); return c; };
const lessons = [{ n: 1, t: 'Family', c: 'g-teal', k: ['immediate family'], p: ['<p>Your parents are your <b>immediate family</b>.</p>'], au: '', q: { i: 'Choose the word.', qs: [{ s: 'A friend ____ birth.', o: ['went', 'gave'], a: 1 }] } }];
const open = (o = {}) => openApp({ width: 390, height: 844, course: course(), ...o });
const size = (page, list) => page.evaluate((l) => Object.fromEntries(l.map((s) => { const e = document.querySelector(s); return [s, e ? parseFloat(getComputedStyle(e).fontSize) : 'missing']; })), list);

test('names, notes, text and answers in a unit have the sizes used in Extra Collocations', async () => {
  const { page, close } = await open(); const look = async (f, l) => { await page.evaluate(f, lessons); return size(page, l); };
  const list = await look((x) => { xcol = { lessons: x, _fresh: true }; selectedTab = 'xcol'; render(); }, ['.xc-row-body b', '.xc-row-meta']);
  const read = await look(() => { xcolLesson = 1; xcolTab = 'read'; render(); }, ['.xc-read p', '.xc-hero-title']);
  const css = await page.evaluate(() => { const box = document.createElement('div'); box.innerHTML = '<div class="xc-q-p">a</div><span class="xc-opt-t">b</span><div class="xc-q-instr">c</div>'; document.querySelector('#app').append(box); const o = [...box.children].map((e) => parseFloat(getComputedStyle(e).fontSize)); box.remove(); return o; });
  await page.evaluate(() => { xcolLesson = null; selectedTab = 'home'; pageStack = ['u8', 'u8v']; render(); document.querySelectorAll('.stp > .toggle-head').forEach((e) => e.click()); });
  const u = await size(page, ['.stp-t', '.stp-s', '.quiz-prompt-view', '.quiz-opt-label', '.quiz-instr-view', '.quiz-dd-line', '.tpc h2']);
  assert.equal(u['.stp-t'], list['.xc-row-body b']); assert.equal(u['.stp-s'], list['.xc-row-meta']);
  assert.deepEqual([u['.quiz-prompt-view'], u['.quiz-opt-label'], u['.quiz-instr-view'], u['.quiz-dd-line']], [css[0], css[1], css[2], css[0]]); assert.ok(u['.tpc h2'] < read['.xc-hero-title'], JSON.stringify(u));
  await page.evaluate(() => { pageStack = ['u8', 'u8r']; render(); document.querySelector('.stc-m').click(); }); await page.waitForSelector('.rd-story .b-text-view');
  const s = await size(page, ['.rd-story .b-text-view', '.rd-hero .xc-hero-title']); assert.equal(s['.rd-story .b-text-view'], read['.xc-read p']); assert.equal(s['.rd-hero .xc-hero-title'], read['.xc-hero-title']); await close();
});

test('headers, rows and pictures are compact, and every button is still easy to tap', async () => {
  const { page, close } = await open(); const h = (s) => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().height, s);
  await page.evaluate(() => { selectedTab = 'home'; pageStack = ['u8']; render(); }); const r = [await h('.uhd'), await h('.prt')]; assert.ok(r[0] <= 112 && r[1] <= 70 && r[1] >= 44, String(r));
  await page.evaluate(() => { pageStack = ['u8', 'u8v']; render(); }); const v = [await h('.uhd'), await h('.ptb'), await h('.tpc-h'), await h('.stp > .toggle-head')]; assert.ok(v[0] <= 88 && v[1] <= 74 && v[2] <= 124 && v[3] <= 70, String(v));
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ptb button,.tpr button,.stp > .toggle-head')].filter((b) => b.offsetHeight < 44).length), 0);
  await page.evaluate(() => { pageStack = ['u8', 'u8r']; render(); }); assert.ok(await h('.stc') <= 170); await close();
});

test('an exercise has one frame, its numbers stand in a column, and no instruction is said twice', async () => {
  const { page, close } = await open(); await page.evaluate(() => { selectedTab = 'home'; pageStack = ['u8', 'u8v']; render(); document.querySelectorAll('.stp > .toggle-head')[1].click(); });
  const r = await page.evaluate(() => { const q = document.querySelector('.b-quiz'), s = getComputedStyle(q), n = q.querySelector('.quiz-q .quiz-qnum').getBoundingClientRect(), p = document.createRange(); p.selectNodeContents(q.querySelector('.quiz-prompt-view')); p.setStartAfter(q.querySelector('.quiz-qnum'));
    return { pad: parseFloat(s.paddingLeft), bg: s.backgroundColor, gap: p.getBoundingClientRect().left - n.right, said: q.innerText.match(/Match each word/g).length }; });
  assert.equal(r.pad, 0); assert.equal(r.bg, 'rgba(0, 0, 0, 0)'); assert.ok(r.gap >= 6, JSON.stringify(r)); assert.equal(r.said, 1); await close();
});

test('IELTS Speaking and Extra Collocations share one calm set of icons, a picture for each topic', async () => {
  const { page, close } = await open(); const hues = await page.evaluate((x) => { xcol = { lessons: x, _fresh: true }; selectedTab = 'xcol'; render(); const a = document.querySelectorAll('.xc-row-ico .pic-tile svg').length; selectedTab = 'exams'; examId = 'ielts'; exPart = 2; render(); const c = [...document.querySelectorAll('.exc .pic-tile')]; return { a, n: document.querySelectorAll('.exc').length, c: c.length, d: new Set(c.map((e) => e.innerHTML)).size, low: c.filter((e) => e.offsetWidth < 40).length }; }, lessons);
  assert.equal(hues.a, 1); assert.equal(hues.c, hues.n); assert.ok(hues.d >= 7, JSON.stringify(hues)); assert.equal(hues.low, 0); await close();
});
