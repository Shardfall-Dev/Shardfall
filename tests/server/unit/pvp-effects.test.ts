/* The PvP law online, part 3b (docs/design/PVP_LAW.md): what a weapon proc does next to a character (bleeds, Double Strike, crowd
   control, Concussion), Riposte between characters, and the areas, fields, cinder flasks and rune traps reaching other characters
   as attacks under the law, never a Greenhand. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { Ledger } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, T), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
function fighter() {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i, n) => Object.assign({ id: 'i' + n }, i)));
  ch.skills.magery.v = 1000; ch.skills.evaluatingintelligence.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {}; return { w, out };
}
function open(w: World) {
  const pop = w.population('realm')!;
  for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) {
    let ok = true; for (let dx = -1; dx <= 4 && ok; dx++) for (let dy = -2; dy <= 2 && ok; dy++) if (!COL.canStand(T.world, x + dx, y + dy) || pop.prot(x + dx, y + dy)) ok = false;
    if (ok && pop.los(x, y, x + 3, y)) return { x, y };
  }
  throw new Error('no spot');
}
function join(w: World, name: string, x: number, y: number, greenhand?: any) {
  const ch = fighter();
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay', greenhand } as any).actor;
}
const law = (out: [Actor, string, any][], a: Actor, ph: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && m[2].ph === ph);
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const hold = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
function setup(gh?: any, dx = 1) { const env = world(), o = open(env.w), a = join(env.w, 'Ilse', o.x, o.y), b = join(env.w, 'Brann', o.x + dx, o.y, gh); env.w.population('realm')!.clear(); env.w.step(); return Object.assign(env, { a, b, o }); }
const wield = (a: Actor, id: string) => { a.ch.equip.weapon = SF.newItem(id, 1); };
/* a landed blow's result as characterSwing gives it, with the proc fired */
const blow = (a: Actor, proc: string, dmg = 20) => ({ hit: true, dmg, pv: dmg, parried: false, parryChance: 0, proc, w: SF.weaponOf(a.ch.equip.weapon) });

test('a Bleeding Wound bleeds the struck character from its striker; death stops it; the harm counts for a report', () => {
  const { w, out, a, b } = setup(); wield(a, 'scimitar'); w.lawOf('realm').aggress('Ilse', 'Brann', w.now);
  const hp0 = b.hp; (w as any).pvpProc(a, b, blow(a, 'bleeding', 40));
  assert.ok(b.wfx && b.wfx.bleed && b.wfx.bleed.length === 1, 'a bleed from Ilse');
  steps(w, Math.round(7 / MV.STEP));
  const ticks = out.filter(m => m[0] === b && m[2].k === 'wound' && m[2].t === b.nid && m[2].why === 'bleed');
  assert.ok(ticks.length >= 2, `bleed ticks (${ticks.length})`); assert.equal(ticks[0][2].a, a.nid);
  const total = ticks.reduce((s, m) => s + m[2].dmg, 0); assert.equal(total, Math.floor(40 * SF.PROC.DEFS.bleeding.pvp.mag + 1e-9), 'the PvP share of the hit');
  assert.ok(Math.abs(b.hp - (hp0 - total)) < 1e-6); assert.ok(b.harm && b.harm.has('Ilse'));
  (w as any).pvpProc(a, b, blow(a, 'bleeding', 40)); (w as any).damagePlayer(b, 9999, 'test'); assert.ok(b.ghost); steps(w, 40);
  assert.ok(!(b.wfx.bleed && b.wfx.bleed.length), 'a ghost does not bleed');
});

test('Double Strike adds its share; Stamina Drain tires; Concussion caps the mana and lifts', () => {
  const { w, a, b } = setup(); wield(a, 'katana');
  const hp0 = b.hp; (w as any).pvpProc(a, b, blow(a, 'doublestrike', 20)); assert.equal(hp0 - b.hp, Math.round(20 * SF.PROC.DEFS.doublestrike.pvp.mag));
  wield(a, 'club'); const st0 = b.s.stam; (w as any).pvpProc(a, b, blow(a, 'staminadrain', 20)); assert.ok(b.s.stam < st0, 'stamina drained');
  wield(a, 'glaive'); const m0 = SF.maxMana(b.ch); b.mana = m0; (w as any).pvpProc(a, b, blow(a, 'concussion', 20));
  assert.ok(SF.maxMana(b.ch) < m0 && b.mana <= SF.maxMana(b.ch), 'mana capped');
  steps(w, Math.round((SF.PROC.DEFS.concussion.dur + 1) / MV.STEP)); assert.equal(b.ch.manaMul, undefined); assert.equal(SF.maxMana(b.ch), m0);
});

test('crowd control on a character: a Paralyzing Blow holds it, Hamstring slows its steps, Stagger delays its swing', () => {
  const { w, out, a, b } = setup(); wield(a, 'spear');
  (w as any).pvpProc(a, b, blow(a, 'paralyzing')); assert.ok(b.rootUntil! > w.now);
  const ev = out.find(m => m[2].k === 'proc' && m[2].id === 'paralyzing')![2]; assert.equal(ev.dur, SF.PROC.DEFS.paralyzing.pvp.dur);
  /* Hamstring: the same intents carry the character a quarter less far while it lasts (shared/movement.js s.sl) */
  const { w: w2, a: a2, b: b2 } = setup(); wield(a2, 'scythe');
  let seq = 0; const walk = (wx: World, v: Actor) => { for (let i = 0; i < 5; i++) { v.inputs.push({ s: ++seq, x: 0, y: 1, w: 1, r: false } as any); wx.step(); } };
  const y0 = b2.s.y; walk(w2, b2); const free = Math.abs(b2.s.y - y0);
  (w2 as any).pvpProc(a2, b2, blow(a2, 'hamstring')); assert.ok(b2.s.sl! > b2.s.t!, 'slowed on the movement clock');
  const y1 = b2.s.y; walk(w2, b2); const slow = Math.abs(b2.s.y - y1);
  assert.ok(free > 0 && Math.abs(slow - free * (1 - MV.SLOW)) < free * .05, `a quarter slower (${free} vs ${slow})`);
  assert.equal(w2.selfPayload(b2).sl === undefined, b2.s.sl! <= b2.s.t!, 'the client is told while it lasts');
  /* Stagger */
  const { w: w3, a: a3, b: b3 } = setup(); wield(a3, 'scepter'); b3.sw.ready = false; b3.sw.t = w3.now; const t0 = b3.sw.t;
  (w3 as any).pvpProc(a3, b3, blow(a3, 'stagger')); assert.ok(Math.abs(b3.sw.t - t0 - SF.PROC.DEFS.stagger.pvp.dur) < 1e-9, 'the next swing waits the PvP stagger ' + JSON.stringify([t0, b3.sw]));
});

test('Riposte answers a parried blow between characters, lawfully, and only in reach', () => {
  const { w, out, a, b } = setup(); wield(b, 'sword'); b.ch.skills.parrying = { v: 1000 }; w.lawOf('realm').aggress('Ilse', 'Brann', w.now);
  (w as any).crng = () => 0; const hp0 = a.hp;
  (w as any).pvpRiposte(a, b, { parried: true, parryChance: 1 });
  const ev = out.find(m => m[2].k === 'proc' && m[2].id === 'riposte'); assert.ok(ev, 'the riposte fires'); assert.equal(ev![2].a, b.nid); assert.equal(ev![2].t, a.nid);
  assert.equal(hp0 - a.hp, ev![2].dmg); assert.equal(w.lawOf('realm').notoriety('Brann', w.now), 'innocent', 'answering an aggressor is no crime');
  const { w: w2, out: out2, a: a2, b: b2 } = setup(undefined, 3); wield(b2, 'sword'); (w2 as any).crng = () => 0;
  (w2 as any).pvpRiposte(a2, b2, { parried: true, parryChance: 1 }); assert.ok(!out2.some(m => m[2].k === 'proc' && m[2].id === 'riposte'), 'out of reach');
});

test('Chain Lightning at an innocent bystander is a crime; a Greenhand in the ring is left out', () => {
  const { w, out, a, b } = setup(undefined, 3); const g = join(w, 'Gil', b.s.x, b.s.y + 1, GH.fresh()); w.step();
  hold(w, a, 'magery.49'); assert.equal(w.cast('Ilse', { op: 'release', nid: b.nid }), null);
  steps(w, Math.round(2 / MV.STEP));
  const blast = out.find(m => m[2].k === 'spell' && m[2].id === 'magery.49' && m[2].area !== undefined)!; assert.ok(blast); assert.equal(blast[2].area, 1);
  assert.ok(out.some(m => m[2].k === 'spell' && m[2].id === 'magery.49' && m[2].t === b.nid && m[2].dmg !== undefined));
  assert.ok(!out.some(m => m[2].k === 'spell' && m[2].id === 'magery.49' && m[2].t === g.nid), 'the Greenhand is spared');
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal'); assert.equal(law(out, b, 'attacked').length, 1);
});

test('a cinder flask burst on another character: the whole blast, the thrower\'s attack; a criminal may be bombed lawfully', () => {
  const { w, out, a, b } = setup(undefined, 2); const L = w.lawOf('realm');
  const dmg = 17; (w as any).flasks.push({ by: 'Ilse', nid: a.nid, realm: 'realm', x: b.s.x, y: b.s.y, r: SF.CONSUMABLES.cinder.radius, dmg, at: w.now });
  const hp0 = b.hp; w.step(); assert.equal(hp0 - b.hp, dmg); assert.equal(L.notoriety('Ilse', w.now), 'criminal');
  assert.ok(out.some(m => m[2].k === 'hit' && m[2].why === 'flask' && m[2].t === b.nid && m[2].a === a.nid));
  const { w: w2, b: b2 } = setup(undefined, 2); const L2 = w2.lawOf('realm'); L2.crime('Brann', w2.now, 'test');
  (w2 as any).flasks.push({ by: 'Ilse', nid: 1, realm: 'realm', x: b2.s.x, y: b2.s.y, r: 1, dmg, at: w2.now }); w2.step();
  assert.equal(L2.notoriety('Ilse', w2.now), 'innocent');
  const { w: w3, b: b3 } = setup(GH.fresh(), 2); const hp3 = b3.hp;
  (w3 as any).flasks.push({ by: 'Ilse', nid: 1, realm: 'realm', x: b3.s.x, y: b3.s.y, r: 1, dmg, at: w3.now }); w3.step(); assert.equal(b3.hp, hp3, 'a Greenhand is spared');
});

test('a Wall of Paralysis binds another character who walks in, as the caster\'s attack; a Greenhand walks through', () => {
  const { w, out, a, b, o } = setup(undefined, 3); const g = join(w, 'Gil', o.x + 3, o.y + 1, GH.fresh()); w.step();
  hold(w, a, 'magery.47'); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 3, y: o.y }), null); steps(w, 2);
  const hit = out.find(m => m[2].k === 'fieldhit' && m[2].t === b.nid);
  assert.ok(hit, 'Brann, standing in the wall, is bound'); assert.ok(hit![2].bound > 0); assert.ok(b.rootUntil! > w.now - 1);
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal'); assert.equal(law(out, b, 'attacked').length, 1);
  assert.ok(!out.some(m => m[2].k === 'fieldhit' && m[2].t === g.nid), 'the Greenhand is never touched');
});
