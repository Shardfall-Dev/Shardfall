/* MP-05-09b dungeon devices online, first group: the world's chests (lockpicking, traps, loot, relocking), the Liar's Keep
   mimics and reveal levers, on the offline game's rules (game.js interactExtra / the 'lock' task / liftLid / chestLoot /
   springChestTrap / chestRelock, src/liarskeep.js lkInteract / lkSpring / lkTick) with the server's random stream. */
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
import { loadResources } from '../../../server/src/world/gather';
import { CHEST, chestLoot, trapRoll, springTrap } from '../../../server/src/world/chests';
import { packGround, unpackGround } from '../../../server/src/world/ground';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
let n = 0;
function rogue() {
  const v = R.validateCreation({ name: 'Nim', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tinkering', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.onInventory = a => saved.push(a.characterId);
  const led = new Ledger(); w.ledger = led; w.openRealm('realm', false);
  return { w, out, saved, led };
}
function join(w: World, name: string, x: number, y: number, ch = rogue()) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const give = (a: Actor, id: string, qty = 1) => { a.ch.pack.items.push(SF.newItem(id, qty)); };
const msgs = (out: [Actor, string, any][], a: Actor, type: string) => out.filter(m => m[0] === a && m[1] === type).map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const setSkill = (a: Actor, k: string, v: number) => { a.ch.skills[k] = Object.assign(a.ch.skills[k] || { lock: 'up' }, { v: v * 10 }); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
function beside(x: number, y: number) {
  for (const [dx, dy] of [[0, 1.2], [1.2, 0], [0, -1.2], [-1.2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + .5 + dx, py = y + .5 + dy; if (COL.canStand(T.world, px, py)) return { x: px, y: py }; }
  throw new Error('nowhere to stand beside ' + x + ',' + y);
}
const standable = (c: number[]) => { try { beside(c[0], c[1]); return true; } catch { return false; } };
const PLAIN = RES.chests.find(c => c[2] === 0 && !c[4] && standable(c))!;     // a first-tier chest (never trapped)
const DEEP = RES.chests.find(c => c[3] > 0 && !c[4] && standable(c))!;        // a dungeon chest with a trap floor
const MIMIC = RES.chests.find(c => c[4] && standable(c))!;

test('the chests, mimics, levers and false walls are the game build’s', () => {
  assert.ok(RES.chests.length >= 100); assert.equal(RES.chests.filter(c => c[4]).length, 4, 'Liar\'s Keep has four mimics');
  assert.ok(RES.devices.levers.length >= 2 && RES.devices.walls.length >= 1); assert.equal(RES.devices.CF, 29); assert.equal(RES.devices.CH, 28);
  for (const c of RES.chests) assert.equal(COL.tileAt(T.world, c[0], c[1]), RES.devices.CH, 'a chest stands on its tile');
  for (const [, x, y] of RES.devices.walls) assert.equal(COL.canStand(T.world, x + .5, y + .5), false, 'a false wall is solid until its lever');
  assert.ok(PLAIN && DEEP && MIMIC);
  assert.ok(DATA.species.mimic && DATA.spawners.filter(s => s.type === 'mimic').every(s => s.max === 0), 'each mimic has a spawner that never fills by itself');
});

test('the rules: trap rolls keep a dungeon’s floor, the loot tables are the game’s, a trap is a blast or a needle', () => {
  assert.equal(trapRoll(0, () => 0), 0); assert.equal(trapRoll(1, () => .1), 40); assert.equal(trapRoll(2, () => .1), 70); assert.equal(trapRoll(2, () => .9), 0);
  assert.equal(trapRoll(1, () => .9, 55), 55); assert.equal(trapRoll(2, () => .1, 55), 70);
  const t0 = chestLoot(SF, 0, () => .5).map(i => i.id); assert.ok(t0.includes('gold') && t0.includes('bandage'));
  const t1 = chestLoot(SF, 1, () => .5).map(i => i.id); assert.ok(t1.includes('lockpick') && t1.includes('ironbar'));
  const t2 = chestLoot(SF, 2, () => .2).map(i => i.id); assert.ok(t2.includes('bellshard') && t2.length >= 4);
  assert.deepEqual(springTrap(70, () => .1), { how: 'boom', dmg: 18 }); assert.deepEqual(springTrap(70, () => .9), { how: 'needle', tier: 3 }); assert.deepEqual(springTrap(40, () => .9), { how: 'needle', tier: 2 });
});

test('protocol: chest names a tile (or stops), lever an index; tiles is a server message', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  assert.ok(ok('chest', { op: 'open', x: 3, y: 4 })); assert.ok(ok('chest', { op: 'stop' })); assert.ok(ok('lever', { i: 0 }));
  for (const p of [{ op: 'open' }, { op: 'open', x: -1, y: 2 }, { op: 'stop', x: 1 }, { op: 'loot', x: 1, y: 1 }, { op: 'open', x: 1, y: 1, items: [] }]) assert.equal(ok('chest', p), false, JSON.stringify(p));
  for (const p of [{}, { i: -1 }, { i: 'a' }, { i: 1, zone: 'lk2' }]) assert.equal(ok('lever', p), false, JSON.stringify(p));
  assert.ok(P.SERVER.includes('tiles') && P.SERVER.includes('chest'));
});

test('a locked chest: lockpicks needed; the pick takes its time standing still; the loot lies in the chest for anyone in reach, journaled as loot', () => {
  const { w, out, led } = world(); const at = beside(PLAIN[0], PLAIN[1]); const a = join(w, 'Nim', at.x, at.y);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'lockpick');
  assert.match(w.chest('Nim', { op: 'open', x: PLAIN[0], y: PLAIN[1] })!, /You need lockpicks/);
  assert.equal(w.chest('Nim', { op: 'open', x: PLAIN[0] + 9, y: PLAIN[1] }), 'There is no chest there.');
  give(a, 'lockpick', 2); setSkill(a, 'lockpicking', 100); fixRng(w, .3);
  assert.equal(w.chest('Nim', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'pick', x: PLAIN[0], y: PLAIN[1], dur: SF.LOCK_TIME });
  ticks(w, SF.LOCK_TIME - .2); assert.ok(!msgs(out, a, 'remains').length, 'nothing before the time is up');
  ticks(w, .4);
  assert.equal(msgs(out, a, 'chest').at(-1).k, 'picked');
  const open = msgs(out, a, 'remains').find(m => m.open); assert.ok(open && open.chest && open.items.length >= 2);
  const r = w.remains.get(open.nid)!; assert.equal(r.chest, PLAIN[0] + ',' + PLAIN[1]); assert.ok(Math.abs(r.expires - (w.now + CHEST.life)) < 3);
  ticks(w, .1); const enter = msgs(out, a, 'actor.enter').find(p => p.nid === open.nid); assert.ok(enter && enter.chest === true, 'announced as a chest');
  const loot = led.takeGround('realm').filter(e => e.op === 'loot'); assert.equal(loot.length, 1); assert.equal(loot[0].detail.chest, r.chest);
  // a second character beside it reopens it without a pick, and takes from it like any remains
  const b = join(w, 'Bo', at.x, at.y); b.ch.pack.items = b.ch.pack.items.filter((i: any) => i.id !== 'lockpick'); ticks(w, .1);
  assert.equal(w.chest('Bo', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null);
  const seen = msgs(out, b, 'remains').at(-1); assert.ok(seen.open && seen.chest && seen.nid === r.nid);
  const gold = r.cont.items.find((i: any) => i.id === 'gold'), g0 = SF.count(b.ch.pack, 'gold');
  assert.equal(w.item('Bo', { op: 'take', item: gold.sid, from: r.nid }), null); assert.equal(SF.count(b.ch.pack, 'gold'), g0 + gold.qty);
  // the chest relocks when its loot decays (a recorded sink of what is left), with a new trap roll
  r.expires = w.now; ticks(w, 1.1); assert.ok(!w.remains.has(r.nid)); assert.equal(w.chestsOf('realm').get(r.chest!)!.open, 0);
  assert.match(w.chest('Bo', { op: 'open', x: PLAIN[0], y: PLAIN[1] })!, /You need lockpicks/);
});

test('a failed pick may break the lockpick (journaled, saved at once); moving ends the pick; a ghost cannot', () => {
  const { w, out, led, saved } = world(); const at = beside(PLAIN[0], PLAIN[1]); const a = join(w, 'Nim', at.x, at.y);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'lockpick'); give(a, 'lockpick', 2); setSkill(a, 'lockpicking', 10); fixRng(w, .2);
  assert.equal(w.chest('Nim', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null); ticks(w, SF.LOCK_TIME + .1);
  assert.equal(msgs(out, a, 'chest').at(-1).reason, 'You broke the lockpick.'); assert.equal(SF.count(a.ch.pack, 'lockpick'), 1); assert.ok(saved.includes('Nim'));
  assert.equal(led.takeCharacter('Nim').filter(e => e.op === 'chest.pick').length, 1);
  assert.ok(![...w.remains.values()].some(r => r.chest), 'the lid stays shut');
  assert.equal(w.chest('Nim', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), null); ticks(w, .3); a.s.x += .5; ticks(w, .1);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'stop' }); assert.equal(a.pick, null);
  a.ghost = true; assert.equal(w.chest('Nim', { op: 'open', x: PLAIN[0], y: PLAIN[1] }), 'Ghosts cannot handle items.');
});

test('a trapped chest fires on the picker when the lid lifts: a blast hurts, a needle poisons; the trap is spent', () => {
  const { w, out } = world(); const at = beside(DEEP[0], DEEP[1]); const a = join(w, 'Nim', at.x, at.y);
  give(a, 'lockpick', 3); setSkill(a, 'lockpicking', 100); a.ch.str = 100; a.hp = SF.maxHp(a.ch);
  const c = w.chestsOf('realm').get(DEEP[0] + ',' + DEEP[1])!; assert.ok(c.trap >= c.trapMin && c.trapMin > 0, 'a dungeon chest is trapped');
  c.trap = 70; fixRng(w, .1); const hp0 = a.hp;
  assert.equal(w.chest('Nim', { op: 'open', x: DEEP[0], y: DEEP[1] }), null); ticks(w, SF.LOCK_TIME + .1);
  const ev = out.filter(m => m[1] === 'combat' && m[2].k === 'trap').map(m => m[2]); assert.equal(ev.length, 1); assert.equal(ev[0].how, 'boom'); assert.equal(ev[0].dmg, 18);
  assert.equal(a.hp, hp0 - 18); assert.equal(c.trap, 0); assert.ok(msgs(out, a, 'remains').some(m => m.open && m.chest), 'the survivor sees the loot');
});

test('a mimic chest wakes as a mimic where it stood: the chest is gone for the realm, and comes back later', () => {
  const { w, out } = world(); const at = beside(MIMIC[0], MIMIC[1]); const a = join(w, 'Nim', at.x, at.y); const vw = w.worldOf('realm');
  assert.equal(w.chest('Nim', { op: 'open', x: MIMIC[0], y: MIMIC[1] }), null);
  const p = w.populations.get('realm')!, m = [...p.creatures].find(c => c.type === 'mimic')!; assert.ok(m, 'a mimic woke');
  assert.ok(Math.hypot(m.s.x - MIMIC[0] - .5, m.s.y - MIMIC[1] - .5) < .1); assert.equal(m.target, a.nid);
  assert.equal(COL.tileAt(vw, MIMIC[0], MIMIC[1]), RES.devices.CF, 'floor where the chest stood, in this realm');
  assert.equal(COL.tileAt(T.world, MIMIC[0], MIMIC[1]), RES.devices.CH, 'the ground itself is unchanged');
  assert.deepEqual(msgs(out, a, 'tiles').at(-1), { set: [[MIMIC[0], MIMIC[1], RES.devices.CF]] });
  assert.deepEqual(w.tilesOf('realm'), [[MIMIC[0], MIMIC[1], RES.devices.CF]]);
  assert.equal(w.chest('Nim', { op: 'open', x: MIMIC[0], y: MIMIC[1] }), 'There is no chest there.');
  // dead and long gone, with nobody near: the chest is back
  p.hurt(m, 1e6, { nid: a.nid, s: a.s, speed: 0, ghost: false }); w.remove('Nim');
  const c = w.chestsOf('realm').get(MIMIC[0] + ',' + MIMIC[1])!; c.back = 0; ticks(w, 1.1);
  assert.equal(c.gone, false); assert.equal(COL.tileAt(vw, MIMIC[0], MIMIC[1]), RES.devices.CH); assert.deepEqual(w.tilesOf('realm'), []);
});

test('a lever opens its zone’s false wall for the whole realm, once; another realm’s wall stands', () => {
  const { w, out } = world(); const [lx, ly, zone] = RES.devices.levers[0];
  const a = join(w, 'Nim', lx, ly + 1); const far = join(w, 'Far', 300, 300);
  assert.equal(w.lever('Far', 0), 'Walk up to the lever.'); assert.equal(w.lever('Nim', 999), 'There is no lever there.');
  assert.equal(w.lever('Nim', 0), null);
  const walls = RES.devices.walls.filter(x => x[0] === zone); assert.ok(walls.length);
  for (const [, x, y] of walls) { assert.ok(COL.canStand(w.worldOf('realm'), x + .5, y + .5), 'open in this realm'); assert.ok(!COL.canStand(w.worldOf('other'), x + .5, y + .5), 'shut in another'); }
  assert.ok(msgs(out, far, 'tiles').length, 'everyone in the realm hears it, in view or not');
  assert.match(w.lever('Nim', 0)!, /already|thrown/);
  const other = RES.devices.levers.findIndex(l => l[2] === zone && l !== RES.devices.levers[0]); if (other >= 0) assert.match(w.lever('Nim', other) ?? 'far', /thrown|Walk up/);
});

test('an open chest goes through a restart with the ground and is still open; an unknown chest row is dropped', () => {
  const { w } = world(); const at = beside(PLAIN[0], PLAIN[1]); const a = join(w, 'Nim', at.x, at.y);
  give(a, 'lockpick', 1); setSkill(a, 'lockpicking', 100); fixRng(w, .3);
  w.chest('Nim', { op: 'open', x: PLAIN[0], y: PLAIN[1] }); ticks(w, SF.LOCK_TIME + .1);
  const r = [...w.remains.values()].find(x => x.chest)!; const saved = packGround(w, 'realm', 1000);
  const row = saved.rows.find(x => x.id === r.id)!; assert.equal(row.k, 'h'); assert.equal(row.ch, r.chest);
  const w2 = world().w; const got = unpackGround(w2, 'realm', JSON.parse(JSON.stringify(saved)), 1000);
  assert.equal(got.dropped, 0); const r2 = [...w2.remains.values()].find(x => x.chest === r.chest)!; assert.ok(r2);
  assert.equal(w2.chestsOf('realm').get(r.chest!)!.open, r2.nid); assert.equal(r2.cont.items.length, r.cont.items.length);
  const bad = JSON.parse(JSON.stringify(saved)); bad.rows.forEach((x: any) => { if (x.k === 'h') x.ch = '1,1'; });
  const w3 = world().w; assert.equal(unpackGround(w3, 'realm', bad, 1000).why['unknown chest'], 1);
});
