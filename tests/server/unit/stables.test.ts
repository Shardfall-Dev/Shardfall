/* UOR-5a stables online, on the offline game's rules (src/skills.js SK.STABLE, src/stables.js): a pet of yours goes in at a
   stablemaster for the fee (bank first, then backpack), up to the era's slot count from Taming + Lore + Veterinary; any stablemaster
   gives it back for the days past its paid week, fed and following; the stabled rows ride in the pets column with the items' write,
   and every fee is a 'stable' journal row. docs/design/STABLES.md */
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
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const S = SF.SK.STABLE; const DAY = S.DAY;
let n = 0;
function tamer() {
  const v = R.validateCreation({ name: 'Dorna', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId); w.openRealm('realm', false);
  const L = new Ledger(); w.ledger = L; let clock = 1_000 * DAY; w.wallNow = () => clock;
  return { w, out, saved, L, tick: (ms: number) => { clock += ms; }, at: () => clock };
}
const keeper = (w: World, name: RegExp) => [...w.keepers.values()].find(k => name.test(k.post.name))!;
const boar = (i: number) => ({ id: 'mon:boar:9' + i, type: 'boar', hp: 9, order: 'follow', x: -1, y: -1, loyal: 4, fedAgo: 0 });
function beside(w: World, name: string, who: RegExp, pets: unknown[]) {
  w.placeKeepers('realm'); const k = keeper(w, who); assert.ok(k, 'a stablemaster ' + who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + k.post.name);
  const ch = tamer();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = p.x; a.s.y = p.y; a.viewing = true; return { a, k };
}
const setGold = (c: any, g: number) => { c.items = c.items.filter((i: any) => i.id !== 'gold'); if (g) { const it = SF.newItem('gold', g); it.sid = 'sid-gold-' + (++n); SF.addItem(c, it); } };
const last = (out: [Actor, string, any][], a: Actor, type: string) => [...out].reverse().find(m => m[0] === a && m[1] === type)?.[2];
const live = (w: World, a: Actor) => w.livePets(a);

test('protocol: stable names a pet (its nid), claim a stabled row; never a price or a number of days', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p }));
  assert.ok(ok({ op: 'stable', at: 3, pet: 41 }).ok); assert.ok(ok({ op: 'claim', at: 3, row: 'mon:boar:91' }).ok);
  for (const p of [{ op: 'stable', at: 3 }, { op: 'claim', at: 3 }, { op: 'stable', at: 3, pet: '41' }, { op: 'stable', at: 3, pet: 0 }, { op: 'claim', at: 3, row: 'x y' },
    { op: 'buy', at: 3, itemDef: 'bandage', pet: 4 }, { op: 'claim', at: 3, pet: 4, row: 'a' }, { op: 'stable', at: 3, pet: 4, gold: 0 }])
    assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('the era’s stable slots and fees (RunUO GetMaxStabled; 30 gold a real week, then 5 a day up to 150)', () => {
  assert.equal(SF.SK.stableMax(0, 0, 0), 2); assert.equal(SF.SK.stableMax(60, 60, 40), 3); assert.equal(SF.SK.stableMax(80, 70, 50), 4); assert.equal(SF.SK.stableMax(100, 100, 40), 7);
  assert.equal(SF.SK.stableMax(100, 100, 100), 8); assert.equal(SF.SK.stableMax(120, 100, 100), 10); assert.equal(SF.SK.stableMax(99, 99, 99), 5);
  assert.equal(SF.SK.stableDue(0, 7 * DAY), 0); assert.equal(SF.SK.stableDue(0, 8 * DAY), 5); assert.equal(SF.SK.stableDue(0, 400 * DAY), 150);
  assert.equal(ECO.posts.filter(p => p.role === 'stable' && p.kind === 'trainer').length, 5, 'a stablemaster in Abeerdoom, Mynoc, Skara, Vespar and Moonglen');
});

test('a pet goes in for the fee, bank first; the slots and the reach are checked; it comes back at another stable, fed, for its days', () => {
  const { w, out, L, tick } = world();
  const { a, k } = beside(w, 'Dorna', /Rolf/, [boar(1), boar(2), boar(3)]); const ch = a.ch;
  assert.equal(live(w, a).length, 3); setGold(ch.bank, 20); setGold(ch.pack, 100);
  const open = w.counter('Dorna', { op: 'open', at: k.nid }); assert.equal(open, null);
  const v = last(out, a, 'counter'); assert.ok(v.stable, 'the counter view carries the stable'); assert.equal(v.stable.max, 2); assert.equal(v.stable.pets.length, 3);
  const [p1, p2, p3] = live(w, a);
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p1.nid }), null);
  assert.equal(SF.count(ch.bank, 'gold'), 0); assert.equal(SF.count(ch.pack, 'gold'), 90, '20 from the bank, 10 from the pack');
  assert.equal(live(w, a).length, 2); assert.equal(a.pets!.length, 2); assert.equal(a.stabled!.length, 1); assert.equal(a.stabled![0].type, 'boar');
  assert.match(last(out, a, 'counter').say, /stabled/);
  const j = L.takeCharacter('Dorna'); const row = j.find(e => e.op === 'counter.stable')!; assert.ok(row, 'journaled');
  assert.equal(row.category, 'stable'); assert.equal(row.gold, -30); assert.equal((row.detail as any).type, 'boar');
  const saved = w.savedPets(a)!; assert.equal(saved.length, 3, 'two live rows and the stabled one in one column');
  assert.equal(cleanRows(SF, DATA.species, saved).length, 2); assert.equal(cleanStabled(SF, DATA.species, saved).length, 1);
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p2.nid }), null);
  assert.equal(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p3.nid }), SF.SK.stableRefusal({ pet: true, stabled: 2, max: 2, funds: 99 }), 'two slots at these skills');
  // a summon, someone else's pet, a pet far off
  a.ch.skills.veterinary = Object.assign(a.ch.skills.veterinary || { lock: 'up' }, { v: 900 }); p3.s.x += S.reach + 3;
  assert.match(String(w.counter('Dorna', { op: 'stable', at: k.nid, pet: p3.nid })), /closer/);
  assert.match(String(w.counter('Dorna', { op: 'stable', at: k.nid, pet: 999999 })), /cannot stable/);
  // ten real days later, at Dorn's stable across the realm
  tick(10 * DAY); const dorn = keeper(w, /Dorn/); const q = COL.nearestStand(T.world, dorn.s.x, dorn.s.y + 1.2, 6)!; a.s.x = q.x; a.s.y = q.y;
  const id = a.stabled![0].id; const g0 = SF.count(ch.pack, 'gold');
  assert.equal(w.counter('Dorna', { op: 'claim', at: dorn.nid, row: id }), null);
  assert.equal(SF.count(ch.pack, 'gold'), g0 - 15, 'three days past the paid week');
  const back = live(w, a).find(c => c.id === id)!; assert.ok(back, 'back in the world under its id');
  assert.equal(back.pet!.loyal, SF.SK.LOYALTY.max); assert.equal(back.pet!.order, 'follow'); assert.ok(Math.hypot(back.s.x - a.s.x, back.s.y - a.s.y) < 3);
  assert.equal(a.stabled!.length, 1); assert.equal(a.pets!.length, 2);
  const j2 = L.takeCharacter('Dorna').find(e => e.op === 'counter.claim')!; assert.equal(j2.category, 'stable'); assert.equal(j2.gold, -15);
  // full of followers, or short of gold: refused, nothing moves
  a.pets!.push(boar(7) as any, boar(8) as any, boar(9) as any);
  assert.equal(w.counter('Dorna', { op: 'claim', at: dorn.nid, row: a.stabled![0].id }), SF.SK.STABLE_LINES.full); a.pets!.splice(2);
  setGold(ch.pack, 0); setGold(ch.bank, 0); tick(30 * DAY);
  assert.match(String(w.counter('Dorna', { op: 'claim', at: dorn.nid, row: a.stabled![0].id })), /owest/); assert.equal(a.stabled!.length, 1);
  assert.equal(w.counter('Dorna', { op: 'claim', at: dorn.nid, row: 'mon:boar:nothing' }), SF.SK.STABLE_LINES.none);
});

test('a keeper who is not a stablemaster keeps no stable; the rows survive a log out and back in', () => {
  const { w } = world();
  const { a } = beside(w, 'Dorna', /Rolf/, [boar(1)]); const vey = [...w.keepers.values()].find(k => k.post.role !== 'stable' && k.post.kind === 'trainer')!;
  const q = COL.nearestStand(T.world, vey.s.x, vey.s.y + 1.2, 6)!; const x0 = a.s.x, y0 = a.s.y; a.s.x = q.x; a.s.y = q.y;
  assert.equal(w.counter('Dorna', { op: 'stable', at: vey.nid, pet: live(w, a)[0].nid }), 'This keeper keeps no stable.');
  a.s.x = x0; a.s.y = y0; setGold(a.ch.pack, 50);
  assert.equal(w.counter('Dorna', { op: 'stable', at: keeper(w, /Rolf/).nid, pet: live(w, a)[0].nid }), null);
  const rows = JSON.parse(JSON.stringify(w.savedPets(a))); w.remove('Dorna');
  const { a: b } = beside(w, 'Dorna', /Rolf/, rows); assert.equal(live(w, b).length, 0, 'a stabled pet does not walk out with its owner'); assert.equal(b.stabled!.length, 1);
});

test('five pets and the most a stable keeps fit the pets column (characters_pets_array: at most 20 rows)', () => {
  assert.ok(SF.SK.PET_LIMIT + S.cap <= 20); assert.ok(SF.SK.stableMax(120, 120, 120) <= S.cap);
});
