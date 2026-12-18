// QA snapshot of actual judge from c9d6cb58; executes synthetic negative controls, not a live server.
// node --experimental-strip-types docs/qa/2026-12-17-load-verdict/judge-probe.ts
const LIMITS = {avgMs:15,p99Ms:40,overrunShare:.01,cmdP99Ms:250,saveDepth:200,saveAgeMs:15000,welcomeP95Ms:5000};
const pct=(a:number[],p:number)=>a.length?a[Math.min(a.length-1,Math.floor(a.length*p))]:0;
const tallyCopy = (t: Tally) => JSON.parse(JSON.stringify({ ...t, welcomeMs: undefined, createMs: undefined, closed: t.closed.length })) as any;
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
  };
  const f = (s: string) => fails.push(`${name}: ${s}`);
  if (errs) f(`${errs} world system errors`);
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


const mk=(t:number,ticks:number,overruns:number,p99:number,cmd:number,connected=200)=>({at:t,bots:200,connected,health:{errors:0,ok:true},m:{tick:{ticks,overruns,window:{avg:8,p95:10,p99,max:p99}},commands:{window:{p50:1,p99:cmd,max:cmd}},saveQueue:{depth:0,oldestAgeMs:0,completed:0,failed:0,runMs:{p99:1}},db:{latency:{p99:1},slow:0,errors:0},net:{slowConsumers:0,bytesOut:0,bytesIn:0},memory:{}},fly:null});
const cases=[['mid-run spike',mk(0,0,0,10,1),mk(60000,1200,0,95,900),mk(120000,2400,0,10,1),{},{}],['stalled clock (2 ticks/s)',mk(0,0,0,10,1),mk(60000,120,0,10,1),mk(120000,240,0,10,1),{},{}],['8 initial no-welcome, non-churners missing',mk(0,0,0,10,1,192),mk(60000,1200,0,10,1,192),mk(120000,2400,0,10,1,192),{errors:{no_welcome:8},reconnects:0},{errors:{no_welcome:8},reconnects:1}],['server restart counters reset',mk(0,10000,0,10,1),mk(60000,11000,0,10,1),mk(120000,240,0,10,1),{},{}]];
for(const [name,a,b,c,before,after] of cases as any){const fails:string[]=[];const out=judge(name,a,c,[a,b,c],before,after,[30],fails);console.log(JSON.stringify({name,verdict:fails.length?'FAIL':'PASS',ticks:out.ticks,ticksPerSecond:out.ticksPerSecond,worstP99:out.tick.worstSampleP99Ms,connected:out.connectedAtEnd,fails}));}

for(const kind of ['health503','db-errors','high-save-ack','no-ticks','no-commands']){const a=mk(0,0,0,10,1),b=mk(120000,2400,0,10,1) as any;if(kind==='health503')b.health={errors:0,ok:false,fenced:true};if(kind==='db-errors')b.m.db.errors=45;if(kind==='high-save-ack')b.m.net.realtime={counters:{ackMsMax:61000}};if(kind==='no-ticks')b.m.tick.ticks=0;if(kind==='no-commands')b.m.commands.window={n:0,p50:0,p99:0,max:0};let failures:string[]=[];judge(kind,a,b,[a,b],{},{},[1],failures);console.log(JSON.stringify({kind,verdict:failures.length?'FAIL':'PASS',failures}));}
