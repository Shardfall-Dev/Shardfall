/* UOR-1d — escort journeys online (docs/design/BOARDS_AND_ESCORTS.md). The rules are src/boards.js (SF.ESCORT): the offers of a
   town's bank, the pay, the nerve, the deadline. This file holds the traveller's body and its walk.
     · A traveller is a body of the interest grid, kind 'folk' (actor.enter, the page draws it like any townsperson: the wardrobe
       dresses it by its id), made when a journey is taken and taken out when it ends. It is nobody's row: nothing of it is saved,
       a journey ends when the character leaves the world, dies, or loses them.
     · It follows by trail, not by search: the character's own steps are remembered (a point every 0.8 m) and the traveller walks
       them in order, so it goes where the character could go, through the doors and over the bridges the character crossed. A
       step that stays blocked for two seconds puts it back on the trail. It keeps 2 m behind and walks a little under the
       character's walking pace (SF.ESCORT.SPEED), faster when it has fallen well behind.
   Pure of I/O: the caller (World) owns time, the grid (place / unplace), the realm's walkable view and what it tells the page. */
import COL = require('../../../shared/collision');
import MV = require('../../../shared/movement');
import { newFolk, type Folk } from './townsfolk';

export interface Journey { st: any; f: Folk; trail: number[][]; last: [number, number]; stuck: number; far: number; sentSpeed: number }
export const ESC = { gap: .8, keep: 64, behind: 2, catchUp: 6, boost: 1.35, snap: 40 /* ticks */ };

export class Escorts {
  readonly journeys = new Map<string, Journey>();     // by character id
  readonly rest = new Map<string, number>();          // character id → wall ms before another journey is offered (in memory)

  /* a traveller steps out beside the character */
  begin(characterId: string, st: any, nid: number, realmId: string, x: number, y: number, label: string, w: COL.World): Journey {
    const d = { id: 'esc:' + characterId.slice(0, 8) + ':' + st.id, name: st.name + ', ' + label, role: 'resident', prof: 'traveller', town: st.from, home: [x, y] as [number, number], blocks: [] };
    const f = newFolk(nid, realmId, d as any); f.act = f.doing = 'walk'; f.sent = 'walk|walk';
    const spot = freeBeside(w, x, y); f.s.x = spot[0]; f.s.y = spot[1]; f.s.sect = 0;
    const j: Journey = { st, f, trail: [], last: [x, y], stuck: 0, far: 0, sentSpeed: 0 }; this.journeys.set(characterId, j); return j;
  }
  /* one tick of the walk: the character's place is the trail's end. Returns true when the traveller moved or changed pace (the
     caller places it and the interest grid sends the new position) */
  walk(j: Journey, ox: number, oy: number, w: COL.World, dt: number, pace: number): boolean {
    const f = j.f, sp0 = f.speed, x0 = f.s.x, y0 = f.s.y;
    if (Math.hypot(ox - j.last[0], oy - j.last[1]) >= ESC.gap) { j.trail.push([ox, oy]); j.last = [ox, oy]; if (j.trail.length > ESC.keep) j.trail.splice(0, j.trail.length - ESC.keep); }
    const away = Math.hypot(ox - f.s.x, oy - f.s.y);
    if (away <= ESC.behind && j.trail.length < 3) { f.speed = 0; f.changed = f.speed !== sp0; return f.changed; }
    let step = pace * dt * (away > ESC.catchUp ? ESC.boost : 1), moved = 0;
    while (step > 1e-6) {
      const t = j.trail.length ? j.trail[0] : [ox, oy], dx = t[0] - f.s.x, dy = t[1] - f.s.y, l = Math.hypot(dx, dy);
      if (l < .3) { if (j.trail.length) { j.trail.shift(); continue; } break; }
      if (!j.trail.length && l <= ESC.behind) break;   // as close as it keeps
      const s = Math.min(step, l), m = COL.moveBy(w, f.s, dx / l * s, dy / l * s);
      f.s.sect = MV.facing(f.s.sect, dx, dy) ?? f.s.sect; moved += m; step -= s;
      if (m < s * .3) { j.stuck++; break; }
    }
    if (moved > 0) j.stuck = 0;
    if (j.stuck >= ESC.snap) {   // wedged against something: back onto the trail, a few steps ahead of where it was
      const k = j.trail.find(p => Math.hypot(p[0] - f.s.x, p[1] - f.s.y) > .5) || [ox, oy]; f.s.x = k[0]; f.s.y = k[1]; j.stuck = 0; moved = 1;
    }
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
