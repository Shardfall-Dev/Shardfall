/* How long Animal Taming really takes (docs/design/TAMING_PACE.md): one tamer in the real World, with the real creatures, their AI,
   spawners and hours, the real taming command, control slots and gain squares. The tamer lives round one town, walks the shortest
   way to the nearest animal that still teaches, tames it, tries again on a failure, and lets the pets go when no slot is free.
   Every band starts afresh at its lower skill and runs until the upper one or --hours.
     node --import tsx tools/progress/taming_pace.ts [--bands 30-40,40-50,...] [--town abeerdoom] [--hours 3] [--keen] [--seed 5] [--json]
   What it leaves out, all in the tamer's favour: it knows where the nearest animal stands, wins
   every fight with what attacks it (FIGHT seconds each), and never rests. */
import path = require('node:path');
import MV = require('../../shared/movement');
import COL = require('../../shared/collision');
import adapter = require('../../shared/game-rules-adapter');
import { loadTerrain } from '../../server/src/world/terrain';
import { loadPopulation, worldClock, CLOCK_EPOCH_MS } from '../../server/src/world/creatures';
import { World } from '../../server/src/world/world';

const arg = (n: string, d: string) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }, has = (n: string) => process.argv.includes('--' + n);
const ROOT = path.join(__dirname, '..', '..'), T = loadTerrain(ROOT), DATA = loadPopulation(ROOT, T), SIM = adapter.loadSim(), R = adapter.load(), SF = R.SF, SK = SF.SK;
const HOURS = +arg('hours', '3'), SEED = +arg('seed', '5'), TOWN = arg('town', 'abeerdoom'), RUN = SF.SPRINT, RELEASE = 3, FIGHT = 20;   // RUN: on foot, running; RELEASE: seconds to let one pet go (two presses); FIGHT: seconds to deal with one that attacks
const BANDS = arg('bands', '30-40,40-50,50-60,60-70,70-80,80-90,90-100').split(',').map(b => b.split('-').map(Number));
SK.POWER.on = has('keen'); if (has('keen')) SK.POWER.seconds = 1e9;   // --keen: the whole run inside the keen hour
const ONSIGHT = SF.TAME.anger !== undefined;   // since 2026-12-27 a beast that only goes for you on sight can be tamed while it does
const shrine = (require('../../server/data/world.json') as any).shrines.find((s: any) => s.id === TOWN);

/* the walkable land on a 4 m grid, and the shortest way over it (steps cost 4 m straight, 5.7 m across) */
const G = 4, GW = Math.ceil(DATA.W / G), GH = Math.ceil(DATA.H / G), open = new Uint8Array(GW * GH);
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) for (const [a, b] of [[2, 2], [1, 1], [3, 3], [1, 3], [3, 1]]) if (COL.canStand(T.world, x * G + a, y * G + b)) { open[y * GW + x] = 1; break; }
const cellOf = (x: number, y: number) => Math.min(GH - 1, Math.max(0, Math.floor(y / G))) * GW + Math.min(GW - 1, Math.max(0, Math.floor(x / G)));
const dist = new Float64Array(GW * GH), from = new Int32Array(GW * GH);
function nearest(x: number, y: number, want: Map<number, any>): { c: any; way: number[]; m: number } | null {
  dist.fill(Infinity); const s = cellOf(x, y); dist[s] = 0; from[s] = -1; const B: number[][] = [[s]];
  for (let k = 0; k < B.length; k++) for (const i of B[k] || []) {
    if (Math.round(dist[i] * 2) !== k) continue;
    const hit = want.get(i); if (hit) { const way: number[] = []; for (let j = i; j >= 0; j = from[j]) way.push(j); return { c: hit, way: way.reverse(), m: dist[i] * G }; }
    const cx = i % GW, cy = (i / GW) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const X = cx + a, Y = cy + b; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue; const j = Y * GW + X; if (!open[j]) continue;
      const d = dist[i] + (a && b ? 1.5 : 1); if (d < dist[j]) { dist[j] = d; from[j] = i; (B[Math.round(d * 2)] ||= []).push(j); } }
  }
  return null;
}
function tamer(v0: number) {
  const v = R.validateCreation({ name: 'Dorna', look: SF.CREATION.defaultLook('female'), str: 45, dex: 25, int: 10, skills: [['animaltaming', 50], ['animallore', 30], ['veterinary', 20]], town: 'quay' }), b = R.buildCharacter(v.value);
  const ch = R.characterFromRows({ name: b.name, str: b.str, dex: b.dex, int: b.int, skills: b.skills, stat_locks: b.statLocks, appearance: b.appearance }, b.items.map((i: any, n: number) => Object.assign({ id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0') }, i)));
  ch.skills.animaltaming.v = Math.round(v0 * 10); return ch;
}
function band(lo: number, hi: number) {
  let sec = 0;   // seconds of play; the world's day and night follow it
  const w = new World(T, { creatures: { data: DATA, sim: SIM, clock: worldClock(SIM, () => CLOCK_EPOCH_MS + sec * 1000), seed: SEED }, combat: { SF, seed: SEED + 4 } });
  const ch = tamer(lo), n = { tries: 0, tamed: 0, fights: 0, angry: 0, kinds: {} as Record<string, number>, mad: {} as Record<string, number> }; let ended = false;
  w.setSink((_a: any, t: string, p: any) => { if (t === 'combat' && p.k === 'pet' && ['tamed', 'failed', 'stop'].includes(p.ph)) { ended = true; if (p.ph === 'tamed') n.tamed++; if (p.ph === 'stop') n.angry++; else n.tries++; } });
  w.openRealm('r'); const pop = w.populations.get('r')!;
  let at = { x: shrine.x, y: shrine.y }; for (let r = 0; r < 12 && !COL.canStand(T.world, at.x, at.y); r++) at = { x: shrine.x + r, y: shrine.y + r };
  const a = w.add({ characterId: 'd', accountId: 'ad', realmId: 'r', info: { characterId: 'd', name: 'Dorna', body: 'female', appearance: {}, title: null, town: 'quay', equip: {} } as any, position: at, stam: SF.maxStam(ch), ctx: MV.ctxFor(SF, ch), ch, bound: TOWN } as any).actor as any; a.viewing = true;
  const put = (x: number, y: number) => { a.s.x = x; a.s.y = y; (w as any).place(a); }, skip = new Map<number, number>();
  let goal: any = null, way: number[] = [], plan = 0, busy = 0, idle = 0, walk = 0, work = 0, none = 0, fight = 0;
  const S = ch.skills.animaltaming, end = HOURS * 3600, DT = .5;
  const teaches = (c: any) => { const val = SK.value(ch, 'animaltaming'); const m = SK.TAME_MIN[c.type]; return typeof m === 'number' && !c.pet && !c.dead && !c.d.boss && !c.hidden && !c.practice && !/^(sm|fx|mimic|gm):/.test(c.sp.key) && val >= m && val < m + 25 && !((skip.get(c.nid) || 0) > sec) && !((n.mad[c.type] || 0) >= 4 && (n.mad[c.type] || 0) > 2 * (n.kinds[c.type] || 0)); };   // a kind that goes for you on sight is left alone after a few vain walks to it
  for (; sec < end && S.v < hi * 10; sec += DT) {
    for (let i = 0; i < DT / MV.STEP; i++) { a.hp = 1e5; a.poison = undefined; w.step(); }
    if (!(w as any).tames.has('d') && sec >= busy) { const foe = [...pop.creatures].find(c => c.target === a.nid && !c.pet && !c.dead && Math.hypot(c.s.x - a.s.x, c.s.y - a.s.y) < 6); if (foe && ONSIGHT && teaches(foe) && !(w as any).tameAngry(pop, foe, a.nid)) goal = foe; else if (foe) { pop.hurt(foe, 1e6, a); if (goal === foe) goal = null; busy = sec + FIGHT; fight += FIGHT; n.fights++; } }
    if (ended) { ended = false; if (goal && !goal.pet && !goal.dead) { if (goal.target === a.nid) { skip.set(goal.nid, sec + 120); goal = null; } } else goal = null; }
    if ((w as any).tames.has('d') || sec < busy) { work += DT; continue; }
    if (sec < idle) { none += DT; continue; }
    if (goal && !teaches(goal)) goal = null;
    if (!goal || sec >= plan) { const want = new Map<number, any>(); if (goal) want.set(cellOf(goal.s.x, goal.s.y), goal); else for (const c of pop.creatures) if (teaches(c)) want.set(cellOf(c.s.x, c.s.y), c);
      // boxed in (nothing reachable): back to town, a minute lost
      const f = nearest(a.s.x, a.s.y, want); if (!f) { none += DT; idle = sec + 60; goal = null; put(at.x, at.y); continue; } goal = f.c; way = f.way.slice(1); plan = sec + 4; }
    let gd = Math.hypot(goal.s.x - a.s.x, goal.s.y - a.s.y);
    if (gd > SF.TAME.range) { walk += DT; let left = RUN * DT;
    while (left > 0) { const to = gd < 9 || !way.length ? goal.s : { x: (way[0] % GW + .5) * G, y: (((way[0] / GW) | 0) + .5) * G }, dx = to.x - a.s.x, dy = to.y - a.s.y, d = Math.hypot(dx, dy);
      if (d <= left && to !== goal.s) { put(to.x, to.y); left -= d; way.shift(); continue; }
      const s = Math.min(left, to === goal.s ? Math.max(0, d - .8) : d); if (d > 0) put(a.s.x + dx / d * s, a.s.y + dy / d * s); break; }
      gd = Math.hypot(goal.s.x - a.s.x, goal.s.y - a.s.y); }
    if (gd <= SF.TAME.range) {
      const why = w.pet('d', { op: 'tame', nid: goal.nid }); work += DT;
      if (!why) n.kinds[goal.type] = (n.kinds[goal.type] || 0) + 1;
      else if (/followers/.test(why)) { const l = (w as any).livePets(a); for (const c of l) w.pet('d', { op: 'release', nid: c.nid }); busy = sec + l.length * RELEASE; }
      else if (!/not ready|already/.test(why)) { if (/angry/.test(why)) { n.angry++; n.mad[goal.type] = (n.mad[goal.type] || 0) + 1; } skip.set(goal.nid, sec + 120); goal = null; }
    }
  }
  const gained = (S.v - lo * 10) / 10;
  return { band: lo + '-' + hi, gained, hours: sec / 3600, perPoint: gained ? sec / 60 / gained : null, triesPerPoint: gained ? n.tries / gained : null, bandHours: gained ? sec / 3600 / gained * (hi - lo) : null, walking: walk / sec, taming: work / sec, nothing: none / sec, tries: n.tries, tamed: n.tamed, fights: n.fights, angry: n.angry, mad: n.mad, kinds: n.kinds };
}
const out = BANDS.map(([lo, hi]) => { const r = band(lo, hi); if (!has('json')) console.log(`${r.band.padEnd(7)} +${r.gained.toFixed(1)} in ${r.hours.toFixed(1)} h: ${r.perPoint ? r.perPoint.toFixed(1) : '-'} min and ${r.triesPerPoint ? r.triesPerPoint.toFixed(0) : '-'} tries a point, ${r.bandHours ? r.bandHours.toFixed(1) : '-'} h for the band; ${(r.walking * 100).toFixed(0)} % walking, ${(r.nothing * 100).toFixed(0)} % nothing to tame, ${r.fights} fights, refused ${JSON.stringify(r.mad)}; ${JSON.stringify(r.kinds)}`); return r; });
if (has('json')) console.log(JSON.stringify(out));
