/* QA #709 (Priority 3): the undo copy every value command takes (World.snapshotFor) is treeClone, not structuredClone. It must
   give exactly what structuredClone gives for a character and for ground contents, share nothing with the original, and fall
   back to structuredClone for anything that is not a JSON tree (cycles, Maps, Dates). */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm = require('node:vm');
import { treeClone } from '../../../server/src/world/treeclone';

function richCharacter() {
  const ch: any = {
    name: 'Copy', str: 60, dex: 40, int: 30, hp: 60, mana: 30, ghost: false, gold: 0, karma: -0, odd: NaN, none: undefined, nil: null,
    skills: { mining: 512, blacksmithing: 331 }, statLocks: { str: 'up', dex: 'lock', int: 'down' }, quests: [{ id: 'q1', step: 2, flags: [true, false] }],
    pack: { id: 'backpack', items: [] as any[] }, bank: { id: 'bankbox', items: [] as any[] }, equip: {},
  };
  const bag = { id: 'bag', qty: 1, sid: 'b1', items: [{ id: 'gold', qty: 120, sid: 'g1' }, { id: 'dagger', qty: 1, sid: 'd1', cond: 44, maxc: 50, maker: 'Ann', q: 1 }] };
  ch.pack.items.push(bag, { id: 'pickaxe', qty: 1, sid: 'p1', cond: 30, maxc: 40, props: { uses: [1, 2, 3] } });
  for (let i = 0; i < 120; i++) ch.bank.items.push({ id: i % 2 ? 'ironbar' : 'dagger', qty: 1 + i % 7, sid: 'k' + i, material: i % 3 ? 'iron' : undefined });
  ch.equip.weapon = { id: 'broadsword', qty: 1, sid: 'w1', cond: 70, maxc: 70 };
  return ch;
}

test('treeClone equals structuredClone for a character and for ground contents', () => {
  const ch = richCharacter();
  assert.deepStrictEqual(treeClone(ch), structuredClone(ch));
  assert.deepStrictEqual(treeClone(ch.bank.items), structuredClone(ch.bank.items));
  const it = { id: 'chest', qty: 1, sid: 'c9', cont: { items: [{ id: 'gold', qty: 5 }], ver: 3 } };
  assert.deepStrictEqual(treeClone(it), structuredClone(it));
  for (const v of [null, undefined, 0, 'x', true, [], {}, [[[]]], { a: [1, { b: 2 }] }]) assert.deepStrictEqual(treeClone(v), structuredClone(v));
  const c = treeClone(ch); assert.ok(Object.is(c.karma, -0)); assert.ok(Number.isNaN(c.odd)); assert.ok('none' in c);
});

test('treeClone shares nothing with the original: changing the copy or the original leaves the other as it was', () => {
  const ch = richCharacter(), before = structuredClone(ch), c = treeClone(ch);
  c.pack.items[0].items[0].qty = 1; c.bank.items.pop(); c.skills.mining = 0; c.equip.weapon.cond = 1; c.quests[0].flags[0] = false;
  assert.deepStrictEqual(ch, before);
  const c2 = treeClone(ch); ch.pack.items.length = 0; ch.statLocks.str = 'lock';
  assert.equal(c2.pack.items.length, 2); assert.equal(c2.statLocks.str, 'up');
});

test('treeClone falls back to structuredClone for what is not a JSON tree', () => {
  const cyc: any = { a: { b: {} } }; cyc.a.b.back = cyc;
  const c = treeClone(cyc); assert.notEqual(c, cyc); assert.equal(c.a.b.back, c);   // a cycle: the whole copy is structuredClone's
  const deep: any = { v: 1 }; let n = deep; for (let i = 0; i < 200; i++) { n.next = { v: i }; n = n.next; }
  assert.deepStrictEqual(treeClone(deep), structuredClone(deep));
  const odd = { m: new Map([['k', { x: 1 }]]), d: new Date(5), t: new Uint8Array([1, 2]) };
  const o = treeClone(odd); assert.ok(o.m instanceof Map && o.m.get('k')!.x === 1 && o.m !== odd.m); assert.ok(o.d instanceof Date && +o.d === 5); assert.deepStrictEqual([...o.t], [1, 2]);
});

test('treeClone copies plain objects made in another context (the shared rules run in their own) as plain objects', () => {
  const other = vm.runInNewContext('({ id: "dagger", qty: 1, sid: "x1", items: [{ id: "gold", qty: 3 }], props: { a: [1, 2] } })');
  assert.notEqual(other.constructor, Object);   // the reason the check is on the prototype chain, not on constructor
  const c = treeClone(other);
  assert.equal(Object.getPrototypeOf(c), Object.prototype); assert.equal(Object.getPrototypeOf(c.items), Array.prototype);
  assert.deepStrictEqual(c, structuredClone(other));
  c.items[0].qty = 9; assert.equal(other.items[0].qty, 3);
});
