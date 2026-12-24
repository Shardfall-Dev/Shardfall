/* The clothing bless deed (owner, 2026-12-23; docs/design/BLESS_DEED.md), in the shared rules and online: a very rare find that blesses
   one piece of clothing. The deed is used up and the piece marked in one step; a blessed piece stays with its owner at death, no thief
   takes it, no keeper, quest or work order does either, and a made-up blessing in a stored row is refused. */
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
import { stealPick, THEFT_LINES } from '../../../server/src/world/theft';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const RES = loadResources(ROOT, T.hash); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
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
const okMsg = (type: string, p: object) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
const VET: any = { s: 0, end: 'veteran' };
const give = (pack: any, id: string, o?: object) => { const it = SF.newItem(id, 1, o); pack.items.push(it); return it; };
const CLOTHES = ['shirt', 'trousers', 'robe', 'cloak', 'cape', 'tabard', 'cloth_cap', 'cloth_gloves', 'shoes', 'boots', 'belt'];

test('the deed is a very rare find: tradable, never sold, bought or made, in the pools of strong creatures, outlaws and the cult', () => {
  const D = SF.RARES.DROPS, d = SF.ITEMS.bless_deed, deed = D.take({ v: 1, id: 'bless_deed' });
  assert.equal(D.grade('bless_deed'), 2); assert.equal(D.grade(deed), 2); assert.equal(D.gradeName(deed), 'Very rare'); assert.ok(SF.RARES.is(deed)); assert.ok(!SF.RARES.isFind(deed));
  assert.ok(d.trade && d.nosell && d.rare && !d.stack); assert.equal(SF.PRICES.bless_deed, 0); assert.equal(SF.RECIPE.bless_deed, undefined); assert.ok(SF.npcSellRefusal(deed));
  assert.deepEqual([D.ANY, D.FAMILY.criminals, D.FAMILY.tithe].map(l => l.filter((x: string) => x === 'bless_deed').length), [1, 1, 1]);
  assert.ok(!Object.values(ECO.shops).some((l: any) => Array.isArray(l) && l.includes('bless_deed')));
  assert.equal(D.steps('chest', { tier: 2, who: 'greenhand' }).every((s: any) => s.ch[1] === 0), true, 'a Greenhand finds none');
});

test('rules: it blesses every kind of clothing, rare colours and named cloaks too, and nothing that wins a fight', () => {
  const B = SF.BLESS, D = SF.RARES.DROPS;
  const every = Object.values(SF.ITEMS).filter((d: any) => B.isClothing({ id: d.id })).map((d: any) => d.id).sort(); assert.deepEqual(Array.from(every), CLOTHES.slice().sort());
  const pack = SF.newContainer('pack');
  for (const it of [...CLOTHES.map(id => SF.newItem(id, 1)), D.take({ v: 1, id: 'cloak~bone' }), D.take({ v: 1, id: 'cape~emberlit' })]) {
    const n = SF.itemName(it), deed = give(pack, 'bless_deed'); pack.items.push(it); assert.ok(B.apply(pack, deed, it).ok, n); assert.equal(it.blessed, true); assert.equal(SF.count(pack, 'bless_deed'), 0); assert.equal(SF.itemName(it), n + ' (blessed)');
  }
  const deed = give(pack, 'bless_deed'), shirt = pack.items[0];
  for (const [it, why] of [[SF.newItem('leather_cap', 1), /clothing only/], [SF.newItem('plate_chest', 1), /clothing only/], [SF.newItem('dagger', 1), /clothing only/], [SF.newItem('ring', 1), /clothing only/], [SF.newItem('garment', 1), /clothing only/],
    [deed, /clothing only/], [shirt, /already/], [SF.newItem('cloak', 1, { charm: { s: 'x', c: 1, p: 50 } }), /hold a spell/], [null, /gone/]] as [any, RegExp][]) {
    const r = B.apply(pack, deed, it); assert.ok(!r.ok); assert.match(r.reason, why); assert.equal(SF.count(pack, 'bless_deed'), 1, 'the deed is kept'); }
  assert.match(B.apply(pack, SF.newItem('bless_deed', 1), SF.newItem('shirt', 1)).reason, /not in your pack/); assert.match(B.apply(pack, shirt, SF.newItem('shirt', 1)).reason, /not in your pack/);
});

test('rules: a blessed piece is dyed, washed and worn as before, no keeper buys it, no work order takes it', () => {
  const pack = SF.newContainer('pack'), robe = give(pack, 'robe', { blessed: true }), tub = give(pack, 'dye_tub', { col: 'woad', uses: 2 });
  assert.ok(SF.DYE.apply(pack, tub, robe).ok); assert.ok(SF.DYE.wash(pack, robe).ok); assert.equal(robe.blessed, true);
  assert.match(SF.npcSellRefusal(robe), /blessed/);
  const made = SF.newItem('shirt', 1, { origin: 'crafted' }), W = SF.WORK; assert.equal(W.fits({}, { i: 'shirt' }, made), true); assert.equal(W.fits({}, { i: 'shirt' }, Object.assign(made, { blessed: true })), false);
});

test('a stored blessing is kept on clothing and refused anywhere else or in any other shape', () => {
  const why = (item_def: string, props: any) => R.checkStoredItem({ item_def, qty: 1, container: 'pack', slot: null, props } as any);
  assert.equal(why('cloak', { blessed: true }), null); assert.equal(why('boots', { blessed: true }), null); assert.equal(why('cloak', {}), null);
  for (const [id, p] of [['plate_chest', { blessed: true }], ['dagger', { blessed: true }], ['ring', { blessed: true }], ['bless_deed', { blessed: true }], ['cloak', { blessed: 1 }], ['cloak', { blessed: 'yes' }], ['cloak', { blessed: false }], ['cloak', { blessed: true, charm: { s: 'x', c: 1, p: 5 } }]] as [string, any][])
    assert.equal(why(id, p), 'bad blessing', id + ' ' + JSON.stringify(p));
});

test('protocol: bless names the deed and the piece, nothing else', () => {
  assert.ok(okMsg('item', { op: 'bless', item: SID, into: SID })); for (const p of [{ item: SID }, { into: SID }, { item: SID, into: 'cloak' }, { item: SID, into: SID, qty: 1 }]) assert.ok(!okMsg('item', { op: 'bless', ...p }), JSON.stringify(p));
});

test('online: one command uses the deed up and blesses the piece, with one journal row; a second use, a stranger\'s piece and armour are refused', () => {
  const { w, out, ledger } = world(), o = openPatch(3), ch = hero(); for (const s of Object.keys(ch.equip)) ch.equip[s] = null;
  ch.pack.items = [SF.newItem('bless_deed', 1), SF.newItem('leather_cap', 1), SF.newItem('trousers', 1)]; ch.equip.cloak = SF.newItem('cloak', 1);
  const a = join(w, 'Ilse', o.x, o.y, ch), [deed, cap, trousers] = a.ch.pack.items, cloak = a.ch.equip.cloak, dsid = deed.sid; ledger.takeCharacter('Ilse');
  assert.match(w.item('Ilse', { op: 'bless', item: dsid, into: cap.sid })!, /clothing only/); assert.match(w.item('Ilse', { op: 'bless', item: dsid, into: SID })!, /gone/); assert.match(w.item('Ilse', { op: 'bless', item: trousers.sid, into: cloak.sid })!, /not in your pack/);
  assert.equal(ledger.takeCharacter('Ilse').length, 0); assert.ok(a.ch.pack.items.includes(deed)); out.length = 0;
  assert.equal(w.item('Ilse', { op: 'bless', item: dsid, into: cloak.sid }), null); assert.equal(cloak.blessed, true); assert.equal(SF.count(a.ch.pack, 'bless_deed'), 0);
  const rows = ledger.takeCharacter('Ilse'); assert.equal(rows.length, 1); assert.equal(rows[0].op, 'item.bless'); assert.deepEqual(rows[0].items, [{ sid: dsid, def: 'bless_deed', qty: 1, from: 'Ilse' }]); assert.deepEqual(rows[0].detail, { blessed: cloak.sid });
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'bless' && /Blessed: Cloak/.test(m[2].msg))); assert.ok(out.some(m => m[1] === 'inv' && m[2].equip.cloak.props.blessed === true), 'the page is told');
  assert.match(w.item('Ilse', { op: 'bless', item: dsid, into: trousers.sid })!, /not in your pack/); assert.equal(trousers.blessed, undefined);
});

test('online: an error half-way puts both the deed and the piece back', () => {
  const { w } = world(), o = openPatch(3), ch = hero(); ch.pack.items = [SF.newItem('bless_deed', 1), SF.newItem('robe', 1)];
  const a = join(w, 'Ilse', o.x, o.y, ch), [deed, robe] = a.ch.pack.items, real = (w as any).inventoryChanged; (w as any).fault = () => {};
  (w as any).inventoryChanged = () => { throw new Error('injected'); }; const why = w.command('Ilse', () => w.item('Ilse', { op: 'bless', item: deed.sid, into: robe.sid })); (w as any).inventoryChanged = real;
  assert.ok(why); const [d2, r2] = a.ch.pack.items; assert.deepEqual([a.ch.pack.items.length, d2.sid, r2.sid, r2.blessed], [2, deed.sid, robe.sid, undefined]);
});

test('online: at death the blessed pieces, worn and carried, stay; the deed and everything else lie on the body, which is not drawn in them', () => {
  const { w } = world(), o = openPatch(3), ch = hero(); for (const s of Object.keys(ch.equip)) ch.equip[s] = null;
  ch.pack.items = [SF.newItem('bless_deed', 1), SF.newItem('robe', 1, { blessed: true }), SF.newItem('shirt', 1), SF.newItem('gold', 9)]; ch.equip.cloak = SF.newItem('cloak', 1, { blessed: true }); ch.equip.trousers = SF.newItem('trousers', 1);
  const a = join(w, 'Ilse', o.x, o.y, ch); a.gh = VET; w.inventoryChanged(a, true, true); const cloak = a.ch.equip.cloak.sid, robe = a.ch.pack.items.find((i: any) => i.id === 'robe').sid;
  (w as any).die(a, 'a test'); const body = [...(w as any).remains.values()].find((r: any) => r.owner === 'Ilse')!;
  assert.deepEqual(Array.from(body.cont.items, (i: any) => i.id).sort(), ['bless_deed', 'gold', 'shirt', 'trousers']); assert.deepEqual(Object.keys(body.worn), ['trousers']);
  assert.equal(a.ch.equip.cloak.sid, cloak); assert.ok(a.ch.pack.items.some((i: any) => i.sid === robe)); assert.equal(a.ch.equip.trousers, null);
  assert.deepEqual(Object.keys(body.fig.eq), ['trousers'], 'the body is drawn without the blessed cloak');
});

test('no thief takes a blessed piece: named it is refused, at random it is passed over', () => {
  const robe = SF.newItem('robe', 1, { blessed: true, sid: 'r' }), shirt = SF.newItem('shirt', 1, { sid: 's' }), deed = SF.newItem('bless_deed', 1, { sid: 'd' });
  assert.deepEqual(stealPick(SF, [robe, shirt], 'r', 100, () => 0), { why: THEFT_LINES.blessed }); for (const r of [0, .5, .99]) assert.equal((stealPick(SF, [robe, shirt], undefined, 100, () => r) as any).it, shirt);
  assert.deepEqual(stealPick(SF, [robe], undefined, 100, () => 0), { why: THEFT_LINES.empty }); assert.equal((stealPick(SF, [deed], 'd', 100, () => 0) as any).it, deed, 'the deed itself can be stolen');
});
