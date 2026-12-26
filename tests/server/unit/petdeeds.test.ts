/* Pet deeds online (owner Asmax 2026-12-19, "mamy deed na horse?"; src/skills.js SK.PET_DEED_LINES, docs/design/PET_DEEDS.md):
   a stablemaster turns a stabled pet into a pet deed (its keep paid to the day); the deed is a plain item that can change hands;
   anyone who brings it to any stable takes the animal out, with its coat and what it learned, never its old bond. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RH = require('../../../shared/rarehues');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { TRADE } from '../../../server/src/world/trade';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const H = RH as any;   // the chance is forced in places, then put back
TRADE.settle = 0;
let n = 0;
function tamer(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world(seed = 5) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = () => {}; w.openRealm('realm', false);
  return { w, out, p: w.population('realm', false)! };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown) {
  const ch = tamer(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !s.camp && !/^(sm|fx|mimic|pet|gm|tut):/.test(s.key))!;
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if ([0, 1, 2, 3].every(d => COL.canStand(T.world, x + d, y) && COL.canStand(T.world, x + d, y + 1))) return { x, y }; throw new Error('no spot'); }


function atStable(w: World, out: any[], name: string, pets: unknown) {
  w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(o => /Rolf/.test(o.post.name))!; const pt = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const a = join(w, name, pt.x, pt.y, pets); const it = SF.newItem('gold', 500); it.sid = 'sid-gold-' + name; SF.addItem(a.ch.pack, it);
  return { a, k };
}

test('a stabled pet becomes a deed; the deed is an item that names it; the stable row is gone', () => {
  const { w, out } = world(); w.wallNow = () => 1_000_000_000;
  const { a, k } = atStable(w, out, 'Ann', [{ id: 'mon:boar:91', type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, hue: 'ember', bd: 1, gr: { a: 3, h: 1 } }]);
  const pet = w.livePets(a)[0];
  assert.equal(w.counter('Ann', { op: 'stable', at: k.nid, pet: pet.nid }), null);
  const row = a.stabled![0].id, coat = a.stabled![0].coat; assert.equal(a.stabled![0].bd, 1); assert.ok(RH.coatOk(coat));
  assert.equal(w.counter('Ann', { op: 'petdeed', at: k.nid, row }), null);
  assert.equal(a.stabled!.length, 0);
  const deed = a.ch.pack.items.find((i: any) => i.id === 'pet_deed');
  assert.ok(deed && deed.sid, 'the deed is in the pack with an id');
  assert.deepEqual(JSON.parse(JSON.stringify(deed.pet)), { type: 'boar', hp: 9, n: 'ember red reed boar', hue: 'ember', coat, gr: { a: 3, h: 1 } }, 'kind, health, coat and training; never the bond');
  assert.equal(SF.itemName(deed), 'Pet deed · ember red reed boar');
  assert.match(last(out, a, 'counter').say, /deed for thy ember red reed boar/);
  assert.equal(w.counter('Ann', { op: 'petdeed', at: k.nid, row }), SF.SK.PET_DEED_LINES.none, 'twice: nothing left to deed');
});

test('whoever holds the deed claims the animal at any stable: coat and training kept, bond starts again, the deed is used up', () => {
  const { w, out } = world(); w.wallNow = () => 1_000_000_000;
  const { a, k } = atStable(w, out, 'Ann', [{ id: 'mon:boar:91', type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, hue: 'ember', bd: 1, gr: { a: 3 } }]);
  assert.equal(w.counter('Ann', { op: 'stable', at: k.nid, pet: w.livePets(a)[0].nid }), null);
  assert.equal(w.counter('Ann', { op: 'petdeed', at: k.nid, row: a.stabled![0].id }), null);
  const deed = a.ch.pack.items.find((i: any) => i.id === 'pet_deed');
  const b = join(w, 'Bo', a.s.x + .5, a.s.y, []);
  a.ch.pack.items.splice(a.ch.pack.items.indexOf(deed), 1); SF.addItem(b.ch.pack, deed);   // as a trade or a vendor would hand it over
  assert.equal(w.counter('Bo', { op: 'petclaim', at: k.nid, item: deed.sid }), null);
  const c = w.livePets(b)[0]; assert.ok(c, 'the animal is out, following Bo');
  assert.equal(c.type, 'boar'); assert.equal(c.hue, 'ember'); assert.equal(c.pet!.owner, 'Bo'); assert.equal(c.pet!.bonded, false);
  assert.deepEqual(JSON.parse(JSON.stringify(c.pet!.gr)), { a: 3 }); assert.equal(b.pets![0].hue, 'ember'); assert.equal(b.pets![0].bd, undefined);
  assert.ok(!b.ch.pack.items.includes(deed), 'the deed is used up');
  assert.equal(w.counter('Bo', { op: 'petclaim', at: k.nid, item: deed.sid }), 'That deed is not in your backpack.');
});

test('a deed is refused when the claimer has no follower place, or when it names no animal the stables know', () => {
  const { w, out } = world(); w.wallNow = () => 1_000_000_000;
  const full = Array.from({ length: 5 }, (_, i) => ({ id: 'mon:rat:' + (50 + i), type: 'rat', hp: 5, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0 }));
  const { a, k } = atStable(w, out, 'Cy', full);
  const deed = SF.SK.petDeedItem({ type: 'boar', hp: 9 }, 'reed boar'); deed.sid = '00000000-0000-4000-8000-00000000d001'; SF.addItem(a.ch.pack, deed);
  if (SF.SK.slotRefusal(w.livePets(a).length, 'boar')) assert.equal(w.counter('Cy', { op: 'petclaim', at: k.nid, item: deed.sid }), SF.SK.STABLE_LINES.full);
  const bad = SF.newItem('pet_deed', 1, { pet: { type: 'orc', hp: 9, n: 'orc' } }); bad.sid = '00000000-0000-4000-8000-00000000d002'; SF.addItem(a.ch.pack, bad);
  assert.equal(w.counter('Cy', { op: 'petclaim', at: k.nid, item: bad.sid }), SF.SK.PET_DEED_LINES.bad);
  assert.ok(a.ch.pack.items.includes(bad), 'a refused deed stays');
});
