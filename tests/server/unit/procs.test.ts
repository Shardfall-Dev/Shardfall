/* MP-05-02 — weapon procs online (Weapon System V1.1, src/procs.js SF.PROC): the server rolls each weapon's one automatic proc on
   its own stream and applies what it does, as game.js applyBlow / applyProcEffects / procCC / procTick do offline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { playerSwing, creatureBlow, riposteRoll, swingDelay } from '../../../server/src/world/combat';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const PROC = SF.PROC;
function fighter(skills: [string, number][] = [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], stats = { str: 45, dex: 25, int: 10 }) {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), ...stats, skills, town: 'quay' }); assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
}
const armed = (id: string, skill = 1000) => { const ch = fighter(); ch.equip.weapon = SF.newItem(id, 1, { cond: 100, maxc: 100 }); ch.skills[SF.WEAPONS[id].skill].v = skill; ch.skills.tactics.v = 1000; return ch; };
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
const combat = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
/* a landed swing that fired `id`, as playerSwing returns it (the world applies what it does) */
const fired = (id: string, w: any, dmg = 20) => ({ hit: true, chance: 1, dmg, ward: 0, learned: [], worn: false, broke: [], proc: id, pv: dmg * 1.5, w });

test('every weapon names one automatic proc the server knows; creatures that fight with a weapon are shared rules (SF.MON_WPN)', () => {
  let n = 0; for (const k in SF.WEAPONS) { const w = SF.WEAPONS[k]; if (k === 'unarmed') continue; assert.ok(w.proc && PROC.DEFS[w.proc], k + ' has a proc'); n++; }
  assert.equal(n, 49, 'Weapon System V1.1: 49 weapons');
  for (const [type, wpn] of Object.entries(SF.MON_WPN)) assert.ok(SF.WEAPONS[wpn as string], type + ' fights with ' + wpn);
  for (const type of ['orc', 'lizardman', 'troll']) assert.ok(DATA.species[type], type + ' is online');
});

test('a landed swing rolls the weapon’s proc at the game’s speed-normalised chance; a miss rolls nothing; the cooldown and the swap lock hold', () => {
  const ch = armed('scimitar'), d = DATA.species.boar, w = SF.WEAPONS.scimitar, interval = swingDelay(SF, ch, 100);
  const expect = PROC.chance(w, interval, 100); assert.ok(expect > 0 && expect < PROC.MAX_CHANCE);
  const rng = lcg(7); let hits = 0, procs = 0;
  for (let i = 0; i < 6000; i++) {   // 100 s apart: never on cooldown
    const cd = PROC.newCd(), r = playerSwing(SF, JSON.parse(JSON.stringify(ch)), d, 0, rng, i * 100, 'x', { cd, interval });
    if (!r.hit) { assert.equal(r.proc, null, 'a miss rolls nothing'); continue; }
    hits++; if (r.proc) { procs++; assert.equal(r.proc, 'bleeding'); assert.ok(cd.bleeding > i * 100, 'the cooldown is armed'); }
  }
  assert.ok(Math.abs(procs / hits - expect) < .025, `proc rate ${(procs / hits).toFixed(3)} vs ${expect.toFixed(3)}`);
  // on cooldown, and inside the swap lock, nothing fires however lucky the roll
  const cd = PROC.newCd(); cd.bleeding = 50; const sure = () => 0;
  assert.equal(playerSwing(SF, JSON.parse(JSON.stringify(ch)), d, 0, sure, 49, 'x', { cd, interval }).proc, null, 'on cooldown');
  const cd2 = PROC.newCd(); PROC.swapped(cd2, 10);
  assert.equal(playerSwing(SF, JSON.parse(JSON.stringify(ch)), d, 0, sure, 11, 'x', { cd: cd2, interval }).proc, null, 'inside the swap lock');
  assert.equal(playerSwing(SF, JSON.parse(JSON.stringify(ch)), d, 0, sure, 13, 'x', { cd: cd2, interval }).proc, 'bleeding', 'after it');
  // without a proc context (the old callers) nothing is rolled
  assert.equal(playerSwing(SF, JSON.parse(JSON.stringify(ch)), d, 0, sure, 13, 'x').proc, null);
});

test('pre procs change the hit itself: Crushing Blow +50 %, Precision Hit the top of the range, Armour Pierce and Armour Dent weaken the armour', () => {
  const d = DATA.species.troll, mean = (ch: any, pc: any, n = 3000) => { const rng = lcg(11); let s = 0, k = 0; for (let i = 0; i < n; i++) { const r = playerSwing(SF, JSON.parse(JSON.stringify(ch)), d, 0, rng, i * 100, 'x', pc && pc()); if (r.hit) { s += r.dmg; k++; } } return s / k; };
  const always = (w: any) => () => ({ cd: PROC.newCd(), interval: 60 / w.ppm * 10 });   // a chance above the cap: it fires whenever it may
  const mace = armed('mace'); assert.ok(mean(mace, always(SF.WEAPONS.mace)) > mean(mace, null) * 1.25, 'Crushing Blow');
  const dagger = armed('dagger'); assert.ok(mean(dagger, always(SF.WEAPONS.dagger)) > mean(dagger, null) * 1.05, 'Precision Hit');
  const kryss = armed('kryss'); assert.ok(mean(kryss, always(SF.WEAPONS.kryss)) > mean(kryss, null), 'Armour Pierce');
  const sword = armed('sword'), dented = { wfx: {} }; PROC.setStatus(dented, 'dent', .1 * 4, 6, 0);
  assert.ok(mean(sword, () => ({ cd: PROC.newCd(), fx: dented, fxNow: 0 })) > mean(sword, null), 'a dented creature’s armour absorbs less');
});

test('Bleeding Wound bleeds a creature on the server’s clock, every 2 s, and a kill by bleeding leaves remains', () => {
  const { w, out } = world(12); const o = openPatch(12); const a = join(w, 'Cutter', o.x, o.y, armed('scimitar')); pop(w).clear();
  const p = pop(w), c = p.spawnAt(keyOf('troll'), o.x + 1, o.y)!; const hp0 = c.hp;
  (w as any).procHit(a, p, c, fired('bleeding', SF.WEAPONS.scimitar, 20));
  assert.ok(combat(out, a).some(e => e.k === 'proc' && e.id === 'bleeding' && e.a === a.nid && e.t === c.nid), 'told as a proc');
  out.length = 0; for (let i = 0; i < 7 / MV.STEP; i++) w.step();
  const ticks = combat(out, a).filter(e => e.k === 'wound' && e.why === 'bleed' && e.t === c.nid);
  assert.equal(ticks.length, 3, '6 s of bleeding: three ticks'); assert.equal(ticks.reduce((s, e) => s + e.dmg, 0), 6, '30 % of the hit');
  assert.ok(c.hp <= hp0 - 6); assert.equal((w as any).bleeding.size, 0, 'done bleeding');
  // a small creature that bleeds out dies by it, once
  const rat = p.spawnAt(keyOf('boar'), o.x - 1, o.y)!; rat.hp = 1; (w as any).procHit(a, p, rat, fired('bleeding', SF.WEAPONS.scimitar, 20));
  out.length = 0; for (let i = 0; i < 3 / MV.STEP; i++) w.step();
  assert.ok(rat.dead); assert.equal(combat(out, a).filter(e => e.k === 'death' && e.t === rat.nid).length, 1);
});

test('crowd control: a Paralyzing Blow holds a creature, a Hamstring slows it, Stagger delays its blow, bosses shrug off holds; diminishing returns', () => {
  const { w, out } = world(12); const o = openPatch(14); const a = join(w, 'Pinner', o.x, o.y, armed('spear')); pop(w).clear(); const p = pop(w);
  const orc = p.spawnAt(keyOf('orc'), o.x + 6, o.y)!; orc.state = 'stalk'; orc.target = a.nid;
  (w as any).procHit(a, p, orc, fired('paralyzing', SF.WEAPONS.spear));
  const e = combat(out, a).find(x => x.k === 'proc' && x.id === 'paralyzing')!; assert.equal(e.dur, 1.25);
  const x0 = orc.s.x, y0 = orc.s.y; for (let i = 0; i < 1 / MV.STEP; i++) w.step();
  assert.ok(Math.hypot(orc.s.x - x0, orc.s.y - y0) < 1e-9, 'held in place');
  for (let i = 0; i < 1 / MV.STEP; i++) w.step(); assert.ok(Math.hypot(orc.s.x - x0, orc.s.y - y0) > .3, 'then it closes in again');
  // diminishing returns: 1.25 → .625 → .3125 → resisted inside the window
  const durs: any[] = []; for (let i = 0; i < 3; i++) { out.length = 0; (w as any).procHit(a, p, orc, fired('paralyzing', SF.WEAPONS.spear)); const ev = combat(out, a).find(x => x.k === 'proc')!; durs.push(ev.dur ?? (ev.resisted ? 'resisted' : '?')); }
  assert.deepEqual(durs, [.63, .31, 'resisted']);
  // a boss is immune to holds and slows
  const boss = p.spawnAt(keyOf('bellkeeper'), o.x - 6, o.y)!; out.length = 0;
  (w as any).procHit(a, p, boss, fired('paralyzing', SF.WEAPONS.spear)); assert.ok(combat(out, a).find(x => x.k === 'proc')!.immune); assert.ok(!(boss.rootUntil! > p.now));
  // Hamstring: three quarters of its pace
  const troll = p.spawnAt(keyOf('troll'), o.x, o.y + 6)!; (w as any).procHit(a, p, troll, fired('hamstring', SF.WEAPONS.scythe)); assert.ok(troll.slowUntil! > p.now);
  // Stagger: a wind-up runs that much longer
  const t2 = p.spawnAt(keyOf('troll'), o.x, o.y - 6)!; t2.state = 'tele'; t2.st = p.now; (w as any).procHit(a, p, t2, fired('stagger', SF.WEAPONS.scepter)); assert.ok(Math.abs(t2.st - p.now - .4) < 1e-9);
});

test('Double Strike strikes again; Cleave reaches the other creatures fighting you, never a bystander; Armour Dent sticks', () => {
  const { w, out } = world(12); const o = openPatch(12); const a = join(w, 'Wide', o.x, o.y, armed('crescentblade')); pop(w).clear(); const p = pop(w);
  const t = p.spawnAt(keyOf('troll'), o.x + 1.2, o.y)!, foe = p.spawnAt(keyOf('troll'), o.x + 1.4, o.y + .8)!, by = p.spawnAt(keyOf('troll'), o.x + 1.3, o.y - .8)!;
  foe.target = a.nid; foe.state = 'stalk'; by.target = 0;
  const hf = foe.hp, hb = by.hp; (w as any).procHit(a, p, t, fired('cleave', SF.WEAPONS.crescentblade, 40));
  assert.ok(foe.hp < hf, 'the foe fighting you is cleaved'); assert.equal(by.hp, hb, 'the bystander is not');
  assert.ok(combat(out, a).some(e => e.k === 'wound' && e.why === 'cleave' && e.t === foe.nid));
  const h0 = t.hp; out.length = 0; (w as any).procHit(a, p, t, fired('doublestrike', SF.WEAPONS.katana, 30));
  const ds = combat(out, a).find(e => e.k === 'proc' && e.id === 'doublestrike')!; assert.equal(ds.dmg, 12, '40 % of the hit'); assert.equal(t.hp, h0 - 12);
  (w as any).procHit(a, p, t, fired('armourdent', SF.WEAPONS.maul)); assert.ok(PROC.active(t, 'dent', p.now));
});

test('creatures that fight with a weapon roll its proc on characters: a lizardman’s spear holds you, an orc’s club drains stamina', () => {
  const { w, out } = world(12); const o = openPatch(12); const a = join(w, 'Prey', o.x, o.y); pop(w).clear(); const p = pop(w);
  const liz = p.spawnAt(keyOf('lizardman'), o.x + 1, o.y)!;
  (w as any).procOnCharacter(liz, a, { hit: true, chance: 1, dmg: 10, parried: false, parryChance: 0, region: null, learned: [], worn: false, broke: [], proc: 'paralyzing', pv: 15, cw: SF.WEAPONS.spear });
  assert.ok(a.rootUntil! > w.now); assert.ok(combat(out, a).some(e => e.k === 'proc' && e.id === 'paralyzing' && e.t === a.nid));
  const x0 = a.s.x; w.input('Prey', [{ s: 0, x: 1, y: 0, w: 1 }, { s: 1, x: 1, y: 0, w: 1 }]); w.step(); w.step();
  assert.equal(a.s.x, x0, 'held: the steps are spent standing still'); assert.equal(a.acked, 1, 'and acknowledged');
  for (let i = 0; i < 2 / MV.STEP; i++) w.step(); w.input('Prey', [{ s: 2, x: 1, y: 0, w: 1 }]); w.step(); assert.ok(a.s.x > x0, 'free again');
  const orc = p.spawnAt(keyOf('orc'), o.x - 1, o.y)!; const st = a.s.stam;
  (w as any).procOnCharacter(orc, a, { hit: true, chance: 1, dmg: 10, parried: false, parryChance: 0, region: null, learned: [], worn: false, broke: [], proc: 'staminadrain', pv: 15, cw: SF.WEAPONS.club });
  assert.ok(a.s.stam < st, 'stamina drained');
  // the real blow: an orc's club rolls on the server's stream (its cooldown is the orc's)
  const ch = fighter(), cd = PROC.newCd(), rng = lcg(3); let procs = 0;
  for (let i = 0; i < 4000; i++) { const r = creatureBlow(SF, DATA.species.orc, JSON.parse(JSON.stringify(ch)), rng, i * 100, 'x', SF.WEAPONS.club, { cd, fx: {} }); if (r.proc) { procs++; assert.equal(r.proc, 'staminadrain'); } }
  assert.ok(procs > 100, 'an orc’s club drains now and then: ' + procs);
});

test('Riposte: a parry with a Riposte weapon (a shield, or the blade alone at half the chance) can answer with a counterattack', () => {
  const ch = armed('cutlass'); ch.equip.shield = null; ch.skills.parrying.v = 1000;
  const rng = lcg(5); let parried = 0; for (let i = 0; i < 3000; i++) if (creatureBlow(SF, DATA.species.orc, JSON.parse(JSON.stringify(ch)), rng, i, 'x').parried) parried++;
  assert.ok(parried > 0, 'the cutlass parries without a shield (wParry)');
  let fired = 0, sum = 0; const r2 = lcg(9);
  for (let i = 0; i < 4000; i++) { const v = riposteRoll(SF, ch, .5, PROC.newCd(), i * 100, r2); if (v > 0) { fired++; sum += v; } }
  assert.ok(fired > 0, 'it fires'); assert.ok(sum / fired < SF.WEAPONS.cutlass.dmg[1] * 2, 'for half a blow');
  const cd = PROC.newCd(); let first = -1; for (let i = 0; i < 2000 && first < 0; i++) if (riposteRoll(SF, ch, 1, cd, i * .1, () => 0) > 0) first = i * .1;
  assert.equal(riposteRoll(SF, ch, 1, cd, first + 4.9, () => 0), 0, 'its 5 s cooldown holds');
  assert.equal(riposteRoll(SF, armed('sword', 1000), 1, PROC.newCd(), 0, () => 0) > 0, true, 'any Riposte weapon');
  assert.equal(riposteRoll(SF, armed('scimitar'), 1, PROC.newCd(), 0, () => 0), 0, 'not another weapon');
});

test('in a real fight procs fire on their own, and a weapon swap locks them briefly without resetting cooldowns', () => {
  const { w, out } = world(12); const o = openPatch(12); const a = join(w, 'Brawler', o.x, o.y, armed('scimitar')); pop(w).clear(); const p = pop(w);
  const t = p.spawnAt(keyOf('troll'), o.x + 1.2, o.y)!; t.hp = t.max = 1e6; t.state = 'idle';
  assert.equal(w.target('Brawler', t.nid), null);
  for (let i = 0; i < 120 / MV.STEP; i++) { w.step(); if (a.ghost) break; a.hp = SF.maxHp(a.ch); }
  const procs = combat(out, a).filter(e => e.k === 'proc' && e.a === a.nid && e.id === 'bleeding');
  assert.ok(procs.length >= 3, 'bleeding wounds over two minutes: ' + procs.length);
  assert.ok(combat(out, a).some(e => e.k === 'wound' && e.why === 'bleed'), 'and they bleed');
  const cd = (w as any).procCd(a); a.ch.equip.weapon = SF.newItem('mace', 1, { cond: 100, maxc: 100 }); w.step();
  assert.ok(cd._swap > w.now, 'a swap locks procs'); assert.ok(cd.bleeding !== undefined, 'without forgetting the scimitar’s cooldown');
});

/* owner, 2026-12-27: a weapon put on never lands a blow sooner than its own delay after the last one, whatever was in hand between */
test('changing weapons between blows never brings the slow one round sooner; long enough after a blow it is ready at once', () => {
  const { w } = world(12); const o = openPatch(12), G = SF.newItem('glaive', 1, { cond: 100, maxc: 100 }), D = SF.newItem('dagger', 1, { cond: 100, maxc: 100 }), ch = fighter(); ch.str = 100; ch.equip.weapon = G;
  const a = join(w, 'Swapper', o.x, o.y, ch), steps = (s: number) => { for (let i = 0; i < Math.ceil(s / MV.STEP); i++) { w.step(); a.s.stam = a.ctx.stamMax; } }; steps(.2);
  const slow = swingDelay(SF, ch, a.ctx.stamMax, a.ctx.stamMax); ch.equip.weapon = D; const quick = swingDelay(SF, ch, a.ctx.stamMax, a.ctx.stamMax); ch.equip.weapon = G; assert.ok(slow - quick > .8, slow + ' ' + quick);
  SF.swingSpend(a.sw, w.now); const t0 = w.now; ch.equip.weapon = D; steps(quick + .2); assert.equal(a.sw.ready, true, 'the dagger is ready after its own delay');
  ch.equip.weapon = G; w.step(); assert.equal(a.sw.ready, false, 'the halberd is not');
  while (!a.sw.ready && w.now - t0 < 20) { w.step(); a.s.stam = a.ctx.stamMax; } assert.ok(w.now - t0 >= slow - 1e-6 && w.now - t0 < slow + .3, 'ready after its own delay: ' + (w.now - t0).toFixed(2) + ' of ' + slow);
  ch.equip.weapon = D; w.step(); assert.equal(a.sw.ready, true); ch.equip.weapon = G; w.step(); assert.equal(a.sw.ready, true, 'both have waited long enough: nothing lost by changing');
});
