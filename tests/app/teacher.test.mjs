/* The teacher's sign-in: only a signed-in teacher can edit, every change carries the sign-in, and messages can be answered. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, teacherIn } from './harness.mjs';
after(stop);
const LINK = 'L'.repeat(43), OK = { access_token: 'a.b.c', refresh_token: 'r2', expires_in: 3600, user: { email: 'teacher@example.test' } };
const writes = (calls) => calls.filter((c) => c.fn === 'storage' && /page-tree/.test(c.body || ''));
const settings = (page) => page.evaluate(() => switchTab('settings'));
const save = (page, t) => page.evaluate(async (t) => { state.title = t; await persist(); }, t);

test('a student sees no editing switch, no PIN, and nothing they do is saved to the course', async () => {
  const { page, close, calls } = await openApp();
  await settings(page); const words = await page.locator('#app').innerText();
  assert.doesNotMatch(words, /Editing mode|PIN/); assert.match(words, /Teacher sign in/);
  await page.evaluate(() => setEditMode(true)); assert.equal(await page.evaluate(() => editMode), false); await page.locator('#tchPassIn').waitFor();
  await save(page, 'Mine now'); assert.equal(writes(calls).length, 0); await close();
});

test('signing in opens editing, and a save carries the sign-in', async () => {
  const { page, close, calls } = await openApp({ profile: null, replies: { isTeacher: true, auth: (path) => /password/.test(path) ? OK : {} } });
  await settings(page); await page.getByText('Teacher sign in').click();
  await page.fill('#tchMailIn', 'teacher@example.test'); await page.fill('#tchPassIn', 'a good long one'); await page.keyboard.press('Enter');
  await page.locator('.tch-card').waitFor();
  await page.locator('.tch-card .switch').click(); assert.equal(await page.evaluate(() => editMode), true);
  await save(page, 'New title'); assert.equal(writes(calls).at(-1).auth, 'Bearer a.b.c');
  assert.equal('pin' in JSON.parse(JSON.parse(writes(calls).at(-1).body)[0].value), false);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /a good long one/);
  await page.reload(); await page.waitForFunction(() => typeof booted !== 'undefined' && booted); assert.equal(await page.evaluate(() => tchIn()), true); await close();
});

test('another account, or a wrong password, is not the teacher', async () => {
  let a = OK; const { page, close } = await openApp({ profile: null, replies: { isTeacher: false, auth: () => a } });
  for (const x of [OK, { status: 400, json: { msg: 'Invalid login credentials' } }]) {
    a = x; await page.evaluate(() => { tchMail = 'x@example.test'; tchOpen(); }); await page.fill('#tchPassIn', 'whatever it is'); await page.keyboard.press('Enter');
    await page.getByText('don’t match').waitFor(); assert.equal(await page.evaluate(() => tchIn()), false); await page.evaluate(() => { acctSheet = null; render(); });
  }
  await close();
});

test('the private link lets the teacher choose a password and signs in', async () => {
  const { page, close, calls } = await openApp({ profile: null, hash: '#teacher=' + LINK, replies: { isTeacher: true, setup: { email: 'teacher@example.test' }, auth: () => OK } });
  await page.locator('#tchPassIn').waitFor(); assert.doesNotMatch(page.url(), /teacher=/);
  await page.fill('#tchPassIn', 'short'); await page.keyboard.press('Enter'); await page.getByText('at least 10 characters.').waitFor();
  assert.equal(calls.filter((c) => c.action === 'setup').length, 0);
  await page.fill('#tchPassIn', 'a good long one'); await page.keyboard.press('Enter'); await page.waitForFunction(() => tchIn());
  const c = calls.find((c) => c.action === 'setup'); assert.deepEqual([c.token, c.password], [LINK, 'a good long one']); await close();
});

test('a used link says so and stays signed out', async () => {
  const { page, close } = await openApp({ profile: null, hash: '#teacher=' + LINK, replies: { setup: { status: 403, json: { error: 'This link was already used or is too old. Ask for a new one.' } } } });
  await page.locator('#tchPassIn').waitFor(); await page.fill('#tchPassIn', 'a good long one'); await page.keyboard.press('Enter');
  await page.getByText('already used').waitFor(); assert.equal(await page.evaluate(() => tchIn()), false); await close();
});

test('an old sign-in renews itself before saving, once', async () => {
  const { page, close, calls } = await openApp({ storage: teacherIn(1), replies: { auth: (path, b) => b.refresh_token === 'r1' ? OK : { status: 400, json: {} } } });
  await page.evaluate(async () => { editMode = true; await Promise.all([persist(), tchToken(), tchToken()]); });
  assert.equal(writes(calls).at(-1).auth, 'Bearer a.b.c'); assert.equal(calls.filter((c) => c.fn === 'auth').length, 1); await close();
});

test('signed out in the middle of editing: the change waits and is saved after signing in again', async () => {
  let refuse = true; const { page, close, calls } = await openApp({ storage: teacherIn(), replies: { isTeacher: true, auth: () => OK, storage: () => refuse ? 401 : 0 } });
  await page.evaluate(() => { editMode = true; render(); }); await save(page, 'Kept title');
  await page.getByText('Not saved yet').waitFor(); assert.equal(await page.evaluate(() => state.title), 'Kept title');
  refuse = false; const n = writes(calls).length; await page.fill('#tchMailIn', 'teacher@example.test'); await page.fill('#tchPassIn', 'a good long one'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => tchIn()); await page.waitForTimeout(300);
  assert.equal(writes(calls).length, n + 1); assert.match(writes(calls).at(-1).body, /Kept title/); await close();
});

test('no internet while renewing keeps the teacher signed in', async () => {
  const { page, close } = await openApp({ storage: teacherIn(1), replies: { auth: () => 'offline' } });
  await page.evaluate(async () => { editMode = true; await persist(); });
  assert.equal(await page.evaluate(() => tchIn()), true); assert.match(await page.locator('#saveStatus').innerText(), /NOT saved/); await close();
});

const at = (m) => '2027-01-12T07:0' + m + ':00Z';
const inbox = { on: true, me: 'teacher', sig: 's', rooms: [{ id: 's:janey', kind: 'student', name: 'Janey Lee', people: null, seenTo: 0, count: 1, new: 1 }, { id: 's:tom', kind: 'student', name: 'Tom Park', people: null, seenTo: 9, count: 1, new: 0 }],
  msgs: [{ id: 1, room: 's:tom', from: 'me', text: 'Well done', at: at(1), file: null }, { id: 2, room: 's:janey', from: 'Janey', text: 'Can you check my writing?', at: at(2), file: null }] };
test('the teacher reads and answers a student', async () => {
  const { page, close, calls } = await openApp({ profile: null, storage: teacherIn(), replies: { chat: (b) => b.wait ? new Promise(() => {}) : inbox, chatSeen: { ok: true }, chatSend: (b) => ({ msg: { id: 3, room: b.room, from: 'me', text: b.text, at: at(9), file: null } }) } });
  const row = page.locator('#homeChat .mbx-row'); await row.waitFor(); assert.match(await row.innerText(), /Janey: Can you check my writing/); await row.click();
  const list = page.locator('.mbx-li'); await list.first().waitFor(); assert.match(await list.first().innerText(), /Janey Lee/); assert.match(await list.nth(1).innerText(), /Tom Park/);
  assert.doesNotMatch(await page.locator('#mbxRooms').innerText(), /Your group|only for Mark/); await list.first().click();
  await page.locator('#mbxText').fill('Yes, send it to me.'); assert.equal(await page.locator('#mbxText').getAttribute('placeholder'), 'Write to Janey');
  await page.waitForTimeout(600); await page.locator('#mbxOut').click(); await page.waitForFunction(() => mbx.msgs.some((m) => m.id === 3));
  const c = calls.find((c) => c.action === 'chatSend'); assert.deepEqual([c.fn, c.room, c.auth, c.token], ['teacher', 's:janey', 'Bearer a.b.c', undefined]);
  assert.ok(calls.some((c) => c.action === 'chatSeen' && c.room === 's:janey' && c.id === 2));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/chat.png' });
  await close();
});

test('signing out takes the sign-in and the messages off the device', async () => {
  const { page, close } = await openApp({ profile: null, storage: teacherIn(), replies: { chat: inbox } });
  await page.locator('#homeChat .mbx-row').waitFor(); await settings(page); page.on('dialog', (d) => d.accept());
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/settings.png' });
  await page.getByText('Sign out', { exact: true }).click(); await page.waitForTimeout(200);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /a\.b\.c|check my writing/); assert.equal(await page.evaluate(() => editMode || teacherView), false); await close();
});
