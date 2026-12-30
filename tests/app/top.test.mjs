/* A newer iPhone draws its own blur over the top of an app opened from the home screen, down to about 100 points.
   Nothing a student has to read or tap may sit there when a page is open on top of another. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, chat } from './harness.mjs';
after(stop);

const report = (month) => ({ month, seen: true, updated: '2026-12-28T09:00:00Z', data: { first: 'Janey', last: 'Lee', label: month === '2026-12' ? 'December 2026' : 'November 2026', score: 82, levels: [4, 3], skills: ['Speaking', 'Reading'], weeks: [], attendance: 92, strengths: 'teamwork', improve: 'writing', note: 'Good.', teacher: 'Mark' } });
const profile = profileWith({ reports: [report('2026-12'), report('2026-11')] });
const phone = { width: 402, height: 874 }, BLUR = 105;
const iphone = async (over = {}) => {
  const app = await openApp({ profile, ...phone, ...over });
  await app.page.evaluate(() => { document.documentElement.style.setProperty('--sat', '62px'); window.isIOS = () => true; window.isStandalone = () => true; edgeBlurSet(); });
  return app;
};
const top = async (page, sel) => (await page.locator(sel).first().boundingBox()).y;
/* a full page starts right under the clock. The blur is as good as gone 88 points down, so names start there and no lower */
const nearTop = async (page, bar, btn, words) => {
  const b = await page.locator(btn).first().boundingBox(), w = await top(page, words), h = await page.locator(bar).first().boundingBox();
  assert.ok(b.y >= 82 && b.y <= 90, btn + ' is at ' + b.y); assert.ok(b.width >= 44 && b.height >= 44); assert.ok(w >= 84 && w <= 96, words + ' is at ' + w);
  assert.equal(h.y, 0); assert.ok(h.height <= 142, bar + ' is ' + h.height + ' high');
};
const settled = (page) => page.waitForTimeout(700);

test('a report: the arrows, the month and Done are below the blur, and easy to tap', async () => {
  for (const large of [false, true]) {
    const { page, close } = await iphone({ large }); await page.evaluate(() => mrOpen('2026-11')); await settled(page);
    for (const s of ['.mr-head b', '.mr-head .mr-nav', '.mr-head .av-save']) assert.ok(await top(page, s) >= BLUR, s + ' is at ' + await top(page, s));
    for (const b of await page.locator('.mr-head button').all()) { const x = await b.boundingBox(); assert.ok(x.width >= 44 && x.height >= 44); }
    const s = await page.locator('.mr-sheet').boundingBox(); assert.ok(Math.abs(s.y + s.height - 874) < 2);
    await page.locator('.mr-head .av-save').click(); await page.waitForFunction(() => !document.querySelector('.mr-sheet')); await close();
  }
});

test('the other pages that slide up are below it too', async () => {
  const { page, close } = await iphone({ replies: { chat: chat(1), chatSeen: { ok: true }, hw: async () => { await new Promise((r) => setTimeout(r, 3000)); return { status: 400, json: { error: 'x' } }; } } });
  await page.evaluate(() => openAccount()); await page.evaluate(() => acctOpenAvatar()); await settled(page); assert.ok(await top(page, '.av-head button') >= BLUR);
  await page.locator('.av-head .av-x').click(); await page.waitForFunction(() => !document.querySelector('.av-scrim'));
  await page.evaluate(() => acctOpenDetails()); await settled(page); assert.ok(await top(page, '.dt-sheet .av-head button') >= BLUR);
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.av-scrim'));
  await page.evaluate(() => { acctHwOpen('2027-01-12', 1); }); await settled(page); await nearTop(page, '.hw-top', '.hw-x', '.hw-x'); await page.evaluate(() => acctHwClose()); await settled(page);
  await page.evaluate(() => mbxPoll(true)); await page.evaluate(() => mbxOpen()); await settled(page); await nearTop(page, '.mbx-chat .mbx-top', '.mbx-chat .mbx-back', '.mbx-who h2');
  await close();
});

test('only a newer iPhone app held upright gets the extra space', async () => {
  const { page, close } = await openApp({ profile, ...phone }); const on = (ios, app) => page.evaluate(([i, a]) => { window.isIOS = () => i; window.isStandalone = () => a; edgeBlurSet(); return document.documentElement.classList.contains('edge-blur'); }, [ios, app]);
  assert.equal(await on(true, true), true); assert.equal(await on(true, false), false); assert.equal(await on(false, true), false);
  await on(true, true); await page.setViewportSize({ width: 874, height: 402 });
  await page.evaluate(() => document.documentElement.style.setProperty('--sat', '0px')); await page.evaluate(() => mrOpen('2026-11')); await settled(page); assert.ok(await top(page, '.mr-head .av-save') < 60);
  await close();
});
