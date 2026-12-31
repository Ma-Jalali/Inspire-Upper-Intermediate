import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
const t = (id, text) => ({ id, type: 'text', text }), h = (id, text) => ({ id, type: 'heading', level: 3, text });
const tog = (id, title, blocks, extra) => ({ id, type: 'toggle', title, open: false, blocks, ...extra });
const word = (id, w, d) => t(id, `<b>${w}</b>: ${d}<br><b>Common phrases:</b> ${w} one · ${w} two<br><i>We ${w} it.</i>`);
const lesson = (extra) => tog('L', '📘 Lesson', [
  t('goal', '<b>By the end of this lesson, you can:</b><br>✓ choose the right verb<br>✓ make nouns<br><br>Read each section below.'),
  h('h1', '📏 Big changes'), word('w1', 'transform', 'to change <b>completely</b>'), word('w2', 'modify', 'to change a little'), t('w3', '<b>alter</b> (+ noun): to change a part<br><i>He altered it.</i>'),
  h('h2', '🧭 Which one?'), { id: 'tb', type: 'table', headers: ['Ask yourself', 'Use', 'Example'], rows: [['Is it always true?', '🔵 zero', 'If you heat ice, it melts.'], ['Is it one situation?', '🟢 first', 'If I finish, I’ll call.']] },
  { id: 'tc', type: 'table', headers: ['Compare', '🔵 will', '🟢 be going to'], rows: [['When?', 'Right now', 'Before'], ['Example', 'I’ll go.', 'I’m going to go.']] },
  h('h3', '🔍 Meet the forms'), ...['WILL', 'BE GOING TO', 'MIGHT'].map((n, i) => ({ id: 'c' + i, type: 'callout', emoji: '🔵', color: 'bn-t-blue', text: `<b>${n}</b>: meaning ${i}<br><b>Form:</b> ${n.toLowerCase()} + base verb<br>• <b>Offer:</b> “Example ${i}.”<br>• <b>Plan:</b> “Second ${i}.”` })),
  { id: 'jt', type: 'table', headers: ['Step', 'What happens', 'Key words'], rows: [['1 🔍', 'You see it', 'vacancy'], ['2 ✉️', 'You apply', 'CV'], ['3 🤝', 'You start', 'contract']] },
  { id: 'wo', type: 'callout', emoji: '⚠️', color: 'bn-t-grey', text: '<b>Watch out! Common mistakes</b><br>❌ <i>Where you live?</i><br>✅ <i>Where do you live?</i><br><br>❌ <i>She work.</i><br>✅ <i>She works.</i> (he/she)' },
  { id: 'ex', type: 'callout', emoji: '🔑', color: 'bn-t-yellow', text: '<b>Exam tip:</b> use both.' }], extra);
const course = (change) => { const c = makeCourse(), u = c.pages.find((p) => p.id === 'u8'); u.children[0].blocks = [h('g1', 'Group 1 – Talking about Change'), t('g1t', 'Eight verbs.'), lesson(), tog('P', '✏️ Practice A: Words', [t('pp', 'Do it.')])]; if (change) change(u, c); return c; };
const at = async (stack, o = {}, c) => { const a = await openApp({ width: 390, height: 844, course: c || course(), ...o }); await a.page.evaluate((s) => { selectedTab = 'home'; pageStack = s; render(); }, stack); return a; };
const V = ['u8', 'u8v'], openLesson = async (page) => { await page.locator('.stp .toggle-head').first().click(); await page.waitForSelector('.tk-les'); };

test('a lesson is a short list of sections; the first one is open', async () => {
  const { page, close } = await at(V); await openLesson(page);
  const s = page.locator('.tk-les > .tk-i'); assert.deepEqual(await s.locator('> .tk-h .tk-t b').allInnerTexts(), ['Big changes', 'Which one?', 'Meet the forms', 'Common mistakes and exam tip']);
  assert.equal(await s.locator('> .tk-p:visible').count(), 1); assert.match(await page.locator('.tk-goal').innerText(), /By the end[\s\S]*choose the right verb/); assert.equal(await page.locator('.tk-goal li').count(), 2);
  await s.nth(2).locator('> .tk-h').click(); assert.equal(await s.nth(0).locator('> .tk-p').isVisible(), true); assert.equal(await s.nth(2).locator('> .tk-h').getAttribute('aria-expanded'), 'true');
  const y = await s.nth(2).evaluate((e) => e.getBoundingClientRect().top); assert.ok(y > 0 && y < 800, 'the tapped heading stays on the screen: ' + y);
  await close();
});

test('words stand down the side, without flip cards', async () => {
  const { page, close } = await at(V); await openLesson(page); const g = page.locator('.tk-g').first();
  assert.deepEqual((await g.locator('.tk-rail button').allInnerTexts()).map((x) => x.trim()), ['transform', 'modify', 'alter']); const [r, p] = await g.evaluate((e) => ['.tk-rail', '.tk-pans'].map((s) => e.querySelector(s).getBoundingClientRect().left)); assert.ok(p > r + 60, 'side by side');
  assert.match(await g.locator('.tk-p:visible').innerText(), /to change completely/); await g.locator('.tk-rail button').nth(2).click(); assert.match(await g.locator('.tk-p:visible').innerText(), /\+ noun[\s\S]*to change a part[\s\S]*He altered it/);
  assert.equal(await page.locator('.tk-sw,.tk-f').count(), 0);
  await close();
});

test('the side list uses short forms; the word itself is written in full', async () => {
  const { page, close } = await at(V);
  const short = { 'give someone a compliment': 'give sb a compliment', 'put somebody at ease': 'put sb at ease', 'put something on hold': 'put sth on hold', 'take something personally': 'take sth personally', 'get (someone) down': 'get sb down', 'hit it off (with someone)': 'hit it off', 'to deny (sb sth)': 'deny', 'soft on (sth)': 'soft on',
    'a first impression': 'first impression', '(a) concern': 'concern', 'a (water) shortage': 'shortage', 'to make a (huge) difference': 'make a difference', 'take (back) control (of)': 'take control', 'a heavy workload / a light workload': 'heavy / light workload', 'set a goal / achieve a goal': 'set / achieve a goal', 'the day shift / the night shift': 'day / night shift',
    'clock in / clock out': 'clock in / out', 'full-time / part-time': 'full-time / part-time', 'a hen’s night · a buck’s night': 'hen’s / buck’s night', 'a bridesmaid · the maid of honour': 'bridesmaid / maid of honour', 'accept / turn down an offer': 'accept / turn down an offer', 'the bride and the groom': 'bride and groom', 'chat': 'chat', 'stress that…': 'stress that…', 'at the expense of': 'at the expense of' };
  assert.deepEqual(await page.evaluate((l) => l.map(tkShort), Object.keys(short)), Object.values(short));
  assert.deepEqual(await page.evaluate(() => ['give someone a <b>compliment</b>', 'someone’s idea', 'to deny (sb sth)', 'soft on (sth)', 'Someone else'].map(tkFull)), ['give somebody a <b>compliment</b>', 'somebody’s idea', 'to deny (somebody something)', 'soft on (something)', 'Somebody else']);
  await close();
  const c = course((u) => { u.children[0].blocks[2].blocks = [word('x1', 'give someone a compliment', 'to say something nice about someone'), word('x2', 'listen enthusiastically', 'to listen with interest'), word('x3', 'judgemental', 'quick to criticise')]; });
  for (const width of [390, 360]) { const a = await at(V, { width, fonts: true }, c), p = a.page; await p.locator('.stp .toggle-head').first().click(); await p.evaluate(() => document.fonts.ready); const g = p.locator('.tk-g').first(), b = g.locator('.tk-rail button');
    assert.equal((await b.first().innerText()).trim(), 'give sb a compliment'); assert.equal(await b.first().getAttribute('aria-label'), 'give somebody a compliment');
    const card = await g.locator('.tk-p:visible').innerText(); assert.match(card, /give somebody a compliment/); assert.match(card, /nice about somebody/); assert.doesNotMatch(card, /someone|\bsb\b/); assert.equal(await g.locator('.tk-say').first().getAttribute('data-w'), 'give somebody a compliment');
    const m = await g.evaluate((e) => { const r = e.querySelector('.tk-rail'), n = e.querySelector('.tk-pans'), t = e.querySelector('.tk-side'); return { share: n.offsetWidth / t.offsetWidth, cut: [...r.querySelectorAll('span')].some((x) => x.scrollWidth > x.clientWidth + 1), low: [...r.children].some((x) => x.offsetHeight < 44), hy: getComputedStyle(r.querySelector('button')).hyphens, broken: [...r.querySelectorAll('span')].some((x) => { const n = x.firstChild; return [...n.data.matchAll(/\S+/g)].some((w) => { const q = document.createRange(); q.setStart(n, w.index); q.setEnd(n, w.index + w[0].length); return q.getClientRects().length > 1; }); }) }; });
    assert.ok(m.share > 0.54, 'room for the meaning: ' + m.share); assert.equal(m.cut, false); assert.equal(m.broken, false, 'no word is broken over two lines'); assert.equal(m.low, false); assert.notEqual(m.hy, 'auto'); await a.close(); }
});

test('tables, rules and mistakes each get the tool that suits them', async () => {
  const { page, close } = await at(V); await openLesson(page); const s = page.locator('.tk-les > .tk-i');
  await s.nth(1).locator('> .tk-h').click(); const q = s.nth(1).locator('.tk-ask .tk-i'); assert.equal(await q.count(), 2); await q.nth(1).locator('.tk-h').click(); assert.match(await q.nth(1).innerText(), /first[\s\S]*If I finish/);
  const c = s.nth(1).locator('.tk-vs'); assert.deepEqual(await c.locator('.tk-vh').allInnerTexts(), ['will', 'be going to']); assert.match(await c.innerText(), /When\?[\s\S]*Right now[\s\S]*Before/);
  await s.nth(2).locator('> .tk-h').click(); const tabs = s.nth(2).locator('.tk-bar button'); assert.deepEqual((await tabs.allInnerTexts()).map((x) => x.trim()), ['Will', 'Be going to', 'Might']); await tabs.nth(1).click(); assert.match(await s.nth(2).locator('.tk-across .tk-p:visible').innerText(), /be going to \+ base verb[\s\S]*Offer[\s\S]*Example 1/);
  assert.equal(await s.nth(2).locator('.tk-time .tk-e').count(), 3);
  await s.nth(3).locator('> .tk-h').click(); const m = s.nth(3).locator('.tk-fix'); assert.equal(await m.count(), 2); assert.match(await m.first().innerText(), /Where you live\?/); assert.equal(await m.first().locator('.tk-ok').isVisible(), false); await m.first().locator('button').click(); assert.equal(await m.first().locator('.tk-ok').isVisible(), true);
  await close();
});

test('a found word opens the section it is in', async () => {
  const { page, close } = await at(V); await page.evaluate(() => openFromSearchBlock('u8v', 'c2')); await page.waitForFunction(() => { const e = document.querySelector('[data-bid="c2"]'); return e && e.offsetParent && e.getBoundingClientRect().height > 20; }, null, { timeout: 4000 }); await close();
});

test('a story opens a few paragraphs at a time and remembers the place', async () => {
  const c = course((u) => { const p = (n) => `<p>Paragraph ${n} ${'word '.repeat(70)}</p><p><br></p>`; u.children[2].blocks[0].blocks[0].blocks[0].text = [1, 2, 3, 4, 5, 6].map(p).join(''); });
  const { page, close } = await at(['u8', 'u8r'], {}, c); await page.evaluate(() => openReading('u8s1')); await page.waitForSelector('.tk-keep'); const seen = () => page.evaluate(() => [1, 2, 3, 4, 5, 6].filter((n) => [...document.querySelectorAll('#rdBody .tl')].some((e) => e.textContent.startsWith('Paragraph ' + n) && e.offsetParent)));
  assert.deepEqual(await seen(), [1, 2]); assert.doesNotMatch(await page.locator('.tk-keep').innerText(), /\d/); await page.locator('.tk-keep .k').click(); assert.deepEqual(await seen(), [1, 2, 3, 4]);
  await page.evaluate(() => { readingSetTab(1); readingSetTab(0); }); assert.deepEqual(await seen(), [1, 2, 3, 4]); await page.locator('.tk-keep .a').click(); assert.deepEqual(await seen(), [1, 2, 3, 4, 5, 6]); assert.equal(await page.locator('.tk-keep').count(), 0); await close();
});

test('the teacher adds a tool, and shows it another way without losing words', async () => {
  const { page, close } = await at(V); await page.evaluate(() => { editMode = true; persist = async () => {}; render(); addBlockTo('ROOT', 'tk-acc'); });
  const id = await page.evaluate(() => { const b = currentPage().blocks.slice(-1)[0]; b.blocks.forEach((p, i) => { p.title = 'Name ' + i; p.blocks = [{ id: 'z' + i, type: 'text', text: 'Body ' + i }]; }); render(); return b.id; });
  assert.equal(await page.evaluate((i) => findBlockNode(currentPage().blocks, i).show, id), 'acc'); const pick = page.locator(`[data-tabs="${id}"] .tk-pick button`); assert.equal(await pick.count(), 9);
  for (const [k, sel] of [['acc', '.tk-acc .tk-i'], ['side', '.tk-side .tk-rail button'], ['', '.tk-bar button,.tab-pill'], ['card', '.tk-card .tk-c'], ['flip', '.tk-f'], ['step', '.tk-step .tk-e'], ['time', '.tk-time .tk-e'], ['num', '.tk-num .tk-c'], ['more', '.tk-more']]) {
    await page.evaluate(([i, x]) => { editMode = true; tkShowAs(i, x); editMode = false; render(); }, [id, k]); const r = page.locator(`[data-bid="${id}"]`); assert.equal(await r.locator(sel).count(), k === 'more' ? 1 : 3, k); assert.match(await r.evaluate((e) => e.textContent), /Name 0[\s\S]*Body 0/, k); }
  await page.evaluate(() => { findBlockNode(currentPage().blocks, 'L').plain = true; render(); toggleOpen('L'); }); assert.equal(await page.locator('.tk-les').count(), 0); await close();
});

test('nothing scrolls sideways or gets too small to tap', async () => {
  for (const o of [{ width: 360 }, { width: 360, large: true, dark: true }]) { const { page, close } = await at(V, o); await openLesson(page);
    for (let i = 0; i < 4; i++) { if (i) await page.locator('.tk-les > .tk-i > .tk-h').nth(i).click(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'section ' + i);
      const small = await page.evaluate(() => [...document.querySelectorAll('.tk-les button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.className + b.textContent)); assert.deepEqual(small, []); const cut = await page.evaluate(() => [...document.querySelectorAll('.tk-les *')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && !e.matches('.tk-bar,button,b,i,span,mark') && getComputedStyle(e).display !== 'inline').map((e) => e.className)); assert.deepEqual(cut, []); }
    await close(); }
});

test('a title with a number of words is shown without the number', async () => {
  const { page, close } = await openApp({ course: course() });
  assert.deepEqual(await page.evaluate(() => ['13 high-impact words and phrases', '02 Getting Up', '3 types of question'].map(tkNoCount)), ['High-impact words and phrases', '02 Getting Up', '3 types of question']);
  assert.equal(await page.evaluate(() => stepInfo({ id: 'x', title: '✨ 13 high-impact words and phrases', blocks: [] }, true).name), 'High-impact words and phrases'); await close();
});
