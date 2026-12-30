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

const story = async (o = {}) => { const a = await openApp({ width: 390, height: 844, storage: { 'cbh-ws-hint': 1 }, ...o }); await a.page.evaluate(() => { libRead('u8r', 'u8s1'); }); await a.page.locator('.rd-story').waitFor(); return a; };
const tab = (page, n) => page.evaluate((i) => { readingSetTab(i); }, n);

test('the story is the biggest text, then questions, then meanings; all regular and from the left', async () => {
  const { page, close } = await story();
  const a = await look(page, '.rd-story .tl'); await tab(page, 1); const b = await look(page, '.rv-d'); await tab(page, 2); const c = await look(page, '.quiz-opt-label'), d = await look(page, '.quiz-prompt-view');
  assert.deepEqual([a, b, c].map((x) => [x.size, x.weight]), [[16.5, 400], [14.5, 400], [15, 400]]);
  assert.equal(d.size, 15.5); for (const x of [a, b]) assert.equal(x.align, 'left');
  await close();
});

test('the word list: every word with its meaning and a button to hear it', async () => {
  const { page, close } = await story({ width: 360, large: true }); await tab(page, 1);
  assert.deepEqual(await page.locator('.rv-row b').allTextContents(), ['make small talk', 'a volunteer', 'clock in / clock out']);
  assert.deepEqual(await page.locator('.rv-d').allTextContents(), ['have a light, polite conversation', 'a person who works for no money', 'record the time you start / finish work']);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.rv-say')].every((x) => x.getBoundingClientRect().width >= 44 && x.getBoundingClientRect().height >= 44) && document.documentElement.scrollWidth <= innerWidth));
  await close();
});

test('tapping a coloured word in the story shows the teacher\u2019s own meaning', async () => {
  const { page, close } = await story();
  assert.deepEqual(await page.evaluate(() => [rdOwnWord('Made small talk').d, rdOwnWord('volunteer').d, rdOwnWord('clocked out').d, rdOwnWord('banana')]), ['have a light, polite conversation', 'a person who works for no money', 'record the time you start / finish work', null]);
  await page.evaluate(() => { wsFetch = async () => {}; }); await page.locator('.rd-story b').first().click();
  assert.match(await page.locator('.ws-own').innerText(), /have a light, polite conversation/);
  await close();
});

test('a highlight made in the old word list is still there', async () => {
  const { page, close } = await story({ storage: { 'cbh-ws-hint': 1, 'cbh-rd-highlights': { 'u8s1:u8s1v': [{ id: 'hl1', bid: 'u8s1w', quote: 'volunteer: a person who works', prefix: 'conversationa ', suffix: ' for no money', note: '', ts: 1 }] } } });
  await tab(page, 1); assert.equal(await page.locator('mark.rd-hl').first().getAttribute('data-hlid'), 'hl1');
  await close();
});

test('a new tab starts from the top, and nothing under the story leads away', async () => {
  const { page, close } = await story({ height: 420 });
  await page.evaluate(() => scrollTo(0, 600)); await page.locator('.rd-seg button').nth(1).click(); await page.locator('.rd-words').waitFor();
  assert.equal(await page.locator('.rd-seg [aria-selected="true"]').innerText(), 'Vocabulary');
  assert.ok(await page.evaluate(() => document.querySelector('.rd-body').getBoundingClientRect().top >= document.querySelector('.rd-seg').getBoundingClientRect().bottom - 1));
  assert.equal(await page.locator('.rd-next,.xc-pager').count(), 0);
  await close();
});

test('the line at the top of a story says where you are and goes back', async () => {
  const { page, close } = await openApp({ width: 390, height: 844 }); await page.evaluate(() => { selectedTab = 'home'; pageStack = ['u8', 'u8r']; render(); openReading('u8s1'); }); await page.locator('.rd-story').waitFor();
  const path = page.locator('.trl'); assert.deepEqual(await path.locator('button').allInnerTexts(), ['Unit 8', 'Extra Reading']); assert.equal(await path.locator('b').innerText(), await page.locator('.rd-hero .xc-hero-title').innerText());
  await path.locator('button').nth(1).click(); await page.waitForFunction(() => !readingOpen && pageStack.join() === 'u8,u8r'); await close();
});
