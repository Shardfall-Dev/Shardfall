/* The wild places (shared/wildplaces.js, server/src/world/wildplaces.ts, src/wildplaces.js; docs/design/WILD_PLACES.md): 32 places on open
   ground nobody can build a house on, well away from the new players' land; sixteen named foes exported as ordinary creatures, one each,
   slow to come back and beatable alone, each with one decoration of its own; the caches through a fill, a visit, a wait and a restart in
   a real World; each region's goods on kills. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import fs = require('node:fs');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import WP = require('../../../shared/wildplaces');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask, housingReasonAt } from '../../../server/src/world/housing';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { Ledger } from '../../../server/src/world/ledger';
import { loadEconomy } from '../../../server/src/world/economy';
import { rollLoot } from '../../../server/src/world/items';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const D = SF.RARES.DROPS;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash); const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const noSpawn = Object.assign({}, DATA, { spawners: [] });
const lcg = (s: number) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
const ctx = MV.ctxFor(SF, ch());
const join = (w: World, name: string, x: number, y: number): any => { w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, ctx: Object.assign({}, ctx), ch: ch() } as any); return (w as any).actors.get(name); };
const world = (clock: { ms: number }) => new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
const caches = (w: World) => [...w.remains.values()].filter(r => r.pk === 'cache');

test('the places: open ground no house can ever stand on, far from the starter gates and from each other', () => {
  const mask = loadHousingMask(ROOT, T.hash);
  assert.equal(WP.SITES.length, 32); assert.equal(new Set(WP.SITES.map(s => s.id)).size, 32);
  for (const s of WP.SITES) {
    let open = 0; for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) if (Math.hypot(x, y) <= 12 && housingReasonAt(mask, Math.floor(s.x) + x, Math.floor(s.y) + y) === 'ok') open++;
    assert.equal(open, 0, `${s.id}: a house could stand within 12 m`);
    for (const [dx, dy] of [[0, 0], [.4, .4], [-.4, .4], [.4, -.4], [-.4, -.4]]) assert.ok(COL.canStand(T.world, s.x + dx, s.y + dy), s.id + ' middle is open ground');
    assert.ok(Math.hypot(s.x - 414, s.y - 1050) > 500, s.id + ' far from Abeerdoom');
    for (const o of WP.SITES) if (o !== s) assert.ok(Math.hypot(o.x - s.x, o.y - s.y) > 60, `${s.id} and ${o.id} apart`);
    assert.ok(s.n && s.say.length < 200 && s.props.length >= 4 && s.c[0] && s.c[0].length <= 40, s.id);
    assert.ok(WP.GOODS[D.place(s.x, s.y).region], s.id + ' in a region with goods'); assert.equal(WP.at(s.x, s.y), s);
  }
});

test('every region has its own goods, all real things; no two regions are known for the same', () => {
  assert.deepEqual(Object.keys(WP.GOODS).sort(), [...D.SHRINES].map((s: any) => String(s[0])).sort());
  const top = Object.values(WP.GOODS).map(g => g.slice().sort((a, b) => b[3] - a[3])[0][0]); assert.equal(new Set(top).size, top.length);
  for (const r in WP.GOODS) for (const [id, a, b, w] of WP.GOODS[r]) { assert.ok(SF.ITEMS[id] && !SF.ITEMS[id].rare, id); assert.ok(a >= 1 && b >= a && w > 0, id); }
  const rng = lcg(5); for (let i = 0; i < 300; i++) for (const r in WP.GOODS) { const g = WP.goods(r, 3, rng); assert.equal(new Set(g.map(x => x[0])).size, 3, 'three different lots'); for (const [id, q] of g) { const row = WP.GOODS[r].find(x => x[0] === id)!; assert.ok(q >= row[1] && q <= row[2]); } }
});

test('the named foes: one each on an ordinary spawner, no boss, tougher than their kind but beatable alone, half an hour or more to come back', () => {
  const sp = WP.spawners(); assert.equal(sp.length, 16); assert.deepEqual(sp.map(s => s.type).sort(), Object.keys(WP.FOES).sort());
  for (const s of sp) {
    const f = WP.FOES[s.type], d = DATA.species[s.type] as any, base = DATA.species[f.base] as any, posts = DATA.spawners.filter(o => o.type === s.type);
    assert.equal(posts.length, 1, s.type); assert.deepEqual([posts[0].x, posts[0].y, posts[0].max], [s.x, s.y, 1]);
    assert.ok(!d.boss && d.f === base.f && d.hours === 'always' && d.temper === 'hostile', s.type);
    assert.ok(d.resp >= 1800, s.type + ' comes back slowly');   // server respawn.ts never hastens 600 s and more
    assert.ok(d.hp > base.hp && d.hp <= base.hp * 2 && d.hp < 480, `${s.type}: ${d.hp} hp of ${base.hp}`); assert.ok(d.atk <= base.atk + 12 && d.dmg[1] <= base.dmg[1] * 1.3, s.type + ' hits like its kind');
    for (const id of Object.keys(d.loot).concat(d.rare.map((r: any) => r[0]))) { assert.ok(SF.ITEMS[id], id); assert.ok(!SF.npcPlayerOnly(id), id + ' is players\' work'); }
    const own = D.NAMED[s.type]; assert.equal(own.length, 1, s.type + ' has one decoration'); assert.equal(D.grade(own[0]), 2);
    const odds = D.odds('kill', { who: 'player', type: s.type, d, x: s.x, y: s.y }); assert.ok(Math.abs(odds[own[0]] - .04) < 1e-9);
    assert.ok(!D.odds('kill', { who: 'player', type: f.base, d: base, x: s.x, y: s.y })[own[0]], 'nobody else drops it');
    assert.ok(!D.odds('kill', { who: 'greenhand', type: s.type, d, x: s.x, y: s.y })[own[0]], 'a Greenhand gets plain rares only');
  }
});

test('a cache fills when its wait is over and nobody is near, is opened, fades, and waits again; one a place', () => {
  const clock = { ms: NOON }, w = world(clock); w.openRealm(REALM, false); w.ledger = new Ledger();
  w.wildPlaces.step(); assert.equal(caches(w).length, 0, 'nothing at once');
  const s = WP.SITES[0], st = w.wildPlaces.state(REALM, s.id)!; assert.ok(st.at - w.now >= WP.CFG.first[0] && st.at - w.now <= WP.CFG.first[1]);
  const a = join(w, 'Finder', s.x + 1, s.y);
  w.wildPlaces.hurry(REALM); w.wildPlaces.step(); assert.equal(caches(w).length, WP.SITES.length - 1, 'every place but the one somebody stands at');
  a.s.x = s.x + WP.CFG.clear + 1; w.wildPlaces.step(); assert.equal(caches(w).length, WP.SITES.length);
  w.wildPlaces.step(); assert.equal(caches(w).length, WP.SITES.length, 'one at a time');
  const c = caches(w).find(r => r.s.x === s.x && r.s.y === s.y)!; assert.equal(c.name, s.c[0]); assert.equal(c.cont.items[0].id, 'gold'); assert.ok(c.cont.items.length >= 1 + WP.CACHE.held.goods);
  for (const it of c.cont.items) assert.equal(R.checkStoredItem({ item_def: it.id, qty: it.qty, container: 'pack', slot: null }), null, it.id + ' is a thing the database takes');
  /* somebody takes the coin only: what is left fades in twenty minutes */
  a.s.x = s.x + .5; c.cont.items.shift();
  w.wildPlaces.step(); assert.ok(Math.abs(c.expires - w.now - WP.CFG.touched) < 1); const e = c.expires; w.wildPlaces.step(); assert.equal(c.expires, e);
  assert.equal(w.item('Finder', { op: 'takeall', from: c.nid }), null); w.wildPlaces.step();
  const st2 = w.wildPlaces.state(REALM, s.id)!; assert.equal(st2.n, null); assert.ok(st2.at - w.now >= WP.CFG.again[0] && st2.at - w.now <= WP.CFG.again[1], 'hours until the next');
});

test('a cache still lying through a restart is found again by its place, keeping its day', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON };
  const server = async () => { const w = world(clock), living = new Living(w, store, { now: () => clock.ms, log: () => {} }); await living.boot([REALM]); return { w, living }; };
  const A = await server(); A.w.wildPlaces.hurry(REALM); A.w.wildPlaces.step(); const ids = caches(A.w).map(r => r.id).sort(); assert.equal(ids.length, WP.SITES.length);
  await A.living.save(); clock.ms += 60_000; const B = await server();
  assert.deepEqual(caches(B.w).map(r => r.id).sort(), ids); for (const r of caches(B.w)) assert.ok(r.expires - B.w.now > WP.CFG.life - 120);
  B.w.wildPlaces.step(); B.w.wildPlaces.hurry(REALM); B.w.wildPlaces.step(); assert.equal(caches(B.w).length, WP.SITES.length, 'no second cache');
});

test('goods on a kill: a player\'s, of a stronger creature, in that region; never from a boss, a guard\'s kill or underground', () => {
  const ogre = DATA.species.ogre as any, always = () => 0;
  assert.ok(WP.spoils('player', 'mynoc', ogre, always)); assert.equal(WP.spoils('', 'mynoc', ogre, always), null); assert.equal(WP.spoils('player', undefined, ogre, always), null);
  assert.equal(WP.spoils('player', 'mynoc', Object.assign({}, ogre, { boss: true }), always), null); assert.equal(WP.spoils('player', 'mynoc', DATA.species.hare, always), null);
  const rng = lcg(9), n = 40000; let hit = 0; for (let i = 0; i < n; i++) if (WP.spoils('player', 'vespar', ogre, rng)) hit++; assert.ok(Math.abs(hit / n - WP.SPOILS.ch) < .005, String(hit / n));
  /* drawn last: the same dice give the same kill with and without it */
  for (let i = 1; i < 40; i++) { const at = { type: 'ogre', who: 'player' as const, x: 1600, y: 700 }, far = Object.assign({}, at, { who: '' as const }); const a = rollLoot(SF, { loot: ogre.loot, diff: 40 }, lcg(i), undefined, far).map(x => x.id + x.qty), b = rollLoot(SF, { loot: ogre.loot, diff: 40 }, lcg(i), undefined, at).map(x => x.id + x.qty); assert.equal(b[0], a[0]); }
});

test('the names and words are this game\'s own and short enough to read', () => {
  const src = fs.readFileSync(path.join(ROOT, 'shared', 'wildplaces.js'), 'utf8'); for (const w of ['Britannia', 'Trinsic', 'Minoc', 'Vesper', 'Moonglow', 'Skara Brae', 'Lord British']) assert.ok(!src.includes(w), w);
  assert.equal(new Set(Object.values(WP.FOES).map(f => f.mon.n)).size, 16); for (const f of Object.values(WP.FOES)) assert.ok(f.mon.n.length <= 26, f.mon.n);
});
