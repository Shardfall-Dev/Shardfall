/* PL-04-08: the save queue is ordered per character, not one line for the realm. With one character's item write stuck in the
   database, another character's purchase still reaches the database; the stuck character's own later writes wait behind its
   first and land in order; a world save (a barrier) waits for the stuck write, and so does a write queued after it. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import path = require('node:path');
import pg = require('pg');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadEconomy } from '../../server/src/world/economy';
import { ADMIN_DB, startServer, signUp, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const ROOT = path.join(__dirname, '..', '..'); const T = loadTerrain(ROOT); const ECO = loadEconomy(ROOT, T.hash); const SF = adapter.load().SF;
const LOCK = 424242;
let srv: TestServer;
before(async () => {
  srv = await startServer({}, { keep: true });
  /* an item write of a character listed in sf_slow waits for advisory lock LOCK, which the test holds from another connection */
  await srv.db.query(`create table if not exists public.sf_slow (id uuid not null)`);
  await srv.db.query(`create or replace function public.sf_slow_items() returns trigger language plpgsql as $$ begin
      if exists (select 1 from public.sf_slow where id = new.character_id) then perform pg_advisory_xact_lock(${LOCK}); end if; return new; end $$`);
  await srv.db.query(`create trigger sf_slow_items before insert or update on game.items for each row execute function public.sf_slow_items()`);
});
after(async () => {
  if (!srv) return; await srv.close();
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${srv.dbUrl.replace(/^.*\//, '')} with (force)`); await a.end();
});

const RT = '/api/realms/anniabreen/characters';
const GUS = 'Gus, provisioner';
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
const spotBy = (name: string) => { const p = ECO.posts.find(o => o.name === name)!; return COL.nearestStand(T.world, p.x, p.y + 1.2, 6)!; };
async function makeChar(c: Client, tag: string) {
  const ch = (await c.post(RT, creation(uniq(tag)))).json.character; const s = spotBy(GUS);
  await srv.db.query('update game.characters set position = $2 where id = $1', [ch.id, JSON.stringify({ map: 'anniabreen', town: 'quay', x: s.x, y: s.y })]);
  return ch;
}
async function join(c: Client, id: string) { const { w } = await WsClient.open(srv, c); assert.ok(w); w!.send('hello', { characterId: id }); return w!; }
const welcomed = (w: WsClient) => w.wait(m => m.type === 'welcome', 8000);
const gusIn = (w: WsClient) => w.wait(m => m.type === 'actor.enter' && m.p.kind === 'npc' && m.p.name === GUS, 5000);
const units = async (id: string, def: string) => Number((await srv.db.query(`select coalesce(sum(qty), 0) as n from game.items where character_id = $1 and item_def = $2 and container = 'pack'`, [id, def])).rows[0].n);
const buy = (w: WsClient, at: number, qty: number) => w.send('counter', { op: 'buy', at, itemDef: 'bandage', qty });
const answer = (w: WsClient, id: string, k: string, ms = 4000) => w.wait(m => m.id === id && m.type === 'combat' && m.p.k === k, ms);
async function until(f: () => Promise<boolean>, ms = 4000) { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(50); } return false; }

test('PL-04-08: one character stuck in the database does not hold up another; its own writes wait and land in order; a barrier waits', async () => {
  const ua = await signUp(srv), ub = await signUp(srv);
  const A = await makeChar(ua.c, 'Ann'), B = await makeChar(ub.c, 'Bea');
  const wa = await join(ua.c, A.id), wb = await join(ub.c, B.id); await welcomed(wa); await welcomed(wb);
  const ga = await gusIn(wa), gb = await gusIn(wb);
  const a0 = await units(A.id, 'bandage'), b0 = await units(B.id, 'bandage'), aGold = await units(A.id, 'gold');
  const gw = srv.app.gateway as any;

  const holder = new pg.Client({ connectionString: srv.dbUrl }); await holder.connect(); await holder.query('select pg_advisory_lock($1)', [LOCK]);
  await srv.db.query('insert into public.sf_slow (id) values ($1)', [A.id]);
  try {
    const r1 = buy(wa, ga.p.nid, 2);                                    // A's write starts and waits on the lock
    await sleep(300);
    const r2 = buy(wa, ga.p.nid, 3);                                    // A's next change waits behind its first (the command waits while A is busy)
    const rb = buy(wb, gb.p.nid, 4);                                    // B is someone else: its write goes ahead
    await answer(wb, rb, 'saved');
    assert.equal(await units(B.id, 'bandage'), b0 + 4, 'B’s purchase is in the database while A’s write is still stuck');
    assert.equal(await units(A.id, 'bandage'), a0, 'A’s write has not committed');
    assert.ok(gw.saves.peakRunning >= 2, 'two writes ran side by side');

    /* a world save queued now waits for A's stuck write, and a write of B queued after it waits for the world save */
    let worldRan = false; const world = gw.enqueue(async () => { worldRan = true; });
    const rb2 = buy(wb, gb.p.nid, 1);
    await sleep(500);
    assert.equal(worldRan, false, 'the barrier waits for every write queued before it');
    assert.equal(await units(B.id, 'bandage'), b0 + 4, 'and the write queued after the barrier waits for it');

    await holder.query('select pg_advisory_unlock($1)', [LOCK]);
    await answer(wa, r1, 'saved', 8000); await answer(wa, r2, 'saved', 8000); await world; await answer(wb, rb2, 'saved', 8000);
    assert.equal(worldRan, true);
    assert.equal(await units(A.id, 'bandage'), a0 + 5, 'both of A’s purchases, in order: nothing rolled back');
    assert.equal(await units(A.id, 'gold'), aGold - SF.PRICES.bandage * 5, 'and exactly 5 were paid for');
    assert.equal(await units(B.id, 'bandage'), b0 + 5);
  } finally {
    await srv.db.query('delete from public.sf_slow');
    await holder.end().catch(() => undefined);
  }
  await gw.itemQueue;
  wa.close(); wb.close(); await sleep(300);
});

test('PL-04-08: repeated item writes of a busy character join the one still waiting instead of piling up', async () => {
  const u = await signUp(srv); const A = await makeChar(u.c, 'Cal');
  const wa = await join(u.c, A.id); await welcomed(wa); await gusIn(wa);
  const gw = srv.app.gateway as any, a = gw.world.actors.get(A.id);
  const holder = new pg.Client({ connectionString: srv.dbUrl }); await holder.connect(); await holder.query('select pg_advisory_lock($1)', [LOCK]);
  await srv.db.query('insert into public.sf_slow (id) values ($1)', [A.id]);
  try {
    const first = gw.saveItems(a); await sleep(200);                    // running: stuck on the lock
    const joined0 = gw.counters.saveJoined;
    const second = gw.saveItems(a), third = gw.saveItems(a), fourth = gw.saveItems(a);
    assert.equal(third, second, 'a later ask joins the write still waiting'); assert.equal(fourth, second);
    assert.notEqual(second, first, 'never the one already running (it snapshotted before)');
    assert.equal(gw.counters.saveJoined - joined0, 2);
    assert.equal(await until(async () => (await srv.db.query('select count(*)::int as n from pg_locks where locktype = $1 and granted = false', ['advisory'])).rows[0].n >= 1), true);
    await holder.query('select pg_advisory_unlock($1)', [LOCK]);
    assert.equal(await first, true); assert.equal(await second, true);
  } finally {
    await srv.db.query('delete from public.sf_slow');
    await holder.end().catch(() => undefined);
  }
  wa.close(); await sleep(300);
});
