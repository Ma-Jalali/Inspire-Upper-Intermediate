import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
const course = (change) => { const c = makeCourse(); const u = c.pages.find((p) => p.id === 'u8');
  u.blocks = [{ id: 'ov', type: 'toggle', title: 'Unit 8 Overview', open: false, blocks: [] }];
  u.children[0].childLabel = 'Choose a word group'; u.children[0].children = [['u8wa', 'Sport: What’s Not to Love?'], ['u8wb', 'Walk and Talk']].map(([id, title]) => ({ id, title, icon: 'heart', children: [], blocks: [{ id: id + 'q', type: 'quiz', title: 'Quiz', questions: [] }] }));
  if (change) change(u, c); return c; };
const at = async (stack, o = {}) => { const a = await openApp({ width: 390, height: 844, course: course(), ...o }); await a.page.evaluate((s) => { selectedTab = 'home'; pageStack = s; render(); }, stack); return a; };
const stack = (page, want) => page.waitForFunction((w) => pageStack.join() === w, want.join(), { timeout: 4000 }).then(() => true, () => page.evaluate(() => pageStack.join()));
const parts = (page) => page.locator('.prt-list .prt');

test('a unit opens with its own picture says what it is about, then shows its parts in order', async () => {
  const { page, close } = await at(['u8']);
  assert.match(await page.locator('.uhd img').getAttribute('src'), /sport\.webp/); assert.match(await page.locator('.uhd').innerText(), /Unit 8[\s\S]*Health, Fitness and Sport/);
  assert.deepEqual(await parts(page).locator('.prt-name').allInnerTexts(), ['Vocabulary', 'Grammar', 'Extra Reading', 'Songs']); assert.deepEqual(await parts(page).locator('.prt-no').allInnerTexts(), ['1', '2', '3', '4']);
  assert.deepEqual((await parts(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['1 Vocabulary', '2 Grammar', '3 Extra Reading', '4 Songs']);   /* no numbers of words, quizzes or songs */
  assert.doesNotMatch(await page.locator('.prt-list').innerText(), /section/);
  assert.equal(await page.evaluate(() => { const p = document.querySelector('.prt-list'), o = document.querySelector('.abu .stp'); return !!(o.compareDocumentPosition(p) & 4); }), true);
  assert.equal(await page.locator('.breadcrumb').count(), 0);
  await close();
});

test('a finished part has a tick, and nothing tells you what to do next', async () => {
  const { page, close } = await at(['u8']); const ticks = () => parts(page).evaluateAll((l) => l.map((x) => !!x.querySelector('.prt-ok')));
  assert.deepEqual(await ticks(), [false, false, false, false]);
  await page.evaluate(() => { ['u8vq', 'u8waq', 'u8wbq'].forEach((q) => { quizScores[q] = [{ c: 1, t: 1 }]; }); render(); }); assert.deepEqual(await ticks(), [true, false, false, false]); assert.equal(await page.locator('.scn-bar,.und').count(), 0);
  assert.doesNotMatch(await page.locator('#app').innerText(), /\bNext\b|Start here|\d+ (words|quiz|songs|stories|parts|word groups)/);
  await page.evaluate(() => { unitsDone = ['u8']; render(); }); assert.deepEqual(await ticks(), [true, true, true, true]);
  await close();
});

test('inside a part, one tap goes to any other part, and Back still goes to the unit', async () => {
  const { page, close } = await at(['u8', 'u8v']); const tabs = page.locator('.ptb button');
  assert.deepEqual(await tabs.allInnerTexts(), ['Vocabulary', 'Grammar', 'Reading', 'Songs']); assert.equal(await page.locator('.ptb [aria-current]').innerText(), 'Vocabulary');
  await tabs.nth(1).click(); assert.equal(await stack(page, ['u8', 'u8g']), true); assert.equal(await page.locator('.ptb [aria-current]').innerText(), 'Grammar');
  await tabs.nth(3).click(); assert.equal(await stack(page, ['u8', 'u8s']), true); assert.equal(await page.locator('.ptb button').count(), 4);
  await page.locator('.page-back').click(); assert.equal(await stack(page, ['u8']), true);
  await close();
});

test('the end of a page has no way on; the line at the top says where you are and goes back', async () => {
  const { page, close } = await at(['u8', 'u8v', 'u8wa']); const path = page.locator('.trl');
  assert.deepEqual(await path.locator('button,b').allInnerTexts(), ['Unit 8', 'Vocabulary', await page.locator('.uhd-name').innerText()]);
  for (const s of [['u8', 'u8v', 'u8wa'], ['u8', 'u8g'], ['u8', 'u8r'], ['u8', 'u8s']]) { await page.evaluate((x) => { pageStack = x; render(); }, s); assert.doesNotMatch(await page.locator('#app').innerText(), /\bNext\b|Unit 9/, s.join()); assert.equal(await page.locator('.nxp').count(), 0); }
  await page.evaluate(() => { pageStack = ['u8', 'u8v', 'u8wa']; render(); }); await path.locator('button').nth(1).click(); assert.equal(await stack(page, ['u8', 'u8v']), true); await path.locator('button').first().click(); assert.equal(await stack(page, ['u8']), true);
  await path.locator('button').first().click(); await page.waitForFunction(() => !pageStack.length); await close();
});

test('a hidden part stays shut everywhere', async () => {
  const { page, close } = await at(['u8'], { course: course((u) => { u.children[1].hidden = true; }) });
  assert.match(await parts(page).nth(1).innerText(), /Opens soon/); await parts(page).nth(1).click(); assert.equal(await stack(page, ['u8']), true);
  await parts(page).nth(0).click(); await stack(page, ['u8', 'u8v']); assert.deepEqual(await page.locator('.ptb button').allInnerTexts(), ['Vocabulary', 'Reading', 'Songs']);
  await close();
});

test('the teacher can still edit: titles, notes above the parts, delete buttons', async () => {
  const { page, close } = await at(['u8']); await page.evaluate(() => { editMode = true; render(); });
  assert.equal(await page.locator('.page-title[contenteditable="true"]').count(), 1); assert.equal(await page.locator('.prt-list .card-del').count(), 4); await close();
});

test('every part has its picture; nothing is cut off or too small to tap', async () => {
  for (const o of [{ width: 360 }, { width: 360, large: true }, { width: 390, dark: true }]) for (const s of [['u8'], ['u8', 'u8v'], ['u8', 'u8v', 'u8wa'], ['u8', 'u8s']]) {
    const { page, close } = await at(s, o);
    const bad = await page.evaluate(async () => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('sideways');
      const im = [...document.querySelectorAll('.uhd img,.prt img,.ptb img')]; for (const i of im) { i.loading = 'eager'; await i.decode().catch(() => out.push('no picture ' + i.src)); }
      document.querySelectorAll('.ptb button,.prt').forEach((b) => { if (b.offsetHeight < 44) out.push('low ' + b.className); });
      document.querySelectorAll('.uhd-name,.prt-name,.prt-sub,.ptb span').forEach((t) => { t.style.overflowWrap = 'normal'; if (t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).display !== 'inline') out.push('cut ' + t.className + ' ' + t.textContent); if (parseFloat(getComputedStyle(t).fontSize) < 12.5) out.push('small ' + t.textContent); });
      return out; });
    assert.deepEqual([s.join(), bad], [s.join(), []]); await close();
  }
});

test('the part cards are slim, and a tick never covers the picture', async () => {
  const { page, close } = await at(['u8']); await page.evaluate(() => { unitsDone = ['u8']; render(); }); await page.waitForTimeout(700);
  for (const c of await parts(page).evaluateAll((l) => l.map((x) => { const t = x.querySelector('.prt-ok').getBoundingClientRect(), n = x.querySelector('.prt-name').getBoundingClientRect(); return { h: x.offsetHeight, left: t.right <= n.left }; }))) { assert.ok(c.h <= 70 && c.h >= 60, 'height ' + c.h); assert.ok(c.left); }
  await close();
});

test('a unit is finished by itself when all its parts are done', async () => {
  const { page, close } = await at(['u8']); assert.deepEqual(await page.evaluate(() => [isUnitDone('u8'), doneUnits()]), [false, 0]);
  await page.evaluate(() => { const u = findPage(state.pages, 'u8'); u.children.forEach((c) => { visitedPages[c.id] = 1; const q = quizIdsIn(c.blocks); (c.children || []).forEach((k) => quizIdsIn(k.blocks, q)); q.forEach((id) => { quizScores[id] = [{ c: 1, t: 1 }]; }); if (!c.blocks.length && !q.length) c.hidden = true; }); render(); });
  assert.deepEqual(await page.evaluate(() => [isUnitDone('u8'), doneUnits()]), [true, 1]); assert.match(await page.locator('.uhd').innerText(), /Finished/);
  await close();
});

test('the picture at the top of a unit or a part is a slim banner', async () => {
  const { page, close } = await at(['u8']); const high = () => page.locator('.uhd').evaluate((x) => x.offsetHeight);
  assert.ok(await high() <= 140, 'unit ' + await high()); await page.evaluate(() => { pageStack = ['u8', 'u8g']; render(); }); assert.ok(await high() <= 116, 'part ' + await high());
  await close();
});
