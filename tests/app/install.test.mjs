import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
after(stop);

const home = (page) => page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); });
const next = (page) => page.evaluate(() => { const n = document.querySelector('.hero-card').nextElementSibling; return n ? n.className : ''; });
const cards = (page) => page.locator('.ins-card').count();
const iphone = (page) => page.evaluate(() => { window.isIOS = () => true; });

test('iPhone in the browser: Get the app is right under the banner, once, and shows the steps', async () => {
  const { page, close } = await openApp(); await iphone(page); await home(page);
  assert.equal(await next(page), 'ins-card'); assert.equal(await cards(page), 1);
  for (const s of ['.ins-go', '.ins-x']) { const b = await page.locator(s).boundingBox(); assert.ok(b.height >= 44 && b.width >= 44, s); }
  await page.locator('.ins-go').click(); assert.match(await page.locator('.ins-steps').innerText(), /Add to Home Screen/);
  await close();
});

test('Android that can install: right under the banner, and Install opens the phone’s own question', async () => {
  const { page, close } = await openApp(); await home(page);
  await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.asked = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  assert.equal(await next(page), 'ins-card'); assert.equal(await cards(page), 1);
  await page.locator('.ins-go').click(); await page.waitForFunction(() => window.asked === 1 && !document.querySelector('.ins-card')); await close();
});

test('opened from the home screen: no card', async () => {
  const { page, close } = await openApp(); await iphone(page); await page.evaluate(() => { window.isStandalone = () => true; }); await home(page);
  assert.equal(await cards(page), 0); await close();
});

test('the cross hides it', async () => {
  const { page, close } = await openApp(); await iphone(page); await home(page); await page.locator('.ins-x').click();
  assert.equal(await cards(page), 0); await home(page); assert.equal(await cards(page), 0); await close();
});
