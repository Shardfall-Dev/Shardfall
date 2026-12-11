/* UOR-7 magic loot breadth (docs/design/MAGIC_LOOT.md): durability levels, slayer weapons, charged wands and charged jewellery and
   clothing, a drop table by creature tier, Shardfall's own tier names and the merchant's capped premium; the shared rules
   (src/equipment.js SF.MAGIC_LOOT) and the server's loot, swing and charge use. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadResources } from '../../../server/src/world/gather';
import { loadEconomy } from '../../../server/src/world/economy';
import { rollLoot, stamp, allItems } from '../../../server/src/world/items';
import { chestLoot } from '../../../server/src/world/chests';
import { playerSwing } from '../../../server/src/world/combat';
import { Ledger } from '../../../server/src/world/ledger';
import { inPocket } from '../../../server/src/world/travel';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const SID = '0b6f5c3e-8a1d-4c7e-9f2a-1d2e3f4a5b6c';

function hero(magery = 0) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 40, dex: 20, int: 20, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i)));
  ch.skills.magery.v = magery; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p]));
  const ledger = new Ledger(() => NOON); w.ledger = ledger;
  return { w, out, ledger };
}
const join = (w: World, name: string, x: number, y: number, ch = hero()) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
function openPatch(r: number, from = { x: 700, y: 400 }) {
  for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) { let ok = true; for (let k = 0; k < 24 && ok; k++) { const a = k / 24 * 6.283; for (const d of [r * .33, r * .66, r]) ok = ok && stand(x + Math.cos(a) * d, y + Math.sin(a) * d); } if (ok && stand(x, y)) return { x, y }; }
  throw new Error('no open patch');
}
const steps = (w: World, n: number) => { for (let i = 0; i < n; i++) w.step(); };
const ML = SF.MAGIC_LOOT;
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const withSid = (it: any) => Object.assign(it, { sid: crypto.randomUUID() });

test('rules: Shardfall\'s own tier names, never the old game\'s', () => {
  const all = Object.values(ML.NAMES).flat().join(' ') + ' ' + Object.values(ML.SLAY).map((s: any) => s.n).join(' ');
  for (const old of ['ruin', 'might', 'force', 'power', 'vanquishing', 'accurate', 'defense', 'guarding', 'hardening', 'fortification', 'invulnerability', 'durable', 'substantial', 'massive', 'fortified', 'indestructible', 'slaying'])
    assert.ok(!new RegExp('\\b' + old + '\\b').test(all), old);
  assert.equal(ML.describe({ id: 'broadsword', magic: { k: 'dmg', l: 5, a: 2, d: 1, s: 'dead' } }), 'sturdy, sure, doomwrought, silvered (bane of the restless dead)');
  assert.equal(ML.describe({ id: 'wand', charm: { s: 'magery.18', c: 1, p: 64, l: 2 } }), 'Cinderball, 1 charge');
});

test('rules: rolls are seeded; durability raises the maximum once; a slayer doubles against its family, half again against a boss', () => {
  const a = ML.randomItem(5, seeded(11)), b = ML.randomItem(5, seeded(11));
  delete a.uid; delete b.uid; assert.deepEqual(a, b, 'the same stream makes the same item');
  const it = SF.EQ.make('plate_chest', { origin: 'loot' }), om = it.omax; it.magic = { k: 'def', l: 1, d: 3 }; ML.applyDur(it);
  assert.equal(it.omax, om + Math.round(om * .6)); assert.equal(it.maxc, it.omax); assert.equal(it.cond, it.maxc);
  const w = { id: 'broadsword', magic: { k: 'dmg', l: 1, s: 'dead' } };
  assert.equal(ML.slayMul(w, 'undead', false), 2); assert.equal(ML.slayMul(w, 'undead', true), 1.5); assert.equal(ML.slayMul(w, 'orcs', false), 1); assert.equal(ML.slayMul({ id: 'broadsword' }, 'undead'), 1);
  assert.deepEqual([{ diff: 40 }, { diff: 55 }, { diff: 65 }, { diff: 75 }, { diff: 85 }, { diff: 92 }, { diff: 96 }, { diff: 60, boss: true }].map(ML.tierOf), [0, 1, 2, 3, 4, 5, 6, 6]);
  for (let s = 1; s < 400; s++) { const x = ML.randomItem(1 + s % 5, seeded(s)); assert.ok(x.unid, 'loot is unidentified'); assert.ok(x.magic || ML.charmOf(x), 'always magic: ' + x.id);
    if (x.charm) { assert.ok(x.charm.c >= 5 && x.charm.c <= ML.MAX_CHARGES); assert.ok(x.charm.p >= 52 && x.charm.p <= 100); if (x.id === 'wand') assert.ok(ML.WAND_SPELLS.some((e: any) => e[0] === x.charm.s)); else assert.ok(ML.CHARM_SPELLS.some((e: any) => e[0] === x.charm.s)); } }
});

test('rules: a merchant pays a premium for identified magic, never above x2 with the material, and the plain price unidentified', () => {
  const sword = SF.EQ.make('broadsword', { origin: 'loot' }), plain = SF.sellPrice(sword);
  const best = Object.assign(SF.EQ.make('broadsword', { origin: 'loot' }), { magic: { k: 'dmg', l: 5, a: 5, d: 5, s: 'dead' } });
  assert.equal(SF.sellPrice(best), Math.floor(plain * SF.GEAR_SELL.cap), 'capped at x2');
  assert.equal(SF.sellPrice(Object.assign({}, best, { unid: true })), plain, 'unidentified sells as plain');
  const keen = Object.assign(SF.EQ.make('broadsword', { origin: 'loot' }), { magic: { k: 'dmg', l: 2 } }); assert.equal(SF.sellPrice(keen), Math.floor(plain * 1.2));
  const wand = SF.newItem('wand', 1, { charm: { s: 'magery.05', c: 30, p: 100, l: 5 } }), w0 = SF.newItem('wand', 1, { charm: { s: 'magery.05', c: 0, p: 100, l: 5 } });
  assert.ok(SF.sellPrice(wand) > SF.sellPrice(w0)); assert.ok(SF.sellPrice(wand) <= Math.floor(SF.PRICES.wand * .4 * 2));
});

test('server loot: a boss\'s rare drop is always magic; strong creatures now and then drop one more magic item, weak ones never', () => {
  const boss = DATA.species.sorrow_lich, weak = DATA.species.rat, strong = DATA.species.troll;
  let extra = 0, weakExtra = 0;
  for (let s = 1; s <= 400; s++) {
    const items = rollLoot(SF, boss, seeded(s)); for (const it of items) if ((boss.rare || []).some((r: any) => r[0] === it.id) && ML.roll(it.id, 5, seeded(1))) assert.ok(it.magic || it.charm, 'a boss rare carries magic: ' + it.id);
    extra += rollLoot(SF, strong, seeded(s)).filter((it: any) => it.magic || it.charm).length;
    weakExtra += rollLoot(SF, weak, seeded(s)).filter((it: any) => it.magic || it.charm).length;
  }
  assert.equal(weakExtra, 0); assert.ok(extra > 10 && extra < 80, 'tier 3: about 8 in 100: ' + extra);
  let chest = 0; for (let s = 1; s <= 400; s++) chest += chestLoot(SF, 2, seeded(s)).filter((it: any) => it.charm || it.id === 'wand').length;
  assert.ok(chest > 0, 'third-tier chests hold charged items now and then');
});

test('server swing: a silvered weapon hits the dead twice as hard', () => {
  const ch = hero(), it = withSid(SF.EQ.make('broadsword', { origin: 'loot' })); ch.equip.weapon = it; const d = DATA.species.skeleton;
  const swing = (seed: number) => playerSwing(SF, ch, d, 0, seeded(seed), 0, 'x');
  let seed = 1; it.magic = { k: 'dmg', l: 1 }; while (!swing(seed).hit) seed++;
  const plain = swing(seed); it.magic = { k: 'dmg', l: 1, s: 'dead' }; const silver = swing(seed);
  assert.ok(silver.hit); assert.ok(Math.abs(silver.av! / plain.av! - 2) < .01, plain.av + ' / ' + silver.av);   // (a swing may teach a tenth between the two)
  it.magic = { k: 'dmg', l: 1, s: 'brute' }; assert.ok(Math.abs(swing(seed).av! / plain.av! - 1) < .01, 'another family: no bonus');
});

test('a wand: refused unidentified; one charge, no reagents or mana or Magery; held at its power and released at a creature; journaled', () => {
  const { w, out, ledger } = world(); const o = openPatch(8); const ch = hero(0);
  const wand = withSid(SF.newItem('wand', 1, { material: 'yew', charm: { s: 'magery.05', c: 2, p: 100, l: 5 }, unid: true })); ch.pack.items.push(wand);
  const a = join(w, 'Ilse', o.x, o.y, ch); pop(w).clear(); a.mana = 0; const sp = MG.SPELL['magery.05'];
  assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.05', wand: wand.sid })!, /Identify it first/);
  delete wand.unid;
  assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.12', wand: wand.sid })!, /another spell/);
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.05', wand: wand.sid }), null);
  steps(w, Math.ceil(sp.prep / MV.STEP) + 2);
  assert.ok(a.mg.held, 'held'); assert.equal(a.mg.held!.pow, 100); assert.equal(wand.charm.c, 1, 'one charge spent at the end of the preparation');
  const rows = ledger.takeCharacter('Ilse'); assert.ok(rows.some(r => r.op === 'spell.wand' && r.gold === 0 && r.detail.left === 1 && r.detail.item === wand.sid));
  const c = pop(w).spawnAt(keyOf('grizzly_bear'), o.x + 4, o.y)!; assert.ok(c); out.length = 0;
  assert.equal(w.cast('Ilse', { op: 'release', nid: c.nid }), null); assert.equal(a.mg.held, null);
  assert.ok(out.some(m => m[2].k === 'missile' && m[2].t === c.nid), 'the arrow flies');
  /* a broken preparation costs nothing; the charge stays */
  a.mg.readyAt = 0; assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.05', wand: wand.sid }), null);
  assert.equal(w.cast('Ilse', { op: 'cancel' }), null); assert.equal(a.mg.prep, null); assert.equal(wand.charm.c, 1); assert.ok(a.mana >= 0 && a.mana < 1, 'no mana cost: ' + a.mana);
  wand.charm.c = 0; a.mg.readyAt = 0; assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.05', wand: wand.sid })!, /charges are spent/);
});

test('a charged ring works only worn, and its boon goes off on the wearer at once', () => {
  const { w } = world(); const o = openPatch(6); const ch = hero(0);
  const ring = withSid(SF.EQ.make('ring', { origin: 'loot' })); ring.charm = { s: 'magery.16', c: 3, p: 88, l: 4 }; ch.pack.items.push(ring);
  const a = join(w, 'Ilse', o.x, o.y, ch); pop(w).clear();
  assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.16', wand: ring.sid })!, /Wear it/);
  a.ch.pack.items.splice(a.ch.pack.items.indexOf(ring), 1); a.ch.equip.ring = ring; const str0 = a.ch.str;
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.16', wand: ring.sid }), null);
  steps(w, Math.ceil(MG.SPELL['magery.16'].prep / MV.STEP) + 3);
  assert.equal(ring.charm.c, 2); assert.equal(a.mg.held, null, 'released on the wearer'); assert.equal(a.ch.str, str0 + MG.A(88), 'Giant Strength at the ring\'s power');
});

test('protocol: cast prep may name a wand (an item id), alone', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'cast', p })).ok;
  assert.ok(ok({ op: 'prep', spell: 'magery.05', wand: SID }));
  for (const p of [{ op: 'release', nid: 3, wand: SID }, { op: 'prep', spell: 'magery.05', wand: 'x' }, { op: 'prep', spell: 'magery.05', wand: SID, scroll: true }, { op: 'prep', spell: 'magery.05', wand: SID, tome: SID, entry: 0 }])
    assert.equal(ok(p), false, JSON.stringify(p));
});
