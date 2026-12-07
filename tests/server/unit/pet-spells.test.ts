/* MP-05-07c the friendly spells on pets online, on the offline game's rules (src/magic.js isLiving / TGT_TEXT 'friend': yourself,
   a pet or a creature; effectOn heal, cleanse, stat_bonus, armor_boon; area_armor_boon livingNear(e.kind !== 'mon'); game.js
   fighter magicArmor on any creature, monAcc / monRaw on kind 'mon' only). docs/server/PETS.md "Spells on pets" */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS, type Creature } from '../../../server/src/world/creatures';
import { beastBlow } from '../../../server/src/world/pets';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
const BOOK = ['magery.01', 'magery.04', 'magery.11', 'magery.15', 'magery.16', 'magery.25', 'magery.26', 'magery.29', 'magery.46'];
let n = 0;
function tamerMage(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['magery', 20]], town: 'quay' });
  const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.skills.magery.v = 1000; ch.skills.animaltaming.v = 1000; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook'); ch.pack.items.push(SF.newItem('spellbook', 1, { spells: BOOK }));
  for (const r of REGS) ch.pack.items.push(SF.newItem(r, 10));
  return ch;
}
function join(w: World, name: string, x: number, y: number) {
  const ch = tamerMage(name);
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const fixRng = (w: World, v: number) => { (w as any).crng = () => v; };
const holdNow = (w: World, a: Actor, id: string) => { a.mg.held = { id, scroll: false, until: (w as any).now + 30 }; a.mg.readyAt = 0; };
const spellEv = (out: [Actor, string, any][], id: string) => out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === id && !m[2].ph).map(m => m[2]);
const checks = (ok: boolean, run: () => void) => { const orig = SF.SK.check; SF.SK.check = () => ({ success: ok, learn: null }); try { run(); } finally { SF.SK.check = orig; } };
const spawner = (type: string) => DATA.spawners.find(s => s.type === type && !/^(sm|fx|mimic|pet):/.test(s.key))!;
/* a tamed pet of the kind beside its owner (Dorna) */
function tamed(type: string) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 } });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  const p = w.population('realm', false)!, s = spawner(type); let c: Creature | null = null, a: Actor | null = null;
  for (let k = 0; k < 40 && !a; k++) {
    const x = s.x + (k % 7) - 3, y = s.y + Math.floor(k / 7) - 3;
    if (!p.stand(x, y) || !COL.canStand(T.world, x + 1.5, y) || !p.los(x, y, x + 1.5, y)) continue;
    c = p.spawnAt(s.key, x, y); a = join(w, 'Dorna', x + 1.5, y);
  }
  assert.ok(c && a, 'room for the scene');
  checks(true, () => { assert.equal(w.pet(a!.characterId, { op: 'tame', nid: c!.nid }), null); ticks(w, SF.TAME.time + .2); });
  assert.ok(c!.pet, 'tamed'); w.pet(a!.characterId, { op: 'stay', nid: c!.nid });
  return { w, out, p, a: a!, c: c! };
}

test('Lesser and Greater Mend heal a pet, up to its most; anyone may mend it', () => {
  const { w, out, a, c } = tamed('bear');
  c.hp = 10; holdNow(w, a, 'magery.04');
  assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null); assert.equal(a.mg.held, null);
  const m = out.filter(o => o[1] === 'combat' && o[2].k === 'mend' && o[2].t === c.nid).at(-1)![2];
  assert.ok(m.amt > 0 && c.hp === 10 + m.amt, 'healed ' + m.amt); assert.equal(m.hp, c.hp); assert.equal(m.max, c.max);
  c.hp = c.max - 1; holdNow(w, a, 'magery.29'); w.cast(a.characterId, { op: 'release', nid: c.nid }); assert.equal(c.hp, c.max, 'never above its most');
  const b = join(w, 'Brann', a.s.x, a.s.y + 1); c.hp = 10; holdNow(w, b, 'magery.04');
  assert.equal(w.cast('Brann', { op: 'release', nid: c.nid }), null, 'another character may mend it'); assert.ok(c.hp > 10);
  assert.equal(c.pet!.owner, 'Dorna', 'still Dorna\'s');
});

test('Cure Venom cures a poisoned pet; Circle of Cure takes it in too', () => {
  const { w, out, a, c } = tamed('bear');
  c.poison = { tier: 1, ticks: 5, next: 1e9, src: 0 }; (w as any).venomed.add(c); fixRng(w, .01); holdNow(w, a, 'magery.11');
  assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null);
  assert.equal(c.poison, undefined); assert.equal(spellEv(out, 'magery.11').at(-1).cure, 'ok');
  c.poison = { tier: 1, ticks: 5, next: 1e9, src: 0 }; holdNow(w, a, 'magery.25');
  assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null, 'a pet is an anchor');
  assert.equal(c.poison, undefined); assert.ok(spellEv(out, 'magery.25').at(-1).cured.includes(c.nid));
});

test('boons and Ward of Protection on a pet; the ward softens the blows it takes, as offline', () => {
  const { w, out, a, c, p } = tamed('bear');
  holdNow(w, a, 'magery.16'); assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null);
  const s = spellEv(out, 'magery.16').at(-1); assert.equal(s.t, c.nid); assert.deepEqual(s.stat, ['str']); assert.ok(s.amt > 0);
  assert.ok(c.mg && c.mg.mods && c.mg.mods.str, 'the boon is on the pet');
  holdNow(w, a, 'magery.15'); assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null);
  const v = spellEv(out, 'magery.15').at(-1); assert.ok(v.armor > 0); assert.equal(c.mg!.armor!.v, v.armor); assert.ok(c.mg!.armor!.until > p.now);
  /* the same dice with and without the ward: the ward takes off */
  const wolf = DATA.species.wolf || DATA.species.hound, roll = () => { let s = 7; return () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; }; };
  let bare = 0, warded = 0; const r1 = roll(), r2 = roll();
  for (let i = 0; i < 400; i++) { bare += beastBlow(SF, wolf, c.d, r1).dmg; warded += beastBlow(SF, wolf, c.d, r2, { ar: v.armor }).dmg; }
  assert.ok(warded < bare, `warded ${warded} < bare ${bare}`);
  const hexed = beastBlow(SF, wolf, c.d, roll(), { acc: -100 }); assert.equal(hexed.hit, false, 'a dexterity hex on the striker spoils its aim');
});

test('Circle of Protection wards the pets inside with the characters; your own hostile spells never reach your pet', () => {
  const { w, out, a, c } = tamed('bear');
  holdNow(w, a, 'magery.26'); assert.equal(w.cast(a.characterId, { op: 'release', nid: a.nid }), null);
  const e = spellEv(out, 'magery.26').at(-1); assert.ok(e.warded.includes(a.nid) && e.warded.includes(c.nid), JSON.stringify(e.warded));
  assert.ok(c.mg!.armor!.v > 0);
  holdNow(w, a, 'magery.01'); assert.match(w.cast(a.characterId, { op: 'release', nid: c.nid })!, /cannot be cast on your own pet/); assert.ok(a.mg.held, 'still held');
  a.mg.held = null; holdNow(w, a, 'magery.46'); assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null, 'Mass Malison may be centred on it');
  assert.ok(!spellEv(out, 'magery.46').at(-1).hexed.includes(c.nid), 'but leaves the pet alone'); assert.equal(c.mg!.mods?.str?.neg, undefined);
});
