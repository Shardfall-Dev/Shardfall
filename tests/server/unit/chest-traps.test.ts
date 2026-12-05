/* MP-05-09c dungeon devices online, second part: Detecting Hidden finds chest traps and mimics, Remove Trap disarms a found
   trap, a found mimic warns once (game.js ABIL detect / TASKS.search, untrapUse / TASKS.disarm, src/liarskeep.js lkInteract). */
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
import { CHEST, trapPower } from '../../../server/src/world/chests';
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

const key = (c: number[]) => c[0] + ',' + c[1];
function rogueAt(w: World, name: string, c: number[]) { const at = beside(c[0], c[1]); const a = join(w, name, at.x, at.y); for (const k of ['detectinghidden', 'lockpicking', 'removetrap']) setSkill(a, k, 100); return a; }

test('protocol: search takes no tile, untrap names one', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'chest', p })).ok;
  assert.ok(ok({ op: 'search' })); assert.ok(ok({ op: 'untrap', x: 3, y: 4 }));
  for (const p of [{ op: 'search', x: 1, y: 1 }, { op: 'untrap' }, { op: 'untrap', x: -1, y: 1 }, { op: 'disarm', x: 1, y: 1 }]) assert.equal(ok(p), false, JSON.stringify(p));
});

test('Detecting Hidden finds a dungeon chest’s trap for the searcher only, standing still, ten seconds apart', () => {
  const { w, out, saved } = world(); const a = rogueAt(w, 'Nim', DEEP); const b = rogueAt(w, 'Bo', DEEP); fixRng(w, .3);
  const c = w.chestsOf('realm').get(key(DEEP))!; c.trap = 70;
  assert.equal(w.chest('Nim', { op: 'search' }), null);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'pick', job: 'search', x: Math.floor(a.s.x), y: Math.floor(a.s.y), dur: SF.SEARCH.wind });
  ticks(w, SF.SEARCH.wind + .1);
  const f = msgs(out, a, 'chest').at(-1); assert.equal(f.k, 'found'); assert.equal(f.ok, true); assert.equal(f.r, SF.SK.detectRadius(100));
  assert.ok(f.list.some((x: number[]) => x[0] === DEEP[0] && x[1] === DEEP[1] && x[2] === 70 && !x[3]), 'the trap is found');
  assert.ok(c.seen!.has('Nim') && !c.seen!.has('Bo'), 'found by the searcher only'); assert.equal(a.pick, null);
  assert.match(w.chest('Nim', { op: 'search' })!, /Detect Hidden is not ready \(\d+ s\)/);
  assert.ok(w.stats.searches >= 1 && w.stats.trapsFound >= 1);
  // a search already done finds nothing new; moving ends a search
  assert.equal(w.chest('Bo', { op: 'search' }), null); ticks(w, .2); b.s.x += .5; ticks(w, .1);
  assert.deepEqual(msgs(out, b, 'chest').at(-1), { k: 'stop' }); assert.ok(!c.seen!.has('Bo'));
  // without the skill: the search fails and teaches nothing it cannot
  const low = rogueAt(w, 'Lo', DEEP); setSkill(low, 'detectinghidden', 0); fixRng(w, .99);
  assert.equal(w.chest('Lo', { op: 'search' }), null); ticks(w, SF.SEARCH.wind + .1);
  const lf = msgs(out, low, 'chest').at(-1); assert.equal(lf.k, 'found'); assert.equal(lf.ok, false); assert.deepEqual(lf.list, []);
  void saved;
});

test('a found trap: no lockpick says so; Remove Trap needs 50 real skills, a found trap, and clears it in two seconds', () => {
  const { w, out } = world(); const a = rogueAt(w, 'Nim', DEEP); fixRng(w, .3);
  const c = w.chestsOf('realm').get(key(DEEP))!; c.trap = 70; a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'lockpick');
  assert.equal(w.chest('Nim', { op: 'untrap', x: DEEP[0], y: DEEP[1] }), 'You see no trap on this chest. (Detecting Hidden may find one.)');
  assert.match(w.chest('Nim', { op: 'untrap', x: DEEP[0], y: DEEP[1] })!, /Remove Trap is not ready/);
  (w as any).devCds.get('Nim').untrap = 0;
  w.chest('Nim', { op: 'search' }); ticks(w, SF.SEARCH.wind + .1); assert.ok(c.seen!.has('Nim'));
  assert.equal(w.chest('Nim', { op: 'open', x: DEEP[0], y: DEEP[1] }), 'A locked and trapped chest (trap 70). Remove Trap, then pick the lock.');
  const lo = rogueAt(w, 'Lo', DEEP); setSkill(lo, 'lockpicking', 49);
  assert.equal(w.chest('Lo', { op: 'untrap', x: DEEP[0], y: DEEP[1] }), 'Remove Trap needs 50 real Lockpicking and 50 real Detecting Hidden.');
  assert.equal(w.chest('Nim', { op: 'untrap', x: DEEP[0] + 40, y: DEEP[1] }), 'There is no known trap here.');
  assert.equal(w.chest('Nim', { op: 'untrap', x: DEEP[0], y: DEEP[1] }), null);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'pick', job: 'disarm', x: DEEP[0], y: DEEP[1], dur: CHEST.untrapTime });
  ticks(w, CHEST.untrapTime - .2); assert.equal(c.trap, 70);
  ticks(w, .4); assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'disarmed', x: DEEP[0], y: DEEP[1] });
  assert.equal(c.trap, 0); assert.equal(c.seen, undefined); assert.equal(w.stats.trapsDisarmed, 1);
  // now the lock is picked with no trap firing
  give(a, 'lockpick', 1); assert.equal(w.chest('Nim', { op: 'open', x: DEEP[0], y: DEEP[1] }), null); ticks(w, SF.LOCK_TIME + .1);
  assert.ok(!out.some(m => m[1] === 'combat' && m[2].k === 'trap'), 'no trap fires'); assert.ok(msgs(out, a, 'remains').some(m => m.open && m.chest));
  // the open chest has nothing to disarm; when it relocks nobody knows its new trap
  (w as any).devCds.get('Nim').untrap = 0; assert.equal(w.chest('Nim', { op: 'untrap', x: DEEP[0], y: DEEP[1] }), 'There is no known trap here.');
  const r = w.remains.get(c.open)!; r.expires = w.now; ticks(w, 1.1); assert.equal(c.open, 0); assert.ok(c.trap >= c.trapMin); assert.equal(c.seen, undefined);
});

test('a failed disarm springs the trap three times in ten, otherwise the trap stays', () => {
  const { w, out } = world(); const a = rogueAt(w, 'Nim', DEEP); setSkill(a, 'removetrap', 60); a.ch.str = 100; a.hp = SF.maxHp(a.ch);
  const c = w.chestsOf('realm').get(key(DEEP))!; c.trap = 70; c.seen = new Map([['Nim', 0]]);
  fixRng(w, .5); assert.equal(w.chest('Nim', { op: 'untrap', x: DEEP[0], y: DEEP[1] }), null); ticks(w, CHEST.untrapTime + .1);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'stop', reason: 'You fail to safely remove the trap.' }); assert.equal(c.trap, 70); assert.ok(c.seen.has('Nim'));
  (w as any).devCds.get('Nim').untrap = 0; fixRng(w, .1); const hp0 = a.hp;
  assert.equal(w.chest('Nim', { op: 'untrap', x: DEEP[0], y: DEEP[1] }), null); ticks(w, CHEST.untrapTime + .1);
  const ev = out.filter(m => m[1] === 'combat' && m[2].k === 'trap').map(m => m[2]); assert.equal(ev.length, 1); assert.equal(ev[0].how, 'boom'); assert.equal(ev[0].t, a.nid);
  assert.equal(a.hp, hp0 - 18); assert.equal(c.trap, 0); assert.equal(c.seen, undefined); assert.equal(c.open, 0, 'the lid stays shut');
});

test('a mimic found with Detecting Hidden warns once before it wakes, and cannot be disarmed', () => {
  const { w, out } = world(); const a = rogueAt(w, 'Nim', MIMIC); fixRng(w, .3);
  const c = w.chestsOf('realm').get(key(MIMIC))!; assert.equal(trapPower(c), CHEST.mimicPower);
  w.chest('Nim', { op: 'search' }); ticks(w, SF.SEARCH.wind + .1);
  assert.ok(msgs(out, a, 'chest').at(-1).list.some((x: number[]) => x[0] === MIMIC[0] && x[1] === MIMIC[1] && x[2] === 45 && x[3] === 1));
  assert.equal(w.chest('Nim', { op: 'untrap', x: MIMIC[0], y: MIMIC[1] }), 'That is no trap you can disarm. Something under that lid breathes.');
  const p = w.populations.get('realm')!; const awake = () => [...p.creatures].filter(m => m.type === 'mimic').length;
  assert.equal(w.chest('Nim', { op: 'open', x: MIMIC[0], y: MIMIC[1] }), null);
  assert.deepEqual(msgs(out, a, 'chest').at(-1), { k: 'breathes', x: MIMIC[0], y: MIMIC[1] }); assert.equal(awake(), 0);
  assert.equal(w.chest('Nim', { op: 'open', x: MIMIC[0], y: MIMIC[1] }), null); assert.equal(awake(), 1, 'the second try wakes it');
  assert.equal(c.gone, true); assert.equal(trapPower(c), 0);
});
