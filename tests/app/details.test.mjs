/* The small things on Homework and the profile: the ferry that sails on, when you will finish, the next Friday test, the goals and the medals. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, day, DONE, OPEN, SOON } from './harness.mjs';
after(stop);

const week = (tue) => hwWith({ week: [day(0, DONE), day(1, tue), day(2, SOON), day(3, SOON)] });
const go = (page, tab) => page.evaluate((t) => acctGo(t), tab);
const text = (page, sel) => page.locator(sel).first().innerText();

test('tonight says when you will finish, from the minutes that are left', async () => {
  const { page, close } = await openApp(); await page.evaluate(() => openAccount()); await go(page, 'hw');
  assert.equal(await text(page, '.by-time'), 'Start now, finish by 7:25 pm');
  await page.waitForFunction(() => !acctRefresh._busy);
  await page.evaluate((hw) => { acct.profile.hw = hw; render(); }, week(['done', 'open', 'open'])); assert.equal(await text(page, '.by-time'), 'Start now, finish by 7:20 pm');
  await page.evaluate((hw) => { acct.profile.hw = hw; render(); }, week(DONE)); assert.equal(await page.locator('.by-time').count(), 0);
  await close();
  const late = await openApp({ now: '2027-01-12T23:50:00+11:00' }); await late.page.evaluate(() => openAccount()); await go(late.page, 'hw'); assert.equal(await late.page.locator('.by-time').count(), 0); await late.close();
});

test('the ferry sails on when a part was sent, and only then', async () => {
  const { page, close } = await openApp({ reducedMotion: 'no-preference' }); await page.evaluate(() => openAccount()); await go(page, 'hw'); await page.waitForTimeout(600); await page.waitForFunction(() => !acctRefresh._busy);
  const visit = (hw) => page.evaluate(async (next) => {
    window.__sails = 0; const real = seaSail; window.seaSail = (d) => { const r = real(d); if (r) window.__sails++; return r; };
    acctHwMount(); seaFrom = seaNow('2027-01-12'); acctHw = { day: '2027-01-12', part: 1 }; if (next) acct.profile.hw = next; acctHwClose();
    await new Promise((r) => setTimeout(r, 600)); window.seaSail = real; return window.__sails;
  }, hw);
  assert.equal(await visit(null), 0); assert.equal(await visit(week(['done', 'open', 'open'])), 1);
  await close();
});

test('the next Friday test: the day, how long until then, and the unit', async () => {
  const at = async (over, now) => {
    const { page, close } = await openApp({ profile: profileWith(over), now }); const r = await page.evaluate(() => { const n = nextTest(acct.profile); return n && [n.d, n.in, n.unit]; });
    await page.evaluate(() => openAccount()); await go(page, 'scores'); const t = await page.locator('.nxt').count() ? (await text(page, '.nxt')).replace(/\s+/g, ' ') : ''; await close(); return { r, t };
  };
  let x = await at({}); assert.deepEqual(x.r, ['2027-01-15', 3, 8]); assert.match(x.t, /Next Friday test/); assert.match(x.t, /In 3 days, on Unit 8/);
  x = await at({ today: '2027-01-14' }, '2027-01-14T19:00:00+11:00'); assert.match(x.t, /Tomorrow, on Unit 8/);
  x = await at({ today: '2027-01-15' }, '2027-01-15T08:00:00+11:00'); assert.match(x.t, /Today, on Unit 8. Good luck!/);
  /* the test is over: the next one is a week away, and its unit is not known yet */
  x = await at({ today: '2027-01-15' }, '2027-01-15T18:00:00+11:00'); assert.deepEqual(x.r, ['2027-01-22', 7, null]);
  /* a holiday Friday is passed over; no test after the course has ended */
  x = await at({ daysOffSoon: [{ d: '2027-01-15', n: 'College holiday' }] }); assert.equal(x.r[0], '2027-01-22');
  x = await at({ end: '2027-01-14' }); assert.equal(x.r, null); assert.equal(x.t, '');
});

test('each goal shows where you are now', async () => {
  const { page, close } = await openApp(); await page.evaluate(() => openAccount()); await go(page, 'me');
  const g = await page.locator('.goal-opt').allInnerTexts(); assert.equal(g.length, 3);
  assert.match(g[1], /Attendance\s+Now \d+%/); assert.match(g[2], /Homework\s+Now 75%/);
  await close();
});

test('medals: a tap says what it was for; the ones to win can be opened and closed', async () => {
  const { page, close } = await openApp(); await page.evaluate(() => openAccount()); await go(page, 'me');
  const got = await page.locator('.ach-item').count(), all = await page.evaluate(() => acctBadges(acct.profile).length); assert.ok(got < all);
  await page.locator('.ach-item').first().click(); assert.match(await text(page, '#miniToast'), /You sent your first homework/);
  const more = page.locator('.ach-more'); assert.equal(await more.getAttribute('aria-expanded'), 'false'); assert.ok((await more.boundingBox()).height >= 44);
  await more.click(); assert.equal(await page.locator('.ach-item').count(), all); assert.equal(await page.locator('.ach-more').getAttribute('aria-expanded'), 'true');
  await page.locator('.ach-more').click(); assert.equal(await page.locator('.ach-item').count(), got);
  await close();
});

test('all of it fits a small phone with large text', async () => {
  const { page, close } = await openApp({ width: 360, large: true, dark: true }); await page.evaluate(() => openAccount());
  for (const t of ['hw', 'scores', 'rep', 'me']) { await go(page, t); if (t === 'me') await page.locator('.ach-more').click(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), t); }

  await close();
});
