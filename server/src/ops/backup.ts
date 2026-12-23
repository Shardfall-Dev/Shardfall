/* MP-09-03 — backups, the restore drill and the operator's status (docs/server/BACKUPS.md, runbooks in docs/server/RUNBOOKS.md).
   Host-agnostic: plain pg_dump / pg_restore (PostgreSQL client tools, major version at least the server's) and this file; no
   host, bucket or paid feature is assumed. Supabase's own daily backups (Pro) are a second copy, not a replacement.

     backup   one consistent copy of the game's data: the schemas game and game_meta, dumped by pg_dump from ONE exported
              snapshot, with a manifest written last (its absence marks an unfinished backup): the file's SHA-256 and size, the
              migrations it was taken at, and a fingerprint of the data taken in the very same snapshot (every table's row
              count and a digest of its rows, every sequence's position, each realm's economy: the journal's supply against
              the gold that exists). Player sessions and sign-in flows are never in a backup (their data is left out): a
              backup is less sensitive, and a restored world signs everyone in again rather than reviving revoked sessions.
     verify   the file is the one the manifest names (SHA-256 and size) and pg_restore can read its table of contents.
     restore  into an EMPTY database only (never over a live one): verify, refuse a backup taken at a migration this checkout
              does not have, pg_restore's script run by psql in one transaction (all or nothing; settings a newer client
              writes that an older server lacks are left out of the preamble), then fingerprint the restored data in one
              snapshot and compare with the manifest, every table, sequence and realm; only then run the repository's newer
              migrations, if any (a release that adds one restores an older backup and migrates it, as a deploy would).
     drill    backup + restore into an empty scratch database + the comparison: the restore drill, timed.
     status   read-only: per realm the owner epoch and the age of its last world save, the economy audit, items quarantined
              in the last day, migrations applied against the checkout's, open sessions.

   Connection strings come from the environment, never from the command line (shell history, process lists): DATABASE_URL
   (+ DATABASE_SSL off | verify | no-verify, as the server reads it) is the source, RESTORE_DATABASE_URL (+ RESTORE_DATABASE_SSL)
   the restore target. The client tools get the password through PGPASSWORD. On Supabase use the direct connection (port 5432)
   or the session pooler, not the transaction pooler: an exported snapshot needs one session for the whole dump.

   Usage: npm run db:backup -- [--out DIR]          (default ./backups; writes DIR/shardfall-<UTC time>/)
          npm run db:verify -- BACKUP_DIR
          npm run db:restore -- BACKUP_DIR
          npm run db:drill -- [--out DIR]
          npm run db:status
   PG_DUMP / PG_RESTORE / PSQL name other client binaries (for example /usr/lib/postgresql/17/bin/pg_dump). */
import fs = require('node:fs');
import path = require('node:path');
import crypto = require('node:crypto');
import cp = require('node:child_process');
import pg = require('pg');
import { migrate, migrationFiles } from '../db/migrate';
import { heldGold, journalGold } from '../world/ledger';

export const BACKUP = {
  format: 'shardfall-backup/2',
  reads: ['shardfall-backup/1', 'shardfall-backup/2'],   // /1: one digest over all of a table's rows at once (see fingerprint)
  schemas: ['game', 'game_meta'],
  noData: ['game.sessions', 'game.auth_flows'],   // never in a backup (see the header)
  dumpFile: 'game.dump', manifestFile: 'manifest.json',
};

export type Ssl = false | { rejectUnauthorized: boolean };
export interface Target { url: string; ssl: Ssl }
export interface RealmPrint { characters: number; deleted: number; items: number; journal: number; supply: number; exists: number; drift: number; holdersOff: number; epoch: number | null; savedAt: string | null }
export interface Fingerprint {
  tables: Record<string, { rows: number; md5: string | null }>;   // md5 null: data not kept (BACKUP.noData)
  sequences: Record<string, string | null>;
  migrations: string[];
  realms: Record<string, RealmPrint>;
}
export interface Manifest {
  format: string; createdAt: string; tookMs: number;
  server: { version: string }; pgDump: string;
  file: string; bytes: number; sha256: string;
  schemas: string[]; noData: string[];
  fingerprint: Fingerprint;
}

export function sslFrom(mode: string | undefined, url: string): Ssl {
  let local = false; try { local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname); } catch { /* checked by pg */ }
  const m = (mode || (local ? 'off' : 'verify')).toLowerCase();
  if (!['off', 'verify', 'no-verify'].includes(m)) throw new Error('SSL mode must be off, verify or no-verify');
  return m === 'off' ? false : { rejectUnauthorized: m !== 'no-verify' };
}

async function connect(t: Target): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: t.url, ssl: t.ssl || undefined, application_name: 'shardfall-backup' });
  c.on('error', () => { /* the failing query reports it */ });
  await c.connect(); await c.query(`set timezone = 'UTC'`); await c.query('set statement_timeout = 0'); return c;   // reading every row takes minutes on a big realm; Supabase stops a statement after two by default
}

/* the client tools' environment: the connection without the password on any command line */
export function libpqEnv(t: Target): NodeJS.ProcessEnv {
  const u = new URL(t.url);
  const env: NodeJS.ProcessEnv = { ...process.env, PGHOST: decodeURIComponent(u.hostname.replace(/^\[|\]$/g, '')), PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'postgres',
    PGAPPNAME: 'shardfall-backup', PGTZ: 'UTC', PGCONNECT_TIMEOUT: '10' };
  if (!t.ssl) env.PGSSLMODE = 'disable';
  else if (!t.ssl.rejectUnauthorized) env.PGSSLMODE = 'require';
  else { env.PGSSLMODE = 'verify-full'; if (!env.PGSSLROOTCERT) env.PGSSLROOTCERT = 'system'; }
  for (const [k, v] of u.searchParams) if (k === 'options') env.PGOPTIONS = v;   // e.g. a pooler's tenant option
  return env;
}

const bin = (name: 'pg_dump' | 'pg_restore' | 'psql') => (name === 'pg_dump' ? process.env.PG_DUMP : name === 'pg_restore' ? process.env.PG_RESTORE : process.env.PSQL) || name;

/* Session settings a newer pg_restore writes at the top of its script that an older server does not know (PostgreSQL 17's
   transaction_timeout: a pg_restore 17+ restoring into a 16 server failed on it). Each is its default value there, so
   leaving it out changes nothing on any server. Only the script's preamble is looked at, never the data. */
export const NEWER_SETTINGS = /^SET (transaction_timeout) = 0;$/;
export const PREAMBLE_LINES = 60;
export function stripNewerSettings(head: string[]): string[] { return head.filter((l, i) => i >= PREAMBLE_LINES || !NEWER_SETTINGS.test(l)); }

/* pg_restore turns the archive into SQL, the preamble filtered, psql runs it in ONE transaction, stopping at the first error */
function restoreScript(file: string, dst: Target): Promise<void> {
  const env = libpqEnv(dst);
  return new Promise((resolve, reject) => {
    const src = cp.spawn(bin('pg_restore'), ['--no-owner', '--no-privileges', '--file=-', file], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    const sql = cp.spawn(bin('psql'), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', '-'], { env, stdio: ['pipe', 'ignore', 'pipe'] });
    let errA = '', errB = '', left = 2, failed: Error | null = null;
    const done = (e: Error | null) => { if (e && !failed) { failed = e; src.kill(); sql.kill(); } if (--left === 0) failed ? reject(failed) : resolve(); };
    src.stderr.on('data', d => { errA += d; }); sql.stderr.on('data', d => { errB += d; });
    src.on('error', e => done(new Error(`pg_restore could not start (${e.message}): install the PostgreSQL client tools or set PG_RESTORE`)));
    sql.on('error', e => done(new Error(`psql could not start (${e.message}): install the PostgreSQL client tools or set PSQL`)));
    sql.stdin.on('error', () => { /* psql stopped: its own exit reports why */ });
    let lineNo = 0, buf = '';
    src.stdout.on('data', (d: Buffer) => {
      if (lineNo >= PREAMBLE_LINES) { sql.stdin.write(d); return; }
      buf += d.toString('utf8'); const parts = buf.split('\n'); buf = parts.pop()!;
      const kept: string[] = [];
      for (const l of parts) { if (lineNo++ >= PREAMBLE_LINES || !NEWER_SETTINGS.test(l)) kept.push(l); }
      if (kept.length) sql.stdin.write(kept.join('\n') + '\n');
      if (lineNo >= PREAMBLE_LINES && buf) { sql.stdin.write(buf); buf = ''; }
    });
    src.stdout.on('end', () => { if (buf) sql.stdin.write(buf); sql.stdin.end(); });
    src.on('close', code => done(code === 0 ? null : new Error(`pg_restore failed (exit ${code}): ${errA.trim().split('\n').slice(-5).join(' | ')}`)));
    sql.on('close', code => done(code === 0 ? null : new Error(`the restore failed and was rolled back (psql exit ${code}): ${errB.trim().split('\n').slice(-5).join(' | ')}`)));
  });
}

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv): Promise<{ out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const p = cp.spawn(cmd, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; });
    p.on('error', e => reject(new Error(`${cmd} could not start (${e.message}): install the PostgreSQL client tools (or set PG_DUMP / PG_RESTORE / PSQL)`)));
    p.on('close', code => code === 0 ? resolve({ out, err }) : reject(new Error(`${path.basename(cmd)} failed (exit ${code}): ${err.trim().split('\n').slice(-5).join(' | ')}`)));
  });
}

async function toolMajor(name: 'pg_dump' | 'pg_restore') {
  const v = (await run(bin(name), ['--version'], process.env)).out.trim();
  const m = /(\d+)(?:\.\d+)?/.exec(v.replace(/^[^)]*\)\s*/, '')); return { text: v, major: m ? Number(m[1]) : 0 };
}

const qi = (s: string) => '"' + s.replace(/"/g, '""') + '"';

/* A table's digest. /2: the MD5 of each row's text, gathered into 4,096 groups by its first three digits; each group's MD5s in order
   are hashed, then the groups' hashes. /1 joined the text of every row into one value, and PostgreSQL holds at most 1 GB in one
   value: the economy journal passes that at about 2.4 million rows (four days of 1,000 players), and every backup after it failed
   (PL-07-01). /1 is kept to check the backups already taken. */
export const digestSql = (from: string, format: string) => format === 'shardfall-backup/1'
  ? `select count(*)::bigint as n, md5(coalesce(string_agg(x.r, E'\\n' order by x.r collate "C"), '')) as h from (select t::text as r from ${from} t) x`
  : `select coalesce(sum(g.n), 0)::bigint as n, md5(coalesce(string_agg(g.h, '' order by g.k collate "C"), '')) as h
      from (select left(x.m, 3) as k, count(*) as n, md5(string_agg(x.m, '' order by x.m collate "C")) as h
        from (select md5(t::text) as m from ${from} t) x group by 1) g`;

/* The data's fingerprint, read inside the caller's transaction (one snapshot). Every table of the backed-up schemas: rows and
   a digest of its rows' text in a fixed order (digestSql: collation "C", UTC), so any changed, missing or extra row shows;
   sequences; applied migrations; and each realm's economy (ledger.ts's own queries: the journal's supply against the gold
   held). format: the backup's own, so an older backup is compared the way it was written. */
export async function fingerprint(c: pg.ClientBase, format = BACKUP.format): Promise<Fingerprint> {
  const tables: Fingerprint['tables'] = {};
  const list = (await c.query(`select n.nspname as s, c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = any($1) and c.relkind in ('r', 'p') order by 1, 2`, [BACKUP.schemas])).rows;
  for (const { s, t } of list) {
    const name = `${s}.${t}`;
    if (BACKUP.noData.includes(name)) { tables[name] = { rows: Number((await c.query(`select count(*)::bigint as n from ${qi(s)}.${qi(t)}`)).rows[0].n), md5: null }; continue; }
    const r = (await c.query(digestSql(`${qi(s)}.${qi(t)}`, format))).rows[0];
    tables[name] = { rows: Number(r.n), md5: r.h };
  }
  const sequences: Fingerprint['sequences'] = {};
  for (const r of (await c.query(`select schemaname as s, sequencename as q, last_value::text as v from pg_sequences where schemaname = any($1) order by 1, 2`, [BACKUP.schemas])).rows) sequences[`${r.s}.${r.q}`] = r.v;
  const hasMeta = (await c.query(`select to_regclass('game_meta.schema_migrations') as t`)).rows[0].t;
  const migrations = hasMeta ? (await c.query('select version from game_meta.schema_migrations order by version')).rows.map((r: any) => String(r.version)) : [];
  const realms: Fingerprint['realms'] = {};
  const hasGame = (await c.query(`select to_regclass('game.realms') as t`)).rows[0].t;
  if (hasGame) for (const { id } of (await c.query('select id from game.realms order by id')).rows) {
    const n = (await c.query(`select
        (select count(*) from game.characters where realm_id = $1 and deleted_at is null)::int as characters,
        (select count(*) from game.characters where realm_id = $1 and deleted_at is not null)::int as deleted,
        (select count(*) from game.items i join game.characters ch on ch.id = i.character_id where ch.realm_id = $1)::int as items,
        (select count(*) from game.econ_journal where realm_id = $1)::int as journal,
        (select version from game.world_state where realm_id = $1 and key = '_owner') as epoch,
        (select max(saved_at) from game.world_state where realm_id = $1 and key <> '_owner') as saved`, [id])).rows[0];
    const book = await journalGold(c, id), held = await heldGold(c, id);
    let supply = 0, exists = 0, off = 0;
    for (const v of Object.values(book)) supply += v;
    for (const v of Object.values(held)) exists += v;
    for (const k of new Set([...Object.keys(book), ...Object.keys(held)])) if ((book[k] || 0) !== (held[k] || 0)) off++;
    realms[id] = { characters: n.characters, deleted: n.deleted, items: n.items, journal: n.journal, supply, exists, drift: exists - supply, holdersOff: off,
      epoch: n.epoch == null ? null : Number(n.epoch), savedAt: n.saved ? new Date(n.saved).toISOString() : null };
  }
  return { tables, sequences, migrations, realms };
}

/* what differs between a manifest's fingerprint and a restored database's (empty: the same data) */
export function compare(want: Fingerprint, got: Fingerprint): string[] {
  const out: string[] = [];
  for (const k of new Set([...Object.keys(want.tables), ...Object.keys(got.tables)])) {
    const a = want.tables[k], b = got.tables[k];
    if (!a) { out.push(`${k}: a table the backup does not have`); continue; }
    if (!b) { out.push(`${k}: missing`); continue; }
    if (a.md5 === null) { if (b.rows !== 0) out.push(`${k}: ${b.rows} rows where a backup keeps none`); continue; }
    if (a.rows !== b.rows) out.push(`${k}: ${b.rows} rows, the backup had ${a.rows}`);
    else if (a.md5 !== b.md5) out.push(`${k}: same ${a.rows} rows but different contents`);
  }
  /* sequences are not part of a snapshot (pg_dump reads them as it goes, after the fingerprint): a restored sequence may be
     ahead of the manifest (a gap in ids, harmless) but never behind it (an id handed out twice) */
  for (const k of new Set([...Object.keys(want.sequences), ...Object.keys(got.sequences)])) {
    const a = want.sequences[k], b = got.sequences[k];
    if (!(k in got.sequences)) out.push(`sequence ${k}: missing`);
    else if (!(k in want.sequences)) out.push(`sequence ${k}: one the backup does not have`);
    else if (a !== null && (b === null || BigInt(b) < BigInt(a))) out.push(`sequence ${k}: ${b}, behind the backup's ${a}`);
  }
  if (want.migrations.join() !== got.migrations.join()) out.push(`migrations: ${got.migrations.length} applied, the backup had ${want.migrations.length}`);
  for (const k of new Set([...Object.keys(want.realms), ...Object.keys(got.realms)])) {
    const a = JSON.stringify(want.realms[k] || null), b = JSON.stringify(got.realms[k] || null);
    if (a !== b) out.push(`realm ${k}: ${b}, the backup had ${a}`);
  }
  return out;
}

const sha256File = (f: string) => new Promise<string>((res, rej) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', d => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

/* backup: one snapshot for the dump and the fingerprint; the manifest last, through a rename (all or nothing) */
export async function backup(src: Target, outRoot: string, log: (s: string) => void = () => {}): Promise<{ dir: string; manifest: Manifest }> {
  const t0 = Date.now(), dump = await toolMajor('pg_dump');
  const c = await connect(src);
  try {
    const server = (await c.query('show server_version')).rows[0].server_version as string;
    const major = Number((await c.query('show server_version_num')).rows[0].server_version_num) / 10000 | 0;
    if (dump.major && dump.major < major) throw new Error(`pg_dump ${dump.major} cannot dump a PostgreSQL ${major} server: install client tools ${major} or newer (or set PG_DUMP)`);
    if (!(await c.query(`select to_regclass('game.realms') as t`)).rows[0].t) throw new Error('the source database has no game schema: nothing to back up');
    const now = new Date(), dir = path.resolve(outRoot, 'shardfall-' + stamp(now));
    if (fs.existsSync(dir)) throw new Error('backup folder already exists: ' + dir);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, BACKUP.dumpFile);
    await c.query('begin isolation level repeatable read read only');
    const snap = (await c.query('select pg_export_snapshot() as s')).rows[0].s as string;
    const fp = await fingerprint(c);
    log(`snapshot ${snap}: ${Object.values(fp.tables).reduce((s, x) => s + x.rows, 0)} rows in ${Object.keys(fp.tables).length} tables; dumping`);
    const args = ['--format=custom', '--no-owner', '--no-privileges', `--snapshot=${snap}`, `--file=${file}`,
      ...BACKUP.schemas.map(s => `--schema=${s}`), ...BACKUP.noData.map(t => `--exclude-table-data=${t}`)];
    await run(bin('pg_dump'), args, libpqEnv(src));
    await c.query('commit');
    const st = fs.statSync(file);
    const manifest: Manifest = { format: BACKUP.format, createdAt: now.toISOString(), tookMs: Date.now() - t0, server: { version: server }, pgDump: dump.text,
      file: BACKUP.dumpFile, bytes: st.size, sha256: await sha256File(file), schemas: BACKUP.schemas, noData: BACKUP.noData, fingerprint: fp };
    const tmp = path.join(dir, BACKUP.manifestFile + '.part');
    fs.writeFileSync(tmp, JSON.stringify(manifest, null, 1) + '\n'); fs.renameSync(tmp, path.join(dir, BACKUP.manifestFile));
    log(`backup ${dir}: ${st.size} bytes, sha256 ${manifest.sha256.slice(0, 16)}…, ${Date.now() - t0} ms`);
    return { dir, manifest };
  } finally { await c.end().catch(() => {}); }
}

/* verify: the manifest, the file it names (size and SHA-256) and a readable table of contents */
export async function verify(dir: string): Promise<Manifest> {
  const mf = path.join(dir, BACKUP.manifestFile);
  if (!fs.existsSync(mf)) throw new Error(`${dir}: no ${BACKUP.manifestFile} (an unfinished or foreign backup)`);
  const m = JSON.parse(fs.readFileSync(mf, 'utf8')) as Manifest;
  if (!BACKUP.reads.includes(m.format)) throw new Error(`${dir}: format ${m.format}, this tool reads ${BACKUP.reads.join(' and ')}`);
  if (path.basename(m.file) !== m.file) throw new Error(`${dir}: the manifest names a file outside the folder`);
  const file = path.join(dir, m.file);
  if (!fs.existsSync(file)) throw new Error(`${dir}: ${m.file} is missing`);
  const size = fs.statSync(file).size;
  if (size !== m.bytes) throw new Error(`${dir}: ${m.file} is ${size} bytes, the manifest says ${m.bytes}`);
  const sum = await sha256File(file);
  if (sum !== m.sha256) throw new Error(`${dir}: ${m.file} does not match the manifest's SHA-256 (damaged or altered)`);
  await run(bin('pg_restore'), ['--list', file], process.env);
  return m;
}

/* restore into an empty database; the comparison decides, then the checkout's newer migrations */
export async function restore(dir: string, dst: Target, log: (s: string) => void = () => {}): Promise<{ manifest: Manifest; diffs: string[]; migrated: string[]; tookMs: number }> {
  const t0 = Date.now();
  const m = await verify(dir);
  const known = new Set(migrationFiles().map(f => f.version));
  const unknown = m.fingerprint.migrations.filter(v => !known.has(v));
  if (unknown.length) throw new Error(`the backup was taken at migrations this checkout does not have (${unknown.join(', ')}): restore with the server version that wrote it`);
  const c = await connect(dst);
  try {
    const busy = (await c.query(`select nspname from pg_namespace where nspname = any($1)`, [BACKUP.schemas])).rows.map((r: any) => r.nspname);
    if (busy.length) throw new Error(`the target database already has ${busy.join(' and ')}: restore only into an empty database (never over a live one)`);
    log(`restoring ${m.createdAt} (${m.bytes} bytes) in one transaction`);
    await restoreScript(path.join(dir, m.file), dst);
    await c.query('begin isolation level repeatable read read only');
    const got = await fingerprint(c, m.format); await c.query('commit');
    const diffs = compare(m.fingerprint, got);
    if (diffs.length) { log(`restored data differs from the backup in ${diffs.length} places; not migrated`); return { manifest: m, diffs, migrated: [], tookMs: Date.now() - t0 }; }
    const r = await migrate(c, s => log(s));
    log(`restored and identical to the backup: ${Object.keys(got.tables).length} tables, ${Object.keys(got.realms).length} realm(s); ${r.applied.length} newer migration(s) applied; ${Date.now() - t0} ms`);
    return { manifest: m, diffs, migrated: r.applied, tookMs: Date.now() - t0 };
  } finally { await c.end().catch(() => {}); }
}

/* the operator's read-only status (runbooks) */
export async function status(src: Target) {
  const c = await connect(src);
  try {
    await c.query('begin isolation level repeatable read read only');
    const fp = await fingerprint(c);
    const q = (await c.query(`select count(*)::int as n from game.item_quarantine where quarantined_at > now() - interval '1 day'`)).rows[0].n;
    const s = (await c.query(`select count(*)::int as n from game.sessions where revoked_at is null and expires_at > now()`)).rows[0].n;
    const now = Date.now();
    await c.query('commit');
    const repo = migrationFiles().map(f => f.version), applied = new Set(fp.migrations);
    return {
      realms: Object.fromEntries(Object.entries(fp.realms).map(([k, r]) => [k, { ...r, savedAgoS: r.savedAt ? Math.round((now - Date.parse(r.savedAt)) / 1000) : null }])),
      quarantinedLastDay: q, openSessions: s,
      migrations: { applied: fp.migrations.length, pending: repo.filter(v => !applied.has(v)), unknown: fp.migrations.filter(v => !repo.includes(v)) },
    };
  } finally { await c.end().catch(() => {}); }
}

if (require.main === module) {
  (async () => {
    const [cmd, ...rest] = process.argv.slice(2);
    const flag = (n: string) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
    const positional = rest.filter((a, i) => !a.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--')));
    const env = (k: string) => { const v = process.env[k]; if (!v) { console.error(`${k} is not set`); process.exit(2); } return v; };
    const source = (): Target => { const url = env('DATABASE_URL'); return { url, ssl: sslFrom(process.env.DATABASE_SSL, url) }; };
    const target = (): Target => { const url = env('RESTORE_DATABASE_URL'); return { url, ssl: sslFrom(process.env.RESTORE_DATABASE_SSL, url) }; };
    const log = (s: string) => console.log(s);
    const out = flag('--out') || 'backups';
    if (cmd === 'backup') { const r = await backup(source(), out, log); console.log(r.dir); }
    else if (cmd === 'verify') { if (!positional[0]) throw new Error('usage: verify BACKUP_DIR'); const m = await verify(positional[0]); console.log(`ok: ${m.createdAt}, ${m.bytes} bytes, ${Object.keys(m.fingerprint.tables).length} tables, realms ${JSON.stringify(m.fingerprint.realms)}`); }
    else if (cmd === 'restore' || cmd === 'drill') {
      const dir = cmd === 'drill' ? (await backup(source(), out, log)).dir : positional[0];
      if (!dir) throw new Error('usage: restore BACKUP_DIR');
      const r = await restore(dir, target(), log);
      if (r.diffs.length) { console.error('DIFFERENCES:\n  ' + r.diffs.join('\n  ')); process.exit(1); }
      console.log(`${cmd} ok in ${r.tookMs} ms`);
    } else if (cmd === 'status') console.log(JSON.stringify(await status(source()), null, 1));
    else { console.error('usage: backup [--out DIR] | verify DIR | restore DIR | drill [--out DIR] | status   (see the header of server/src/ops/backup.ts)'); process.exit(2); }
  })().catch(e => { console.error(e.message); process.exit(1); });
}
