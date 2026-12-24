/* Other people's work (docs/server/GATHERING.md "Seen at work"): what a character is busy with, as everyone in view may see it, so
   the page can draw the moves (src/npc3d.js toilAt) and the chips, sparks and splashes (src/worldfx.js) itself. Told when work begins, changes or ends, never stroke
   by stroke; no item, recipe, amount or result in it. Pure. */
export const TOIL_TICKS = 10;   // looked at twice a second; an end is told only at the second idle look, so the pause between two items is no news and others stop swinging within a second
export type Toil = readonly [string, number, number] | readonly [string];   // [skill, x, y] at a node, [craft] at a bench
interface Busy { task?: { op: string; spot: { skill: string; x: number; y: number } } | null; craft?: { op: string; rid: string } | null }
const CRAFTS = new Map<string, Toil>();   // one shared array per craft: nothing is made for a crafter who goes on crafting
const craftToil = (w: string) => { let t = CRAFTS.get(w); if (!t) CRAFTS.set(w, t = [w]); return t; };

/* the work a character shows now; `was` (what it showed last) comes back unchanged while it goes on */
export function toilOf(a: Busy, SF: any, was: Toil | null): Toil | null {
  const t = a.task;
  if (t && t.op === 'gather') return was && was[0] === t.spot.skill && was[1] === t.spot.x && was[2] === t.spot.y ? was : [t.spot.skill, t.spot.x, t.spot.y];
  const c = a.craft; if (!c) return null;
  if (c.op === 'repair') return craftToil('repair');
  const r = SF.RECIPE[c.rid]; return r ? craftToil(r.cat === 'Smelt' ? 'smelt' : r.station === 'anvil' ? 'blacksmithy' : r.skill)   /* at the anvil it is hammering, whatever the skill */ : null;
}
