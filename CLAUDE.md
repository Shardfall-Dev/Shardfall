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
- Server Foundation (`server/`, `docs/server/`): Node/TypeScript/Fastify, WebSocket, PostgreSQL, Supabase Auth. Play Offline and Play Online both exist, and offline saves are never authoritative online. Don't call the game fully multiplayer until gameplay is server-authoritative. Hosting decisions are deferred until the owner says otherwise.
- Human and armour sprites are rendered from 3D models (`tools/sprites3d/`). The layered equipment renderer is `SF.GEAR` (`src/gear.js`, `src/gear-render.js`).
- Human clothing and armour follow `docs/art/ARMOR_BIBLE.md`: one master silhouette per family, fitted to both shared bodies, with materials and colours from R/G/B recolour masks, not new meshes. Slots are the game's `EQ.SLOTS` ids. Which NPC wears what is in `docs/art/NPC_COSTUME_MATRIX.md` and `docs/art/NPC_LOOK_ASSIGNMENTS.md`.

## Ludo (art and audio generation)

- The owner's Ludo.ai account is used for Shardfall assets. It holds a rigged male human model and walking animations.
- Never generate anything or spend Ludo credits without asking the owner first. Say what you'll generate and roughly what it costs, then wait for a yes. Browsing docs, listing past generations and checking pricing are fine without asking.
- Put generated art under `assets/art/`, following `docs/art/`.

## AI team and model routing

- The main conversation is the project director (recommended: Opus, high effort). It classifies each task by complexity and risk, picks the cheapest capable agent, delegates, reviews the result and owns commits, PRs and docs. Trivial tasks are done directly, without delegating.
- Subagents live in `.claude/agents/shardfall-*.md`: architect and security (Fable, high, read-only), gameplay, art-engineer and QA (Opus, high), art-producer, UI and research (Sonnet, medium), data (Haiku, low). Roles, workflows and verification: `docs/AI_DEVELOPMENT_TEAM.md`.
- Critical systems (server authority, accounts, banking, trading, loot, saves, sync): architect design → Opus implementation → independent security review → QA. Ordinary systems: Opus implementation → QA. Repetitive art and UI: Sonnet → automated checks.
- Fable only for hard reasoning, never for bulk generation, simple edits, rendering, metadata or formatting. At most one Fable agent per problem. If Fable would bill usage credits, ask the owner first; otherwise run the agent with the per-call model override `opus` and say so.
- Only the art-producer agent may call Ludo, and only after the owner approves the priced batch. Other agents have Ludo tools removed.
- Parallel agents that edit files get separate branches or worktrees and never edit the same files at once. QA reports only tests it actually ran.
- Report the agent used and the model that actually ran (from `/tasks` or the run log); never claim a delegation or model switch that didn't happen.
- Blender, GPU and other local-only work: prepare scripts and a precise handoff for the owner's Windows PC; never bypass sandbox restrictions.
