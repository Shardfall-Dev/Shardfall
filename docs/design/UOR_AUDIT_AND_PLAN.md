# Shardfall vs the Renaissance era: audit and plan of what to add

Asked by the owner on 2026-12-11 ("do audit compare with uor and make plan what to add"). Baseline: `main` v0.242
(`f87ece0`), with PRs #367, #368 and #369 open. This is a plan, not a decision: nothing here is built yet, and every
stage below still needs its own thread and PR in the usual way.

**Rules this plan keeps.** Keep the UO spirit, never UO's names, art or places: everything proposed below gets a
Shardfall name (the names here are working names the owner can change). Shardfall's deliberate differences stay:
V1.1 war-mode weapons with one automatic proc and no pressed abilities, the carved-wood UI, overhead chat only,
one world map (Anniabreen) with full loot, old-school law and Greenhand protection.

## 1. What "the Renaissance era" means here

The Renaissance expansion shipped on 4 May 2000; the next expansion (Third Dawn, with its new land) came in March
2001. "The era" in this plan is that window, the publishes just before it that it built on, and nothing later.

What the era added or settled (sources at the end):

| Feature | When | Short description |
| --- | --- | --- |
| Two mirrored worlds | May 2000 | One copy of the world with free PvP, one with no non-consensual PvP |
| Skill locks and stat locks | May 2000 | Up / hold / down on every skill and every stat |
| Party system | client March 2000, live with the expansion | Group chat, shared loot rights, party-only messages, see members' health |
| Guided new-player start | May 2000 | A tutorial into a safe new-player town with volunteer companions |
| Two-handed weapon special moves | May 2000 | 20 % chance per blow, PvP only |
| Bank checks | March 2000 | Gold turned into checks of 5,000 to 1,000,000 for trading |
| House placement preview and survey tool | January 2000 | Place a deed house with a preview; decay rules for house contents |
| Pack animals carry 1,600 stones | January 2000 | Pack horses and pack llamas as walking storage |
| Guild war menu, guild stone decay, auto-accept recruits | February 2000 | Guild declarations of war, guild type change timers |
| Pets and houses sold through the trade window | February 2000 | A temporary deed in the secure trade window |
| Deep-sea fishing: sea serpents, treasure maps and SOS bottles | March 2000 | Fishing from a boat surfaces serpents and messages in bottles |
| Seasonal weather, dark nights, coloured light | client March 2000 | Rain and snow, darker nights |
| Escort quests (one at a time, cooldown) | January 2000 | Walk an NPC to a town for gold |
| Factions | Publish 8, 5 Dec 2000 | Four warring factions on the PvP world: strongholds, ranks, kill points, silver, town sigils, town offices, faction gear, war horses, traps |
| Stable capacity from taming skills | 5 Dec 2000 | Pets stabled by Taming, Veterinary and Animal Lore |

**Not in the era** (came in late 2001 or later), listed so nobody builds them by mistake as "Renaissance": bulk
order deeds (Publish 14, Nov 2001), the universal crafting menu and context menus as a system (same publish),
champion spawns and power scrolls, item insurance, pet bonding, rare woods and item properties of the later
combat system. Some of these are still good ideas; section 5 lists them as optional later work.

## 2. Audit, area by area

Status words: **Yes** built and tested; **Part** some of it; **No** absent. "Offline" is the single-player build
(`src/`), "online" is the server (`server/`, see `docs/server/MP_CAPABILITY_MATRIX.md` and `MP_BACKLOG.md`).

### 2.1 Character and skills

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| 49 classic skills, 700 cap, 100 per skill, 225 stats | Yes | Yes (stored) | `docs/skills/STATUS.md` |
| Skill locks (up/hold/down) | Yes | Yes | the Lower setting pays for gains at the cap |
| Stat locks | Yes | Yes | `P.statLocks`, `SF.STATS.newLocks` |
| Every skill usable | Yes, all 49 live | Part | online gaps: **Tracking**, **lockboxes/keys**, begging from shopkeepers; Camping online |
| NPC trainers | Yes (cap 33.0, chosen lesson) | Yes | owner rule 2026-12-03 |
| Guided start, safe new-player help | Yes: Abeerdoom tutorials, starter grounds | Yes: tutorial quests online | Greenhand replaces the era's safe world for 5 h |
| Volunteer companions | No (single player) | **Yes (vNEXT, UOR-9c)** | Greenhand guides appointed by GMs: [GUIDES.md](../server/GUIDES.md) |
| Discordance (bard) | No | No | added after the era's start; listed as optional |

### 2.2 Combat and magic

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Swing timers, Tactics/Anatomy, parry, armour regions | Yes | Yes | |
| Two-handed special moves (PvP only) | Different on purpose | Different on purpose | V1.1: one automatic proc per weapon; keep |
| 64 spells, 8 circles, 8 reagents, scrolls, Inscription | Yes | Yes (MP-05-06/06b) | precast hold 30 s kept |
| Recall, Mark, Gate | Yes | Yes | |
| Rune book (many marked runes in one book) | **No** | **No** | small gap, big quality-of-life win |
| Magic weapons and armour (ruin…vanquishing, accuracy, defense…invulnerability) | Yes | Part (rare drops online) | |
| Durability and silver/slayer weapons | Yes (vNEXT, UOR-7a) | Yes | our own names (sturdy … everlasting, silvered and five other slayers) |
| Charged wands, magic jewellery and clothing (night sight, invisibility, teleport, strength…) | Yes (vNEXT, UOR-7b/7c) | Yes | jewellery art still waits on the owner's PC |
| Resurrection as a ghost only, healer NPCs, shrines | Yes | Yes | |

### 2.3 Crafting, resources, items

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Mining, smelting, nine metals (iron…valorite) | Yes | Yes | dungeon ore by depth |
| Lumber, fishing, cooking, alchemy, tailoring, tinkering, carpentry, bowcraft | Yes | Yes | |
| Exceptional quality, maker's mark, repairs | Yes | Yes | |
| Coloured-metal armour bonuses | Part (verify per metal) | Part | check the era's AR bonus per metal against `SF` data |
| Dye tubs, cloth dyeing | **No** (recolour masks exist in the renderer) | **No** | small: a dye tub item and a colour list |
| Writable books, bulletin boards | **No** (notice boards are scenery) | **No** | small/medium |
| Lockboxes and keys, locked doors | Yes | **No** (keys and locks offline only) | online part of housing |
| Bank, bank box capacity | Yes | Yes | |
| Bank checks | **No** | **No** | small; needed before large trades and vendors |
| Secure trade | Yes | Yes (MP-06-02) | |
| Selling pets or houses through trade (temporary deed) | No (single player) | **Pets: Yes (vNEXT)**; houses no | pets: `docs/server/TRADE.md` "Pets"; houses: MP-08h-06 |

### 2.4 Creatures, taming, pets

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Large bestiary, colour variants, bosses | Yes (Bestiary 2.0) | Yes | |
| Taming, Lore, Veterinary, Herding, loyalty, feeding | Yes | Yes | |
| Follower limit | 5 pets (Shardfall choice) | same | era used control slots; consider later |
| Stables (store pets in town, capacity from skills) | Yes (vNEXT, UOR-5a) | Yes (vNEXT) | `docs/design/STABLES.md` |
| Pack animals (pack horse, pack mule) | Yes (vNEXT, UOR-5b) | Yes (vNEXT) | `docs/design/STABLES.md` |
| Mounts (horse, desert/forest riding birds…) | Yes (vNEXT, UOR-5c; stand-in art) | Yes (vNEXT) | `docs/design/MOUNTS.md`; riding renders (UOR-5d) wait on the owner's PC |
| Escort quests | Part (adventurers and merchant escorts are NPC-only) | No | player escorts are a small quest add |

### 2.5 World, travel, sea

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Towns with banks, healers, shops | Yes, six towns | Yes | |
| Public moongates between towns | Yes (three) | Part (verify) | |
| Dungeons with depth difficulty and bosses | Yes, six | Yes | |
| Ferries and packet boats | Yes (fixed routes) | **No** | travel edges are offline only |
| Player ships (deed, helmsman orders, hold, key) | **No** | **No** | large; opens the sea |
| Deep-sea fishing: serpents, sea treasure, SOS bottles | **No** (treasure maps by land only) | **No** | medium after ships |
| Weather and seasons | **No** (day/night only) | **No** | small to medium, visual plus a few rules |
| Two worlds (free PvP / no PvP) | Different on purpose | Different on purpose | owner: one world, full loot, Greenhand, guarded towns |

### 2.6 Housing and vendors

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Deed houses (small to castle), placement preview, survey tool | **No** | **No** | the biggest gap in the sandbox |
| Owner, co-owners, friends, ban, lock down, secure containers | No (houses are online only until MP-08h-08) | **Yes (vNEXT, MP-08h-03 and -04)** | `docs/server/HOUSING.md` |
| House decay (refresh by visiting) | No (houses are online only until MP-08h-08) | **Yes (vNEXT, MP-08h-05)**: weekly upkeep, 4 unpaid weeks or 90 days unvisited and it falls into ruins | `docs/server/HOUSING.md` |
| Player vendors (hired NPC in your house, sells your goods) | **No** | **No** | after housing and bank checks |
| House sign, rune libraries, player towns | **No** | **No** | emerges once houses exist |

### 2.7 Social, guilds, PvP

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Overhead speech | Yes | Yes | no chat window (owner rule) |
| Parties | **No** | **No** | MP-08 row; needs a party message without a chat window |
| Guilds: stone, ranks, titles, abbreviations over the name | **No** | **Yes (vNEXT, MP-08c)** | `docs/server/GUILDS.md` |
| Guild wars (enemies may fight without a crime) | **No** | **Yes (vNEXT, MP-08c)** | `shared/law.js` `atWar` |
| Notoriety blue/grey/red, murder counts, reports, guards | Yes | Yes (PvP law) | |
| Factions (four sides, town capture) | **No** | **No** | large; after guilds |
| Ignore | Yes | Yes (MP-08a) | |
| Help page to a GM, report a player | Part (GM tools) | Part (ignore only) | |

### 2.8 Interface and quality of life

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| Paperdoll, backpack, skills window, journal, hotbar | Yes | Yes | carved-wood style |
| Context actions on people and creatures | Part (one equip path, interact) | Part | era context menus came a year later; a long-press/right-click menu fits phones |
| Macros | Hotbar only | Hotbar saved online | era macro system: not wanted for phones; keep hotbar |
| Party/guild member health bars | **No** | **No** | with parties |

### 2.9 GM and operations

| Era feature | Offline | Online | Notes |
| --- | --- | --- | --- |
| GM log-in, roles, audited compensations | Yes | Yes (MP-09-02) | |
| In-world GM powers (go to, summon, spawn, hide) online | Offline only | **No** | |
| Player help queue (page a GM) | **No** | **No** | small/medium |
| Staging host, backups | — | **No** (owner decision, D-01) | blocks internal test MP-11-01 |

## 3. Ranked gap list

Ranked by what the era's players felt most (the sandbox loop of owning, trading and grouping), then by what it
unlocks, then by cost. Size: **S** one PR, about a day; **M** two or three PRs; **L** a programme of several stages.
"Art" marks work that needs renders on the owner's PC (Blender) or a priced Ludo batch the owner approves.

| # | Gap | Size | Why this rank | Depends on |
| --- | --- | --- | --- | --- |
| 1 | **Housing**: deeds, placement in the open land, owner/co-owner/friend lists, lock down, secure chests, decay | L (art: house kit) | The heart of the era's sandbox; gives gold a sink and players a reason to stay | online first; the building kit (`kitBuilding`) |
| 2 | **Bank checks** | S | Big trades and vendors need them; tiny change | — |
| 3 | **Rune book** | S | Every recall user wanted one; few rules | travel spells (done) |
| 4 | **Parties** | M | First social tool; loot rights and shared kills | MP-08 |
| 5 | **Guilds** with wars | M | Titles, wars as legal PvP; the base for factions | parties; `shared/law.js` |
| 6 | **Player vendors** | M | Player economy without the owner online | housing, bank checks |
| 7 | **Stables and pack animals** | M | Pet storage; walking storage; prepares mounts | pets (done) |
| 8 | **Mounts** | L (art) | Speed, the lance bonus, war horses for factions | stables; human riding poses ×8 |
| 9 | **Player ships** | L (art) | Opens the sea, island houses, sea treasure | world collision on water |
| 10 | **Deep-sea fishing** (serpents, sunken loot, bottled letters) | M | The era's fishing loop | ships |
| 11 | **Magic item breadth**: durability, silver vs undead, charged wands, jewellery and clothing with spell charges | M (jewellery art) | Loot variety without later-era property soup | jewellery render |
| 12 | **Factions** (two original sides, one red; town capture) | L | The era's end-game PvP | guilds, mounts optional |
| 13 | **Weather and seasons** | S–M | Atmosphere; snow in the north | — |
| 14 | **Dye tubs** | S | Player colour without new art (recolour masks) | — |
| 15 | **Books and notice boards players write** | S–M | Player stories, guild notices; no chat window needed | online text moderation |
| 16 | **Player escort quests** | S | Easy money for new players; uses existing NPC walking | — |
| 17 | **Online parity left**: ferries/boats online, locks and keys online, Tracking online | M | Online must match offline before alpha | — |
| 18 | **GM help queue and player report** | S–M | Needed before strangers play together | MP-08 |

## 4. Plan in stages (backlog style)

Rows use the backlog's form. Ids are new (`UOR-`), so they do not clash with `MP-` rows. Each row is one PR unless
it says otherwise. Model per `docs/AI_TEAM_ROUTING.md`. Online and offline come in the same PR where the system is
new (the server is the authority; offline follows the same shared rules file, as `shared/law.js` does).

### Stage UOR-1: quick wins (parallel, S each)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-1a | **Bank notes** (bank checks; built, vNEXT, [BANK_NOTES_AND_RUNE_TOMES.md](BANK_NOTES_AND_RUNE_TOMES.md)): write a note for 1,000–1,000,000 gold at a banker, cash it at any banker; tradeable; journal rows (no gold created) | Opus medium | `shared/` rule, offline and online; conservation test |
| UOR-1b | **Rune tome** (rune book; built, vNEXT, [BANK_NOTES_AND_RUNE_TOMES.md](BANK_NOTES_AND_RUNE_TOMES.md)): holds up to 16 marked runes, recall/gate from the tome, charges from recall scrolls; Inscription recipe | Opus medium | online through the travel spells' code |
| UOR-1c | **Dye tubs** (built, vNEXT, [DYE_TUBS_AND_BOOKS.md](DYE_TUBS_AND_BOOKS.md)): a dye tub and dyes from the tailor; dye cloth items with the recolour masks | Sonnet medium | colours from the wardrobe data |
| UOR-1d | **Escort a traveller** (built, vNEXT, [BOARDS_AND_ESCORTS.md](BOARDS_AND_ESCORTS.md)): townsfolk asking to be walked to another town; one at a time, cooldown, pay on arrival | Sonnet medium | NPC walking from townlife |
| UOR-1e | **Online parity**: Tracking online; ferries and packet boats online; lockboxes and keys online | Opus medium | three small PRs; **boats, ferries and the public moongates DONE (vNEXT)**: `docs/server/VOYAGES.md`; Tracking + lockboxes/keys in one PR (`docs/server/TRACKING.md`, `docs/server/LOCKS.md`) |

### Stage UOR-2: grouping (M)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-2a | **Parties** (MP-08b): invite, accept, leave, up to 10; party speech shown overhead only to members (a party colour, no chat window); members' health bars; party loot rights on kills | Opus medium | owner rule: no chat window; design note first |
| UOR-2b | **Guilds** (MP-08c): a guild charter stone placed in a house or a guild hall, ranks, a three- or four-letter tag over the name, guild titles | Opus medium | before housing: charter stones in rentable guild halls in towns |
| UOR-2c | **Guild wars**: declare, accept, end; members of warring guilds fight without crime (orange to each other) | Opus medium + security review | contract change to `shared/law.js`: needs the owner's yes |
| UOR-2d | **Report and help queue** (MP-08d): report a player, page a GM, GM queue | Sonnet medium | **Done (vNEXT)**: [HELP.md](../server/HELP.md) |

### Stage UOR-3: housing (L, the main programme)

Design first (architect, Opus high on the open question of where houses may stand and how they decay), then:

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-3a | **Housing contract**: plots on open land (rules for distance from towns, roads, dungeons, `STOREY_SEA`), house sizes, prices, per-account limit (era: one), decay timer, what happens to contents | architect | owner decisions listed in section 6 |
| UOR-3b | **Deeds and placement**: buy a deed from an architect NPC, preview and place, the survey tool; the house is a building from the town kit (`kitBuilding`, both orientations, two storeys later) | Opus medium | online first, world rows per realm; **offline built (vNEXT, MP-08h-08)**: `src/housing-offline.js` |
| UOR-3c | **Ownership**: owner, co-owners, friends, ban list; doors lock to the list; house sign | Opus medium + security review | |
| UOR-3d | **Lock down and secure containers**; items in a house survive restarts and decay with the house | Opus medium | persistence, conservation harness · **Built (vNEXT, MP-08h-04)**: [HOUSING.md](../server/HOUSING.md) "Contents" |
| UOR-3e | **Decay and refresh**; a fallen house drops its contents for anyone (full-loot spirit) | Opus medium | **Built (vNEXT, MP-08h-05)**: [HOUSING.md](../server/HOUSING.md) "Upkeep and the fall" |
| UOR-3f | **House art kit**: small stone/plaster/wood houses, tower, keep, castle | art engineer (Blender on the owner's PC) | no Ludo without the owner's yes |
| UOR-3g | **Selling a house through trade** (temporary deed in the trade window) | Opus medium | after MP-06-02; **pets through the trade window DONE (vNEXT)**: [TRADE.md](../server/TRADE.md) "Pets"; houses: demolish to a deed, giving a house away, the architect's 70 % buy-back and the **title deed in the trade window built (vNEXT, MP-08h-06)** |

### Stage UOR-4: player economy (M)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-4a | **Hired vendors** in a house: priced goods, wages from sales or bank, the owner collects gold; buying from a vendor is an atomic trade | Opus medium + security review | built online (docs/design/VENDORS.md); wages come from the vendor's own gold only |
| UOR-4b | **Economy sim update**: vendors, house prices and decay as sinks in `npm run test:economy` | Opus medium | answers the open "sinks ~4 %" question |

### Stage UOR-5: animals (M then L)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-5a | **Stable master**: stable and claim pets for a fee; capacity from Taming + Lore + Veterinary | Opus medium | Built (vNEXT, `docs/design/STABLES.md`): a stablemaster in every town, offline and online |
| UOR-5b | **Pack animals**: pack horse and pack llama-like beast (original name) with a pack container; they die and drop it (full loot) | Opus medium | |
| UOR-5c | **Mounts (rules)**: mount and dismount, faster walk and run through `SF.MOVE_SCALE`, no casting penalties beyond the era's, dismount on heavy hits, the lance's mounted bonus | Opus medium | **Built (vNEXT)**, offline and online, stand-in art: [MOUNTS.md](MOUNTS.md) |
| UOR-5d | **Mounts (art)**: riding poses for HERO3D sheets and NPCs, the horse and one riding beast, 8 directions | art engineer on the owner's PC | large render batch |

### Stage UOR-6: the sea (L)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-6a | **Ship contract**: ship deeds from a shipwright, placement on water, helmsman commands said aloud (forward, left, stop, anchor) as overhead speech, hold, key, decay; boarding, PvP at sea | architect | movement of a group on a moving platform online |
| UOR-6b | **Ships online and offline** (small and medium ship first). Step 1 offline built (`docs/design/SHIPS.md`, which is also the UOR-6a contract); **step 2 online built (vNEXT)**: `docs/server/SHIPS.md` | Opus medium | |
| UOR-6c | **Ship art** | art engineer | |
| UOR-6d | **Deep-sea fishing**: sea serpents, sunken chests, "bottled letters" that point to a wreck at sea | Opus medium | Done (vNEXT, [WEATHER_AND_DEEP_SEA.md](WEATHER_AND_DEEP_SEA.md)): uses the treasure map system |
| UOR-6e | Later: the pirate haven on the old starter island (owner's future note) | — | not now |

### Stage UOR-7: loot breadth (M)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-7a | **Durability levels and silver weapons** (bonus vs undead) on magic loot | Opus medium | Done (vNEXT, `docs/design/MAGIC_LOOT.md`): durability, six slayer families, tier drop table |
| UOR-7b | **Charged wands** (era spells in a wand, charges) | Opus medium | Done (vNEXT) |
| UOR-7c | **Magic jewellery and clothing** with spell charges (night sight, protection, invisibility, teleport, strength, agility, cunning) | Opus medium + art | Rules done (vNEXT); jewellery render still waits on the owner's PC |

### Stage UOR-8: banner war (factions) (L, after UOR-2)

**Two sides** (owner, 2026-12-11: "factions we do two like used to minax red etc"), in the spirit of the old
faction war with a red, dark side, under our own names. Working names: the **Crown's Oath** (Lord Scottish; blue
and gold) and the **Scarlet Pact** (a dark sorceress's red banner). Never the old faction names or lords.
Strongholds, ten ranks, kill points, a faction currency, town standards to capture (a standard per town instead of
sigils), faction gear and war mounts. A Greenhand cannot join until they renounce Greenhand.
Design and build rows BW-01..BW-10: `docs/design/BANNER_WAR.md`.

### Stage UOR-9: atmosphere (S–M, any time)

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| UOR-9a | **Weather**: rain, snow in the north, storms at sea; dark nights option | Sonnet medium | Done (vNEXT, [WEATHER_AND_DEEP_SEA.md](WEATHER_AND_DEEP_SEA.md)): visual and sound, seeded per region; rain-on-campfires and dark-nights option still open |
| UOR-9b | **Books players write** (built, vNEXT, [DYE_TUBS_AND_BOOKS.md](DYE_TUBS_AND_BOOKS.md); notice boards built vNEXT, [BOARDS_AND_ESCORTS.md](BOARDS_AND_ESCORTS.md)) **and notice boards** | Sonnet medium | online text goes through the chat clean filter |
| UOR-9c | **Greenhand guides**: trusted players flagged as guides who can see Greenhands' help requests | Sonnet medium | the era's companion programme · **Built (vNEXT, online)**: [GUIDES.md](../server/GUIDES.md) |

### Suggested order

Thread limits stay (4 work threads, one merge thread). After the open MP rows (#367–#369) land:

1. UOR-1a bank notes ∥ UOR-1b rune tome ∥ UOR-1e online parity ∥ UOR-3a housing contract (design only).
2. UOR-2a parties ∥ UOR-1c dye tubs ∥ UOR-1d escorts ∥ UOR-5a stables.
3. UOR-3b–3e housing (one thread at a time; it is one system) ∥ UOR-2b guilds ∥ UOR-7a/7b loot.
4. UOR-4 vendors ∥ UOR-2c guild wars (after the owner's yes) ∥ UOR-5b pack animals ∥ UOR-9a weather.
5. UOR-5c/5d mounts, UOR-6 ships, UOR-6d deep-sea fishing, UOR-7c jewellery (art on the owner's PC).
6. UOR-8 banner war.

## 5. Optional, from after the era

Good ideas that came later; do them only if the owner wants them, and only under Shardfall's own names:
bulk orders from smiths and tailors (a crafting loop with rewards), a champion-style escalating spawn at a ruined
altar, Discordance for bards, pet bonding (a pet comes back as a ghost), control slots instead of a flat five.
Not recommended: item insurance (works against full loot), later-era item property soup (works against V1.1).

## 6. Decisions (taken 2026-12-11, the recommended options)

Taken under the owner's standing rule for this project (take the recommended option and keep going); the owner may
still change any of them.

1. **Housing land and upkeep**: houses stand on open land outside town guard zones, at least a set distance from
   roads, shrines, camps and dungeon mouths, never in `STOREY_SEA` or a dungeon pocket's sea; **one house per
   account** (as in the era). Upkeep is the owner's own decision (2026-12-11): "7 days is not good. Need
   maitenance fee and longer time like to collapse". So a house costs a **maintenance fee**, and an unpaid house
   takes **much longer than 7 days** to collapse. The fee and the countdown are designed in
   `docs/design/HOUSING.md` (the housing design thread), not here.
2. **Guild wars**: members of two guilds at war may fight each other **inside guarded towns without the guards
   stepping in** (as in the era); anyone else they hurt is still a crime as usual.
3. **Banner war**: **wanted, later** (UOR-8, after guilds), **two sides, one of them red** (owner, 2026-12-11);
   joining is a choice, and a **Greenhand cannot join** until they renounce Greenhand.
4. **Mounts**: **yes** to the riding render batch on the owner's PC (no Ludo); the horse first, one riding beast
   with an original name after.
5. **Ships**: **small and medium first**; anyone may board, only the key holder may steer; the key is an item
   and can be looted or stolen (full loot), so a ship can be taken by force.

## Sources

- uoguide.com, Renaissance: <https://www.uoguide.com/Renaissance>
- UO Second Age wiki, 2000 patch notes: <https://wiki.uosecondage.com/2000_Patch_Notes>
- uo.com, Publish 8 (5 December 2000, factions): <https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/2000-2/2000-publish-08-5th-december/>
- uo.com, Publish 14 (14 November 2001, bulk orders, context menus, crafting menu): <https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/2001-2/2001-publish-14-14th-november/>
- Repo: `docs/skills/STATUS.md`, `docs/server/MP_CAPABILITY_MATRIX.md`, `docs/server/MP_BACKLOG.md`,
  `docs/audits/SANDBOX_SYSTEMS_AUDIT_v1.0.md`, `src/rules.js`, `src/game.js`, `src/anniabreen.js`, `src/bestiary2.js`.
