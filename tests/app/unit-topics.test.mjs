import { existsSync } from 'node:fs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
const quiz = (id, n) => ({ id, type: 'quiz', title: 'Quiz', questions: Array.from({ length: n }, (_, i) => ({ qid: id + i, kind: 'mc', prompt: 'Question ' + i, options: ['Yes', 'No'], correct: [0] })) });
const tog = (id, title, blocks) => ({ id, type: 'toggle', title, open: false, blocks });
const topic = (n, title, from) => [{ id: 'h' + n, type: 'heading', level: 2, text: `Group ${n} – ${title}` }, { id: 'x' + n, type: 'text', text: from }, { id: 'im' + n, type: 'image', frame: 'none', label: '', imgKey: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
  tog('l' + n, '📘 Lesson', [{ id: 'l' + n + 't', type: 'text', text: '<b>alter</b>: to change a part' }]), tog('a' + n, '✏️ Practice A: What does it mean?', [quiz('qa' + n, 3)]), tog('b' + n, '✏️ Practice B: Complete the sentences', [quiz('qb' + n, 2), quiz('qc' + n, 2)]), { id: 'd' + n, type: 'divider', style: 'soft' }];
const course = (change) => { const c = makeCourse(); const u = c.pages.find((p) => p.id === 'u8');
  u.blocks = [tog('ov', 'Unit 8 Overview', [{ id: 'o1', type: 'callout', text: 'Starts on page 68.' }, { id: 'o2', type: 'heading', level: 3, text: 'Vocabulary' }, { id: 'o3', type: 'bulleted', items: ['Talking about change'] }, { id: 'o4', type: 'heading', level: 3, text: 'Grammar' }, { id: 'o5', type: 'table', headers: ['Focus', 'Language point'], rows: [['Grammar 1', 'First conditional']] }, tog('o6', 'Slides and handouts', [{ id: 'o7', type: 'bulleted', items: ['Paste the Google Drive link here'] }])]),
    { id: 'cl', type: 'clip', label: 'Unit 8 — Introduction', url: 'https://example.test/v.mp4' }];
  u.children[0].blocks = [...topic(1, 'Talking about Change', '<b>From the coursebook: change verbs.</b> Pages 69 and 70, Exercises B and C. Eight verbs that mean change.'), ...topic(2, 'Dare to Disagree', '<b>From the TED Talk: Dare to Disagree, by Margaret Heffernan.</b> Pages 70 and 71. Words for speaking up.')];
  if (change) change(u, c); return c; };
const at = async (stack, o = {}) => { const a = await openApp({ width: 390, height: 844, course: course(), ...o }); await a.page.evaluate((s) => { selectedTab = 'home'; pageStack = s; render(); }, stack); return a; };
const V = ['u8', 'u8v'];

test('a unit tells about itself first, then shows its parts', async () => {
  const { page, close } = await at(['u8']);
  const y = await page.evaluate(() => ['.abu .plyr,.abu video', '.abu .stp', '.prt-list'].map((s) => document.querySelector(s).getBoundingClientRect().top)); assert.ok(y[0] < y[1] && y[1] < y[2], String(y));
  assert.match(await page.locator('.abu .vid-t').innerText(), /Introduction/); assert.match(await page.locator('.abu video').getAttribute('poster'), /topics\/video/);
  await page.locator('.abu .toggle-head').click(); const learn = await page.locator('.abu').innerText(); assert.match(learn, /Talking about change[\s\S]*First conditional/); assert.doesNotMatch(learn, /Paste the Google/);
  assert.deepEqual(await page.locator('.abu .lrn h3').allTextContents(), ['Vocabulary', 'Grammar', 'Coursebook']); await close();
});

test('each topic is a card with its picture, where it comes from and its steps in order', async () => {
  const { page, close } = await at(V); const t = page.locator('.tpc');
  assert.equal(await t.count(), 2); assert.deepEqual(await t.locator('h2').allInnerTexts(), ['Talking about Change', 'Dare to Disagree']); assert.match(await t.nth(0).innerText(), /Group 1/);
  assert.match(await t.nth(0).locator('.tpc-h img').getAttribute('src'), /topics\/p-change\.webp/); assert.match(await t.nth(0).locator('.src').innerText(), /Change verbs[\s\S]*Coursebook, pages 69 and 70, Exercises B and C/); assert.equal(await t.locator('.b-image').count(), 0);
  assert.deepEqual(await t.nth(0).locator('.stp-t').allInnerTexts(), ['Lesson', 'What does it mean?', 'Complete the sentences']); assert.match(await t.nth(0).locator('.stp').nth(2).innerText(), /Practice B$/);
  assert.equal(await page.locator('#pageToc').isVisible(), false); await close();
});

test('the list of topics jumps to a topic and shows how far you are', async () => {
  const { page, close } = await at(V); const r = page.locator('.tpr button');
  assert.deepEqual(await r.locator('b').allInnerTexts(), await page.locator('.tpc-n').allInnerTexts()); assert.deepEqual(await r.evaluateAll((l) => l.map((e) => e.getAttribute('aria-label'))), ['Group 1: Talking about Change', 'Group 2: Dare to Disagree']);
  /* one slim row of words: the pictures are on the topics below */
  assert.equal(await page.locator('.tpr img').count(), 0); assert.ok(await page.locator('.tpr').evaluate((e) => e.offsetHeight <= 64 && e.scrollWidth <= e.clientWidth)); const w = await r.evaluateAll((l) => l.map((e) => Math.round(e.offsetWidth))); assert.ok(Math.abs(w[0] - w[1]) <= 1);
  await r.nth(1).click(); await page.waitForFunction(() => { const y = document.querySelectorAll('.tpc')[1].getBoundingClientRect().top; return y > 0 && y < 130; }, null, { timeout: 4000 });
  await page.waitForFunction(() => /Dare to Disagree/.test((document.querySelector('.mini-head.show') || {}).textContent || ''), null, { timeout: 4000 }); assert.equal(await page.locator('#toTopBtn').isVisible(), false);
  await close();
});

test('opening the lesson ticks it; there are no numbers and no "Next"', async () => {
  const { page, close } = await at(V); const s = page.locator('.tpc').nth(0).locator('.stp'), none = /\bNext\b|\bStart\b|\d+ (steps|words|questions)|\d of \d/; assert.doesNotMatch(await page.locator('.tpc').nth(0).innerText(), none);
  await s.nth(0).locator('.toggle-head').click(); await page.waitForFunction(() => document.querySelector('.stp').classList.contains('ok')); assert.doesNotMatch(await page.locator('.tpc').nth(0).innerText(), none);
  await page.evaluate(() => { quizScores.qa1 = [{ c: 2, t: 3 }]; topicSync(); }); assert.match(await s.nth(1).innerText(), /2 of 3 correct/); await page.evaluate(() => { quizScores.qb1 = quizScores.qc1 = [{ c: 2, t: 2 }]; topicSync(); }); assert.match(await page.locator('.tpc-p').nth(0).innerText(), /Finished/);
  await close();
});

test('a story is a book with its first line and one invitation to read, not a list of tasks', async () => {
  const { page, close } = await at(['u8', 'u8r']); const c = page.locator('.stc');
  assert.equal(await c.count(), 2); assert.match(await c.nth(0).locator('.stc-k img').getAttribute('src'), /late\.webp/); assert.match(await c.nth(0).innerText(), /Never Too Late to Start[\s\S]*never run a single step/);
  assert.equal(await c.nth(0).locator('button').count(), 1); assert.doesNotMatch(await c.nth(0).innerText(), /Vocabulary|Questions/); assert.match(await c.nth(0).innerText(), /Start reading/);
  await c.nth(0).locator('button').click(); await page.waitForFunction(() => readingOpen && readingTab === 0, null, { timeout: 4000 });
  await page.evaluate(() => { readingOpen = null; render(); }); assert.match(await c.nth(0).innerText(), /Keep reading/); await close();
});

test('a story keeps its own colour inside, and its words are easy to read', async () => {
  const { page, close } = await at(['u8', 'u8r']); const r = await page.evaluate(() => {
    const bg = (s) => getComputedStyle(document.querySelector(s)).backgroundColor, out = bg('.stc'), ink = getComputedStyle(document.querySelector('.stc-m')).color; document.querySelector('.stc-m').click(); return { out, ink }; });
  await page.waitForSelector('.rd-hero'); const n = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.rd-hero')); return { out: s.backgroundColor, ink: s.color, img: s.backgroundImage }; });
  assert.deepEqual([n.out, n.ink, n.img], [r.out, r.ink, 'none']);
  const low = await page.evaluate(() => { const L = (h) => { const v = [1, 3, 5].map((i) => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    return ['#FAB86E', '#304775', '#B74FB2', '#85CDA4', '#BEE0B2', '#182141', '#AEDED5', '#834935', '#419F5D', '#ACCBDF'].filter((h) => { const t = calmTone(h); return 1.05 / (L(t.d) + .05) < 5 || (L(t.l) + .05) / (L('#1B2233') + .05) < 5; }); });
  assert.deepEqual(low, []); await close();
});

test('exercises, buttons and tabs inside a coloured page wear the colour of that page', async () => {
  const { page, close } = await at(V); await page.evaluate(() => { document.querySelectorAll('.stp > .toggle-head').forEach((e) => e.click()); });
  const r = await page.evaluate(() => { const o = [], hex = (c) => { const i = document.createElement('i'); i.style.color = c; document.body.append(i); const v = getComputedStyle(i).color; i.remove(); return v; };
    document.querySelectorAll('.tpc').forEach((t) => { const d = hex(getComputedStyle(t).getPropertyValue('--td')); t.querySelectorAll('.quiz-badge,.quiz-qnum').forEach((e) => { o.push(getComputedStyle(e).color === d); }); t.querySelectorAll('.quiz-check-btn').forEach((e) => { o.push(getComputedStyle(e).backgroundColor === d); }); }); return o; });
  assert.ok(r.length > 2 && r.every(Boolean), String(r)); await close();
});

test('the word stress card in Sounds has white words on a deep colour', async () => {
  const { page, close } = await at(['u8']); const c = await page.evaluate(() => { pageStack = []; selectedTab = 'sounds'; render(); const s = getComputedStyle(document.querySelector('button.st-card')); return [s.color, s.backgroundImage]; });
  assert.equal(c[0], 'rgb(255, 255, 255)'); assert.doesNotMatch(c[1], /255, 210, 90/); await close();
});

test('writing keeps the colour of writing in the class blog', async () => {
  const { page, close } = await at(['u8']); const c = await page.evaluate(() => { const u = findPage(state.pages, 'u8'); u.children.push({ id: 'u8w', title: '5. Writing', icon: 'pen', section: 'units', colorFamily: 'g-teal', cover: '', children: [], blocks: [{ id: 'bw1', type: 'blog', title: 'Our blog posts', prompt: 'Write your own post.' }] }); pageStack = ['u8', 'u8w']; render();
    const s = getComputedStyle(document.querySelector('.cb-block')); return [s.getPropertyValue('--cb-d').trim(), s.getPropertyValue('--cb-grad')]; });
  assert.equal(c[0], '#845B00'); assert.match(c[1], /845B00/); await close();
});

test('the teacher still edits the plain blocks', async () => {
  const { page, close } = await at(V); await page.evaluate(() => { editMode = true; render(); });
  assert.equal(await page.locator('.tpc,.tpr').count(), 0); assert.equal(await page.locator('.toggle-title[contenteditable="true"]').count(), 6); await close();
});

test('nothing is cut off, too small or sideways', async () => {
  for (const o of [{ width: 360 }, { width: 360, large: true }, { width: 390, dark: true }]) for (const s of [['u8'], V, ['u8', 'u8r']]) {
    const { page, close } = await at(s, o);
    const bad = await page.evaluate(async () => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('sideways');
      for (const i of document.querySelectorAll('.tpc img,.tpr img,.stc img,.abu img')) { i.loading = 'eager'; await i.decode().catch(() => out.push('no picture ' + i.src)); }
      document.querySelectorAll('.tpr button,.stp .toggle-head,.stc button').forEach((b) => { if (b.offsetHeight < 44) out.push('low ' + b.className); });
      document.querySelectorAll('.tpc h2,.stp-t,.stp-s,.stc b,.stc-p,.tpr b,.src b,.vid-t b').forEach((t) => { if (t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).display !== 'inline') out.push('cut ' + t.textContent); if (parseFloat(getComputedStyle(t).fontSize) < 12.5) out.push('small ' + t.textContent); });
      return out; });
    assert.deepEqual([s.join(), bad], [s.join(), []]); await close();
  }
});

test('dark mode keeps every line readable', async () => {
  for (const s of [['u8'], V]) { const { page, close } = await at(s, { dark: true }); if (s.length === 1) await page.locator('.abu .toggle-head').click(); else await page.locator('.stp .toggle-head').first().click(); await page.waitForTimeout(500);
    const bad = await page.evaluate(() => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = (v) => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }, lum = (v) => { const [r, g, b] = v.map((x) => { x /= 255; return x <= 0.04 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      return [...document.querySelectorAll('.stp-t,.stp-s,.tpr b,.src b,.lrn h3,.lrn li,.tpc-b .b-text,.utb-t,.unt-done,[class*=utab] span')].filter((e) => e.offsetHeight).map((e) => { let b = e; while (b && rgb(getComputedStyle(b).backgroundColor)[3] < 200) b = b.parentElement; const x = lum(rgb(getComputedStyle(e).color)), y = lum(b ? rgb(getComputedStyle(b).backgroundColor) : [8, 10, 20]); return [(Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), e.className + ' ' + e.textContent.slice(0, 20)]; }).filter((r) => r[0] < 4.5); });
    assert.deepEqual(bad, []); await close(); }
});
/* "What you will learn" is one calm list, the same in every unit, however the teacher typed it */
const learn = async (page, blocks) => page.evaluate((bl) => { const box = document.createElement('div'); box.className = 'lrn-test'; box.innerHTML = learnHTML({ id: 'x', blocks: bl }); document.querySelector('.abu .stp').append(box);
  return [...box.querySelectorAll('.lrn')].map((e) => [e.querySelector('h3').textContent, ...[...e.querySelectorAll('li')].map((l) => l.textContent)]); }, blocks);
test('"What you will learn" has the same clear list for every way of typing it', async () => {
  const { page, close } = await at(['u8']);
  assert.deepEqual(await learn(page, [{ id: 'a', type: 'bulleted', items: ['<b>Vocabulary</b>:&nbsp;Personal growth,&nbsp;Consumerism', '<span><b>Grammar</b>: </span><span>Present perfect, </span>Articles (a, an, the)', '<b>Writing</b>: A hotel review'] }]), [['Vocabulary', 'Personal growth', 'Consumerism'], ['Grammar', 'Present perfect', 'Articles (a, an, the)'], ['Writing', 'A hotel review']]);
  assert.deepEqual(await learn(page, [{ id: 'a', type: 'bulleted', items: ['<b>Vocabulary</b>: Work &amp; Jobs', '<b>Grammar</b> Point 1:&nbsp; Narrative tenses', '<b>Grammar Point 2</b>: Time phrases'] }]), [['Vocabulary', 'Work & Jobs'], ['Grammar', 'Narrative tenses', 'Time phrases']]);
  assert.deepEqual(await learn(page, [{ id: 'c', type: 'callout', text: 'Starts on page 68 of Inspire Upper-Intermediate.' }, { id: 'h', type: 'heading', text: 'Vocabulary' }, { id: 'b', type: 'bulleted', items: ['Advice, permission and rules'] }, { id: 'g', type: 'heading', text: 'Grammar' }, { id: 't', type: 'table', rows: [['1', 'a) Zero conditionals / b) Time clauses'], ['2', 'Relative clauses / a) Where vs which / b) Prepositions']] }]),
    [['Vocabulary', 'Advice, permission and rules'], ['Grammar', 'Zero conditionals', 'Time clauses', 'Relative clauses: where vs which, prepositions'], ['Coursebook', 'Starts on page 68']]);
  await close();
});
test('"What you will learn" looks like the Extra Collocations list: no boxes in a box, a small calm picture beside each name', async () => {
  const { page, close } = await at(['u8']); await page.locator('.abu .toggle-head').click(); await page.waitForTimeout(400);
  const r = await page.evaluate(() => [...document.querySelectorAll('.abu .lrn')].map((e) => { const i = e.querySelector('.pic-tile'), a = i.getBoundingClientRect(), h = e.querySelector('h3').getBoundingClientRect(), s = getComputedStyle(e); return { bg: s.backgroundColor, img: e.querySelectorAll('img').length, w: a.width, off: Math.abs(a.top + a.height / 2 - h.top - h.height / 2), note: parseFloat(getComputedStyle(e.querySelector('li')).fontSize) }; }));
  assert.ok(r.length >= 2); for (const x of r) { assert.equal(x.bg, 'rgba(0, 0, 0, 0)'); assert.equal(x.img, 0); assert.ok(x.w <= 40 && x.off < 1.5, JSON.stringify(x)); assert.equal(x.note, 14.5); } await close();
});
test('every step picture fills its small box and sits in the middle of its box, and every picture file is there', async () => {
  const { page, close } = await at(V); const r = await page.evaluate(async () => { const o = [], i = document.querySelector('.stp-i img'); await i.decode(); for (const e of document.querySelectorAll('.stp-i')) { const b = e.getBoundingClientRect(), m = e.querySelector('img').getBoundingClientRect(); if (m.width < 44 || m.height > b.height || Math.abs(m.left + m.width / 2 - b.left - b.width / 2) > 1 || Math.abs(m.top + m.height / 2 - b.top - b.height / 2) > 1) o.push([b.width, m.width]); } return { o, src: i.getAttribute('src') }; });
  assert.deepEqual(r.o, []); for (const k of ['lesson', 'a', 'b', 'c', 'test', 'slides', 'words', 'key', 'plan']) assert.ok(existsSync(new URL('../../' + r.src.replace(/-[a-z]+\.webp/, '-' + k + '.webp'), import.meta.url)), k); await close();
});

test('every vocabulary topic in the course shows its own picture, not the plain card', async () => {
  const names = ['The Art of Conversation', 'Dos and Don’ts', 'Heal Ourselves', 'Heal the World', 'Success, Ambition and Risk', 'Job Growth Areas in Australia', 'Talking about Change', 'Weddings and Money', 'Mindful Living and Work-Life Balance', 'Sport: What’s Not to Love?', 'Walk and Talk', 'Rethinking Food', 'In the Kitchen', 'In the News', 'Politics and Money', 'Life on the Streets'];
  const { page, close } = await at(V, { course: course((u) => { u.children[0].blocks = names.flatMap((n, i) => topic(i + 1, n, 'Words.')); }) });
  const pics = await page.locator('.tpc').evaluateAll((l) => l.map((x) => (x.querySelector('.tpc-h img') || {}).src || 'plain')); assert.equal(pics.length, names.length);
  assert.deepEqual(names.filter((n, i) => pics[i] === 'plain'), []); assert.equal(new Set(pics).size, names.length); await close();
});
