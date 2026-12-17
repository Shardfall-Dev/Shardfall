/* 2026-12-17 (AI-04): the game's tile search (src/world.js SIM.newSearch), the same A* node for node, made cheaper for the server's
   tick: the open heap keeps its keys and priorities in typed arrays (no pair arrays to make and drop), the eight steps are unrolled
   constants, and the goal test needs no square root. Same options, same 'running' / 'found' / 'failed' slices, same path; the
   townsfolk's search queue (townsfolk.ts serve) gets several times the nodes out of the same 1.5 ms. tests/server/unit/gridsearch.test.ts
   checks it against SIM.newSearch on real routes. */
import type { SimSearch } from '../../../shared/game-rules-adapter';

export interface SearchOpts { sx: number; sy: number; gx: number; gy: number; passable(x: number, y: number): boolean; canStep?(x: number, y: number, nx: number, ny: number): boolean;
  cost?(x: number, y: number): number; minCost?: number; maxNodes?: number; goalR?: number; bounds?: number[] }
const KW = 1 << 16, SQ2 = Math.SQRT2;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], LEN = [1, 1, 1, 1, SQ2, SQ2, SQ2, SQ2];

export function newSearch(o: SearchOpts): SimSearch {
  const minC = o.minCost || 1, maxNodes = o.maxNodes || 20000, goalR = o.goalR || 0, gr2 = (goalR + 1e-9) * (goalR + 1e-9), b = o.bounds;
  const cost = o.cost, pass = o.passable, canStep = o.canStep, gx = o.gx, gy = o.gy;
  const bx0 = b ? b[0] : -Infinity, by0 = b ? b[1] : -Infinity, bx1 = b ? b[2] : Infinity, by1 = b ? b[3] : Infinity;
  const oct = (x: number, y: number) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return (dx + dy + (SQ2 - 2) * (dx < dy ? dx : dy)) * minC; };
  const g = new Map<number, number>(), par = new Map<number, number>(), closed = new Set<number>();
  /* the open heap: SIM's heap() exactly (the same sift, so the same order among equal priorities), on typed arrays */
  let hf = new Float64Array(256), hk = new Float64Array(256), hn = 0;
  const push = (f: number, k: number) => {
    if (hn === hf.length) { const nf = new Float64Array(hn * 2), nk = new Float64Array(hn * 2); nf.set(hf); nk.set(hk); hf = nf; hk = nk; }
    let i = hn++; hf[i] = f; hk[i] = k;
    while (i) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; const tf = hf[p], tk = hk[p]; hf[p] = hf[i]; hk[p] = hk[i]; hf[i] = tf; hk[i] = tk; i = p; }
  };
  const pop = () => {
    const top = hk[0]; hn--;
    if (hn) { hf[0] = hf[hn]; hk[0] = hk[hn]; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hn && hf[l] < hf[m]) m = l; if (r < hn && hf[r] < hf[m]) m = r; if (m === i) break; const tf = hf[m], tk = hk[m]; hf[m] = hf[i]; hk[m] = hk[i]; hf[i] = tf; hk[i] = tk; i = m; } }
    return top;
  };
  const k0 = o.sy * KW + o.sx; g.set(k0, 0); push(oct(o.sx, o.sy), k0);
  const s: any = { status: 'running', path: null, expanded: 0, reason: null };
  s.step = (budget: number) => {
    if (s.status !== 'running') return s.status; let n = 0;
    while (hn && n < budget) {
      const k = pop(); if (closed.has(k)) continue; closed.add(k); n++; s.expanded++;
      const x = k % KW, y = (k - x) / KW, ex = x - gx, ey = y - gy;
      if (ex * ex + ey * ey <= gr2) { const path: number[][] = []; let c: number | undefined = k; while (c !== undefined) { const cx = c % KW; path.push([cx, (c - cx) / KW]); c = par.get(c); } s.path = path.reverse(); s.status = 'found'; return s.status; }
      if (s.expanded >= maxNodes) { s.status = 'failed'; s.reason = 'budget'; return s.status; }
      const gk = g.get(k)!;
      for (let d = 0; d < 8; d++) {
        const dx = DX[d], dy = DY[d], nx = x + dx, ny = y + dy;
        if (nx < bx0 || ny < by0 || nx > bx1 || ny > by1 || !pass(nx, ny)) continue;
        if (d >= 4 && (!pass(x + dx, y) || !pass(x, y + dy))) continue;   // no squeezing between two blocked corners
        if (canStep && !canStep(x, y, nx, ny)) continue;                   // walls and doors that lie on tile edges
        const nk = ny * KW + nx; if (closed.has(nk)) continue;
        const c = cost ? cost(nx, ny) : 1, ng = gk + LEN[d] * (c > minC ? c : minC), og = g.get(nk);
        if (og === undefined || ng < og) { g.set(nk, ng); par.set(nk, k); push(ng + oct(nx, ny), nk); }
      }
    }
    if (!hn && s.status === 'running') { s.status = 'failed'; s.reason = 'unreachable'; }
    return s.status;
  };
  return s as SimSearch;
}
