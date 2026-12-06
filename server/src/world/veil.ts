/* MP-05-06b — Veil of Invisibility and Unveil online (src/magic.js effectOn 'concealment' and 'detection', unveil, magicTick).
   Pure rules: no I/O, no timers; the world (world.ts) owns time, randomness and the hidden state (MP-05-08a, stealth.ts), and calls
   these.
     · Veil of Invisibility (concealment, yourself or another character in view): MG.invisibility(M) seconds (floor(1.2 M)). The
       character is hidden as by Hiding (nobody else is shown it, creatures drop it as their quarry), so every way hiding ends ends the
       veil too: a swing, a released spell (casting the veil on yourself does not), the skills that reveal, death, Detecting Hidden.
       Besides those the veil ends when its time is up, when the character moves at all (any step, a stair, a travel spell: more than
       5 cm from where it was veiled), arms a weapon, or takes damage. A veil cast on someone already hidden by the Hiding skill
       ends without revealing them (SF-QA-007: the veil ends hiding only if the spell made it); a newer cast keeps that and renews
       the time. On a creature (a pet or a summon) it is refused online; offline it only made the creature fade on the page.
     · Unveil (detection, a point on the ground or a character or creature as the anchor): a sweep of MG radius (3 m) around the
       point. An invisible character there loses its veil and is revealed. A character hidden by the Hiding skill is revealed on
       MG.revealChance(M, the caster's Detecting Hidden, its Hiding, its Stealth). The caster is never caught by its own sweep (the
       release reveals it anyway). Hidden creatures (MP-04-04c) come out on MG.revealChance(M, Detecting Hidden, the creature's
       difficulty or 40, 0); hidden floor traps are an offline feature.
   Both are live state: not saved, as hiding is not. */
import { ONLINE_EFFECTS } from './magic';

export const VEIL_EFFECTS = new Set(['concealment', 'detection']);
for (const e of VEIL_EFFECTS) ONLINE_EFFECTS.add(e);

export const VEIL = { drift: .05 };
/* magic.js's lines */
export const VEIL_LINES = {
  cast: 'You fade from sight. Moving, attacking or casting ends the veil.',
  given: (n: string) => `${n} veils you from sight. Moving, attacking or casting ends the veil.`,
  ends: 'Your invisibility ends.',
  casting: 'Casting ends your invisibility.',
  blow: 'The blow breaks your invisibility.',
  unveiled: 'Unveil strips away your invisibility!',
  creature: 'Veil of Invisibility is cast on yourself or another person. The spell is still held.' };

/* a character's veil: when it ends, where it was cast (moving away ends it), and whether the spell made the character hidden */
export interface Veil { until: number; x: number; y: number; own: boolean }

/* magic.js effectOn 'concealment' on a character: a new veil, or the old one renewed (it keeps whether the spell made it hidden) */
export function castVeil(SF: any, M: number, now: number, x: number, y: number, hidden: boolean, prior: Veil | null | undefined): Veil {
  const live = !!prior && prior.until > now;
  return { until: now + SF.MAGERY.invisibility(M), x, y, own: live ? prior!.own : !hidden };
}

/* magicTick: why the veil ends now, or null. armed: a weapon is raised at something */
export function veilBroken(v: Veil, now: number, x: number, y: number, armed: boolean): 'time' | 'moved' | 'armed' | null {
  if (now >= v.until) return 'time';
  if (Math.hypot(x - v.x, y - v.y) > VEIL.drift) return 'moved';
  if (armed) return 'armed';
  return null;
}

/* the seconds left (state.you.iv) */
export const veilLeft = (v: Veil | null | undefined, now: number) => v && v.until > now ? Math.round((v.until - now) * 10) / 10 : 0;

/* magic.js unveil: the chance a character hidden by the Hiding skill is found */
export function unveilChance(SF: any, M: number, search: number, ch: any): number {
  return SF.MAGERY.revealChance(M, search, SF.SK.value(ch, 'hiding'), SF.SK.value(ch, 'stealth'));
}
