/* MP-04-03b, the town watch fights creatures online (server/src/world/watch.ts guardStep, World.guardThreats / guardStrikeBeast), as
   src/npcfight.js guardFightTick and npcThreat: a creature fighting a character in town, or hostile to townsfolk right beside a guard,
   draws him; he kills it with his glaive and the remains are no one's kill; he looks only where someone could see him; a calmed
   creature, a practice drill and one outside his town are let be; the creature keeps on whom it was after (a guard cannot be harmed). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { World, type Actor } from '../../../server/src/world/world';
import { inJur, GUARD_CLOSE, type Guard } from '../../../server/src/world/watch';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const WD = RES.watch!;
let n = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 3 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = (e: unknown) => { throw e; };
  w.openRealm('realm', false); w.populations.get('realm')!.clear(); return { w, out };
}
function join(w: World, name: string, x: number, y: number) {
  const ch = person();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const pop = (w: World) => w.populations.get('realm')!;
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet|tut|tm|conj):/.test(s.key))!;
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
/* a guard with open, unprotected town ground d metres away (creatures fight there; on protected ground they give up) */
function scene(d = 6) {
  const { w, out } = world(), p = pop(w);
  for (const g of w.watches.get('realm')!.list) for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2, x = g.s.x + Math.cos(a) * d, y = g.s.y + Math.sin(a) * d;
    if (COL.canStand(T.world, x, y) && !p.prot(x, y) && p.los(g.s.x, g.s.y, x, y) && inJur(WD.jur[g.town], x, y)) return { w, out, p, g, x, y };
  }
  throw new Error('no open town ground near a guard');
}

test('a creature fighting a character in town draws the nearest guard, who kills it; the remains are nobody\'s kill', () => {
  const { w, out, p, g, x, y } = scene(7);
  const a = join(w, 'Ann', x, y); a.hp = 1e6;   // she outlasts the fight
  const c = p.spawnAt(spawner('orc').key, x + .6, y)!; assert.ok(c);
  c.state = 'stalk'; c.target = a.nid; c.why = 'test';
  let seen = false, turned = false;
  for (let i = 0; i < 3000 && !c.dead; i++) { w.step(); if (g.beast === c.nid) seen = true; if (c.target === g.nid) turned = true; if (!c.dead && c.state !== 'stalk' && c.state !== 'tele' && c.state !== 'rec') { c.state = 'stalk'; c.target = a.nid; } }
  assert.ok(seen, 'the guard took it up'); assert.ok(c.dead, 'the guard killed it'); assert.equal(turned, false, 'it never turned on the guard');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'guard' && m[2].t === g.nid && /beast|town|have it/i.test(m[2].say)), 'his line overhead');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'hit' && m[2].a === g.nid && m[2].t === c.nid), 'the blows are his');
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'death' && m[2].t === c.nid && m[2].by === g.nid));
  const r = [...(w as any).remains.values()].find((o: any) => o.mon === 'orc'); assert.ok(r, 'it left remains');
  assert.equal(r.killer, g.name.split(',')[0]); assert.equal(r.kc, undefined, 'no character\'s kill: anyone may loot it');
  assert.equal(g.beast, 0); assert.ok(w.stats.guardKills >= 1);
  steps(w, 600); assert.ok(Math.hypot(g.s.x - g.post.x, g.s.y - g.post.y) < 1, 'and he is back at his post');
});

test('a creature hostile to townsfolk right beside a guard is a threat; a calmed one, a practice drill and one out of sight are not', () => {
  const { w, p, g, x: x7, y: y7 } = scene(7), k = (GUARD_CLOSE - 1.5) / 7, x = g.s.x + (x7 - g.s.x) * k, y = g.s.y + (y7 - g.s.y) * k;
  const c = p.spawnAt(spawner('orc').key, x7, y7)!; assert.ok(c); c.s.x = x; c.s.y = y; (w as any).place(c); c.state = 'idle'; c.target = 0;   // carried right beside him
  const host = (w as any).watches.get('realm').host;
  assert.deepEqual(host.threats(g, 16), [], 'nobody sees the guard: he looks for nothing');
  const a = join(w, 'Bo', g.s.x, g.s.y); a.hidden = false;
  assert.ok(host.threats(g, 16).some((b: any) => b.nid === c.nid), 'with a character by, the orc beside him is a threat');
  p.pacify(c, 30); assert.ok(!host.threats(g, 16).some((b: any) => b.nid === c.nid), 'calmed by a song: let be');
  c.pacified = 0; c.practice = { owner: 'Bo', key: 'x', soft: [1, 2], name: 'practice orc' }; assert.ok(!host.threats(g, 16).some((b: any) => b.nid === c.nid), 'a practice drill: the watch stands back');
  c.practice = undefined; c.hidden = true; assert.ok(!host.threats(g, 16).some((b: any) => b.nid === c.nid), 'hidden: unseen');
  c.hidden = false;
  const deer = p.spawnAt(spawner('deer').key, x7, y7); if (deer) { deer.s.x = x; deer.s.y = y; (w as any).place(deer); } if (deer) assert.ok(!host.threats(g, 16).some((b: any) => b.nid === deer.nid), 'a deer is no threat');
});

test('the guard lets a creature go once it is out of his town, and a grey in sight waits until the beast is dealt with', () => {
  const { w, p, g, x, y } = scene(7);
  const a = join(w, 'Cid', x, y); a.hp = 1e6;
  const c = p.spawnAt(spawner('orc').key, x + .6, y)!; c.state = 'stalk'; c.target = a.nid;
  w.lawOf('realm').crime(a.characterId, w.now, 'test');
  for (let i = 0; i < 40 && g.beast !== c.nid; i++) w.step();
  assert.equal(g.beast, c.nid, 'the creature first'); assert.equal(g.foe, null);
  const J = WD.jur[g.town], far = { x: c.s.x, y: c.s.y };
  for (let r = 20; r < 200 && inJur(J, far.x, far.y, 12); r += 4) { far.x = g.s.x + r; }
  c.s.x = far.x; c.s.y = far.y; (w as any).place(c);
  steps(w, 4); assert.equal(g.beast, 0, 'out of his town: let go');
  steps(w, 40); assert.equal(g.foe, 'Cid', 'then the grey');
});
