/* The teacher function's own checks, and which rows a student's phone may write (the rule in the database). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanFile, linkHash, passwordProblem } from '../../supabase/functions/teacher/check.ts';

test('a weak password is refused before the link is used up', () => {
  for (const p of [undefined, '', 'short', 'aaaaaaaaaaaa', '1111122222', 'x'.repeat(5) + 'abcdefg'.repeat(12)]) assert.ok(passwordProblem(p), String(p));
  assert.equal(passwordProblem('three blue chairs'), null);
});
test('only the hash of the link is compared', async () => { assert.equal(await linkHash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); });
test('files: photos and PDFs only, by their real content', () => {
  const pdf = btoa('%PDF-1.4 ' + 'x'.repeat(30)); assert.equal(cleanFile({ mime: 'application/pdf', name: 'a/b.pdf', data: pdf }).name, 'a b.pdf');
  assert.ok(cleanFile({ mime: 'image/png', data: pdf }).error); assert.ok(cleanFile({ mime: 'text/html', data: pdf }).error); assert.ok(cleanFile({ mime: 'toString', data: pdf }).error);
});
test('the rule for students never lets the course through', () => {
  const sql = fs.readFileSync(new URL('../../supabase/migrations/20270101_teacher_only_writes.sql', import.meta.url), 'utf8');
  const [, yes] = sql.match(/k ~ '([^']+)'/), [, no] = sql.match(/k !~ '([^']+)'/), may = (k) => new RegExp(yes).test(k) && !new RegExp(no).test(k);
  for (const k of ['page-tree', 'page-tree-backup-x', 'extra-collocations', 'img-abc', 'live:session', 'blog:b:p:sample', 'pushlog:live', 'pushsent:x', 'prog:a:b']) assert.equal(may(k), false, k);
  for (const k of ['prog:4i23xod9v7aof1h1', 'exit:a:b', 'push:x', 'duel:a', 'duel:a:r:b', 'live:a:j:b', 'live:a:a:0:b', 'blog:b:p:x', 'blog:b:c:x:y', 'blog:b:r:x:y', 'blog:b:k:x:y']) assert.equal(may(k), true, k);
});
