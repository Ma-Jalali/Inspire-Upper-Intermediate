/* Home: the small details, and what keeps it light to scroll */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeCourse } from './course.mjs';
import { openApp, stop, profileWith, hwWith, teacherIn } from './harness.mjs';
after(stop);
const home = (over = {}) => openApp({ profile: profileWith({ hw: hwWith({ unit: 1 }) }), ...over });

test('a student is taken from the Units heading to this week\'s unit', async () => {
  const { page, close } = await home();
  assert.equal(await page.locator('.scn-now').count(), 1, 'one unit is marked as this week');
  assert.match(await page.locator('.sl-go').innerText(), /Go to Unit 1/);
  await page.locator('.sl-go').click(); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const e = document.activeElement, b = e.getBoundingClientRect(); return { id: e.id, top: b.top, bottom: b.bottom, h: innerHeight, now: !!e.querySelector('.scn-now') }; });
  assert.ok(r.now && r.top >= 0 && r.bottom <= r.h, 'that unit is on the screen and selected');
  await close();
});

test('without this week\'s homework there is no button and no mark', async () => {
  for (const profile of [null, profileWith({ hw: null }), profileWith({ hw: hwWith({ unit: 99 }) })]) {
    const { page, close } = await home({ profile }); assert.equal(await page.locator('.sl-go, .scn-now').count(), 0); await close();
  }
});

test('a unit shows its parts only when it is part-way done', async () => {
  const { page, close } = await home(); assert.equal(await page.locator('.scn-seg').count(), 0, 'nothing started, nothing shown');
  const r = await page.evaluate(() => { const u = unitPages().find((p) => (p.children || []).filter((c) => !isLockedForViewer(c.id)).length > 1); const c = u.children[0]; visitedPages[c.id] = 1; quizScores[(c.blocks.find((b) => b.type === 'quiz') || {}).id] = [{ s: 1 }]; render();
    const s = document.querySelector('#u-' + u.id + ' .scn-seg'); return s && { all: s.children.length, on: s.querySelectorAll('.on').length, says: s.getAttribute('aria-label') }; });
  assert.ok(r, 'a started unit shows its parts'); assert.ok(r.on > 0 && r.on < r.all); assert.match(r.says, /^\d+ of \d+ parts done$/);
  await page.evaluate(() => { unitsDone = unitPages().map((u) => u.id); render(); }); assert.equal(await page.locator('.scn-seg').count(), 0, 'a finished unit shows only its tick');
  await close();
});

test('Home has no blur to work out again while it scrolls, and its loops move finished pictures', async () => {
  const { page, close } = await home({ reducedMotion: 'no-preference' }); await page.waitForTimeout(900);
  const r = await page.evaluate(() => ({
    blur: [...document.querySelectorAll('.hm, .hm *')].filter((e) => /blur/.test(getComputedStyle(e).backdropFilter + getComputedStyle(e).filter)).filter((e) => e.getClientRects().length).map((e) => e.className.baseVal ?? e.className),
    drawn: document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations === Infinity && a.effect.target.closest('.hm') && a.effect.target.ownerSVGElement).length }));
  assert.deepEqual(r, { blur: [], drawn: 0 }); await close();
});

test('nothing is wider than the phone, and no Homework line is cut', async () => {
  for (const o of [{ width: 360 }, { width: 390, large: true }, { width: 320 }, { profile: null, width: 390 }]) {
    const { page, close } = await home(o);
    const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('.hwh .msn-s')].some((e) => e.scrollWidth > e.clientWidth + 1) }));
    assert.deepEqual(r, { wide: 0, cut: false }, JSON.stringify(o.width)); await close();
  }
});

test('in editing, each Course row stays one box with its Delete button inside', async () => {
  const course = makeCourse(); course.pages.push({ id: 'ov', title: 'Course Overview', icon: 'document', section: 'general', blocks: [], children: [] });
  const { page, close } = await home({ storage: teacherIn(), course }); await page.evaluate(() => { editMode = true; render(); });
  await page.waitForTimeout(200); const r = await page.evaluate(() => [...document.querySelectorAll('.ccs .msn-row')].map((e) => !!e.querySelector('.card-del') && !!e.querySelector('.msn-k') && !!e.querySelector('.qa-ico')));
  assert.ok(r.length && r.every(Boolean)); await close();
});
