import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSub, reminderFor, reminderText } from '../../supabase/functions/account/homework.ts';
import { getsMessage, isDue } from '../../supabase/functions/push/due.ts';

const p = (...s) => s.map((x) => ({ s: x }));
const day = (d, ...s) => ({ d, parts: p(...s) });
const MON = '2027-01-11', TUE = '2027-01-12', WED = '2027-01-13', SAT = '2027-01-16', SUN = '2027-01-17';
const ask = (now, days, over = {}) => reminderFor({ active: true, dayOff: false, leave: false, now: { day: now, min: 750 }, days, ...over });

test('the newest day with something open comes first, and every open part counts', () => {
  assert.deepEqual(ask(WED, [day(MON, 'done', 'open', 'started'), day(TUE, 'open', 'open', 'open'), day(WED, 'soon', 'soon', 'soon')]),
    { day: TUE, parts: 5, minutes: 25, last: false, topic: true });
});
test('sunday is the last reminder', () => {
  assert.deepEqual(ask(SUN, [day(MON, 'done', 'open', 'open')]), { day: MON, parts: 2, minutes: 10, last: true, topic: false });
});
test('nothing on saturday', () => assert.equal(ask(SAT, [day(MON, 'open', 'open', 'open')]), null));
test('nothing when nothing is waiting', () => {
  assert.equal(ask(TUE, [day(MON, 'done', 'done', 'done'), day(TUE, 'soon', 'soon', 'soon')]), null);
  assert.equal(ask(TUE, [day(MON, 'over', 'over', 'over')]), null);
  assert.equal(ask(TUE, []), null);
});
test('nothing on a day off, on leave or after the course', () => {
  const days = [day(MON, 'open', 'open', 'open')];
  assert.equal(ask(TUE, days, { dayOff: true }), null);
  assert.equal(ask(TUE, days, { leave: true }), null);
  assert.equal(ask(TUE, days, { active: false }), null);
});
test('the words of a normal reminder', () => {
  assert.deepEqual(reminderText({ day: MON, parts: 3, minutes: 15, last: false, topic: true }),
    { title: '15 minutes of homework is waiting', body: 'Monday\'s vocabulary, whenever you have a break.' });
  assert.equal(reminderText({ day: TUE, parts: 3, minutes: 15, last: false, topic: true }).body, 'Tuesday\'s reading, whenever you have a break.');
  assert.equal(reminderText({ day: WED, parts: 3, minutes: 15, last: false, topic: true }).body, 'Wednesday\'s grammar, whenever you have a break.');
  assert.equal(reminderText({ day: MON, parts: 1, minutes: 5, last: false, topic: false }).body, 'Monday\'s homework, whenever you have a break.');
});
test('the words of the last reminder', () => {
  assert.deepEqual(reminderText({ day: MON, parts: 2, minutes: 10, last: true, topic: false }),
    { title: 'Last day for this week\'s homework', body: '10 minutes left to do. It counts until tonight.' });
});
test('a reminder is due in the hour after the chosen time, once a day', () => {
  assert.equal(isDue('12:30', '12:29', null, MON), false);
  assert.equal(isDue('12:30', '12:30', null, MON), true);
  assert.equal(isDue('12:30', '13:29', '2027-01-10', MON), true);
  assert.equal(isDue('12:30', '13:30', null, MON), false);   // turned on later in the day, or homework opened at 5 pm
  assert.equal(isDue('12:30', '12:45', MON, MON), false);
  assert.equal(isDue('23:45', '23:50', null, MON), true);
});
test('only a real push address is saved', () => {
  const good = { endpoint: 'https://push.example.test/abc', keys: { p256dh: 'k', auth: 'a' }, expirationTime: null, extra: 'no' };
  assert.deepEqual(cleanSub(good), { endpoint: good.endpoint, keys: good.keys });
  for (const bad of [null, {}, { ...good, endpoint: 'http://push.example.test/' }, { ...good, endpoint: 'nope' }, { ...good, keys: { p256dh: 1 } }, { ...good, keys: { p256dh: 'x'.repeat(3000), auth: 'a' } }]) assert.equal(cleanSub(bad), null);
});
test('a message for one student goes only to phones that are privately theirs', () => {
  const mine = { user: 'janey', priv: { username: 'janey' } }, other = { user: 'ben', priv: { username: 'ben' } }, claims = { user: 'janey', pub: { sub: {} } };
  assert.deepEqual([mine, other, claims].map((x) => getsMessage(x, 'janey')), [true, false, false]);
  assert.deepEqual([mine, other, claims].map((x) => getsMessage(x, null)), [true, true, true]);
});
