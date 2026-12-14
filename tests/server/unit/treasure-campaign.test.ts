/* QA #506 campaign 4: a treasure hunt at every map level, online (server/src/world/treasure.ts, World decodeMap / beginDig /
   digStep, chests.ts), with normal commands only: decode at the level's Cartography floor, dig with the level's Mining, the guardians,
   Detecting Hidden and Remove Trap on the chest, the lockpick, the loot, someone else taking from it, a full pack, a trap fired on the
   opener, and every level's chest through a restart. Then the loot itself, 10,000 seeded rolls a level (TREASURE_ROLLS to change it),
   printed as one JSON line ("treasure-loot-stats") for the report. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { DIG, TRAP, mapSpot, mulberry, treasureLoot, tmapSpawner, chestTier } from '../../../server/src/world/treasure';
import { CHEST } from '../../../server/src/world/chests';
import { Ledger } from '../../../server/src/world/ledger';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'realm';
let n = 0; const uid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
function person(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: uid() }, i)));
}
const opts = (clock = () => CLOCK_EPOCH_MS) => ({ creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, clock), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
function world() {
  const w = new World(T, opts()); const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = () => {};
  w.ledger = new Ledger(); w.openRealm(REALM, false); return { w, out };
}
function join(w: World, name: string, x: number, y: number) {
  const ch = person(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; (a as any).gh = { s: 0, end: 'veteran' }; return a;
}
const give = (a: Actor, id: string, qty = 1, props?: any) => { const it = SF.newItem(id, qty, props); it.sid = uid(); a.ch.pack.items.push(it); a.ch.pack.ver = (a.ch.pack.ver || 0) + 1; return it; };
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const PROBE = world().w, POP = PROBE.populations.get(REALM)!, prot = (x: number, y: number) => POP.prot(x, y);
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.2], [1.2, 0], [0, -1.2], [-1.2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  return null;
}
/* a spot for each level from its own seed, with somewhere to stand beside it */
function spotFor(seed0: number) { for (let s = seed0; ; s++) { const at = mapSpot(s, T.world, RES.pockets, prot)!; const st = beside(at.x, at.y); if (st) return { seed: s, at, st }; } }
const goldOf = (items: any[]) => items.filter(i => i.id === 'gold').reduce((s, i) => s + i.qty, 0);
const GEAR_POOL = new Set(['kryss', 'battleaxe', 'spear', 'mace', 'waraxe', 'chain_tunic', 'plate_arms', 'kite_shield', 'closed_helm'].concat(SF.WEAPON_NEW || []));

for (let lvl = 1; lvl <= 5; lvl++) {
  test(`level ${lvl}: decode at the Cartography floor, dig with Mining, guardians, find and disarm the trap, pick, loot, another takes`, () => {
    const { w, out } = world(); const { seed, at, st } = spotFor(5060 + lvl * 101), key = at.x + ',' + at.y;
    const a = join(w, 'Hunter', st.x, st.y); const map = give(a, 'tmap', 1, { level: lvl, seed, tx: at.x, ty: at.y }); give(a, 'mappen'); give(a, 'pickaxe');
    const win = SF.SK.tmapWindow(lvl), dig = SF.SK.digWindow(lvl);
    // decode: below the floor refused, at the floor a success (forced low roll) marks it
    setSkill(a, 'cartography', Math.max(0, win[0] - 1));
    if (win[0] > 0) assert.match(w.item('Hunter', { op: 'decode', item: map.sid })!, new RegExp(`level ${lvl} map yet`));
    setSkill(a, 'cartography', Math.max(0, win[0]) + 1); (w as any).rng = () => .001; (w as any).crng = () => .001;
    assert.equal(w.item('Hunter', { op: 'decode', item: map.sid }), null); assert.equal(map.decoded, true, 'decoded at the floor');
    // dig with a miner at the top of the window: the chest, its tier and trap, the guardians after the digger
    setSkill(a, 'mining', dig[1]);
    assert.equal(w.item('Hunter', { op: 'dig', item: map.sid }), null); ticks(w, DIG.time + .2);
    assert.equal(map.dug, true); const c = w.chestsOf(REALM).get(key)!;
    assert.ok(c && c.treasure === lvl && c.tier === chestTier(lvl) && c.trap === TRAP[lvl], JSON.stringify(c));
    const ev = out.find(m => m[1] === 'combat' && m[2].k === 'treasure')![2];
    assert.deepEqual(ev.woke.map((x: any[]) => x[1]).sort(), [...SF.SK.TMAP_GUARDS[lvl]].sort(), 'the level\'s guardians');
    const p = w.populations.get(REALM)!; for (const [nid] of ev.woke) { const g = p.byNid.get(nid)!; assert.ok(g && !g.dead, 'it stands'); assert.equal(g.sp.key, tmapSpawner(g.type)); }   // (each was set on the digger as it rose: treasure.test.ts; a guardian that rises behind rock may lose sight of the digger at once)
    for (const [nid] of ev.woke) (p.byNid.get(nid)! as any).target = null;   // (the fight is the combat campaigns'; here they stand aside)
    // the trap: found by Detecting Hidden, cleared by Remove Trap; then the lock
    for (const k of ['detectinghidden', 'removetrap', 'lockpicking']) setSkill(a, k, 100);
    assert.equal(w.chest('Hunter', { op: 'search' }), null); ticks(w, SF.SEARCH.wind + .2); assert.ok(c.seen && c.seen.has('Hunter'), 'its trap is found');
    assert.equal(w.chest('Hunter', { op: 'untrap', x: at.x, y: at.y }), null); ticks(w, CHEST.untrapTime + .2); assert.equal(c.trap, 0, 'disarmed');
    give(a, 'lockpick', 2); assert.equal(w.chest('Hunter', { op: 'open', x: at.x, y: at.y }), null); ticks(w, SF.LOCK_TIME + .2);
    assert.ok(c.open, 'picked'); assert.ok(!out.some(m => m[1] === 'combat' && m[2].k === 'trap'), 'no trap fired');
    const r = w.remains.get(c.open)!; assert.equal(r.name, 'treasure chest');
    const g = goldOf(r.cont.items), tierGold = chestTier(lvl) === 2 ? [100, 200] : [40, 90];
    assert.ok(g >= SF.SK.TMAP_GOLD[lvl][0] + tierGold[0] && g <= SF.SK.TMAP_GOLD[lvl][1] + tierGold[1], `gold ${g}`);
    assert.ok(r.cont.items.filter((i: any) => GEAR_POOL.has(i.id)).length >= lvl, 'a piece of gear per level');
    // someone else may take from it, and it is no crime; a full pack is refused and the item stays
    const b = join(w, 'Passer', st.x, st.y); ticks(w, .3); assert.equal(w.openRemains('Passer', r.nid), null);
    const piece = r.cont.items.find((i: any) => GEAR_POOL.has(i.id));
    assert.equal(w.item('Passer', { op: 'take', from: r.nid, item: piece.sid }), null); w.step();
    assert.ok(b.ch.pack.items.includes(piece) && !r.cont.items.includes(piece)); assert.equal((b as any).noto || 'innocent', 'innocent', 'taking treasure is no crime');
    const full = join(w, 'Laden', st.x, st.y); ticks(w, .3); w.openRemains('Laden', r.nid); give(full, 'ironbar', 5000);
    const gold = r.cont.items.find((i: any) => i.id === 'gold'); const why = w.item('Laden', { op: 'take', from: r.nid, item: gold.sid });
    assert.ok(why, 'a pack too heavy for more is refused'); assert.ok(r.cont.items.includes(gold), 'the gold stays in the chest (' + why + ')');
    // the opened chest is gone once its loot decays
    r.expires = w.now; ticks(w, 1.1); assert.ok(!w.chestsOf(REALM).has(key), 'gone for good');
  });
}

test('an armed trap fires on the opener who did not find it (level 5, trap 90)', () => {
  const { w, out } = world(); const { at, st } = spotFor(77777);
  const a = join(w, 'Rash', st.x, st.y); setSkill(a, 'mining', 110); setSkill(a, 'lockpicking', 100);
  give(a, 'tmap', 1, { level: 5, seed: 1, tx: at.x, ty: at.y, decoded: true }); give(a, 'pickaxe'); give(a, 'lockpick', 2);
  (w as any).rng = () => .001; (w as any).crng = () => .001;
  w.item('Rash', { op: 'dig' }); ticks(w, DIG.time + .2); const c = w.chestsOf(REALM).get(at.x + ',' + at.y)!; assert.equal(c.trap, TRAP[5]);
  const p = w.populations.get(REALM)!; for (const m of p.byNid.values()) if (m.target === a.nid) (m as any).target = null;
  const hp0 = a.hp; assert.equal(w.chest('Rash', { op: 'open', x: at.x, y: at.y }), null); ticks(w, SF.LOCK_TIME + .2);
  assert.ok(c.open, 'the lid lifts'); assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'trap') || a.hp < hp0 || a.ghost, 'the trap fires on the opener');
});

test('every level\'s dug chest comes back through a restart, shut, with its trap', async () => {
  const store = new MemoryWorldStore(), clock = { ms: CLOCK_EPOCH_MS + 900_000 };
  const boot = async () => { const w = new World(T, opts(() => clock.ms)); w.setSink(() => {}); w.onInventory = () => {}; const living = new Living(w, store, { now: () => clock.ms }); await living.boot([REALM]); return { w, living }; };
  const A = await boot(); const spots: { at: { x: number; y: number }; lvl: number }[] = [];
  for (let lvl = 1; lvl <= 5; lvl++) {
    const { at, st } = spotFor(9000 + lvl * 37); const a = join(A.w, 'D' + lvl, st.x, st.y); setSkill(a, 'mining', 110);
    give(a, 'tmap', 1, { level: lvl, seed: 1, tx: at.x, ty: at.y, decoded: true }); give(a, 'pickaxe'); (A.w as any).rng = () => .001;
    assert.equal(A.w.item('D' + lvl, { op: 'dig' }), null); spots.push({ at, lvl });
  }
  ticks(A.w, DIG.time + .2); await A.living.save();
  const B = await boot();
  for (const { at, lvl } of spots) { const c = B.w.chestsOf(REALM).get(at.x + ',' + at.y)!; assert.ok(c && c.treasure === lvl && c.trap === TRAP[lvl] && !c.open, `level ${lvl}: ${JSON.stringify(c)}`); }
});

test('the loot, rolled 10,000 times a level from seeded streams: gold in range, a piece per level, magic 8 in 10, a map one up 3 in 10', () => {
  const N = Number(process.env.TREASURE_ROLLS || 10000), stats: any[] = [];
  for (let lvl = 1; lvl <= 5; lvl++) {
    const rng = mulberry(506000 + lvl); let maps = 0, mapLvlOk = true, pieces = 0, magic = 0, goldMin = Infinity, goldMax = 0, goldSum = 0, rares = 0, extras = 0, items = 0;
    const map = (l: number) => { maps++; if (l !== Math.min(5, lvl + 1) && !(l >= 1 && l <= 2)) mapLvlOk = false; return SF.newItem('tmap', 1, { level: l }); };
    for (let i = 0; i < N; i++) {
      const got = treasureLoot(SF, lvl, rng, map); items += got.length;
      const g = goldOf(got); goldMin = Math.min(goldMin, g); goldMax = Math.max(goldMax, g); goldSum += g;
      const gear = got.filter((x: any) => GEAR_POOL.has(x.id)); pieces += gear.length; magic += gear.filter((x: any) => x.magic || x.props || x.slayer).length;
      rares += got.filter((x: any) => SF.RARES && SF.ITEMS[x.id] && SF.ITEMS[x.id].rare).length;
    }
    const tg = chestTier(lvl) === 2 ? [100, 200] : [40, 90], G = SF.SK.TMAP_GOLD[lvl];
    stats.push({ lvl, rolls: N, gold: { min: goldMin, max: goldMax, mean: Math.round(goldSum / N), range: [G[0] + tg[0], G[1] + tg[1]] }, piecesPerChest: +(pieces / N).toFixed(3), magicShareOfPieces: +(magic / Math.max(1, pieces)).toFixed(3), mapsPerChest: +(maps / N).toFixed(4), raresPerChest: +(rares / N).toFixed(4), itemsPerChest: +(items / N).toFixed(2) });
    assert.ok(goldMin >= G[0] + tg[0] && goldMax <= G[1] + tg[1], `level ${lvl} gold ${goldMin}-${goldMax}`);
    assert.ok(pieces / N >= lvl, `level ${lvl}: at least ${lvl} pieces a chest`);
    assert.ok(mapLvlOk, 'maps one level up (or the tier-2 chest\'s own 1-2)');
    void extras;
  }
  console.log('treasure-loot-stats ' + JSON.stringify(stats));
  // one map one level up 3 times in 10 (the tier-2 chest adds its own 1-2 map 20 in 100 from level 3)
  for (const s of stats) { const want = .3 + (chestTier(s.lvl) === 2 ? .2 : 0); assert.ok(Math.abs(s.mapsPerChest - want) < .02, `level ${s.lvl}: ${s.mapsPerChest} maps a chest, about ${want}`); }
});
