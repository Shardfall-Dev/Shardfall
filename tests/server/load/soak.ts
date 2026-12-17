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
     npm run test:soak -- --stages 25,100,250 --stage-seconds 120 --seed 1 --report reports/ramp.json
     npm run test:soak -- --mode soak --bots 100 --hours 2 --report reports/soak-2h.json
   Ceilings (flags or env, defaults in LIMITS below): --max-avg-ms, --max-p99-ms, --max-overrun-share, --max-cmd-p99-ms,
   --max-rss-growth-mb-per-hour. A failing run still writes its report and exits 1.
   PL-03-06: any suspicious-activity flag (/api/metrics suspicion) fails the run: ordinary bots must never be flagged. */
import fs = require('node:fs');
import path = require('node:path');
import crypto = require('node:crypto');
import pg = require('pg');
import { Population, MIX, ROLES, type Role, type Target, type Tally } from './population';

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
};
if (!['ramp', 'soak'].includes(O.mode)) throw new Error('--mode is ramp or soak');
let mix: Record<Role, number> = MIX;
if (O.mix) { mix = Object.fromEntries(ROLES.map(r => [r, 0])) as any; for (const kv of O.mix.split(',')) { const [k, v] = kv.split('='); if (!ROLES.includes(k as Role)) throw new Error('unknown role ' + k); (mix as any)[k] = +v; } }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(5)}s] ${s}`);
const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/* ---------- the target ---------- */
async function inProcess(): Promise<Target & { close(): Promise<void> }> {
  const { startServer } = require('../helpers');
  const srv = await startServer({ PROVIDER_RECHECK_MINUTES: '1440', LOG_LEVEL: 'error', METRICS_LOG_SECONDS: '0', WS_MAX_PER_ACCOUNT: '10' });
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

/* ---------- sampling ---------- */
interface Sample { at: number; bots: number; connected: number; m: any; health: any }
async function sample(tg: Target, pop: Population): Promise<Sample> {
  const [m, h] = await Promise.all([fetch(tg.base + '/api/metrics').then(r => r.json()), fetch(tg.base + '/api/health').then(r => r.json())]);
  return { at: Date.now(), bots: pop.bots.length, connected: pop.connected(), m, health: h };
}
const tallyCopy = (t: Tally) => JSON.parse(JSON.stringify({ ...t, welcomeMs: undefined, closed: t.closed.length })) as any;
function tallyDelta(a: any, b: any) {
  const o: any = {}; for (const k of Object.keys(b)) { if (typeof b[k] === 'number') o[k] = b[k] - (a[k] || 0); else if (b[k] && typeof b[k] === 'object') { o[k] = {}; for (const kk of Object.keys(b[k])) { const d = b[k][kk] - ((a[k] || {})[kk] || 0); if (d) o[k][kk] = d; } } }
  return o;
}

/* one measured window: what the server said at its start and end, judged against LIMITS */
function judge(name: string, s0: Sample, s1: Sample, samples: Sample[], before: any, after: any, welcome: number[], fails: string[]) {
  const ticks = s1.m.tick.ticks - s0.m.tick.ticks, over = s1.m.tick.overruns - s0.m.tick.overruns, secs = (s1.at - s0.at) / 1000;
  const errs = (s1.health.errors || 0) - (s0.health.errors || 0);
  const tickAvg = (() => { const sys = (s: Sample) => s.m.tick.window; return sys(s1).avg; })();
  const p99s = samples.map(s => s.m.tick.window.p99), avgs = samples.map(s => s.m.tick.window.avg);
  const cmdP99 = s1.m.commands.window.p99, save = samples.reduce((a, s) => ({ depth: Math.max(a.depth, s.m.saveQueue.depth), age: Math.max(a.age, s.m.saveQueue.oldestAgeMs) }), { depth: 0, age: 0 });
  const failed = s1.m.saveQueue.failed - s0.m.saveQueue.failed, slow = s1.m.net.slowConsumers - s0.m.net.slowConsumers;
  const d = tallyDelta(before, after);
  const out: any = {
    name, bots: s1.bots, connectedAtEnd: s1.connected, seconds: +secs.toFixed(1), ticks, ticksPerSecond: +(ticks / secs).toFixed(1),
    tick: { avgMs: tickAvg, p95Ms: s1.m.tick.window.p95, p99Ms: s1.m.tick.window.p99, maxMs: s1.m.tick.window.max, worstSampleP99Ms: Math.max(...p99s), worstSampleAvgMs: Math.max(...avgs), overruns: over, overrunShare: +(ticks ? over / ticks : 0).toFixed(4), lateness: s1.m.tick.lateness },
    systemsMsPerTick: Object.fromEntries(Object.entries(s1.m.tick.systems || {}).filter(([k]) => !k.includes(':')).map(([k, v]: any) => [k, v.msPerTick])),
    commands: { p50Ms: s1.m.commands.window.p50, p99Ms: cmdP99, maxMs: s1.m.commands.window.max, rejects: s1.m.commands.rejects },
    saveQueue: { maxDepth: save.depth, maxOldestAgeMs: save.age, completed: s1.m.saveQueue.completed - s0.m.saveQueue.completed, failed, runP99Ms: s1.m.saveQueue.runMs.p99 },
    db: { p99Ms: s1.m.db.latency.p99, slow: s1.m.db.slow - s0.m.db.slow, errors: s1.m.db.errors - s0.m.db.errors, pool: s1.m.db.pool },
    net: { kBOutPerSecond: +((s1.m.net.bytesOut - s0.m.net.bytesOut) / secs / 1024).toFixed(1), kBInPerSecond: +((s1.m.net.bytesIn - s0.m.net.bytesIn) / secs / 1024).toFixed(1), slowConsumers: slow, realtime: s1.m.realtime },
    memory: s1.m.memory, eventLoop: s1.m.eventLoop, cpu: s1.m.cpu, gc: s1.m.gc,
    welcomeMs: { n: welcome.length, p50: pct(welcome, .5), p95: pct(welcome, .95), max: Math.max(0, ...welcome) },
    worldErrors: errs, bots_: d,
    suspicion: s1.m.suspicion ? { flags: s1.m.suspicion.flags, bySignal: s1.m.suspicion.bySignal } : null,   // PL-03-06: since the server started
  };
  const f = (s: string) => fails.push(`${name}: ${s}`);
  if (errs) f(`${errs} world system errors`);
  if (out.suspicion && out.suspicion.flags) f(`suspicious-activity flags on ordinary bots (false positives): ${JSON.stringify(out.suspicion.bySignal)}`);   // PL-03-06 acceptance
  if (s1.connected < s1.bots - (after.reconnects - before.reconnects > 0 ? Math.ceil(s1.bots * 0.05) : 0)) f(`only ${s1.connected} of ${s1.bots} bots connected at the end`);
  if (d.closed) f(`${d.closed} bots were disconnected by the server`);
  if (failed) f(`${failed} save jobs failed`);
  if (slow) f(`${slow} connections closed as slow consumers`);
  if (tickAvg > LIMITS.avgMs) f(`tick avg ${tickAvg} ms > ${LIMITS.avgMs} ms`);
  if (out.tick.p99Ms > LIMITS.p99Ms) f(`tick p99 ${out.tick.p99Ms} ms > ${LIMITS.p99Ms} ms`);
  if (out.tick.overrunShare > LIMITS.overrunShare) f(`${over} of ${ticks} ticks over budget (${(out.tick.overrunShare * 100).toFixed(2)} %)`);
  if (cmdP99 > LIMITS.cmdP99Ms) f(`command p99 ${cmdP99} ms > ${LIMITS.cmdP99Ms} ms`);
  if (save.depth > LIMITS.saveDepth) f(`save queue ${save.depth} deep`);
  if (save.age > LIMITS.saveAgeMs) f(`a save waited ${save.age} ms`);
  if (out.welcomeMs.p95 > LIMITS.welcomeP95Ms) f(`welcome p95 ${out.welcomeMs.p95} ms > ${LIMITS.welcomeP95Ms} ms`);
  const protoErrs = Object.entries(d.errors || {}).filter(([, n]) => (n as number) > 0); if (protoErrs.length) f(`protocol errors ${JSON.stringify(Object.fromEntries(protoErrs))}`);
  return out;
}

/* ---------- the run ---------- */
(async () => {
  const tg = process.env.SERVER_URL ? await external() : await inProcess();
  log(`target ${tg.base} (${process.env.SERVER_URL ? 'external' : 'in-process'}); mode ${O.mode}; seed ${O.seed}`);
  const pop = new Population(tg, { seed: O.seed, mix });
  const fails: string[] = []; const windows: any[] = []; const series: any[] = [];
  const keep = (s: Sample) => series.push({ t: Math.round((s.at - t0) / 1000), bots: s.bots, connected: s.connected, tickAvg: s.m.tick.window.avg, tickP99: s.m.tick.window.p99, overruns: s.m.tick.overruns,
    rssMB: s.m.memory.rssMB, heapMB: s.m.memory.heapUsedMB, saveDepth: s.m.saveQueue.depth, cmdP99: s.m.commands.window.p99, dbP99: s.m.db.latency.p99, errors: s.health.errors });
  try {
    const stages = O.mode === 'ramp' ? O.stages : [O.bots];
    const holdS = O.mode === 'ramp' ? O.stageSeconds : O.hours * 3600;
    const every = O.mode === 'ramp' ? Math.min(10, O.stageSeconds) : O.sampleSeconds;
    for (const n of stages) {
      const w0 = pop.t.welcomeMs.length; const g0 = Date.now();
      await pop.grow(n);
      log(`${n} bots in ${((Date.now() - g0) / 1000).toFixed(1)} s (${JSON.stringify(pop.roles())}); settling ${O.settleSeconds} s`);
      await sleep(O.settleSeconds * 1000);
      const before = tallyCopy(pop.t); const s0 = await sample(tg, pop); keep(s0); const samples: Sample[] = [s0];
      const end = Date.now() + holdS * 1000;
      while (Date.now() < end) {
        await sleep(Math.min(every * 1000, Math.max(0, end - Date.now())));
        const s = await sample(tg, pop); samples.push(s); keep(s);
        if (O.mode === 'soak') log(`${s.connected}/${s.bots} on; tick avg ${s.m.tick.window.avg} p99 ${s.m.tick.window.p99} ms; rss ${s.m.memory.rssMB} MB; save depth ${s.m.saveQueue.depth}; errors ${s.health.errors}`);
      }
      const s1 = samples[samples.length - 1];
      const w = judge(O.mode === 'ramp' ? `stage ${n}` : `soak ${n} × ${O.hours} h`, s0, s1, samples, before, tallyCopy(pop.t), pop.t.welcomeMs.slice(w0), fails);
      windows.push(w);
      log(`${w.name}: tick avg ${w.tick.avgMs} p99 ${w.tick.p99Ms} max ${w.tick.maxMs} ms, overruns ${w.tick.overruns}/${w.ticks}; cmd p99 ${w.commands.p99Ms} ms; save depth ≤ ${w.saveQueue.maxDepth}; ${w.net.kBOutPerSecond} kB/s out; rss ${w.memory.rssMB} MB`);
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
  await pop.stop();
  const report = { mp: 'MP-10-01', mode: O.mode, seed: O.seed, target: process.env.SERVER_URL ? 'external' : 'in-process', limits: LIMITS, mix, roles: pop.roles(),
    node: process.version, cpus: require('node:os').cpus().length, cpuModel: require('node:os').cpus()[0]?.model, startedAt: new Date(t0).toISOString(), seconds: Math.round((Date.now() - t0) / 1000),
    windows, tally: { ...tallyCopy(pop.t), closed: pop.t.closed.slice(0, 20) }, series, ok: !fails.length, fails };
  if (O.report) { fs.mkdirSync(path.dirname(path.resolve(O.report)), { recursive: true }); fs.writeFileSync(O.report, JSON.stringify(report, null, 2)); log('report ' + O.report); }
  else console.log(JSON.stringify({ ...report, series: `${series.length} samples (use --report to keep them)` }, null, 2));
  await tg.close();
  if (fails.length) { console.error('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('ALL PASS'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
