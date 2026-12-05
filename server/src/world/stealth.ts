/* MP-05-08a — Hiding and Stealth online (docs/server/STEALTH.md). The rules are the offline game's (src/game.js hide / finishHide /
   reveal / stealthUse / onPlayerMoved / useAbilityReveal, src/magic.js releaseHeld, src/skills.js SK.STEALTH); this file holds the
   pure parts, World (world.ts) applies them.
     · hide { op: 'hide' }: refused to a ghost, to a character already hidden, within 10 s of the last attempt, and while a creature
       that has you as its quarry stands within 2 m in sight. 0.7 s standing still, then Hiding is checked across 0-100 (and learned).
       A success hides the character: creatures stop seeing it (they drop it as their quarry and do not take it up again, their
       blows and slams pass it by), and other characters are not shown it (actor.leave; nothing about it is sent to them).
     · hide { op: 'stealth' }: needs to be hidden, 80 real Hiding and no more than 18 armour; 10 s apart. Stealth is checked in
       SK.stealthWindow(armour): a success gives SK.stealthSteps(Stealth) quiet steps (one per 0.8 m walked); a failure reveals.
     · Walking while hidden spends quiet steps (none without Stealth): running out reveals, and so does sprinting.
     · Attacking (a swing), releasing a spell, and the skills the game names (Poisoning, Herding, Cartography) reveal; so does
       death. Detecting Hidden finds hidden characters within its radius whose Hiding it beats (SK.detectBeats) and reveals them.
     · Hidden is live state: it is not saved, a reconnect within the grace keeps it, leaving the world ends it.
   Pure: no I/O, no timers; the caller owns time and randomness. */

export const HIDE = { wind: .7, still: .5, cd: 10, stealthCd: 10, near: 2 };

export interface Quiet { left: number; acc: number; used: boolean }
export interface Hiding { realm: string; t1: number; x0: number; y0: number }

/* game.js KEEPS_HIDDEN / useAbilityReveal: the lines a hidden character hears when something reveals it */
export const REVEAL = {
  swing: 'You attack and are revealed.',
  spell: 'Your spell reveals you.',
  skill: 'You use a skill and are revealed.',
  sprint: 'You sprint and are revealed.',
  steps: 'You run out of quiet steps and are revealed.',
  moved: 'You move and are revealed. (Stealth lets a hidden thief walk.)',
  stealth: 'You fail to move quietly and are revealed.',
  found: 'You have been revealed!' };

/* why stealth { op: 'stealth' } is refused, or null (game.js stealthUse) */
export function stealthRefusal(SF: any, ch: any, hidden: boolean): string | null {
  const S = SF.SK.STEALTH;
  if (!hidden) return 'You must be hidden to use Stealth.';
  if (SF.SK.base(ch, 'hiding') < S.needHiding) return `Stealth needs ${S.needHiding} real Hiding.`;
  if (armourOf(SF, ch) > S.maxAR) return 'You could not hope to move quietly wearing this much armor.';
  return null;
}
export function armourOf(SF: any, ch: any): number { try { return SF.EQ.effective(ch).ar || 0; } catch { return 0; } }

/* onPlayerMoved: m metres walked while hidden spend quiet steps; returns the reveal line when they run out, else null */
export function walkQuiet(SF: any, q: Quiet, m: number): string | null {
  const len = SF.SK.STEALTH.stepLen; q.acc += m;
  while (q.acc >= len) { q.acc -= len; q.left--; if (q.left < 0) return q.used ? REVEAL.steps : REVEAL.moved; }
  return null;
}
