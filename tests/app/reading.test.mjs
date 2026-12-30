/* Lesson text and Extra Reading: how it looks on a phone */
import test from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
test.after(stop);

const look = (page, sel) => page.evaluate((s) => { const c = getComputedStyle(document.querySelector(s)); return { size: parseFloat(c.fontSize), weight: +c.fontWeight, align: c.textAlign }; }, sel);

test('ordinary lesson text is not bold and not centred', async () => {
  const { page, close } = await openApp({ width: 390, height: 844 });
  await page.evaluate(() => { openPage('u8v'); }); await page.locator('.b-text-view .tl').first().waitFor();
  const l = await look(page, '.b-text-view .tl');
  assert.equal(l.weight, 400); assert.ok(l.align === 'start' || l.align === 'left', l.align); assert.ok(l.size >= 15.5, 'size ' + l.size);
  await close();
});
