/* SBX-3 crafting work orders (docs/design/WORK_ORDERS.md): the rules (src/workorders.js SF.WORK) and the counter online
   (counter { op: 'order', act: 'take' | 'fill' }): the hour's offer, the item, what fits, the pay from the keeper's purse (D-03), the
   reward, the refusals and the journal's 'work_order' source. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import P = require('../../../shared/protocol');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { PURSES } from '../../../server/src/world/purses';
import { Ledger } from '../../../server/src/world/ledger';
import { World, cleanWorkOrders, type Actor } from '../../../server/src/world/world';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const ECO = loadEconomy(ROOT, T.hash);
const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION; const W = SF.WORK;
let n = 0;
const sid = () => '00000000-0000-4000-9000-' + String(++n).padStart(12, '0');
function smith(skill: number) {
  const v = R.validateCreation({ name: 'Anvil', look: CR.defaultLook('male'), str: 50, dex: 20, int: 10, skills: [['blacksmithy', 50], ['mining', 30], ['tactics', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i)));
  ch.skills.blacksmithy.v = skill * 10; return ch;
}
function beside(who: string, skill = 80) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5 }, combat: { SF, seed: 9 }, economy: ECO });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); const L = new Ledger(() => CLOCK_EPOCH_MS); w.ledger = L;
  w.placeKeepers('realm'); const k = [...w.keepers.values()].find(x => x.post.name === who)!; const p = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!;
  const ch = smith(skill), name = 'Anvil';
  const a = w.add({ characterId: name, accountId: 'acc', realmId: 'realm', info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: { x: p.x, y: p.y }, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch }).actor;
  a.s.x = p.x; a.s.y = p.y; return { w, a, k, L, out };
}
/* a piece as a crafter makes it (SF.craftOutputs), with a server id */
const crafted = (id: string, o: any = {}) => Object.assign(SF.newItem(id, 1, { quality: o.x ? 'exceptional' : 'normal', origin: 'crafted', creatorId: 'x', creatorName: 'X', omax: 100, maxc: 100, cond: 100 }), o.m ? { material: o.m } : {}, { sid: sid() }, o.extra || {});
const fill = (pack: any, o: any, extra: any = {}) => { for (const l of o.lines) for (let i = l.h; i < o.q; i++) pack.items.push(crafted(l.i, { x: o.x, m: o.m, extra })); };

test('rules: the hour\'s offer is the same everywhere, fits the crafter\'s skill and pays at most PAY_MAX', () => {
  const now = CLOCK_EPOCH_MS + 5 * W.SLOT_MS + 1234;
  assert.deepEqual(W.offer('c1', 'smith', 70, now), W.offer('c1', 'smith', 70, now + 1000), 'the same hour, the same offer');
  assert.equal(W.offer('c1', 'smith', 1, now), null, 'nothing a beginner could make');
  for (const c of W.CRAFT_IDS) for (const sk of [10, 40, 70, 100]) for (let h = 0; h < 60; h++) {
    const o = W.offer('who' + h, c, sk, h * W.SLOT_MS); if (!o) continue;
    for (const l of o.lines) assert.ok(SF.RECIPE[l.i].min <= sk, `${c} ${l.i} within skill ${sk}`);
    if (o.m) for (const l of o.lines) assert.ok(W.matGate(l.i, o.m) <= sk, 'the material is workable');
    if (o.x) assert.ok(sk >= W.EXC_FROM); if (o.k === 'l') assert.ok(sk >= W.LARGE_FROM && o.lines.length >= 2);
    assert.ok(o.pay >= W.PAY_MIN && o.pay <= W.PAY_MAX && o.pay <= PURSES.purse, 'a fresh purse covers any order online');
    assert.ok(W.read(W.make(o)), 'the item reads back');
    assert.ok(!/bulk order|deed/i.test(o.name), 'our own name for it');
  }
  for (const c of W.CRAFT_IDS) for (const t of W.REWARDS[c]) for (const [id] of t) assert.ok(SF.ITEMS[id], c + ' reward ' + id + ' exists');
  assert.equal(W.craftOf('armourer'), 'smith'); assert.equal(W.craftOf('tanner'), 'tailor'); assert.equal(W.craftOf('workshop'), 'carpenter'); assert.equal(W.craftOf('innkeeper'), null);
});

test('owner 2027-01-01: an order pays up to 1,000 gold; few of a grandmaster smith’s pay less than the counter gives for the same pieces', () => {
  let n = 0, less = 0, top = 0;
  for (let i = 0; i < 600; i++) { const o = W.offer('c' + i, 'smith', 100, i * W.SLOT_MS); if (!o) continue; n++; top = Math.max(top, o.pay);
    const sell = o.lines.reduce((g: number, l: any) => g + o.q * SF.sellPrice(crafted(l.i, { x: o.x, m: o.m }), .4), 0); if (o.pay < sell) less++; }
  assert.equal(top, 1000); assert.ok(n > 500 && less / n < .15, `${less} of ${n}`);
});

test('rules: a forged or damaged order reads as spoilt; only crafted, unworn, plain pieces of the right quality and metal fit', () => {
  const o = W.offer('c2', 'smith', 100, 0)!, it = W.make(o);
  const bad = (f: (x: any) => void) => { const c = JSON.parse(JSON.stringify(it)); f(c.wo); return W.read(c); };
  assert.equal(bad(x => { x.q = 500; }), null); assert.equal(bad(x => { x.lines[0].i = 'dragon_chest'; }), null); assert.equal(bad(x => { x.lines[0].h = -1; }), null);
  assert.equal(bad(x => { x.c = 'alchemist'; }), null); assert.equal(bad(x => { x.m = 'mithril'; }), null); assert.equal(bad(x => { x.lines.push({ i: 'nope', h: 0 }); }), null);
  assert.match(SF.itemName(Object.assign({}, it, { wo: null })), /spoilt/);
  const s = { v: 1, c: 'smith', k: 's', set: null, q: 5, x: 1, m: 'bronze', slot: 0, lines: [{ i: 'plate_chest', h: 0 }] }, l = s.lines[0];
  assert.ok(W.fits(s, l, crafted('plate_chest', { x: 1, m: 'bronze' })));
  assert.ok(!W.fits(s, l, crafted('plate_chest', { x: 0, m: 'bronze' })), 'not exceptional');
  assert.ok(!W.fits(s, l, crafted('plate_chest', { x: 1, m: 'copper' })), 'wrong metal');
  assert.ok(!W.fits(s, l, crafted('plate_chest', { x: 1, m: 'bronze', extra: { cond: 50 } })), 'worn');
  assert.ok(!W.fits(s, l, crafted('plate_chest', { x: 1, m: 'bronze', extra: { origin: 'npc' } })), 'bought, not crafted');
  assert.ok(!W.fits(s, l, crafted('plate_chest', { x: 1, m: 'bronze', extra: { magic: { ar: 1 } } })), 'magic');
  /* rare hues: reward-only, inside the shop palette's limits, never on a shelf */
  for (const [, , hex] of W.RARE_HUES) { const v = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16)); assert.ok(Math.max(...v) < 215 && Math.max(...v) > 60, hex); }
  for (const [id] of W.RARE_HUES) { assert.ok(SF.ITEMS[SF.DYE.POT + id].nosell); assert.ok(!(ECO.shops.tailor || []).includes(SF.DYE.POT + id)); assert.ok(SF.DYE.tubHue({ id: 'dye_tub', col: id, uses: 3 })); }
});

test('rules: hand-in counts partial work on the order, pays from the purse when complete, waits on a short purse, and undoes a reward that does not fit', () => {
  const ch = smith(90), o = { v: 1, c: 'smith', k: 's', set: null, q: 5, x: 0, m: null, slot: 0, lines: [{ i: 'plate_helm', h: 0 }] };
  const order = SF.newItem('work_order', 1, { wo: JSON.parse(JSON.stringify(o)) }); ch.pack.items.push(order);
  for (let i = 0; i < 3; i++) ch.pack.items.push(crafted('plate_helm'));
  let r = W.handIn(ch.pack, order, 'smith', 1000, () => .5, SF.EQ.capFor(ch)); assert.ok(r.ok && !r.done && r.handed.length === 3); assert.equal(order.wo.lines[0].h, 3);
  assert.match(W.handIn(ch.pack, order, 'smith', 1000, () => .5, SF.EQ.capFor(ch)).reason, /Nothing in your pack fits/);
  assert.match(W.handIn(ch.pack, order, 'tailor', 1000, () => .5, SF.EQ.capFor(ch)).reason, /smith's work/);
  for (let i = 0; i < 2; i++) ch.pack.items.push(crafted('plate_helm'));
  r = W.handIn(ch.pack, order, 'smith', 10, () => .5, SF.EQ.capFor(ch)); assert.ok(r.ok && r.done && !r.paid && r.short, 'a short purse keeps the order'); assert.ok(ch.pack.items.includes(order));
  const g0 = SF.count(ch.pack, 'gold'); r = W.handIn(ch.pack, order, 'smith', 1000, () => .5, SF.EQ.capFor(ch));
  assert.ok(r.ok && r.paid); assert.equal(SF.count(ch.pack, 'gold'), g0 + W.pay(o)); assert.ok(!ch.pack.items.includes(order)); assert.ok(ch.pack.items.includes(r.reward));
  /* no room for the reward: everything goes back */
  const ch2 = smith(90), order2 = SF.newItem('work_order', 1, { wo: JSON.parse(JSON.stringify(o)) }); ch2.pack.items.push(order2); fill(ch2.pack, o);
  const before = ch2.pack.items.length; r = W.handIn(ch2.pack, order2, 'smith', 1000, () => .5, { slots: Infinity, kg: 0 });
  assert.equal(r.ok, false); assert.equal(ch2.pack.items.length, before); assert.equal(order2.wo.lines[0].h, 0);
});

test('protocol: order takes act take, or fill with the order\'s id', () => {
  const ok = (p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'counter', p })).ok;
  assert.ok(ok({ op: 'order', at: 3, act: 'take' })); assert.ok(ok({ op: 'order', at: 3, act: 'fill', item: '11111111-1111-4111-8111-111111111111' }));
  assert.equal(ok({ op: 'order', at: 3, act: 'fill' }), false); assert.equal(ok({ op: 'order', at: 3, act: 'take', item: '11111111-1111-4111-8111-111111111111' }), false);
  assert.equal(ok({ op: 'order', at: 3, act: 'steal' }), false); assert.equal(ok({ op: 'order', at: 3, act: 'take', qty: 5 }), false);
});

test('online: take the hour\'s order once, hand in, get paid from the keeper\'s purse with a reward, journaled as work_order', () => {
  const { w, a, k, L, out } = beside('Edric Mailwright, armourer');
  assert.equal(w.counter('Anvil', { op: 'open', at: k.nid }), null);
  const view = out.filter(([, t]) => t === 'counter').pop()![2]; assert.ok(view.orders && view.orders.craft === 'smith' && view.orders.offer && !view.orders.why);
  assert.equal(w.counter('Anvil', { op: 'order', at: k.nid, act: 'take' }), null);
  const order = a.ch.pack.items.find((i: any) => i.id === 'work_order'); assert.ok(order && W.read(order)); order.sid = sid();
  assert.deepEqual(order.wo.lines.map((l: any) => l.i), view.orders.offer.lines.map((l: any) => l.i), 'the order is the one the page showed');
  assert.match(w.counter('Anvil', { op: 'order', at: k.nid, act: 'take' })!, /this hour's work/);
  const o = W.read(order); fill(a.ch.pack, o);
  const purse = w.pursesOf('realm')!.of(k.post.key), p0 = purse.g, g0 = SF.count(a.ch.pack, 'gold'), pay = W.pay(o);
  assert.equal(w.counter('Anvil', { op: 'order', at: k.nid, act: 'fill', item: order.sid }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), g0 + pay); assert.ok(Math.abs(purse.g - (p0 - pay)) < 1e-6, 'paid out of the purse (D-03)');
  assert.ok(!a.ch.pack.items.includes(order));
  const rows = L.takeCharacter('Anvil'), fillRow = rows.find(e => e.op === 'counter.order' && e.category === 'work_order')!;
  assert.ok(fillRow); assert.equal(fillRow.gold, pay); assert.ok(fillRow.items.some(m => m.def === 'work_order' && m.from === 'Anvil'));
  assert.ok(rows.some(e => e.op === 'counter.order' && e.items.some(m => m.def === 'work_order' && m.to === 'Anvil')), 'the order\'s making is journaled');
});

test('online: refusals (no work at a provisioner, a forged order, another craft\'s keeper, a short purse waits)', () => {
  const { w, a, k } = beside('Edric Mailwright, armourer');
  const inn = beside('Gus, provisioner'); assert.match(inn.w.counter('Anvil', { op: 'order', at: inn.k.nid, act: 'take' })!, /no work/);
  const forged = SF.newItem('work_order', 1, { wo: { v: 1, c: 'smith', k: 's', set: null, q: 999, x: 0, m: null, slot: 0, lines: [{ i: 'plate_helm', h: 999 }] }, sid: sid() }); a.ch.pack.items.push(forged);
  const g0 = SF.count(a.ch.pack, 'gold'); assert.match(w.counter('Anvil', { op: 'order', at: k.nid, act: 'fill', item: forged.sid })!, /spoilt/); assert.equal(SF.count(a.ch.pack, 'gold'), g0);
  const o = { v: 1, c: 'tailor', k: 's', set: null, q: 5, x: 0, m: null, slot: 0, lines: [{ i: 'leather_cap', h: 0 }] }, cap = SF.newItem('work_order', 1, { wo: o, sid: sid() }); a.ch.pack.items.push(cap);
  assert.match(w.counter('Anvil', { op: 'order', at: k.nid, act: 'fill', item: cap.sid })!, /tailor's work/);
  const s = { v: 1, c: 'smith', k: 's', set: null, q: 5, x: 0, m: null, slot: 0, lines: [{ i: 'plate_helm', h: 0 }] }, ord = SF.newItem('work_order', 1, { wo: s, sid: sid() }); a.ch.pack.items.push(ord); fill(a.ch.pack, s);
  const purse = w.pursesOf('realm')!.of(k.post.key); purse.g = 5;
  assert.equal(w.counter('Anvil', { op: 'order', at: k.nid, act: 'fill', item: ord.sid }), null); assert.ok(a.ch.pack.items.includes(ord) && W.done(W.read(ord)), 'complete, waiting for the purse');
  assert.equal(SF.count(a.ch.pack, 'gold'), g0); assert.equal(purse.g, 5);
});

test('QA-013: the hour is the character\'s, per craft: kept on the character (saved with the order), shared by keepers of one craft, not by alts', () => {
  const { w, a, k } = beside('Edric Mailwright, armourer'); const now = Date.now(); w.wallNow = () => now;
  assert.equal(w.counter('Anvil', { op: 'order', at: k.nid, act: 'take' }), null);
  assert.deepEqual({ ...a.ch.wo }, { smith: W.slot(now) }, 'the hour taken is on the character, so it goes with the order item in one write');
  const other = [...w.keepers.values()].find(x => x !== k && x.post.kind === 'shop' && W.craftOf(x.post.role) === 'smith')!; assert.ok(other, 'a second smithing keeper');
  const p = COL.nearestStand(T.world, other.s.x, other.s.y + 1.2, 6)!; a.s.x = p.x; a.s.y = p.y;
  assert.match(w.counter('Anvil', { op: 'order', at: other.nid, act: 'take' })!, /this hour's work/, 'another keeper of the same craft: the same hour');
  // a restart: the character comes back from its saved row (a JSON round trip, then cleaned), the hour with it
  const saved = JSON.parse(JSON.stringify(a.ch.wo)); const b = beside('Edric Mailwright, armourer'); b.w.wallNow = () => now; b.a.ch.wo = cleanWorkOrders(saved);
  assert.match(b.w.counter('Anvil', { op: 'order', at: b.k.nid, act: 'take' })!, /this hour's work/);
  b.w.wallNow = () => now + W.SLOT_MS; assert.equal(b.w.counter('Anvil', { op: 'order', at: b.k.nid, act: 'take' }), null, 'the next hour');
  // an alt is its own character (the per-character limit is the design)
  const alt = beside('Edric Mailwright, armourer'); alt.w.wallNow = () => now; assert.equal(alt.w.counter('Anvil', { op: 'order', at: alt.k.nid, act: 'take' }), null);
  // what a saved row may hold
  assert.deepEqual({ ...cleanWorkOrders({ smith: 5, tailor: -1, carpenter: 1.5, Bad: 3, toString: 4, x: '7' }) }, { smith: 5 });
  assert.equal(cleanWorkOrders({ toString: 4 }).toString, undefined, 'no inherited or odd keys'); assert.deepEqual({ ...cleanWorkOrders([1]) }, {}); assert.deepEqual({ ...cleanWorkOrders('x') }, {});
});
