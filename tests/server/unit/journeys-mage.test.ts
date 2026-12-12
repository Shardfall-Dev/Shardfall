/* QA-W2 gameplay journey, a mage online (Grand QA, issue #434). One player's path through the same World commands the gateway
   calls: buy a spellbook, scrolls, reagents and a rune at the shops (w.counter), learn the scrolls (w.item learn), precast and
   hold (w.cast prep / release, MG.HOLD, a weapon swing never breaks the hold), cast a spell of every circle the server supports
   (damage, heal, boon, hex, area, field, Mark Rune and Rune Recall), refusals that take nothing, meditate for mana, and Magery
   rising from use. Each step checks the one before: mana and reagents spent exactly, gold and items conserved, and the mage can
   still walk afterwards. Circles 5 to 8 sell in no town shop (ECO.shops carries scrolls 01 to 40 only to apothecary / mage /
   outlaw posts, and no outlaw post is exported), so those scrolls enter as loot (test setup, said where). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy, ECONOMY } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { manaRegen } from '../../../server/src/world/magic';
import { allItems } from '../../../server/src/world/items';
import { inPocket } from '../../../server/src/world/travel';
import { World, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
const REGS = ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash'];
let n = 0;
function newMage(magery: number) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 25, dex: 15, int: 40, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map((i: any) => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.skills.magery.v = magery; ch.skills.meditation.v = 600; ch.skills.evaluatingintelligence.v = 600; ch.int = 100; ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' };
  ch.equip.weapon = null; ch.equip.shield = null;
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook');   // she buys her own book
  return ch;
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + 3 * 300_000), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y) && !inPocket(RES.pockets, Math.floor(x), Math.floor(y));
const far = (x: number, y: number) => T.shrines.every(s => Math.hypot(s.x - x, s.y - y) > 4);
function openPatch(r: number, from = { x: 700, y: 400 }) {
  for (let y = from.y; y < 1400; y += 7) for (let x = from.x; x < 2300; x += 9) {
    if (!far(x, y)) continue; let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = stand(x + dx + .5, y + dy + .5);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open patch');
}
const keeper = (w: World, name: string) => [...w.keepers.values()].find(k => k.post.name === name)!;
const moveTo = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
/* walk to a shop counter: stand beside the keeper, within the counter's reach (the walk itself is the movement suite's) */
function toShop(w: World, a: Actor, who: string) {
  w.placeKeepers('realm'); const k = keeper(w, who); const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; assert.ok(p, 'room beside ' + who);
  moveTo(w, a, p.x, p.y); assert.ok(Math.hypot(a.s.x - k.s.x, a.s.y - k.s.y) <= ECO.reach, who + ' within reach'); return k;
}
function join(w: World, name: string, x: number, y: number, ch: any) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, mana: SF.maxMana(ch), bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
/* the dice: a low roll always succeeds at the skill check, a high one always fizzles (the fizzle step shows the cost) */
const luck = (w: World, v: number) => { (w as any).crng = () => v; (w as any).rng = () => v; };
const pop = (w: World) => w.populations.get('realm')!;
const keyOf = (type: string) => DATA.spawners.find(o => o.type === type)!.key;
const steps = (w: World, k: number) => { for (let i = 0; i < k; i++) w.step(); };
const ticks = (w: World, s: number) => steps(w, Math.round(s / MV.STEP));
const count = (a: Actor, id: string) => SF.count(a.ch.pack, id);
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
const units = (a: Actor) => { const m: Record<string, number> = {}; for (const it of allItems(a.ch)) m[it.id] = (m[it.id] || 0) + it.qty; return m; };
const diff = (b: Record<string, number>, c: Record<string, number>) => { const d: Record<string, number> = {}; for (const k of new Set([...Object.keys(b), ...Object.keys(c)])) if ((b[k] || 0) !== (c[k] || 0)) d[k] = (c[k] || 0) - (b[k] || 0); return d; };
const mine = (out: [Actor, string, any][], who: Actor) => out.filter(m => m[0] === who && m[1] === 'combat').map(m => m[2]);
const phase = (out: [Actor, string, any][], who: Actor, ph: string, id?: string) => mine(out, who).filter(e => e.k === 'spell' && e.ph === ph && (!id || e.id === id)).at(-1);
let seq = 0;
/* the mage can still walk: a real input stream moves her */
function canWalk(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y; let moved = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let i = 0; i < 12; i++) { w.input(a.characterId, [{ s: seq++, x: dx, y: dy, w: 1, r: false }]); w.step(); } moved = Math.hypot(a.s.x - x0, a.s.y - y0); if (moved > .3) break; }
  return moved > .3;
}
/* a real cast: prep, wait for the preparation, check mana at once and reagents when it ends; returns after the spell is held */
function prepare(w: World, out: [Actor, string, any][], a: Actor, id: string, scroll = false) {
  const sp = MG.SPELL[id]; const m0 = a.mana, before = units(a);
  assert.equal(w.cast(a.characterId, { op: 'prep', spell: id, scroll: scroll || undefined }), null, id + ' prepares');
  assert.equal(a.mana, m0 - sp.mp, id + ': the mana is spent at once, exactly'); assert.deepEqual(diff(before, units(a)), {}, id + ': nothing else is taken until the preparation ends');
  steps(w, Math.ceil(sp.prep / MV.STEP) + 1);
  const want: Record<string, number> = {}; for (const r of (scroll ? [sp.scroll] : sp.regs)) want[r] = -1;
  assert.deepEqual(diff(before, units(a)), want, id + ': exactly one of each reagent (or the scroll) was used; ' + JSON.stringify(mine(out, a).slice(-4)));
  assert.ok(phase(out, a, 'held', id), id + ' is held: ' + JSON.stringify(mine(out, a).slice(-4))); assert.equal(a.mg.held!.id, id); assert.ok(a.mana >= m0 - sp.mp && a.mana <= SF.maxMana(a.ch));
  return sp;
}
/* release a held spell at a creature and see where it lands: the creature's hp falls by exactly what the event says */
function land(w: World, out: [Actor, string, any][], a: Actor, sp: any, c: any) {
  const hp0 = c.hp; out.length = 0; assert.equal(w.cast(a.characterId, { op: 'release', nid: c.nid }), null, sp.n + ' released'); assert.equal(a.mg.held, null);
  ticks(w, (sp.delay || 0) + 1.5); const hits = out.filter(m => m[2].k === 'spell' && !m[2].ph && m[2].id === sp.id && m[2].t === c.nid || m[2].k === 'spell' && !m[2].ph && m[2].t === c.nid);
  assert.ok(hits.length >= 1, sp.n + ' lands: ' + JSON.stringify(out.map(m => m[2]).slice(-5))); return { hp0, dmg: hp0 - c.hp, ev: hits };
}
const SPELLBOOK = (a: Actor) => a.ch.pack.items.find((i: any) => i.id === 'spellbook');

test('journey: a mage buys, learns, precasts and casts through every circle online', async (t) => {
  const { w, out } = world(); const trades: any[] = []; w.onTrade = tr => trades.push(tr); const o = openPatch(9); const ch = newMage(300);
  /* she starts with 9000 gold in the pack (a purse of savings); the world holds no creatures near her */
  SF.addItem(ch.pack, SF.newItem('gold', 9000));
  const a = join(w, 'Ilse', o.x, o.y, ch); pop(w).clear(); w.placeKeepers('realm'); luck(w, .01);
  const gold0 = gold(a);
  let spent = 0;
  const buy = (who: string, def: string, qty = 1) => {
    const k = keeper(w, who), g = gold(a), c = count(a, def), before = units(a), t0 = trades.length;
    assert.equal(w.counter('Ilse', { op: 'buy', at: k.nid, itemDef: def, qty }), null, `buy ${qty} ${def}`);
    const price = g - gold(a);   // the living market's price (the shelf moves with demand), recorded by the trade journal to the gold piece
    assert.equal(trades.length, t0 + 1); assert.equal(trades[t0].gold, -price, def + ': the journal and the purse agree');
    assert.ok(price >= SF.PRICES[def] * qty * .5 && price <= SF.PRICES[def] * qty * 3, `${def} x${qty} cost ${price}, list ${SF.PRICES[def] * qty}`); assert.equal(count(a, def), c + qty);
    assert.deepEqual(diff(before, units(a)), { gold: -price, [def]: qty }, 'nothing else changed'); spent += price;
  };

  await t.test('at Magister Orrin: a spellbook and scrolls of circles 1 to 4 (scrolls are what teach spells)', () => {
    const k = toShop(w, a, 'Magister Orrin'); assert.equal(w.counter('Ilse', { op: 'open', at: k.nid }), null);
    const shown = out.filter(m => m[0] === a && m[1] === 'counter').at(-1)![2]; assert.equal(shown.kind, 'shop');
    for (const id of ['scroll.05', 'scroll.04', 'scroll.16', 'scroll.18', 'scroll.29', 'scroll.30', 'scroll.32', 'spellbook']) assert.ok(shown.stock.some((s: any) => s.itemDef === id), id + ' on the shelf');
    buy('Magister Orrin', 'spellbook');
    for (const id of ['scroll.05', 'scroll.04', 'scroll.16', 'scroll.18', 'scroll.29', 'scroll.30', 'scroll.32']) buy('Magister Orrin', id);
    buy('Magister Orrin', 'scroll.05');   // a spare Arcane Arrow, to cast from the scroll later
    /* refusals take nothing: a scroll the shop does not sell, a purse too small */
    const before = units(a), g = gold(a);
    assert.match(w.counter('Ilse', { op: 'buy', at: k.nid, itemDef: 'scroll.57' })!, /not for sale here/);
    assert.match(w.counter('Ilse', { op: 'buy', at: k.nid, itemDef: 'plate_chest' })!, /not for sale here/);
    assert.deepEqual(diff(before, units(a)), {}); assert.equal(gold(a), g);
    assert.ok(canWalk(w, a), 'still free to walk');
  });

  await t.test('at the reagent seller and the apothecary: reagents for the circles, and a rune to mark', () => {
    toShop(w, a, 'Nettle, reagent seller');
    for (const r of REGS) buy('Nettle, reagent seller', r, 12);
    for (const r of ['garlic', 'ginseng', 'mandrake_root', 'spider_silk']) buy('Nettle, reagent seller', r, 40);   // for the practice casts below
    toShop(w, a, 'Sorrel, apothecary'); buy('Sorrel, apothecary', 'rune');
    assert.equal(gold(a), gold0 - spent, 'every gold piece went to a shop, none vanished'); assert.ok(spent > 0);
    assert.ok(canWalk(w, a));
  });

  await t.test('refusals before learning: a spell not in the book, nothing is spent', () => {
    moveTo(w, a, o.x, o.y); const before = units(a), m0 = a.mana;
    assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.05' })!, /not in your spellbook/);
    assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.99' })!, /not in any book/);
    assert.equal(a.mana, m0); assert.deepEqual(diff(before, units(a)), {}); assert.equal(a.mg.prep, null);
    assert.match(w.cast('Ilse', { op: 'release', nid: a.nid })!, /No spell is held/);
  });

  await t.test('learn the scrolls into the book: each is used up, twice is refused, the book keeps the spells', () => {
    const book = SPELLBOOK(a); assert.ok(book);
    for (const id of ['magery.05', 'magery.04', 'magery.16', 'magery.18', 'magery.29', 'magery.30', 'magery.32']) {
      const sp = MG.SPELL[id], sc = a.ch.pack.items.find((i: any) => i.id === sp.scroll), c0 = count(a, sp.scroll);
      assert.ok(sc, 'the scroll of ' + sp.n); assert.equal(w.item('Ilse', { op: 'learn', item: sc.sid }), null, 'learn ' + sp.n);
      assert.ok(book.spells.includes(id)); assert.equal(count(a, sp.scroll), c0 - 1, 'one scroll used up');
    }
    assert.equal(count(a, 'scroll.05'), 1, 'the spare Arcane Arrow scroll is kept');
    const sc = a.ch.pack.items.find((i: any) => i.id === 'scroll.05');
    assert.equal(w.item('Ilse', { op: 'learn', item: sc.sid }), 'Arcane Arrow is already in your book.'); assert.equal(count(a, 'scroll.05'), 1, 'a refusal takes nothing');
    /* circles 5 to 8 are not sold in a shop: loot scrolls (test setup), learned the same way */
    const loot = ['magery.37', 'magery.39', 'magery.42', 'magery.45', 'magery.49', 'magery.50', 'magery.57'];
    for (const id of loot) { const s = SF.newItem(MG.SPELL[id].scroll, 1); a.ch.pack.items.push(s); }
    w.inventoryChanged(a, false);
    for (const id of loot) { const sp = MG.SPELL[id], s = a.ch.pack.items.find((i: any) => i.id === sp.scroll); assert.equal(w.item('Ilse', { op: 'learn', item: s.sid }), null, 'learn ' + sp.n); }
    assert.deepEqual(MG.bookSpells(a.ch.pack).size, 14); assert.equal(count(a, 'scroll.57'), 0);
    assert.ok(canWalk(w, a));
  });

  await t.test('failure cases refuse cleanly: low Magery, no reagents, no mana; nothing is consumed', () => {
    moveTo(w, a, o.x, o.y); const before = units(a), m0 = a.mana;
    assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.37' })!, /needs Magery 36\.1/, 'Mindburst is beyond Magery 30');
    assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.57' })!, /needs Magery 80\.1/);
    assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.37', scroll: true })!, /no scroll/);
    assert.equal(a.mana, m0); assert.deepEqual(diff(before, units(a)), {});
    /* no reagents: set the ones she needs aside (a person who dropped them) and try */
    const keep = a.ch.pack.items.filter((i: any) => i.id === 'black_pearl'); a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'black_pearl'); w.inventoryChanged(a, false);
    const b2 = units(a);
    assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.05' }), 'Missing reagents: Black pearl.', 'Arcane Arrow needs a pearl'); assert.equal(a.mana, m0); assert.deepEqual(diff(b2, units(a)), {}); assert.equal(a.mg.prep, null);
    a.ch.pack.items.push(...keep); w.inventoryChanged(a, false);
    /* no mana */
    a.mana = 3; assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.05' }), 'Not enough mana.'); assert.equal(a.mana, 3); assert.deepEqual(diff(before, units(a)), {});
    a.mana = m0;
    /* a ghost's hands are empty */
    assert.ok(canWalk(w, a));
  });

  await t.test('a fizzle costs the mana and the reagents (the roll failed), holds nothing, and she can cast again', () => {
    moveTo(w, a, o.x, o.y); a.mg.readyAt = 0; luck(w, .999); const before = units(a), m0 = a.mana; out.length = 0;
    const sp = MG.SPELL['magery.04']; assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.04' }), null); assert.equal(a.mana, m0 - sp.mp); steps(w, Math.ceil(sp.prep / MV.STEP) + 1);
    assert.ok(phase(out, a, 'fizzle', 'magery.04'), 'it fizzles'); assert.equal(a.mg.held, null); assert.equal(a.mg.prep, null);
    assert.deepEqual(diff(before, units(a)), { garlic: -1, ginseng: -1, spider_silk: -1 }, 'the reagents went');
    assert.match(w.cast('Ilse', { op: 'release', nid: a.nid })!, /No spell is held/); luck(w, .01); ticks(w, MG.RECOVERY + .1); assert.ok(canWalk(w, a));
  });

  /* a harmless, sturdy target: a cow. Each step starts from a quiet field and a rested mage */
  const dummy = (dx = 5) => { const p = pop(w); p.clear(); const c = p.spawnAt(keyOf('cow'), o.x + dx, o.y)!; assert.ok(c); c.hp = c.max = 400; return c; };
  const rested = () => { pop(w).clear(); a.mana = SF.maxMana(a.ch); a.hp = SF.maxHp(a.ch); a.mg.readyAt = 0; moveTo(w, a, o.x, o.y); assert.ok(!a.ghost, 'alive'); };

  await t.test('Arcane Arrow on a creature (circle 1): precast, held 30 s, a weapon swing never breaks the hold, then it lands', () => {
    rested(); const c = dummy(5);
    const sp = prepare(w, out, a, 'magery.05'); assert.equal(phase(out, a, 'held', 'magery.05')!.hold, MG.HOLD);
    assert.ok(Math.abs(a.mg.held!.until - (w.now + MG.HOLD)) < .2, 'held for HOLD seconds');
    /* war mode and a swing (fists) at the cow beside her while the arrow is held */
    a.ch.equip.weapon = SF.newItem('dagger', 1, { cond: 100, maxc: 100 }); w.inventoryChanged(a, false);
    assert.equal(w.setWar('Ilse', true), null); moveTo(w, a, c.s.x - .6, c.s.y); assert.equal(w.target('Ilse', c.nid), null); const hp0 = c.hp;
    ticks(w, 8);
    assert.ok(c.hp < hp0, 'her fists landed meanwhile: ' + JSON.stringify(mine(out, a).slice(-5)) + ' armed ' + a.armed + ' war ' + a.war + ' d ' + Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y)); assert.ok(a.mg.held && a.mg.held.id === 'magery.05', 'a weapon swing never breaks a held spell (precasting)');
    assert.equal(w.setWar('Ilse', false), null); assert.equal(a.armed, 0); a.ch.equip.weapon = null; w.inventoryChanged(a, false); moveTo(w, a, o.x, o.y); a.hp = SF.maxHp(a.ch);
    c.s.x = o.x + 5; c.s.y = o.y; c.home.x = c.s.x; c.home.y = c.s.y;
    const r = land(w, out, a, sp, c); assert.ok(r.dmg >= 0 && r.dmg <= 5, 'Arcane Arrow is 1d4 scaled: ' + r.dmg); assert.equal(r.dmg, r.ev.at(-1)![2].dmg);
  });

  await t.test('a held spell fades after 30 s untouched, and the mana is not given back', () => {
    rested(); const m0 = a.mana; prepare(w, out, a, 'magery.05'); const m1 = a.mana; assert.ok(m1 <= m0 - MG.SPELL['magery.05'].mp + manaRegen(SF, a.ch, 1));
    ticks(w, 29); assert.ok(a.mg.held, 'still held at 29 s'); ticks(w, 2); assert.equal(a.mg.held, null); assert.ok(phase(out, a, 'faded', 'magery.05'));
    assert.ok(a.mana >= m1 && a.mana <= Math.min(SF.maxMana(a.ch), m1 + manaRegen(SF, a.ch, 32) + 1e-6), 'the mana is only what resting gave back'); assert.match(w.cast('Ilse', { op: 'release', nid: a.nid })!, /No spell is held/); assert.ok(canWalk(w, a));
  });

  await t.test('Magery rises from casting: Greater Mend (inside her skill window) on herself over and over, mana and reagents spent each time', () => {
    rested(); const m0 = a.ch.skills.magery.v; let gains = 0, casts = 0; const reagentsBefore = units(a);
    for (let i = 0; i < 80 && a.ch.skills.magery.v === m0; i++) {
      if (a.mana < 10) a.mana = SF.maxMana(a.ch);   // she rests between casts (the meditation step below is the real regeneration)
      a.hp = Math.max(1, a.hp - 20); out.length = 0; a.mg.readyAt = 0;
      prepare(w, out, a, 'magery.29'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null); casts++; ticks(w, MG.RECOVERY + .1);
      gains += out.filter(m => m[0] === a && m[1] === 'gain' && m[2].skill === 'magery').length;
    }
    const used = diff(reagentsBefore, units(a)); assert.deepEqual(used, { garlic: -casts, ginseng: -casts, mandrake_root: -casts, spider_silk: -casts });
    assert.ok(a.ch.skills.magery.v > m0 && gains >= 1, `Magery rose from ${m0} to ${a.ch.skills.magery.v} in ${casts} casts`);
  });

  /* she trains up: from here the higher circles are open (a trainer's lessons are the trainers suite's) */
  const raise = () => { rested(); a.ch.skills.magery.v = 1000; };

  await t.test('circle 2 boon: Giant Strength on yourself raises Strength, keeps the natural value for the save, and wears off', () => {
    raise(); const s0 = a.ch.str; prepare(w, out, a, 'magery.16'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null);
    assert.ok(a.ch.str > s0, `Strength ${s0} → ${a.ch.str}`); assert.equal((a.ch.base || {}).str, s0, 'the natural value is kept for the save');
    ticks(w, 130); assert.equal(a.ch.str, s0, 'the boon ran out'); assert.ok(!a.ch.base || a.ch.base.str === undefined || a.ch.base.str === s0); assert.ok(canWalk(w, a));
  });

  await t.test('circle 3 damage: Cinderball by a real prep and a release; reagents exactly, the cow loses exactly what the event says', () => {
    raise(); const c = dummy(5); const sp = prepare(w, out, a, 'magery.18'); const r = land(w, out, a, sp, c);
    assert.ok(r.dmg > 0, 'Cinderball hurts'); assert.equal(r.dmg, r.ev.at(-1)![2].dmg);
  });

  await t.test('circle 4: Greater Mend heals; Forked Lightning hurts', () => {
    raise(); a.hp = 20; prepare(w, out, a, 'magery.29'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null); assert.ok(a.hp >= 20 + 40, 'Greater Mend at GM: ' + a.hp);
    ticks(w, MG.RECOVERY + .1); const c = dummy(5); a.mg.readyAt = 0;
    const sp = prepare(w, out, a, 'magery.30'); const r = land(w, out, a, sp, c); assert.ok(r.dmg > 0);
  });

  await t.test('from the scroll alone: Arcane Arrow uses the scroll and no reagent, then a second cast is refused (no scroll)', () => {
    raise(); const c = dummy(5); const pearls = count(a, 'black_pearl');
    const sp = prepare(w, out, a, 'magery.05', true); assert.equal(count(a, 'scroll.05'), 0); assert.equal(count(a, 'black_pearl'), pearls, 'the pearl stays');
    land(w, out, a, sp, c); ticks(w, MG.RECOVERY + .1); const m0 = a.mana, b0 = units(a);
    assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.05', scroll: true })!, /no scroll/); assert.equal(a.mana, m0); assert.deepEqual(diff(b0, units(a)), {});
  });

  await t.test('travel: Mark Rune (circle 6) here, Rune Recall (circle 4) from far away; the rune and the pack are conserved', () => {
    raise(); const other = openPatch(5, { x: o.x + 150 < 2200 ? o.x + 150 : 700, y: o.y + 120 < 1300 ? o.y + 120 : 420 });
    const rune = a.ch.pack.items.find((i: any) => i.id === 'rune'); assert.ok(rune, 'the rune she bought');
    prepare(w, out, a, 'magery.45'); const b0 = units(a);
    assert.equal(w.cast('Ilse', { op: 'release', rune: rune.sid, name: 'Meadow · wilderness' }), null); assert.ok(rune.mark && rune.mark.x === a.s.x);
    assert.deepEqual(diff(b0, units(a)), {}, 'marking takes nothing more'); ticks(w, MG.RECOVERY + .1);
    moveTo(w, a, other.x, other.y); a.mana = SF.maxMana(a.ch); a.mg.readyAt = 0;
    prepare(w, out, a, 'magery.32'); const b1 = units(a); assert.equal(w.cast('Ilse', { op: 'release', rune: rune.sid }), null);
    assert.ok(Math.hypot(a.s.x - o.x, a.s.y - o.y) < 1, 'she is back at the mark'); assert.deepEqual(diff(b1, units(a)), {}, 'the rune stays'); assert.equal(count(a, 'rune'), 1);
    assert.ok(canWalk(w, a));
  });

  await t.test('circle 5: Mindburst on a creature and Wall of Venom (a field)', () => {
    raise(); a.ch.int = 100; const c = dummy(5); const sp = prepare(w, out, a, 'magery.37'); land(w, out, a, sp, c);
    ticks(w, MG.RECOVERY + .1); raise(); pop(w).clear();
    prepare(w, out, a, 'magery.39'); assert.equal(w.cast('Ilse', { op: 'release', x: o.x + 3.5, y: o.y }), null); assert.equal(a.mg.held, null);
    assert.equal(w.fieldsStanding('realm').length, 1, 'the venom wall stands'); ticks(w, 60); assert.deepEqual(w.fieldsStanding('realm'), [], 'and fades'); assert.ok(canWalk(w, a));
  });

  await t.test('circle 6: Aether Bolt', () => {
    raise(); const c = dummy(5); const sp = prepare(w, out, a, 'magery.42'); const r = land(w, out, a, sp, c); assert.ok(r.dmg > 0);
  });

  await t.test('circle 7: Chain Lightning on a creature and Wall of Aether', () => {
    raise(); const c = dummy(5); const sp = prepare(w, out, a, 'magery.49'); const r = land(w, out, a, sp, c); assert.ok(r.dmg > 0);
    raise(); prepare(w, out, a, 'magery.50'); const view = w.worldOf('realm'), wx = Math.floor(o.x - 4.5) + .5, wy = Math.floor(o.y) + .5; assert.ok(COL.canStand(view, wx, wy), 'open ground before');
    assert.equal(w.cast('Ilse', { op: 'release', x: wx, y: wy }), null); assert.equal(COL.canStand(view, wx, wy), false, 'the aether wall bars the tile'); assert.equal(w.fieldsStanding('realm').length, 1);
    ticks(w, 60); assert.deepEqual(w.fieldsStanding('realm'), []); assert.ok(COL.canStand(view, wx, wy), 'it falls'); assert.ok(canWalk(w, a));
  });

  await t.test('circle 8: Earthshaker takes half of a creature’s hit points within 8 m', () => {
    raise(); const c = dummy(4); const sp = prepare(w, out, a, 'magery.57'); assert.equal(w.cast('Ilse', { op: 'release', nid: a.nid }), null); ticks(w, (sp.delay || 0) + 1.5);
    assert.ok(c.hp <= 200 + 1 && c.hp > 0, 'half: ' + c.hp);
  });

  await t.test('meditation: mana comes back faster than resting, the trance ends at full mana', () => {
    rested(); a.ch.skills.meditation.v = 1000; a.mana = 5; ticks(w, 6); const rest = a.mana - 5;
    a.mana = 5; (a.mg as any).medReady = -1e9; out.length = 0; assert.equal(w.cast('Ilse', { op: 'meditate' }), null); const first = JSON.stringify(mine(out, a)); out.length = 0; ticks(w, 6); const med = a.mana - 5; const mm = out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'meditate').map(m => m[2]); assert.ok(med > rest, `meditating ${med} vs resting ${rest} ${JSON.stringify(mm)} ${!!(a.mg as any).med} first ${first}`);
    ticks(w, 120); assert.equal(a.mana, SF.maxMana(a.ch), 'full again'); assert.ok(!(a.mg as any).med, 'the trance ended');
    assert.ok(canWalk(w, a));
  });

  await t.test('end of the journey: gold only left through shops; the book still holds 14 spells; the character is alive and free', () => {
    assert.equal(gold(a), gold0 - spent); assert.equal(MG.bookSpells(a.ch.pack).size, 14); assert.ok(!a.ghost); assert.ok(canWalk(w, a));
  });
});
