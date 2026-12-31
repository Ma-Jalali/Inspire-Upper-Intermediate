import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
const course = () => { const c = makeCourse(); c.pages.unshift(...[['ov', 'Course Overview', 'document'], ['lt', 'Links & Tools', 'link'], ['ws', 'Weekly Schedule', 'calendar']].map(([id, title, icon]) => ({ id, title, icon, section: 'general', blocks: [{ id: id + 't', type: 'text', text: 'Hello' }], children: [] }))); return c; };

test('the Course cards are coloured pictures with only a name, and they open their pages', async () => {
  const { page, close } = await openApp({ width: 390, height: 844, course: course() });
  await page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cc')].map((e) => e.innerText.trim())), ['Course Overview', 'Links & Tools', 'Weekly Schedule']);
  const r = await page.evaluate(() => [...document.querySelectorAll('.cc')].map((e) => { const b = e.getBoundingClientRect(), i = e.querySelector('svg').getBoundingClientRect(); return { top: b.top, h: b.height, ico: i.width, bg: getComputedStyle(e).backgroundImage }; }));
  assert.equal(new Set(r.map((x) => x.top)).size, 1); assert.equal(new Set(r.map((x) => x.bg)).size, 3); assert.ok(r.every((x) => x.ico >= 72 && x.h >= 130 && x.h <= 180), JSON.stringify(r));
  await page.locator('.cc').nth(2).click(); assert.equal(await page.evaluate(() => pageStack[pageStack.length - 1]), 'ws'); await close();
});

test('at 360 px and large text the names stay whole and nothing runs off the side or stands alone', async () => {
  const { page, close } = await openApp({ width: 360, height: 780, large: true, course: course() });
  await page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cc b')].filter((e) => e.scrollWidth > e.clientWidth || e.getClientRects().length > 1).map((e) => e.innerText)), []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelectorAll('.cc')[2].offsetWidth > innerWidth * .6)); await close();
});
