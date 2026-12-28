/* Taming that is not a grind (2026-12-27, docs/design/TAMING_PACE.md): the faster gains, beasts that go for you on sight but can be
   tamed, what still makes one too angry, and herds worth taming near every town. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF, SK = SF.SK;

test('Animal Taming learns three times as readily up to 60, easing to half again at 100; other skills as before', () => {
  assert.equal(SK.gainEase('animaltaming', 300), 3); assert.equal(SK.gainEase('animaltaming', 600), 3);
  assert.equal(SK.gainEase('animaltaming', 800), 2.25); assert.equal(SK.gainEase('animaltaming', 1000), 1.5); assert.equal(SK.gainEase('swordsmanship', 500), 1);
  const ch = (v: number) => ({ str: 40, dex: 30, int: 10, skills: { animaltaming: { v, lock: 'raise' }, hiding: { v, lock: 'raise' } } });
  const gc = (v: number, k: string, power = false) => SK.learn(ch(v), k, .9, true, { rng: () => .9999, now: 0, power }).gc;
  assert.ok(Math.abs(gc(500, 'animaltaming') - 3 * SK.gainChance(500, .9, true)) < 1e-9);
  assert.ok(Math.abs(gc(500, 'hiding') - SK.gainChance(500, .9, true)) < 1e-9);
  assert.equal(gc(500, 'animaltaming', true), 1, 'in the keen hour at most certain');
  assert.ok(gc(950, 'animaltaming') < .35, 'the last points are still slow');
});

function scene(type: string) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } }), out: any[] = [];
  w.setSink((_a: any, t: string, p: any) => { if (t === 'combat' && p.k === 'pet') out.push(p); }); w.openRealm('r'); const p = w.populations.get('r')!;
  const v = R.validateCreation({ name: 'Dorna', look: SF.CREATION.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0') }, i)));
  ch.skills.animaltaming.v = 900;
  const sp = DATA.spawners.find(s => s.type === type && s.max > 0 && !/^(sm|fx|mimic|gm):/.test(s.key))!; let at: { x: number; y: number } | null = null;
  for (let r = 0; r < 15 && !at; r++) for (let dx = -r; dx <= r && !at; dx++) for (const dy of [-r, r]) if (p.stand(sp.x + dx, sp.y + dy) && p.stand(sp.x + dx + 2, sp.y + dy) && p.los(sp.x + dx, sp.y + dy, sp.x + dx + 2, sp.y + dy)) { at = { x: sp.x + dx, y: sp.y + dy }; break; }
  for (const c of [...p.creatures]) if (Math.hypot(c.s.x - at!.x, c.s.y - at!.y) < 60) p.banish(c);
  const a = w.add({ characterId: 'd', accountId: 'ad', realmId: 'r', info: { characterId: 'd', name: 'Dorna', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: at!, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' } as any).actor as any; a.viewing = true;
  const c = p.spawnAt(sp.key, at!.x + 2, at!.y)!; assert.ok(c, type);
  const run = (s: number) => { for (let i = 0; i < s / MV.STEP; i++) { a.hp = 1e5; w.step(); } };
  const onSight = () => { c.state = 'stalk'; c.target = a.nid; c.why = 'enemy in sight'; };
  return { w, p, a, c, out, run, onSight };
}
const rolls = (ok: boolean, go: () => void) => { const o = SK.check; SK.check = () => ({ success: ok, learn: {} }); try { go(); } finally { SK.check = o; } };

test('a dire wolf that goes for you on sight holds still for the attempt and can be tamed', () => rolls(true, () => {
  const s = scene('dire_wolf'); s.onSight(); assert.equal(s.w.pet('d', { op: 'tame', nid: s.c.nid }), null);
  s.run(1.5); const x = s.c.s.x, y = s.c.s.y; s.run(1.5); assert.ok(Math.hypot(s.c.s.x - x, s.c.s.y - y) < .01, 'it holds still'); s.run(1.5);
  assert.equal(s.out.at(-1).ph, 'tamed'); assert.equal(s.c.target, 0);
}));

test('one you struck is too angry, for ten seconds after the last blow', () => {
  const s = scene('dire_wolf'); s.p.hurt(s.c, 1, s.a); assert.match(String(s.w.pet('d', { op: 'tame', nid: s.c.nid })), /too angry/);
  s.c.lastHurt = s.p.now - SF.TAME.anger - 1; s.c.s.x = s.a.s.x + 2; s.c.s.y = s.a.s.y; s.onSight(); assert.equal(s.w.pet('d', { op: 'tame', nid: s.c.nid }), null);
});

test('a blow during the attempt ends it and its hold, whoever struck', () => {
  const s = scene('horse'); assert.equal(s.w.pet('d', { op: 'tame', nid: s.c.nid }), null); s.run(1);
  s.p.hurt(s.c, 1, { nid: 999999 } as any); s.run(.2); assert.equal(s.out.at(-1).ph, 'stop'); assert.match(s.out.at(-1).msg, /too angry/); assert.ok(!s.c.held);
});

test('a failed attempt that angers the beast keeps it too angry for a while', () => rolls(false, () => {
  const s = scene('boar'); (s.w as any).crng = () => 0; assert.equal(s.w.pet('d', { op: 'tame', nid: s.c.nid }), null); s.run(4.2);
  assert.equal(s.out.at(-1).ph, 'failed'); assert.ok(s.out.at(-1).angry); (s.w as any).tameCd.clear();
  s.c.s.x = s.a.s.x + 2; s.c.s.y = s.a.s.y; s.onSight(); assert.match(String(s.w.pet('d', { op: 'tame', nid: s.c.nid })), /too angry/);
  s.c.spurned = s.p.now - 1; assert.equal(s.w.pet('d', { op: 'tame', nid: s.c.nid }), null);
}));

test('animals that teach from 30 to 84 graze near the towns, and no strong pet was brought closer', () => {
  const towns: [string, number, number, number][] = [['abeerdoom', 414, 1050, 450], ['mynoc', 1390, 393, 330], ['vespar', 1875, 808, 330], ['moonglen', 2342, 859, 330], ['southwatch', 1296, 1189, 330]];
  for (const [id, x, y, r] of towns) {
    const near = DATA.spawners.filter(s => Math.hypot(s.x - x, s.y - y) < r), n = (t: string) => near.filter(s => s.type === t).reduce((k, s) => k + s.max, 0);
    for (const [t, least] of [['horse', 6], ['timber_wolf', 3], ['black_bear', 2], ['grey_wolf', 6], ['great_hart', 6]] as const) assert.ok(n(t) >= least, `${id}: ${n(t)} ${t}`);
  }
  const all = (t: string) => DATA.spawners.filter(s => s.type === t).reduce((k, s) => k + s.max, 0);
  assert.ok(all('dire_wolf') <= 61 && all('grizzly_bear') <= 12 && all('dread_spider') <= 2, 'the strong ones are as rare as they were');
});
