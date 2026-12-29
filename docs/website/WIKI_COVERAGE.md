# Wiki coverage report

Every row of [FEATURE_STATUS.md](FEATURE_STATUS.md) must have an entry in the player wiki (website task S5-3). This report is
generated: `node tools/wiki/build_wiki.js _site/wiki && node tools/wiki/coverage.js _site/wiki --write`. The mapping is
`tools/wiki/coverage.json` (row, wiki page, a phrase that must appear on it). `tests/check-site.py` fails when a row has no
entry, when a named phrase is missing from its page, or when an internal wiki link or anchor is broken.

**72 rows, 69 covered by a wiki page, 3 deliberately not public.** 24 wiki pages, 935 internal links checked.

| Row | Feature | Wiki page | Phrase found |
| --- | --- | --- | --- |
| A1 | Character creation (stats, skills, look, a kit chosen from a list) | `getting-started.html` | yes |
| A2 | Abeerdoom: royal capital, start of every new character, King Lord Scottish | `world.html` | yes |
| A3 | Starter lessons and tutorial quests in Abeerdoom (skill teaching, about 40 short quests) | `getting-started.html` | yes |
| A4 | Greenhand protection: first 5 hours of play (green name, creatures hold back, no PvP, belongings kept) | `combat.html` | yes |
| A5 | Greenhand guides, help menu and player reports | `combat.html` | yes |
| A6 | Starter grounds: only starter-fair creatures within 230 m of Abeerdoom's gates | `getting-started.html` | yes |
| A7 | Accounts: email sign-up, confirmation, sign-in, reset | `faq.html` | yes |
| A8 | Quests beyond the lessons: first errands and the stolen letter, "Where next?", town work, a story for each dungeon, the Winter Ledger | `quests.html` | yes |
| B1 | Classless skill system: 49 skills, 700-point cap, gain by use, stats rise by use | `skills.html` | yes |
| B2 | NPC trainers: the player chooses the lesson, price shown first, cap 33.0 | `getting-started.html` | yes |
| B3 | Mining, lumberjacking, fishing: nodes, tool wear, ore gated by skill, deeper veins better | `gathering.html` | yes |
| B4 | Crafting and smelting: blacksmithing, carpentry, tailoring, bowcraft, alchemy, cooking, tinkering, cartography and inscription, quality and maker's mark | `crafting.html` | yes |
| B5 | Repairs: crafting keepers mend kit for gold (a gold sink) | `world.html` | yes |
| B6 | Taming and pets: follow, stay, attack, feeding, loyalty, veterinary, control slots, bonded pets that come back | `taming.html` | yes |
| B7 | Bard skills: Musicianship, Peacemaking, Enticement, Provocation, Discordance | `skills.html` | yes |
| B8 | Hiding, Stealth, Snooping, Stealing, Lockpicking, Detecting Hidden, Remove Trap, Tracking | `skills.html` | yes |
| B9 | Lore skills, Begging, Meditation | `skills.html` | yes |
| C1 | War mode: peace is the default and is never saved; attacks only from the combat stance | `controls.html` | yes |
| C2 | Melee and archery: reach, line of sight, swing timer, arrows spent, armour regions | `combat.html` | yes |
| C3 | 49 weapons, each with one automatic effect; no pressed abilities | `weapons.html` | yes |
| C4 | Armour and equipment: paperdoll, layered armour families, wear and breakage | `armor.html` | yes |
| C5 | Healing: bandages, potions, food, venom and cures | `combat.html` | yes |
| C6 | Spellbook of 64 spells in eight circles, reagents, scrolls, mana | `magery.html` | yes |
| C7 | Precasting: a prepared spell is held for about 30 seconds and is not cancelled by a weapon swing | `magery.html` | yes |
| C8 | Mana spells, Paralyzing Bind, control rules, Resisting Spells and crowd control | `magery.html` | yes |
| C9 | Death: ghost, corpse with your gear, resurrection by healers, shrine return | `combat.html` | yes |
| D1 | Notoriety: blue innocents, grey criminals, red murderers; murder counts that decay with play time | `law.html` | yes |
| D2 | Town guards fight criminals and murderers inside their town | `law.html` | yes |
| D3 | Full loot: a dead character's gear can be taken; taking from a fresh innocent body is a crime | `law.html` | yes |
| D4 | PvP with weapons, arrows, spells and pets | `law.html` | yes |
| D5 | Leaving the world: a logged-out character lingers 5 minutes unless safely in an inn or at its own camp | `law.html` | yes |
| D6 | Banner War: the Crown's Oath and the Scarlet Pact, banner stones, town standards, ranks, war marks, commanders | `factions.html` | yes |
| D7 | Banner War side traps | `factions.html` | yes |
| D8 | Guilds and guild wars | `factions.html` | yes |
| D9 | Parties with a loot switch (old-school parties, no party chat) | `factions.html` | yes |
| D10 | Bounties on red murderers, player contracts with escrow | `law.html` | yes |
| D11 | Disguise kits for everyone | `getting-started.html` | yes |
| E1 | Anniabreen: the realm's towns, roads and wilds | `world.html` | yes |
| E2 | Six dungeons: Sunken Bell, Liar's Keep, Hollowdeep, Gilt Maw, Sorrowstone, Wyrmhold; each deeper level harder, a boss at the bottom, mining veins | `world.html` | yes |
| E3 | Reduced gore option (heads become effigies, blood becomes dark water) | `faq.html` | yes |
| E4 | Living world: townsfolk daily routines, adventurers, camps, patrols, ambushes, expeditions, the travelling merchant | `world.html` | yes |
| E5 | Road life: pilgrims, pedlars, lost travellers, ambushes, travelling bards, town criers | `world.html` | yes |
| E6 | Weather, day and night, deep-sea waters | `world.html` | yes |
| E7 | Hearthwake winter event: snow, decorations, three quests, a keepsake | `world.html` | yes |
| E8 | Boats, ferries, packet boat and public moongates | `world.html` | yes |
| E9 | Player ships: buy, sail, board, hold, sink after nine unused days | `world.html` | yes |
| E10 | Riding horses, stables and pack animals | `taming.html` | yes |
| E11 | Treasure maps and digging; rune tomes, Recall, Gate and Mark | `magery.html` | yes |
| E12 | Notice boards and escort jobs | `getting-started.html` | yes |
| E14 | Bestiary 2.0: the larger creature set and its catalogue | `bestiary.html` | yes |
| E13 | Two-storey buildings in towns | `world.html` | yes |
| E15 | Warbands: a raider band musters, marches on a town and shares its hoard | `world.html` | yes |
| F1 | Shops with a living market: stock, prices that move, shop purses, restock | `economy.html` | yes |
| F2 | Bank: deposit, withdraw part of a stack, bank notes, rune tomes | `economy.html` | yes |
| F3 | Secure player-to-player trade, including pets and house deeds | `economy.html` | yes |
| F4 | Town price gaps: regional trade of goods | `economy.html` | yes |
| F5 | Work orders from crafters' hours | `economy.html` | yes |
| F6 | Town crier adverts paid at the bank | `economy.html` | yes |
| F7 | Player housing: deeds, placement, keys, friends, storage, upkeep, public houses, rune libraries, transfer | `housing.html` | yes |
| F8 | Furniture, home crafting stations and rares | `housing.html` | yes |
| F9 | Hired vendors in your house | `housing.html` | yes |
| F10 | Dye tubs and writable books | `dyes-books.html` | yes |
| F11 | Gold sinks and economy simulation | `economy.html` | yes |
| G1 | Offline play in the browser and on phones, saved in the browser; old saves keep loading | `faq.html` | yes |
| G2 | Controller support and a Handheld interface size | `controls.html` | yes |
| G3 | Server-authoritative multiplayer: movement, combat, inventory and saves on the server | `faq.html` | yes |
| G4 | A public online realm players can join | `coming-soon.html` | yes |
| G5 | Backups, restore drill, runbooks, health and metrics | not public | Operations: not a player feature |
| G6 | Load and long-run checks (bot crowds, 4-hour soak) | not public | Operations: not a player feature |
| G7 | Keeps, towers and castles; player settlements | `coming-soon.html` | yes |
| G9 | Keyboard shortcuts for windows and spells, with user bindings | `faq.html` | yes |
| G8 | Game Master tools | not public | Game Master tools are never described publicly |

Rows marked "not public" are operations or staff tools that the owner's rules keep out of public copy.
The wiki is regenerated from the game's own tables, so its numbers cannot drift; prose pages live in
`site/content/wiki/*.md` and the older ones in `tools/wiki/build_wiki.js`.
