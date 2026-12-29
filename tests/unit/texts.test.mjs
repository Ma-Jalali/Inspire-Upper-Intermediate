import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeItem } from '../../supabase/functions/account/homework.ts';
const read = () => JSON.parse(fs.readFileSync(new URL('../../content/short-texts.json', import.meta.url), 'utf8'));
const words = (t) => t.join(' ').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;

test('there is one text for each unit', () => assert.deepEqual(read().map((t) => t.unit), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
test('every text has 150 to 220 words', () => {
  for (const t of read()) { const n = words(t.text); assert.ok(n >= 150 && n <= 220, `Unit ${t.unit}: ${n} words`); }
});
test('every text has 5 questions that homework can use', () => {
  for (const t of read()) {
    assert.equal(t.questions.length, 5, `Unit ${t.unit}`);
    for (const q of t.questions) { assert.ok(makeItem(q, { id: 'z' }, () => 0.5), q.qid); assert.ok(q.explain && q.prompt, q.qid); }
  }
});
test('question ids are all different', () => {
  const ids = read().flatMap((t) => t.questions.map((q) => q.qid));
  assert.equal(new Set(ids).size, 50);
});
test('the missing word in a gap question is in the text', () => {
  for (const t of read()) for (const q of t.questions.filter((x) => x.kind === 'gap'))
    for (const m of q.prompt.matchAll(/\[([^\]]+)\]/g)) assert.ok(t.text.join(' ').toLowerCase().includes(m[1].split(',')[0].trim().toLowerCase()), q.qid);
});
