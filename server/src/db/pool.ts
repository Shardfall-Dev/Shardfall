/* PostgreSQL access: one pool, parameterized queries only, and a transaction helper. */
import pg = require('pg');
import type { Config } from '../config';

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

/* How long an answer may take. statementMs is PostgreSQL's own limit; answerMs is ours, for a connection on which nothing arrives
   any more (packets lost, a database host that vanished or failed over): the server-side limit cannot help there, and the crash
   rehearsal (docs/launch/CRASH_REHEARSAL.md) showed every save waiting for ever after ten such seconds. answerMs is the longer
   one, so an answer that is only slow still comes from PostgreSQL. */
export const DB_LIMITS = { connectMs: 5_000, statementMs: 10_000, answerMs: 15_000 };
export function createPool(cfg: Pick<Config, 'databaseUrl' | 'databaseSsl'>): Db {
  const pool = new pg.Pool({ connectionString: cfg.databaseUrl, ssl: cfg.databaseSsl || undefined, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: DB_LIMITS.connectMs, statement_timeout: DB_LIMITS.statementMs, query_timeout: DB_LIMITS.answerMs, keepAlive: true, keepAliveInitialDelayMillis: 10_000, idle_in_transaction_session_timeout: 15_000, application_name: 'shardfall-server' } as pg.PoolConfig);
  pool.on('error', err => { console.error('postgres pool error', err.message); });
  /* MP-02-06 (found by the conservation harness): the pool listens for errors only on idle clients. A client checked out (in a
     transaction, between two queries) whose connection drops emits 'error' with no listener: an uncaught exception that took
     the whole process down on a database disconnect. Every client gets a listener; the next query on it fails, the transaction
     rolls back and the caller's write is retried like any failed write. */
  pool.on('connect', client => { client.on('error', err => { console.error('postgres connection lost', err.message); }); });
  return pool;
}

/* is this connection of no further use after that error? One that dropped or went quiet (no SQLSTATE at all: pg's own errors), one
   PostgreSQL is closing (class 08, 57P), and one opened while the database took no writes (25006: a session keeps the read-only
   default it started with, so its writes would go on failing after the database takes them again). Such a connection is thrown
   away, without waiting for a ROLLBACK on it: PostgreSQL rolls back what a closed connection had open. */
export const connectionSpent = (e: any): boolean => { const code = String(e?.code || ''); return e?.message === 'Query read timeout' || /^(08|57P|25006)/.test(code) || /^(ECONN|EPIPE|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)/.test(code) || /^(Connection terminated|Client (has encountered|was closed))/.test(e?.message || ''); };
async function giveBack(c: Tx, e: unknown) {
  if (connectionSpent(e)) return c.release(e as Error);
  let broken: Error | undefined; try { await c.query('ROLLBACK'); } catch (e2) { broken = e2 as Error; }
  c.release(broken);
}

/* tx(db, fn): BEGIN … COMMIT, ROLLBACK on any error. serializable retries are the caller's choice (none needed so far: the
   quota and name rules are enforced with a row lock and a unique index). */
export async function tx<T>(db: Db, fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect(); let r!: T;
  try { await c.query('BEGIN'); r = await fn(c); await c.query('COMMIT'); }
  catch (e) { await giveBack(c, e); throw e; }
  c.release(); return r;
}
/* tx for the few reads that go through a whole journal: both limits are ms for this transaction alone */
export async function longTx<T>(db: Db, ms: number, fn: (c: Tx) => Promise<T>): Promise<T> {
  return tx(db, async c => {
    const p = (c as unknown as { connectionParameters: { query_timeout: number } }).connectionParameters, was = p.query_timeout;   // read by pg at each query
    p.query_timeout = ms + DB_LIMITS.answerMs - DB_LIMITS.statementMs;
    try { await c.query(`set local statement_timeout = ${Math.round(ms)}`); return await fn(c); } finally { p.query_timeout = was; }
  });
}

/* MP-02-06 follow-up (lost COMMIT): a write whose COMMIT reached the database but whose answer was lost (the connection
   dropped during COMMIT) used to be treated as failed. For the world's item and ground writes that is not harmless: the
   gateway keeps the write's drops and takes "in transit" until the retry commits, so other writers keep putting a taken item
   back on the ground (while the taker's rows already hold it) or leaving a dropped one off it (while the dropper's rows no
   longer hold it), and a crash before the retry turns that into a duplicate or a loss.
   writeTx(db, fn) is tx(db, fn) that knows: the transaction's id is taken with BEGIN (pg_current_xact_id(), one round trip),
   and when COMMIT fails the transaction's fate is read
   on another connection with pg_xact_status, the function PostgreSQL provides for exactly this. 'committed': the write is
   returned as done. 'aborted': the original error. Unknown (the database cannot be reached for a while, or 'in progress'
   after the tries): the original error, marked ambiguous, and the caller retries as before (every write it retries is a
   whole snapshot, so a second commit of the same state changes nothing; its journal rows are idempotent by tx_id). */
export const COMMIT_CHECK = { tries: 4, waitMs: 250 };
export const commitStats = { lost: 0, recovered: 0, aborted: 0, unknown: 0 };
export class AmbiguousCommit extends Error {
  constructor(readonly cause: Error, readonly xid: string) { super(`the commit's outcome is unknown (transaction ${xid}): ${cause.message}`); }
}
export async function writeTx<T>(db: Db, fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect();
  let xid = '', r!: T;
  try {
    const begun = await c.query('BEGIN; SELECT pg_current_xact_id()::text AS xid') as unknown as pg.QueryResult[];
    xid = String(begun[1].rows[0].xid);
    r = await fn(c);
  } catch (e) {
    await giveBack(c, e); throw e;
  }
  try { await c.query('COMMIT'); c.release(); return r; }
  catch (e) {
    /* any failed COMMIT is asked about, not only a dropped connection: a backend terminated during COMMIT answers with an
       SQL code (57P01) and may still have committed; a plain refusal (a deferred constraint) reads back 'aborted' */
    const err = e as Error & { code?: string };
    c.release(err); commitStats.lost++;
    const fate = await xactStatus(db, xid);
    if (fate === 'committed') { commitStats.recovered++; console.error(`postgres commit answer lost; transaction ${xid} committed`); return r; }
    if (fate === 'aborted') { commitStats.aborted++; throw err; }
    commitStats.unknown++; throw new AmbiguousCommit(err, xid);
  }
}
/* the fate of a transaction by its id, asked on a fresh connection a few times; null when it cannot be told */
export async function xactStatus(db: Db, xid: string): Promise<'committed' | 'aborted' | null> {
  for (let i = 0; i < COMMIT_CHECK.tries; i++) {
    if (i) await new Promise(res => setTimeout(res, COMMIT_CHECK.waitMs * i));
    try {
      const s = (await db.query('select pg_xact_status($1::xid8) as s', [xid])).rows[0]?.s as string | null;
      if (s === 'committed' || s === 'aborted') return s;
      if (s === null) return null;   // too old, or never assigned: nothing to wait for
      /* 'in progress': the backend has not finished the commit yet; ask again */
    } catch { /* the database is not reachable yet; ask again */ }
  }
  return null;
}

export const isUniqueViolation = (e: any, constraint?: string) => !!e && e.code === '23505' && (!constraint || e.constraint === constraint);
