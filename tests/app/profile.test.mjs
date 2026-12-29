import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, stop, profileWith, hwWith, day, chat, DONE, OPEN, SOON } from './harness.mjs';
after(stop);

const note = (id, over = {}) => ({ id, t: 'Bring your book on Thursday, please.', at: '2027-01-12T05:20:00Z', all: true, seen: false, ...over });
const account = (page) => page.evaluate(() => openAccount());
const homework = (page) => page.evaluate(() => acctGo('hw'));
const tabs = (page) => page.locator('.ma-tabs [role=tab]').allInnerTexts();
const on = (page) => page.locator('.ma-tabs [aria-selected=true]').innerText();
const text = (page, sel) => page.locator(sel).first().innerText();
const old = (d, s, over = {}) => ({ d, kind: 'vocab', title: 'Vocabulary', s, due: '2027-01-13', ...over });

test('todayMain: which card comes first', async () => {
  const { page, close } = await openApp();
  const main = (hw, extra = {}, over = {}) => page.evaluate(([p, x]) => { const r = todayMain(p, x); return { k: r.k, d: r.day && r.day.d, n: r.next && r.next.n, optional: r.optional }; }, [profileWith({ hw: hwWith(hw), ...over }), extra]);
  /* tonight, before anything earlier */
  assert.deepEqual(await main({ week: [day(0, ['done', 'open', 'open']), day(1, ['done', 'open', 'open']), day(2, SOON), day(3, SOON)] }), { k: 'tonight', d: '2027-01-12', n: 2, optional: null });
  /* any order: part 1 is still the next one when part 2 went first */
  assert.equal((await main({ week: [day(0, DONE), day(1, ['started', 'done', 'open']), day(2, SOON), day(3, SOON)] })).n, 1);
  /* an earlier day is open, newest first */
  assert.deepEqual(await main({ week: [day(0, OPEN), day(1, ['done', 'done', 'open']), day(2, SOON), day(3, SOON)] }, {}, { today: '2027-01-13' }), { k: 'catchup', d: '2027-01-12', n: 3, optional: null });
  /* old homework, set before the change, still open */
  assert.deepEqual(await main({ week: [day(0, DONE), day(1, DONE), day(2, SOON), day(3, SOON)], lastWeek: [old('2027-01-06', 'late'), old('2027-01-07', 'late')] }), { k: 'catchup', d: '2027-01-07', n: null, optional: null });
  /* not open yet, with a warm-up */
  assert.deepEqual(await main({ week: [day(0, DONE), day(1, SOON), day(2, SOON), day(3, SOON)] }), { k: 'soon', d: '2027-01-12', n: null, optional: 'practice' });
  /* done: cards, then mistakes, then this week's unit, then nothing */
  const done = { week: [day(0, DONE), day(1, DONE), day(2, SOON), day(3, SOON)] };
  assert.deepEqual(await main(done, { cardsDue: 4, unitPage: 'u8' }), { k: 'done', d: '2027-01-12', n: null, optional: 'cards' });
  assert.equal((await main(done, { cardsDue: 0, unitPage: 'u8' })).optional, 'practice');
  assert.equal((await main(done, { cardsDue: 0, unitPage: 'u8' }, { practice: { count: 0 } })).optional, 'unit');
  assert.equal((await main(done, {}, { practice: null })).optional, null);
  /* a holiday, a Saturday, a week that is over, no homework at all */
  assert.deepEqual(await main({ week: [day(0, DONE), { d: '2027-01-12', kind: 'reading', title: 'Reading', s: 'off', n: 'Australia Day' }] }, { cardsDue: 1 }), { k: 'done', d: '2027-01-12', n: null, optional: 'cards' });
  assert.equal((await main({ week: [day(0, ['over', 'over', 'done']), day(1, DONE), day(2, DONE), day(3, DONE)] }, {}, { today: '2027-01-16' })).k, 'done');
  assert.equal((await main({}, {}, { hw: null })).k, 'done');
  await close();
});

test('Home: the Homework row opens homework, with two tabs only', async () => {
  const { page, close } = await openApp();
  await page.locator('.hwh .msn-k').click(); await page.locator('.hwc').waitFor();
  assert.deepEqual(await tabs(page), ['Homework', 'Library']); assert.equal(await on(page), 'Homework');
  assert.equal(await page.locator('.ma-card-id').count(), 0, 'the student card is not here');
  await page.locator('#maTab-lib').click(); await page.locator('.lb2').waitFor(); assert.equal(await on(page), 'Library');
  await close();
});

test('the picture opens Attendance, Scores, Reports and Me, and no homework', async () => {
  const { page, close } = await openApp();
  await page.locator('.acct-pill').click(); await page.locator('.ma-card-id').waitFor();
  assert.deepEqual(await tabs(page), ['Attendance', 'Scores', 'Reports', 'Me']); assert.equal(await on(page), 'Attendance');
  assert.equal(await page.locator('.hwc').count(), 0);
  await close();
});

test('the profile remembers its last tab, and an old saved word is safe', async () => {
  for (const [saved, shown] of [['scores', 'Scores'], ['hw', 'Attendance'], ['today', 'Attendance'], ['prog', 'Attendance'], ['nonsense', 'Attendance']]) {
    const { page, close } = await openApp({ storage: { 'cbh-acct-tab': saved } });
    await account(page); assert.equal(await on(page), shown);
    if (saved === 'scores') {
      await page.locator('#maTab-me').click(); await page.evaluate(() => switchTab('home')); await homework(page); await page.locator('#maTab-lib').click();
      await page.evaluate(() => switchTab('home')); await homework(page); assert.equal(await on(page), 'Homework');
      await page.evaluate(() => switchTab('home')); await account(page); assert.equal(await on(page), 'Me');
    }
    await close();
  }
});

test('the picture is on the homework page too, and Back returns to homework', async () => {
  const { page, close } = await openApp(); await homework(page);
  const pic = page.locator('.hw-me'); const b = await pic.boundingBox(); assert.ok(b.width >= 44 && b.height >= 44);
  await pic.click(); await page.locator('.ma-card-id').waitFor(); assert.equal(await on(page), 'Attendance');
  await page.locator('.search-back').click(); await page.locator('.hwc').waitFor(); assert.deepEqual(await tabs(page), ['Homework', 'Library']);
  await page.locator('.search-back').click(); assert.equal(await page.evaluate(() => selectedTab), 'home');
  /* from Home, Back goes Home */
  await account(page); await page.locator('.search-back').click(); assert.equal(await page.evaluate(() => selectedTab), 'home');
  await close();
});

test('a dot on the picture shows a new note or report', async () => {
  const none = await openApp({ profile: profileWith({ msgs: [note(1, { seen: true })] }) }); assert.equal(await none.page.locator('.acct-pill .hd-dot').count(), 0); await none.close();
  const one = await openApp({ profile: profileWith({ msgs: [note(1)] }) }); assert.equal(await one.page.locator('.acct-pill .hd-dot').count(), 1);
  assert.match(await one.page.locator('.acct-pill').getAttribute('aria-label'), /new/); await one.close();
});

test('signing in from the Homework row ends on homework', async () => {
  const p = profileWith(); const { page, close } = await openApp({ profile: null, replies: { login: { token: 'b', profile: p }, me: { profile: p } } });
  await page.locator('.hwh .msn-k').click(); await page.waitForTimeout(100);
  await page.evaluate(() => { acctDraftU = 'janey'; acctDraftP = 'pw'; return acctSignIn(); });
  await page.locator('.hwc').waitFor(); assert.equal(await on(page), 'Homework');
  await close();
});

test('students never see the word "progress"', async () => {
  const { page, close } = await openApp(); const seen = async () => assert.doesNotMatch(await text(page, '#app'), /progress/i);
  await seen(); await homework(page); await seen(); await account(page);
  for (const t of ['att', 'scores', 'rep', 'me']) { await page.locator('#maTab-' + t).click(); await seen(); }
  await page.evaluate(() => openBadges()); await seen();
  await close();
});

test('Homework: Start is above the bottom bar on a small phone, however many parts are sent', async () => {
  for (const parts of [OPEN, ['done', 'open', 'open'], ['done', 'done', 'open']]) {
    const { page, close } = await openApp({ profile: profileWith({ hw: hwWith({ week: [day(0, DONE), day(1, parts), day(2, SOON), day(3, SOON)] }) }) });
    await homework(page); await page.waitForTimeout(100);
    const go = await page.locator('.hwc .go').boundingBox(), bar = await page.locator('.tabbar, .tab-bar').first().boundingBox();
    assert.ok(go.y + go.height <= bar.y - 4, `Start ends at ${go.y + go.height}, the bar starts at ${bar.y}`);
    assert.ok(go.height >= 44 && go.width >= 44);
    assert.equal(await page.locator('.hwc .go').count(), 1);
    await close();
  }
});

test('Homework: tonight first, then Mark, then the week; two things from Mark at most', async () => {
  const profile = profileWith({ msgs: [note(3), note(2, { t: 'Second note' }), note(1, { t: 'Third note' })] });
  const { page, close } = await openApp({ profile, replies: { chat: chat(2) } });
  await page.evaluate(() => mbxPoll(true)); await homework(page); await page.waitForTimeout(100);
  assert.deepEqual((await page.locator('.td > *').evaluateAll((x) => x.map((e) => e.className.split(' ').pop()))).slice(0, 3), ['hwc', 'frm', 'wkc']);
  assert.equal(await page.locator('.frm .mn-note').count(), 1);
  assert.match(await text(page, '.frm .mbx-row'), /Chat message 2/);
  await close();
  const two = await openApp({ profile }); await homework(two.page);
  assert.equal(await two.page.locator('.frm .mn-note').count(), 2);
  assert.match(await text(two.page, '.frm'), /1 more note/);
  await two.close();
});

test('Homework: an old note leaves, and nothing from Mark shows no card', async () => {
  const seen = openApp({ profile: profileWith({ msgs: [note(1, { seen: true })] }) }), gone = openApp({ profile: profileWith({ msgs: [note(1, { seen: true, at: '2027-01-02T05:20:00Z' })] }) });
  const a = await seen; await homework(a.page); assert.equal(await a.page.locator('.frm .mn-note').count(), 1); await a.close();
  const b = await gone; await homework(b.page); assert.equal(await b.page.locator('.frm').count(), 0); await b.close();
});

test('Homework: the words fit each evening', async () => {
  const see = async (hw, over = {}, now) => { const { page, close } = await openApp({ profile: profileWith({ hw: hwWith(hw), ...over }), now }); await homework(page); const t = await text(page, '.hwc'); await close(); return t; };
  assert.match(await see({}), /Tonight’s homework\s+15 minutes, in 3 short parts/);
  assert.match(await see({ week: [day(0, DONE), day(1, ['done', 'open', 'open']), day(2, SOON), day(3, SOON)] }), /10 minutes left[\s\S]*Best before class tomorrow\. Counts until Sunday\./);
  const done = await see({ week: [day(0, DONE), day(1, DONE), day(2, SOON), day(3, SOON)] });
  assert.match(done, /You’re done for today\s+All 3 parts are sent\. Good work!/); assert.match(done, /opens tomorrow at 5 pm/);
  assert.match(await see({ week: [day(0, OPEN), day(1, SOON), day(2, SOON), day(3, SOON)] }), /Monday’s homework/);
  assert.match(await see({ week: [day(0, DONE), day(1, SOON), day(2, SOON), day(3, SOON)] }), /Homework opens at 5 pm[\s\S]*Fix my mistakes/);
  assert.match(await see({ week: [day(0, DONE), { d: '2027-01-12', s: 'off', n: 'Australia Day' }, day(2, SOON), day(3, SOON)] }), /No homework today\s+It’s Australia Day/);
  /* Thursday done, and the Monday after is a holiday: the next one is Tuesday */
  assert.match(await see({ week: [day(0, DONE), day(1, DONE), day(2, DONE), day(3, DONE)] }, { today: '2027-01-14', daysOffSoon: [{ d: '2027-01-18', n: 'A day off' }] }, '2027-01-14T21:00:00+11:00'), /opens on Tuesday at 5 pm/);
  assert.match(await see({ week: [], startsOn: '2027-01-18' }), /starts on Monday 18 January/);
  assert.match(await see({ week: [day(0, ['over', 'over', 'over']), day(1, DONE)] }, { access: { state: 'ended' }, today: '2027-01-20', hw: hwWith({ week: [0, 1, 2, 3].map((i) => ({ d: '2027-01-1' + (8 + i), s: 'out' })).slice(0, 2) }) }), /No homework/);
});

test('This week: parts, holidays with their name, and the Friday test', async () => {
  const profile = profileWith({ today: '2027-01-13', hw: hwWith({ week: [day(0, DONE), { d: '2027-01-12', kind: 'reading', title: 'Reading', s: 'off', n: 'Australia Day' }, day(2, ['done', 'open', 'open']), day(3, SOON)] }) });
  const { page, close } = await openApp({ profile, now: '2027-01-13T19:10:00+11:00' }); await homework(page);
  assert.deepEqual((await page.locator('.wk button').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()), ['Mon Done', 'Tue Holiday', 'Wed Today', 'Thu 5 pm', 'Fri Test']);
  assert.match(await text(page, '.wk-say'), /^Tuesday was Australia Day, so there’s no homework for it\.$/);
  assert.equal(await page.locator('.wk button:nth-child(3) circle.on').count(), 1);
  await page.locator('.wk button:nth-child(5)').click(); assert.match(await text(page, '.wk-say'), /Friday/);
  /* a homework day opens under the week, and closes again */
  await page.locator('.wk button:nth-child(1)').click(); assert.match(await text(page, '#wkDay'), /Monday[\s\S]*All sent/); assert.equal(await page.locator('#wkDay .pt').count(), 3);
  assert.equal(await page.locator('.wk button:nth-child(1)').getAttribute('aria-expanded'), 'true');
  await page.waitForTimeout(900);   /* the page scrolls to show the day */
  await page.locator('.wk button:nth-child(1)').click(); assert.equal((await page.locator('#wkDay').innerText()).trim(), '');
  /* the day in the first card is not shown twice */
  await page.locator('.wk button:nth-child(3)').click(); assert.equal((await page.locator('#wkDay').innerText()).trim(), '');
  await close();
  /* a Friday off */
  const fri = await openApp({ profile: profileWith({ daysOffSoon: [{ d: '2027-01-15', n: 'Good Friday' }] }) }); await homework(fri.page);
  assert.match(await text(fri.page, '.wk button:nth-child(5)'), /Holiday/); assert.match(await text(fri.page, '.wk-say'), /Friday is Good Friday, so there’s no test\./);
  await fri.close();
});

test('Attendance and Scores are full pages of their own', async () => {
  const { page, close } = await openApp(); await account(page);
  let t = await text(page, '#maPanel'); for (const x of [/Aim for 90% or more/, /The last six weeks/, /How your attendance is counted/, /Going to be away/]) assert.match(t, x);
  await page.locator('#maTab-scores').click(); t = await text(page, '#maPanel');
  for (const x of [/Your Fridays/i, /Week by week/i, /Earlier weeks/]) assert.match(t, x);
  await close();
});

test('the three numbers open the page they come from', async () => {
  const { page, close } = await openApp(); await account(page);
  await page.locator('.ma-stat').nth(1).click(); assert.equal(await on(page), 'Scores'); assert.match(await text(page, '#maPanel'), /Earlier weeks/);
  await page.locator('.ma-stat').nth(0).click(); assert.equal(await on(page), 'Attendance');
  await page.locator('.ma-stat').nth(2).click(); await page.waitForTimeout(80); assert.ok(await page.locator('.jr-card').isVisible()); assert.equal(await on(page), 'Me');
  await close();
});

test('Reports and Me are as they were before', async () => {
  const profile = profileWith({ msgs: [note(1, { seen: true })], reports: [{ month: '2026-12', seen: true, updated: '2026-12-28T09:00:00Z', data: { first: 'Janey', last: 'Lee', label: 'December 2026', score: 82.5, badge: 'Great progress', levels: [4, 3, 4], skills: ['Speaking', 'Listening', 'Reading'], weeks: [], attendance: 92, trend: { k: '', t: '' }, strengths: 'teamwork', improve: 'writing', note: 'Good.', teacher: 'Mark' } }] });
  const { page, close } = await openApp({ profile, replies: { chat: chat(0) } }); await page.evaluate(() => mbxPoll(true)); await account(page);
  await page.locator('#maTab-rep').click(); assert.match(await text(page, '#maPanel'), /December/); assert.equal(await page.locator('.mr-hero-card').count(), 1);
  await page.locator('#maTab-me').click(); const t = await text(page, '#maPanel');
  assert.match(t, /Notes from Mark/); assert.match(t, /Ideas for the app/); assert.match(t, /My details and sign out/); assert.match(t, /Write to Mark/);
  for (const x of [/My weeks in this class/, /My goal/, /Achievements/]) assert.match(t, x);
  assert.deepEqual((await page.locator('.me-jump button').allInnerTexts()).map((x) => x.trim()), ['Notes', 'My weeks', 'My goal', 'Achievements', 'Ideas']);
  await page.locator('.me-jump button').nth(2).click(); await page.waitForTimeout(80); assert.ok(await page.locator('.goal-card').isVisible());
  await close();
});

test('Homework: older work, practice, how it works; old links still come here', async () => {
  const profile = profileWith({ hw: hwWith({ week: [day(0, ['done', 'open', 'open']), day(1, OPEN), day(2, SOON), day(3, SOON)], lastWeek: [old('2027-01-07', 'late')] }) });
  const { page, close } = await openApp({ profile });
  await page.evaluate(() => acctHwFromLock()); assert.equal(await on(page), 'Homework');
  await page.getByText('How homework works').click();
  const t = await text(page, '#maPanel');
  assert.match(t, /Tonight’s homework/); assert.match(t, /Still to do from last week/); assert.match(t, /Just for you/); assert.match(t, /9 of 12/); assert.match(t, /15 minutes a night/);
  await page.evaluate(() => acctGo('hw', '2027-01-11')); assert.match(await text(page, '#wkDay'), /Monday[\s\S]*1 of 3 parts sent/); assert.equal(await page.locator('#wkDay .go').count(), 1);
  await page.evaluate(() => render()); assert.match(await text(page, '#wkDay'), /Monday/);   /* still open after the page is drawn again */
  await page.evaluate(() => acctGo('today')); assert.equal(await on(page), 'Homework');
  await page.locator('.search-back').click(); assert.equal(await page.evaluate(() => selectedTab), 'home');
  await close();
});

test('nothing is on the homework page twice', async () => {
  /* the late day is in the first card already; so is the practice */
  const late = await openApp({ profile: profileWith({ hw: hwWith({ week: [day(0, DONE), day(1, DONE), day(2, SOON), day(3, SOON)], lastWeek: [old('2027-01-07', 'late')] }) }) }); await homework(late.page);
  assert.match(await text(late.page, '.hwc'), /Thursday’s homework/); assert.doesNotMatch(await text(late.page, '#maPanel'), /Still to do from last week/); await late.close();
  const soon = await openApp({ profile: profileWith({ hw: hwWith({ week: [day(0, DONE), day(1, SOON), day(2, SOON), day(3, SOON)] }) }) }); await homework(soon.page);
  assert.match(await text(soon.page, '.hwc'), /Fix my mistakes/); assert.equal(await soon.page.locator('.jfy-card').count(), 0); await soon.close();
});

test('last week\'s homework stays: what was sent, and practice for the rest', async () => {
  const last = (d, parts) => ({ ...day(0, parts), d, due: '2027-01-05', closes: '2027-01-10' });
  const profile = profileWith({ hw: hwWith({ lastParts: [last('2027-01-04', ['done', 'over', 'over']), last('2027-01-05', DONE)] }) });
  const { page, close } = await openApp({ profile }); await page.evaluate(() => acctGo('hw'));
  const box = page.locator('.hwp-old'); assert.match(await box.innerText(), /Last week/); await box.locator('summary').first().click();
  assert.match(await box.innerText(), /1 of 3 parts sent/); assert.match(await box.innerText(), /All sent/); assert.match(await box.innerText(), /You can still use it for practice/);
  assert.equal(await box.locator('button.pt.ov').count(), 2); 
  await close();
});

test('a phone notification opens homework', async () => {
  const { page, close } = await openApp({ hash: '#today' });
  await page.waitForFunction(() => selectedTab === 'account');
  assert.equal(await on(page), 'Homework');
  await close();
});

test('an old saved profile, before the parts, opens with no error', async () => {
  const hw = { unit: 8, week: [old('2027-01-11', 'done', { correct: 9, total: 10, late: false }), old('2027-01-12', 'open'), old('2027-01-13', 'soon'), old('2027-01-14', 'missed')], lastWeek: [old('2027-01-07', 'late')], month: { done: 3, set: 5 }, ever: { done: 3, onTime: 1, perfect: 0 } };
  const { page, close } = await openApp({ profile: profileWith({ hw, days: undefined, daysOffSoon: undefined, practice: undefined, reports: undefined }) });
  await account(page); for (const t of ['scores', 'rep', 'me', 'att']) await page.locator('#maTab-' + t).click();
  await homework(page); assert.match(await text(page, '.hwc'), /Tonight’s homework[\s\S]*Vocabulary[\s\S]*Start/);
  await page.locator('.wk button:nth-child(1)').click(); assert.match(await text(page, '#wkDay'), /Monday[\s\S]*9\/10/);
  await page.locator('#maTab-lib').click();
  await close();
});

test('nothing scrolls sideways at 360, also with large text', async () => {
  for (const large of [false, true]) {
    const { page, close } = await openApp({ width: 360, height: 740, large, profile: profileWith({ msgs: [note(1, { seen: true })] }) });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await account(page);
    for (const t of ['att', 'scores', 'rep', 'me', 'hw', 'lib']) { if (t === 'hw') await homework(page); await page.locator('#maTab-' + t).click(); assert.ok(await wide() <= 0, t + (large ? ' large' : '') + ' is too wide by ' + await wide());
      const cut = await page.locator('.ma-tabs button').evaluateAll((b) => b.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent)); assert.deepEqual(cut, []); }
    await page.evaluate(() => acctGo('hw', '2027-01-11')); assert.ok(await wide() <= 0);
    await close();
  }
});

test('buttons in the new pages are at least 44 high', async () => {
  const { page, close } = await openApp({ profile: profileWith({ msgs: [note(1, { seen: true })] }) }); await account(page);
  const small = (sel) => page.locator(sel).evaluateAll((b) => b.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).map((x) => x.textContent.trim() + ' ' + x.getBoundingClientRect().height));
  assert.deepEqual(await small('.ma-stat, .ma-tabs button'), []);
  await page.locator('#maTab-me').click(); assert.deepEqual(await small('.me-jump button, .goal-card button'), []);
  await page.evaluate(() => acctGo('hw', '2027-01-11')); assert.deepEqual(await small('#maPanel button, #maPanel summary, .hw-me'), []);
  await close();
});

test('Home: homework says how many parts are done and opens the next one', async () => {
  const hw = hwWith({ week: [day(0, DONE), day(1, ['done', 'open', 'open']), day(2, SOON), day(3, SOON)] });
  const { page, calls, close } = await openApp({ profile: profileWith({ hw, msgs: [note(5)] }), replies: { hw: { status: 400, json: { error: 'x' } } } });
  assert.match(await text(page, '.hwh'), /1 of 3 parts done/);
  assert.equal(await page.locator('#homeMsg .mn-note').count(), 1); assert.match(await text(page, '#homeMsg'), /Got it/);
  assert.doesNotMatch(await text(page, '#app'), /Today’s mission/);
  await page.locator('.hwh-btn').click(); await page.waitForTimeout(50);
  const c = calls.find((x) => x.action === 'hw'); assert.equal(c.day, '2027-01-12'); assert.equal(c.part, 2);
  await close();
});

test('the app still opens when the pictures did not load', async () => {
  const { page, close } = await openApp(); await page.evaluate(() => { delete window.ProfileArt; });
  await homework(page); assert.match(await text(page, '.hwc'), /Tonight’s homework/); assert.ok(await page.locator('.hwc .go').isVisible());
  await close();
});

test('the score boxes stay inside their card on every phone width', async () => {
  for (const width of [360, 375, 390, 412, 430]) {
    const { page, close } = await openApp({ width }); await page.evaluate(() => acctGo('scores')); await page.locator('.ma-tiles').waitFor();
    assert.ok(await page.evaluate(() => { const c = document.querySelector('.ma-tiles').getBoundingClientRect(); return [...document.querySelectorAll('.ma-tile, .ma-tile *')].every((e) => e.getBoundingClientRect().right <= c.right + .5); }), 'too wide at ' + width);
    await close();
  }
});
