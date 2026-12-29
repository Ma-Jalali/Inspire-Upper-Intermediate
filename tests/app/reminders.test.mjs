import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, day, DONE, SOON } from './harness.mjs';
after(stop);

const D = '2027-01-12', IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ITEM = [{ k: 'mc', prompt: 'One?', options: ['a', 'b'], pts: 1 }], PART = { day: D, part: 1, kind: 'vocab', title: 'Vocabulary', unit: 8, items: ITEM };
const hw = (n) => hwWith({ week: [day(0, DONE), day(1, [0, 1, 2].map((i) => (i < n ? 'done' : 'open'))), day(2, SOON), day(3, SOON)] });
const start = async (over = {}, phone = {}) => {
  const app = await openApp({ profile: profileWith({ hw: hw(0) }), ...over, replies: { hw: (b) => ({ ...PART, part: b.part }), hwSubmit: (b) => ({ ...PART, part: b.part, answers: [0], result: { correct: 1, total: 1, res: [{ ok: [true], right: 0 }] }, hw: hw(b.part) }), ...(over.replies || {}) } });
  /* a phone that can show notifications */
  await app.page.evaluate(({ supported = true, permission = 'default', answer = 'granted' }) => {
    window.pushSupported = () => supported; window.pushSub = async () => ({ endpoint: 'https://push.example.test/1', keys: { p256dh: 'k', auth: 'a' } });
    window.__asked = 0; window.Notification = { permission, requestPermission: async () => { window.__asked++; window.Notification.permission = answer; return answer; } };
  }, phone);
  return app;
};
const send = async (page, part = 1) => { await page.evaluate(([d, n]) => acctHwOpen(d, n), [D, part]); await page.locator('.hw-opt').first().click(); await page.locator('#hwSendBtn').click(); await page.locator('.hw-confirm .hw-send:not(.ghost)').click(); await page.locator('.hw-result').waitFor(); };
const ask = (page) => page.locator('#hwSheet .hw-ask');
const store = (page, k) => page.evaluate((x) => deviceGet(x, null), k);
const DAYS = 864e5, NOW = Date.parse('2027-01-12T19:10:00+11:00');

test('asks after the first sent part, once', async () => {
  const { page, close } = await start(); await send(page);
  assert.match(await ask(page).innerText(), /Want a reminder when homework is waiting\?/);
  assert.deepEqual(await store(page, 'hw-remind'), { user: 'janey', asked: 1, next: NOW + 14 * DAYS });
  await ask(page).getByText('Not now').click(); assert.equal(await ask(page).count(), 0);
  await send(page, 2); assert.equal(await ask(page).count(), 0);
  await close();
});

test('waits 14 days, and asks three times at most', async () => {
  const at = async (kept) => { const { page, close } = await start({ storage: { 'cbh-hw-remind': kept } }); await send(page); const n = await ask(page).count(); await close(); return n; };
  assert.equal(await at({ user: 'janey', asked: 1, next: NOW + 1000 }), 0);
  assert.equal(await at({ user: 'janey', asked: 1, next: NOW - 1000 }), 1);
  assert.equal(await at({ user: 'janey', asked: 3, next: NOW - 1000 }), 0);
  assert.equal(await at({ user: 'someone', asked: 3, next: NOW + 1000 }), 1);
});

test('never asks when reminders are on, blocked, or not possible', async () => {
  for (const [over, phone] of [[{ storage: { 'cbh-reminder-prefs': { on: true, time: '18:00' } } }, {}], [{}, { permission: 'denied' }], [{}, { supported: false }]]) {
    const { page, close } = await start(over, phone); await send(page); assert.equal(await ask(page).count(), 0); await close();
  }
});

test('Yes turns them on for 12:30, privately', async () => {
  const { page, calls, close } = await start(); await send(page); await ask(page).getByText('Yes', { exact: true }).click();
  await page.getByText(/Reminders are on/).waitFor(); assert.match(await ask(page).innerText(), /12:30/);
  const c = calls.find((x) => x.action === 'pushSave'); assert.equal(c.time, '12:30'); assert.equal(c.on, true); assert.equal(c.sub.endpoint, 'https://push.example.test/1'); assert.ok(c.device);
  await page.waitForTimeout(2300); assert.deepEqual(calls.filter((x) => x.fn === 'storage' && /push/.test(x.body)), []);
  await close();
});

test('Yes keeps the time this student chose before', async () => {
  const { page, calls, close } = await start({ storage: { 'cbh-reminder-prefs': { on: false, time: '20:15' } } }); await send(page); await ask(page).getByText('Yes', { exact: true }).click();
  await page.getByText(/Reminders are on/).waitFor(); assert.equal(calls.find((x) => x.action === 'pushSave').time, '20:15'); await close();
});

test('Yes, but the phone says no: a kind sentence, and nothing is saved', async () => {
  const { page, calls, close } = await start({}, { answer: 'denied' }); await send(page); await ask(page).getByText('Yes', { exact: true }).click();
  await page.getByText(/blocked/).waitFor(); assert.equal(calls.filter((x) => x.action === 'pushSave').length, 0); assert.equal(await page.evaluate(() => reminderPrefs.on), false); await close();
});

test('on an iPhone in the browser, Yes shows how to add the app to the Home Screen', async () => {
  const { page, close } = await start({ userAgent: IPHONE }, { supported: false }); await send(page); await ask(page).getByText('Yes', { exact: true }).click();
  const box = page.getByText('Add it to your Home Screen'); await box.waitFor();
  assert.equal(await box.evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), true);
  await close();
});

test('Settings talks about homework when signed in, and about study when not', async () => {
  const { page, calls, close } = await start(); await page.evaluate(() => switchTab('settings'));
  const t = await page.locator('#app').innerText(); assert.match(t, /Homework reminders/); assert.doesNotMatch(t, /Study reminders|nudge/);
  await page.evaluate(() => toggleStudyReminders()); await page.waitForTimeout(100); assert.equal(calls.find((x) => x.action === 'pushSave').time, '12:30');
  assert.match(await page.locator('#app').innerText(), /only when homework is waiting/);
  await page.evaluate(() => toggleStudyReminders()); await page.waitForTimeout(100); assert.equal(calls.filter((x) => x.action === 'pushSave').at(-1).on, false);
  await close();
  const v = await start({ profile: null }); await v.page.evaluate(() => switchTab('settings')); assert.match(await v.page.locator('#app').innerText(), /Study reminders/);
  await v.page.evaluate(() => toggleStudyReminders()); await v.page.waitForTimeout(100); assert.equal(v.calls.filter((x) => x.fn === 'storage' && /push:/.test(x.body)).length, 1); await v.close();
});

test('signed in: no "you haven’t studied" message', async () => {
  const { page, close } = await start({ storage: { 'cbh-reminder-prefs': { on: true, time: '08:00' } } }); await page.evaluate(() => checkReminderDue());
  await page.waitForTimeout(100); assert.equal(await store(page, 'reminder-shown'), null); await close();
});

test('signing out forgets this phone first; the next student is asked fresh', async () => {
  const { page, calls, close } = await start({ storage: { 'cbh-reminder-prefs': { on: true, time: '18:00' } } }); page.on('dialog', (d) => d.accept());
  await page.evaluate(() => acctSignOut()); await page.waitForTimeout(150);
  assert.deepEqual(calls.map((c) => c.action).filter((a) => /pushDrop|logout/.test(a)), ['pushDrop', 'logout']);
  assert.equal(await page.evaluate(() => reminderPrefs.on), false); assert.equal(await store(page, 'reminder-prefs'), null); assert.equal(await store(page, 'hw-remind'), null);
  await close();
});

/* a phone whose notifications were allowed by the student before */
const allowed = (page) => page.evaluate(() => { window.__off = 0; Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager: { getSubscription: async () => ({ unsubscribe: async () => { window.__off++; return true; } }) } }) } }); });
test('signing out without internet still stops this student\'s messages on this phone', async () => {
  const { page, close } = await start({ replies: { pushDrop: 'offline', logout: 'offline' } }, { permission: 'granted' }); await allowed(page); page.on('dialog', (d) => d.accept());
  await page.evaluate(() => acctSignOut()); await page.waitForTimeout(150); assert.equal(await page.evaluate(() => window.__off), 1); await close();
});
test('a sign-in that has ended stops them too', async () => {
  let ended = false; const profile = profileWith();
  const app = await openApp({ profile, replies: { me: () => ended ? { status: 401, json: { error: 'x' } } : { profile } } }); const { page, close } = app;
  await page.evaluate(() => { window.pushSupported = () => true; window.Notification = { permission: 'granted' }; }); await allowed(page);
  ended = true; await page.evaluate(() => acctRefresh()); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => acct), null); assert.equal(await page.evaluate(() => window.__off), 1); await close();
});
test('the next student\'s sign-in takes the phone over, with reminders off', async () => {
  const ben = profileWith({ username: 'ben', name: 'Ben Ho' });
  const app = await openApp({ profile: null, storage: { 'cbh-reminder-prefs': { on: true, time: '18:00', user: 'janey' } }, replies: { login: { token: 'b', profile: ben }, me: { profile: ben } } }); const { page, calls, close } = app;
  await page.evaluate(() => { window.pushSupported = () => true; window.pushSub = async () => ({ endpoint: 'https://push.example.test/2', keys: { p256dh: 'k', auth: 'a' } }); window.Notification = { permission: 'granted' }; });
  await page.evaluate(() => { openAccount(); acctDraftU = 'ben'; acctDraftP = 'pw'; }); await page.waitForTimeout(100); await page.evaluate(() => acctSignIn());
  await page.waitForTimeout(300); const c = calls.filter((x) => x.action === 'pushSave'); assert.ok(c.length); assert.ok(c.every((x) => x.token === 'b' && x.on === false), JSON.stringify(c)); await close();
});
