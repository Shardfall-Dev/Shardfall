/* MP-08a — the ignore list (server/src/world/ignore.ts) and the 'ignore' protocol message */
import test from 'node:test';
import assert from 'node:assert/strict';
import P = require('../../../shared/protocol');
import { cleanIgnores, changeIgnores, ignores } from '../../../server/src/world/ignore';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const env = (o: any) => JSON.stringify(Object.assign({ v: P.PROTOCOL_VERSION }, o));

test('ignore { op, id }: only add or remove, only a character id, nothing else', () => {
  assert.equal(P.parseClient(env({ type: 'ignore', p: { op: 'add', id: id(1) } })).ok, true);
  assert.equal(P.parseClient(env({ type: 'ignore', p: { op: 'remove', id: id(1) } })).ok, true);
  for (const p of [{ op: 'add' }, { op: 'ban', id: id(1) }, { op: 'add', id: 'Bob' }, { op: 'add', id: id(1), name: 'x' }, { op: 'add', id: 7 }])
    assert.equal(P.parseClient(env({ type: 'ignore', p })).ok, false, JSON.stringify(p));
});

test('cleanIgnores keeps well-formed entries, each id once, never the owner, at most IGNORE_MAX', () => {
  assert.deepEqual(cleanIgnores(null), []); assert.deepEqual(cleanIgnores({}), []);
  const raw = [{ id: id(1), name: 'Ann' }, { id: id(1), name: 'Again' }, { id: 'nope', name: 'x' }, null, { id: id(2) }, { id: id(9), name: 'Me' }, { id: id(3), name: 'y'.repeat(90) }];
  assert.deepEqual(cleanIgnores(raw, id(9)), [{ id: id(1), name: 'Ann' }, { id: id(2), name: '' }, { id: id(3), name: 'y'.repeat(40) }]);
  const many = Array.from({ length: P.IGNORE_MAX + 20 }, (_, i) => ({ id: id(i + 1), name: 'n' + i }));
  assert.equal(cleanIgnores(many).length, P.IGNORE_MAX);
});

test('changeIgnores: add, add again, remove, refusals', () => {
  const me = id(9), bob = { id: id(2), name: 'Bob' };
  let r: any = changeIgnores([], 'add', me, bob, bob.id); assert.deepEqual(r.list, [bob]); assert.match(r.msg, /no longer hear Bob/);
  assert.equal(ignores(r.list, bob.id), true); assert.equal(ignores(r.list, id(3)), false); assert.equal(ignores(undefined, bob.id), false);
  const again: any = changeIgnores(r.list, 'add', me, bob, bob.id); assert.deepEqual(again.list, [bob], 'a second add changes nothing');
  assert.match((changeIgnores([], 'add', me, { id: me, name: 'Me' }, me) as any).why, /yourself/);
  assert.match((changeIgnores([], 'add', me, null, id(4)) as any).why, /nobody/);
  assert.match((changeIgnores([], 'remove', me, null, id(4)) as any).why, /not on your ignore list/);
  r = changeIgnores(r.list, 'remove', me, null, bob.id); assert.deepEqual(r.list, []); assert.match(r.msg, /hear Bob again/);   // taken off while offline
  const full = Array.from({ length: P.IGNORE_MAX }, (_, i) => ({ id: id(100 + i), name: 'n' }));
  assert.match((changeIgnores(full, 'add', me, bob, bob.id) as any).why, /full/);
});
