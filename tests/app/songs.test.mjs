/* Songs: five for every unit, each on its own stage with four tabs. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs'; import { makeCourse } from './course.mjs';
test.after(stop);
const open = (o = {}) => openApp({ width: 390, height: 844, ...o });
const go = (page, u = 'u8') => page.evaluate((x) => { const p = findPage(state.pages, x + 's'); navigate('push', () => { pageStack = [x, x + 's']; render(); }); songGo(p.id, songsOf(p)[0].id); }, u);
const fill = (page, right) => page.evaluate((ok) => { songSt.put.forEach((_, i) => { const j = songSt.bank.findIndex((b, k) => !songSt.put.includes(k) && (b.w === songSt.g.ans[i][0]) === ok); songSt.put[i] = j; }); songPaint(); }, right);

test('every unit has five songs, each with a summary, questions and words', async () => {
  const { page, close } = await open();
  const r = await page.evaluate(() => { const n = {}; SONGS.forEach((s) => { n[s.u] = (n[s.u] || 0) + 1; }); return { n, ids: SONGS.filter((s) => s.y).map((s) => s.y), bad: SONGS.filter((s) => s.q.length < 3 || s.v.length < 5 || s.q.some((q) => !q[1][q[2]] || new Set(q[1]).size !== 3) || (s.y && (songGaps(s).ans.length !== 5 || !/^[\w-]{11}$/.test(s.y)))).map((s) => s.t) }; });
  assert.deepEqual(Object.values(r.n), Array(10).fill(5)); assert.deepEqual(r.bad, []); assert.equal(new Set(r.ids).size, 47);
  await close();
});

test('a songs page shows its five songs, and Back returns to it', async () => {
  const { page, close } = await open(); await go(page); await page.locator('.sg h1').waitFor();
  assert.deepEqual(await page.locator('.sg-tabs button').allInnerTexts(), ['Listen', 'Questions', 'Words', 'Lyrics']);
  await page.locator('.sg .search-back').click(); await page.locator('.sgl').waitFor(); assert.equal(await page.locator('.sgl .sgc').count(), 5);
  await close();
});

test('gap fill: tap the words, check, and only the wrong ones come out', async () => {
  const { page, close } = await open(); await go(page); assert.ok(await page.locator('.sg-go').isDisabled());
  await page.locator('.sg-bank button').first().click(); assert.equal(await page.locator('.sg-gap.full').count(), 1);
  await page.locator('.sg-gap.full').click(); assert.equal(await page.locator('.sg-gap.full').count(), 0);
  await page.evaluate(() => { const st = songSt, r = st.g.ans.map((a) => st.bank.findIndex((b) => b.w === a[0])); st.put = [r[1], r[0], r[2], r[3], r[4]]; songPaint(); });
  await page.locator('.sg-go').click(); assert.match(await page.locator('.sg-score').innerText(), /3 of 5/); assert.equal(await page.locator('.sg-gap.no').count(), 2);
  await page.locator('.sg-go').click(); assert.equal(await page.locator('.sg-gap.full').count(), 3);
  await page.evaluate(() => { songSt.put = songSt.put.map(() => -1); }); await fill(page, true); await page.locator('.sg-go').click(); assert.match(await page.locator('.sg-score').innerText(), /5 of 5/);
  await close();
});

test('the video keeps playing when the tab changes', async () => {
  const { page, close } = await open(); await go(page);
  await page.evaluate(() => { const v = document.getElementById('sgV'); v.classList.add('on'); v.innerHTML = '<iframe id="keep"></iframe>'; window.kept = document.getElementById('keep'); });
  for (const n of ['Questions', 'Words', 'Lyrics', 'Listen']) await page.locator('.sg-tabs button', { hasText: n }).click();
  assert.ok(await page.evaluate(() => document.getElementById('keep') === window.kept && window.kept.isConnected));
  await close();
});

test('questions show the right answer; the words of a famous song are only a link', async () => {
  const { page, close } = await open(); await go(page); await page.evaluate(() => songTab(1));
  const c = await page.evaluate(() => songNow().q.map((q) => q[2])); for (let i = 0; i < 3; i++) await page.locator('.sg-q').nth(i).locator('.sg-o').nth(c[i]).click();
  assert.match(await page.locator('.sg-score').innerText(), /3 of 3/);
  await page.evaluate(() => songTab(3)); assert.match(await page.locator('a.sg-go').getAttribute('href'), /^https:\/\/genius\.com\/search\?q=/);
  await close();
});

test('the teacher’s own song: gaps come from the answer key, and the words are complete', async () => {
  const c = makeCourse(), p = c.pages.find((x) => x.id === 'u9').children.find((x) => x.id === 'u9s');
  p.blocks = [{ id: 'own', type: 'audio', label: 'Hand in Hand', url: 'https://example.test/a.mp3' }, { id: 'w', type: 'text', text: '<div>We <b>(1) ________</b> the bread</div><div>and <b>(2) ________</b> the soup</div>' }, { id: 'k', type: 'toggle', title: 'Answer key', blocks: [{ id: 'kt', type: 'text', text: '<div><b>1.</b> chop</div><div><b>2.</b> taste</div>' }] }];
  const { page, close } = await open({ course: c }); await go(page, 'u9'); assert.equal(await page.locator('.sg h1').innerText(), 'Hand in Hand');
  assert.equal(await page.locator('.sg-gap').count(), 2); assert.equal(await page.locator('.sg .xp').count(), 1); assert.doesNotMatch(await page.locator('.sg-body').innerText(), /Answer key/);
  await fill(page, true); await page.locator('.sg-go').click(); assert.match(await page.locator('.sg-score').innerText(), /2 of 2/);
  await page.evaluate(() => songTab(3)); assert.match(await page.locator('.sg-text').innerText(), /We chop the bread/);
  await close();
});

test('360 px and large text: nothing runs off the side, and buttons are big enough', async () => {
  const { page, close } = await open({ width: 360, large: true }); await go(page);
  for (let i = 0; i < 4; i++) { await page.evaluate((x) => songTab(x), i); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'tab ' + i); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sg-tabs button,.sg-bank button,.sg-o,.sg-go,.sg .rd-next,.sg .rv-say')].filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.className)), []); }
  await close();
});

test('anything else the teacher puts on a songs page still shows under the songs', async () => {
  const c = makeCourse(), p = c.pages.find((x) => x.id === 'u8').children.find((x) => x.id === 'u8s');
  p.blocks = [{ id: 'note', type: 'text', text: 'Bring your headphones on Tuesday' }];
  const { page, close } = await open({ course: c }); await page.evaluate(() => navigate('push', () => { pageStack = ['u8', 'u8s']; render(); }));
  assert.equal(await page.locator('.sgl .sgc').count(), 5); assert.ok(await page.getByText('Bring your headphones on Tuesday').isVisible());
  await close();
});

test('the record turns while the song plays, and stops with it; only YouTube can say so', async () => {
  const { page, close } = await open(); await go(page); const live = () => page.evaluate(() => document.querySelector('.sg').classList.contains('live'));
  const say = (n, origin = 'https://www.youtube-nocookie.com') => page.evaluate(([i, o]) => window.dispatchEvent(new MessageEvent('message', { origin: o, data: JSON.stringify({ event: 'onStateChange', info: i }) })), [n, origin]);
  await say(1, 'https://example.test'); assert.equal(await live(), false); await say(1); assert.equal(await live(), true); await say(2); assert.equal(await live(), false);
  await close();
});
