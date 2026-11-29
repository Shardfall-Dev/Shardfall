/* Server Living World step 3 (docs/server/LIVING_WORLD.md): bodies and the ground. A creature's remains, a character's body
   and a pile of dropped items come back after a restart with their ids, items and time left; the world clock runs on while
   the server is down, except that a body always waits a while for its owner; bad rows are dropped one by one, or kept as
   ground.rejected; and rule 7: whatever passes between a character and the ground is written at once with that character's
   items, in the order things happened, never by a process that has been replaced. */
import test from 'node:test';
import assert from 'node:assert/strict';
import path = require('node:path');
import MV = require('../../../shared/movement');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { World, type Actor } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore, type SaveRow } from '../../../server/src/world/store';
import { ITEMS, allItems } from '../../../server/src/world/items';
import { GROUND } from '../../../server/src/world/ground';
import { Gateway } from '../../../server/src/realtime/gateway';
import { loadEconomy } from '../../../server/src/world/economy';

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const REALM = 'anniabreen'; const ECO = loadEconomy(ROOT, T.hash);
const NOON = CLOCK_EPOCH_MS + 3 * 300_000;
let n = 0;
const ch = () => { const v = R.validateCreation({ name: 'Tess', look: CR.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance },
    b.items.map(i => Object.assign({ id: '00000000-0000-4000-8000-' + String(++n).padStart(12, '0') }, i))); };
const run = (w: World, seconds: number) => { for (let i = 0; i < Math.round(seconds / MV.STEP); i++) w.step(); };

/* the characters' item store, as Characters.saveInventory: also() runs first in the same "transaction"; if anything throws,
   nothing of this save is kept */
class Chars {
  held = new Map<string, string[]>(); log: string[]; fail = false; delay = 0;
  constructor(log: string[]) { this.log = log; }
  async saveInventory(id: string, rows: { id: string }[], also?: (c: unknown) => Promise<void>) {
    if (this.delay) await new Promise(r => setTimeout(r, this.delay));
    if (this.fail) throw new Error('the database is not reachable');
    if (also) await also({});
    this.held.set(id, rows.map(r => r.id)); this.log.push('items:' + id + (also ? '+ground' : ''));
  }
}
class Store extends MemoryWorldStore {
  log: string[] = [];
  async save(realmId: string, epoch: number, rows: SaveRow[], at: number) { const ok = await super.save(realmId, epoch, rows, at); if (ok) this.log.push('world:' + rows.map(r => r.key).sort().join(',')); return ok; }
}
/* one server process: world, gateway (the ordered save queue) and Living on a shared store */
async function server(store: Store, clock: { ms: number }) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clock.ms) }, combat: { SF }, economy: ECO });
  const chars = new Chars(store.log), logs: [string, string, any][] = [];
  const quiet = { info() {}, error(o: any, m: string) { logs.push(['error', m, o]); }, warn() {} };
  const gw = new Gateway({} as any, {} as any, chars as any, w, quiet);
  const living = new Living(w, store, { now: () => clock.ms, log: (level, msg, extra) => logs.push([level, msg, extra]), queue: job => gw.enqueue(job) });
  await living.boot([REALM]);
  const p = w.populations.get(REALM)!; p.clear();   // no creature interferes
  return { w, gw, chars, living, logs, p, idle: () => gw.enqueue(async () => {}) };
}
/* open, unprotected ground (a death there leaves a body) */
function openSpot(w: World) {
  const p = w.populations.get(REALM)!;
  for (let y = 400; y < 1400; y += 7) for (let x = 700; x < 2500; x += 9) {
    let ok = true; for (let dx = -2; dx <= 2 && ok; dx++) for (let dy = -2; dy <= 2 && ok; dy++) ok = p.stand(x + dx + .5, y + dy + .5) && !p.prot(x + dx, y + dy);
    if (ok) return { x: x + .5, y: y + .5 };
  }
  throw new Error('no open spot');
}
const join = (w: World, name: string, x: number, y: number) => { const c = ch(); return w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(c), ctx: MV.ctxFor(SF, c), ch: c, bound: 'quay' }).actor; };
const tradeable = (a: Actor) => allItems(a.ch).find((i: any) => SF.ITEMS[i.id].trade && i.qty >= 1)!;
const ground = (store: Store) => store.rows.get(REALM)!.get('ground')!.data as any;
const sidsOf = (row: any) => row.it.map((g: any) => g[0]);
/* the ground of a world as comparable rows: id, kind, name, items (server id, definition, quantity) */
const faces = (w: World) => [...w.remains.values()].map(r => [r.id, r.pile ? 'p' : r.owner ? 'b:' + r.owner : 'c:' + r.mon, r.name, r.cont.items.map((i: any) => [i.sid, i.id, i.qty].join('/')).sort().join(' ')].join('|')).sort();
const leftOf = (w: World) => Object.fromEntries([...w.remains.values()].map(r => [r.id, r.expires - w.now]));

/* a creature's remains, a dead character's body and a pile, all on open ground */
async function populate(s: Awaited<ReturnType<typeof server>>) {
  const o = openSpot(s.w);
  (s.w as any).addRemains(REALM, { name: 'orc remains', items: [SF.newItem('gold', 7), SF.newItem('ore', 3)], x: o.x + 1, y: o.y, sect: 2, life: ITEMS.corpseLife, mon: 'orc', killer: 'Hero' });
  const hero = join(s.w, 'Hero', o.x, o.y + 1); (s.w as any).damagePlayer(hero, 9999, 'test'); assert.ok(hero.ghost);
  const dropper = join(s.w, 'Dropper', o.x - 1, o.y); const it = tradeable(dropper);
  assert.equal(s.w.item('Dropper', { op: 'drop', item: it.sid }), null);
  await s.idle();
  assert.equal(s.w.remains.size, 3); return { o, hero, dropper, dropped: it.sid as string };
}

test('a restart: remains, a body and a pile come back with their ids, items and time left; new ids never repeat old ones', async () => {
  const store = new Store(), clock = { ms: NOON }; const a = await server(store, clock); await populate(a);
  run(a.w, 5); clock.ms += 5_000; await a.living.save();
  const before = faces(a.w), left = leftOf(a.w);
  assert.deepEqual(before.map(f => f.split('|')[1]).sort(), ['b:Hero', 'c:orc', 'p']);
  for (const f of before) assert.match(f, /^(corpse|pile):\d+\|/);
  const row = ground(store); assert.equal(row.v, 1); assert.equal(row.rows.length, 3);

  clock.ms += 60_000;   // back a minute later
  const b = await server(store, clock);
  assert.deepEqual(b.living.info().realm[0].fresh, []); assert.deepEqual(b.living.info().realm[0].rejected, []);
  assert.deepEqual(faces(b.w), before, 'the same remains, by id, kind, name and items (server ids too)');
  const lb = leftOf(b.w); for (const id in left) assert.ok(Math.abs(lb[id] - (left[id] - 60)) <= 1.01, id + ': ' + lb[id] + ' left, was ' + left[id]);
  const body = [...b.w.remains.values()].find(r => r.owner === 'Hero')!; assert.equal(body.ownerName, 'Hero'); assert.equal(body.name, "Hero's body");
  const orc = [...b.w.remains.values()].find(r => r.mon === 'orc')!; assert.equal(orc.killer, 'Hero'); assert.equal(orc.s.sect, 2);
  const note = b.logs.find(l => l[1] === 'ground restored')![2]; assert.equal(note.remains, 3); assert.equal(note.dropped, 0); assert.equal(note.decayedWhileAway, 0);

  const highest = Math.max(...[...b.w.remains.values()].map(r => +r.id.split(':')[1]));
  const d = join(b.w, 'Later', orc.s.x, orc.s.y + 2); assert.equal(b.w.item('Later', { op: 'drop', item: tradeable(d).sid }), null);
  const fresh = [...b.w.remains.values()].find(r => r.pile && r.s.y === orc.s.y + 2)!;
  assert.ok(+fresh.id.split(':')[1] > highest, 'a remains made after the restart gets a number never used before: ' + fresh.id);
  run(b.w, 1); assert.equal(b.w.stats.errors, 0);
});

test('decay while away: remains and piles that ran out are gone, a body still gets its grace; a fresh body keeps its time', async () => {
  const store = new Store(), clock = { ms: NOON }; const a = await server(store, clock); await populate(a); await a.living.save();
  clock.ms += 15 * 60_000;   // 15 minutes: longer than a pile (10) and a body (12) last
  const b = await server(store, clock);
  assert.deepEqual([...b.w.remains.values()].map(r => r.owner), ['Hero'], 'only the body is left');
  const body = [...b.w.remains.values()][0]; assert.ok(Math.abs(body.expires - b.w.now - GROUND.bodyGrace) < 1.01, 'the body waits ' + GROUND.bodyGrace + ' s for its owner');
  assert.equal(b.logs.find(l => l[1] === 'ground restored')![2].decayedWhileAway, 2);
  run(b.w, GROUND.bodyGrace + 2); assert.equal(b.w.remains.size, 0, 'and then it decays as usual');

  const store2 = new Store(), c = await server(store2, { ms: NOON }); await populate(c); await c.living.save();
  const d = await server(store2, { ms: NOON + 60_000 }), body2 = [...d.w.remains.values()].find(r => r.owner === 'Hero')!;
  assert.ok(Math.abs(body2.expires - d.w.now - (SF.CORPSE_LIFE - 60)) < 1.01, 'a body with more time than the grace keeps it');
});

test('bad rows: a single bad remains or item is dropped and counted; a row that is not a ground is kept as ground.rejected', async () => {
  const store = new Store(), clock = { ms: NOON }; const a = await server(store, clock); await populate(a); await a.living.save();
  const data = ground(store), good = data.rows.length, orc = data.rows.find((r: any) => r.k === 'c'), pile = data.rows.find((r: any) => r.k === 'p');
  data.rows.push(JSON.parse(JSON.stringify(orc)));                                                // the same id twice
  data.rows.push(Object.assign({}, orc, { id: 'corpse:999001', x: T.world.W + 5 }));       // off the map
  data.rows.push(Object.assign({}, orc, { id: 'corpse:999002', m: 'dragon_that_does_not_exist' }));
  data.rows.push(Object.assign({}, orc, { id: 'corpse:999003', k: 'b', o: undefined }));   // a body without an owner
  data.rows.push(Object.assign({}, pile, { id: 'pile:999004', it: [['x', 'no_such_item', 1]] }));   // a pile with nothing real in it
  data.rows.push({ id: 'oops', k: 'c' });
  orc.it.push(['y', 'no_such_item', 1]);                                                    // one bad item in a good remains
  const b = await server(store, clock);
  assert.deepEqual(b.living.info().realm[0].rejected, []); assert.equal(b.w.remains.size, good);
  const note = b.logs.find(l => l[1] === 'ground restored')![2];
  assert.deepEqual(Object.assign({}, note.why), { 'id used twice': 1, 'off the map': 1, 'unknown creature': 1, 'a body without an owner': 1, 'bad item': 2, 'empty pile': 1, 'not a remains': 1 });
  assert.equal([...b.w.remains.values()].find(r => r.mon === 'orc')!.cont.items.length, 2, 'the good items of that remains stay');

  store.rows.get(REALM)!.set('ground', { key: 'ground', version: 1, data: { v: 1, rows: 'not rows' } });
  const c = await server(store, clock);
  assert.deepEqual(c.living.info().realm[0].rejected, ['ground']); assert.deepEqual(c.living.info().realm[0].fresh, ['ground']); assert.equal(c.w.remains.size, 0);
  assert.ok(c.p.creatures.size === 0 && c.living.info().realm[0].rejected.length === 1, 'only the ground starts fresh');
  await c.living.save();
  assert.equal((store.rows.get(REALM)!.get('ground.rejected')!.data as any).rows, 'not rows');
  assert.deepEqual(ground(store).rows, []);
});

test('rule 7: a drop, a take and a death write the ground at once, in the same transaction as the character’s items', async () => {
  const store = new Store(), clock = { ms: NOON }; const s = await server(store, clock); const o = openSpot(s.w);
  const a = join(s.w, 'Ann', o.x, o.y), it = tradeable(a), sid = it.sid as string;
  assert.equal(s.w.item('Ann', { op: 'drop', item: sid }), null); await s.idle();
  assert.equal(store.atOnce, 1); assert.deepEqual(store.log, ['items:Ann+ground']);
  assert.deepEqual(ground(store).rows.flatMap(sidsOf), [sid], 'the pile is written with the drop');
  assert.ok(!s.chars.held.get('Ann')!.includes(sid), 'and the item is no longer the character’s');

  const pile = [...s.w.remains.values()][0];
  assert.equal(s.w.item('Ann', { op: 'takeall', from: pile.nid }), null); await s.idle();
  assert.equal(store.atOnce, 2); assert.deepEqual(ground(store).rows, [], 'the emptied pile is gone from the row');
  assert.ok(s.chars.held.get('Ann')!.includes(sid), 'the item is the character’s again');

  (s.w as any).damagePlayer(a, 9999, 'test'); await s.idle();
  assert.equal(store.atOnce, 3); const body = ground(store).rows.find((r: any) => r.k === 'b'); assert.equal(body.o, 'Ann');
  const held = new Set(s.chars.held.get('Ann')!); assert.ok(body.it.length > 0);
  for (const g of body.it) assert.ok(!held.has(g[0]), 'an item is on the body or with the character, never both: ' + g[1]);
  assert.equal(s.living.stats.atOnce, 3);
});

test('rule 7: a failed item save takes the ground with it again next time; a fenced process writes neither', async () => {
  const store = new Store(), clock = { ms: NOON }; const s = await server(store, clock); const o = openSpot(s.w);
  const a = join(s.w, 'Bo', o.x, o.y), sid = tradeable(a).sid as string;
  s.chars.fail = true; assert.equal(s.w.item('Bo', { op: 'drop', item: sid }), null); await s.idle();
  assert.equal(store.atOnce, 0); assert.ok(!store.rows.get(REALM)?.has('ground'), 'nothing written'); assert.ok(s.logs.some(l => l[1] === 'saving items failed'));
  assert.equal(a.invDirty, true);
  s.chars.fail = false; await (s.gw as any).saveItems(a);   // the next save of this character, for any reason
  assert.equal(store.atOnce, 1); assert.deepEqual(ground(store).rows.flatMap(sidsOf), [sid], 'the ground went with it');
  assert.ok(!s.chars.held.get('Bo')!.includes(sid));

  const young = await server(store, clock); assert.equal(young.living.info().realm[0].epoch, 2);
  const kept = JSON.stringify(ground(store)), heldBefore = s.chars.held.get('Bo')!.slice();
  const other = allItems(a.ch).find((i: any) => SF.ITEMS[i.id].trade)!;
  assert.equal(s.w.item('Bo', { op: 'drop', item: other.sid }), null); await s.idle();
  assert.equal(s.living.stats.fenced, true); assert.ok(s.logs.some(l => l[0] === 'fatal'));
  assert.equal(JSON.stringify(ground(store)), kept, 'the old process wrote no ground'); assert.deepEqual(s.chars.held.get('Bo'), heldBefore, 'nor the items');
  const saves = store.saves; await s.living.save(); assert.equal(store.saves, saves);
});

test('ordering: a world save asked for between two item saves is written between them, so the last write is the latest state', async () => {
  const store = new Store(), clock = { ms: NOON }; const s = await server(store, clock); const o = openSpot(s.w);
  const a = join(s.w, 'Cy', o.x, o.y), sid = tradeable(a).sid as string;
  await s.living.save(); store.log.length = 0;
  s.chars.delay = 20;   // slow item saves: everything below is queued before the first one is written
  assert.equal(s.w.item('Cy', { op: 'drop', item: sid }), null);
  (s.w as any).addRemains(REALM, { name: 'orc remains', items: [SF.newItem('gold', 2)], x: o.x + 2, y: o.y, sect: 0, life: ITEMS.corpseLife, mon: 'orc', killer: 'Cy' });   // world-owned: only a world save writes it
  const saving = s.living.save();
  const pile = [...s.w.remains.values()].find(r => r.pile)!; assert.equal(s.w.item('Cy', { op: 'takeall', from: pile.nid }), null);
  await saving; await s.idle();
  assert.equal(store.log.length, 3, store.log.join(' ; ')); assert.equal(store.log[0], 'items:Cy+ground'); assert.equal(store.log[2], 'items:Cy+ground');
  assert.match(store.log[1], /^world:.*ground/, 'the world save, with the ground, went between the two item saves');
  const rows = ground(store).rows; assert.deepEqual(rows.map((r: any) => r.k), ['c'], 'the creature remains are kept; the pile, taken last, is gone');
  assert.ok(s.chars.held.get('Cy')!.includes(sid));
});

test('a drop is refused once the realm’s ground holds ITEMS.maxPileItems dropped stacks', async () => {
  const store = new Store(), clock = { ms: NOON }; const s = await server(store, clock); const o = openSpot(s.w);
  (s.w as any).addRemains(REALM, { name: 'dropped items', items: Array.from({ length: ITEMS.maxPileItems }, () => SF.newItem('gold', 1)), x: o.x + 3, y: o.y, sect: 0, life: ITEMS.pileLife, pile: true });
  const a = join(s.w, 'Di', o.x, o.y); assert.match(s.w.item('Di', { op: 'drop', item: tradeable(a).sid })!, /no room/);
});
