/* Songs: five for every unit, each with its own player, six kinds of exercise and its words. */
import test from 'node:test'; import assert from 'node:assert/strict';
import { openApp, stop } from './harness.mjs'; import { makeCourse, unit } from './course.mjs';
test.after(stop);
const open = (o = {}) => openApp({ width: 390, height: 844, ...o });
const go = (page, u = 'u8', n = 0) => page.evaluate(([x, i]) => { const p = findPage(state.pages, x + 's'); navigate('push', () => { pageStack = [x, x + 's']; render(); }); songGo(p.id, songsOf(p)[i].id); }, [u, n]);
const say = (page, d, origin = 'https://www.youtube-nocookie.com') => page.evaluate(([i, o]) => window.dispatchEvent(new MessageEvent('message', { origin: o, data: JSON.stringify(i) })), [d, origin]);
/* made-up words, so no real song is in this public file */
const LINES = ['Yellow lanterns floating above the harbour', 'Grandmother whispers stories every evening', 'Seven sailors waiting beside the lighthouse', 'Morning breezes carry the smell of oranges', 'Little children dancing barefoot through puddles', 'Silver bicycles sleeping under the bridge'];
const TIMED = LINES.map((l, i) => `[00:${String(10 + i * 5)}.00] ${l}`).join('\n');
/* what a tap on play does, without going to YouTube */
const playing = () => { const v = document.getElementById('sgV'); v.classList.add('on'); v.innerHTML = '<iframe></iframe>'; };

test('every unit has five songs, and each exercise has one clear answer', async () => {
  const { page, close } = await open();
  const r = await page.evaluate(() => { const n = {}; SONGS.forEach((s) => { n[s.u] = (n[s.u] || 0) + 1; }); const three = (o) => o.length === 3 && new Set(o.map((x) => x.toLowerCase())).size === 3;
    return { n, ids: SONGS.filter((s) => s.y).map((s) => s.y), bad: SONGS.filter((s) => { const g = songSumGaps(s), h = s.ord || (s.half || []).map((x) => x[1]);
      return s.q.length !== 4 || s.q.some((q) => !three(q[1]) || !q[1][q[2]]) || s.tf.length !== 5 || new Set(s.tf.map((x) => x[1])).size !== 2 || h.length !== 4 || new Set(h).size !== 4 || s.v.length < 5 || (s.y && !(g && g.ans.length >= 8 && g.opts.every((o, i) => three(o) && o.includes(g.ans[i][0])))); }).map((s) => s.t) }; });
  assert.deepEqual(Object.values(r.n), Array(10).fill(5)); assert.deepEqual(r.bad, []); assert.equal(new Set(r.ids).size, 47);
  await close();
});

test('a songs page shows its five songs, and Back returns to it', async () => {
  const { page, close } = await open(); await go(page); await page.locator('.sg h1').waitFor();
  assert.deepEqual(await page.locator('.sg-tabs button').allInnerTexts(), ['Listen', 'Questions', 'Words', 'Lyrics']);
  await page.locator('.sg .search-back').click(); await page.locator('.sgl').waitFor(); assert.equal(await page.locator('.sgl .sgc').count(), 5);
  await close();
});

test('a gap opens a menu; check marks the answers and only the wrong ones come out', async () => {
  const { page, close } = await open(); await go(page); const box = page.locator('#sgS-sum'); assert.ok(await box.locator('.sg-go').isDisabled());
  await box.locator('.sg-gap').first().click(); assert.equal(await box.locator('.sg-pop button').count(), 3); await box.locator('h2').click(); assert.equal(await page.locator('.sg-pop').count(), 0);
  await box.locator('.sg-gap').first().click(); await box.locator('.sg-pop button').first().click(); assert.equal(await box.locator('.sg-gap.full').count(), 1);
  const n = await page.evaluate(() => { const g = songSt.sum; g.put = g.ans.map((a, i) => (i < 2 ? g.opts[i].find((o) => o !== a[0]) : a[0])); songPaint('sum'); return g.ans.length; });
  await box.locator('.sg-go').click(); assert.match(await box.locator('.sg-score').innerText(), new RegExp(`${n - 2}/${n}`)); assert.equal(await box.locator('.sg-gap.no').count(), 2);
  await box.locator('.sg-go').click(); assert.equal(await box.locator('.sg-gap.full').count(), n - 2);
  await page.evaluate(() => { const g = songSt.sum; g.put = g.ans.map((a) => a[0]); songPaint('sum'); }); await box.locator('.sg-go').click(); assert.match(await box.locator('.sg-score').innerText(), new RegExp(`${n}/${n}`));
  await close();
});

test('true or false, and choose the answer', async () => {
  const { page, close } = await open(); await go(page); const tf = await page.evaluate(() => songNow().tf.map((x) => x[1]));
  for (let i = 0; i < 5; i++) await page.locator('#sgS-tf .sg-q').nth(i).locator('.sg-o', { hasText: tf[i] ? 'True' : 'False' }).click();
  assert.match(await page.locator('#sgS-tf .sg-score').innerText(), /5\/5/);
  await page.evaluate(() => songTab('quiz')); const c = await page.evaluate(() => songNow().q.map((q) => q[2]));
  for (let i = 0; i < 4; i++) await page.locator('#sgS-q .sg-q').nth(i).locator('.sg-o').nth(i ? c[i] : (c[i] + 1) % 3).click();
  assert.match(await page.locator('#sgS-q .sg-score').innerText(), /3\/4/); await page.locator('#sgS-q .sg-go').click(); assert.equal(await page.locator('#sgS-q .sg-score').count(), 0);
  await close();
});

test('put the events in order; finish the sentences; match the words', async () => {
  const { page, close } = await open(); const find = (k) => page.evaluate((x) => { for (const p of ['u1','u2','u3','u4','u5','u6','u7','u8','u9','u10']) { const g = findPage(state.pages, p + 's'); const i = g ? songsOf(g).findIndex((s) => s[x] && s.y) : -1; if (i >= 0) return [p, i]; } }, k);
  await go(page, ...(await find('ord'))); assert.ok(await page.evaluate(() => songSt.ord.mix.some((x, i) => x !== i)));
  for (let i = 0; i < 4; i++) await page.locator('#sgS-ord .sg-o', { hasText: await page.evaluate((x) => songNow().ord[x], i) }).click(); assert.match(await page.locator('#sgS-ord .sg-score').innerText(), /4\/4/);
  await page.evaluate(() => closeSong()); await page.waitForTimeout(400); await go(page, ...(await find('half')));
  for (const i of [1, 0, 2, 3]) await page.locator('#sgS-half .sg-bank button', { hasText: await page.evaluate((x) => songNow().half[x][1], i) }).click();
  assert.match(await page.locator('#sgS-half .sg-score').innerText(), /2\/4/); await page.locator('#sgS-half .sg-go').click(); assert.equal(await page.locator('#sgS-half .sg-slot.full').count(), 2);
  await page.evaluate(() => songTab('quiz')); for (let i = 0; i < 5; i++) { await page.locator('#sgS-m .sg-chips button').nth(i).click(); if (!i) { await page.evaluate(() => songMTo(songSt.m.mix.find((x) => x !== songSt.v[0]))); assert.equal(await page.locator('#sgS-m .sg-o.no').count(), 1); } await page.evaluate((x) => songMTo(songSt.v[x]), i); }
  assert.match(await page.locator('#sgS-m .sg-score').innerText(), /5\/5/);
  await close();
});

test('the video keeps playing when the tab changes', async () => {
  const { page, close } = await open(); await go(page);
  await page.evaluate(() => { const v = document.getElementById('sgV'); v.classList.add('on'); v.innerHTML = '<iframe id="keep"></iframe>'; window.kept = document.getElementById('keep'); });
  for (const n of ['Questions', 'Words', 'Lyrics', 'Listen']) await page.locator('.sg-tabs button', { hasText: n }).click();
  assert.ok(await page.evaluate(() => document.getElementById('keep') === window.kept && window.kept.isConnected));
  await close();
});

test('words the teacher added: gaps made from the song, and the line being sung lights up', async () => {
  const { page, calls, close } = await open({ replies: { words: { words: '', timed: TIMED } } }); await go(page); await page.locator('#sgS-lyr .sg-gap').first().waitFor();
  assert.deepEqual(Object.keys(calls.find((c) => c.fn === 'songs')).sort(), ['fn', 'id', 'token']);
  assert.ok(await page.evaluate(() => { const g = songSt.lyr; return g.ans.length === 6 && g.opts.every((o, i) => new Set(o.map((x) => x.toLowerCase())).size === 3 && o.includes(g.ans[i][0])); }));
  await page.evaluate(() => songTab('lyrics')); assert.equal(await page.locator('#sgLy button').count(), 6); assert.equal(await page.locator('#sgLy .now').count(), 0);
  await say(page, { event: 'infoDelivery', info: { playerState: 1, currentTime: 21, duration: 60 } }); assert.equal(await page.locator('#sgLy .now').innerText(), LINES[2]); assert.equal(await page.locator('.c-t').innerText(), '0:21');
  await say(page, { event: 'infoDelivery', info: { currentTime: 36 } }); assert.equal(await page.locator('#sgLy .now').innerText(), LINES[5]);
  await close();
});

test('without the words there is a link, and nothing is asked for a visitor', async () => {
  const c = makeCourse(); c.pages.push(unit(1, 'What a Personality', ['A Story', 'Another Story']));
  const { page, calls, close } = await open({ profile: null, course: c }); await go(page, 'u1'); await page.evaluate(() => songTab('lyrics')); assert.match(await page.locator('a.sg-go').getAttribute('href'), /^https:\/\/genius\.com\/search\?q=/); assert.equal(calls.filter((c) => c.fn === 'songs').length, 0);
  await close();
});

test('lines with times are read in every usual form', async () => {
  const { page, close } = await open();
  const r = await page.evaluate(() => songParse('[ar:Someone]\n[00:05.50][01:05.50]Again\n[00:01.00] <00:01.00> First\n[00:09]\n[Chorus]').map((x) => [x.t, x.x])); assert.deepEqual(r, [[1, 'First'], [5.5, 'Again'], [65.5, 'Again']]);
  assert.deepEqual(await page.evaluate(() => songParse('[Verse 1]\nOne line\n\nTwo lines').map((x) => [x.x, !!x.h])), [['Verse 1', true], ['One line', false], ['Two lines', false]]);
  await close();
});

const ownCourse = () => { const c = makeCourse(), p = c.pages.find((x) => x.id === 'u9').children.find((x) => x.id === 'u9s');
  p.blocks = [{ id: 'own', type: 'audio', label: 'Hand in Hand', url: 'https://example.test/a.mp3' }, { id: 'w', type: 'text', text: '<div>We <b>(1) ________</b> the bread</div><div>and <b>(2) ________</b> the soup</div><div>then we <b>(3) ________</b> it</div>' }, { id: 'k', type: 'toggle', title: 'Answer key', blocks: [{ id: 'kt', type: 'text', text: '<div><b>1.</b> chop</div><div><b>2.</b> taste</div><div><b>3.</b> share</div>' }] }]; return c; };
test('the teacher’s own song: gaps come from the answer key, and the words are complete', async () => {
  const { page, close } = await open({ course: ownCourse() }); await go(page, 'u9'); assert.equal(await page.locator('.sg h1').innerText(), 'Hand in Hand');
  const box = page.locator('#sgS-lyr'); assert.equal(await box.locator('.sg-gap').count(), 3); assert.equal(await page.locator('.sg .xp audio').count(), 1); assert.doesNotMatch(await page.locator('#sgBody').innerText(), /Answer key/);
  for (const [i, w] of ['chop', 'taste', 'share'].entries()) { await box.locator('.sg-gap').nth(i).click(); await box.locator('.sg-pop button', { hasText: w }).click(); }
  await box.locator('.sg-go').click(); assert.match(await box.locator('.sg-score').innerText(), /3\/3/);
  await page.evaluate(() => songTab('lyrics')); assert.match(await page.locator('.sg-ly').innerText(), /We chop the bread/);
  await close();
});

test('the teacher can set the times by tapping; a student never sees that button', async () => {
  const { page, close } = await open({ course: ownCourse() }); await go(page, 'u9'); await page.evaluate(() => songTab('lyrics')); assert.equal(await page.getByText('Teacher: set the times').count(), 0);
  await page.evaluate(() => { teacherView = true; songTap(); }); for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Now', exact: true }).click();
  const v = await page.locator('#sgTa').inputValue(); assert.equal(v.split('\n').length, 3); assert.match(v, /^\[00:00\.00\] We chop the bread/);
  await close();
});

test('360 px and large text: nothing runs off the side, and buttons are big enough', async () => {
  const { page, close } = await open({ width: 360, large: true, replies: { words: { words: '', timed: TIMED } } }); await go(page); await page.locator('#sgS-lyr').waitFor(); await page.evaluate(playing);
  for (const t of ['listen', 'quiz', 'words', 'lyrics']) { await page.evaluate((x) => songTab(x), t); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t); assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sg-tabs button,.sg-bank button,.sg-chips button,.sg-o,.sg-go,.sg-nx,.sg-ctl button,.sg-ly button,.sg .rv-say')].filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.className)), []); }
  await page.evaluate(() => songTab('listen')); const n = await page.locator('.sg-gap').count();
  for (let i = 0; i < n; i++) { const r = await page.evaluate((x) => { document.querySelectorAll('.sg-gap')[x].click(); const b = document.querySelector('.sg-pop').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; }, i); assert.ok(r, 'menu ' + i); }
  await close();
});

test('anything else the teacher puts on a songs page still shows under the songs', async () => {
  const c = makeCourse(), p = c.pages.find((x) => x.id === 'u8').children.find((x) => x.id === 'u8s');
  p.blocks = [{ id: 'note', type: 'text', text: 'Bring your headphones on Tuesday' }];
  const { page, close } = await open({ course: c }); await page.evaluate(() => navigate('push', () => { pageStack = ['u8', 'u8s']; render(); }));
  assert.equal(await page.locator('.sgl .sgc').count(), 5); assert.ok(await page.getByText('Bring your headphones on Tuesday').isVisible());
  await close();
});

test('the player follows the song; only YouTube can say so', async () => {
  const { page, close } = await open(); await go(page); const live = () => page.evaluate(() => document.querySelector('.sg').classList.contains('live')), st = (n) => ({ event: 'onStateChange', info: n });
  await say(page, st(1), 'https://example.test'); assert.equal(await live(), false); await say(page, st(1)); assert.equal(await live(), true); await say(page, st(2)); assert.equal(await live(), false);
  await close();
});

test('every song has a picture of its own, cut around the star, and never past the edge of the video', async () => {
  const { page, close } = await open(); const l = await page.evaluate(() => SONGS.filter((s) => s.y).map((s) => [s.t, s.p]));
  for (const [t, p] of l) { assert.ok(p && /^(maxresdefault|(maxres|sd)[123])$/.test(p[0]), t); const seen = 100 / p[2] * 100, half = seen * .485 * (p[1] === '4/3' ? 4 / 3 : 1) / 2; assert.ok(p[3] - half >= 0 && p[3] + half <= 100.1 && p[4] >= 0 && p[4] + seen <= 100.2, t); }
  await close();
});

test('the songs come first: photos fill their cards, with no banner and no sound bars', async () => {
  const { page, close } = await open(); await page.evaluate(() => navigate('push', () => { pageStack = ['u8', 'u8s']; render(); })); await page.locator('.sgl').waitFor(); await page.waitForTimeout(500);
  assert.equal(await page.locator('.sgh,.sgc-w,.c-w').count(), 0); assert.ok(await page.evaluate(() => document.querySelector('.sgp h1').getBoundingClientRect().height < 50));
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.sgc')].map((c) => { const a = c.getBoundingClientRect(), b = c.querySelector('.sgc-a').getBoundingClientRect(), t = c.querySelector('b').getBoundingClientRect(); return Math.abs(a.height - b.height) < 1 && t.top > a.top && t.bottom < a.bottom; })), Array(5).fill(true));
  assert.deepEqual(await page.evaluate(() => SONGS.filter((s) => s.top).map((s) => s.u)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); assert.equal(await page.locator('.sgl .sgc b').first().innerText(), await page.evaluate(() => SONGS.find((s) => s.u === 8 && s.top).t));
  await close();
});

test('the player buttons come with the video, which then stays on the screen', async () => {
  const { page, close } = await open(); await go(page); const deck = () => page.evaluate(() => getComputedStyle(document.querySelector('.sg-deck')).position), ctl = page.locator('.sg-ctl');
  assert.ok(!(await ctl.isVisible())); assert.notEqual(await deck(), 'sticky');
  assert.ok(await page.evaluate(() => { const b = document.querySelector('.sg-play i').getBoundingClientRect(); return b.width >= 60 && b.bottom < innerHeight; })); await page.evaluate(playing); assert.ok(await ctl.isVisible()); assert.equal(await deck(), 'sticky'); assert.ok(await page.evaluate(() => { const b = document.querySelector('.sg-v').getBoundingClientRect(); return b.height < b.width * .6; }));
  await say(page, { event: 'infoDelivery', info: { playerState: 1, currentTime: 30, duration: 60 } }); assert.match(await page.evaluate(() => document.querySelector('.sg-ctl').style.getPropertyValue('--p')), /^50(\.\d+)?%$/);
  await close();
});

test('a video song tells its story backstage, only on the first tab; the teacher’s own song has no story', async () => {
  const { page, close } = await open(); const bad = await page.evaluate(() => SONGS.filter((s) => s.y && !(s.yr > 1960 && s.fun && s.fun.split(' ').length >= 12 && s.fun.split(' ').length <= 45)).map((s) => s.t)); assert.deepEqual(bad, []);
  await go(page); assert.equal(await page.locator('.sg-fun p').innerText(), await page.evaluate(() => songNow().fun)); assert.match(await page.locator('.sg-fun').innerText(), new RegExp(await page.evaluate(() => String(songNow().yr))));
  await page.evaluate(() => songTab('quiz')); assert.equal(await page.locator('.sg-fun').count(), 0);
  await close();
  const own = await open({ course: ownCourse() }); await go(own.page, 'u9'); assert.equal(await own.page.locator('.sg-fun').count(), 0); await own.close();
});
