import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
after(stop);

const home = (page) => page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); });
const first = (page) => page.evaluate(() => { const e = document.querySelector('#app .app-scroll > *'), b = e.getBoundingClientRect(); return { cls: e.classList[0], top: Math.round(b.top + scrollY), left: Math.round(b.left), gap: Math.round(innerWidth - b.right) }; });
const BAR = { cls: 'ins-bar', top: 0, left: 0, gap: 0 };
const cards = (page) => page.locator('.ins-bar').count();
const iphone = (page) => page.evaluate(() => { window.isIOS = () => true; });

test('iPhone in the browser: Get the app is a bar at the very top, once, and shows the steps', async () => {
  const { page, close } = await openApp(); await iphone(page); await home(page);
  assert.deepEqual(await first(page), BAR); assert.equal(await cards(page), 1);
  for (const s of ['.ins-go', '.ins-x']) { const b = await page.locator(s).boundingBox(); assert.ok(b.height >= 44 && b.width >= 44, s); }
  await page.locator('.ins-go').click(); assert.match(await page.locator('.ins-steps').innerText(), /Add to Home Screen/);
  await close();
});

test('Android that can install: the same bar, and Install opens the phone’s own question', async () => {
  const { page, close } = await openApp(); await home(page);
  await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.asked = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  assert.deepEqual(await first(page), BAR); assert.equal(await cards(page), 1);
  await page.locator('.ins-go').click(); await page.waitForFunction(() => window.asked === 1 && !document.querySelector('.ins-bar')); await close();
});

test('opened from the home screen: no bar', async () => {
  const { page, close } = await openApp(); await iphone(page); await page.evaluate(() => { window.isStandalone = () => true; }); await home(page);
  assert.equal(await cards(page), 0); await close();
});

test('the cross hides it until the app is opened again', async () => {
  const { page, close } = await openApp({ storage: { 'cbh-install-hide': 9e12 } });   /* hidden for two weeks by the older version */
  await iphone(page); await home(page); assert.equal(await cards(page), 1);
  await page.locator('.ins-x').click(); await page.waitForFunction(() => !document.querySelector('.ins-bar')); await home(page); assert.equal(await cards(page), 0);
  await page.reload(); await page.waitForFunction(() => typeof state !== 'undefined' && state && state.pages && document.querySelector('#app .tab-item'));
  await iphone(page); await home(page); assert.equal(await cards(page), 1); await close();
});

test('the bar fits a small phone with large text', async () => {
  const { page, close } = await openApp({ width: 360, height: 740, large: true }); await iphone(page); await home(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.ok((await page.locator('.ins-bar').boundingBox()).height <= 84); await close();
});
