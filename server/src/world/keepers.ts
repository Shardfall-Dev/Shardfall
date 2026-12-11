/* MP-04-02h — the keepers' own routines online (docs/server/TOWNSFOLK.md "The keepers' routines").
   Offline (src/mynoc-people.js mypDo) three of Mynoc's keepers have a routine of their own: Brega the forgemistress works the forge
   (heat at the hearth, hammer at the anvil, quench), Veteran Gorm Ashby calls the drill in the practice yard, Lark the fiddler
   rehearses in the afternoon and plays his sets at night. Online every keeper keeps a counter (server/src/world/economy.ts), and
   a counter stays open all day, as an old-school vendor's does: online they never walk off to a meal or to bed. In the blocks of
   their day that are a routine (server/data/townsfolk.json keepers, exported by src/online.js onKeeperRoutines) they do it at their
   post:
     · forge: Brega walks her round, the hearth (7 s), the anvil (12 s, the hammer's swing on arriving: folk { swing: 1 }), the
       slack tub (7 s), as mypDo; the way between the spots is found once on the ground (a small search round her post) and walked
       at the townsfolk's pace. While a living character stands within reach of her counter she stops where she is and serves
       (the counter is wherever she stands: world.ts keeperAt). Out of the routine, or seen by nobody, she is back at her post.
     · drill: the veteran swings every 4-6 s while anyone sees him, and calls it ("Guard up!", "Again!") at most every 18 s when a
       character is within 16 m.
     · rehearse / perform: the fiddler says a line every 20 s when a character is within 16 m: a tune when townsfolk sit about
       within 8 m for the evening (doing 'social'), "…to an empty hall" when none do, the rehearsal's stops in the afternoon.
   Nothing is saved: a restart puts every keeper at the post, and where they are in a routine follows from the clock and the
   moment. Lines come from the export (the game's LIFE_LINES: drill, tune, emptyhall, again). */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import type { Keeper } from './economy';

/* [x, y, seconds there, 1 for a swing on arriving] */
export type RoundStep = [number, number, number, number];
export interface KeeperRoutine { key: string; name: string; town: string; blocks: [number, number, string][]; steps?: Record<string, RoundStep[]> }

export const KEEP = {
  thinkTicks: 20,      // a look at the clock and the routine every second
  hear: 16,            // a character this close hears the lines (mypDo: near = dist < 16)
  drillS: [4, 3],      // the next swing: 4 + (nid % 3) seconds (mypDo 'drill')
  drillSay: 18,        // the veteran's call at most this often
  setS: 20,            // a fiddler's line every 20 s
  audience: 8,         // townsfolk at their evening within this make a crowd
  arrive: .05,
  box: 8, cell: .5,    // the search for Brega's ways: this far round her post, on a grid this fine
  acts: { forge: 1, drill: 1, rehearse: 1, perform: 1 } as Record<string, 1>,
};

/* the file is ours, but a bad export must stop the boot */
export function checkKeepers(m: unknown): KeeperRoutine[] {
  if (m === undefined || m === null) return [];
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!Array.isArray(m)) throw new Error('townsfolk.json: keepers is not a list');
  const seen = new Set<string>();
  for (const k of m) {
    if (!k || typeof k.key !== 'string' || !k.key || typeof k.name !== 'string' || typeof k.town !== 'string' || !Array.isArray(k.blocks) || !k.blocks.length || seen.has(k.key)) throw new Error('townsfolk.json: bad keeper routine');
    seen.add(k.key);
    for (const b of k.blocks) if (!Array.isArray(b) || b.length !== 3 || !num(b[0]) || !num(b[1]) || !KEEP.acts[b[2]]) throw new Error('townsfolk.json: bad keeper block ' + k.key);
    if (k.steps !== undefined) {
      if (!k.steps || typeof k.steps !== 'object') throw new Error('townsfolk.json: bad keeper steps ' + k.key);
      for (const l of Object.values(k.steps) as unknown[]) if (!Array.isArray(l) || !l.length || l.some(s => !Array.isArray(s) || s.length !== 4 || !s.every(num) || s[2] <= 0)) throw new Error('townsfolk.json: bad keeper steps ' + k.key);
    }
  }
  return m as KeeperRoutine[];
}

export interface KeeperHost {
  now(): number; hour(): number;
  world(realmId: string): COL.World;                                   // the realm's walkable view (walls of magic)
  seen(realmId: string, x: number, y: number): boolean;                // can any character see this point
  hears(realmId: string, x: number, y: number, r: number): boolean;    // a living character within r
  customer(k: Keeper): boolean;                                        // a living character within reach of this counter
  audience(realmId: string, x: number, y: number, r: number): number;  // townsfolk at their evening within r
  place(k: Keeper): void;
  told(k: Keeper, act: string, say?: string, swing?: boolean): void;   // a line overhead or a swing, to those who see the keeper
}

interface Doing { k: Keeper; r: KeeperRoutine; act: string; cyc: number; next: number; sayAt: number; path: number[][] | null; wi: number; swingOn: boolean }

const inBlock = (h: number, a: number, b: number) => a <= b ? h >= a && h < b : h >= a || h < b;
export function routineAt(r: KeeperRoutine, hour: number): string | null {
  const h = ((hour % 24) + 24) % 24; for (const b of r.blocks) if (inBlock(h, b[0], b[1])) return b[2]; return null;
}

/* the ways between a keeper's post and the spots of the round, found once on the exported ground (every door open): a breadth-first
   search on a half-metre grid round the post with the body's footing (sampled steps, as townsfolk.ts Ground.free), string-pulled */
const ways = new WeakMap<COL.World, Map<string, number[][] | null>>();
function free(w: COL.World, ax: number, ay: number, bx: number, by: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6));
  for (let i = 0; i <= n; i++) if (!COL.canStand(w, ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
  return true;
}
export function wayBetween(w: COL.World, c: [number, number], a: [number, number], b: [number, number]): number[][] | null {
  let m = ways.get(w); if (!m) ways.set(w, m = new Map());
  const key = a.join(',') + '>' + b.join(','); if (m.has(key)) return m.get(key)!;
  let out: number[][] | null = null;
  if (free(w, a[0], a[1], b[0], b[1])) out = [a, b];
  else {
    const S = KEEP.cell, N = Math.round(KEEP.box * 2 / S) + 1, x0 = c[0] - KEEP.box, y0 = c[1] - KEEP.box, at = (i: number) => [x0 + (i % N) * S, y0 + Math.floor(i / N) * S];
    const near = (p: number[]) => { let best = -1, bd = Infinity; const ci = Math.round((p[0] - x0) / S), cj = Math.round((p[1] - y0) / S);
      for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const q = at(j * N + i), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd && free(w, p[0], p[1], q[0], q[1])) { bd = d; best = j * N + i; } }
      return best; };
    const s = near(a), g = near(b);
    if (s >= 0 && g >= 0) {
      const from = new Int32Array(N * N).fill(-2); from[s] = -1; const q = [s];
      for (let h = 0; h < q.length && from[g] === -2; h++) { const i = q[h], x = i % N, y = Math.floor(i / N), p = at(i);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy, j = ny * N + nx;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= N || ny >= N || from[j] !== -2) continue; const t = at(j); if (!free(w, p[0], p[1], t[0], t[1])) continue; from[j] = i; q.push(j); } }
      if (from[g] !== -2) {
        const cells: number[][] = []; for (let i = g; i >= 0; i = from[i]) cells.unshift(at(i));
        const pts = [a, ...cells, b], sm = [pts[0]]; let i = 0;   // string-pull
        while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !free(w, pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--; sm.push(pts[j]); i = j; }
        out = sm;
      }
    }
  }
  if (m.size >= 256) m.clear(); m.set(key, out); return out;   // a walk cut short starts from anywhere: keep the cache small
}

export class KeeperRoutines {
  readonly list: Doing[] = [];
  stats = { swings: 0, lines: 0, steps: 0, served: 0 };
  private tick = 0;
  constructor(readonly realmId: string, private base: COL.World, keepers: Keeper[], routines: KeeperRoutine[], private lines: Record<string, string[]>, private host: KeeperHost, private walk: number) {
    for (const r of routines) { const k = keepers.find(x => x.post.key === r.key); if (k) this.list.push({ k, r, act: '', cyc: -1, next: 0, sayAt: 0, path: null, wi: 1, swingOn: false }); }
  }
  private line(key: string, n: number) { const l = this.lines[key]; return l && l.length ? l[n % l.length] : undefined; }
  private post(d: Doing): [number, number] { return [d.k.post.x, d.k.post.y]; }
  /* to a point: on the found way, or at once where nobody sees it */
  private goTo(d: Doing, to: [number, number], seen: boolean) {
    const k = d.k, here: [number, number] = [k.s.x, k.s.y];
    if (Math.hypot(to[0] - here[0], to[1] - here[1]) <= KEEP.arrive) { d.path = null; return; }
    const way = seen ? wayBetween(this.base, this.post(d), here, to) : null;
    if (!way) { d.path = null; this.jump(d, to); return; }
    d.path = way; d.wi = 1;
  }
  private jump(d: Doing, to: [number, number]) { const k = d.k; k.s.x = to[0]; k.s.y = to[1]; k.speed = 0; k.changed = true; this.host.place(k); }
  step(dt: number) {
    const now = this.host.now(), think = this.tick++ % KEEP.thinkTicks === 0, hour = think ? this.host.hour() : 0;
    for (const d of this.list) {
      const k = d.k; if (k.speed && !d.path) { k.speed = 0; k.changed = true; }
      if (d.path) this.walkStep(d, dt);
      if (think) this.think(d, now, hour);
    }
  }
  private think(d: Doing, now: number, hour: number) {
    const k = d.k, act = routineAt(d.r, hour) || '', seen = this.host.seen(this.realmId, k.s.x, k.s.y);
    if (act !== d.act) { d.act = act; d.cyc = -1; d.next = now; }
    const round = act === 'forge' ? d.r.steps?.forge : undefined;
    if (!round || !seen) {   // out of the round (or nobody to see it): back at the post
      if (!seen) { d.path = null; if (k.s.x !== k.post.x || k.s.y !== k.post.y) this.jump(d, this.post(d)); }
      else if (!d.path && Math.hypot(k.s.x - k.post.x, k.s.y - k.post.y) > KEEP.arrive) this.goTo(d, this.post(d), true);
    }
    if (!seen || !act) return;
    if (round) {
      if (this.host.customer(k)) { if (d.path) { d.path = null; k.speed = 0; k.changed = true; } d.next = Math.max(d.next, now + 1); this.stats.served++; return; }   // she serves where she stands
      if (now < d.next) return;
      d.cyc = (d.cyc + 1) % round.length; const s = round[d.cyc]; d.next = now + s[2]; d.swingOn = !!s[3];
      this.goTo(d, [s[0], s[1]], true); this.stats.steps++;
      if (!d.path && d.swingOn) this.swing(d);
      return;
    }
    if (now < d.next) return;
    if (act === 'drill') {
      d.next = now + KEEP.drillS[0] + (k.nid % KEEP.drillS[1]);
      let say: string | undefined;
      if (now >= d.sayAt && this.host.hears(this.realmId, k.s.x, k.s.y, KEEP.hear)) { d.sayAt = now + KEEP.drillSay; say = this.line('drill', k.nid + Math.floor(now)); }
      this.stats.swings++; if (say) this.stats.lines++; this.host.told(k, act, say, true); return;
    }
    d.next = now + KEEP.setS;   // rehearse, perform
    if (!this.host.hears(this.realmId, k.s.x, k.s.y, KEEP.hear)) return;
    const key = act === 'perform' ? (this.host.audience(this.realmId, k.s.x, k.s.y, KEEP.audience) ? 'tune' : 'emptyhall') : 'again';
    const say = this.line(key, k.nid + Math.floor(now / KEEP.setS)); if (say) { this.stats.lines++; this.host.told(k, act, say); }
  }
  private swing(d: Doing) { d.swingOn = false; this.stats.swings++; this.host.told(d.k, d.act, undefined, true); }
  private walkStep(d: Doing, dt: number) {
    const k = d.k, p = d.path!, w = this.host.world(this.realmId); let left = this.walk * dt; const x0 = k.s.x, y0 = k.s.y;
    while (left > 0 && d.wi < p.length) {
      const [tx, ty] = p[d.wi], dx = tx - k.s.x, dy = ty - k.s.y, l = Math.hypot(dx, dy);
      if (l <= left) { if (!COL.canStand(w, tx, ty)) { d.path = null; break; } k.s.x = tx; k.s.y = ty; left -= l; d.wi++; continue; }
      const nx = k.s.x + dx / l * left, ny = k.s.y + dy / l * left; if (!COL.canStand(w, nx, ny)) { d.path = null; break; }   // a wall of magic in the way: she stops there
      k.s.x = nx; k.s.y = ny; left = 0;
    }
    const mx = k.s.x - x0, my = k.s.y - y0, moved = Math.hypot(mx, my);
    if (moved > 0) { k.s.sect = MV.facing(k.s.sect, mx / moved, my / moved) ?? k.s.sect; k.speed = moved / dt; k.changed = true; this.host.place(k); }
    if (d.path && d.wi >= p.length) { d.path = null; k.speed = 0; k.changed = true; if (d.swingOn) this.swing(d); }
    else if (!d.path) { k.speed = 0; k.changed = true; }
  }
}
