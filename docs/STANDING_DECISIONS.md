# Shardfall standing decisions

The owner's decisions and each system's contract, moved here word for word from `CLAUDE.md` so that file stays short. They are binding exactly as they were there: read the entry for the area you touch before changing it. Add a new decision here (and a one-line pointer in `CLAUDE.md` only if every session must know it).

## Game and systems

- Shardfall is a T2A-era Ultima Online-style 2.5D isometric sandbox MMORPG. It's built as a web game that is also the phone version, with the App Store as a later goal.
- The Living World expansion (`docs/WORLD_SIMULATION_MASTER.md`) is built one phase at a time. Stop after each phase is tested, and track progress in `docs/WORLD_SIMULATION_PROGRESS.md`.
- Server world tick (v0.81): every system in `World.step` runs through `World.guard`, so one failing system is skipped and counted, never freezing the world; new tick systems must be guarded too. `/api/health` reports 503 when the tick stalls.
- Server Living World (owner decision 2026-11-29, `docs/server/LIVING_WORLD.md`): the whole world simulates on the server even when nobody is playing, built one step at a time from that document's table; stop after each step is tested. Its ten rules are the contract: realms boot with the server; world time is the wall clock and downtime is caught up; near a character everything is stepped live, the rest advances by the 5 s world pulse; each system is a `WorldSystem` (`server/src/world/living.ts`: `restore`, `pulse`, `snapshot`) that calls the shared rules and never re-implements them; world state is rows in `game.world_state`, and a world that cannot be read is never replaced by a fresh one; a character's property is written at once while world-owned state may lag one save; persistent actors keep the offline actor ids; dice are saved; one server process per realm (epoch fencing). An always-on host is still the owner's decision.
- Server Foundation (`server/`, `docs/server/`): Node/TypeScript/Fastify, WebSocket, PostgreSQL, Supabase Auth. Play Offline and Play Online both exist, and offline saves are never authoritative online. Don't call the game fully multiplayer until gameplay is server-authoritative. Hosting decisions are deferred until the owner says otherwise.
- Mynoc is Shardfall's Minoc (v0.55, Mynoc v2). Towns are built from data: `MYNOC_PLAN` in `src/mynoc.js` is the pattern (footprints, doors, streets, anchors, walks), checked by `tests/mynoc-smoke/run.py`. Keep a town's name, zone id, shrine and NPC names when rebuilding it, and keep its rigid move (`ANN_RIGID`) so saves and other towns stay put.
- Abeerdoom (owner decision, 2026-11-29, v0.86): the royal capital of Anniabreen and the starting town for every new character (the classic two-bank capital in spirit, never its names or art). It stands in **the Crownlands**, new land raised west of the old mainland inside the existing world grid, so no saved position moves. `AB_PLAN` in `src/abeerdoom.js` is the source of truth (global coordinates), checked by `tests/abeerdoom-smoke/run.py`; plan and landmark table in `docs/design/abeerdoom-plan.md`. Keep the town id `abeerdoom`, its shrine, bankers' and keepers' names. The exit by the stables is the West Bridge on the west side. Streets are cobblestone. The king is **Lord Scottish** (exact name); his unique top-tier armour, worn by nobody else, is a later owner task: hook `AB_ROYAL`. Every city keeps a cemetery with undead (skeletons, skeleton knights, ghouls, a rare lich) as easy first loot; Abeerdoom's has an iron fence, the Royal Mausoleum, the Chapel of Rest and rows of graves with open pits. The King's Mine (owner, 2026-11-29) is mined UO-style: every mountain-face and cave-floor tile is ore, scoped to that mine (`AB.mine`, `abMineNode`).
- Town cemeteries (owner's rule, 2026-11-29, `src/cemeteries.js`): every town has a cemetery with classic undead (skeletons, skeletal knights, ghouls, zombies, now and then a stronger lich) as an easy first-loot and training spot. It lies near the town but outside its guard zone, fenced, with one gate and a path to town, built from data (`CEMETERIES`) with the cemetery kit (`assets/art/envkit/cemetery-v1`, `tools/envkit/kit_blender.py --kit cemetery-v1`). Spawns follow `CEM_SPAWNS` (easy dead by day; more at night with a knight; the lich rare and night-only) and loot `CEM_LOOT`; keep them newbie-friendly. A new town gets its cemetery in the same PR, checked by `tests/cemetery-smoke/run.py`.
- Game Master (v0.44, `src/gm.js`, `server/src/gm/`, `docs/server/GAME_MASTER.md`): never commit a GM password anywhere (code, tests, docs, commit messages, PRs); the repo and Pages builds are public. The server takes only a scrypt hash from the `GM_PASSWORD_HASH` secret; the offline build holds only a PBKDF2 hash (`GM_OFFLINE_HASH`) and must keep saying that the offline lock is not real security. GM rights never go into the save. New GM spawn lists come from the game's own tables, not hand-kept lists.
- Weapon System V1.1 (v0.61, `docs/combat/WEAPON_SYSTEM_V1_1.md`, owner decision 2026-11-29): 49 weapons in one registry (`SF.WEAPON_ROWS`, `src/rules.js`), each with one automatic proc from `src/procs.js` (`SF.PROC`). There are no pressed weapon abilities: no ability buttons, hotkeys, combos, cooldown bars, talent trees or weapon levels. Braced Guard is retired. Proc chance is PPM × interval / 60 scaled by skill, with internal cooldowns that survive swaps and logout (saved, save v10), seeded RNG, no recursive procs and shared crowd-control diminishing returns. NPCs fight through the same code. Never rename or delete an existing weapon item id; tune numbers in the registry and re-run `tools/combat/weapon_sim.js`.
- Weapon Balance v2 (owner, 2026-12-14, on the weapon rebalance after QA III #506): "I mean do it best way possible to make it like it has never been balanced in any mmo". Contract: `docs/combat/WEAPON_BALANCE_V2.md` §3 (targets B1–B7: every fighting weapon within 0.75–1.3 × the median PvE damage; floors for light blades, trade tools, plate and poison; 20–75 % of panel duels won in leather and in plate; no weapon Pareto-worse than another or first in over half its group's situations; exceptional valorite at most +33 % PvE and +45 % in plate over plain iron; top metals equal, top woods equal, materials add at least +5 %; no weapon top 3 of its group nowhere). Checked by `node tools/combat/weapon_balance.js`, QA III's `tools/combat/weapon_matrix.js` and `tools/combat/server_parity.ts`; re-run all three after changing any weapon, armour or gear number. Weapon System V1.1 (one automatic proc, nothing to press, war mode) is unchanged.
- War mode (owner decision, 2026-11-28, shipped with Weapon System V1.1 in v0.61): attacks happen only from the combat stance, as in the classic game. Peace mode is the default and is never saved; in peace, taps only select. Tab toggles war/peace (target cycling moved to Q), Space/Attack enters war mode first, phones use the Peace/War button (HUD and paperdoll). Stance art plugs in by name (`<Family>_Stance`, rig `stance`/`stancewalk`, bestiary `stance`/`ready`/`stancewalk`) with fallback to the ready poses. Server combat keeps a war flag and refuses swings from peace mode (v0.81, protocol v8 `war { on }`; `target` takes the stance; never saved).
- Human and armour sprites are rendered from 3D models (`tools/sprites3d/`). The layered equipment renderer is `SF.GEAR` (`src/gear.js`, `src/gear-render.js`).
- Chat is classic Ultima Online overhead speech only (v0.59, `shared/chat.js`, `chat*` in `src/game.js`, `Gateway.say`): Enter or the Say button, the line over the speaker's head, heard within 18 tiles. No chat window stands on screen. Owner, 2026-12-28 ("Can we have log of chat too", "Clickable not all the time"): a **Chat log** button by the minimap opens what was said where you could hear it, to read back; it holds nothing you did not hear, is not saved, and gains no tabs, private messages or typing box without the owner asking. The server cleans, limits and range-filters every line.
- Overhead names are on by default for every visible actor (v0.58, `src/nameplate.js` + `npOverlay` in `src/game.js`). New renderers and creatures get correct name heights automatically as long as they draw with `drawImage` inside `drawEnt`; colours come from real law, ownership and hostility state, and hidden, invisible or undrawn actors never get a label. An actor under a roof is named only to a player inside the same building (v0.65), as in UO.
- Human clothing and armour follow `docs/art/ARMOR_BIBLE.md`: one master silhouette per family, fitted to both shared bodies, with materials and colours from R/G/B recolour masks, not new meshes. Slots are the game's `EQ.SLOTS` ids. Which NPC wears what is in `docs/art/NPC_COSTUME_MATRIX.md` and `docs/art/NPC_LOOK_ASSIGNMENTS.md`.
- NPCs on the 3D sprites (owner, 2026-11-29): every townsperson, guard, adventurer, the hireling and human enemy is drawn from the player's HERO3D sheets (`src/npc3d.js`), dressed by `SF.WARDROBE` per `docs/art/NPC_LOOK_ASSIGNMENTS.md`: the chest piece picks the outfit like the player's, apron trades and labourers wear the work clothes, cloth takes the wardrobe palette by recolour. New NPC looks go into the wardrobe data, not the renderer. Helmets and shields are overlay sheets from owned models; robes, tabards and cloaks are Ludo outfits (v1.1.0). Still-missing pieces (heraldry, caps, hoods, props) are rendered in Blender on the owner's PC from models already owned; no Ludo spend without asking.
- Movement and targeting (owner decision 2026-11-29, v0.82): the whole world's pace is one constant, `SF.MOVE_SCALE` in `src/rules.js` (1.0; `shared/movement.js` mirrors it and a unit test checks), applied to every walker's m/s speed: player, NPCs, creatures, offline and server. Tune pace there, never per actor, so chase balance holds; rebuilt towns are sized for walk 4.1 / run 5.3 tiles a second. Sprint drain is 5 a second. On computers, holding the right mouse button walks toward the pointer and Shift runs (UO style); WASD, the drag stick and touch stay. The creature or person you are attacking (armed) gets a red sprite outline; a merely selected target keeps only its ground ring.
- Precasting (owner decision, 2026-11-28, v0.60): classic UO precasting. A prepared spell stays held about 30 s (`SF.MAGERY.HOLD`) before it fades. While held, the armed attack keeps swinging on its unchanged swing timer, blows and movement don't break it, and it releases instantly at a target (precast, hit, then dump the spell). Esc (phone: the held-spell button) lets only the spell go. Don't shorten the hold or make weapon swings cancel it. Server-side spells must keep the same rule. Preparing is another matter (owner, 2026-12-28: "Shouldn't be possible when u move."): no spell, scroll, wand or charm can be prepared on the move, Lesser Mend and Arcane Arrow included (`MG.WALK` is empty); a finished spell goes with you.
- Creature art (owner decision, 2026-11-28): Ludo creatures replace the bestiary v1 art, one creature at a time. A creature is a Ludo model with Ludo animation clips, cleaned up and rendered in Blender in all 8 directions (tools/art-pipeline, bestiary_pack.py), then embedded as a bestiary pack. Creatures get no layered armor: variety comes from colour variants (R mask). Only player characters and human NPCs have layered armor and equipment. Ask before any Ludo spending; the orc pilot budget was 7.5 credits.
- Bestiary 2.0 (owner decision, 2026-11-28): the Ludo orc is the quality standard for every creature; production runs in batches with a ledger of Ludo job IDs (`docs/art/bestiary2/ludo_ledger.tsv`) under a 300-credit total cap, free previews before paid jobs, and one command per creature (`tools/art-pipeline/make_creature.py`). Creatures with their own layout (pack v1.2.0 on) are decoded the first time they are on screen and drawn from per-row canvases (`bsLoad`, `bsBlit` in `src/game.js`): a decoded 30-column sheet is about 28 MB, so never decode them all at start or draw from the whole sheet.
- Town decoration (owner request 2026-11-29): towns must feel packed and alive. The town kit is `assets/art/envkit/town-v1/` (Ludo paintings, `props.json`, `tools/envkit/town_pack.py` → `src/envkit-art-town.js`, ledger `ludo/LEDGER.tsv`; 200 credits approved, 43 spent) and `src/towndecor.js` places it deterministically (streets, walls, yards, parks, squares, shop interiors by role, `TD_SETS` set pieces). No canvas placeholder props in towns: new landmarks use kit art, and `TD_SWAP` redraws old stand-ins. Outdoors only big pieces block (`TD_SOLID`: fountains, wells, statues, stalls, wagons, pens, trees); small clutter is walk-through so living-world routes hold. Keep roads, doors, moongates, shrines, stations and named walks clear; re-run `tools/export-world.py` after changing placement.
- Maps (owner request 2026-11-29): the minimap and world map are turned 45° to match the isometric camera, as UO's radar is: screen-left is map-left and north points up-right. World points go through `MAPROT` / `mapPt` (`src/game.js`); map symbol helpers take `X(x, y)`, `Y(x, y)`, and minimap symbols draw in the turned frame. Checked by `tests/map-smoke/run.py`.
- Player wiki (2026-11-29): a static player-facing wiki is published at `/wiki/` on the Pages site, generated by `tools/wiki/build_wiki.js` from the game's own data (no version bump). Document only what is in `main`; mark in-flight features "coming soon". Use only the realm Anniabreen and the game's own names: never classic-UO names (Britannia, original spell names or words), UO artwork, or Game Master internals. When a PR adds or renames a mechanic, update the prose pages in the script in the same PR.
- NPC trainers (owner, 2026-12-03, word for word): "With skill traoniner last time I couldnt check the skill needed. It was training for all money I had." and "I mean I should be able to choose how much u want train 2 or 20 or 33. And 33 should be limit for trainer." So: each trainer lists the skills they teach; the player sets the value to train to (any tenth, quick picks +1/+5/+10/purse/33.0) and sees the gain and price first; the trainer cap is 33.0; a lesson with a chosen value is paid in full or refused. Offline and online follow the same rule (`SK.trainQuote` upTo, protocol counter `train` `upTo`).
- Starter grounds and catchable prey (owner, 2026-12-03). On the finding that a starter swordsman won 1 of 14 first fights outside Abeerdoom's gates (marsh hound packs, bandit pairs), the owner agreed to make the area starter-friendly, UO-style, and added, word for word: "Yeah, but critters running too fast no way to chase them". So: within `WILDS_STARTER.safe` (230 m) of Abeerdoom's East, West and North gates only starter-fair creatures have posts (hares, rats, deer, the passive herds); hostile posts there move out along their bearing (the old key stays at cap 0); out to `WILDS_STARTER.soft` (350 m) hostile packs come singly; hare, rat and deer posts stand by every gate (`src/wilds.js` `wildsStarter`). A timid creature running from a character bolts for 2 s at no more than 4.6 m/s (under the 5.3 run), then runs at 3.4 m/s (under the 4.1 walk), one burst per 30 s, slower still below half health (`shared/movement.js` `PREY` / `preyFlee`, used by the game and the server). New spawns near the capital keep to this; new starting towns get the same treatment.
- Outer fields round Abeerdoom (owner, 2026-12-13). Asked "Should the area 200 to 350 m around Abeerdoom get starter armour drops or more mid-level creatures?", the owner answered, word for word: "Yes," (taken as yes to both). So: between `WILDS_STARTER.safe` (230 m) and `WILDS_BAND.bridge` (285 m) from a gate only bridge creatures (difficulty 25–50) and footpads have posts; stronger posts move out past 285 m (old key at cap 0); footpads (difficulty 38, `src/frontier.js`) camp and roam the band and carry one worn piece of plain leather or studded armour one time in three (`SF.STARTER_KIT`, the same table offline and online). `src/wilds.js` `wildsBand`.
- First footpads (Claude's reading of the two rules above, 2026-12-25, for early fights that are quicker and nearer; open to the owner's correction): a footpad now loses to a fresh fighter nearly always (30 hit points, defence 30, 7–11 damage, about 11 s) and stands its ground, so it counts as starter-fair. Two posts by each gate, 70 to 135 m out, 14 m or more off any road (`WILDS_FIRST`, `src/wilds.js` `wildsFirst`). Everything stronger keeps the old distances.
- Building orientation and shapes (owner, 2026-12-03, word for word): "Well I just realized all buildings have one direction only. What with west east entrances and shapes different than just this. Could be L shaped. Could be two levels." and "Well every building is facing same way with doors up or down. We need other angle yes". So buildings come in both orientations: the original with its ridge along X ("\\" on screen, door on the north or south wall) and the turned one with its ridge along Y ("/", door on the east or west wall): `kitBuilding(x, y, w, d, 'E' | 'W', …)` (`kitBuildingZ`, `src/game.js`; w even). New towns and rebuilt districts mix both. L shapes and two storeys follow as later stages (`docs/design/BUILDING_SHAPES.md`).

## Bestiary 2.0

- The creature catalogue is `docs/bestiary/catalogue.json`, generated by `tools/bestiary/build_catalogue.py` from `tools/bestiary/catalogue_seed.txt` and the dated snapshots in `docs/bestiary/sources/`. Never edit the JSON by hand.
- Official values come only from official uo.com pages; ServUO and other emulator or wiki values are `community`. Never label a community or Shardfall value official, and never call a value T2A-accurate without a dated T2A source. Unknown stays unknown.
- New creatures that reuse an existing rig are derived from their Shardfall base by the UO reference ratios (`src/bestiary2.js`); any extra tuning is an explicit, commented Shardfall adjustment.
- Taming (owner's decision 2026-11-28, "easier taming"): creatures with a UO match use the current official uo.com first-owner taming minimum. The old T2A community table is kept as `SK.TAME_MIN_UOSA` for reference only.
- Creature art is produced by the art lead from `docs/bestiary/ART_MANIFEST.md`. The owner approved about 300 Ludo credits in total for bestiary art on 2026-11-28; each batch still states its cost, and nothing goes past that total without asking.

## Ludo (art and audio generation)

- The owner's Ludo.ai account is used for Shardfall assets. It holds a rigged male human model and walking animations.
- Never generate anything or spend Ludo credits without asking the owner first. Say what you'll generate and roughly what it costs, then wait for a yes. Browsing docs, listing past generations and checking pricing are fine without asking.
- Put generated art under `assets/art/`, following `docs/art/`.


## Leaving the world: the old-school logout rule (owner, 2026-12-06)
Asmax: "Disconnected character same like in oldschool UO make research". Settles D-05 (`docs/server/LOGOUT.md`, with the sources).
- A character whose player leaves, signs out, closes the page or loses the connection stays in the world for five minutes, where it can be attacked, then leaves. A disconnect is a logout.
- It leaves at once instead when, at that moment, it is inside an inn (any inn's rooms, upstairs included) and has not fought for two minutes, or stands by its own secure campfire with a bedroll in its pack (a secure camp works even after a fight). Player houses join the safe places when housing exists.
- Coming back within the five minutes resumes the same body. While one character lingers, another character of the same account cannot enter that realm.
- Who may attack or loot a lingering body is part of the PvP and full-loot rules (D-06), still the owner's to decide.

## Merchant buy-back of gear (owner, 2026-12-03)
Asmax: "Have to be more expensive of course. As materials hard to get. But not superb." Merchants pay more for better material and quality gear, modestly: base price × (1 + 0.2 per step of the material-and-quality value above plain), capped at ×2, then reduced by wear (down to half at zero durability). Non-gear is unchanged. Tune it in `SF.GEAR_SELL` (`src/equipment.js`); do not make it steeper without the owner.

## Shop gold limits online, D-03 (owner, 2026-12-06)
Asmax, asked to decide merchant liquidity online: "Yeah mathematically calculate u are better than me". Decided by the numbers in `docs/server/SHOP_PURSES.md`: every shop counter keeps one purse per realm, shared by everyone there; a purse holds 1,000 gold, refills 150 gold an hour of real time up to 1,000, and purchases put their price into it up to 3,000 (the rest leaves the economy). A shop pays only what its purse holds: part of a sale when short, nothing when empty. The realm's shops can then make at most shops × 150 gold an hour whatever the population. Tune in `PURSES` (`server/src/world/purses.ts`) only while `python3 tools/economy/shop_purses.py` exits 0; a larger refill needs the owner. The offline market (`SIM.MKT_CFG`, the open-market fallback) is unchanged. Online sale prices follow `SF.GEAR_SELL` (MP-06-01).

## Sunken Bell by Abeerdoom; the old starter island kept for a future pirate haven (owner, 2026-12-03)
Asmax: "Can we move Sunken Bell closer to Aberdoom? As starter island is abandonend now, we can use it as buccaners den for Murderers" and then "Yeah but pvp island will be long after. just keep in mind".
- The Sunken Bell (tier 1) is entered from a ruin just south-west of Abeerdoom's West Gate. Its levels did not change.
- The old starter island (the Saltmarsh slice: Saltmarsh Quay, the Brine Roads, Ashfen) stays as it is for now. It is reserved for a later lawless pirate haven where murderers (red players) can live and trade: no guards, shady vendors and healers who serve reds, docks, a pirate crew, PvP. Not to be built until the owner asks. It gets an original name; never "Buccaneer's Den" or any other UO place name.

## Full loot, except the Greenhand's first 5 hours (owner, 2026-12-06)
Asmax, word for word: "Full loot is full loot period", then "Maybe no full loot for first 5hrs of gameplay. Green name", then "Oh yeah, lets fully copy young status changed into greenhand here".
- PvP in Anniabreen is full loot. The only exception is the **Greenhand** standing: a full copy of the classic new-player status under the game's own name and text, lasting 5 hours of play (the owner's number, in place of the original 40 hours).
- A Greenhand has a green name with "(Greenhand)". Creatures that would attack on sight hold back unless struck first, and the journal says so. Death keeps the belongings and carries the ghost to the nearest healer or shrine. No player may harm a Greenhand, and a Greenhand may harm no player (offline: no innocent townsperson either). A Greenhand may not steal. Nobody else may loot a Greenhand's kill, and a Greenhand may loot another's kill only after two minutes. A Greenhand leaves the world at once on logout. Saying "I WANT TO REVOKE MY GREENHAND STATUS" twice within 30 seconds gives it up for good (owner's wording, 2026-12-17; it replaced "I renounce my Greenhand standing"). A Greenhand may not help a criminal or a murderer (owner, 2026-12-17, below).
- Online the standing is the account's, so a new character on an old account is not a Greenhand. Offline it is the character's. Characters and accounts from before the rule are veterans. Details: `docs/design/GREENHAND.md`.

## The law: PvP as in the old days (owner, 2026-12-06)
Asked whether to build the PvP law (murder counts, red names, guards in towns, attacking a character still lingering after logout) as a copy of old-school UO, Asmax answered, word for word: "yes".
- Notoriety as in the classic shard: blue innocents, grey criminals (two minutes, for attacking an innocent you have no right over, stealing, or looting an innocent's fresh body), red murderers (five long-term murder counts). Whoever attacks you may be fought back lawfully; anyone may attack a grey or a red.
- A murdered character reports its murderers from the ghost; each report is one count, short-term for 8 hours and long-term for 40 hours of play. A murderer who dies with five or more short-term counts loses part of its skills and stats when restored (10–20 %).
- Full loot of bodies. Guards in towns fight criminals and murderers and answer "Guards!"; townsfolk and shops refuse murderers. A character lingering after logout is attackable under the same rules.
- Offline and online follow one core, `shared/law.js`. Details and the choices made: `docs/design/PVP_LAW.md`.

## Two factions, one red (owner, 2026-12-11)
On the faction plan, Asmax answered, word for word: "Everything else ok factions we do two like used to minax red etc".
- The plan's other recommended answers stand (guild wars, mounts, ships: `docs/design/UOR_AUDIT_AND_PLAN.md` §6).
- The faction war has two sides, one of them a red, dark side, in the spirit of the old faction war, under Shardfall's own names (working names: the Crown's Oath and the Scarlet Pact), never the old faction names.
## Player housing (owner, 2026-12-11)
Asked where houses may stand, how many per account and how they decay, Asmax answered that Claude should take the recommended answers, then, on a 7-day decay draft, word for word: "Yeah we need housing but 7 days is not good. Need maitenance fee and longer time like to collapse".
- Houses stand on open wild land anywhere that passes the placement rules, never in towns' guarded ground, the starter grounds, pockets or the old starter island. One house per account.
- A house is kept by a weekly maintenance fee taken from the owner's bank (or the house's prepaid upkeep purse). It falls only after 4 unpaid weeks, or 90 days without a visit by its owner or a co-owner, with warning stages before either; its contents then lie on the ground for anyone. The numbers are first values in `HOUSE.*`. Details: `docs/design/HOUSING.md`.
- Coordinator decision (2026-12-11, under Asmax's "don't ask, work non stop", old-school): a character who owns or co-owns a house cannot be deleted, nor its account, until the house is passed on or turned back into its deed (MP-08h-06), or the co-owner leaves the co-owners at the sign. No standing house is ever left to a deleted character. Built in MP-08h-03 (`server/src/characters/service.ts remove`, `server/src/accounts/routes.ts`).

## Gold sinks online (owner, 2026-12-12)
Told online sinks took back only about 6.5 % of new gold, Asmax answered, word for word: "Ok fucking smash it. What's next".
- Taken as: strengthen the sinks the old-school way with what exists, no new big systems; D-03 purses, `SF.GEAR_SELL`, trainers, loot and shop prices unchanged.
- Every keeper who works a craft mends kit for gold, offline and online (`SF.NPC_REPAIR`: condition missing × 0.5 % of the shop price a point, at least 2 gold; the `repair` sink).
- The economy sim plays warriors, archers and mages with wear, repairs and house deeds by default. Target: recurring sinks take back 25–40 % of new gold; measured 25–33 % (34.7 % / 30.4 % with deeds). Details and the next levers: `docs/design/GOLD_SINKS.md`.

## Houses: three playtest calls (2026-12-13)
The online playtest of v0.287 raised three calls; the owner's standing rule is to take the recommended option, so these stand until he says otherwise:
- An architect's deed (and a vendor contract) is paid from the backpack, then the bank (`economy.ts buyDeed`), as the lock change already was.
- A fallen house's ruins lie for an hour (`SF_HOUSING.RUINS_LIFE_S` 3600), also through a restart.
- When a house changes hands (gift, sale), a name that is still the default ("Halden's timber cottage") takes the new owner's; a chosen name stays (`SF_HOUSING.nameAfter`).

## Ideas from after the old era, under our own names (2026-12-13)
The second sandbox audit (`docs/design/SANDBOX_AUDIT_2.md` §6, question 1) asked whether ideas from after the era may be built. The
recommended answer was taken under the owner's go-ahead ("Lfg", 2026-12-13, with his standing rule to take the recommended option):
- **Yes, under our own names.** Post-era ideas (crafting work orders, blood altars) may be built when they deepen crafting or group play
  without breaking full loot or Weapon System V1.1. They never take the other game's names or wording: no "Bulk Order Deed", "BOD",
  "Champion Spawn" or the like, in code, data, docs or text a player sees.
- First built: **work orders** (SBX-3, `src/workorders.js` `SF.WORK`, `docs/design/WORK_ORDERS.md`). Pay comes out of the keeper's
  purse (D-03, at most 1,000 gold an order online and 600 offline, so a fresh purse pays it; raised from 600 on 2027-01-01, Asmax: "Yes for smith"); rewards are materials, fine tools and rare
  dyes, never a stat or a fighting bonus.

## Bounties only on reds (2026-12-13)
The second sandbox audit (`docs/design/SANDBOX_AUDIT_2.md`, SBX-4) recommended that player bounties may only be placed on red (murderer) characters. Asked to build SBX-4, Asmax answered, word for word: "Lfh" (go-ahead); the coordinator took the audit's recommended answer.
- A bounty may only be posted on a character who is a murderer and in the realm at that moment, and is paid only for a killing blow while the target is still red, never to a character of the target's own account (`SF.CONTRACT`, `docs/design/CONTRACTS.md`).
- Contracts and bounties hold their reward in escrow at the bank; the 5 % posting fee (at least 10 gold) is a gold sink.

## Stealing from players: open to everyone (owner, 2026-12-13)
Asked (sandbox audit 2, `docs/design/SANDBOX_AUDIT_2.md`, open call 3) whether only thieves' guild members may steal from other players, as in the era, Asmax answered, word for word: "Kradzież bez żadnych gildii to sandbox." ("Stealing without any guilds is sandbox.")
- Every character may snoop and steal from other characters, offline and online, with no thieves' guild or any other membership. Never add a guild gate to stealing.
- The rest stays as built (`docs/server/THEFT.md`, `src/game.js` `stealStart`): Greenhands may not steal and nobody steals from a Greenhand; at most 10 stones, only the backpack's top level, never worn items, sub-containers or the bank; a thief caught in the act is revealed and, against a character or townsperson, commits a crime (grey for two minutes, guards and witnesses react: `docs/design/PVP_LAW.md`).
- A disguise kit (SBX-6) may still come later, as a tool, not a gate.

## Game name: Anniabreen Online (owner, 2026-12-14)
"Shardfall" clashed with an Ultima Online seasonal event (Shardfall, Autumn 2026) and two Steam strategy games launching in December 2026 (research: `/mnt/project-files/naming/shardfall-rename-research.md`). Asmax chose **Anniabreen Online** as the game's name ("Ok anniabren online"; the world is spelled Anniabreen).
- Every player-facing place says Anniabreen Online (page title, title screen, menus, online screens, wiki, launch page, save and account export file names, server log lines). The realm is still called Anniabreen.
- Town names Mynoc, Vespar, Moonglen and "Moongate" stay (owner decision 2026-12-14).
- Internal identifiers keep the old name so saves, accounts, the database and deploys keep working: localStorage keys (`shardfall.*`), the `SF.*` namespaces, the protocol header `X-Shardfall`, env vars, Fly app names, backup formats, and the build file names `Shardfall_vX.Y.html` (CI, `pages.yml`, `shared/release.js`, `server/src/app.ts` and the merge scripts all match that pattern). Rename those only in a separate, tested change with a migration.
- The GitHub repository and organisation names are the owner's to change. Saves from before the rename must keep loading: `tests/rename-smoke/run.py NEW.html OLD.html` checks it.

## Launch page pitch: spiritual successor to Ultima Online (owner, 2026-12-14)
Asmax: the website must say much more clearly that the game is the spiritual successor to UO ("FULL LOOT PVP SANDBOX ETC"). The launch page may name Ultima Online and UO as a descriptive, nominative reference, and carries a footer saying the game is independent and not affiliated with EA or Broadside. Still banned everywhere: UO logos, art, screenshots, place, faction and creature names, and any implied endorsement. `tests/check-site.py` allows only the descriptive name and bans the rest. Claims on the page cover only features that are in `main`.

## No refresh while bound (2026-12-14, taken under the standing rule, easy to change)
QA III (issue #506, QA-022) measured that a Paralyzing Bind or Wall of Paralysis cast on someone still bound refreshed the hold, so the
6 s control immunity never started: one GM mage held an unharmed Resisting Spells 0 target 15.65 s, two mages 35 s, four casters 58.5 of
60 s (`tools/combat/control_chain.ts`, 2,000 seeded fights per row). The thread asked Asmax on a decision card and recommended "Yes, no
refresh while bound"; the coordinator took that recommendation under Asmax's standing rule to take recommended options ("keep the UO
spirit"). If Asmax answers the card differently, his answer wins.
- A bind (spell or wall) on someone already bound does nothing (`bindCast` answers `held`, offline `bindActor` / the wall show
  "already bound"); the 6 s immunity follows the first bind however many casters take part. Longest hold now 2.0 s (3.0 s with a
  Paralyzing Blow), at any group size.
- Unchanged: a wound breaks a bind and starts the immunity; a Paralyzing Blow keeps its own diminishing returns; a rooted player can
  still cast, Blink Step included. To undo: restore the refresh in `server/src/world/magic.ts` `bindCast` and `src/magic.js` `bindActor` / `fieldTick`.

## The official website (owner brief, 2026-12-14)
Asmax's "official website master project" brief (project thread "Build the official Anniabreen Online website"; plan in
`docs/website/`). Rules it sets for every website and wiki change:
- Public release message: **Coming soon™** (owner, 2026-12-18: "Maybe comming soon (tm)", replacing *Coming December 2026*; launch moved past December to build the community first). No exact date is invented, and the version never becomes 1.0 for it.
- **No working public Play button** before the owner explicitly approves launch. A Play button, if shown, is visibly disabled and
  reads "Coming soon™". The development and QA entry points (the Pages game build, `Shardfall_vX.Y.html`, `?dev` flags,
  the local server, the test suites) keep working. The release gate defaults to closed.
- Never advertise unfinished features as playable: mark each claim playable (offline), online and verified, in testing, or coming
  soon. No fake player counts, reviews, awards, screenshots, server-status indicators, links or dates; no invented pricing,
  monetisation, capacity or commercial policy.
- Screenshots are genuine game output. Staged scenes (GM, development fixtures) are labelled where it matters; GM-spawned NPCs are
  never shown as players. Every published screenshot has a record of build, method, place and whether it is staged.
- Existing game art is the primary asset library; Ludo only through a priced batch the owner approves.
- Lore: new canon is flagged for owner review before it is published; story is always optional.
- The wiki is the definitive player encyclopedia: every gameplay claim traceable to code, a spec or verified behaviour; nothing
  about GM commands, passwords, private APIs or exploitable weaknesses.

## Website at the domain root, offline build at /play/ (owner, 2026-12-17)

- Asmax, 2026-12-17: "im wondering just domain should be main page and /launch to play. its weird way around". The website is the
  home page of https://anniabreen.com/; the offline single-player build moves to `/play/` (the coordinator chose `/play/` as
  the clear name). Old `/launch/…` addresses and the old root game file redirect (`tools/site/root_files.js`). The online
  realm's Play button stays behind the release gate; a clearly labelled link to the offline test build is allowed until launch
  day (`site/content/release.json` "offline", checked by `tests/check-site.py`).
- Asmax, 2026-12-17: "Right now we have to protect the game. Make fix that noone is able to play it, cause i want to show
  website to people." The published game at `/play/` is locked behind a tester password: Pages publishes it only encrypted
  (`tools/site/lock_game.js`, AES-GCM, key from the password by PBKDF2) and the password lives only in the repository secret
  `PLAY_PASSWORD`, never in the repository or a PR. Without the secret no game is published. The site shows no offline button
  while the lock is on. This closes the website only: the repository is public and holds the built game file.
- Asmax, 2026-12-17 ("Aberdoom"): every new character starts in Abeerdoom; the start-town choice leaves the creator. Site and wiki
  say so. The server ignores any town a client sends and creates every character in Abeerdoom (`START_TOWN`, default
  `abeerdoom`; only the server test suite may set `chosen`). Existing characters keep where they are.

## Marketing (owner brief, 2026-12-16)
Asmax's "Anniabreen Online — Marketing Masterplan" brief (project thread "Build the pre-launch marketing machine"; plans in
`marketing/`). Rules it sets for every video, post, press text and outreach message:
- Central message: **"Remember when MMORPGs were worlds, not theme parks?"** Release message stays *Coming soon™*.
- Verify every advertised feature against the repository and mark it implemented, experimental or planned
  (`marketing/FEATURE_TRUTH.md`).
- No fake gameplay; no AI-generated cinematic footage presented as gameplay; no invented player populations; no footage of
  features that do not exist; no generic AI marketing language; no art or branding copied from other games; no misleading
  release promises. The game itself is the main marketing asset.
- Reels (owner, 2026-12-23, `marketing/REELS_PROMPT.md`): one human story each, hook first, painted opening plus real gameplay.
  The painted openings may be animated with AI; they stay plainly painted, are never presented as gameplay, and carry the
  platform's AI label. Captions and descriptions carry no web address on any platform ("Link in bio"); the end card keeps it.
- GM tools may stage scenes, but staged footage is never presented as a real player encounter.
- Show variety: characters, armour types, material colours, weapons, cities, forests, dungeons, boats; avoid repetitive
  footage and heavy camera effects.
- No spam, no fake accounts, no automated promotional comments; we take part as the developers. Nothing is posted or sent to a
  community or creator without the owner's approval.

## Trade between towns pays, modestly (owner, 2026-12-14)
The #492 final review found that buying goods in one town and selling them in another never made a profit (0 of 290,245 routes in
the 30-day sandbox sim). The coordinator recommended tuning it so a few routes pay a modest profit, like the classic trader's life;
Asmax answered, word for word: "Yes make town trades t?profitable".
- A few **trade goods** (`SF_TOWNTRADE.CARGO`, `shared/towntrade.js`; `docs/design/TOWN_TRADE.md` "Trade goods") are sold only by one
  keeper of the town that makes them and paid well only in the towns that want them; each crate sold lowers what that town pays for
  the next, and the want recovers slowly. Plain shop goods keep the SBX-5 rule: no shop-to-shop route pays.
- Targets: some routes pay (23 now); the best run one trader can keep up pays about as much as an ordinary hour of other gold-making
  and stays under 3,000 gold an hour (a hunter makes about 3,300); the whole realm's trade profit is bounded however many trade (the
  towns' recovering want and the home shelves' restock, about 12,800 gold an hour at most) and every keeper pays only from its purse
  (D-03); recurring gold sinks stay inside 25–40 % of new gold. Offline and online identical.
- Proof on every change to the numbers: `node --import tsx tools/economy/trade_routes.ts` (exit 0) and the 30-day
  `npm run test:economy -- --sandbox`. Raising what a town pays, the shelf, or the recovery beyond these targets needs the owner.

## Online only from launch, and easy sign-up (owner, 2026-12-16)

- 2026-12-16 22:25 UTC: "Ok, can we implement google login etc? for easy account making. And from now on, once public server is
  up - no more singeplayer." **From launch the public realm is the only way to play.** The production realm runs with
  `ONLINE_ONLY=true` (`server/deploy/fly.production.toml`), so the page it serves offers Play Online only; the launch-day site
  change sends every Play link to the realm and stops publishing the offline game on GitHub Pages. The offline build stays in
  the repository for tests, CI and trailer capture. Sign-up: email, Google and Discord (Apple needs a paid developer account;
  off unless the owner asks).
- 2027-01-01 22:48 UTC: "Can we delete single player? Maybe people play that and we not tracking". **The public test realm
  (test.anniabreen.com) is online only too** (`ONLINE_ONLY=true` in `server/deploy/fly.staging.toml`): no public page offers a
  game alone, and a server that does not answer says "try again". A character played alone stays saved in its browser, and
  the title says so. The offline code stays for tests, simulations and trailer capture; the password-locked test build at
  /play/ stays for testers.

## Hosting and repository (owner, 2026-12-14 and 2026-12-15)

- 2026-12-14 21:31 UTC, after seeing the private-repository cost (about €200 a month of CI minutes): "Wtf why so expensive
  private. I think we stay like that." **The repository stays public.** A full-history secret scan found no real secrets;
  every pull request is scanned for them (`.github/workflows/secrets.yml`).
- 2026-12-15 03:11 UTC: "60 is ok. Now step by step instruction." He approved the public setup at about €60 a month with VAT,
  then the double-check lowered it to about €39 by using Brevo's free email plan: domain `anniabreen.com` at Cloudflare;
  Cloudflare Free in front of the site and the realm (orange cloud, with `CF_ORIGIN_SECRET`); Fly.io Frankfurt, one 1 GB
  Machine; Supabase Pro in Frankfurt (staging in a separate Free organisation); Brevo free SMTP; the website, wiki and
  offline game stay on GitHub Pages under the domain. The owner does every sign-up and payment himself; Claude never buys,
  signs up or enters payment details. Steps: `docs/server/LAUNCH.md`.

## Crafting is a main pillar: Crafting Master Plan V2.0 (owner, 2026-12-16)
Asmax's brief "Annia Breen Online — Crafting, Production & Player Economy — Master Plan V2.0" (project thread, 2026-12-16) binds
as written. Its home in the repository is `docs/design/CRAFTING_MASTERPLAN_V2.md` (principles, documents, stages CRAFT-01..23,
dependency graph) with live status in `docs/design/CRAFTING_TRACKER.md`. In short: a non-combat career must pay; NPC merchants
are a safety net, not the competitor; every manufactured product supports Exceptional quality and every appropriate one a material;
every ordinary tool has a player route; properties survive every transfer; the server is authoritative; no minigames, energy,
daily profession quests, profession classes, soulbinding or buff stacking; no recursive quality; original art only; depth over
catalogue size. Recipe, item and price changes regenerate `docs/crafting/manifests/` with `node tools/crafting/registry.js`.

## PvP rules before launch (owner, 2026-12-17, PL-05 audit O-02 and O-03)

Asmax, word for word: "You should be able to escape through moongate. Otherwise moongates can be spawn killed non stop. Yeah green hand cant interract with criminals and murderers. Should be prompt if you want to do it u have to say I WANT TO REVOKE MY GREENHAND STATUS twice"

- **Moongates and gates stay open in a fight.** No PvP travel lock on the public moongates, a Rune Gate or Rune Recall, offline or online. Boats and ferries still refuse a traveller fresh from a fight (`VOYAGE.IN_COMBAT`, unchanged). Rooted (Paralyzing Bind), too heavy, a ghost, or carrying a banner-war standard still refuse travel. The Rune Recall text no longer promises a travel lock.
- **A Greenhand cannot help criminals or murderers** (grey or red), offline and online: no heal, cure, boon, ward, Night Sight, veil, bandage or return to life on them (a friendly area spell passes over them), and no trade window or party with them either way. The refusal is the prompt: "To do it you must give up your Greenhand status for good: say "I WANT TO REVOKE MY GREENHAND STATUS" twice." Rules in `shared/greenhand.js` (`aidRefusal`, `dealRefusal`).
- **Nor their pets** (owner, 2026-12-17 17:06 UTC, decision card from gameplay audit III: "Yes, same rule as for players"): a Greenhand's heal, cure, boon, ward, Night Sight or veil at a grey or red owner's pet is refused with the same prompt and stays held, and Circle of Cure / Circle of Protection pass over those pets. A Greenhand's own pets and an innocent's pets are helped as before. Server `World.ghAidPet` (`server/src/world/world.ts`); offline there are no other players' pets.
- **Revoking:** say "I WANT TO REVOKE MY GREENHAND STATUS" twice within 30 seconds (any case). It is gone for good. The old line no longer works.

## NPC shops are a safety net: Poor goods, player-only plate, prices from inputs (owner, 2026-12-16)
Asmax pressed "Yes, all three (recommended)" (2026-12-16 21:45 UTC) on the three calls in `docs/design/PLAYER_ECONOMY_ARCHITECTURE.md`
section 7: (1) weapons, armour, clothes and work tools that NPC shops sell are Poor and shop-made (`EQ.QUALITY.low`, iron where
metal; a Poor work tool has 75 uses); (2) plate armour and great weapons leave NPC shops (keep the chain coif, ringmail, leather,
studded, the bascinet, shields and the simple weapons); (3) a crafted good's list price is derived from its recipe inputs and no shop
pays more for a crafted good than its materials cost a grandmaster. Built in CRAFT-16a (`src/pricing.js`; checked by
`node tools/crafting/registry.js --gate`). Items players already own are never changed.

**Goods under a coin each are bought by the lot (owner, 2026-12-17, gameplay audit GP-01).** Asmax chose "Shops pay per lot" on
the GP-01 card: a good that costs a grandmaster under a coin to make (bandages, cloth, lockpicks, nails) is no longer paid a whole
coin each; a shop pays `SF.LOT_RATE` a unit (its cap share of the GM input cost), the lot rounded down, and does not buy a lot worth
under a coin. Shops still buy bandages. `src/pricing.js` (`SF.lotGold`), game and server; `tests/server/unit/lot-pricing.test.ts`.

## Riding (owner, 2026-12-17)

The horse is drawn at real proportions beside a person (about 1.6 m at the withers, the rider mounted about 1.3 times a standing figure). A mounted rider sits a proper riding seat, legs down the horse's sides with the far leg hidden by its body, and horse and rider both move in walk and gallop cycles. These are Blender renders; never scale sprites or draw limbs in code to fake them.

## Paper dolls: the painted figure, for everyone (owner, 2026-12-16)

Owner, on the creator's painted paperdoll: "paperdoll here is perfect but we dont have this paperdoll in game with all armors", and with a classic paperdoll as a layout reference only: "we should dbl click other characters or npc and same thing should be visible". So the Character window shows the painted creation figure wearing the worn gear (`src/paperdoll.js`, layers in `src/paperdoll-art.js`), and double-clicking another player or an NPC in peace opens the same painted paper doll with their worn gear, offline and online. Weapons are shown too (owner: "i accept anyway we need that"). Layout reference only: never another game's art or names.

## Dry-docking after a deck fight (owner, 2026-12-17)

Asked whether an emptied body on a ship's deck should stop blocking dry-docking (gameplay audit II, #641: 0 of 36 ships could dock after deck fights), the owner chose "Empty bodies don't block": an emptied, looted body on deck no longer blocks dry-docking and is set down on the shore by the plank; a body or pile that still holds items keeps blocking, so nothing on deck vanishes with the ship (`World.shipDock`).

## Public launch: proof before opening (owner, 2026-12-16 and 2026-12-17)

Public Launch Masterplan V1.0 (owner brief, 2026-12-16): the objective is a stable, secure, professionally operated realm, not
more features. `docs/launch/` holds the plan, tracker, release gates, risks and go/no-go. No gate passes without evidence;
emulation never certifies hardware; an in-process run never certifies hosted capacity; launch never happens without the owner's
explicit go; never sacrifice player data integrity to meet a date. Optional content (continents, cities, dungeons, castles,
professions, big art overhauls) waits until after launch unless a defect makes it release-critical.

Launch capacity (owner, 2026-12-17): "server needs to be ready for at least 100 players. maybe more". The capacity gate is 100
concurrent players with measured headroom to about 200, on the production machine size.

Private server repository (owner, 2026-12-17): not before launch. The history is already public; instead a second attacker-style
audit runs on the release candidate and the server logs suspicious activity with thresholds held in secret configuration.

Cloudflare Access (owner, 2026-12-17, "yes"): `anniabreen.com/play` (the offline test build) sits behind Cloudflare Access with
an email one-time PIN and an allow-list he chooses, after the site records go orange cloud (`docs/launch/OWNER_STEPS.md` 4b).

Production machine size (owner, 2026-12-17, "OKOK!" to the priced proposal): production runs on Fly **performance-1x, 2 GB**
(a dedicated core, about $33–38 a month) instead of shared-cpu-1x, because the shared CPU's 6.25 % baseline runs out under 25–100
players (`docs/launch/RISK_REGISTER.md` LR-01). `server/deploy/fly.production.toml` changes at the production setup step with
him. Staging stays small and is resized to performance-1x only for load tests (billed per second).

## Macroing is allowed; bot flags are watch-only (owner, 2026-12-18)

Asmax, word for word: "Well uo never banned for mafroing"

- Macroing, unattended or not, is not against the rules, as in classic UO. Each action stays paced only by its own server cooldown
  (`SK.POLICY.antiMacro` false).
- The `machine_cadence` and `marathon` suspicious-activity flags (`server/src/gm/watch.ts`, docs/security/ANTICHEAT_2026-12-18.md) are
  information for Game Masters only: never a reason to sanction by themselves, never an automatic action. A GM acts only on a real
  rule break they find while looking (for example a hacked client, a dupe, or harassment).

## Macroing allowed; ground banks in 8 m squares (owner, 2026-12-18)

Owner, 2026-12-18 15:16 UTC: "Well uo never banned for mafroing" (macroing is allowed, as it was in the old game), then "We should
make 8x8", "8x8 uo read about this" and "I know it came from design itself." So the land is cut into 8 m squares and each square
holds one shared bank of ore, one of wood and one of fish, on top of every node's own stock: every face, tree or stretch of water in a
square draws on it, a dry square refuses until its timer (started by the first take of the cycle) brings it back full, and a
gatherer, or a macro, has to move at least 8 m to fresh ground. Offline and online alike (`SF.BANK`, src/rules.js); online the
busy-ground speed-up (PR #707) applies to the banks too. Forage and the townsfolk draw on no bank. Design and numbers:
`docs/design/GROUND_BANKS.md`.

## 8x8 gain squares and the keen hour (owner, 2026-12-18)

The owner, on macroing and the old game's "8x8": "Well uo never banned for mafroing", "8x8 uo read about this.", "8x8 was something else skill gain on boat?", "Not only this that wasn't reason", "Deep research it was guaranteed gain once u have one gain and follow 8x8". Shown the research (the old anti-macro rule of limited gains per small square of land, and the daily hour of faster gains that made "gain, move 8 tiles, gain again" the classic way to train, easiest on a boat), the owner chose "Yes, power hour too".

So: macroing stays allowed. A skill over 10.0 gains at most 3 times in one 8 m square in 5 minutes, then that skill learns nothing more in that square until the oldest gain is 5 minutes old; walking or sailing to another square teaches again (a ship's deck carries its people through the squares). Weapon skills, Tactics, Parrying and the crafts are never limited, nor anyone the game cannot place. Each character's first hour of play each day (the keen hour; offline the local day, online the realm's UTC day) triples the chance of a gain, never its size. Neither is saved: the save format is unchanged. Rules `SF.SK.MACRO` and `SF.SK.POWER` in `src/skills.js`; design `docs/design/GAIN_SQUARES.md`.

## Rare-coloured animals (owner, 2026-12-19)

The owner, testing a tamer: "we should add some rare colours of animal, very small chance to spawn after kill. Like sick colored horse or other animal, could be good for trade", and "No its not pokemon, rare spawn".

So: a respawn of a tameable animal comes in a rare coat one time in a thousand (`SF_RAREHUES.CHANCE`, `shared/rarehues.js`), from a few original coats per kind; it is named for its coat and keeps it for life (taming, stables, riding, bonding, trade). It is cosmetic only: never a stat, loot or price change, and never a catalogue or collection mechanic. Game Masters may raise one as an event prize. Design `docs/design/RARE_HUES.md`.

The owner, same night: "Make grade of rare horses. Make horse half transparent ultra rare etc." So rare coats come in three grades (rare 80 %, very rare 18 %, ultra rare 2 % of rare respawns, about 1 in 50,000 respawns); the ultra-rare coat is **spectral**, drawn half see-through, open to every tameable kind. Still cosmetic only.

## Pet deeds and pet quality (owner, 2026-12-19)

The owner: "A potem sprzedaz, rozmowa dwoch graczy i przekazanie deed na horse... Wlasnie, mamy deed na horse?"; "a jak sprawdzisz deed na konia czy kazde inne zwierze powinien powiedziec jakie ma staty i skille. Skoro staty rosna tylko o 20% max, powinne byc mozliwosc szukania zwierzaka z wyzszymi statami przez animal lore. Ordinary, weak, etc, z 8 roznych. a b rzadki legendary."; "Tak ale te weak do legendary to oczywiscie skille wyjsciowe ktore mozna potem podniesc o 20%".

So: a stablemaster writes a tradeable pet deed for a stabled pet, and any stable gives the animal back to whoever holds it. Every tameable animal is born to one of eight grades (Weak to Legendary) that set a tamed pet's starting numbers, and training adds up to 20 % on top. Animal Lore and the deed show the grade and the numbers. The numbers and the calls taken while the owner slept are in `docs/design/PET_QUALITY.md` and `docs/design/PET_DEEDS.md`.

## Action bars, Space and double-click (owner, 2026-12-19)

The owner: "we need more action bars", "Like in Wow, u can choose one two three, horizontal or vertical", "In bar settings u can choose which one and what pacing and what size", "then move around"; "Space is current skills chosen on bar, not only attack."; "And double click to attack must work, double click to loot, double click to talk etc."

So: besides the main bar there are up to three more bars of twelve (bars 2 to 4), each shown or hidden, horizontal or vertical, with its own size and spacing, and every bar can be moved anywhere (Move bars). Their slots are kept with the character like the main bar's; their keys start unbound. Space uses the bar action that is waiting for its target on the current selection, and is Attack otherwise. A double-click on the world attacks a creature, talks to a person beside you (further away: their paper doll), attacks a person in war mode (the law asks first for an innocent) and opens remains; in the backpack it uses food, potions and bandages. A single click is unchanged.

## Every item can lie on the ground; rare finds (owner, 2026-12-19)

Owner, 2026-12-19 01:16 UTC, word for word: "Ok jeszcze jedna rzecz, w UO mozna bylo wszystko wszedzie klasc i zostawalo. Musimy
zrobic tak samo, kazdy item powinien moc lezec na ziemi. W takiej formie jak jest w backpack. Czaisz? I tam byly super rare spawny
roznych rzeczy jak kosz z owocami itp. Wyedukuj sie i tez to chce xD"

So: every dropped item lies on the ground by itself, drawn as its backpack icon, for one hour (inside a house too unless locked
down), and anyone may pick it up; heaps such as bodies and ruins keep their bag. Decoration rares (a fruit basket and five more)
turn up on their own at fixed spots in towns and dungeons, one at a time, with waits of days. Rules `SF.GROUND` (src/rules.js) and
`SF.RARES.FINDS` / `SPOTS` / `SPAWN` (src/furniture.js); design `docs/design/GROUND_ITEMS.md`. The owner was asleep: the calls taken
are listed there.

## Rare drops are prestige, never power (owner, 2026-12-19)

Owner, 2026-12-19 01:30 UTC (Polish, in short): plan a big set of rare drops; "not drops that conquer the world" but many house
decorations, clothes the tailor cannot make, and splendid cloaks; cloaks were an important part of the old game; people must keep
farming, so some items are super rare, some ultra rare, some only rare; different spawns, different monsters, different NPCs,
different drops. So rares carry no stat or power, are never made or sold by a keeper, and come in three tiers (rare, very rare,
ultra rare) from per-family, per-region, per-NPC and per-dungeon-depth tables. Plan and the calls taken while the owner was away:
`docs/design/RARE_DROPS_PLAN.md`.

## The clothing bless deed (owner, 2026-12-23)

Owner's words: "Add tradable clothing bless deed to very rare drops." One deed, one piece of clothing, which then stays with its owner at
death. It is the one rare that does something, and it stays inside the rule above: clothing only, never armour, weapons, jewellery or clothes
that hold a spell. The details (it stays blessed when traded, thieves cannot take it, the deed itself can be looted) are calls the owner may
change: `docs/design/BLESS_DEED.md`.

## Corpses lie down with blood (owner, 2026-12-19)

Asmax: "Corpses should be bloody sprite on the ground, with blood" and "EVERY SINGLE DEAD STUFF MUST BE LYING DOWN". Every corpse is the body itself on the ground: a person (player, NPC, adventurer, human enemy) is the last frame of their own Death clip on the hero3d sheets in the look and gear they died in, a creature is the last frame of its own Death sheet, and every body lies in a pool of blood (six Blender pools, `src/blood-art.js`, `tools/art-pipeline/blender/blood_decals.py` and `pack_blood.py`). The Reduced gore option draws the same pools as dark water. Never a standing sprite or a drawn-in-code figure for a corpse. Loot, the 90 s rights and decay are unchanged. `src/corpses.js`, `tests/corpse-smoke/run.py`. Open follow-up: online person bodies carry no look in the ground row, so they lie in a plain outfit until the server sends one.

## Busy-realm send pacing (owner, 2026-12-19)

Decision card "Send movement updates 10 times a second instead of 20 when the realm is busy?", answered **"Yes, only above 100
players"**. With 100 or more connections, movement-only updates go out every second tick (`SEND_PACE.busyAt` in
`server/src/realtime/gateway.ts`); fights, speech, enters and leaves, and replies still go at once; below 100 players every tick is
sent as before. Do not lower the threshold or pace other messages without the owner.

## Pet balance for launch (owner, 2026-12-23)

Owner's words: "Pets has to be balanced but good too. Balance yourself." Working aim: a tamer's best pack is one of the strongest
ways to hunt, about 20 to 40 % ahead of a well-armed grandmaster warrior, and on par in player fights; change control slots before
any pet's strength; nobody loses a pet they have. Slots are `SK.PET_SLOTS` (`src/skills.js`); against a character every pet sent
strikes and the pack shares the damage of its hardest hitter (`petShare`, server). Numbers and method: `docs/combat/PET_BALANCE.md`.

## Random camps are on (owner, 2026-12-23)

Asked whether to turn on the random camps, robbed carts and random loot, Asmax answered **"Yes do camps."** The online server founds
random camps by default (`WILD_CAMPS`, `docs/design/RANDOM_CAMPS.md`); `WILD_CAMPS=off` takes them down. That answer named the camps
only; the carts and the rare finds got their own yes the same day (below).

## Outlaws never sell what they stole (owner, 2026-12-23)

Asked whether an outlaw may ever sell an item it took from a player, the owner answered: "No outlaws not selling items". The outlaw
carries it until it dies, and then it lies on its body (`docs/server/NPC_CUSTODY.md`, behind `NPC_CUSTODY`, off by default).

## Dragons before launch (owner, 2026-12-23)

"Do dragons but we do them prelaunch." Three breeds (moor drake, cinder dragon, rime dragon) are built before launch; the rest of the
plan for missing features still waits for the owner's word. On their look he said "Wait for ludo": the model comes from Ludo from 28
December, at most 15 credits, and Blender on his PC does the movements. Wild dragons stay switched off (`DRAGONS`) until the real art is
in. Rules, numbers and what is left: `docs/design/DRAGONS.md`.

## Moving water, new music and furniture from free sources (owner, 2026-12-23)

After the samples of the moving water and two pieces of music written with a free tool, the owner wrote: "everything is amaazing accept
and work like this!! and redo". The water replaces the painted shore foam (`src/water.js`, `docs/art/WATER_V1.md`); the soundtrack is
redone in the style of the two pieces, all original; furniture may use the free (CC0) Fantasy Props MegaKit, rendered in our own camera and light.

Later the same day, after a picture of one furnished room: "Furniture amazing. Keep smashing new graphics." The homes and inns are
furnished with it (`src/homefurnish.js`, `docs/art/HOME_KIT_V1.md`), and so are shops, workshops, temples and the castle.
The same words carried on into the dungeons: each of the six has its own furniture and debris (docs/art/DUNGEON_FURNISHING_V1.md), pictures only,
nothing that could hide a creature, chest or lever, and nothing that looks usable but is not.

## New ground and building textures (owner, 2026-12-23)

Shown today's look beside four sources (Poly Haven, ambientCG, Material Maker, tgen), the owner picked the mix: Poly Haven grass, dirt,
cobbles and slate roofs, ambientCG granite walls, our own Material Maker stone floor (`docs/art/ENVKIT_TEXTURES_V2.md`).

## Dungeon stone (owner, 2026-12-23: "Keep smashing new graphics")

Each dungeon keeps its own floor, wall and stair art (kit `dungeon-v1`, `docs/art/DUNGEON_TEXTURES_V1.md`), made from the same free sources as
the town textures. Floors stay dark and low in contrast so creatures, levers, chests and loot stand out. No Ludo credits.

## Robbed carts and rare finds are on (owner, 2026-12-23)

Asked "Turn on robbed carts on the roads and random rare finds? I'd say yes to both", Asmax answered **"All yes."** So by default:

- a robbery on the cart road leaves its wreck and tracks (`ROAD_AFTERMATH`, `docs/server/ROAD_AFTERMATH.md`); `ROAD_AFTERMATH=off` stops it;
- rare finds drop by the tiered roll (`SF.RARES.DROPS.ON`, `docs/design/RARE_DROPS_PLAN.md` §11), online and offline.

The question did not name hurt travellers (`ROAD_RESCUE`), travellers' warnings (`ROAD_WITNESS`), outlaws keeping what they take
(`NPC_CUSTODY`) or the busy respawn (`BUSY_RESPAWN`): they stay off until Asmax says.

## Attack spells against creatures (2026-12-23, the coordinator's choice for the owner to change)

A player's attack spell does double damage to a wild creature (`MG.VS_CREATURE`, src/magery.js), after resist and focus. Players, townsfolk, guards, pets and summons take it as before; Earthshaker is never doubled.

## A dispatch is dated the day it goes live (owner, 2026-12-23)

"More from the Forge" was written on 19 December and went live on 23 December, but the website and the Discord post said the 19th.
The owner: "Royal dispatch is great but date is wrong". From now on a Royal Dispatch and its Discord posts carry the day they went
live, never the day they were drafted: the website and `#dev-log` date a dispatch by the day its file landed on `main`
(`tools/site/news_date.js`), announcements fill `{date}` when they are posted, and header art carries no date
(`site/admin/README.md`, `marketing/DISCORD.md`).

## Support address and closed-beta age (owner, 2026-12-23)

The public contact address in the rules, privacy policy, terms and support page is **support@anniabreen.com** (Cloudflare Email
Routing to the game's mailbox). The closed beta is for players aged 16 or older; the minimum age at launch is not decided yet.

## Who is named as responsible (owner, 2026-12-23)

The rules, privacy and terms pages name the company as responsible, never the owner personally: no personal name or personal
e-mail address on them.
## Closed beta with one shared code (owner, 2026-12-23; code dropped 2026-12-24, see below)

"And create account with code", "Like I send one same code to everyone." The closed beta on the test realm takes new accounts only with one
code, the same for everyone; 16 or older; characters are wiped before launch. The code is a server secret and never goes into the
repository, an issue or a pull request. `docs/server/BETA_CODE.md`.

## Drag to the toolbars (owner, 2026-12-23)

"Need drag and drop items and skills squares too to toolbars as extra option". Skills have a square in the Skills window; squares, rows,
spells, pet orders and items drag onto any slot of any bar, with mouse or finger (`src/touchui.js`). It is an extra way: tapping, long
press and Add to bar stay. A drag only writes the shortcut; nothing is used or moved.

## Phone play (owner, 2026-12-23)

"Menu for talking etc is way too big for mobile. No need for that. Should be one bar name talk that's it." On phones the
target window is one slim bar, and nothing covers what somebody is saying. Walking by touch works while a window is open.
The paper doll has no "New art" button (the painted doll is the only look) and no weather is drawn inside buildings.
The skill gain sound plays only when a skill passes a full ten (10, 20 … 100); ordinary gains stay silent (owner, 2026-12-24).
A second finger must work on every button while the first walks (owner, 2026-12-24).
STR, DEX and INT are shown in the Gear window itself, not only under Details (owner, 2026-12-24).

## Website video and pictures (owner, 2026-12-24)

"Update webdite with our viral video on top. Then screenshots are outdated use the new ones and delete old ones. They could go to
archive for now." The beta reel ("You got into the beta") sits at the top of the home page (click to play, never autoplay). The site
shows only pictures taken in the current look; the older ones are kept in `docs/archive/website-media-2026-12-24/`.
- House looks take crafters' deeds (owner, 2026-12-24: "To change color you need deed made by crafter", "Make it good not too hard but not too easy. Crafters need work"; `docs/design/HOUSE_LOOKS.md`): every new look on a house uses up a deed made by a player's Carpentry, Tailoring, Tinkering or Blacksmithing (`src/lookdeeds.js`). No keeper ever sells or buys one, and there is no gold fee. Plain looks are for a practised crafter, the finest for a master.

## Work animations (owner, 2026-12-23)

Mining, chopping, fishing and smithing are animated (`tools/art-pipeline/build_work_moves.py`). Of the samples the owner said
"Hammering anvil komodo is shit. Better the other one." So never use the Kimodo hammering take at the anvil. The game uses the existing
war hammer swing there (the builder's reading of "the other one"; the Quaternius take was the other candidate).

## Two reagents at 1 gold (owner, 2026-12-24)

Nightshade and spider silk cost 1 gold instead of 3 (proposed 2026-12-23, confirmed by the owner 2026-12-24: "All yes"): the two reagents of Inflict Harm, so a new mage's kills roughly pay for them. Black pearl (5) and sulfurous ash (3) stay, because cutting all four took the recurring gold sinks under the 25 % floor in the economy simulation (21.9 %; with these two, 29.8 %). On the v0.334 build three 30-day runs gave 24.6, 27.3 and 31.2 % (seeds 1 to 3; seed 1 at the old prices: 27.4 %), so reagents should not get cheaper without another sink. `MG.REAGENT_PRICE`, `src/magery.js`.

## "Play now (test)" on the website (owner, 2026-12-23)

"Once all good next to discord let's do play now test", "Need to say join discord to get code". The home page shows a **Play now
(test)** button beside the Discord button, opening https://test.anniabreen.com/, with "Join Discord to get the code" (the invite
link) and that characters won't be kept. It goes live only once the owner says tonight's update is all good. This is the one
exception to the closed release gate and to "no public Play button": the gate stays closed, "Coming soon™" stays, and the code
is never in the repository or on the site. `site/content/release.json` "beta"; remove it to take the button down.

## Warband event (owner, 2026-12-24)

On the question of switching on the raiding warband: "Test server first". `WARBAND` is on for the test realm (`server/deploy/fly.staging.toml`)
and stays off everywhere else until the owner says so. `docs/design/WARBAND.md`.

## Beta with no code (owner, 2026-12-24)

"U know what fuck this password for beta." The closed beta's shared code is dropped: `BETA_CODE` = `open` on the realm. The 16+ and wipe
tick, e-mail confirmation and the account and online limits stay. This replaces the one-code rule below. `docs/server/BETA_CODE.md`.

- No player counter (owner, 2026-12-25: "We should delete this online player counter Ingame. Makes people run away."): players are never shown how many people are online or nearby, Greenhand guides included. Game Master tools and server monitoring keep the number.

## The owner's live page (owner, 2026-12-26)

"Can we check who is playing on what and make live webpage with simple password for me to check? Who where when from where etc." One page
on the realm, `/players`, for the owner alone: who is in the world, where, since when, playing or idle, quests, site, country and device,
and the day totals. Never an email or an address, never open without the password, never the password in the repository. Players still see
no numbers. `docs/server/LIVE_PAGE.md`.

## Guests may play before signing up (owner, 2026-12-25)

"Yes, guests can play first." One press puts a stranger in the online world; the guest character is deleted after 7 days unless they add
an email, and then the same character stays with everything on it. Guests must never be a way round bans, the beta places, the limits per
address or the 16+ tick. They take no beta place until they add an email. `docs/server/GUESTS.md`.

## What beta players keep (owner, 2026-12-25)

On "what should players keep after the wipe before launch?" the owner chose "Name, beta cape and title". Everyone who played the beta
keeps the names of the characters they played and gets a beta cape and a title at launch. No gold, no other items, no power. Who counts:
a confirmed e-mail address and a character that has been in the world; no minimum time. The list travels to the launch realm before its
doors open. The names were not limited further: an account has five character slots. `docs/server/BETA_KEEPSAKE.md`.

## Gear sets and restocking (owner, 2026-12-23 and 2026-12-26)

From the audit against the classic assistants the owner chose the helpers: gear sets and restocking from the bank ("All yes",
2026-12-23), and gave the go to build them on 2026-12-26 ("Ok"). One press puts on a saved set of your own exact pieces, or tops the
backpack up from the bank to the amounts on a list. Both are ordinary actions for keys, mouse, controller and phone. A set never works
within 10 seconds of a fight, never takes another item of the same kind, and online every piece and unit is checked by the server.
`docs/design/GEAR_SETS.md`.

## Macros (owner, 2026-12-26)

"Do macros." The owner was offered macros in the style of the classic assistants with one limit and took them: each key press runs one
step, the next press the next. No loops, no timers, no runs that go on by themselves, and the server must not be a way round it. A step
goes through the same checks as pressing its own button. `docs/design/MACROS.md`. This stands beside the ruling of 2026-12-18 that
macroing is allowed: it says what the game itself offers.

## Balance calls after the night bug hunt (owner, 2026-12-27)

"1 2 yes, 3 easier for now." (1) Changing weapons between blows must not
bring a slow weapon round sooner (`SF.swingEquip`, game and server). (2) Abeerdoom's guards really answer a cry from 120 m, though it makes
the capital safer. (3) The Winter Ledger's fourth chapter is easier for one person in iron chain; "for now", so it may be made harder again
(`docs/design/QUEST_DIFFICULTY.md`).

## The stolen royal letter (owner, 2026-12-27)

Asked what a new player's first real adventure after the king should be, the owner chose "The stolen royal letter": a thief outside the
gate with a letter and his own small loot; return it, sell it or keep it; optional, one new errand, no new land. The king sends newcomers
to it before their trade's first errand, as a suggestion. `docs/design/STOLEN_LETTER.md`.

## Gold and reagents for new mages (owner, 2026-12-31)

New mages ran out of money and reagents about 25 minutes in. Asked whether creatures near town should drop a little gold or black pearls
should get cheaper, the owner answered "Yeah more gold dropped." and "And mor reagents for all quests if u have magery." Built as: a
Greenhand's kill of a weak creature that carries coin leaves 6 to 12 more gold (`PURSE` in `shared/greenhand.js`), so no older character
can farm it; every quest also pays 10 black pearls and 10 nightshade with Magery 30 or more (`SF.QUEST_REAG` in `src/rules.js`), once
each. Shop prices of reagents stay as they are. The amounts and the limits were chosen by the builder, not the owner.

2027-01-02, the coordinator's call while the owner was away, and easy to change: a mage's first eight errands also pay 100 gold more each
(`SF.QUEST_MAGE_GOLD` in `src/rules.js`), because reagents still ran out for good about minute 47. At most 800 gold for a character.

## A breath after being restored (coordinator, 2027-01-02)

Not yet the owner's word: creatures and outlaws leave whoever was just restored at a shrine or by a healer alone for 8 seconds
(`SPARE_S` in `shared/greenhand.js`). An attack by them or their pet, a spell that fights, a theft or a provocation ends it at once.
Players are not held back. `docs/design/GREENHAND.md`.

## Taming pace (owner, 2026-12-27)

At 50.3 Animal Taming the owner wrote: "100x taking to 53 would discourage people." Shown the measured numbers before and after, the
owner chose "Yes, merge it as built": taming gains ×3 up to 60 real skill, easing to ×1.5 at 100 (`SF.SK.GAIN.ease`); herds of quiet
animals near the towns (`HERDS` in `src/wilds.js`); a beast that comes at you on sight can be tamed unless it was struck in the last
10 s. Taming minimums, success chances and the number of strong beasts stay as they are. `docs/design/TAMING_PACE.md`.
