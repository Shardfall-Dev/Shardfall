/* The load generator's bots, run in their own process (MP-03-02) so the server's event-loop, CPU and GC numbers describe
   the server alone. tests/server/load/bots.ts starts the server, makes the accounts, sessions and characters, then forks this
   file and talks to it over the IPC channel:
     parent → { type: 'start', base, origin, version, release, firstViewS, bots: [{ id, token, fighter }] }
     child  → { type: 'ready', welcomed }            every bot welcomed, or 10 s gone
     parent → { type: 'go', seconds }                 walk (and fight) for that long
     child  → { type: 'done', bots, arms, cpu, rssMB } one summary per bot, the generator's own CPU and memory
     parent → { type: 'close' }                       close every socket and exit
   The bots behave exactly as they did in the server's process: every 100 ms two movement intents, a fifth of a turn now and
   then, a third of them taking war mode and arming on the nearest creature they were shown every 3 s. */
import WebSocket = require('ws');

interface Start { type: 'start'; base: string; origin: string; version: number; release: unknown; firstViewS: number; bots: { id: string; token: string; fighter: boolean }[] }
interface Bot { ws: WebSocket; id: string; seq: number; bytes: number; states: number; enters: number; dir: number; welcomed: boolean; welcomedAt: number; firstView: number;
  fighter: boolean; seen: Map<number, [number, number]>; players: Set<string>; x: number; y: number; combat: number; closed: { code: number; reason: string } | null; errors: number }

const send = (m: object) => process.send!(m);
const bots: Bot[] = [];
let V = 0, arms = 0;
const msg = (b: Bot, type: string, p: object) => b.ws.send(JSON.stringify({ v: V, type, p }));

function start(s: Start) {
  V = s.version;
  for (const c of s.bots) {
    const b: Bot = { ws: null as any, id: c.id, seq: 0, bytes: 0, states: 0, enters: 0, dir: Math.random() * 6.28, welcomed: false, welcomedAt: 0, firstView: 0,
      fighter: c.fighter, seen: new Map(), players: new Set(), x: 0, y: 0, combat: 0, closed: null, errors: 0 };
    bots.push(b);
    b.ws = new WebSocket(s.base.replace('http', 'ws') + '/ws', { headers: { origin: s.origin, cookie: 'sf_session=' + c.token } });
    b.ws.on('open', () => msg(b, 'hello', { characterId: b.id, release: s.release }));
    b.ws.on('message', (d: any) => { b.bytes += d.length; const m = JSON.parse(String(d));
      if (m.type === 'welcome') { b.welcomed = true; b.welcomedAt = Date.now(); } else if (m.type === 'state') { b.states++; b.x = m.p.you.x; b.y = m.p.you.y; }
      else if (m.type === 'actor.enter') { b.enters++; if (Date.now() - b.welcomedAt <= s.firstViewS * 1000) b.firstView++; if (m.p.kind === 'creature') b.seen.set(m.p.nid, [m.p.x, m.p.y]); if (m.p.kind === 'player') b.players.add(m.p.characterId); }
      else if (m.type === 'actor.leave') b.seen.delete(m.p.nid); else if (m.type === 'combat') b.combat++; else if (m.type === 'error' && m.p.code !== 'rate_limited') b.errors++; });
    b.ws.on('close', (code: number, reason: Buffer) => { b.closed = { code, reason: String(reason) }; });
    b.ws.on('error', () => {});
  }
  (async () => {
    for (let k = 0; k < 100 && bots.some(b => !b.welcomed); k++) await new Promise(r => setTimeout(r, 100));
    send({ type: 'ready', welcomed: bots.filter(b => b.welcomed).length });
  })();
}

async function go(seconds: number) {
  const cpu0 = process.cpuUsage(), t0 = Date.now();
  const fight = setInterval(() => {
    for (const b of bots) {
      if (!b.fighter || b.ws.readyState !== 1 || !b.seen.size) continue; let best = 0, bd = Infinity;
      for (const [nid, [x, y]] of b.seen) { const d = Math.hypot(x - b.x, y - b.y); if (d < bd) { bd = d; best = nid; } }
      msg(b, 'war', { on: true }); msg(b, 'target', { nid: best }); arms++;
    }
  }, 3000);
  const walk = setInterval(() => {
    for (const b of bots) {
      if (b.ws.readyState !== 1) continue; if (Math.random() < .05) b.dir += (Math.random() - .5) * 2;
      const inputs = [0, 1].map(() => ({ s: b.seq++, x: Math.cos(b.dir), y: Math.sin(b.dir), w: 1, r: Math.random() < .3 }));
      msg(b, 'move', { inputs });
    }
  }, 100);
  await new Promise(r => setTimeout(r, seconds * 1000)); clearInterval(walk); clearInterval(fight);
  const c = process.cpuUsage(cpu0), wall = (Date.now() - t0) * 1000;
  send({ type: 'done', arms, cpu: { share: +((c.user + c.system) / wall).toFixed(3), userMs: Math.round(c.user / 1000), systemMs: Math.round(c.system / 1000) },
    rssMB: Math.round(process.memoryUsage().rss / 1048576),
    bots: bots.map(b => ({ id: b.id, fighter: b.fighter, welcomed: b.welcomed, states: b.states, bytes: b.bytes, enters: b.enters, firstView: b.firstView,
      players: b.players.size, combat: b.combat, errors: b.errors, closed: b.closed })) });
}

process.on('message', (m: any) => {
  if (m.type === 'start') start(m);
  else if (m.type === 'go') go(m.seconds);
  else if (m.type === 'close') { for (const b of bots) b.ws.close(); setTimeout(() => process.exit(0), 200); }
});
process.on('disconnect', () => process.exit(0));   // the parent died: never leave sockets behind
