/* MP-05-09b — dungeon devices online, first group: chests, their traps, the mimics and Liar's Keep's reveal levers
   (docs/server/DUNGEON_DEVICES.md). The rules are the offline game's (src/game.js placeChest / chestTrapRoll / interactExtra /
   the 'lock' task / liftLid / chestLoot / springChestTrap / chestRelock, src/liarskeep.js lkInteract / lkSpring / lkTick);
   this file holds the pure parts, World (world.ts) applies them.
     · The chests are the world's (server/data/resources.json `chests`, exported by tools/export-world.py from game.js CHESTS as
       the world makes them): [x, y, tier, trapMin, mimic]; trapMin is a dungeon's floor for its chests' traps (Gilt Maw, Sorrowstone,
       Wyrmhold), kept through every relock. The traps themselves are rolled by the server when the realm opens and at each relock. A dug treasure chest (MP-05-09f, treasure.ts) is one of them while it stands: c.treasure is its map's level, its trap is the level's, it never relocks.
     · A locked chest needs a lockpick in the backpack; picking takes SF.LOCK_TIME standing still, then Lockpicking is checked in
       SK.lockWindow(SF.CHEST_DIFF[tier]). A failed pick breaks the lockpick three times in ten. A picked lock lifts the lid: an
       armed trap fires first (half the time an explosion of trap / 4 damage, else a poison needle: poison 3 from a trap of 70 up,
       else 2), then the loot is rolled (chestLoot) and lies in remains at the chest, open to anyone in reach for 10 minutes;
       when they decay the chest relocks with a new trap roll (chestTrapRoll), as offline.
     · A mimic chest wakes as a mimic when anyone tries it (a mimic its waker found with Detecting Hidden warns once first). Its chest is gone until 15 minutes later, with the mimic dead or gone and nobody within 8 m.
     · MP-05-09c: Detecting Hidden (chest { op: 'search' }, SF.SEARCH.wind standing still, 10 s apart) finds chest traps and mimics
       within SK.detectRadius of the searcher (game.js TASKS.search: Detecting Hidden checked in 0-100, each one SK.detectBeats its
       power; a mimic's power is 45 as src/liarskeep.js gives it). What a character found is its own (ChestState.seen). Remove
       Trap (chest { op: 'untrap', x, y }, 50 real Lockpicking and Detecting Hidden, 10 s apart) works on a trap the character
       found, 2 s standing still, then Remove Trap is checked in SK.trapWindow(power): a success clears it, a failure springs it
       three times in ten (game.js untrapUse / TASKS.disarm). A found mimic warns once (6 s) before it wakes.
     · A lever opens its zone's false wall for the whole realm until a restart (doors and levers are live state, not saved).
   Pure apart from the state it is given: no I/O, no timers; the caller owns time and randomness. */
import type { RareWho } from './items';

export const CHEST = { reach: 2, slack: .5, still: .35, life: 600, breakPick: .3, mimicBack: 900, mimicClear: 8, leverReach: 1.8,
  searchCd: 10, untrapCd: 10, untrapTime: 2, untrapNeed: 50, springOnFail: .3, mimicPower: 45, mimicWarn: 6 };   // MP-05-09c: game.js ABIL detect / untrap, TASKS.disarm, src/liarskeep.js
export interface ChestState {
  i: number; x: number; y: number; tier: number; trap: number; trapMin: number; mimic: boolean;
  open: number;        // the nid of the remains that hold its loot while the lid is up, 0 when shut
  gone: boolean;       // a woken mimic: no chest stands here
  back: number;        // world time from which a woken mimic's chest may come back
  mon: number;         // the nid of the woken mimic
  rtrap?: { M: number; E: number; by: string } | null;   // MP-05-06b: a Rune Trap's spark on the latch (containers.ts)
  unsealed?: number;   // MP-05-06b: world time until which Open Seal has undone the lock (containers.ts)
  seen?: Map<string, number>;   // MP-05-09c: characters who found its trap (or that it is a mimic) → world time until which a found mimic's warning holds (0: not warned)
  treasure?: number;   // MP-05-09f: a dug treasure chest, its map's level (treasure.ts)
  picked?: { by: string; at: number };   // MP-05-08d: who last forced its lock, and when (game.js c.picked, Forensic Evaluation); not saved
  spent?: boolean;     // MP-05-09f: restored opened, waiting for its loot to come back with the ground (else removed)
}
/* MP-05-09c: what Detecting Hidden and Remove Trap measure a chest by: its trap, or a mimic's 45 (src/liarskeep.js); 0 = nothing to find */
export function trapPower(c: ChestState) { return c.open || c.gone ? 0 : c.mimic ? CHEST.mimicPower : c.trap; }
export const chestKey = (x: number, y: number) => x + ',' + y;

/* game.js chestTrapRoll: half of the second and third tier's chests are trapped (40, 70); never below the dungeon's floor */
export function trapRoll(tier: number, rng: () => number, min = 0) { return Math.max(min, tier >= 1 && rng() < .5 ? [0, 40, 70][tier] : 0); }

/* game.js chestLoot; map (MP-05-09f): makes the treasure map a third-tier chest holds 20 times in 100 */
export function chestLoot(SF: any, tier: number, rng: () => number, map?: (lvl: number) => any, who: RareWho = 'player'): any[] {
  const items: any[] = [], rnd = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1)), pick = <T>(l: T[]) => l[Math.floor(rng() * l.length)];
  const lootItem = (id: string, q: number, pct: number) => {
    if (SF.EQ.isGear(id)) { const it = SF.EQ.make(id, { origin: 'loot' }); if (it.omax) it.cond = Math.max(1, Math.round(it.omax * pct / 100)); return it; }
    return SF.newItem(id, q, SF.WEARABLE(id) ? { cond: pct, maxc: 100 } : null);
  };
  const add = (id: string, a: number, b: number) => { const q = rnd(a, b); if (q > 0) items.push(lootItem(id, q, rnd(70, 100))); };
  const reagents = Object.values(SF.REAGENT) as string[];
  if (tier === 0) { add('gold', 15, 40); add('bandage', 2, 5); add(pick(reagents), 2, 5); }
  if (tier === 1) { add('gold', 40, 90); add('draught', 0, 1); add('ironbar', 1, 2); add('lockpick', 1, 3); add(pick(reagents), 3, 6); }
  if (tier === 2) {
    add('gold', 100, 200); add('bellshard', 1, 2); add('draught', 1, 2);
    if (rng() < .35) add(pick(['chain_tunic', 'glaive', 'crossbow', 'studded_tunic', 'kryss', 'battleaxe', 'spear', 'norse_helm', 'kite_shield', 'ringmail_leggings']), 1, 1);
    for (const it of items) { if (rng() >= .5) continue; SF.MAGIC_LOOT.enchant(it, 3, rng); }   // game.js magicLoot(it, 3, .5)
    if (map && rng() < .2) { const m = map(1 + Math.floor(rng() * 2)); if (m) items.push(m); }   // QA-025: no map when the world has no spot for it   // game.js: newTreasureMap(1 + floor(R() * 2)), 20 in 100
  }
  if (tier >= 1) { const xi = SF.MAGIC_LOOT.chestExtra(tier, rng); if (xi) items.push(xi); }   // UOR-7 (game.js chestLoot): now and then a wand, a charged ring or a magic piece
  if (SF.RARES) { const ri = SF.RARES.chest(tier, rng, who); if (ri) items.push(ri); }   // SBX-9 (game.js chestLoot): a deep chest's rare decoration
  return items;
}

/* game.js springChestTrap: half the time an explosion (trap / 4 damage), else a poison needle */
export function springTrap(p: number, rng: () => number): { how: 'boom'; dmg: number } | { how: 'needle'; tier: number } {
  return rng() < .5 ? { how: 'boom', dmg: Math.round(p / 4) } : { how: 'needle', tier: p >= 70 ? 3 : 2 };
}

/* why a chest cannot be tried now (game.js interactExtra), or null to go on: reach and the lockpick */
export function chestRefusal(SF: any, ch: any, c: ChestState | undefined, x: number, y: number, who = '', now = 0): string | null {
  if (!c || c.gone) return 'There is no chest there.';
  if (Math.hypot(c.x + .5 - x, c.y + .5 - y) > CHEST.reach + CHEST.slack) return 'Walk up to the chest.';
  if (c.open || c.mimic || (c.unsealed && c.unsealed > now)) return null;   // MP-05-06b: Open Seal undid the lock: no lockpick
  if (c.trap && c.seen && c.seen.has(who) && !SF.count(ch.pack, 'lockpick')) return `A locked and trapped chest (trap ${c.trap}). Remove Trap, then pick the lock.`;   // MP-05-09c: a trap this character found
  if (!SF.count(ch.pack, 'lockpick')) return `A locked chest (difficulty ${SF.CHEST_DIFF[c.tier]}). You need lockpicks.`;
  return null;
}
