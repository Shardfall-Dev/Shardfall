/* MP-10-01 — ramps and soaks with the bot population (tests/server/load/population.ts). docs/server/LOAD_POPULATION.md.
   Two modes:
     ramp (default)  grow to each stage in turn (25, 100, 250 bots), let it settle, then measure for --stage-seconds; every stage is
                     judged on its own numbers (tick avg / p99 / overruns, command latency, save queue, world errors, disconnects).
     soak            grow to --bots and hold for --hours (2 h, 24 h); sampled every --sample-seconds; judged on the whole run and on
                     drift: memory growth per hour, a save queue that keeps growing, ticks that get slower hour on hour.
   Every number comes from the server's own HTTP endpoints (/api/metrics, /api/health), never from its memory, so the same runner
   measures an in-process server (default, tests/server/helpers.ts startServer) or one started elsewhere on a local test database:
     SERVER_URL=http://localhost:8787 DATABASE_URL=postgres://… SESSION_ENCRYPTION_KEY=… (the server's own key, to make sessions)
   which is how MP-03-02's child-process server plugs in. With the in-process server the bots share its process, so event-loop
   and CPU numbers include the load generator; tick numbers are the world's own.
   Hosted staging realm (launch masterplan PL-04, .github/workflows/load-staging.yml): SERVER_URL=https://<staging host> with
   LOAD_TARGET=staging, the realm's DATABASE_URL (+ DATABASE_SSL) and SESSION_ENCRYPTION_KEY, optional METRICS_TOKEN and
   ORIGIN_SECRET (x-origin-secret, a realm behind Cloudflare). It plays only a host on the staging list (STAGING_HOSTS below, or
   LOAD_STAGING_HOSTS) and refuses production by name, a realm with more than LOAD_MAX_PLAYER_CHARACTERS (20) characters that are
   not bots, and a database whose sessions the server does not accept. Bot accounts are stable there (one per role and index:
   auth subject loadbot:<role>:<i>), so a second run plays the same characters again instead of filling the realm with new ones.
   With FLY_API_TOKEN + FLY_APP (+ FLY_ORG) every sample also reads the Machine's CPU from Fly's Prometheus: busy share, the
   shared-CPU quota balance and throttling, so a ramp shows when the burst credit runs out.
   Third mode: storm (--mode storm --bots N): every character made at once, then every bot connects at once (PL-04 login storm);
   judged on creation failures, bots never welcomed and login p95, then held --stage-seconds and judged like a ramp stage.
   --mix launch: every role, PL-04's MMO crowd (crafters, mages, tamers, thieves and PvP groups beside the classic seven).
   --mix ga2: gameplay audit II's seven campaigns as roles (duelling mages, raid parties, pet fighters, gatherers, housing pairs,
   deck crews, artisans), with the database audit, as --mix gameplay has it.
     npm run test:soak -- --stages 25,100,250 --stage-seconds 120 --seed 1 --report reports/ramp.json
     npm run test:soak -- --mode soak --bots 100 --hours 2 --report reports/soak-2h.json
   Ceilings (flags or env, defaults in LIMITS below): --max-avg-ms, --max-p99-ms, --max-overrun-share, --max-cmd-p99-ms,
   --max-rss-growth-mb-per-hour. A failing run still writes its report and exits 1.
   PL-03-06: any suspicious-activity flag (/api/metrics suspicion) fails the run: ordinary bots must never be flagged. A hosted target
   (staging) sets aside accounts_per_ip only: every bot there connects from this runner's one address (verdict.ts suspicionFlags). */
import fs = require('node:fs');
import path = require('node:path');
import crypto = require('node:crypto');
import pg = require('pg');
import { Population, MIX, MIXES, ROLES, REALM, places, type Role, type Target, type Tally } from './population';
import { auditStart, auditEnd, AUDIT_GOODS, type AuditStart } from './gameplay';
import { refuseHosted } from './hosted-guard';
import { judge as judgeWindow, pct, type Sample } from './verdict';

/* ---------- options ---------- */
const argv = process.argv.slice(2);
const arg = (name: string, env: string, def: string) => { const i = argv.indexOf('--' + name); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : process.env[env] ?? def; };
const O = {
  mode: arg('mode', 'SOAK_MODE', 'ramp'),
  stages: arg('stages', 'STAGES', '25,100,250').split(',').map(Number).filter(n => n > 0),
  stageSeconds: +arg('stage-seconds', 'STAGE_SECONDS', '120'),
  settleSeconds: +arg('settle-seconds', 'SETTLE_SECONDS', '15'),
  bots: +arg('bots', 'BOTS', '100'),
  hours: +arg('hours', 'HOURS', '2'),
  sampleSeconds: +arg('sample-seconds', 'SAMPLE_SECONDS', '60'),
  seed: +arg('seed', 'SEED', '1'),
  report: arg('report', 'SOAK_REPORT', ''),
  mix: arg('mix', 'MIX', ''),
  stopOnFail: argv.includes('--stop-on-fail') || process.env.STOP_ON_FAIL === '1',
  /* the database audit after the run (gameplay.ts auditEnd: gold against the journal, item ids in one place, retry keys once, the audited
     goods, every character loads again): on with --audit or LOAD_AUDIT=1, and always with --mix gameplay */
  audit: argv.includes('--audit') || process.env.LOAD_AUDIT === '1',   // ramp: stop after the first stage that fails (do not climb on a failing realm)
};
const LIMITS = {
  avgMs: +arg('max-avg-ms', 'MAX_AVG_STEP_MS', '15'),             // MP-03-01's acceptance: average tick under 15 ms
  p99Ms: +arg('max-p99-ms', 'MAX_P99_STEP_MS', '40'),             // and p99 under 40 ms
  overrunShare: +arg('max-overrun-share', 'MAX_OVERRUN_SHARE', '0.01'),   // ticks over the 50 ms budget
  cmdP99Ms: +arg('max-cmd-p99-ms', 'MAX_CMD_P99_MS', '250'),      // receipt to handled, every command type
  saveDepth: +arg('max-save-depth', 'MAX_SAVE_DEPTH', '200'),     // the ordered save queue never this deep at a sample
  saveAgeMs: +arg('max-save-age-ms', 'MAX_SAVE_AGE_MS', '15000'), // nor its oldest job this old
  welcomeP95Ms: +arg('max-welcome-p95-ms', 'MAX_WELCOME_P95_MS', '5000'),
  rssGrowthMbH: +arg('max-rss-growth-mb-per-hour', 'MAX_RSS_GROWTH_MB_H', '64'),   // soak: heap that keeps growing
  tickDrift: +arg('max-tick-drift', 'MAX_TICK_DRIFT', '1.5'),     // soak: last hour's tick avg ÷ first hour's
  minTickRate: +arg('min-tick-rate', 'MIN_TICK_RATE', '19.5'),    // the world's clock over a window (20 a second; QA audit LV02)
  ackMaxMs: +arg('max-ack-ms', 'MAX_ACK_MS', '15000'),            // a confirmed command's 'saved' answer, end to end (LV07; the save queue's own 15 s)
  dbErrors: +arg('max-db-errors', 'MAX_DB_ERRORS', '0'),          // database errors in a window (LV06; this runner plans no faults)
  drainMs: +arg('max-drain-ms', 'MAX_DRAIN_MS', '60000'),         // after the bots stop: the save queue empty within this (LV10)
  failIdleRoles: argv.includes('--fail-idle-roles') || process.env.FAIL_IDLE_ROLES === '1',   // LV11: a working role with nothing confirmed late in a window fails it
};
if (!['ramp', 'soak', 'storm'].includes(O.mode)) throw new Error('--mode is ramp, soak or storm');
let mix: Record<Role, number> = MIX;
if (O.mix && MIXES[O.mix]) mix = MIXES[O.mix];
else if (O.mix) { mix = Object.fromEntries(ROLES.map(r => [r, 0])) as any; for (const kv of O.mix.split(',')) { const [k, v] = kv.split('='); if (!ROLES.includes(k as Role)) throw new Error('unknown role ' + k); (mix as any)[k] = +v; }
  const sum = Object.values(mix).reduce((x, y) => x + y, 0); if (!(sum > 0)) throw new Error('--mix gives no role a share'); for (const r of ROLES) mix[r] /= sum; }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)}s] ${s}`);

/* ---------- the target ---------- */
async function inProcess(): Promise<Target & { close(): Promise<void> }> {
  const { startServer } = require('../helpers');
  const srv = await startServer({ PROVIDER_RECHECK_MINUTES: '1440', LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10', RATE_LIMIT_PER_MINUTE: process.env.RATE_LIMIT_PER_MINUTE || '100000' });
  const sessions = srv.app.sessions;
  return { base: srv.base, db: srv.db, close: () => srv.close(),
    async newSession(i: number) { const s = await sessions.create({ access_token: 'load', refresh_token: 'load', expires_in: 86400, user: { id: crypto.randomUUID(), email: `pop${i}@load.test`, app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Pop ' + i } } } as any); return { token: s.token, csrf: s.csrf }; } };
}
async function external(): Promise<Target & { close(): Promise<void> }> {
  const url = process.env.DATABASE_URL!, host = new URL(url).hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host) || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.SERVER_URL!).hostname)) throw new Error('the soak runner only plays a local server on a local test database');
  const { loadConfig } = require('../../../server/src/config'), { Sessions } = require('../../../server/src/auth/sessions'), { devJwt } = require('../../../server/dev/keys');
  const db = new pg.Pool({ connectionString: url, max: 4 });
  const cfg = loadConfig({ NODE_ENV: 'test', PORT: '1', HOST: '127.0.0.1', PUBLIC_URL: process.env.SERVER_URL, DATABASE_URL: url, DATABASE_SSL: 'off', SUPABASE_AUTH_URL: 'http://localhost:9999',
    SUPABASE_ANON_KEY: devJwt('anon'), SUPABASE_SERVICE_ROLE_KEY: devJwt('service_role'), SESSION_ENCRYPTION_KEY: process.env.SESSION_ENCRYPTION_KEY });
  const sessions = new Sessions(db, cfg, null);
  return { base: process.env.SERVER_URL!.replace(/\/$/, ''), db, close: () => db.end(),
    async newSession() { const s = await sessions.create({ user: { id: 'pop-' + crypto.randomUUID() }, access_token: 'x', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400 } as any); return { token: s.token, csrf: s.csrf }; } };
}

/* ---------- a hosted staging realm (PL-04) ---------- */
async function hosted(): Promise<Target & { close(): Promise<void>; info: any }> {
  const base = process.env.SERVER_URL!.replace(/\/$/, ''), why = refuseHosted(base, process.env);
  if (why) throw new Error('refused: ' + why);
  const { loadConfig } = require('../../../server/src/config'), { Sessions } = require('../../../server/src/auth/sessions');
  const cfg = loadConfig({ NODE_ENV: 'test', PORT: '1', HOST: '127.0.0.1', PUBLIC_URL: base, DATABASE_URL: process.env.DATABASE_URL, DATABASE_SSL: process.env.DATABASE_SSL || 'no-verify',
    SUPABASE_AUTH_URL: 'https://auth.invalid/auth/v1', SUPABASE_ANON_KEY: 'unused', SESSION_ENCRYPTION_KEY: process.env.SESSION_ENCRYPTION_KEY });
  const db = new pg.Pool({ connectionString: cfg.databaseUrl, ssl: cfg.databaseSsl || undefined, max: 3, connectionTimeoutMillis: 15_000 } as pg.PoolConfig);
  const origin = (process.env.LOAD_ORIGIN || base).replace(/\/$/, '');   // the realm's PUBLIC_URL: the Origin its API allows
  const headers: Record<string, string> = process.env.ORIGIN_SECRET ? { 'x-origin-secret': process.env.ORIGIN_SECRET } : {};
  /* 1. read only, before any write: a realm full of players is not a staging realm */
  const maxPlayers = +(process.env.LOAD_MAX_PLAYER_CHARACTERS || 20);
  const q = await db.query(`select count(*)::int as n from game.characters c join game.accounts a on a.id = c.account_id where c.deleted_at is null and a.auth_subject not like 'loadbot:%'`);
  if (q.rows[0].n > maxPlayers) { await db.end(); throw new Error(`refused: this realm has ${q.rows[0].n} characters that are not load bots (more than ${maxPlayers}): it looks like a live realm`); }
  const sessions = new Sessions(db, cfg, null);
  const make = async (subject: string) => {
    const s = await sessions.create({ user: { id: subject, app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Load bot' } }, access_token: 'load', refresh_token: 'load', expires_at: Math.floor(Date.now() / 1000) + 3 * 86400 } as any);
    /* the server re-checks a session with Supabase Auth every PROVIDER_RECHECK_MINUTES; a bot has no Supabase user, so its check is
       put three days ahead (past the longest soak). Only the sessions of loadbot accounts. */
    await db.query(`update game.sessions set provider_checked_at = now() + interval '3 days' where id = $1`, [s.sessionId]);
    return s;
  };
  /* 2. the server must accept a session written to this database (else SERVER_URL and DATABASE_URL are different realms); /api/realms needs only the
     session (/api/account also asks Supabase Auth for the user, which a bot does not have) */
  const probe = await make('loadbot:probe:0');
  const cookie = new URL(base).protocol === 'https:' ? '__Host-sf_session' : 'sf_session';   // a secure realm prefixes its cookie (cookiePrefix)
  const r = await fetch(base + '/api/realms', { headers: { ...headers, cookie: cookie + '=' + probe.token, origin } });
  if (r.status !== 200) { await db.end(); throw new Error(`refused: the server at ${base} does not accept a session written to this database (GET /api/realms ${r.status} ${(await r.text().catch(() => '')).slice(0, 160)}): SERVER_URL and DATABASE_URL are not the same realm`); }
  /* 3. the release the realm's page was built from: the bots say it in their hello, as the page does */
  let release: { build?: string; rules: string } | undefined;
  try { const html = await (await fetch(base + '/', { headers })).text(); const m = /const SF_RELEASE = (\{[^;]*\});/.exec(html); if (m) { const x = JSON.parse(m[1]); release = { build: x.build, rules: x.rules }; } } catch { /* the checkout's own */ }
  const info = { host: new URL(base).hostname, origin, release: release || null, playerCharacters: q.rows[0].n };
  /* the bot characters of the run before may still linger in the world (D-05): the population writes no stake before they have gone
     (Population.settle; the 12-18 soak's segment 3 began 3 min 40 s after segment 2's closing reload and lost its stake that way) */
  const mh = process.env.METRICS_TOKEN ? { ...headers, authorization: 'Bearer ' + process.env.METRICS_TOKEN } : headers;
  const inWorld = async () => { const r = await fetch(base + '/api/metrics', { headers: mh }); if (r.status !== 200) return -1; const m: any = await r.json(); const n = m && m.net && m.net.realtime ? m.net.realtime.inWorld : m && m.realtime ? m.realtime.inWorld : undefined; return typeof n === 'number' ? n : -1; };
  const lingerSeconds = +(process.env.LOAD_LINGER_SECONDS || 330);   // the realm's LOGOUT_LINGER_SECONDS (300 on staging) and a margin
  return { base, origin, db, headers, cookie, reuse: true, release, info, inWorld, lingerSeconds, close: () => db.end(),
    async newSession(i: number, role: Role) { const s = await make(`loadbot:${role}:${i}`); return { token: s.token, csrf: s.csrf, accountId: s.accountId }; } };
}

/* ---------- Fly's view of the Machine (shared CPU quota) ---------- */
const FLY = process.env.FLY_API_TOKEN && process.env.FLY_APP ? { app: process.env.FLY_APP, org: process.env.FLY_ORG || 'personal', auth: /^FlyV1 /.test(process.env.FLY_API_TOKEN) ? process.env.FLY_API_TOKEN : 'Bearer ' + process.env.FLY_API_TOKEN } : null;
async function flyNow(): Promise<Record<string, number | null> | null> {
  if (!FLY) return null;
  const q = async (expr: string) => {
    try {
      const r = await fetch(`https://api.fly.io/prometheus/${FLY.org}/api/v1/query?query=${encodeURIComponent(expr)}`, { headers: { authorization: FLY.auth } }); const j: any = await r.json();
      const v = j?.data?.result?.[0]?.value?.[1]; return v === undefined ? null : +(+v).toFixed(4);
    } catch { return null; }
  };
  const a = `app="${FLY.app}"`;
  const [busy, steal, balance, baseline, throttle, memAvailMB, netTxKBs] = await Promise.all([
    q(`sum(rate(fly_instance_cpu{${a},mode!="idle"}[1m]))`), q(`sum(rate(fly_instance_cpu{${a},mode="steal"}[1m]))`), q(`sum(fly_instance_cpu_balance{${a}})`),
    q(`sum(fly_instance_cpu_baseline{${a}})`), q(`sum(rate(fly_instance_cpu_throttle{${a}}[1m]))`), q(`sum(fly_instance_memory_mem_available{${a}})/1048576`),
    q(`sum(rate(fly_instance_net_sent_bytes{${a}}[1m]))/1024`)]);
  return { busy, steal, balance, baseline, throttle, memAvailMB, netTxKBs };
}

/* ---------- sampling ---------- */
async function sample(tg: Target, pop: Population): Promise<Sample> {
  const H = tg.headers || {}, mh = process.env.METRICS_TOKEN ? { ...H, authorization: 'Bearer ' + process.env.METRICS_TOKEN } : H;
  const get = async (p: string, h: Record<string, string>) => { const r = await fetch(tg.base + p, { headers: h }); if (!r.ok && r.status !== 503) throw new Error(`${p}: ${r.status}`); return r.json(); };
  const [m, h, fly] = await Promise.all([get('/api/metrics', mh), get('/api/health', H), flyNow()]);
  return { at: Date.now(), bots: pop.bots.length, connected: pop.connected(), steady: pop.steady(), work: JSON.parse(JSON.stringify(pop.t.roles)), m, health: h, fly };
}
const tallyCopy = (t: Tally) => JSON.parse(JSON.stringify({ ...t, welcomeMs: undefined, createMs: undefined, closed: t.closed.length })) as any;
/* the verdict on a window (and its negative controls): tests/server/load/verdict.ts */
let hostedTarget = false;   // set once the target is known: a hosted realm's bots all come from this runner's one address
const judge = (name: string, s0: Sample, s1: Sample, samples: Sample[], before: any, after: any, welcome: number[], fails: string[], grown?: any) => judgeWindow(name, s0, s1, samples, before, after, welcome, fails, { ...LIMITS, hosted: hostedTarget }, grown);

/* ---------- the run ---------- */
(async () => {
  const url = process.env.SERVER_URL, local = !!url && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  const kind = !url ? 'in-process' : local ? 'external' : 'hosted'; hostedTarget = kind === 'hosted';
  places();   // LV11: the bots' places and walking fields (seconds of work) are laid out before an in-process server starts, never on its event loop
  const tg: Target & { close(): Promise<void>; info?: any } = kind === 'hosted' ? await hosted() : kind === 'external' ? await external() : await inProcess();
  log(`target ${tg.base} (${kind}); mode ${O.mode}; seed ${O.seed}; mix ${O.mix || 'default'}${tg.release ? '; release ' + (tg.release.build || '?') + ' rules ' + tg.release.rules.slice(0, 12) : ''}`);
  const fly0 = await flyNow(); if (fly0) log(`fly before: ${JSON.stringify(fly0)}`);
  const pop = new Population(tg, { seed: O.seed, mix });
  const fails: string[] = []; const windows: any[] = []; const series: any[] = [];
  /* per sample (#655 soak drift): each system's ms a tick since the previous sample and its worst single call in the last minute or two,
     and the size of everything the world holds (GET /api/metrics `world`), so a soak shows which system slows and what grows with it */
  let sysPrev: Record<string, any> | null = null, ticksPrev = 0;
  const sysOf = (s: Sample) => {
    const sys = s.m.tick.systems || {}, dt = Math.max(1, s.m.tick.ticks - ticksPrev), per: Record<string, number> = {}, max: Record<string, number> = {};
    for (const [k, v] of Object.entries<any>(sys)) {
      const ms = (v.totalMs - (sysPrev && sysPrev[k] ? sysPrev[k].totalMs : 0)) / dt; if (ms >= .02) per[k] = +ms.toFixed(3);
      if ((v.recentMaxMs ?? 0) >= 2) max[k] = v.recentMaxMs;
    }
    sysPrev = sys; ticksPrev = s.m.tick.ticks; return { per, max };
  };
  const top = (o: Record<string, number>, n: number) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${v}`).join(', ');
  const keep = (s: Sample) => { const sy = sysOf(s); s.sys = sy; series.push({ t: Math.round((s.at - t0) / 1000), bots: s.bots, connected: s.connected, tickAvg: s.m.tick.window.avg, tickP99: s.m.tick.window.p99, overruns: s.m.tick.overruns,
    ticks: s.m.tick.ticks, uptimeS: s.m.uptimeS, healthOk: s.health.ok !== false && !s.health.fenced, saveAgeMs: s.m.saveQueue.oldestAgeMs, steadyOn: s.steady ? s.steady.on : null, steadyOf: s.steady ? s.steady.of : null, work: s.work ? Object.fromEntries(Object.entries(s.work).map(([r, v]) => [r, [v.tries, v.done, v.refused]])) : null, rssMB: s.m.memory.rssMB, heapMB: s.m.memory.heapUsedMB, saveDepth: s.m.saveQueue.depth, cmdP99: s.m.commands.window.p99, dbP99: s.m.db.latency.p99, errors: s.health.errors,
    sysMsPerTick: sy.per, sysRecentMaxMs: sy.max, world: s.m.world || null, nav: s.m.nav || null, gcMajor: s.m.gc ? s.m.gc.major : null, gcMs: s.m.gc ? s.m.gc.totalMs : null,
    ...(s.fly ? { flyBusy: s.fly.busy, flyBalance: s.fly.balance, flyThrottle: s.fly.throttle, flyMemAvailMB: s.fly.memAvailMB } : {}) }); };
  let storm: any = null;
  let integrity0: any = null; let save0 = { failed: 0, dbErrors: 0, worldErrors: 0 };
  let audit0: AuditStart | null = null, dbAudit: any = null;
  try {
    if (O.audit || O.mix === 'gameplay' || O.mix === 'ga2') { audit0 = await auditStart(tg.db, REALM); log(`audit at the start: gold drift ${audit0.drift}, ${audit0.items} items, goods ${JSON.stringify(audit0.goods)}`); }
    const sStart = await sample(tg, pop); integrity0 = sStart.m.integrity || null;
    save0 = { failed: sStart.m.saveQueue.failed || 0, dbErrors: sStart.m.db.errors || 0, worldErrors: sStart.health.errors || 0 };
    const stages = O.mode === 'soak' ? [O.bots] : O.mode === 'storm' ? [O.bots] : O.stages;
    const holdS = O.mode === 'soak' ? O.hours * 3600 : O.stageSeconds;
    const every = O.mode === 'soak' ? O.sampleSeconds : Math.min(10, O.stageSeconds);
    if (tg.reuse) { await pop.settle(); log(`the run before's characters have left the world (waited ${pop.settledS} s): stakes are written now`); }
    for (const n of stages) {
      const w0 = pop.t.welcomeMs.length; const g0 = Date.now(); const grown = tallyCopy(pop.t);
      if (O.mode === 'storm') {
        const c0 = pop.t.createMs.length, r = await pop.storm(n), cm = pop.t.createMs.slice(c0), wm = pop.t.welcomeMs.slice(w0);
        storm = { ...r, seconds: +((Date.now() - g0) / 1000).toFixed(1), createMs: { n: cm.length, p50: pct(cm, .5), p95: pct(cm, .95), max: Math.max(0, ...cm) },
          welcomeMs: { n: wm.length, p50: pct(wm, .5), p95: pct(wm, .95), max: Math.max(0, ...wm) }, errors: { ...pop.t.errors } };
        log(`storm: ${r.made}/${r.asked} characters, ${r.welcomed} welcomed in ${storm.seconds} s; create p95 ${storm.createMs.p95} ms, login p95 ${storm.welcomeMs.p95} ms`);
        if (r.made < r.asked) fails.push(`storm: ${r.asked - r.made} of ${r.asked} characters could not be made (${JSON.stringify(pop.t.errors)})`);
        if (r.welcomed < r.made) fails.push(`storm: ${r.made - r.welcomed} bots were never welcomed`);
      } else await pop.grow(n);
      log(`${n} bots in ${((Date.now() - g0) / 1000).toFixed(1)} s (${JSON.stringify(pop.roles())}); settling ${O.settleSeconds} s`);
      await sleep(O.settleSeconds * 1000);
      const before = tallyCopy(pop.t); const s0 = await sample(tg, pop); keep(s0); const samples: Sample[] = [s0];
      const end = Date.now() + holdS * 1000;
      while (Date.now() < end) {
        await sleep(Math.min(every * 1000, Math.max(0, end - Date.now())));
        const s = await sample(tg, pop); samples.push(s); keep(s);
        if (O.mode === 'soak') {
          log(`${s.connected}/${s.bots} on; tick avg ${s.m.tick.window.avg} p99 ${s.m.tick.window.p99} ms; rss ${s.m.memory.rssMB} MB; save depth ${s.m.saveQueue.depth}; errors ${s.health.errors}${s.m.host ? `; machine ${s.m.host.computeMs} / ${s.m.host.memoryMs} ms` : ''}`);
          const w = s.m.world || {}, k = ['creatures*', 'creaturesActive*', 'gridDead*', 'remains', 'groundItems*', 'roadEncounters*', 'roadBodies*', 'lawRecords*', 'actors'];
          log(`  systems ms/tick: ${top(s.sys!.per, 5)} | worst call: ${top(s.sys!.max, 4) || '-'} | world: ${k.filter(x => x in w).map(x => `${x.replace('*', '')} ${w[x]}`).join(', ')}`);
          const nv = s.m.nav; if (nv && nv.folk) log(`  nav: folk pending ${nv.folk.pending}, starve peak ${nv.folk.starvePeak} s, wait p95 ${nv.folk.waitP95} s, stuck ${nv.folk.stuckNow}; plans creatures ${nv.creatures ? nv.creatures.retPlans + nv.creatures.petPlans : '-'}, guards ${nv.guards ? nv.guards.routes : '-'}, round ${nv.round ? nv.round.plans : '-'}; put back unseen ${nv.creatures ? nv.creatures.stuckHomes : '-'}`);   // 2026-12-17 AI audit: the navigation gauge (world.ts 'nav')
        }
      }
      const s1 = samples[samples.length - 1];
      const f0 = fails.length;
      const w = judge(O.mode === 'ramp' ? `stage ${n}` : O.mode === 'storm' ? `storm ${n}` : `soak ${n} × ${O.hours} h`, s0, s1, samples, before, tallyCopy(pop.t), pop.t.welcomeMs.slice(w0), fails, grown);
      const fl = samples.map(x => x.fly).filter(Boolean) as Record<string, number | null>[];
      if (fl.length) { const v = (k: string) => fl.map(f => f[k]).filter((x): x is number => typeof x === 'number');
        w.fly = { busyAvg: v('busy').length ? +(v('busy').reduce((a, b) => a + b, 0) / v('busy').length).toFixed(3) : null, busyMax: v('busy').length ? Math.max(...v('busy')) : null,
          balanceStart: v('balance')[0] ?? null, balanceEnd: v('balance').slice(-1)[0] ?? null, balanceMin: v('balance').length ? Math.min(...v('balance')) : null, baseline: v('baseline')[0] ?? null,
          throttleMax: v('throttle').length ? Math.max(...v('throttle')) : null, memAvailMinMB: v('memAvailMB').length ? Math.min(...v('memAvailMB')) : null, netTxKBsMax: v('netTxKBs').length ? Math.max(...v('netTxKBs')) : null };
        if (w.fly.throttleMax) log(`${w.name}: Fly throttled the CPU (max ${w.fly.throttleMax} s/s); quota balance ${w.fly.balanceStart} → ${w.fly.balanceEnd}`); }
      if (w.workload && w.workload.idleInLastQuarter.length) log(`${w.name}: roles with nothing confirmed in the last quarter (workload decayed): ${w.workload.idleInLastQuarter.join(', ')}`);
      windows.push(w);
      if (O.stopOnFail && fails.length > f0 && O.mode === 'ramp') { log(`${w.name} failed: stopping the ramp here (--stop-on-fail)`); break; }
      if (!w.invalid) log(`${w.name}: tick avg ${w.tick.avgMs} p99 ${w.tick.p99Ms} max ${w.tick.maxMs} ms, overruns ${w.tick.overruns}/${w.ticks}; cmd p99 ${w.commands.p99Ms} ms; save depth ≤ ${w.saveQueue.maxDepth}; ${w.net.kBOutPerSecond} kB/s out; rss ${w.memory.rssMB} MB`);
      if (O.mode === 'soak' && samples.length >= 4) {   // drift: memory per hour (least squares over the second half), tick avg first vs last stretch
        const half = samples.slice(Math.floor(samples.length / 2)); const xs = half.map(s => (s.at - half[0].at) / 3.6e6), ys = half.map(s => s.m.memory.heapUsedMB);
        const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
        const slope = xs.reduce((a, x, k) => a + (x - mx) * (ys[k] - my), 0) / Math.max(1e-9, xs.reduce((a, x) => a + (x - mx) ** 2, 0));
        const q = Math.max(1, Math.floor(samples.length / 4)); const first = samples.slice(1, 1 + q).map(s => s.m.tick.window.avg), last = samples.slice(-q).map(s => s.m.tick.window.avg);
        const drift = (last.reduce((a, b) => a + b, 0) / last.length) / Math.max(.001, first.reduce((a, b) => a + b, 0) / first.length);
        w.drift = { heapMBPerHour: +slope.toFixed(1), tickAvgLastOverFirst: +drift.toFixed(2) };
        if (O.hours >= 1 && slope > LIMITS.rssGrowthMbH) fails.push(`${w.name}: heap grows ${slope.toFixed(1)} MB an hour over the second half (> ${LIMITS.rssGrowthMbH})`);
        if (O.hours >= 1 && drift > LIMITS.tickDrift) fails.push(`${w.name}: ticks ${drift.toFixed(2)}× slower in the last quarter than in the first`);
      }
    }
  } catch (e: any) { fails.push('run: ' + (e && e.stack || e)); }
  const sLast = series.length ? series[series.length - 1] : null;
  await pop.stop();
  /* drain (QA audit LV10): after the bots stop, the server must finish every save it was given; the end sample is part of the verdict.
     Conservation, as far as the server's aggregates go: stored items quarantined or duplicate ids reissued during the run (MP-02-05),
     save jobs failed, and unconfirmed saves the bots were told about. Item and gold conservation proper is the MP-02-06 harness. */
  let conservation: any = null;
  try {
    const d0 = Date.now(); let sEnd = await sample(tg, pop);
    while (sEnd.m.saveQueue.depth > 0 && Date.now() - d0 < LIMITS.drainMs) { await sleep(1000); sEnd = await sample(tg, pop); }
    const drainMs = Date.now() - d0;
    conservation = { integrityAtEnd: sEnd.m.integrity, saveFailedAtEnd: sEnd.m.saveQueue.failed, saveDepthAtEnd: sEnd.m.saveQueue.depth, drainMs, dbErrorsAtEnd: sEnd.m.db.errors, healthAtEnd: sEnd.health,
      unsavedTold: pop.t.unsaved, savedTold: pop.t.saved, worldErrorsAtEnd: sEnd.health.errors, realtimeAtEnd: sEnd.m.realtime && sEnd.m.realtime.counters ? { valueSaved: sEnd.m.realtime.counters.valueSaved, valueUnsaved: sEnd.m.realtime.counters.valueUnsaved, valueUndone: sEnd.m.realtime.counters.valueUndone, itemWriteFailures: sEnd.m.realtime.counters.itemWriteFailures, ackMsMax: sEnd.m.realtime.counters.ackMsMax } : null };
    if (sEnd.m.saveQueue.depth > 0) fails.push(`drain: ${sEnd.m.saveQueue.depth} save jobs still queued ${Math.round(drainMs / 1000)} s after the bots stopped`);
    if (sEnd.health.ok === false || sEnd.health.fenced) fails.push(`drain: /api/health not ok after the run (${JSON.stringify(sEnd.health)})`);
    if (integrity0 && sEnd.m.integrity && (sEnd.m.integrity.quarantined > integrity0.quarantined || sEnd.m.integrity.dupIds > integrity0.dupIds)) fails.push(`integrity: items quarantined or ids reissued during the run (${JSON.stringify(integrity0)} → ${JSON.stringify(sEnd.m.integrity)})`);
    if (sEnd.m.saveQueue.failed > save0.failed) fails.push(`drain: ${sEnd.m.saveQueue.failed - save0.failed} save jobs failed over the run`);
    if (sEnd.m.db.errors - save0.dbErrors > LIMITS.dbErrors) fails.push(`drain: ${sEnd.m.db.errors - save0.dbErrors} database errors over the run (> ${LIMITS.dbErrors})`);
    if (sEnd.health.errors > save0.worldErrors) fails.push(`drain: ${sEnd.health.errors - save0.worldErrors} world system errors over the run`);
    if (sLast && sEnd.m.tick.ticks < sLast.ticks) fails.push(`drain: the server restarted during the run (ticks ${sLast.ticks} → ${sEnd.m.tick.ticks})`);
    if (pop.t.unsaved) fails.push(`${pop.t.unsaved} changes were told unsaved`);
  } catch (e: any) { conservation = { error: String(e && e.message || e) }; fails.push(`drain: the end sample could not be read (${conservation.error}): the run cannot be judged`); }
  /* the database audit (gameplay mix, or --audit): read after the drain; a write still landing is given two more looks 10 s apart */
  if (audit0) {
    try {
      const seededGoods = Object.fromEntries(AUDIT_GOODS.map(d => [d, pop.t.seeded[d] || 0]));
      let a: any = null, looks = 0;
      for (; looks < 3; looks++) { a = await auditEnd(tg.db, REALM, audit0, { bots: pop.characterIds(), seededGoods }); if (a.ok) break; await sleep(10_000); }
      const reload = await pop.reload();
      dbAudit = { ...a, looks: looks + (a.ok ? 1 : 0), reload };
      log(`audit: ${a.ok ? 'ok' : 'FAILED'}; gold drift ${a.gold.driftStart} → ${a.gold.driftEnd}, journal rows ${a.gold.journalRows}; items ${a.items.start} → ${a.items.end}; goods ${JSON.stringify(a.goods)} (expected ${JSON.stringify(a.goodsExpected)}); reload ${reload.ok}/${reload.of}`);
      for (const f of a.fails) fails.push('audit: ' + f);
      const live = pop.t.errors['stake_in_live_body'] || 0;   // the audit counted a stake the server never took (see Population.settle)
      if (live) fails.push(`audit: ${live} bots were staked in the database while the server still held their characters (the seeded counts are not to be trusted)`);
      if (reload.failed) fails.push(`reload: ${reload.failed} of ${reload.of} characters did not load again (${JSON.stringify(reload.bad)})`);
    } catch (e: any) { dbAudit = { error: String(e && e.stack || e) }; fails.push('audit: ' + dbAudit.error.slice(0, 300)); }
  }
  /* LV11: which bots' roles the suspicious-activity flags fell on (report only: any flag still fails the run, verdict.ts) */
  let flaggedRoles: Record<string, number> | null = null;
  try { const role = new Map(pop.bots.map(b => [b.characterId, b.role])), q = await tg.db.query(`select signal, character_id::text as c from game.suspicious_activity where at >= $1`, [new Date(t0)]);
    flaggedRoles = {}; for (const r of q.rows) { const k = r.signal + ':' + (role.get(r.c) || 'other'); flaggedRoles[k] = (flaggedRoles[k] || 0) + 1; } } catch { /* an older realm without the table */ }
  const report = { mp: 'MP-10-01', pl: 'PL-04', mode: O.mode, seed: O.seed, asked: { bots: O.bots, hours: O.hours, stages: O.stages, stageSeconds: O.stageSeconds, sampleSeconds: O.sampleSeconds }, commit: process.env.GITHUB_SHA || null, runId: process.env.GITHUB_RUN_ID || null, target: kind, targetInfo: tg.info || null, limits: LIMITS, mixName: O.mix || 'default', mix, roles: pop.roles(),
    runner: { node: process.version, cpus: require('node:os').cpus().length, cpuModel: require('node:os').cpus()[0]?.model, memGB: +(require('node:os').totalmem() / 2 ** 30).toFixed(1) },
    server: { machine: process.env.FLY_MACHINE_SPEC || null, flyBefore: fly0, flyAfter: await flyNow() },
    node: process.version, cpus: require('node:os').cpus().length, cpuModel: require('node:os').cpus()[0]?.model, startedAt: new Date(t0).toISOString(), seconds: Math.round((Date.now() - t0) / 1000),
    storm, windows, conservation, dbAudit, flaggedRoles, tally: { ...tallyCopy(pop.t), closed: pop.t.closed.slice(0, 20) }, series, ok: !fails.length, fails };
  if (O.report) { fs.mkdirSync(path.dirname(path.resolve(O.report)), { recursive: true }); fs.writeFileSync(O.report, JSON.stringify(report, null, 2)); log('report ' + O.report); }
  else console.log(JSON.stringify({ ...report, series: `${series.length} samples (use --report to keep them)` }, null, 2));
  await tg.close();
  if (fails.length) { console.error('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('ALL PASS'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
