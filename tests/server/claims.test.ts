/* PL-05-06: rewards and the rows they are claimed from, and a vendor sent out of a house, on the real server and PostgreSQL.
     · what a dungeon fixture or an escort paid and the row that says it was claimed are one transaction (server/src/world/claims.ts):
       a crash before the next world save leaves both in the database, and a write that failed leaves neither;
     · a house's owner sends another's vendor away: the house is free at once, and the goods and gold reach the hirer's bank, once,
       across a crash and with the hirer away (server/src/world/vendors.ts, World.vendorSendAway / vendorHome).
   A crash is the in-process stand-in for kill -9 (tests/server/kill-loot.test.ts). */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import H = require('../../shared/housing');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadHousingMask } from '../../server/src/world/housing';
import { FIX } from '../../server/src/world/fixtures';
import { auditSupply } from '../../server/src/world/ledger';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const MASK = loadHousingMask(ROOT, T.hash); const SF = adapter.load().SF;
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters';
const open: TestServer[] = [], dbs = new Set<string>();
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); for (const d of dbs) await a.query(`drop database if exists ${d} with (force)`); await a.end();
});
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbs.add(s.dbUrl.replace(/^.*\//, '')); return s; };
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function player(srv: TestServer, at: { x: number; y: number }) {
  const s = await srv.app.sessions.create({ user: { id: 'cl-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq('Clai'))); assert.equal(made.status, 201, made.text); const ch = made.json.character;
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  const acc = (await srv.db.query('select account_id from game.characters where id = $1', [ch.id])).rows[0].account_id as string;
  return { c, ch, acc, id: ch.id as string };
}
async function join(srv: TestServer, c: Client, id: string) {
  const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf;
  const { w } = await WsClient.open(srv, o); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000);
  srv.app.world.actors.get(id)!.gh = { s: 0, end: 'veteran' } as any; return w!;
}
const dbGold = async (db: pg.Pool, id: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = 'gold'`, [id])).rows[0].n);
const dbRow = async (db: pg.Pool, key: string) => (await db.query('select data from game.world_state where realm_id = $1 and key = $2', [REALM, key])).rows[0]?.data ?? null;
const inDb = async (db: pg.Pool, sid: string) => (await db.query('select character_id, container from game.items where id = $1', [sid])).rows;

/* a hoard pile with room to stand beside it, and a point there */
function hoard(srv: TestServer, skip = 0) {
  const l = (srv.app.world as any).fixturesOf(REALM) as any[];
  for (const f of l) { if (f.kind !== 'hoard') continue; const at = COL.nearestStand(T.world, f.x + .8, f.y + .8, 1); if (at && Math.hypot(at.x - f.x, at.y - f.y) < FIX.reach.hoard - .1 && skip-- <= 0) return { f, at }; }
  throw new Error('no hoard to stand beside');
}
async function takeHoard(srv: TestServer, w: WsClient, id: string, h: ReturnType<typeof hoard>) {
  const a = srv.app.world.actors.get(id)!; a.s.x = h.at.x; a.s.y = h.at.y; (srv.app.world as any).crng = () => .99;   // nothing wakes under it
  w.send('fixture', { i: h.f.i }); return w.wait(m => m.type === 'fixture' && m.p.i === h.f.i && (m.p.k === 'took' || m.p.k === 'empty'), 5000);
}

test('PL-05-06: a fixture’s reward and its being used are one write: both or neither after a restart', async () => {
  const a = await boot(), h = hoard(a), P = await player(a, h.at), w = await join(a, P.c, P.id);
  await a.app.living!.save(); const g0 = await dbGold(a.db, P.id);
  const m = await takeHoard(a, w, P.id, h); assert.equal(m.p.k, 'took'); await settle(a); crash(a); w.close();
  assert.equal(await dbGold(a.db, P.id), g0 + m.p.gold, 'the gold is in the database');
  assert.deepEqual((await dbRow(a.db, 'fixtures'))?.used.map((r: number[]) => r[0]), [h.f.i], 'and so is the taken pile');
  const b = await boot(a.dbUrl); assert.deepEqual(b.app.world.fixturesUsed(REALM), [h.f.i], 'after the restart the pile is still taken');
  const w2 = await join(b, P.c, P.id); assert.equal((await takeHoard(b, w2, P.id, hoard(b))).p.k, 'empty', 'it does not pay again');
  /* a reward whose write fails: every other write still says unused, so after a crash there is neither */
  const h2 = hoard(b, 1), G = b.app.gateway as any, real = G.chars.saveInventory; G.chars.saveInventory = async () => { throw new Error('the database is away'); };
  assert.equal((await takeHoard(b, w2, P.id, h2)).p.k, 'took'); await sleep(200); await b.app.living!.save();
  G.chars.saveInventory = real; crash(b); w2.close();
  assert.equal(await dbGold(b.db, P.id), g0 + m.p.gold, 'the second reward was never written'); assert.deepEqual((await dbRow(b.db, 'fixtures')).used.map((r: number[]) => r[0]), [h.f.i], 'nor was its pile marked taken');
  assert.deepEqual((await auditSupply(b.app.db, REALM)).holdersOff, []);
});

test('PL-05-06: an escort’s fee and the end of the journey are one write: both are there after a restart', async () => {
  const a = await boot(), W = a.app.world as any, E = W.SF.ESCORT;
  const bank = (town: string) => [...W.keepers.values()].find((k: any) => k.post.kind === 'bank' && k.post.role === 'banker' && k.post.town === town);
  const from = 'vespar', off = E.offers(from, W.wall())[0], k = bank(from), dk = bank(off.to), at = COL.nearestStand(T.world, k.s.x, k.s.y + 1.2, 6)!, to = COL.nearestStand(T.world, dk.s.x, dk.s.y + 1.2, 6)!;
  const P = await player(a, at), w = await join(a, P.c, P.id), act = W.actors.get(P.id); act.s.x = at.x; act.s.y = at.y;
  assert.equal(W.counter(P.id, { op: 'escort', at: k.nid, act: 'take', offer: off.id }), null);
  const j = W.escorts.journeys.get(P.id); act.s.x = to.x; act.s.y = to.y; j.f.s.x = to.x + 1; j.f.s.y = to.y;
  await a.app.living!.save(); assert.equal((await dbRow(a.db, 'escorts')).rows.length, 1, 'the journey is in the saved row'); const g0 = await dbGold(a.db, P.id), fee = E.fee(j.st);
  /* while a trade of theirs is still being written the clerk waits: that write carries only the two traders' items */
  { const G = a.app.gateway as any, Q = await player(a, to), wq = await join(a, Q.c, Q.id); void G.enqueue(() => sleep(300)); G.tradeDone(act, W.actors.get(Q.id));
    const early = w.send('counter', { op: 'escort', at: dk.nid, act: 'claim' }); const no = await w.wait(m => m.id === early && m.type === 'combat', 8000); assert.match(String(no.p.reason), /last trade/); await settle(a); assert.ok(W.escorts.journeys.has(P.id)); wq.close(); }
  /* a claim that throws half-way: no fee, and the traveller is still there */
  { const real = W.boardView, before = W.SF.count(act.ch.pack, 'gold'); W.boardView = () => { throw new Error('boom'); }; const er = W.onError; W.onError = () => {};
    assert.ok(W.command(P.id, () => W.counter(P.id, { op: 'escort', at: dk.nid, act: 'claim' }))); W.boardView = real; W.onError = er;
    assert.equal(W.SF.count(act.ch.pack, 'gold'), before); assert.ok(W.escorts.journeys.has(P.id)); assert.equal(W.claims.due(P.id), false); await settle(a); assert.equal(await dbGold(a.db, P.id), g0); j.f.s.x = act.s.x + 1; j.f.s.y = act.s.y; }
  const id = w.send('counter', { op: 'escort', at: dk.nid, act: 'claim' }); const r = await w.wait(m => m.id === id && m.type === 'combat' && (m.p.k === 'saved' || m.p.k === 'refused'), 8000); assert.equal(r.p.k, 'saved', r.p.reason);
  crash(a); w.close();
  assert.equal(await dbGold(a.db, P.id), g0 + fee); assert.deepEqual((await dbRow(a.db, 'escorts')).rows, [], 'the journey ended with the fee');
  const b = await boot(a.dbUrl), w2 = await join(b, P.c, P.id); assert.equal(b.app.world.escorts.journeys.has(P.id), false, 'the journey is over');
  crash(b); w2.close();
});

function landSpot() {
  for (let y = 860; y < MASK.H - 30; y += 13) for (let x = 960; x < MASK.W - 30; x += 17)
    if (H.canPlace({ W: MASK.W, H: MASK.H, mask: MASK.mask, houses: [] }, 'cottage_timber', x, y, 'S').ok && COL.canStand(T.world, x + 2.5, y + 2.5) && COL.canStand(T.world, x + 1.5, y + 4.5)) return { x, y };
  throw new Error('no land');
}
async function value(w: WsClient, type: string, p: any): Promise<string> {
  await sleep(H.OP_PACE_MS + 30); const id = w.send(type, p);
  const m = await w.wait(x => x.id === id && x.type === 'combat' && ['saved', 'refused', 'unsaved'].includes(x.p.k), 15000); return m.p.k === 'saved' ? 'saved' : String(m.p.reason || m.p.k);
}
test('PL-05-06: the owner of a house sends a co-owner’s vendor away; goods and gold reach the hirer’s bank once, also after a crash with the hirer away', async () => {
  const a = await boot(), s = landSpot(), O = await player(a, { x: s.x + 2.5, y: s.y + 2.5 }), C = await player(a, { x: s.x + 1.5, y: s.y + 4.5 });
  const wo = await join(a, O.c, O.id); let wc = await join(a, C.c, C.id); const W = a.app.world as any, ao = W.actors.get(O.id), ac = W.actors.get(C.id);
  ao.s.x = s.x + 2.5; ao.s.y = s.y + 2.5; ac.s.x = s.x + 1.5; ac.s.y = s.y + 4.5;
  const id = crypto.randomUUID();
  const h: any = { id, realmId: REALM, plan: 'cottage_timber', x: s.x, y: s.y, side: 'S', name: 'Rest', owner: O.id, account: O.acc, ownerName: ao.info.name, lists: { coowners: [C.id], friends: [], bans: [] }, up: H.fresh('cottage_timber', 0), createdAt: Math.floor(Date.now() / 1000), pending: null,
    flags: { keyId: 'k' + crypto.randomUUID().slice(0, 8), open: false }, rev: 1, saved: 1, dirtyBy: new Set(), doorOpen: false, doorUntil: 0, doorCd: 0, store: new Map(), unsaved: new Map(), irev: 0 };
  const cl = await a.db.connect(); try { await cl.query('begin'); await W.houseStore.insertIn(cl, h); await cl.query('commit'); } finally { cl.release(); }
  W.housesOf(REALM).set(id, h); W.rehouse(REALM);
  /* the co-owner hires a vendor, stocks a dagger and gives it gold */
  const put = (x: any, def: string, qty: number) => { const it = SF.newItem(def, qty, null); SF.addItem(x.ch.pack, it); W.inventoryChanged(x, true); return it; };
  put(ao, 'gold', 5000); put(ac, 'vendor_contract', 1); const blade = put(ac, 'dagger', 1); await settle(a);
  const contract = ac.ch.pack.items.find((i: any) => i.id === 'vendor_contract');
  assert.equal(await value(wc, 'vendor', { op: 'place', item: contract.sid, x: s.x + 2.5, y: s.y + 3.5 }), 'saved');
  const v = W.vendorsOf(REALM).live()[0], at = v.keeper.nid;
  assert.equal(await value(wc, 'vendor', { op: 'stock', at, item: blade.sid, price: 90 }), 'saved'); assert.equal(await value(wc, 'vendor', { op: 'give', at, qty: 40 }), 'saved');
  /* the vendor holds the house until its owner sends it away; a stranger cannot */
  ao.lastCombat = -1e9; assert.match(await value(wo, 'house', { op: 'demolish', id }), /vendor/i);
  wc.close(); a.app.world.remove(C.id); await settle(a); const c0 = await dbGold(a.db, C.id);
  assert.equal(await value(wo, 'vendor', { op: 'dismiss', at }), 'saved'); assert.equal(W.vendorsOf(REALM).inHouse(id).length, 0); assert.equal(W.keepers.has(at), false);
  assert.deepEqual((await inDb(a.db, blade.sid)), [], 'the goods wait with the vendor, not with the owner of the house');
  assert.equal(await value(wo, 'house', { op: 'demolish', id }), 'saved', 'the house comes down');
  crash(a); wo.close();
  /* after a crash the hirer comes back: everything is in its bank */
  const b = await boot(a.dbUrl); assert.equal([...b.app.world.keepers.values()].some(k => k.post.key === 'pv:' + v.id), false, 'a sent-away vendor stands nowhere after a restart');
  wc = await join(b, C.c, C.id); const told = wc.wait(m => m.type === 'combat' && m.p.k === 'vendor' && m.p.op === 'gone', 8000);
  b.app.world.vendorPulse(REALM); assert.match((await told).p.msg, /went to your bank/); await settle(b);
  assert.deepEqual(await inDb(b.db, blade.sid), [{ character_id: C.id, container: 'bank' }]); assert.equal(await dbGold(b.db, C.id), c0 + 40); assert.deepEqual((await dbRow(b.db, 'vendors')).v, []);
  b.app.world.vendorPulse(REALM); await settle(b); assert.equal(await dbGold(b.db, C.id), c0 + 40, 'once');
  assert.deepEqual((await auditSupply(b.app.db, REALM)).holdersOff.filter((x: any) => x.holder !== O.id), [], 'the journal agrees (but for the gold this test put in the owner’s pack)'); crash(b); wc.close();
});
