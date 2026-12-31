import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
const course = (list = [['ov', 'Course Overview', 'document'], ['lt', 'Links & Tools', 'link'], ['ws', 'Weekly Schedule', 'calendar']]) => { const c = makeCourse(); c.pages.unshift(...list.map(([id, title, icon]) => ({ id, title, icon, section: 'general', blocks: [{ id: id + 't', type: 'text', text: 'Hello from ' + id }], children: [] }))); return c; };
const home = (page) => page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); });
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.ccs .msn-k')].map((e) => e.innerText.trim()));
const open = (o) => openApp({ width: 390, height: 844, course: course(), ...o });

test('Course has two rows like Messages: a name, one line about it, and each opens its page', async () => {
  const { page, close } = await open(); await home(page); assert.deepEqual(await names(page), ['Course Overview', 'Weekly Schedule']);
  const r = await page.evaluate(() => { const m = document.querySelector('.mbx-row, .hwh'), f = (e) => { const s = getComputedStyle(e), k = getComputedStyle(e.querySelector('.msn-k')); return [e.offsetWidth, e.offsetLeft, s.borderRadius, s.backgroundImage, k.fontSize, e.querySelector('.qa-ico').offsetWidth].join(); }; return { like: m && f(m), rows: [...document.querySelectorAll('.ccs .msn-row')].map((e) => ({ y: e.getBoundingClientRect().top, look: f(e), note: e.querySelector('.msn-s').innerText })) }; });
  assert.deepEqual(r.rows.map((x) => x.note), ['How it works', 'What we do from Monday to Friday']); assert.ok(r.rows[1].y > r.rows[0].y + 60); assert.equal(r.rows[0].look, r.rows[1].look); if (r.like) assert.equal(r.rows[0].look, r.like);
  await page.locator('.ccs .msn-row').nth(1).click(); await page.waitForSelector('.crs'); assert.equal(await page.locator('.crs .big-title').innerText(), 'Weekly Schedule'); assert.equal(await page.locator('.crt').count(), 0);
  await close();
});

test('Links & Tools is a tab inside Overview, and going back leads home', async () => {
  const { page, close } = await open(); await home(page); await page.locator('.ccs .msn-row').first().click(); await page.waitForSelector('.crt');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.crt button')].map((e) => e.innerText.trim())), ['Overview', 'Links & Tools']);
  assert.ok(await page.getByText('Hello from ov').isVisible());
  await page.locator('.crt button').nth(1).click(); await page.getByText('Hello from lt').waitFor(); assert.equal(await page.getByText('Hello from ov').count(), 0);
  assert.equal(await page.locator('.crs .big-title').innerText(), 'Course Overview'); assert.equal(await page.locator('.crt [aria-current]').innerText(), 'Links & Tools');
  await page.locator('.page-back').click(); await page.waitForSelector('.ccs'); await close();
});

test('a Course page opens like Sound practice: Back, a large picture, a label, the title, one line and a line drawing', async () => {
  const { page, close } = await open(); const look = () => page.evaluate(() => { const h = document.querySelector('.rv-hero'), q = (s) => h.querySelector(s), z = (s) => { const c = getComputedStyle(q(s)); return [c.fontSize, c.fontWeight, c.color].join(); }; return { back: document.querySelector('.search-back').innerText.trim(), ico: q('.rv-hero-ico').offsetWidth, tile: q('.rv-hero-ico .ri svg').getBoundingClientRect().width, art: q('.hub-art').getBoundingClientRect().width, eye: z('.eyebrow'), title: z('.big-title'), sub: z('.rv-hero-sub'), left: q('.big-title').getBoundingClientRect().left }; });
  await home(page); await page.evaluate(() => openSounds()); await page.waitForSelector('.hk-sound'); const like = await look();
  for (const id of ['ov', 'lt', 'ws']) { await page.evaluate((i) => { selectedTab = 'home'; pageStack = [i]; render(); }, id); await page.waitForSelector('.crs'); assert.deepEqual(await look(), like, id); assert.equal(await page.locator('.crs .eyebrow').innerText().then((x) => x.toLowerCase()), 'course'); }
  await close();
});

test('the two tabs are plain, like Homework and Library: words only, and the page keeps one colour', async () => {
  const { page, close } = await open(); const at = (id) => page.evaluate((i) => { selectedTab = 'home'; pageStack = [i]; render(); const b = document.querySelector('.crt'), on = b.querySelector('[aria-current]'), off = b.querySelector('button:not([aria-current])'), c = (e) => getComputedStyle(e); return { pics: b.querySelectorAll('svg,img,i').length, bar: [c(b).borderRadius, c(b).backgroundColor, b.offsetHeight].join(), h: on.offsetHeight, on: c(on).color, ink: c(document.querySelector('.big-title')).color, off: c(off).color, tile: document.querySelector('.crs .ricon path').getAttribute('fill'), thumb: c(b.querySelector('.crt-th')).backgroundColor }; }, id);
  const a = await at('ov'), b = await at('lt'); assert.deepEqual(a, b); assert.equal(a.pics, 0); assert.ok(a.h >= 44); assert.equal(a.on, a.ink); assert.notEqual(a.on, a.off); await close();
});

test('tapping a tab keeps the size and look of the bar, and the top of the page stays still', async () => {
  const { page, close } = await open({ reducedMotion: 'no-preference' }); await page.evaluate(() => { selectedTab = 'home'; pageStack = ['ov']; render(); }); await page.waitForTimeout(900);
  const look = () => page.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)), b = document.querySelector('.crt'); return { bar: [b.offsetTop, b.offsetWidth, b.offsetHeight, c('.crt').padding, c('.crt').backgroundColor], th: [document.querySelector('.crt-th').offsetWidth, document.querySelector('.crt-th').offsetHeight], btn: [...b.children].slice(1).map((e) => [e.offsetLeft, e.offsetWidth]), seen: ['.crs-top', '.crs', '.crt'].map((s) => [c(s).opacity, c(s).transform].join()) }; });
  const a = await look(); for (const n of [1, 0]) { assert.deepEqual(await page.evaluate((n) => document.querySelectorAll('.crt button')[n].click(), n).then(look), a, 'tab ' + n); await page.waitForTimeout(700); assert.deepEqual(await look(), a); }
  await close();
});

test('in dark mode the pictures are there too, and the top keeps its height when you change tabs', async () => {
  for (const dark of [true, false]) { const { page, close } = await open({ dark, fonts: true }); const tops = [];
    for (const id of ['ov', 'lt']) { await page.evaluate((i) => { selectedTab = 'home'; pageStack = [i]; render(); }, id); await page.waitForSelector('.crs'); tops.push(await page.evaluate(() => document.querySelector('.crt').offsetTop)); assert.ok(await page.evaluate(() => document.querySelector('.crs .rv-hero-ico .ri svg').getBoundingClientRect().width) >= 56, id + dark); }
    assert.equal(tops[0], tops[1]); await close(); }
});

test('without an overview page the links keep their own card, and the teacher sees every page while editing', async () => {
  const a = await open({ course: course([['lt', 'Links & Tools', 'link'], ['ws', 'Our Week', 'calendar']]) }); await home(a.page); assert.deepEqual(await names(a.page), ['Links & Tools', 'Our Week']); await a.page.locator('.ccs .msn-row').first().click(); await a.page.waitForSelector('.crs'); assert.ok(!/undefined/.test(await a.page.evaluate(() => document.querySelector('.crs').outerHTML))); await a.close();
  const b = await open(); await b.page.evaluate(() => { editMode = true; selectedTab = 'home'; pageStack = []; render(); }); assert.deepEqual((await names(b.page)).length, 3); await b.close();
});

test('at 360 px and large text the names stay whole and nothing runs off the side', async () => {
  const { page, close } = await open({ width: 360, height: 780, large: true }); await home(page);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ccs .msn-k, .ccs .msn-s')].filter((e) => e.scrollWidth > e.clientWidth || e.offsetHeight > (e.className === 'msn-k' ? 32 : 48)).map((e) => e.innerText)), []);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.ccs .msn-row')].every((e) => e.getBoundingClientRect().right <= innerWidth - 8)), 'rows stay inside the screen');
  for (const id of ['', 'ov', 'lt', 'ws']) { await page.evaluate((i) => { pageStack = i ? [i] : []; render(); }, id); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id); }
  await close();
});
