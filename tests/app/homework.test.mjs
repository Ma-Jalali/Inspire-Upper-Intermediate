import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, day, DONE, OPEN, SOON } from './harness.mjs';
after(stop);

const D = '2027-01-12', text = (page, sel) => page.locator(sel).first().innerText();
const ITEMS = [
  { k: 'mc', prompt: 'She ___ here since May.', options: ['is', 'has been', 'was'], pts: 1 },
  { k: 'gap', prompt: 'I look forward to [[_]] you.', pts: 1 },
  { k: 'dd', prompt: 'He is good [[_]] maths and keen [[_]] art.', dds: [['at', 'in'], ['on', 'for']], pts: 2 },
  { k: 'match', prompt: 'Match the words.', style: 'abc', options: ['a small meal', 'a hot drink'], items: ['tea', 'snack'], pts: 2 }];
const ANSWERS = [1, 'seeing', [0, 0], [1, 0]];
const RES = { correct: 6, total: 6, res: [{ ok: [true], right: 1 }, { ok: [true], right: ['seeing'] }, { ok: [true, true], right: [0, 0] }, { ok: [true, true], right: [1, 0] }] };
const open = (part = 2, over = {}) => ({ day: D, part, kind: 'review', title: 'Fix my mistakes', unit: 8, due: '2027-01-13', closes: '2027-01-17', state: 'open', lesson: null, reading: null, items: ITEMS, practiceOnly: false, ...over });
const week = (tue) => hwWith({ week: [day(0, DONE), day(1, tue), day(2, SOON), day(3, SOON)] });
const start = (over = {}) => openApp({ profile: profileWith({ hw: week(['done', 'open', 'open']) }), ...over, replies: { hw: (b) => open(b.part), ...(over.replies || {}) } });
const go = async (page, part = 2) => { await page.evaluate(([d, n]) => acctHwOpen(d, n), [D, part]); await page.locator('.hw-q').first().waitFor(); };
const fill = async (page) => {
  await page.locator('.hw-opt').nth(1).click(); await page.locator('.hw-gap').fill('seeing');
  for (const [i, v] of [[0, '0'], [1, '0'], [2, '1'], [3, '0']]) await page.locator('.hw-dd').nth(i).selectOption(v);
};
const send = async (page) => { await page.locator('#hwSendBtn').click(); await page.locator('.hw-confirm .hw-send:not(.ghost)').click(); };
const values = (page) => page.evaluate(() => JSON.parse(JSON.stringify(acctHw.answers)));
const FILLED = [1, ['seeing'], [0, 0], [1, 0]];
const kept = (page) => page.evaluate(() => deviceGet('hw-keep', null));
const closeSheet = async (page) => { await page.locator('.hw-x').click(); await page.locator('#hwSheet').waitFor({ state: 'detached' }); };

test('the title says which part this is', async () => {
  const { page, calls, close } = await start(); await go(page);
  assert.match(await text(page, '.hw-top-t'), /Tuesday homework\s+Part 2 of 3 · Fix my mistakes · 5 min/);
  /* the app also looks for chat messages in the background, so the last call may be that one */
  assert.deepEqual(calls.filter((c) => c.action === 'hw').map((c) => [c.day, c.part]), [[D, 2]]);
  await close();
});

test('answers stay when the homework is closed and opened again', async () => {
  const { page, close } = await start(); await go(page); await fill(page); await closeSheet(page); await go(page);
  assert.deepEqual(await values(page), FILLED);
  assert.equal(await page.locator('.hw-opt.picked').innerText(), 'has been'); assert.equal(await page.locator('.hw-gap').inputValue(), 'seeing');
  assert.equal(await page.locator('#hwSendBtn').isEnabled(), true);
  /* the other parts have their own answers */
  await closeSheet(page); await go(page, 3); assert.deepEqual((await values(page))[0], -1);
  await close();
});

test('answers never land on different questions', async () => {
  let items = ITEMS; const { page, close } = await start({ replies: { hw: () => open(2, { items }) } });
  await go(page); await fill(page); await closeSheet(page);
  items = [{ ...ITEMS[0], prompt: 'A new question' }, ...ITEMS.slice(1)]; await go(page);
  assert.deepEqual(await values(page), [-1, [''], [-1, -1], [-1, -1]]);
  await close();
});

test('another student on the same phone starts empty, and old weeks are cleaned up', async () => {
  const storage = { 'cbh-hw-keep': { user: 'someone', parts: { [D + '|2']: { sig: 'x', answers: FILLED } } } };
  const a = await start({ storage }); await go(a.page); assert.deepEqual((await values(a.page))[0], -1);
  await a.page.locator('.hw-opt').nth(1).click(); assert.equal((await kept(a.page)).user, 'janey'); assert.deepEqual(Object.keys((await kept(a.page)).parts), [D + '|2']); await a.close();
  const b = await start({ storage: { 'cbh-hw-keep': { user: 'janey', parts: { '2027-01-05|1': { sig: 'x', answers: [1] } } } } }); await go(b.page); await b.page.locator('.hw-opt').nth(1).click();
  assert.deepEqual(Object.keys((await kept(b.page)).parts), [D + '|2']); await b.close();
});

test('sending: one call, answers cleared, one activity, then the next part', async () => {
  const after1 = week(['done', 'done', 'open']);
  const { page, calls, close } = await start({ replies: { hw: (b) => open(b.part, b.part === 3 ? { title: 'Never Too Late to Start' } : {}), hwSubmit: async () => { await new Promise((r) => setTimeout(r, 150)); return { ...open(), answers: FILLED, result: RES, late: false, hw: after1 }; } } });
  await go(page); await fill(page); await page.locator('#hwSendBtn').click();
  await page.evaluate(() => { acctHwSend(); acctHwSend(); }); await page.locator('.hw-result').waitFor();
  const sent = calls.filter((c) => c.action === 'hwSubmit'); assert.equal(sent.length, 1); assert.equal(sent[0].part, 2); assert.deepEqual(sent[0].answers, FILLED);
  assert.match(await text(page, '.hw-result'), /6\s+of 6/);
  assert.equal(await kept(page).then((k) => Object.keys((k || { parts: {} }).parts).length), 0);
  assert.equal(await page.evaluate(() => (deviceGet('counts', {}).homework)), 1);
  assert.match(await text(page, '.hw-foot'), /Next: Read “Never Too Late to Start”/);
  await page.locator('.hw-foot .hw-send:not(.ghost)').click(); await page.waitForFunction(() => acctHw && acctHw.part === 3 && acctHw.data);
  assert.match(await text(page, '.hw-top-t'), /Part 3 of 3/);
  await close();
});

test('the last part says "Done for today" and the page is up to date', async () => {
  const { page, close } = await start({ profile: profileWith({ hw: week(['done', 'open', 'done']) }), replies: { hwSubmit: () => ({ ...open(), answers: FILLED, result: RES, late: false, hw: week(DONE) }) } });
  await page.evaluate(() => acctGo('hw')); await go(page); await fill(page); await send(page); await page.locator('.hw-result').waitFor();
  await page.getByText('Done for today').click(); await page.locator('#hwSheet').waitFor({ state: 'detached' });
  assert.match(await text(page, '.hwc'), /You’re done for today/);
  await close();
});

test('an answer the server already had is shown, and is not counted twice', async () => {
  const { page, close } = await start({ replies: { hwSubmit: () => ({ ...open(), answers: FILLED, result: RES, already: true, late: false, hw: week(['done', 'done', 'open']) }) } });
  await go(page); await fill(page); await send(page); await page.locator('.hw-result').waitFor();
  assert.equal(await page.evaluate(() => deviceGet('counts', {}).homework || 0), 0);
  await close();
});

test('no internet: the answers stay and the student is told', async () => {
  const { page, close } = await start({ replies: { hwSubmit: () => 'offline' } }); await go(page); await fill(page); await send(page);
  await page.locator('.hw-err').waitFor(); assert.match(await text(page, '.hw-err'), /Could not send\. Check your internet and try again\./);
  assert.deepEqual(await values(page), FILLED); await closeSheet(page); await go(page); assert.deepEqual(await values(page), FILLED);
  await close();
});

test('no internet when opening: a clear message and a way to try again', async () => {
  let ok = false; const { page, close } = await start({ replies: { hw: () => ok ? open() : 'offline' } });
  await page.evaluate((d) => acctHwOpen(d, 2), D); await page.locator('.hw-err').waitFor(); assert.match(await text(page, '.hw-err'), /Check your internet/);
  ok = true; await page.getByRole('button', { name: 'Try again' }).click(); await page.locator('.hw-q').first().waitFor();
  await close();
});

test('closed on Sunday while it was open: answers stay, and it becomes practice', async () => {
  let over = false; const words = 'This homework closed on Sunday. You can still use it as practice.';
  const { page, close } = await start({ replies: { hw: () => over ? open(2, { state: 'over', practiceOnly: true, result: { correct: 0, total: 6, res: RES.res.map((r) => ({ ...r, ok: [false] })) } }) : open(), hwSubmit: () => { over = true; return { status: 409, json: { error: words, closed: true } }; } } });
  await go(page); await fill(page); await send(page); await page.getByText('Check my answers').waitFor();
  assert.match(await text(page, '.hw-note'), new RegExp(words.replace(/\./g, '\\.'))); assert.deepEqual(await values(page), FILLED);
  assert.equal(await page.locator('.hw-result').count(), 0);
  await page.getByText('Check my answers').click(); assert.equal(await page.locator('.hw-q.done-right').count(), 4);
  await close();
});

test('a closed part opens for practice, with no score', async () => {
  const { page, close } = await start({ replies: { hw: () => open(2, { state: 'over', practiceOnly: true, result: { correct: 0, total: 6, res: RES.res } }) } });
  await go(page); assert.equal(await page.locator('.hw-result').count(), 0); assert.match(await text(page, '.hw-note'), /practice/i); assert.equal(await page.locator('.hw-q.done-wrong').count(), 0);
  assert.equal(await page.locator('#hwSendBtn').count(), 0); await close();
});

test('part 3 on Tuesday shows the story, open, above the questions', async () => {
  const { page, close } = await start({ replies: { hw: () => open(3, { kind: 'reading', title: 'Never Too Late to Start', reading: { title: 'Never Too Late to Start', block: 'u8s1a', page: 'u8r' } }) } });
  await go(page, 3); assert.equal(await page.locator('.hw-read').evaluate((e) => e.open), true);
  assert.match(await text(page, '.hw-read'), /This is the first line of the story\./);
  assert.ok((await page.locator('.hw-read').boundingBox()).y < (await page.locator('.hw-q').first().boundingBox()).y);
  await close();
});

test('closing while it sends is safe', async () => {
  const { page, close } = await start({ replies: { hwSubmit: async () => { await new Promise((r) => setTimeout(r, 400)); return { ...open(), answers: FILLED, result: RES, hw: week(['done', 'done', 'open']) }; } } });
  await page.evaluate(() => acctGo('hw')); await go(page); await fill(page); await send(page); await closeSheet(page); await page.waitForTimeout(1200);
  assert.match(await text(page, '.hwc'), /5 minutes left/); assert.equal(await page.evaluate(() => Object.keys(deviceGet('hw-keep', { parts: {} }).parts).length), 0);
  await close();
});

test('a slow refresh does not bring the old homework back', async () => {
  const profile = profileWith({ hw: week(['done', 'open', 'open']) }); let slow = false;
  const { page, close } = await start({ profile, replies: { me: async () => { if (slow) await new Promise((r) => setTimeout(r, 700)); return { profile: JSON.parse(JSON.stringify(profile)) }; }, hwSubmit: () => ({ ...open(), answers: FILLED, result: RES, hw: week(['done', 'done', 'open']) }) } });
  await go(page); await fill(page); await page.waitForTimeout(200); slow = true; await page.evaluate(() => { acctRefresh(); }); await send(page); await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => acct.profile.hw.week[1].doneParts), 2);
  await close();
});

test('the homework screen fits at 360 and the controls are easy to tap', async () => {
  const { page, close } = await start({ width: 360, height: 740, large: true }); await go(page);
  const wide = await page.locator('#hwSheet').evaluate((e) => e.scrollWidth - e.clientWidth); assert.ok(wide <= 0, 'too wide by ' + wide);
  const small = await page.locator('#hwSheet button, #hwSheet input, #hwSheet select').evaluateAll((b) => b.filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.className + x.getBoundingClientRect().height)); assert.deepEqual(small, []);
  assert.ok(await page.locator('.hw-gap').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)) >= 16, 'iPhones zoom in on smaller text');
  await close();
});
