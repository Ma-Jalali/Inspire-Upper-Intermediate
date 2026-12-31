/* Home: hello, what is due, then everything else. No card that says which part to go on with: MJ does not want one. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, teacherIn, chat } from './harness.mjs';
import { makeCourse, unit } from './course.mjs';
after(stop);
const NAMES = ['A Sense of Identity', 'Heal the World, Heal Ourselves', 'Socialising', 'Working Life', 'Personal Development and Change', 'Money and Weddings', 'Work-Life Balance', 'Health, Fitness and Sport', 'Food for Thought', 'Social Issues'];
const course = (change) => { const c = makeCourse(); c.pages = c.pages.filter((p) => p.section !== 'units').concat(NAMES.map((n, i) => unit(i + 1, n, ['A Taste of Home'], 'Hand in Hand'))); if (change) change(c); return c; };

test('homework comes first, then messages, then practice, and nothing says "Continue with"', async () => {
  const { page, close } = await openApp({ width: 390, height: 844, course: course(), storage: { 'cbh-quiz-scores': { u8vq: [{ c: 1, t: 1 }] } }, replies: { chat: chat(2) } }); await page.locator('.mbx-row').waitFor();
  assert.equal(await page.locator('h1').innerText(), 'Good evening, Janey');
  const y = await page.evaluate(() => ['.hwh', '.mbx-row', '.qa-grid', '.tab-bar'].map((q) => document.querySelector(q).getBoundingClientRect())).then((l) => l.map((b) => [b.top, b.bottom]));
  assert.ok(y[0][0] < y[1][0] && y[1][1] <= y[2][0] && y[2][1] <= y[3][0], JSON.stringify(y)); assert.doesNotMatch(await page.locator('.hx').innerText(), /(Continue|Start) with/); await close();
});

test('the teacher sees messages and no homework to sign in for', async () => {
  const { page, close } = await openApp({ course: course(), profile: null, storage: teacherIn(), replies: { isTeacher: true, chat: chat(2) } }); await page.locator('.mbx-row').waitFor();
  assert.equal(await page.locator('.hwh').count(), 0); assert.equal(await page.locator('h1').innerText(), 'Good evening, Mark'); await close();
});

test('everything fits: small phone, large text, a long name, dark, and while the teacher edits', async () => {
  for (const o of [{ width: 360, large: true }, { width: 320 }, { width: 360, dark: true, profile: profileWith({ preferred: 'Alexandrina-Konstantina', hw: hwWith({ unit: 5 }) }) }, { width: 360, edit: 1 }]) {
    const { page, close } = await openApp({ height: 740, course: course(), ...o }); if (o.edit) await page.evaluate(() => { tch = { email: 't' }; editMode = true; render(); });
    const bad = await page.evaluate(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('sideways ' + document.documentElement.scrollWidth);
      document.querySelectorAll('.hx h1,.hx h2,.hx button,.hx .msn-k,.hx .hwh .msn-s,.hx .qa-label,.hx .scn-name').forEach((e) => { const b = e.getBoundingClientRect(); if (b.width && (b.right > innerWidth + .5 || b.left < -.5 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')) out.push(e.className + ' ' + e.innerText); }); return out; });
    assert.deepEqual(bad, [], JSON.stringify(o).slice(0, 60)); await close();
  }
});
