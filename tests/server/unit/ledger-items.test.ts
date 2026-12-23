/* PL-07-01: the economy journal's items in short (server/src/world/ledgeritems.ts): whatever is written reads back exactly. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import { packItem, packItems, unpackItem, unpackItems } from '../../../server/src/world/ledgeritems';

const A = '38ced5f7-dbbc-4fc8-813d-4358c7d95a55', S = '52d2aad8-8ad6-4301-9bac-6799f554d306';

test('an item is one short text: the actor is @, a UUID 22 letters, empty places at the end left out', () => {
  assert.equal(packItem({ sid: S, def: 'lockbox', qty: 1, from: A }, A), 'lockbox|1|~UtKq2IrWQwGbrGeZ9VTTBg|@');
  assert.equal(packItem({ def: 'ore', qty: 3, to: A }, A), 'ore|3|||@');
  assert.equal(packItem({ def: 'gold', qty: 40 }, null), 'gold|40');
  assert.equal(packItem({ sid: S, def: 'gold', qty: 400, from: 'bank', to: 'pack', into: S }, A), 'gold|400|~UtKq2IrWQwGbrGeZ9VTTBg|bank|pack|~UtKq2IrWQwGbrGeZ9VTTBg');
  assert.match(packItem({ def: 'spyglass', qty: 1, to: 'house:' + S }, A) as string, /house:~/);
});

test('anything the short text could not give back exactly keeps the long form', () => {
  const odd: any[] = [{ def: 'a|b', qty: 1 }, { def: 'x', qty: 1.5 }, { def: 'x', qty: NaN }, { def: 'x', qty: -0 }, { def: '', qty: 1 }, { def: 'x', qty: 1, from: '@' }, { def: 'x', qty: 1, to: '' },
    { def: 'x', qty: 1, sid: '~UtKq2IrWQwGbrGeZ9VTTBg' }, { def: 'x', qty: 1, more: 7 }, { def: 'x', qty: 1, sid: 5 }, { def: 'x', qty: 1, to: null }];
  for (const o of odd) assert.equal(packItem(o, A), o, JSON.stringify(o));
  assert.deepEqual(unpackItem(packItem({ def: 'x', qty: 1, sid: undefined, from: A }, null), null), { def: 'x', qty: 1, from: A }, 'no actor: the id is written out');
  assert.deepEqual(unpackItem(packItem({ def: 'x', qty: 1, sid: S.toUpperCase() }, A), A), { def: 'x', qty: 1, sid: S.toUpperCase() }, 'letters keep their case');
});

test('20,000 made-up items of every shape read back exactly', () => {
  const pick = <T,>(l: T[]) => l[crypto.randomInt(l.length)];
  const list = Array.from({ length: 20000 }, () => {
    const id = () => pick<string | undefined>([undefined, crypto.randomUUID(), A, '@', '~', '', 'corpse:3458', 'house:' + crypto.randomUUID(), 'npc:vesk-cutthroat', 'ground', 'Ünï', 'a|b', crypto.randomBytes(16).toString('base64url'), '~' + crypto.randomBytes(16).toString('base64url')]);
    const o: any = { def: pick(['gold', 'lockbox', 'a|b', 'ore']), qty: pick([1, 0, -4, 65000, 2 ** 53 - 1, .5]) };
    for (const f of ['sid', 'from', 'to', 'into']) { const v = id(); if (v !== undefined) o[f] = v; } return o;
  });
  for (const actor of [A, null]) assert.deepEqual(unpackItems(JSON.parse(JSON.stringify(packItems(list, actor))), actor), list);
});
