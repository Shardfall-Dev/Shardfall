/* Load test for the world loop: N bot players walk at random, sending intents the way the client does.
   The bots' accounts and sessions are written straight into the test database (no Supabase Auth round trips); everything else
   is the real server: HTTP character creation, the WebSocket gateway, the world tick.
   Scenarios (SCENARIO):
   - mixed (default): half the bots crowd into Saltmarsh Quay (everyone sees everyone: the worst case for interest management),
     half spread over the other towns.
   - crowd (SF-QA-021, multiplayer beta stage 2): every bot joins in one spot at Saltmarsh Quay, where PILES dropped piles already
     lie, so each bot's first view holds more than 512 bodies (the old per-connection queue limit that closed a client as a slow
     consumer). Every bot must stay connected, be shown that whole first view within a few seconds, and see every other bot.
   Since v0.81 (Server Stability v1) a third of the bots also fight: they take war mode and arm on the nearest creature they were
   shown, every few seconds, so the combat path (swings, creature blows, deaths, remains) runs under load. Any world system error
   during the run fails it, and so does any bot whose connection closes before the end.
   The server's own health metrics (server/src/metrics.ts, the same numbers as GET /api/metrics) are printed after the run: tick
   avg/p95/p99/max and lateness, time per system, event-loop delay, GC, memory, command latency, bytes per connection, queues and
   database latency. The bots share this process, so event-loop and CPU numbers include the load generator (the backlog's
   child-process split is a follow-up). Optional ceilings: MAX_P99_STEP_MS, MAX_LOOP_P99_MS.
   usage: BOTS=200 DURATION=20 [SCENARIO=crowd PILES=600] node --import tsx tests/server/load/bots.ts   (needs server/dev/docker-compose.yml) */
import crypto = require('node:crypto');
import WebSocket = require('ws');
import { startServer, creation, currentRelease } from '../helpers';
import P = require('../../../shared/protocol');
import COL = require('../../../shared/collision');

const N = +(process.env.BOTS || 150), DURATION = +(process.env.DURATION || 20), SCENARIO = process.env.SCENARIO || 'mixed';
const PILES = SCENARIO === 'crowd' ? +(process.env.PILES || 600) : 0;
const OLD_QUEUE_LIMIT = 512, FIRST_VIEW_S = 5;
const LIMITS = { avgStepMs: +(process.env.MAX_AVG_STEP_MS || 15), overrunShare: +(process.env.MAX_OVERRUN_SHARE || 0.02) };
if (!['mixed', 'crowd'].includes(SCENARIO)) throw new Error('SCENARIO is mixed or crowd');

interface Bot { ws: WebSocket; id: string; seq: number; bytes: number; states: number; enters: number; dir: number; welcomed: boolean; welcomedAt: number; firstView: number;
  fighter: boolean; seen: Map<number, [number, number]>; players: Set<string>; x: number; y: number; combat: number; closed: { code: number; reason: string } | null; errors: number }

(async () => {
  const srv = await startServer({ PROVIDER_RECHECK_MINUTES: '1440', LOG_LEVEL: 'error' });
  const sessions = srv.app.sessions; const towns = ['vespar', 'mynoc', 'skara', 'moonglen']; const w = srv.app.world;
  const bots: Bot[] = [];
  const t0 = Date.now();
  if (PILES) {   // the crowd's ground: dropped piles around the Quay spawn, bodies in the interest grid like any other
    w.openRealm('anniabreen'); const sp = w.terrain!.spawns.quay; let made = 0;
    for (let i = 0; made < PILES && i < PILES * 20; i++) {
      const a = i * 2.399963, r = 2 + 24 * Math.sqrt((i % PILES) / PILES); const x = sp.x + Math.cos(a) * r, y = sp.y + Math.sin(a) * r;
      if (!COL.canStand(w.terrain!.world, x, y)) continue;
      (w as any).addRemains('anniabreen', { name: 'dropped items', items: [{ id: 'gold', qty: 1 }], x, y, sect: 0, life: 3600, pile: true }); made++;
    }
    if (made < PILES) throw new Error(`only ${made} of ${PILES} piles found ground`);
  }
  for (let i = 0; i < N; i++) {
    const user = { id: crypto.randomUUID(), email: `bot${i}@load.test`, app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Bot ' + i } };
    const s = await sessions.create({ access_token: 'load-test', refresh_token: 'load-test', expires_in: 86400, user } as any);
    const name = 'Bot' + crypto.randomBytes(4).toString('hex').replace(/\d/g, d => 'abcdefghij'[+d]).slice(0, 8);
    const town = SCENARIO === 'crowd' || i % 2 === 0 ? 'quay' : towns[i % towns.length];
    const r = await srv.app.chars.create(s.accountId, 'anniabreen', creation(name, { town }), null);
    const b: Bot = { ws: null as any, id: r.character.id, seq: 0, bytes: 0, states: 0, enters: 0, dir: Math.random() * 6.28, welcomed: false, welcomedAt: 0, firstView: 0,
      fighter: i % 3 === 0, seen: new Map(), players: new Set(), x: 0, y: 0, combat: 0, closed: null, errors: 0 };
    bots.push(b);
    b.ws = new WebSocket(srv.base.replace('http', 'ws') + '/ws', { headers: { origin: srv.origin, cookie: 'sf_session=' + s.token } });
    b.ws.on('open', () => b.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'hello', p: { characterId: b.id, release: currentRelease() } })));
    b.ws.on('message', (d: any) => { b.bytes += d.length; const m = JSON.parse(String(d));
      if (m.type === 'welcome') { b.welcomed = true; b.welcomedAt = Date.now(); } else if (m.type === 'state') { b.states++; b.x = m.p.you.x; b.y = m.p.you.y; }
      else if (m.type === 'actor.enter') { b.enters++; if (Date.now() - b.welcomedAt <= FIRST_VIEW_S * 1000) b.firstView++; if (m.p.kind === 'creature') b.seen.set(m.p.nid, [m.p.x, m.p.y]); if (m.p.kind === 'player') b.players.add(m.p.characterId); }
      else if (m.type === 'actor.leave') b.seen.delete(m.p.nid); else if (m.type === 'combat') b.combat++; else if (m.type === 'error' && m.p.code !== 'rate_limited') b.errors++; });
    b.ws.on('close', (code: number, reason: Buffer) => { b.closed = { code, reason: String(reason) }; });
    b.ws.on('error', () => {});
  }
  const setupS = (Date.now() - t0) / 1000;
  for (let k = 0; k < 100 && bots.some(b => !b.welcomed); k++) await new Promise(r => setTimeout(r, 100));
  const base = { ...w.stats }; const s0 = Date.now();
  let arms = 0; const fight = setInterval(() => {
    for (const b of bots) {
      if (!b.fighter || b.ws.readyState !== 1 || !b.seen.size) continue; let best = 0, bd = Infinity;
      for (const [nid, [x, y]] of b.seen) { const d = Math.hypot(x - b.x, y - b.y); if (d < bd) { bd = d; best = nid; } }
      b.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'war', p: { on: true } })); b.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'target', p: { nid: best } })); arms++;
    }
  }, 3000);
  const timer = setInterval(() => {
    for (const b of bots) {
      if (b.ws.readyState !== 1) continue; if (Math.random() < .05) b.dir += (Math.random() - .5) * 2;
      const inputs = [0, 1].map(() => ({ s: b.seq++, x: Math.cos(b.dir), y: Math.sin(b.dir), w: 1, r: Math.random() < .3 }));
      b.ws.send(JSON.stringify({ v: P.PROTOCOL_VERSION, type: 'move', p: { inputs } }));
    }
  }, 100);
  await new Promise(r => setTimeout(r, DURATION * 1000)); clearInterval(timer); clearInterval(fight);
  const el = (Date.now() - s0) / 1000, st = w.stats, ticks = st.ticks - base.ticks;
  const closed = bots.filter(b => b.closed);
  const out = { scenario: SCENARIO, bots: N, piles: PILES, welcomed: bots.filter(b => b.welcomed).length, setupSeconds: +setupS.toFixed(1), seconds: +el.toFixed(1), ticks, ticksPerSecond: +(ticks / el).toFixed(1),
    avgStepMs: +((st.totalStepMs - base.totalStepMs) / ticks).toFixed(3), maxStepMs: +st.maxStepMs.toFixed(2), overruns: st.overruns - base.overruns,
    inputsApplied: st.inputsApplied - base.inputsApplied, inputsDropped: st.inputsDropped - base.inputsDropped,
    statesPerBotPerSecond: +(bots.reduce((a, b) => a + b.states, 0) / N / el).toFixed(1), kBPerBotPerSecond: +(bots.reduce((a, b) => a + b.bytes, 0) / N / el / 1024).toFixed(1),
    avgVisibleEnters: +(bots.reduce((a, b) => a + b.enters, 0) / N).toFixed(1), minFirstView: Math.min(...bots.map(b => b.firstView)), maxFirstView: Math.max(...bots.map(b => b.firstView)),
    minPlayersSeen: Math.min(...bots.map(b => b.players.size)), entersDeferred: st.entersDeferred, creatures: st.creatures, creaturesActive: st.creaturesActive,
    avgCreatureMs: +((st.creatureMs - base.creatureMs) / ticks).toFixed(3), fighters: bots.filter(b => b.fighter).length, arms, combatEvents: bots.reduce((a, b) => a + b.combat, 0),
    closedDuringRun: closed.length, closeReasons: [...new Set(closed.map(b => b.closed!.code + ' ' + b.closed!.reason))], protocolErrors: bots.reduce((a, b) => a + b.errors, 0),
    worldErrors: st.errors - base.errors, memoryMB: Math.round(process.memoryUsage().rss / 1048576) };
  console.log(JSON.stringify(out, null, 2));
  const health = srv.app.world.metrics.snapshot() as any; console.log('server health metrics (MP-03-02):'); console.log(JSON.stringify(health, null, 2));
  for (const b of bots) b.ws.close();
  await srv.close();
  const fails: string[] = [];
  if (out.worldErrors) fails.push(`${out.worldErrors} world system errors during the run`);
  if (out.welcomed < N) fails.push(`${N - out.welcomed} bots never got a welcome`);
  if (out.closedDuringRun) fails.push(`${out.closedDuringRun} bots were disconnected during the run (${out.closeReasons.join(', ')})`);
  if (out.creatures < 300) fails.push(`only ${out.creatures} creatures in the world`);
  if (out.avgStepMs > LIMITS.avgStepMs) fails.push(`average tick ${out.avgStepMs} ms > ${LIMITS.avgStepMs} ms`);
  if (out.overruns > ticks * LIMITS.overrunShare) fails.push(`${out.overruns} of ${ticks} ticks overran 50 ms`);
  if (process.env.MAX_P99_STEP_MS && health.tick.window.p99 > +process.env.MAX_P99_STEP_MS) fails.push(`tick p99 ${health.tick.window.p99} ms > ${process.env.MAX_P99_STEP_MS} ms`);
  if (process.env.MAX_LOOP_P99_MS && health.eventLoop && health.eventLoop.p99Ms > +process.env.MAX_LOOP_P99_MS) fails.push(`event-loop p99 ${health.eventLoop.p99Ms} ms > ${process.env.MAX_LOOP_P99_MS} ms`);
  const expected = N * 20 * el; if (out.inputsApplied < expected * 0.9) fails.push(`only ${out.inputsApplied} of about ${Math.round(expected)} intents applied`);
  if (bots.some(b => b.states < el)) fails.push('a bot received fewer than one state message per second');
  if (SCENARIO === 'crowd') {
    if (out.minFirstView <= OLD_QUEUE_LIMIT) fails.push(`a bot's first ${FIRST_VIEW_S} s showed only ${out.minFirstView} bodies (the crowd gate needs more than ${OLD_QUEUE_LIMIT})`);
    if (out.minPlayersSeen < N - 1) fails.push(`a bot saw only ${out.minPlayersSeen} of the ${N - 1} other bots`);
  }
  if (fails.length) { console.error('FAIL ' + fails.join('; ')); process.exit(1); }
  console.log('ALL PASS'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
