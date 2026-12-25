/* Other people's work (server/src/world/toil.ts, World.toilStep): told to those in view when it begins, changes or ends, not each
   stroke; the recipe never leaves; a hidden worker is told to nobody; whoever comes later reads it from the enter payload. */
import test from 'node:test';
import assert from 'node:assert/strict';
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { World, type Actor } from '../../../server/src/world/world';
import { TOIL_TICKS, toilOf } from '../../../server/src/world/toil';
import path = require('node:path');

const ROOT = path.join(__dirname, '..', '..', '..'); const T = loadTerrain(ROOT); const R = adapter.load(); const SF = R.SF;
const spot = (() => { for (let y = 300; y < 1400; y += 3) for (let x = 700; x < 2500; x += 5) { let ok = true; for (let k = 0; k <= 60 && ok; k++) ok = COL.canStand(T.world, x + k / 4, y + .5); if (ok) return { x: x + .5, y: y + .5 }; } throw new Error('no open ground'); })();

function world() {
  const w = new World(T, { viewRadius: 10 }); (w as any).SF = SF; const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const add = (id: string, x: number) => w.add({ characterId: id, accountId: 'acc-' + id, realmId: 'anniabreen', info: { characterId: id, name: id, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: { x: spot.x + x, y: spot.y }, stam: 50, ctx: { sprintMul: 1, stamMax: 50 } as any }).actor;
  const told = (v: Actor) => out.filter(([a, t, p]) => a === v && t === 'combat' && p.k === 'toil').map(([, , p]) => p.l);
  const run = (n = TOIL_TICKS) => { for (let i = 0; i < n; i++) w.step(); };
  return { w, out, add, told, run };
}
const mine = (x: number, y: number) => ({ op: 'gather', spot: { skill: 'mining', x, y } });

test('toilOf: the skill and the spot, or the craft; the same array while it goes on; never the recipe', () => {
  const a: any = { task: mine(4, 5) }, t = toilOf(a, SF, null); assert.deepEqual(t, ['mining', 4, 5]); a.task = mine(4, 5); assert.equal(toilOf(a, SF, t), t);
  a.task = mine(4, 6); assert.deepEqual(toilOf(a, SF, t), ['mining', 4, 6]);
  for (const op of ['survey', 'carve', 'kindling']) assert.equal(toilOf({ task: { ...mine(4, 5), op } }, SF, t), null);
  const list = Object.values(SF.RECIPE) as any[], smelt = list.find(r => r.cat === 'Smelt'), sew = list.find(r => r.skill === 'tailoring');
  assert.deepEqual(toilOf({ craft: { op: 'make', rid: smelt.id } }, SF, null), ['smelt']); const s = toilOf({ craft: { op: 'make', rid: sew.id } }, SF, null); assert.deepEqual(s, ['tailoring']);
  assert.equal(toilOf({ craft: { op: 'make', rid: sew.id } }, SF, s), s); assert.deepEqual(toilOf({ craft: { op: 'repair', rid: '' } }, SF, null), ['repair']);
  for (const r of list.filter(r => r.station === 'anvil')) assert.deepEqual(toilOf({ craft: { op: 'make', rid: r.id } }, SF, null), ['blacksmithy'], r.id);
  assert.equal(toilOf({}, SF, s), null); assert.equal(toilOf({ craft: { op: 'make', rid: 'nope' } }, SF, null), null);
});

test('those in view are told once when work begins and once when it ends; the worker and the far are not', () => {
  const { w, add, told, run } = world(); const a = add('a', 0), b = add('b', 3), far = add('far', 14); (w as any).gatherStep = () => { }; run();
  a.task = mine(9, 9) as any; run(TOIL_TICKS * 6); assert.deepEqual(told(b), [[[a.nid, 'mining', 9, 9]]]); assert.deepEqual(told(a), []); assert.deepEqual(told(far), []);
  a.task = null; run(); a.task = mine(9, 9) as any; run(TOIL_TICKS * 2); assert.equal(told(b).length, 1, 'a pause between two strokes is no news');
  a.task = null; run(TOIL_TICKS * 4); assert.deepEqual(told(b), [[[a.nid, 'mining', 9, 9]], [[a.nid]]]);
  a.task = mine(9, 9) as any; a.task = null; run(TOIL_TICKS * 2); assert.equal(told(b).length, 2, 'work begun and dropped between two looks tells nobody');
});

test('two workers at once make one message a viewer, the same row for each', () => {
  const { w, add, told, run } = world(); const a = add('a', 0), b = add('b', 2), c = add('c', 4); (w as any).gatherStep = () => { }; run();
  a.task = mine(1, 1) as any; b.task = mine(2, 2) as any; run();
  assert.deepEqual(told(c), [[[a.nid, 'mining', 1, 1], [b.nid, 'mining', 2, 2]]]); assert.deepEqual(told(a), [[[b.nid, 'mining', 2, 2]]]);
});

test('who comes into view later reads it in the enter payload; a hidden worker is told to nobody', () => {
  const { w, out, add, told, run } = world(); const a = add('a', 0); (w as any).gatherStep = () => { }; run(); a.task = mine(9, 9) as any; run();
  const late = add('late', 3); run(); const e = out.find(([v, t, p]) => v === late && t === 'actor.enter' && p.nid === a.nid)![2]; assert.deepEqual(e.wk, ['mining', 9, 9]); assert.deepEqual(told(late), []);
  assert.ok(P.parseServer(P.encode('actor.enter', e)).ok); assert.ok(P.parseServer(P.encode('combat', { k: 'toil', l: [[1, 'mining', 2, 3], [4]] })).ok);
  a.hidden = true; w.step(); const n = out.length; a.task = mine(8, 8) as any; run(TOIL_TICKS * 2); assert.deepEqual(told(late), []); assert.ok(!JSON.stringify(out.slice(n).filter(([v]) => v === late).map(([, , p]) => p)).includes('mining'));
});
