/* UOR-6 step 2: player ships online (server/src/world/ships.ts, World ship / shipValue / shipStep / holdStow, ground.ts row kind
   's'; docs/server/SHIPS.md). The shipwright sells deeds online; a deed places a ship (keys in pack and bank) only on deep water
   beside land within reach, one per character; boarding by a plank (a locked one needs the key); only the key holder's orders are
   obeyed; she sails and carries everyone aboard, who never stand off her deck; the hold stows and gives back from the hatch only;
   a Greenhand may not take from another's hold; dry dock; she and her hold come back after a restart, those saved aboard log in
   aboard and those whose ship is gone on land; neglect sinks her as a recorded sink; placing and docking are in transit until
   their writer commits (never the deed and the ship together in the database, never neither). */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import MV = require('../../../shared/movement');
import COL = require('../../../shared/collision');
import P = require('../../../shared/protocol');
import SHX = require('../../../shared/ships');
import adapter = require('../../../shared/game-rules-adapter');
import { loadTerrain } from '../../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../../server/src/world/creatures';
import { loadEconomy } from '../../../server/src/world/economy';
import { loadResources } from '../../../server/src/world/gather';
import { World, type Actor } from '../../../server/src/world/world';
import { Living } from '../../../server/src/world/living';
import { MemoryWorldStore } from '../../../server/src/world/store';
import { SHIPWRIGHT, STOREY_SEA, seaOf } from '../../../server/src/world/ships';
import { stamp, allItems } from '../../../server/src/world/items';
import { Ledger } from '../../../server/src/world/ledger';
import fs = require('node:fs');

const ROOT = path.join(__dirname, '..', '..', '..');
const T = loadTerrain(ROOT); const DATA = loadPopulation(ROOT, T); const SIM = adapter.loadSim(); const R = adapter.load(); const SF = R.SF; const CR = SF.CREATION;
const ECO = loadEconomy(ROOT, T.hash); const RES = loadResources(ROOT, T.hash);
const REALM = 'anniabreen', NOON = CLOCK_EPOCH_MS + 3 * 300_000;
const ch = (name = 'Mara') => { const v = R.validateCreation({ name, look: CR.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }); assert.ok(v.ok); const b = R.buildCharacter(v.value);
  return R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any) => Object.assign({ id: crypto.randomUUID() }, i))); };
function world(clock = { ms: NOON }) {
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => clock.ms), seed: 3 }, combat: { SF, seed: 4 }, economy: ECO, resources: RES });
  const out: [Actor, string, any][] = []; w.setSink((a, t, p) => out.push([a, t, p])); return { w, out };
}
const stand = (x: number, y: number) => COL.canStand(T.world, x, y) && !COL.stairAt(T.world, x, y);
const SEA = seaOf(T.world, RES.pockets as any);
/* a shore spot near the shipwright with a sloop's place on the water beside it */
const SPOT = (() => {
  for (let r = 4; r < 160; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const lx = Math.floor(SHIPWRIGHT.x) + dx + .5, ly = Math.floor(SHIPWRIGHT.y) + dy + .5; if (!stand(lx, ly)) continue;
    for (const [ox, oy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [4, 0], [-4, 0], [0, 4], [0, -4]]) { const pl = SHX.place(SEA, 'sloop', lx + ox, ly + oy, { x: lx, y: ly }, stand, []); if (pl.ok) return { lx, ly, cx: lx + ox, cy: ly + oy, f: pl.f! }; } }
  throw new Error('no shore');
})();
function join(w: World, name: string, x = SPOT.lx, y = SPOT.ly, c = ch(name)) {
  const a = w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: { x, y }, stam: SF.maxStam(c), ctx: MV.ctxFor(SF, c), ch: c }).actor;
  a.s.x = x; a.s.y = y; a.viewing = true; return a;
}
const give = (a: Actor, id: string, qty = 1, extra: object = {}) => { const it = Object.assign(SF.newItem(id, qty), extra); a.ch.pack.items.push(it); stamp(SF, allItems(a.ch)); return it; };
const ticks = (w: World, s: number) => { for (let i = 0; i < Math.round(s / MV.STEP); i++) w.step(); };
const shipOf = (w: World) => [...w.ships.values()][0];
const notes = (out: [Actor, string, any][], a: Actor) => out.filter(m => m[0] === a && m[1] === 'combat' && m[2].k === 'ship').map(m => m[2]);
function launch(w: World, a: Actor) {
  const deed = give(a, 'shipdeed_sloop');
  assert.equal(w.shipValue(a.characterId, { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null);
  return shipOf(w);
}

test('protocol: ship { op } and item stow', () => {
  const ok = (type: string, p: any) => P.parseClient(JSON.stringify({ v: P.PROTOCOL_VERSION, type, p })).ok;
  const id = '00000000-0000-4000-8000-000000000001';
  assert.ok(ok('ship', { op: 'place', item: id, x: 300.5, y: 1100 }));
  for (const op of ['board', 'leave', 'plank', 'lock', 'dock']) { assert.ok(ok('ship', { op }), op); assert.ok(ok('ship', { op, nid: 7 }), op + ' nid'); }
  assert.ok(ok('ship', { op: 'order', text: 'Forward one' }));
  for (const p of [{ op: 'sail' }, { op: 'place', item: id }, { op: 'place', item: 'x', x: 1, y: 1 }, { op: 'board', item: id }, { op: 'order' }, { op: 'order', text: 'x'.repeat(41) }, { op: 'board', nid: 0 }, { op: 'place', item: id, x: -1, y: 2 }, { op: 'place', item: id, x: 1, y: 2, nid: 3 }])
    assert.equal(ok('ship', p), false, JSON.stringify(p));
  assert.ok(ok('item', { op: 'stow', item: id, from: 4 })); assert.ok(ok('item', { op: 'stow', item: id, from: 4, qty: 3 }));
  assert.equal(ok('item', { op: 'stow', item: id }), false); assert.equal(ok('item', { op: 'stow', from: 4 }), false);
});

test('the sea online: the storey sea and every dungeon pocket are kept clear, as offline', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'storeys.js'), 'utf8'), m = /STOREY_SEA = \{ x0: (\d+), y0: (\d+), x1: (\d+), y1: (\d+) \}/.exec(src)!;
  assert.deepEqual([+m[1], +m[2], +m[3], +m[4]], [STOREY_SEA.x0, STOREY_SEA.y0, STOREY_SEA.x1, STOREY_SEA.y1]);
  assert.equal(SHX.tileOk(SEA, STOREY_SEA.x0 + 10, STOREY_SEA.y0 + 10), false);
  for (const L of RES.pockets) assert.equal(SHX.tileOk(SEA, L[0] + 1, L[1] + 1), false);
});

test('the shipwright sells deeds online (pack first, then bank) and buys an unplaced one back at 70 %; journaled as ship_buy / ship_sell', () => {
  const { w, out } = world(); w.openRealm(REALM, false); const L = new Ledger(); w.ledger = L;
  const k = [...w.keepers.values()].find(k => k.post.key === SHIPWRIGHT.key)!; assert.ok(k, 'Bram keeps his yard online');
  const a = join(w, 'Mara', k.s.x + 1, k.s.y);
  for (const c of [a.ch.pack, a.ch.bank]) c.items = c.items.filter((i: any) => i.id !== 'gold');
  give(a, 'gold', 5000); a.ch.bank.items.push(SF.newItem('gold', 20000)); stamp(SF, allItems(a.ch));
  assert.equal(w.counter('Mara', { op: 'open', at: k.nid }), null);
  const view = out.filter(m => m[1] === 'counter').pop()![2]; assert.equal(view.kind, 'ship'); assert.equal(view.kinds.length, 2);
  assert.equal(w.counter('Mara', { op: 'buy', at: k.nid, itemDef: 'shipdeed_sloop' }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), 0); assert.equal(SF.count(a.ch.bank, 'gold'), 17500);
  const deed = a.ch.pack.items.find((i: any) => i.id === 'shipdeed_sloop'); assert.ok(deed);
  assert.match(w.counter('Mara', { op: 'buy', at: k.nid, itemDef: 'shipdeed_caravel', qty: 2 })!, /one ship/);
  assert.equal(w.counter('Mara', { op: 'buy', at: k.nid, itemDef: 'shipdeed_zeppelin' }) !== null, true);
  assert.equal(w.counter('Mara', { op: 'sell', at: k.nid, item: deed.sid }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), 5250);
  const rows = L.takeCharacter('Mara'); assert.deepEqual(rows.map(r => [r.op, r.category, r.gold]), [['counter.buy', 'ship_buy', -7500], ['counter.sell', 'ship_sell', 5250]]);
  /* a shop never buys a deed (nosell), and the shipwright only deeds */
  assert.match(w.counter('Mara', { op: 'sell', at: k.nid, item: a.ch.pack.items.find((i: any) => i.id === 'gold').sid })!, /unplaced ship deed/);
});

test('placing: only beside land on deep water within reach, one per character; two keys (pack and bank); the deed is gone', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara');
  const deed = give(a, 'shipdeed_sloop');
  assert.match(w.shipValue('Mara', { op: 'place', item: deed.sid, x: SPOT.lx, y: SPOT.ly })!, /deep water|pier|shore/);   // land
  assert.match(w.shipValue('Mara', { op: 'place', item: deed.sid, x: SPOT.cx + 30, y: SPOT.cy + 30 })!, /too far/);
  assert.equal(w.shipValue('Mara', { op: 'place', item: deed.sid, x: SPOT.cx, y: SPOT.cy }), null);
  const r = shipOf(w), sh = r.ship!; assert.match(r.id, /^ship:\d+$/); assert.equal(sh.owner, 'Mara'); assert.equal(sh.locked, true); assert.equal(sh.anchor, true);
  assert.ok(!a.ch.pack.items.some((i: any) => i.id === 'shipdeed_sloop'));
  const keys = [...a.ch.pack.items, ...a.ch.bank.items].filter((i: any) => i.id === 'key' && i.keyId === sh.keyId); assert.equal(keys.length, 2);
  const deed2 = give(a, 'shipdeed_caravel');
  assert.match(w.shipValue('Mara', { op: 'place', item: deed2.sid, x: SPOT.cx, y: SPOT.cy })!, /already own a ship/);
  /* someone else cannot place over her */
  const b = join(w, 'Bryn'); const d3 = give(b, 'shipdeed_sloop');
  assert.ok(w.shipValue('Bryn', { op: 'place', item: d3.sid, x: SPOT.cx, y: SPOT.cy }));
});

test('boarding: a locked plank needs the key; aboard, you walk only her deck; only the key holder steers; she carries everyone aboard', () => {
  const { w, out } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), b = join(w, 'Bryn', SPOT.lx + .3, SPOT.ly);
  const r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Bryn', { op: 'board' }), 'The plank is locked.');
  assert.equal(w.ship('Mara', { op: 'board' }), null); assert.equal(a.ship, r.nid); assert.ok(SHX.deckOk(sh, a.s.x, a.s.y)); assert.equal(sh.locked, false);
  assert.equal(w.ship('Bryn', { op: 'board' }), null, 'an unlocked, open plank takes anyone'); assert.equal(b.ship, r.nid);
  /* the deck is ground only aboard: walking toward the rail stops at it */
  const d = SHX.star(sh.f); for (let i = 0; i < 40; i++) { w.input('Mara', [{ s: i, x: d[0], y: d[1], w: 1 }]); w.step(); }
  assert.ok(SHX.deckOk(sh, a.s.x, a.s.y), 'still on deck'); assert.equal(a.ship, r.nid);
  /* only the key holder's orders */
  assert.equal(w.ship('Bryn', { op: 'order', text: 'Raise anchor' }), null); assert.equal(sh.anchor, true);
  assert.ok(out.some(m => m[1] === 'combat' && m[2].k === 'ship' && m[2].say === SHX.LINES.notCaptain));
  assert.equal(w.ship('Mara', { op: 'order', text: 'Raise anchor' }), null); assert.equal(sh.anchor, false);
  /* sail: find an order that moves her (forward, else back), and check everyone aboard moved with her */
  const x0 = sh.x, y0 = sh.y, ax = a.s.x, ay = a.s.y, bx = b.s.x, by = b.s.y;
  let moved = false;
  for (const o of ['Forward', 'Back', 'Left', 'Right']) { assert.equal(w.ship('Mara', { op: 'order', text: o }), null); ticks(w, 1); if (Math.hypot(sh.x - x0, sh.y - y0) > .5) { moved = true; break; } }
  assert.ok(moved, 'she sailed');
  assert.ok(Math.abs((a.s.x - ax) - (sh.x - x0)) < 1e-6 && Math.abs((a.s.y - ay) - (sh.y - y0)) < 1e-6, 'Mara rode along');
  assert.ok(Math.abs((b.s.x - bx) - (sh.x - x0)) < 1e-6 && Math.abs((b.s.y - by) - (sh.y - y0)) < 1e-6, 'Bryn rode along');
  assert.equal(w.ship('Mara', { op: 'order', text: 'Stop' }), null); ticks(w, .2);
  for (const v of [a, b]) assert.ok(SHX.deckOk(sh, v.s.x, v.s.y)); assert.equal(r.s.x, sh.x); assert.equal(r.s.sect, sh.f);
  /* the speaker's own words are orders too (the gateway's say) */
  assert.equal(w.shipHears('Mara', 'Drop anchor'), true); assert.equal(sh.anchor, true);
  assert.equal(w.shipHears('Mara', 'hello there'), false);
  /* a turn carries everyone to the same place on the turned deck, when the water allows */
  assert.equal(w.ship('Mara', { op: 'order', text: 'Raise anchor' }), null);
  const f0 = sh.f; w.ship('Mara', { op: 'order', text: 'Turn right' });
  if (sh.f !== f0) for (const v of [a, b]) assert.ok(SHX.deckOk(sh, v.s.x, v.s.y), 'on the turned deck');
  /* her moves ride the state rows: facing as sect */
  assert.equal(w.ship('Mara', { op: 'order', text: 'Drop anchor' }), null);
  assert.ok(notes(out, a).length > 0 || out.some(m => m[2] && m[2].k === 'ship'));
});

test('going ashore by a plank; nobody walks onto a deck from the shore; the welcome position of someone saved aboard is back aboard', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara');
  const r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  assert.equal(COL.canStand(w.worldOf(REALM), a.s.x, a.s.y), false, 'the deck is water to the world (only the aboard view stands on it)');
  assert.equal(w.ship('Mara', { op: 'leave' }), null); assert.equal(a.ship, undefined); assert.ok(stand(a.s.x, a.s.y));
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  const pos = { x: a.s.x, y: a.s.y }; w.remove('Mara');
  const back = join(w, 'Mara', pos.x, pos.y); assert.equal((w as any).shipAt(REALM, pos).r, r);
  const a2 = w.add({ characterId: 'Lio', accountId: 'acc-Lio', realmId: REALM, info: { characterId: 'Lio', name: 'Lio', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: pos, stam: 50, ctx: MV.ctxFor(SF, ch('Lio')), ch: ch('Lio') }).actor;
  assert.equal(a2.ship, r.nid, 'saved on her deck: aboard again'); assert.ok(SHX.deckOk(sh, a2.s.x, a2.s.y));
  void back;
});

test('the hold: stow and take only from her deck by the hatch, within her stacks; a Greenhand may not take from another\'s hold; contents only to those looking', () => {
  const { w, out } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), b = join(w, 'Bryn', SPOT.lx + .3, SPOT.ly);
  const r = launch(w, a), sh = r.ship!;
  const g = a.ch.pack.items.find((i: any) => i.id === 'gold');
  assert.equal(w.item('Mara', { op: 'stow', item: g.sid, from: r.nid, qty: 10 }), 'The hold is opened from her deck.');
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  const h = SHX.holdAt(sh); a.s.x = h[0]; a.s.y = h[1];
  /* put her deck under the hatch: the hatch itself is furniture, so stand just aft of it */
  const aft = SHX.toWorld(sh, SHX.toLocal(sh, h[0], h[1])[0] - 1.1, 0); a.s.x = aft[0]; a.s.y = aft[1]; assert.ok(SHX.deckOk(sh, a.s.x, a.s.y));
  w.step();   // her deck and hold come into Mara's view
  const before = SF.count(a.ch.pack, 'gold');
  assert.equal(w.item('Mara', { op: 'stow', item: g.sid, from: r.nid, qty: 10 }), null);
  assert.equal(SF.count(a.ch.pack, 'gold'), before - 10); assert.equal(SF.count(r.cont, 'gold'), 10);
  const inHold = r.cont.items[0]; assert.notEqual(inHold.sid, g.sid, 'a split part has its own id');
  /* everyone in view hears only that something lies there; the stower watches */
  assert.ok(r.watch.has('Mara'));
  /* Bryn is a Greenhand (a new character) and the ship is Mara's */
  b.gh = { left: 3600, ren: false } as any; assert.equal(w.ship('Bryn', { op: 'board' }), null);
  b.s.x = a.s.x; b.s.y = a.s.y;
  assert.match(w.item('Bryn', { op: 'take', from: r.nid, item: inHold.sid })!, /Greenhand/);
  b.gh = undefined;
  assert.equal(w.item('Bryn', { op: 'take', from: r.nid, item: inHold.sid }), null, 'full loot: anyone aboard may take');
  assert.equal(r.cont.items.length, 0); assert.equal(SF.count(b.ch.pack, 'gold') >= 10, true);
  /* the hold's limits */
  const k = SHX.kind('sloop')!;
  for (let i = 0; i < k.hold.slots; i++) r.cont.items.push(Object.assign(SF.newItem('bandage', 1), { sid: crypto.randomUUID() }));
  const band = give(a, 'bandage', 3); assert.equal(w.item('Mara', { op: 'stow', item: band.sid, from: r.nid }), 'The hold is full.');
  void out;
});

test('dry dock: the key holder, hold empty, nobody else aboard, beside land; keys go, the deed comes back', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), b = join(w, 'Bryn', SPOT.lx + .3, SPOT.ly);
  const r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null); assert.equal(w.ship('Bryn', { op: 'board' }), null);
  assert.equal(w.shipValue('Bryn', { op: 'dock' }), 'You need her key.');
  assert.equal(w.shipValue('Mara', { op: 'dock' }), 'Everyone must be ashore first.');
  assert.equal(w.ship('Bryn', { op: 'leave' }), null);
  r.cont.items.push(Object.assign(SF.newItem('bandage', 1), { sid: crypto.randomUUID() }));
  assert.equal(w.shipValue('Mara', { op: 'dock' }), 'Empty the hold first.'); r.cont.items = [];
  /* walk to a plank (dock needs one beside land) */
  const pl = SHX.plankAt(sh, 0), pl1 = SHX.plankAt(sh, 1), land0 = SHX.landNear(pl[0], pl[1], SHX.LAND_REACH, stand), use = land0 ? pl : pl1;
  const spot = SHX.boardSpot(sh, use[0], use[1])!; a.s.x = spot[0]; a.s.y = spot[1];
  assert.equal(w.shipValue('Mara', { op: 'dock' }), null);
  assert.equal(w.ships.size, 0); assert.equal(a.ship, undefined); assert.ok(stand(a.s.x, a.s.y));
  assert.ok(a.ch.pack.items.some((i: any) => i.id === 'shipdeed_sloop'));
  assert.equal([...a.ch.pack.items, ...a.ch.bank.items].filter((i: any) => i.id === 'key' && i.keyId === sh.keyId).length, 0);
});

test('a ship and her hold come back after a restart; placing and docking are in transit until their writer commits; downtime is not wear', async () => {
  const store = new MemoryWorldStore(), clock = { ms: NOON };
  const boot = async () => { const { w, out } = world(clock); const living = new Living(w, store, { now: () => clock.ms, log: () => {} }); await living.boot([REALM]); return { w, out, living }; };
  const A = await boot(); A.w.setTransitTracking(true);
  const a = join(A.w, 'Mara'); const r = launch(A.w, a);
  /* in transit: another writer's snapshot of the ground leaves her out, the placer's own carries her */
  /* what a write would put in the database (the store's saveIn, watched without writing) */
  const rowsOf = async (g: any) => { let got: any[] = []; const orig = store.saveIn; store.saveIn = async (_c: unknown, _r: string, _e: number, rows: any[]) => { got = rows; };
    try { await g.write(null); } finally { store.saveIn = orig; } return JSON.parse(got.find((x: any) => x.key === 'ground').json).rows; };
  const other = A.living.capture(REALM, ['core', 'ground'], { writer: 'Someone' })!;
  const ctxM: any = { writer: 'Mara' }, mine = A.living.capture(REALM, ['core', 'ground'], ctxM)!;
  assert.equal((await rowsOf(other)).filter((x: any) => x.k === 's').length, 0, 'not in another\'s snapshot before the placer commits');
  assert.equal((await rowsOf(mine)).filter((x: any) => x.k === 's').length, 1, 'in the placer\'s own');
  other.failed(); mine.done(); A.w.settledUpTo('Mara', ctxM.mark);
  /* stow something, write, restart */
  assert.equal(A.w.ship('Mara', { op: 'board' }), null);
  const sh = r.ship!, h = SHX.holdAt(sh), aft = SHX.toWorld(sh, SHX.toLocal(sh, h[0], h[1])[0] - 1.1, 0); a.s.x = aft[0]; a.s.y = aft[1];
  const g = a.ch.pack.items.find((i: any) => i.id === 'gold'); assert.equal(A.w.item('Mara', { op: 'stow', item: g.sid, from: r.nid, qty: 7 }), null);
  A.w.settledUpTo('Mara', A.w.mark());
  sh.used = A.w.now - 3 * SHX.DAY;   // three days unused so far
  await A.living.save(); clock.ms += 30 * 86_400_000;   // a month of downtime
  const B = await boot(); const r2 = [...B.w.ships.values()][0];
  assert.ok(r2, 'she is back'); assert.equal(r2.id, r.id); assert.equal(r2.ship!.keyId, sh.keyId); assert.equal(r2.ship!.owner, 'Mara');
  assert.equal(SF.count(r2.cont, 'gold'), 7); assert.equal(r2.cont.items[0].sid, r.cont.items[0].sid);
  assert.ok(Math.abs(SHX.days(r2.ship!, B.w.now) - 3) < .01, 'downtime never counts');
  assert.equal(SHX.condition(r2.ship!, B.w.now), 'somewhat worn');
  /* docking: until the docker's write commits every other snapshot still holds her */
  B.w.setTransitTracking(true); const a2 = join(B.w, 'Mara');
  for (const c of [a2.ch.pack, a2.ch.bank]) c.items.push(SF.newItem('key', 1, { keyId: sh.keyId, lbl: 'small sloop' })); stamp(SF, allItems(a2.ch));
  r2.cont.items = [];
  const pl = SHX.plankAt(r2.ship!, 0), pl1 = SHX.plankAt(r2.ship!, 1), use = SHX.landNear(pl[0], pl[1], SHX.LAND_REACH, stand) ? pl : pl1;
  const ls = SHX.landNear(use[0], use[1], SHX.BOARD_REACH, stand)!; a2.s.x = ls[0]; a2.s.y = ls[1];
  assert.equal(B.w.shipValue('Mara', { op: 'dock' }), null); assert.equal(B.w.ships.size, 0);
  const o2 = B.living.capture(REALM, ['core', 'ground'], { writer: 'Someone' })!, m2 = B.living.capture(REALM, ['core', 'ground'], { writer: 'Mara' })!;
  assert.equal((await rowsOf(o2)).filter((x: any) => x.k === 's').length, 1, 'still the ground\'s for everyone else');
  assert.equal((await rowsOf(m2)).filter((x: any) => x.k === 's').length, 0, 'gone in the docker\'s own write (with the deed)');
  o2.failed(); m2.done();
});

test('neglect sinks her with her hold (a recorded sink); those aboard go ashore; someone saved at sea with no ship logs in on land', () => {
  const { w } = world(); w.openRealm(REALM, false); const L = new Ledger(); w.ledger = L; const sinks: any[] = []; w.onGroundSink = s => sinks.push(s);
  const a = join(w, 'Mara'), r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  r.cont.items.push(Object.assign(SF.newItem('gold', 30), { sid: crypto.randomUUID() }));
  const pos = { x: a.s.x, y: a.s.y };
  sh.used = w.now - SHX.DAY * SHX.DECAY_DAYS - 1;
  ticks(w, 6);
  assert.equal(w.ships.size, 0); assert.equal(a.ship, undefined); assert.ok(stand(a.s.x, a.s.y), 'put ashore');
  assert.equal(sinks.length, 1); assert.equal(sinks[0].kind, 'ship'); assert.equal(sinks[0].gold, 30);
  assert.ok(L.takeGround(REALM).some(e => e.op === 'decay' && e.gold === -30));
  /* someone whose saved place is that empty sea now comes back on land, not in the town */
  const b = w.add({ characterId: 'Bryn', accountId: 'acc-Bryn', realmId: REALM, info: { characterId: 'Bryn', name: 'Bryn', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position: pos, stam: 50, ctx: MV.ctxFor(SF, ch('Bryn')), ch: ch('Bryn') }).actor;
  assert.equal(b.ship, undefined); assert.ok(Math.hypot(b.s.x - pos.x, b.s.y - pos.y) < 12, 'the nearest land');
});

test('a body and a pile on deck ride with her; a stair, a spell or a shrine taking someone off her hull ends their being aboard', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  const g = a.ch.pack.items.find((i: any) => i.id === 'gold'); assert.equal(w.item('Mara', { op: 'drop', item: g.sid, qty: 3 }), null);
  const pile = [...w.remains.values()].find(o => o.pile)!; const px = pile.s.x - sh.x, py = pile.s.y - sh.y;
  w.ship('Mara', { op: 'order', text: 'Raise anchor' });
  let moved = false; for (const o of ['Forward', 'Back', 'Left', 'Right']) { const x0 = sh.x, y0 = sh.y; w.ship('Mara', { op: 'order', text: o }); ticks(w, 1); if (Math.hypot(sh.x - x0, sh.y - y0) > .5) { moved = true; break; } }
  assert.ok(moved);
  assert.ok(Math.abs(pile.s.x - sh.x - px) < 1e-6 && Math.abs(pile.s.y - sh.y - py) < 1e-6, 'the pile rides');
  w.ship('Mara', { op: 'order', text: 'Stop' });
  a.s.x = SPOT.lx; a.s.y = SPOT.ly; ticks(w, .1); assert.equal(a.ship, undefined, 'off her hull: no longer aboard');
});

test('owner 2026-12-17: an emptied body on her deck no longer blocks dry-docking (set down ashore); a body still holding items does', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  const pl = SHX.plankAt(sh, 0), pl1 = SHX.plankAt(sh, 1), land0 = SHX.landNear(pl[0], pl[1], SHX.LAND_REACH, stand), use = land0 ? pl : pl1;
  const spot = SHX.boardSpot(sh, use[0], use[1])!; a.s.x = spot[0]; a.s.y = spot[1];
  /* two bodies of a deck fight, on her deck away from the plank: one looted bare, one still holding its gold */
  const mid = SHX.boardSpot(sh, sh.x, sh.y) || [sh.x, sh.y];
  const bare = (w as any).addRemains(REALM, { name: 'Bryn\'s body', items: [], x: mid[0], y: mid[1], sect: 0, life: 600, owner: 'Bryn', ownerName: 'Bryn' });
  const full = (w as any).addRemains(REALM, { name: 'Tess\'s body', items: [Object.assign(SF.newItem('gold', 40), { sid: crypto.randomUUID() })], x: mid[0] + .3, y: mid[1], sect: 0, life: 600, owner: 'Tess', ownerName: 'Tess' });
  assert.ok(!stand(bare.s.x, bare.s.y), 'the bodies lie on her deck, over water');
  assert.equal(w.shipValue('Mara', { op: 'dock' }), 'Clear her deck first.', 'a body still holding items blocks');
  assert.equal(w.ships.size, 1);
  full.cont.items = [];   // looted bare too
  assert.equal(w.shipValue('Mara', { op: 'dock' }), null, 'emptied bodies do not block');
  assert.equal(w.ships.size, 0); assert.ok(a.ch.pack.items.some((i: any) => i.id === 'shipdeed_sloop'));
  for (const b of [bare, full]) { assert.ok(w.remains.has(b.nid), 'the body stays in the world'); assert.ok(stand(b.s.x, b.s.y), 'set down on the shore'); assert.ok(Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y) < 4, 'beside the plank'); }
});

/* the security review's findings (docs/server/SHIPS.md, "Security review") */
test('review: key ids come from the system\'s randomness (never the same on two boots) and are never shown; only a tag is', () => {
  const ids = [0, 1].map(() => { const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'); return launch(w, a); });
  assert.notEqual(ids[0].ship!.keyId, ids[1].ship!.keyId, 'two boots of the same code give different keys');
  const { w } = world(); w.openRealm(REALM, false); const r = launch(w, join(w, 'Mara')), pay = w.enterPayload(r) as any;
  assert.equal(JSON.stringify(pay).includes(r.ship!.keyId), false, 'the key id is not in what everyone in view is told');
  assert.equal(pay.ship.kt, SHX.keyTag(r.ship!.keyId));
});

test('review: logging in from the land beside a hull, or onto a locked ship without her key, lands you ashore', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'); const r = launch(w, a), sh = r.ship!;
  const deck = SHX.boardSpot(sh, sh.x, sh.y)!; assert.ok(deck);
  const stranger = join(w, 'Bryn', deck[0], deck[1]); assert.equal(stranger.ship, undefined, 'locked, no key: not aboard');
  const holder = ch('Cale'); holder.pack.items.push(SF.newItem('key', 1, { keyId: sh.keyId, lbl: 'small sloop' }));
  const c = join(w, 'Cale', deck[0], deck[1], holder); assert.equal(c.ship, r.nid, 'with her key: back aboard');
  /* any standing ground inside her outline (a pier's edge) never puts anyone aboard */
  const rect = SHX.rect(sh.kind, sh.x, sh.y, sh.f); let n = 0;
  for (let dx = -6; dx <= 6; dx += .25) for (let dy = -6; dy <= 6; dy += .25) { const x = sh.x + dx, y = sh.y + dy; if (!SHX.inRect(rect, x, y, .6) || !stand(x, y)) continue;
    const d = join(w, 'Pier' + (n++), x, y); assert.equal(d.ship, undefined, 'from land at ' + x + ',' + y); if (n > 5) break; }
});

test('review: what a hold holds is bounded in bytes; a body on the pier beside her is not towed', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'); const r = launch(w, a), sh = r.ship!;
  assert.equal(w.ship('Mara', { op: 'board' }), null);
  const h = SHX.holdAt(sh), aft = SHX.toWorld(sh, SHX.toLocal(sh, h[0], h[1])[0] - 1.1, 0); a.s.x = aft[0]; a.s.y = aft[1]; w.step();
  const big = give(a, 'bandage', 1, { pages: ['x'.repeat(20_000)] });
  assert.equal(w.item('Mara', { op: 'stow', item: big.sid, from: r.nid }), 'The hold has no room for so much writing.');
  /* a pile on land right beside her hull stays where it is when she sails */
  const rect = SHX.rect(sh.kind, sh.x, sh.y, sh.f); let spot: number[] | null = null;
  for (let dx = -6; dx <= 6 && !spot; dx += .25) for (let dy = -6; dy <= 6 && !spot; dy += .25) { const x = sh.x + dx, y = sh.y + dy; if (SHX.inRect(rect, x, y, .6) && stand(x, y)) spot = [x, y]; }
  if (spot) { const p = (w as any).addRemains(REALM, { name: 'pile', items: [Object.assign(SF.newItem('gold', 5), { sid: crypto.randomUUID() })], x: spot[0], y: spot[1], sect: 0, life: 600, pile: true });
    assert.equal(w.ship('Mara', { op: 'order', text: 'Forward' }), null); ticks(w, 2); if (p) assert.deepEqual([p.s.x, p.s.y], spot, 'not towed'); }
});

test('review: a plank is no way out of a Paralyzing Blow', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'); launch(w, a);
  a.rootUntil = w.now + 5; assert.equal(w.ship('Mara', { op: 'board' }), 'You cannot move.');
});

test('review: an order may repeat, but speech keeps its rate limit (shared/chat.js limiter take(now, text, again))', () => {
  const CH = require('../../../shared/chat'); const l = CH.limiter(); let ok = 0;
  for (let i = 0; i < 40; i++) if (l.take(1000 + i * 10, 'stop', true).ok) ok++;
  assert.ok(ok >= 2 && ok < 40, 'repeats pass, a flood does not (' + ok + ')');
  const m = CH.limiter(); assert.equal(m.take(0, 'stop').ok, true); assert.equal(m.take(10, 'stop').reason, 'repeat');
});

/* ---------- playing the group side (2026-12-23): nobody is shut in, a crash keeps the crew aboard, a key recalls to the deck ---------- */
test('nobody is shut in: a passenger without the key steps ashore from a locked ship, and the plank is locked again behind them', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), b = join(w, 'Bryn', SPOT.lx + .3, SPOT.ly);
  const r = launch(w, a), sh = r.ship!; assert.equal(w.ship('Mara', { op: 'board' }), null); assert.equal(w.ship('Bryn', { op: 'board' }), null);
  assert.equal(w.ship('Mara', { op: 'lock' }), null); assert.equal(sh.locked, true);
  assert.equal(w.ship('Bryn', { op: 'plank' }), 'The plank is locked.', 'the plank itself still needs the key');
  assert.equal(w.ship('Bryn', { op: 'leave' }), null); assert.equal(b.ship, undefined); assert.ok(stand(b.s.x, b.s.y));
  assert.deepEqual([sh.locked, sh.planks], [true, [false, false]], 'she stays shut'); assert.equal(w.ship('Bryn', { op: 'board' }), 'The plank is locked.');
  /* a ghost too, with or without a key: it can walk to a shrine */
  a.ghost = true; assert.equal(w.ship('Mara', { op: 'leave' }), null); assert.equal(sh.locked, true);
});

/* water with no ship's hull near it, `far` paces from her or a little more */
function openWater(sh: any, far: number): { x: number; y: number } {
  for (let d = far; d < far + 60; d += 3) for (let k = 0; k < 32; k++) { const x = sh.x + Math.cos(k * Math.PI / 16) * d, y = sh.y + Math.sin(k * Math.PI / 16) * d; if (SHX.tileOk(SEA, Math.floor(x), Math.floor(y))) return { x, y }; }
  throw new Error('no open water');
}
test('after a crash the crew goes back aboard her where she lies; only on the first entry since the start, near enough, and never onto a locked ship without her key', () => {
  const { w } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'); const r = launch(w, a), sh = r.ship!; assert.equal(w.ship('Mara', { op: 'board' }), null);
  assert.equal(w.aboardId(a), r.id, 'what the position save records'); sh.locked = false;
  const enter = (name: string, position: any, c = ch(name)) => w.add({ characterId: name, accountId: 'acc-' + name, realmId: REALM, info: { characterId: name, name, body: 'female', appearance: {}, title: null, town: 'quay', equip: {} }, position, stam: 50, ctx: MV.ctxFor(SF, c), ch: c }).actor;
  const ahead = Object.assign(openWater(sh, 40), { ship: r.id });   // the crew's own places are up to a minute ahead of the saved ship
  const b = enter('Bryn', ahead); assert.equal(b.ship, r.nid, 'back on her deck'); assert.ok(SHX.deckOk(sh, b.s.x, b.s.y));
  w.remove('Bryn'); assert.equal(enter('Bryn', ahead).ship, undefined, 'later she simply sailed on without her: ashore');
  assert.equal(enter('Cale', Object.assign({}, ahead, { ship: undefined })).ship, undefined, 'saved elsewhere at sea: ashore');
  assert.equal(enter('Dora', { x: sh.x + 5000, y: sh.y, ship: r.id }).ship, undefined, 'too far to be the same minute');
  assert.equal(enter('Edda', { x: SPOT.lx, y: SPOT.ly, ship: r.id }).ship, undefined, 'standing ground is never her deck');
  sh.locked = true; assert.equal(enter('Finn', ahead).ship, undefined, 'locked, no key');
  const holder = ch('Gale'); holder.pack.items.push(SF.newItem('key', 1, { keyId: sh.keyId, lbl: 'small sloop' })); assert.equal(enter('Gale', ahead, holder).ship, r.nid);
});

test('Rune Recall on a ship\'s key goes to her deck wherever she lies; not with another key, mounted, aboard already or with Rune Gate', () => {
  const { w, out } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'); const r = launch(w, a), sh = r.ship!;
  const key = a.ch.pack.items.find((i: any) => i.id === 'key' && i.keyId === sh.keyId), other = give(a, 'key', 1, { keyId: 'kzzzzzzzzzz', lbl: 'small sloop' });
  const hold = (id: string) => { a.mg.held = { id, scroll: false, until: w.now + 30 } as any; a.mg.readyAt = 0; }, rec = (it: any) => w.cast('Mara', { op: 'release', rune: it.sid });
  a.s.x = SPOT.lx; a.s.y = SPOT.ly; hold('magery.52'); assert.match(rec(key)!, /Only Rune Recall works on a ship's key\. The spell is still held\./);
  hold('magery.32'); assert.match(rec(other)!, /fits no ship at sea/); assert.ok(a.mg.held, 'still held');
  a.ch.mount = { type: 'horse' }; assert.ok(rec(key)); assert.equal(a.ship, undefined); delete a.ch.mount;
  a.ghost = true; assert.ok(rec(key)); a.ghost = false;
  assert.equal(rec(key), null); assert.equal(a.ship, r.nid); assert.ok(SHX.deckOk(sh, a.s.x, a.s.y)); assert.equal(a.mg.held, null); assert.equal(sh.locked, true, 'her planks stay shut');
  assert.deepEqual(out.filter(m => m[1] === 'combat' && m[2].k === 'spell' && m[2].id === 'magery.32' && m[2].ship === sh.name && !m[2].ph).map(m => m[2].end).sort(), [0, 1], 'seen at both ends');
  hold('magery.32'); assert.match(rec(key)!, /already aboard/);
});

test('whoever is put somewhere by a command, and then stands still, is seen there: boarding and stepping ashore', () => {
  const { w, out } = world(); w.openRealm(REALM, false); const a = join(w, 'Mara'), b = join(w, 'Bryn', SPOT.lx + .3, SPOT.ly); const r = launch(w, a);
  assert.equal(w.ship('Mara', { op: 'board' }), null); ticks(w, .5); assert.ok(b.known.has(a) && a.known.has(b));
  /* where the other's screen has it: the last row or announcement about it */
  const seenAt = (v: Actor, o: Actor) => { let q: any = null; for (const [t, k, p] of out) if (t === v) { if (k === 'actor.enter' && p.nid === o.nid) q = [p.x, p.y]; if (k === 'state') for (const m of p.moves) if (m[0] === o.nid) q = [m[1], m[2]]; } return q; };
  const near = (v: Actor, o: Actor, why: string) => { const q = seenAt(v, o); assert.ok(q && Math.hypot(q[0] - o.s.x, q[1] - o.s.y) < .01, `${why}: seen at ${q}, stands at ${o.s.x},${o.s.y}`); };
  near(b, a, 'Mara aboard'); assert.equal(w.ship('Bryn', { op: 'board' }), null); assert.equal(b.ship, r.nid); ticks(w, .5); near(a, b, 'Bryn aboard');
  assert.equal(w.ship('Bryn', { op: 'leave' }), null); ticks(w, .5); near(a, b, 'Bryn ashore');
  out.length = 0; ticks(w, .5); assert.ok(!out.some(([, k, p]) => k === 'state' && p.moves.some((m: any) => m[0] === a.nid || m[0] === b.nid)), 'told once, not every tick');
});

test('a sailing deck carries you, it does not walk you: a spell is prepared, an arrow and other work go on; your own steps still end them', () => {
  const { w, out } = world(); const c = ch('Mara'); c.skills.magery = Object.assign({}, c.skills.swordsmanship, { v: 1000 }); c.pack.items.push(SF.newItem('spellbook', 1, { spells: ['magery.18'] }));
  for (const r of ['black_pearl', 'blood_moss', 'garlic', 'ginseng', 'mandrake_root', 'nightshade', 'spider_silk', 'sulfurous_ash']) c.pack.items.push(SF.newItem(r, 10));
  const a = join(w, 'Mara', SPOT.lx, SPOT.ly, c), sh = launch(w, a).ship!; assert.equal(w.ship('Mara', { op: 'board' }), null); a.mana = 50; w.ship('Mara', { op: 'order', text: 'Raise anchor' });
  const sail = () => { for (const o of ['Forward', 'Back', 'Left', 'Right']) { const x = sh.x, y = sh.y; w.ship('Mara', { op: 'order', text: o }); w.step(); w.step(); if (Math.hypot(sh.x - x, sh.y - y) > .01) return true; } return false; };
  assert.ok(sail(), 'she sails'); const x = sh.x, y = sh.y, sp = SF.MAGERY.SPELL['magery.18'];
  assert.equal(w.cast('Mara', { op: 'prep', spell: sp.id }), null); const shot = { a, nid: 0, at: 1e9, x0: a.s.x, y0: a.s.y } as any; (w as any).shots.push(shot);
  for (let t = 0; t < sp.prep + .3; t += MV.STEP) { if (!sh.cmd) sail(); w.step(); }
  assert.ok(Math.hypot(sh.x - x, sh.y - y) > .5, 'she sailed on'); assert.ok(Math.hypot(a.s.x - shot.x0, a.s.y - shot.y0) < 1e-6, 'the shot counts no step'); (w as any).shots.length = 0;
  assert.ok(out.some(m => m[0] === a && m[1] === 'combat' && m[2].k === 'spell' && m[2].ph === 'held'), 'the spell is held');
  w.cast('Mara', { op: 'cancel' }); a.mana = 50; ticks(w, 3); assert.equal(w.cast('Mara', { op: 'prep', spell: sp.id }), null); (a.mg as any).prep.x0 -= SF.PREP_DRIFT + .05; w.step(); assert.equal((a.mg as any).prep, null, 'a step of your own still loses it');
  /* 2027-01-01: the same when she turns about: her deck swings them round, they take no step */
  w.ship('Mara', { op: 'order', text: 'Stop' }); ticks(w, 3); a.mana = 50; assert.equal(w.cast('Mara', { op: 'prep', spell: sp.id }), null); const bx = a.s.x, by = a.s.y;
  w.ship('Mara', { op: 'order', text: 'Come about' }); assert.ok(Math.hypot(a.s.x - bx, a.s.y - by) > .5, 'the turn carried the caster round'); w.step(); w.step(); assert.ok((a.mg as any).prep, 'the spell goes on through a turn');
});
