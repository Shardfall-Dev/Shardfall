/* MP-05-02c — venom on blades online (Poisoning; docs/server/WEAPON_PROCS.md "Blade venom").
   The game's own rules (src/game.js poisonApply / TASKS.poison / applyBlow, src/skills.js SK.POISON_WIN / SK.poisonCharges,
   src/procs.js SF.PROC.venomHit), applied by the server:
     · coating: item { op: 'poison', item, into? } names a poison potion in the backpack and what it goes on: the weapon in hand
       when into is left out (only a bladed or piercing weapon, SF.WEAPONS[id].poison), else a piece of food in the backpack that
       is not poisoned yet. The work takes COAT.time seconds standing still; moving, a blow (or a poison tick) or another task ends
       it and nothing is spent. When it finishes the potion is used whatever happens (an empty vial comes back), Poisoning is
       checked in the potion's window (lesser 0-60, regular 30-70, greater 50-90, deadly 80-120) and teaches; on success a weapon
       carries the poison for SK.poisonCharges(tier) hits (18 / 16 / 14 / 12; the dagger and the butcher knife two more), and food
       (one of a stack, split off) poisons whoever eats it;
     · on a hit: a character's melee blow that wounds (final damage above 0, after a parry or armour) spends one charge and
       poisons the creature it struck (SF.poisonOnto: a stronger poison replaces a weaker one, an equal one keeps the running
       one), ticking on the population's clock like Inflict Poison (MP-05-06b). A blow that kills still spends its charge. When the
       last charge goes the venom is gone from the weapon. A blow at another character poisons it the same way (the PvP
       law, part 1: world.ts pvpBlow).
   The charges are a property of the weapon (it.venom = { tier, charges }): saved with it, shown in its name, kept when it is put
   away. Pure helpers here; World (world.ts) owns the timer, the journal row and the events. */

export const COAT = { time: 2, still: .5 };
export interface CoatTask { pot: string; into: string | null; weapon: string | null; lvl: number; realm: string; t0: number; t1: number; x0: number; y0: number }

/* the weapon in hand that can carry poison (game.js poisonableWeapon), or null */
export function poisonable(SF: any, ch: any) { const w = ch.equip && ch.equip.weapon, d = w && SF.weaponOf(w); return d && d.poison ? w : null; }

/* item { op: 'poison' } at the start: the potion and the target are there, or a refusal (game.js poisonApply) */
export function refuseCoat(SF: any, ch: any, pot: any, into: any | null, intoSid: string | null): string | null {
  if (!pot) return 'That poison is not in your backpack.';
  const lvl = SF.ITEMS[pot.id] && SF.ITEMS[pot.id].poisonLvl; if (!lvl || !SF.SK.POISON_WIN[lvl]) return 'That is not a poison.';
  if (!intoSid) return poisonable(SF, ch) ? null : 'Only a bladed or piercing weapon in hand can carry poison.';
  if (!into) return 'That food is not in your backpack.';
  if (!SF.ITEMS[into.id] || SF.ITEMS[into.id].use !== 'eat') return 'Poison goes on a blade, a point or food.';
  if (into.poison) return 'That food is already poisoned.';
  return null;
}

export interface Coated { ok: boolean; why?: string; success?: boolean; target?: 'weapon' | 'food'; charges?: number; vial?: boolean; wasted?: string; learned: any[]; split?: any }
/* the finished work (game.js TASKS.poison, in its order): the potion is spent and a vial comes back, Poisoning is checked, then the
   weapon (the same one, still in hand) or the food (still there, still clean) takes the poison; if it is gone the dose is wasted.
   take: removes one potion from the backpack (World's, so the journal sees it); learnNote: combat.ts note */
export function coat(SF: any, ch: any, t: CoatTask, pot: any, into: any | null, rng: () => number, now: number, take: (it: any) => void, learnNote: (b: any, key: string, r: any, out: any[]) => void, by?: string): Coated {
  const learned: any[] = [];
  if (!pot || SF.ITEMS[pot.id].poisonLvl !== t.lvl) return { ok: false, why: 'That poison is no longer in your backpack.', learned };
  take(pot);
  const vial = SF.addItem(ch.pack, SF.newItem('vial', 1), SF.EQ.capFor(ch)).ok;
  const win = SF.SK.POISON_WIN[t.lvl], b = { str: ch.str, dex: ch.dex, int: ch.int };
  const r = SF.SK.check(ch, 'poisoning', win[0], win[1], { rng, now, target: 'poison', locks: ch.statLocks }); learnNote(b, 'poisoning', r.learn, learned);
  const target = t.into ? 'food' : 'weapon';
  if (!r.success) return { ok: true, success: false, target, vial, learned };
  if (!t.into) {
    const w = poisonable(SF, ch); if (!w || w.sid !== t.weapon) return { ok: true, success: true, target, vial, learned, wasted: 'Your weapon is no longer in hand; the dose is wasted.' };
    w.venom = { tier: t.lvl, charges: SF.SK.poisonCharges(t.lvl) + (((SF.weaponOf(w) || {}).inn || {}).charges || 0) };   // V1.1: the dagger and butcher knife hold two more
    return { ok: true, success: true, target, charges: w.venom.charges, vial, learned };
  }
  if (!into || into.poison || !SF.ITEMS[into.id] || SF.ITEMS[into.id].use !== 'eat') return { ok: true, success: true, target, vial, learned, wasted: 'That food is gone; the dose is wasted.' };
  // B03-009 (game.js): one unit of a stack splits off with the poison; it adds nothing to the pack, so weight and slots do not change
  let split: any = null;
  if (into.qty > 1) { into.qty--; ch.pack.ver = (ch.pack.ver || 0) + 1; split = SF.newItem(into.id, 1, Object.assign(Object.fromEntries(Object.entries(into).filter(([k]) => !['uid', 'sid', 'id', 'qty', 'tasted'].includes(k))), { poison: t.lvl }, by ? { coatBy: by } : {})); SF.addItem(ch.pack, split); }
  else { into.poison = t.lvl; delete into.tasted; if (by) into.coatBy = by; }   // a coating is new: an earlier taste no longer tells (items.ts shownItem); the one who coated it knows
  return { ok: true, success: true, target, vial, learned, split };
}

/* a landed blow on a loaded blade (SF.PROC.venomHit): the tier to poison with (0: none) and whether the venom is now spent.
   Mutates it.venom (one charge) and deletes it when the last charge goes. */
export function bladeVenom(SF: any, it: any, w: any, final: number): { tier: number; spent: boolean } {
  if (!it || !it.venom) return { tier: 0, spent: false };
  const tier = SF.PROC.venomHit(it.venom, w, final); if (!tier) return { tier: 0, spent: false };
  const spent = !(it.venom.charges > 0); if (spent) delete it.venom;
  return { tier, spent };
}
