import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
/* the register's script, with a pretend Google around it */
const box = { Utilities: { formatDate: () => 'Mon 11 Jan, 7:05 PM' } };
vm.createContext(box);
vm.runInContext(fs.readFileSync(new URL('../../google-sheets/InspireAccounts.gs', import.meta.url), 'utf8'), box);
const h = (over) => ({ day: '2027-01-11', kind: 'vocab', unit: 8, correct: 9, total: 10, seconds: 300, points: 10, late: false, at: '2027-01-11T08:05:00Z', partsDone: 2, partsSet: 3, soFar: false, ...over });
const cell = (over) => box.homeworkCell(h(over), 'Australia/Sydney');

test('a score and its parts', () => assert.equal(cell().text, '90% · 2/3'));
test('late is still shown', () => assert.equal(cell({ late: true, partsDone: 3 }).text, '90% late · 3/3'));
test('no score yet', () => assert.equal(cell({ correct: null, total: null, seconds: 0, points: 0, partsDone: 1 }).text, '– · 1/3'));
test('half of a reading day', () => assert.equal(cell({ kind: 'reading', correct: 3, total: 4, points: 4, partsDone: 1, soFar: true }).text, '75% so far · 1/3'));
test('an old day shows only its score', () => {
  assert.equal(cell({ old: true, partsDone: 3 }).text, '90%');
  assert.equal(cell({ partsDone: undefined, partsSet: undefined }).text, '90%');
});
test('very fast homework is still marked', () => assert.equal(cell({ seconds: 20 }).text, '⚡ 90% · 2/3'));
test('the note explains the score', () => {
  assert.match(cell().note, /9 of 10 right on the first try/); assert.match(cell().note, /2 of 3 parts sent/);
  assert.doesNotMatch(cell({ correct: null, total: null, seconds: 0, points: 0 }).note, /null|NaN/);
});
test('colours: green, blue, yellow, and plain without a score', () => {
  assert.deepEqual([cell().colour, cell({ correct: 7 }).colour, cell({ correct: 5 }).colour, cell({ total: null, correct: null }).colour], ['#E3F6EC', '#E8EDFF', '#FFF4D6', '#FFFFFF']);
});
