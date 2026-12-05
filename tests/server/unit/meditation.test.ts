/* MP-05-06b — active meditation and learning scrolls online (server/src/world/meditation.ts, World.meditate / endMeditate /
   learnScroll), as src/game.js meditate and src/magic.js mlearn (MG.learn) do offline: a trance doubles mana regeneration once
   settled and ends on a step, a blow, a spell prepared, hiding or full mana; a scroll from the pack goes into the spellbook. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { manaRegen } from '../../../server/src/world/magic';
import { MED_LINES, refuseMeditate, medActive, learnRefusal } from '../../../server/src/world/meditation';
import { Ledger } from '../../../server/src/world/ledger';
import { publicItem } from '../../../server/src/world/items';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION, MG = SF.MAGERY;
let n = 0;
function mage(meditation = 1000) {
  const v = R.validateCreation({ name: 'Ilse', look: CR.defaultLook('female'), str: 20, dex: 10, int: 50, skills: [['magery', 50], ['evaluatingintelligence', 30], ['meditation', 20]], town: 'quay' });
  assert.ok(v.ok, JSON.stringify(v.errors)); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.equip.weapon = null; ch.equip.shield = null; ch.skills.meditation.v = meditation; ch.skills.magery.v = 1000;
  ch.statLocks = { str: 'lock', dex: 'lock', int: 'lock' }; return ch;
}
function world(ledger = false) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const L = ledger ? new Ledger() : null; if (L) w.ledger = L;
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); w.openRealm('realm', false);
  return { w, out, L };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !(DATA.ground[Math.floor(y) * T.world.W + Math.floor(x)] & 1) && !COL.stairAt(T.world, x, y);
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) { let ok = true; for (let d = -1; d <= 3 && ok; d++) ok = stand(x + d + .5, y + .5); if (ok) return { x: x + .5, y: y + .5 }; } throw new Error('no spot'); }
function join(w: World, name: string, ch = mage()) {
  const o = spot();
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: o, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = o.x; a.s.y = o.y; w.populations.get('realm')!.clear(); w.inventoryChanged(a, false); return a;
}
const give = (w: World, a: Actor, id: string, q: number) => { const it = SF.newItem(id, q); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const meds = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'meditate').map(m => m[2]);
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const sure = (w: World) => { (w as any).rng = () => .01; (w as any).crng = () => .01; };
let seq = 0;
const walk = (w: World, a: Actor, tiles: number) => { const x0 = a.s.x; for (let i = 0; i < 200 && a.s.x - x0 < tiles; i++) { w.input(a.characterId, [{ s: seq++, x: 1, y: 0, w: 1, r: false }]); w.step(); } };

test('protocol: cast { op: "meditate" } takes nothing else; item { op: "learn" } takes the scroll only', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  assert.ok(ok('cast', { op: 'meditate' }));
  assert.equal(ok('cast', { op: 'meditate', spell: 'magery.04' }), false);
  const id = '00000000-0000-4000-8000-000000000001';
  assert.ok(ok('item', { op: 'learn', item: id }));
  for (const p of [{ op: 'learn' }, { op: 'learn', item: id, into: id }, { op: 'learn', item: id, qty: 1 }, { op: 'learn', item: 'x' }]) assert.equal(ok('item', p), false, JSON.stringify(p));
});

test('meditation: the trance starts, settles, doubles regeneration (capped) and ends at full mana', () => {
  const { w, out } = world(); const a = join(w, 'Ilse'); sure(w);
  const mx = SF.maxMana(a.ch); a.mana = 1;
  assert.equal(w.cast('Ilse', { op: 'meditate' }), null);
  assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'begin', msg: MED_LINES.begin });
  assert.ok(!medActive(SF, a.mg as any, w.now), 'not settled at once');
  const passive = manaRegen(SF, a.ch, 1), active = manaRegen(SF, a.ch, 1, true);
  assert.ok(active > passive && active <= SF.SK.MED.activeCap + 1e-9, `${passive} → ${active}`);
  ticks(w, SF.MEDITATE_SETTLE + .1); assert.ok(medActive(SF, a.mg as any, w.now));
  const m0 = a.mana; ticks(w, 3); assert.ok(a.mana - m0 >= active * 2 - 1e-6, `gained ${a.mana - m0}, active ${active}/s`);
  a.mana = mx - .01; ticks(w, 1.1);
  assert.equal(a.mana, mx); assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'stop', msg: MED_LINES.peace });
  assert.equal(w.cast('Ilse', { op: 'meditate' }), MED_LINES.peace, 'full mana: nothing to meditate for');
  assert.ok(w.stats.meditations >= 1);
});

test('meditation: refusals in the game order, the 5 s wait, a failed check, armour that blocks', () => {
  const { w, out } = world(); const a = join(w, 'Ilse'); a.mana = 1;
  const m: any = {}; assert.equal(refuseMeditate(SF, a.ch, 1, m, 0, true), 'Ghosts cannot meditate.');
  a.ch.equip.weapon = SF.newItem('dagger', 1, { cond: 100, maxc: 100 });
  assert.equal(w.cast('Ilse', { op: 'meditate' }), 'You cannot meditate with anything in your hands.'); a.ch.equip.weapon = null;
  (w as any).damagePlayer(a, 1, 'a test');
  assert.equal(w.cast('Ilse', { op: 'meditate' }), 'You cannot focus your concentration under fire.');
  ticks(w, SF.MEDITATE_DELAY + .1);
  a.ch.skills.meditation.v = 0; (w as any).rng = () => .99;
  assert.equal(w.cast('Ilse', { op: 'meditate' }), null);
  assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'fail', msg: MED_LINES.fail });
  assert.match(w.cast('Ilse', { op: 'meditate' })!, /You must wait to meditate again \(\d s\)/);
  ticks(w, SF.SK.MED.delay); sure(w); a.ch.skills.meditation.v = 1000;
  const real = SF.EQ.effective; SF.EQ.effective = () => ({ med: SF.SK.MED.armorBlocks });
  try { assert.equal(w.cast('Ilse', { op: 'meditate' }), null); } finally { SF.EQ.effective = real; }
  assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'fail', msg: MED_LINES.armour }); assert.ok(!(a.mg as any).med);
});

test('meditation ends on a step, a blow, a prepared spell, hiding and Escape; death clears it', () => {
  const { w, out } = world(); const a = join(w, 'Ilse'); sure(w);
  const go = () => { (a.mg as any).medReady = -1e9; a.mana = 1; assert.equal(w.cast('Ilse', { op: 'meditate' }), null); assert.ok((a.mg as any).med); };
  go(); walk(w, a, .5); assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'stop', msg: MED_LINES.moved });
  go(); (w as any).damagePlayer(a, 1, 'a test'); assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'stop', msg: MED_LINES.broken });
  (a.mg as any).hitAt = -1e9;
  go(); assert.equal(w.cast('Ilse', { op: 'cancel' }), null); assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'stop', msg: MED_LINES.moved });
  go(); a.mana = 50; for (const r of MG.SPELL['magery.04'].regs) give(w, a, r, 1);
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.04' }), null); assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'stop' });
  assert.equal(w.cast('Ilse', { op: 'cancel' }), null); ticks(w, 2);
  go(); assert.equal(w.hide('Ilse', 'hide'), null); assert.deepEqual(meds(out, a).at(-1), { k: 'meditate', ph: 'stop', msg: MED_LINES.focus });
  w.hide('Ilse', 'stop');
  go(); (w as any).damagePlayer(a, 9999, 'a test'); assert.ok(a.ghost); w.step(); assert.ok(!(a.mg as any).med);
});

test('learning a scroll: into the first book, once; the scroll is used up, the book keeps the spell and it is journaled', () => {
  const { w, out, L } = world(true); const a = join(w, 'Ilse');
  const sp = MG.SPELLS.find((s: any) => s.circle === 3)!, book = a.ch.pack.items.find((i: any) => i.id === 'spellbook');
  assert.ok(book && !book.spells.includes(sp.id));
  const sc = give(w, a, sp.scroll, 2);
  assert.equal(w.item('Ilse', { op: 'learn', item: sc.sid }), null);
  assert.ok(book.spells.includes(sp.id)); assert.equal(sc.qty, 1);
  assert.deepEqual(book.spells, [...book.spells].sort());
  const ev = out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'learned').at(-1)![2];
  assert.deepEqual(ev, { k: 'learned', id: sp.id, msg: `${sp.n} is written into your spellbook.` });
  assert.deepEqual(publicItem(book).props.spells, book.spells, 'the book is saved with its spells');
  const row = L!.takeCharacter('Ilse').find((r: any) => r.op === 'item.learn')!; assert.ok(row, 'journaled');
  assert.deepEqual(row.items.map((i: any) => [i.def, i.qty]), [[sp.scroll, 1]]);
  assert.equal(w.item('Ilse', { op: 'learn', item: sc.sid }), `${sp.n} is already in your book.`); assert.equal(sc.qty, 1, 'a refusal takes nothing');
  assert.equal(MG.bookSpells(a.ch.pack).has(sp.id), true);
});

test('learning a scroll: refusals', () => {
  const { w } = world(); const a = join(w, 'Ilse');
  const band = give(w, a, 'bandage', 1); assert.equal(w.item('Ilse', { op: 'learn', item: band.sid }), 'That is not a spell scroll.');
  assert.equal(w.item('Ilse', { op: 'learn', item: '00000000-0000-4000-8000-999999999999' }), 'That scroll is not in your backpack.');
  const sp = MG.SPELLS.find((s: any) => s.circle === 5)!, sc = give(w, a, sp.scroll, 1);
  a.ch.pack.items = a.ch.pack.items.filter((i: any) => i.id !== 'spellbook');
  assert.equal(w.item('Ilse', { op: 'learn', item: sc.sid }), 'You need a spellbook in your pack.');
  assert.equal(learnRefusal(SF, a.ch, null), 'That scroll is not in your backpack.');
  a.ghost = true; assert.equal(w.item('Ilse', { op: 'learn', item: sc.sid }), 'Ghosts cannot handle items.');
});
