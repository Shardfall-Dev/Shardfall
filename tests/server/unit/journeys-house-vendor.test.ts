/* QA programme (issue #434), journey: a player establishes a house and a vendor, online (docs/design/HOUSING.md, docs/design/VENDORS.md,
   docs/server/HOUSING.md, docs/server/VENDORS.md). One chain of the real World commands the gateway calls (counter buy, houseSurvey, house place,
   houseDoor, item drop/take, vendor place/stock/buy/give/collect/dismiss, vendorPulse, the write-commit calls) with a census after each step:
   gold is conserved (sinks are journaled), every item exists exactly once, the vendor's ledger balance equals its gold, nobody is stuck.
   The restart is a second World over the same house store and the vendors row as it was saved. Not online (so not tested): lock downs and secure
   containers in a house (MP-08h-04 is reserved, game.house_items is empty). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import H = require('../../../shared/housing');
import LOCKS = require('../../../shared/locks');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadHousingMask, MemoryHouseStore, type House } from '../../../server/src/world/housing';
import { loadEconomy } from '../../../server/src/world/economy';
import { Ledger, type Entry } from '../../../server/src/world/ledger';
import { World, type Actor } from '../../../server/src/world/world';
import { allItems } from '../../../server/src/world/items';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { holder, wageOf } from '../../../server/src/world/vendors';

const ROOT = path.join(__dirname, '..', '..', '..');
const TT = loadTerrain(ROOT), MASK = loadHousingMask(ROOT, TT.hash), ECO = loadEconomy(ROOT, TT.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const DATA = loadPopulation(ROOT, TT); const SIM = adapter.loadSim();
let nId = 0; const uid = () => '00000000-0000-4000-8000-' + String(++nId).padStart(12, '0');
const OWN = uid(), BUY = uid(), ACC: Record<string, string> = { [OWN]: uid(), [BUY]: uid() }, NAME: Record<string, string> = { [OWN]: 'Owner', [BUY]: 'Buyer' };
function person(name: string) {
  const v = R.validateCreation({ name, look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map(i => Object.assign({ id: uid() }, i)));
}
function newWorld(store: MemoryHouseStore) {
  const w = new World(TT, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(); w.ledger = L; w.onError = () => {};
  w.attachHousing(MASK, store); w.vendorsLive = true; return { w, out, L };
}
function join(w: World, id: string, x: number, y: number, ch = person(NAME[id])) {
  const name = NAME[id];
  const a = w.add({ characterId: id, accountId: ACC[id], realmId: 'realm', info: { characterId: id, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
  a.s.x = x; a.s.y = y; w.setHouseAway(id, 0); a.viewing = true; return a;
}
const put = (w: World, a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
const gold = (c: any) => SF.count(c.pack, 'gold') + SF.count(c.bank, 'gold');
const addGold = (a: Actor, n: number) => { SF.addItem(a.ch.pack, Object.assign(SF.newItem('gold', n, null), { sid: uid() })); a.ch.pack.ver++; };
const giveItem = (a: Actor, id: string, qty = 1) => { const it = Object.assign(SF.newItem(id, qty, null), { sid: uid() }); a.ch.pack.items.push(it); a.ch.pack.ver++; return it; };
const tickPast = (w: World, n = 20) => { (w as any).tick += n; };
const lastOf = (out: [Actor, string, any][], a: Actor, kind: string, op?: string) => [...out].reverse().find(m => m[0] === a && m[1] === 'combat' && m[2].k === kind && (!op || m[2].op === op))?.[2];
let seq = 0;
function canMove(w: World, a: Actor) {
  const x0 = a.s.x, y0 = a.s.y;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { for (let i = 0; i < 40; i++) { w.input(a.characterId, [{ s: seq++, x: dx, y: dy, w: 1, r: false }]); w.step(); } if (Math.hypot(a.s.x - x0, a.s.y - y0) > .3) return true; }
  return false;
}
/* an open spot for a cottage (door south) and a standing place 3 m south of its door */
function spot(skip = 0) {
  let n = 0;
  for (let y = 820; y < MASK.H - 30; y += 9) for (let x = 920; x < MASK.W - 30; x += 11) {
    if (!H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok) continue;
    const st = { x: x + 2.5, y: y + 6 + 3.5 }; if (!COL.canStand(TT.world, st.x, st.y)) continue;
    if (n++ === skip) return { x, y, st };
  }
  throw new Error('no open land found');
}
/* the write of a character: the house row, then the vendors row, as the gateway commits them */
async function commit(w: World, store: MemoryHouseStore, id: string) {
  const hs = w.houseWrites(id); for (const h of hs) { if (store.rows.some(r => r.id === h.id)) await store.updateIn(null as any, h); else await store.insertIn(null as any, h); }
  w.housesWritten(hs.map(h => ({ id: h.id, realmId: h.realmId, rev: h.rev })));
  for (const B of (w as any).vendorBooks.values()) B.pack(id); w.vendorsSaved(id);
}
/* every copy of an item id anywhere: characters (pack, bank, worn), the ground, the vendor's stall */
function copies(w: World, sid: string) {
  let n = 0; for (const a of w.actors.values()) if (a.ch) for (const i of allItems(a.ch)) if (i.sid === sid) n++;
  for (const r of w.remains.values()) for (const i of r.cont.items) if (i.sid === sid) n++;
  for (const B of (w as any).vendorBooks.values()) for (const v of B.byId.values()) for (const g of v.goods) if (g.it.sid === sid) n++;
  return n;
}

test('journey: deed, ground, house, doors, stash, vendor, a sale, the wage, a restart, collect and dismiss', async () => {
  const store = new MemoryHouseStore(); const { w, out, L } = newWorld(store); w.placeKeepers('realm');
  const books: Entry[] = []; const drain = (...ids: string[]) => { for (const i of ids) books.push(...L.takeCharacter(i)); books.push(...L.takeSys('realm', 'vendors')); };
  const arch = [...w.keepers.values()].find(k => k.post.role === 'architect')!; assert.ok(arch, 'the architect stands at his counter');
  const ap = COL.nearestStand(TT.world, arch.s.x, arch.s.y + 1.2, 6)!; const o = join(w, OWN, ap.x, ap.y), b = join(w, BUY, ap.x + 1, ap.y);
  addGold(o, 60000); addGold(b, 1000); let goldIn = gold(o.ch) + gold(b.ch);
  const money = () => gold(o.ch) + gold(b.ch) + ([...(w as any).vendorBooks.values()] as any[]).reduce((s, B) => s + [...B.byId.values()].reduce((t: number, v: any) => t + v.gold, 0), 0);
  let sinks = 0;
  const census = (why: string) => assert.equal(money() + sinks, goldIn, 'gold conserved: ' + why);

  /* 1. buy a deed and a contract at the architect: price out of the pack, one item in, journalled as a housing sink */
  assert.equal(w.counter(OWN, { op: 'buy', at: arch.nid, itemDef: 'deed_cottage_timber' }), null); sinks += H.PLANS.cottage_timber.price;
  assert.equal(w.counter(OWN, { op: 'buy', at: arch.nid, itemDef: H.VENDOR.CONTRACT }), null); sinks += H.VENDOR.PRICE;
  assert.equal(SF.count(o.ch.pack, 'deed_cottage_timber'), 1); assert.equal(SF.count(o.ch.pack, H.VENDOR.CONTRACT), 1);
  assert.equal(gold(o.ch), goldIn - gold(b.ch) - H.PLANS.cottage_timber.price - H.VENDOR.PRICE); census('after buying');
  drain(OWN); assert.deepEqual(books.filter(e => e.op === 'counter.buy').map(e => e.category), ['housing', 'housing']);
  assert.equal(books.filter(e => e.category === 'housing').reduce((s, e) => s + e.gold, 0), -sinks, 'the journal says what the sinks were');
  const deed = o.ch.pack.items.find((i: any) => i.id === 'deed_cottage_timber'), contract = o.ch.pack.items.find((i: any) => i.id === H.VENDOR.CONTRACT);

  /* 2. survey: illegal ground is refused, legal ground is accepted, nothing changes */
  const s = spot(); const ab = TT.spawns.abeerdoom; put(w, o, s.st.x, s.st.y); o.peaceAt = w.now - 20;
  w.houseSurvey(OWN, { plan: 'cottage_timber', x: s.x, y: s.y, side: 'S' }); assert.equal(lastOf(out, o, 'house', 'survey').ok, true, 'legal ground');
  for (const [x, y] of [[5, 5], [Math.floor(ab.x), Math.floor(ab.y)]]) { w.houseSurvey(OWN, { plan: 'cottage_timber', x, y, side: 'S' }); assert.equal(lastOf(out, o, 'house', 'survey').ok, false, `no house at ${x},${y}`); }
  put(w, o, ab.x, ab.y + 1);
  assert.ok(w.house(OWN, { op: 'place', deed: deed.sid, x: Math.floor(ab.x), y: Math.floor(ab.y), side: 'S' }), 'placing in Abeerdoom is refused');
  assert.equal(SF.count(o.ch.pack, 'deed_cottage_timber'), 1, 'a refused place keeps the deed'); assert.equal(w.housesOf('realm').size, 0); census('after refusals');
  put(w, o, s.st.x, s.st.y);

  /* 3. place it: deed used once, house stands, walls in the walkable view, saved with the owner's write */
  assert.equal(w.house(OWN, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), null);
  assert.equal(SF.count(o.ch.pack, 'deed_cottage_timber'), 0); const h = [...w.housesOf('realm').values()][0] as House; assert.ok(h && h.owner === OWN);
  assert.ok(COL.houseAt(w.worldOf('realm'), s.x + 2.5, s.y + 3)); assert.equal(copies(w, deed.sid), 0, 'the deed went into the house, not left anywhere');
  assert.ok(w.house(OWN, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' }), 'the deed cannot be used twice');
  await commit(w, store, OWN); assert.equal(store.rows.length, 1); assert.equal(store.rows[0].plan, 'cottage_timber'); drain(OWN);
  const keys = [...o.ch.pack.items, ...o.ch.bank.items].filter((i: any) => i.id === LOCKS.KEY && i.keyId === h.flags.keyId); assert.equal(keys.length, 2, 'two keys');
  assert.ok(canMove(w, o), 'the owner can still walk outside'); put(w, o, s.st.x, s.st.y);

  /* 4. door and lock: owner yes, stranger no; a shut door walls the doorway */
  const door = H.doorOf('cottage_timber', s.x, s.y, 'S')!, q = H.outside(door);
  put(w, o, q.x, q.y + .4); put(w, b, q.x + .6, q.y + .4); tickPast(w);
  assert.equal(w.houseDoor(BUY, h.id, true), 'This door is locked.'); assert.equal(h.doorOpen, false); assert.equal(COL.canStand(w.worldOf('realm'), door.x + .5, door.y), false);
  assert.equal(w.houseDoor(OWN, h.id, true), null); assert.equal(h.doorOpen, true); assert.ok(COL.canStand(w.worldOf('realm'), door.x + .5, door.y));
  tickPast(w); assert.equal(w.houseDoor(OWN, h.id, false), null); assert.equal(h.doorOpen, false);
  /* a stranger cannot take the sign's power: no co-owner, no list change, no rename, no rekey */
  for (const cmd of [{ op: 'name', id: h.id, name: 'Mine' }, { op: 'rekey', id: h.id }, { op: 'doors', id: h.id, open: true }, { op: 'list', id: h.id, list: 'friends', nid: o.nid }] as any[]) assert.match(String(w.house(BUY, cmd)), /owner|co-owner|friend|Walk|not|only/i, JSON.stringify(cmd));
  assert.equal(h.name === 'Mine', false);

  /* 5. stash: the owner goes in, drops a blade on the floor and takes it back: nothing lost or doubled */
  tickPast(w); assert.equal(w.houseDoor(OWN, h.id, true), null); put(w, o, s.x + 2.5, s.y + 3);
  assert.ok(H.inside(H.rects('cottage_timber', s.x, s.y, 'S'), Math.floor(o.s.x), Math.floor(o.s.y)), 'the owner stands inside');
  const stash = giveItem(o, 'dagger'); assert.equal(w.item(OWN, { op: 'drop', item: stash.sid }), null); assert.equal(copies(w, stash.sid), 1);
  const pile = [...w.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.sid === stash.sid))!; assert.ok(pile, 'it lies in the house');
  assert.equal(w.item(OWN, { op: 'take', from: pile.nid, item: stash.sid }), null); assert.equal(copies(w, stash.sid), 1); assert.ok(o.ch.pack.items.some((i: any) => i.sid === stash.sid));
  drain(OWN); census('after the stash');

  /* 6. hire a vendor in the house (only the owner may), stock, price, wage gold in */
  put(w, b, s.x + 2.5, s.y + 4.5);   // the door is open: the buyer walks in
  assert.match(String(w.vendor(BUY, { op: 'place', item: giveItem(b, H.VENDOR.CONTRACT).sid, x: s.x + 2.5, y: s.y + 3.5 })), /own or co-own/); b.ch.pack.items.pop();
  assert.equal(w.vendor(OWN, { op: 'place', item: contract.sid, x: s.x + 2.5, y: s.y + 3.5 }), null);
  const B = w.vendorsOf('realm'); const v = B.live()[0]; assert.ok(v && v.house === h.id && v.owner === OWN); assert.equal(copies(w, contract.sid), 0, 'the contract is used up');
  await commit(w, store, OWN);
  const blade = giveItem(o, 'dagger'), bow = giveItem(o, 'arrow', 40), worth = giveItem(o, 'dagger');
  assert.equal(w.vendor(OWN, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 300, desc: 'Sharp' }), null);
  assert.equal(w.vendor(OWN, { op: 'stock', at: v.keeper.nid, item: bow.sid, price: 80 }), null);
  assert.equal(w.vendor(OWN, { op: 'stock', at: v.keeper.nid, item: worth.sid, price: 5000 }), null);
  for (const i of [blade, bow, worth]) assert.equal(copies(w, i.sid), 1, 'stocked once');
  assert.equal(w.vendor(OWN, { op: 'take', at: v.keeper.nid, item: worth.sid }), null, 'the dear blade is taken off again (but it counts toward the day\'s peak)');
  assert.equal(copies(w, worth.sid), 1); assert.ok(o.ch.pack.items.some((i: any) => i.sid === worth.sid));
  assert.equal(v.peak, 5380); addGold(o, 200); goldIn += 200; assert.equal(w.vendor(OWN, { op: 'give', at: v.keeper.nid, qty: 200 }), null); assert.equal(v.gold, 200);
  await commit(w, store, OWN); census('stocked, wage gold given'); assert.ok(canMove(w, o), 'the owner can walk about in the house'); put(w, o, s.x + 2.5, s.y + 3);
  assert.equal(w.vendor(OWN, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 300 }), 'Take your own goods back instead.');

  /* 7. a second character buys: gold down, item moved (same id), the vendor's gold up, the owner told, nothing duplicated */
  const bg0 = gold(b.ch), vg0 = v.gold; w.vendorOpen(BUY, { at: v.keeper.nid }); const view = lastOf(out, b, 'vendor', 'view'); assert.equal(view.goods.length, 2); assert.equal('gold' in view, false);
  assert.equal(w.vendor(BUY, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 299 }) !== null, true, 'a stale price never buys');
  assert.equal(w.vendor(BUY, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 300 }), null);
  assert.equal(gold(b.ch), bg0 - 300); assert.equal(v.gold, vg0 + 300); assert.ok(b.ch.pack.items.some((i: any) => i.sid === blade.sid)); assert.equal(copies(w, blade.sid), 1);
  assert.equal(v.goods.length, 1); assert.match(lastOf(out, o, 'vendor', 'sold').msg, /sold .* to Buyer for 300 gold/); census('after the sale');
  assert.match(String(w.vendor(OWN, { op: 'collect', at: v.keeper.nid })), /busy/, 'until the buyer\'s write commits the vendor is the buyer\'s');
  await commit(w, store, BUY); drain(OWN, BUY);
  const bal = () => books.reduce((s, e) => s + (e.moves[holder(v.id)] || 0), 0); assert.equal(bal(), v.gold, 'the ledger\'s balance of the vendor equals its gold (give + sale)');
  assert.ok(canMove(w, b), 'the buyer can walk away'); put(w, b, s.x + 2.5, s.y + 4.5);

  /* 8. the wage: a realm day of work, on the peak of the day (5,380 gold listed once today), from the vendor's gold, journalled as a sink */
  assert.equal(wageOf(v), H.VENDOR.WAGE_BASE + Math.floor(5380 / H.VENDOR.WAGE_PER), 'the documented wage: 20 + 1 per 500 of the peak');
  const g1 = v.gold; v.worked = H.VENDOR.DAY; (w as any).vendorClock.set('realm', Date.now() - 10_000); w.vendorPulse('realm');
  const wage = H.VENDOR.WAGE_BASE + Math.floor(5380 / H.VENDOR.WAGE_PER); sinks += wage;
  assert.equal(v.gold, g1 - wage, 'exactly the wage came out of the vendor\'s gold'); assert.equal(v.quit, false); assert.ok(v.worked < H.VENDOR.DAY && v.worked >= 0);
  assert.equal(v.peak, 80, 'the next day starts from what is listed now'); drain(OWN);
  const wrows = books.filter(e => e.op === 'vendor.wage'); assert.equal(wrows.length, 1); assert.equal(wrows[0].category, 'vendor_wage'); assert.equal(wrows[0].gold, -wage);
  assert.equal(bal(), v.gold, 'the books add up exactly after the wage'); census('after the wage');

  /* 9. restart: a new World over the same house rows and the vendors row as saved; everything is back, nobody is stuck */
  await commit(w, store, OWN); const row = JSON.parse(JSON.stringify(B.pack())); const ownerCh = o.ch, buyerCh = b.ch;
  const peak0 = v.peak, worked0 = Math.round(v.worked), gold0 = v.gold, vid = v.id, goods0 = v.goods.map((g: any) => [g.it.sid, g.price]);
  w.remove(OWN); w.remove(BUY);
  const e2 = newWorld(store), w2 = e2.w; const rl = await w2.loadHouses('realm'); assert.deepEqual(rl.skipped, []); assert.equal(rl.loaded, 1); assert.equal(rl.skipped.length, 0);
  const r = w2.restoreVendors('realm', row); assert.equal(r.vendors, 1); assert.equal(r.dropped, 0);
  const h2 = [...w2.housesOf('realm').values()][0] as House; assert.equal(h2.id, h.id); assert.equal(h2.owner, OWN); assert.equal(h2.flags.keyId, h.flags.keyId); assert.equal(h2.doorOpen, false, 'a restart shuts the door');
  assert.ok(COL.houseAt(w2.worldOf('realm'), s.x + 2.5, s.y + 3), 'its walls stand again');
  const o2 = join(w2, OWN, q.x, q.y + .4, ownerCh), b2 = join(w2, BUY, q.x + .6, q.y + .4, buyerCh);
  const B2 = w2.vendorsOf('realm'), v2 = B2.live()[0]; assert.ok(v2); assert.equal(v2.id, vid); assert.equal(v2.gold, gold0); assert.equal(v2.peak, peak0); assert.equal(Math.round(v2.worked), worked0);
  assert.deepEqual(v2.goods.map((g: any) => [g.it.sid, g.price]), goods0); assert.equal(v2.goods[0].desc, '');
  assert.equal(w2.keepers.get(v2.keeper.nid)!.post.kind, 'vendor'); assert.equal([...w2.keepers.values()].filter(k => k.post.kind === 'vendor').length, 1);
  assert.equal(w2.houseDoor(BUY, h2.id, true), 'This door is locked.', 'the lock came back'); tickPast(w2); assert.equal(w2.houseDoor(OWN, h2.id, true), null); assert.equal(w2.houseWrites(OWN).length, 0, 'a restart left nothing unsaved');
  assert.ok(canMove(w2, o2) && canMove(w2, b2));

  /* 10. after the restart: a second sale, the owner collects exactly the takings, dismisses, takes everything back */
  put(w2, o2, s.x + 2.5, s.y + 3); put(w2, b2, s.x + 2.5, s.y + 4.5);
  const money2 = () => gold(o2.ch) + gold(b2.ch) + v2.gold; const total2 = money2();
  const arrows = v2.goods[0].it; const sold0 = gold(b2.ch);
  assert.equal(w2.vendor(BUY, { op: 'buy', at: v2.keeper.nid, item: arrows.sid, price: 80 }), null); assert.equal(gold(b2.ch), sold0 - 80); assert.equal(money2(), total2);
  assert.equal(copies(w2, arrows.sid), 1); await commit(w2, store, BUY);
  const og = gold(o2.ch), takings = v2.gold; assert.ok(takings > 0);
  assert.equal(w2.vendor(OWN, { op: 'collect', at: v2.keeper.nid }), null); assert.equal(gold(o2.ch), og + takings); assert.equal(v2.gold, 0); assert.equal(money2(), total2);
  await commit(w2, store, OWN);
  assert.equal(w2.vendor(OWN, { op: 'stock', at: v2.keeper.nid, item: worth.sid, price: 900 }), null); assert.equal(copies(w2, worth.sid), 1);
  assert.equal(w2.vendor(OWN, { op: 'dismiss', at: v2.keeper.nid }), null);
  assert.ok(o2.ch.pack.items.some((i: any) => i.sid === worth.sid) || o2.ch.bank.items.some((i: any) => i.sid === worth.sid), 'the stock came back to its owner'); assert.equal(copies(w2, worth.sid), 1);
  assert.equal(w2.keepers.has(v2.keeper.nid), false); assert.equal(B2.live().length, 0);
  await commit(w2, store, OWN); assert.equal(B2.pack().v.length, 0, 'the saved row no longer holds the vendor'); assert.equal(w2.vendorDue(OWN), false);
  assert.equal(money2(), total2); assert.ok(canMove(w2, o2) && canMove(w2, b2));
  /* the books: every gold movement of the vendor over its life nets to nothing once dismissed */
  drain(OWN, BUY); const e2books = [...books, ...e2.L.takeCharacter(OWN), ...e2.L.takeCharacter(BUY), ...e2.L.takeSys('realm', 'vendors')];
  assert.equal(e2books.reduce((s, e) => s + (e.moves[holder(vid)] || 0), 0), 0, 'what went into the vendor equals what came out (sales, wage, collect, dismiss)');
});
