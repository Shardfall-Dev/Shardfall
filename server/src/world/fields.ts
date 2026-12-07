/* MP-05-06b, the fields group online (docs/server/MAGIC.md "Fields"): Wall of Stone, Wall of Flame, Wall of Venom, Wall of
   Paralysis, Wall of Aether and Dispel Field, as src/magic.js placeField / fieldTick / dispelField.
     · The release names a point on the ground (cast { op: 'release', x, y }) within the spell's range and in sight of the caster.
       The wall is MG.fieldTiles: sp.segments tiles in a line across the cast direction, centred on the point's tile. A tile is
       unusable when it is off the map, a blocking tile, water or a stair; a solid wall (stone, aether) also needs it free of
       anyone living (within OCCUPIED of its centre, or standing on it) and away from a shrine. The wall keeps the unbroken run
       through the centre tile; an unusable centre refuses the release and the spell stays held.
     · A field lasts MG.fieldLife(id, M) seconds. It is the realm's, like a gate: everyone in the realm is told when it rises
       (combat { k: 'field' }) and when a segment is dispelled (combat { k: 'unfield' }); the welcome and a resync carry the
       standing ones (fields). Live state, not saved.
     · Wall of Stone and Wall of Aether block walking (shared/collision.js setFields: the realm's walkable view, so characters,
       their prediction and creatures alike); stone blocks sight too (Population.los: spells, arrows, creature sight).
     · Wall of Flame: everyone living on a burning segment takes one pulse a second at most from that cast, FIRE_BASE halved when
       resisted (half_only at the fourth circle). Wall of Venom: a poison attempt on entering (MG.poisonTier, one tier lower when
       resisted at the fifth circle) and one retry after VENOM_RETRY s on the field when it did not take. Wall of Paralysis: bound
       on entering for MG.bindDuration (bosses are immune), one bind per entry.
     · A field touches creatures (not pets), its own caster and every other character but a Greenhand (the PvP law, part 3b,
       docs/design/PVP_LAW.md): touching another character is the caster's attack under the law; the same rule as a rune trap.
     · Dispel Field: the point names a gate mouth (within MOUTH; it closes to new arrivals) or else a field segment (one segment
       unravels, the rest keeps holding). Neither there: refused, still held.
   Pure helpers here; World (world.ts fieldCast / fieldStep) applies them. */
import COL = require('../../../shared/collision');
import { ONLINE_EFFECTS } from './magic';

export const FIELD_EFFECTS = new Set(['barrier', 'damage_field', 'poison_field', 'control_field', 'field_removal']);
for (const e of FIELD_EFFECTS) ONLINE_EFFECTS.add(e);
export const FIELDS = { OCCUPIED: .55, MOUTH: 1.2, SHRINE: 1, FIRE_EVERY: 1, VENOM_RETRY: 2, FIRE_BASE: 2, FIRE_CIRCLE: 4, VENOM_CIRCLE: 5 };

export interface Seg { x: number; y: number; i: number }
export interface FieldOcc { inside: boolean; lastPulse: number; enteredAt: number; retried: boolean }
export interface Field { id: number; sid: string; kind: string; segs: Seg[]; until: number; M: number; E: number; by: number; owner: string; occ: Map<string, FieldOcc> }

export const solidKind = (kind: string) => kind === 'stone' || kind === 'aether';

/* magic.js placeField: the segments a wall takes, or why it cannot rise. occupied(x, y): someone living stands on tile x, y */
export function fieldPlan(SF: any, w: COL.World, sp: any, caster: { x: number; y: number }, at: { x: number; y: number }, occupied: (tx: number, ty: number) => boolean, shrines: { x: number; y: number }[]): { kind: string; segs: Seg[] } | { why: string } {
  const MG = SF.MAGERY, kind = MG.FIELD_KIND[sp.id] as string; if (!kind) return { why: `${sp.n} is not a field.` };
  const solid = solidKind(kind), tiles: Seg[] = MG.fieldTiles(caster, at, sp.segments);
  const bad = (c: Seg) => {
    if (c.x < 0 || c.y < 0 || c.x >= w.W || c.y >= w.H) return true;
    const t = COL.tileAt(w, c.x, c.y); if (w.blk[t] || t === COL.WATER || COL.stairAt(w, c.x + .5, c.y + .5)) return true;
    return solid && (occupied(c.x, c.y) || shrines.some(s => Math.abs(Math.floor(s.x) - c.x) <= FIELDS.SHRINE && Math.abs(Math.floor(s.y) - c.y) <= FIELDS.SHRINE));
  };
  const ok = tiles.map(c => !bad(c)); let lo = tiles.findIndex(c => c.i === 0), hi = lo;
  if (lo < 0 || !ok[lo]) return { why: `${sp.n} needs open ground at the target.` };
  while (lo > 0 && ok[lo - 1]) lo--; while (hi < tiles.length - 1 && ok[hi + 1]) hi++;
  return { kind, segs: Array.from(tiles.slice(lo, hi + 1), c => ({ x: c.x, y: c.y, i: c.i })) };   // Array.from: an array of this realm, not the rules' sandbox
}
/* the solid segments standing in a realm, as shared/collision.js setFields wants them */
export const solidList = (fields: Field[], now: number) => {
  const out: number[][] = []; for (const f of fields) if (f.until > now && solidKind(f.kind)) for (const s of f.segs) out.push([s.x, s.y, f.kind === 'stone' ? 1 : 0]); return out;
};
export const segAt = (f: Field, x: number, y: number) => f.segs.findIndex(s => s.x === Math.floor(x) && s.y === Math.floor(y));
/* what the realm is told of a field (and what the welcome carries) */
export const fieldPayload = (f: Field, now: number) => ({ id: f.id, sid: f.sid, kind: f.kind, segs: f.segs.map(s => [s.x, s.y, s.i]), ttl: Math.round((f.until - now) * 10) / 10, by: f.by });

/* magic.js fieldTick for one walker on one cast: what happens to it this tick. on: it stands on a segment. */
export type Touch = { fire: true } | { venom: true } | { bind: true } | null;
export function touch(f: Field, key: string, on: boolean, now: number, poisoned: boolean): Touch {
  let st = f.occ.get(key);
  if (!on) { if (st) st.inside = false; return null; }
  if (!st) { st = { inside: false, lastPulse: -1e9, enteredAt: now, retried: false }; f.occ.set(key, st); }
  const fresh = !st.inside; if (fresh) { st.inside = true; st.enteredAt = now; st.retried = false; }
  if (f.kind === 'fire') { if (now - st.lastPulse >= FIELDS.FIRE_EVERY - 1e-9) { st.lastPulse = now; return { fire: true }; } return null; }
  if (f.kind === 'venom') { if (fresh) return { venom: true }; if (!st.retried && now - st.enteredAt >= FIELDS.VENOM_RETRY - 1e-9 && !poisoned) { st.retried = true; return { venom: true }; } return null; }
  if (f.kind === 'bind') return fresh ? { bind: true } : null;
  return null;
}
