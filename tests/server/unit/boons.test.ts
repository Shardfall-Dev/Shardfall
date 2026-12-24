/* MP-05-06b magic online, boons and hexes (server/src/world/magic.ts applyStats / armorBoon / effectiveStats, World.boon / hex /
   hexArea / protectArea / restat): src/magic.js applyStats, armorBoon, recomputeStats, monRaw, monAcc and magicArmor on the server.
   A boon or hex on a character moves its natural stats to ch.base and makes ch.str / dex / int the effective ones (what maxHp,
   maxMana, combat and casting read); saves keep the natural ones; a creature's boon or hex scales its blows and its aim. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, effectiveStats, applyStats } from '../../../server/src/world/magic';
import { creatureBlow } from '../../../server/src/world/combat';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const lcg = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.01', 'magery.03', 'magery.08', 'magery.09', 'magery.10', 'magery.15', 'magery.16', 'magery.17', 'magery.26', 'magery.27', 'magery.46'];
function mage(spells: string[] = BOOK, magery = 1000) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = magery; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');
  ch.pack.items.push(SF.newItem('spellbook', 1, { spells }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
const at = (hour: number) => () => CLOCK_EPOCH_MS + (((hour - 9) % 24 + 24) % 24) * 300_000;
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, at(12)), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1);
function openPatch(r: number) {
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok) return { x, y }; }
  throw new Error('no open patch');
}
function join(w: World, name: string, x: number, y: number, ch = mage()) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const spellEv = (out: [Actor, string, any][], id: string) => out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === id && !m[2].ph).map(m => m[2]);
const statusTo = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'status').map(m => m[2]);
/* every live channel runs out at the next tick */
const expire = (w: World, g: any) => { for (const s in g.mods || {}) for (const k of ['pos', 'neg']) if (g.mods[s][k]) g.mods[s][k].until = w.now + .01; if (g.armor) g.armor.until = w.now + .01; };

test('the boons, the hexes and the armour boons are online; each prepares like any other spell', () => {
  for (const id of BOOK) assert.ok(ONLINE_EFFECTS.has(MG.SPELL[id].effect), id);
  const { w } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.17' }), null); steps(w, Math.ceil(MG.SPELL['magery.17'].prep / MV.STEP) + 1);
  assert.ok(a.mg.held && a.mg.held.id === 'magery.17', 'GM Magery holds Threefold Blessing');
});

test('Giant Strength on yourself: +M/10 STR for 20 + M s on top of the natural value; a higher health cap does not fill it; it runs out', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const str0 = a.ch.str, hp0 = a.hp, mx0 = SF.maxHp(a.ch), A = MG.A(100);
  holdNow(w, a, 'magery.16'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  const ev = spellEv(out, 'magery.16')[0]; assert.deepEqual(ev.stat, ['str']); assert.equal(ev.amt, A); assert.equal(ev.dur, MG.boonDuration(100));
  assert.equal(a.ch.str, str0 + A, 'the effective strength'); assert.equal(a.ch.base.str, str0, 'the natural strength stays in ch.base');
  assert.ok(SF.maxHp(a.ch) > mx0, 'the health cap follows the effective strength'); assert.equal(a.hp, hp0, 'existing wounds remain (the pool never fills): ' + hp0 + ' / ' + mx0);
  const st = statusTo(out, a).pop()!; assert.equal(st.str, str0 + A); assert.equal(st.base.str, str0); assert.deepEqual(st.mods.map((m: any) => [m.s, m.v]), [['str', A]]);
  assert.equal(SF.STATS.values(a.ch).str, str0, 'what a save writes is the natural value');
  a.hp = SF.maxHp(a.ch); out.length = 0; expire(w, a.mg); steps(w, 2);
  assert.equal(a.ch.str, str0); assert.equal(a.ch.base, undefined, 'back to the natural stats'); assert.equal(a.mg.mods, undefined);
  assert.equal(a.hp, SF.maxHp(a.ch), 'the pool clamps down to the lower cap'); assert.equal(statusTo(out, a).pop()!.mods.length, 0, 'the character is told');
});

test('one strongest boon per stat: a weaker one does nothing, Threefold Blessing on another character raises all three', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 2, o.y, mage([], 300)); pop(w).clear();
  const n0 = { str: b.ch.str, dex: b.ch.dex, int: b.ch.int };
  holdNow(w, a, 'magery.17'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null, 'a boon may go on another character');
  for (const s of ['str', 'dex', 'int'] as const) assert.equal(b.ch[s], n0[s] + 10);
  assert.ok(statusTo(out, b).length, 'Brann is told his stats');
  b.mg.held = { id: 'magery.09', scroll: false, until: w.now + 30 }; b.mg.readyAt = 0; out.length = 0;
  assert.equal(w.cast('Brann', { op: 'release', nid: b.nid }), null);
  assert.equal(spellEv(out, 'magery.09')[0].none, true, 'Magery 30 gives +3 DEX, weaker than the +10 already on'); assert.equal(b.ch.dex, n0.dex + 10);
});

test('Fox Cunning raises the mana cap without filling it; mana above the natural cap is lost when it ends', () => {
  const { w } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const mx0 = SF.maxMana(a.ch); holdNow(w, a, 'magery.10'); w.cast('Ilse', { op: 'release', nid: a.nid });
  assert.ok(SF.maxMana(a.ch) > mx0); assert.ok(a.mana <= mx0 + 1e-9, 'casting the boon manufactures no mana');
  a.mana = SF.maxMana(a.ch); expire(w, a.mg); steps(w, 2); assert.ok(a.mana <= mx0 + 1e-9, 'clamped to the natural cap');
});

test('a stat gain during a boon lands on the natural value (SK.learn reads ch.base) and is told when it shows', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  a.ch.statLocks = { str: 'raise', dex: 'raise', int: 'raise' };
  holdNow(w, a, 'magery.17'); w.cast('Ilse', { op: 'release', nid: a.nid });
  const nat = { ...a.ch.base }, eff = { str: a.ch.str, dex: a.ch.dex, int: a.ch.int };
  let r: any = null; for (let i = 0; i < 50 && !(r && r.stat); i++) r = SF.SK.learn(a.ch, 'magery', .5, true, { rng: () => 0, now: 1000 + i * 1000 });
  assert.ok(r && r.stat, 'a gain with a stat'); const s = r.stat.stat as 'str' | 'dex' | 'int';
  assert.equal(a.ch.base[s], nat[s] + 1, 'the natural value rose'); assert.equal(a.ch[s], eff[s], 'the effective one waits for the next recompute');
  out.length = 0; steps(w, 1);
  assert.equal(a.ch[s], eff[s] + 1); const st = statusTo(out, a).pop()!; assert.ok(st, JSON.stringify(out.filter(m => m[0] === a).map(m => m[2]))); assert.equal(st.rose, s); assert.equal(st.base[s], nat[s] + 1);
});

test('the hexes on a creature: Sap Strength weakens its blows, Stumble its aim, and it turns on the caster', () => {
  const { w, out } = world(); const o = openPatch(10); const a = join(w, 'Ilse', o.x, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('grizzly_bear'), o.x + 4, o.y)!; assert.ok(c); const A = MG.A(100);
  holdNow(w, a, 'magery.08'); assert.equal(w.cast('Ilse', { op: 'release', nid: c.nid }), null);
  const ev = spellEv(out, 'magery.08')[0]; assert.equal(ev.amt, -A); assert.equal(ev.t, c.nid);
  assert.ok(ev.dur <= MG.boonDuration(100) + 1e-6, 'a hex is shortened by the creature’s resist'); assert.equal(c.target, a.nid, 'it turns on the caster');
  holdNow(w, a, 'magery.01'); w.cast('Ilse', { op: 'release', nid: c.nid });
  const m = (w as any).blowMods(c, a); assert.equal(m.mul, 1 - A / 100, 'magic.js monRaw'); assert.equal(m.acc, -A, 'magic.js monAcc'); assert.equal(m.ar, 0);
  /* the creature's blow with and without them, on the same dice */
  const def = mage(); def.skills.wrestling = Object.assign({}, def.skills.wrestling, { v: 800 });   // a defender the bear does not always hit
  const plain = creatureBlow(SF, c.d, def, lcg(3), 0, 'x', undefined, undefined), hexed = creatureBlow(SF, c.d, def, lcg(3), 0, 'x', undefined, undefined, m);
  assert.ok(hexed.chance < plain.chance, 'it hits less often: ' + plain.chance + ' → ' + hexed.chance);
  const always = () => .0; const p1 = creatureBlow(SF, c.d, mage(), always, 0, 'x'), p2 = creatureBlow(SF, c.d, mage(), always, 0, 'x', undefined, undefined, { mul: m.mul });
  assert.ok(p2.pv < p1.pv, 'and for less: ' + p1.pv + ' → ' + p2.pv);
});

test('the hexes on people: on another character an attack (the PvP law); on yourself it lowers your stats for its time', () => {
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 2, o.y); pop(w).clear();
  holdNow(w, a, 'magery.27'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null); assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal');
  holdNow(w, a, 'magery.27');
  const n0 = { str: a.ch.str, dex: a.ch.dex, int: a.ch.int };
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  for (const s of ['str', 'dex', 'int'] as const) assert.equal(a.ch[s], n0[s] - 10);
  const R0 = SF.SK.value(a.ch, 'resistingspells'); assert.equal(spellEv(out, 'magery.27')[0].dur, MG.ceilTick(MG.hexDuration(100, R0)));
});

test('Ward of Protection adds +M/5 to the armour a creature’s blow meets; Circle of Protection wards everyone in its ring', () => {
  const { w, out } = world(); const o = openPatch(10); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 2, o.y); const d = join(w, 'Cato', o.x + 6, o.y); const p = pop(w); p.clear();
  const c = p.spawnAt(keyOf('grizzly_bear'), o.x + 4, o.y)!;
  holdNow(w, a, 'magery.15'); w.cast('Ilse', { op: 'release', nid: a.nid });
  assert.equal(spellEv(out, 'magery.15')[0].armor, MG.armorBonus(100)); assert.equal((w as any).blowMods(c, a).ar, MG.armorBonus(100));
  assert.equal(statusTo(out, a).pop()!.armor.v, MG.armorBonus(100));
  const always = () => .3, D = mage(); const p1 = creatureBlow(SF, c.d, D, always, 0, 'x'), p2 = creatureBlow(SF, c.d, D, always, 0, 'x', undefined, undefined, { ar: 20 });
  assert.ok(p2.dmg <= p1.dmg, 'more armour, no more damage');
  out.length = 0; holdNow(w, a, 'magery.26'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  const ev = spellEv(out, 'magery.26')[0]; assert.deepEqual(new Set(ev.warded), new Set([a.nid, b.nid]), 'Cato at 6 m is outside the 3 m ring');
  assert.ok(b.mg.armor && b.mg.armor.v === MG.armorBonus(100)); assert.equal(d.mg.armor, undefined);
  expire(w, a.mg); steps(w, 2); assert.equal(a.mg.armor, null, 'the ward runs out');
});

test('Mass Malison: every creature and every other character in the ring and in sight (the PvP law), never the caster', () => {
  const { w, out } = world(); const o = openPatch(10); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 1, o.y); const p = pop(w); p.clear();
  const c1 = p.spawnAt(keyOf('grizzly_bear'), o.x + 1.5, o.y + .5)!, c2 = p.spawnAt(keyOf('grizzly_bear'), o.x + 7, o.y)!;
  const n0 = { str: a.ch.str, dex: a.ch.dex };
  holdNow(w, a, 'magery.46'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  const ev = spellEv(out, 'magery.46')[0]; assert.deepEqual(ev.hexed, [c1.nid, b.nid]); assert.equal(ev.amt, -MG.A(100));
  assert.ok(c1.mg && MG.statDelta(c1.mg.mods, 'str', p.now) < 0); assert.equal(c2.mg, undefined);
  assert.equal(a.ch.str, n0.str); assert.ok(b.mg.mods, 'another character is hexed too'); assert.equal(c1.target, a.nid);
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal', 'hexing an innocent is a crime');
});

test('death ends every boon and hex: the ghost has its natural stats back', () => {
  const { w } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const n0 = a.ch.str; holdNow(w, a, 'magery.16'); w.cast('Ilse', { op: 'release', nid: a.nid }); holdNow(w, a, 'magery.15'); w.cast('Ilse', { op: 'release', nid: a.nid });
  assert.ok(a.ch.str > n0); (w as any).damagePlayer(a, 9999, 'test'); assert.ok(a.ghost); steps(w, 1);
  assert.equal(a.ch.str, n0); assert.equal(a.ch.base, undefined); assert.equal(a.mg.mods, undefined); assert.equal(a.mg.armor, null);
});

test('effectiveStats is idempotent and clamps to MG.STAT_MAX', () => {
  const ch: any = { str: 120, dex: 50, int: 50 }, g: any = {};
  applyStats(SF, g, ['str'], 10, 100); let r = effectiveStats(SF, ch, g, 0);
  assert.ok(r.changed); assert.equal(ch.str, MG.STAT_MAX); assert.equal(ch.base.str, 120);
  r = effectiveStats(SF, ch, g, 1); assert.equal(r.changed, false); assert.equal(ch.str, MG.STAT_MAX);
  r = effectiveStats(SF, ch, g, 200); assert.ok(r.changed); assert.equal(ch.str, 120); assert.equal(ch.base, undefined);
});

/* FMR-007 (SF-QA-030 online): Strength falling under a worn piece's requirement puts the piece in the backpack, never on the ground */
const HEAVY = Object.keys(SF.ITEMS).find(id => SF.ITEMS[id].slot === 'chest' && SF.EQ.strReq({ id }) > 40)!;
function wearing(w: World, name: string, o: { x: number; y: number }, need = 0) {
  const ch = mage(); const it = SF.newItem(HEAVY, 1), at = SF.EQ.strReq(it) + need; ch.str = at; ch.pack.items.push(it);
  const a = join(w, name, o.x, o.y, ch); pop(w).clear(); w.step();
  const live = a.ch.pack.items.find((i: any) => i.id === HEAVY); assert.equal(w.item(name, { op: 'equip', item: live.sid, slot: 'chest' } as any), null); return { a, it: live };
}
const heavyTo = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'heavy').map(m => m[2]);
const held = (a: Actor, it: any) => [a.ch.equip.chest === it, a.ch.pack.items.filter((i: any) => i === it).length];

test('a boon running out puts the armour only it could carry into the backpack; lighter pieces stay on', () => {
  const { w, out } = world(); const o = openPatch(6);
  const ch = mage(), it = SF.newItem(HEAVY, 1), light = SF.newItem('shirt', 1); ch.str = SF.EQ.strReq(it) - 4; ch.equip.shirt = null; ch.pack.items.push(it, light);
  const a = join(w, 'Ilse', o.x, o.y, ch); pop(w).clear(); w.step(); assert.match(String(w.item('Ilse', { op: 'equip', item: it.sid, slot: 'chest' } as any)), /not strong enough/i);
  assert.equal(w.item('Ilse', { op: 'equip', item: light.sid, slot: 'shirt' } as any), null);
  applyStats(SF, a.mg, ['str'], 10, w.now + 5); w.step(); (w as any).restat(a); assert.equal(w.item('Ilse', { op: 'equip', item: it.sid, slot: 'chest' } as any), null, 'worn while the boon lasts'); steps(w, 3);
  assert.deepEqual(held(a, it), [true, 0]); assert.equal(heavyTo(out, a).length, 0);
  expire(w, a.mg); steps(w, 3); assert.deepEqual(held(a, it), [false, 1], 'back in the pack, once'); assert.equal(a.ch.equip.shirt, light);
  const told = heavyTo(out, a); assert.equal(told.length, 1); assert.match(told[0].msg, /too heavy for your Strength now/);
  assert.equal(a.info.equip.chest ?? null, null, 'others see it come off'); assert.ok(out.some(m => m[1] === 'inv' && m[0] === a));
  steps(w, 5); assert.equal(heavyTo(out, a).length, 1, 'told once');
});
test('a Strength hex does the same, and a piece it still leaves strong enough for stays on', () => {
  const { w, out } = world(); const o = openPatch(6);
  const x = wearing(w, 'Weak', o), y = wearing(w, 'Strong', { x: o.x + 1, y: o.y }, 20);
  for (const p of [x, y]) { applyStats(SF, p.a.mg, ['str'], -8, w.now + 30); (w as any).restat(p.a); } steps(w, 3);
  assert.deepEqual(held(x.a, x.it), [false, 1]); assert.deepEqual(held(y.a, y.it), [true, 0]); assert.equal(heavyTo(out, y.a).length, 0);
});
test('a Strength point given up at the cap counts too', () => {
  const { w } = world(); const o = openPatch(6); const x = wearing(w, 'Ilse', o); steps(w, 2); assert.deepEqual(held(x.a, x.it), [true, 0]);
  x.a.ch.str--; (w as any).learned(x.a, [{ skill: 'magery', value: 1000, stat: 'str' }]); steps(w, 2); assert.deepEqual(held(x.a, x.it), [false, 1]);
});
test('coming back without the boon: what only it could carry is in the pack on arrival; a fair outfit is untouched', () => {
  const { w, out } = world(); const o = openPatch(6);
  const ch = mage(), it = SF.newItem(HEAVY, 1); ch.str = SF.EQ.strReq(it) - 1; ch.equip.chest = it; const a = join(w, 'Ilse', o.x, o.y, ch); pop(w).clear(); steps(w, 2); assert.deepEqual(held(a, it), [false, 1]);
  const fair = mage(), it2 = SF.newItem(HEAVY, 1); fair.str = SF.EQ.strReq(it2); fair.equip.chest = it2; const b = join(w, 'Fair', o.x + 1, o.y, fair); steps(w, 2); assert.deepEqual(held(b, it2), [true, 0]); assert.equal(heavyTo(out, b).length, 0);
});
