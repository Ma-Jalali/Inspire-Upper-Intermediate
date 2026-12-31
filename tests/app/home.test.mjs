/* Home: hello, what is due, the unit to go on with, then everything else */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, teacherIn, chat } from './harness.mjs';
import { makeCourse, unit } from './course.mjs';
after(stop);
const NAMES = ['A Sense of Identity', 'Heal the World, Heal Ourselves', 'Socialising', 'Working Life', 'Personal Development and Change', 'Money and Weddings', 'Work-Life Balance', 'Health, Fitness and Sport', 'Food for Thought', 'Social Issues'];
const course = (change) => { const c = makeCourse(); c.pages = c.pages.filter((p) => p.section !== 'units').concat(NAMES.map((n, i) => unit(i + 1, n, ['A Taste of Home'], 'Hand in Hand'))); if (change) change(c); return c; };
const now = async (page) => [await page.locator('.hx-now-t > span').innerText(), await page.locator('.hx-now button').innerText()];
const stack = (page) => page.evaluate(() => pageStack.slice());

test('homework comes first and both it and the class unit are on the first screen', async () => {
  const { page, close } = await openApp({ width: 390, height: 844, course: course(), replies: { chat: chat(2) } }); await page.locator('.mbx-row').waitFor();
  assert.equal(await page.locator('h1').innerText(), 'Good evening, Janey'); assert.deepEqual(await now(page), ['Unit 8', 'Start with Vocabulary']);
  const y = await page.evaluate(() => ['.hwh', '.mbx-row', '.hx-now', '.tab-bar'].map((q) => document.querySelector(q).getBoundingClientRect())).then((l) => l.map((b) => [b.top, b.bottom]));
  assert.ok(y[0][0] < y[1][0] && y[1][1] <= y[2][0] && y[2][1] <= y[3][0], JSON.stringify(y)); await close();
});

test('the button opens the first part that is not finished, and Back goes up to the unit', async () => {
  const { page, close } = await openApp({ course: course(), storage: { 'cbh-quiz-scores': { u8vq: [{ c: 1, t: 1 }] } } });
  assert.deepEqual(await now(page), ['Unit 8', 'Continue with Grammar']); await page.locator('.hx-now button').click(); await page.waitForFunction(() => pageStack.length); assert.deepEqual(await stack(page), ['u8', 'u8g']);
  await page.evaluate(() => goHome()); await page.locator('.hx-now').waitFor(); await page.waitForFunction(() => !pageStack.length); await page.locator('.hx-now h2').click(); await page.waitForFunction(() => pageStack.length); assert.deepEqual(await stack(page), ['u8']); await close();
});

test('which unit: the class unit, or the one opened last, or the first; never one that is shut', async () => {
  const a = await openApp({ course: course((c) => { c.pages.find((p) => p.id === 'u8').hidden = true; }) }); assert.equal((await now(a.page))[0], 'Unit 1');
  await a.page.evaluate(() => { recentPages = ['u3r']; render(); }); assert.equal((await now(a.page))[0], 'Unit 3'); await a.close();
  const b = await openApp({ course: course(), profile: null }); assert.equal((await now(b.page))[0], 'Unit 1'); assert.equal(await b.page.locator('h1').innerText(), 'Good evening'); await b.close();
  const c = await openApp({ course: course() }); await c.page.evaluate(() => { state.pages = state.pages.filter((p) => p.section !== 'units'); render(); }); assert.equal(await c.page.locator('.hx-now').count(), 0); await c.close();
});

test('the teacher sees messages and no homework to sign in for', async () => {
  const { page, close } = await openApp({ course: course(), profile: null, storage: teacherIn(), replies: { isTeacher: true, chat: chat(2) } }); await page.locator('.mbx-row').waitFor();
  assert.equal(await page.locator('.hwh').count(), 0); assert.equal(await page.locator('h1').innerText(), 'Good evening, Mark'); assert.equal((await now(page))[1], 'Open unit'); await close();
});

test('everything fits: small phone, large text, a long name, dark, and while the teacher edits', async () => {
  for (const o of [{ width: 360, large: true }, { width: 320 }, { width: 360, dark: true, profile: profileWith({ preferred: 'Alexandrina-Konstantina', hw: hwWith({ unit: 5 }) }) }, { width: 360, edit: 1 }]) {
    const { page, close } = await openApp({ height: 740, course: course(), ...o }); if (o.edit) await page.evaluate(() => { tch = { email: 't' }; editMode = true; render(); });
    const bad = await page.evaluate(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('sideways ' + document.documentElement.scrollWidth);
      document.querySelectorAll('.hx h1,.hx h2,.hx button,.hx .msn-k,.hx .hwh .msn-s,.hx .qa-label,.hx .scn-name').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && (b.right > innerWidth + .5 || b.left < -.5 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')) out.push(e.className + ' ' + e.innerText); }); return out; });
    assert.deepEqual(bad, [], JSON.stringify(o).slice(0, 60)); await close();
  }
});
