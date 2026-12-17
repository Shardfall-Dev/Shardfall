/* 2026-12-17 (AI navigation audit stage 5, docs/qa/2026-12-17-ai-navigation-stage4.md): a townsperson-shaped body that has to get
   somewhere round what is in its way: an escorted traveller back to its character's trail, Hale back to his place on the road. Before,
   both were set down where they should be once wedged (a visible jump). Now they walk round:
     · straight while that gains ground (judged over ROUND.window s, never by one tick's movement);
     · a window that gains none sends it round on a tile path, the game's own search on the townsfolk's ground (the caller's router),
       in slices from a small budget of its own per realm and tick (ROUND.tickNodes, ROUND.tickMs; these walkers never searched before,
       no other budget is raised), planned again when the goal has moved ROUND.moved m;
     · once round the corner with the goal in the open, straight again.
   Pure of I/O: the caller moves the body (COL.moveBy) toward the point this returns. */

export interface RouteSearch { status: 'running' | 'found' | 'failed'; expanded: number; path: [number, number][] | null; step(n: number): 'running' | 'found' | 'failed' }
/* a search from (x0, y0) to (x1, y1) within pad tiles of both, at most nodes nodes; null: none can be made here */
export type Router = (x0: number, y0: number, x1: number, y1: number, pad: number, nodes: number) => RouteSearch | null;
export const ROUND = { window: 1, gain: .3, moved: 2, replan: 3, retry: 2, pad: 14, nodes: 3000, tickNodes: 300, tickMs: .25, slice: 32, perTick: 2 };

export interface RoundNav { prog: { t: number; d: number } | null; route: boolean; path: [number, number][] | null; wi: number; search: RouteSearch | null; planAt: number; gx: number; gy: number; rest?: number[] }
export const roundNav = (): RoundNav => ({ prog: null, route: false, path: null, wi: 0, search: null, planAt: 0, gx: 0, gy: 0 });

/* one realm's search budget for a tick: begin() at the start of each tick, before the walkers */
export class RoundBudget {
  left = 0; until = 0; plans = 0;
  readonly stats = { plans: 0, noPath: 0, stalls: 0, nodes: 0 };
  begin() { this.left = ROUND.tickNodes; this.until = performance.now() + ROUND.tickMs; this.plans = 0; }
}

/* what a walker needs from the world for a walk round: the world time (s), its realm's budget this tick, the router */
export interface RoundCtx { now: number; B: RoundBudget; route: Router }

/* the point to walk toward this tick, on the way to (gx, gy) from (x, y). free(ax, ay, bx, by): the body could walk that line */
export function roundStep(N: RoundNav, x: number, y: number, gx: number, gy: number, now: number, B: RoundBudget, route: Router | undefined,
  free: (ax: number, ay: number, bx: number, by: number) => boolean): [number, number] {
  const d = Math.hypot(gx - x, gy - y);
  const left = () => N.path && N.rest ? Math.hypot(N.path[N.wi][0] - x, N.path[N.wi][1] - y) + N.rest[N.wi] : d;   // on a path, ground is gained along it (round by a gate it first walks away)
  if ((N.path || N.search) && Math.hypot(N.gx - gx, N.gy - gy) > ROUND.moved) { N.path = null; N.search = null; N.planAt = Math.min(N.planAt, now); }   // the goal moved on
  const m = left();
  if (!N.prog) N.prog = { t: now, d: m };
  else if (now - N.prog.t >= ROUND.window) {
    if (!(m < N.prog.d - ROUND.gain) && d > .5 && !free(x, y, gx, gy)) {   // no ground gained and something in the way
      B.stats.stalls++; if (!N.route) { N.route = true; N.planAt = now; } else if (N.path) { N.path = null; N.planAt = now; } }
    N.prog = { t: now, d: m };
  }
  if (!N.route || !route) return [gx, gy];
  if (!N.search && !N.path && now >= N.planAt && B.plans < ROUND.perTick) {
    B.plans++; B.stats.plans++; N.gx = gx; N.gy = gy; N.search = route(x, y, gx, gy, ROUND.pad, ROUND.nodes); N.planAt = N.search ? Infinity : now + ROUND.retry; }
  if (N.search) {
    const S = N.search; let st = S.status;
    while (st === 'running' && B.left > 0 && performance.now() < B.until) { const e0 = S.expanded; st = S.step(Math.min(ROUND.slice, B.left)); const n = Math.max(1, S.expanded - e0); B.left -= n; B.stats.nodes += n; }
    if (st !== 'running') { N.search = null;
      if (st === 'found' && S.path) { N.path = S.path; N.wi = 0; N.planAt = now + ROUND.replan; N.rest = suffix(S.path); N.prog = null; }
      else { N.path = null; N.planAt = now + ROUND.retry; B.stats.noPath++; } }
  }
  const P = N.path; if (!P) return [gx, gy];
  while (N.wi < P.length - 1) { const l = Math.hypot(P[N.wi][0] - x, P[N.wi][1] - y); if (l < .05 || (l < .35 && free(x, y, P[N.wi + 1][0], P[N.wi + 1][1])) || (N.wi === 0 && free(x, y, P[1][0], P[1][1]))) N.wi++; else break; }
  const last = P[P.length - 1];
  if ((N.wi >= P.length - 1 && Math.hypot(last[0] - x, last[1] - y) < .35) || (d < 6 && free(x, y, gx, gy))) {   // walked, or the goal is in the open: straight again
    N.path = null; N.route = false; N.prog = null; return [gx, gy]; }
  return P[N.wi];
}

/* the line from a to b a body can walk (6 samples a metre), on the realm's view */
export const freeLine = (stand: (x: number, y: number) => boolean) => (ax: number, ay: number, bx: number, by: number) => {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6)); for (let i = 1; i <= n; i++) if (!stand(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; return true;
};

/* each point's way left to the path's end */
function suffix(P: [number, number][]) { const r = new Array<number>(P.length).fill(0); for (let i = P.length - 2; i >= 0; i--) r[i] = r[i + 1] + Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); return r; }
