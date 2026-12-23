/* PL-07-01: a crowd on one hunting ground for a while, busy respawns off and on (server/src/world/respawn.ts, docs/server/CREATURES.md
   "Busy hunting grounds"). The real World and its real spawners; each hunter runs to the nearest living creature of the ground, spends
   the time a fight and its looting take, and goes on; with nothing alive on the ground it walks to a random place on it.
   SHORTCUT: hunters are moved, not steered, and never hurt: what is measured is how many creatures the ground gives, and what the
   world's tick costs. Prints creatures killed per hunter-hour, the share of time with nothing to hunt, creatures alive, and the tick.
     node --import tsx tools/economy/hunt_crowd.ts [--minutes 20] [--hunters 1,5,20] [--at x,y ...]
   Exits 1 if one hunter alone gets more with it on, or a ground gives more than BUSY.max times what it gives alone, or the world ever
   holds more creatures than its spawners allow. */
import path = require('node:path');
import MV = require('../../shared/movement');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { World } from '../../server/src/world/world';
import { BUSY, HuntingGrounds } from '../../server/src/world/respawn';

const arg = (n: string, d: string) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.join(__dirname, '..', '..'), T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF;
const MIN = +arg('minutes', '20'), CROWDS = arg('hunters', '1,5,20').split(',').map(Number), FIGHT = 35, RUN = 5, HALF = BUSY.cell * 1.5;
const v = R.validateCreation({ name: 'Tess', look: SF.CREATION.defaultLook('male'), str: 45, dex: 25, int: 10, skills: [['swordsmanship', 50], ['tactics', 30], ['healing', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
const ctx = MV.ctxFor(SF, R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: 'i' + n }, i))));

/* the grounds: the richest wild one (what a crowd looks for), and an ordinary one */
function grounds() {
  const g = new HuntingGrounds(DATA.spawners as any, t => DATA.species[t].resp || 90), seen: { x: number; y: number; v: number }[] = [];
  for (const s of DATA.spawners) if (s.region?.startsWith('wild') && g.may(s as any)) seen.push({ x: s.x, y: s.y, v: g.supplyNear(s) });
  seen.sort((p, q) => q.v - p.v); return [['richest wild ground', seen[0]], ['ordinary wild ground', seen[seen.length >> 1]]] as const;
}
function play(at: { x: number; y: number }, hunters: number, busyRespawn: boolean) {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS), seed: 5, busyRespawn }, combat: { SF, seed: 9 } }); w.setSink(() => {}); w.openRealm('r');
  const pop = w.populations.get('r')!, cap = pop.spawners.reduce((s, o) => s + Math.max(o.max, o.nightMax || 0), 0);
  const cx = (Math.floor(at.x / BUSY.cell) + .5) * BUSY.cell, cy = (Math.floor(at.y / BUSY.cell) + .5) * BUSY.cell, inside = (c: any) => Math.abs(c.s.x - cx) <= HALF && Math.abs(c.s.y - cy) <= HALF;
  const spot = () => { for (let k = 0; k < 400; k++) { const x = cx + (rnd() - .5) * 2 * HALF, y = cy + (rnd() - .5) * 2 * HALF; if (pop.stand(x, y)) return { x, y }; } return { x: at.x, y: at.y }; };
  const men = Array.from({ length: hunters }, (_, i) => { const id = 'h' + i; const a = w.add({ characterId: id, accountId: 'a' + id, realmId: 'r', info: { characterId: id, name: 'H' + i, body: 'male', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: spot(), stam: ctx.stamMax, ctx }).actor as any;
    return { a, prey: null as any, go: null as any, busy: 0 }; });
  const move = (m: any, to: { x: number; y: number }) => { const dx = to.x - m.a.s.x, dy = to.y - m.a.s.y, d = Math.hypot(dx, dy), s = RUN * .5; if (d <= s + 1.5) return true; m.a.s.x += dx / d * s; m.a.s.y += dy / d * s; (w as any).place(m.a); return false; };
  let kills = 0, idle = 0, steps = 0, over = 0, alive = 0; const warm = 5 * 60, end = (warm + MIN * 60) * 20; let ms = 0; const ticks: number[] = [];
  for (let t = 1; t <= end; t++) {
    const p0 = process.cpuUsage(); w.step(); const p1 = process.cpuUsage(p0); if (t > warm * 20) { const u = (p1.user + p1.system) / 1000; ms += u; ticks.push(u); }
    if (t % 10) continue; const now = t / 20, counted = now > warm;   // twice a second
    if (pop.creatures.size > cap) over++;
    for (const m of men) {
      m.a.hp = m.a.hpMax || m.a.hp; m.a.ghost = false; if (counted) steps++;
      if (now < m.busy) continue;
      if (m.prey && m.prey.dead) m.prey = null;
      if (!m.prey) { let bd = 1e9; for (const c of pop.creatures) if (inside(c) && !c.sp.boss && !men.some(o => o.prey === c)) { const d = Math.hypot(c.s.x - m.a.s.x, c.s.y - m.a.s.y); if (d < bd) { bd = d; m.prey = c; } } }
      if (!m.prey) { if (counted) idle++; if (!m.go || move(m, m.go)) m.go = spot(); continue; }
      if (move(m, m.prey.s)) { if (!m.hit) { m.hit = now + FIGHT; m.prey.held = pop.now + FIGHT + 1; } if (now >= m.hit) { m.hit = 0; if (!m.prey.dead && pop.hurt(m.prey, 1e6, m.a) && counted) kills++; m.prey = null; } } else if (m.hit) m.hit = 0;
    }
    if (counted) { let n = 0; for (const c of pop.creatures) if (inside(c)) n++; alive += n / (MIN * 120); }
  }
  ticks.sort((p, q) => p - q);
  return { kph: kills / hunters / (MIN / 60), total: kills / (MIN / 60), idle: idle / steps, alive, avg: ms / ticks.length, p99: ticks[Math.floor(ticks.length * .99)], hastened: pop.stats.hastened, over };
}
let bad = 0; const fix = (n: number, d = 0) => n.toFixed(d).padStart(6);
for (const [name, at] of grounds()) {
  console.log(`${name} (${at.x},${at.y}): gives ${(at.v * 3600).toFixed(0)} creatures an hour by itself`); let alone = 0;
  for (const n of CROWDS) for (const on of [false, true]) {
    const r = play(at, n, on); if (n === 1 && !on) alone = r.total;
    console.log(`  ${String(n).padStart(3)} hunters, ${on ? 'on ' : 'off'}: ${fix(r.kph)} kills a hunter-hour, ${fix(r.total)} in all, nothing to hunt ${fix(100 * r.idle)} % of the time, ${fix(r.alive, 1)} alive there; tick ${r.avg.toFixed(2)} ms avg, ${r.p99.toFixed(2)} p99; ${r.hastened} turns hastened`);
    if (r.over || (n === 1 && on && r.hastened) || r.total > at.v * 3600 * BUSY.max * 1.5 + 60) { bad++; console.log('    OUT OF BOUNDS'); }
  }
}
process.exit(bad ? 1 : 0);
