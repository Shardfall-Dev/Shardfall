/* UOR-1c dye tubs and UOR-9b writable books (docs/design/DYE_TUBS_AND_BOOKS.md), in the shared rules and online. A pot of dye
   poured into a tub is used up (journaled, no gold); a tub use dyes one cloth piece, worn or carried, and washing takes it off;
   only cloth takes dye and only the palette's colours exist. A book keeps its pages, title and signature as item properties,
   the server cleans and cuts every text, and a signed book is locked for good. */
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


const env = (type: string, p: object) => JSON.stringify({ v: P.PROTOCOL_VERSION, type, p });
const okMsg = (type: string, p: object) => P.parseClient(env(type, p)).ok;

test('rules: a pot fills a tub with one colour, a use dyes a cloth piece, washing takes it off, and only cloth takes dye', () => {
  const D = SF.DYE, pack = SF.newContainer('pack'), tub = SF.newItem('dye_tub', 1), madder = SF.newItem('dye_pot_madder', 2), woad = SF.newItem('dye_pot_woad', 1);
  pack.items.push(tub, madder, woad); const shirt = SF.newItem('shirt', 1), boots = SF.newItem('boots', 1), tunic = SF.newItem('leather_tunic', 1), garment = SF.newItem('garment', 1); pack.items.push(shirt, boots, tunic, garment);
  assert.match(D.apply(pack, tub, shirt).reason, /empty/);
  assert.equal(SF.itemName(tub), 'Dye tub (empty)');
  assert.ok(D.pour(pack, tub, madder).ok); assert.equal(tub.uses, D.POT_USES); assert.equal(SF.count(pack, 'dye_pot_madder'), 1);
  assert.equal(SF.itemName(tub), 'Dye tub (madder red, 4 uses)');
  assert.match(D.pour(pack, tub, woad).reason, /still holds madder red/);
  assert.ok(D.pour(pack, tub, pack.items.find((i: any) => i.id === 'dye_pot_madder')).ok); assert.equal(tub.uses, 8);
  for (const bad of [boots, tunic, garment]) assert.match(D.apply(pack, tub, bad).reason, /Only cloth|issued/, bad.id);
  assert.ok(D.apply(pack, tub, shirt).ok); assert.equal(shirt.dye, '#8a3530'); assert.equal(tub.uses, 7); assert.equal(D.hueNameOf(shirt), 'Madder red');
  assert.match(D.apply(pack, tub, shirt).reason, /already/);
  const issued = SF.newItem('shirt', 1, { nodye: true }); pack.items.push(issued); assert.match(D.apply(pack, tub, issued).reason, /issued/);
  assert.ok(D.wash(pack, shirt).ok); assert.equal(shirt.dye, undefined); assert.match(D.wash(pack, shirt).reason, /not dyed/);
  /* the tub empties: the colour goes with the last use, and another colour may go in */
  for (let i = 0; i < 7; i++) { shirt.dye = undefined; delete shirt.dye; assert.ok(D.apply(pack, tub, shirt).ok); }
  assert.equal(tub.uses, undefined); assert.equal(tub.col, undefined); assert.ok(D.pour(pack, tub, woad).ok);
  /* palette limits: no black or white, every entry a #rrggbb that is neither */
  for (const [, , hex] of D.HUES) { assert.match(hex, /^#[0-9a-f]{6}$/); const v = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)); assert.ok(Math.max(...v) < 215 && Math.max(...v) > 60, hex + ' too light or dark'); }
  /* a forged tub (a damaged row) holds nothing */
  assert.equal(D.tubUses({ id: 'dye_tub', col: 'neon', uses: 99 }), 0); assert.equal(D.tubUses({ id: 'dye_tub', col: 'woad', uses: 99 }), D.TUB_USES);
});

test('rules: a book keeps pages, a title and a signature; text is cleaned and cut; a signed book is locked', () => {
  const B = SF.BOOK, pack = SF.newContainer('pack'), b = SF.newItem('book', 1); pack.items.push(b);
  assert.equal(SF.itemName(b), 'Blank book');
  assert.match(B.write(pack, b, 3, 'x').reason, /no such page/); assert.match(B.write(pack, b, 0, '   ').reason, /Write something/);
  assert.ok(B.write(pack, b, 0, 'Line one\r\n\n\n\nLine\u202e two\u0007')); assert.equal(b.pages[0], 'Line one\n\nLine two');
  assert.equal(SF.itemName(b), 'Book (1 page)');
  assert.ok(B.write(pack, b, 1, 'y'.repeat(900))); assert.equal(Array.from(b.pages[1]).length, B.PAGE_CHARS);
  assert.ok(B.write(pack, b, 2, Array.from({ length: 40 }, (_, i) => 'l' + i).join('\n'))); assert.equal(b.pages[2].split('\n').length, B.PAGE_LINES);
  for (let i = 3; i < B.PAGES; i++) assert.ok(B.write(pack, b, i, 'p' + i).ok); assert.match(B.write(pack, b, B.PAGES, 'more').reason, /holds 12 pages/);
  assert.ok(B.write(pack, b, B.PAGES - 1, '')); assert.equal(b.pages.length, B.PAGES - 1, 'empty text takes the last page away');
  assert.ok(B.setTitle(pack, b, '  The  Long\nWinter \u200f ' + 'z'.repeat(80))); assert.ok(Array.from(b.title).length <= B.TITLE); assert.match(b.title, /^The Long Winter/);
  assert.match(B.sign(pack, SF.newItem('book', 1), 'Ann').reason, /not in your pack/);
  const blank = SF.newItem('book', 1); pack.items.push(blank); assert.match(B.sign(pack, blank, 'Ann').reason, /nothing written/);
  assert.match(B.sign(pack, b, '  ').reason, /signed with a name/);
  assert.ok(B.sign(pack, b, 'Ilse')); assert.equal(SF.itemName(b).slice(-9), '" by Ilse'); assert.equal(b.signed, true);
  for (const r of [B.write(pack, b, 0, 'edit'), B.setTitle(pack, b, 'new'), B.sign(pack, b, 'Other')]) assert.ok(!r.ok);
  /* a damaged row is read safely */
  assert.deepEqual(B.pages({ pages: ['a', 7, null] }), ['a', '', '']); assert.equal(B.signed({ signed: true }), false); assert.equal(B.title({ title: 5 }), '');
});

test('protocol: the dye and book item ops are checked', () => {
  assert.ok(okMsg('item', { op: 'dyepour', item: SID, into: SID })); assert.ok(!okMsg('item', { op: 'dyepour', item: SID })); assert.ok(okMsg('item', { op: 'dye', item: SID, into: SID }));
  assert.ok(okMsg('item', { op: 'undye', item: SID })); assert.ok(!okMsg('item', { op: 'undye', item: SID, into: SID }));
  assert.ok(okMsg('item', { op: 'bookwrite', item: SID, page: 0, text: 'Hello' })); assert.ok(!okMsg('item', { op: 'bookwrite', item: SID, text: 'Hello' })); assert.ok(!okMsg('item', { op: 'bookwrite', item: SID, page: 12, text: 'x' }));
  assert.ok(okMsg('item', { op: 'bookwrite', item: SID, page: 2, text: '' })); assert.ok(!okMsg('item', { op: 'bookwrite', item: SID, page: 0, text: 'x'.repeat(2001) })); assert.ok(!okMsg('item', { op: 'bookwrite', item: SID, page: 0, text: 5 }));
  assert.ok(okMsg('item', { op: 'booktitle', item: SID, text: 'T' })); assert.ok(!okMsg('item', { op: 'booktitle', item: SID })); assert.ok(!okMsg('item', { op: 'booktitle', item: SID, page: 0, text: 'T' }));
  assert.ok(okMsg('item', { op: 'booksign', item: SID })); assert.ok(!okMsg('item', { op: 'booksign', item: SID, text: 'x' })); assert.ok(!okMsg('item', { op: 'drop', item: SID, text: 'x' }));
});

test('online dye tubs: a pot is used up and journaled, a worn piece is dyed and the look resent, washing takes it off', () => {
  const { w, out, ledger } = world(); const o = openPatch(3); const ch = hero();
  ch.pack.items.push(SF.newItem('dye_tub', 1), SF.newItem('dye_pot_woad', 2), SF.newItem('trousers', 1), SF.newItem('boots', 1)); ch.equip.shirt = SF.newItem('shirt', 1);
  const a = join(w, 'Ilse', o.x, o.y, ch); const items = a.ch.pack.items; const tub = items.find((i: any) => i.id === 'dye_tub'), pot = items.find((i: any) => i.id === 'dye_pot_woad'), trousers = items.find((i: any) => i.id === 'trousers'), boots = items.find((i: any) => i.id === 'boots');
  const shirt = a.ch.equip.shirt; assert.ok(tub.sid && pot.sid && shirt.sid, 'ids');
  assert.match(w.item('Ilse', { op: 'dye', item: trousers.sid, into: tub.sid })!, /empty/);
  assert.equal(w.item('Ilse', { op: 'dyepour', item: pot.sid, into: tub.sid }), null); assert.equal(tub.uses, 4); assert.equal(SF.count(a.ch.pack, 'dye_pot_woad'), 1);
  let [e] = ledger.takeCharacter('Ilse'); assert.equal(e.op, 'item.dyepour'); assert.equal(e.gold, 0); assert.deepEqual(e.items, [{ sid: pot.sid, def: 'dye_pot_woad', qty: 1, from: 'Ilse' }]);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'dye' && /woad blue/.test(m[2].msg)));
  assert.match(w.item('Ilse', { op: 'dye', item: boots.sid, into: tub.sid })!, /Only cloth/);
  out.length = 0; assert.equal(w.item('Ilse', { op: 'dye', item: shirt.sid, into: tub.sid }), null); assert.equal(shirt.dye, '#3f5f94'); assert.equal(tub.uses, 3);
  assert.ok(out.some(m => m[1] === 'inv'), 'the inventory is sent'); assert.equal(w.item('Ilse', { op: 'dye', item: trousers.sid, into: tub.sid }), null); assert.equal(trousers.dye, '#3f5f94');
  assert.equal(ledger.takeCharacter('Ilse').length, 0, 'a dye is no journal row (no item left, no gold)');
  assert.equal(w.item('Ilse', { op: 'undye', item: shirt.sid }), null); assert.equal(shirt.dye, undefined); assert.match(w.item('Ilse', { op: 'undye', item: shirt.sid })!, /not dyed/);
  /* somebody else's item, or a tub that is not one, is refused */
  assert.match(w.item('Ilse', { op: 'dye', item: SID, into: tub.sid })!, /gone/); assert.match(w.item('Ilse', { op: 'dyepour', item: pot.sid, into: trousers.sid })!, /not in your pack/);
});

test('online books: write, title and sign are cleaned by the server; the text is saved with the item; a signed book is locked', () => {
  const { w, out } = world(); const o = openPatch(3); const ch = hero(); ch.pack.items.push(SF.newItem('book', 1));
  const a = join(w, 'Ilse', o.x, o.y, ch); const b = a.ch.pack.items.find((i: any) => i.id === 'book'); assert.ok(b.sid);
  assert.equal(w.item('Ilse', { op: 'bookwrite', item: b.sid, page: 0, text: 'Day one.\n\n\n\nWe sailed.\u202e' }), null); assert.equal(b.pages[0], 'Day one.\n\nWe sailed.');
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'book' && m[2].op === 'bookwrite'));
  assert.match(w.item('Ilse', { op: 'bookwrite', item: b.sid, page: 5, text: 'gap' })!, /no such page/);
  assert.equal(w.item('Ilse', { op: 'booktitle', item: b.sid, text: 'A Voyage' }), null); assert.equal(b.title, 'A Voyage');
  assert.equal(w.item('Ilse', { op: 'booksign', item: b.sid }), null); assert.equal(b.by, 'Ilse'); assert.equal(b.signed, true);
  assert.match(w.item('Ilse', { op: 'bookwrite', item: b.sid, page: 0, text: 'Changed' })!, /cannot be changed/); assert.equal(b.pages[0], 'Day one.\n\nWe sailed.');
  assert.match(w.item('Ilse', { op: 'booktitle', item: b.sid, text: 'x' })!, /cannot be changed/); assert.match(w.item('Ilse', { op: 'booksign', item: b.sid })!, /signed already/);
  /* what is saved: the book's own properties go to the item row and come back */
  assert.deepEqual(JSON.parse(JSON.stringify({ pages: b.pages, title: b.title, by: b.by, signed: b.signed })), { pages: ['Day one.\n\nWe sailed.'], title: 'A Voyage', by: 'Ilse', signed: true });
});

test('the tailor sells dye and tubs, and a bookseller sells books', () => {
  const sells = (id: string) => ECO.shops && Object.values(ECO.shops).some((L: any) => Array.isArray(L) && L.includes(id));
  assert.ok(sells('dye_tub')); assert.ok(sells('dye_pot_madder')); assert.ok(sells('book'));
  assert.ok(ECO.prices.dye_tub > 0 && ECO.prices.book > 0 && ECO.prices.dye_pot_woad > 0, 'priced');
});
