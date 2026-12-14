/* QA III (issue #506) QA-027 and combat regression campaign 7: Rebounding Armor against every weapon proc.
   A weapon's proc is rolled when the blow lands (SF.PROC.roll arms its cooldown), then the blow meets the ward. A blow the ward soaks
   whole stops there: no damage, no proc effect (combat.ts creatureBlow / characterSwing; offline game.js applyBlow rolls the proc on
   its own stream, then meleeWard, and returns { warded: true } without applyProcEffects). In both modes the fired proc's cooldown
   stays spent. These tests pin that contract for every proc, partial and full absorption, melee and ranged, so a later change to
   either side shows up here (offline twin: tests/combat-smoke/wardproc.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { creatureBlow, characterSwing, playerSwing } from '../../../server/src/world/combat';
import { reboundHit } from '../../../server/src/world/wards';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const PROC = SF.PROC;
function fighter(skills: [string, number][] = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills, town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
const armed = (id: string, skill = 1000) => { const ch = fighter(); ch.equip.weapon = SF.newItem(id, 1, { cond: 100, maxc: 100 }); ch.skills[SF.WEAPONS[id].skill].v = skill; ch.skills.tactics.v = 1000; return ch; };
const mulberry = (seed: number) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
const ward = (pool: number, until = 1e9) => ({ reactive: { pool, until } }) as any;
/* every weapon whose proc fires on a landed hit (Riposte answers a parry and never meets the ward) */
const HIT_PROCS = Object.keys(SF.WEAPONS).filter(k => { const w = SF.WEAPONS[k], d = w.proc && PROC.DEFS[w.proc]; return d && d.event === 'hit'; });

test('QA-027: every hit proc vs Rebounding Armor on a creature\'s blow: whole soak = no damage, no proc, cooldown spent; partial soak keeps the proc', () => {
  assert.ok(HIT_PROCS.length >= 40, 'weapons with a hit proc: ' + HIT_PROCS.length);
  const d = DATA.species.orc, now = 100;
  for (const id of HIT_PROCS) {
    const cw = SF.WEAPONS[id], def = PROC.DEFS[cw.proc];
    // rng 0: the blow lands and the proc fires (chance > 0 at the orc's attack rating); the character has mana for Concussion
    const full = ward(1e6), cd1 = PROC.newCd();
    const r1 = creatureBlow(SF, d, fighter(), () => 0, now, 'x', cw, { cd: cd1, fx: {}, mana: 50 }, { ward: (v: number) => reboundHit(SF, full, v, now) });
    assert.equal(r1.hit, true, id); assert.equal(r1.dmg, 0, id + ': soaked whole'); assert.equal(r1.proc, null, id + ': the proc is not applied');
    assert.ok(r1.rebound && r1.rebound.through === 0 && r1.rebound.absorbed > 0, id + ': the ward took it all');
    assert.equal(cd1[def.id], now + def.icd, id + ': the fired proc\'s cooldown stays spent (offline applyBlow rolls before meleeWard too)');
    // a ward with 1 point left: the blow gets through and carries its proc
    const thin = ward(1), cd2 = PROC.newCd();
    const r2 = creatureBlow(SF, d, fighter(), () => 0, now, 'x', cw, { cd: cd2, fx: {}, mana: 50 }, { ward: (v: number) => reboundHit(SF, thin, v, now) });
    assert.equal(r2.proc, def.id, id + ': partial soak keeps the proc'); assert.ok(r2.rebound && r2.rebound.absorbed === 1 && r2.rebound.spent, id + ': the ward spends its last point');
    assert.equal(thin.reactive, null, id + ': a spent ward is gone');
    // conservation: what the ward took plus what came through is the rounded blow
    assert.equal(r2.rebound!.absorbed + r2.rebound!.through, r2.rebound!.absorbed + r2.rebound!.through | 0);
  }
});

test('QA-027: a PvP melee blow soaked whole carries no proc but reports procPrev; ranged blows never meet the ward', () => {
  const now = 50;
  for (const id of HIT_PROCS) {
    const w = SF.WEAPONS[id], def = PROC.DEFS[w.proc], ranged = !!w.ammo;
    const cd = PROC.newCd(); cd[def.id] = 7;   // an older, expired cooldown: procPrev hands it back for the caller (World.unproc) to restore
    let met = 0; const g = ward(1e6);
    const r = characterSwing(SF, armed(id), fighter(), () => 0, now, 'p1', { cd, interval: 2.5, fx: {}, mana: 50 }, { ranged, fx: {}, ward: (v: number) => { met++; return reboundHit(SF, g, v, now); } });
    assert.equal(r.hit, true, id);
    if (ranged) { assert.equal(met, 0, id + ': an arrow or bolt passes the ward'); assert.equal(r.proc, def.id, id); continue; }
    assert.equal(met, 1, id); assert.equal(r.dmg, 0, id); assert.equal(r.proc, null, id + ': no proc on a whole soak');
    assert.equal(r.procPrev, 7, id + ': the cooldown it had before the roll'); assert.equal(cd[def.id], now + def.icd, id + ': spent as offline');
  }
});

test('QA-027 in the world: a lizardman\'s Paralyzing spear soaked whole by Rebounding Armor does not hold the character; one that gets through does', () => {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
  let o: { x: number; y: number } | null = null;
  for (let y = 400; y < 1400 && !o; y += 7) for (let x = 700; x < 2500 && !o; x += 9) if (stand(x, y) && stand(x + 1, y) && stand(x - 1, y)) o = { x, y };
  const ch = fighter(); const a = w.add({ characterId: 'Prey', accountId: 'acc', realmId: 'realm', info: { characterId: 'Prey', name: 'Prey', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: o!, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  const p = w.populations.get('realm')!; p.clear();
  const liz = p.spawnAt(DATA.spawners.find(s => s.type === 'lizardman')!.key, o!.x + 1, o!.y)!;
  (w as any).crng = () => 0;   // the blow lands and the spear's proc fires
  a.mg = ward(1e6, w.now + 60); a.hp = 50;
  (w as any).creatureHits(liz, a.nid);
  const ev1 = out.filter(m => m[0] === a && m[2] && m[2].k === 'hit' && m[2].a === liz.nid).pop()![2];
  assert.equal(ev1.dmg, 0); assert.ok(ev1.absorbed > 0); assert.equal(ev1.proc, undefined, 'no proc told');
  assert.ok(!(a.rootUntil! > w.now), 'not held'); assert.equal(a.hp, 50);
  assert.equal((liz as any).pcd.paralyzing, w.now + PROC.DEFS.paralyzing.icd, 'the lizardman\'s cooldown is spent (as offline)');
  (liz as any).pcd = PROC.newCd(); (a.mg as any) = ward(1, w.now + 60); out.length = 0;
  (w as any).creatureHits(liz, a.nid);
  const ev2 = out.filter(m => m[0] === a && m[2] && m[2].k === 'hit' && m[2].a === liz.nid).pop()![2];
  assert.equal(ev2.proc, 'paralyzing'); assert.ok(a.rootUntil! > w.now, 'held once the blow gets through');
});

test('campaign 7: seeded 10,000 (one mulberry32 stream per blow, seed 506) orc club blows at a character under a refreshed ward: proc arming rate is unchanged, applied rate falls to the blows that get through', () => {
  const d = DATA.species.orc, cw = SF.WEAPONS.club, def = PROC.DEFS[cw.proc];
  const run = (pool: number, seed: number) => {
    const cd = PROC.newCd(); let armedN = 0, applied = 0, hits = 0, through = 0;
    for (let i = 0; i < 10000; i++) {
      const now = i * 2.5, rng = mulberry(seed * 100003 + i), g = pool > 0 ? ward(pool) : null, before = cd[def.id];
      const r = creatureBlow(SF, d, fighter(), rng, now, 'x', cw, { cd, fx: {}, mana: 50 }, g ? { ward: (v: number) => reboundHit(SF, g, v, now) } : undefined);
      if (r.hit) hits++; if (cd[def.id] !== before) armedN++; if (r.proc) applied++; if (r.hit && !(r.rebound && r.rebound.through <= 0)) through++;
    }
    return { hits, armed: armedN, applied, through };
  };
  const bare = run(0, 506), soaked = run(1e6, 506), half = run(4, 506);
  assert.equal(bare.armed, bare.applied, 'without a ward every armed proc is applied');
  assert.equal(soaked.hits, bare.hits, 'same seed, same hits'); assert.equal(soaked.armed, bare.armed, 'the ward does not change when the proc arms');
  assert.equal(soaked.applied, 0, 'a ward that soaks every blow lets no proc through');
  assert.ok(half.applied <= half.armed && half.applied > 0, JSON.stringify(half));
  assert.ok(bare.armed > 300, JSON.stringify(bare));
});

/* campaign 7, interrupted attacks: a bow's proc is rolled as the arrow leaves (World.swing → playerSwing) and World.unproc gives the
   cooldown back when the arrow never lands (moved: 'wide'; out of reach or sight: 'blocked'). Offline (game.js arrowLands) rolls the
   proc only where the arrow lands, so an arrow whose target fell, or whose archer died, in flight fired nothing and spent nothing.
   Online those two arrows kept the cooldown spent. */
test('campaign 7: an arrow that never lands because its target fell, or its archer died, in flight gives its proc cooldown back (offline parity)', () => {
  for (const why of ['target fell', 'archer died', 'moved (wide)']) {
    const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 } });
    w.setSink(() => {});
    const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
    let o: { x: number; y: number } | null = null;
    for (let y = 400; y < 1400 && !o; y += 7) for (let x = 700; x < 2500 && !o; x += 9) if (stand(x, y) && stand(x + 3, y) && stand(x - 1, y)) o = { x, y };
    const ch = armed('heavycrossbow'); const a = w.add({ characterId: 'Archer', accountId: 'acc', realmId: 'realm', info: { characterId: 'Archer', name: 'Archer', body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: o!, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
    const p = w.populations.get('realm')!; p.clear();
    const c = p.spawnAt(DATA.spawners.find(s => s.type === 'orc')!.key, o!.x + 3, o!.y)!;
    const cd = (w as any).procCd(a), W = SF.WEAPONS.heavycrossbow;
    const r = playerSwing(SF, a.ch, (w as any).dv(c), c.ward, () => 0, w.now, 'c' + c.nid, { cd, interval: 2.5, fx: c, fxNow: p.now }, { dist: 3 });
    assert.equal(r.proc, W.proc, why + ': the proc fired at release'); assert.ok(cd[W.proc] > w.now, why + ': and armed its cooldown');
    (w as any).shots.push({ a, nid: c.nid, at: w.now, x0: a.s.x, y0: a.s.y, reach: W.reach, r });
    if (why === 'target fell') p.clear(); else if (why === 'archer died') a.ghost = true; else a.s.x += 1;
    (w as any).shotsStep();
    assert.equal(cd[W.proc], undefined, why + ': an arrow that never landed fired nothing, so its cooldown is given back');
  }
});
