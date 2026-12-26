/* UOR-5c mounts online, on the offline game's rules (src/skills.js SK.RIDE, SK.rideRefusal, SK.rideThrown, SK.MOUNTS; src/mounts.js):
   a stablemaster sells a riding horse; a horse of yours within reach is ridden (out of the world, still a follower, its row saved with
   rd: 1); the rider walks at a foot run and gallops faster (shared/movement.js ctxFor); dismounting, a heavy blow or death puts the
   horse back beside the rider; a rider never boards a ship; the lance's mounted charge. docs/design/MOUNTS.md */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import RH = require('../../../shared/rarehues');
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const RD = SF.SK.RIDE;
let n = 0;
function rider() {
  const v = R.validateCreation({ name: 'Edda', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  return { w, out };
}
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
function beside(w: World, name: string, pets: unknown[]) {
  w.placeKeepers('realm'); const k = keeper(w, /Rolf/); assert.ok(k, 'Rolf at the King’s Mews'); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside him');
  const ch = rider();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = p.x; a.s.y = p.y; a.viewing = true; return { a, k };
}
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const last = (out: [Actor, string, any][], a: Actor, type: string, k?: string) => [...out].reverse().find(m => m[0] === a && m[1] === type && (!k || m[2].k === k))?.[2];
const horse = (i: number, rd?: 1) => ({ id: 'mon:horse:7' + i, type: 'horse', hp: 30, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, ...(rd ? { rd } : {}) });
const near = (w: World, a: Actor, c: any) => { c.s.x = a.s.x + .8; c.s.y = a.s.y; };

test('protocol: ride names a horse (its nid); dismount takes nothing', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'pet', p }));
  assert.ok(ok({ op: 'ride', nid: 4 }).ok); assert.ok(ok({ op: 'dismount' }).ok);
  for (const p of [{ op: 'ride' }, { op: 'ride', nid: '4' }, { op: 'dismount', nid: 4 }, { op: 'ride', nid: 4, x: 1, y: 1 }]) assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('the rules: a mounted walk is a foot run, a gallop faster for half the stamina; heavy blows throw; the lance charges', () => {
  const ch = rider(), foot = MV.ctxFor(SF, ch), up = MV.ctxFor(SF, Object.assign(Object.create(ch), { mount: 'horse' }));
  assert.ok(Math.abs(up.walk - SF.SPRINT) < 1e-9, 'a mounted walk is a foot run'); assert.ok(Math.abs(up.sprint - SF.SPRINT * RD.sprint) < 1e-9, 'a gallop is RIDE.sprint (1.45) times a foot run, as the design says'); assert.equal(up.drain, SF.SPRINT_DRAIN * RD.drain);
  assert.equal(foot.walk, SF.WALK); assert.ok(up.ride && !foot.ride);
  assert.equal(SF.SK.rideThrown(24, 100, 0), false, 'under a quarter never throws'); assert.equal(SF.SK.rideThrown(25, 100, 0), true); assert.equal(SF.SK.rideThrown(40, 100, .99), false);
  assert.equal(SF.SK.rideable('horse'), true); assert.equal(SF.SK.rideable('pack_horse'), false, 'a pack horse carries, it is not ridden');
  const lance = SF.WEAPONS.lance; assert.ok(lance, 'the lance');
  assert.equal(SF.PROC.innateMul(lance, { cls: 'none', hpFrac: 1, mounted: true }) - SF.PROC.innateMul(lance, { cls: 'none', hpFrac: 1 }), .25);
});

test('a riding horse is bought at the stable; ridden it leaves the world, keeps its place and its row; dismounted it follows again', () => {
  const { w, out } = world(); const { a, k } = beside(w, 'Edda', []); const ch = a.ch;
  setGold(ch.pack, 600);
  assert.equal(w.counter('Edda', { op: 'open', at: k.nid }), null);
  assert.ok(last(out, a, 'counter').stable.sells.some((o: any) => o.t === 'horse' && o.price === SF.SK.MOUNTS.horse.price), 'the riding horse is for sale');
  assert.equal(w.counter('Edda', { op: 'beast', at: k.nid, itemDef: 'horse' }), null);
  assert.equal(SF.count(ch.pack, 'gold'), 50); const [h] = w.livePets(a); assert.equal(h.type, 'horse'); assert.equal(h.pet!.pack, undefined, 'no pack on a riding horse');
  h.s.x = a.s.x + 6; h.s.y = a.s.y;
  assert.equal(w.pet('Edda', { op: 'ride', nid: h.nid }), SF.SK.rideRefusal({ pet: true, type: 'horse', far: true }), 'out of reach');
  near(w, a, h); const walk0 = a.ctx.walk;
  assert.equal(w.pet('Edda', { op: 'ride', nid: h.nid }), null);
  assert.equal(w.livePets(a).length, 0, 'the horse left the world'); assert.equal(a.pets!.length, 1, 'still a follower'); assert.equal(w.rideRow(a)!.type, 'horse');
  assert.equal(a.ch.mount, 'horse'); assert.ok(a.ctx.walk > walk0 * 1.2, 'the rider’s pace');
  const news = last(out, a, 'combat', 'ride'); assert.equal(news.rd, 'horse'); assert.equal(news.own, 1); assert.match(news.msg, /mount/);
  assert.equal(w.playerPayload(a).rd, 'horse', 'others see the rider'); assert.equal((w.selfPayload(a) as any).rd, 'horse');
  assert.equal(w.pet('Edda', { op: 'ride', nid: h.nid }), SF.SK.rideRefusal({ mounted: true }));
  const saved = w.savedPets(a)!; const rows = cleanRows(SF, DATA.species, saved); assert.equal(rows.length, 1); assert.equal(rows[0].rd, 1, 'saved in the saddle');
  assert.equal(w.pet('Edda', { op: 'dismount' }), null);
  const [h2] = w.livePets(a); assert.ok(h2, 'back in the world'); assert.equal(h2.pet!.order, 'follow'); assert.equal(a.ch.mount, undefined); assert.equal(a.ctx.walk, walk0);
  assert.equal(w.rideRow(a), undefined); assert.equal(w.pet('Edda', { op: 'dismount' }), 'You are not riding.');
});

test('a character saved in the saddle comes back riding; a ghost comes back on foot with the horse waiting', () => {
  const { w } = world();
  const { a } = beside(w, 'Edda', [horse(1, 1)]);
  assert.equal(w.livePets(a).length, 0); assert.equal(a.ch.mount, 'horse'); assert.ok(a.ctx.ride, 'the pace comes back with it');
  assert.equal(cleanRows(SF, DATA.species, [horse(1, 1), horse(2, 1)]).filter(r => r.rd).length, 1, 'one ridden horse at most');
  assert.equal(cleanRows(SF, DATA.species, [Object.assign(horse(3, 1), { type: 'boar' })]).filter(r => r.rd).length, 0, 'only a rideable kind');
});

test('a heavy blow may throw the rider, death always unseats it; the horse waits, told to stay; no riding onto a ship', () => {
  const { w, out } = world(); const { a } = beside(w, 'Edda', [horse(1, 1)]); const W = w as any;
  W.crng = () => 0; const mx = SF.maxHp(a.ch); a.hp = mx;
  W.damagePlayer(a, Math.floor(mx * RD.heavy) - 1, 'a boar'); assert.equal(a.ch.mount, 'horse', 'a light blow never throws');
  assert.match(W.shipBoard(a, 1), /Dismount/);
  a.hp = mx; W.damagePlayer(a, Math.ceil(mx * RD.heavy), 'a troll'); assert.equal(a.ch.mount, undefined, 'thrown');
  const [h] = w.livePets(a); assert.ok(h); assert.equal(h.pet!.order, 'stay'); assert.equal(last(out, a, 'combat', 'ride').why, 'thrown');
  near(w, a, h); assert.equal(w.pet('Edda', { op: 'ride', nid: h.nid }), null); assert.equal(a.ch.mount, 'horse');
  W.die(a, 'a troll'); assert.equal(a.ghost, true); assert.equal(a.ch.mount, undefined); assert.equal(w.livePets(a).length, 1, 'the horse waits by the body');
  const [h3] = w.livePets(a); near(w, a, h3); assert.equal(w.pet('Edda', { op: 'ride', nid: h3.nid }), 'You cannot do that now.', 'a ghost does not ride');
});

/* the live beta, 12-26: "Every time I dismount horse it changes color". The ordinary coat came from the number the horse has while it
   stands in the world, and it has a new one each time it steps back in */
test('a horse keeps its ordinary coat: ridden, dismounted, stabled, claimed, and through a session ended in the saddle', () => {
  const { w } = world(); const { a, k } = beside(w, 'Edda', [horse(1)]); setGold(a.ch.pack, 600); w.wallNow = () => 1_000_000_000;
  const [h] = w.livePets(a), coat = (w.creaturePayload(h) as any).coat; assert.equal(coat, RH.coatOf(1e6 + h.nid), 'a horse from before keeps the coat it is first seen in');
  near(w, a, h); assert.equal(w.pet('Edda', { op: 'ride', nid: h.nid }), null);
  assert.equal((w.playerPayload(a) as any).rc, coat, 'others see it under the rider'); assert.equal((w.selfPayload(a) as any).rc, coat);
  const rows = JSON.parse(JSON.stringify(w.savedPets(a)));
  assert.equal(w.pet('Edda', { op: 'dismount' }), null); const [h2] = w.livePets(a); assert.notEqual(h2.nid, h.nid); assert.equal((w.creaturePayload(h2) as any).coat, coat, 'dismounted');
  near(w, a, h2); assert.equal(w.counter('Edda', { op: 'open', at: k.nid }), null);
  assert.equal(w.counter('Edda', { op: 'stable', at: k.nid, pet: h2.nid }), null); assert.equal(a.stabled![0].coat, coat);
  assert.equal(cleanStabled(SF, DATA.species, [a.stabled![0]])[0].coat, coat);
  const deed = SF.SK.petDeedItem(a.stabled![0], 'horse'); assert.equal(SF.SK.petDeedPet(deed).coat, coat, 'and on a deed');
  assert.equal(w.counter('Edda', { op: 'claim', at: k.nid, row: a.stabled![0].id }), null); assert.equal((w.creaturePayload(w.livePets(a)[0]) as any).coat, coat, 'claimed');
  const { w: w2 } = world(); const { a: b } = beside(w2, 'Edda', cleanRows(SF, DATA.species, rows)); assert.equal((w2.selfPayload(b) as any).rc, coat, 'back in the saddle');
  assert.equal(w2.pet('Edda', { op: 'dismount' }), null); assert.equal((w2.creaturePayload(w2.livePets(b)[0]) as any).coat, coat);
  assert.equal(cleanRows(SF, DATA.species, [Object.assign(horse(2), { coat: -1 })])[0].coat, undefined, 'a number out of range is no coat');
});
