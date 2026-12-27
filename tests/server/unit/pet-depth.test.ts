/* SBX-14: control slots and bonded pets online (server/src/world/world.ts, pets.ts; src/skills.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { cleanRows, cleanStabled, tameMin } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const L = SF.SK.LOYALTY; const S = SF.SK.STABLE; const DAY = S.DAY;
let n = 0;
function tamer(name = 'Dorna') {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  const led = new Ledger(); w.ledger = led; let clock = 1_000 * DAY; w.wallNow = () => clock;
  return { w, out, led, p: w.population('realm', false)!, tick: (ms: number) => { clock += ms; } };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown, ch = tamer(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const give = (a: Actor, id: string, q = 1) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id + '-' + (++n); assert.ok(SF.addItem(a.ch.pack, it).ok); return it; };
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold') + SF.count(a.ch.bank, 'gold');
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
const petNews = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'pet').map(m => m[2]);
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
/* nobody softlocked: after the step the character can still walk */
function canMove(w: World, a: Actor) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x0 = a.s.x, y0 = a.s.y;
    for (let i = 0; i < 12; i++) { w.input(a.characterId, [{ s: a.lastSeq + 1 + a.inputs.length, x: dx, y: dy, w: 1 }]); w.step(); }
    if (Math.hypot(a.s.x - x0, a.s.y - y0) > .3) return true;
  } return false;
}
/* every pet the world holds for the owner is unique by id and nid, and matches the owner's rows */
function petsConsistent(w: World, a: Actor) {
  const live = w.livePets(a); const ids = live.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicated pet ids'); assert.equal(new Set(live.map(c => c.nid)).size, live.length);
  assert.deepEqual(w.petRows(a)!.map(r => r.id).sort(), ids.slice().sort(), 'rows = live pets');
  const stabledIds = (a.stabled || []).map((r: any) => r.id);
  for (const id of stabledIds) assert.ok(!ids.includes(id), 'a stabled pet is not also live: ' + id);
  assert.equal(new Set([...ids, ...stabledIds]).size, ids.length + stabledIds.length);
}
/* a tamer who works in the wild (wild creatures cannot spawn on town ground) beside a spawner's post, and walks to Rolf's stable */
function townScene() {
  const sc = world(); const { w, p } = sc; w.placeKeepers('realm'); const k = keeper(w, /Rolf/); assert.ok(k, 'the stablemaster Rolf');
  const spot = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(spot);
  const sp0 = spawner('rat'); let W: { x: number; y: number } | null = null;
  for (let r = 0; r < 12 && !W; r++) for (let dx = -r; dx <= r && !W; dx++) for (const dy of [-r, r]) { const x = sp0.x + dx, y = sp0.y + dy; let ok = true;
    for (let i = 0; i <= 10; i++) if (!p.stand(x + i * .6, y) || !p.los(x, y, x + i * .6, y)) ok = false; if (ok) { W = { x, y }; break; } }
  assert.ok(W, 'room in the wild');
  const a = join(w, 'Dorna', W!.x, W!.y); setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 100); setSkill(a, 'veterinary', 80);
  for (const id of ['bandage', 'crook', 'meat', 'cookedmeat', 'fish', 'cookedfish', 'marshroot', 'travelloaf', 'softcheese']) { a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== id); for (const s of Object.keys(a.ch.equip || {})) if (a.ch.equip[s] && a.ch.equip[s].id === id) delete a.ch.equip[s]; }
  let slot = 0;
  const beast = (type: string, dx = 1.5): Creature => { const sp = spawner(type); assert.ok(sp, type);
    const x = W!.x + dx + (slot++ % 3) * .05, y = W!.y; const c = p.spawnAt(sp.key, x, y); assert.ok(c, 'a ' + type + ' at ' + x); return c!; };
  const goto = (x: number, y: number) => { a.s.x = x; a.s.y = y; ticks(w, .3); };
  const toStable = () => { goto(spot.x, spot.y); for (const c of w.livePets(a)) { c.s.x = spot.x - .8; c.s.y = spot.y; } ticks(w, .1); };
  const toWild = () => goto(W!.x, W!.y);
  return { ...sc, a, k, beast, toStable, toWild };
}


/* SBX-14, pet depth (after the era, under our own names): control slots, bonding and a bonded pet's spirit. Rules: src/skills.js
   SK.petSlots / slotRefusal / BOND, docs/server/PETS.md. */
test('control slots: kinds fill 1-4 slots of five; a new pet must fit; pets kept from before stay', () => {
  assert.deepEqual(['rat', 'horse', 'hound', 'spider', 'snapper', 'dire_wolf', 'dread_spider'].map(t => SF.SK.petSlots(t)), [1, 1, 2, 2, 2, 3, 4]);
  assert.deepEqual(['alligator', 'bear', 'grizzly_bear', 'black_bear', 'boar'].map(t => SF.SK.petSlots(t)), [3, 3, 3, 2, 2]);
  assert.equal(SF.SK.slotRefusal(2, 'dire_wolf'), null); assert.match(SF.SK.slotRefusal(3, 'dire_wolf'), /too many followers.*needs 3 control slots and you have 2 free \(yours fill 3 of 5\)/);
  const { w, a, beast } = townScene();
  const wolf = beast('dire_wolf', 1.5); checks(true, () => { assert.equal(w.pet('Dorna', { op: 'tame', nid: wolf.nid }), null); ticks(w, SF.TAME.time + .2); }); assert.ok(wolf.pet, 'a dire wolf: 3 slots');
  ticks(w, 10.5);
  const sp = beast('spider', 1.8); checks(true, () => { assert.equal(w.pet('Dorna', { op: 'tame', nid: sp.nid }), null); ticks(w, SF.TAME.time + .2); }); assert.ok(sp.pet, 'a spider: 2 more, 5 in all');
  ticks(w, 10.5);
  const rat = beast('rat', 2.1); assert.match(String(w.pet('Dorna', { op: 'tame', nid: rat.nid })), /too many followers/); assert.equal(rat.pet, undefined);
  /* five dire wolves saved before the rule (15 slots) all come back */
  const rows = [1, 2, 3, 4, 5].map(i => ({ id: 'old-' + i, type: 'dire_wolf', hp: 50, order: 'follow', x: -1, y: -1, loyal: 10 }));
  assert.equal(cleanRows(SF, DATA.species, rows).length, 5);
});

test('bonding: two hours with its owner, then a meal; a bonded pet that dies leaves its spirit; a vet calls it back; one can be let go', () => {
  const { w, out, a, beast } = townScene(); const B = SF.SK.BOND;
  const rat = beast('rat'); checks(true, () => { w.pet('Dorna', { op: 'tame', nid: rat.nid }); ticks(w, SF.TAME.time + .2); }); assert.ok(rat.pet);
  give(a, 'meat', 3);
  for (const c of w.livePets(a)) { c.s.x = a.s.x + .8; c.s.y = a.s.y; }
  assert.equal(w.pet('Dorna', { op: 'feed', nid: rat.nid }), null); assert.ok(!rat.pet!.bonded, 'too soon to bond');
  rat.pet!.bondAt = (w as any).now - B.secs - 1;
  assert.equal(w.petRows(a)![0].bond, B.secs, 'the bond is written on its row, capped');
  assert.equal(w.pet('Dorna', { op: 'feed', nid: rat.nid }), null); assert.ok(rat.pet!.bonded);
  assert.equal(petNews(out, a).at(-1).ph, 'bonded'); assert.equal(w.petRows(a)![0].bd, 1);
  /* it dies: its spirit stays with its owner, out of the world, still a follower */
  (w as any).petHurt(rat, 9999, null);
  assert.ok(rat.dead); assert.equal(w.livePets(a).length, 0); const row = a.pets!.find(r => r.gh === 1)!; assert.ok(row, 'a spirit row');
  assert.equal(petNews(out, a).at(-1).ghost, true);
  const back = cleanRows(SF, DATA.species, JSON.parse(JSON.stringify(w.savedPets(a)))); assert.equal(back.length, 1); assert.equal(back[0].gh, 1); assert.equal(back[0].bd, 1);
  /* calling it back: 80 / 80 real skill and a bandage, standing still */
  setSkill(a, 'veterinary', 50); assert.match(String(w.pet('Dorna', { op: 'revive' })), /needs 80 Veterinary/);
  setSkill(a, 'veterinary', 90); setSkill(a, 'animallore', 90);
  assert.match(String(w.pet('Dorna', { op: 'revive' })), /bandage/);
  give(a, 'bandage', 2);
  fixRng(w, .1); checks(true, () => { assert.equal(w.pet('Dorna', { op: 'revive' }), null); ticks(w, B.time + .3); });
  assert.equal(count(a, 'bandage'), 1, 'one bandage used');
  const lr = w.livePets(a); assert.equal(lr.length, 1, 'it is back'); assert.ok(lr[0].pet!.bonded, 'still bonded');
  { const hp0 = Math.max(1, Math.round(DATA.species.rat.hp * B.hp)); assert.ok(lr[0].hp >= hp0 && lr[0].hp < hp0 + 1, 'back with a tenth of its health (it mends a little meanwhile)'); } assert.equal(a.pets!.filter(r => r.gh).length, 0); petsConsistent(w, a);
  /* dies again; this time the spirit is let go */
  (w as any).petHurt(lr[0], 9999, null); assert.equal(a.pets!.length, 1);
  assert.equal(w.pet('Dorna', { op: 'free' }), null); assert.equal(a.pets!.length, 0); assert.equal(w.pet('Dorna', { op: 'free' }), SF.SK.BOND_LINES.none);
  /* an unbonded pet that dies is gone, as before */
  ticks(w, 10.5); const r2 = beast('rat', 1.9); checks(true, () => { w.pet('Dorna', { op: 'tame', nid: r2.nid }); ticks(w, SF.TAME.time + .2); });
  (w as any).petHurt(r2, 9999, null); assert.equal(a.pets!.length, 0);
});
