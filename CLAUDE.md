# Shardfall (game name: Anniabreen Online)

@AGENTS.md

The browser game is assembled from src/ using build.sh. Consult README.md for the current build and test entry points. Fetch the assigned feature branch before integrating new assets. The bestiary handoff lives at assets/bestiary/v1/README.md.

Long reference material lives in docs/ and is linked below: [docs/STANDING_DECISIONS.md](docs/STANDING_DECISIONS.md) (the owner's decisions word for word), [docs/AUTOMERGE.md](docs/AUTOMERGE.md) (the merge queue), [docs/AI_TEAM_ROUTING.md](docs/AI_TEAM_ROUTING.md) and [docs/AI_DEVELOPMENT_TEAM.md](docs/AI_DEVELOPMENT_TEAM.md) (agents and models).

- Dungeons (owner decisions 2026-11-29, `docs/design/DUNGEONS.md`): each dungeon has its own theme and difficulty tier; inside one, upper levels are easier and every level down is harder, with the boss at the bottom. Every dungeon has mining veins with better ore deeper (`SF.DUNGEON_ORE`, per level; mining gates still apply; valorite stays rare). Only existing creatures: bosses are existing creatures scaled, tinted and given the boss flag; the Crimson Tithe cult (Wyrmhold, the one brutal dungeon) is ordinary human NPCs. Art is Blender on the owner's PC, 0 Ludo credits by default. A "Reduced gore" option (heads become effigies, blood becomes dark water) ships with Wyrmhold's gore. Levels are sealed pockets of the one world map in empty sea, reached by stairs with no loading screen (`LEVELS` in `src/game.js`); a new dungeon generates from its own seeded stream after the rest of the world so nothing else moves, and re-runs `tools/export-world.py`. One dungeon per PR and version; Hollowdeep (v0.91, `src/hollowdeep.js`), Liar's Keep (tier 2, `src/liarskeep.js`), Gilt Maw (tier 4, `src/giltmaw.js`) and Sorrowstone (tier 5, `src/sorrowstone.js`) are built; Wyrmhold stays sealed until built.
- Two-storey buildings (`src/storeys.js`, `docs/design/BUILDING_SHAPES.md` Stage 4): an upper floor is a sealed pocket in the north-east sea (`STOREY_SEA`, x 2100–2600, y 12–120) linked by stairs and drawn over its building a storey up; keep dungeon pockets out of that sea. More buildings go into `STOREY_PLAN`.
## Usage-saving workflow (Asmax, 2026-11-29)

Session-by-session usage is the cost that matters.

- Builder sessions stop once their PR is open and CI is green. Builders never wait on CI, rebase repeatedly or pick a version.
- **Auto-merge (2026-11-29):** `.github/workflows/automerge.yml` merges green same-repo PRs one at a time (branch `claude/*` or label `automerge`; label `hold` keeps a PR out; fork PRs never; PRs that change `.github/` are merged by the owner or the merge-queue session). It chooses the version at merge time, rebuilds, runs the fast checks, pushes to `main` and starts the Pages deploy. Details: docs/AUTOMERGE.md. The Haiku merge-queue session is the fallback for what the queue skips.
- One fresh session per step; no long-running mega sessions. One task per thread; close it when done.
- Models: Haiku for merges, checks and mechanical work; Sonnet for UI, art wiring and docs; Opus medium for game systems; Fable only for big architecture and only with Asmax's OK. Details: docs/AI_TEAM_ROUTING.md.
- Poll CI rarely, with long waits between checks.
- CI skips the heavy jobs for docs-only PRs (Markdown, and images or text under `docs/`). JSON or TSV under `docs/` is code: tests read it.

### Hard limits (Asmax, 2026-12-02)

1. Never more than 4 work threads running at once. The single merge-queue thread is not counted. Queue further work until a slot frees. If going over seems needed, ask Asmax first.
2. Exactly one Haiku merge-queue thread at a time. Never a second one.
3. Builders open the PR, trigger CI once, and stop. They never watch, poll or re-run CI. The merge-queue thread owns all CI waiting.
4. Always set model and effort explicitly when starting a thread. Never use Fable without Asmax's OK.
5. Any exception to these limits: ask Asmax first.

## Working rules

- The repo wins. If an old chat, ZIP or handoff conflicts with the repo, follow the repo unless the owner explicitly asks for a change.
- Several tasks run at once. Before starting, check open PRs and branches so you don't duplicate or clash.
- Implementation work: feature branch, relevant checks, a PR. Leave merging to the queue or the owner.
- Keep code, assets and docs in their existing folders. Generated art (for example from Ludo) goes under assets/art/, following docs/art/.
- If you can't reach the repo or a tool you need, say what access is missing.
- Blender master .blend files are build products: rebuild them with tools/art-pipeline/blender/import_ludo_base.py and keep them in work/ (gitignored). Commit the inputs (GLB, configs, scripts). Only hand-made Blender work no script can rebuild goes under assets/art/blender/<asset>/<version>/.
- Blender, GPU and other local-only work: prepare scripts and a precise handoff for the owner's Windows PC; never bypass sandbox restrictions.
- When the owner makes a new decision or rule, record it in the same PR: here if every session must know it, otherwise in docs/STANDING_DECISIONS.md.

## Builds and versions

- Every build has a version number in every delivered file name (`Shardfall_v0.47.html`). The repo keeps only the current web build.
- **Builders do not choose the version.** Rebuild under the number `main` has now (`./build.sh <current>`; `tests/check-build.py` needs the committed build to match `src/`), and head your README section `## vNEXT — title`. The merge queue picks the next number when it merges: a minor step if the PR changes `src/`, `shared/`, `assets/`, `server/` or `build.sh`, nothing if not. Labels: `patch` (third number), `no-bump`, `bump`. It renames the file, sets the title in `src/head.html`, rewrites the README and test references, and rebuilds.
- **v1.0 is saved for launch** (owner decision 2026-11-30): after v0.99 the numbers go on v0.100, v0.101, v0.102 …; never bump to 1.0 without the owner. The queue's minor step (`automerge-build.sh`) only ever raises the second number, so it cannot reach 1.0 by itself.
- A PR merged by hand gets its number the same way, at merge time: the next free number after `main`, README section, file names and PR title updated.
- To ship a build by hand, follow the `shardfall-shipping-checklist` skill. Its only copy is `.claude/skills/shardfall-shipping-checklist/SKILL.md`; change it in a PR, not in an account or chat copy.
- CI runs the browser suites in parallel jobs. Add a suite as one more `run` line in `ci.yml`; add a world-smoke file to the list in `tests/world-smoke/run.py`. The repo is public: don't attach a self-hosted runner without the owner accepting that risk.
- A merge to `main` publishes the newest build to https://shardfall-dev.github.io/Shardfall/ through `.github/workflows/pages.yml`. The owner's son playtests from that link on a Mac, so it has to keep working.
- Old saves must keep loading. Change the save format only with a version bump, a migration, a backup and a test.

## Standing decisions (one line each; the full text is in docs/STANDING_DECISIONS.md and binds exactly as written)

- Marketing line (owner, 2026-12-14): the launch page calls the game "the spiritual successor to Ultima Online" (full loot, open PvP, true sandbox). Naming Ultima Online / UO descriptively is allowed on the launch page and wiki, with the "independent, not affiliated with EA / Broadside" footer. Never UO logos, art, screenshots, place or faction names, or any hint of endorsement. `tests/check-site.py` enforces it.
- Game name (owner, 2026-12-14): the game is called **Anniabreen Online** ("Shardfall" clashed with a UO event and two Steam games). Use it in everything players see. Towns Mynoc, Vespar, Moonglen and "Moongate" keep their names. Internal ids stay: `shardfall.*` storage keys, `SF.*`, `X-Shardfall`, env vars and the build file names `Shardfall_vX.Y.html`.
- Shardfall is a T2A-era Ultima Online-style 2.5D isometric sandbox MMORPG: a web game that is also the phone version, App Store later. The realm is Anniabreen; use only the game's own names, never classic-UO names or art. Near-copies count too: Skara Bryn was renamed **Brackenwold** (owner rule, 2026-12-11); its internal ids (`skara`, `skaraland`, `skara_*`) stay so saves and the database keep working.
- Living World expansion (`docs/WORLD_SIMULATION_MASTER.md`): one phase at a time, stop after each is tested, track in `docs/WORLD_SIMULATION_PROGRESS.md`.
- Server world tick: every system in `World.step` runs through `World.guard`; new tick systems must be guarded. `/api/health` is 503 when the tick stalls.
- Server Living World (`docs/server/LIVING_WORLD.md`): the world simulates server-side with nobody online; one step at a time, its ten rules are the contract; one server process per realm; hosting is the owner's decision.
- Server Foundation (`server/`, `docs/server/`): Node/TypeScript/Fastify, WebSocket, PostgreSQL, Supabase Auth. Offline saves are never authoritative online. Don't call the game multiplayer until gameplay is server-authoritative. Hosting (owner, 2026-12-15): Cloudflare in front of everything, Fly.io Frankfurt, Supabase Pro, Brevo, Pages for the site; the repo stays public (docs/STANDING_DECISIONS.md, docs/server/LAUNCH.md).
- Towns are built from data (`MYNOC_PLAN`, `AB_PLAN`), checked by their smoke tests. Keep a town's name, id, shrine and NPC names. Abeerdoom (v0.86) is the capital and every new character's start; the king is **Lord Scottish** (exact name); every city keeps an undead cemetery.
- Game Master: never commit a GM password anywhere (the repo and Pages builds are public); the server takes only a scrypt hash from `GM_PASSWORD_HASH`; GM rights never go into the save.
- Weapon System V1.1: 49 weapons in `SF.WEAPON_ROWS`, one automatic proc each; no pressed abilities, hotkeys, cooldown bars, talent trees or weapon levels. Never rename or delete a weapon item id.
- Weapon Balance v2 (owner, 2026-12-14, `docs/combat/WEAPON_BALANCE_V2.md`): every weapon is the best pick in at least one situation and none is dominant or strictly worse; gear stays inside the gear-gap targets (full loot); the targets B1–B7 bind and `node tools/combat/weapon_balance.js` must pass them (plus QA III's `tools/combat/weapon_matrix.js` verdicts and `server_parity.ts`) after any weapon, armour or gear number change. Tune ranges and innates in `SF.WEAPON_ROWS`, never per actor.
- War mode: attacks only from the combat stance; peace is default and never saved; Tab toggles, Q cycles targets; the server refuses swings from peace.
- Precasting: a prepared spell holds about 30 s (`SF.MAGERY.HOLD`); don't shorten it or let weapon swings cancel it; server spells follow the same rule.
- Movement pace is one constant, `SF.MOVE_SCALE`; tune it there, never per actor. Right mouse walks, Shift runs on computers.
- Chat is classic overhead speech only; there is no chat window and none may be added unasked. Overhead names are on for every visible actor, drawn via `drawImage` inside `drawEnt`.
- Human sprites and armour are rendered from 3D models and follow `docs/art/ARMOR_BIBLE.md`: one silhouette per family, recolour masks, `EQ.SLOTS` ids. Creatures get no layered armour, only colour variants.
- NPCs are drawn from the player's HERO3D sheets (`src/npc3d.js`), dressed by `SF.WARDROBE`; new NPC looks go into the wardrobe data, not the renderer.
- Creature art: Ludo creatures replace bestiary v1, one at a time; the Ludo orc is the quality standard; never decode every own-layout creature sheet at start (about 28 MB each).
- Bestiary catalogue `docs/bestiary/catalogue.json` is generated: never edit it by hand. Official values come only from official uo.com pages; community values are labelled community; unknown stays unknown. Taming minimums are the official uo.com ones.
- Town decoration: towns must feel packed and alive; the town kit and `src/towndecor.js` place it (full rule in docs/STANDING_DECISIONS.md).
- Maps: the minimap and world map are turned 45° to match the isometric camera (north up-right); world points go through `MAPROT` / `mapPt` (full rule in docs/STANDING_DECISIONS.md).
- Player wiki (`/wiki/`, generated by `tools/wiki/build_wiki.js`): document only what is in `main`; mark in-flight features "coming soon"; update the prose pages in the same PR that adds or renames a mechanic.
- Leaving the world (owner, 2026-12-06, D-05, `docs/server/LOGOUT.md`): as in old-school UO, a character whose player leaves or disconnects stays in the world 5 minutes, attackable, unless it is inside an inn out of combat for 2 minutes or at its own secure camp with a bedroll (then it leaves at once); meanwhile another character of the account cannot enter. `LOGOUT_LINGER_SECONDS`, `server/src/world/logout.ts`.
- Shop gold online (D-03, owner delegated 2026-12-06, `docs/server/SHOP_PURSES.md`): each shop counter has one purse per realm, 1,000 gold, refilling 150 an hour, purchases fill it up to 3,000; it pays only what it holds. Numbers come from `tools/economy/shop_purses.py`, which must exit 0; a larger refill needs the owner. Offline `SIM.MKT_CFG` is unchanged.
- Merchant buy-back of gear (owner, 2026-12-03): modest premium for better material and quality (capped ×2), reduced by wear; `SF.GEAR_SELL`. Full text in docs/STANDING_DECISIONS.md.
- NPC trainers (owner, 2026-12-03): the player chooses how far each lesson goes ("2 or 20 or 33") and sees the price before paying; the trainer cap is 33.0 (`SK.TRAIN_CAP` 330 tenths, 1 gold per tenth); a chosen lesson is paid in full or refused, never quietly the whole purse. New characters are told who teaches near their start.
- Living wilds (owner, 2026-11-29, v0.94): the world must feel alive everywhere, not only near towns: animals, monsters, hostile and friendly NPCs, random spawns and camps in every wild region. `src/wilds.js` fills every wild cell after the older populations, on its own seeded stream (never move an older spawner: saved creatures are keyed by spawner), with danger growing by distance from the nearest town shrine. New land or new regions get their wilds in the same PR; `tests/world-smoke/wilds.py` checks every wild cell is populated.
- Buildings in both orientations (owner, 2026-12-03): not every building faces one way; `kitBuilding(…, 'E' | 'W', …)` builds the turned one (ridge "/", door east or west). A turned building must be deeper than wide (`d` at least 1.6 × `w`): the footprint, not the ridge, is what reads as the angle on screen, so a wide turned building still looks like the old one (owner, 2026-12-03 evening). Doors go on any side of either orientation, mixed on purpose (owner, 2026-12-03: "mix n match"; town rules in `docs/design/abeerdoom-urban-masterplan/MASTERPLAN.md` §10). New towns and rebuilt districts mix both, and some L shapes (`kitBuildingL`, slate roofs, wing on the south or east side); two storeys is a later stage (`docs/design/BUILDING_SHAPES.md`).
- Full loot and Greenhand (owner, 2026-12-06): Anniabreen is full loot, except a new player's first 5 hours of play, the **Greenhand** standing: a full copy of the classic new-player status under our own name (green name, creatures hold back unless struck, belongings kept at death, no PvP either way, no stealing, loot rules on kills, renounce by saying the line twice). Rules in `shared/greenhand.js`, game `src/greenhand.js`, design `docs/design/GREENHAND.md`; online it is the account's (`game.accounts.greenhand_*`). Full text in docs/STANDING_DECISIONS.md.
- PvP law (owner, 2026-12-06, "yes" to old-school UO; `docs/design/PVP_LAW.md`): blue innocent / grey criminal (2 min) / red murderer (5 long-term counts; counts decay 8 h / 40 h of play); aggressors may be fought back; victims report murders from the ghost; a red dying with 5+ short-term counts loses 10–20 % on being restored; full loot of bodies (taking from an innocent's in its first 90 s is a crime); guards fight greys and reds in towns; lingering logged-out characters are attackable. One core for game and server, `shared/law.js` (`SF_LAW`); server `server/src/world/law.ts`, guards `server/src/world/watch.ts` (posts and jurisdictions exported in `resources.json` `watch`).
- Banner war (owner, 2026-12-11, `docs/design/BANNER_WAR.md`): two sworn sides, the Crown's Oath and the Scarlet Pact, online only; rules in `shared/banner.js` (`SF_BANNER`), server `server/src/world/banner.ts` (realm row `banner`), strongholds and town standards placed last by `src/banner.js` (exported as `resources.json` `banner`); enemies are lawful through `SF_LAW.atWar`. Never the old faction names. One build row per PR (§14).
- Trade between towns (owner, 2026-12-14, `docs/design/TOWN_TRADE.md`): plain shop goods never pay a shop-to-shop route (SBX-5); a few heavy trade goods (`SF_TOWNTRADE.CARGO`) sold by one home keeper pay in the towns that want them, less for every crate a town has just bought; best run about an ordinary hour of gold-making (under 3,000 gold an hour), realm-wide bounded, purses pay (D-03). `tools/economy/trade_routes.ts` must exit 0.
- Gold sinks (owner, 2026-12-12, `docs/design/GOLD_SINKS.md`): crafting keepers mend kit for gold offline and online (`SF.NPC_REPAIR`, journal sink `repair`); `npm run test:economy` plays warriors, archers and mages with wear and repairs (`--simple` is the old run); keep recurring sinks at 25–40 % of new gold, and change prices or upkeep only with the owner.
- Starter grounds (owner, 2026-12-03): within 230 m of Abeerdoom's gates only starter-fair creatures (hares, rats, deer, herds); hostile packs come singly out to 350 m (`WILDS_STARTER`, `src/wilds.js`). Between 230 and 285 m only bridge creatures (diff 25–50) and footpads; footpads drop worn starter leather (`SF.STARTER_KIT`, owner 2026-12-13, `wildsBand`). Fleeing prey must stay catchable: a short burst under the run speed, then slower than a walk (`shared/movement.js` `preyFlee`, game and server).

## Ludo (art and audio generation)

- Never generate anything or spend Ludo credits without asking the owner first: say what you'll generate and roughly what it costs, then wait for a yes. Browsing docs, listing past generations and checking pricing are free. Bestiary art is capped at about 300 credits in total (ledger `docs/art/bestiary2/ludo_ledger.tsv`). Only the art-producer agent calls Ludo, after the owner approves a priced batch.

## AI team and model routing (summary; docs/AI_TEAM_ROUTING.md has the rules)

- The main conversation is the director (Opus, medium): it classifies each task, picks the cheapest capable agent from `.claude/agents/shardfall-*.md`, reviews the result and owns commits, PRs and docs. Trivial tasks are done directly.
- Opus medium for gameplay, living world, renderer work and QA; Opus high only for a precisely stated open question; Fable only for contract-setting decisions (ask the owner first, else run with the `opus` override and say so); Sonnet for UI, art, research, docs; Haiku for mechanical data.
- Critical systems (server authority, accounts, banking, trading, loot, saves, sync): architect design, then Opus implementation, then independent security review, then QA.
- Parallel agents that edit files use separate branches or worktrees. QA reports only tests it ran. Report the agent and model that actually ran; never claim a switch that didn't happen.
