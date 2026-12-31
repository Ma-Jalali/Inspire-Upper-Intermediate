import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
const course = (list = [['ov', 'Course Overview', 'document'], ['lt', 'Links & Tools', 'link'], ['ws', 'Weekly Schedule', 'calendar']]) => { const c = makeCourse(); c.pages.unshift(...list.map(([id, title, icon]) => ({ id, title, icon, section: 'general', blocks: [{ id: id + 't', type: 'text', text: 'Hello from ' + id }], children: [] }))); return c; };
const home = (page) => page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); });
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.cc')].map((e) => e.innerText.trim()));
const open = (o) => openApp({ width: 390, height: 844, course: course(), ...o });

test('Course has two cards with short names and a big detailed picture; each opens its page', async () => {
  const { page, close } = await open(); await home(page); assert.deepEqual(await names(page), ['Overview', 'Schedule']);
  const r = await page.evaluate(() => [...document.querySelectorAll('.cc')].map((e) => ({ y: e.getBoundingClientRect().top, ico: e.querySelector('svg').getBoundingClientRect().width, parts: e.querySelectorAll('svg path,svg rect,svg circle,svg ellipse').length })));
  assert.equal(r[0].y, r[1].y); assert.ok(r.every((x) => x.ico >= 64 && x.parts >= 20), JSON.stringify(r));
  await page.locator('.cc').nth(1).click(); await page.waitForSelector('.crs'); assert.equal(await page.locator('.crs h1').innerText(), 'Schedule'); assert.equal(await page.locator('.ptb').count(), 0);
  assert.match(await page.locator('.trl').innerText(), /Home\s*Schedule/); await close();
});

test('Links & Tools is a tab inside Overview, and going back leads home', async () => {
  const { page, close } = await open(); await home(page); await page.locator('.cc').first().click(); await page.waitForSelector('.ptb');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ptb button')].map((e) => e.innerText.trim())), ['About the course', 'Links & Tools']);
  assert.ok(await page.getByText('Hello from ov').isVisible());
  await page.locator('.ptb button').nth(1).click(); await page.getByText('Hello from lt').waitFor(); assert.equal(await page.getByText('Hello from ov').count(), 0);
  assert.equal(await page.locator('.crs h1').innerText(), 'Overview'); assert.equal(await page.locator('.ptb [aria-current]').innerText(), 'Links & Tools');
  await page.locator('.page-back').click(); await page.waitForSelector('.cc'); await close();
});

test('without an overview page the links keep their own card, and the teacher sees every page while editing', async () => {
  const a = await open({ course: course([['lt', 'Links & Tools', 'link'], ['ws', 'Our Week', 'calendar']]) }); await home(a.page); assert.deepEqual(await names(a.page), ['Links & Tools', 'Our Week']); await a.close();
  const b = await open(); await b.page.evaluate(() => { editMode = true; selectedTab = 'home'; pageStack = []; render(); }); assert.deepEqual((await names(b.page)).length, 3); await b.close();
});

test('at 360 px and large text the names stay whole and nothing runs off the side', async () => {
  const { page, close } = await open({ width: 360, height: 780, large: true }); await home(page);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cc b')].filter((e) => e.scrollWidth > e.clientWidth || e.offsetHeight > 30).map((e) => e.innerText)), []);
  for (const id of ['', 'ov', 'lt', 'ws']) { await page.evaluate((i) => { pageStack = i ? [i] : []; render(); }, id); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id); }
  await close();
});
