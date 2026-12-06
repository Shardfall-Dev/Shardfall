/* PvP law online (owner decision 2026-12-06, docs/design/PVP_LAW.md): notoriety, aggression, criminal flags and murder counts, as in
   the old days of the classic shard, on the law core the offline game uses (shared/law.js, SF_LAW).
   One law per realm on the world's clock. A character brings its flag and counts in when it enters the world (game.characters.law,
   { flag: seconds left, counts: [seconds since each count] }) and takes them out when it leaves, so its counts decay only while it
   is in the world (time played), as offline and as the classic counts did. Pure apart from what it is given: no I/O, no timers. */
import LAWC = require('../../../shared/law');

export type Noto = 'innocent' | 'criminal' | 'murderer';
export interface LawState { flag: number; counts: number[] }
/* a victim's chance to report its murderers (the classic report on death): who, under which death key, until it is restored */
export interface Report { key: string; at: number; list: { id: string; name: string }[] }

export const LAW = { reportSeconds: 300 };   // a ghost may report its murderers for five minutes, or until it is restored to life

export const newRealmLaw = () => LAWC.newLaw(null);
export const cleanLaw = (s: unknown): LawState => LAWC.cleanState(s);
/* the one letter a public face carries: absent for an innocent */
export const notoShort = (n: Noto) => n === 'innocent' ? undefined : LAWC.SHORT[n];
/* the harm a character took from others, kept for the aggression window: who may be reported if it dies */
export function harmers(harm: Map<string, number> | undefined, now: number): string[] {
  const out: string[] = []; if (!harm) return out;
  for (const [id, t] of harm) { if (now - t <= LAWC.DEFAULTS.aggression) out.push(id); else harm.delete(id); }
  return out;
}
export { LAWC };
