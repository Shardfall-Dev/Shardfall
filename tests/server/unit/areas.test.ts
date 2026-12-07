/* MP-05-06b, the areas online (server/src/world/magic.ts areaBases, World.areaSpell / landArea): Chain Lightning and Meteor Shower
   (magic.js areaPool: one pool after the impact delay, split by MG.splitPool among the creatures within the radius of the anchor and in
   its sight) and Earthshaker (area_percent_hit: half of each creature's current hit points within 8 m of the caster). Other
   characters inside are left out until the PvP contract (MP-07-00). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { ONLINE_EFFECTS, areaBases } from '../../../server/src/world/magic';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const lcg = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const AREAS = ['magery.49', 'magery.55', 'magery.57'];
function mage(spells: string[] = AREAS, magery = 1000) {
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
function join(w: World, name: string, x: number, y: number, ch = mage(), mana = 100) {
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana, bound: 'quay' }).actor;
}
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const mine = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const phase = (out: [Actor, string, any][], who: Actor, ph: string) => mine(out, who).find(e => e.k === 'spell' && e.ph === ph);
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
const spells = (out: [Actor, string, any][], id: string) => { const seen = new Set<any>(); return out.map(m => m[2]).filter(e => e.k === 'spell' && e.id === id && !e.ph && !seen.has(e) && (seen.add(e), true)); };
function bear(w: World, x: number, y: number, hp = 400) { const c = pop(w).spawnAt(keyOf('grizzly_bear'), x, y)!; assert.ok(c); c.hp = c.max = hp; c.ward = 0; return c; }
const flight = (id: string) => Math.ceil(MG.SPELL[id].delay / MV.STEP) + 1;

test('the areas are online: Chain Lightning, Meteor Shower and Earthshaker prepare and are held like any other spell', () => {
  for (const id of AREAS) assert.ok(ONLINE_EFFECTS.has(MG.SPELL[id].effect), id);
  const { w, out } = world(); const o = openPatch(6); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.55' }), null);
  steps(w, Math.ceil(MG.SPELL['magery.55'].prep / MV.STEP) + 1);
  assert.ok(phase(out, a, 'held') || phase(out, a, 'fizzle'), 'Meteor Shower ends its preparation');
  assert.ok(a.mana < 100 - MG.SPELL['magery.55'].mp + 2, 'the mana was spent at preparation');
});

test('areaBases: the pool is split in whole shares, the remainder to the nearest, and nothing is rolled for nobody', () => {
  const sp = MG.SPELL['magery.49'], rng = lcg(3);
  for (let n = 1; n <= 5; n++) {
    const vs = Array.from({ length: n }, (_, i) => ({ nid: 10 + i, dist: n - i, hp: 50 }));
    const { pool, base } = areaBases(SF, sp, 100, vs, rng);
    assert.ok(pool >= 6 && pool <= 48, 'a 6d8 pool');
    const shares = vs.map(v => base.get(v.nid)!); assert.equal(shares.reduce((s, x) => s + x, 0), pool, 'the shares add up to the pool');
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
    const near = vs.slice().sort((a, b) => a.dist - b.dist); for (let i = 1; i < n; i++) assert.ok(base.get(near[i - 1].nid)! >= base.get(near[i].nid)!, 'the nearer never gets less');
  }
  assert.deepEqual(areaBases(SF, sp, 100, [], rng), { pool: 0, base: new Map() });
  const eq = areaBases(SF, MG.SPELL['magery.57'], 100, [{ nid: 1, dist: 1, hp: 91 }, { nid: 2, dist: 3, hp: 1 }], rng);
  assert.equal(eq.base.get(1), 45); assert.equal(eq.base.get(2), 0); assert.equal(eq.pool, 0, 'Earthshaker has no pool');
});

test('Chain Lightning anchored on a creature: after the impact delay the pool falls on everyone in the 2 m ring, another character too (the PvP law), never the caster', () => {
  const { w, out } = world(); const o = openPatch(10); const a = join(w, 'Ilse', o.x, o.y); const b = join(w, 'Brann', o.x + 5, o.y + 1.2, mage()); pop(w).clear();
  const c1 = bear(w, o.x + 5, o.y), c2 = bear(w, o.x + 5.8, o.y), c3 = bear(w, o.x + 5, o.y - 1), far = bear(w, o.x + 5, o.y + 6);
  const hp0 = new Map([c1, c2, c3, far].map(c => [c, c.hp]));
  holdNow(w, a, 'magery.49'); assert.equal(w.cast('Ilse', { op: 'release', nid: c1.nid }), null);
  const warn = out.map(m => m[2]).find(e => e.k === 'missile' && e.id === 'magery.49')!; assert.ok(warn, 'everyone in view sees the warning ring');
  assert.equal(warn.r, 2); assert.equal(warn.flight, 1); assert.ok(Math.abs(warn.x - c1.s.x) < .02);
  assert.equal(spells(out, 'magery.49').length, 0, 'nothing lands before the impact delay');
  steps(w, flight('magery.49'));
  const ev = spells(out, 'magery.49'), blast = ev.find(e => e.area !== undefined)!;
  assert.ok(blast); assert.equal(blast.area, 4, 'three creatures and Brann in the ring'); assert.ok(blast.pool >= 6 && blast.pool <= 48);
  const hits = ev.filter(e => e.area === undefined); assert.deepEqual(new Set(hits.map(e => e.t)), new Set([c1.nid, c2.nid, c3.nid, b.nid]));
  for (const e of hits) assert.ok(e.dmg <= Math.ceil(blast.pool / 3) * 2, 'a share, not the whole pool');
  assert.equal(far.hp, hp0.get(far), 'the bear 6 m off is outside'); assert.ok(!ev.some(e => e.t === a.nid), 'never the caster');
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal', 'an innocent caught in the area: a crime (the PvP law, part 3b)');
  for (const c of [c1, c2, c3]) assert.ok(c.hp < hp0.get(c)! || hits.find(e => e.t === c.nid)!.dmg === 0, 'each share is taken from its hit points');
  assert.equal(Math.ceil(b.hp), Math.max(0, hits.find(e => e.t === b.nid)!.hp), "Brann's share is taken from his hit points");
  assert.ok(a.lastCombat > 0);
});

test('the centre is fixed at release; a pool over empty ground is lost', () => {
  const { w, out } = world(); const o = openPatch(10); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const c = bear(w, o.x + 4, o.y); const hp0 = c.hp;
  holdNow(w, a, 'magery.55'); assert.equal(w.cast('Ilse', { op: 'release', nid: c.nid }), null);
  c.s.x = c.home.x = o.x + 8;   // it leaves the ring before the meteors fall
  steps(w, flight('magery.55'));
  const blast = spells(out, 'magery.55').find(e => e.area !== undefined)!; assert.equal(blast.area, 0); assert.equal(blast.pool, undefined);
  assert.equal(c.hp, hp0);
  out.length = 0; holdNow(w, a, 'magery.55'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null, 'yourself as the anchor');
  steps(w, flight('magery.55')); assert.equal(spells(out, 'magery.55').find(e => e.area !== undefined)!.area, 0, 'the caster is never a victim');
});

test('Earthshaker: centred on the caster, half of each creature’s current hit points within 8 m and in sight; the caster untouched', () => {
  const { w, out } = world(); const o = openPatch(12); const a = join(w, 'Ilse', o.x, o.y); pop(w).clear();
  const near = bear(w, o.x + 3, o.y, 301), edge = bear(w, o.x, o.y + 6.5, 120), weak = bear(w, o.x - 2, o.y, 1), far = bear(w, o.x + 12, o.y, 200);
  holdNow(w, a, 'magery.57');
  assert.match(w.cast('Ilse', { op: 'release', nid: near.nid })!, /centred on yourself/); assert.ok(a.mg.held, 'a refusal keeps the spell held');
  assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
  steps(w, flight('magery.57'));
  const ev = spells(out, 'magery.57'), blast = ev.find(e => e.area !== undefined)!; assert.equal(blast.area, 3); assert.equal(blast.r, 8);
  const dmg = (c: any) => ev.find(e => e.t === c.nid && e.area === undefined)!.dmg;
  assert.equal(dmg(near), 150); assert.equal(dmg(edge), 60); assert.equal(dmg(weak), 0, 'one hit point halves to nothing');
  assert.equal(near.hp, 151); assert.equal(edge.hp, 60); assert.equal(far.hp, 200, '12 m off is outside');
  assert.ok(!ev.some(e => e.t === a.nid && e.area === undefined), 'the caster is untouched');
  assert.equal(blast.pool, undefined, 'no pool: each victim loses half of its own');
});
