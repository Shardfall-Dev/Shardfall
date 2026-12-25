/* UOR-1d — escort journeys online (docs/design/BOARDS_AND_ESCORTS.md). The rules are src/boards.js (SF.ESCORT): the offers of a
   town's bank, the pay, the nerve, the deadline. This file holds the traveller's body and its walk.
     · A traveller is a body of the interest grid, kind 'folk' (actor.enter, the page draws it like any townsperson: the wardrobe
       dresses it by its id), made when a journey is taken and taken out when it ends. It is nobody's row: nothing of it is saved,
       a journey ends when the character leaves the world, dies, or loses them.
     · It follows by trail, not by search: the character's own steps are remembered (a point every 0.8 m) and the traveller walks
       them in order, so it goes where the character could go, through the doors and over the bridges the character crossed. A
       step that stays blocked for two seconds puts it back on the trail. It keeps 2 m behind and walks a little under the
       character's walking pace (SF.ESCORT.SPEED), faster when it has fallen well behind.
     · 2026-12-17 (AI audit stage 5): a traveller wedged for two seconds is no longer set down on the trail ahead (a visible jump):
       it walks round to its character on a tile path (walkround.ts: sliced, a small budget of its own), then takes up the trail
       again from there. Without a router (a bare test) it waits where it is.
   Pure of I/O: the caller (World) owns time, the grid (place / unplace), the realm's walkable view and what it tells the page. */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import { newFolk, type Folk } from './townsfolk';
import type { Fighter } from './merchant';
import type { WorldSystem } from './living';
import { roundNav, roundStep, freeLine, type RoundNav, type RoundCtx } from './walkround';

export interface Journey { st: any; f: Folk; fr: Fighter; cid: string; trail: number[][]; last: [number, number]; stuck: number; far: number; sentSpeed: number; carried?: boolean; nav?: RoundNav }
/* a journey set down when its character left the world (a lost signal, a restart): it comes back at their next entry within E.GRACE_MS */
export interface Parked { st: any; at: number; realm: string }
export const ESC = { gap: .8, keep: 64, behind: 2, catchUp: 6, boost: 1.35, snap: 40 /* ticks wedged before it walks round (stage 5; it used to be set down on the trail) */ };

export class Escorts {
  readonly journeys = new Map<string, Journey>();     // by character id
  readonly rest = new Map<string, number>();          // character id → wall ms before another journey is offered (in memory)
  readonly parked = new Map<string, Parked>();        // by character id: saved with the realm (escortsSystem)
  readonly byNid = new Map<number, Journey>();
  readonly stats = { rounds: 0 };                      // stage 5: travellers that had to walk round something to their character        // the traveller's body nid → its journey (a creature's blow, creatures.ts folkView)

  /* a traveller steps out beside the character */
  begin(characterId: string, st: any, nid: number, realmId: string, x: number, y: number, label: string, w: COL.World): Journey {
    const d = { id: 'esc:' + characterId.slice(0, 8) + ':' + st.id, name: st.name + ', ' + label, role: 'resident', prof: 'traveller', town: st.from, home: [x, y] as [number, number], blocks: [] };
    const f = newFolk(nid, realmId, d as any); f.act = f.doing = 'walk'; f.sent = 'walk|walk';
    const spot = freeBeside(w, x, y); f.s.x = spot[0]; f.s.y = spot[1]; f.s.sect = 0;
    const fr: Fighter = { f, prof: 'trader', hp: st.hp, max: st.max, dead: null, lastHit: -1e9, foe: 0, helpAt: -1e9, sw: { t: -1e9, ready: true } };   // the creatures' blow resolver reads a trader's outfit (merchant.ts)
    const j: Journey = { st, f, fr, cid: characterId, trail: [], last: [x, y], stuck: 0, far: 0, sentSpeed: 0 }; this.journeys.set(characterId, j); this.byNid.set(nid, j); return j;
  }
  /* the journey is over: out of both maps */
  forget(characterId: string): Journey | null { const j = this.journeys.get(characterId); if (!j) return null; this.journeys.delete(characterId); this.byNid.delete(j.f.nid); return j; }
  /* carried over water with the character (the ferry, the boat): beside them, the old trail forgotten (it ran down the other shore) */
  carry(j: Journey, w: COL.World, x: number, y: number) { const p = freeBeside(w, x, y); j.f.s.x = p[0]; j.f.s.y = p[1]; j.f.speed = 0; j.f.changed = true; j.carried = true; j.trail.length = 0; j.last = [x, y]; j.stuck = 0; j.far = 0; j.nav = undefined; }
  /* one tick of the walk: the character's place is the trail's end. Returns true when the traveller moved or changed pace (the
     caller places it and the interest grid sends the new position) */
  walk(j: Journey, ox: number, oy: number, w: COL.World, dt: number, pace: number, round?: RoundCtx): boolean {
    const f = j.f, sp0 = f.speed, x0 = f.s.x, y0 = f.s.y;
    if (Math.hypot(ox - j.last[0], oy - j.last[1]) >= ESC.gap) { j.trail.push([ox, oy]); j.last = [ox, oy]; if (j.trail.length > ESC.keep) j.trail.splice(0, j.trail.length - ESC.keep); }
    const away = Math.hypot(ox - f.s.x, oy - f.s.y);
    if (j.nav && round) return this.round(j, ox, oy, w, dt, pace, away, round, sp0, x0, y0);
    if (away <= ESC.behind && j.trail.length < 3) { f.speed = 0; f.changed = f.speed !== sp0 || !!j.carried; j.carried = false; return f.changed; }   // carried: just off a ferry or a boat, the page still shows them on the far bank
    let step = pace * dt * (away > ESC.catchUp ? ESC.boost : 1), moved = 0;
    while (step > 1e-6) {
      const t = j.trail.length ? j.trail[0] : [ox, oy], dx = t[0] - f.s.x, dy = t[1] - f.s.y, l = Math.hypot(dx, dy);
      if (l < .3) { if (j.trail.length) { j.trail.shift(); continue; } break; }
      if (!j.trail.length && l <= ESC.behind) break;   // as close as it keeps
      const s = Math.min(step, l), m = MV.walk((x, y) => COL.canStand(w, x, y), f.s, dx / l * s, dy / l * s);   // a doorway as its character takes it (issue #732)
      f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect; moved += m; step -= s;
      if (m < s * .3) { j.stuck++; break; }
    }
    if (moved > 0) j.stuck = 0;
    if (j.stuck >= ESC.snap && round) {   // wedged against something: round it to the character, walking (the trail behind is dropped)
      j.nav = roundNav(); j.nav.route = true; j.nav.planAt = round.now; j.trail.length = 0; j.last = [ox, oy]; j.stuck = 0; this.stats.rounds++;
    }
    f.speed = moved > 0 ? moved / dt : 0; f.changed = f.s.x !== x0 || f.s.y !== y0 || (f.speed === 0) !== (sp0 === 0); return f.changed;
  }
  /* stage 5: on its way round to the character (walkround.ts); the trail again once round the corner with them in the open */
  private round(j: Journey, ox: number, oy: number, w: COL.World, dt: number, pace: number, away: number, R: RoundCtx, sp0: number, x0: number, y0: number): boolean {
    const f = j.f, N = j.nav!, free = freeLine((x, y) => COL.canStand(w, x, y));
    const [tx, ty] = roundStep(N, f.s.x, f.s.y, ox, oy, R.now, R.B, R.route, free);
    if (!N.route || away <= ESC.behind) { j.nav = undefined; j.trail.length = 0; j.last = [ox, oy]; }   // round: on the trail from here
    const dx = tx - f.s.x, dy = ty - f.s.y, l = Math.hypot(dx, dy); let moved = 0;
    if (l > .05 && away > ESC.behind) { const s = Math.min(l, pace * dt * (away > ESC.catchUp ? ESC.boost : 1)); moved = MV.walk((x, y) => COL.canStand(w, x, y), f.s, dx / l * s, dy / l * s); if (moved < s * .3) moved += COL.moveBy(w, f.s, -dy / l * s * .5, dx / l * s * .5); f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect; }
    f.speed = moved > 0 ? moved / dt : 0; f.changed = f.s.x !== x0 || f.s.y !== y0 || (f.speed === 0) !== (sp0 === 0); return f.changed;
  }
}

/* the public face of a traveller for actor.enter: the same fields as a townsperson's (townsfolk.ts payload) */
const r2 = (v: number) => Math.round(v * 100) / 100;
export const escortPayload = (f: Folk) => ({ kind: 'folk', nid: f.nid, x: r2(f.s.x), y: r2(f.s.y), sect: f.s.sect, speed: r2(f.speed), id: f.d.id, name: f.d.name, role: f.d.role, prof: f.d.prof, town: f.d.town, hx: f.d.home[0], hy: f.d.home[1], act: f.act, doing: f.doing });

/* a free spot beside (x, y): the first of eight around it that a body can stand on, else the spot itself */
function freeBeside(w: COL.World, x: number, y: number): [number, number] {
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + .7, px = x + Math.cos(a) * 1.4, py = y + Math.sin(a) * 1.4; if (COL.canStand(w, px, py)) return [px, py]; }
  return [x, y];
}

/* the realm's parked journeys as a living-system row (game.world_state, key 'escorts'): a journey that is on now is written as parked
   (quantised to the minute, so an unchanged journey does not rewrite the row every pulse). Rest times are not kept. held: journeys whose fee is paid and not yet
   in the database: still written as they were, except in the write that carries the fee (claims.ts). */
export function escortsSystem(SF: () => any, E: () => Escorts, journeysOf: () => { cid: string; st: any }[], realmId: string, wall: () => number, note: (what: string, extra: Record<string, unknown>) => void = () => {}, held: (writer?: string) => { c: string; st: any; at: number }[] = () => []): WorldSystem {
  return { key: 'escorts', version: 1,
    restore(saved) {
      if (!saved) return; if (saved.version !== 1) throw new Error('escorts row: unknown version ' + saved.version);
      const rows: any[] = Array.isArray((saved.data as any)?.rows) ? (saved.data as any).rows : [], R = SF().ESCORT; let kept = 0, dropped = 0;
      for (const r of rows) { const st = R.resume({ st: r && r.st, at: r && r.at }, wall()); if (!st || typeof r.c !== 'string') { dropped++; continue; } E().parked.set(r.c, { st: r.st, at: r.at, realm: realmId }); kept++; }
      note('escorts restored', { realm: realmId, kept, dropped });
    },
    pulse() { const now = wall(), R = SF().ESCORT; for (const [c, p] of E().parked) if (p.realm === realmId && now - p.at > R.GRACE_MS) E().parked.delete(c); },
    snapshot: ctx => { const E_ = E(), q = Math.floor(wall() / 60000) * 60000, rows: any[] = [];
      for (const [c, p] of E_.parked) if (p.realm === realmId) rows.push({ c, st: p.st, at: p.at });
      for (const j of journeysOf()) rows.push({ c: j.cid, st: j.st, at: q });
      for (const h of held(ctx && ctx.writer)) if (!rows.some(r => r.c === h.c)) rows.push(h);
      rows.sort((a, b) => (a.c < b.c ? -1 : 1)); return { rows }; } };
}
