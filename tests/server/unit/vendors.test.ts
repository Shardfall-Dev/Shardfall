/* Player vendors, UOR-4a (docs/design/VENDORS.md, docs/server/VENDORS.md): the shared rules, placing a vendor in a house, stocking,
   buying (backpack then bank gold), the owner's gold, the wage and quitting, dismissing, the journal, the saved row and its
   one-writer rule (nothing runs ahead of a character's items), the undo of a failed command, and the protocol. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import H = require('../../../shared/housing');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask, MemoryHouseStore, type House } from '../../../server/src/world/housing';
import { loadEconomy, stockOf, isDeedBuy } from '../../../server/src/world/economy';
import { Ledger } from '../../../server/src/world/ledger';
import { World, COMMAND_UNDONE, type Actor } from '../../../server/src/world/world';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { VendorBook, VENDORS, unpackVendors, vendorsSystem, holder, type Vendor } from '../../../server/src/world/vendors';

const ROOT = path.join(__dirname, '..', '..', '..');
const TT = loadTerrain(ROOT), MASK = loadHousingMask(ROOT, TT.hash), ECO = loadEconomy(ROOT, TT.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const DATA = loadPopulation(ROOT, TT); const SIM = adapter.loadSim();
let nId = 0; const uid = () => '00000000-0000-4000-8000-' + String(++nId).padStart(12, '0');
function person() {
  const v = R.validateCreation({ name: 'Mercer', look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: uid() }, i)));
}
function vworld() {
  const w = new World(TT, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(); w.ledger = L;
  w.attachHousing(MASK, new MemoryHouseStore()); w.vendorsLive = true;
  return { w, out, L };
}
function join(w: World, id: string, name: string, x: number, y: number, account = uid()) {
  const ch = person();
  const a = w.add({ characterId: id, accountId: account, realmId: 'realm', info: { characterId: id, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; w.setHouseAway(id, 0); return a;
}
/* an open spot for a cottage (door south), and a house standing there already saved */
function spot() {
  for (let y = 820; y < MASK.H - 30; y += 9) for (let x = 920; x < MASK.W - 30; x += 11)
    if (H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) return { x, y };
  throw new Error('no open land found');
}
function house(w: World, owner: Actor, coowners: string[] = []): House {
  const s = spot(), id = uid();
  const h: House = { id, realmId: 'realm', plan: 'cottage_timber', x: s.x, y: s.y, side: 'S', name: 'Shop', owner: owner.characterId, account: owner.accountId, ownerName: owner.info.name,
    lists: { coowners, friends: [], bans: [] }, up: H.fresh('cottage_timber', 0), createdAt: 0, pending: null,
    flags: { keyId: 'k1', open: false }, rev: 1, saved: 1, dirtyBy: new Set(), doorOpen: false, doorUntil: 0, doorCd: 0, store: new Map(), unsaved: new Map(), irev: 0 };
  w.housesOf('realm').set(id, h); (w as any).rehouse('realm'); return h;
}
const give = (a: Actor, id: string, qty = 1, extra: any = null) => { const it = Object.assign(SF.newItem(id, qty, extra), { sid: uid() }); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
const gold = (a: Actor, n: number) => { SF.addItem(a.ch.pack, Object.assign(SF.newItem('gold', n), { sid: uid() })); a.ch.pack.ver++; };
const last = (out: [Actor, string, any][], a: Actor, op?: string) => [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].k === 'vendor' && (!op || m[2].op === op))?.[2];
/* a cottage with its owner standing inside and a vendor hired by them */
function shop() {
  const { w, out, L } = vworld(); const ownerId = uid(); const o = join(w, ownerId, 'Ysolde', 0, 0);
  const h = house(w, o); o.s.x = h.x + 2.5; o.s.y = h.y + 2.5;
  const c = give(o, H.VENDOR.CONTRACT);
  assert.equal(w.vendor(ownerId, { op: 'place', item: c.sid, x: h.x + 2.5, y: h.y + 3.5 }), null);
  const B = w.vendorsOf('realm'), v = B.live()[0];
  return { w, out, L, o, h, B, v, ownerId };
}

test('UOR-4a shared rules: wage, days, prices, names, what may be sold, where a vendor stands', () => {
  assert.equal(H.vendorWage([]), 20); assert.equal(H.vendorWage([{ price: 1000 }, { price: 499 }]), 20 + 2);
  assert.equal(H.vendorDays(100, []), 5); assert.equal(H.vendorDays(-5, []), 0);
  for (const n of [1, 10, 1e7]) assert.ok(H.vendorPriceOk(n)); for (const n of [0, -1, 1.5, 1e7 + 1, NaN, '5']) assert.equal(H.vendorPriceOk(n), false);
  assert.equal(H.vendorDesc('  a <b>fine</b>\n blade  '), 'a bfine/b blade'); assert.equal(H.vendorDesc('x'.repeat(200)).length, H.VENDOR.DESC_MAX);
  assert.equal(H.vendorName('', 'Jory'), 'Jory'); assert.equal(H.vendorName('  Old   Tom '), 'Old Tom');
  assert.equal(H.vendorFirstName('abc'), H.vendorFirstName('abc')); assert.ok(H.VENDOR.NAMES.includes(H.vendorFirstName(uid())));
  assert.match(H.vendorGoodRefusal({ id: 'gold', qty: 5 }, SF.ITEMS.gold)!, /not coin/); assert.match(H.vendorGoodRefusal({ id: 'bank_note', qty: 1 }, SF.ITEMS.bank_note)!, /not coin/);
  assert.match(H.vendorGoodRefusal({ id: 'pouch', qty: 1, items: [{ id: 'gold' }] }, { trade: true })!, /Empty it/);
  assert.match(H.vendorGoodRefusal({ id: 'x', qty: 1 }, { trade: false })!, /cannot be traded/);
  assert.equal(H.vendorGoodRefusal({ id: 'dagger', qty: 1 }, SF.ITEMS.dagger), null);
  assert.equal(H.vendorsFor('cottage_timber'), 1); assert.equal(H.vendorsFor('hall_granite'), 2); assert.equal(H.vendorsFor('nope'), 0);
  const rs = H.rects('cottage_timber', 100, 100, 'S');
  assert.ok(H.vendorSpotOk(rs, 102.5, 103)); assert.equal(H.vendorSpotOk(rs, 100.2, 103), false, 'against the wall'); assert.equal(H.vendorSpotOk(rs, 99, 103), false, 'outside');
  const ok = { role: 'owner' as const, inside: true, dist: 1, here: 0, cap: 1 };
  assert.equal(H.vendorPlaceRefusal(ok), null); assert.equal(H.vendorPlaceRefusal(Object.assign({}, ok, { role: 'coowner' as const })), null);
  assert.match(H.vendorPlaceRefusal(Object.assign({}, ok, { role: 'friend' as const }))!, /own or co-own/);
  assert.match(H.vendorPlaceRefusal(Object.assign({}, ok, { here: 1 }))!, /room for 1 vendor\./);
  assert.match(H.vendorPlaceRefusal(Object.assign({}, ok, { pending: true }))!, /still being saved/);
  assert.match(H.vendorPlaceRefusal(Object.assign({}, ok, { dist: 9 }))!, /closer/);
  assert.ok(SF.ITEMS[H.VENDOR.CONTRACT] && SF.ITEMS[H.VENDOR.CONTRACT].trade, 'the contract is an item of the game');
});

test('UOR-4a: the architect sells the contract (a housing sink); no other shop does', () => {
  const { w, L } = vworld(); w.placeKeepers('realm'); const k = [...w.keepers.values()].find(x => x.post.role === 'architect')!; assert.ok(k, 'an architect stands at his counter');
  assert.ok(stockOf(SF, ECO, k.post, null).some((s: any) => s.itemDef === H.VENDOR.CONTRACT && s.price === H.VENDOR.PRICE)); assert.ok(isDeedBuy(k.post, H.VENDOR.CONTRACT));
  const p = COL.nearestStand(TT.world, k.s.x, k.s.y + 1.2, 6)!; const a = join(w, uid(), 'Buyer', p.x, p.y); gold(a, 5000);
  assert.ok(stockOf(SF, ECO, ECO.posts.find((x: any) => x.role !== 'architect' && x.kind === 'shop')!, null).every((s: any) => s.itemDef !== H.VENDOR.CONTRACT), 'no other shop sells it');
  assert.equal(w.counter(a.characterId, { op: 'buy', at: k.nid, itemDef: H.VENDOR.CONTRACT }), null);
  assert.equal(SF.count(a.ch.pack, H.VENDOR.CONTRACT), 1);
  const j = L.takeCharacter(a.characterId).filter(e => e.category === 'housing'); assert.equal(j.length, 1); assert.equal(j[0].gold, -H.VENDOR.PRICE);
});

test('UOR-4a: placing a vendor: only in your own (or co-owned) house, inside, within reach, one per cottage; the contract is used once', () => {
  const { w, out, L } = vworld(); const ownerId = uid(), friendId = uid();
  const o = join(w, ownerId, 'Ysolde', 0, 0), f = join(w, friendId, 'Cadoc', 0, 0); const h = house(w, o);
  o.s.x = h.x + 2.5; o.s.y = h.y + 2.5; f.s.x = h.x + 1.5; f.s.y = h.y + 2.5;
  const c = give(o, H.VENDOR.CONTRACT), cf = give(f, H.VENDOR.CONTRACT);
  assert.match(w.vendor(friendId, { op: 'place', item: cf.sid, x: h.x + 2.5, y: h.y + 3.5 })!, /own or co-own/);
  assert.match(w.vendor(ownerId, { op: 'place', item: uid(), x: h.x + 2.5, y: h.y + 3.5 })!, /contract/);
  assert.match(w.vendor(ownerId, { op: 'place', item: c.sid, x: h.x - 5, y: h.y + 3.5 })!, /inside a house/);
  assert.match(w.vendor(ownerId, { op: 'place', item: c.sid, x: h.x + .2, y: h.y + 3.5 })!, /clear of the walls/);
  w.vendorsLive = false; assert.match(w.vendor(ownerId, { op: 'place', item: c.sid, x: h.x + 2.5, y: h.y + 3.5 })!, /not open/); w.vendorsLive = true;
  assert.equal(w.vendor(ownerId, { op: 'place', item: c.sid, x: h.x + 2.5, y: h.y + 3.5 }), null);
  assert.equal(SF.count(o.ch.pack, H.VENDOR.CONTRACT), 0, 'the contract is used');
  const B = w.vendorsOf('realm'), v = B.live()[0]; assert.ok(v && v.house === h.id && v.owner === ownerId && v.dirtyBy === ownerId && !v.inDb);
  assert.equal(w.keepers.get(v.keeper.nid)!.post.kind, 'vendor'); assert.match(w.keeperPayload(v.keeper).name, /, hired vendor$/);
  assert.equal(last(out, o, 'view').mine, true);
  assert.ok(L.takeCharacter(ownerId).some(e => e.op === 'vendor.place' && e.items.some(i => i.sid === c.sid && i.to === holder(v.id))));
  // a cottage holds one; a co-owner may hire in a hall
  const c2 = give(o, H.VENDOR.CONTRACT); assert.match(w.vendor(ownerId, { op: 'place', item: c2.sid, x: h.x + 3.5, y: h.y + 2.5 })!, /room for 1/);
  // the new vendor is not in the database: only its placer's write carries it
  assert.deepEqual(B.pack().v, [], 'the world save does not carry an unsaved vendor'); assert.equal(B.pack(ownerId).v.length, 1);
  assert.ok(w.vendorDue(ownerId)); w.vendorsSaved(ownerId); assert.equal(v.dirtyBy, null); assert.ok(v.inDb); assert.equal(B.pack().v.length, 1);
});

test('UOR-4a: stocking, prices, buying with backpack then bank gold, the owner told, the journal balanced', () => {
  const { w, out, L, o, h, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId); L.takeCharacter(ownerId);
  const blade = give(o, 'dagger'), arrows = give(o, 'arrow', 40); give(o, 'bank_note', 1, { value: 2000 });
  const note = o.ch.pack.items.find((i: any) => i.id === 'bank_note');
  assert.match(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: note.sid, price: 10 })!, /not coin/);
  assert.match(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 0 })!, /price/);
  assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 300, desc: 'Sharp <b>' }), null);
  assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: arrows.sid, price: 80 }), null);
  assert.ok(!o.ch.pack.items.includes(blade) && v.goods.length === 2 && v.goods[0].desc === 'Sharp b');
  assert.equal(w.vendor(ownerId, { op: 'price', at: v.keeper.nid, item: blade.sid, price: 250 }), null); assert.equal(v.goods[0].price, 250);
  w.vendorsSaved(ownerId); assert.ok(v.dirtyBy, 'nothing was snapshotted for that character yet: still its'); B.pack(ownerId); w.vendorsSaved(ownerId); assert.equal(v.dirtyBy, null);
  // a buyer walks in
  const bid = uid(), b = join(w, bid, 'Piran', h.x + 1.5, h.y + 4.5); SF.removeQty(b.ch.pack, 'gold', SF.count(b.ch.pack, 'gold')); SF.removeQty(b.ch.bank, 'gold', SF.count(b.ch.bank, 'gold'));
  gold(b, 100); SF.addItem(b.ch.bank, Object.assign(SF.newItem('gold', 500), { sid: uid() }));
  w.vendorOpen(bid, { at: v.keeper.nid }); const view = last(out, b, 'view'); assert.equal(view.mine, false); assert.equal(view.goods.length, 2); assert.equal('gold' in view, false, 'the vendor\'s gold is the owner\'s business');
  assert.equal(view.goods[0].price, 250); assert.equal(view.purse, 600);
  const shown = () => out.filter(m => m[0] === b && m[2].k === 'vendor' && m[2].op === 'view').length, before = shown();
  assert.match(w.vendor(bid, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 300 })!, /price has changed/, 'a stale price never buys');
  assert.equal(shown(), before + 1, 'and the buyer\'s window is sent again with the new price');
  assert.match(w.vendor(bid, { op: 'buy', at: v.keeper.nid, item: uid(), price: 300 })!, /no longer for sale/); assert.equal(shown(), before + 2, 'a sold good leaves the window');
  assert.match(w.vendor(bid, { op: 'stock', at: v.keeper.nid, item: uid(), price: 5 })!, /Only the one who hired/);
  b.s.x = h.x + 2.5; b.s.y = h.y + 6.3; assert.match(w.vendor(bid, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 250 })!, /Step inside/); b.s.x = h.x + 1.5; b.s.y = h.y + 4.5;
  assert.equal(w.vendor(bid, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 250 }), null);
  assert.equal(SF.count(b.ch.pack, 'gold'), 0); assert.equal(SF.count(b.ch.bank, 'gold'), 350, '100 from the pack, 150 from the bank');
  assert.ok(b.ch.pack.items.some((i: any) => i.sid === blade.sid), 'the very item, same id'); assert.equal(v.gold, 250); assert.equal(v.goods.length, 1);
  assert.match(last(out, o, 'sold').msg, /sold .* to Piran for 250 gold/);
  assert.equal(last(out, o, 'sold').item, blade.sid); assert.equal(last(out, o, 'sold').gold, 250, 'the hirer\'s open window can show the sale');
  const j = L.takeCharacter(bid).find(e => e.op === 'vendor.buy')!; assert.deepEqual(j.moves, { [bid]: -250, [holder(v.id)]: 250 }); assert.equal(j.category, null, 'a transfer, not a sink');
  // the vendor is the buyer's until that write commits: the owner and other buyers wait
  assert.equal(v.dirtyBy, bid); assert.match(w.vendor(ownerId, { op: 'collect', at: v.keeper.nid })!, /busy/);
  const cid = uid(), c = join(w, cid, 'Kerra', h.x + 3.5, h.y + 4.5); gold(c, 1000); assert.match(w.vendor(cid, { op: 'buy', at: v.keeper.nid, item: arrows.sid, price: 80 })!, /busy/);
  // what everyone else's writes carry is the vendor before the sale
  assert.equal(B.pack().v[0].g, 0); assert.equal(B.pack().v[0].it.length, 2); assert.equal(B.pack(bid).v[0].g, 250);
  w.vendorsSaved(bid); assert.equal(v.dirtyBy, null); assert.equal(B.pack().v[0].g, 250);
  // a banned character is refused; too little gold is refused
  h.lists.bans.push(cid); assert.match(w.vendor(cid, { op: 'buy', at: v.keeper.nid, item: arrows.sid, price: 80 })!, /banned/); h.lists.bans.length = 0;
  const pid = uid(), p = join(w, pid, 'Poor', h.x + 3.5, h.y + 4.5); SF.removeQty(p.ch.pack, 'gold', SF.count(p.ch.pack, 'gold')); assert.match(w.vendor(pid, { op: 'buy', at: v.keeper.nid, item: arrows.sid, price: 80 })!, /You have 0 gold/);
  // the owner collects
  assert.equal(w.vendor(ownerId, { op: 'collect', at: v.keeper.nid, qty: 100 }), null); assert.equal(v.gold, 150);
  const jc = L.takeCharacter(ownerId).find(e => e.op === 'vendor.collect')!; assert.deepEqual(jc.moves, { [holder(v.id)]: -100, [ownerId]: 100 });
  assert.match(w.vendor(ownerId, { op: 'collect', at: v.keeper.nid, qty: 151 })!, /Collect from 1 to 150/);
});

test('UOR-4a: the wage once a realm day from the vendor\'s gold, journalled with the row; unpaid it quits and keeps the goods', () => {
  const { w, out, L, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const blade = give(o, 'dagger'); assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 1500 }), null);
  gold(o, 50); assert.equal(w.vendor(ownerId, { op: 'give', at: v.keeper.nid, qty: 50 }), null); assert.equal(v.gold, 50);
  assert.deepEqual(L.takeCharacter(ownerId).find(e => e.op === 'vendor.give')!.moves, { [ownerId]: -50, [holder(v.id)]: 50 });
  const wage = H.vendorWage(v.goods); assert.equal(wage, 23);
  // a dirty vendor is not charged; it keeps working
  B.pulse(H.VENDOR.DAY, () => assert.fail('no wage from a dirty vendor'), () => assert.fail('no quitting either'));
  B.pack(ownerId); w.vendorsSaved(ownerId); assert.equal(v.worked, 120, 'one pulse counts at most two minutes (a stalled process does not bill a day at once)'); v.worked = H.VENDOR.DAY - 50;
  const paid: number[] = []; B.pulse(100, (x, n) => paid.push(n), () => {}); assert.deepEqual(paid, [23]); assert.equal(v.gold, 27); assert.equal(v.worked, 50);
  // through the world: the journal row waits for the vendors row
  v.worked = H.VENDOR.DAY; (w as any).vendorClock.set('realm', Date.now() - 10_000); w.vendorPulse('realm');
  assert.equal(v.gold, 4); const rows = L.takeSys('realm', 'vendors'); assert.equal(rows.length, 1); assert.equal(rows[0].category, 'vendor_wage'); assert.equal(rows[0].gold, -23); assert.deepEqual(rows[0].moves, { [holder(v.id)]: -23 });
  v.worked = H.VENDOR.DAY; (w as any).vendorClock.set('realm', Date.now() - 10_000); w.vendorPulse('realm');
  assert.equal(v.quit, true); assert.equal(v.gold, 4, 'a vendor that quits keeps its gold for its owner'); assert.equal(v.goods.length, 1);
  assert.match(last(out, o, 'quit').msg, /has quit/); assert.equal(w.keeperPayload(v.keeper).quit, true);
  const bid = uid(); join(w, bid, 'Piran', o.s.x, o.s.y + 1); gold(w.actors.get(bid)!, 5000);
  assert.match(w.vendor(bid, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 1500 })!, /has quit/);
  assert.match(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: give(o, 'dagger').sid, price: 5 })!, /has quit/);
  // dismissing gives everything back and takes the vendor away; its removal rides the owner's write
  const g0 = SF.count(o.ch.pack, 'gold');
  assert.equal(w.vendor(ownerId, { op: 'dismiss', at: v.keeper.nid }), null);
  assert.ok(o.ch.pack.items.some((i: any) => i.sid === blade.sid)); assert.equal(SF.count(o.ch.pack, 'gold'), g0 + 4);
  assert.equal(w.keepers.has(v.keeper.nid), false); assert.equal(B.live().length, 0);
  assert.equal(B.pack().v.length, 1, 'until the dismissal is written, the world save keeps the vendor as the database has it');
  assert.equal(B.pack(ownerId).v.length, 0); w.vendorsSaved(ownerId); assert.equal(B.byId.size, 0); assert.equal(B.pack().v.length, 0);
  const jd = L.takeCharacter(ownerId).find(e => e.op === 'vendor.dismiss')!; assert.deepEqual(jd.moves, { [holder(v.id)]: -4, [ownerId]: 4 }); assert.ok(jd.items.some(i => i.sid === blade.sid && i.to === ownerId));
});

test('UOR-4a: a write that fails keeps the base; a later change becomes the new base after an earlier write commits', () => {
  const { w, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const a1 = give(o, 'dagger'), a2 = give(o, 'dagger');
  assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: a1.sid, price: 10 }), null);
  const snap1 = B.pack(ownerId).v[0]; assert.equal(snap1.it.length, 1); w.vendorsFailed(ownerId); assert.equal(v.sent, null); assert.equal(B.pack().v[0].it.length, 0, 'the base is still the database\'s');
  B.pack(ownerId);   // the retry snapshots the vendor with one good …
  assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: a2.sid, price: 10 }), null);   // … and a second good is stocked before it commits
  w.vendorsSaved(ownerId); assert.equal(v.dirtyBy, ownerId, 'still the owner\'s: the second good is not written yet');
  assert.equal(B.pack().v[0].it.length, 1, 'other writes now carry what the committed write wrote');
  B.pack(ownerId); w.vendorsSaved(ownerId); assert.equal(v.dirtyBy, null); assert.equal(B.pack().v[0].it.length, 2);
});

test('UOR-4a: a command that throws puts the vendor back with the character (World.command)', () => {
  const { w, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const blade = give(o, 'dagger'); const rev = v.rev;
  const orig = (w as any).inventoryChanged; (w as any).inventoryChanged = () => { throw new Error('boom'); };
  assert.equal(w.command(ownerId, () => w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 10 })), COMMAND_UNDONE);
  (w as any).inventoryChanged = orig;
  assert.equal(v.goods.length, 0); assert.equal(v.rev, rev); assert.equal(v.dirtyBy, null); assert.ok(o.ch.pack.items.some((i: any) => i.sid === blade.sid), 'the blade is back in the pack');
  // a placement that throws leaves no vendor behind
  const { w: w2, o: o2, B: B2 } = shop(); const before = B2.byId.size; void o2;
  const h2 = [...w2.housesOf('realm').values()][0]; h2.plan = 'hall_granite';   // room for a second
  const c = give(o2, H.VENDOR.CONTRACT); (w2 as any).inventoryChanged = () => { throw new Error('boom'); };
  assert.equal(w2.command(o2.characterId, () => w2.vendor(o2.characterId, { op: 'place', item: c.sid, x: h2.x + 1.5, y: h2.y + 1.5 })), COMMAND_UNDONE);
  assert.equal(B2.byId.size, before); assert.ok(o2.ch.pack.items.some((i: any) => i.sid === c.sid));
});

test('QA-011b (#492): a good whose item id repeats stays set aside on every later restart, even once the first copy is sold', () => {
  const { w, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const blade = give(o, 'dagger'); assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 77, desc: '' }), null); B.pack(ownerId); w.vendorsSaved(ownerId);
  const row = JSON.parse(JSON.stringify(B.pack())), good = row.v[0].it[0], twin = { ...good, $: 99 };   // a corrupt row: the same item id twice
  row.v[0].it.push(twin);
  const first = unpackVendors(JSON.parse(JSON.stringify(row)), SF);
  assert.deepEqual(first.vendors[0].goods.map(g => g.it.sid), [blade.sid], 'only the first copy is served');
  assert.deepEqual(first.vendors[0].kept, [{ ...twin, dup: 1 }], 'the repeat is kept aside whole, marked');
  /* the first copy is sold: the row is written back without it, the marked repeat still in it, untouched */
  const sys = vendorsSystem({ book: () => w.vendorsOf('realm'), restore: d => w.restoreVendors('realm', d), freeze: d => w.freezeVendors('realm', d), pulse: () => {} });
  sys.restore({ version: 1, data: JSON.parse(JSON.stringify(row)) });
  const V = w.vendorsOf('realm').live()[0]; V.goods.length = 0;
  const after = JSON.parse(JSON.stringify(sys.snapshot())); assert.deepEqual(after.v[0].it, [{ ...twin, dup: 1 }], 'nothing deleted');
  /* restart: the sid is no longer anywhere else, yet the marked repeat must not be served (it would be a second copy) */
  const again = unpackVendors(after, SF);
  assert.equal(again.vendors[0].goods.length, 0, 'a marked repeat is never served');
  assert.deepEqual(again.vendors[0].kept, [{ ...twin, dup: 1 }]); assert.deepEqual(unpackVendors(JSON.parse(JSON.stringify(after)), SF).vendors[0].kept, again.vendors[0].kept, 'stable across restarts');
});

test('UOR-4a: the saved row comes back whole; malformed vendors and goods are dropped, never invented; ids never doubled', () => {
  const { w, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const blade = give(o, 'dagger'); assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 77, desc: 'keen' }), null); B.pack(ownerId); w.vendorsSaved(ownerId);
  gold(o, 30); w.vendor(ownerId, { op: 'give', at: v.keeper.nid, qty: 30 }); B.pack(ownerId); w.vendorsSaved(ownerId);
  const row = JSON.parse(JSON.stringify(B.pack()));
  const sys = vendorsSystem({ book: () => w.vendorsOf('realm'), restore: d => w.restoreVendors('realm', d), freeze: d => w.freezeVendors('realm', d), pulse: () => {} });
  sys.restore({ version: 1, data: row });
  const back = w.vendorsOf('realm').live(); assert.equal(back.length, 1);
  assert.equal(back[0].gold, 30); assert.equal(back[0].goods[0].it.sid, blade.sid); assert.equal(back[0].goods[0].price, 77); assert.equal(back[0].goods[0].desc, 'keen');
  assert.equal(w.keepers.get(back[0].keeper.nid)!.post.kind, 'vendor'); assert.equal([...w.keepers.values()].filter(k => k.post.kind === 'vendor').length, 1, 'the old keeper went');
  const bad = JSON.parse(JSON.stringify(row)); bad.v.push(Object.assign({}, bad.v[0], { id: uid(), it: [bad.v[0].it[0], { s: uid(), d: 'no_such_item', n: 1, $: 5, t: '' }, { s: uid(), d: 'dagger', n: 1, $: 0, t: '' }] }), { id: 'x' });
  const r = unpackVendors(bad, SF); assert.equal(r.vendors.length, 2); assert.equal(r.vendors[1].goods.length, 0, 'a good id used twice, an unknown item and a bad price are not served');
  assert.equal(r.vendors[1].kept.length, 3, 'but are kept as they were'); assert.equal(r.kept.length, 1, 'and so is the broken vendor');
  assert.ok(r.dropped >= 4); assert.throws(() => unpackVendors({}, SF), /no vendors/);
  /* kept goods and vendors are written back untouched: nothing is lost by a save after a restore */
  sys.restore({ version: 1, data: bad }); const again = JSON.parse(JSON.stringify(sys.snapshot()));
  assert.equal(again.v.length, 3); assert.equal(again.v.filter((x: any) => x.id === 'x').length, 1); assert.equal(again.v.find((x: any) => x.id === bad.v[1].id).it.length, 3);
  /* a row it cannot read is frozen: written back as it was, and every vendor command refused */
  sys.restore({ version: 2, data: row }); assert.deepEqual(sys.snapshot(), row); assert.equal(w.vendorsOf('realm').live().length, 0);
  assert.match(w.vendor(ownerId, { op: 'place', item: uid(), x: 1, y: 1 }) || '', /contract|closed/);
  sys.restore({ version: 1, data: { nope: 1 } }); assert.deepEqual(sys.snapshot(), { nope: 1 });
});

test('UOR-4a protocol: vendor messages are validated; nothing else is accepted', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'vendor', p })).ok;
  const id = uid();
  for (const p of [{ op: 'open', at: 4 }, { op: 'place', item: id, x: 10.5, y: 20.25 }, { op: 'buy', at: 4, item: id, price: 5 }, { op: 'stock', at: 4, item: id, price: 5, desc: 'nice' }, { op: 'stock', at: 4, item: id, price: 5 },
    { op: 'price', at: 4, item: id, price: 9 }, { op: 'take', at: 4, item: id }, { op: 'give', at: 4, qty: 10 }, { op: 'collect', at: 4 }, { op: 'collect', at: 4, qty: 3 }, { op: 'rename', at: 4, name: 'Tom' }, { op: 'dismiss', at: 4 }])
    assert.ok(ok(p), JSON.stringify(p));
  for (const p of [{ op: 'buy', at: 4, item: id }, { op: 'buy', at: 4, item: id, price: 0 }, { op: 'buy', at: 4, item: id, price: 1.5 }, { op: 'buy', at: 4, item: 'x', price: 5 }, { op: 'buy', at: -1, item: id, price: 5 },
    { op: 'stock', at: 4, item: id, price: 5, desc: 'x'.repeat(121) }, { op: 'give', at: 4, qty: 0 }, { op: 'dismiss', at: 4, qty: 1 }, { op: 'place', item: id, x: -1, y: 2 }, { op: 'rename', at: 4, name: '' }, { op: 'steal', at: 4 }, { op: 'open' }, { op: 'rename', at: 4, name: 'Bo\ud800' }, { op: 'stock', at: 4, item: id, price: 5, desc: 'x\udc00' }])
    assert.equal(ok(p), false, JSON.stringify(p));
});

test('UOR-4a: the vendor book alone: touch, busy and pack', () => {
  const B = new VendorBook('realm'); const v = { id: uid(), realmId: 'realm', house: uid(), owner: uid(), account: uid(), ownerName: 'O', name: 'Jory', x: 1, y: 1, gold: 5, goods: [], worked: 0, quit: false, placedAt: 0, peak: 0, kept: [],
    rev: 1, dirtyBy: null, base: null, inDb: true, sent: null, gone: false, away: false, keeper: { nid: 9 } as any } as Vendor;
  B.add(v); assert.equal(B.busy(v, 'a'), null); B.touch(v, 'a'); v.gold = 10; assert.match(B.busy(v, 'b')!, /busy/); assert.throws(() => B.touch(v, 'b'));
  assert.equal(B.pack('b').v[0].g, 5); assert.equal(B.pack('a').v[0].g, 10); B.written('a'); assert.equal(v.dirtyBy, null); assert.equal(B.pack().v[0].g, 10);
});

test('UOR-4a: written text never splits a character, carries no hidden characters, and names cannot pass for someone else', () => {
  const d = H.vendorDesc('a'.repeat(59) + '\u{1F600}'); assert.equal([...d].length, 60); assert.ok(H.wellFormed(d));
  assert.equal(H.vendorDesc('x\ud800y\u202ez\u200b'), 'xyz');
  assert.equal(H.vendorName('Oswin Marl, architect', 'Wenna'), 'Wenna'); assert.equal(H.vendorName('Bob the Guard', 'Wenna'), 'Wenna'); assert.equal(H.vendorName('Ana-Lou', 'W'), 'Ana-Lou');
  assert.equal(JSON.parse(JSON.stringify(d)), d);
});

test('UOR-4a: the wage is charged on the stall\'s peak of the day, so emptying it for a moment does not dodge it', () => {
  const { w, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const blade = give(o, 'dagger'); assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 5000, desc: '' }), null);
  gold(o, 500); w.vendor(ownerId, { op: 'give', at: v.keeper.nid, qty: 500 });
  assert.equal(w.vendor(ownerId, { op: 'take', at: v.keeper.nid, item: blade.sid }), null); B.pack(ownerId); w.vendorsSaved(ownerId);
  v.worked = H.VENDOR.DAY; (w as any).vendorClock.set('realm', Date.now() - 1000); w.vendorPulse('realm');
  assert.equal(v.gold, 500 - (H.VENDOR.WAGE_BASE + 10), 'the 5,000 listed earlier today still counts'); assert.equal(v.peak, 0, 'and the next day starts from what is listed now');
});

test('UOR-4a: the realm\'s vendors row has a budget: a change past it is refused, never applied and left unsaved', () => {
  const { w, o, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const old = VENDORS.rowBudget; VENDORS.rowBudget = B.bytes() + VENDORS.vendorMax - 1;
  try {
    const blade = give(o, 'dagger'); assert.match(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 5, desc: '' }) || '', /no room/);
    assert.equal(v.goods.length, 0); assert.equal(v.dirtyBy, null); assert.ok(o.ch.pack.items.includes(blade));
  } finally { VENDORS.rowBudget = old; }
});

test('UOR-4a: a vendor whose house is gone fails closed: it sells to nobody and goes home, everything it held to its hirer\'s bank', () => {
  const { w, o, B, v, h, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId);
  const blade = give(o, 'dagger'); assert.equal(w.vendor(ownerId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 5, desc: '' }), null); B.pack(ownerId); w.vendorsSaved(ownerId);
  const bId = uid(), b = join(w, bId, 'Brannoc', 0, 0); b.s.x = v.x; b.s.y = v.y + 1; gold(b, 50);
  w.housesOf('realm').delete(h.id); (w as any).housesLoaded.add('realm');
  assert.match(w.vendor(bId, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 5 }) || '', /no house/);
  (w as any).vendorClock.set('realm', Date.now() - 1000); o.viewing = false; w.vendorPulse('realm'); assert.equal(v.quit, true); assert.equal(v.away, true); assert.equal(v.goods.length, 1, 'it waits for its hirer');
  assert.equal(w.keepers.has(v.keeper.nid), false, 'and stands in nobody\'s way');
  o.viewing = true; w.vendorPulse('realm'); assert.equal(v.gone, true); assert.ok(o.ch.bank.items.some((i: any) => i.sid === blade.sid));
});
/* bug hunt 2026-12-27: goods a load could not read are kept in the row for a Game Master; dismissing the vendor threw them away */
test('a dismissed vendor with goods kept aside for a Game Master keeps its row', () => {
  const { w, B, v, ownerId } = shop(); B.pack(ownerId); w.vendorsSaved(ownerId); v.kept.push({ odd: 1 } as any);
  assert.equal(w.vendor(ownerId, { op: 'dismiss', at: v.keeper.nid }), null); assert.equal(v.gone, false); assert.equal(v.away, true); assert.equal(B.pack(ownerId).v.length, 1);
});

test('PL-05-06: the owner of the house may send another\'s vendor away: it leaves with its goods, which reach its hirer\'s bank; nobody else may', () => {
  const { w, out, L, B, o: hirer, v, ownerId: hid, h } = shop();
  /* the house passes to someone else; the hirer stays a co-owner */
  const oid = uid(), o = join(w, oid, 'Lowen', h.x + 1.5, h.y + 4.5), fid = uid(); join(w, fid, 'Friend', h.x + 3.5, h.y + 4.5); h.owner = oid; h.account = o.accountId; h.lists.coowners.push(hid); h.lists.friends.push(fid);
  const blade = give(hirer, 'dagger'); gold(hirer, 70); assert.equal(w.vendor(hid, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 300 }), null); assert.equal(w.vendor(hid, { op: 'give', at: v.keeper.nid, qty: 70 }), null);
  assert.match(w.vendor(oid, { op: 'dismiss', at: v.keeper.nid })!, /busy/, 'not while the hirer\'s last change is unsaved'); B.pack(hid); w.vendorsSaved(hid); L.takeCharacter(hid);
  assert.match(w.vendor(fid, { op: 'dismiss', at: v.keeper.nid })!, /Only the one who hired/); for (const op of ['collect', 'take', 'rename', 'price']) assert.match(w.vendor(oid, { op, at: v.keeper.nid, item: blade.sid, price: 1, name: 'Tom' } as any)!, /Only the one who hired/);
  w.vendorOpen(oid, { at: v.keeper.nid }); assert.equal(last(out, o, 'view').away, true); w.vendorOpen(fid, { at: v.keeper.nid }); assert.equal('away' in last(out, w.actors.get(fid)!, 'view'), false);
  /* thrown half-way, it stands where it stood */
  const real = (w as any).inventoryChanged; (w as any).inventoryChanged = () => { throw new Error('boom'); }; assert.equal(w.command(oid, () => w.vendor(oid, { op: 'dismiss', at: v.keeper.nid })), COMMAND_UNDONE); (w as any).inventoryChanged = real;
  assert.equal(v.away, false); assert.equal(v.dirtyBy, null); assert.ok(w.keepers.has(v.keeper.nid)); assert.equal(B.inHouse(h.id).length, 1);
  /* sent away: nothing changes hands, the house is free */
  const held = SF.count(o.ch.pack, 'gold'); assert.equal(w.vendor(oid, { op: 'dismiss', at: v.keeper.nid }), null);
  assert.equal(B.inHouse(h.id).length, 0); assert.equal(w.keepers.has(v.keeper.nid), false); assert.equal(SF.count(o.ch.pack, 'gold'), held); assert.equal(o.ch.pack.items.some((i: any) => i.sid === blade.sid), false);
  assert.match(w.vendor(hid, { op: 'collect', at: v.keeper.nid })!, /no vendor there/); assert.deepEqual(L.takeCharacter(oid).map(e => [e.op, e.moves]), [['vendor.send_away', {}]]);
  w.vendorPulse('realm'); assert.equal(v.goods.length, 1, 'not before the house owner\'s write commits'); assert.equal(B.pack().v[0].aw, undefined); assert.equal(B.pack(oid).v[0].aw, 1); w.vendorsSaved(oid);
  /* the saved row keeps it away */
  const back = unpackVendors(JSON.parse(JSON.stringify(B.pack())), SF).vendors[0]; assert.equal(back.away, true); assert.equal(back.goods.length, 1); assert.equal(back.gold, 70);
  /* the hirer is here: everything into the bank, once, with the journal */
  const pack = SF.count(hirer.ch.pack, 'gold'), bank = SF.count(hirer.ch.bank, 'gold'); w.vendorPulse('realm');
  assert.equal(SF.count(hirer.ch.bank, 'gold'), bank + 70); assert.equal(SF.count(hirer.ch.pack, 'gold'), pack); assert.ok(hirer.ch.bank.items.some((i: any) => i.sid === blade.sid));
  assert.match(last(out, hirer, 'gone').msg, /1 good and 70 gold went to your bank/); const j = L.takeCharacter(hid); assert.deepEqual(j.map(e => [e.op, e.moves]), [['vendor.home', { [holder(v.id)]: -70, [hid]: 70 }]]); assert.equal(j[0].items[0].to, 'bank');
  assert.equal(B.pack(hid).v.length, 0); w.vendorsSaved(hid); assert.equal(B.byId.size, 0); w.vendorPulse('realm'); assert.equal(SF.count(hirer.ch.bank, 'gold'), bank + 70);
});
