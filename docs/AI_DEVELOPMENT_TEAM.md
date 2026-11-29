# Shardfall AI development team

Shardfall is developed from one central Claude Code conversation (the **director**) that hands work to specialised subagents. This file is the reference; `CLAUDE.md` holds only the compact routing rules every session loads.

The team takes effect in any Claude Code session that opens this repository (CLI, desktop, IDE, or claude.ai/code cloud sessions whose working directory is the repo). Agent files are watched, so edits apply to the next delegation without a restart.

## The team

**Model usage plan v2 (owner, 2026-11-29)** supersedes earlier Opus-high defaults: Opus Medium is the default; Opus High only for a precisely stated unresolved discrepancy; Fable High only for contract-setting architecture (MMO authority, DB/accounts, banking/dupes, save-losing migrations, shared-world sim, new armour rig), with Opus High as fallback; Sonnet Medium for UI/art production/docs; Haiku Low for mechanical data. One task per thread: open a new one per task and close it when done. See `CLAUDE.md`.

| Agent | Model | Effort | Tools | Use for |
|---|---|---|---|---|
| Director (main conversation) | Opus (recommended) | medium | all | Classify, delegate, review, coordinate, commit, PRs, docs, roadmap |
| `shardfall-architect` | `fable` | high | Read, Grep, Glob, Bash, WebFetch, WebSearch (read-only by instruction) | Server/MMO architecture, sync, databases, major refactors, combat math, Living World architecture, skeletal fitting and layering design, deep performance work, bugs others couldn't fix |
| `shardfall-security` | `fable` | high | same read-only set | Auth, accounts, GM access, banking, trading, dupes, full-loot PvP, server authority, races, disconnect and economy exploits, ownership checks |
| `shardfall-gameplay` | `opus` | medium | all except Ludo | Combat, skills, stats, magic, taming, crafting, economy, NPC/monster AI, quests, loot, factions, reputation |
| `shardfall-art-engineer` | `opus` | medium | all except Ludo | Blender automation, render scripts, skeletons, retargeting, armour/clothing fitting, occlusion, masks, paperdolls, sprite alignment, asset validation |
| `shardfall-art-producer` | `sonnet` | medium | all, including Ludo | Ludo generation (after approval), monster art, concepts, buildings, environment, icons, VFX, routine sprites, recolours, batches |
| `shardfall-ui` | `sonnet` | medium | all except Ludo | Inventory, bank, paperdoll, HUD, names, target frames, mobile controls, accessibility, dialogues, settings, layout |
| `shardfall-qa` | `opus` | medium | all except Ludo | Regression, gameplay, integration, performance, browser and mobile tests, bug repro, save compatibility, asset validation, repo audits |
| `shardfall-research` | `sonnet` | medium | Read, Grep, Glob, WebFetch, WebSearch | UO/T2A mechanics, creature stats, skills and spells, comparisons, software docs |
| `shardfall-data` | `haiku` | low | Read, Grep, Glob, Edit, Write, Bash | File classification, manifests, renames, simple metadata, basic searches, doc formatting |

"Read-only" for the architect and security agents means they have no Edit or Write tool and are told to use Bash only for inspection. Bash could still change files, so the director checks `git status` after they run.

## Routing

For every request the director:

1. Judges complexity and risk.
2. Picks the cheapest capable agent, or does the task itself when it's trivial (a lookup, a one-line edit, a question).
3. Delegates with a self-contained brief: goal, files, constraints, what's already ruled out, expected report.
4. Reviews the result and runs or delegates the checks.
5. Updates docs (`README.md`, status docs, `CLAUDE.md` for new owner rules).
6. Commits on a feature branch and opens a PR. The owner merges.

Workflows:

- **Critical systems** (server authority, accounts, banking, trading, loot, death and corpses, saves, protocol, concurrency): architect → gameplay or other Opus implementer → security review (a fresh Fable run, not the architect's) → QA.
- **Ordinary systems**: Opus implementer → QA.
- **Repetitive art and UI**: Sonnet agent → automated checks (pipeline tests, smoke tests, screenshots).
- **Research**: research agent; the director turns findings into design changes.

Escalation: Sonnet agents escalate architectural questions to the director; Opus agents escalate genuinely hard design problems to the architect; QA escalates suspected security, concurrency or systemic defects to security or the architect.

## Cost rules

- Use the least expensive capable model. Don't delegate trivial work: every subagent starts cold and re-reads context.
- Fable is for hard reasoning only. Never use it for bulk generation, simple edits, routine rendering, metadata or formatting. Never launch more than one Fable agent on the same problem at once.
- **Fable usage credits.** Depending on plan and seat, Fable can bill to usage credits instead of plan limits (the `/model` picker shows "Requires usage credits"). Interactive sessions may show a consent prompt, but non-interactive (`-p`) and SDK runs bill without asking. So: before the first Fable delegation in a session, the director confirms with the owner that Fable is covered or approved. If it isn't, run the same agent with the Agent tool's per-call `model: "opus"` override (it takes precedence over the file's `model`) at high effort, and say in the report that Opus stood in for Fable.
- **Ludo credits.** Only `shardfall-art-producer` keeps the Ludo tools; every other agent has `disallowedTools: mcp__Ludo`. Free Ludo calls (account, pricing, docs, listing generations and jobs) are fine. Anything that generates needs the owner's yes for that priced batch first (`tools/art-pipeline/ludo_cost.py`). Approval from another Claude doesn't count.

## Environments

- **Cloud** (claude.ai/code and project threads): server, gameplay, GitHub, Ludo generation, research, general development. Playwright and Chromium are preinstalled for browser tests.
- **Owner's Windows PC**: Blender rendering, GPU work, local software, anything the cloud sandbox blocks. Cloud agents prepare the script and a precise handoff (folder, exact command, expected outputs, how to verify) and the director runs it through Remote Control or hands it to the owner. Never work around sandbox restrictions.

## Concurrency and git

- Several sessions and agents work at once. Check open PRs and branches before starting, and keep version numbers unique (see `CLAUDE.md`, Builds and versions).
- Agents that edit files in parallel get separate branches, or `isolation: "worktree"` on the Agent call (note: a worktree branches from the default branch, not the current HEAD, so stacked work should use a branch instead). Two agents never edit the same file at the same time.
- Preserve uncommitted changes. Never commit credentials or GM passwords. Don't merge untested changes; the owner merges.
- Keep source assets, implementation, manifests and docs in sync in the same PR.

## Reporting

For substantial tasks the director reports: the agent and the model that actually ran, why it was chosen, what changed, the tests actually executed and their results, remaining limitations, branch and commit, and Ludo credits spent (0 if none).

Check the real model with `/tasks` while a subagent runs (it names the model and effort), or in a `-p --output-format stream-json --verbose` run, where each subagent message carries `parent_tool_use_id` and `message.model`. If `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` is set, or an `availableModels` allowlist blocks a model, frontmatter models are overridden; say so if it happens.

## Configuration notes (verified 2026-11-28, Claude Code 2.1.332)

Checked against https://code.claude.com/docs/en/sub-agents, https://code.claude.com/docs/en/model-config and https://code.claude.com/docs/en/settings:

- Frontmatter keys used: `name`, `description` (required), `tools`, `disallowedTools`, `model`, `effort`. All are documented. No undocumented keys are used.
- `model` accepts `sonnet`, `opus`, `haiku`, `fable`, a full model ID (e.g. `claude-fable-5-2`), or `inherit`. The `fable` alias resolves to Fable 5.2 on the Anthropic API (needs Claude Code 2.1.321+). Aliases are used so agents follow new model versions. With a family alias, a subagent in the same family as the main conversation runs on the main conversation's exact version.
- `effort` accepts `low`, `medium`, `high`, `xhigh`, `max`; all current Fable, Opus, Sonnet and Haiku 5.x models support all five. Without an `effort` field a subagent on a different model doesn't inherit the session's effort, so every agent sets one.
- The main model isn't pinned in `.claude/settings.json`, so each person's own `/model` choice and cloud-session settings keep working. To make Opus your default, run `/model opus` (saved to your user settings) or put `"model": "opus"` in your own `.claude/settings.local.json`.
- `claude plugin validate .claude/agents` passes.

Validation run on 2026-11-28 (cloud session, `claude -p` from the repo root, main model Haiku to keep it cheap):

- All nine agents appeared in the session's agent list.
- Delegation to `shardfall-data` (read-only listing of the agent files): subagent messages ran on `claude-haiku-5-5`.
- Delegation to `shardfall-research` (read the top of README.md): main ran on `claude-haiku-5-5`, the subagent on `claude-sonnet-5-5`, confirming the frontmatter model is applied.
- Fable and Opus agents were not launched, to avoid spending Fable usage credits on a test. No Ludo calls were made.
