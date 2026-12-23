/* The bad days of a live launch, rehearsed (docs/launch/CRASH_REHEARSAL.md has the results; PL-02 / PL-03).
   The real server as its own process, on a PostgreSQL cluster of the rehearsal's own, reached through a proxy that can take the
   database away (proxy.ts); the gameplay population (tests/server/load/population.ts) plays through a front door that stays at one
   address while processes come and go, as a host's router does. One scenario per run:

     npm run test:rehearsal -- --scenario db-refuse --outage 120 --bots 100
     npm run test:rehearsal -- --list

   Each run: grow the crowd, play for --warm seconds, a census of what the database holds, the bad thing, then back to normal, play on,
   stop cleanly, and count: gold against the journal, every item id in one place, spyglasses, characters, skills, pets, houses, and every
   character loads again. It reports what players saw, how long until everyone played again and until their goods were being saved.
   Needs PostgreSQL's own programs (PG_BIN, default /usr/lib/postgresql/16/bin); as root they run as the user PG_USER (default nobody).
   --pgdir puts the cluster somewhere else: scenario disk-full fills that file system, so give it a small one of its own. */
import cp = require('node:child_process');
import crypto = require('node:crypto');
import fs = require('node:fs');
import net = require('node:net');
import os = require('node:os');
import path = require('node:path');
import pg = require('pg');
import { Population, MIXES, REALM, places, type Target } from '../load/population';
import { auditStart, auditEnd, AUDIT_GOODS } from '../load/gameplay';
import { loadConfig, findRepoRoot } from '../../../server/src/config';
import { migrate } from '../../../server/src/db/migrate';
import { Sessions } from '../../../server/src/auth/sessions';
import { devJwt } from '../../../server/dev/keys';
import { DbProxy } from './proxy';
import { census, compare, type Census } from './census';

const ROOT = findRepoRoot();
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const arg = (k: string, d: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SCENARIOS: Record<string, string> = {
  'kill': 'the process killed (kill -9) while characters are being saved, started again',
  'deploy': 'SIGTERM in the middle of play, the new process started once the old one has gone',
  'twins': 'a second process started for the same realm while the first one serves players',
  'db-refuse': 'the database down for --outage seconds: connections reset and refused',
  'db-silent': 'the database unreachable for --outage seconds: nothing is answered and nothing is closed',
  'db-crash': 'PostgreSQL itself stopped at once (as in a power cut) for --outage seconds, then its own recovery',
  'db-slow': 'every round trip to the database takes --delay ms longer for --outage seconds',
  'read-only': 'the database refuses every write for --outage seconds (Supabase does this when its disk is nearly full)',
  'disk-full': 'the database\'s disk is full for --outage seconds',
  'crash-db-down': 'the process dies while the database is down; the host starts it again (Fly: on-failure, 10 tries)',
  'deploy-db-down': 'a deploy (SIGTERM) while the database is down; it comes back later',
};
if (process.argv.includes('--list')) { for (const [k, v] of Object.entries(SCENARIOS)) console.log(k.padEnd(16) + v); process.exit(0); }
const O = { scenario: arg('scenario', 'kill'), outage: +arg('outage', '10'), delay: +arg('delay', '250'), bots: +arg('bots', '100'), warm: +arg('warm', '45'), after: +arg('after', '30'), seed: +arg('seed', '1'), pgdir: arg('pgdir', ''), report: arg('report', ''), limit: +arg('limit', '180') };
if (!SCENARIOS[O.scenario]) { console.error('unknown scenario; --list'); process.exit(2); }

const t00 = Date.now(); const log = (s: string) => console.log(`[${((Date.now() - t00) / 1000).toFixed(1).padStart(6)}s] ${s}`);
const freePort = () => new Promise<number>((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => res(p)); }); s.on('error', rej); });

/* ---------- a PostgreSQL of our own ---------- */
class Cluster {
  bin = process.env.PG_BIN || '/usr/lib/postgresql/16/bin'; port = 0; data: string; private own = process.getuid?.() === 0 ? (process.env.PG_USER || 'nobody') : '';
  constructor(public dir: string) { this.data = path.join(dir, 'data'); }
  private run(cmd: string, args: string[]) { const full = path.join(this.bin, cmd); const r = this.own ? cp.spawnSync('setpriv', ['--reuid', this.own, '--regid', String(cp.execSync(`id -g ${this.own}`)).trim(), '--clear-groups', full, ...args], { encoding: 'utf8', cwd: this.dir, stdio: ['ignore', 'pipe', 'pipe'] }) : cp.spawnSync(full, args, { encoding: 'utf8', cwd: this.dir }); if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr || r.stdout || r.error}`); return r.stdout; }
  async init() {
    this.port = await freePort(); fs.mkdirSync(this.dir, { recursive: true }); if (this.own) cp.execSync(`chown ${this.own} ${this.dir}`);
    this.run('initdb', ['-D', this.data, '-U', 'postgres', '-A', 'trust', '--no-sync']);
    fs.appendFileSync(path.join(this.data, 'postgresql.conf'), `\nport=${this.port}\nlisten_addresses='127.0.0.1'\nunix_socket_directories=''\nmax_wal_size=128MB\nwal_keep_size=0\nlog_min_messages=warning\nrestart_after_crash=on\n`);
    this.start();
    const c = new pg.Client({ connectionString: this.url('postgres') }); await c.connect(); await c.query(fs.readFileSync(path.join(ROOT, 'server/dev/init-auth.sql'), 'utf8')); await c.query('create database realm'); await c.end();
    const m = new pg.Client({ connectionString: this.url() }); await m.connect(); await migrate(m); await m.end();
  }
  url(db = 'realm', port = this.port) { return `postgres://postgres:x@127.0.0.1:${port}/${db}`; }
  start() { this.run('pg_ctl', ['-D', this.data, '-l', path.join(this.dir, 'log'), '-w', '-t', '60', 'start']); }
  stop(mode = 'fast') { this.run('pg_ctl', ['-D', this.data, '-m', mode, '-w', 'stop']); }
  /* fill the file system the cluster lives on */
  fill() { const f = path.join(this.dir, 'ballast'), st = fs.statfsSync(this.dir), free = Number(st.bavail) * Number(st.bsize); if (free > 4e9) throw new Error('disk-full fills the disk of --pgdir: give it a small file system of its own'); const fd = fs.openSync(f, 'w'), b = Buffer.alloc(1 << 20); let n = 0; try { for (;;) n += fs.writeSync(fd, b); } catch { /* full */ } fs.closeSync(fd); return n; }
  empty() { fs.rmSync(path.join(this.dir, 'ballast'), { force: true }); }
}

/* ---------- the front door: one address for the players, whichever process answers behind it ---------- */
class Front {
  to = 0; port = 0; private srv = net.createServer(a => { a.on('error', () => {}); if (!this.to) { a.destroy(); return; } const b = net.connect(this.to, '127.0.0.1'); b.on('error', () => a.destroy()); a.on('close', () => b.destroy()); b.on('close', () => a.destroy()); a.pipe(b); b.pipe(a); });
  async listen() { await new Promise<void>(r => this.srv.listen(0, '127.0.0.1', () => r())); this.port = (this.srv.address() as net.AddressInfo).port; }
  close() { this.srv.close(); }
}

class Server {
  proc!: cp.ChildProcess; port = 0; exit: { code: number | null; signal: string | null; at: number } | null = null; bootMs = 0; tail: string[] = []; counts = new Map<string, number>();
  constructor(private env: Record<string, string>, public name: string) {}
  async spawn() {
    this.port = await freePort(); const t = Date.now();
    this.proc = cp.spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], { cwd: ROOT, env: { ...process.env, ...this.env, PORT: String(this.port) }, stdio: ['ignore', 'pipe', 'pipe'] });
    this.proc.once('exit', (code, signal) => { this.exit = { code, signal, at: Date.now() }; log(`${this.name} exited (code ${code}, signal ${signal}) after ${((Date.now() - t) / 1000).toFixed(1)} s`); });
    const keep = (d: Buffer) => { for (const l of String(d).split('\n')) if (l.trim()) { let m = l; try { const j = JSON.parse(l); m = j.msg + (j.err ? ': ' + (j.err.message || j.err) : ''); } catch { /* plain text */ } this.counts.set(m, (this.counts.get(m) || 0) + 1); this.tail.push(l.slice(0, 600)); if (this.tail.length > 40) this.tail.shift(); } };
    this.proc.stdout!.on('data', keep); this.proc.stderr!.on('data', keep);
  }
  async health(): Promise<number> { try { const r = await fetch(`http://127.0.0.1:${this.port}/api/health`, { signal: AbortSignal.timeout(3000) }); await r.arrayBuffer(); return r.status; } catch { return 0; } }
  async get(p: string): Promise<any> { try { const r = await fetch(`http://127.0.0.1:${this.port}${p}`, { signal: AbortSignal.timeout(8000) }); return await r.json(); } catch { return null; } }
  async up(ms = 60_000) { const t = Date.now(); while (Date.now() - t < ms) { if (this.exit) return false; if (await this.health() === 200) { this.bootMs = Date.now() - t; return true; } await sleep(100); } return false; }
  async ended(ms: number) { const t = Date.now(); while (!this.exit && Date.now() - t < ms) await sleep(50); return this.exit; }
}

async function main() {
  places();
  const dir = O.pgdir || fs.mkdtempSync(path.join(os.tmpdir(), 'rehearsal-pg-')); if (!O.pgdir) fs.chmodSync(dir, 0o755);
  const pgc = new Cluster(path.join(dir, 'c' + process.pid)); await pgc.init();
  const proxy = new DbProxy({ host: '127.0.0.1', port: pgc.port }); await proxy.listen();
  const front = new Front(); await front.listen();
  const base = `http://localhost:${front.port}`;
  /* as production is set (server/deploy/fly.production.toml), except the auth service, which these bots never need */
  const env: Record<string, string> = { NODE_ENV: 'test', HOST: '127.0.0.1', PUBLIC_URL: base, DATABASE_URL: pgc.url('realm', proxy.port), DATABASE_SSL: 'off', SUPABASE_AUTH_URL: 'http://127.0.0.1:9', SUPABASE_ANON_KEY: devJwt('anon'), SUPABASE_SERVICE_ROLE_KEY: devJwt('service_role'),
    SESSION_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'), PROVIDER_RECHECK_MINUTES: '1440', LOG_LEVEL: 'info', METRICS_LOG_SECONDS: '0', TICK_STALL_EXIT_SECONDS: '60', TRUST_PROXY: '1',
    WS_MAX_CONNECTIONS: '120', WS_RESERVED_PLACES: '12', WS_RESERVED_GM: '2', WS_MAX_PER_ACCOUNT: '2', WS_MAX_PER_IP: '10', LOGOUT_LINGER_SECONDS: arg('linger', '300') };
  let n = 0; let srv = new Server(env, 'server 1');
  const next = async () => { const s = new Server(env, 'server ' + (++n + 1)); await s.spawn(); return s; };
  await srv.spawn(); if (!await srv.up()) throw new Error('no server:\n' + srv.tail.join('\n')); front.to = srv.port;
  const db = new pg.Pool({ connectionString: pgc.url(), max: 4 }); db.on('error', () => {}); db.on('connect', c => c.on('error', () => {}));
  const sessions = new Sessions(db as any, loadConfig({ ...env, PORT: '1' } as any), null as any);
  const headers = { get 'x-forwarded-for'() { return `10.${1 + Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`; } } as any;   // each player has an address of its own
  const tg: Target = { base, db, headers, async newSession() { const s = await sessions.create({ user: { id: 'reh-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400 } as any); return { token: s.token, csrf: s.csrf, accountId: s.accountId }; } };
  const a0 = await auditStart(db, REALM);
  const pop = new Population(tg, { seed: O.seed, mix: MIXES.gameplay, pageRetry: true, churnSeconds: [60, 120] });
  await pop.grow(O.bots, 20);
  log(`${pop.connected()}/${O.bots} bots play: ${JSON.stringify(pop.roles())}`);
  /* half the tamers keep what they tame, so there are pets to lose */
  for (const b of pop.bots) if (b.role === 'tamer' && b.i % 2) { const send = b.send.bind(b); b.send = (type: string, p: any, id?: string) => type === 'pet' && p.op === 'release' ? false : send(type, p, id); }
  /* what players are told: every refusal, 'unsaved', notice and close, and the skill values they were shown */
  const told = new Map<string, number>(), shown = new Map<string, { v: number; at: number }>(); const note = (k: string) => told.set(k, (told.get(k) || 0) + 1);
  let watching = false;
  for (const b of pop.bots) { const on = (b as any).on.bind(b); (b as any).on = (m: any) => { const p = m.p || {};
    if (m.type === 'gain' && p.value !== undefined) shown.set(b.characterId + ' ' + p.skill, { v: p.value, at: Date.now() });
    if (watching) { if (m.type === 'combat' && (p.k === 'unsaved' || p.k === 'refused' && /sav|moving|moment/i.test(p.reason || ''))) note(`${p.k}: ${p.reason}`); else if (m.type === 'notice') note('notice: ' + p.text); else if (m.type === 'kicked') note('kicked: ' + p.reason); else if (m.type === 'error' && p.code !== 'rate_limited') note(`error ${p.code}: ${p.message}`); }
    return on(m); }; }
  await sleep(O.warm * 1000);
  const before: Census = await census(db, REALM);
  log(`census: ${before.chars.size} characters, ${before.items} items, ${before.gold} gold, ${[...before.chars.values()].reduce((x, c) => x + c.pets.length, 0)} pets, ${before.houses.size} houses, ${before.ships.size} ships`);

  /* ---- the bad thing ---- */
  const steady = () => pop.steady(); const of = steady().of;
  const R: any = { scenario: O.scenario, what: SCENARIOS[O.scenario], outageS: O.outage, bots: O.bots, exits: [] as any[] };
  watching = true; const closed0 = pop.t.closed.length, tFault = Date.now(); let minOn = of, tBack = 0, restarts = 0, tWell = tFault, stopPoll = false; let savedAt = 0, saved0 = pop.t.saved, maxTick = 0; const line: string[] = [];
  const poll = (async () => { let k = 0; while (!stopPoll) { const on = steady().on; if (on < minOn) minOn = on; if (pop.t.saved > saved0) { saved0 = pop.t.saved; savedAt = Date.now(); }
    if (k++ % 25 === 0) { const h = await srv.get('/api/metrics'); const s = h && h.tick ? ` tick max ${h.tick.window.max ?? h.tick.window.p99} ms, saves waiting ${h.saveQueue.depth}, oldest ${Math.round(h.saveQueue.oldestAgeMs / 1000)} s, rss ${h.memory.rssMB} MB` : ' no answer'; if (h?.tick) maxTick = Math.max(maxTick, h.tick.window.p99); line.push(`${Math.round((Date.now() - tFault) / 1000)}s ${on}/${of}${s}`); if (k % 125 === 1) log(`  ${on}/${of} in;${s}; saved answers ${pop.t.saved}`); }
    await sleep(200); } })();
  /* the host: a process that exits by itself with a code other than 0 is started again, 10 times at most (fly.*.toml [[restart]]) */
  let supervise = true, asked: Server | null = null;
  const host = (async () => { while (supervise) { if (srv.exit && srv !== asked) { const e = srv.exit; R.exits.push({ atS: +((e.at - tFault) / 1000).toFixed(1), code: e.code, signal: e.signal }); if ((e.code === 0 && !e.signal) || restarts >= 10) { front.to = 0; log(`the host does not start it again (code ${e.code}, ${restarts} restarts used)`); R.leftDown = true; return; } restarts++; await sleep(1000); srv = await next(); if (await srv.up(O.outage * 1000 + 60_000)) front.to = srv.port; } await sleep(100); } })();
  const outageEnds = async () => { await sleep(O.outage * 1000); };
  const stopServer = async () => { const old = srv; asked = old; const t = Date.now(); old.proc.kill('SIGTERM'); const e = await old.ended(30_000); if (!e) { old.proc.kill('SIGKILL'); await old.ended(5000); R.killedByHost = true; } R.stopS = +((Date.now() - t) / 1000).toFixed(1); R.stopCode = old.exit!.code; front.to = 0; srv = await next(); asked = null; if (await srv.up(O.outage * 1000 + 60_000)) front.to = srv.port; };
  let lost: any = null;
  switch (O.scenario) {
    case 'kill': {   // killed the moment writes are half-way
      for (let k = 0; k < 400; k++) { const m = await srv.get('/api/metrics'); if (m && m.saveQueue.depth > 0) break; await sleep(20); }
      const at = Date.now(); srv.proc.kill('SIGKILL'); await srv.ended(5000); const kept = await census(db, REALM); let behind = 0, oldest = 0;
      for (const [k, s] of shown) { const [id, sk] = k.split(' '); const v = kept.chars.get(id)?.skills[sk]; if (v !== undefined && v < s.v && at - s.at < 120_000) { behind++; oldest = Math.max(oldest, at - s.at); } }
      lost = { skillsRolledBack: behind, oldestLostS: +(oldest / 1000).toFixed(1) }; R.lost = lost; log(`after the kill: ${behind} skill values shown to players were not saved yet (the oldest ${lost.oldestLostS} s before)`);
      const c = compare(before, kept); if (c.fails.length) R.afterKill = c.fails; tWell = Date.now(); break; }
    case 'deploy': tWell = Date.now(); await stopServer(); break;
    case 'twins': { const two = await next(); const old = srv; const t = Date.now(); while (Date.now() - t < 60_000 && await old.health() === 200) await sleep(100); R.oldHealthAfterS = +((Date.now() - tFault) / 1000).toFixed(1); if (!await two.up()) R.twoDown = true; asked = old; srv = two; front.to = two.port; asked = null; tWell = Date.now(); await sleep(5000); R.oldStillServes = (await old.health()) === 200; R.oldExit = old.exit; if (!old.exit) { old.proc.kill('SIGTERM'); await old.ended(30_000); R.oldStopCode = old.exit && (old.exit as any).code; } break; }
    case 'db-refuse': case 'db-silent': proxy.set(O.scenario === 'db-refuse' ? 'refuse' : 'silent'); await outageEnds(); proxy.set('pass'); tWell = Date.now(); break;
    case 'db-crash': pgc.stop('immediate'); await outageEnds(); pgc.start(); tWell = Date.now(); break;
    case 'db-slow': proxy.delayMs = O.delay; await outageEnds(); proxy.delayMs = 0; tWell = Date.now(); break;
    case 'read-only': await db.query('alter database realm set default_transaction_read_only = on'); await db.query(`select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'shardfall-server'`); await outageEnds();
      { const c = new pg.Client({ connectionString: pgc.url('postgres') }); await c.connect(); await c.query('alter database realm set default_transaction_read_only = off'); if (!process.argv.includes('--keep-connections')) await c.query(`select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'shardfall-server'`); await c.end(); } tWell = Date.now(); break;
    case 'disk-full': R.filledMB = Math.round(pgc.fill() / 1e6); await outageEnds(); pgc.empty(); try { pgc.start(); R.pgHadStopped = true; } catch { /* it was still running */ } tWell = Date.now(); break;
    case 'crash-db-down': proxy.set('refuse'); await sleep(3000); srv.proc.kill('SIGKILL'); await sleep(O.outage * 1000); proxy.set('pass'); tWell = Date.now(); break;
    case 'deploy-db-down': { proxy.set('refuse'); await sleep(3000); const s = stopServer(); await sleep(O.outage * 1000); proxy.set('pass'); tWell = Date.now(); await s; break; }
  }
  log(`the cause is over after ${((tWell - tFault) / 1000).toFixed(1)} s; waiting for everyone`);
  const tl = Date.now(); while (Date.now() - tl < O.limit * 1000 && (steady().on < of || (await srv.health()) !== 200)) await sleep(100);
  tBack = Date.now(); R.allBack = steady().on === of; R.backAfterFaultS = +((tBack - tFault) / 1000).toFixed(1); R.backAfterCauseS = +((tBack - tWell) / 1000).toFixed(1); R.lowestOn = `${minOn}/${of}`; R.restarts = restarts; R.bootMs = srv.bootMs;
  const s1 = pop.t.saved; const ts = Date.now(); while (pop.t.saved === s1 && Date.now() - ts < 60_000) await sleep(50); R.savingAgainAfterCauseS = +((Date.now() - tWell) / 1000).toFixed(1); R.savingAgain = pop.t.saved > s1;
  log(`${steady().on}/${of} back ${R.backAfterCauseS} s after the cause ended; goods are being saved again: ${R.savingAgain}`);
  await sleep(O.after * 1000);
  const rd = await srv.get('/api/ready'); R.savingBehindAtEnd = rd?.saving?.degraded; R.wayOut = rd?.saving;
  stopPoll = true; await poll; supervise = false; watching = false; R.ticksP99Max = maxTick; R.closes = Object.entries(pop.t.closed.slice(closed0).reduce((o: any, c) => { const k = `${c.code} ${c.reason}`; o[k] = (o[k] || 0) + 1; return o; }, {})); R.told = [...told].sort((x, y) => y[1] - x[1]).slice(0, 12);
  if (process.argv.includes('--timeline')) R.timeline = line;
  /* ---- the count ---- */
  await pop.stop(); await sleep(1500); await host.catch(() => {});
  asked = srv; const tq = Date.now(); srv.proc.kill('SIGTERM'); await srv.ended(40_000); R.finalStop = { s: +((Date.now() - tq) / 1000).toFixed(1), code: srv.exit?.code }; if (!srv.exit) srv.proc.kill('SIGKILL');
  const fails: string[] = [], now = await census(db, REALM), c = compare(before, now); fails.push(...c.fails); R.notes = c.notes;
  if (R.afterKill) fails.push(...R.afterKill.map((x: string) => 'after the kill: ' + x));
  /* what players were last told of their skills is what a clean stop left in the database */
  let less = 0; for (const [k, s] of shown) { const [id, sk] = k.split(' '); const n = now.chars.get(id); if (n && !n.red && (n.skills[sk] ?? 0) < s.v && s.at > tBack) less++; } if (less) fails.push(`${less} skills shown after the recovery were not saved by the clean stop`);
  const seeded = Object.fromEntries(AUDIT_GOODS.map(d => [d, pop.t.seeded[d] || 0])); const a = await auditEnd(db, REALM, a0, { bots: pop.characterIds(), seededGoods: seeded }); fails.push(...a.fails);
  R.gold = a.gold; R.items = a.items; R.goods = { now: a.goods, expected: a.goodsExpected }; R.houses = `${before.houses.size} → ${now.houses.size}`; R.pets = [before, now].map(x => [...x.chars.values()].reduce((q, y) => q + y.pets.length, 0)).join(' → ');
  if (!R.allBack) fails.push(`only ${steady().on} players were back ${O.limit} s after the cause ended`); if (!R.savingAgain) fails.push('goods were not being saved again a minute later'); if (R.finalStop.code !== 0) fails.push(`the last stop did not save everyone (exit ${R.finalStop.code})`); if (R.leftDown) fails.push('the server stayed down: the host gave up starting it');
  srv = await next(); asked = null; if (await srv.up()) { front.to = srv.port; (pop as any).target.base = base; const r = await pop.reload(); R.reload = `${r.ok}/${r.of}`; if (r.failed) fails.push(`${r.failed} characters did not load again`); srv.proc.kill('SIGKILL'); await srv.ended(5000); } else fails.push('no restart after the end');
  R.errors = pop.t.errors; R.loginFails = pop.t.loginFails.slice(0, 5); R.ok = !fails.length; R.fails = fails;
  console.log(JSON.stringify(R, null, 1)); if (O.report) fs.writeFileSync(O.report, JSON.stringify(R, null, 1));
  console.log(R.ok ? `OK ${O.scenario}` : `FAILED ${O.scenario}: ${fails.join('; ')}`);
  front.close(); proxy.close(); await db.end().catch(() => {}); pgc.stop('immediate'); if (!process.argv.includes('--keep')) fs.rmSync(pgc.dir, { recursive: true, force: true });
  process.exit(R.ok ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(1); });
