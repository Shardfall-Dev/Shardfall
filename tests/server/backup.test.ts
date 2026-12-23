/* MP-09-03 over the real server and database: backups and the restore drill (server/src/ops/backup.ts, docs/server/BACKUPS.md).
     · a backup taken while the server runs and the database is being written is one consistent snapshot: restored into an
       empty database it is identical to the manifest's fingerprint (every table, sequence and realm), the economy audit
       still balances, and player sessions are not in it;
     · the server boots on the restored database and the character comes back with its belongings and the ground;
     · a damaged dump, a non-empty target and a backup from a newer server are refused before anything is written. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import crypto = require('node:crypto');
import pg = require('pg');
import { startServer, creation, WsClient, Client, ADMIN_DB, sleep, type TestServer } from './helpers';
import { backup, verify, restore, status, fingerprint, digestSql, type Target } from '../../server/src/ops/backup';
import { auditSupply } from '../../server/src/world/ledger';

const RT = '/api/realms/anniabreen/characters', REALM = 'anniabreen';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-backup-'));
const made: string[] = [];
let srv: TestServer;
before(async () => { srv = await startServer(); });
after(async () => {
  await srv?.close();
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect();
  for (const n of made) await a.query(`drop database if exists ${n} with (force)`);
  await a.end(); fs.rmSync(tmp, { recursive: true, force: true });
});
const uniq = (p: string) => p + crypto.randomBytes(3).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]);
async function emptyDb(): Promise<Target> {
  const n = 'sf_restore_' + crypto.randomBytes(5).toString('hex'); made.push(n);
  const a = new pg.Client({ connectionString: ADMIN_DB }); await a.connect(); await a.query(`create database ${n}`); await a.end();
  return { url: ADMIN_DB.replace(/\/[^/]*$/, '/' + n), ssl: false };
}
const SUBJECT = 'int-' + crypto.randomUUID();   // the same sign-in on both servers: a restored account is found by its subject
async function player(s: TestServer, tag: string, id?: string) {
  const sess = await s.app.sessions.create({ user: { id: SUBJECT }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 3600 } as any);
  const c = new Client(s.base); c.cookies.set('sf_session', sess.token); c.csrf = sess.csrf;
  if (id) return { c, ch: { id } };
  const r = await c.post(RT, creation(uniq(tag))); assert.equal(r.status, 201, r.text); return { c, ch: r.json.character };
}
async function join(s: TestServer, c: Client, id: string) { const { w } = await WsClient.open(s, c); assert.ok(w, 'upgrade'); w!.send('hello', { characterId: id }); const m = await w!.wait(x => x.type === 'welcome', 8000); return { w: w!, welcome: m }; }
const settle = (s: TestServer) => (s.app.gateway as any).itemQueue as Promise<void>;
const itemsOf = (db: pg.Pool | pg.Client, id: string) => db.query(`select id, container, slot, item_def, qty, props from game.items where character_id = $1 order by id`, [id]).then(r => r.rows);

let dir = '', charId = '', itemsBefore: any[] = [];

test('a live backup is one snapshot; restored into an empty database it is identical, balanced and without sessions', async () => {
  const p = await player(srv, 'Keeper'); charId = p.ch.id;
  const { w, welcome } = await join(srv, p.c, p.ch.id);
  const purse = (welcome.p.character.items as any[]).find(i => i.itemDef === 'gold' && i.container === 'pack'); assert.ok(purse, 'a starter purse');
  w.send('item', { op: 'drop', item: purse.id, qty: 3 });   // gold on the ground: the world row and the journal both
  await sleep(300); await settle(srv); await srv.app.living!.save(); await settle(srv);
  w.close(); await sleep(200); await settle(srv);
  itemsBefore = await itemsOf(srv.db, charId);
  assert.ok((await srv.db.query('select count(*)::int as n from game.sessions')).rows[0].n > 0, 'the source has sessions');

  /* a writer keeps committing while the backup runs: whatever the snapshot saw, the dump holds exactly the same */
  let writing = true, wrote = 0;
  const writer = (async () => { while (writing) { await srv.db.query(`insert into game.audit_events (kind, detail) values ('test.write', $1)`, [{ n: ++wrote }]); await sleep(2); } })();
  const b = await backup({ url: srv.dbUrl, ssl: false }, tmp);
  await sleep(50); writing = false; await writer;
  dir = b.dir;
  const after = (await srv.db.query(`select count(*)::int as n from game.audit_events where kind = 'test.write'`)).rows[0].n;
  const inBackup = b.manifest.fingerprint.tables['game.audit_events'].rows;
  assert.ok(after > 0 && wrote === after, 'the writer committed');
  assert.ok(inBackup < (await srv.db.query('select count(*)::int as n from game.audit_events')).rows[0].n, 'writes after the snapshot are not in it');
  assert.equal(b.manifest.fingerprint.tables['game.sessions'].md5, null, 'sessions are never kept');
  const realm = b.manifest.fingerprint.realms[REALM];
  assert.ok(realm.characters >= 1 && realm.items > 0 && realm.journal > 0, JSON.stringify(realm));
  assert.equal(realm.drift, 0, 'the journal explains every coin at the snapshot'); assert.equal(realm.holdersOff, 0);
  assert.ok(realm.epoch && realm.epoch >= 1, 'the owner epoch is recorded');

  const dst = await emptyDb();
  const r = await restore(dir, dst);
  assert.deepEqual(r.diffs, [], 'identical to the manifest');
  assert.deepEqual(r.migrated, [], 'taken at this checkout: nothing newer to apply');
  const c = new pg.Client({ connectionString: dst.url }); await c.connect();
  try {
    assert.equal((await c.query('select count(*)::int as n from game.sessions')).rows[0].n, 0, 'no session comes back');
    assert.deepEqual(await itemsOf(c, charId), itemsBefore, 'the character\'s belongings, row for row');
    await assert.rejects(c.query(`delete from game.econ_journal`), /append-only|not allowed|journal/i, 'the journal is still append-only');
  } finally { await c.end(); }
  const st = await status(dst);
  assert.equal(st.openSessions, 0); assert.deepEqual(st.migrations.pending, []); assert.equal(st.realms[REALM].drift, 0);
});

test('the server boots on the restored database: the character comes back with its belongings, the ground and a balanced audit', async () => {
  const dst = await emptyDb();
  assert.deepEqual((await restore(dir, dst)).diffs, []);
  const name = dst.url.replace(/^.*\//, '');
  const s2 = await startServer({}, { dbUrl: dst.url, keep: true });
  try {
    const before = (await verify(dir)).fingerprint.realms[REALM].epoch!;
    const owner = (await s2.db.query(`select version from game.world_state where realm_id = $1 and key = '_owner'`, [REALM])).rows[0];
    assert.ok(owner.version > before, 'the restored server takes the next epoch');
    const p = await player(s2, 'Keeper', charId);
    const { w, welcome } = await join(s2, p.c, charId);
    const got = (welcome.p.character.items as any[]).map(i => i.id).sort();
    assert.deepEqual(got, itemsBefore.map(i => i.id).sort(), 'every item back on the character');
    w.close(); await sleep(200); await settle(s2);
    const a = await auditSupply(s2.app.db, REALM); assert.equal(a.drift, 0, JSON.stringify(a)); assert.equal(a.holdersOffCount, 0, JSON.stringify(a));
  } finally { await s2.close(); }
  assert.ok(made.includes(name));
});

test('refused before anything is written: a damaged dump, a non-empty target, a backup from a newer server', async () => {
  /* damaged: one byte changed */
  const bad = path.join(tmp, 'damaged'); fs.cpSync(dir, bad, { recursive: true });
  const f = path.join(bad, 'game.dump'); const buf = fs.readFileSync(f); buf[buf.length >> 1] ^= 0xff; fs.writeFileSync(f, buf);
  await assert.rejects(verify(bad), /SHA-256/);
  const dst = await emptyDb();
  await assert.rejects(restore(bad, dst), /SHA-256/);
  /* unfinished: no manifest */
  const half = path.join(tmp, 'half'); fs.cpSync(dir, half, { recursive: true }); fs.rmSync(path.join(half, 'manifest.json'));
  await assert.rejects(verify(half), /no manifest\.json/);
  /* newer server: a migration this checkout does not have */
  const newer = path.join(tmp, 'newer'); fs.cpSync(dir, newer, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(newer, 'manifest.json'), 'utf8')); m.fingerprint.migrations.push('29991231000000');
  fs.writeFileSync(path.join(newer, 'manifest.json'), JSON.stringify(m));
  await assert.rejects(restore(newer, dst), /migrations this checkout does not have/);
  const c = new pg.Client({ connectionString: dst.url }); await c.connect();
  try { assert.equal((await c.query(`select count(*)::int as n from pg_namespace where nspname in ('game', 'game_meta')`)).rows[0].n, 0, 'nothing written'); }
  finally { await c.end(); }
  /* a live database is never a target */
  await assert.rejects(restore(dir, { url: srv.dbUrl, ssl: false }), /restore only into an empty database/);
});

test('a newer pg_restore than the server: settings the server does not know are left out (PostgreSQL 17\'s transaction_timeout on 16)', async () => {
  /* a pg_restore 17+ writes SET transaction_timeout = 0; at the top of its script; a 16 server refuses it. Stand in for one:
     the real pg_restore with that line added after the first, as the newer client writes it */
  const fake = path.join(tmp, 'pg_restore_newer.sh');
  fs.writeFileSync(fake, `#!/bin/sh\n${process.env.PG_RESTORE || 'pg_restore'} "$@" | sed '2i SET transaction_timeout = 0;'\n`, { mode: 0o755 });
  const has = fs.readFileSync(fake, 'utf8'); assert.match(has, /transaction_timeout/);
  const prev = process.env.PG_RESTORE; process.env.PG_RESTORE = fake;
  try {
    const dst = await emptyDb();
    const r = await restore(dir, dst);
    assert.deepEqual(r.diffs, [], 'restored identical through the newer client');
  } finally { if (prev === undefined) delete process.env.PG_RESTORE; else process.env.PG_RESTORE = prev; }
});

test('PL-07-01: a table\'s digest never holds the whole table as one value, names any change, and backups of format 1 still restore', async () => {
  const c = new pg.Client({ connectionString: srv.dbUrl }); await c.connect();
  try {
    /* the digest: the same rows in any order give the same one; a changed, a missing and a doubled row each give another */
    await c.query(`create temp table t1 as select i as id, 'row ' || i as v from generate_series(1, 9000) i`);
    await c.query(`create temp table t2 as select * from t1 order by md5(id::text)`);
    const of = async (t: string) => (await c.query(digestSql(t, 'shardfall-backup/2'))).rows[0], a = await of('t1');
    assert.equal(Number(a.n), 9000); assert.deepEqual(await of('t2'), a, 'the order rows are stored in does not matter');
    await c.query(`update t2 set v = 'row x' where id = 77`); const changed = await of('t2'); assert.equal(changed.n, a.n); assert.notEqual(changed.h, a.h);
    await c.query(`delete from t2 where id = 77`); assert.notEqual((await of('t2')).h, a.h);
    await c.query(`insert into t2 values (77, 'row 77'), (78, 'row 78')`); assert.notEqual((await of('t2')).h, a.h, 'a doubled row');
    await c.query('truncate t2'); assert.equal(Number((await of('t2')).n), 0, 'an empty table has a digest too');
  } finally { await c.end(); }
  /* a backup written before this: its manifest holds the old digests (taken here from the restored data), and it restores the same */
  const first = await emptyDb(); assert.deepEqual((await restore(dir, first)).diffs, []);
  const old = path.join(tmp, 'format1'); fs.cpSync(dir, old, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(old, 'manifest.json'), 'utf8')), r = new pg.Client({ connectionString: first.url }); await r.connect();
  try { await r.query(`set timezone = 'UTC'`); const was = await fingerprint(r, 'shardfall-backup/1'); for (const k of Object.keys(m.fingerprint.tables)) if (m.fingerprint.tables[k].md5 !== null) { if (was.tables[k].rows) assert.notEqual(m.fingerprint.tables[k].md5, was.tables[k].md5); m.fingerprint.tables[k] = was.tables[k]; } } finally { await r.end(); }
  m.format = 'shardfall-backup/1'; fs.writeFileSync(path.join(old, 'manifest.json'), JSON.stringify(m));
  assert.deepEqual((await restore(old, await emptyDb())).diffs, [], 'compared the way it was written');
  m.format = 'shardfall-backup/9'; fs.writeFileSync(path.join(old, 'manifest.json'), JSON.stringify(m));
  await assert.rejects(verify(old), /format shardfall-backup\/9/);
});
