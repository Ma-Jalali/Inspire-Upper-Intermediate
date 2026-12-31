import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, day, DONE, SOON } from './harness.mjs';
import { makeCourse } from './course.mjs';
after(stop);
/* everything that opens and closes moves the same way as a toggle menu: it slides open like a drawer and slides shut */
const long = (n) => Array.from({ length: n }, (_, i) => 'Line ' + (i + 1) + ' of the text.').join('<br>');
const course = () => { const c = makeCourse(), u = c.pages.find((p) => p.id === 'u8');
  u.children[0].blocks = [{ id: 'ac', type: 'tabs', show: 'acc', blocks: ['One', 'Two', 'Three'].map((t, i) => ({ id: 'a' + i, type: 'tabpage', title: t, blocks: [{ id: 'x' + i, type: 'text', text: long(i ? 6 : 30) }] })) },
    { id: 'mo', type: 'tabs', show: 'more', blocks: ['', ''].map((t, i) => ({ id: 'm' + i, type: 'tabpage', title: t, blocks: [{ id: 'y' + i, type: 'text', text: long(5) }] })) },
    { id: 'rv', type: 'reveal', title: 'Answers', open: false, blocks: [{ id: 'z', type: 'text', text: long(6) }] },
    { id: 'tg', type: 'toggle', title: 'Menu', open: false, blocks: [{ id: 'w', type: 'text', text: long(6) }] }, { id: 'end', type: 'text', text: long(40) }]; return c; };
const at = async (o = {}) => { const a = await openApp({ width: 390, height: 844, course: course(), reducedMotion: 'no-preference', now: '', ...o }); await a.page.evaluate(() => { selectedTab = 'home'; pageStack = ['u8', 'u8v']; render(); }); await a.page.waitForTimeout(900); return a; };
/* tap, then read the height of the panel in every frame */
const film = (page, tap, panel, ms = 900) => page.evaluate(([t, p, ms]) => new Promise((ok) => { const h = [], y = [], b = document.querySelector(t), t0 = performance.now(); b.click();
  const f = () => { const e = document.querySelector(p); h.push(e && e.offsetParent ? e.getBoundingClientRect().height : 0); y.push(b.isConnected ? b.getBoundingClientRect().top : 0); if (performance.now() - t0 < ms) requestAnimationFrame(f); else ok({ h, y }); }; requestAnimationFrame(f); }), [tap, panel, ms]);
const opens = ({ h }, n) => { const end = h.at(-1); assert.ok(end > 40, n + ' is open'); assert.ok(h[0] < end * .4, n + ' starts small: ' + h[0] + ' of ' + end); assert.ok(new Set(h.map(Math.round)).size > 5, n + ' grows step by step'); };
const shuts = ({ h }, n) => { assert.equal(h.at(-1), 0, n + ' is shut'); assert.ok(h[0] > 40, n + ' does not jump shut'); assert.ok(new Set(h.map(Math.round)).size > 4, n + ' gets smaller step by step'); };

test('an accordion slides open and shut like a toggle menu', async () => {
  const { page, close } = await at(); const T = (i) => `.tk-acc .tk-i:nth-child(${i}) .tk-h`, P = (i) => `.tk-acc .tk-i:nth-child(${i}) .tk-p`;
  shuts(await film(page, T(1), P(1)), 'accordion'); opens(await film(page, T(1), P(1)), 'accordion'); opens(await film(page, '[data-bid="tg"] .toggle-head', '[data-bid="tg"] .toggle-body'), 'toggle'); await close();
});
/* the page itself must never move while something opens: on a phone that looks like a page that jumps about */
test('nothing in the app moves the page while a part opens or shuts', async () => {
  const { page, close } = await at(); await page.evaluate(() => { const d = document.createElement('details'); d.id = 'dt'; d.innerHTML = '<summary>How it works</summary><div><p>One</p><p>Two</p><p>Three</p></div>'; document.querySelector('[data-bid="ac"]').after(d);
    window.__moves = []; for (const [o, n] of [[window, 'scrollBy'], [window, 'scrollTo'], [window, 'scroll'], [Element.prototype, 'scrollIntoView'], [Element.prototype, 'scrollTo'], [Element.prototype, 'scrollBy']]) { const was = o[n]; o[n] = function (...a) { __moves.push(n); return was.apply(this, a); }; } });
  for (const [tap, panel] of [['.tk-acc .tk-i:nth-child(2) .tk-h', '.tk-acc .tk-i:nth-child(2) .tk-p'], ['.tk-acc .tk-i:nth-child(3) .tk-h', '.tk-acc .tk-i:nth-child(3) .tk-p'], ['.tk-acc .tk-i:nth-child(2) .tk-h', '.tk-acc .tk-i:nth-child(2) .tk-p'], ['.tk-mb', '.tk-mr'], ['[data-bid="rv"] .rv-btn', '[data-bid="rv"] .rv-body'], ['[data-bid="tg"] .toggle-head', '[data-bid="tg"] .toggle-body'], ['#dt summary', '#dt > div']]) {
    await page.evaluate((t) => { scrollBy({ top: document.querySelector(t).getBoundingClientRect().top - 300, behavior: 'instant' }); }, tap); await page.waitForTimeout(150); const y = await page.evaluate(() => { __moves.length = 0; return scrollY; });
    const r = await film(page, tap, panel, 900); assert.equal(await page.evaluate(() => document.documentElement.style.overflowAnchor), 'none', 'the browser may not scroll by itself: ' + tap); assert.deepEqual(await page.evaluate(() => __moves), [], tap); assert.equal(await page.evaluate(() => scrollY), y, tap); if (tap !== '.tk-mb') assert.ok(r.y.every((v) => Math.abs(v - r.y[0]) < 1.5), tap + ' moved: ' + Math.min(...r.y) + ' to ' + Math.max(...r.y)); }
  await page.waitForTimeout(1100); assert.equal(await page.evaluate(() => document.documentElement.style.overflowAnchor), '');
  await close();
});
test('after the page has come in, no effect keeps holding the whole page', async () => {
  const { page, close } = await at(); await page.waitForTimeout(600); assert.deepEqual(await page.evaluate(() => document.getAnimations().filter((a) => a.effect.target.closest('.app-scroll') && a.effect.target.offsetHeight > 600).map((a) => a.effect.target.className + ' ' + a.playState)), []); await close();
});
test('opening one part leaves the others as they are, also when the page is drawn again', async () => {
  const { page, close } = await at(); const open = () => page.evaluate(() => [...document.querySelectorAll('.tk-acc .tk-i')].map((e) => e.classList.contains('open') && !e.querySelector('.tk-p').hidden));
  assert.deepEqual(await open(), [true, false, false]); await film(page, '.tk-acc .tk-i:nth-child(3) .tk-h', '.tk-acc .tk-i:nth-child(3) .tk-p'); assert.deepEqual(await open(), [true, false, true]); await page.evaluate(() => render()); assert.deepEqual(await open(), [true, false, true]);
  await film(page, '.tk-acc .tk-i:nth-child(1) .tk-h', '.tk-acc .tk-i:nth-child(1) .tk-p'); await film(page, '.tk-acc .tk-i:nth-child(3) .tk-h', '.tk-acc .tk-i:nth-child(3) .tk-p'); await page.evaluate(() => render()); assert.deepEqual(await open(), [false, false, false]); await close();
});
test('fast taps always end in the right place', async () => {
  const { page, close } = await at(); const t = (i) => page.evaluate((k) => document.querySelector(`.tk-acc .tk-i:nth-child(${k}) .tk-h`).click(), i);
  for (const i of [2, 3, 2, 1, 1, 1, 2, 2]) { await t(i); await page.waitForTimeout(70); } await page.waitForTimeout(900);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.tk-acc .tk-i')].map((e) => { const p = e.querySelector('.tk-p'); return [e.classList.contains('open'), e.querySelector('.tk-h').getAttribute('aria-expanded'), p.hidden, p.style.overflow]; })), [[false, 'false', true, ''], [false, 'false', true, ''], [true, 'true', false, '']]); await close();
});
test('"Show more" and hidden answers slide open too', async () => {
  const { page, close } = await at(); opens(await film(page, '.tk-mb', '.tk-mr'), 'show more');
  opens(await film(page, '[data-bid="rv"] .rv-btn', '[data-bid="rv"] .rv-body'), 'answers'); shuts(await film(page, '[data-bid="rv"] .rv-btn', '[data-bid="rv"] .rv-body'), 'answers'); assert.equal(await page.locator('[data-bid="rv"] .rv-veil').count(), 1); await close();
});
test('the fold-out cards on the profile and homework pages slide open and shut', async () => {
  const { page, close } = await at(); await page.evaluate(() => { const d = document.createElement('details'); d.id = 'dt'; d.className = 'ma-card ma-how'; d.innerHTML = '<summary><span>How it works</span></summary><div class="ma-how-b"><p>One</p><p>Two</p><p>Three</p><p>Four</p></div>'; document.querySelector('#app').prepend(d); });
  opens(await film(page, '#dt summary', '#dt .ma-how-b'), 'card'); const r = await film(page, '#dt summary', '#dt .ma-how-b'); assert.ok(r.h[0] > 40); assert.ok(new Set(r.h.map(Math.round)).size > 4); assert.equal(await page.evaluate(() => document.getElementById('dt').open), false); await close();
});
test('a day on the homework page slides open under the week and slides shut', async () => {
  const { page, close } = await openApp({ reducedMotion: 'no-preference', profile: profileWith({ hw: hwWith({ week: [day(0, DONE), day(1, DONE), day(2, SOON), day(3, SOON)] }) }) }); await page.evaluate(() => acctGo('hw')); await page.waitForTimeout(900);
  opens(await film(page, '.wk button:nth-child(1)', '#wkDay'), 'day'); shuts(await film(page, '.wk button:nth-child(1)', '#wkDay'), 'day'); assert.equal(await page.locator('#wkDay').innerText(), ''); await close();
});
test('with less motion switched on, everything opens at once', async () => {
  const { page, close } = await at({ reducedMotion: 'reduce' }); const r = await film(page, '.tk-acc .tk-i:nth-child(2) .tk-h', '.tk-acc .tk-i:nth-child(2) .tk-p', 200); assert.equal(r.h[0], r.h.at(-1)); await close();
});
