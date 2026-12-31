import { existsSync } from 'node:fs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs';
import { makeCourse, unit } from './course.mjs';
after(stop);
const NAMES = ['A Sense of Identity', 'Heal the World, Heal Ourselves', 'Socialising', 'Working Life', 'Personal Development and Change', 'Money and Weddings', 'Work-Life Balance', 'Health, Fitness and Sport', 'Food for Thought', 'Social Issues'];
const full = (change) => { const c = makeCourse(); c.pages = c.pages.filter((p) => p.section !== 'units').concat(NAMES.map((n, i) => unit(i + 1, n, []))); if (change) change(c); return c; };
const home = async (o = {}) => { const a = await openApp({ width: 390, height: 844, course: full(), ...o }); await a.page.evaluate(() => { selectedTab = 'home'; pageStack = []; render(); }); await a.page.locator('.scn').first().waitFor(); return a; };
const card = (page, n) => page.locator('.scn').nth(n - 1);

test('every unit has its own picture, its number, its name and its parts', async () => {
  const { page, close } = await home(); const c = page.locator('.scn'); assert.equal(await c.count(), 10);
  assert.deepEqual(await page.locator('.scn-name').allInnerTexts(), NAMES);
  assert.deepEqual(await page.locator('.scn-no').allInnerTexts(), NAMES.map((n, i) => 'Unit ' + (i + 1)));
  const src = await page.locator('.scn > img').evaluateAll((l) => l.map((i) => i.getAttribute('src'))); assert.equal(new Set(src).size, 10);
  const { statSync } = await import('node:fs'); src.forEach((s) => { const k = statSync(new URL('../../' + s, import.meta.url)).size; assert.ok(k > 8000 && k < 90000, s + ' ' + k); });
  assert.doesNotMatch(await card(page, 2).innerText(), /parts/); assert.equal(await page.locator('.scn-bar').count(), 0);
  await close();
});

test('a unit says it is finished only when it is', async () => {
  const { page, close } = await home({ storage: { 'cbh-quiz-scores': { u2vq: [{ c: 1, t: 1 }] }, 'cbh-visited': { u2g: 1 } } });
  assert.doesNotMatch(await card(page, 2).innerText(), /Finished/);
  await page.evaluate(() => { unitsDone = ['u2']; render(); }); assert.match(await card(page, 2).innerText(), /Finished/);
  await close();
});

test('a tap or the Enter key opens the unit; a hidden unit stays shut', async () => {
  const { page, close } = await home({ course: full((c) => { c.pages.find((p) => p.id === 'u4').hidden = true; }) });
  const stack = () => page.evaluate(() => pageStack.slice());
  await card(page, 4).click(); assert.deepEqual(await stack(), []); assert.match(await card(page, 4).innerText(), /Opens soon/);
  await card(page, 3).click(); await page.waitForFunction(() => pageStack.length); assert.deepEqual(await stack(), ['u3']);
  await page.evaluate(() => goHome()); await card(page, 5).waitFor(); await page.waitForFunction(() => !pageStack.length); await card(page, 5).focus(); await page.keyboard.press('Enter'); await page.waitForFunction(() => pageStack.length); assert.deepEqual(await stack(), ['u5']);
  await close();
});

test('a unit with another name still gets a good card, and the teacher’s own cover wins', async () => {
  const { page, close } = await home({ course: full((c) => { c.pages.find((p) => p.id === 'u3').title = 'Unit 3 — Space Travel'; c.pages.find((p) => p.id === 'u5').cover = 'art/lib/hand.webp'; }) });
  assert.equal(await card(page, 3).locator('img').count(), 0); assert.equal(await card(page, 3).locator('.scn-ic svg').count(), 1); assert.match(await card(page, 5).locator('img').getAttribute('src'), /hand\.webp/);
  await close();
});

test('nothing is cut off or too small, on small phones and with large text', async () => {
  for (const o of [{ width: 360 }, { width: 360, large: true }, { width: 390, dark: true }]) {
    const { page, close } = await home(o);
    const bad = await page.evaluate(() => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('sideways');
      document.querySelectorAll('.scn').forEach((c) => { const r = c.getBoundingClientRect(); c.querySelectorAll('.scn-no,.scn-name,.scn-parts').forEach((t) => { t.style.overflowWrap = 'normal'; /* a word that has to break shows as too wide */ const b = t.getBoundingClientRect(), s = getComputedStyle(t); if (b.left < r.left || b.right > r.right + .5 || b.bottom > r.bottom || b.top < r.top || t.scrollWidth > t.clientWidth + 1) out.push(t.className + ' ' + t.textContent); if (parseFloat(s.fontSize) < 13) out.push('small ' + t.className); if (s.textAlign === 'center') out.push('centred'); }); });
      return out; });
    assert.deepEqual(bad, []); await close();
  }
});

test('the unit cards are slim rows of one size', async () => {
  const { page, close } = await home(); const h = await page.locator('.scn').evaluateAll((l) => l.map((x) => x.offsetHeight));
  assert.ok(Math.max(...h) <= 112, h.join()); assert.equal(await page.locator('.scn').evaluateAll((l) => new Set(l.map((x) => x.getBoundingClientRect().left)).size), 1); await close();
});
test('every unit row shows its whole wide scene, and the picture file is there', async () => {
  const { page, close } = await home(); const l = await page.locator('.scn').evaluateAll((a) => a.filter((x) => x.querySelector('img')).map((x) => ({ src: x.querySelector('img').getAttribute('src'), wide: x.classList.contains('wide'), w: x.querySelector('img').offsetWidth / x.offsetHeight })));
  assert.ok(l.length > 0); for (const r of l) { assert.match(r.src, /^art\/units\/c-[a-z]+\.webp$/); assert.ok(existsSync(new URL('../../' + r.src, import.meta.url)), r.src); assert.ok(r.wide && r.w > 1.6, JSON.stringify(r)); } await close();
});
test("the teacher's own cover keeps its own place in a unit row", async () => {
  const { page, close } = await home(); const wide = await page.evaluate(() => { const p = unitPages()[0]; p.cover = 'https://example.com/a.jpg'; render(); return document.querySelector('.scn').classList.contains('wide'); });
  assert.equal(wide, false); await close();
});
test('on a small phone with large text, the unit name keeps clear of the picture', async () => {
  const { page, close } = await openApp({ width: 360, height: 740, large: true, course: full() });
  const over = await page.evaluate(async () => { const o = []; for (const p of unitPages()) { selectedTab = 'home'; pageStack = []; openPage(p.id); await new Promise((r) => setTimeout(r, 60)); const h = document.querySelector('.uhd'), t = document.querySelector('.uhd-txt'); if (h.offsetWidth - (t.offsetLeft + t.offsetWidth) < 132) o.push(p.title + ' ' + (h.offsetWidth - t.offsetLeft - t.offsetWidth)); } return o; });
  assert.deepEqual(over, []); await close();
});
test('white words are easy to read on every unit, part and topic colour, and each has its picture', async () => {
  const { page, close } = await home(); const { low, imgs } = await page.evaluate(() => {
    const L = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const all = [...UNIT_SCENES.map((r) => [r[1], r[3]]), ...PART_KINDS.map((r) => [r[1], r[3]]), ...Object.entries(TOPIC_COL).map(([k, c]) => [k, c[1]])];
    return { low: all.filter(([, d]) => 1.05 / (L(d) + .05) < 4.5), imgs: [...UNIT_SCENES.map((r) => 'art/units/c-' + r[1]), ...PART_KINDS.map((r) => 'art/units/k-' + r[1]), ...TOPIC_ART.map((r) => 'art/topics/p-' + r[1])] }; });
  assert.deepEqual(low, []); assert.deepEqual(imgs.filter((f) => !existsSync(new URL('../../' + f + '.webp', import.meta.url))), []); assert.ok(imgs.length > 40); await close();
});
test('on a unit row the name leads: a see-through number, a smaller name in the app’s own font, and a good line break', async () => {
  const { page, close } = await home(); const r = await page.evaluate(() => { const s = (q) => getComputedStyle(document.querySelector(q)); const n = s('.scn-name'), o = s('.scn-no');
    const two = document.querySelectorAll('.scn-name')[1], t = two.firstChild, g = document.createRange(), at = t.data.indexOf('Heal O'); g.setStart(t, at); g.setEnd(t, at + 4); const h = g.getBoundingClientRect(); g.setStart(t, 0); g.setEnd(t, 4); const f = g.getBoundingClientRect();
    return { font: n.fontFamily.includes('Bricolage'), size: parseFloat(n.fontSize) <= 19, w: n.fontWeight, num: o.color, bg: o.backgroundColor, below: h.top > f.top && Math.abs(h.left - f.left) < 2 }; });
  assert.deepEqual(r, { font: true, size: true, w: '700', num: 'rgb(255, 255, 255)', bg: 'rgba(255, 255, 255, 0.17)', below: true }); await close();
});
