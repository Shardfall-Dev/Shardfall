/* MP-06-02: secure two-party trade online (server/src/world/trade.ts, World.trade / tradeCommit, docs/server/TRADE.md). */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { allItems } from '../../../server/src/world/items';
import { World, type Actor } from '../../../server/src/world/world';
import { Ledger } from '../../../server/src/world/ledger';
import { TRADE } from '../../../server/src/world/trade';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = Object.assign({}, loadPopulation(ROOT, loadTerrain(ROOT)), { spawners: [] }); const SIM = adapter.loadSim();
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const SETTLE = TRADE.settle; TRADE.settle = 0;   // most tests accept at once; 'an acceptance counts only…' checks the wait
let n = 0;
function person() {
  const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
}
function world() {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 3 } });
  const out: [Actor, string, any][] = []; const pairs: [string, string][] = []; const saved: string[] = [];
  w.setSink((a, t, p) => out.push([a, t, p])); w.ledger = new Ledger(); w.onError = () => {};
  w.onInventory = a => saved.push(a.characterId); w.onPair = (a, b) => pairs.push([a.characterId, b.characterId]);
  return { w, out, pairs, saved };
}
function spot() { for (let y = 500; y < 1400; y += 7) for (let x = 800; x < 2400; x += 9) if (COL.canStand(T.world, x, y) && COL.canStand(T.world, x + 1, y) && COL.canStand(T.world, x + 2, y)) return { x, y }; throw new Error('no spot'); }
function join(w: World, name: string, x: number, y: number, ch = person()) {
  ch.pack.items.push(SF.newItem('dagger', 1));   // something whole and tradeable in every backpack
  return w.add({ characterId: name, accountId: 'acc-' + name, realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: 'quay' }).actor;
}
function pair() {
  const o = spot(), env = world(), a = join(env.w, 'Ann', o.x, o.y), b = join(env.w, 'Bo', o.x + 1, o.y);
  env.w.step();   // each comes into the other's view
  return Object.assign(env, { a, b });
}
const give = (w: World, a: Actor, id: string, q: number) => { const it = SF.newItem(id, q); a.ch.pack.items.push(it); w.inventoryChanged(a, false); return it; };
const tradeMsgs = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'trade').map(m => m[2]);
const last = (out: [Actor, string, any][], a: Actor) => tradeMsgs(out, a).pop();
const gold = (a: Actor) => SF.count(a.ch.pack, 'gold');
const nonGold = (a: Actor) => a.ch.pack.items.find((i: any) => SF.ITEMS[i.id].trade && i.id !== 'gold' && !SF.ITEMS[i.id].stack);

test('protocol: trade is a client message now (no longer reserved), each op with exactly its fields', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'trade', p }));
  const id = '11111111-1111-4111-8111-111111111111';
  assert.ok(!P.RESERVED.includes('trade'));
  for (const p of [{ op: 'open', nid: 4 }, { op: 'add', id: 1, item: id }, { op: 'add', id: 1, item: id, qty: 3 }, { op: 'remove', id: 1, item: id }, { op: 'gold', id: 1, gold: 0 },
    { op: 'gold', id: 2, gold: 150 }, { op: 'accept', id: 1, rev: 3 }, { op: 'unaccept', id: 1 }, { op: 'cancel', id: 1 }]) assert.ok(ok(p).ok, JSON.stringify(p));
  for (const p of [{ op: 'open' }, { op: 'open', nid: 0 }, { op: 'open', nid: 3, id: 1 }, { op: 'add', id: 1 }, { op: 'add', id: 1, item: 'sword' }, { op: 'add', id: 1, item: id, qty: 0 },
    { op: 'add', id: 1, item: id, gold: 5 }, { op: 'gold', id: 1, gold: -1 }, { op: 'gold', id: 1, gold: 1.5 }, { op: 'accept', id: 1 }, { op: 'accept', id: 1, rev: 0 }, { op: 'cancel' },
    { op: 'give', id: 1 }, { op: 'cancel', id: 1, item: id }]) assert.equal(ok(p).ok, false, JSON.stringify(p));
});

test('opening: another character in view within 3 m; never yourself, a ghost, from afar, or someone already trading', () => {
  const { w, out, a, b } = pair(); const o = spot();
  assert.equal(w.trade('Ann', { op: 'open', nid: a.nid }), 'Choose another player to trade with.');
  assert.equal(w.trade('Ann', { op: 'open', nid: 99999 }), 'Choose another player to trade with.');
  b.ghost = true; assert.equal(w.trade('Ann', { op: 'open', nid: b.nid }), 'You cannot trade with a ghost.'); b.ghost = false;
  b.s.x = o.x + 3.5; assert.match(w.trade('Ann', { op: 'open', nid: b.nid })!, /Walk up to Bo/); b.s.x = o.x + 1;
  assert.equal(w.trade('Ann', { op: 'open', nid: b.nid }), null);
  const oa = last(out, a), ob = last(out, b);
  assert.equal(oa.k, 'open'); assert.equal(ob.k, 'open'); assert.equal(oa.id, ob.id); assert.equal(oa.rev, 1);
  assert.deepEqual(oa.with, { nid: b.nid, name: 'Bo' }); assert.deepEqual(ob.with, { nid: a.nid, name: 'Ann' });
  assert.deepEqual(oa.mine, { items: [], gold: 0, ok: false });
  assert.equal(w.trade('Ann', { op: 'open', nid: b.nid }), 'You are already trading.');
  const c = join(w, 'Cy', o.x, o.y + 1); w.step();
  assert.equal(w.trade('Cy', { op: 'open', nid: b.nid }), 'Bo is already trading.');
  assert.equal(w.trade('Cy', { op: 'add', id: oa.id, item: nonGold(c).sid }), 'That trade is over.', 'only its two traders touch a trade');
});

test('offers: what is offered shows on both sides; every change is a new revision and takes both acceptances back', () => {
  const { w, out, a, b } = pair(); w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(out, a).id;
  const sw = nonGold(a);
  assert.equal(w.trade('Ann', { op: 'add', id, item: sw.sid }), null);
  let va = last(out, a), vb = last(out, b);
  assert.equal(va.rev, 2); assert.equal(va.mine.items.length, 1); assert.equal(va.mine.items[0].id, sw.sid); assert.equal(va.mine.items[0].itemDef, sw.id);
  assert.deepEqual(vb.theirs, va.mine, 'Bo sees exactly what Ann offers');
  assert.ok(a.ch.pack.items.includes(sw), 'nothing leaves the backpack while the window is open');
  /* Bo accepts revision 2; Ann adds gold: revision 3, Bo's acceptance is gone, and accepting the old revision is refused */
  give(w, a, 'gold', 500);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: 2 }), null); assert.equal(last(out, a).theirs.ok, true);
  assert.equal(w.trade('Ann', { op: 'gold', id, gold: 120 }), null);
  va = last(out, a); assert.equal(va.rev, 3); assert.equal(va.mine.gold, 120); assert.equal(va.theirs.ok, false);
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: 2 }), 'The offer changed. Look again before you accept.');
  assert.equal(w.trade('Ann', { op: 'gold', id, gold: 10_000 }), `You carry only ${gold(a)} gold.`);
  /* gold goes as an amount, never as an item; protected things are refused */
  assert.equal(w.trade('Ann', { op: 'add', id, item: a.ch.pack.items.find((i: any) => i.id === 'gold').sid }), 'Offer gold as an amount.');
  const prot = a.ch.pack.items.find((i: any) => !SF.ITEMS[i.id].trade) || Object.values(a.ch.equip).find((i: any) => i && !SF.ITEMS[i.id].trade);
  if (prot) assert.match(w.trade('Ann', { op: 'add', id, item: (prot as any).sid })!, /cannot be traded|not in your backpack/);
  assert.equal(w.trade('Ann', { op: 'remove', id, item: sw.sid }), null); assert.equal(last(out, a).mine.items.length, 0); assert.equal(last(out, a).rev, 4);
  assert.equal(w.trade('Ann', { op: 'remove', id, item: sw.sid }), 'That is not on your side.');
});

test('both accept the same revision: the offers change hands at once, gold is conserved, one journal row, one pair write', () => {
  const { w, out, pairs, saved, a, b } = pair(); w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(out, a).id;
  give(w, a, 'gold', 300); const bandB = give(w, b, 'bandage', 20);
  const sw = nonGold(a), g0a = gold(a), g0b = gold(b);
  w.trade('Ann', { op: 'add', id, item: sw.sid }); w.trade('Ann', { op: 'gold', id, gold: 250 });
  w.trade('Bo', { op: 'add', id, item: bandB.sid, qty: 7 });
  const rev = last(out, a).rev; saved.length = 0;
  assert.equal(w.trade('Ann', { op: 'accept', id, rev }), null); assert.equal(pairs.length, 0, 'one acceptance moves nothing');
  assert.equal(w.trade('Bo', { op: 'accept', id, rev }), null);
  assert.deepEqual(pairs, [['Ann', 'Bo']], 'both characters handed to the gateway as one write'); assert.deepEqual(saved, [], 'never one of them alone');
  assert.ok(b.ch.pack.items.some((i: any) => i.sid === sw.sid), 'the sword is Bo\'s, with its id'); assert.ok(!allItems(a.ch).some((i: any) => i.sid === sw.sid));
  assert.equal(gold(a), g0a - 250); assert.equal(gold(b), g0b + 250);
  assert.equal(SF.count(a.ch.pack, 'bandage') >= 7, true); assert.equal(bandB.qty, 13, 'Bo keeps the rest of the stack');
  /* every id is unique across both characters (the split-off bandages and gold got their own) */
  const ids = allItems(a.ch).concat(allItems(b.ch)).map((i: any) => i.sid); assert.equal(new Set(ids).size, ids.length);
  const da = last(out, a), db = last(out, b);
  assert.equal(da.k, 'done'); assert.deepEqual(da.got.find((x: any) => x.itemDef === 'bandage'), { itemDef: 'bandage', qty: 7 });
  assert.ok(db.got.some((x: any) => x.itemDef === 'gold' && x.qty === 250)); assert.ok(db.got.some((x: any) => x.itemDef === sw.id));
  const rows = w.ledger!.takeCharacter('Ann'); assert.equal(rows.length, 1); const r = rows[0];
  assert.equal(r.op, 'trade'); assert.equal(r.gold, 0); assert.deepEqual(r.moves, { Ann: -250, Bo: 250 }); assert.equal(r.category, null);
  assert.ok(r.items.some(m => m.sid === sw.sid && m.from === 'Ann' && m.to === 'Bo')); assert.ok(r.items.some(m => m.def === 'bandage' && m.qty === 7 && m.from === 'Bo' && m.to === 'Ann'));
  assert.deepEqual(w.ledger!.takeCharacter('Bo'), [], 'one row for the trade, with the first trader');
  assert.equal(w.trades.size, 0); assert.equal(w.trade('Ann', { op: 'cancel', id }), 'That trade is over.');
});

test('an offered item that leaves the backpack leaves the offer (a new revision); a pack that cannot carry it refuses the trade and nothing moves', () => {
  const { w, out, pairs, a, b } = pair(); w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(out, a).id;
  const sw = nonGold(a); w.trade('Ann', { op: 'add', id, item: sw.sid }); const r0 = last(out, a).rev;
  w.trade('Bo', { op: 'accept', id, rev: r0 });
  assert.equal(w.item('Ann', { op: 'equip', item: sw.sid }), null);   // worn now: no longer in the backpack
  const v = last(out, b); assert.equal(v.theirs.items.length, 0); assert.ok(v.rev > r0); assert.equal(v.mine.ok, false);
  /* a heavy load Bo cannot carry */
  assert.equal(w.item('Ann', { op: 'unequip', slot: Object.keys(a.ch.equip).find(k => a.ch.equip[k] === sw)! }), null);
  const ore = give(w, a, 'ore', 1); const kg = SF.itemKg({ id: 'ore', qty: 1 }) || 1; ore.qty = Math.ceil((SF.carryKg(b.ch) + 20) / kg); w.inventoryChanged(a, false);
  w.trade('Ann', { op: 'add', id, item: ore.sid }); w.trade('Ann', { op: 'add', id, item: sw.sid });
  const before = JSON.stringify([a.ch.pack.items.map((i: any) => [i.sid, i.qty]), b.ch.pack.items.map((i: any) => [i.sid, i.qty])]);
  const rev = last(out, a).rev; w.trade('Ann', { op: 'accept', id, rev });
  const why = w.trade('Bo', { op: 'accept', id, rev }); assert.match(why!, /^Bo cannot take that/);
  assert.equal(JSON.stringify([a.ch.pack.items.map((i: any) => [i.sid, i.qty]), b.ch.pack.items.map((i: any) => [i.sid, i.qty])]), before, 'both backpacks as they were');
  assert.deepEqual(pairs, []); assert.equal(w.ledger!.takeCharacter('Ann').length, 0);
  const s = last(out, a); assert.equal(s.k, 'state'); assert.equal(s.mine.ok, false); assert.equal(s.theirs.ok, false); assert.equal(w.trades.size, 1, 'the trade stays open');
});

test('a fault half-way puts both characters back; the gateway can hold a trade back while a write is unsaved', () => {
  const { w, out, pairs, a, b } = pair(); w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(out, a).id;
  give(w, a, 'gold', 90); w.trade('Ann', { op: 'gold', id, gold: 90 }); const sw = nonGold(b); w.trade('Bo', { op: 'add', id, item: sw.sid });
  const before = JSON.stringify([allItems(a.ch).map((i: any) => [i.sid, i.qty]), allItems(b.ch).map((i: any) => [i.sid, i.qty])]);
  const real = w.ledger!.character.bind(w.ledger!); (w.ledger as any).character = () => { throw new Error('injected'); };
  let rev = last(out, a).rev; w.trade('Ann', { op: 'accept', id, rev });
  assert.equal(w.trade('Bo', { op: 'accept', id, rev }), 'The trade could not be completed.');
  assert.equal(JSON.stringify([allItems(a.ch).map((i: any) => [i.sid, i.qty]), allItems(b.ch).map((i: any) => [i.sid, i.qty])]), before); assert.deepEqual(pairs, []);
  (w.ledger as any).character = real;
  w.pairBlock = () => 'Something is still being saved. Accept again in a moment.';
  rev = last(out, a).rev; w.trade('Ann', { op: 'accept', id, rev });
  assert.equal(w.trade('Bo', { op: 'accept', id, rev }), 'Something is still being saved. Accept again in a moment.'); assert.deepEqual(pairs, []);
  w.pairBlock = () => null;
  w.trade('Ann', { op: 'accept', id, rev }); assert.equal(w.trade('Bo', { op: 'accept', id, rev }), null); assert.equal(pairs.length, 1);
});

test('a trade ends without moving anything on cancel, walking apart, death, a lost connection or five idle minutes', () => {
  const ends: string[] = [];
  const run = (how: (e: ReturnType<typeof pair>) => void, died = false) => {
    const e = pair(); e.w.trade('Ann', { op: 'open', nid: e.b.nid }); const id = last(e.out, e.a).id; const sw = nonGold(e.a);
    e.w.trade('Ann', { op: 'add', id, item: sw.sid }); how(e);
    const c = last(e.out, e.b); assert.equal(c.k, 'closed'); ends.push(c.why); assert.equal(e.w.trades.size, 0);
    if (!died) assert.ok(e.a.ch.pack.items.includes(sw)); assert.ok(!allItems(e.b.ch).includes(sw)); assert.deepEqual(e.pairs, []);
  };
  run(e => e.w.trade('Ann', { op: 'cancel', id: last(e.out, e.a).id }));
  run(e => { e.b.s.x += TRADE.keep + 1; for (let i = 0; i < 12; i++) e.w.step(); });
  run(e => (e.w as any).damagePlayer(e.a, 999, 'test'), true);   // its belongings go to its body, as any death
  run(e => e.w.detach('Bo'));
  run(e => { const t = [...e.w.trades.values()][0]; t.at -= TRADE.idle + 1; for (let i = 0; i < 12; i++) e.w.step(); });
  assert.match(ends[0], /Ann cancelled/); assert.match(ends[1], /moved apart/); assert.match(ends[2], /Ann died/); assert.match(ends[3], /Bo lost the connection/); assert.match(ends[4], /five minutes/);
});

test('security review: an offered item that changes in place is a new revision; an acceptance counts only 1.5 s after a change; a no stays a no', () => {
  const { w, out, a, b } = pair(); w.trade('Ann', { op: 'open', nid: b.nid }); const id = last(out, a).id;
  const sw = nonGold(a); w.trade('Ann', { op: 'add', id, item: sw.sid }); const r0 = last(out, a).rev;
  assert.equal(w.trade('Bo', { op: 'accept', id, rev: r0 }), null); assert.equal(last(out, a).theirs.ok, true);
  sw.cond = 3; w.inventoryChanged(a, false);   // worn down in place (same id, same quantity): a dug map, poisoned food, a tool's uses alike
  const v = last(out, b); assert.ok(v.rev > r0); assert.equal(v.mine.ok, false); assert.equal(v.theirs.items[0].props.cond, 3);
  TRADE.settle = SETTLE;
  try {
    w.trade('Ann', { op: 'gold', id, gold: 0 }); w.trade('Ann', { op: 'remove', id, item: sw.sid }); w.trade('Ann', { op: 'add', id, item: sw.sid });
    const rev = last(out, a).rev;
    assert.equal(w.trade('Bo', { op: 'accept', id, rev }), 'The offer just changed. Look again before you accept.');
    for (let i = 0; i < Math.ceil(SETTLE / MV.STEP) + 1; i++) w.step();
    assert.equal(w.trade('Bo', { op: 'accept', id, rev }), null);
  } finally { TRADE.settle = 0; }
  /* Bo says no: Ann cannot open on Bo again for a while (Bo still can on Ann) */
  assert.equal(w.trade('Bo', { op: 'cancel', id }), null);
  for (let i = 0; i < Math.ceil(TRADE.openCd / MV.STEP) + 1; i++) w.step();
  assert.equal(w.trade('Ann', { op: 'open', nid: b.nid }), 'Bo does not want to trade right now.');
  assert.equal(w.trade('Bo', { op: 'open', nid: a.nid }), null);
});
