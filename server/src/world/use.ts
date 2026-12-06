/* MP-05-03 — using things online: bandages, potions and food (docs/server/USE.md).
   The client names a backpack item by its server id in item { op: 'use', item, on? } (on: the nid of another character, for a
   bandage); the server checks it with the game's own rules and spends it. This file holds the per-character state and the pure
   parts; World (world.ts) applies them, because a use can heal, cure, restore and teach.
     · bandages (game.js firstAid / finishFirstAid, SF.firstAidCheck / firstAidResolve): one application at a time, spent at the
       start; it finishes 15 s later on yourself, 5 s on someone else (cure 18 / 6, resurrection 10). A blow that lands on the
       healer while it works is a slip (fewer HP healed, a lower chance). On finishing the patient is checked again: still there,
       still within reach (2 m, a little more for lag) and in sight, still needing the same treatment. Heal, cure (60 Healing /
       60 Anatomy) and resurrecting another character's ghost (80 / 80) are the game's; each real treatment teaches Healing and
       Anatomy (SK.check 0–120). Patients online: yourself and other characters (no pets or allies online yet).
     · potions (game.js useConsumable, SF.CONSUMABLES): a healing draught, a stamina tonic, an antidote and a mana tonic, each on
       its family's cooldown and the shared SF.CONSUME_GAP between any two. The cinder flask (game.js throwFlask, MP-05-03b) is
       thrown at a point within 9 m and in sight: spent at once, it bursts SF.CONSUMABLES.cinder.fuse s later and burns every
       creature within its radius for blast + 5 × Alchemy / 100 (the ward soaks first, no armour, as damageMon) and the thrower
       for half that when standing in it. Another character in the burst takes the whole blast, the thrower's attack under the law
       (the PvP law, part 3b; never a Greenhand).
     · food (game.js eat): one bite of a stack; poisoned food (it.poison) poisons; fed for 5 minutes: out of combat and not
       poisoned, health comes back at 1 HP/s instead of 0.1.
   Poison (game.js applyPoison / the poison tick): SF.poisonOnto and SF.POISON every SF.POISON_GAP s. Its sources online: poisoned
   food, Inflict Poison on yourself, and a venomous creature's blow (game.js applyBlow: MON[type].poison = [tier, chance], rolled
   on a blow that wounds; MP-05-03b, the species export carries poison).
   The state is kept by character id in World (not on the actor), so a reconnect keeps the cooldowns, the poison and being fed;
   it is not saved: after a restart every cooldown is ready, nobody is poisoned and nobody is fed. An application in progress
   ends when its healer leaves the world (the bandage is spent, as when a patient walks off). A flask still in the air when the
   server stops is lost with it (it was spent when thrown). */

export const USE = { reachLag: .5, fedFor: 300, fedRegen: 1, learnWindow: [0, 120] as [number, number], slipHp: true, throwRange: 9 };
/* MP-05-03b: a cinder flask on its way (game.js throwFlask): it bursts at 'at' */
export interface Flask { by: string; nid: number; realm: string; x: number; y: number; r: number; dmg: number; at: number }
/* the burst's damage (game.js throwFlask): blast + round(5 × Alchemy / 100); the thrower standing in it takes half */
export const flaskDamage = (c: { blast: number }, alchemy: number) => c.blast + Math.round(5 * alchemy / 100);
export interface Bandage { id: number; healer: number; on: number; self: boolean; kind: 'heal' | 'cure' | 'res'; t0: number; t1: number; slips: number }
export interface Poison { tier: number; ticks: number; next: number }
export interface UseState { band: Bandage | null; cd: Record<string, number>; gap: number; fed: number; poison: Poison | null; hp: number; immune: number }
export const newUse = (): UseState => ({ band: null, cd: {}, gap: 0, fed: 0, poison: null, hp: -1, immune: 0 });
/* nothing left that time could still change: the state can be dropped */
export const idle = (u: UseState, now: number) => !u.band && !u.poison && u.fed <= now && u.gap <= now && Object.values(u.cd).every(t => t <= now);

/* what an item does when used: 'bandage', a consumable (SF.CONSUMABLES) or 'eat'; null for anything else */
export function useKind(SF: any, id: string): 'bandage' | 'potion' | 'eat' | null {
  const d = SF.ITEMS[id]; if (!d) return null;
  if (id === 'bandage' || d.use === 'bandage') return 'bandage';
  if (SF.CONSUMABLES[id]) return 'potion';
  if (d.use === 'eat') return 'eat';
  return null;
}
/* a potion may be drunk now (useConsumable): reason or null */
export function potionRefusal(SF: any, id: string, u: UseState, now: number): string | null {
  const c = SF.CONSUMABLES[id]; if (!c) return 'You cannot use that.';
  if (now < u.gap) return 'Too soon after your last consumable.';
  if (now < (u.cd[c.fam] || 0)) return c.n + ' is on cooldown (' + Math.ceil(u.cd[c.fam] - now) + ' s).';
  return null;
}
/* the finishing words for a bandage (game.js finishFirstAid), for the healer */
export const FA_WORD: Record<string, string> = { heal: 'bandage', cure: 'cure', res: 'resurrection' };
export const slipNote = (n: number) => n ? ` (${n} slip${n > 1 ? 's' : ''})` : '';
export const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/* the regeneration out of combat per second (game.js: fed 1, else 0.1; none while poisoned) */
export const regenPerSec = (u: UseState | undefined, now: number, base: number) => u && u.poison ? 0 : u && u.fed > now ? USE.fedRegen : base;
