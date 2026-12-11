/* MP-09-03: the backup tool's pure parts (server/src/ops/backup.ts): the comparison a restore is judged by, and the client
   tools' connection environment (no password on a command line, the server's SSL modes). The real backup and restore run in
   tests/server/backup.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, libpqEnv, sslFrom, stripNewerSettings, PREAMBLE_LINES, BACKUP, type Fingerprint } from '../../../server/src/ops/backup';

const base = (sessions = 7): Fingerprint => ({
  tables: { 'game.items': { rows: 3, md5: 'a' }, 'game.sessions': { rows: sessions, md5: null }, 'game_meta.schema_migrations': { rows: 12, md5: 'm' } },
  sequences: { 'game.actor_id_seq': '1000005', 'game.audit_events_id_seq': null },
  migrations: ['20261128000001', '20261206230000'],
  realms: { anniabreen: { characters: 2, deleted: 0, items: 3, journal: 4, supply: 100, exists: 100, drift: 0, holdersOff: 0, epoch: 3, savedAt: '2026-12-11T08:00:00.000Z' } },
});

test('the same data compares equal; sessions are expected empty after a restore', () => {
  const got = base(); got.tables['game.sessions'] = { rows: 0, md5: null };
  assert.deepEqual(compare(base(), got), []);
});

test('every kind of difference is named', () => {
  const g = base();
  g.tables['game.items'] = { rows: 3, md5: 'b' };
  assert.match(compare(base(), g).join(), /game\.items: same 3 rows but different contents/);
  g.tables['game.items'] = { rows: 2, md5: 'a' };
  assert.match(compare(base(), g).join(), /game\.items: 2 rows, the backup had 3/);
  const s = base(); s.tables['game.sessions'] = { rows: 1, md5: null };
  assert.match(compare(base(), s).join(), /game\.sessions: 1 rows where a backup keeps none/);
  const m = base(); delete (m.tables as any)['game.items']; m.tables['game.extra'] = { rows: 0, md5: 'x' };
  assert.match(compare(base(), m).join(), /game\.items: missing/); assert.match(compare(base(), m).join(), /game\.extra: a table the backup does not have/);
  const r = base(); r.realms.anniabreen.drift = 5;
  assert.match(compare(base(), r).join(), /realm anniabreen/);
  const v = base(); v.migrations.pop();
  assert.match(compare(base(), v).join(), /migrations: 1 applied, the backup had 2/);
});

test('a sequence may come back ahead of the manifest (pg_dump reads it after the snapshot) but never behind', () => {
  const ahead = base(0); ahead.sequences['game.actor_id_seq'] = '1000009'; ahead.sequences['game.audit_events_id_seq'] = '4';
  assert.deepEqual(compare(base(), ahead), []);
  const behind = base(0); behind.sequences['game.actor_id_seq'] = '1000004';
  assert.match(compare(base(), behind).join(), /actor_id_seq: 1000004, behind the backup's 1000005/);
  const gone = base(0); delete gone.sequences['game.actor_id_seq'];
  assert.match(compare(base(), gone).join(), /actor_id_seq: missing/);
});

test('the client tools get the password through the environment and the server\'s SSL modes', () => {
  const url = 'postgres://shard%40fall:p%2Fss@db.example.org:6543/game_db';
  const e = libpqEnv({ url, ssl: sslFrom(undefined, url) });
  assert.equal(e.PGHOST, 'db.example.org'); assert.equal(e.PGPORT, '6543'); assert.equal(e.PGUSER, 'shard@fall'); assert.equal(e.PGPASSWORD, 'p/ss'); assert.equal(e.PGDATABASE, 'game_db');
  assert.equal(e.PGSSLMODE, 'verify-full', 'a remote host verifies by default'); assert.equal(e.PGTZ, 'UTC');
  assert.equal(libpqEnv({ url, ssl: sslFrom('no-verify', url) }).PGSSLMODE, 'require');
  const local = 'postgres://postgres:postgres@localhost:54329/postgres';
  assert.equal(libpqEnv({ url: local, ssl: sslFrom(undefined, local) }).PGSSLMODE, 'disable', 'localhost is off by default, as the server');
  assert.throws(() => sslFrom('maybe', url), /off, verify or no-verify/);
});

test('a backup never keeps sessions or sign-in flows', () => {
  assert.deepEqual(BACKUP.noData.slice().sort(), ['game.auth_flows', 'game.sessions']);
  assert.deepEqual(BACKUP.schemas, ['game', 'game_meta']);
});

test('a newer client\'s settings are dropped from the preamble only, never from the data', () => {
  const head = ['--', 'SET transaction_timeout = 0;', 'SET statement_timeout = 0;'];
  assert.deepEqual(stripNewerSettings(head), ['--', 'SET statement_timeout = 0;']);
  const late = Array.from({ length: PREAMBLE_LINES }, () => 'x').concat(['SET transaction_timeout = 0;']);
  assert.equal(stripNewerSettings(late).length, late.length, 'past the preamble nothing is touched');
});
