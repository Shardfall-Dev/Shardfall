# Shardfall vs the Renaissance era, round two: what is left, and what makes a better sandbox

Asked by the owner on 2026-12-13 ("another comparison: what we have, what is missing from UOR, and what to add for a
better sandbox"). Baseline: `main` v0.293 (`c514952`). The first audit is [UOR_AUDIT_AND_PLAN.md](UOR_AUDIT_AND_PLAN.md)
(rows UOR-1..9, baseline v0.242). This is a plan, not a decision: nothing here is built, and every row still needs its own
thread and PR. Row ids are new (`SBX-`), so they do not clash with `UOR-`, `MP-` or `BW-` rows.

## Krótko po polsku

- **Prawie cały Renaissance jest już w grze**: domy (z opłatą, schowkami, sprzedażą), czeki bankowe, księgi run, drużyny,
  gildie z wojnami, sprzedawcy graczy, stajnie, juczne zwierzęta, konie, statki, połowy pełnomorskie, magiczne łupy,
  wojna sztandarów (2 strony), pogoda, farby, książki, tablice, eskorty, przewodnicy dla nowych.
- **Czego brakuje z epoki**: wieże, twierdze i zamki (potrzebne rendery na Twoim PC), meble i wyposażenie domów
  (stolarka nie robi mebli, domy są puste), gildia złodziei z zestawami przebrań, narzędzia GM do wydarzeń na żywo
  online, ciemne noce, rendery jazdy konnej i biżuterii (PC).
- **Co da lepszy sandbox (w duchu UO)**: (1) meble i dekorowanie domów, (2) domy otwarte dla wszystkich i biblioteki
  run, (3) zlecenia rzemieślnicze od kowala i krawca, (4) kontrakty i nagrody za głowy na tablicach (złoto w depozycie),
  (5) różnice cen między miastami, żeby opłacał się handel karawanami i statkami, (6) ogłoszenia u herolda,
  (7) osady graczy (później, Twoja decyzja).
- **Proponowana pierwsza fala** (wszystko w chmurze, bez PC): SBX-1 meble, SBX-2 domy publiczne, SBX-3 zlecenia, SBX-4
  kontrakty. **Decyzje dla Ciebie**: zgoda na rzeczy spoza epoki (zlecenia, ołtarze), nagrody za głowy tylko na
  czerwonych?, osady graczy tak/nie.

## 1. What landed since the first audit (checked in the code)

| Area | Where it lives now |
| --- | --- |
| Houses: deeds, placement, owner/co-owner/friends/ban, doors and keys, lock downs and secure boxes, weekly upkeep, ruins, transfer and deed trading, offline houses | `shared/housing.js`, `server/src/world/housing.ts`, `src/housing-ui.js`, `src/housing-offline.js` |
| Bank notes, rune tomes | `docs/design/BANK_NOTES_AND_RUNE_TOMES.md` |
| Parties, guilds with wars | `server/src/world/party.ts`, `guilds.ts`, `shared/law.js` `atWar` |
| Player vendors | `server/src/world/vendors.ts`, `src/vendors-ui.js` |
| Stables, pack beasts, riding horses | `src/stables.js`, `src/packbeasts.js`, `src/mounts.js` |
| Ships (with the caravel), voyages, deep-sea fishing | `shared/ships.js`, `server/src/world/ships.ts`, `voyages.ts`, `shared/deepsea.js` |
| Magic loot breadth (durability, slayers, wands, charged jewellery rules) | `docs/design/MAGIC_LOOT.md` |
| Banner war (Crown's Oath and Scarlet Pact) | `shared/banner.js`, `server/src/world/banner.ts`, `src/banner.js` |
| Weather, dye tubs, books, notice boards, escorts | `shared/weather.js`, `src/dyebooks.js`, `server/src/world/boards.ts`, `escort.ts` |
| Greenhand guides, help queue, Tracking and locks online, taming and pet trade online | `server/src/world/guides.ts`, `help.ts`, `tracking.ts`, `locks.ts`, `pets.ts` |
| Living market: shelves, prices that follow stock, town stores filled by townsfolk | `server/src/world/market.ts`, `townsfolk.ts` |
| Gold sinks at 30–35 % of new gold (keeper repairs, upkeep) | `docs/design/GOLD_SINKS.md` |

## 2. Still missing from the era (May 2000 to March 2001)

Status words as in the first audit: **No** absent, **Part** some of it.

| Era feature | Today | Gap | Needs the PC? |
| --- | --- | --- | --- |
| Towers, keeps, castles | **Part**: plans exist in `shared/housing.js` with `later: true` ("cannot be built yet") | two-storey house pockets and art (MP-08h-10/11/12) | **Yes** (Blender) |
| House fittings: craftable furniture, decorations, crafting stations at home | **No**: Carpentry makes shields, staves and kits, no furniture; lock downs stand where the owner stands, no turning or nudging; secures are tinker's lockboxes | the era's homes were full of crafted chairs, tables, chests, bookcases and a home forge or loom | No (reuse the town furniture art); new pieces optional on the PC |
| Thieves' guild and disguise kits | **Owner decision 2026-12-13: no guild.** Stealing from players stays open to every character (`docs/server/THEFT.md`); a disguise exists only as a spell | in the era only guild thieves could steal from players; Shardfall keeps it open on purpose (sandbox). A disguise kit that hid the thief's name is still missing | No |
| Live GM events ("seer" style) | **Part**: GM pages and go-to online (`server/src/gm/pages.ts`), in-world spawn/hide/announce offline only | GM tools to run an event online: spawn a group, hide, speak as a herald, drop an event chest | No |
| Dark nights option, rain putting out campfires | **No** (UOR-9a leftovers) | small | No |
| Riding poses for the hero sheets and NPCs | **Part**: rules built, stand-in art (UOR-5d) | render batch | **Yes** |
| Jewellery art | **Part**: rules built (UOR-7c) | render batch | **Yes** |
| Housing leftovers | wiki page and e2e case (MP-08h-07), housing in the economy sim (MP-08h-09) | small | No |
| Two worlds (free PvP / no PvP) | different on purpose | keep: one world, Greenhand, guarded towns | — |

Not in the era (late 2001 or later; listed so nobody calls them "Renaissance"): bulk orders, champion spawns, pet
bonding, control slots, Discordance, item insurance, ship cannons. Some are good sandbox ideas and appear in section 3
marked **after the era**.

## 3. Sandbox depth: what makes Anniabreen a better sandbox

The test for every idea: does it give players a reason to **make, own, trade, fight over or gather around** something,
without a new window, pressed abilities or a global auction house (owner rules: overhead speech only, V1.1 weapons,
keep the UO spirit)?

| Row | Idea | What players get | Era? | Size | PC? |
| --- | --- | --- | --- | --- | --- |
| SBX-1 | **Furniture and house decoration**: Carpentry furniture recipes (chairs, benches, tables, chests, bookcases, shelves, beds) and Tinkering/Blacksmithy stations (small forge, anvil, loom, oven) placed as lock downs; turn and nudge a locked-down item; stations count as crafting stations for their owner and friends | homes worth visiting; a market for crafters; a reason to raise Carpentry | yes | M | no: reuse town furniture sprites (`src/towndecor.js`, the inn and Mynoc interiors) |
| SBX-2 | **Public houses and rune libraries**: a house setting "open to the public" (anyone may enter, the ban list still holds); a locked-down rune tome visitors may recall from; the house shows on its sign and in the town crier's lines | vendor malls, rune libraries and taverns run by players, the classic hubs | yes | S | no |
| SBX-3 | **Work orders** from smiths and tailors: a keeper hands out a small order ("10 exceptional iron helms") or a large set; filling it pays gold and points towards rewards (better tools, coloured cloth, rare furniture, dye tubs) | a steady loop for crafters, demand for gathered ore and cloth | **after the era** | M | no |
| SBX-4 | **Contracts on notice boards**: a player posts a job with gold held by the board's keeper (deliver goods to a town, craft an item, **a bounty on a red's head**); whoever completes it is paid by the keeper; expired posts refund less a fee | player-made quests, an answer to murderers that is not the guards, a new gold sink | bounties are early UO; the rest is ours | M + security review (escrow) | no |
| SBX-5 | **Town price gaps and trade runs**: each town's shelves pay more for goods it lacks and less for its own (fish cheap in Vespar, ore cheap at Mynoc); keep the band inside the existing ×0.6–×1.5 curve | carrying goods by pack beast or ship pays; roads and seas get traffic and robbers | in spirit | S–M | no |
| SBX-6 | **Disguise kits** (era). The thieves' guild membership rule is **dropped by the owner (2026-12-13)**: anyone may steal from players. Left: a disguise kit that hides the name and guild tag for a while, lost on attacking or being caught | thieves get a tool without a gate | yes | S | no |
| SBX-7 | **Herald adverts**: pay a town crier to call your shop or house ("Fine blades at Halden's hall, north of Mynoc") once an hour for a day | players find vendors without a search window; a small gold sink | ours | S | no |
| SBX-8 | **GM event tools online**: spawn and despawn a named group, hide, speak as a herald, event chests and one-off rewards, all audited | live events at launch and through the winter | yes | M | no |
| SBX-9 | **Rares**: rare decorations that appear seldom in ruins, dungeons and on holidays, cannot be bought from keepers | collecting and trading for show, a reason to visit ruins | in spirit | S (after SBX-1) | optional |
| SBX-10 | **Blood altars**: an escalating spawn at a ruined altar in the wilds (waves grow, an existing creature as boss, scaled and tinted like the dungeon bosses), full loot, open to all | a fought-over place in the open, group PvE and PvP | **after the era** | M | no |
| SBX-11 | **Player settlements**: when houses of several accounts stand close, their owners may found a hamlet: a name on the map, a notice board, a vote for a reeve, a paid guard post and a market stall; upkeep shared | player towns, local politics, a reason to build together | **ours, beyond UO** | L | partly (a hamlet sign and stall) |
| SBX-12 | Big houses: tower and keep, then castles (MP-08h-10/11/12) | status, guild seats | yes | L | **yes** |
| SBX-13 | Atmosphere leftovers: dark nights option, rain on campfires | mood | yes | S | no |
| SBX-14 | Pet depth: control slots instead of a flat five, bonding (pet comes back as a ghost) | stronger tamers' identity | **after the era** | S–M | no |
| SBX-15 | Discordance for bards | bards' fourth song | **after the era** | S | no |

**Not recommended**: item insurance (works against full loot), a global auction house or vendor search window
(kills local trade and travel), breaking into houses (houses stay safe; ruins are the full-loot answer), ship cannons
(much later era), later-era item property soup (works against V1.1).

## 4. Ranking (player value against cost)

| Rank | Row | Why here |
| --- | --- | --- |
| 1 | SBX-1 furniture and decoration | houses exist but are empty: the cheapest way to make the biggest system feel real |
| 2 | SBX-2 public houses and rune libraries | tiny change, turns houses into places other players visit |
| 3 | SBX-4 contracts and bounties | player-made content and a player answer to reds; needs escrow care |
| 4 | SBX-3 work orders | the crafting loop the game lacks; after the era, so it needs the owner's yes |
| 5 | SBX-5 town price gaps | makes ships, pack beasts and roads matter, almost free |
| 6 | SBX-7 herald adverts | helps vendors be found; small |
| 7 | SBX-8 GM event tools | launch is around Christmas: live events need these |
| 8 | SBX-6 disguise kits | small; no guild gate (owner, 2026-12-13) |
| 9 | SBX-9 rares | cheap once SBX-1 exists |
| 10 | SBX-10 blood altars | group fights in the open |
| 11 | SBX-13 atmosphere leftovers | small, any time |
| 12 | SBX-12 big houses | high status value, but blocked on the owner's PC |
| 13 | SBX-11 player settlements | biggest sandbox idea, also the biggest cost; after houses fill up |
| 14 | SBX-14, SBX-15 | optional, after the era |

## 5. Build rows

One PR per row unless it says otherwise; offline and online in the same PR where the system is new (server is the
authority, shared rules in `shared/`). Models per `docs/AI_TEAM_ROUTING.md`.

| Row | Task | Model | Notes |
| --- | --- | --- | --- |
| SBX-1a | Furniture items and Carpentry recipes; furniture as house lock downs with turn and nudge | Opus medium | reuse town furniture sprites; conservation test for lock downs. **Built** (`docs/design/FURNITURE.md`) |
| SBX-1b | Home crafting stations (forge, anvil, loom, oven) as lock downs, usable by owner, co-owners and friends | Opus medium | station checks in `SF.RECIPES` |
| SBX-2 | Public house setting, visitor recall from a locked-down rune tome | Opus medium + security review | ban list still wins; travel refusals inside other houses stay for marking. **Built** (vNEXT, HOUSING.md 5.4) |
| SBX-3 | Work orders: keeper hands out orders, filling, points, reward table | Opus medium (system) then Sonnet (reward content) | after the owner's yes |
| SBX-4 | Board contracts with escrow: delivery, craft, bounty | Opus medium + security review | escrow is a journal row, never new gold; bounties only on reds (recommended). **Built**: `docs/design/CONTRACTS.md` |
| SBX-5 | Town price gaps in `SIM.mktPrice` / town stores (**built**: `shared/towntrade.js`, `docs/design/TOWN_TRADE.md`) | Opus medium | economy sim must stay at 0 violations; sinks 25–40 % |
| SBX-6 | Disguise kit only (no guild, no membership rule: owner 2026-12-13) | Opus medium | Greenhand rules unchanged. **Built** (vNEXT): `docs/design/DISGUISE_KITS.md` |
| SBX-7 | Herald adverts | Sonnet medium | text through the chat clean filter |
| SBX-8 | GM event tools online | Opus medium + security review | audited like compensations (MP-09-02). **Built** (vNEXT): `docs/server/GAME_MASTER.md` "Live events" |
| SBX-9 | Rares (built: `docs/design/RARES.md`) | Sonnet medium | after SBX-1 |
| SBX-10 | Blood altars | Opus medium | existing creatures only; out of starter grounds. **Built** (vNEXT): `docs/design/BLOOD_ALTARS.md` |
| SBX-11 | Player settlements: design first | architect, then Opus medium | owner decision first · **designed**: `docs/design/SETTLEMENTS.md` (hamlets) |
| SBX-12 | Tower and keep (MP-08h-10/11), castles (MP-08h-12) | art engineer on the owner's PC, then Opus medium | when the owner is home |
| SBX-13 | Dark nights option, rain on campfires | Sonnet medium | **built** (2026-12-14: Options → Nights, rain douses campfires offline and online; `docs/design/WEATHER_AND_DEEP_SEA.md`) |
| SBX-14/15 | Control slots, bonding, Discordance | Opus medium | **built** (PR on 2026-12-13, under the owner's yes to later ideas; `docs/server/PETS.md`, `docs/server/BARD.md`) |

**Suggested first wave** (all cloud, four threads): SBX-1a ∥ SBX-2 ∥ SBX-4 ∥ SBX-5. Then SBX-1b, SBX-3, SBX-7, SBX-8.
PC work (SBX-12, riding and jewellery renders) waits until the owner is home.

## 6. Owner decisions

Recommended answer first.

1. **Ideas from after the era** (work orders, blood altars): **yes, under our own names**, because they deepen crafting
   and group play without breaking full loot or V1.1.
2. **Bounties**: **only on red murderers**, paid from a player's own escrowed gold; no bounties on blues.
3. **Stealing from players**: ~~only thieves' guild members~~. **Answered by the owner, 2026-12-13: open to everyone, no guild** ("Kradzież bez żadnych gildii to sandbox", "Stealing without any guilds is sandbox"). This is how the game already works; recorded in `docs/STANDING_DECISIONS.md`.
4. **Player settlements**: **later**, after SBX-1/2 show houses being used; design only for now.

## Sources

- First audit and its era sources: [UOR_AUDIT_AND_PLAN.md](UOR_AUDIT_AND_PLAN.md) (uoguide Renaissance, UO Second Age
  2000 patch notes, uo.com Publish 8 and Publish 14).
- uo.com, publish of 24 February 1999 (stealing and the thieves' guild): <https://uo.com/wiki/ultima-online-wiki/technical/previous-publishes/1999-2/1999-03-24th-february/>
- uoguide, Thieves Guild: <https://uoguide.com/Thieves_Guild>
- Repo: `shared/housing.js`, `src/rules.js` (`SF.RECIPES`), `docs/server/THEFT.md`, `docs/server/MP_BACKLOG.md`,
  `server/src/world/market.ts`, `server/src/gm/pages.ts`.
