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

test('a unit opens with its own picture and its parts come first, in order', async () => {
  const { page, close } = await at(['u8']);
  assert.match(await page.locator('.uhd img').getAttribute('src'), /sport\.webp/); assert.match(await page.locator('.uhd').innerText(), /Unit 8[\s\S]*Health, Fitness and Sport[\s\S]*4 parts/);
  assert.deepEqual(await parts(page).locator('.prt-name').allInnerTexts(), ['Vocabulary', 'Grammar', 'Extra Reading', 'Songs']); assert.deepEqual(await parts(page).locator('.prt-no').allInnerTexts(), ['1', '2', '3', '4']);
  assert.match(await parts(page).nth(0).innerText(), /2 word groups/); assert.match(await parts(page).nth(2).innerText(), /2 stories/); assert.match(await parts(page).nth(3).innerText(), /5 songs/);
  assert.doesNotMatch(await page.locator('.prt-list').innerText(), /section/);
  assert.equal(await page.evaluate(() => { const p = document.querySelector('.prt-list'), o = [...document.querySelectorAll('.toggle-head')].find((x) => /Overview/.test(x.textContent)); return !!(p.compareDocumentPosition(o) & 4); }), true);
  assert.equal(await page.locator('.breadcrumb').count(), 0);
  await close();
});

test('one part says where to start, then where to go on', async () => {
  const { page, close } = await at(['u8']); const chips = () => page.locator('.prt-list .prt').evaluateAll((l) => l.map((x) => (x.querySelector('.prt-go') || {}).textContent || (x.querySelector('.prt-ok') ? 'ok' : '')));
  assert.deepEqual(await chips(), ['Start here', '', '', '']);
  await page.evaluate(() => { ['u8vq', 'u8waq', 'u8wbq'].forEach((q) => { quizScores[q] = [{ c: 1, t: 1 }]; }); render(); }); assert.deepEqual(await chips(), ['ok', 'Next', '', '']); assert.match(await page.locator('.uhd').innerText(), /1 of 4 done/);
  await page.evaluate(() => toggleUnitDone('u8')); assert.deepEqual(await chips(), ['ok', 'ok', 'ok', 'ok']);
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

test('the end of a page leads to the next one', async () => {
  const { page, close } = await at(['u8', 'u8v', 'u8wa']); const next = page.locator('.nxp .prt');
  assert.equal(await page.locator('.ptb [aria-current]').innerText(), 'Vocabulary'); assert.match(await next.innerText(), /Walk and Talk/);
  await next.click(); assert.equal(await stack(page, ['u8', 'u8v', 'u8wb']), true); assert.match(await next.innerText(), /Grammar/);
  await next.click(); assert.equal(await stack(page, ['u8', 'u8g']), true); assert.match(await next.innerText(), /Extra Reading/);
  await next.click(); await stack(page, ['u8', 'u8r']); await next.click(); await stack(page, ['u8', 'u8s']); assert.match(await next.innerText(), /Food for Thought[\s\S]*Unit 9/);
  await next.click(); assert.equal(await stack(page, ['u9']), true);
  await close();
});

test('a hidden part stays shut everywhere and Next skips it', async () => {
  const { page, close } = await at(['u8'], { course: course((u) => { u.children[1].hidden = true; }) });
  assert.match(await parts(page).nth(1).innerText(), /Opens soon/); await parts(page).nth(1).click(); assert.equal(await stack(page, ['u8']), true);
  await parts(page).nth(0).click(); await stack(page, ['u8', 'u8v']); assert.deepEqual(await page.locator('.ptb button').allInnerTexts(), ['Vocabulary', 'Reading', 'Songs']); assert.match(await page.locator('.nxp').innerText(), /Extra Reading/);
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
      document.querySelectorAll('.ptb button,.prt,.und').forEach((b) => { if (b.offsetHeight < 44) out.push('low ' + b.className); });
      document.querySelectorAll('.uhd-name,.prt-name,.prt-sub,.prt-go,.ptb span').forEach((t) => { t.style.overflowWrap = 'normal'; if (t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).display !== 'inline') out.push('cut ' + t.className + ' ' + t.textContent); if (parseFloat(getComputedStyle(t).fontSize) < 12.5) out.push('small ' + t.textContent); });
      return out; });
    assert.deepEqual([s.join(), bad], [s.join(), []]); await close();
  }
});
