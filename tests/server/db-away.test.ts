/* The database goes away and comes back (docs/launch/CRASH_REHEARSAL.md; the whole realm under load: npm run test:rehearsal).
     · a connection on which nothing arrives any more is given up after DB_LIMITS.answerMs and never used again;
     · one opened while the database took no writes is replaced, so writing works as soon as the database takes writes;
     · longTx has its own limit, and leaves the connection with the usual one;
     · a start waits for the database, but not for a wrong password or a database that is not there;
     · a character that cannot be read is answered 'try_later' and 1013 (the page tries again), and players hear once that
       nothing is being saved and once that it is again. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto = require('node:crypto');
import pg = require('pg');
import P = require('../../shared/protocol');
import { createPool, tx, writeTx, longTx, connectionSpent, DB_LIMITS, type Db } from '../../server/src/db/pool';
import { waitForDb, WAIT } from '../../server/src/db/wait';
import { VALUE } from '../../server/src/realtime/gateway';
import { DbProxy } from './rehearsal/proxy';
import { ADMIN_DB, startServer, creation, WsClient, Client, sleep, type TestServer } from './helpers';

const usual = { ...DB_LIMITS }, own = 'away_' + crypto.randomBytes(4).toString('hex'), admin = new URL(ADMIN_DB);
let proxy: DbProxy, url = '', srv: TestServer; const pools: Db[] = [];
const pool = () => { const p = createPool({ databaseUrl: url, databaseSsl: false } as any); pools.push(p); return p; };
before(async () => {
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`create database ${own}`); await a.end();
  proxy = new DbProxy({ host: admin.hostname, port: +(admin.port || 5432) }); await proxy.listen();
  const u = new URL(ADMIN_DB); u.hostname = '127.0.0.1'; u.port = String(proxy.port); u.pathname = '/' + own; url = u.href;
  const c = new pg.Client({ connectionString: url }); await c.connect(); await c.query('create table t (n int)'); await c.end();
  srv = await startServer();
});
after(async () => {
  Object.assign(DB_LIMITS, usual); proxy.set('pass'); for (const p of pools) await p.end().catch(() => {}); proxy.close(); await srv.close();
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`drop database if exists ${own} with (force)`); await a.end();
});

test('silence: writes caught in it fail within the limit, and the next ones use new connections', async () => {
  Object.assign(DB_LIMITS, { connectMs: 300, answerMs: 600 }); const db = pool(); Object.assign(DB_LIMITS, usual);
  await Promise.all(Array.from({ length: 10 }, () => db.query('select pg_sleep(0.05)'))); assert.equal(db.totalCount, 10);
  proxy.set('silent'); const t0 = Date.now();
  const r = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => (i % 2 ? tx : writeTx)(db, c => c.query('insert into t values (1)'))));
  assert.ok(r.every(x => x.status === 'rejected')); assert.ok(Date.now() - t0 < 3000, `given up after ${Date.now() - t0} ms`);
  proxy.set('pass'); await writeTx(db, c => c.query('insert into t values (2)'));
  assert.deepEqual((await db.query('select n from t')).rows, [{ n: 2 }]);
});

test('read-only: once the database takes writes again, so do we, on whatever connection', async () => {
  const q = async (s: string) => { const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(s); await a.end(); };
  await q(`alter database ${own} set default_transaction_read_only = on`); const db = pool();
  await assert.rejects(tx(db, c => c.query('insert into t values (3)')), (e: any) => e.code === '25006' && connectionSpent(e));
  await db.query('select 1'); await q(`alter database ${own} set default_transaction_read_only = off`);
  await assert.rejects(writeTx(db, c => c.query('insert into t values (3)')), { code: '25006' });   // the old session still refuses, once
  await writeTx(db, c => c.query('insert into t values (3)'));
});

test('an ordinary error keeps the connection, a longer transaction its own limit', async () => {
  Object.assign(DB_LIMITS, { statementMs: 200, answerMs: 300 }); const db = pool();
  const pid = async () => (await db.query('select pg_backend_pid() as p')).rows[0].p, was = await pid();
  await assert.rejects(tx(db, c => c.query('select 1/0'))); assert.equal(await pid(), was);
  await longTx(db, 2000, c => c.query('select pg_sleep(0.5)')); assert.equal(await pid(), was);
  await assert.rejects(tx(db, c => c.query('select pg_sleep(0.5)')), { code: '57014' }); assert.equal(await pid(), was);
  Object.assign(DB_LIMITS, usual);
});

test('a start waits for the database, and only for what waiting can mend', async () => {
  const said: string[] = [];
  const cfg = { databaseUrl: url, databaseSsl: false } as any; WAIT.firstMs = 100;
  assert.equal(await waitForDb(cfg, s => said.push(s)), 0); assert.equal(said.length, 0);
  proxy.set('refuse'); setTimeout(() => proxy.set('pass'), 900);
  const ms = await waitForDb(cfg, s => said.push(s)); assert.ok(ms >= 800 && ms < 5000, String(ms)); assert.equal(said.length, 2); assert.ok(!said.join().includes(admin.password || 'postgres://'));
  const u = new URL(url); u.pathname = '/no_such_database'; await assert.rejects(waitForDb({ databaseUrl: u.href, databaseSsl: false } as any, () => {}), { code: '3D000' });
});

test('players: a character that cannot be read is tried again; a realm that cannot save says so, once', async () => {
  const s = await srv.app.sessions.create({ user: { id: 'away-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(srv.base); c.cookies.set('sf_session', s.token); c.csrf = s.csrf;
  const made = await c.post('/api/realms/anniabreen/characters', creation('Away' + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]))); assert.equal(made.status, 201, made.text);
  const id = made.json.character.id, gw = srv.app.gateway as any, chars = srv.app.chars as any, real = chars.snapshot;
  chars.snapshot = async () => { throw new Error('Connection terminated'); };
  const join = async () => { const { w } = await WsClient.open(srv, c); w!.send('hello', { characterId: id }); return w!; };
  const a = await join(), e = await a.wait(m => m.type === 'error'); assert.equal(e.p.code, 'try_later'); assert.ok(e.id); await a.waitClose(); assert.equal(a.closed!.code, P.CLOSE.TRY_LATER);
  chars.snapshot = real;
  const b = await join(); await b.wait(m => m.type === 'welcome'); const told = () => b.msgs.filter(m => m.type === 'notice');
  gw.failingSince.set('pos x', Date.now() - VALUE.tellMs - 1000); gw.tellBehind(); gw.tellBehind();
  gw.failingSince.set('pos x', Date.now()); gw.tellBehind(); gw.failingSince.clear(); gw.tellBehind(); gw.tellBehind();
  await b.wait(() => told().length >= 2); await sleep(200);
  assert.deepEqual(told().map(m => m.p.from), ['realm', 'realm']); assert.match(told()[0].p.text, /cannot save/); assert.match(told()[1].p.text, /saving again/); b.close();
});
