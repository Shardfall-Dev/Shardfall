/* Gameplay audit II, item 6: housing at 200 actors. 100 owners buy a cottage deed at the architect (w.counter buy), place it on
   open land (w.house place), and each has a visitor: the locked door refuses the visitor; the owner locks an item down and secures
   a lockbox with a dagger in it (w.house down / secure / put), lists the visitor as a friend, opens the box to friends and the
   visitor takes the dagger (w.house access / take). 20 owners hire a vendor (vendor contract, w.vendor place / stock), their
   visitor buys from it, the owner collects. 20 owners give their house to their visitor (w.house transfer / accept). 10 owners
   leave the world without paying; four weeks of the upkeep pass (w.housePass) while the other 90 houses are prepaid; the 10
   fall into ruins and the visitors take what lay in them. Every change is written through an in-memory house store the way the
   gateway commits it (houseWrites, houseItemWrites, the vendors row, the fall write).
   Checked: every gold piece and item against the journal (houses' purses, vendors' purses, the ground), unique ids, no World
   error, every house row and item row in the store matches the world, the tick time.
   Test setup, said here: owners start with 40,000 gold (a deed is 30,000), the visitors with 10,000; the plots are found by the
   shared placement rules; creatures near a plot are sent away first; the upkeep clock is moved by the test, a week at a time. */
import test from 'node:test';
import assert from 'node:assert/strict';
import H = require('../../shared/housing');
import GH = require('../../shared/greenhand');
import { loadHousingMask, MemoryHouseStore } from '../../server/src/world/housing';
import { ROOT, SF, T, COL, world, join, character, give, timing, commandTiming, census, journal, conservation, ops, secs, steps, canWalk, type Actor } from './2026-12-17-ga2-lib';

const MASK = loadHousingMask(ROOT, T.hash);
const FEE = H.PLANS.cottage_timber.upkeep;
function person(name: string, gold: number) { const ch = character(name, [['swordsmanship', 50], ['tactics', 30], ['healing', 20]]); ch.pack.items = ch.pack.items.filter((i: any) => i.id !== 'gold'); ch.bank.items = ch.bank.items.filter((i: any) => i.id !== 'gold'); give(ch, 'gold', gold); return ch; }

test('housing: 100 owners place, lock, secure, befriend, hire vendors, give houses away and lose houses to ruins; all conserved', async () => {
  const { w, L } = world(); const store = new MemoryHouseStore(); w.attachHousing(MASK, store); (w as any).vendorsLive = true;
  const clock = { t: Math.floor(Date.now() / 1000) }; (w as any).houseWall = () => clock.t * 1000; (w as any).housesLoaded.add('realm');
  const pop = w.population('realm') as any; w.placeKeepers('realm');
  const arch = [...w.keepers.values()].find(k => k.post.role === 'architect')!; assert.ok(arch, 'the architect');
  const ap = COL.nearestStand(T.world, arch.s.x, arch.s.y + 1.2, 6)!;
  const pairs: { o: Actor; v: Actor; plot: { x: number; y: number }; h: any }[] = [];
  for (let i = 0; i < 100; i++) pairs.push({ o: join(w, 'Owner' + i, ap.x, ap.y, person('Owner' + i, 40000), { greenhand: GH.veteran() }), v: join(w, 'Visitor' + i, ap.x, ap.y, person('Visitor' + i, 10000), { greenhand: GH.veteran() }), plot: { x: 0, y: 0 }, h: null });
  const all = pairs.flatMap(p => [p.o, p.v]), ids = all.map(a => a.characterId);
  /* what each owner will keep in the house (test setup, before the census): a stool to lock down, a lockbox, a dagger; and a
     blade for those who will stock a vendor */
  const kit = new Map<Actor, any>(); pairs.forEach((p, i) => { kit.set(p.o, { lamp: give(p.o.ch, 'fn_stool'), box: give(p.o.ch, 'lockbox'), blade: give(p.o.ch, 'dagger'), sale: i < 40 ? give(p.o.ch, 'dagger') : null }); });
  steps(w, 2);
  const c0 = census(w); const tm = timing(w); const cmds = commandTiming(w, ['counter', 'house', 'houseDoor', 'vendor', 'item', 'housePass']);
  const tally = { deeds: 0, placed: 0, placeRefused: {} as Record<string, number>, doorRefused: 0, lockdowns: 0, lockRefused: {} as Record<string, number>, secured: 0, put: 0, friends: 0, access: 0, friendTook: 0, contracts: 0, vendors: 0, stocked: 0, vendorSales: 0, collected: 0,
    transfers: 0, prepaid: 0, fell: 0, ruinPiles: 0, ruinTakes: 0, ruinItems: 0, writes: 0, itemWrites: 0 };
  const commit = async (id: string) => {
    const hs = w.houseWrites(id); for (const h of hs) { if (store.rows.some(r => r.id === h.id)) await store.updateIn(null as any, h); else await store.insertIn(null as any, h); } w.housesWritten(hs.map(h => ({ id: h.id, realmId: h.realmId, rev: h.rev }))); tally.writes += hs.length;
    const l = w.houseItemWrites(id); await store.itemsIn(null as any, l); w.houseItemsWritten(l); tally.itemWrites += l.length;
    for (const B of (w as any).vendorBooks.values()) B.pack(id); w.vendorsSaved(id);
  };
  const put = (a: Actor, x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); };
  /* 1. the deeds, one owner after another at the architect's counter */
  for (const p of pairs) { put(p.o, ap.x, ap.y); if (w.counter(p.o.characterId, { op: 'buy', at: arch.nid, itemDef: 'deed_cottage_timber' }) === null) tally.deeds++; }
  /* 2. the plots: open land by the shared rules, spread out; creatures near a plot sent away; the owner stands south of the door */
  const plots: { x: number; y: number }[] = [];
  for (let y = 600; y < MASK.H - 30 && plots.length < 140; y += 16) for (let x = 700; x < MASK.W - 30 && plots.length < 140; x += 16)
    if (H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok && COL.canStand(T.world, x + 2.5, y + 9.5)) plots.push({ x, y });
  let pi = 0;
  for (const p of pairs) {
    const deed = p.o.ch.pack.items.find((i: any) => i.id === 'deed_cottage_timber'); if (!deed) continue;
    for (; pi < plots.length && !p.h; pi++) { const s = plots[pi]; for (const c of [...pop.creatures]) if (Math.hypot(c.s.x - s.x - 4, c.s.y - s.y - 4) < 14) pop.banish(c);
      put(p.o, s.x + 2.5, s.y + 9.5); p.o.peaceAt = w.now - 20; const r = w.house(p.o.characterId, { op: 'place', deed: deed.sid, x: s.x, y: s.y, side: 'S' });
      if (r) { tally.placeRefused[r] = (tally.placeRefused[r] || 0) + 1; continue; } p.h = [...w.housesOf('realm').values()].find(h => h.owner === p.o.characterId); p.plot = s; tally.placed++; }
    await commit(p.o.characterId);
  }
  const housed = pairs.filter(p => p.h);
  const door = (p: typeof pairs[0]) => H.outside(H.doorOf('cottage_timber', p.plot.x, p.plot.y, 'S')!);
  const inside = (a: Actor, p: typeof pairs[0], dx = 0) => put(a, p.plot.x + 2.5 + dx, p.plot.y + 3);
  /* 3. the locked door, the lock downs, the secure box and the friend */
  for (const p of housed) {
    const q = door(p); put(p.v, q.x + .6, q.y + .4); put(p.o, q.x, q.y + .4); (w as any).tick += 20;
    if (w.houseDoor(p.v.characterId, p.h.id, true) === 'This door is locked.') tally.doorRefused++;
    (w as any).tick += 20; w.houseDoor(p.o.characterId, p.h.id, true); inside(p.o, p);
    const { lamp, box, blade } = kit.get(p.o);
    { const r = w.house(p.o.characterId, { op: 'down', id: p.h.id, item: lamp.sid }); if (r === null) tally.lockdowns++; else tally.lockRefused[r] = (tally.lockRefused[r] || 0) + 1; }
    if (w.house(p.o.characterId, { op: 'secure', id: p.h.id, item: box.sid }) === null) tally.secured++;
    if (w.house(p.o.characterId, { op: 'put', id: p.h.id, box: box.sid, item: blade.sid }) === null) tally.put++;
    put(p.v, q.x + .4, q.y + .2); steps(w, 1);
    if (w.house(p.o.characterId, { op: 'list', id: p.h.id, list: 'friends', nid: p.v.nid }) === null) tally.friends++;
    if (w.house(p.o.characterId, { op: 'access', id: p.h.id, box: box.sid, access: 'friend' }) === null) tally.access++;
    await commit(p.o.characterId);
    inside(p.v, p, .6); if (w.house(p.v.characterId, { op: 'take', id: p.h.id, item: blade.sid }) === null) tally.friendTook++;
    await commit(p.v.characterId);
    (p as any).box = box;
  }
  /* 4. vendors: 20 owners hire one, stock a blade at 300, the visitor buys, the owner collects */
  for (const p of housed.slice(0, 20)) {
    put(p.o, ap.x, ap.y); if (w.counter(p.o.characterId, { op: 'buy', at: arch.nid, itemDef: H.VENDOR.CONTRACT }) === null) tally.contracts++;
    const contract = p.o.ch.pack.items.find((i: any) => i.id === H.VENDOR.CONTRACT); inside(p.o, p);
    if (!contract || w.vendor(p.o.characterId, { op: 'place', item: contract.sid, x: p.plot.x + 2.5, y: p.plot.y + 3.5 }) !== null) continue; tally.vendors++;
    const v = w.vendorsOf('realm').live().find((x: any) => x.house === p.h.id)!; await commit(p.o.characterId);
    const blade = kit.get(p.o).sale;
    if (w.vendor(p.o.characterId, { op: 'stock', at: v.keeper.nid, item: blade.sid, price: 300 }) === null) tally.stocked++; await commit(p.o.characterId);
    inside(p.v, p, .8); if (w.vendor(p.v.characterId, { op: 'buy', at: v.keeper.nid, item: blade.sid, price: 300 }) === null) tally.vendorSales++; await commit(p.v.characterId);
    if (w.vendor(p.o.characterId, { op: 'collect', at: v.keeper.nid }) === null) tally.collected++; await commit(p.o.characterId);
  }
  /* 5. 20 owners give their house to their visitor (who owns none) */
  for (const p of housed.slice(20, 40)) { const q = door(p); put(p.o, q.x, q.y + .4); put(p.v, q.x + .8, q.y + .6); steps(w, 1);
    if (w.house(p.o.characterId, { op: 'transfer', id: p.h.id, nid: p.v.nid }) === null && w.house(p.v.characterId, { op: 'accept', id: p.h.id }) === null) tally.transfers++;
    await commit(p.v.characterId); await commit(p.o.characterId); }
  /* 6. the upkeep: 90 houses prepaid four weeks; 10 owners leave the world unpaid with empty banks; four weekly passes */
  const ruined = housed.slice(90, 100), payers = housed.slice(0, 90);
  for (const p of payers) { const who = p.h.owner === p.o.characterId ? p.o : p.v; const q = door(p); put(who, q.x, q.y + .4); const g = Math.min(4 * FEE, SF.count(who.ch.pack, 'gold'));
    if (g >= 4 * FEE && w.house(who.characterId, { op: 'prepay', id: p.h.id, gold: 4 * FEE }) === null) tally.prepaid++; await commit(who.characterId); }
  const goneChars = new Map<string, any>(); for (const p of ruined) { p.o.ch.bank.items = p.o.ch.bank.items.filter((i: any) => i.id !== 'gold'); goneChars.set(p.o.characterId, p.o); }
  const fallen: any[] = []; const t0 = clock.t;
  for (let wk = 1; wk <= 4; wk++) {
    if (wk === 1) for (const p of ruined) { await commit(p.o.characterId); w.remove(p.o.characterId); }
    clock.t = t0 + wk * H.WEEK + 5; const banks = new Map<string, number>(); for (const p of ruined) banks.set(p.o.characterId, 0);
    const r = w.housePass('realm', banks); for (const h of r.write) { await store.updateIn(null as any, h); } w.houseRealmWritten(r.write.map(h => ({ id: h.id, realmId: h.realmId, rev: h.rev, up: '' })), true);
    for (const f of r.fell) { fallen.push(f); const rows = L.takeSys('realm', f.key); await store.realmTx(null as any, rows, c => store.fallIn(c, f.id, f.realmId)); w.houseFallWritten(f, w.mark()); (L as any).putBackSys('realm', f.key, rows); }
    for (const p of payers) { const who = p.h.owner === p.o.characterId ? p.o : p.v; await commit(who.characterId); }
    steps(w, 2);
  }
  tally.fell = fallen.length;
  /* 7. the visitors take what the ruins held (anyone's once the fall is written) */
  for (const p of ruined) { const piles = [...w.remains.values()].filter(r => fallen.some(f => f.piles.includes(r.id)) && Math.hypot(r.s.x - p.plot.x - 2.5, r.s.y - p.plot.y - 3) < 8); tally.ruinPiles += piles.length;
    for (const r of piles) { const sp = COL.nearestStand(w.worldOf('realm'), r.s.x + .3, r.s.y, 3); if (sp) put(p.v, sp.x, sp.y); tally.ruinItems += r.cont.items.length; if (w.item(p.v.characterId, { op: 'takeall', from: r.nid }) === null) tally.ruinTakes++; } }
  tm.pause(); const run = tm.summary();
  /* the store agrees with the world: one row per standing house, owners match, item rows = what the houses hold */
  const standing = [...w.housesOf('realm').values()]; const rowsOk = standing.filter(h => store.rows.some(r => r.id === h.id && r.owner_id === h.owner)).length;
  const itemsWorld = standing.reduce((s, h) => s + h.store.size, 0), itemsStore = store.items.length;
  const walkers = all.filter(a => w.actors.get(a.characterId) === a).slice(0, 20).filter(a => canWalk(w, a)).length;
  const c1 = census(w, [...goneChars].map(([id, ch]) => [id, [...ch.ch.pack.items, ...ch.ch.bank.items, ...Object.values(ch.ch.equip).filter(Boolean)]] as [string, any[]]));
  const es = journal(L); const holders = new Set<string>([...ids, 'ground', ...Object.keys(c0.gold), ...Object.keys(c1.gold)]); for (const e of es) for (const k in e.moves) if (k.startsWith('house:') || k.startsWith('vendor:')) holders.add(k);
  const cons = conservation(c0, c1, es, [...holders], true);   // a deed becomes its house, a contract its vendor, a house hands out keys
  const report = { actors: all.length, ...tally, placed: housed.length, standing: standing.length, storeRows: store.rows.length, storeRowsMatch: rowsOk, itemsInHouses: itemsWorld, itemRowsInStore: itemsStore, walkersOf20: walkers,
    journalOps: ops(es), conservation: cons, dupes: c1.dupes.length, badShapes: c1.bad.length, worldErrors: w.stats.errors, undoFailed: w.stats.undoFailed, tick: run, commands: cmds() };
  console.log('GA2_HOUSING ' + JSON.stringify(report));
  assert.equal(w.stats.errors, 0, 'no World error'); assert.equal(c1.dupes.length, 0); assert.equal(c1.bad.length, 0);
  assert.equal(housed.length, 100, 'every owner placed a house'); assert.equal(tally.doorRefused, 100, 'a locked door refuses a visitor');
  assert.equal(tally.friendTook, 100, 'a friend takes from a box open to friends'); assert.equal(tally.vendorSales, 20); assert.equal(tally.transfers, 20);
  assert.equal(tally.fell, 10, 'four unpaid weeks: the ten houses fell'); assert.equal(standing.length, 90, 'the paid ones stand');
  assert.equal(store.rows.length, 90); assert.equal(rowsOk, 90, 'the store holds every standing house under its owner'); assert.equal(itemsStore, itemsWorld, 'item rows = what the houses hold');
  assert.deepEqual(cons.goldMismatch, {}, 'every holder\'s gold (characters, houses\' purses, vendors, ground) changed by its journal moves'); assert.equal(cons.supplyDelta, cons.journalNet, 'gold that exists changed by sources minus sinks');
  assert.deepEqual(cons.itemMismatch, {}, 'items changed by what the journal made minus destroyed');
  assert.equal(walkers, 20, 'nobody stuck');
});
