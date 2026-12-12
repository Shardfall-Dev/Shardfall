/* QA-W2 journey: a tamer's whole career through the World's real commands (w.pet, w.counter, w.target, w.step), one chain, with
   consistency checks between steps: gold conserved (fees = journal), pets never duplicated or lost, nobody softlocked.
   Rules under test: docs/server/PETS.md, docs/design/STABLES.md. A pet that dies is gone (documented; Restore Life has nothing
   to bring back), so "dead pet" is checked as gone-everywhere, not resurrected. */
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

test('journey: a tamer tames, commands, feeds, heals, stables, claims, saves and loses pets; gold and pets stay consistent at every step', () => {
  const { w, out, led, p, tick, a, k, beast, toStable, toWild } = townScene();
  /* 1. taming: official minimum applies */
  assert.equal(tameMin(SF, 'hound'), 35.1);
  const hound = beast('hound'); setSkill(a, 'animaltaming', 30); setSkill(a, 'animallore', 30);
  assert.match(String(w.pet('Dorna', { op: 'tame', nid: hound.nid })), /no chance of taming/); assert.equal(w.livePets(a).length, 0);
  setSkill(a, 'animaltaming', 100); setSkill(a, 'animallore', 100);
  checks(true, () => { assert.equal(w.pet('Dorna', { op: 'tame', nid: hound.nid }), null); ticks(w, SF.TAME.time + .2); });
  assert.ok(hound.pet, 'tamed'); assert.equal(hound.pet!.owner, 'Dorna'); assert.equal(hound.pet!.loyal, L.max); assert.equal(w.livePets(a).length, 1); petsConsistent(w, a); assert.ok(canMove(w, a));
  /* 2. orders: stay, follow, attack */
  fixRng(w, .5);
  assert.equal(w.pet('Dorna', { op: 'stay', nid: hound.nid }), null); assert.equal(hound.pet!.order, 'stay');
  const sx = hound.s.x, sy = hound.s.y; for (let i = 0; i < 20; i++) { w.input('Dorna', [{ s: a.lastSeq + 1 + a.inputs.length, x: 0, y: 1, w: 1 }]); w.step(); }
  assert.ok(Math.hypot(hound.s.x - sx, hound.s.y - sy) < .1, 'it stayed'); assert.ok(canMove(w, a));
  assert.equal(w.pet('Dorna', { op: 'follow', nid: hound.nid }), null); assert.equal(hound.pet!.order, 'follow'); ticks(w, 3);
  assert.ok(Math.hypot(hound.s.x - a.s.x, hound.s.y - a.s.y) < 3.5, 'following');
  const rat = beast('rat', 2.2);
  assert.equal(w.pet('Dorna', { op: 'attack', at: rat.nid }), null); assert.equal(hound.pet!.order, 'attack');
  (w as any).crng = SIM.stream(7, 'pets'); ticks(w, 15);
  assert.ok(rat.dead, 'the hound killed the rat'); assert.equal(hound.pet!.order, 'follow', 'back to following'); assert.ok(!hound.dead); petsConsistent(w, a); assert.ok(canMove(w, a));
  /* nobody attacks their own pet */
  assert.match(String(w.target('Dorna', hound.nid)), /your own pet/);
  /* 3. loyalty and feeding */
  const now = () => (w as any).now as number; hound.pet!.fedAt = now() - 7 * L.step - 1; ticks(w, 1.1);
  assert.equal(hound.pet!.loyal, 3); assert.equal(petNews(out, a).filter(o => o.ph === 'mood').at(-1).hungry, true);
  const meat = give(a, 'meat', 2); void meat; hound.s.x = a.s.x - .8; hound.s.y = a.s.y;
  assert.equal(w.pet('Dorna', { op: 'feed', nid: hound.nid }), null); assert.equal(count(a, 'meat'), 1); assert.equal(hound.pet!.loyal, L.max);
  /* 4. Veterinary heals */
  give(a, 'bandage', 2); hound.hp = Math.max(1, hound.max - 8); const hp0 = hound.hp; fixRng(w, .1);
  assert.equal(w.pet('Dorna', { op: 'vet', nid: hound.nid }), null); ticks(w, SF.VET.time + .1);
  assert.ok(hound.hp > hp0, 'healed ' + hp0 + ' -> ' + hound.hp); assert.equal(count(a, 'bandage'), 1); assert.ok(canMove(w, a));
  /* 5. stable it: fee from the bank first, then the pack; journaled */
  setGold(a.ch.bank, 20); setGold(a.ch.pack, 100); const g0 = gold(a); led.takeCharacter('Dorna');
  toStable();
  assert.equal(w.counter('Dorna', { op: 'open', at: k.nid }), null);
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: hound.nid }), null);
  assert.equal(gold(a), g0 - 30, 'the fee is exactly 30'); assert.equal(SF.count(a.ch.bank, 'gold'), 0);
  assert.equal(w.livePets(a).length, 0); assert.equal(a.stabled!.length, 1); petsConsistent(w, a);
  assert.ok(!p.creatures.has(hound), 'out of the world while stabled');
  const fee = led.takeCharacter('Dorna').filter(e => e.category === 'stable'); assert.equal(fee.length, 1); assert.equal(fee[0].gold, -30);
  assert.ok(canMove(w, a));
  /* 6. save/restore round trip with the pet stabled: it does not walk out, and survives */
  let rows = JSON.parse(JSON.stringify(w.savedPets(a))); const px = a.s.x, py = a.s.y; w.remove('Dorna');   // at the stable
  const b = join(w, 'Dorna', px, py, rows, a.ch); assert.equal(w.livePets(b).length, 0); assert.equal(b.stabled!.length, 1); petsConsistent(w, b);
  /* 7. claim after 10 days: 3 days past the paid week = 15 gold, back fed and following */
  tick(10 * DAY); const id = b.stabled![0].id, g1 = gold(b);
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: id }), null);
  assert.equal(gold(b), g1 - 15); const back = w.livePets(b).find(c => c.id === id)!; assert.ok(back, 'back under its id'); assert.equal(back.pet!.loyal, L.max); assert.equal(back.pet!.order, 'follow');
  assert.equal(b.stabled!.length, 0); petsConsistent(w, b);
  const claim = led.takeCharacter('Dorna').find(e => e.op === 'counter.claim')!; assert.equal(claim.gold, -15);
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: id }), SF.SK.STABLE_LINES.none, 'a claimed pet cannot be claimed twice (no duplicate)');
  assert.equal(w.livePets(b).length, 1);
  /* 8. save/restore round trip live: hp, order, id kept */
  back.hp = Math.max(1, back.max - 3); w.pet('Dorna', { op: 'stay', nid: back.nid });
  rows = JSON.parse(JSON.stringify(w.savedPets(b))); assert.equal(rows.length, 1); const hpSaved = rows[0].hp; w.remove('Dorna');
  const c2 = join(w, 'Dorna', px, py, rows, b.ch); const again = w.livePets(c2); assert.equal(again.length, 1); assert.equal(again[0].id, id); assert.equal(again[0].pet!.order, 'stay'); assert.equal(Math.ceil(again[0].hp), hpSaved);
  petsConsistent(w, c2); assert.ok(canMove(w, c2));
  /* 9. the pet dies: gone everywhere (documented: no remains, no ghost, nothing to resurrect), the owner is unharmed and can tame again */
  (w as any).petHurt(again[0], 9999, null);
  assert.equal(w.livePets(c2).length, 0); assert.deepEqual(w.petRows(c2), []); assert.equal(c2.pets!.length, 0); assert.ok(!c2.ghost); assert.equal(petNews(out, c2).at(-1).ph, 'died'); petsConsistent(w, c2); assert.ok(canMove(w, c2));
  assert.equal(cleanRows(SF, DATA.species, JSON.parse(JSON.stringify(w.savedPets(c2)))).length, 0, 'a dead pet is not in the saved column');
  void rat;
});

test('journey: the follower limit refuses a sixth pet cleanly, a full stable refuses, and every refusal changes nothing', () => {
  const { w, out, led, tick, a, k, beast, toStable, toWild } = townScene();
  const limit = SF.SK.PET_LIMIT; assert.equal(limit, 5);
  /* tame real animals one by one up to the limit (rats: official minimum 0) */
  for (let i = 0; i < limit; i++) {
    const c = beast('rat', 1.5 + i * .3); checks(true, () => { assert.equal(w.pet('Dorna', { op: 'tame', nid: c.nid }), null, 'tame #' + (i + 1)); ticks(w, SF.TAME.time + .2); });
    assert.ok(c.pet, 'tamed #' + (i + 1)); ticks(w, (w as any).constructor === World ? 10.5 : 0);   // the 10 s tame cooldown
    assert.equal(w.livePets(a).length, i + 1); petsConsistent(w, a);
  }
  const extra = beast('rat', 2.5); const before = w.petRows(a)!.map(r => r.id);
  assert.match(String(w.pet('Dorna', { op: 'tame', nid: extra.nid })), /already keep 5 pets/);
  assert.equal(extra.pet, undefined); assert.equal(w.livePets(a).length, 5); assert.deepEqual(w.petRows(a)!.map(r => r.id), before); assert.ok(canMove(w, a));
  /* stable one (the stable slots are 2 at these skills): the follower slot frees, and a claim into a full house is refused */
  setGold(a.ch.pack, 200); setGold(a.ch.bank, 0);
  toStable(); const [p1, p2, p3] = w.livePets(a); for (const c of [p1, p2, p3]) { c.s.x = a.s.x - .8; c.s.y = a.s.y; }
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p1.nid }), null); assert.equal(w.livePets(a).length, 4); assert.equal(gold(a), 170);
  toWild(); checks(true, () => { ticks(w, 10.5); const c = beast('rat', 1.5); assert.equal(w.pet('Dorna', { op: 'tame', nid: c.nid }), null); ticks(w, SF.TAME.time + .2); });
  assert.equal(w.livePets(a).length, 5, 'the freed slot is taken'); petsConsistent(w, a);
  toStable(); tick(2 * DAY); const g = gold(a);
  assert.equal(w.counter('Dorna', { op: 'claim', at: k.nid, row: a.stabled![0].id }), SF.SK.STABLE_LINES.full);
  assert.equal(a.stabled!.length, 1); assert.equal(w.livePets(a).length, 5); assert.equal(gold(a), g, 'a refused claim costs nothing'); petsConsistent(w, a);
  setSkill(a, 'animaltaming', 50); setSkill(a, 'animallore', 30); setSkill(a, 'veterinary', 20); assert.equal(SF.SK.stableMax(50, 30, 20), 2);
  /* a third stabling beyond two slots is refused with the era's line, gold untouched */
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p2.nid }), null);
  const g2 = gold(a); assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p3.nid }), SF.SK.stableRefusal({ pet: true, stabled: 2, max: 2, funds: g2 }));
  assert.equal(gold(a), g2); assert.equal(a.stabled!.length, 2); petsConsistent(w, a);
  /* the saved column is one row per pet and never more than 20 */
  const saved = w.savedPets(a)!; assert.equal(saved.length, w.livePets(a).length + 2); assert.ok(saved.length <= 20);
  assert.equal(cleanStabled(SF, DATA.species, JSON.parse(JSON.stringify(saved))).length, 2);
  assert.ok(canMove(w, a));
  /* a stranger beside the same stablemaster cannot stable another's pet, and nothing moves */
  const sp = COL.nearestStand(T.world, k.s.x + 1.2, k.s.y + 1.2, 6)!; join(w, 'Thief', sp.x, sp.y, []); const mine = w.livePets(a)[0]; const g3 = gold(a);
  assert.match(String(w.counter('Thief', { op: 'stable', at: k.nid, pet: mine.nid })), /cannot stable/, 'cannot stable another\'s pet');
  assert.equal(w.livePets(a).length, 4); assert.equal(a.stabled!.length, 2); assert.equal(gold(a), g3); void out; void led;
});

test('journey: a stranger\'s order does not move another\'s pet', () => {
  const { w, a, beast } = townScene(); const c = beast('rat'); checks(true, () => { w.pet('Dorna', { op: 'tame', nid: c.nid }); ticks(w, SF.TAME.time + .2); });
  const sp = COL.nearestStand(T.world, a.s.x + 2, a.s.y, 6)!; join(w, 'Thief', sp.x, sp.y, []);
  w.pet('Thief', { op: 'stay', nid: c.nid }); assert.equal(c.pet!.order, 'follow', 'only the owner commands it');
  assert.notEqual(w.pet('Thief', { op: 'release', nid: c.nid }), null, 'a stranger cannot release it'); assert.equal(c.pet!.owner, 'Dorna'); assert.equal(w.livePets(a).length, 1);
});
