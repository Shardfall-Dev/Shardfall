/* MP-05-06b — the provisions, Night Sight and Restore Life online (src/magic.js effectOn 'provision', 'vision', 'resurrection').
   Pure rules: no I/O, no timers; the world (world.ts) owns time, randomness, the items and the casting state, and calls these.
     · Conjure Rations (provision, yourself): one travel loaf, cooked fish or soft cheese, with equal odds, into the backpack within
       the carrying capacity (SF.EQ.capFor). A pack that cannot take it leaves the spell held, as offline ("waits for room"). The
       food comes from nothing: one economy journal row (op 'spell.provision', the item to the character), saved with the items.
     · Night Sight (vision, yourself or another character): MG.nightSight(M) seconds (120 + 3M) of lifted darkness for that character
       alone; a newer cast replaces the time left. The server keeps the timer and tells the character inside combat { k: 'status' }
       (night: seconds left); the page lifts its darkness from it (living.js nightSight). On a creature it does nothing (offline
       only a floater). Not saved, as offline; death ends it.
     · Restore Life (resurrection, a character's ghost within 2 m, in sight): the ghost comes back where it stands at a quarter of
       its health, a fifth of its stamina and mana, as a shrine or a bandage restores (World.restore). Offline the spell offers an
       ally its return and the ally takes it at once; online the ghost asked for help by being there, as with a bandage. */
import { ONLINE_EFFECTS } from './magic';

export const PROVISION_EFFECTS = new Set(['provision', 'vision', 'resurrection']);
for (const e of PROVISION_EFFECTS) ONLINE_EFFECTS.add(e);

/* magic.js effectOn 'provision': the three foods, equal odds */
export const RATIONS = ['travelloaf', 'cookedfish', 'softcheese'] as const;

/* one ration into the pack. ok false: the pack cannot take it (the spell stays held) */
export function conjureRation(SF: any, ch: any, rng: () => number): { ok: true; def: string; item: any } | { ok: false; why: string } {
  const def = RATIONS[Math.min(RATIONS.length - 1, Math.floor(rng() * RATIONS.length))];
  const it = SF.newItem(def, 1), r = SF.addItem(ch.pack, it, SF.EQ.capFor(ch));
  if (!r.ok) return { ok: false, why: 'Your pack is full; Conjure Rations waits for room.' };
  return { ok: true, def, item: it };
}

/* what a character's casting state (a.mg) carries for Night Sight: the world time it ends */
export interface Sight { night?: number }
/* magic.js effectOn 'vision': the darkness lifts for MG.nightSight(M) seconds from now. Returns the seconds. */
export function castNightSight(SF: any, g: Sight, M: number, now: number): number { const d = SF.MAGERY.nightSight(M); g.night = now + d; return d; }
/* Night Sight runs out. true: it just ended (tell the character) */
export function sightExpires(g: Sight, now: number): boolean { if (g.night !== undefined && g.night <= now) { g.night = undefined; return true; } return false; }
/* death ends it. true: something was cleared */
export function clearSight(g: Sight): boolean { const had = g.night !== undefined; g.night = undefined; return had; }
/* what the character hears inside combat { k: 'status' }: night, the seconds left */
export function sightStatus(g: Sight, now: number) { return { night: g.night !== undefined && g.night > now ? Math.round((g.night - now) * 10) / 10 : undefined }; }

/* magic.js releaseHeld 'ghost': a character's ghost, within the spell's 2 m (+0.5, what the page shows trails the server) */
export function restoreRefusal(target: { ghost: boolean; character: boolean } | null, dist: number, range: number, sight: boolean): string | null {
  if (!target || !target.character || !target.ghost) return 'Restore Life needs a ghost within 2 m. The spell is still held.';
  if (dist > range + .5) return `Out of range (${range} m). The spell is still held.`;
  if (!sight) return 'No line of sight. The spell is still held.';
  return null;
}
