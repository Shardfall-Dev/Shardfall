/* The real server (server/src/index.ts's app) with one road encounter staged for tests/e2e/rescue_flow.py: once two characters stand
   near each other in the wilds, two pilgrims come up the road and a marsh hound with them. All that follows is the server's own. */
import RL = require('../../shared/roadlife');
import { loadConfig } from '../../server/src/config';
import { buildApp } from '../../server/src/app';
const SPOT = { x: 168, y: 168 };   // rescue_flow.py SPOT: never where whoever connected first stands, which differs from run to run
(async () => {
  const cfg = loadConfig(), s = await buildApp(cfg), w = s.world as any; await s.app.listen({ host: cfg.host, port: cfg.port });
  let done = false;
  const t = setInterval(() => {
    const live = [...w.actors.values()].filter((a: any) => a.viewing) as any[]; if (done || live.length < 2) return; done = true; clearInterval(t);
    setTimeout(() => {
      const a = live[0], rl = w.folk.get(a.realmId).roadlife; rl.roll = () => {};
      let r: any = null; for (let i = 0; !r; i++) { const q = RL.encRoll(RL.code(1, 'plains', false), 3, 3, i); if (q && q.kind === 'pilgrims' && q.people!.names.length === 2) r = q; }
      const near = rl.spotNear.bind(rl); rl.spotNear = (x: number, y: number, g: number, d: number[]) => near(x, y, g, d[0] >= 20 ? [5, 7] : d); const E = rl.start(r, SPOT); rl.spotNear = near; if (!E) throw new Error('rescue_server: no ground for the pilgrims');
      const f = E.members[0].f; let c: any = null;   // a spawn on ground a creature cannot stand on gives nothing: try all round
      for (let i = 0; i < 24 && !c; i++) { const g = i * Math.PI / 4, d = 1.2 + Math.floor(i / 8) * .6; c = rl.host.spawn(a.realmId, 'hound', f.s.x + Math.cos(g) * d, f.s.y + Math.sin(g) * d); }
      if (!c) throw new Error('rescue_server: no ground for the hound'); console.log('staged');
    }, 4000);
  }, 500);
  const stop = async () => { await s.app.close(); process.exit(0); }; process.on('SIGTERM', () => void stop());
})().catch(e => { console.error(e); process.exit(1); });
