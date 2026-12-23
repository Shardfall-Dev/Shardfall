/* A start while the database is away waits for it. The process used to exit at once; the host starts it again (Fly: ten tries, one
   every second or two), so a crash during an outage of more than half a minute used up every try and left the realm off after the
   database was back (docs/launch/CRASH_REHEARSAL.md). An answer that waiting cannot change (a wrong password, no such database)
   is still an error. */
import pg = require('pg');
import type { Config } from '../config';
import { DB_LIMITS } from './pool';

const HOPELESS = /^(28|3D000|42501)/;   // SQLSTATE: refused sign-in, no such database, no permission
export const WAIT = { firstMs: 1000, maxMs: 5000, logMs: 30_000 };

/* null when the database answers, else why not */
export async function dbProblem(cfg: Pick<Config, 'databaseUrl' | 'databaseSsl'>): Promise<(Error & { code?: string }) | null> {
  const c = new pg.Client({ connectionString: cfg.databaseUrl, ssl: cfg.databaseSsl || undefined, connectionTimeoutMillis: DB_LIMITS.connectMs, query_timeout: DB_LIMITS.connectMs, application_name: 'shardfall-server start' } as pg.ClientConfig);
  c.on('error', () => { /* the query below reports it */ });
  try { await c.connect(); await c.query('select 1'); return null; }
  catch (e) { return e as Error; }
  finally { void c.end().catch(() => {}); }
}

/* waits until the database answers; how long it took (0: it was there). Throws what waiting cannot mend. */
export async function waitForDb(cfg: Pick<Config, 'databaseUrl' | 'databaseSsl'>, log: (msg: string) => void, sleep = (ms: number) => new Promise<void>(res => setTimeout(res, ms))): Promise<number> {
  const t0 = Date.now(); let pause = WAIT.firstMs, said = -Infinity;
  for (;;) {
    const e = await dbProblem(cfg);
    if (!e) { const ms = Date.now() - t0; if (said > -Infinity) log(`the database answers again after ${Math.round(ms / 1000)} s; starting`); return said > -Infinity ? ms : 0; }
    if (HOPELESS.test(e.code || '')) throw e;
    if (Date.now() - said >= WAIT.logMs) { said = Date.now(); log(`the database does not answer (${e.code || e.message}); the server starts as soon as it does`); }
    await sleep(pause); pause = Math.min(WAIT.maxMs, pause * 2);
  }
}
