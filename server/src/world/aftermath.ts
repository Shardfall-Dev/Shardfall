/* What a robbery leaves on the cart road (docs/server/ROAD_AFTERMATH.md; the Living Wilderness plan's W53 broken wagon, with the
   robbers' way out of W25). On by default (Asmax, 2026-12-23); ROAD_AFTERMATH=off turns it off.
   When Tobin has to abandon his cart, or dies on the road, the spot keeps a scene for a while: a split wheel, torn packing and the
   ruts of the cart. If raiders carried something off, their boot prints lead away along the way they really took, as far as the
   first of them has got, and no further: raiders who were beaten leave no trail, and a restart ends it where it was.
     · everyone near sees the scene, the ruts and the first ROAD.open metres of prints, and may examine it (the words are the
       server's); nobody needs a skill for that;
     · Tracking ("people") close to the prints reads them further: ROAD.read metres and ROAD.perSkill for each point of skill, half
       of that once they are old. Reading again further on carries on from there. Only the tracker is told;
     · fresh for ROAD.old, then weathered, gone after ROAD.gone.
   It is evidence only. It holds no item and no gold, moves nothing, names nobody and rolls no dice, so with the switch on every
   other system still draws the same numbers. Told as combat { k: 'road' } to those near (src/roadscene.js), looked at once a second.
   Saved as the living system 'road_scenes', in wall-clock time: a scene ages while the server is down. */
import type { WorldSystem } from './living';

export const ROAD = {
  version: 1,
  show: 46, hide: 58,       // a character this close is told of a scene; this far away it is taken down again
  keep: 3,                  // scenes a realm holds at most: the oldest goes first
  merge: 60, mergeMs: 5 * 60_000,   // the cart abandoned and then its driver killed: one scene, not two
  old: 10 * 60_000, gone: 30 * 60_000,
  open: 10,                 // metres of prints anyone can see
  read: 10, perSkill: .5,   // metres Tracking adds: at once, and for each point of skill
  reach: 8,                 // Tracking reads prints this close
  back: 5,                  // how far behind you the prints stay drawn as you follow them
  step: 1.1, side: .22,     // a stride, and how far each foot falls from the middle
  ruts: 6,                  // metres of ruts, back along the way the cart came
  maxTrail: 24, maxLen: 200,
};
export type SceneWhat = 'cart' | 'body';
export interface Scene { id: string; x: number; y: number; what: SceneWhat; at: number; dir: number; trail: [number, number][] }
export interface SceneSave { v: number; n: number; scenes: Scene[] }
/* what the scene needs of a raid (raids.ts Raid): who took something, and how many waypoints of the way down each still has to climb */
export interface RaidView { phase: string; members: { i: number; took: boolean }[] }
export interface Watcher { key: object; x: number; y: number; send(p: object): void }
export interface AftermathHost {
  wall(): number;                                  // wall-clock ms
  stand(x: number, y: number): boolean;            // open ground
  raid(): RaidView | null;                         // the raid on the road now
  way(): [number, number][];                       // the raiders' way down from their camp to the ambush point
  watchers(): Watcher[];                           // the characters watching the realm
}
type Mark = [number, number, number];              // x, y, and which way the foot points, in sixteenths of a turn

const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];   // of the map: x east, y south
export const heading = (dx: number, dy: number) => DIRS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
const r2 = (v: number) => Math.round(v * 100) / 100;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/* the wreck lies along the road (cr_cart_wreck_x or _y); the page shows older pieces while the camp kit's are not in its build */
const PROPS: Record<'fresh' | 'old', [string, number, number][]> = {
  fresh: [['cr_cart_wreck', 0, 0], ['cr_wheel_flat', 1.5, -1.1], ['cp_crate_broken', -1.4, 1], ['td_rubbish', .3, 1.6]],
  old: [['cr_cart_wreck', 0, 0], ['cr_wheel_flat', 1.5, -1.1], ['td_rubbish', .3, 1.6]],
};

export class Aftermath {
  scenes: Scene[] = [];
  private n = 0;
  private showing = false;
  private raidOf = new Map<string, RaidView>();                 // scene → the raid behind it, while that raid lasts (never saved)
  private told = new WeakMap<object, Map<string, string>>();    // each connection: scene → what it was last shown
  private reads = new WeakMap<object, Map<string, [number, number]>>();   // each tracker: scene → the stretch of prints it reads
  stats = { scenes: 0, trails: 0, reads: 0 };
  constructor(readonly realmId: string, private host: AftermathHost) {}

  /* the cart was abandoned, or its driver fell, at a point of the road; dir: the way the cart was going (radians) */
  incident(x: number, y: number, what: SceneWhat, dir = 0) {
    if (!fin(x) || !fin(y)) return;
    const now = this.host.wall(), raid = this.host.raid(), live = raid && raid.phase !== 'home' ? raid : null;
    let s = this.scenes.find(o => now - o.at < ROAD.mergeMs && Math.hypot(o.x - x, o.y - y) < ROAD.merge);
    if (s) { if (what === 'body') s.what = 'body'; }
    else {
      s = { id: 'r' + ++this.n, x: r2(x), y: r2(y), what, at: now, dir: r2(fin(dir) ? dir : 0), trail: [] };
      this.scenes.push(s); this.stats.scenes++;
      while (this.scenes.length > ROAD.keep) this.raidOf.delete(this.scenes.shift()!.id);
    }
    if (live && !this.raidOf.has(s.id)) this.raidOf.set(s.id, live);
  }
  phase(s: Scene): 'fresh' | 'old' | 'gone' { const a = this.host.wall() - s.at; return a >= ROAD.gone ? 'gone' : a >= ROAD.old ? 'old' : 'fresh'; }

  /* once a second: scenes age, the robbers' prints lengthen as they go, and those near are told what changed */
  step() {
    if (this.scenes.length) this.scenes = this.scenes.filter(s => { if (this.phase(s) !== 'gone') return true; this.raidOf.delete(s.id); return false; });
    if (this.raidOf.size) { const now = this.host.raid(); for (const s of this.scenes) this.follow(s, now); }
    if (!this.scenes.length && !this.showing) return;
    for (const v of this.host.watchers()) this.tell(v);
    this.showing = this.scenes.length > 0;   // one more look after the last scene, to take it down everywhere
  }
  private follow(s: Scene, now: RaidView | null) {
    const raid = this.raidOf.get(s.id); if (!raid) return;
    if (now !== raid) { this.raidOf.delete(s.id); return; }     // over: the prints end where the last robber got to
    if (raid.phase !== 'home') return;
    const way = this.host.way(), took = raid.members.filter(m => m.took); if (!took.length) return;
    const n = Math.min(ROAD.maxTrail, Math.max(...took.map(m => way.length - m.i)));
    if (n <= s.trail.length) return;
    if (!s.trail.length) this.stats.trails++;
    s.trail = way.slice().reverse().slice(0, n).map(p => [p[0], p[1]] as [number, number]);
  }

  /* ---------- the prints ---------- */
  private line(s: Scene): [number, number][] { return s.trail.length ? [[s.x, s.y], ...s.trail] : []; }
  length(s: Scene) { const l = this.line(s); let d = 0; for (let i = 1; i < l.length; i++) d += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return Math.min(ROAD.maxLen, d); }
  /* a point on the prints, `d` metres from the scene, and the direction there */
  private along(s: Scene, d: number) {
    const l = this.line(s);
    for (let i = 1; i < l.length; i++) {
      const dx = l[i][0] - l[i - 1][0], dy = l[i][1] - l[i - 1][1], L = Math.hypot(dx, dy);
      if (L > 0 && (d <= L || i === l.length - 1)) { const k = Math.min(1, d / L); return { x: l[i - 1][0] + dx * k, y: l[i - 1][1] + dy * k, dx: dx / L, dy: dy / L }; }
      d -= L;
    }
    return { x: s.x, y: s.y, dx: 1, dy: 0 };
  }
  /* the footfalls between two distances: left and right in turn, none where nobody can stand */
  marks(s: Scene, from: number, to: number): Mark[] {
    const out: Mark[] = [];
    for (let k = Math.max(1, Math.ceil(from / ROAD.step)); k * ROAD.step <= to; k++) {
      const p = this.along(s, k * ROAD.step), side = k % 2 ? ROAD.side : -ROAD.side, x = r2(p.x - p.dy * side), y = r2(p.y + p.dx * side);
      if (this.host.stand(x, y)) out.push([x, y, (Math.round(Math.atan2(p.dy, p.dx) / (Math.PI / 8)) + 16) % 16]);
    }
    return out;
  }
  /* the nearest point of the prints to a place: how far along, and how far off */
  private nearest(s: Scene, x: number, y: number, len: number) {
    let at = 0, off = Infinity;
    for (let d = 0; d <= len; d += .5) { const p = this.along(s, d), o = Math.hypot(p.x - x, p.y - y); if (o < off) { off = o; at = d; } }
    return { at, off };
  }

  /* ---------- what a look says: only what can be seen there ---------- */
  words(s: Scene): string {
    const old = this.phase(s) === 'old', len = this.length(s);
    const what = s.what === 'body' ? (old ? 'A cart was wrecked here and someone fell beside it, a while ago now.' : 'A cart was wrecked here, and someone fell beside it. This has only just happened.')
      : old ? 'A cart was forced off its wheels here. The packing has begun to blow away.' : 'A cart was forced to a stop here, and not long ago: a wheel is split and torn packing lies about.';
    if (!len) return what + (old ? ' Whatever tracks there were are gone.' : ' You can make out no trail leading away.');
    const p = this.along(s, Math.min(len, ROAD.open));
    return what + ` ${old ? 'Faint' : 'Deep'} boot prints lead off to the ${heading(p.x - s.x, p.y - s.y)}.`;
  }

  /* ---------- Tracking ("people", the roll already made): the line the tracker hears, or null when no prints are close ---------- */
  read(v: Watcher, skill: number): string | null {
    let best: { s: Scene; at: number; off: number; len: number } | null = null;
    for (const s of this.scenes) {
      if (!s.trail.length || this.phase(s) === 'gone' || Math.hypot(s.x - v.x, s.y - v.y) > ROAD.maxLen + ROAD.reach) continue;
      const len = this.length(s), q = this.nearest(s, v.x, v.y, len); if (q.off <= ROAD.reach && (!best || q.off < best.off)) best = { s, len, ...q };
    }
    if (!best) return null;
    const { s, at, len } = best, span = (ROAD.read + Math.max(0, Math.min(100, skill)) * ROAD.perSkill) * (this.phase(s) === 'old' ? .5 : 1), to = Math.min(len, Math.max(ROAD.open, at + span));
    let m = this.reads.get(v.key); if (!m) this.reads.set(v.key, m = new Map());
    m.set(s.id, [Math.max(0, at - ROAD.back), to]); this.stats.reads++; this.tell(v);
    if (len - at < 3) return 'The boot prints end here.';
    const a = this.along(s, at), b = this.along(s, to);
    return `You pick out the boot prints of whoever left the cart. They run on to the ${heading(b.x - a.x, b.y - a.y)}.`;
  }

  /* ---------- told to one connection: what is new since it was last told ---------- */
  private tell(v: Watcher) {
    let m = this.told.get(v.key); const rd = this.reads.get(v.key);
    if (m) for (const id of [...m.keys()]) { const s = this.scenes.find(o => o.id === id); if (!s || this.away(v, s, rd) > ROAD.hide) { m.delete(id); if (rd) rd.delete(id); v.send({ k: 'road', id, ph: 'gone' }); } }
    for (const s of this.scenes) {
      if (this.away(v, s, rd) > (m && m.has(s.id) ? ROAD.hide : ROAD.show)) continue;
      const ph = this.phase(s), len = this.length(s), seg = rd && rd.get(s.id), sig = [ph, s.what, s.trail.length, seg ? seg.join('-') : ''].join('|');
      if (m && m.get(s.id) === sig) continue;
      if (!m) this.told.set(v.key, m = new Map()); m.set(s.id, sig);
      const open = Math.min(len, ROAD.open), prints = this.marks(s, 0, open); if (seg && seg[1] > open) prints.push(...this.marks(s, Math.max(open + .01, seg[0]), seg[1]));
      v.send({ k: 'road', id: s.id, ph, x: s.x, y: s.y, dir: s.dir, ruts: ROAD.ruts, say: this.words(s), p: this.props(s), m: prints });
    }
  }
  private away(v: Watcher, s: Scene, rd: Map<string, [number, number]> | undefined) {
    let d = Math.hypot(s.x - v.x, s.y - v.y); const seg = rd && rd.get(s.id);
    if (seg) for (const at of [seg[0], (seg[0] + seg[1]) / 2, seg[1]]) { const p = this.along(s, at); d = Math.min(d, Math.hypot(p.x - v.x, p.y - v.y)); }
    return d;
  }
  private props(s: Scene) {
    const lie = Math.abs(Math.cos(s.dir)) >= Math.abs(Math.sin(s.dir)) ? '_x' : '_y';
    return PROPS[this.phase(s) === 'old' ? 'old' : 'fresh'].map(([k, dx, dy]) => [k === 'cr_cart_wreck' ? k + lie : k, dx, dy] as [string, number, number]).map(([id, dx, dy]) => this.host.stand(s.x + dx, s.y + dy) ? [id, r2(s.x + dx), r2(s.y + dy)] : [id, s.x, s.y]);
  }

  /* ---------- the save ---------- */
  pack(): SceneSave { return { v: ROAD.version, n: this.n, scenes: this.scenes.map(s => ({ ...s, trail: s.trail.map(p => [p[0], p[1]] as [number, number]) })) }; }
  restore(d: SceneSave) {
    const pt = (p: unknown) => Array.isArray(p) && p.length === 2 && fin(p[0]) && fin(p[1]);
    if (!d || d.v !== ROAD.version || !Number.isSafeInteger(d.n) || d.n < 0 || !Array.isArray(d.scenes)) throw new Error('road_scenes row: unknown shape');
    for (const s of d.scenes) if (!s || typeof s.id !== 'string' || !fin(s.x) || !fin(s.y) || !fin(s.at) || !fin(s.dir) || (s.what !== 'cart' && s.what !== 'body') || !Array.isArray(s.trail) || s.trail.length > ROAD.maxTrail || !s.trail.every(pt)) throw new Error('road_scenes row: bad scene');
    this.n = d.n; this.raidOf.clear(); this.scenes = d.scenes.slice(-ROAD.keep).map(s => ({ id: s.id, x: s.x, y: s.y, what: s.what, at: Math.min(s.at, this.host.wall()), dir: s.dir, trail: s.trail.map(p => [p[0], p[1]] as [number, number]) })).filter(s => this.phase(s) !== 'gone');
  }
}

export function aftermathSystem(of: () => Aftermath, note: (what: string, extra: Record<string, unknown>) => void = () => {}): WorldSystem {
  return { key: 'road_scenes', version: ROAD.version,
    restore(saved) {
      if (!saved) return; if (saved.version !== ROAD.version) throw new Error('road_scenes row: unknown version ' + saved.version);
      const a = of(); a.restore(saved.data as SceneSave); note('road scenes restored', { realm: a.realmId, scenes: a.scenes.length });
    },
    snapshot: () => of().pack() };
}
