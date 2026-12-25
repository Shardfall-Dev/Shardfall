/* MP-05-08b — Snooping and Stealing online (docs/server/THEFT.md). The rules are the offline game's (src/game.js snoopUse,
   stealStart, TASKS.steal, npcPack, packOwner, HUMANOID, killMon's pack2; src/skills.js SK.STEAL, stealWindow, caughtChance;
   shared/greenhand.js stealRefusal), with the classic shard's rules for the one thing the offline game never had: other players.
   This file holds the pure parts; World (world.ts) applies them.
     · Whose pack: a humanoid creature's (HUMANOID: smugglers, bandits, captains, orcs, lizardmen) or another living character's
       backpack. Townsfolk carry no pack on the server yet (they are positioned by the clock, MP-04-02); pets never.
     · thief { op: 'snoop', nid }: within SK.STEAL.range (1.5 m) and in sight, a second apart. Snooping reveals a hidden snooper,
       then is checked across 0-100 (and learned). A success shows the pack (its top level: what Stealing can reach); a failure
       warns the owner: a creature that is after nobody turns on the snooper, a character hears who tried.
     · thief { op: 'steal', nid, item? }: a named item seen by snooping, or one at random. Refused to a Greenhand, from a Greenhand
       (the classic young rule: no stealing from them either), from a creature that is after the thief ("watching you too
       closely"), and within SK.STEAL.delay (10 s) of the last attempt. It takes STEAL.wind (1 s) standing still and does not reveal.
       The item must be one the game lets change hands (SF.ITEMS[id].trade) and weigh at most SK.STEAL.maxStones; from a stack the
       thief takes 1 to max(1, floor(Stealing / 10 / unit weight)) of it. Stealing is checked in SK.stealWindow(weight) (learned),
       and, independently, the thief is noticed with SK.caughtChance(Stealing) = (150 - Stealing) / 150, success or not.
     · Noticed: the thief is revealed; a creature comes out of hiding, shouts "Thief!" and turns on the thief; a character is told who
       tried, and the thief commits a crime (the PvP law: stealing caught in the act, docs/design/PVP_LAW.md), so guards and
       anyone may go for the grey.
     · A creature's pack is rolled the first time it is looked into or robbed (the loot table and purse, as at its death); from then
       on its body holds what is left in the pack (plus its rare drops and maps), never a fresh roll. It is saved with the
       population (the creature row's bag, as offline SF-QA-024). What is stolen from a creature is a source (journal op 'steal',
       category 'loot'); what is stolen from a character moves between the two, and both characters and the journal row are
       written in ONE transaction (as a trade is, Gateway links).
   Pure: no I/O, no timers; the caller owns time and randomness. */
import BN = require('../../../shared/banner');
import { lootItem } from './items';

export const HUMANOID: Record<string, 1> = { smuggler: 1, bandit: 1, footpad: 1, captain: 1, orc: 1, lizardman: 1, np_brask: 1, np_marra: 1 };   // game.js HUMANOID: creatures that carry a pack worth snooping
export const THEFT = {
  wind: 1,         // seconds of standing still before a steal lands (game.js stealStart's task)
  still: .5,       // metres the thief may drift while stealing
  slack: .3,       // the mark may be this much further than the reach when the steal lands (game.js TASKS.steal)
  snoopCd: 1,      // seconds between two snooping attempts (game.js ABIL.snoop cd)
  ops: ['snoop', 'steal', 'stop'] as const,
};

/* game.js's lines */
export const THEFT_LINES = {
  peek: 'You fail to peek into the container.',
  reveal: 'You reveal yourself as you reach for their pack.',
  watching: 'They are watching you too closely.',
  greenhandVictim: 'You cannot steal from a Greenhand.',
  empty: 'Their pack is empty.',
  gone: 'That is no longer there.',
  blessed: 'That is blessed. Your hand will not close on it.',
  heavy: 'That is too heavy to steal.',
  fail: 'You fail to steal the item.',
  caught: 'You are noticed stealing!',
  slips: 'Your mark slips away.',
  moved: 'You move and stop stealing.',
  other: 'You stop stealing.',
  stole: (qty: number, name: string) => `You steal ${qty > 1 ? qty + ' × ' : ''}${name.toLowerCase()}.`,
  /* the classic shard's notices to the one stolen from or snooped on */
  noticedSnoop: (n: string) => `You notice ${n} attempting to peek into your belongings!`,
  noticedSteal: (n: string) => `You notice ${n} trying to steal from you!`,
  crime: (n: string) => `You are caught stealing from ${n}. You are a criminal for two minutes.`,
};

/* the loot table and purse of a creature, rolled as its pack (game.js npcPack for a creature: d.loot in range, then its purse) */
export function rollPack(SF: any, d: { loot?: Record<string, number[]>; purse?: number[] }, rng: () => number): any[] {
  const items: any[] = [], rnd = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  for (const k of Object.keys(d.loot || {})) { if (!SF.ITEMS[k]) continue; const [a, b] = d.loot![k]; const q = rnd(a, b); if (q > 0) items.push(lootItem(SF, k, q, 100)); }
  if (d.purse) { const q = rnd(d.purse[0], d.purse[1]); if (q > 0) items.push(SF.newItem('gold', q)); }
  return items;
}

/* the item a steal goes for and how much of it (game.js TASKS.steal): the named one, else one at random of those that can change
   hands; null with the line when there is nothing to take */
export function stealPick(SF: any, items: any[], sid: string | undefined, skill: number, rng: () => number): { it: any; qty: number; stones: number } | { why: string } {
  const now = Date.now(), can = items.filter(i => i && SF.ITEMS[i.id] && SF.ITEMS[i.id].trade && !i.blessed && !BN.swornOf(i, now));   // BW-08: sworn gear cannot be stolen, nor blessed clothes (SF.BLESS)
  const it = sid ? can.find(i => i.sid === sid) : can[Math.floor(rng() * can.length)];
  if (sid && !it && items.some(i => i && i.sid === sid && i.blessed)) return { why: THEFT_LINES.blessed };
  if (!it) return { why: sid ? THEFT_LINES.gone : THEFT_LINES.empty };
  const unitW = SF.unitWt(it); let qty = 1;   // GA2-01: the item's own weight (material, contents), not its base row's
  if (SF.ITEMS[it.id].stack && it.qty > 1) { const mx = Math.max(1, Math.min(it.qty, Math.floor((skill / 10) / Math.max(unitW, 1e-6)))); qty = 1 + Math.floor(rng() * mx); }
  const stones = unitW * qty; if (stones > SF.SK.STEAL.maxStones) return { why: THEFT_LINES.heavy };
  return { it, qty, stones };
}

/* the pack as the snooper sees it: each top-level item, with its unit weight (the game's snoop panel) */
export const packView = (SF: any, items: any[], pub: (it: any) => any) => items.map(it => Object.assign(pub(it), { wt: Math.round(SF.unitWt(it) * 10) / 10 }));

/* why a character may not steal at all, or null (shared/greenhand.js stealRefusal; a ghost) */
export function thiefRefusal(GH: any, ghost: boolean, greenhand: boolean): string | null {
  if (ghost) return 'Ghosts cannot do that.';
  return GH.stealRefusal(greenhand);
}
