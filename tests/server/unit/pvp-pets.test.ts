/* The PvP law online, part 3c (docs/design/PVP_LAW.md): pets and summons against characters, characters against pets. A pet's or a
   summon's harm is its owner's attack under the law (src/law.js lawSide); harm to a pet is an attack on its owner ("whoever attacks
   you, or your pet"); killing a pet is no murder and leaves no remains; the Greenhand standing holds between owners both ways. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import GH = require('../../../shared/greenhand');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
let n = 0;
function hero(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['magery', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  for (const k of ['magery', 'animaltaming', 'evaluatingintelligence', 'tactics', 'wrestling', 'swordsmanship']) if (ch.skills[k]) ch.skills[k].v = 1000;
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook'); ch.pack.items.push(SF.newItem('spellbook', 1, { spells: ['magery.01', 'magery.12', 'magery.40', 'magery.41', 'magery.46'] }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
function join(w: World, name: string, x: number, y: number, greenhand?: any) {
  const ch = hero(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay', greenhand } as any).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: (w as any).now + 30 }; a.mg.readyAt = 0; };
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
const law = (out: [Actor, string, any][], a: Actor, ph: string) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'law' && m[2].ph === ph).map(m => m[2]);
const ev = (out: [Actor, string, any][], f: (e: any) => boolean) => out.some(m => m[1] === 'combat' && f(m[2]));
/* Brann's tamed bear beside him, and Ilse two metres off; gh: Greenhand standings { brann, ilse } */
function scene(gh: { brann?: any; ilse?: any } = {}) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.onError = (_w, e) => { throw e; }; w.openRealm('realm', false);
  const p = w.population('realm', false)!, s = spawner('bear'); let c: Creature | null = null, b: Actor | null = null, x = 0, y = 0;
  for (let k = 0; k < 60 && !b; k++) {
    x = s.x + (k % 9) - 4; y = s.y + Math.floor(k / 9) - 3;
    if (!p.stand(x, y) || !COL.canStand(T.world, x + 1.5, y) || !COL.canStand(T.world, x, y + 2) || !p.los(x, y, x + 1.5, y) || !p.los(x, y + 2, x + 1.5, y) || p.prot(x, y)) continue;
    c = p.spawnAt(s.key, x, y); b = join(w, 'Brann', x + 1.5, y, gh.brann);
  }
  assert.ok(c && b, 'room for the scene');
  checks(true, () => { assert.equal(w.pet('Brann', { op: 'tame', nid: c!.nid }), null); ticks(w, SF.TAME.time + .2); });
  assert.ok(c!.pet, 'tamed'); w.pet('Brann', { op: 'stay', nid: c!.nid });
  for (const o of [...p.creatures]) if (o !== c) p.banish(o);
  const a = join(w, 'Ilse', x, y + 2, gh.ilse); w.step();
  return { w, out, p, a, b: b!, c: c! };
}

test('striking someone else’s pet is an attack on its owner: a crime against an innocent, a right for the owner; your own pet never', () => {
  const { w, out, a, b, c } = scene();
  assert.match(w.target('Brann', c.nid)!, /your own pet/);
  assert.equal(w.target('Ilse', c.nid), null, 'Ilse may arm on Brann’s bear');
  ticks(w, 4);
  assert.ok(ev(out, e => (e.k === 'hit' || e.k === 'miss') && e.a === a.nid && e.t === c.nid), 'she swings at it');
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal');
  assert.match(law(out, b, 'attacked')[0].msg, /Ilse is attacking your /);
  assert.match(law(out, a, 'crime')[0].msg, /Brann's .* innocent/);
  assert.ok(w.lawOf('realm').rights('Brann', 'Ilse', w.now), 'Brann may fight her back');
  assert.ok(!(b.harm && b.harm.has('Ilse')), 'harm to a pet is no harm to its owner (no murder report)');
});

test('a pet killed by a character is gone: no remains, the owner told, its row dropped; never a murder', () => {
  const { w, out, p, a, b, c } = scene();
  const remains = () => out.filter(m => m[1] === 'actor.enter' && m[2].kind === 'remains').length, r0 = remains();
  (w as any).woundCreature(a, p, c, 9999, 'test');
  assert.ok(c.dead); assert.ok(ev(out, e => e.k === 'pet' && e.ph === 'died' && e.t === c.nid));
  assert.deepEqual(w.petRows(b), []); assert.equal(w.livePets(b).length, 0);
  assert.equal(remains(), r0, 'no remains');
  assert.equal(w.lawOf('realm').counts('Ilse', w.now).long, 0);
});

test('a pet set on a character: the owner’s attack under the law; the harm counts for a murder report; fighting it back is lawful', () => {
  const { w, out, a, b, c } = scene();
  w.pet('Brann', { op: 'follow', nid: c.nid }); ticks(w, .5);
  assert.equal(w.pet('Brann', { op: 'attack', at: a.nid }), null);
  const hp0 = a.hp; ticks(w, 6);
  assert.ok(ev(out, e => (e.k === 'hit' || e.k === 'miss' || e.k === 'parry') && e.a === c.nid && e.t === a.nid), 'the bear goes for Ilse');
  assert.equal(w.lawOf('realm').notoriety('Brann', w.now), 'criminal');
  assert.match(law(out, a, 'attacked')[0].msg, /Brann's .* is attacking you!/);
  assert.match(law(out, b, 'crime')[0].msg, /^Your .* attacks Ilse/);
  assert.ok(a.hp < hp0, 'it wounds her'); assert.ok(a.harm && a.harm.has('Brann'), 'the harm is Brann’s');
  assert.equal(w.target('Ilse', c.nid), null); ticks(w, 3);
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'innocent', 'she fights the bear back lawfully');
  a.hp = 1; ticks(w, 6);
  if (a.ghost) { const d = out.find(m => m[1] === 'combat' && m[2].k === 'death' && m[2].t === a.nid)![2]; assert.equal(d.bp, 1, 'slain by a person'); }
});

test('a pet set on another’s pet attacks its owner; the Greenhand standing holds both ways', () => {
  const { w, out, a, b, c } = scene();
  checks(true, () => {
    const s = spawner('bear'), p = w.population('realm')!, d = p.spawnAt(s.key, a.s.x + .5, a.s.y + .5)!; assert.ok(d);
    assert.equal(w.pet('Ilse', { op: 'tame', nid: d.nid }), null); ticks(w, SF.TAME.time + .2); assert.ok(d.pet);
    assert.equal(w.pet('Ilse', { op: 'attack', at: c.nid }), null, 'Ilse sets her bear on Brann’s');
    ticks(w, 6);
    assert.ok(ev(out, e => (e.k === 'hit' || e.k === 'miss') && e.a === d.nid && e.t === c.nid));
    assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal');
    assert.ok(law(out, b, 'attacked').some(e => /attacking your/.test(e.msg)));
  });
  const g = scene({ ilse: GH.fresh() });
  assert.ok(w !== g.w);
  assert.match(g.w.target('Ilse', g.c.nid)!, /./, 'a Greenhand harms nobody’s pet');
  assert.match(g.w.pet('Brann', { op: 'attack', at: g.a.nid })!, /./, 'nobody sets a pet on a Greenhand');
  const h = scene({ brann: GH.fresh() });
  assert.match(h.w.target('Ilse', h.c.nid)!, /./, 'a Greenhand’s pet is never harmed by another');
  assert.match(h.w.pet('Brann', { op: 'attack', at: h.a.nid })!, /./, 'a Greenhand’s pet harms no one');
});

test('a harmful spell at someone else’s pet is an attack on its owner; an area spares your own pets and catches another’s', () => {
  const { w, out, a, b, c } = scene();
  holdNow(w, a, 'magery.12'); assert.equal(w.cast('Ilse', { op: 'release', nid: c.nid }), null, 'Ilse curses Brann’s bear');
  ticks(w, 1);
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal');
  assert.ok(law(out, b, 'attacked').length);
  holdNow(w, b, 'magery.46'); assert.equal(w.cast('Brann', { op: 'release', nid: c.nid }), null);
  const e = out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === 'magery.46' && !m[2].ph).at(-1)![2];
  assert.ok(!e.hexed.includes(c.nid), 'Mass Malison spares its caster’s own pet');
  assert.ok(e.hexed.includes(a.nid), 'and catches Ilse, lawfully: she is a criminal');
  assert.equal(w.lawOf('realm').notoriety('Brann', w.now), 'innocent');
});

test('another’s summon may be banished (an attack on its caster); a Greenhand is never a wild summon’s victim', () => {
  const { w, out, a, b } = scene();
  holdNow(w, b, 'magery.40'); assert.equal(w.cast('Brann', { op: 'release', x: b.s.x, y: b.s.y + 1 }), null);
  const s = w.livePets(b).find(o => o.summon)!; assert.ok(s, 'Call Creature');
  holdNow(w, a, 'magery.41'); assert.equal(w.cast('Ilse', { op: 'release', nid: s.nid }), null);
  assert.equal(w.lawOf('realm').notoriety('Ilse', w.now), 'criminal', 'banishing an innocent’s summon is a crime');
  assert.ok(law(out, b, 'attacked').length);
  const g = scene({ ilse: GH.fresh() });
  const m = (g.w as any).conjuredMay.bind(g.w), fake = { pet: { owner: 'Brann' }, realmId: 'realm', kind: 'creature', nid: 1 } as any;
  assert.equal(m(fake, g.a), false, 'a Greenhand is never picked by another’s summon'); assert.equal(m(fake, g.b), true, 'its own caster is');
});

test('a pack at one character: every pet strikes, and together they do about what the hardest hitter does alone', () => {
  const run = (both: boolean) => {
    const { w, out, p, a, b, c } = scene();
    ticks(w, 10.5);
    const rat = p.spawnAt(spawner('rat').key, b.s.x + .5, b.s.y + .5)!; assert.ok(rat);
    checks(true, () => { assert.equal(w.pet('Brann', { op: 'tame', nid: rat.nid }), null); ticks(w, SF.TAME.time + .2); }); assert.ok(rat.pet);
    w.pet('Brann', { op: 'follow', nid: c.nid }); w.pet('Brann', { op: both ? 'follow' : 'stay', nid: rat.nid }); ticks(w, .5);
    assert.equal(w.pet('Brann', both ? { op: 'attack', at: a.nid } : { op: 'attack', at: a.nid, nid: c.nid }), null);
    a.hp = 1e6; ticks(w, 3); out.length = 0; const hp0 = a.hp; ticks(w, 600);
    const by = (nid: number) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].a === nid && m[2].t === a.nid && ['hit', 'miss', 'parry'].includes(m[2].k)).length;
    return { lost: hp0 - a.hp, bear: by(c.nid), rat: by(rat.nid) };
  };
  const alone = run(false), pack = run(true);
  assert.equal(alone.rat, 0, 'only the bear was sent'); assert.ok(pack.rat > 100 && pack.bear > 100, 'both strike');
  assert.ok(pack.lost > alone.lost * .75 && pack.lost < alone.lost * 1.25, `pack ${pack.lost} against ${alone.lost}`);
});

test('a pack breaks a preparation as one attacker: only its hardest hitter’s blows do; a tamed bear finds the joints of plate', () => {
  const { w, a, b, c } = scene(); a.hp = 1e6;
  const tried = (lead: boolean) => { let broke = 0; for (let i = 0; i < 60; i++) { a.mg.prep = { id: 'magery.12', scroll: false, t0: 0, t1: 1e12, x0: a.s.x, y0: a.s.y, mp: 4 } as any; (w as any).creatureHits(c, a.nid, undefined, 0, b, { share: 1, lead }); if (!a.mg.prep) broke++; } a.mg.prep = null; return broke; };
  assert.equal(tried(false), 0); assert.ok(tried(true) > 5);
  const gaps = (World as any).PET_GAP; assert.deepEqual(Object.keys(gaps).sort(), ['alligator', 'bear', 'black_bear', 'grizzly_bear']);
  assert.ok(SF.mitigate(30, { armorAR: 40, gap: gaps.bear, player: true }, () => .99).final >= Math.round(30 * gaps.bear / 2), 'armour takes at most the rest of the blow');
});
