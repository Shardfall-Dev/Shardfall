# Feature status register

The one list every website and wiki page cites before it says a feature works. Written for the website master project
(S5-1, [STAGE1_PLAN.md](STAGE1_PLAN.md) §5.4 and §11). Checked against `main` at **v0.309** (`449b2c3`), 2026-12-14.

Rule for everyone who writes public copy: **a claim may use only the badge its row carries.** If a feature is not in this
register, it is not yet cleared for the public site. If code and this register disagree, fix the register in the same PR.

## Status words

| Badge | Means | Evidence the row must carry |
| --- | --- | --- |
| **Playable** | In `main` and works in the single-player (offline) game, which runs in the browser and on phones. | code path plus a smoke or unit test |
| **Online · verified** | In `main`, runs on the server (server-authoritative), and a server test exercises it. CI runs `npm run test:unit` and `npm run test:server` (`.github/workflows/server.yml`) plus two browser flows, `tests/e2e/online_flow.py` and `network_flow.py`. | a named test under `tests/server/` |
| **In testing** | In `main`, but untested on the real target or behind a switch. The gap is stated in the notes. | the gap |
| **Coming soon** | Designed or in an open pull request; not in `main`. | the PR or design document |
| — | The feature has no such mode (for example, party play has no single-player form). | |

**Important for every online badge:** "Online · verified" means the server code and its tests are in `main`. It does **not**
mean the game has launched. Since 2026-12-24 an open beta runs (row G4), so copy says it can be played now, as a beta, and
that the full launch is still to come. Copy must not show player counts, server status or population.

## How this register was checked

- Every file and test named below was checked to exist in `main` at v0.309 by a script that read each row.
- Features were taken from the code (`src/`, `shared/`, `server/src/world/`) and the test folders, not from older documents.
- The server unit suite (`npm run test:unit`) was run on `main` for this register; the result is in "Run for this register" at the end.
- Not run for this register: the browser smoke suites (they need Chrome and the built game; CI runs them) and the database
  suites `npm run test:server` (they need Postgres and a sign-in service; CI runs them). A row that cites those names a test
  that exists and that CI runs; this register did not re-run it.
- Test paths are shortened: `unit/x.test.ts` is `tests/server/unit/x.test.ts`; `server/x.test.ts` is `tests/server/x.test.ts`.
- Nothing here exposes Game Master commands, passwords, keys or exploit detail, and copy built from it must not either.

## The register


### Starting out

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| A1 | Character creation (stats, skills, look, a kit chosen from a list) | Playable | Online · verified | Code: `src/creation.js`, `server/src/characters/`<br>Tests: `tests/creation.test.js`, `tests/creation-smoke/`, `server/characters.test.ts` | Online the server generates the kit and ids; a client cannot pick them. |
| A2 | Abeerdoom: royal capital, start of every new character, King Lord Scottish | Playable | Online · verified | Code: `src/abeerdoom.js`, `src/abeerdoom-life.js`<br>Tests: `tests/abeerdoom-smoke/`, `server/characters.test.ts` | Every new character starts at Abeerdoom. Its cemetery, guards and mine are in the smoke test. |
| A3 | Starter lessons and tutorial quests in Abeerdoom (skill teaching, about 40 short quests) | Playable | Online · verified | Code: `src/game.js`, `server/src/world/quests.ts`<br>Tests: `unit/quests.test.ts`, `server/quests.test.ts` | Quest rules are the offline game's, run on the server online. |
| A4 | Greenhand protection: first 5 hours of play (green name, creatures hold back, no PvP, belongings kept) | Playable | Online · verified | Code: `src/greenhand.js`, `shared/greenhand.js`<br>Tests: `tests/greenhand.test.js`, `tests/greenhand-smoke/`, `unit/greenhand.test.ts` | Offline it belongs to the character; online to the account. The rule is the only exception to full loot. |
| A5 | Greenhand guides, help menu and player reports | — | Online · verified | Code: `server/src/world/guides.ts`, `server/src/world/help.ts`<br>Tests: `unit/guides.test.ts`, `unit/help.test.ts`, `server/guides.test.ts`, `server/help.test.ts` | Needs other players, so online only. |
| A6 | Starter grounds: only starter-fair creatures within 230 m of Abeerdoom's gates | Playable | Online · verified | Code: `src/wilds.js`, `server/src/world/creatures.ts`<br>Tests: `tests/world-smoke/wilds.py`, `unit/creatures.test.ts` | Danger grows with distance from the nearest town shrine. |
| A7 | Accounts: email sign-up, confirmation, sign-in, reset | — | Online · verified | Code: `server/src/auth/`, `server/src/accounts/`<br>Tests: `server/auth.test.ts`, `tests/e2e/online_flow.py` | Google, Apple and Discord sign-in are built but switched off on the live realm (checked at v0.362), so copy does not offer them. |
| A8 | Quests beyond the lessons: first errands and the stolen letter, "Where next?", town work, a story for each dungeon, the Winter Ledger | Playable | Online · verified | Code: `src/game.js`, `src/leads.js`, `server/src/world/quests.ts`<br>Tests: `unit/quests.test.ts`, `server/winter-ledger.test.ts`, `tests/world-smoke/first_hour.py` | Never publish the letter's endings or rewards. |

### Skills and character growth

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| B1 | Classless skill system: 49 skills, 700-point cap, gain by use, stats rise by use | Playable | Online · verified | Code: `src/skills.js`, `src/rules.js`, `src/stats.js`<br>Tests: `tests/skills.test.js`, `tests/skills-gain.test.js`, `tests/skills-mech.test.js`, `tests/stats.test.js`, `tests/skills-smoke/` | Online only the skills that have an online use can change; every skill is stored. |
| B2 | NPC trainers: the player chooses the lesson, price shown first, cap 33.0 | Playable | Online · verified | Code: `src/skills.js`, `server/src/world/market.ts`<br>Tests: `tests/skills.test.js`, `unit/trainers.test.ts` | Pay in full or refused. |
| B3 | Mining, lumberjacking, fishing: nodes, tool wear, ore gated by skill, deeper veins better | Playable | Online · verified | Code: `server/src/world/gather.ts`<br>Tests: `unit/gather.test.ts`, `tests/world-smoke/phase2.py` | Dungeon veins follow SF.DUNGEON_ORE. |
| B4 | Crafting and smelting: blacksmithing, carpentry, tailoring, bowcraft, alchemy, cooking, tinkering, cartography and inscription, quality and maker's mark | Playable | Online · verified | Code: `server/src/world/craft.ts`, `src/rules.js`<br>Tests: `unit/craft.test.ts`, `unit/journeys-smith.test.ts`, `tests/equipment-smoke/` | Failure losses and tool wear online as offline. |
| B5 | Repairs: crafting keepers mend kit for gold (a gold sink) | Playable | Online · verified | Code: `server/src/world/craft.ts`<br>Tests: `unit/repairs.test.ts` | Rates are owner-set. |
| B6 | Taming and pets: follow, stay, attack, feeding, loyalty, veterinary, control slots, bonded pets that come back | Playable | Online · verified | Code: `server/src/world/pets.ts`, `src/game.js`<br>Tests: `tests/pet-smoke/`, `unit/pets.test.ts`, `unit/pet-care.test.ts`, `unit/pet-depth.test.ts`, `unit/pet-revive-integrity.test.ts`, `server/pets.test.ts` | A pet that dies without a bond is gone. |
| B7 | Bard skills: Musicianship, Peacemaking, Enticement, Provocation, Discordance | Playable | Online · verified | Code: `server/src/world/bard.ts`<br>Tests: `unit/bard.test.ts` |  |
| B8 | Hiding, Stealth, Snooping, Stealing, Lockpicking, Detecting Hidden, Remove Trap, Tracking | Playable | Online · verified | Code: `server/src/world/stealth.ts`, `server/src/world/theft.ts`, `server/src/world/locks.ts`, `server/src/world/tracking.ts`<br>Tests: `unit/stealth.test.ts`, `unit/theft.test.ts`, `unit/locks-tracking.test.ts` | Stealing from other players is open to everyone: there is no thieves' guild (owner, 2026-12-13). |
| B9 | Lore skills, Begging, Meditation | Playable | Online · verified | Code: `server/src/world/lore.ts`, `server/src/world/meditation.ts`<br>Tests: `unit/lore.test.ts`, `unit/meditation.test.ts` |  |

### Combat and magic

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| C1 | War mode: peace is the default and is never saved; attacks only from the combat stance | Playable | Online · verified | Code: `src/game.js`, `server/src/world/combat.ts`<br>Tests: `tests/combat-smoke/warmode.js`, `server/combat.test.ts`, `unit/combat.test.ts` | The server refuses swings from peace. |
| C2 | Melee and archery: reach, line of sight, swing timer, arrows spent, armour regions | Playable | Online · verified | Code: `src/game.js`, `server/src/world/combat.ts`<br>Tests: `tests/combat.test.js`, `tests/combat-smoke/archery.js`, `unit/combat.test.ts` |  |
| C3 | 49 weapons, each with one automatic effect; no pressed abilities | Playable | Online · verified | Code: `src/procs.js`, `server/src/world/combat.ts`<br>Tests: `tests/procs.test.js`, `unit/procs.test.ts`, `tests/combat-smoke/weapons.js` | A balance revision, Weapon Balance v2 (PR #528), is not merged: numbers may change. |
| C4 | Armour and equipment: paperdoll, layered armour families, wear and breakage | Playable | Online · verified | Code: `src/equipment.js`, `src/equipment-ui.js`, `server/src/world/items.ts`<br>Tests: `tests/equipment.test.js`, `tests/equipment-smoke/`, `tests/paperdoll-smoke/`, `unit/items.test.ts` | Creatures get colour variants only, no layered armour. |
| C5 | Healing: bandages, potions, food, venom and cures | Playable | Online · verified | Code: `server/src/world/use.ts`, `server/src/world/venom.ts`<br>Tests: `tests/combat-smoke/firstaid.js`, `unit/use.test.ts`, `unit/use-b.test.ts`, `unit/venom.test.ts` |  |
| C6 | Spellbook of 64 spells in eight circles, reagents, scrolls, mana | Playable | Online · verified | Code: `src/magery.js`, `src/magic.js`, `server/src/world/magic.ts`<br>Tests: `tests/magery.test.js`, `tests/magery-smoke/`, `unit/magic.test.ts` | Every effect group has an online module and test: boons and hexes, wards, fields, areas, summons, travel, chest spells, mana spells, veils. The server refuses any spell whose effect group is not registered, so the coverage test is the ground truth. |
| C7 | Precasting: a prepared spell is held for about 30 seconds and is not cancelled by a weapon swing | Playable | Online · verified | Code: `src/magery.js`, `server/src/world/magic.ts`<br>Tests: `tests/magery-smoke/`, `unit/magic.test.ts` | SF.MAGERY.HOLD. |
| C8 | Mana spells, Paralyzing Bind, control rules, Resisting Spells and crowd control | Playable | Online · verified | Code: `server/src/world/world.ts`<br>Tests: `unit/mana-bind.test.ts`, `unit/crowd-control.test.ts`, `unit/qa506-ward-procs.test.ts` | Checked by the QA III campaign (issue #506). |
| C9 | Death: ghost, corpse with your gear, resurrection by healers, shrine return | Playable | Online · verified | Code: `src/recovery.js`, `server/src/world/combat.ts`<br>Tests: `tests/death-smoke/`, `tests/loot-smoke/`, `server/kill-loot.test.ts`, `server/combat.test.ts` |  |

### Law, PvP and war

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| D1 | Notoriety: blue innocents, grey criminals, red murderers; murder counts that decay with play time | Playable | Online · verified | Code: `src/law.js`, `shared/law.js`, `server/src/world/law.ts`<br>Tests: `tests/law.test.js`, `unit/pvp.test.ts`, `unit/journeys-pvp-law.test.ts` | Offline the law governs townsfolk, adventurers and outlaws. |
| D2 | Town guards fight criminals and murderers inside their town | Playable | Online · verified | Code: `src/patrols.js`, `server/src/world/watch.ts`<br>Tests: `tests/patrols.test.js`, `unit/watch.test.ts`, `unit/watch-shifts.test.ts`, `unit/watch-beasts.test.ts` |  |
| D3 | Full loot: a dead character's gear can be taken; taking from a fresh innocent body is a crime | Playable | Online · verified | Code: `src/law.js`, `server/src/world/law.ts`<br>Tests: `tests/loot-smoke/`, `unit/pvp.test.ts`, `server/kill-loot.test.ts` | The Greenhand exception in A4 is the only one. |
| D4 | PvP with weapons, arrows, spells and pets | — | Online · verified | Code: `server/src/world/combat.ts`, `server/src/world/law.ts`<br>Tests: `unit/pvp.test.ts`, `unit/pvp-spells.test.ts`, `unit/pvp-pets.test.ts`, `unit/pvp-effects.test.ts` | Needs other players. |
| D5 | Leaving the world: a logged-out character lingers 5 minutes unless safely in an inn or at its own camp | — | Online · verified | Code: `server/src/world/logout.ts`<br>Tests: `unit/logout.test.ts`, `server/logout.test.ts` | Owner decision D-05. |
| D6 | Banner War: the Crown's Oath and the Scarlet Pact, banner stones, town standards, ranks, war marks, commanders | — | Online · verified | Code: `shared/banner.js`, `server/src/world/banner.ts`, `src/banner.js`<br>Tests: `unit/banner.test.ts`, `unit/banner-war.test.ts`, `unit/banner-offices.test.ts`, `unit/standard-chase.test.ts`, `server/banner.test.ts`, `tests/world-smoke/banner.py` | Online only. The offline world shows the two strongholds and the standards but has nobody to war with. The wiki wrongly calls this coming soon. |
| D7 | Banner War side traps | — | Online · verified | Code: `server/src/world/banner.ts`<br>Tests: `unit/banner-traps.test.ts` | In main since v0.267 (traps for sworn tinkers). The wiki still lists it as coming soon. |
| D8 | Guilds and guild wars | — | Online · verified | Code: `server/src/world/guilds.ts`<br>Tests: `unit/guilds.test.ts` | Online only, no offline counterpart. |
| D9 | Parties with a loot switch (old-school parties, no party chat) | — | Online · verified | Code: `server/src/world/party.ts`<br>Tests: `unit/party.test.ts` | Online only. |
| D10 | Bounties on red murderers, player contracts with escrow | Playable | Online · verified | Code: `server/src/world/contracts.ts`, `src/boards.js`<br>Tests: `unit/contracts.test.ts`, `server/contracts-campaign.test.ts`, `server/bounty-restart.test.ts` | Offline you can read the board's contracts; posting is online only. Bounties are for reds only (owner, 2026-12-13). |
| D11 | Disguise kits for everyone | Coming soon | Coming soon | None in `main` | Open PR #535, not in main. |

### The world and travel

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| E1 | Anniabreen: the realm's towns, roads and wilds | Playable | Online · verified | Code: `src/anniabreen.js`, `src/wilds.js`, `shared/collision.js`<br>Tests: `tests/anniabreen-smoke/`, `tests/world-smoke/wilds.py`, `unit/creatures.test.ts` | Wilds are filled in every region on a seeded stream. |
| E2 | Six dungeons: Sunken Bell, Liar's Keep, Hollowdeep, Gilt Maw, Sorrowstone, Wyrmhold; each deeper level harder, a boss at the bottom, mining veins | Playable | Online · verified | Code: `src/hollowdeep.js`, `src/liarskeep.js`, `src/giltmaw.js`, `src/sorrowstone.js`, `src/wyrmhold.js`, `server/src/world/chests.ts`, `server/src/world/fixtures.ts`<br>Tests: `tests/hollowdeep-smoke/`, `tests/liarskeep-smoke/`, `tests/giltmaw-smoke/`, `tests/sorrowstone-smoke/`, `tests/wyrmhold-smoke/`, `unit/dungeons.test.ts`, `unit/journeys-dungeon.test.ts` | Traps, hoards and summoned bosses online. Bosses are existing creatures scaled and tinted. |
| E3 | Reduced gore option (heads become effigies, blood becomes dark water) | Playable | — | Code: `src/wyrmhold.js`, `src/game.js`<br>Tests: `tests/wyrmhold-smoke/` | A client setting. |
| E4 | Living world: townsfolk daily routines, adventurers, camps, patrols, ambushes, expeditions, the travelling merchant | Playable | Online · verified | Code: `src/townlife.js`, `src/living.js`, `src/adventurers.js`, `src/ambush.js`, `src/expeditions.js`, `server/src/world/living.ts`, `server/src/world/townsfolk.ts`, `server/src/world/adventurers.ts`<br>Tests: `tests/world-smoke/phase7.py`, `tests/adventurers.test.js`, `unit/living.test.ts`, `unit/townsfolk.test.ts`, `unit/adventurers.test.ts`, `server/living.test.ts` | The server simulates with nobody online and catches up after a restart. |
| E5 | Road life: pilgrims, pedlars, lost travellers, ambushes, travelling bards, town criers | Playable | Online · verified | Code: `src/roadlife.js`, `shared/roadlife.js`, `server/src/world/roadlife.ts`<br>Tests: `tests/world-smoke/roadlife.py`, `unit/roadlife.test.ts` | A tick-drift defect found by a 2-hour soak was fixed (cap of 3 encounters per player). |
| E6 | Weather, day and night, deep-sea waters | Playable | Online · verified | Code: `src/weather.js`, `shared/weather.js`, `src/deepsea.js`, `shared/deepsea.js`<br>Tests: `tests/world-smoke/weather_sea.py`, `unit/deepsea.test.ts` |  |
| E7 | Hearthwake winter event: snow, decorations, three quests, a keepsake | Playable | Online · verified | Code: `src/hearthwake.js`, `shared/hearthwake.js`<br>Tests: `tests/hearthwake-smoke/`, `unit/quests.test.ts` | Online, the three Hearthwake quests and the season window are checked in quests.test.ts; the snow and decorations are drawn by the client. |
| E8 | Boats, ferries, packet boat and public moongates | Playable | Online · verified | Code: `shared/ships.js`, `server/src/world/voyages.ts`<br>Tests: `unit/voyages.test.ts`, `tests/ships-smoke/` |  |
| E9 | Player ships: buy, sail, board, hold, sink after nine unused days | Playable | Online · verified | Code: `src/ships.js`, `shared/ships.js`, `server/src/world/ships.ts`<br>Tests: `tests/ships.test.js`, `tests/ships-smoke/`, `unit/ships.test.ts`, `unit/ship-foremast.test.ts`, `server/ships.test.ts` | Ship art is a first pass. |
| E10 | Riding horses, stables and pack animals | Playable | Online · verified | Code: `src/mounts.js`, `src/stables.js`, `src/packbeasts.js`, `server/src/world/pets.ts`<br>Tests: `unit/mounts.test.ts`, `unit/stables.test.ts` |  |
| E11 | Treasure maps and digging; rune tomes, Recall, Gate and Mark | Playable | Online · verified | Code: `server/src/world/treasure.ts`, `server/src/world/travel.ts`<br>Tests: `unit/treasure.test.ts`, `unit/treasure-campaign.test.ts`, `unit/travel.test.ts`, `unit/travel-matrix.test.ts`, `server/treasure-crash.test.ts` |  |
| E12 | Notice boards and escort jobs | Playable | Online · verified | Code: `src/boards.js`, `server/src/world/boards.ts`, `server/src/world/escort.ts`<br>Tests: `tests/magery-smoke/contracts.js`, `unit/boards-escort.test.ts`, `unit/boards-qa434.test.ts` |  |
| E14 | Bestiary 2.0: the larger creature set and its catalogue | Playable | Online · verified | Code: `src/bestiary2.js`, `docs/bestiary/catalogue.json`, `server/src/world/creatures.ts`<br>Tests: `tests/bestiary2.test.js`, `tests/bestiary2-smoke/`, `tests/bestiary-smoke/`, `unit/creatures.test.ts` | The catalogue is generated and never edited by hand; community values are labelled as community. |
| E13 | Two-storey buildings in towns | Playable | Online · verified | Code: `src/storeys.js`<br>Tests: `tests/storeys-smoke/` | Player houses have one storey; keeps, towers and castles are in the plans but not placeable (see G7). |
| E15 | Warbands: a raider band musters, marches on a town and shares its hoard | — | In testing | Code: `shared/warband.js`, `server/src/world/warband.ts`<br>Tests: `unit/warband.test.ts`, `server/warband.test.ts` | Switched on for the open beta's server only (`WARBAND=on` in `fly.staging.toml`); not on the launch realm until the owner says. Not yet fought by real players. |

### Economy, housing and trade

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| F1 | Shops with a living market: stock, prices that move, shop purses, restock | Playable | Online · verified | Code: `src/market.js`, `server/src/world/market.ts`, `server/src/world/purses.ts`<br>Tests: `tests/world-smoke/market_purchase.py`, `unit/market.test.ts`, `server/economy.test.ts` | Online shops pay only what their purse holds (1,000 gold, refilling 150 an hour). |
| F2 | Bank: deposit, withdraw part of a stack, bank notes, rune tomes | Playable | Online · verified | Code: `server/src/world/economy.ts`<br>Tests: `server/economy.test.ts`, `unit/notes-tomes.test.ts` |  |
| F3 | Secure player-to-player trade, including pets and house deeds | — | Online · verified | Code: `server/src/world/trade.ts`<br>Tests: `unit/trade.test.ts`, `server/trade.test.ts`, `unit/pet-trade.test.ts` | Needs another player. |
| F4 | Town price gaps: regional trade of goods | Playable | Online · verified | Code: `shared/towntrade.js`<br>Tests: `unit/towntrade.test.ts` | Open balance question: in the 30-day simulation no regional trade route turned a profit. |
| F5 | Work orders from crafters' hours | Playable | Online · verified | Code: `src/workorders.js`, `server/src/world/world.ts`<br>Tests: `unit/work-orders.test.ts`, `unit/work-orders-campaign.test.ts`, `unit/work-orders-read.test.ts` |  |
| F6 | Town crier adverts paid at the bank | — | Online · verified | Code: `server/src/world/herald.ts`, `server/src/gm/heralds.ts`<br>Tests: `unit/herald.test.ts` | Online only. The wiki still calls it coming soon. |
| F7 | Player housing: deeds, placement, keys, friends, storage, upkeep, public houses, rune libraries, transfer | Playable | Online · verified | Code: `shared/housing.js`, `src/housing-offline.js`, `server/src/world/housing.ts`<br>Tests: `tests/housing.test.js`, `tests/housing-smoke/`, `unit/housing.test.ts`, `server/housing.test.ts`, `unit/journeys-house-vendor.test.ts` | Offline one house per character; the wiki wrongly calls housing coming soon. The design document docs/server/HOUSING.md still says offline houses are not built; the code and housing-smoke show they are. |
| F8 | Furniture, home crafting stations and rares | Playable | Online · verified | Code: `src/furniture.js`, `src/furniture-ui.js`<br>Tests: `tests/housing-smoke/furniture.py`, `tests/housing-smoke/rares.py`, `unit/rares.test.ts`, `server/rares-campaign.test.ts` |  |
| F9 | Hired vendors in your house | — | Online · verified | Code: `server/src/world/vendors.ts`, `src/vendors-ui.js`<br>Tests: `unit/vendors.test.ts`, `server/vendors.test.ts`, `unit/journeys-house-vendor.test.ts` | Online only. The wiki wrongly calls it coming soon. |
| F10 | Dye tubs and writable books | Playable | Online · verified | Code: `src/dyebooks.js`<br>Tests: `unit/dye-books.test.ts` |  |
| F11 | Gold sinks and economy simulation | — | Online · verified | Code: `tools/economy/`, `tests/server/economy/sim.ts`<br>Tests: `unit/economy-sim.test.ts`, `unit/ledger.test.ts` | A tool, not a player feature. Recurring sinks are kept at 25 to 40 per cent of new gold. |

### Platform and operations

| ID | Feature | Offline | Online | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| G1 | Offline play in the browser and on phones, saved in the browser; old saves keep loading | Playable | — | Code: `src/game.js`<br>Tests: `tests/persist.test.js`, `tests/perf/phone.py`, `tests/controls-smoke/` | Offline saves are never authoritative online. |
| G2 | Controller support and a Handheld interface size | In testing | — | Code: `src/gamepad.js`<br>Tests: `tests/gamepad-smoke/` | Passes its smoke test; not yet tried on real Steam Deck hardware. Window controls (PR #531) are open. |
| G3 | Server-authoritative multiplayer: movement, combat, inventory and saves on the server | — | Online · verified | Code: `server/src/realtime/gateway.ts`, `shared/protocol.js`<br>Tests: `server/realtime.test.ts`, `server/net-order.test.ts`, `tests/e2e/online_flow.py`, `tests/e2e/network_flow.py`, `server/conservation.test.ts` | Server tests pass in CI. The open beta runs it (see G4). |
| G4 | A public online realm players can join | — | Coming soon | Code: `docs/server/LAUNCH.md` | Open beta since 2026-12-24 at test.anniabreen.com (16+, 200 places, 50 online at once, characters wiped before launch; players keep their names and get a beta cape and a title, `docs/server/BETA_KEEPSAKE.md`). The full launch is still to come. |
| G5 | Backups, restore drill, runbooks, health and metrics | — | Online · verified | Code: `server/src/ops/backup.ts`, `server/src/metrics.ts`<br>Tests: `unit/backup.test.ts`, `unit/metrics.test.ts` |  |
| G6 | Load and long-run checks (bot crowds, 4-hour soak) | — | Online · verified | Code: `tests/server/load/bots.ts`, `tests/server/load/soak.ts`<br>Tests: `unit/tick-budget.test.ts`, `server/admission.test.ts` | Results are in the QA reports on the issue tracker; the register does not repeat numbers. |
| G7 | Keeps, towers and castles; player settlements | Coming soon | Coming soon | Code: `shared/housing.js` | Plans exist with later: true in shared/housing.js and are refused; settlements are design-only. |
| G9 | Keyboard shortcuts for windows and spells, with user bindings | Playable | — | Code: `src/keys.js`<br>Tests: `tests/keys-smoke/` | Computers only; phones use touch controls. |
| G8 | Game Master tools | Playable | Online · verified | Code: `src/gm.js`, `server/src/gm/`<br>Tests: `tests/gm-smoke/`, `server/gm.test.ts`, `unit/gm-roles.test.ts` | Internal. Never described publicly. |

## Statements elsewhere that disagree with `main`

These are the places a writer might copy from. Do not copy from them; the cited rows win.

| Where | What it says | What `main` shows | Rows |
| --- | --- | --- | --- |
| Wiki "Coming soon" page (`tools/wiki/build_wiki.js`) | Player houses (online and single-player), furniture, rares, rune libraries and hired vendors are listed as coming soon | all in `main`, with tests | F7, F8, F9 |
| Wiki "Getting started" page | "The banner war (coming soon, online only)" and "Coming soon: side traps" | the banner war and its side traps are in `main` (v0.266, v0.267) | D6, D7 |
| Wiki "Anniabreen" page | "Paying the town crier: coming soon, online" | in `main` (v0.297 train) | F6 |
| Wiki "Getting started" page and the coming-soon list | "Play Online is an alpha test lobby ... the world itself is not shared yet" and "Real multiplayer: today the world is not shared" | the server runs the shared world with its own tests; what is missing is a hosted public realm | G3, G4 |
| Wiki coming-soon list | Single-key window shortcuts, longer precasting, weapon rework, Bestiary 2.0 and new layered armour listed as coming soon | precasting hold, 49 weapons and procs, layered armour, key shortcuts and the Bestiary 2.0 creatures are in `main`; they are not coming soon | C3, C4, C7, E14, G9 |
| `docs/server/HOUSING.md` | "Not built here: offline houses (#460)" | offline houses exist (`src/housing-offline.js`, `tests/housing-smoke/offline.py`) | F7 |
| `docs/design/VENDORS.md` "Offline" | vendors are online only because houses are online only | vendors are still online only, but offline houses now exist; the reason is out of date, the status is not | F9 |
| `docs/server/MP_CAPABILITY_MATRIX.md` | A table at v0.154: dungeons, guards, law, housing, vendors "OFFLINE_ONLY" or missing | written at v0.154; most rows have since changed. Do not use for public claims | all |

## Planned and not in `main`

Nothing in this list may be advertised as playable.

| Item | State | Evidence |
| --- | --- | --- |
| Public online realm | owner's decision, no host bought | `docs/server/LAUNCH.md` |
| Disguise kits | open pull request #535 | PR #535 |
| Weapon Balance v2 | open pull request #528 | PR #528 |
| Keeps, towers, castles | plans exist and are refused (`later: true`) | `shared/housing.js` |
| Player settlements | design only | `docs/design/SANDBOX_AUDIT_2.md` |
| Thieves' guild | decided against; stealing from players is open to everyone | `docs/STANDING_DECISIONS.md` |
| A real-hardware Steam Deck check | owner to test | row G2 |
| Pilgrim pathfinding round fences | open pull request #534 | PR #534 |
| Formal gardens in Abeerdoom | open pull request #532 | PR #532 |

## Run for this register


- `npm run test:unit` on `main` `449b2c3` (v0.309), Node with `tsx`: **1,063 tests, 1,063 passed, 0 failed, 0 skipped** (about 98 seconds).
- Everything else cited was not re-run here (see "How this register was checked").


## Keeping it true

- Whoever changes a feature's status updates its row in the same PR, and the "Checked against" line at the top.
- A new player-facing feature gets a row before any website or wiki page describes it.
- Website QA (S7-1) compares every public claim with these rows.

