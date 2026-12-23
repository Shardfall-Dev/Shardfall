/* MP-02-02 (server/src/world/ground.ts) on the in-memory world store: the ground is a living-world system. Remains, piles and
   bodies come back under their own ids with their items; decay resumes where it stopped; a body gets its grace; bad rows,
   bad items and an item id seen twice are dropped and counted, never reissued; decay with items in it is a recorded sink;
   a drop, a take or a death hands the ground row to the character's own transaction (capture) under the realm's epoch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type GroundSink } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore, isFenced } from '../../../server/src/world/store';
import { loadEconomy } from '../../../server/src/world/economy';
import { GROUND, packGround, worldSecond } from '../../../server/src/world/ground';
import { ITEMS } from '../../../server/src/world/items';
import HS = require('../../../shared/housing');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash);
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
const ctx = MV.ctxFor(SF, ch());
async function server(store: MemoryWorldStore, clock: { ms: number }) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const logs: [string, string, any][] = [];
  const living = new Living(w, store, { now: () => clock.ms, log: (level, msg, extra) => logs.push([level, msg, extra]) });
  await living.boot([REALM]);
  return { w, living, logs };
}
/* open ground (not protected: a death there leaves a body) a short walk from the quay keeper */
const spot = (() => {
  const p = ECO.posts.find(o => o.name === 'Gus, provisioner')!, w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF } });
  const pop = w.openRealm(REALM, false)!;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 2); if (q && !pop.prot(q.x, q.y)) return q; }
  throw new Error('no open ground');
})();
const join = (w: World, name: string) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: spot, stam: ctx.stamMax, ctx, ch: ch() }).actor;
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / MV.STEP); i++) w.step(); };
const goldOf = (a: any) => a.ch.pack.items.find((i: any) => i.id === 'gold');
const pileOf = (w: World) => [...w.remains.values()].find(r => r.pile)!;
const groundRow = (store: MemoryWorldStore) => store.rows.get(REALM)!.get('ground')!.data as any;

test('a pile, a body and creature remains come back after a restart under their own ids, with the same items; timers resume', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const a = join(A.w, 'Tess'); const g = goldOf(a);
  assert.equal(A.w.item('Tess', { op: 'drop', item: g.sid, qty: 40 }), null);
  const pile = pileOf(A.w); assert.match(pile.id, /^pile:\d+$/);
  (A.w as any).creatureRemains(REALM, 'boar', { n: 'a boar', loot: {}, purse: [5, 5] }, spot.x + 3, spot.y, 0, 'Tess');
  const corpse = [...A.w.remains.values()].find(r => r.mon === 'boar')!; assert.match(corpse.id, /^corpse:\d+$/);
  run(A.w, 20); clock.ms += 20_000;   // 20 s pass, then the server saves and goes down for an hour
  await A.living.save(); clock.ms += 3_600_000;
  const B = await server(store, clock);
  const p2 = [...B.w.remains.values()].find(r => r.id === pile.id)!, c2 = [...B.w.remains.values()].find(r => r.id === corpse.id)!;
  assert.ok(p2 && c2, 'both back');
  assert.deepEqual(p2.cont.items.map((i: any) => [i.sid, i.id, i.qty]), pile.cont.items.map((i: any) => [i.sid, i.id, i.qty]));
  assert.deepEqual(c2.cont.items.map((i: any) => [i.sid, i.qty]), corpse.cont.items.map((i: any) => [i.sid, i.qty]));
  assert.ok(Math.abs((p2.expires - B.w.now) - (ITEMS.pileLife - 20)) <= 1, 'the pile has the 580 s it had left, not 600 and not 0: ' + (p2.expires - B.w.now));
  assert.ok(Math.abs((c2.expires - B.w.now) - (ITEMS.corpseLife - 20)) <= 1);
  assert.equal(B.logs.find(l => l[1] === 'ground restored')![2].remains, 2);
  // new ids never repeat the restored ones
  const b = join(B.w, 'Ivo'); b.s.x += 5; assert.equal(B.w.item('Ivo', { op: 'drop', item: goldOf(b).sid, qty: 1 }), null);
  const fresh = [...B.w.remains.values()].filter(r => r.pile && r.id !== pile.id); assert.equal(fresh.length, 1); assert.ok(![pile.id, corpse.id].includes(fresh[0].id));
});

test('owner call 2026-12-13: a fallen house\'s ruins keep their hour through a restart; an ordinary pile is still held to its 10 minutes', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const a = join(A.w, 'Tess'); const g = goldOf(a);
  const ruins = (A.w as any).addRemains(REALM, { name: HS.RUINS_PREFIX + 'Tess\'s timber cottage', items: [Object.assign(SF.newItem('gold', 30, null), { sid: crypto.randomUUID() })], x: spot.x + 2, y: spot.y, sect: 0, life: HS.RUINS_LIFE_S, pile: true });
  assert.equal(A.w.item('Tess', { op: 'drop', item: g.sid, qty: 40 }), null); const pile = [...A.w.remains.values()].find(r => r.pile && r.id !== ruins.id)!;
  run(A.w, 20); clock.ms += 20_000; await A.living.save(); clock.ms += 60_000;
  const B = await server(store, clock);
  const r2 = [...B.w.remains.values()].find(r => r.id === ruins.id)!, p2 = [...B.w.remains.values()].find(r => r.id === pile.id)!;
  assert.ok(r2 && p2, 'both back');
  assert.ok(Math.abs((r2.expires - B.w.now) - (HS.RUINS_LIFE_S - 20)) <= 1, 'the ruins keep what they had left of the hour: ' + (r2.expires - B.w.now));
  assert.ok(Math.abs((p2.expires - B.w.now) - (ITEMS.pileLife - 20)) <= 1);
});

test('a body gets at least GROUND.bodyGrace after a restart; remains whose time ran out before the save stay gone', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const a = join(A.w, 'Tess'); (A.w as any).die(a, 'a test');
  const body = [...A.w.remains.values()].find(r => r.owner === 'Tess')!; assert.ok(body && body.cont.items.length);
  body.expires = A.w.now + 10; await A.living.save();
  const B = await server(store, clock);
  const b2 = [...B.w.remains.values()].find(r => r.id === body.id)!; assert.ok(b2.expires - B.w.now >= GROUND.bodyGrace - 1);
  // a pile with its time already spent in the saved row is not brought back
  const data = groundRow(store); data.rows.push({ id: 'pile:999', k: 'p', x: spot.x, y: spot.y, s: 0, u: worldSecond(clock.ms) - 5, n: 'dropped items', it: [[crypto.randomUUID(), 'gold', 3]] });
  const C = await server(store, clock); assert.ok(![...C.w.remains.values()].some(r => r.id === 'pile:999'));
  assert.equal(C.logs.find(l => l[1] === 'ground restored')![2].decayed, 1);
});

test('bad rows and bad items are dropped and counted; an item id seen twice is kept once, never reissued; a row that is not a ground is rejected', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; await (await server(store, clock)).living.save();
  const u = worldSecond(clock.ms) + 100, dup = crypto.randomUUID(), good = crypto.randomUUID();
  const row = (o: object) => Object.assign({ id: 'pile:1', k: 'p', x: spot.x, y: spot.y, s: 0, u, n: 'dropped items', it: [[crypto.randomUUID(), 'gold', 1]] }, o);
  store.rows.get(REALM)!.set('ground', { key: 'ground', version: 1, data: { v: 1, rows: [
    row({ id: 'pile:1', it: [[good, 'gold', 7], [dup, 'gold', 2], [crypto.randomUUID(), 'no_such_item', 1], [crypto.randomUUID(), 'gold', 0], ['not-a-uuid', 'gold', 1], [crypto.randomUUID(), 'gold', 1e12]] }),
    row({ id: 'pile:2', it: [[dup, 'gold', 2]] }),                 // the same item id again: dropped, and the pile with it (empty)
    row({ id: 'pile:3', x: -5 }), row({ id: 'corpse:4', k: 'c', m: 'no_such_beast' }), row({ id: 'corpse:5', k: 'b' }),   // off the map, unknown creature, a body without its owner
    row({ id: 'pile:1' }),                                         // an id used twice
    row({ id: 'pile:x' }) ] } });
  const B = await server(store, clock); const got = [...B.w.remains.values()];
  assert.deepEqual(got.map(r => r.id), ['pile:1']); assert.deepEqual(got[0].cont.items.map((i: any) => [i.sid, i.qty]), [[good, 7], [dup, 2]]);
  const note = B.logs.find(l => l[1] === 'ground restored')![2];
  assert.equal(note.remains, 1, JSON.stringify(note)); assert.ok(note.dropped >= 9, JSON.stringify(note.why)); assert.equal(note.why['item id used twice'], 1);
  store.rows.get(REALM)!.set('ground', { key: 'ground', version: 1, data: { rows: 'nope' } });
  const C = await server(store, clock); assert.deepEqual(C.living.info().realm[0].rejected, ['ground']); assert.ok(store.rows.get(REALM)!.has('ground.rejected') || C.living.realms.get(REALM)!.pending.some(r => r.key === 'ground.rejected'));
});

test('a rejected pile cannot claim a later pile’s dagger or release an earlier pile’s gold', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON };
  await (await server(store, clock)).living.save();
  const gold = crypto.randomUUID(), dagger = crypto.randomUUID();
  const pile = (id: string, it: unknown[]) => ({ id, k: 'p', x: spot.x, y: spot.y, s: 0, u: worldSecond(clock.ms) + 100, n: 'dropped items', it });
  store.rows.get(REALM)!.set('ground', { key: 'ground', version: 1, data: { v: 1, rows: [
    pile('pile:1', [[gold, 'gold', 7]]),
    pile('pile:1', [[gold, 'gold', 8], [dagger, 'dagger', 1, { maker: 'Rejected' }]]),
    pile('pile:2', [[gold, 'gold', 9], [dagger, 'dagger', 1, { maker: 'Tess', quality: 'exceptional' }], [dagger, 'dagger', 1]])
  ] } });
  const check = (w: World) => {
    const held = [...w.remains.values()].flatMap(r => r.cont.items.map((it: any) => [r.id, it.sid, it.qty, it.maker, it.quality]));
    assert.deepEqual(held, [['pile:1', gold, 7, undefined, undefined], ['pile:2', dagger, 1, 'Tess', 'exceptional']]);
  };
  const restored = await server(store, clock);
  check(restored.w);
  await restored.living.save();
  check((await server(store, clock)).w);
});

test('decay with items in it is a recorded sink; an emptied pile goes quietly', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const sinks: GroundSink[] = []; A.w.onGroundSink = s => sinks.push(s);
  const a = join(A.w, 'Tess'); assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 25 }), null);
  const pile = pileOf(A.w); pile.expires = A.w.now + 1; run(A.w, 2);
  assert.equal(A.w.remains.size, 0); assert.equal(sinks.length, 1);
  assert.deepEqual([sinks[0].id, sinks[0].kind, sinks[0].gold, sinks[0].itemDefs], [pile.id, 'pile', 25, { gold: 25 }]);
  assert.equal(A.w.stats.groundDecayedGold, 25);
  assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 5 }), null); const p2 = pileOf(A.w);
  assert.equal(A.w.item('Tess', { op: 'take', from: p2.nid, item: p2.cont.items[0].sid }), null);
  run(A.w, 2); assert.equal(sinks.length, 1, 'taken, not decayed');
});

test('a drop, a take and a death ask for the ground in the character\'s own write; capture writes under the epoch and a replaced process is refused', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const asked: boolean[] = []; A.w.onInventory = (_a, ground) => asked.push(!!ground);
  const a = join(A.w, 'Tess');
  A.w.item('Tess', { op: 'unequip', slot: 'weapon' }); A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 10 });
  const p = pileOf(A.w); A.w.item('Tess', { op: 'take', from: p.nid, item: p.cont.items[0].sid }); (A.w as any).die(a, 'a test');
  assert.deepEqual(asked, [false, true, true, true]);
  const g = A.living.capture(REALM, ['core', 'ground'])!; assert.ok(g);
  await g.write(null); g.done(); assert.equal(store.atOnce, 1); assert.equal(A.living.stats.atOnce, 1);
  assert.ok(groundRow(store).rows.some((r: any) => r.k === 'b' && r.o === 'Tess'), 'the body is in the row written with the character');
  await server(store, clock);   // a newer process takes the realm
  const late = A.living.capture(REALM, ['core', 'ground'])!;
  await assert.rejects(late.write(null), (e: unknown) => isFenced(e)); assert.equal(A.living.stats.fenced, true);
  assert.equal(A.living.capture(REALM, ['ground']), null, 'a fenced process hands out nothing more');
});

test('every drop lies by itself (ground items, SF.GROUND), and every one comes back whole', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const a = join(A.w, 'Tess');
  for (let i = 0; i < 5; i++) assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 1 }), null);
  const piles = [...A.w.remains.values()].filter(r => r.pile).map(r => r.cont.items.length); assert.deepEqual(piles, [1, 1, 1, 1, 1]);
  assert.ok(GROUND.maxItems > ITEMS.pileCap, 'restore reads more than a pile can hold');
  await A.living.save(); const B = await server(store, clock);
  assert.deepEqual([...B.w.remains.values()].filter(r => r.pile).map(r => r.cont.items.length), [1, 1, 1, 1, 1]);
});

test('while a character\'s ground write waits to be retried, the world save keeps the last committed ground', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  await A.living.save(); const before = JSON.stringify(groundRow(store));
  const a = join(A.w, 'Tess'); assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 7 }), null);
  A.living.holdGround(REALM, 'Tess', true); await A.living.save();
  assert.equal(JSON.stringify(groundRow(store)), before, 'held: the pile is not written ahead of the dropper');
  A.living.holdGround(REALM, 'Tess', false); await A.living.save();
  assert.equal(groundRow(store).rows.filter((r: any) => r.k === 'p').length, 1);
});

test('the drop limit keeps the saved row bounded', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const a = join(A.w, 'Tess'); const keep = ITEMS.maxPileItems; (ITEMS as any).maxPileItems = 1;
  try {
    assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 1 }), null);
    assert.match(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 1 }) || '', /no room/);
  } finally { (ITEMS as any).maxPileItems = keep; }
});

/* MP-02-03: items in transit. With the gateway's tracking on (setTransitTracking), what a character drops or leaves on its
   body is that character's until its own write commits: no world save and no other character's write carries it, and nobody
   else may take it. The character's own write does carry it, and its commit (settledUpTo the snapshot's mark) ends it. */
test('items in transit are written only in their owner\'s own write, and nobody else takes them meanwhile', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  A.w.setTransitTracking(true);
  const a = join(A.w, 'Tess'); join(A.w, 'Ugo');
  await A.living.save(); const before = JSON.stringify(groundRow(store));
  assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 30 }), null);
  const pile = pileOf(A.w), sid = pile.cont.items[0].sid;
  assert.equal(A.w.settling.get(sid)?.by, 'Tess'); assert.equal(A.w.hasTransit('Tess'), true);
  assert.match(A.w.item('Ugo', { op: 'take', from: pile.nid, item: sid }) || '', /only just put down/);
  assert.match(A.w.item('Ugo', { op: 'takeall', from: pile.nid }) || '', /only just put down/);
  await A.living.save();
  assert.equal(JSON.stringify(groundRow(store)), before, 'a world save leaves it out (the database has it with Tess)');
  const other = A.living.capture(REALM, ['core', 'ground'], { writer: 'Ugo' })!; await other.write(null); other.done();
  assert.equal(groundRow(store).rows.filter((r: any) => r.k === 'p').length, 0, 'so does someone else\'s write');
  const ctxT: any = { writer: 'Tess' }; const own = A.living.capture(REALM, ['core', 'ground'], ctxT)!;
  own.snap!(); await own.write(null); own.done();
  assert.deepEqual(groundRow(store).rows.filter((r: any) => r.k === 'p').flatMap((r: any) => r.it.map((i: any) => i[0])), [sid], 'the dropper\'s own write carries it');
  A.w.settledUpTo('Tess', ctxT.mark); assert.equal(A.w.settling.size, 0, 'committed: no longer in transit');
  assert.equal(A.w.item('Ugo', { op: 'take', from: pile.nid, item: sid }), null, 'now anyone near may take it');
  // a drop after the snapshot is not ended by that snapshot's commit
  const b = A.w.actors.get('Ugo')!; const c1: any = { writer: 'Ugo' }; A.living.capture(REALM, ['ground'], c1)!.snap!();
  assert.equal(A.w.item('Ugo', { op: 'drop', item: goldOf(b).sid, qty: 1 }), null);
  A.w.settledUpTo('Ugo', c1.mark); assert.equal(A.w.hasTransit('Ugo'), true, 'dropped after the snapshot: still in transit');
  // a death: the body's belongings are in transit too
  (A.w as any).die(a, 'a test');
  const body = [...A.w.remains.values()].find(r => r.owner === 'Tess')!;
  assert.ok(body.cont.items.length && body.cont.items.every((i: any) => A.w.settling.get(i.sid)?.by === 'Tess'));
  await A.living.save();
  assert.deepEqual(groundRow(store).rows.filter((r: any) => r.o === 'Tess').flatMap((r: any) => r.it), [], 'the saved body is empty until the death is written');
});

/* PL-05-06: what a snapshot by anyone else shows of an item one character both took and let go of, each not yet written. The rule is
   where the database has it: on the saved ground until the take is written, with the character until the drop is written. */
test('an item taken and then left on a body, neither written yet, stays where the database has it', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock), w = A.w as any; A.w.setTransitTracking(true);
  const saved = (who?: string) => (packGround(A.w, REALM, 0, who ? { writer: who } : {}).rows as any[]).flatMap(r => r.it.map((i: any) => [r.k, i[0]])).filter(([, id]) => id === sid).map(([k]) => k);
  const settle = () => A.w.settledUpTo('Tess', A.w.mark()); let sid = '';
  const find = () => [...A.w.remains.values()].find(r => r.cont.items.some((i: any) => i.sid === sid))!;
  const die = (a: any) => { w.die(a, 'a wolf'); assert.ok(find() && find().owner === 'Tess', 'it lies on the body'); a.ghost = false; a.ch.dead = false; a.hp = 50; };
  const a = join(A.w, 'Tess'); a.gh = { s: 0, end: 'veteran' } as any;
  const dagger = () => { const it = SF.EQ.make('dagger', { quality: 'exceptional', origin: 'crafted' }); it.sid = sid = crypto.randomUUID(); return it; };
  /* taken off the saved ground, then death: still on the saved ground for everyone else, on the body in Tess's own write, once */
  let r = w.addRemains(REALM, { name: 'pile', items: [dagger()], x: a.s.x, y: a.s.y, sect: 0, life: 600, pile: true });
  assert.deepEqual(saved(), ['p']);
  assert.equal(A.w.item('Tess', { op: 'take', from: r.nid, item: sid }), null); assert.deepEqual(saved(), ['p']); die(a);
  assert.deepEqual(saved(), ['p'], 'the take is not written: the ground still has it'); assert.deepEqual(saved('Tess'), ['b'], 'her own write has it on the body');
  /* taken back from that body, still nothing written: unchanged */
  assert.equal(A.w.item('Tess', { op: 'take', from: find().nid, item: sid }), null); assert.deepEqual(saved(), ['p']); assert.deepEqual(saved('Tess'), []);
  settle(); assert.deepEqual(saved(), [], 'written: with her');
  /* put down, taken back, then death: the database has had it with her all along */
  assert.equal(A.w.item('Tess', { op: 'drop', item: sid }), null); assert.deepEqual(saved(), []);
  assert.equal(A.w.item('Tess', { op: 'take', from: find().nid, item: sid }), null); assert.deepEqual(saved(), []); die(a);
  assert.deepEqual(saved(), [], 'never on the saved ground and with her at once'); assert.deepEqual(saved('Tess'), ['b']);
  settle(); assert.deepEqual(saved(), ['b']);
  /* put down, taken back while the drop is being written: once that is in, the ground has it until the take is written too */
  assert.equal(A.w.item('Tess', { op: 'take', from: find().nid, item: sid }), null); settle();
  assert.equal(A.w.item('Tess', { op: 'drop', item: sid }), null); const m = A.w.mark();
  assert.equal(A.w.item('Tess', { op: 'take', from: find().nid, item: sid }), null); A.w.settledUpTo('Tess', m);
  assert.deepEqual(saved(), ['p']); die(a); assert.deepEqual(saved(), ['p']); settle(); assert.deepEqual(saved(), ['b']);
});

test('one character cannot keep the realm\'s drop limit full by itself', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const a = join(A.w, 'Tess'); const keep = ITEMS.dropsPerLife; (ITEMS as any).dropsPerLife = 3;
  try {
    for (let i = 0; i < 3; i++) assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 1 }), null);
    assert.match(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 1 }) || '', /Wait a while/);
    A.w.tick += Math.ceil((ITEMS.pileLife + 1) / MV.STEP);
    assert.equal(A.w.item('Tess', { op: 'drop', item: goldOf(a).sid, qty: 1 }), null, 'after a pile\'s life the budget is back');
  } finally { (ITEMS as any).dropsPerLife = keep; }
  assert.ok(ITEMS.dropsPerLife * 5 <= ITEMS.maxPileItems, 'it takes several characters to fill the realm\'s ground');
});

test('a body keeps how its owner looked (fig) through a restart and in what the clients are sent; an oversized fig is dropped', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const fig = { b: 'female', ap: { body: 'female', hairStyle: 'long' }, eq: { chest: { id: 'plate', material: 'iron' } } };
  const body = (A.w as any).addRemains(REALM, { name: "Mira's body", items: [], x: spot.x + 4, y: spot.y, sect: 3, life: 600, owner: crypto.randomUUID(), ownerName: 'Mira', fig });
  const big = (A.w as any).addRemains(REALM, { name: "Big's body", items: [], x: spot.x + 6, y: spot.y, sect: 1, life: 600, owner: crypto.randomUUID(), ownerName: 'Big', fig: { eq: 'x'.repeat(5000) } });
  assert.deepEqual((A.w as any).remainsPayload(body).fig, fig); assert.equal((A.w as any).remainsPayload(big).fig, undefined);
  await A.living.save(); clock.ms += 60_000;
  const B = await server(store, clock); const again = [...B.w.remains.values()].find(r => r.id === body.id);
  assert.ok(again, 'the body is back'); assert.deepEqual(again!.fig, fig); assert.deepEqual((B.w as any).remainsPayload(again).fig, fig);
});

/* gear back on after death: the body remembers what was worn (row wr); taking it from one's own body wears it in the same command */
const kill = (w: World, a: any) => { (w as any).die(a, 'a wolf'); const b = [...w.remains.values()].find(r => r.owner === a.characterId)!; w.settledUpTo(a.characterId, w.mark()); return b; };
const rise = (a: any) => { a.ghost = false; a.ch.dead = false; a.hp = 50; };
const wearing = (a: any) => Object.fromEntries(Object.entries(a.ch.equip).filter(([, i]: any) => i && i.id !== 'garment').map(([s, i]: any) => [s, i.sid]));   // the respawn tunic aside
const everything = (w: World, a: any) => [...a.ch.pack.items, ...a.ch.bank.items, ...Object.values(a.ch.equip).filter(Boolean), ...[...w.remains.values()].flatMap(r => r.cont.items)].map((i: any) => i.sid);

test('gear back on after death: what was worn goes back on from the owner\'s own body, also after a restart, in the write of the take', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock); const a = join(A.w, 'Tess'); const wore = wearing(a); assert.ok(Object.keys(wore).length >= 3);
  const body = kill(A.w, a); assert.deepEqual(body.worn, wore); await A.living.save();
  const row = groundRow(store).rows.find((r: any) => r.o === 'Tess'); assert.deepEqual(row.wr, wore, 'saved with the body');
  assert.equal(JSON.stringify((A.w as any).remainsPayload(body)).includes('worn'), false, 'nobody is told');
  const B = await server(store, clock); const b = join(B.w, 'Tess'); b.ch.pack.items = []; for (const s of Object.keys(b.ch.equip)) b.ch.equip[s] = null;   // as the database has her: the belongings are on the body
  const back = [...B.w.remains.values()].find(r => r.owner === 'Tess')!; assert.deepEqual(back.worn, wore, 'and back with it');
  const said: any[] = [], writes: [boolean, any][] = []; B.w.setSink((_a, t, p: any) => { if (t === 'combat' && p.k === 'rewear') said.push(p); }); B.w.onInventory = (x: any, g?: boolean) => writes.push([!!g, wearing(x)]);
  const before = everything(B.w, b).sort();
  assert.equal(B.w.item('Tess', { op: 'takeall', from: back.nid }), null);
  assert.deepEqual(wearing(b), wore); assert.deepEqual(writes, [[true, wore]], 'one write, with the ground, already dressed');
  assert.deepEqual(everything(B.w, b).sort(), before, 'every item once'); assert.equal(said.length, 1); assert.equal(said[0].n, Object.keys(wore).length);
});

test('gear back on after death: one piece at a time, never over what was put on since, never a stolen piece, never for someone else', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w } = await server(store, clock); const a = join(w, 'Tess'), u = join(w, 'Ugo'); const wore = wearing(a), body = kill(w, a), before = everything(w, a).sort();
  const slots = Object.keys(wore).filter(s => s !== 'weapon'), [one, stolen] = slots; const uw = wearing(u);
  const thief = body.cont.items.find((i: any) => i.sid === wore[stolen]);
  assert.equal(w.item('Ugo', { op: 'take', from: body.nid, item: wore[stolen] }), null); assert.deepEqual(wearing(u), uw, 'a looter does not wear it'); assert.ok(u.ch.pack.items.includes(thief)); w.settledUpTo('Ugo', w.mark());
  rise(a); assert.equal(w.item('Tess', { op: 'take', from: body.nid, item: wore[one] }), null); assert.equal(wearing(a)[one], wore[one], 'one piece: straight back on');
  const sub = SF.newItem('dagger', 1); a.ch.pack.items.push(sub); (w as any).inventoryChanged(a, true); assert.equal(w.item('Tess', { op: 'equip', item: sub.sid }), null);
  assert.equal(w.item('Tess', { op: 'takeall', from: body.nid }), null);
  const now = wearing(a); assert.equal(now.weapon, sub.sid, 'the weapon drawn since stays in hand'); assert.ok(a.ch.pack.items.some((i: any) => i.sid === wore.weapon), 'the old one is in the pack');
  assert.notEqual(now[stolen], wore[stolen]); for (const s of slots) if (s !== stolen) assert.equal(now[s], wore[s], s);
  assert.deepEqual(everything(w, a).filter((s: string) => s !== sub.sid).concat(wore[stolen]).sort(), before, 'nothing lost, nothing doubled');
});

test('gear back on after death: a fault while dressing puts the whole take back on the body', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const { w } = await server(store, clock); const a = join(w, 'Tess'); const wore = wearing(a), body = kill(w, a), before = everything(w, a).sort(); rise(a);
  const real = (w as any).swornEquipRefusal; let n = 0; (w as any).swornEquipRefusal = () => { if (++n === 2) throw new Error('a fault'); return null; };
  assert.match(String(w.command('Tess', () => w.item('Tess', { op: 'takeall', from: body.nid }))), /./); (w as any).swornEquipRefusal = real;
  assert.deepEqual(everything(w, a).sort(), before); for (const s in wore) assert.ok(body.cont.items.some((i: any) => i.sid === wore[s]), s + ' is on the body again');
  assert.equal(w.item('Tess', { op: 'takeall', from: body.nid }), null); assert.deepEqual(wearing(a), wore, 'and the next try works');
});

test('gear back on after death: a saved worn list is checked against the body, and an older row without one still loads', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock); const a = join(A.w, 'Tess'); const wore = wearing(a); kill(A.w, a); await A.living.save();
  const row = groundRow(store).rows.find((r: any) => r.o === 'Tess'); row.wr = { weapon: wore.weapon, nosuch: wore.weapon, head: crypto.randomUUID(), feet: 7 };
  const B = await server(store, clock); assert.deepEqual([...B.w.remains.values()].find(r => r.owner === 'Tess')!.worn, { weapon: wore.weapon });
  delete groundRow(store).rows.find((r: any) => r.o === 'Tess').wr; const C = await server(store, clock); assert.equal([...C.w.remains.values()].find(r => r.owner === 'Tess')!.worn, undefined);
});
