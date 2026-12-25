/* The real server (server/src/index.ts's app) with one scene staged for tests/e2e/witness_flow.py: once two characters stand in the
   wilds, two pilgrims stop beside them, and three orcs stand well off to the east. What the pilgrims say is the server's own. */
import RL = require('../../shared/roadlife');
import { loadConfig } from '../../server/src/config';
import { buildApp } from '../../server/src/app';
const SPOT = { x: 168, y: 168 };   // witness_flow.py SPOT
(async () => {
  const cfg = loadConfig(), s = await buildApp(cfg), w = s.world as any; await s.app.listen({ host: cfg.host, port: cfg.port });
  let done = false;
  const t = setInterval(() => {
    const live = [...w.actors.values()].filter((a: any) => a.viewing) as any[]; if (done || live.length < 2) return; done = true; clearInterval(t);
    const realm = live[0].realmId, rl = w.folk.get(realm).roadlife; rl.roll = () => {};
    let r: any = null; for (let i = 0; !r; i++) { const q = RL.encRoll(RL.code(1, 'plains', false), 3, 3, i); if (q && q.kind === 'pilgrims' && q.people!.names.length === 2) r = q; }
    const near = rl.spotNear.bind(rl); rl.spotNear = (x: number, y: number, g: number, d: number[]) => near(x, y, g, d[0] >= 20 ? [5, 7] : d); const E = rl.start(r, SPOT); rl.spotNear = near; if (!E) throw new Error('witness_server: no ground for the pilgrims');
    E.walk = false; const f = E.members[0].f; let n = 0;   // they rest here, so that the phone player can walk up to them
    for (let i = 0; i < 80 && n < 3; i++) { const c = rl.host.spawn(realm, 'orc', f.s.x + 28 + (i % 8), f.s.y - 4 + Math.floor(i / 8)); if (c) { n++; c.held = 1e12; } }
    if (n < 3) throw new Error('witness_server: no ground for the orcs'); console.log('staged');
    const told = rl.witness.word.bind(rl.witness), from = Date.now(); rl.witness.word = (...q: any[]) => (Date.now() - from < 6000 ? null : told(...q));   // both pages have drawn the world by then
  }, 500);
  const stop = async () => { await s.app.close(); process.exit(0); }; process.on('SIGTERM', () => void stop());
})().catch(e => { console.error(e); process.exit(1); });
