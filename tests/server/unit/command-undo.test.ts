/* MP-01-04 (R-10): an item or counter command that throws half-way is put back whole — the character's containers, the
   ground near it, what is in transit and its drop record — and answered COMMAND_UNDONE; if even that fails, UndoFailed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { allItems, inventoryOf } from '../../../server/src/world/items';
import { World, COMMAND_UNDONE, UndoFailed, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function fighter() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.setTransitTracking(true);
  w.onError = () => {};   // the injected faults are expected
  return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch() {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; ok = stand(x + Math.cos(a) * 6, y + Math.sin(a) * 6); } if (ok && stand(x, y)) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string) {
  const o = openPatch(), ch = fighter();
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: o, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const holding = (a: Actor) => JSON.stringify({ pack: a.ch.pack.items.map((i: any) => [i.sid, i.id, i.qty]), bank: a.ch.bank.items.map((i: any) => [i.sid, i.qty]), equip: Object.entries(a.ch.equip).map(([k, v]: any) => [k, v && v.sid]), skills: a.ch.skills });
const ground = (w: World) => JSON.stringify([...w.remains.values()].map(r => [r.nid, r.id, r.cont.items.map((i: any) => [i.sid, i.qty])]));
const tradeable = (a: Actor) => a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].trade && !SF.ITEMS[i.id].stack) || a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].trade);
/* make a private world step throw once, after (or instead of) doing its work */
function throwOnce(w: World, name: string, after = true) {
  const W = w as any, orig = W[name]; let fired = false;
  W[name] = function (...args: any[]) { if (fired) return orig.apply(this, args); fired = true; if (after) orig.apply(this, args); throw new Error('injected fault in ' + name); };
  return () => fired;
}

test('a drop that throws after the item went on the ground is put back: no pile, nothing in transit, the pack as it was', () => {
  const { w, out } = world(); const a = join(w, 'Tess'); const it = tradeable(a);
  const before = holding(a), g0 = ground(w), drops0 = w.dropsBy.has('Tess');
  const fired = throwOnce(w, 'remainsChanged');
  const why = w.command('Tess', () => w.item('Tess', { op: 'drop', item: it.sid }));
  assert.ok(fired()); assert.equal(why, COMMAND_UNDONE);
  assert.equal(holding(a), before); assert.equal(ground(w), g0); assert.equal(w.remains.size, 0);
  assert.equal(w.settling.size, 0, 'nothing is in transit'); assert.equal(w.dropsBy.has('Tess'), drops0);
  assert.equal(w.stats.commandsUndone, 1);
  const inv = [...out].reverse().find(m => m[0] === a && m[1] === 'inv')![2]; assert.deepEqual(inv, inventoryOf(a.ch), 'the owner is told how things stand again');
  /* the same item can be dropped normally afterwards, and nothing is in two places */
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'drop', item: it.sid })), null);
  assert.equal(w.remains.size, 1); assert.equal(allItems(a.ch).some((i: any) => i.sid === it.sid), false);
});

test('a throw the rules catch inside their own drop transaction (after the pile got the item) is still put back', () => {
  const { w } = world(); const a = join(w, 'Tess'); const it = tradeable(a);
  const before = holding(a);
  const W = w as any, orig = W.addRemains; let fired = false;
  W.addRemains = function (...args: any[]) { const r = orig.apply(this, args); if (!fired) { fired = true; throw new Error('injected fault after the pile was made'); } return r; };
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'drop', item: it.sid })), COMMAND_UNDONE); assert.ok(fired);
  assert.equal(holding(a), before); assert.equal(w.remains.size, 0, 'not in the pack and on the ground at once'); assert.equal(w.settling.size, 0);
});

test('a slot named after an object property is no slot', () => {
  const { w } = world(); const a = join(w, 'Tess'); const proto = Object.getPrototypeOf(a.ch.equip);
  for (const slot of ['__proto__', 'constructor', 'toString']) assert.equal(w.item('Tess', { op: 'unequip', slot }), 'No such slot.');
  assert.equal(Object.getPrototypeOf(a.ch.equip), proto);
});

test('a take that throws after it emptied (and removed) the pile brings the pile back with what it held', () => {
  const { w } = world(); const a = join(w, 'Tess'); const it = tradeable(a);
  assert.equal(w.item('Tess', { op: 'drop', item: it.sid }), null);
  const pile = [...w.remains.values()][0]; w.settledUpTo('Tess', Number.MAX_SAFE_INTEGER);
  const before = holding(a), g0 = ground(w);
  const fired = throwOnce(w, 'removeRemains');
  const why = w.command('Tess', () => w.item('Tess', { op: 'takeall', from: pile.nid }));
  assert.ok(fired()); assert.equal(why, COMMAND_UNDONE);
  assert.equal(holding(a), before); assert.equal(ground(w), g0, 'the same pile, same id, same items');
  assert.ok(w.remains.get(pile.nid) === pile);
  /* and it can be taken for real */
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'takeall', from: pile.nid })), null);
  assert.equal(w.remains.size, 0); assert.ok(allItems(a.ch).some((i: any) => i.sid === it.sid));
});

test('a split that throws inside the rules leaves both stacks as they were', () => {
  const { w } = world(); const a = join(w, 'Tess');
  const st = a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].stack && i.qty > 1); assert.ok(st, 'a stack to split');
  const before = holding(a);
  const EQ = SF.EQ, orig = EQ.splitStack;
  EQ.splitStack = (c: any, o: any) => { const r = orig(c, o); throw new Error('injected fault after ' + JSON.stringify(r)); };
  try { assert.equal(w.command('Tess', () => w.item('Tess', { op: 'split', item: st.sid, qty: 1 })), COMMAND_UNDONE); }
  finally { EQ.splitStack = orig; }
  assert.equal(holding(a), before);
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'split', item: st.sid, qty: 1 })), null);
  assert.notEqual(holding(a), before);
});

test('a command that does not throw is untouched; an undo that throws raises UndoFailed', () => {
  const { w } = world(); const a = join(w, 'Tess');
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'mergeall' })), w.item('Tess', { op: 'mergeall' }));
  assert.equal(w.command('nobody', () => 'Items are not available.'), 'Items are not available.');
  assert.equal(w.command('nobody', () => { throw new Error('x'); }), COMMAND_UNDONE, 'no actor: nothing to put back');
  (w as any).restoreFrom = () => { throw new Error('restore broke'); };
  assert.throws(() => w.command('Tess', () => { a.ch.pack.items.pop(); throw new Error('half done'); }), (e: unknown) => e instanceof UndoFailed && e.characterId === 'Tess');
  assert.equal(w.stats.undoFailed, 1);
});

test('journal rows a command recorded before it threw are dropped with it; earlier rows stay', () => {
  const { w } = world(); const a = join(w, 'Tess'); const L = w.ledger = new Ledger();
  const coin = a.ch.pack.items.find((i: any) => i.id === 'gold'); assert.ok(coin && coin.qty > 2);
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'drop', item: coin.sid, qty: 1 })), null);   // a real drop: one row
  assert.equal(L.pending().characters, 1);
  const orig = L.character.bind(L); let fired = false;
  L.character = (id: string, e: any) => { const x = orig(id, e); if (!fired) { fired = true; throw new Error('injected fault after the journal row'); } return x; };
  const before = holding(a);
  assert.equal(w.command('Tess', () => w.item('Tess', { op: 'drop', item: coin.sid, qty: 1 })), COMMAND_UNDONE); assert.ok(fired);
  assert.equal(holding(a), before); assert.equal(L.pending().characters, 1, 'only the real drop is journaled'); assert.equal(L.stats.undone, 1);
  L.character = orig;
  /* a ground row recorded by an undone command goes too */
  assert.equal(w.command('Tess', () => { L.ground('realm', { op: 'loot', category: 'loot', gold: 5, moves: {} }); throw new Error('half done'); }), COMMAND_UNDONE);
  assert.equal(L.pending().ground, 0); assert.equal(L.stats.undone, 2);
  const rows = L.takeCharacter('Tess'); assert.equal(rows.length, 1); assert.equal(rows[0].op, 'item.drop');
});
