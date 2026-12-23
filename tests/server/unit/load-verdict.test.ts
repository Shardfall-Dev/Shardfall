/* QA audit 2026-12-17 (docs/qa/2026-12-17-load-verdict-audit.md, LV01–LV09): the load runner's verdicts must fail closed.
   Negative controls feed the window judge (tests/server/load/verdict.ts) and the 24 h joiner (tests/server/load/soak-join.js)
   made-up samples that a real server should never pass with; a clean window and a clean day are the positive controls. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs = require('node:fs');
import os = require('node:os');
import path = require('node:path');
import cp = require('node:child_process');
import { judge, workload, suspicionFlags, type Sample, type Limits } from '../load/verdict';
const J = require('../load/soak-join.js');

const ROOT = path.join(__dirname, '..', '..', '..');
const L: Limits = { avgMs: 15, p99Ms: 40, overrunShare: .01, cmdP99Ms: 250, saveDepth: 200, saveAgeMs: 15000, welcomeP95Ms: 5000, minTickRate: 19.5, ackMaxMs: 15000, dbErrors: 0 };

/* a sample at t ms of a healthy 200-bot run, ticks at 20 a second, commands and saves going */
function mk(t: number, o: { ticks?: number; overruns?: number; p99?: number; avg?: number; cmd?: number; connected?: number; calls?: number; ackMax?: number; dbErrors?: number; health?: any; uptimeS?: number } = {}): Sample {
  const ticks = o.ticks ?? t / 50, calls = o.calls ?? Math.round(t / 10);
  return { at: t, bots: 200, connected: o.connected ?? 200, steady: { on: (o.connected ?? 200) - 12, of: 188 }, fly: null,
    health: o.health ?? { ok: true, errors: 0, tick: ticks },
    m: { uptimeS: o.uptimeS ?? 600 + t / 1000,
      tick: { ticks, overruns: o.overruns ?? 0, window: { n: 2400, avg: o.avg ?? 8, p95: 10, p99: o.p99 ?? 12, max: o.p99 ?? 12 }, lateness: { p99: 1 } },
      commands: { window: { n: 2400, p50: 1, p99: o.cmd ?? 5, max: o.cmd ?? 5 }, byType: { move: { calls } }, rejects: {} },
      saveQueue: { depth: 0, oldestAgeMs: 0, completed: t / 100, failed: 0, runMs: { p99: 3 } },
      db: { latency: { p99: 2 }, slow: 0, errors: o.dbErrors ?? 0, pool: null },
      net: { bytesIn: t, bytesOut: t * 10, slowConsumers: 0 },
      realtime: { counters: { valueSaved: t / 100, ackMsTotal: t / 10, ackMsMax: o.ackMax ?? 80 } },
      memory: { rssMB: 300, heapUsedMB: 120 } } };
}
const played = (n: number) => ({ engages: n, loots: n, ore: n, buys: n, saved: n, errors: {}, closed: 0, reconnects: 0 });
function run(samples: Sample[], before: any = played(0), after: any = played(50), grown?: any) {
  const fails: string[] = []; const out = judge('w', samples[0], samples[samples.length - 1], samples, before, after, [40, 60], fails, L, grown); return { fails, out };
}
const has = (fails: string[], re: RegExp) => assert.ok(fails.some(f => re.test(f)), `expected a failure matching ${re}, got ${JSON.stringify(fails)}`);

test('a clean window passes (positive control)', () => {
  const { fails, out } = run([mk(0), mk(60000), mk(120000)]);
  assert.deepEqual(fails, []); assert.equal(out.ticksPerSecond, 20); assert.ok(out.commands.handled > 0);
});
test('LV01: a breach in the middle of the window fails even when the end looks fine', () => {
  has(run([mk(0), mk(60000, { p99: 95, cmd: 900 }), mk(120000)]).fails, /tick p99 reached 95/);
  has(run([mk(0), mk(60000, { p99: 95, cmd: 900 }), mk(120000)]).fails, /command p99 reached 900/);
  has(run([mk(0), mk(60000, { avg: 22 }), mk(120000)]).fails, /tick avg reached 22/);
});
test('LV02: a stalled or starved world clock fails; no ticks at all fails', () => {
  has(run([mk(0), mk(60000, { ticks: 120 }), mk(120000, { ticks: 240 })]).fails, /ticks a second/);
  has(run([mk(0, { ticks: 0 }), mk(120000, { ticks: 0 })]).fails, /0\.00 ticks a second/);
});
test('LV03: counters that go back (a restart in the window) make the window invalid', () => {
  const r = run([mk(0, { ticks: 10000 }), mk(60000, { ticks: 11000 }), mk(120000, { ticks: 240 })]);
  has(r.fails, /counters went back/); has(r.fails, /ticks a second/);
});
test('LV04: bots never welcomed while the stage grew, or steady bots missing at the end, fail', () => {
  const grown = played(0), before = { ...played(0), errors: { no_welcome: 8 } }, after = { ...played(50), errors: { no_welcome: 8 }, reconnects: 1 };
  const r = run([mk(0, { connected: 192 }), mk(60000, { connected: 192 }), mk(120000, { connected: 192 })], before, after, grown);
  has(r.fails, /never welcomed since this stage began growing/); has(r.fails, /bots that are not churners connected/);
});
test('LV05: /api/health not ok (fenced, stalled) at any sample fails', () => {
  has(run([mk(0), mk(60000, { health: { ok: false, fenced: true, errors: 0 } }), mk(120000)]).fails, /health was not ok/);
});
test('LV06: database errors in the window fail', () => {
  has(run([mk(0), mk(120000, { dbErrors: 45 })]).fails, /45 database errors/);
});
test('LV07: a confirmed command answered a minute after its commit fails; an old maximum from before the window does not', () => {
  has(run([mk(0), mk(120000, { ackMax: 61000 })]).fails, /waited 61000 ms for its save/);
  assert.deepEqual(run([mk(0, { ackMax: 61000 }), mk(120000, { ackMax: 61000 })]).fails, []);
});
test('LV08: a window in which nothing was played is invalid', () => {
  has(run([mk(0, { calls: 0 }), mk(120000, { calls: 0 })]).fails, /handled no commands/);
  has(run([mk(0), mk(120000)], played(0), played(0)).fails, /did nothing that counts as play/);
});
test('missing telemetry is invalid, not a pass', () => {
  const s = mk(120000) as any; delete s.m.tick.window.p99; delete s.m.db;
  const r = run([mk(0), s]); has(r.fails, /INVALID: telemetry missing/); assert.equal(r.out.invalid, true);
});

/* ---------- the 24 h joiner (LV09) ---------- */
const H = 3.6e6, DAY0 = Date.UTC(2026, 11, 17);
function seg(i: number, o: { hours?: number; start?: number; bots?: number; connected?: number; build?: string; ticks0?: number; every?: number; healthOk?: (k: number) => boolean } = {}) {
  const hours = o.hours ?? (i === 5 ? 4 : 5), every = o.every ?? 60, n = Math.round(hours * 3600 / every) + 1, bots = o.bots ?? 50, ticks0 = o.ticks0 ?? (i - 1) * 5.1 * 72000;
  const series = Array.from({ length: n }, (_, k) => ({ t: 30 + k * every, bots, connected: o.connected ?? bots, steadyOn: (o.connected ?? bots) - 3, steadyOf: bots - 3, tickAvg: 8, tickP99: 20, overruns: 0,
    rssMB: 300, heapMB: 120, saveDepth: 0, saveAgeMs: 0, cmdP99: 5, dbP99: 2, errors: 0, ticks: ticks0 + k * every * 20, uptimeS: ticks0 / 20 + k * every, healthOk: o.healthOk ? o.healthOk(k) : true }));
  const r = { mp: 'MP-10-01', pl: 'PL-04', mode: 'soak', seed: 1, target: 'hosted', mixName: 'launch', asked: { bots, hours }, commit: 'abc', targetInfo: { host: 'anniabreen-test.fly.dev', release: { build: o.build ?? '0.316', rules: 'r1' } },
    limits: L, server: { machine: 'performance-1x 2048' }, startedAt: new Date(o.start ?? DAY0 + (i - 1) * 5.1 * H).toISOString(), seconds: hours * 3600 + 60,
    windows: [{ name: 'soak', bots, connectedAtEnd: bots, tick: { avgMs: 8, p99Ms: 20, overrunShare: 0 }, memory: { rssMB: 300 } }], series, ok: true, fails: [] as string[] };
  return { tag: 's' + i, r };
}
const day = () => [1, 2, 3, 4, 5].map(i => seg(i));
const L9 = J.limitsFrom({ JOIN_BOTS: '50' });
const jfails = (segs: any[]) => J.join(segs, L9).fails as string[];

test('a clean 24 h day passes (positive control)', () => {
  const r = J.join(day(), L9); assert.deepEqual(r.fails, []); assert.ok(r.stats.covered > 23.5, String(r.stats.covered));
});
test('LV09: the audit probe (five one-bot 60 s segments 6 h apart) fails, from the real joiner on disk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soak-join-negative-'));
  try {
    for (let i = 0; i < 5; i++) { const p = path.join(dir, 'run-s' + (i + 1)); fs.mkdirSync(p);
      fs.writeFileSync(path.join(p, 'load-staging-soak.json'), JSON.stringify({ startedAt: new Date(DAY0 + i * 6 * H).toISOString(), seconds: 60, ok: true, fails: [],
        windows: [{ bots: 200, connectedAtEnd: 1, tick: { avgMs: 7, p99Ms: 10, overrunShare: 0 }, memory: { rssMB: 100 } }], series: [0, 60].map(t => ({ t, connected: 1, rssMB: 100, heapMB: 50, tickAvg: 7 })) })); }
    const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tests/server/load/soak-join.js'), dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout); assert.match(r.stdout, /\*\*FAIL\*\*/); assert.doesNotMatch(r.stdout, /played 24\.0 h/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('LV09: segments missing, twice, out of order, or from another build fail', () => {
  has(jfails(day().slice(0, 4)), /segments missing: s5/);
  const d = day(); d[4] = { ...d[3] }; has(jfails(d), /segments reported twice: s4/);
  const b = day(); b[2] = seg(3, { build: '0.317' }); has(jfails(b), /build "0.317" differs/);
});
test('LV09: a failed segment with an empty fails list, bots short, or another bot count fails', () => {
  const d = day(); d[1].r.ok = false; has(jfails(d), /s2: the segment failed/);
  has(jfails([...day().slice(0, 2), seg(3, { connected: 1 }), ...day().slice(3)]), /bots missing/);
  has(jfails([...day().slice(0, 4), seg(5, { bots: 20 })]), /asked for 20 bots, the soak for 50/);
});
test('LV09: coverage is measured from close, healthy, full samples, not first to last timestamp', () => {
  const sparse = [1, 2, 3, 4, 5].map(i => seg(i, { every: 1800 })); has(jfails(sparse), /without a sample/); has(jfails(sparse), /played 0\.00 h/);
  const sick = [1, 2, 3, 4, 5].map(i => seg(i, { healthOk: k => k % 2 === 0 })); has(jfails(sick), /health not ok/); has(jfails(sick), /played 0\.00 h/);
  const holes = [1, 2, 3, 4, 5].map(i => seg(i, { start: DAY0 + (i - 1) * 6 * H })); has(jfails(holes), /min without bots between s1 and s2/);
});
test('LV09: a restart between or inside segments (counters going back) fails', () => {
  has(jfails([...day().slice(0, 3), seg(4, { ticks0: 0 }), seg(5)]), /s4 sample 0: the server restarted/);
});
test('LV09: missing or non-numeric sample fields fail', () => {
  const d = day(); (d[0].r.series[5] as any).tickP99 = null; (d[1].r as any).startedAt = 'yesterday'; const f = jfails(d);
  has(f, /s1 sample 5: tickP99 missing/); has(f, /startedAt missing or not a date/);
});
test('LV09: a restart seen only in uptime (counters restored from elsewhere) fails', () => {
  const d = day(); for (const p of d[3].r.series as any[]) p.uptimeS -= 4 * 3600; has(jfails(d), /s4 sample 0: the server restarted/);
});

/* ---------- LV11: a workload that decays into refusals is seen ---------- */
const worked = (t: number, crafterDone: number, minerDone: number) => ({ ...mk(t), work: { crafter: { tries: t / 1000, done: crafterDone, refused: t / 2000 }, miner: { tries: t / 1000, done: minerDone, refused: 0 }, walker: { tries: 0, done: 0, refused: 0 } } });
test('LV11: a working role that keeps trying but gets nothing confirmed late in the window is named, and fails with failIdleRoles', () => {
  const ss = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => worked(k * 15000, Math.min(k, 4) * 3, k * 5));   // crafters stop succeeding half way, miners keep going
  const w = workload(ss)!; assert.deepEqual(w.idleInLastQuarter, ['crafter']); assert.equal(w.roles.crafter.doneLastQuarter, 0); assert.ok(w.roles.miner.doneLastQuarter > 0);
  const fails: string[] = []; judge('w', ss[0], ss[8], ss, played(0), played(50), [40], fails, L); assert.deepEqual(fails, []);   // report only by default
  const strict: string[] = []; judge('w', ss[0], ss[8], ss, played(0), played(50), [40], strict, { ...L, failIdleRoles: true }); has(strict, /nothing confirmed in the last quarter.*crafter/);
  const gaveUp = [0, 1, 2, 3, 4].map(k => ({ ...mk(k * 15000), work: { pvp: { tries: Math.min(k, 2), done: Math.min(k, 2) * 4, refused: 0 } } }));
  assert.deepEqual(workload(gaveUp)!.idleInLastQuarter, ['pvp']);   // stopped trying altogether
});

/* PR B of the 24 h staging soak (run 50067276536): every hosted bot connects from the one runner address, so accounts_per_ip flags the
   runner. Set aside for a hosted target only; every other signal, and every signal on a local target, still fails the window */
test('suspicion: accounts_per_ip is set aside for a hosted target only; anything else still fails (fails closed)', () => {
  const withSus = (sus: any) => { const ss = [mk(0), mk(60000), mk(120000)]; ss[2].m.suspicion = sus; return ss; };
  const go = (sus: any, hosted: boolean) => { const fails: string[] = []; const ss = withSus(sus); judge('w', ss[0], ss[2], ss, played(0), played(50), [40], fails, { ...L, hosted }); return fails; };
  const runner = { flags: 1, bySignal: { accounts_per_ip: 1 } };
  assert.deepEqual(go(runner, true), []);                                                   // the staging soak's one flag: the runner's address
  has(go(runner, false), /suspicious-activity flags.*accounts_per_ip/);                     // local or in-process: still a failure
  has(go({ flags: 3, bySignal: { accounts_per_ip: 1, gold_gain: 2 } }, true), /suspicious-activity flags.*gold_gain/);   // other signals still fail hosted
  has(go({ flags: 2, bySignal: { accounts_per_ip: 1 } }, true), /suspicious-activity flags/);   // flags the signals do not explain: fail
  has(go({ flags: 1 }, true), /suspicious-activity flags/);                                // no per-signal counts: cannot tell, fail
  assert.equal(suspicionFlags({ flags: 1, bySignal: { accounts_per_ip: 1 } }, true).flags, 0);
  assert.equal(suspicionFlags({ flags: 1, bySignal: { accounts_per_ip: 1 } }, false).flags, 1);
  // anticheat audit 2026-12-18: bots are scripts on timers, so the script detectors flagging them is the detector working
  const bots = { flags: 2, bySignal: { machine_cadence: 1, marathon: 1 } };
  assert.deepEqual(go(bots, false), []); assert.deepEqual(go(bots, true), []);
  has(go({ flags: 3, bySignal: { machine_cadence: 2, skill_gain: 1 } }, false), /suspicious-activity flags.*skill_gain/);   // every other signal still fails
  has(go({ flags: 3, bySignal: { machine_cadence: 2 } }, false), /suspicious-activity flags/);   // unexplained flags still fail
});
test('closes: a line cut with no frame (1006) that the bots recover from does not blame the server; a closed frame does', () => {
  const s = [mk(0), mk(60000), mk(120000)];
  const cut = run(s, played(0), { ...played(50), closed: 5, closedServer: 0, drops: 5, dropReconnects: 5 });
  assert.deepEqual(cut.fails, []); assert.deepEqual(cut.out.drops, { n: 5, cameBack: 5 });
  has(run(s, played(0), { ...played(50), closed: 5, closedServer: 2, drops: 3, dropReconnects: 3 }).fails, /2 bots were disconnected by the server/);
  has(run(s, played(0), { ...played(50), closed: 3 }).fails, /3 bots were disconnected by the server/);   // an older tally has no split: every close counts
});

/* 2026-12-19 (200-player send cost): a window's per-system ms a tick are measured over that window, beside tick.avgMs. Before, they were
   msPerTick, the average since the server started (login ramp, idle time), so a steady tick looked larger than its systems. */
test('systems ms a tick are measured over the window, not since the server started', () => {
  const at = (t: number, send: number, move: number) => { const s = mk(t); (s.m.tick as any).systems = { send: { totalMs: send, msPerTick: 0.1 }, move: { totalMs: move, msPerTick: 0.1 }, 'cmd:say': { totalMs: 99 } }; return s; };
  const a = at(0, 1000, 500), b = at(60000, 1000 + 1200 * 5, 500), c = at(120000, 1000 + 2400 * 5, 500 + 2400);
  const { out } = run([a, b, c]);
  assert.deepEqual(out.systemsMsPerTick, { send: 5, move: 1 });   // 2 400 ticks: (13 000 − 1 000) / 2 400 and (2 900 − 500) / 2 400; command timings left out
});

test('PL-04: the window is judged on every sample, not on its last two minutes; the last stays on record', () => {
  const { fails, out } = run([mk(0), mk(60000, { avg: 20, p99: 50 }), mk(120000, { avg: 20, p99: 50 }), mk(180000, { avg: 10, p99: 20 })]);
  assert.equal(out.tick.avgMs, 16.667); assert.equal(out.tick.lastAvgMs, 10); assert.equal(out.tick.p99Ms, 40); assert.equal(out.tick.lastP99Ms, 20);
  assert.equal(out.tick.samplesOverP99, 2); assert.equal(out.tick.samples, 3);
  has(fails, /tick avg 16.667 ms > 15 ms over the window/); has(fails, /tick p99 reached 50 ms in the window .*2 of 3 samples over/);
});
