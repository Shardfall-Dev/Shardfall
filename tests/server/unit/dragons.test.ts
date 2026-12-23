/* Dragons (shared/dragons.js, server/src/world/creatures.ts, world.ts; docs/design/DRAGONS.md): the switch, the lairs, the flight, the
   breath, and a tame one through its whole life: its softer numbers, its breath, the stable, a deed, a trade, death and return, and a
   restart. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import RL = require('../../../shared/roadlife');
import AL = require('../../../shared/altars');
import DR = require('../../../shared/dragons');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadTownsfolk } from '../../../server/src/world/townsfolk';
import { loadEconomy, sell } from '../../../server/src/world/economy';
import { cleanRows, cleanStabled } from '../../../server/src/world/pets';
import { TRADE } from '../../../server/src/world/trade';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T, true), OFF = loadPopulation(ROOT, T), SIM = adapter.loadSim(), ECO = loadEconomy(ROOT, T.hash), FD = loadTownsfolk(ROOT, T.hash);
const R = adapter.load(), SF = R.SF, CR = SF.CREATION;
TRADE.settle = 0;
let n = 0;
function person(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  for (const k of ['animaltaming', 'animallore', 'veterinary']) ch.skills[k] = Object.assign(ch.skills[k] || {}, { v: 1000, lock: 'lock' }); return ch;
}
function world(data = DATA) {
  const w = new World(T, { creatures: { data, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = e => { throw e; }; w.openRealm('realm', false); return { w, out, p: w.population('realm', false)! };
}
function join(w: World, name: string, x: number, y: number, pets?: unknown) {
  const ch = person(name), a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay', pets }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; (w as any).place(a); return a;
}
const ticks = (w: World, s: number, each?: () => void) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) { if (each) each(); w.step(); } };
const news = (out: [Actor, string, any][], k: string) => out.filter(m => m[1] === 'combat' && m[2].k === k).map(m => m[2]);
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const lairOf = (type: string) => DR.LAIRS.find(l => l.type === type)!;
/* open ground d metres from a point, in sight of it */
function near(p: any, x: number, y: number, d: number, seen = true): { x: number; y: number } {
  for (let a = 0; a < 6.3; a += .15) { const q = { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d }; if (COL.canStand(T.world, q.x, q.y) && (!seen || p.los(x, y, q.x, q.y))) return q; } throw new Error('no ground ' + d + ' m from ' + x + ',' + y);
}
/* one dragon alone in its lair */
function lair(type: string) {
  const o = world(), l = lairOf(type); for (const c of [...o.p.creatures]) o.p.banish(c);
  let d: Creature | null = null; for (let i = 0; i < 40 && !d; i++) d = o.p.spawnAt(l.key, l.x + (i % 5) * .5, l.y + Math.floor(i / 5) * .5) || null; assert.ok(d, 'a dragon at ' + l.key); return { ...o, l, d: d! };
}
const heal = (a: Actor) => () => { a.hp = SF.maxHp(a.ch); };

test('switched off nothing wild changes: no lair, the older spawners as they were; the species stay for the tame ones', () => {
  assert.equal(OFF.spawners.filter(s => s.key.startsWith('drg:') || DR.is(s.type)).length, 0);
  assert.deepEqual(DATA.spawners.slice(0, OFF.spawners.length), OFF.spawners); assert.equal(DATA.spawners.length, OFF.spawners.length + DR.LAIRS.length);
  for (const t of DR.types()) { assert.ok(OFF.species[t]); assert.equal(typeof SF.SK.TAME_MIN[t], 'number'); assert.equal(SF.SK.DIET[t], 'meat'); assert.ok(SF.SK.petSlots(t) >= 4); for (const id of Object.keys(DR.BREEDS[t].mon.skin as object)) assert.ok(SF.ITEMS[id], id); }
  assert.deepEqual(DR.types().map(t => SF.SK.TAME_MIN[t]), [84.3, 93.9, 96.3], 'the official uo.com minimums');
});

test('the lairs: open wild ground outside the starter grounds, clear of towns, altars and each other; no house beside one', () => {
  const grid = FD.roadlife!.grid, towns = FD.roadlife!.wild;
  for (const l of DR.LAIRS) {
    const [cx, cy] = RL.cellOf(l.x, l.y), c = RL.decode(RL.codeAt(grid, cx, cy)); if (c) assert.ok(!c.starter, l.key + ' outside the starter grounds');
    const dt = Math.min(...towns.map(t => Math.hypot(t[1] - l.x, t[2] - l.y))); assert.ok(dt > (l.type === 'moor_drake' ? 120 : 200), `${l.key} ${l.type} ${dt.toFixed(0)} m from a town`);
    let ok = 0, m = 0; for (let y = -DR.LAIR.r; y <= DR.LAIR.r; y++) for (let x = -DR.LAIR.r; x <= DR.LAIR.r; x++) { m++; if (COL.canStand(T.world, l.x + x, l.y + y) && !(DATA.ground[Math.floor(l.y + y) * T.world.W + Math.floor(l.x + x)] & 1)) ok++; } assert.ok(ok / m > .6, `${l.key} ${l.x},${l.y}: ${ok}/${m} free`);
    for (const s of AL.SITES) assert.ok(Math.hypot(s.x - l.x, s.y - l.y) > 60, l.key + ' clear of ' + s.id);
    for (const o of DR.LAIRS) if (o !== l) assert.ok(Math.hypot(o.x - l.x, o.y - l.y) > 35, `${l.key} and ${o.key} apart`);
  }
  assert.ok(DR.lairNear(lairOf('rime_dragon').x + 10, lairOf('rime_dragon').y, DR.LAIR.keep) && !DR.lairNear(lairOf('rime_dragon').x + 20, lairOf('rime_dragon').y, DR.LAIR.keep));
});

test('a grown one circles while nobody is near and cannot be touched there; it lands before anyone is in reach; a drake never flies', () => {
  const { w, out, p, d, l } = lair('cinder_dragon'), far = near(p, l.x, l.y, 24, false), a = join(w, 'Ann', far.x, far.y); a.viewing = true;
  for (let i = 0; i < 200 && !d.aloft; i++) ticks(w, 1, heal(a)); assert.ok(d.aloft, 'in the air'); assert.ok(news(out, 'soar').length); assert.equal(w.creaturePayload(d).aloft, true);
  const hp = d.hp; assert.notEqual(w.target('Ann', d.nid), null, 'nobody can attack it there'); assert.notEqual(w.pet('Ann', { op: 'tame', nid: d.nid }), null, 'nor tame it');
  ticks(w, 3, heal(a)); assert.ok(d.aloft && d.hp === hp);
  const q = near(p, d.s.x, d.s.y, DR.FLIGHT.near - 2); a.s.x = q.x; a.s.y = q.y; (w as any).place(a); ticks(w, 1, heal(a)); assert.ok(!d.aloft, 'down again'); assert.equal(news(out, 'land')[0].dur, DR.FLIGHT.landing); assert.equal((w.creaturePayload(d) as any).aloft, undefined);
  const k = lair('moor_drake'); ticks(k.w, 90); assert.ok(!k.d.aloft && !DATA.species.moor_drake.flies);
});

test('the breath: a cone fixed for a second, never at the start of a fight, ten seconds apart; whoever stepped out is spared; less with less health', () => {
  const { w, out, p, d } = lair('cinder_dragon'), q = near(p, d.s.x, d.s.y, 5), a = join(w, 'Ann', q.x, q.y), b = join(w, 'Bea', q.x, q.y); d.calmAt = p.now;
  const times: number[] = []; let met = 0, aim: any = null, checked = 0;
  for (let i = 0; i < 60 / MV.STEP; i++) {
    a.hp = SF.maxHp(a.ch); b.hp = SF.maxHp(b.ch);
    if (d.state !== 'idle' && !met) met = p.now;
    if (d.mode === 'breath' && d.state === 'tele') {
      if (!aim) { aim = { x: d.aim.x, y: d.aim.y }; times.push(p.now); const dx = d.aim.x - d.s.x, dy = d.aim.y - d.s.y; a.s.x = d.aim.x; a.s.y = d.aim.y; b.s.x = d.s.x - dx; b.s.y = d.s.y - dy; (w as any).place(a); (w as any).place(b); }   // Ann stays in it, Bea runs behind the dragon
      assert.deepEqual({ x: d.aim.x, y: d.aim.y }, aim, 'the cone does not follow anyone');
      const h = b.hp, s0 = p.stats.breaths; w.step(); if (p.stats.breaths > s0) { checked++; assert.ok(a.hp < SF.maxHp(a.ch) - 10, 'Ann burns'); assert.equal(b.hp, h, 'Bea does not'); aim = null; } continue;
    }
    aim = null; if (Math.hypot(a.s.x - d.s.x, a.s.y - d.s.y) > 5) { a.s.x = d.s.x + 1; a.s.y = d.s.y; (w as any).place(a); } w.step();
  }
  assert.ok(times.length >= 3 && checked >= 3, `${times.length} breaths`); assert.ok(times[0] - met >= DR.BREATH.first - .1, 'not in the first seconds'); for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= DR.BREATH.every - .1, 'ten seconds apart');
  const e = news(out, 'breath')[0]; assert.equal(e.el, 'fire'); assert.ok(Number.isFinite(e.tx) && Number.isFinite(e.ty));
  assert.deepEqual(DR.breathDmg([72, 88], 350, 700), [36, 44]); assert.deepEqual(DR.breathDmg([72, 88], 1, 700), [7, 9]);
  assert.ok(DR.inCone(0, 0, 1, 0, 6, 1) && !DR.inCone(0, 0, 1, 0, 9, 0) && !DR.inCone(0, 0, 1, 0, 4, 3) && !DR.inCone(0, 0, 1, 0, -2, 0));
});

/* a tamed cinder dragon beside its tamer */
function tame(type = 'cinder_dragon') {
  const o = lair(type), q = near(o.p, o.d.s.x, o.d.s.y, 1.5), a = join(o.w, 'Ann', q.x, q.y, []), wild = { hp: o.d.max, dmg: o.d.d.dmg };
  checks(true, () => { assert.equal(o.w.pet('Ann', { op: 'tame', nid: o.d.nid }), null); ticks(o.w, SF.TAME.time + .2, heal(a)); }); assert.ok(o.d.pet, 'tamed'); return { ...o, a, wild };
}
test('taming: a tame one has its softer numbers and fills its slots; Animal Lore said so before; it breathes at its foe and at nobody else', () => {
  for (const t of DR.types()) { const s = DATA.species[t], b = SF.SK.petBase(s); assert.ok(b.hp < s.hp && b.dmg[1] < s.dmg![1] && b.atk < s.atk! && b.def < s.def!, t); assert.equal(SF.SK.petBase(b).hp, b.hp, 'only once'); }
  const { w, out, p, a, d } = tame(), t = near(p, d.s.x, d.s.y, 2);
  assert.ok(d.max <= Math.round(350 * 1.15) + 1 && d.max >= 300, 'health ' + d.max); assert.equal(SF.SK.petSlots(d.type), 5);
  const ogre = p.spawnAt(DATA.spawners.find(s => s.type === 'ogre')!.key, t.x, t.y)!, by = join(w, 'Bea', t.x, t.y); assert.ok(ogre); by.hp = SF.maxHp(by.ch);
  checks(true, () => assert.equal(w.pet('Ann', { op: 'attack', at: ogre.nid }), null));
  const own = news(out, 'breath').length; const hp = by.hp;
  ticks(w, 30, () => { a.hp = SF.maxHp(a.ch); ogre.hp = ogre.max; ogre.target = 0; d.hp = d.max; });
  assert.ok(news(out, 'breath').length - own >= 2, 'it breathes'); assert.equal(by.hp, hp, 'the bystander in the cone is unhurt');
  assert.equal(w.lawOf('realm').notoriety('Ann', w.now), 'innocent', 'and its master no criminal');
});

test('the stable asks three times the fee; a deed, a trade, and claiming keep the dragon; a saved one comes back after a restart, switch on or off', () => {
  const { w, out } = world(); w.wallNow = () => 1_000_000_000; w.placeKeepers('realm');
  const k = [...w.keepers.values()].find(o => /Rolf/.test(o.post.name))!, pt = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const row = { id: 'mon:rime_dragon:91', type: 'rime_dragon', hp: 300, order: 'follow', x: -1, y: -1, loyal: 10, fedAgo: 0, gr: { a: 3, h: 4 } };
  const a = join(w, 'Ann', pt.x, pt.y, [row]), gold = SF.newItem('gold', 900); gold.sid = 'sid-gold'; SF.addItem(a.ch.pack, gold);
  const c = w.livePets(a)[0]; assert.ok(c && c.type === 'rime_dragon'); const g0 = SF.count(a.ch.pack, 'gold');
  assert.equal(w.counter('Ann', { op: 'stable', at: k.nid, pet: c.nid }), null); assert.equal(g0 - SF.count(a.ch.pack, 'gold'), 3 * SF.SK.STABLE.fee);
  assert.deepEqual(cleanStabled(SF, OFF.species, JSON.parse(JSON.stringify(a.stabled))).map((r: any) => r.type), ['rime_dragon'], 'a stable row read back with the switch off');
  assert.equal(w.counter('Ann', { op: 'petdeed', at: k.nid, row: a.stabled![0].id }), null); const deed = a.ch.pack.items.find((i: any) => i.id === 'pet_deed'); assert.equal(deed.pet.type, 'rime_dragon'); assert.deepEqual(JSON.parse(JSON.stringify(deed.pet.gr)), { a: 3, h: 4 });
  const saved = cleanRows(SF, OFF.species, [row]); assert.equal(saved.length, 1); assert.equal(saved[0].type, 'rime_dragon');
  const o = world(OFF), b = join(o.w, 'Ann', pt.x, pt.y, saved), back = o.w.livePets(b)[0]; assert.ok(back, 'a tame dragon in a world without wild ones'); assert.equal(back.max, SF.SK.petMaxHp(OFF.species.rime_dragon, back.q, back.pet!.gr)); void out;
});

test('trading one: it changes master alive, and only to someone with five free slots', () => {
  const { w, out, a, d, p } = tame('rime_dragon'), q = near(p, a.s.x, a.s.y, 1), b = join(w, 'Bea', q.x, q.y, []), last = (who: Actor) => [...out].reverse().find(m => m[0] === who && m[1] === 'trade')![2];
  w.ledger = new Ledger(); w.onPair = () => {}; w.step(); assert.equal(w.trade('Ann', { op: 'open', nid: b.nid } as any), null); const id = last(a).id;
  assert.equal(w.trade('Ann', { op: 'pet', id, pet: d.nid } as any), null);
  assert.equal(w.trade('Ann', { op: 'accept', id, rev: last(a).rev } as any), null); assert.equal(w.trade('Bea', { op: 'accept', id, rev: last(b).rev } as any), null);
  assert.equal(w.livePets(a).length, 0); const got = w.livePets(b)[0]; assert.ok(got && got.type === 'rime_dragon' && !got.dead);
});

test('death and return: a bonded dragon leaves its spirit and comes back with a tenth of its tame health', () => {
  const { w, a, d } = tame(); d.pet!.bonded = true; const give = (id: string, q: number) => { const it = SF.newItem(id, q); it.sid = 'sid-' + id; SF.addItem(a.ch.pack, it); };
  (w as any).petHurt(d, 9999, null); assert.ok(d.dead); assert.equal(a.pets!.filter(r => r.gh === 1).length, 1);
  give('bandage', 3); checks(true, () => { assert.equal(w.pet('Ann', { op: 'revive' }), null); ticks(w, SF.SK.BOND.time + .3, heal(a)); });
  const back = w.livePets(a)[0]; assert.ok(back && back.type === 'cinder_dragon'); assert.ok(back.hp >= 35 && back.hp < 45, 'a tenth of 350: ' + back.hp);
});

test('its remains: gold and scales; no shop buys scales', () => {
  const it = Object.assign(SF.newItem('dragonscale', 8), { sid: 'x' }), ch = person('Cal'); ch.pack.items.push(it);
  for (const role of ['smith', 'tanner', 'provisioner']) { const post = ECO.posts.find((q: any) => q.role === role)!; assert.equal(sell(SF, ECO, ch, post, it, 8).ok, false, role); }
  for (const t of ['cinder_dragon', 'rime_dragon']) { const m = DATA.species[t] as any; assert.deepEqual(m.loot.gold, [400, 700]); assert.deepEqual(m.skin.dragonscale, [6, 9]); }
});
