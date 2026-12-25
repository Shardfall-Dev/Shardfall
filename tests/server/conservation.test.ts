/* MP-02-06 — conservation under faults (docs/server/CONSERVATION.md).
     · the harness (tests/server/conservation/harness.ts): a short seeded run of many bots buying, selling, dropping, taking,
       depositing and withdrawing against the real server in a child process, with kill -9, database disconnects and
       write-failure windows at random points; every invariant holds after every crash and after the clean stop;
     · what the harness found first (take in transit): an item taken off the ground whose taker's write has not committed yet
       is still on the ground as far as the database knows. Another character's write with the ground, or a world save, must
       write it there until the taker's write commits; before the fix such a write left it out, and a crash then lost it
       (neither with the taker nor on the ground);
     · what it found second: a connection dropped while checked out of the pool (in a transaction, between queries) raised an
       'error' nobody listened to, and the uncaught exception stopped the whole server. Now the transaction fails like any
       failed write and the process goes on. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { auditSupply } from '../../server/src/world/ledger';
import { createPool, tx } from '../../server/src/db/pool';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';
import { runConservation } from './conservation/harness';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash);
const REALM = 'anniabreen', RT = '/api/realms/anniabreen/characters', GUS = 'Gus, provisioner';
const open: TestServer[] = [];
let dbName = '';
const boot = async (dbUrl?: string) => { const s = await startServer({}, { dbUrl, keep: true }); open.push(s); dbName = s.dbUrl.replace(/^.*\//, ''); return s; };
/* kill -9, as near as one process can (tests/server/ack-commit.test.ts): nothing more is saved, no socket is served.
   A write already running is not stopped by this (a real kill aborts its transaction): while writes are set to fail, let the
   queue run out (`settle`) before healing them, or a retry caught in flight on a slow machine commits after the "crash". */
const crash = (s: TestServer) => { s.app.world.stop(); s.app.living!.stop(); (s.app.gateway as any).onFenced(); };
after(async () => {
  for (const s of open.reverse()) await s.close().catch(() => {});
  if (dbName) { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${dbName} with (force)`); await a.end(); }
});
async function injectable(db: pg.Pool) {
  await db.query(`create table if not exists public.sf_fail (tbl text not null, id uuid not null)`);
  await db.query(`create or replace function public.sf_fail_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_fail where tbl = 'items' and id = new.character_id) then raise exception 'injected items write failure'; end if; return new; end $$`);
  await db.query(`drop trigger if exists sf_fail_items on game.items`);
  await db.query(`create trigger sf_fail_items before insert or update on game.items for each row execute function public.sf_fail_items()`);
}
const failWrites = (db: pg.Pool, id: string) => db.query(`insert into public.sf_fail (tbl, id) values ('items', $1)`, [id]);
const healWrites = (db: pg.Pool) => db.query('delete from public.sf_fail');
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function player(srv: TestServer, tag: string) {
  const s = await srv.app.sessions.create({ user: { id: 'con-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post(RT, creation(uniq(tag))); assert.equal(made.status, 201, made.text);
  const ch = made.json.character, at = spotBy(GUS);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: at.x, y: at.y })]);
  return { c, ch };
}
const as = (srv: TestServer, c: Client) => { const o = new Client(srv.base); o.cookies = c.cookies; o.csrf = c.csrf; return o; };
async function join(srv: TestServer, c: Client, id: string) { const { w } = await WsClient.open(srv, as(srv, c)); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); await w!.wait(m => m.type === 'welcome', 8000); return w!; }
const answer = (w: WsClient, id: string, k?: string) => w.wait(m => m.id === id && m.type === 'combat' && (!k || m.p.k === k), 8000);
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const units = async (db: pg.Pool, id: string, def: string) => Number((await db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2`, [id, def])).rows[0].n);
const groundItems = async (db: pg.Pool) => { const r = (await db.query(`select data from game.world_state where realm_id = $1 and key = 'ground'`, [REALM])).rows[0]; return r ? (r.data.rows as any[]).flatMap(x => x.it) : []; };
const onGround = async (db: pg.Pool, sid: string) => (await groundItems(db)).filter((i: any) => i[0] === sid).reduce((n: number, i: any) => n + i[2], 0);

let srv: TestServer;
before(async () => { srv = await boot(); await injectable(srv.db); });

for (const how of ['another character\'s drop', 'a world save'] as const) for (const part of [false, true]) {
  test(`take in transit: a take whose write failed, then ${how} with the ground, then a crash: the ${part ? 'part' : 'stack'} taken is still on the ground, never lost`, async () => {
    const A = await player(srv, 'Dro'), B = await player(srv, 'Tak'), C = await player(srv, 'Oth');
    const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id), wc = await join(srv, C.c, C.ch.id);
    const ag = (await wa.wait(m => m.type === 'inv')).p.pack.find((i: any) => i.itemDef === 'gold');
    const d = wa.send('item', { op: 'drop', item: ag.id, qty: 30 }); await answer(wa, d, 'saved');
    const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 30))!;
    const sid = pile.cont.items.find((i: any) => i.qty === 30).sid;
    const b0 = await units(srv.db, B.ch.id, 'gold');
    assert.equal(await onGround(srv.db, sid), 30);
    /* B takes the 30 (or 12 of them); B's write fails */
    await failWrites(srv.db, B.ch.id);
    const t = wb.send('item', part ? { op: 'take', from: pile.nid, item: sid, qty: 12 } : { op: 'take', from: pile.nid, item: sid });
    assert.equal((await answer(wb, t)).p.k, 'unsaved');
    /* something else writes the ground meanwhile */
    if (how === 'a world save') { await srv.app.living!.save(); await settle(srv); }
    else { const cg = (await wc.wait(m => m.type === 'inv')).p.pack.find((i: any) => i.itemDef === 'gold'); const x = wc.send('item', { op: 'drop', item: cg.id, qty: 5 }); await answer(wc, x, 'saved'); }
    assert.equal(await units(srv.db, B.ch.id, 'gold'), b0, 'B\'s write is not in');
    assert.equal(await onGround(srv.db, sid), 30, 'so the saved ground still has all 30');
    const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
    crash(srv); wa.close(); wb.close(); wc.close(); await settle(srv); await healWrites(srv.db);
    srv = await boot(srv.dbUrl);
    assert.equal(await units(srv.db, B.ch.id, 'gold'), b0, 'after the crash B has what it had');
    assert.equal(await onGround(srv.db, sid), 30, 'and the 30 lie on the ground again');
    assert.ok([...srv.app.world.remains.values()].some(r => r.cont.items.some((i: any) => i.sid === sid && i.qty === 30)), 'restored, to be picked up');
    const z = await auditSupply(srv.app.db, REALM); assert.equal(z.drift, 0, JSON.stringify(z)); assert.equal(z.holdersOffCount, 0, JSON.stringify(z.holdersOff));
  });
}

test('take in transit: a taker who dies before the take is written: after another character\'s drop and a crash the item is where it lay, once', async () => {
  const B = await player(srv, 'Tad'), C = await player(srv, 'Otd'); const wb = await join(srv, B.c, B.ch.id), wc = await join(srv, C.c, C.ch.id);
  const W = srv.app.world as any, b = W.actors.get(B.ch.id); b.gh = { s: 0, end: 'veteran' };
  const it = W.SF.EQ.make('dagger', { quality: 'exceptional', origin: 'crafted' }), sid = it.sid = crypto.randomUUID();
  const r = W.addRemains(REALM, { name: 'pile', items: [it], x: b.s.x, y: b.s.y, sect: 0, life: 600, pile: true }); await srv.app.living!.save(); assert.equal(await onGround(srv.db, sid), 1);
  await failWrites(srv.db, B.ch.id);
  const t = wb.send('item', { op: 'take', from: r.nid, item: sid }); assert.equal((await answer(wb, t)).p.k, 'unsaved');
  const pop = W.populations.get(REALM), prot = pop.prot; pop.prot = () => false; W.die(b, 'a wolf'); pop.prot = prot;   // a death leaves the belongings on the body only away from the town guard
  assert.ok([...W.remains.values()].some((x: any) => x.owner === B.ch.id && x.cont.items.some((i: any) => i.sid === sid)), 'it lies on the body');
  const cg = (await wc.wait(m => m.type === 'inv')).p.pack.find((i: any) => i.itemDef === 'gold'); const x = wc.send('item', { op: 'drop', item: cg.id, qty: 5 }); await answer(wc, x, 'saved');
  const held = async () => (await srv.db.query('select 1 from game.items where id = $1', [sid])).rows.length;
  assert.equal(await onGround(srv.db, sid), 1, 'the saved ground still has it'); assert.equal(await held(), 0);
  crash(srv); wb.close(); wc.close(); await healWrites(srv.db); srv = await boot(srv.dbUrl);
  assert.equal(await onGround(srv.db, sid), 1); assert.equal(await held(), 0);
  assert.equal([...srv.app.world.remains.values()].filter(x => x.cont.items.some((i: any) => i.sid === sid)).length, 1, 'restored, once');
  const z = await auditSupply(srv.app.db, REALM); assert.equal(z.drift, 0, JSON.stringify(z)); assert.equal(z.holdersOffCount, 0, JSON.stringify(z.holdersOff));
});

test('take in transit: while one taker\'s part of a stack is not written, nobody else can take the rest of it', async () => {
  const A = await player(srv, 'Drs'), B = await player(srv, 'Tas'), C = await player(srv, 'Ots');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id), wc = await join(srv, C.c, C.ch.id);
  const ag = (await wa.wait(m => m.type === 'inv')).p.pack.find((i: any) => i.itemDef === 'gold');
  const d = wa.send('item', { op: 'drop', item: ag.id, qty: 10 }); await answer(wa, d, 'saved');
  const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 10))!;
  const sid = pile.cont.items.find((i: any) => i.qty === 10).sid;
  await failWrites(srv.db, B.ch.id);
  const t = wb.send('item', { op: 'take', from: pile.nid, item: sid, qty: 3 }); assert.equal((await answer(wb, t)).p.k, 'unsaved');
  const c = wc.send('item', { op: 'take', from: pile.nid, item: sid }); const r = await answer(wc, c);
  assert.equal(r.p.k, 'refused'); assert.match(r.p.reason, /only just put down/);
  await healWrites(srv.db); await answer(wb, t, 'saved');
  const c2 = wc.send('item', { op: 'take', from: pile.nid, item: sid }); assert.equal((await answer(wc, c2)).p.k, 'saved', 'once written, the rest is free to take');
  assert.equal(await onGround(srv.db, sid), 0);
  const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  wa.close(); wb.close(); wc.close(); await sleep(200);
});

test('take in transit, recovered: once the taker\'s write commits, the item is with the taker only', async () => {
  const A = await player(srv, 'Drr'), B = await player(srv, 'Tar'), C = await player(srv, 'Otr');
  const wa = await join(srv, A.c, A.ch.id), wb = await join(srv, B.c, B.ch.id), wc = await join(srv, C.c, C.ch.id);
  const ag = (await wa.wait(m => m.type === 'inv')).p.pack.find((i: any) => i.itemDef === 'gold');
  const d = wa.send('item', { op: 'drop', item: ag.id, qty: 20 }); await answer(wa, d, 'saved');
  const pile = [...srv.app.world.remains.values()].find(r => r.pile && r.cont.items.some((i: any) => i.id === 'gold' && i.qty === 20))!;
  const sid = pile.cont.items.find((i: any) => i.qty === 20).sid; const b0 = await units(srv.db, B.ch.id, 'gold');
  await failWrites(srv.db, B.ch.id);
  const t = wb.send('item', { op: 'take', from: pile.nid, item: sid }); assert.equal((await answer(wb, t)).p.k, 'unsaved');
  const cg = (await wc.wait(m => m.type === 'inv')).p.pack.find((i: any) => i.itemDef === 'gold'); const x = wc.send('item', { op: 'drop', item: cg.id, qty: 3 }); await answer(wc, x, 'saved');
  assert.equal(await onGround(srv.db, sid), 20);
  await healWrites(srv.db); await answer(wb, t, 'saved');
  assert.equal(await units(srv.db, B.ch.id, 'gold'), b0 + 20); assert.equal(await onGround(srv.db, sid), 0, 'the taker\'s write took it off the saved ground');
  assert.equal(srv.app.world.takenSettling().length, 0, 'nothing in transit any more');
  await srv.app.living!.save(); await settle(srv);
  assert.equal(await onGround(srv.db, sid), 0, 'and the next world save does not put it back');
  const a = await auditSupply(srv.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a.holdersOff));
  wa.close(); wb.close(); wc.close(); await sleep(200);
});

test('a connection dropped in the middle of a transaction fails that transaction, never the process', async () => {
  const pool = createPool({ databaseUrl: srv.dbUrl, databaseSsl: false } as any); const admin = new pg.Client({ connectionString: srv.dbUrl }); await admin.connect();
  let uncaught: Error | null = null; const trap = (e: Error) => { uncaught = e; }; process.prependListener('uncaughtException', trap);
  try {
    const p = tx(pool, async c => {
      const pid = (await c.query('select pg_backend_pid() as pid')).rows[0].pid;
      await admin.query('select pg_terminate_backend($1)', [pid]);
      await sleep(300);   // between two queries, as a write does while it builds its rows: the connection goes now
      await c.query('select 1');
    });
    await assert.rejects(p, 'the transaction fails');
    await sleep(100);
    assert.equal(uncaught, null, 'no uncaught exception');
    assert.equal((await pool.query('select 1 as one')).rows[0].one, 1, 'the pool serves the next query');
  } finally { process.removeListener('uncaughtException', trap); await admin.end(); await pool.end(); }
});

test('the conservation harness: a seeded run with kill -9, database disconnects and write failures keeps every invariant', { timeout: 300_000 }, async () => {
  const lines: string[] = [];
  const r = await runConservation({ seed: Number(process.env.CONSERVATION_SEED || 20261204), bots: 12, seconds: 40, kills: 2, disconnects: 2, failWindows: 2, log: l => lines.push(l) });
  assert.ok(r.ok, `seed ${r.seed}: ${JSON.stringify(r.violations).slice(0, 3000)}\n${lines.join('\n')}`);
  assert.ok(r.commands.saved > 200, 'the bots did real work: ' + JSON.stringify(r.commands));
  assert.ok(r.commands.takes > 20, 'the bots took from the ground (they open piles to see them, MP-03-03): ' + JSON.stringify(r.commands));
  assert.ok(r.checks >= 6, 'checked at the start, after each kill and restart, and after the clean stop');
});

/* BW-08 (review M2): swearing a piece at the quartermaster trades war marks (the realm's banner row) for a change to an item (the
   character's rows). Both are written in the character's own item transaction; until it commits, no other save writes the debit.
   So a crash before the commit keeps neither (the marks and the plain piece), and after it both. */
for (const fail of [true, false]) {
  test(`banner gear: swearing a piece ${fail ? 'whose write failed, then a world save, then a crash, keeps neither the debit nor the oath' : 'commits the debit and the sworn piece together'}`, async () => {
    const A = await player(srv, fail ? 'Swf' : 'Swo'), wa = await join(srv, A.c, A.ch.id);
    const w: any = srv.app.world, a = w.actors.get(A.ch.id), BB = w.bannerOf(REALM);
    BB.swear({ id: a.characterId, acc: a.accountId, name: a.info.name }, 'oath', null);
    BB.members.get(a.characterId).marks = 1500;
    BB.stones = [{ side: 'oath', x: a.s.x, y: a.s.y, sect: a.s.sect ?? 0 }, ...BB.stones.filter((s: any) => s.side !== 'oath')];
    const plate = w.SF.EQ.make('plate_arms', { origin: 'npc' }); a.ch.pack.items.push(plate); w.inventoryChanged(a, true);
    await settle(srv); await srv.app.living!.save(); await settle(srv);
    const marksDb = async () => { const r = (await srv.db.query(`select data from game.world_state where realm_id = $1 and key = 'banner'`, [REALM])).rows[0]; return r.data.members.find((m: any) => m.id === A.ch.id).marks; };
    const swornDb = async () => { const r = (await srv.db.query(`select props from game.items where character_id = $1 and item_def = 'plate_arms'`, [A.ch.id])).rows[0]; return r ? r.props.sworn : 'no piece'; };
    assert.equal(await marksDb(), 1500); assert.equal(await swornDb(), undefined);
    if (fail) await failWrites(srv.db, A.ch.id);
    const g = wa.send('banner', { op: 'gear', item: plate.sid }); assert.equal((await answer(wa, g)).p.k, fail ? 'unsaved' : 'saved');
    assert.equal(BB.members.get(a.characterId).marks, 500, 'spent in memory');
    await srv.app.living!.save(); await settle(srv);
    if (fail) {
      assert.equal(await marksDb(), 1500, 'the world save does not write the debit ahead of the piece'); assert.equal(await swornDb(), undefined);
      crash(srv); wa.close(); await settle(srv); await healWrites(srv.db);
      srv = await boot(srv.dbUrl);
      assert.equal(await marksDb(), 1500, 'after the crash: the marks'); assert.equal(await swornDb(), undefined, 'and the plain piece');
      const b = (srv.app.world as any).bannerOf(REALM); assert.equal(b.members.get(A.ch.id).marks, 1500);
    } else {
      assert.equal(await marksDb(), 500, 'the debit'); assert.equal((await swornDb()).side, 'oath', 'with the sworn piece');
      assert.equal(w.bannerDue(A.ch.id), false);
      wa.close(); await sleep(200);
    }
  });
}

/* BW-08b: setting a side trap trades war marks (the banner row) and iron (the character's rows) for a trap (the banner row): the same
   one transaction as swearing gear. A crash before it commits keeps the marks, the iron and no trap; after it, the trap and the debit. */
for (const fail of [true, false]) {
  test(`banner trap: setting one ${fail ? 'whose write failed, then a world save, then a crash, keeps the marks and iron and no trap' : 'commits the debit, the iron and the trap together'}`, async () => {
    const A = await player(srv, fail ? 'Tpf' : 'Tpo'), wa = await join(srv, A.c, A.ch.id);
    const w: any = srv.app.world, a = w.actors.get(A.ch.id), BB = w.bannerOf(REALM);
    BB.swear({ id: a.characterId, acc: a.accountId, name: a.info.name }, 'oath', null);
    BB.members.get(a.characterId).marks = 1500; a.ch.skills.tinkering.v = 900;
    BB.stones = [{ side: 'oath', x: a.s.x + 4, y: a.s.y, sect: a.s.sect ?? 0 }, ...BB.stones.filter((s: any) => s.side !== 'oath')];
    a.ch.pack.items.push(w.SF.newItem('ironbar', 10), w.SF.newItem('cinder', 1)); w.inventoryChanged(a, true);
    await settle(srv); await srv.app.living!.save(); await settle(srv);
    const rowDb = async () => (await srv.db.query(`select data from game.world_state where realm_id = $1 and key = 'banner'`, [REALM])).rows[0].data;
    const marksDb = async () => (await rowDb()).members.find((m: any) => m.id === A.ch.id).marks, trapsDb = async () => ((await rowDb()).traps || []).length;
    const ironDb = async () => { const r = (await srv.db.query(`select coalesce(sum(qty), 0)::int as n from game.items where character_id = $1 and item_def = 'ironbar'`, [A.ch.id])).rows[0]; return r.n; };
    assert.equal(await marksDb(), 1500); assert.equal(await ironDb(), 10); assert.equal(await trapsDb(), 0);
    if (fail) await failWrites(srv.db, A.ch.id);
    const g = wa.send('banner', { op: 'trap', kind: 'explosion' }), ans = (await answer(wa, g)).p; assert.equal(ans.k, fail ? 'unsaved' : 'saved', JSON.stringify(ans));
    assert.equal(BB.members.get(a.characterId).marks, 0, 'spent in memory'); assert.equal(BB.traps.length, 1);
    await srv.app.living!.save(); await settle(srv);
    if (fail) {
      assert.equal(await marksDb(), 1500, 'the world save does not write the debit'); assert.equal(await trapsDb(), 0, 'nor the trap');
      crash(srv); wa.close(); await settle(srv); await healWrites(srv.db);
      srv = await boot(srv.dbUrl);
      assert.equal(await marksDb(), 1500, 'after the crash: the marks'); assert.equal(await ironDb(), 10, 'the iron'); assert.equal(await trapsDb(), 0, 'and no trap');
      assert.equal((srv.app.world as any).bannerOf(REALM).traps.length, 0);
    } else {
      assert.equal(await marksDb(), 0, 'the debit'); assert.equal(await ironDb(), 6, 'the iron'); assert.equal(await trapsDb(), 1, 'with the trap');
      assert.equal(w.bannerDue(A.ch.id), false);
      wa.close(); await sleep(200);
    }
  });
}
