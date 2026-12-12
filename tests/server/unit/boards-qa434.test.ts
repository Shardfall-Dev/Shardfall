/* QA-005 (#434): a saved board with repeated notice ids or more notices than it may hold loads to a board whose ids are unique
   (take-down by id works for each author), deterministically, with no notice lost below the bound and the newest kept past it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
const B = adapter.load().SF.BOARD;
const NOW = 1_800_000_000_000;
const mk = (id: number, town: string, who: string, ago: number) => ({ id, town, at: NOW - ago, exp: NOW - ago + B.TTL_MS, title: 'T' + id, body: 'b', by: 'X', who });

test('QA-005: repeated ids are given new ones in pinning order; every author can take their own down', () => {
  const raw = { seq: 2, posts: [mk(2, 'quay', 'a', 3000), mk(1, 'quay', 'b', 5000), mk(1, 'quay', 'a', 9000)] };
  const st = B.load(raw), again = B.load(JSON.parse(JSON.stringify(raw)));
  assert.equal(st.posts.length, 3, 'nothing lost');
  const ids = st.posts.map((p: any) => p.id); assert.equal(new Set(ids).size, 3, 'unique ids: ' + ids);
  assert.deepEqual(again.posts.map((p: any) => [p.id, p.who, p.at]), st.posts.map((p: any) => [p.id, p.who, p.at]), 'the same repair on every load');
  const bs = st.posts.find((p: any) => p.who === 'b'); assert.equal(B.remove(st, bs.id, 'b', false).ok, true, 'b takes theirs down');
  for (const p of st.posts.filter((q: any) => q.who === 'a').slice()) assert.equal(B.remove(st, p.id, 'a', false).ok, true);
  assert.equal(st.posts.length, 0);
  const n = B.post(B.load(raw), { now: NOW, town: 'quay', title: 'New', body: 'words', by: 'C', who: 'c' }); assert.ok(n.ok);
  assert.ok(n.post.id > 3, 'a new notice never reuses a repaired id');
});

test('QA-005: past the bound the newest notices are kept', () => {
  const bound = B.CAP * B.TOWNS.length, posts: any[] = [];
  for (let i = 1; i <= bound + 10; i++) posts.push(mk(i, B.TOWNS[i % B.TOWNS.length], 'w' + i, (bound + 20 - i) * 1000));   // id i pinned i-th
  const st = B.load({ seq: bound + 10, posts });
  assert.equal(st.posts.length, bound); assert.equal(Math.min(...st.posts.map((p: any) => p.id)), 11, 'the 10 oldest went');
});
