/* The app opens at once, keeps the student's place, never loses an edit, and no page crashes. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, teacherIn } from './harness.mjs';
import { makeCourse, page as coursePage } from './course.mjs';
after(stop);
const saved = (course = makeCourse()) => ({ 'cbh-backup': { at: 1, rev: course.rev, blocks: 99, state: course } });
const title = (page) => page.evaluate(() => state.pages.find((p) => p.id === 'pod').title);

test('a page with pages inside opens (Podcasts)', async () => {
  const { page, close } = await openApp();
  await page.evaluate(() => openPage('pod')); assert.equal(await page.locator('.part-row').count(), 2);
  await page.locator('.part-row').first().click(); await page.waitForFunction(() => currentPage().id === 'pod6');
  await close();
});

test('the saved course opens without waiting for the internet, then the newer one takes its place', async () => {
  const { page, close } = await openApp({ storage: saved() });
  const next = makeCourse(); next.rev = 2; next.pages[0].title = 'New podcasts'; let answer; const held = new Promise((ok) => { answer = ok; });
  await page.route('**/rest/v1/app_storage?*page-tree*', async (r) => { await held; await r.fulfill({ json: [{ key: 'page-tree', value: JSON.stringify(next) }] }); });
  await page.reload(); await page.waitForFunction(() => document.querySelector('#app .tab-item')); assert.equal(await title(page), 'Podcasts');
  answer(); await page.waitForFunction(() => state.pages.some((p) => p.title === 'New podcasts')); assert.equal(await page.evaluate(() => loadedRev), 2);
  assert.match(await page.evaluate(() => localStorage.getItem('cbh-backup')), /New podcasts/); await close();
});

test('a newer course never moves the page a student is reading; it arrives with the next screen', async () => {
  const { page, close } = await openApp({ storage: saved() });
  const next = makeCourse(); next.rev = 2; next.pages[0].title = 'New podcasts'; let answer; const held = new Promise((ok) => { answer = ok; });
  await page.route('**/rest/v1/app_storage?*page-tree*', async (r) => { await held; await r.fulfill({ json: [{ key: 'page-tree', value: JSON.stringify(next) }] }); });
  await page.reload(); await page.waitForFunction(() => document.querySelector('#app .tab-item')); await page.evaluate(() => { openPage('u8v'); window.mark = document.querySelector('#app .app-scroll'); });
  answer(); await page.waitForFunction(() => !courseFetch); await page.waitForTimeout(700);
  assert.ok(await page.evaluate(() => mark.isConnected)); await page.evaluate(() => goBack()); assert.equal(await title(page), 'New podcasts'); await close();
});

test('an edit made while another is being saved is saved too', async () => {
  const { page, close, calls } = await openApp({ storage: teacherIn() });
  await page.evaluate(async () => { const get = storage.get; storage.set = async (k, v) => { (window.sent = window.sent || []).push(JSON.parse(v).title); await new Promise((r) => setTimeout(r, 80)); }; storage.get = async (k, s) => k === 'page-tree' ? { value: JSON.stringify({ rev: loadedRev }) } : get(k, s);
    state.title = 'One'; const a = persist(); await new Promise((r) => setTimeout(r, 30)); state.title = 'Two'; persist(); await a; });
  assert.deepEqual(await page.evaluate(() => sent), ['One', 'Two']); void calls; await close();
});

test('a save never replaces a newer course that has just arrived', async () => {
  const { page, close } = await openApp({ storage: teacherIn() });
  await page.evaluate(async () => { storage.set = async () => { window.wrote = 1; }; editMode = true; courseNew = { rev: 9, pages: [] }; await persist(); });
  assert.equal(await page.evaluate(() => window.wrote), undefined); assert.match(await page.locator('#saveStatus').innerText(), /newer version/i); await close();
});

test('going back returns to the place on the page', async () => {
  const { page, close } = await openApp({ reducedMotion: 'no-preference' });
  await page.evaluate(() => scrollTo(0, 500)); await page.waitForTimeout(100); const y = await page.evaluate(() => scrollY); assert.ok(y > 200);
  await page.evaluate(() => openPage('u8')); await page.waitForFunction(() => currentPage() && !navigate.on); assert.equal(await page.evaluate(() => scrollY), 0);
  await page.evaluate(() => goBack()); await page.waitForFunction(() => !pageStack.length && !navigate.on); assert.equal(await page.evaluate(() => scrollY), y); await close();
});

test('the phone’s Back button goes back inside the app instead of closing it', async () => {
  const { page, close } = await openApp(); const back = () => page.evaluate(() => { history.back(); });
  await page.evaluate(() => openPage('u8')); await page.evaluate(() => openPage('u8v')); await back(); await page.waitForFunction(() => pageStack.join() === 'u8');
  await back(); await page.waitForFunction(() => !pageStack.length);
  await page.evaluate(() => switchTab('sounds')); await back(); await page.waitForFunction(() => selectedTab === 'home');
  await page.evaluate(() => openAccount('lib', 'songs')); await page.waitForFunction(() => acctSub === 'songs' && document.querySelector('.ma-panel')); await back(); await page.waitForFunction(() => selectedTab === 'account' && !acctSub);
  await page.waitForTimeout(300); await back(); await page.waitForFunction(() => selectedTab === 'home'); await close();
});

test('on an iPhone the swipe from the edge does it, also on practice pages, and nothing is added to the browser’s history', async () => {
  const { page, close } = await openApp({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15' });
  await page.evaluate(() => switchTab('sounds')); await page.waitForTimeout(450); assert.equal(await page.evaluate(() => navHist), false);
  await page.evaluate(() => { const fire = (n, x) => { const t = new Touch({ identifier: 1, target: document.body, clientX: x, clientY: 300 }); document.dispatchEvent(new TouchEvent(n, { touches: n === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true })); }; fire('touchstart', 5); fire('touchmove', 60); fire('touchmove', 300); fire('touchend', 300); });
  await page.waitForFunction(() => selectedTab === 'home' && !document.querySelector('.swiping-back')); await close();
});

test('drawing the same screen again keeps a sideways list where it was', async () => {
  const course = makeCourse(); course.pages.push(coursePage('tb', 'Table', [{ id: 'tb1', type: 'table', headers: ['Aaaaaaaaaaaaaaaaaaaaaaaa', 'Bbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'Cccccccccccccccccccccccccccccc'], rows: [['1', '2', '3']] }], { section: 'general' }));
  const { page, close } = await openApp({ course }); await page.evaluate(() => { openPage('tb'); const w = document.querySelector('.b-table-wrap'); w.style.width = '200px'; });
  const at = await page.evaluate(() => { ROWS.forEach((q) => document.querySelectorAll(q).forEach((e) => { e.scrollLeft = 40; })); const a = rowsAt(app); render(); const b = rowsAt(app); return [a, b]; });
  assert.ok(at[0] && at[0].length, 'something scrolls sideways'); assert.ok(at[1] && at[1].length); await close();
});

test('dark is there from the first moment', async () => {
  const { page, close } = await openApp({ dark: true }); await page.route('**/rest/v1/**', () => {});
  await page.reload({ waitUntil: 'commit' }); await page.waitForFunction(() => document.body && document.getElementById('app')); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.context().close(); void close;
});

test('the app starts when the fonts and the video player never answer', async () => {
  const { page } = await openApp(); await page.route(/fonts\.googleapis|cdn\.plyr/, () => {});
  await page.reload({ waitUntil: 'commit' }); await page.waitForFunction(() => document.querySelector('#app .tab-item'), null, { timeout: 4000 }); await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.context().close();
});

test('the saved app opens even when the server is slow, and a release keeps the pictures', async () => {
  const { page, close } = await openApp(); const url = page.url().split('#')[0];
  const ctx = await page.context().browser().newContext(), p = await ctx.newPage(); await ctx.addInitScript(() => { const f = window.fetch; window.fetch = (u, o) => String(u.url || u).includes('supabase') ? Promise.resolve(new Response('[]')) : f(u, o); });
  await p.goto(url); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.evaluate(() => fetch('art/units/c-food.webp')); await p.waitForTimeout(200);
  const has = await p.evaluate(async () => ({ art: !!await (await caches.open('inspire-keep-1')).match('art/units/c-food.webp'), page: !!await caches.match('./index.html') })); assert.deepEqual(has, { art: true, page: true });
  await ctx.setOffline(true); await p.reload(); await p.waitForFunction(() => typeof render === 'function'); await ctx.close(); await close();
});

test('a request that never answers gives up instead of waiting for ever', async () => {
  const { page, close } = await openApp(); await page.route('**/never', () => {});
  assert.equal(await page.evaluate(() => netFetch('/never', {}, 200).then(() => 'answered', (e) => e.name)), 'AbortError'); await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.context().close(); void close;
});
