/* Going from one part to another has to be fast and smooth on a phone. These tests hold the reasons it is. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
after(stop);
const moving = { width: 390, height: 844, reducedMotion: 'no-preference' };
const loops = (page) => page.evaluate(() => { const o = { on: 0, off: 0, onHidden: 0 };
  document.getAnimations().forEach((a) => { if (!a.effect || !a.animationName || a.effect.getComputedTiming().iterations !== Infinity || !app.contains(a.effect.target)) return;
    const r = (a.effect.target.ownerSVGElement || a.effect.target).getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight && r.width > 0;
    if (a.playState === 'running') { o.on++; if (r.top > innerHeight + 200 || r.bottom < -200) o.onHidden++; } else if (a.playState === 'paused' && seen) o.off++; });
  return o; });

test('a quick second tap is not lost while the screen is still moving', async () => {
  const { page, close } = await openApp(moving);
  const at = async (s) => { const b = await page.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const d = await at('[data-tab=dictionary]'), c = await at('[data-tab=cards]');
  await page.touchscreen.tap(...d); await page.waitForFunction(() => selectedTab === 'dictionary'); await page.waitForTimeout(120); await page.touchscreen.tap(...c);
  await page.waitForFunction(() => selectedTab === 'cards', null, { timeout: 1500 }); await page.waitForTimeout(700); await close();
});

test('the little background movements rest while a page moves or is off the screen, then carry on', async () => {
  const { page, close } = await openApp(moving); await page.waitForTimeout(900); assert.equal((await loops(page)).on, 0, 'Home is still');
  await page.evaluate(() => switchTab('dictionary')); await page.waitForTimeout(1100); const still = await loops(page); assert.ok(still.on > 3, 'Dictionary moves'); assert.equal(still.off, 0); assert.equal(still.onHidden, 0);
  await page.evaluate(() => switchTab('home')); await page.waitForTimeout(800); await page.evaluate(() => switchTab('dictionary'));
  await page.evaluate(() => navigate.vt.ready); await page.waitForTimeout(60); assert.equal((await loops(page)).on, 0, 'nothing else moves during the slide');
  await page.waitForTimeout(1100); const back = await loops(page); assert.ok(back.on > 3, 'it carries on'); assert.equal(back.off, 0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(600); assert.equal((await loops(page)).onHidden, 0);
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(600); assert.ok((await loops(page)).on > 3); await close();
});

test('entrance effects play only where they can be seen', async () => {
  const { page, close } = await openApp(moving); await page.waitForTimeout(800);
  const look = (tab) => page.evaluate(async (tab) => { switchTab(tab); await navigate.vt.ready; await new Promise((ok) => setTimeout(ok, 40)); const o = { seen: 0, below: 0 };
    document.getAnimations().forEach((a) => { const t = a.effect && a.effect.target; if (t && a.animationName && !a.effect.pseudoElement && a.timeline === document.timeline && a.playState === 'running') o[t.getBoundingClientRect().top > innerHeight + 60 ? 'below' : 'seen']++; });
    return o; }, tab);
  const d = await look('dictionary'); await page.waitForTimeout(800); const h = await look('home');
  assert.equal(d.below, 0); assert.ok(d.seen > 0, JSON.stringify(d)); assert.equal(h.below, 0); await page.waitForTimeout(700); await close();
});

test('a video cover is drawn after the slide, at the size of the screen', async () => {
  const { page, close } = await openApp({ ...moving, scale: 2 });
  const r = await page.evaluate(async () => {
    const sizes = [], during = []; let vt = true; const d = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) { if (this.canvas.width > 600) { sizes.push(this.canvas.width); during.push(vt); } return d.apply(this, a); };
    navigate('push', () => { const v = document.createElement('video'); v.className = 'js-player'; v.id = 'tv'; v.style.width = '358px'; v.setAttribute('data-plabel', 'A video'); app.appendChild(v); initClipPlayers(); });
    navigate.vt.finished.then(() => { vt = false; }); await new Promise((ok) => setTimeout(ok, 2200));
    return { sizes, during, poster: document.getElementById('tv').getAttribute('poster') || '' }; });
  assert.deepEqual(r.during, [false]); assert.ok(r.sizes[0] >= 716 && r.sizes[0] <= 1280, String(r.sizes)); assert.match(r.poster, /^(blob:|data:image\/jpeg)/); await close();
});

test('coming back to Home does not measure the page again', async () => {
  const { page, close } = await openApp(moving);
  const n = await page.evaluate(async () => {
    const wait = () => new Promise((ok) => setTimeout(ok, 750)); await wait(); let n = 0;
    for (const [o, k] of [[Element.prototype, 'scrollWidth'], [HTMLElement.prototype, 'offsetLeft']]) { const g = Object.getOwnPropertyDescriptor(o, k); Object.defineProperty(o, k, { ...g, get() { if (this.matches('.hx *,.tab-item')) n++; return g.get.call(this); } }); }
    switchTab('dictionary'); await wait(); switchTab('home'); await wait(); n = 0; switchTab('dictionary'); await wait(); switchTab('home'); await wait();
    return { n, tab: document.querySelector('.tab-ind').style.transform }; });
  assert.equal(n.n, 0); assert.match(n.tab, /translateX\(/); await close();
});

test('a page inside a hidden page is still hidden', async () => {
  const { page, close } = await openApp();
  assert.deepEqual(await page.evaluate(() => { const u = state.pages[0], kid = { id: 'kid', title: 'K', children: [{ id: 'grandkid', title: 'G' }] }; u.children = (u.children || []).concat([kid]); u.hidden = false; const r = [hiddenInPath('grandkid'), hiddenInPath('nothing')]; u.hidden = true; r.push(hiddenInPath('grandkid'), hiddenInPath(u.id)); return r; }), [false, false, true, true]);
  await close();
});
