/* MP-05-06b — Veiled Identity and Borrowed Form online (src/magic.js effectOn 'disguise' and 'transformation').
     · Veiled Identity (disguise, yourself): a borrowed name from the game's four for MG.incognito(M) seconds (60 + floor M).
       Everyone who sees you sees that name (actor.enter name, look { t, name }, overhead speech); guild, flags, ownership,
       bodies and kill credit stay the character's own (the spell's text: "the underlying character").
     · Borrowed Form (transformation, yourself): marsh hound, reed boar or dock rat (MG.FORMS) for MG.polymorph(M) seconds;
       the release names the shape (cast { op: 'release', nid, form }), else the last one chosen, else the hound. Only the
       sprite changes: gear, stats, footprint and notoriety stay the caster's. A recast picks a new shape and a new time.
   Neither is saved; death ends both (magic.js magicTick); each ends by itself when its time is up. */
import { ONLINE_EFFECTS } from './magic';

export const GUISE_EFFECTS = new Set(['disguise', 'transformation']);
for (const e of GUISE_EFFECTS) ONLINE_EFFECTS.add(e);

/* magic.js effectOn 'disguise': the borrowed names */
export const GUISE_NAMES = ['Hooded traveller', 'Grey wanderer', 'Marsh pilgrim', 'Salt-stained sailor'] as const;

/* what a character's casting state (a.mg) carries: the borrowed name and shape, each with the world time it ends */
/* SBX-6: a disguise kit's face is the same disguise, marked kit with the changed look (src/disguise.js SF.DISGUISE) */
export interface Guise { disguise?: { name: string; until: number; look?: any; kit?: 1 }; form?: { type: string; until: number }; lastForm?: string; worn?: string[] }   // worn: the kit names borrowed lately (SF.DISGUISE.pickName)

/* magic.js effectOn 'disguise'. Returns the name and the seconds. */
export function castDisguise(SF: any, g: Guise, M: number, now: number, rng: () => number): { name: string; dur: number } {
  const name = GUISE_NAMES[Math.min(GUISE_NAMES.length - 1, Math.floor(rng() * GUISE_NAMES.length))], dur = SF.MAGERY.incognito(M);
  g.disguise = { name, until: now + dur }; return { name, dur };
}
/* the shape a release asks for: one of MG.FORMS, else the last one chosen, else the hound. null: a name that is not a form */
export function formOf(SF: any, g: Guise, asked: unknown): string | null {
  const F: string[] = SF.MAGERY.FORMS;
  if (asked !== undefined && asked !== null) return typeof asked === 'string' && F.includes(asked) ? asked : null;
  return g.lastForm && F.includes(g.lastForm) ? g.lastForm : F[0];
}
/* magic.js effectOn 'transformation'. Returns the seconds. */
export function castForm(SF: any, g: Guise, M: number, now: number, type: string): number {
  const dur = SF.MAGERY.polymorph(M); g.form = { type, until: now + dur }; g.lastForm = type; return dur;
}
/* each runs out by itself. Returns what ended ('disguise', 'form'), empty when nothing did */
export function guiseExpires(g: Guise, now: number): string[] {
  const out: string[] = [];
  if (g.disguise && g.disguise.until <= now) { g.disguise = undefined; out.push('disguise'); }
  if (g.form && g.form.until <= now) { g.form = undefined; out.push('form'); }
  return out;
}
/* death ends both. true: something was cleared */
export function clearGuise(g: Guise): boolean { const had = !!(g.disguise || g.form); g.disguise = undefined; g.form = undefined; return had; }
/* the name others see */
export const shownName = (g: Guise | undefined, real: string) => g && g.disguise ? g.disguise.name : real;
/* what everyone in view is told, and what actor.enter carries: the borrowed name (or the real one) and the shape (or null) */
export const guiseLook = (g: Guise, real: string, look?: any) => Object.assign({ name: shownName(g, real), form: g.form ? g.form.type : null }, look !== undefined ? { look: shownLook(g, look) } : {});
/* SBX-6: the face others see: a kit's changed look while it is worn, else the character's own appearance */
export const shownLook = (g: Guise | undefined, look: any) => g && g.disguise && g.disguise.kit && g.disguise.look ? g.disguise.look : look;
/* what the character hears inside combat { k: 'status' }: each with its seconds left */
export function guiseStatus(g: Guise, now: number) {
  const left = (u: number) => Math.max(0, Math.round((u - now) * 10) / 10);
  return { disguise: g.disguise ? Object.assign({ name: g.disguise.name, left: left(g.disguise.until) }, g.disguise.kit ? { kit: 1, look: g.disguise.look } : {}) : undefined, form: g.form ? { type: g.form.type, left: left(g.form.until) } : undefined };
}
