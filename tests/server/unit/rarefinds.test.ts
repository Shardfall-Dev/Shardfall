/* Rare finds as they drop (docs/design/RARE_DROPS_PLAN.md §11): dry spawners, the found-by line and the rare.drop rows, on and off. */
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter = require('../../../shared/game-rules-adapter');
import { RareFinds, type FoundAt } from '../../../server/src/world/rarefinds';
import { Ledger } from '../../../server/src/world/ledger';

const rules = adapter.load(), SF = rules.SF, D = SF.RARES.DROPS;
const on = (f: () => void) => { const was = D.ON; D.ON = true; try { f(); } finally { D.ON = was; } };
const plain = (v: any) => JSON.parse(JSON.stringify(v));
const DAY = Date.UTC(2026, 11, 23, 12), REALM = 'anniabreen';
const item = (id: string) => Object.assign(D.take({ v: 1, id }), { sid: 'sid-' + id });
const at = (o: Partial<FoundAt> = {}): FoundAt => ({ by: { characterId: 'c1', name: 'Mira' }, source: 'kill', remains: 'corpse:1', x: 1390, y: 400, mon: 'orc', ...o });
const UR = 'cape~emberlit', VR = 'cape~watchmynoc', R = 'cloak~bone';

test('off: nothing is signed, dried or written down', () => {
  const was = D.ON; D.ON = false; try {
  const f = new RareFinds(), l = new Ledger(), sp = { key: 's1' }, it = item(UR); f.found(SF, REALM, it, at({ spawner: sp }), 100, l, DAY);
  assert.equal(it.found, undefined); assert.equal(l.takeGround(REALM).length, 0); assert.equal(f.dry(SF, sp, 101), undefined);
  } finally { D.ON = was; }
});

test('on: a very rare or ultra find dries its own spawner for a while; a plain rare does not', () => on(() => {
  const f = new RareFinds(), a = { key: 'a' }, b = { key: 'b' };
  f.found(SF, REALM, item(R), at({ spawner: a }), 100, null, DAY); assert.deepEqual(plain(f.dry(SF, a, 101)), { high: false, half: false });
  f.found(SF, REALM, item(VR), at({ spawner: a }), 100, null, DAY);
  const t = (s: number) => plain(f.dry(SF, a, 100 + s));
  assert.deepEqual([t(1), t(D.DRY.half), t(D.DRY.high)], [{ high: true, half: true }, { high: true, half: false }, { high: false, half: false }]);
  assert.deepEqual(plain(f.dry(SF, b, 101)), { high: false, half: false }, 'another spawner is fresh');
}));

test('on: the line says who, where, when and the realm\'s number, and is written once', () => on(() => {
  const f = new RareFinds(); f.restore(REALM, new Map([[UR, 2]]));
  const u = item(UR); f.found(SF, REALM, u, at({ x: 2335, y: 1225 }), 0, null, DAY);
  assert.equal(D.foundLine(u), 'Found by Mira in Wyrmhold, 23 December 2026. The 3rd ever found.');
  f.found(SF, REALM, u, at({ by: { characterId: 'c2', name: 'Thief' } }), 0, null, DAY); assert.equal(u.found.by, 'Mira', 'never written over');
  const v = item(VR); f.found(SF, REALM, v, at(), 0, null, DAY); assert.equal(D.foundLine(v), 'Found by Mira in the wilds near Mynoc, 23 December 2026.');
  const r = item(R); f.found(SF, REALM, r, at(), 0, null, DAY); assert.equal(r.found, undefined); assert.equal(D.foundLine(r), '');
  const other = item('cape~spectral'); f.found(SF, 'elsewhere', other, at(), 0, null, DAY); assert.match(D.foundLine(other), /The first ever found\.$/, 'each realm and each find counts for itself');
  const nos = [1, 2, 3, 4, 11, 12, 13, 21, 111].map(no => /The (\w+) ever/.exec(D.foundLine({ ...u, found: { ...u.found, no } }))![1]);
  assert.deepEqual(nos, ['first', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '111th']);
}));

test('on: every find is one journal row, with its tier, source and spawner and nothing the loot row already counts', () => on(() => {
  const f = new RareFinds(), l = new Ledger(); f.found(SF, REALM, item(R), at({ spawner: { key: 'orcs:4' } }), 0, l, DAY); f.found(SF, REALM, item(UR), at({ source: 'treasure', mon: undefined }), 0, l, DAY);
  const [r, u, ...more] = l.takeGround(REALM); assert.equal(more.length, 0);
  assert.deepEqual([r.op, r.actor, r.category, r.gold, r.moves, r.items], ['rare.drop', 'c1', null, 0, {}, []]);
  assert.deepEqual(plain(r.detail), { find: R, tier: 1, sid: 'sid-' + R, source: 'kill', remains: 'corpse:1', x: 1390, y: 400, mon: 'orc', spawner: 'orcs:4' });
  assert.deepEqual([u.detail.tier, u.detail.source, u.detail.no, 'spawner' in u.detail], [3, 'treasure', 1, false]);
}));

test('a stored item keeps a true line and is refused with a made-up one', () => {
  const ok = { by: 'Mira', at: 'Wyrmhold', on: '2026-12-23', no: 3 };
  const why = (id: string, found: unknown) => { const it = item(id), { id: item_def, qty, sid, uid, ...props } = it; return rules.checkStoredItem({ item_def, qty, container: 'pack', slot: null, props: { ...props, found } as any }); };
  assert.equal(why(UR, ok), null); assert.equal(why(VR, { ...ok, no: undefined }), null); assert.equal(why('rare_wyrm_eggs', ok), null, 'a decoration too');
  for (const [id, f] of [[R, { by: 'Mira', at: 'Wyrmhold', on: '2026-12-23' }], [VR, ok], [UR, 'Mira'], [UR, null], [UR, { ...ok, by: '' }], [UR, { ...ok, by: 'x'.repeat(41) }], [UR, { ...ok, on: 'yesterday' }], [UR, { ...ok, on: '2026-13-01' }], [UR, { ...ok, no: 0 }], [UR, { ...ok, gold: 5 }]] as [string, unknown][])
    assert.equal(why(id, f), 'bad found line', id + ' ' + JSON.stringify(f));
  assert.equal(rules.checkStoredItem({ item_def: 'dagger', qty: 1, container: 'pack', slot: null, props: { found: ok } }), 'bad found line', 'an ordinary thing has no finder');
});
