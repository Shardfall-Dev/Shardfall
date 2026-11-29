# Shardfall

@AGENTS.md

The browser game is assembled from src/ using build.sh. Consult README.md for the current build and test entry points. Fetch the assigned feature branch before integrating new assets. The bestiary handoff lives at assets/bestiary/v1/README.md.

## Working rules

- The repo wins. If an old chat, ZIP or handoff conflicts with the repo, follow the repo unless the owner explicitly asks for a change.
- Several tasks may run at the same time. Before starting, check open pull requests and branches so you don't duplicate or clash with work in progress.
- For implementation work, use a feature branch, run the relevant checks, and open a pull request. Leave merging to the owner unless they ask you to merge.
- Keep game code, assets and documentation in their existing folders. Generated art (for example from Ludo) goes under assets/art/, following the conventions in docs/art/.
- If you can't reach the repo or a tool you need, say what access is missing.
- Blender master .blend files are build products: rebuild them with tools/art-pipeline/blender/import_ludo_base.py and keep them in work/ (gitignored). Commit the inputs (GLB, configs, scripts). Only hand-made Blender work that no script can rebuild goes under assets/art/blender/<asset>/<version>/.

## Builds and versions

- Every build gets a version number, and that number goes in every delivered file name (`Shardfall_v0.47.html`). The repo keeps only the current web build.
- Open PRs reserve their version numbers. Before picking a number, list the open PRs and the `Shardfall_v*.html` files they add, and take the next number that neither `main` nor any open PR uses.
- When another PR merges first with the same or a higher number, the PR still open renumbers: rebase onto `main`, move to the next free number, rebuild, and update its README section, file names and PR title. Stacked PRs renumber together and stay in order. If the PR that merged had a lower number, rebase and rebuild but keep your number.
- To ship a build, follow the `shardfall-shipping-checklist` skill. Its only copy is `.claude/skills/shardfall-shipping-checklist/SKILL.md` in this repo. Change the checklist there, in a PR, not in an account or chat copy.
- A merge to `main` publishes the newest build to https://shardfall-dev.github.io/Shardfall/ through `.github/workflows/pages.yml`. The owner's son playtests from that link on a Mac, so it has to keep working.
- Old saves must keep loading. Change the save format only with a version bump, a migration, a backup and a test.

## Standing decisions

- Shardfall is a T2A-era Ultima Online-style 2.5D isometric sandbox MMORPG. It's built as a web game that is also the phone version, with the App Store as a later goal.
- The Living World expansion (`docs/WORLD_SIMULATION_MASTER.md`) is built one phase at a time. Stop after each phase is tested, and track progress in `docs/WORLD_SIMULATION_PROGRESS.md`.
- Server world tick (v0.81): every system in `World.step` runs through `World.guard`, so one failing system is skipped and counted, never freezing the world; new tick systems must be guarded too. `/api/health` reports 503 when the tick stalls.
- Server Foundation (`server/`, `docs/server/`): Node/TypeScript/Fastify, WebSocket, PostgreSQL, Supabase Auth. Play Offline and Play Online both exist, and offline saves are never authoritative online. Don't call the game fully multiplayer until gameplay is server-authoritative. Hosting decisions are deferred until the owner says otherwise.
- Mynoc is Shardfall's Minoc (v0.55, Mynoc v2). Towns are built from data: `MYNOC_PLAN` in `src/mynoc.js` is the pattern (footprints, doors, streets, anchors, walks), checked by `tests/mynoc-smoke/run.py`. Keep a town's name, zone id, shrine and NPC names when rebuilding it, and keep its rigid move (`ANN_RIGID`) so saves and other towns stay put.
- Game Master (v0.44, `src/gm.js`, `server/src/gm/`, `docs/server/GAME_MASTER.md`): never commit a GM password anywhere (code, tests, docs, commit messages, PRs); the repo and Pages builds are public. The server takes only a scrypt hash from the `GM_PASSWORD_HASH` secret; the offline build holds only a PBKDF2 hash (`GM_OFFLINE_HASH`) and must keep saying that the offline lock is not real security. GM rights never go into the save. New GM spawn lists come from the game's own tables, not hand-kept lists.
- Weapon System V1.1 (v0.61, `docs/combat/WEAPON_SYSTEM_V1_1.md`, owner decision 2026-11-29): 49 weapons in one registry (`SF.WEAPON_ROWS`, `src/rules.js`), each with one automatic proc from `src/procs.js` (`SF.PROC`). There are no pressed weapon abilities: no ability buttons, hotkeys, combos, cooldown bars, talent trees or weapon levels. Braced Guard is retired. Proc chance is PPM × interval / 60 scaled by skill, with internal cooldowns that survive swaps and logout (saved, save v10), seeded RNG, no recursive procs and shared crowd-control diminishing returns. NPCs fight through the same code. Never rename or delete an existing weapon item id; tune numbers in the registry and re-run `tools/combat/weapon_sim.js`.
- War mode (owner decision, 2026-11-28, shipped with Weapon System V1.1 in v0.61): attacks happen only from the combat stance, as in the classic game. Peace mode is the default and is never saved; in peace, taps only select. Tab toggles war/peace (target cycling moved to Q), Space/Attack enters war mode first, phones use the Peace/War button (HUD and paperdoll). Stance art plugs in by name (`<Family>_Stance`, rig `stance`/`stancewalk`, bestiary `stance`/`ready`/`stancewalk`) with fallback to the ready poses. Server combat keeps a war flag and refuses swings from peace mode (v0.81, protocol v8 `war { on }`; `target` takes the stance; never saved).
- Human and armour sprites are rendered from 3D models (`tools/sprites3d/`). The layered equipment renderer is `SF.GEAR` (`src/gear.js`, `src/gear-render.js`).
- Chat is classic Ultima Online overhead speech only (v0.59, `shared/chat.js`, `chat*` in `src/game.js`, `Gateway.say`): Enter or the Say button, the line over the speaker's head, heard within 18 tiles. There is no chat window; don't add one without the owner asking. The server cleans, limits and range-filters every line.
- Overhead names are on by default for every visible actor (v0.58, `src/nameplate.js` + `npOverlay` in `src/game.js`). New renderers and creatures get correct name heights automatically as long as they draw with `drawImage` inside `drawEnt`; colours come from real law, ownership and hostility state, and hidden, invisible or undrawn actors never get a label. An actor under a roof is named only to a player inside the same building (v0.65), as in UO.
- Human clothing and armour follow `docs/art/ARMOR_BIBLE.md`: one master silhouette per family, fitted to both shared bodies, with materials and colours from R/G/B recolour masks, not new meshes. Slots are the game's `EQ.SLOTS` ids. Which NPC wears what is in `docs/art/NPC_COSTUME_MATRIX.md` and `docs/art/NPC_LOOK_ASSIGNMENTS.md`.
- Precasting (owner decision, 2026-11-28, v0.60): classic UO precasting. A prepared spell stays held about 30 s (`SF.MAGERY.HOLD`) before it fades. While held, the armed attack keeps swinging on its unchanged swing timer, blows and movement don't break it, and it releases instantly at a target (precast, hit, then dump the spell). Esc (phone: the held-spell button) lets only the spell go. Don't shorten the hold or make weapon swings cancel it. Server-side spells must keep the same rule.
- Creature art (owner decision, 2026-11-28): Ludo creatures replace the bestiary v1 art, one creature at a time. A creature is a Ludo model with Ludo animation clips, cleaned up and rendered in Blender in all 8 directions (tools/art-pipeline, bestiary_pack.py), then embedded as a bestiary pack. Creatures get no layered armor: variety comes from colour variants (R mask). Only player characters and human NPCs have layered armor and equipment. Ask before any Ludo spending; the orc pilot budget was 7.5 credits.
- Bestiary 2.0 (owner decision, 2026-11-28): the Ludo orc is the quality standard for every creature; production runs in batches with a ledger of Ludo job IDs (`docs/art/bestiary2/ludo_ledger.tsv`) under a 300-credit total cap, free previews before paid jobs, and one command per creature (`tools/art-pipeline/make_creature.py`). Creatures with their own layout (pack v1.2.0 on) are decoded the first time they are on screen and drawn from per-row canvases (`bsLoad`, `bsBlit` in `src/game.js`): a decoded 30-column sheet is about 28 MB, so never decode them all at start or draw from the whole sheet.
- Player wiki (2026-11-29): a static player-facing wiki is published at `/wiki/` on the Pages site, generated by `tools/wiki/build_wiki.js` from the game's own data (no version bump). Document only what is in `main`; mark in-flight features "coming soon". Use only the realm Anniabreen and the game's own names: never classic-UO names (Britannia, original spell names or words), UO artwork, or Game Master internals. When a PR adds or renames a mechanic, update the prose pages in the script in the same PR.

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

## AI team and model routing

- The main conversation is the project director (Opus, Medium effort by default). It classifies each task by complexity and risk, picks the cheapest capable agent, delegates, reviews the result and owns commits, PRs and docs. Trivial tasks are done directly, without delegating.
- Subagents live in `.claude/agents/shardfall-*.md`: architect and security (Fable, high, read-only), gameplay, art-engineer and QA (Opus, medium; high only for a precisely stated unresolved discrepancy), art-producer, UI and research (Sonnet, medium), data (Haiku, low). Roles, workflows and verification: `docs/AI_DEVELOPMENT_TEAM.md`.
- Model usage plan v2 (owner, 2026-11-29, supersedes earlier Opus-high routing): Opus Medium for gameplay, bestiary/NPC, living-world, renderer integration, economy fixes and QA. Opus High only when the open question can be stated precisely (expected, actual, tried, competing explanations). Fable High only for contract-setting decisions: MMO authority, DB/accounts, banking/dupes, save-losing migrations, shared-world simulation, a new armour rig; Opus High is the fallback. Sonnet Medium for UI, keybindings, art production, research and docs. Haiku Low for mechanical data. Group related fixes by ownership; audit-only work is read-only. Report a model switch only if it happened. Handoff: branch, commit, changed paths, tests run, unverified items; for the next 3 batches add a row `Batch | Model/effort | Usage | Checks passed | Findings reopened`.
- Token rule (owner, 2026-11-29): one task per thread/session. Start a new one for every new task and close it as soon as the task finishes; never pile follow-ups onto a long old thread.
- Critical systems (server authority, accounts, banking, trading, loot, saves, sync): architect design → Opus implementation → independent security review → QA. Ordinary systems: Opus implementation → QA. Repetitive art and UI: Sonnet → automated checks.
- Fable only for hard reasoning, never for bulk generation, simple edits, rendering, metadata or formatting. At most one Fable agent per problem. If Fable would bill usage credits, ask the owner first; otherwise run the agent with the per-call model override `opus` and say so.
- Only the art-producer agent may call Ludo, and only after the owner approves the priced batch. Other agents have Ludo tools removed.
- Parallel agents that edit files get separate branches or worktrees and never edit the same files at once. QA reports only tests it actually ran.
- Report the agent used and the model that actually ran (from `/tasks` or the run log); never claim a delegation or model switch that didn't happen.
- Blender, GPU and other local-only work: prepare scripts and a precise handoff for the owner's Windows PC; never bypass sandbox restrictions.
