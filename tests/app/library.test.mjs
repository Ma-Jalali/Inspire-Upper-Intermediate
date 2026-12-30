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
  assert.doesNotMatch(t, /\d/); assert.equal(await page.locator('.lb2 .bk > img').count(), await page.locator('.lb2 .bk').count());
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
  assert.deepEqual(titles(g.listen).filter((t) => t === 'Hand in Hand'), ['Hand in Hand']); assert.ok(titles(g.listen).includes('Physical')); assert.ok(!titles(g.listen).includes('The Lazy Song')); assert.equal(await page.locator('.sgc').count(), 10);
  await close();
});

test('a part of the Library with nothing in it isn’t there', async () => {
  const c = makeCourse(); c.pages = [unit(8, 'Health, Fitness and Sport', [])]; c.pages[0].children = c.pages[0].children.filter((x) => !/Grammar/.test(x.title));
  const { page, close } = await lib({ course: c });
  assert.deepEqual(await page.locator('.lb2 h2').allInnerTexts(), ['Songs', 'Practise']); assert.equal(await page.locator('.pr button', { hasText: 'Grammar' }).count(), 0);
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

const one = (page) => page.locator('.trk');
test('a podcast opens alone: its picture, name and player, and no other podcast', async () => {
  const { page, close } = await lib(); const name = await page.locator('.pd b').nth(1).innerText(), others = (await groups(page)).listen.map((x) => x.t).filter((t) => t !== name);
  await page.locator('.pd').nth(1).click(); await one(page).waitFor();
  const t = await text(page, '#app'); assert.match(t, new RegExp(name.replace(/\?/g, '\\?'))); assert.match(t, /6 minute English/);
  others.forEach((o) => assert.ok(!t.includes(o), o + ' is on the page'));
  assert.equal(await page.locator('#app .xp').count(), 1); assert.match(await page.locator('#app .xp audio').getAttribute('src'), /e2/); assert.match(await page.locator('.trk-a > img').getAttribute('src'), /art\/lib\/[a-z]+\.webp/);
  assert.equal(await page.locator('.breadcrumb').count(), 0);
  await page.locator('.search-back').click(); assert.deepEqual(await at(page), LIB); assert.equal(await page.locator('.pd .ok').count(), 1);
  await close();
});

test('from the list of podcasts, Back returns to the same place in the list', async () => {
  const { page, close } = await lib({ height: 500 }); await page.locator('.sh', { hasText: 'Podcasts' }).getByText('See all').click();
  assert.deepEqual(await page.locator('.lbl h3').allInnerTexts(), ['6 minute English', 'ESL Podcasts']); assert.match(await text(page, '.lbl'), /Introducing Yourself/); assert.doesNotMatch(await text(page, '.lbl'), /01/);
  await page.locator('.lbl .pd').last().scrollIntoViewIfNeeded(); const y = await page.evaluate(() => scrollY); assert.ok(y > 0);
  await page.locator('.lbl .pd').last().click(); await one(page).waitFor(); assert.equal(await page.evaluate(() => scrollY), 0); assert.match(await one(page).innerText(), /Introducing Yourself/); assert.doesNotMatch(await one(page).innerText(), /01/);
  await page.locator('.search-back').click(); assert.deepEqual(await at(page), { ...LIB, sub: 'listen' }); assert.ok(Math.abs(await page.evaluate(() => scrollY) - y) < 3);
  await close();
});

test('a list opens with its heading in view, below the tabs, on a phone with an island', async () => {
  const { page, close } = await lib({ height: 700 }); await page.addStyleTag({ content: '.ma-root .ma-tabs{top:70px !important}' });
  await page.locator('.sh', { hasText: 'Songs' }).scrollIntoViewIfNeeded(); await page.evaluate(() => { scrollTo(0, 500); libOpen('listen'); }); await page.waitForTimeout(80);
  const gap = await page.evaluate(() => document.querySelector('.sub-back').getBoundingClientRect().top - document.querySelector('.ma-tabs').getBoundingClientRect().bottom); assert.ok(gap >= 0, 'the top is hidden by ' + -gap);
  await close();
});

test('a song opens alone with its words and answers; its own name is used', async () => {
  const c = makeCourse(), s = c.pages.find((p) => p.id === 'u9').children.find((x) => x.id === 'u9s');
  s.blocks = [{ id: 'pic', type: 'image', imgKey: 'https://example.test/p.png', label: '' }, { id: 's1', type: 'audio', label: 'Hand in Hand', url: 'https://example.test/s1.mp3' }, { id: 'w1', type: 'text', text: 'Sunday morning, the radio is on' }, { id: 'k1', type: 'toggle', title: 'Answer key', open: false, blocks: [{ id: 'k1t', type: 'text', text: 'chop' }] },
    { id: 's2', type: 'toggle', title: 'Second Song', open: false, blocks: [{ id: 's2a', type: 'audio', label: 'x', url: 'https://example.test/s2.mp3' }, { id: 'w2', type: 'text', text: 'Other words here' }] }];
  const { page, close } = await lib({ course: c }); assert.deepEqual(titles((await groups(page)).listen.filter((x) => x.u === 'Food for Thought')), ['Hand in Hand', 'Second Song', 'Watermelon Sugar', 'Lemon Tree', 'Sugar', 'I Heard It Through the Grapevine']);
  await page.locator('.sgc', { hasText: 'Hand in Hand' }).click(); await page.locator('.sg').waitFor(); await page.evaluate(() => songTab('lyrics')); let t = await page.locator('#sgBody').innerText();
  assert.match(t, /Sunday morning/); assert.match(t, /Answer key/); assert.doesNotMatch(t, /Other words/); assert.equal(await page.locator('.sg .xp').count(), 1); assert.equal(await page.locator('.sg [data-bid="pic"]').count(), 0);
  await page.getByText('Answer key').click(); assert.match(await page.locator('#sgBody').innerText(), /chop/);
  await page.locator('.search-back').click(); await page.locator('.sgc', { hasText: 'Second Song' }).click(); await page.locator('.sg').waitFor(); assert.equal(await page.locator('.sg h1').innerText(), 'Second Song');
  t = await page.locator('#sgBody').innerText(); assert.match(t, /Other words here/); assert.doesNotMatch(t, /Sunday morning/);
  await page.locator('.search-back').click(); assert.deepEqual(await at(page), LIB);
  await close();
});

test('the course page itself still shows everything on it', async () => {
  const { page, close } = await lib(); await page.locator('.pd').first().click(); await one(page).waitFor();
  await page.evaluate(() => { switchTab('search'); }); await page.evaluate(() => { openFromSearch('pod6'); }); assert.equal(await one(page).count(), 0); assert.match(await text(page, '#app'), /Can money buy happiness/); assert.match(await text(page, '#app'), /The smell of happiness/);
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
  const { page, close } = await lib({ course: c }); assert.equal(await page.locator('.bk > img').count(), 7); assert.match(await text(page, '.lb2'), /A <b>Brand<\/b> New Story/);
  await page.evaluate(() => { delete window.ProfileArt; render(); }); assert.match(await text(page, '.feat'), /Never Too Late to Start/);
  await close();
});

test('the Library fits at 360 with large text, and its rows scroll by themselves', async () => {
  const { page, close } = await lib({ width: 360, height: 740, large: true });
  for (const k of ['', 'read', 'listen', 'songs', 'grammar', 'words']) { if (k) await page.evaluate((x) => libOpen(x), k); await page.waitForTimeout(60);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, k + ' is too wide');
    assert.deepEqual(await page.locator('#maPanel button').evaluateAll((b) => b.filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.textContent)), []); }
  await page.evaluate(() => { acctGo('lib'); }); await page.locator('.sgc', { hasText: 'Hand in Hand' }).click(); await page.locator('.sg .xp').waitFor();
  assert.deepEqual(await page.evaluate(() => { const r = document.querySelector('.xp').getBoundingClientRect().right; return [...document.querySelectorAll('.xp-wave,.xp-bars i,.xp-ctrl button,.trk-a,.trk .vin')].filter((x) => x.getBoundingClientRect().right > (x.closest('.xp') ? r : innerWidth) + .5).map((x) => x.className); }), []);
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

test('every picture the Library names is in the app, and small enough for a phone', async () => {
  const { page, close } = await lib(); const names = await page.evaluate(() => ProfileArt.names); assert.ok(names.length > 60);
  const { statSync } = await import('node:fs'); let all = 0;
  names.forEach((n) => { const k = statSync(new URL('../../art/lib/' + n + '.webp', import.meta.url)).size; assert.ok(k > 3000 && k < 90000, n + ' ' + k); all += k; }); assert.ok(all < 4e6, 'all pictures: ' + all);
  assert.deepEqual(await page.evaluate(() => ['The country that measures happiness', 'Why smells make us feel at home', 'Did Taylor Swift fans cause an earthquake?', 'Introducing Yourself'].map((t) => ProfileArt.lib('pod', t).k)), ['happy', 'smell', 'quake', 'intro']);
  await close();
});
