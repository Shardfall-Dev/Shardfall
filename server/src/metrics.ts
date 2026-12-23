/* Server health metrics (MP-03-02): lightweight, in-process, no collector. One Metrics object per server holds
     - tick duration and tick lateness (rolling window of the last WINDOW ticks: avg / p50 / p95 / p99 / max, overruns),
     - time per world system (World.guard times every guarded part),
     - event-loop delay (perf_hooks.monitorEventLoopDelay), GC pauses (PerformanceObserver 'gc'), memory,
     - command latency (receipt to handled, per message type), reject reasons by code,
     - bytes and messages in and out, and per connection (gauge from the gateway), send-queue depth,
     - database query latency (pool.query and transaction clients), pool occupancy.
   It is read through snapshot() (GET /api/metrics, the load test) and summary() (the periodic structured log line).
   Recording costs a few hundred nanoseconds; nothing here touches game state or saves. */
import { integrityInfo } from './world/integrity';
import { commitStats } from './db/pool';
import { hostSpeed } from './hostspeed';
import { monitorEventLoopDelay, PerformanceObserver, performance, constants, type IntervalHistogram } from 'node:perf_hooks';

const WINDOW = 2400;   // 2 minutes of 50 ms ticks

/* a rolling window of samples with percentile readout (the sort happens only when a snapshot is taken) */
export class Ring {
  private a: Float64Array; private n = 0; private i = 0;
  constructor(private cap = WINDOW) { this.a = new Float64Array(cap); }
  add(v: number) { this.a[this.i] = v; this.i = (this.i + 1) % this.cap; if (this.n < this.cap) this.n++; }
  get count() { return this.n; }
  stats() {
    const n = this.n; if (!n) return { n: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0 };
    const s = Array.from(this.a.subarray(0, n)).sort((x, y) => x - y); let sum = 0; for (const v of s) sum += v;
    const q = (p: number) => s[Math.min(n - 1, Math.floor(p * n))];
    return { n, avg: r3(sum / n), p50: r3(q(.5)), p95: r3(q(.95)), p99: r3(q(.99)), max: r3(s[n - 1]) };
  }
  /* share of samples above a limit */
  over(limit: number) { let k = 0; for (let j = 0; j < this.n; j++) if (this.a[j] > limit) k++; return this.n ? k / this.n : 0; }
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const LOOP_RES_MS = 10;   // the loop-delay histogram samples a 10 ms timer and reports interval lengths, so an idle loop reads about 10 ms; the delay is what is above that
const ms = (ns: number) => r3(Math.max(0, ns / 1e6 - LOOP_RES_MS));

/* max: since the start; cur/prev: the largest single call in this minute of ticks and the one before (recentMaxMs = the larger of the two),
   so a soak sees when a system's worst call grows instead of one all-time number */
interface Acc { n: number; total: number; max: number; cur: number; prev: number }
const bump = (m: Map<string, Acc>, k: string, v: number) => { let e = m.get(k); if (!e) m.set(k, e = { n: 0, total: 0, max: 0, cur: 0, prev: 0 }); e.n++; e.total += v; if (v > e.max) e.max = v; if (v > e.cur) e.cur = v; };
const accOut = (m: Map<string, Acc>, perTick = 0) => { const o: Record<string, { calls: number; totalMs: number; avgMs: number; maxMs: number; recentMaxMs: number; msPerTick?: number }> = {}; for (const [k, e] of m) o[k] = { calls: e.n, totalMs: r3(e.total), avgMs: r3(e.total / e.n), maxMs: r3(e.max), recentMaxMs: r3(Math.max(e.cur, e.prev)), ...(perTick ? { msPerTick: r3(e.total / perTick) } : {}) }; return o; };
const RECENT_TICKS = 1200;   // one minute of 50 ms ticks: the recent-max buckets turn over this often

export class Metrics {
  readonly startedAt = Date.now();
  tickMs = new Ring(); lateMs = new Ring(); cmdMs = new Ring(); dbMs = new Ring();
  ticks = 0; overruns = 0; maxTickMs = 0; tickBudgetMs = 50;
  private systems = new Map<string, Acc>(); private commands = new Map<string, Acc>();
  rejects: Record<string, number> = {};
  /* the gateway's ordered save queue: jobs waiting or running (depth, oldest age), time waited before starting, time running */
  private saves = new Map<number, number>(); private saveSeq = 0; saveWaitMs = new Ring(); saveRunMs = new Ring(); saveDone = 0; saveFailed = 0;
  /* a job joins the queue; the returned function wraps it: it notes when it starts, how long it ran and whether it failed */
  saveJob<T>(job: () => Promise<T>): () => Promise<T> {
    const id = ++this.saveSeq, t0 = performance.now(); this.saves.set(id, t0);
    return async () => {
      const t1 = performance.now(); this.saveWaitMs.add(t1 - t0);
      try { const r = await job(); this.saveDone++; return r; } catch (e) { this.saveFailed++; throw e; } finally { this.saveRunMs.add(performance.now() - t1); this.saves.delete(id); }
    };
  }
  bytesIn = 0; bytesOut = 0; msgsIn = 0; msgsOut = 0; slowConsumers = 0;
  db = { queries: 0, errors: 0, slow: 0, slowMs: 250 };
  private gc = { count: 0, totalMs: 0, maxMs: 0, major: 0 };
  private loop: IntervalHistogram | null = null; private gcObs: PerformanceObserver | null = null;
  private gauges = new Map<string, () => unknown>();
  private cpu0 = process.cpuUsage(); private cpuAt = performance.now();

  /* start the sensors that need a handle (event-loop histogram, GC observer); stop() releases them */
  start() {
    if (!this.loop) { this.loop = monitorEventLoopDelay({ resolution: LOOP_RES_MS }); this.loop.enable(); }
    if (!this.gcObs) {
      try {
        this.gcObs = new PerformanceObserver(list => { for (const e of list.getEntries() as any[]) { const d = e.duration, kind = e.detail?.kind ?? e.kind; this.gc.count++; this.gc.totalMs += d; if (d > this.gc.maxMs) this.gc.maxMs = d; if (kind === constants.NODE_PERFORMANCE_GC_MAJOR) this.gc.major++; } });
        this.gcObs.observe({ entryTypes: ['gc'] });
      } catch { this.gcObs = null; }
    }
    return this;
  }
  stop() { if (this.loop) { this.loop.disable(); this.loop = null; } if (this.gcObs) { this.gcObs.disconnect(); this.gcObs = null; } }

  /* world loop: called once per tick with the step's duration and how late the tick started against its schedule */
  tick(dt: number, late: number) { if (this.ticks % RECENT_TICKS === 0) for (const m of [this.systems, this.commands]) for (const e of m.values()) { e.prev = e.cur; e.cur = 0; } this.ticks++; this.tickMs.add(dt); this.lateMs.add(late); if (dt > this.maxTickMs) this.maxTickMs = dt; if (dt > this.tickBudgetMs) this.overruns++; }
  system(where: string, dt: number) { bump(this.systems, where, dt); }
  /* a message from a client was handled (receipt to the handler returning; hello includes its database reads) */
  command(type: string, dt: number) { this.cmdMs.add(dt); bump(this.commands, type, dt); }
  reject(code: string) { if (!(code in this.rejects) && Object.keys(this.rejects).length >= 64) code = 'other'; this.rejects[code] = (this.rejects[code] || 0) + 1; }
  in(bytes: number) { this.bytesIn += bytes; this.msgsIn++; }
  out(bytes: number) { this.bytesOut += bytes; this.msgsOut++; }
  gauge(name: string, fn: () => unknown) { this.gauges.set(name, fn); }

  /* time every query of a pg pool (and of the clients it hands out for transactions) */
  watchDb(pool: any) {
    if (!pool || pool.__metrics) return; pool.__metrics = true;
    const wrap = (target: any) => {
      const orig = target.query.bind(target);
      target.query = (...args: any[]) => {
        const t0 = performance.now(); const done = (err: boolean) => { const dt = performance.now() - t0; this.dbMs.add(dt); this.db.queries++; if (err) this.db.errors++; if (dt > this.db.slowMs) this.db.slow++; };
        const r = orig(...args);
        if (r && typeof r.then === 'function') return r.then((v: any) => { done(false); return v; }, (e: any) => { done(true); throw e; });
        return r;   // callback style: not used by this server
      };
    };
    wrap(pool);
    if (typeof pool.on === 'function') pool.on('connect', (client: any) => { if (!client.__metrics) { client.__metrics = true; wrap(client); } });
    this.gauges.set('dbPool', () => ({ total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount }));
  }

  snapshot() {
    const mem = process.memoryUsage(), now = performance.now(), cpu = process.cpuUsage(this.cpu0), wall = (now - this.cpuAt) * 1000;
    const loop = this.loop; const g: Record<string, unknown> = {}; for (const [k, fn] of this.gauges) { try { g[k] = fn(); } catch { /* a gauge never breaks the endpoint */ } }
    const win = this.tickMs.count || 1; const dbPool = g.dbPool; delete g.dbPool; void dbPool;
    return {
      uptimeS: Math.round((Date.now() - this.startedAt) / 1000),
      tick: { budgetMs: this.tickBudgetMs, ticks: this.ticks, overruns: this.overruns, overrunShare: r3(this.ticks ? this.overruns / this.ticks : 0), maxMs: r3(this.maxTickMs),
        windowOverrunShare: r3(this.tickMs.over(this.tickBudgetMs)), window: this.tickMs.stats(), lateness: this.lateMs.stats(), systems: accOut(this.systems, Math.max(1, this.ticks)), windowTicks: win },
      eventLoop: loop ? { p50Ms: ms(loop.percentile(50)), p95Ms: ms(loop.percentile(95)), p99Ms: ms(loop.percentile(99)), maxMs: ms(loop.max), meanMs: ms(loop.mean) } : null,
      gc: { count: this.gc.count, major: this.gc.major, totalMs: r3(this.gc.totalMs), maxMs: r3(this.gc.maxMs) },
      memory: { rssMB: Math.round(mem.rss / 1048576), heapUsedMB: Math.round(mem.heapUsed / 1048576), heapTotalMB: Math.round(mem.heapTotal / 1048576), externalMB: Math.round(mem.external / 1048576) },
      host: hostSpeed(),
      cpu: { share: r3((cpu.user + cpu.system) / Math.max(1, wall)) },
      commands: { window: this.cmdMs.stats(), byType: accOut(this.commands), rejects: { ...this.rejects } },
      saveQueue: (() => { let oldest = 0; const now = performance.now(); for (const t of this.saves.values()) { oldest = now - t; break; } return { depth: this.saves.size, oldestAgeMs: r3(oldest), completed: this.saveDone, failed: this.saveFailed, waitMs: this.saveWaitMs.stats(), runMs: this.saveRunMs.stats() }; })(),
      net: { bytesIn: this.bytesIn, bytesOut: this.bytesOut, msgsIn: this.msgsIn, msgsOut: this.msgsOut, slowConsumers: this.slowConsumers },
      db: { queries: this.db.queries, errors: this.db.errors, slow: this.db.slow, slowOverMs: this.db.slowMs, latency: this.dbMs.stats(), pool: dbPool ?? null, commits: { ...commitStats } },   // lost COMMIT answers: recovered (committed after all), aborted, unknown
      integrity: integrityInfo(),   // MP-02-05: stored items quarantined at load (by reason), duplicate item ids reissued
      ...g,
    };
  }

  /* the one-line digest that goes into the structured log every METRICS_LOG_SECONDS */
  summary() {
    const s = this.snapshot() as any, net = s.realtime || {};
    return { uptimeS: s.uptimeS, ticks: s.tick.ticks, tickAvgMs: s.tick.window.avg, tickP95Ms: s.tick.window.p95, tickP99Ms: s.tick.window.p99, tickMaxMs: s.tick.maxMs, overruns: s.tick.overruns,
      lateP99Ms: s.tick.lateness.p99, loopP99Ms: s.eventLoop?.p99Ms ?? null, loopMaxMs: s.eventLoop?.maxMs ?? null, gcMs: s.gc.totalMs, gcMajor: s.gc.major, rssMB: s.memory.rssMB, heapMB: s.memory.heapUsedMB, hostComputeMs: s.host.computeMs, hostMemoryMs: s.host.memoryMs,
      cmdP99Ms: s.commands.window.p99, dbP95Ms: s.db.latency.p95, dbP99Ms: s.db.latency.p99, dbErrors: s.db.errors, connections: net.connections ?? null, outboxMaxKB: net.outboxMaxKB ?? null, saveDepth: s.saveQueue.depth, saveOldestMs: s.saveQueue.oldestAgeMs, saveWaitP99Ms: s.saveQueue.waitMs.p99,
      kBOut: Math.round(s.net.bytesOut / 1024), kBIn: Math.round(s.net.bytesIn / 1024), rejects: s.commands.rejects };
  }

  /* reset the loop-delay histogram (done after each log line, so its percentiles describe the last interval, not all time) */
  resetWindow() { if (this.loop) this.loop.reset(); }
}
