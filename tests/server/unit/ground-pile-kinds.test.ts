/* QA-1812-01..03 (independent QA PR #709, docs/qa/2026-12-18-ground-trade-audit.md): a character's dropped item joins only an
   ordinary pile of dropped items ('drop', items.ts PileKind), never a special ground pile: a fallen house's ruins, Tobin's
   abandoned cargo, a raider's stolen goods, a pack animal's pack, a GM event chest or a fixture's overflow. Each special pile
   keeps its own items, lifetime and rights, also through a restart; an older saved row (no pk) is classified by its name.
   The probes that found it are tests/qa/2026-12-18-audit-ground-trade.test.ts; these add decay, settlement, restart and
   several-player cases on the in-memory world store (as ground.test.ts). */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import adapter = require('../../../shared/game-rules-adapter');
import HS = require('../../../shared/housing');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { loadEconomy } from '../../../server/src/world/economy';
import { ITEMS, pileKindOf, type Remains } from '../../../server/src/world/items';
import { Ledger } from '../../../server/src/world/ledger';
import { GM_EVENT } from '../../../server/src/gm/events';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash);
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
const ctx = MV.ctxFor(SF, ch());
const noSpawn = Object.assign({}, DATA, { spawners: [] });   // no creature wanders over the test piles
async function server(store: MemoryWorldStore, clock: { ms: number }) {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const living = new Living(w, store, { now: () => clock.ms, log: () => {} });
  await living.boot([REALM]);
  return { w, living };
}
/* open ground (not protected, no house) a short walk from the quay keeper */
const spot = (() => {
  const p = ECO.posts.find(o => o.name === 'Gus, provisioner')!, w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF } });
  const pop = w.openRealm(REALM, false)!;
  for (let r = 4; r < 200; r += 2) for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2, q = COL.nearestStand(T.world, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 2); if (q && !pop.prot(q.x, q.y) && !COL.houseAt(T.world, q.x, q.y)) return q; }
  throw new Error('no open ground');
})();
const join = (w: World, name: string): any => { w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: spot, stam: ctx.stamMax, ctx, ch: ch() } as any); return w.actors.get(name)!; };
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / MV.STEP); i++) w.step(); };
const giveItem = (a: any, id: string, qty: number) => { const it = SF.newItem(id, qty); it.sid = crypto.randomUUID(); SF.addItem(a.ch.pack, it); return it; };
const drop = (w: World, a: any, id: string, qty = 1) => { const it = a.ch.pack.items.find((i: any) => i.id === id); assert.ok(it, 'has ' + id); return w.command(a.characterId, () => w.item(a.characterId, { op: 'drop', item: it.sid, qty })); };
const piles = (w: World) => [...w.remains.values()].filter(r => r.pile);
const byId = (w: World, id: string) => [...w.remains.values()].find(r => r.id === id);
const contents = (r: Remains | undefined) => r ? r.cont.items.map((i: any) => i.id + ':' + i.qty).sort() : null;
const sids = (r: Remains) => r.cont.items.map((i: any) => i.sid).sort();
/* the special piles, made by the world's own code where a test can reach it */
function specials(w: World) {
  const W = w as any, out: Record<string, Remains> = {};
  const gold = (n: number) => { const g = SF.newItem('gold', n); g.sid = crypto.randomUUID(); return g; };
  out.ruins = W.addRemains(REALM, { name: HS.RUINS_PREFIX + 'a cottage', items: [gold(50)], x: spot.x, y: spot.y, sect: 0, life: Math.max(ITEMS.pileLife, HS.RUINS_LIFE_S), pile: true, pk: 'ruins' });   // as World.housePass lays them
  out.cargo = byId(w, W.dropCargo(REALM, spot.x, spot.y, [{ id: 'cookedmeat', qty: 4 }]))!;
  W.raidDrop(REALM, spot.x, spot.y, [gold(9)], 'raider:1'); out.stolen = piles(w).find(r => r.name === 'stolen goods')!;
  W.packDrop(undefined, { realmId: REALM, s: { x: spot.x, y: spot.y, sect: 0 }, d: { n: 'a llama' }, pet: { pack: [gold(11)] } }); out.pack = piles(w).find(r => r.pk === 'pack')!;
  return out;
}

test('a drop beside every kind of special pile makes its own ordinary pile; the special piles keep items, expiry and kind', () => {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF }, economy: ECO }); w.openRealm(REALM, false);
  const sp = specials(w); const before = Object.fromEntries(Object.entries(sp).map(([k, r]) => [k, { items: contents(r), expires: r.expires, pk: r.pk }]));
  const a = join(w, 'Tess'); giveItem(a, 'bandage', 3);
  assert.equal(drop(w, a, 'bandage'), null);
  for (const [k, r] of Object.entries(sp)) assert.deepEqual({ items: contents(r), expires: r.expires, pk: r.pk }, before[k], k + ' untouched');
  const ordinary = piles(w).filter(r => r.pk === 'drop');
  assert.equal(ordinary.length, 1); assert.deepEqual(contents(ordinary[0]), ['bandage:1']); assert.equal(ordinary[0].name, 'dropped items');
});

test('ruins at 601 s still hold their items although a passerby dropped beside them; they crumble at the hour', () => {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF }, economy: ECO }); w.openRealm(REALM, false);
  const { ruins } = specials(w); const items = sids(ruins);
  const a = join(w, 'Tess'); giveItem(a, 'bandage', 3); assert.equal(drop(w, a, 'bandage'), null);
  run(w, 601);
  assert.ok(w.remains.has(ruins.nid), 'ruins still lie at 601 s'); assert.deepEqual(sids(ruins), items, 'with every original item');
  assert.equal(piles(w).filter(r => r.pk === 'drop').length, 0, 'the ordinary pile decayed at its own 10 minutes');
  run(w, HS.RUINS_LIFE_S - 601 + 2);
  assert.ok(!w.remains.has(ruins.nid), 'and the ruins crumble after their hour');
});

test('several players: drops on one spot share one ordinary pile; an expired or full ordinary pile is not joined; overlapping specials stay apart', () => {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF }, economy: ECO }); w.openRealm(REALM, false);
  const sp = specials(w);
  const a = join(w, 'Tess'), b = join(w, 'Ugo'), c = join(w, 'Vix');
  for (const p of [a, b, c]) giveItem(p, 'bandage', 5);
  assert.equal(drop(w, a, 'bandage'), null); assert.equal(drop(w, b, 'bandage', 2), null); assert.equal(drop(w, c, 'bandage', 3), null);
  let ord = piles(w).filter(r => r.pk === 'drop');
  assert.equal(ord.length, 1, 'one ordinary pile for all three'); assert.equal(ord[0].cont.items.reduce((s: number, i: any) => s + i.qty, 0), 6);
  assert.equal(ord[0].expires, w.now + ITEMS.pileLife, 'a drop renews the ordinary pile');
  for (const r of Object.values(sp)) assert.ok(!r.cont.items.some((i: any) => i.id === 'bandage'), r.name + ' holds no bandage');
  // expired (lying out its last tick): a new drop starts a new pile
  ord[0].expires = w.now; assert.equal(drop(w, a, 'bandage'), null);
  ord = piles(w).filter(r => r.pk === 'drop'); assert.equal(ord.length, 2, 'an expired ordinary pile is not joined');
  // full: a further drop starts another
  const fresh = ord.find(r => r.expires > w.now)!; const keep = ITEMS.pileCap; (ITEMS as any).pileCap = fresh.cont.items.length;
  try { assert.equal(drop(w, b, 'bandage'), null); } finally { (ITEMS as any).pileCap = keep; }
  assert.equal(piles(w).filter(r => r.pk === 'drop').length, 3, 'a full ordinary pile is not joined');
});

test('a drop the command undoes leaves the special pile beside it as it was', () => {
  const w = new World(T, { creatures: { data: noSpawn, sim: SIM, clock: worldClock(SIM, () => NOON) }, combat: { SF }, economy: ECO }); w.openRealm(REALM, false);
  const { ruins } = specials(w); const items = sids(ruins), exp = ruins.expires;
  const a = join(w, 'Tess'); const band = giveItem(a, 'bandage', 3); w.onError = () => {};
  const held = () => a.ch.pack.items.filter((i: any) => i.id === 'bandage').reduce((s: number, i: any) => s + i.qty, 0), had = held();
  w.command('Tess', () => { assert.equal(w.item('Tess', { op: 'drop', item: band.sid, qty: 1 }), null); throw new Error('test: fail after the drop'); });
  assert.deepEqual(sids(ruins), items); assert.equal(ruins.expires, exp);
  assert.equal(piles(w).filter(r => r.pk === 'drop').length, 0, 'the drop is undone');
  assert.equal(held(), had, 'and the bandage is back');
});

test('Tobin takes back only his own goods after the bystander\'s drop has settled; a raider takes from the cargo only', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock); const W = A.w as any;
  A.w.setTransitTracking(true);
  const a = join(A.w, 'Tess'); giveItem(a, 'bandage', 3);
  const id = W.dropCargo(REALM, spot.x, spot.y, [{ id: 'cookedmeat', qty: 4 }, { id: 'bandage', qty: 2 }]);
  assert.equal(drop(A.w, a, 'bandage'), null);
  const c: any = { writer: 'Tess' }; const own = A.living.capture(REALM, ['core', 'ground'], c)!; own.snap!(); await own.write(null); own.done();
  A.w.settledUpTo('Tess', c.mark); assert.equal(A.w.hasTransit('Tess'), false, 'the drop is settled');
  const got = W.takeBackCargo(REALM, id);
  assert.deepEqual(got.map((g: any) => g.id + ':' + g.qty).sort(), ['bandage:2', 'cookedmeat:4'], 'his cargo, his two bandages');
  const mine = piles(A.w).filter(r => r.pk === 'drop'); assert.equal(mine.length, 1); assert.deepEqual(contents(mine[0]), ['bandage:1'], 'the dropped bandage stays');
  assert.deepEqual(W.takeBackCargo(REALM, mine[0].id), [], 'he never takes a pile that is not his cargo (an id reused after decay)');
  // a raid on fresh cargo: its share comes out of that pile, never the ordinary one
  const id2 = W.dropCargo(REALM, spot.x, spot.y, [{ id: 'cookedmeat', qty: 6 }]);
  const took = W.raiderTakes({ realmId: REALM, id: 'raider:1' }, id2, 1);
  assert.ok(took.length > 0); assert.deepEqual(contents(mine[0]), ['bandage:1']);
});

test('a GM event chest stays apart from drops and keeps its own hour through a restart', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  A.w.ledger = new Ledger();
  const ev = A.w.gmEvents.start(REALM, 'Harvest fair', { accountId: 'gm-1', role: 'gm' }, 'ev00000001'); assert.ok(ev.ok);
  const e = (ev as any).v;
  const res = A.w.gmChest(e, { eventId: e.id, requestId: 'r1', reason: 'test', items: [{ itemDef: 'gold', qty: 25 }] }, spot.x, spot.y, { accountId: 'gm-1', role: 'gm' }, 'gm:r1', 'fp', 'test');
  assert.ok(res.ok, JSON.stringify(res)); const chest = byId(A.w, (res as any).chest)!;
  assert.equal(chest.pk, 'gm'); assert.equal(chest.expires - A.w.now, GM_EVENT.chestLife);
  const a = join(A.w, 'Tess'); giveItem(a, 'bandage', 2); assert.equal(drop(A.w, a, 'bandage'), null);
  assert.deepEqual(contents(chest), ['gold:25'], 'no bandage in the event chest');
  run(A.w, 30); clock.ms += 30_000; await A.living.save();
  const B = await server(store, clock);
  const c2 = byId(B.w, chest.id)!; assert.ok(c2, 'back after a restart'); assert.equal(c2.pk, 'gm');
  assert.ok(c2.expires - B.w.now > ITEMS.pileLife, 'an event chest keeps its own life, not a pile\'s 10 minutes');
});

test('after a restart every pile keeps its kind, items and expiry, and a new drop still joins only the ordinary pile', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const sp = specials(A.w); const a = join(A.w, 'Tess'); giveItem(a, 'bandage', 3); assert.equal(drop(A.w, a, 'bandage'), null);
  const ord = piles(A.w).find(r => r.pk === 'drop')!;
  const want = new Map([...Object.values(sp), ord].map(r => [r.id, { pk: r.pk, items: sids(r), left: Math.round(r.expires - A.w.now) }]));
  await A.living.save(); clock.ms += 600_000;   // down ten minutes: downtime does not count
  const B = await server(store, clock);
  for (const [id, v] of want) {
    const r = byId(B.w, id)!; assert.ok(r, id + ' back');
    assert.deepEqual({ pk: r.pk, items: sids(r), left: Math.round(r.expires - B.w.now) }, v, id + ' as it was');
  }
  const b = join(B.w, 'Ugo'); giveItem(b, 'bandage', 2); assert.equal(drop(B.w, b, 'bandage'), null);
  assert.deepEqual(contents(byId(B.w, ord.id)), ['bandage:1', 'bandage:1'], 'the new drop joined the old ordinary pile (original and new drop in it)');
  for (const r of Object.values(sp)) assert.deepEqual(sids(byId(B.w, r.id)!), want.get(r.id)!.items, r.name + ' unchanged after the restart');
});

test('an older saved row without a pile kind is classified by its name (ruins keep their hour, cargo stays Tobin\'s)', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON }; const A = await server(store, clock);
  const sp = specials(A.w); await A.living.save();
  const row = store.rows.get(REALM)!.get('ground')!.data as any;
  for (const r of row.rows) delete r.pk;   // as saved before QA-1812
  const B = await server(store, clock);
  for (const [k, r] of Object.entries(sp)) assert.equal(byId(B.w, r.id)!.pk, k, r.name);
  assert.ok(byId(B.w, sp.ruins.id)!.expires - B.w.now > ITEMS.pileLife, 'old ruins keep their hour');
  const b = join(B.w, 'Ugo'); giveItem(b, 'bandage', 2); assert.equal(drop(B.w, b, 'bandage'), null);
  for (const r of Object.values(sp)) assert.ok(!byId(B.w, r.id)!.cont.items.some((i: any) => i.id === 'bandage'), r.name);
  assert.deepEqual(['dropped items', 'ruins of x', "Tobin's cargo", 'stolen goods', 'pile', 'a llama’s pack', 'Harvest fair chest'].map(pileKindOf), ['drop', 'ruins', 'cargo', 'stolen', 'fixture', 'pack', 'other']);
});
