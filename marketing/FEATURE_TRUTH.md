# Feature truth table (marketing)

Every advertised claim in every post, video, caption, press text and outreach message must match a row here. If a claim is
not in this table, it is not cleared for marketing. If the code and this table disagree, fix the table in the same PR.

Checked against `main` at **v0.311** plus the crafting train (`a91e82d`, 2026-12-16). The deeper register with every test
file is [docs/website/FEATURE_STATUS.md](../docs/website/FEATURE_STATUS.md) (row ids such as `B4` point into it); this table
maps the owner's marketing brief onto those rows and adds what landed after it was checked (v0.310, v0.311, crafting train).
The two crafting rows (shops, tailoring) were checked again at v0.332 on 2026-12-24; the other rows still date from v0.311.

## The three words we use

| Word | Means | May we show it in footage? |
| --- | --- | --- |
| **Implemented** | In `main`, in the build anyone can open today, with a test that exercises it. Online rows: the server code and its tests are in `main`. | Yes. |
| **Experimental** | In `main` but not proven on the real target (hardware, public realm, real crowd), or first-pass art. The gap is named. | Yes, with the gap said plainly where it matters ("controller support, in testing"). |
| **Planned** | Designed, in an open PR, or an owner decision not yet built. | No footage. May be named only as "planned", never as a feature. |

**The one gap that governs every online claim:** no public online realm is running yet (a test realm is being prepared at
`test.anniabreen.com`; the live realm will be `play.anniabreen.com`). The multiplayer systems are built and tested on the
server, but until the owner opens a realm, copy must not say "play online now", must not show player counts, server status or
population, and must not present two of our own test clients as "players". Footage of online features is filmed on a local or
test server with our own characters and is labelled as such.

## The brief's feature list, checked

| Brief claim | Status | What exactly is true | Proof (code / test / PR) |
| --- | --- | --- | --- |
| Open-world PvP | Implemented (server) · public realm Planned | Players can attack anyone outside Greenhand protection, with weapons, arrows, spells and pets. Needs other players, so it exists only online. | `server/src/world/combat.ts`, `server/src/world/law.ts`; `tests/server/unit/pvp*.test.ts` (D4) |
| Full-loot combat | Implemented | A dead character's corpse holds its gear; anyone may take it (taking from an innocent's body in its first 90 s is a crime). Only exception: a new player's first 5 hours (Greenhand). | `src/law.js`, `shared/law.js`, `tests/server/kill-loot.test.ts`, `tests/loot-smoke/` (D3, A4) |
| Criminal and murderer systems | Implemented | Blue innocent, grey criminal (2 min), red murderer (5 counts; counts decay with play time); guards attack greys and reds in town; murder reports from the ghost; bounties on reds. | `shared/law.js`, `server/src/world/watch.ts`, `server/src/world/contracts.ts` (D1, D2, D10) |
| Guild warfare | Implemented (online only) | Guilds and declared guild wars. | `server/src/world/guilds.ts`, `unit/guilds.test.ts` (D8) |
| Factions | Implemented (online only) | The Banner War: the Crown's Oath against the Scarlet Pact, banner stones, town standards, ranks, war marks, sworn traps. Offline shows the strongholds only. | `shared/banner.js`, `server/src/world/banner.ts`, `unit/banner*.test.ts` (D6, D7) |
| Skill-based progression | Implemented | No classes. 49 skills, 700-point cap, skills and stats rise by use; NPC trainers up to 33.0. | `src/skills.js`, `src/stats.js`, `tests/skills*.test.js` (B1, B2) |
| Meaningful crafting | Implemented | Blacksmithing, carpentry (46 housing goods, wood choice), tailoring, bowcraft, alchemy (potion families, kegs), cooking, tinkering, cartography, inscription. Every crafted product can be Exceptional and carries the maker's mark; tools of any metal. | `src/rules.js`, `src/alchemy.js`, `server/src/world/craft.ts`; README vNEXT CRAFT-03/04/07/09/14a; `unit/craft.test.ts` (B4) |
| Crafting beats NPC shops | Implemented | Shop gear and work tools are Poor and shop-made; plate, chain tunics and leggings, closed helms and great weapons are made by players only. | `src/pricing.js`, `node tools/crafting/registry.js --gate` (CRAFT-16a, v0.313) |
| Tailoring from the field (wool, flax, loom) | Implemented | Wool from sheep and flax from the farms are spun and woven into cloth at a home spinning wheel and loom. | `src/textiles.js`, `tests/server/unit/textiles.test.ts` (CRAFT-06, v0.313) |
| Resource gathering | Implemented | Mining, lumberjacking, fishing, deep-sea fishing; ore gated by skill; deeper dungeon veins give better ore. | `server/src/world/gather.ts`, `unit/gather.test.ts` (B3, E6) |
| Player-driven economy | Implemented | Player-to-player secure trade, hired vendors in player houses (online), player contracts with escrow, work orders, bank notes, shop purses that pay only what they hold, town trade goods that pay between towns. | `server/src/world/trade.ts`, `vendors.ts`, `contracts.ts`, `shared/towntrade.js` (F1–F9) |
| Player housing | Implemented | Deeds, placement, keys, friends, storage, upkeep, public houses, rune libraries, furniture, rares, transfer. Offline one house per character. Keeps, towers and castles are Planned. | `shared/housing.js`, `server/src/world/housing.ts`, `tests/housing-smoke/` (F7, F8, G7) |
| Dungeons | Implemented | Six dungeons (Sunken Bell, Liar's Keep, Hollowdeep, Gilt Maw, Sorrowstone, Wyrmhold), each level down harder, a boss at the bottom, traps, hoards, mining veins. | `src/hollowdeep.js` … `src/wyrmhold.js`, `tests/*-smoke/` (E2) |
| Exploration and PvE | Implemented | Living wilds everywhere, camps, ambushes, road life, treasure maps, escorts, notice boards, 49+ weapon types against a large bestiary. | `src/wilds.js`, `src/roadlife.js`, `server/src/world/treasure.ts` (E1, E4, E5, E11, E12, E14) |
| Sailing and maritime adventure | Implemented · ship art Experimental | Buy, sail and board player ships, ship holds, ships sink after nine unused days; ferries, packet boat, deep-sea fishing. Ship art is a first pass (Ludo cog/caravel). | `src/ships.js`, `server/src/world/ships.ts`, `tests/ships-smoke/` (E8, E9) |
| Optional storytelling | Implemented | About 40 starter lessons and quests in Abeerdoom, road quests in other towns, Hearthwake winter event; lore on the website. Story is never required. | `server/src/world/quests.ts`, `src/hearthwake.js`, `docs/lore/LORE_BIBLE.md` (A3, E7) |
| Taming, pets, mounts | Implemented | Taming, bonded pets, control slots, riding horses, stables, pack animals. | `server/src/world/pets.ts`, `src/mounts.js` (B6, E10) |
| Thieves and stealth | Implemented | Hiding, Stealth, Snooping, Stealing (open to everyone), lockpicking, traps, disguise kits. | `server/src/world/theft.ts`, `src/disguise.js` (B8; disguise kits landed in v0.310) |
| Magic | Implemented | 64 spells in eight circles, reagents, precasting held about 30 s; new spell effects in v0.311. | `src/magery.js`, `server/src/world/magic.ts` (C6, C7) |
| Living world | Implemented | Townsfolk routines, adventurers, bards, criers, weather, darker nights, rain puts out campfires, crowds step round each other. | `src/townlife.js`, `src/living.js`, `src/weather.js` (E4, E5, E6; v0.311) |
| Browser-based | Implemented | The whole game runs in a web browser with no install. | the newest `Shardfall_v*.html`, `src/game.js` (G1) |
| PC | Implemented | Desktop browsers. The owner's son plays the Pages build on a Mac. | G1 |
| Mobile | Implemented (offline) · online on phones Experimental | Touch controls and a phone layout; offline play saved in the browser. Online on phones is tested by a phone network suite but not on a public realm. No App Store app yet (Planned). | `tests/perf/phone.py`, `tests/e2e/network_flow.py` (G1, G3) |
| Steam Deck | Experimental | Runs in the Deck's browser with controller support and a Handheld interface size; passes its smoke test; not yet tried on a real Deck. No Steam store page. | `src/gamepad.js`, `tests/gamepad-smoke/` (G2) |
| Mouse and keyboard | Implemented | Right mouse walks, Shift runs, Tab war mode, user key bindings. | `src/keys.js`, `tests/keys-smoke/` (G9, C1) |
| Controller | Experimental | Gamepad works incl. windows and loot (v0.310), not verified on real hardware. | `src/gamepad.js`, `tests/gamepad-smoke/` (G2) |
| Multiplayer, server-authoritative | Implemented (server) · public realm Planned | Movement, combat, inventory and saves on the server; backups, health checks, bot load and 4-hour soak passed. | `server/src/realtime/gateway.ts`, `tests/e2e/online_flow.py` (G3, G5, G6) |
| Single-player after launch | Planned change | Owner, 2026-12-16: once the public server is up, no more single-player (`ONLINE_ONLY`, open PR #588). Launch copy must not promise an offline mode; today's "playable offline" lines are pre-launch only. | PR #588 |
| Sign in with Google or Discord | Planned | Google sign-in is built and waits for the owner's provider setup; Discord sign-in is in open PR #588. | PR #588, `server/src/auth/` |
| A public realm you can join | Planned | Owner's call; hosting plan in `docs/server/LAUNCH.md`. Release message stays **"Coming soon™"**. | G4, `site/content/release.json` (`gate: closed`) |

## Words we must not use (they are false today)

- "Thousands of players", "busy servers", "live now", any population or queue number.
- "Free to play", any price, any monetisation model (no pricing decision exists).
- "Available on Steam", "on the App Store", "on Google Play", "native app".
- "Launches on 24 December" or any exact date the owner has not announced.
- "Castles", "keeps", "player towns" as features (Planned).
- "Verified on Steam Deck" (Experimental until the owner tests real hardware).
- "MMO with N players per server" (no capacity policy exists).

## Keeping it true

- Before a script is recorded or a post is drafted, list the rows it relies on in the asset's approval sheet (see
  [VIDEO_PRODUCTION.md](VIDEO_PRODUCTION.md)).
- When a PR moves a feature between columns, update this file in that PR or the next marketing PR, and update the "Checked
  against" line.
- When the public realm opens, the owner's launch announcement is the trigger to rewrite the online rows.
