/* UOR-1a bank notes and UOR-1b rune tomes (docs/design/BANK_NOTES_AND_RUNE_TOMES.md), online and in the shared rules.
   Bank notes: a banker writes a note for 100-1,000,000 gold out of the bank and any banker cashes it back; writing is a
   note_write sink and cashing a note_cash source of the same amount, so the journal explains every holder's gold and no gold
   is ever made. Rune tomes: marked runes go in (used up), an entry comes out as a marked rune, Recall scrolls become charges;
   Rune Recall and Rune Gate name a tome's entry; a charge recalls with no scroll, reagents, mana or Magery. */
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
import { loadEconomy, sellPrice } from '../../../server/src/world/economy';
import { Ledger, goldOf } from '../../../server/src/world/ledger';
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
const bankPost = ECO.posts.find(p => p.kind === 'bank')!;
function atBank(w: World, name: string, ch = hero()) {
  w.placeKeepers('realm'); const k = [...w.keepers.values()].find(x => x.post.key === bankPost.key)!; const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const a = join(w, name, p.x, p.y, ch); a.s.x = p.x; a.s.y = p.y; return { a, k };
}
const bankGold = (a: Actor) => SF.count(a.ch.bank, 'gold');

test('rules: a note is written for 100 to 1,000,000 gold from the bank, names its value, never stacks, and cashes back exactly', () => {
  const bank = SF.newContainer('bank'), pack = SF.newContainer('pack'); bank.items.push(SF.newItem('gold', 5000));
  assert.match(SF.writeNote(bank, pack, 99).reason, /100 to 1,000,000/);
  assert.match(SF.writeNote(bank, pack, 1000001).reason, /100 to 1,000,000/);
  assert.match(SF.writeNote(bank, pack, 1500.5).reason, /100 to/);
  assert.match(SF.writeNote(bank, pack, 6000).reason, /only 5,000 gold/);
  const r = SF.writeNote(bank, pack, 3000); assert.ok(r.ok); assert.equal(SF.count(bank, 'gold'), 2000);
  assert.equal(SF.itemName(r.note), 'Bank note · 3,000 gold'); assert.equal(SF.noteValue(r.note), 3000);
  assert.ok(SF.writeNote(bank, pack, 1000).ok); assert.equal(pack.items.filter((i: any) => i.id === 'bank_note').length, 2, 'two notes, never one stack');
  assert.ok(SF.ITEMS.bank_note.trade && SF.ITEMS.bank_note.nosell && !SF.ITEMS.bank_note.stack);
  const forged = SF.newItem('bank_note', 1, { value: 5 }); pack.items.push(forged);
  assert.match(SF.cashNote(pack, forged, bank).reason, /not a note the bank will honour/);
  assert.match(SF.cashNote(SF.newContainer('pack'), r.note, bank).reason, /not with you/);
  assert.ok(SF.cashNote(pack, r.note, bank).ok); assert.equal(SF.count(bank, 'gold'), 4000); assert.ok(!pack.items.includes(r.note));
  assert.equal(sellPrice(SF, ECO, r.note), null, 'no merchant buys a note');
});

test('protocol: counter note and cash, the tome item ops and a tome on a cast', () => {
  const env = (type: string, p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type, p });
  const ok = (type: string, p: object) => P.parseClient(env(type, p)).ok;
  assert.ok(ok('counter', { op: 'note', at: 3, qty: 5000 })); assert.ok(!ok('counter', { op: 'note', at: 3 }));
  assert.ok(ok('counter', { op: 'cash', at: 3, item: SID })); assert.ok(!ok('counter', { op: 'cash', at: 3 }));
  assert.ok(ok('item', { op: 'tomeadd', item: SID, into: SID })); assert.ok(!ok('item', { op: 'tomeadd', item: SID }));
  assert.ok(ok('item', { op: 'tomeout', item: SID, entry: 3 })); assert.ok(!ok('item', { op: 'tomeout', item: SID })); assert.ok(!ok('item', { op: 'tomeout', item: SID, entry: -1 }));
  assert.ok(ok('item', { op: 'tomecharge', item: SID })); assert.ok(!ok('item', { op: 'drop', item: SID, entry: 1 }), 'entry only for tomeout');
  assert.ok(ok('cast', { op: 'release', rune: SID, entry: 0 })); assert.ok(!ok('cast', { op: 'release', nid: 4, entry: 0 }), 'entry needs a rune or a tome');
  assert.ok(ok('cast', { op: 'prep', spell: 'magery.32', tome: SID, entry: 2 }));
  assert.ok(!ok('cast', { op: 'prep', spell: 'magery.32', tome: SID }), 'a charge names its entry');
  assert.ok(!ok('cast', { op: 'prep', spell: 'magery.32', tome: SID, entry: 2, scroll: true }));
  assert.ok(!ok('cast', { op: 'release', tome: SID, entry: 2 }), 'tome is for prep');
});

test('online bank notes: written from the bank and cashed back at any banker, journaled as a note_write sink and a note_cash source', () => {
  const { w, out, ledger } = world(); const { a, k } = atBank(w, 'Bea'); a.ch.bank.items.push(SF.newItem('gold', 12000)); const g0 = goldOf(SF, a.ch);
  assert.match(w.counter('Bea', { op: 'note', at: k.nid, qty: 50 })!, /100 to 1,000,000/);
  assert.match(w.counter('Bea', { op: 'note', at: k.nid, qty: 50000 })!, /only 12,000/);
  assert.equal(ledger.takeCharacter('Bea').length, 0, 'refusals record nothing');
  assert.equal(w.counter('Bea', { op: 'note', at: k.nid, qty: 10000 }), null);
  const note = a.ch.pack.items.find((i: any) => i.id === 'bank_note'); assert.ok(note && note.value === 10000); assert.equal(bankGold(a), 2000);
  const [wr] = ledger.takeCharacter('Bea'); assert.equal(wr.op, 'counter.note'); assert.equal(wr.category, 'note_write'); assert.equal(wr.gold, -10000);
  assert.deepEqual(wr.moves, { Bea: -10000 }); assert.deepEqual(wr.items, [{ def: 'bank_note', qty: 1, to: 'Bea' }]); assert.equal(wr.detail.note, 10000);
  assert.equal(goldOf(SF, a.ch), g0 - 10000);
  /* the note travels like any item: it changes hands, and the new holder cashes it at a bank */
  const b = atBank(w, 'Cal').a; a.ch.pack.items.splice(a.ch.pack.items.indexOf(note), 1); note.sid = crypto.randomUUID(); b.ch.pack.items.push(note);
  const shop = ECO.posts.find(p => p.kind === 'shop')!; const sk = [...w.keepers.values()].find(x => x.post.key === shop.key)!;
  b.s.x = sk.s.x; b.s.y = sk.s.y + 1; (w as any).place(b);
  assert.match(w.counter('Cal', { op: 'cash', at: sk.nid, item: note.sid })!, /keeps no bank/);
  assert.match(w.counter('Cal', { op: 'sell', at: sk.nid, item: note.sid })!, /will not buy/);
  const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!; b.s.x = p.x; b.s.y = p.y; (w as any).place(b);
  const c0 = goldOf(SF, b.ch); out.length = 0;
  assert.equal(w.counter('Cal', { op: 'cash', at: k.nid, item: note.sid }), null);
  assert.ok(!b.ch.pack.items.includes(note)); assert.equal(goldOf(SF, b.ch), c0 + 10000); assert.equal(SF.count(b.ch.bank, 'gold'), 10000 + (c0 - SF.count(b.ch.pack, 'gold')));
  const [ca] = ledger.takeCharacter('Cal'); assert.equal(ca.category, 'note_cash'); assert.equal(ca.gold, 10000); assert.deepEqual(ca.moves, { Cal: 10000 });
  assert.deepEqual(ca.items, [{ sid: note.sid, def: 'bank_note', qty: 1, from: 'Cal' }]);
  assert.equal(wr.gold + ca.gold, 0, 'written and cashed: no gold made or lost');
  assert.match(w.counter('Cal', { op: 'cash', at: k.nid, item: note.sid })!, /not with you/, 'a note cashes once');
  assert.ok(out.some(m => m[1] === 'counter' && m[2].kind === 'bank'), 'the bank view comes back');
});

test('online rune tomes: runes go in and come out, Recall scrolls become charges, and every change is journaled without gold', () => {
  const { w, out, ledger } = world(); const o = openPatch(3); const ch = hero(); const tome = SF.newItem('rune_tome', 1), sc = MG.SPELL[MG.TOME.RECALL].scroll;
  ch.pack.items.push(tome, SF.newItem('rune', 1, { mark: { x: 100.5, y: 300.5, name: 'Saltmarsh Quay' } }), SF.newItem('rune', 1), SF.newItem(sc, 12));
  const a = join(w, 'Ilse', o.x, o.y, ch); const [marked, blank] = a.ch.pack.items.filter((i: any) => i.id === 'rune'); const t = a.ch.pack.items.find((i: any) => i.id === 'rune_tome');
  assert.ok(t.sid && marked.sid && blank.sid);
  assert.match(w.item('Ilse', { op: 'tomeadd', item: blank.sid, into: t.sid })!, /Only a marked rune/);
  assert.equal(w.item('Ilse', { op: 'tomeadd', item: marked.sid, into: t.sid }), null);
  assert.equal(JSON.stringify(MG.tomeRunes(t)), JSON.stringify([{ x: 100.5, y: 300.5, name: 'Saltmarsh Quay' }])); assert.ok(!a.ch.pack.items.includes(marked), 'the rune is used up');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'tome' && /Saltmarsh Quay/.test(m[2].msg)));
  let [e] = ledger.takeCharacter('Ilse'); assert.equal(e.op, 'item.tomeadd'); assert.equal(e.gold, 0); assert.deepEqual(e.items, [{ sid: marked.sid, def: 'rune', qty: 1, from: 'Ilse' }]);
  assert.equal(w.item('Ilse', { op: 'tomecharge', item: t.sid }), null); assert.equal(MG.tomeCharges(t), MG.TOME.CHARGES); assert.equal(SF.count(a.ch.pack, sc), 2);
  [e] = ledger.takeCharacter('Ilse'); assert.deepEqual(e.items, [{ def: sc, qty: 10, from: 'Ilse' }]);
  assert.match(w.item('Ilse', { op: 'tomecharge', item: t.sid })!, /all the charges/);
  assert.match(w.item('Ilse', { op: 'tomeout', item: t.sid, entry: 4 })!, /no such rune/);
  assert.equal(w.item('Ilse', { op: 'tomeout', item: t.sid, entry: 0 }), null); assert.equal(MG.tomeRunes(t).length, 0);
  const back = a.ch.pack.items.find((i: any) => i.id === 'rune' && i.mark); assert.equal(JSON.stringify(back.mark), JSON.stringify({ x: 100.5, y: 300.5, name: 'Saltmarsh Quay' }));
  [e] = ledger.takeCharacter('Ilse'); assert.deepEqual(e.items, [{ def: 'rune', qty: 1, to: 'Ilse' }]);
  /* a full tome refuses */
  t.runes = Array.from({ length: MG.TOME.RUNES }, (_, i) => ({ x: 100 + i, y: 300, name: 'p' + i }));
  assert.match(w.item('Ilse', { op: 'tomeadd', item: back.sid, into: t.sid })!, /holds 16 runes/);
  assert.equal(SF.itemName(t), 'Rune tome (16 / 16 runes, 10 charges)');
  assert.equal(SF.itemName({ ...t, charges: 1 }), 'Rune tome (16 / 16 runes, 1 charge)');
});

test('Rune Recall and Rune Gate to a tome entry; Mark Rune refuses a tome', () => {
  const { w, out } = world(); const o = openPatch(3), d = openPatch(3, { x: o.x + 40, y: o.y + 20 }); const ch = hero(1000);
  ch.pack.items = ch.pack.items.filter((it: any) => it.id !== 'spellbook'); ch.pack.items.push(SF.newItem('spellbook', 1, { spells: ['magery.32', 'magery.45', 'magery.52'] }), SF.newItem('rune_tome', 1, { runes: [{ x: d.x, y: d.y, name: 'Far field' }] }));
  const a = join(w, 'Ilse', o.x, o.y, ch); w.populations.get('realm')!.clear(); const t = a.ch.pack.items.find((i: any) => i.id === 'rune_tome');
  const hold = (id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 }; a.mg.readyAt = 0; };
  hold('magery.45'); assert.match(w.cast('Ilse', { op: 'release', rune: t.sid, name: 'x' })!, /Mark a rune, then put it into your tome/);
  hold('magery.32'); assert.match(w.cast('Ilse', { op: 'release', rune: t.sid, entry: 3 })!, /runes in the tome/); assert.ok(a.mg.held, 'still held');
  assert.equal(w.cast('Ilse', { op: 'release', rune: t.sid, entry: 0 }), null);
  assert.ok(Math.hypot(a.s.x - d.x, a.s.y - d.y) < 1e-6, 'recalled to the entry'); assert.equal(MG.tomeRunes(t).length, 1, 'the tome keeps its rune');
  a.s.x = o.x; a.s.y = o.y; (w as any).place(a); hold('magery.52'); out.length = 0;
  assert.equal(w.cast('Ilse', { op: 'release', rune: t.sid, entry: 0 }), null);
  const gate = out.find(m => m[1] === 'combat' && m[2].k === 'gate'); assert.ok(gate, 'a gate opens'); assert.deepEqual(gate![2].b.map((v: number) => Math.round(v)), [Math.round(d.x), Math.round(d.y)]);
});

test('a tome charge recalls with no scroll, reagents, mana or Magery; moving breaks it for free and the charge is spent only on arrival', () => {
  const { w, out, ledger } = world(); const o = openPatch(3), d = openPatch(3, { x: o.x + 40, y: o.y + 20 }); const ch = hero(0);
  ch.pack.items.push(SF.newItem('rune_tome', 1, { runes: [{ x: d.x, y: d.y, name: 'Far field' }], charges: 2 }), SF.newItem('rune_tome', 1, { runes: [{ x: d.x, y: d.y, name: 'Far field' }] }));
  const a = join(w, 'Ilse', o.x, o.y, ch); w.populations.get('realm')!.clear(); const [t, empty] = a.ch.pack.items.filter((i: any) => i.id === 'rune_tome');
  a.mana = 0; const prep = MG.SPELL['magery.32'].prep;
  assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.32', tome: empty.sid, entry: 0 })!, /no charges/);
  assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.32', tome: t.sid, entry: 1 })!, /no such rune/);
  assert.match(w.cast('Ilse', { op: 'prep', spell: 'magery.22', tome: t.sid, entry: 0 })!, /Rune Recall only/);
  /* moving breaks it, at no cost */
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.32', tome: t.sid, entry: 0 }), null);
  a.s.x += 1.5; (w as any).place(a); steps(w, 3);
  assert.equal(a.mg.prep, null); assert.equal(MG.tomeCharges(t), 2, 'a broken charge is kept');
  /* a whole preparation: the recall goes and one charge is spent */
  a.s.x = o.x; a.s.y = o.y; (w as any).place(a); a.mg.readyAt = 0; ledger.takeCharacter('Ilse'); out.length = 0;
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.32', tome: t.sid, entry: 0 }), null);
  steps(w, Math.ceil(prep / MV.STEP) + 2);
  assert.ok(Math.hypot(a.s.x - d.x, a.s.y - d.y) < 1e-6, 'recalled with Magery 0 and no mana'); assert.equal(MG.tomeCharges(t), 1); assert.ok(a.mana < 1, 'no mana spent (only a breath of regeneration)');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].ph === 'released'));
  const rows = ledger.takeCharacter('Ilse'); assert.ok(rows.some(r => r.op === 'spell.charge' && r.gold === 0 && r.detail.left === 1));
  /* blocked destination: refused at the end, the charge kept */
  t.runes = [{ x: -5, y: -5, name: 'nowhere' }]; a.mg.readyAt = 0;
  assert.equal(w.cast('Ilse', { op: 'prep', spell: 'magery.32', tome: t.sid, entry: 0 }), null); steps(w, Math.ceil(prep / MV.STEP) + 2);
  assert.equal(MG.tomeCharges(t), 1, 'not spent'); assert.ok(out.some(m => m[1] === 'combat' && m[2].ph === 'interrupted' && /blocked/.test(m[2].reason)));
});

test('the rune tome is sold at the apothecary and made by Inscription', () => {
  assert.ok(ECO.shops && Object.values(ECO.shops).some((L: any) => Array.isArray(L) && L.includes('rune_tome')), 'a shop sells it');
  SF.SK.addInscription(); const r = SF.RECIPE.insc_rune_tome; assert.ok(r); assert.equal(r.out, 'rune_tome'); assert.equal(r.skill, 'inscription');
  assert.deepEqual({ ...r.inputs }, { blankscroll: 8, [MG.SPELL['magery.32'].scroll]: 1, [MG.SPELL['magery.52'].scroll]: 1 });
});
