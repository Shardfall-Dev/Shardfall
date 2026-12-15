/* MP-05-04b / MP-05-05b — carving remains, kindling and campfires online (docs/server/CAMPING.md).
   The rules are the offline game's (src/game.js carveBlade / skin / finishSkin, campUse / nearTree / lightKindling / makeCamp /
   campTick, TASKS.kindling; src/skills.js SK.CAMP; src/rules.js SF.GATHER_TIME.carve). This file holds the few lines that decide
   them, pure apart from what it is given: no I/O, no timers; the caller (World) owns time, randomness and the realm's state.
     · Carving: any blade does it and it takes no skill (the Second Age had no Skinning skill): a skinning knife with uses left, a
       knife or a dagger in the pack, or a sword or fencing weapon in hand. Only a creature's remains carve (never a character's
       body, a pile or a chest's loot), once; what the species gives (MON skin, exported as population.json species.skin) is
       rolled in its ranges.
     · Kindling: a blade and a tree within 2 tiles, 1.5 s standing still, one kindling.
     · A campfire: one kindling spent, a Camping check (0-100); on a success the fire stands on the first free tile beside the
       lighter for SK.CAMP.life seconds, a cooking fire (a 'fire' station) for everyone in the realm. Never inside a dungeon level.
       Its lighter who stays within SK.CAMP.range for SK.CAMP.secureAfter seconds makes it secure (walking off starts the wait
       again); by a secure fire of your own, a bedroll makes camp. */
import type { Species } from './creatures';

export const CAMPING = { kindlingTime: 1.5, treeRange: 2, carveReach: 2.2, carveSlack: .3, still: .5, maxFires: 400 };
export interface CampFire { x: number; y: number; by: string; until: number; secureAt: number; said: boolean; wetSince?: number | null; doused?: boolean }   // SBX-13: wetSince, when the rain first reached it
export type SkinTable = Record<string, [number, number]>;

/* game.js carveBlade */
export function carveBlade(SF: any, ch: any): boolean {
  const w = ch.equip && ch.equip.weapon, wd = w && SF.weaponOf(w);
  if (SF.findTool(ch.pack, 'knife') || (w && w.id === 'knife' && SF.toolUses(w) > 0)) return true;
  if (SF.count(ch.pack, 'knife') || SF.count(ch.pack, 'dagger')) return true;
  return !!(wd && (wd.skill === 'swordsmanship' || wd.skill === 'fencing'));
}
export const NO_BLADE = 'You need a blade to carve with: a skinning knife, a dagger or an edged weapon in hand.';

/* game.js finishSkin: each part in its range (rnd(a, b)), the ones that come to 0 left out */
export function rollSkin(SF: any, skin: SkinTable | undefined, rng: () => number): [string, number][] {
  const out: [string, number][] = [];
  for (const k of Object.keys(skin || {})) { if (!SF.ITEMS[k]) continue; const [a, b] = skin![k]; const q = a + Math.floor(rng() * (b - a + 1)); if (q > 0) out.push([k, q]); }
  return out;
}
export const carvable = (d: Species | undefined) => !!(d && d.skin && Object.keys(d.skin).length);

/* game.js nearTree: the nearest tree tile in rings of 1 then 2 around the standing tile */
export function nearTree(tileAt: (x: number, y: number) => number, TR: number, x: number, y: number): { x: number; y: number } | null {
  const fx = Math.floor(x), fy = Math.floor(y);
  for (let r = 1; r <= CAMPING.treeRange; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (tileAt(fx + dx, fy + dy) === TR) return { x: fx + dx, y: fy + dy };
  return null;
}
/* game.js lightKindling: the first of the eight tiles around the lighter that does not block, is not water, holds no station, no
   chest and (online) nobody standing on it */
const RING = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export function fireSpot(x: number, y: number, free: (tx: number, ty: number) => boolean): { x: number; y: number } | null {
  for (const [dx, dy] of RING) { const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy; if (free(tx, ty)) return { x: tx, y: ty }; }
  return null;
}
/* game.js campUse (CAMPS.find): this character's own fire within SK.CAMP.range (someone else's fire is only a cooking fire to you) */
export function ownFire(list: CampFire[], range: number, x: number, y: number, by: string): CampFire | null {
  for (const c of list) if (c.by === by && Math.hypot(c.x + .5 - x, c.y + .5 - y) <= range) return c;
  return null;
}
