/* MP-05-06b, the containers group online (docs/server/MAGIC.md "Containers"): Rune Trap, Unravel Trap, Arcane Lock, Open Seal and
   Far Hand on the world's chests (MP-05-09b), as src/magic.js chestSpell / springRuneTrap and game.js liftLid / interactExtra.
     · The release names a point (cast { op: 'release', x, y }) within the spell's range (9 m) and in sight of the caster; the chest
       is the one whose centre lies nearest the point, within REACH of it (magic.js chestAt). No chest there: refused, still held.
     · Rune Trap (magery.13): one spark on the latch (ChestState.rtrap, with the caster's Magery and Evaluating Intelligence); a latch
       holds one. It fires the next time the lid lifts or the chest is looked into, on the opener (or, from Far Hand, on whoever stands
       within REMOTE of the latch): MG.rollBase('magery.13') at the trapper's Magery, half_then_focus against the victim's Resisting
       Spells. Until the PvP contract (MP-07-00) a rune trap harms only the character who set it: on anyone else it bursts harmlessly.
     · Unravel Trap (magery.14): pulls the spark. Ordinary chest traps are Remove Trap's (MP-05-09c), as offline.
     · Arcane Lock (magery.19): seals only a container its caster owns, and no world chest is anyone's: refused, still held.
     · Open Seal (magery.23): undoes a shut chest's lock for UNSEALED seconds when Magery reaches MLOCK_REQ[tier] (40 and 70 for the
       second and third tier, as the book says); the next opening lifts the lid with no lockpick, and an armed trap still fires
       (SF-QA-011). Too weak a Magery spends the spell. An open chest, or one already undone, is told so (spent).
     · Far Hand (magery.21): touches the latch from afar. A rune trap on it fires there; otherwise nothing happens (it never opens a
       lid or takes loot, as offline).
   Rune traps and undone locks are the realm's live chest state, like the traps rolled since the start: not saved. Pure helpers here;
   World (world.ts chestSpell) applies them. */
import { ONLINE_EFFECTS } from './magic';
import type { ChestState } from './chests';

export const CONTAINER_EFFECTS = new Set(['trap', 'disarm', 'lock', 'unlock', 'object_use']);
for (const e of CONTAINER_EFFECTS) ONLINE_EFFECTS.add(e);
export const CONTAINERS = { REACH: 1.4, UNSEALED: 600, MLOCK_REQ: [20, 40, 70], REMOTE: 1, OPENER: 2.5, RUNE_TRAP: 'magery.13' };
export interface RuneTrap { M: number; E: number; by: string }

/* magic.js chestAt: the chest whose centre is nearest the point, within REACH (a woken mimic's chest is not there) */
export function chestAt(chests: Iterable<ChestState>, x: number, y: number): ChestState | null {
  let best: ChestState | null = null, bd = CONTAINERS.REACH;
  for (const c of chests) { if (c.gone) continue; const d = Math.hypot(c.x + .5 - x, c.y + .5 - y); if (d < bd) { bd = d; best = c; } }
  return best;
}

export type ChestSpellResult = { held: string } | { res: 'set' | 'already' | 'pulled' | 'none' | 'unsealed' | 'undone' | 'open' | 'strong' | 'touch'; need?: number };
/* magic.js chestSpell on chest c by a caster of Magery M, Evaluating Intelligence E, at world time now. Changes c; `held` refuses
   (the spell stays held), `res` says what happened (the spell is spent). Far Hand's spring is the caller's ('touch' with c.rtrap). */
export function chestSpell(sp: any, c: ChestState, M: number, E: number, by: string, now: number): ChestSpellResult {
  switch (sp.effect) {
    case 'lock': return { held: 'Arcane Lock seals only a container you own. This chest is not yours.' };
    case 'trap': if (c.rtrap) return { res: 'already' }; c.rtrap = { M, E, by }; return { res: 'set' };
    case 'disarm': if (!c.rtrap) return { res: 'none' }; c.rtrap = null; return { res: 'pulled' };
    case 'unlock': {
      if (c.open) return { res: 'open' };
      if (c.unsealed && c.unsealed > now) return { res: 'undone' };
      const need = CONTAINERS.MLOCK_REQ[c.tier] ?? 70; if (M < need) return { res: 'strong', need };
      c.unsealed = now + CONTAINERS.UNSEALED; return { res: 'unsealed' };
    }
    default: return { res: 'touch' };   // object_use
  }
}
export const unsealed = (c: ChestState, now: number) => !c.open && !!c.unsealed && c.unsealed > now;

/* magic.js springRuneTrap: the burst against a victim of Resisting Spells R (half_then_focus at the trapper's M and E) */
export function runeBurst(SF: any, tr: RuneTrap, R: number, rng: () => number): { dmg: number; resisted: boolean } {
  const MG = SF.MAGERY;
  const r = MG.resolveHit({ mode: 'half_then_focus', base: MG.rollBase(CONTAINERS.RUNE_TRAP, tr.M, rng), circle: 2, M: tr.M, E: tr.E, R }, rng);
  return { dmg: Math.max(0, Math.round(r.applied || 0)), resisted: !!r.resisted };
}
