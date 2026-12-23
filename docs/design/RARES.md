# Rares (SBX-9)

Row SBX-9 of `docs/design/SANDBOX_AUDIT_2.md`: rare decorations that turn up seldom, cannot be bought from keepers, and are collected
and traded for show. Built on the furniture of SBX-1 (`docs/design/FURNITURE.md`).

## What a rare is

- A decoration item (`SF.RARES` in `src/furniture.js`, item flag `rare`, category Furniture). It is furniture in every way that counts
  for a house: locked down it stands in the world as its painting, turns and nudges like a chair, and counts as one lock down.
- Never made (no recipe), never sold by a keeper (no shop lists it), and **no merchant buys it** (`nosell`). Its keeper price is 0.
  It is worth only what another player gives for it, by trade or on a player vendor, so rares print no gold.
- No stats, no combat value, no use but show. It is an ordinary item otherwise: carried, banked, traded, stolen, looted from a body.
- Its tooltip shows the rare colour and a line of its own lore.

## The collection (19)

| Source | Rares |
|---|---|
| Sunken Bell (the Bellkeeper) | Drowned chapel bell, Brine-green lantern, Sea-worn anchor |
| Liar's Keep (the False King) | Heap of liars' masks, Unfinished chess game, Statue of a nameless herald |
| Hollowdeep (the Hollow Mother) | Deepglow crystals, Glowcap cluster, The last miner's lantern |
| Gilt Maw (the Gilded Wyrm) | Gilded idol, Moneylender's balance, Coiled serpent statue |
| Crypts and Sorrowstone (the Lich Lord, the Lich of Sorrowstone) | Ghostlight lamp, Weeping grave angel, Mourning bell |
| Wyrmhold (the Archdaemon) | Empty tithe bowl, Toppled cult obelisk (no gore pieces, so Reduced gore needs no swap) |
| Hearthwake (winter only) | Hearthwake fir, Wreathed feast lantern |

Art: every rare is an existing painting from the dungeon kits or the Hearthwake winter kit (`src/envkit-art-*.js`); backpack icons are
cut from the same paintings (`tools/furniture/make_icons.py` → `assets/backpack-icons/v1.0.10/`). 0 Ludo credits.

## Where they come from (`SF.RARES.CH`)

| Where | Chance | Which |
|---|---|---|
| A dungeon boss's body | 12 % | one of that dungeon's own rares (`SF.RARES.BOSS`) |
| Any other creature of difficulty 75 or more | 0.4 % | any dungeon rare |
| A tier 2 dungeon chest (the deep levels) | 2 % | any dungeon rare |
| A dug treasure chest, by map level 1–5 | 2, 3, 5, 7, 10 % (plus its chest's own roll) | any dungeon rare |
| During Hearthwake, any wild creature of difficulty 20 or more | 0.8 % | a winter rare |

Pets, allies and practice creatures never drop rares. A Hearthwake rare can only drop while the feast runs (`SF_HEARTHWAKE.on`, the GM
mode included), so each winter's pieces stay scarce.

Since 2026-12-23 the tiered roll (`SF.RARES.DROPS`, `RARE_DROPS_PLAN.md` §11) is on and replaces this table. The table rolls again only if `DROPS.ON` is false.

## Offline and online

One set of rules in `src/furniture.js` (`SF.RARES.kill`, `.chest`, `.treasure`), loaded by the game and by the server
(`shared/game-rules-adapter.js`). Offline: `game.js` `killMon`, `chestLoot`, `treasureLoot`. Online: `server/src/world/items.ts`
`rollLoot` (called with the creature's id and `World.hearthwakeOn()`), `chests.ts` `chestLoot`, `treasure.ts` `treasureLoot`. A
locked-down rare is shown by the server's house things like any furniture; no protocol change.

## Tests

`tests/server/unit/rares.test.ts` (flags, pools, chances, server loot paths, no merchant price, lock down) and
`tests/housing-smoke/rares.py` (art and icons, a boss's body, winter only in season, no sale, seven rares in a cottage; run by
`tests/housing-smoke/run.py`).

## Rare finds (2026-12-19)

Six more rares turn up on their own at 37 fixed spots in towns and dungeons, like the old game's daily rares. See
`docs/design/GROUND_ITEMS.md`.

## Later

- The big rare drops plan (tiers rare / very rare / ultra rare, family, region, NPC and depth tables, rare cloth hues, cloaks):
  `docs/design/RARE_DROPS_PLAN.md` (draft 1, 2026-12-19).

- GM live events (SBX-8) can hand out rares as event prizes once that lands: they are ordinary items.
- Work-order rewards (SBX-3) could include a rare.
- More rares as new dungeon or seasonal art lands.
