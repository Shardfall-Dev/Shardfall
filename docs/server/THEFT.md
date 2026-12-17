# Snooping and Stealing online (MP-05-08b)

The server snoops and steals by the offline game's rules (`src/game.js` `snoopUse`, `stealStart`, `TASKS.steal`, `npcPack`,
`packOwner`, `HUMANOID`, `killMon`'s `pack2`; `src/skills.js` `SK.STEAL`, `SK.stealWindow`, `SK.caughtChance`;
`shared/greenhand.js` `stealRefusal`), and by the classic shard's rules for what the offline game never had: other players.
Code: `server/src/world/theft.ts` (the pure parts) and `World.thief` / `snoop` / `stealStart` / `stealStep` / `caughtStealing` in
`server/src/world/world.ts`. Tests: `tests/server/unit/theft.test.ts`.

Open to everyone (owner, 2026-12-13, `docs/STANDING_DECISIONS.md`): any character may steal from any other, with no thieves'
guild or other membership; only the Greenhand rule and the rules below limit it. A thief may wear a disguise kit (SBX-6,
`docs/design/DISGUISE_KITS.md`): a noticed theft names the borrowed name, and the grey flag shows through it.

## Protocol

- `thief { op: 'snoop', nid }` looks into a pack. The snooper hears `combat { k: 'theft', ph: 'pack', nid, name, items }` (the
  pack's top level as public items, each with `wt`, its unit weight) or `ph: 'peek'` (a failed snoop).
- `thief { op: 'steal', nid, item? }` steals: `item` is an item id seen by snooping, else the server picks one at random.
  `ph: 'begin', dur: 1`, then `ph: 'done', ok, msg, itemDef?, qty?, caught?` (or `ph: 'stop', msg` when it was given up).
  After a steal from a pack the thief has snooped, `ph: 'pack'` comes again with what is left.
- `thief { op: 'stop' }` gives a steal up.
- The one snooped on or robbed, when it notices: `combat { k: 'theft', ph: 'noticed', t, msg }`. A creature that catches a thief
  shouts: `combat { k: 'shout', t, say: 'Thief!' }` to everyone in view.
- A theft from a character is confirmed after commit as a trade is: `combat { k: 'saved' | 'unsaved', what: 'steal' }`.
- The welcome's `authoritative.theft` says the server does it. Refusals: `combat { k: 'refused', what: 'thief', reason }`.

## Rules

| What | Rule |
| --- | --- |
| Whose pack | A living humanoid creature (smugglers, road bandits, captains, orcs, lizardmen; nobody's pet, not hidden) or another living character in view. Townsfolk carry no pack on the server yet. Within 1.5 m (`SK.STEAL.range`) and in sight. |
| Snooping | A second apart. Reveals a hidden snooper. Checked across 0-100 and learned. A success shows the pack's top level; a failure is noticed: a creature that is after nobody turns on the snooper, a character is told who tried ("You notice X attempting to peek into your belongings!"). A success goes unnoticed. |
| Stealing | Refused to a Greenhand, from a Greenhand (the classic young rule both ways), from a creature that is after the thief ("They are watching you too closely."), and within 10 s of the last attempt. 1 s standing still (moving, another task or hiding meanwhile gives it up), and the mark must still be in reach and sight. Does not reveal. |
| The item | One the game lets change hands (`SF.ITEMS[id].trade`), from the top level of the pack. From a stack: 1 to max(1, floor(Stealing / 10 / unit weight)). At most 10 stones (`SK.STEAL.maxStones`). Stealing is checked in `SK.stealWindow(weight)` and learned. The weight is the item's own (`SF.unitWt`: its material's mass, a keg's potions), the same one the snoop panel shows (GA2-01). |
| Noticed | Independently of success, with chance (150 - Stealing) / 150 (`SK.caughtChance`). The thief is revealed. A creature comes out of hiding, shouts "Thief!" and goes for the thief (a Greenhand thief's caught theft wakes it, as a blow does). A character is told who tried, and the thief commits a crime: stealing caught in the act ([PVP_LAW.md](../design/PVP_LAW.md)), grey for two minutes, the watch called by witnesses. |
| A creature's pack | Rolled the first time someone snoops or robs it: its loot table and purse, as at its death. From then on its body holds what is left in the pack (and its rare drops and maps), never a fresh roll. Saved with the population: the creature row's `bag`, as the offline save's (SF-QA-024). |
| From a character | Both characters' items move all or nothing in memory (a copy of both, put back on any exception) and are written in ONE transaction with one journal row (Gateway links, `Characters.saveTrade`), as a trade is. Refused while either has a write unconfirmed, items in transit or a trade still being saved ("Try again in a moment"; nothing was tried, so the 10 s wait is given back). Only the thief hears that it was saved: an unnoticed theft is never announced to the one robbed. Gold is checked to be conserved. The victim's open trade drops what left its backpack. |

## Journal (MP-02-04)

- From a creature: op `steal`, category `loot` (a source: the pack was never in the economy until it left it), gold and items to the
  thief, detail `{ mon, creature }`. The remains of a robbed creature journal what is left as `loot`, as any remains.
- From a character: op `steal`, no category (gold moves between the two: `moves { thief: +g, victim: -g }`), the item with `from`
  and `to`, detail `{ from }`.

## Loss windows

- A creature's bag is saved with the population (every minute, not with the thief's write). After a crash in between, a creature
  that was robbed may have its stolen item back in its pack, or a pack that was never rolled is rolled again: at most one more
  pack's worth per creature, the same as one more of its kind respawning. A restored pack's items get new ids (`World.freshBags`),
  so such an item is never the same item as one a character holds (security review).
- A theft from a character is never half-written: both sides or neither.

## Not here

- Townsfolk packs (offline `npcPacks`): the server's townsfolk have no pack yet.
- Stealing from sub-containers, worn items, or the bank: never (classic rules too).
- Counters on `/api/ready` world stats: `snoops`, `snoopsFailed`, `steals`, `stolen`, `stolenFromPeople`, `thievesCaught`.
