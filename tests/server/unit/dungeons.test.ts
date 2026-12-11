/* MP-05-09 dungeons online: the six dungeons' creatures and bosses are in the server's population (the LEVELS pockets are reached
   by the stairs since MP-05-01), and the bosses fight as offline (game.js aiMon / monStrike / damageMon / killMon): the area
   slam strikes everyone in its radius, the bolt flies to where it was aimed and can be dodged, a boss ward takes at most half
   of a blow and re-forms after it breaks, and rare drops come with a hidden magic property. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, BOLT_DODGE, type Creature } from '../../../server/src/world/creatures';
import { playerSwing, BOSS_WARD_SHARE } from '../../../server/src/world/combat';
import { rollLoot } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
/* the boss of each dungeon: the Sunken Bell, Hollowdeep, Liar's Keep, Gilt Maw, Sorrowstone, Wyrmhold */
const BOSSES = ['bellkeeper', 'hollow_mother', 'false_king', 'gilded_wyrm', 'sorrow_lich', 'archdaemon'];
function fighter(skills: [string, number][] = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills, town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
const lcg = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world(hour = 12) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(hour)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = fighter()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const events = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const BLOW = new Set(['hit', 'miss', 'parry']);

test('the exported population holds the dungeons: every boss once, with its respawn delay and its fighting data', () => {
  assert.ok(DATA.spawners.length > 1500, 'spawners: ' + DATA.spawners.length);
  for (const b of BOSSES) {
    const sp = DATA.spawners.filter(s => s.type === b); assert.equal(sp.length, 1, b + ': one spawner');
    assert.equal(sp[0].boss, true, b + ' spawner is a boss'); assert.ok((sp[0].delay || 0) >= 300, b + ' respawns slowly: ' + sp[0].delay);
    const d = DATA.species[b]; assert.equal(d.boss, true, b + ' is a boss'); assert.ok(d.hp >= 400 && (d.loot || d.purse), b + ' health and loot');
  }
  const bk = DATA.species.bellkeeper; assert.ok(bk.aoe! > 0 && bk.ward! > 0 && bk.wardEvery! > 0 && bk.ranged2 && bk.ranged2.range > bk.reach!, 'the Bellkeeper slams, wards and throws bolts');
  assert.ok(bk.rare && bk.rare.length > 0, 'rare drops');
  for (const t of ['tithe_acolyte', 'tithe_priest', 'grave_knight', 'pale_wraith', 'giant_serpent', 'mummy', 'ratman', 'sentinel']) assert.ok(DATA.spawners.some(s => s.type === t), t + ' lives in a dungeon');
});

test('the realm fills the dungeons: every boss stands in its lair, and a boss there goes for a character who comes in', () => {
  const { w, out } = world(); const far = join(w, 'Far', 330, 300); const p = pop(w);
  const bosses = new Map<string, Creature>(); for (const c of p.creatures) if (BOSSES.includes(c.type)) { assert.ok(!bosses.has(c.type), 'one ' + c.type); bosses.set(c.type, c); }
  for (const b of BOSSES) { const c = bosses.get(b); assert.ok(c, b + ' spawned'); assert.ok(p.stand(c!.s.x, c!.s.y), b + ' stands'); assert.equal(c!.hp, c!.max); }
  const hm = bosses.get('hollow_mother')!;
  let spot: [number, number] | null = null;
  for (const r of [4, 5, 6, 3]) for (let k = 0; k < 16 && !spot; k++) { const x = hm.s.x + Math.cos(k / 16 * 6.283) * r, y = hm.s.y + Math.sin(k / 16 * 6.283) * r; if (p.stand(x, y) && p.los(hm.s.x, hm.s.y, x, y)) spot = [x, y]; }
  assert.ok(spot, 'open floor beside the Hollow Mother');
  const a = join(w, 'Delver', spot![0], spot![1]);
  let tele = false; for (let i = 0; i < 400 && !tele; i++) { w.step(); tele = events(out, a).some(e => e.a === hm.nid && e.k === 'tele'); }
  assert.ok(tele, 'the Hollow Mother winds up at the delver: ' + hm.state + ' / ' + hm.why);
  assert.equal(events(out, far).filter(e => e.a === hm.nid).length, 0, 'nobody far away hears of it');
});

test('a boss’s slam strikes every living character within its radius, once each, after its wind-up', () => {
  const { w, out } = world(); const o = openPatch(10);
  const a = join(w, 'Near', o.x, o.y), b = join(w, 'Beside', o.x + .6, o.y + 1.4); const p = pop(w); p.clear();
  const boss = p.spawnAt(keyOf('bellkeeper'), o.x + 2, o.y)!; assert.ok(boss); const d = DATA.species.bellkeeper;
  let tele: any = null, teleAt = -1, blastAt = -1;
  for (let i = 0; i < 400 && blastAt < 0; i++) {
    w.step();
    for (const e of events(out, a)) { if (e.a === boss.nid && e.k === 'tele' && !tele) { tele = e; teleAt = w.now; } if (e.a === boss.nid && e.k === 'blast') blastAt = w.now; }
    if (blastAt < 0) out.length = 0;
  }
  assert.ok(tele && tele.mode === 'aoe' && tele.r === d.aoe, 'the wind-up says it is a slam: ' + JSON.stringify(tele));
  assert.ok(blastAt >= teleAt + d.tele! - 1e-9, 'the slam lands after its wind-up');
  const blows = (who: Actor) => events(out, who).filter(e => e.a === boss.nid && BLOW.has(e.k) && e.t === who.nid).length;
  assert.equal(blows(a), 1, 'the first character is struck once'); assert.equal(blows(b), 1, 'the one beside is struck too');
  assert.ok(p.stats.blasts >= 1);
});

test('a boss’s bolt flies to where it was aimed: it strikes a character who stays, and one who steps aside dodges it', () => {
  const { w, out } = world(); const o = openPatch(12);
  const a = join(w, 'Target', o.x, o.y); const p = pop(w); p.clear();
  const d = DATA.species.bellkeeper, r2 = d.ranged2!;
  const boss = p.spawnAt(keyOf('bellkeeper'), o.x + 6, o.y)!; assert.ok(boss);
  const run = (until: (e: any) => boolean) => { for (let i = 0; i < 300; i++) { w.step(); const hit = events(out, a).find(e => e.a === boss.nid && until(e)); if (hit) return hit; } return null; };
  const tele = run(e => e.k === 'tele'); assert.ok(tele && tele.mode === 'r2' && Math.abs(tele.dur - r2.tele) < 1e-9, 'a bolt wind-up out of reach: ' + JSON.stringify(tele));
  const bolt = run(e => e.k === 'bolt'); assert.ok(bolt && Math.hypot(bolt.x - a.s.x, bolt.y - a.s.y) < .2 && bolt.flight > 0, 'aimed at the target: ' + JSON.stringify(bolt));
  out.length = 0; const blow = run(e => BLOW.has(e.k) || e.k === 'dodged'); assert.ok(blow && BLOW.has(blow.k) && blow.t === a.nid, 'a target who stays is struck: ' + JSON.stringify(blow));
  if (blow.k === 'hit') assert.ok(blow.dmg <= r2.dmg[1], 'the bolt’s own damage range');
  // the next bolt (BOLT_EVERY later): the target steps aside while it flies
  boss.s.x = o.x + 6; boss.s.y = o.y; boss.state = 'stalk'; boss.target = a.nid; boss.r2At = 0; out.length = 0;
  assert.ok(run(e => e.k === 'bolt'), 'a second bolt');
  a.s.y += BOLT_DODGE + 1; (w as any).place(a); out.length = 0;
  const miss = run(e => BLOW.has(e.k) || e.k === 'dodged'); assert.ok(miss && miss.k === 'dodged', 'stepped aside: ' + JSON.stringify(miss));
});

test('a boss ward takes at most half of each blow (an ordinary ward can swallow it whole), and re-forms after it breaks', () => {
  const ch = fighter();
  const boss = DATA.species.bellkeeper, plain = Object.assign({}, boss, { boss: undefined });
  const rng = lcg(7); let bossDmg = 0, plainDmg = 0, hits = 0;
  for (let i = 0; i < 400; i++) {
    const r = playerSwing(SF, ch, boss, 1e6, rng, i * 3, 'b'); if (r.hit) { hits++; bossDmg += r.dmg; }
    const q = playerSwing(SF, ch, plain, 1e6, rng, i * 3, 'p'); plainDmg += q.dmg;
  }
  assert.ok(hits > 50 && bossDmg > 0, 'blows get through a boss ward: ' + bossDmg); assert.equal(plainDmg, 0, 'an ordinary ward of that size swallows every blow');
  assert.equal(BOSS_WARD_SHARE, .5);
  const { w, out } = world(); const o = openPatch(10); const a = join(w, 'Warden', o.x, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('bellkeeper'), o.x + 7, o.y)!; c.ward = 0; c.wardAt = p.now + 4; c.r2At = 1e9;
  for (let i = 0; i < 40; i++) w.step();
  assert.equal(c.ward, 0, 'not before its time');
  for (let i = 0; i < 80 && !c.ward; i++) w.step();
  assert.equal(c.ward, boss.ward, 'the ward re-forms'); assert.ok(events(out, a).some(e => e.k === 'ward' && e.a === c.nid && e.ward === boss.ward), 'and everyone near is told');
});

test('rare drops: a boss’s come with a hidden magic property, by the game’s chances', () => {
  const d = DATA.species.bellkeeper; const rng = lcg(11); let rare = 0, magic = 0;
  const rareIds = new Set(d.rare!.map(r => r[0]));
  for (let i = 0; i < 60; i++) for (const it of rollLoot(SF, d, rng)) if (rareIds.has(it.id)) { rare++; if (it.magic) { magic++; assert.equal(it.unid, true, 'unidentified'); } assert.ok(it.cond === undefined || it.cond <= (it.maxc ?? 100), 'condition within its maximum (UOR-7: a durability level raises both)'); }
  assert.ok(rare >= 20, 'rare drops: ' + rare); assert.ok(magic >= rare * .5, `a boss’s rare drops carry magic: ${magic}/${rare}`);
  const plain = rollLoot(SF, { loot: { gold: [1, 2] } }, rng); assert.ok(plain.every(it => !it.magic), 'no rare table, no magic');
});
