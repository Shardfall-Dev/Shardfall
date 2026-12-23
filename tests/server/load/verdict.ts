/* The load runner's verdict on one measured window (tests/server/load/soak.ts), kept apart from the runner so the negative
   controls in tests/server/unit/load-verdict.test.ts can feed it made-up samples (QA audit 2026-12-17, LV01–LV08).
   It fails closed: a window whose telemetry is missing, whose counters went backwards (the server restarted), whose clock stalled
   or that did no work is a FAIL, never a pass by default. Limits come from the runner (flags / env, docs/server/LOAD_POPULATION.md). */

export interface Sample {
  at: number; bots: number; connected: number; m: any; health: any; fly: Record<string, number | null> | null;
  sys?: { per: Record<string, number>; max: Record<string, number> };   // soak.ts: systems ms a tick since the previous sample and their recent worst call
  /* bots that must be on: every bot but churners (who are between logins for a few seconds every minute or two) */
  steady?: { on: number; of: number };
  /* QA audit LV11: per role, cumulative since the run began: messages that were work, outcomes the server confirmed, refusals */
  work?: Record<string, { tries: number; done: number; refused: number }>;
}
export interface Limits {
  avgMs: number; p99Ms: number; overrunShare: number; cmdP99Ms: number; saveDepth: number; saveAgeMs: number; welcomeP95Ms: number;
  minTickRate: number;   // ticks a second over the window (the world runs 20; a stalled or starved clock is not a pass)
  ackMaxMs: number;      // a confirmed-value command answered 'saved' this long after it arrived (the save queue's 15 s ceiling)
  dbErrors: number;      // database errors in the window (0: this runner plans no database faults)
  failIdleRoles?: boolean;   // a working role that confirmed nothing in the window's last quarter fails it (off by default: report only)
  /* a hosted target (staging): every bot connects from the one runner address, so the accounts-per-address signal fires on the
     runner itself, not on the bots' play. Only that signal is set aside, only here; it is still reported */
  hosted?: boolean;
}
/* the suspicious-activity signals a window is not judged on for a hosted target (one runner address plays every bot) */
export const HOSTED_RUNNER_SIGNALS = ['accounts_per_ip'];
/* the signals that look for scripts and round-the-clock play (anticheat audit 2026-12-18): load bots ARE scripts on timers that play
   for hours, so on them these flags are the detector working, not a false positive. Set aside on every target (kept in the report). */
export const BOT_PATTERN_SIGNALS = ['machine_cadence', 'marathon'];
export function suspicionFlags(sus: { flags?: number; bySignal?: Record<string, number> } | null | undefined, hosted: boolean) {
  if (!sus || !sus.flags) return { flags: 0, bySignal: {} as Record<string, number> };
  const by = sus.bySignal && typeof sus.bySignal === 'object' ? sus.bySignal : null;
  if (!by) return { flags: sus.flags, bySignal: {} };
  const aside = hosted ? HOSTED_RUNNER_SIGNALS.concat(BOT_PATTERN_SIGNALS) : BOT_PATTERN_SIGNALS;
  const kept = Object.fromEntries(Object.entries(by).filter(([k, n]) => !aside.includes(k) && (n as number) > 0));
  const known = Object.values(by).reduce((a, n) => a + (+n || 0), 0);
  /* flags the per-signal counts do not explain are kept too (they could be anything) */
  const rest = Object.values(kept).reduce((a, n) => a + (n as number), 0) + Math.max(0, sus.flags - known);
  return { flags: rest, bySignal: kept };
}
/* roles whose work the server confirms (walkers, talkers and churners only move, speak and log in) */
export const WORKING_ROLES = ['hunter', 'miner', 'trader', 'banker', 'crafter', 'mage', 'tamer', 'thief', 'pvp',
  'duelist', 'raider', 'petfighter', 'gatherer', 'estate', 'deckhand', 'artisan'];   // GA2 roles: their work is confirmed too (gameplay audit II item 5)

/* per role over the window: tries, confirmed, refused, and confirmed in the first and last quarter (LV11: a workload that decays into
   refusals and no-ops while the server stays green) */
export function workload(samples: Sample[]) {
  const ws = samples.filter(s => s.work); if (ws.length < 2) return null;
  const at = (s: Sample, r: string) => (s.work && s.work[r]) || { tries: 0, done: 0, refused: 0 };
  const q = Math.max(1, Math.floor((ws.length - 1) / 4)), a = ws[0], b = ws[ws.length - 1], aq = ws[q], bq = ws[ws.length - 1 - q];
  const roles = [...new Set(ws.flatMap(s => Object.keys(s.work || {})))].sort(), out: Record<string, any> = {}, idle: string[] = [];
  for (const r of roles) {
    const tries = at(b, r).tries - at(a, r).tries, done = at(b, r).done - at(a, r).done, refused = at(b, r).refused - at(a, r).refused;
    const firstQ = at(aq, r).done - at(a, r).done, lastQ = at(b, r).done - at(bq, r).done, lastTries = at(b, r).tries - at(bq, r).tries;
    out[r] = { tries, done, refused, doneFirstQuarter: firstQ, doneLastQuarter: lastQ, lastOverFirst: firstQ ? +(lastQ / firstQ).toFixed(2) : null };
    if (WORKING_ROLES.includes(r) && (lastTries > 0 || firstQ > 0) && lastQ === 0) idle.push(r);   // still trying, or gave up, and nothing confirmed
  }
  return { roles: out, idleInLastQuarter: idle };
}

export const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/* a window's ms a tick for each world system (GET /api/metrics tick.systems totals at both ends); a system first seen inside the window
   counts from 0; command timings (names with ':') are left out as before */
export function systemsOver(s0: Sample, s1: Sample, ticks: number): Record<string, number> {
  const a: any = (s0 && s0.m.tick.systems) || {}, b: any = s1.m.tick.systems || {}, out: Record<string, number> = {};
  for (const [k, v] of Object.entries<any>(b)) {
    if (k.includes(':') || !fin(v && v.totalMs)) continue;
    const ms = ticks > 0 ? (v.totalMs - (a[k] && fin(a[k].totalMs) ? a[k].totalMs : 0)) / ticks : 0;
    out[k] = +Math.max(0, ms).toFixed(3);
  }
  return out;
}
export function tallyDelta(a: any, b: any) {
  const o: any = {}; for (const k of Object.keys(b)) { if (typeof b[k] === 'number') o[k] = b[k] - (a[k] || 0); else if (b[k] && typeof b[k] === 'object') { o[k] = {}; for (const kk of Object.keys(b[k])) { const d = b[k][kk] - ((a[k] || {})[kk] || 0); if (d) o[k][kk] = d; } } }
  return o;
}
/* what the bots did that counts as play (messages alone are not: a bot that only walks into refusals still sends) */
const ACTS = ['engages', 'loots', 'strokes', 'ore', 'buys', 'sells', 'deposits', 'withdrawals', 'lines', 'crafted', 'casts', 'tamed', 'stolen', 'pvpBlows', 'bandages', 'saved', 'reconnects'];

/* the telemetry a window cannot be judged without; a missing one is named */
function missing(s: Sample): string[] {
  const m = s && s.m, w = m && m.tick && m.tick.window, need: [string, unknown][] = [
    ['at', s && s.at], ['tick.ticks', m && m.tick && m.tick.ticks], ['tick.overruns', m && m.tick && m.tick.overruns], ['tick.window.avg', w && w.avg], ['tick.window.p99', w && w.p99],
    ['commands.window.p99', m && m.commands && m.commands.window && m.commands.window.p99], ['saveQueue.depth', m && m.saveQueue && m.saveQueue.depth],
    ['saveQueue.oldestAgeMs', m && m.saveQueue && m.saveQueue.oldestAgeMs], ['saveQueue.failed', m && m.saveQueue && m.saveQueue.failed], ['db.errors', m && m.db && m.db.errors],
    ['net.slowConsumers', m && m.net && m.net.slowConsumers], ['health.errors', s && s.health && s.health.errors]];
  return need.filter(([, v]) => !fin(v)).map(([k]) => k);
}

/* one measured window: s0 its first sample, s1 its last, samples every sample in between (s0 and s1 included); before / after the bots'
   tallies at s0 and s1, grown the tally when this stage started growing (so errors while logging in count: LV04); welcome the
   login times of this stage. Pushes every failure into fails and returns the window's numbers for the report. */
export function judge(name: string, s0: Sample, s1: Sample, samples: Sample[], before: any, after: any, welcome: number[], fails: string[], L: Limits, grown?: any) {
  const f = (s: string) => fails.push(`${name}: ${s}`);
  const all = samples && samples.length ? samples : [s0, s1];
  const gaps = all.map((s, i) => [i, missing(s)] as const).filter(([, k]) => k.length);
  if (gaps.length) { f(`INVALID: telemetry missing or not a number (${gaps.slice(0, 3).map(([i, k]) => `sample ${i}: ${k.join(', ')}`).join('; ')})`); return { name, invalid: true, bots: s1 && s1.bots, connectedAtEnd: s1 && s1.connected }; }
  const ticks = s1.m.tick.ticks - s0.m.tick.ticks, over = s1.m.tick.overruns - s0.m.tick.overruns, secs = (s1.at - s0.at) / 1000;
  const errs = (s1.health.errors || 0) - (s0.health.errors || 0);
  const later = all.slice(1);   // s0's rolling window (the last 2 400 ticks) reaches back before this window began
  const p99s = later.map(s => s.m.tick.window.p99), avgs = later.map(s => s.m.tick.window.avg), cmdP99s = later.map(s => s.m.commands.window.p99);
  /* PL-04 (12-23): each sample's tick figures are the server's rolling window, about the last 2 minutes. The window is judged over all of
     its samples (their mean), plus its worst sample (below); the last sample alone is kept as lastAvgMs / lastP99Ms */
  const mean = (xs: number[]) => +(xs.reduce((a, x) => a + x, 0) / xs.length).toFixed(3);
  const tickAvg = avgs.length ? mean(avgs) : s1.m.tick.window.avg, tickP99 = p99s.length ? mean(p99s) : s1.m.tick.window.p99;
  const cmdP99 = s1.m.commands.window.p99, save = all.reduce((a, s) => ({ depth: Math.max(a.depth, s.m.saveQueue.depth), age: Math.max(a.age, s.m.saveQueue.oldestAgeMs) }), { depth: 0, age: 0 });
  const failed = s1.m.saveQueue.failed - s0.m.saveQueue.failed, slow = s1.m.net.slowConsumers - s0.m.net.slowConsumers, dbErrs = s1.m.db.errors - s0.m.db.errors;
  const rt0 = (s0.m.realtime && s0.m.realtime.counters) || null, rt1 = (s1.m.realtime && s1.m.realtime.counters) || null;
  const acked = rt1 && fin(rt1.valueSaved) ? rt1.valueSaved - ((rt0 && rt0.valueSaved) || 0) : null;
  const ack = rt1 && fin(rt1.ackMsMax) ? { maxSinceStartMs: rt1.ackMsMax, newMaxInWindow: rt1.ackMsMax > ((rt0 && rt0.ackMsMax) || 0), avgMs: acked && fin(rt1.ackMsTotal) ? +((rt1.ackMsTotal - ((rt0 && rt0.ackMsTotal) || 0)) / acked).toFixed(1) : null, acked } : null;
  const cmdsHandled = (s: Sample) => Object.values((s.m.commands && s.m.commands.byType) || {}).reduce((a: number, v: any) => a + (fin(v && v.calls) ? v.calls : 0), 0);
  const d = tallyDelta(before || {}, after || {});
  const acts = ACTS.reduce((a, k) => a + (fin(d[k]) && d[k] > 0 ? d[k] : 0), 0);
  const unhealthy = all.filter(s => s.health.ok === false || s.health.fenced);
  const out: any = {
    drops: { n: d.drops || 0, cameBack: d.dropReconnects || 0 },
    name, bots: s1.bots, connectedAtEnd: s1.connected, steadyAtEnd: s1.steady || null, seconds: +secs.toFixed(1), ticks, ticksPerSecond: secs > 0 ? +(ticks / secs).toFixed(2) : null,
    tick: { avgMs: tickAvg, p95Ms: s1.m.tick.window.p95, p99Ms: tickP99, maxMs: Math.max(...all.slice(all.length > 1 ? 1 : 0).map(s => s.m.tick.window.max)), worstSampleP99Ms: p99s.length ? Math.max(...p99s) : s1.m.tick.window.p99,
      lastAvgMs: s1.m.tick.window.avg, lastP99Ms: s1.m.tick.window.p99, samples: p99s.length, samplesOverP99: p99s.filter(x => x > L.p99Ms).length,
      worstSampleAvgMs: avgs.length ? Math.max(...avgs) : tickAvg, overruns: over, overrunShare: +(ticks > 0 ? over / ticks : 0).toFixed(4), lateness: s1.m.tick.lateness },
    /* each system's ms a tick over this window (its totals at the window's end less those at its start, over the window's ticks), so they
       sit beside tick.avgMs; before 2026-12-19 this was msPerTick, the average since the server started (login ramp and idle time in it),
       which made a steady 200-player tick look ~20 % larger than its systems ("time outside the systems") */
    systemsMsPerTick: systemsOver(s0, s1, ticks),
    commands: { p50Ms: s1.m.commands.window.p50, p99Ms: cmdP99, worstSampleP99Ms: cmdP99s.length ? Math.max(...cmdP99s) : cmdP99, maxMs: s1.m.commands.window.max, handled: cmdsHandled(s1) - cmdsHandled(s0), rejects: s1.m.commands.rejects },
    saveQueue: { maxDepth: save.depth, maxOldestAgeMs: save.age, completed: (s1.m.saveQueue.completed || 0) - (s0.m.saveQueue.completed || 0), failed, runP99Ms: s1.m.saveQueue.runMs && s1.m.saveQueue.runMs.p99 },
    ack,
    db: { p99Ms: s1.m.db.latency && s1.m.db.latency.p99, slow: (s1.m.db.slow || 0) - (s0.m.db.slow || 0), errors: dbErrs, pool: s1.m.db.pool },
    net: { kBOutPerSecond: secs > 0 ? +(((s1.m.net.bytesOut || 0) - (s0.m.net.bytesOut || 0)) / secs / 1024).toFixed(1) : null, kBInPerSecond: secs > 0 ? +(((s1.m.net.bytesIn || 0) - (s0.m.net.bytesIn || 0)) / secs / 1024).toFixed(1) : null, slowConsumers: slow, realtime: s1.m.realtime },
    memory: s1.m.memory, eventLoop: s1.m.eventLoop, cpu: s1.m.cpu, gc: s1.m.gc, host: s1.m.host ? { ...s1.m.host, computeMs: mean(all.map(s => s.m.host.computeMs)), memoryMs: mean(all.map(s => s.m.host.memoryMs)) } : null,   // 2026-12-23: the machine's own speed (server/src/hostspeed.ts), its mean over the window: compare it before comparing two runs
   
    welcomeMs: { n: welcome.length, p50: pct(welcome, .5), p95: pct(welcome, .95), max: Math.max(0, ...welcome) },
    workload: workload(all),
    worldErrors: errs, unhealthySamples: unhealthy.length, botActions: acts, bots_: d,
    suspicion: s1.m.suspicion ? { flags: s1.m.suspicion.flags, bySignal: s1.m.suspicion.bySignal } : null,   // PL-03-06: since the server started
  };
  /* the window itself: long enough, the clock running, the same server process from start to end (LV02, LV03) */
  if (!(secs > 0)) f(`INVALID: the window has no length (${secs} s)`);
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1].m, b = all[i].m;
    if (b.tick.ticks < a.tick.ticks || b.tick.overruns < a.tick.overruns || (fin(a.uptimeS) && fin(b.uptimeS) && b.uptimeS < a.uptimeS) || b.saveQueue.failed < a.saveQueue.failed || b.db.errors < a.db.errors
      || (all[i - 1].health.errors || 0) > (all[i].health.errors || 0)) { f(`INVALID: the server's counters went back between samples ${i - 1} and ${i} (a restart in the window; ticks ${a.tick.ticks} → ${b.tick.ticks})`); break; }
  }
  if (secs > 0 && !(ticks / secs >= L.minTickRate)) f(`world clock ran ${(ticks / secs).toFixed(2)} ticks a second (< ${L.minTickRate})`);
  /* health at every sample, not only its error count (LV05) */
  if (unhealthy.length) f(`/api/health was not ok at ${unhealthy.length} of ${all.length} samples (${JSON.stringify({ ok: unhealthy[0].health.ok, fenced: unhealthy[0].health.fenced, sinceTickMs: unhealthy[0].health.sinceTickMs })})`);
  if (errs) f(`${errs} world system errors`);
  { const sus = suspicionFlags(out.suspicion, !!L.hosted);   // PL-03-06 acceptance; a hosted runner's own address is not the bots' play
    if (sus.flags) f(`suspicious-activity flags on ordinary bots (false positives): ${JSON.stringify(Object.keys(sus.bySignal).length ? sus.bySignal : out.suspicion.bySignal || { flags: sus.flags })}`); }
  /* every bot that is not a churner must be on; churners are judged by their own login errors (LV04) */
  if (s1.steady) { if (s1.steady.on < s1.steady.of) f(`only ${s1.steady.on} of ${s1.steady.of} bots that are not churners connected at the end (${s1.connected} of ${s1.bots} in all)`); }
  else if (s1.connected < s1.bots) f(`only ${s1.connected} of ${s1.bots} bots connected at the end`);
  const g = tallyDelta(grown || before || {}, after || {});
  const lost = Object.entries(g.errors || {}).filter(([k, n]) => /no_welcome/.test(k) && (n as number) > 0);
  if (lost.length) f(`bots never welcomed since this stage began growing: ${JSON.stringify(Object.fromEntries(lost))}`);
  /* a close with a frame (any code but 1006) is the server's; 1006 is a line cut with no frame (edge, proxy, runner network): reported, and failing only if the bots do not come back (the steady check above). Old tallies without the split count every close. */
  const srvClosed = typeof d.closedServer === 'number' ? d.closedServer : d.closed;
  if (srvClosed) f(`${srvClosed} bots were disconnected by the server`);
  if (failed) f(`${failed} save jobs failed`);
  if (dbErrs > L.dbErrors) f(`${dbErrs} database errors (> ${L.dbErrors})`);
  if (slow) f(`${slow} connections closed as slow consumers`);
  /* the end of the window cannot clear a breach in the middle of it (LV01): every sample after the first is judged */
  if (tickAvg > L.avgMs) f(`tick avg ${tickAvg} ms > ${L.avgMs} ms over the window`);   // the mean of every sample, and the worst stretch on its own
  if (out.tick.worstSampleAvgMs > L.avgMs) f(`tick avg reached ${out.tick.worstSampleAvgMs} ms in the window (> ${L.avgMs} ms)`);
  if (out.tick.p99Ms > L.p99Ms) f(`tick p99 ${out.tick.p99Ms} ms > ${L.p99Ms} ms over the window`);
  if (out.tick.worstSampleP99Ms > L.p99Ms) f(`tick p99 reached ${out.tick.worstSampleP99Ms} ms in the window (> ${L.p99Ms} ms; ${out.tick.samplesOverP99} of ${out.tick.samples} samples over)`);
  if (out.tick.overrunShare > L.overrunShare) f(`${over} of ${ticks} ticks over budget (${(out.tick.overrunShare * 100).toFixed(2)} %)`);
  if (cmdP99 > L.cmdP99Ms) f(`command p99 ${cmdP99} ms > ${L.cmdP99Ms} ms`);
  else if (out.commands.worstSampleP99Ms > L.cmdP99Ms) f(`command p99 reached ${out.commands.worstSampleP99Ms} ms in the window (> ${L.cmdP99Ms} ms)`);
  if (save.depth > L.saveDepth) f(`save queue ${save.depth} deep`);
  if (save.age > L.saveAgeMs) f(`a save waited ${save.age} ms`);
  /* end to end: a confirmed-value command answered after its commit (LV07); the server keeps the largest since it started, so a larger one
     at the end than at the start happened in this window */
  if (ack && ack.newMaxInWindow && ack.maxSinceStartMs > L.ackMaxMs) f(`a confirmed command waited ${ack.maxSinceStartMs} ms for its save (> ${L.ackMaxMs} ms)`);
  if (out.welcomeMs.p95 > L.welcomeP95Ms) f(`welcome p95 ${out.welcomeMs.p95} ms > ${L.welcomeP95Ms} ms`);
  const protoErrs = Object.entries(d.errors || {}).filter(([, n]) => (n as number) > 0); if (protoErrs.length) f(`protocol errors ${JSON.stringify(Object.fromEntries(protoErrs))}`);
  if (out.workload && out.workload.idleInLastQuarter.length && L.failIdleRoles) f(`working roles with nothing confirmed in the last quarter of the window (workload decayed into refusals or no-ops): ${out.workload.idleInLastQuarter.join(', ')}`);
  /* a window in which nothing was played proves nothing (LV08) */
  const byType = !!(s1.m.commands && s1.m.commands.byType);
  if (s1.bots > 0 && !(byType ? out.commands.handled > 0 : s1.m.commands.window.n > 0)) f('INVALID: the server handled no commands in the window');
  if (s1.bots > 0 && before && after && !(acts > 0)) f('INVALID: the bots did nothing that counts as play in the window (no blows, loot, ore, trades, bank, speech, crafts, casts, tames, thefts or saves)');
  return out;
}
