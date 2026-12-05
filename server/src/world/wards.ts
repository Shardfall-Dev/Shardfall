/* MP-05-06b — the wards online: Rebounding Armor and Mirror Ward (src/magic.js melee_ward / spell_ward / meleeWard / reflectFor).
   Pure rules: no I/O, no timers; the world (world.ts) owns time, randomness and the casting state, and calls these.
     · Rebounding Armor (melee_ward, yourself): a pool of MG.reactivePool(M) (5 + M/5) that lasts MG.REACTIVE_LIFE (120 s). Each
       landed melee blow from a creature is soaked before the armour and the parry (game.js applyBlow, MG.reactiveHit): up to the
       pool or the blow, whichever is smaller; a fifth of what it soaked, rounded down, goes back to the striker as plain damage
       that no ward of its own can bounce again. Arrows, bolts and creatures' spells pass it. A spent pool is gone.
     · Mirror Ward (spell_ward, yourself): one charge that turns the next reflectable hostile spell cast at you back on its caster;
       it lasts until used or death. Offline only the game's own spells reflect (creatures' bolts are not reflectable,
       game.js magicStrike), and online no character may cast a hostile spell at another yet (MP-07-00): so online the charge is
       held, shown and kept as offline, and reflectFor is here for the day the PvP contract lands.
     · The two are exclusive, as offline: casting one ends the other.
   Not saved (as offline); death ends both. */
import { ONLINE_EFFECTS } from './magic';

export const WARD_EFFECTS = new Set(['melee_ward', 'spell_ward']);
for (const e of WARD_EFFECTS) ONLINE_EFFECTS.add(e);

/* what a character's casting state (a.mg) carries for the wards */
export interface Wards { reactive?: { pool: number; until: number } | null; mirror?: boolean }

/* magic.js effectOn melee_ward / spell_ward. Returns what everyone in view is told about it. */
export function castWard(SF: any, g: Wards, sp: any, M: number, now: number): { pool?: number; dur?: number; mirror?: true } {
  const MG = SF.MAGERY;
  if (sp.effect === 'melee_ward') { g.reactive = { pool: MG.reactivePool(M), until: now + MG.REACTIVE_LIFE }; g.mirror = false; return { pool: g.reactive.pool, dur: MG.REACTIVE_LIFE }; }
  g.mirror = true; g.reactive = null; return { mirror: true };
}

/* magic.js meleeWard: a landed melee blow of raw value v (before armour and parry) meets the pool. through: what goes on to the
   armour; recoil: what the striker takes back; spent: the pool ran out with this blow. null: no live pool (the blow is untouched). */
export function reboundHit(SF: any, g: Wards | undefined, v: number, now: number): { absorbed: number; through: number; recoil: number; spent: boolean } | null {
  const r = g && g.reactive; if (!r || r.until <= now || r.pool <= 0) return null;
  const h = SF.MAGERY.reactiveHit(r.pool, Math.round(v)); r.pool = h.left;
  const spent = h.left <= 0; if (spent) g!.reactive = null;
  return { absorbed: h.absorbed, through: h.through, recoil: h.recoil, spent };
}

/* magic.js reflectFor: a reflectable single-target spell released at a warded recipient comes back on its caster; the charge is
   spent. true: reflected. (Used once characters may cast hostile spells at each other, MP-07-00.) */
export function reflectFor(sp: any, g: Wards | undefined): boolean {
  if (!sp.reflect || !g || !g.mirror) return false;
  g.mirror = false; return true;
}

/* the wards run out (Rebounding Armor's 120 s). true: something changed (tell the character). */
export function wardsExpire(g: Wards, now: number): boolean {
  if (g.reactive && (g.reactive.until <= now || g.reactive.pool <= 0)) { g.reactive = null; return true; }
  return false;
}
/* death ends both. true: something was cleared */
export function clearWards(g: Wards): boolean { const had = !!(g.reactive || g.mirror); g.reactive = null; g.mirror = false; return had; }

/* what the character hears about its wards inside combat { k: 'status' } (magic.js magicChips: 'rebound N', 'mirror') */
export function wardStatus(g: Wards, now: number) {
  const r = g.reactive && g.reactive.until > now && g.reactive.pool > 0 ? g.reactive : null;
  return { rebound: r ? { pool: r.pool, left: Math.round((r.until - now) * 10) / 10 } : undefined, mirror: g.mirror ? true : undefined };
}
