/* MP-05-06b, the travel spells online (docs/server/MAGIC.md "Travel"): Blink Step, Mark Rune and Rune Recall, as src/magic.js
   effectOn 'movement', runeSpell and travelCheck. Rune Gate (a realm-shared pair of gate mouths with a confirm prompt) is still
   refused at preparation; it comes with the gate group.
     · Blink Step (magery.22): the release names a point (cast { op: 'release', x, y }) within the spell's range (9 m) and in sight
       of the caster; it must be ground a character may stand on (shared/collision.js canStand on the realm's view, so a shut door
       blocks it), not a stair tile, and nobody (a living character, a creature or a keeper) may stand within OCCUPIED of it.
     · Mark Rune (magery.45): the release names a rune in the pack by its item id (cast { op: 'release', rune }); the rune now holds
       the caster's place: { x, y, name }. Refused inside a dungeon level (the LEVELS pockets, exported in resources.json `pockets`)
       and on a stair tile, as offline. Marking a marked rune overwrites it: the page asks before it sends (the offline 'mmark'
       panel). The name is the page's own label of the place (game.js ZONE_NAME of zoneAt), sent with the release: it is only a
       label, like a renamed rune, so the server keeps it if it is plain text of at most NAME_MAX characters and otherwise uses
       PLAIN_NAME. The mark is an item property, saved with the rune like any other (game.items.props).
     · Rune Recall (magery.32): the release names a marked rune; the caster is moved to the mark (and keeps the rune). travelCheck:
       not a ghost, not over the carrying limit, not held by a Paralyzing Blow, and the mark must still be ground to stand on.
     · Rune Gate (magery.52): the release names a marked rune; travelCheck as Recall, then a pair of gate mouths opens for
       MG.GATE_LIFE (30 s): one where the caster stands, one at the mark. The gate is the realm's, not the caster's: anyone living
       (the caster too, any other character) standing in a mouth is asked "Step through?" by the page and answers gate { id };
       the server checks again (the gate still open, the traveller within GATE.REACH of a mouth, travelCheck for the far mouth)
       and lands the traveller on the nearest free legal point beside the far mouth (magic.js landingSpot: the rings LAND_RINGS
       in LAND_DIRS, standable ground on the same level, in sight of the mouth, nobody standing there), the mouth itself as the
       last resort. Everyone in the realm hears the gate open (combat { k: 'gate', id, a, b, ttl, by }), like a door, and the
       welcome and a resync carry the open ones (gates). Gates are live state and are not saved. Dispel Field closing a mouth
       comes with the fields.
   A refused release leaves the spell held, as every other release. Pure helpers here; World (world.ts travel, gate) owns the move. */
import COL = require('../../../shared/collision');
import { ONLINE_EFFECTS } from './magic';

export const TRAVEL_EFFECTS = new Set(['movement', 'travel', 'travel_preparation']);
export const GATE_SPELL = 'magery.52';
for (const e of TRAVEL_EFFECTS) ONLINE_EFFECTS.add(e);
export const TRAVEL = { OCCUPIED: .55, NAME_MAX: 48, PLAIN_NAME: 'a marked place' };
export type Pocket = [number, number, number, string];

export const inPocket = (pockets: Pocket[], x: number, y: number) => pockets.some(L => x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]);
const onStair = (w: COL.World, x: number, y: number) => !!COL.stairAt(w, x, y);

/* the label a mark keeps: the page's own, when it is plain text (letters, digits, spaces and a little punctuation) */
export function markName(name: unknown): string {
  if (typeof name !== 'string') return TRAVEL.PLAIN_NAME;
  const s = name.trim(); return s.length > 0 && s.length <= TRAVEL.NAME_MAX && /^[\p{L}\p{N} ·'’,.()\-]+$/u.test(s) ? s : TRAVEL.PLAIN_NAME;
}
/* magic.js runeSpell 'travel_preparation': may this place hold a mark? */
export function markRefusal(w: COL.World, pockets: Pocket[], x: number, y: number): string | null {
  if (inPocket(pockets, Math.floor(x), Math.floor(y)) || onStair(w, x, y)) return 'This place will not hold a mark.';
  return null;
}
/* magic.js travelCheck: may this character travel to dest now? (no combat travel lock: it was never set offline either) */
export function travelRefusal(SF: any, ch: any, o: { ghost: boolean; rooted: boolean }, w: COL.World, dest: { x: number; y: number }): string | null {
  return travelerRefusal(SF, ch, o) || (COL.canStand(w, dest.x, dest.y) ? null : 'The destination is blocked.');
}
/* the traveller's own side of it, wherever the journey ends (a ship's deck is no ground of the map) */
export function travelerRefusal(SF: any, ch: any, o: { ghost: boolean; rooted: boolean }): string | null {
  if (o.ghost) return 'Ghosts cannot travel this way.';
  if (SF.EQ.encumbrance(ch).ratio > 1 + 1e-9) return 'You are carrying too much to travel.';
  if (o.rooted) return 'You are rooted in place.';
  return null;
}
/* magic.js effectOn 'movement': the point itself (range and sight are the release's checks). occupied: someone stands there */
export function blinkRefusal(w: COL.World, x: number, y: number, occupied: boolean): string | null {
  if (!COL.canStand(w, x, y) || onStair(w, x, y) || occupied) return 'Blink Step needs open, legal ground.';
  return null;
}
/* the rune a release names: a rune in the pack (by its item id), or the refusal */
/* UOR-1b: or a rune tome (its entry names the place: SF.MAGERY.travelMark) */
export function runeOf(ch: any, sid: unknown): { it: any } | { why: string } {
  const it = typeof sid === 'string' ? ch.pack.items.find((i: any) => i.sid === sid && (i.id === 'rune' || i.id === 'rune_tome')) : null;
  return it ? { it } : { why: 'Choose one of your runes.' };
}
/* a mark as stored on the rune: the caster's exact point (ground it stood on, so Recall lands there) */
export const markOf = (x: number, y: number, name: unknown) => ({ x, y, name: markName(name) });
export const validMark = (m: any) => !!m && Number.isFinite(m.x) && Number.isFinite(m.y);

/* Rune Gate: a pair of mouths in one realm, open until 'until' (world seconds) */
export interface Gate { id: number; a: { x: number; y: number }; b: { x: number; y: number }; until: number; by: number; closed?: { a?: boolean; b?: boolean } }   // closed: Dispel Field shut that mouth to new arrivals (fields.ts)
export const GATE = { REACH: .8, LAND_RINGS: [.7, 1, 1.4, 1.8, 2.2], LAND_DIRS: [[1, 1], [1, 0], [0, 1], [1, -1], [-1, 1], [0, -1], [-1, 0], [-1, -1]] as [number, number][] };
const pocketOf = (pockets: Pocket[], x: number, y: number) => pockets.findIndex(L => x >= L[0] && x < L[0] + L[2] && y >= L[1] && y < L[1] + L[2]);
/* the mouth a traveller stands in (within REACH), and the far one; null when none */
export function mouthOf(g: Gate, x: number, y: number): { from: 'a' | 'b'; to: { x: number; y: number } } | null {
  const da = Math.hypot(g.a.x - x, g.a.y - y), db = Math.hypot(g.b.x - x, g.b.y - y);
  if (Math.min(da, db) > GATE.REACH) return null;
  return da <= db ? { from: 'a', to: g.b } : { from: 'b', to: g.a };
}
/* magic.js landingSpot: the nearest free legal point beside the mouth (same level, in sight of it, nobody there); the mouth itself
   (ground travelRefusal checked) when every ring point is taken. los and occupied are the world's. */
export function landingSpot(w: COL.World, pockets: Pocket[], m: { x: number; y: number }, los: (x: number, y: number) => boolean, occupied: (x: number, y: number) => boolean): { x: number; y: number } {
  const lv = pocketOf(pockets, Math.floor(m.x), Math.floor(m.y));
  for (const r of GATE.LAND_RINGS) for (const [dx, dy] of GATE.LAND_DIRS) {
    const k = r / Math.hypot(dx, dy), x = m.x + dx * k, y = m.y + dy * k;
    if (!(x >= 0 && y >= 0 && x < w.W && y < w.H) || !COL.canStand(w, x, y) || onStair(w, x, y)) continue;
    if (pocketOf(pockets, Math.floor(x), Math.floor(y)) !== lv || !los(x, y) || occupied(x, y)) continue;
    return { x, y };
  }
  return { x: m.x, y: m.y };
}
