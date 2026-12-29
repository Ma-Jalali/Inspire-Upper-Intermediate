import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith } from './harness.mjs';
import { makeCourse, page as pg, reading, unit } from './course.mjs';
after(stop);

const lib = async (over = {}) => { const app = await openApp(over); await app.page.evaluate(() => acctGo('lib')); await app.page.locator('.lb2').waitFor(); return app; };
const text = (page, sel) => page.locator(sel).first().innerText();
const groups = (page) => page.evaluate(() => Object.fromEntries(libGroups().map((g) => [g.k, g.items.map((i) => ({ t: i.title, u: i.unit, d: i.done }))])));
const titles = (g) => g.map((x) => x.t);
const at = (page) => page.evaluate(() => ({ tab: selectedTab, acct: acctTab, sub: acctSub, stack: pageStack.length, reading: !!readingOpen }));
const LIB = { tab: 'account', acct: 'lib', sub: '', stack: 0, reading: false };

test('the front: this week’s story, stories, podcasts, songs and practice, with no numbers', async () => {
  const { page, close } = await lib(); const t = await text(page, '.lb2');
  assert.match(t, /This week’s story/); assert.match(await text(page, '.feat'), /Never Too Late to Start/);
  assert.deepEqual(await page.locator('.lb2 h2').allInnerTexts(), ['This week’s story', 'Stories', 'Podcasts', 'Songs', 'Practise']);
  assert.doesNotMatch(t, /\d/); assert.equal(await page.locator('.lb2 .bk svg').count(), await page.locator('.lb2 .bk').count());
  assert.deepEqual(await page.locator('.pr button > span:last-child').allInnerTexts(), ['Grammar', 'Words', 'Speaking', 'Sounds', 'Pairs', 'Mistakes']);
  assert.equal((await page.locator('.bks .bk').allInnerTexts())[0], 'The Rope Between Us'); /* the other story of this week comes next, and the first is not repeated */
  assert.equal(await page.locator('.bks .bk', { hasText: 'Never Too Late to Start' }).count(), 0);
  await close();
});

test('this week’s unit comes first, then the units before it', async () => {
  const { page, close } = await lib(); const g = await groups(page);
  assert.deepEqual(titles(g.read), ['Never Too Late to Start', 'The Rope Between Us', 'A Picture on the Fridge', 'The Ferry at Sunrise', 'Nothing Goes to Waste', 'A Taste of Home']);
  assert.deepEqual(g.grammar.map((x) => x.u), ['Health, Fitness and Sport', 'Relationships', 'Food for Thought']);
  await close();
});

test('the featured story is the one in this week’s homework', async () => {
  const hw = hwWith({}); hw.week[1].parts[0] = { ...hw.week[1].parts[0], kind: 'reading', title: 'The Rope Between Us' }; hw.week.forEach((e) => e.parts.forEach((q) => { if (q.kind === 'reading') q.title = 'The Rope Between Us'; }));
  const { page, close } = await lib({ profile: profileWith({ hw }) }); assert.match(await text(page, '.feat'), /The Rope Between Us/); await close();
});

test('empty and hidden pages never show; a visible short text does', async () => {
  const c = makeCourse(), u8 = c.pages[2], u9 = c.pages[3];
  u8.children[2].children.push(pg('st8', 'Short text 8', [reading('st8r', 'A Quiet Morning')]));
  u9.children[2].children.push(pg('st9', 'Short text 9', [reading('st9r', 'Secret Text')], { hidden: true }));
  c.pages[1].hidden = true;  /* all of Unit 7 */
  const { page, close } = await lib({ course: c }); const g = await groups(page);
  assert.ok(titles(g.read).includes('A Quiet Morning')); assert.ok(!titles(g.read).includes('Secret Text')); assert.ok(!titles(g.read).includes('The Ferry at Sunrise'));
  assert.deepEqual(titles(g.listen).filter((t) => t === 'Hand in Hand'), ['Hand in Hand']); assert.equal(await page.locator('.rc').count(), 1);
  await close();
});

test('a part of the Library with nothing in it isn’t there', async () => {
  const c = makeCourse(); c.pages = [unit(8, 'Health, Fitness and Sport', [])]; c.pages[0].children = c.pages[0].children.filter((x) => !/Grammar/.test(x.title));
  const { page, close } = await lib({ course: c });
  assert.deepEqual(await page.locator('.lb2 h2').allInnerTexts(), ['Practise']); assert.equal(await page.locator('.pr button', { hasText: 'Grammar' }).count(), 0);
  await close();
});

test('a story opens, gets its tick, and Back returns to the Library', async () => {
  const { page, close } = await lib(); await page.locator('.feat .go').click();
  assert.match(await text(page, '#app'), /This is the first line of the story/);
  await page.locator('.search-back').click(); assert.deepEqual(await at(page), LIB);
  assert.equal((await groups(page)).read[0].d, true); assert.equal(await page.locator('.feat .bk .ok').count(), 1);
  /* later, a page opened from Home goes back to Home */
  await page.evaluate(() => { switchTab('home'); openPage('u8'); goBack(); }); assert.equal((await at(page)).tab, 'home');
  await close();
});

test('See all opens a list in the tab; the phone’s back button returns to the shelves', async () => {
  const { page, close } = await lib(); await page.locator('.sh', { hasText: 'Stories' }).getByText('See all').click();
  assert.equal((await at(page)).sub, 'read'); assert.equal(await page.locator('.lbl .bk').count(), 6); assert.match(await text(page, '.lbl'), /Health, Fitness and Sport/);
  await page.goBack(); await page.locator('.feat').waitFor(); assert.deepEqual(await at(page), LIB);
  /* from the list, Back from a story returns to the list */
  await page.locator('.sh', { hasText: 'Stories' }).getByText('See all').click(); await page.locator('.lbl .bk').nth(3).click(); await page.locator('.search-back').click();
  assert.deepEqual(await at(page), { ...LIB, sub: 'read' }); await page.locator('.sub-back').click(); assert.deepEqual(await at(page), LIB);
  await close();
});

test('podcasts and songs open at the right place', async () => {
  const { page, close } = await lib(); await page.locator('.pd').nth(1).click(); await page.waitForTimeout(200);
  assert.equal((await at(page)).tab, 'home'); assert.ok(await page.locator('[data-bid="e2a"]').isVisible());
  await page.locator('.search-back').click(); assert.deepEqual(await at(page), LIB);
  await page.locator('.sh', { hasText: 'Podcasts' }).getByText('See all').click(); assert.deepEqual(await page.locator('.lbl h3').allInnerTexts(), ['6 minute English', 'ESL Podcasts']); assert.match(await text(page, '.lbl'), /Introducing Yourself/); assert.doesNotMatch(await text(page, '.lbl'), /01/);
  await page.locator('.sub-back').click(); await page.locator('.rc').first().click(); await page.waitForTimeout(200); assert.ok(await page.locator('[data-bid="u9song"]').isVisible());
  await close();
});

test('grammar and words: a list by unit with ticks', async () => {
  const { page, close } = await lib({ storage: { 'cbh-quiz-scores': { u8vq: [{ c: 1, t: 1 }] } } });
  await page.locator('.pr').getByText('Words').click(); const rows = page.locator('.lbl .lr'); assert.match(await rows.first().innerText(), /Word practice/);
  const g = await groups(page); assert.deepEqual(g.words.map((x) => x.d), [true, false, false]); assert.equal(await page.locator('.lbl .lr .ok').count(), 1);
  await page.getByText('Health, Fitness and Sport').click(); assert.equal(await page.evaluate(() => pageStack.at(-1)), 'u8v'); await page.locator('.search-back').click(); assert.equal((await at(page)).sub, 'words');
  await close();
});

test('every practice button opens, and Back returns to the Library', async () => {
  const { page, close } = await lib();
  for (const [name, tab] of [['Speaking', 'exams'], ['Sounds', 'sounds'], ['Pairs', 'xcol'], ['Mistakes', 'review']]) {
    await page.locator('.pr').getByText(name, { exact: true }).click(); assert.equal((await at(page)).tab, tab);
    await page.locator('.search-back').first().click(); await page.waitForTimeout(60); assert.deepEqual(await at(page), LIB, name);
  }
  await close();
});

test('without full access, things that need an account still ask for one', async () => {
  const { page, close } = await openApp({ course: { ...makeCourse(), membersOnly: true }, profile: profileWith({ access: { full: false, state: 'ended' } }) });
  await page.evaluate(() => acctGo('lib')); await page.locator('.pr').getByText('Speaking').click(); await page.waitForTimeout(100);
  assert.equal((await at(page)).tab, 'account'); assert.equal(await page.evaluate(() => !!acctSheet), true);
  await close();
});

test('names we have no picture for, and no pictures at all', async () => {
  const c = makeCourse(); c.pages[2].children[2].blocks.push(reading('new1', 'A <b>Brand</b> New Story'));
  const { page, close } = await lib({ course: c }); assert.equal(await page.locator('.bk svg').count(), 7); assert.match(await text(page, '.lb2'), /A <b>Brand<\/b> New Story/);
  await page.evaluate(() => { delete window.ProfileArt; render(); }); assert.match(await text(page, '.feat'), /Never Too Late to Start/);
  await close();
});

test('the Library fits at 360 with large text, and its rows scroll by themselves', async () => {
  const { page, close } = await lib({ width: 360, height: 740, large: true });
  for (const k of ['', 'read', 'listen', 'songs', 'grammar', 'words']) { if (k) await page.evaluate((x) => libOpen(x), k); await page.waitForTimeout(60);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, k + ' is too wide');
    assert.deepEqual(await page.locator('#maPanel button').evaluateAll((b) => b.filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.textContent)), []); }
  await close();
});

test('the story can be read before Tuesday, but its questions wait for the homework', async () => {
  const { page, close } = await lib({ profile: profileWith({ hw: hwWith({ locks: ['u8s1q'], opens: { u8s1q: '2027-01-12' } }) }) }); await page.locator('.feat .go').click();
  assert.match(await text(page, '#app'), /This is the first line of the story/); await page.getByText('Questions').first().click();
  assert.match(await text(page, '.hw-lock'), /in Tuesday’s homework/); assert.match(await text(page, '.hw-lock'), /opens at 5 pm/i); await close();
});

test('a hidden short text is not seen anywhere, and never takes a done tick away', async () => {
  const c = makeCourse(), r = c.pages.find((p) => p.id === 'u8').children[2];
  r.children = [{ ...pg('u8st', 'Short text: The Secret One', [reading('u8t', 'The Secret One')]), hidden: true }];
  const { page, close } = await openApp({ profile: profileWith(), course: c });
  const look = () => page.evaluate((id) => { openFromSearch(id); return document.getElementById('app').innerText; }, r.id);
  assert.doesNotMatch(await look(), /Secret|Opens soon|Inside this page/);
  await page.evaluate(() => { switchTab('search'); searchQuery = 'Secret'; render(); }); await page.waitForTimeout(150);
  assert.doesNotMatch(await page.locator('#app').innerText(), /Short text/);
  const done = () => page.evaluate((id) => { const p = findPage(state.pages, id); quizIdsIn(p.blocks).forEach((q) => { quizScores[q] = [{ c: 1, t: 1 }]; }); return partDone(p); }, r.id);
  assert.equal(await done(), true);
  /* the teacher shows it: students see the row, and the tick stays */
  await page.evaluate(() => { findPage(state.pages, 'u8st').hidden = false; }); assert.match(await look(), /Short text: The Secret One/); assert.equal(await done(), true);
  await page.evaluate(() => { findPage(state.pages, 'u8st').hidden = true; setTeacherView(true); }); assert.match(await look(), /Short text: The Secret One/);
  await close();
});
