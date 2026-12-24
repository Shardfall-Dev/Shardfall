# Crafting Master Plan V2.0 — stage tracker

Updated by every crafting stage PR. Plan and dependency graph: [CRAFTING_MASTERPLAN_V2.md](CRAFTING_MASTERPLAN_V2.md).
Statuses checked against `main` on 2026-12-24 (v0.332).
Status words: done · merged (in `main`, with the version) · in PR · ready (dependencies met) · blocked (names the blocker) · later.

## NEXT-FREE-SLOT (the coordinator starts these in order as work slots free; one thread each)

| # | Task | Stage | Model, effort | Needs first | Branch idea | Deliverable |
|---:|---|---|---|---|---|---|
| 1 | Quality profiles for every product (`SF.QPROFILE`, stack rule, tooltips, server item-shape checks); effects for gear, garment, food, placeable; heal effects wait for #6 | CRAFT-03 | Opus, medium | this PR merged | `claude/craft-03-quality` | src + tests + manifests regenerated |
| 2 | Crafting commit window proof: kill the server between a craft's tell and its commit (conservation harness), review every multi-output path | CRAFT-19a | Opus, medium | — | `claude/project-thread-0fvcg2` | **merged v0.312** (tests + fix) |
| 3 | UO:R parity item by item, verify the rows marked *verify*, sources | CRAFT-02 | Sonnet, medium | — | `claude/craft-02-parity` | docs only (no bump) |
| 4 | Recipes for the 7 shop/loot-only weapons (battle axe, glaive, kryss, spear, mace, war axe, war hammer) and 2–3 cheap high-difficulty smithing products (CR-EC-05); salvage action verified | CRAFT-05a | Sonnet, medium | — | `claude/craft-05a-weapons` | **Merged v0.312**: 7 recipes (battleaxe, glaive, kryss, spear, mace, waraxe, hammer; blacksmithy, any metal) + clasps (min 50) and buckles (min 65) as cheap high-skill products. Weapon balance B1–B7 pass |
| 5 | Material tools: `maxu`, material, quality, migration without refill, `sellPrice` by uses/maxu (CR-QA-005), recipes for the 6 work tools | CRAFT-04 | Opus, medium | #1 merged | `claude/craft-04-tools` | src + tests |
| 6 | Alchemy families and the PvP review of exceptional heal/cure/poison/ammunition/scroll effects | CRAFT-09 | Opus, medium | #1 merged | `claude/craft-09-alchemy` | design + src |
| 7 | Reference prices from inputs, buy-back cap, `--gate` check, NPC Poor gear (after the owner's yes) | CRAFT-16a | Opus, medium | owner calls (economy doc §7): **owner yes 2026-12-16** | `claude/project-thread-0p6884` | **merged v0.313** (src/pricing.js, gate, sims) |
| 8 | Crafting UI spec and first build (desktop, phone, Steam Deck; search across the whole catalogue; previews from `SF.craftPlan`) | CRAFT-14a | Opus, medium | — | merged v0.312 | spec + `src/craft-ui.js` + browser suite |
| 9 | Tinkering: tool recipes, blank keys, gears/hinges chain, cheap high-skill products replacing the bell-shard wall (CR-EC-04) | CRAFT-08 | Sonnet, medium | #5 merged | `claude/craft-08-tinkering` | src + tests |
| 10 | Textiles: wool/flax/thread/cloth chain, spinning wheel and loom as home stations, bags, bedrolls, dye tub recipe | CRAFT-06 | Sonnet, medium | #1 merged; art list for the owner | `claude/craft-06-textiles` | src + tests, art handoff |

After these: 07, 10, 11, 12 (Sonnet, medium, each after #1), 14b UI build (Sonnet, medium, after #8 and #1), 17 and 18 (Opus,
medium, after #1 and #2), 15 art (Sonnet, medium, Ludo only with a priced batch), 21 sims (Opus, medium), 20 QA (Opus + Sonnet,
medium), 22 wiki (Sonnet, low), 23 gate (Opus, medium).

## Stages

| Stage | Description | Priority | Depends on | Status | Model | Branch / PR | Findings / blockers | Acceptance |
|---|---|---|---|---|---|---|---|---|
| CRAFT-01 | Runtime inventory, manifests, audit reproduction | P0 | — | merged (#566) | Opus | `claude/project-thread-l3nn7o` | 240 recipes / 386 items, matched to the browser game; CR-QA-001/004/005/006; CR-EC-01..06 | manifests generate and `--check` passes |
| CRAFT-02 | UO:R parity matrix, item by item | P0 | 01 | done (PR #568) | Sonnet, Opus review | `claude/craft-02-parity` | all verify rows resolved from uo.com publish notes (P1, P5, P7, P14, P16); rune tome era, salvage and make-last post-era; 240-recipe appendix in `audits/CRAFTING_UOR_PARITY.md` | every row sourced or marked as our choice |
| CRAFT-03 | Universal quality profiles + provenance | P0 | 01 | merged v0.312 | Opus | `claude/project-thread-v8jif8` | built: `SF.QPROFILE`/`SF.qualityOf`, stack rule, names, food ×1.25, work-tool uses ×1.5, stored-item shape check; heal effect waits for CRAFT-09, lockpick/repair-kit numbers for CRAFT-04; test `tests/server/unit/craft-quality.test.ts` | every product except profile `none` can be exceptional; no stack mixing; old saves unchanged; balance tools green |
| CRAFT-04 | Material tools, uses, migration | P0 | 03 | merged v0.312 | Opus | `claude/project-thread-owo1rs` | built: `SF.TOOL_DEF`/`TOOL_MAT_MUL`/`toolMaxFor`, crafted work tools carry material, `kgMul`, `maxu`, maker; recipes `tool_*` for all six work tools (Tinkering metal heads, Tailoring sewing kit, Bowcraft rod); `SF.toolMaxUses` reads old tools as 100 / fine 300 and never raises `uses`; fine work-order tools store `maxu`; stored-item check knows fine tools and tool material; manifest `tool_durability_current.json` lists max uses; test `tests/server/unit/craft-tools.test.ts`. Not done: lute uses, NPC "Poor" tools (owner call, CRAFT-16), knife and tongs list prices sit at or under input cost (CRAFT-16), recolour icons per material (asset gap) | maxu per material/quality, no refill anywhere, yields unchanged by tool |
| CRAFT-05 | Blacksmithing and mining | P0 | 03, 16 | 05a merged v0.312; rest open | Sonnet | — | 7 weapons without recipes; iron vs coloured smelting skill (CR-QA-006); no cheap high-skill items | every metal weapon/armour craftable; every metal has a job |
| CRAFT-06 | Tailoring and textiles | P0 | 03, 16 | merged v0.313 | Opus | `claude/project-thread-4oia1b` | built (`docs/design/TEXTILES.md`, `src/textiles.js` `SF.TEXTILE`): wool from carved sheep, flax from the farms' crop rows (forage), spinning wheel and loom as home stations (`spin`, `loom`; carpentry or the tailor's shelf), yarn and linen thread woven into `cloth`, bedroll (Tailoring) and dye tub (Carpentry) recipes; tests `textiles.test.ts` + housing. Not done: bags (CRAFT-06b), public town wheel/loom, shearing live sheep, owner art (TEXTILES.md §6) | cloth made by players; bags, bedrolls, dye tub |
| CRAFT-06b | Bags (nested containers in the backpack) | P1 | 06, architect | design needed | Opus + security review | — | no container inside the pack | a bag holds items in the pack through trade, death, vendors and the save |
| CRAFT-07 | Carpentry, lumber, housing goods | P0 | 03 | merged v0.312 | Sonnet | this branch | built: 46 new housing goods (75 pieces in `SF.FURN`), wood-primary furniture (any wood, kept as `material`, "Oak bookcase"), wood paintings `fw_*` as Blender kit `furniture-v1` (render pending). Still open: doors, instruments, signs-as-items beyond the three here, tools (CRAFT-04), lumberjacking yields | placeables work in houses online and offline (smoke + unit) |
| CRAFT-08 | Tinkering | P0 | 04 | merged | Sonnet | — | no tools; bell-shard wall | tools, keys, components; GM without loot-only inputs |
| CRAFT-09 | Alchemy | P0 | 03, 16 | merged v0.312 | Opus | `claude/project-thread-qzibp5` | built: 9 families in strengths (`src/alchemy.js` `SF.ALCH`), vials from reed ash + shell dust, potion kegs (one kind/quality/maker, no upgrade), PvP review in `ALCHEMY.md` §4 (+5 % heal/refresh/mana only; elixirs follow the one-strongest-boon rule); test `tests/server/unit/alchemy.test.ts` | families in strengths; PvP review signed off |
| CRAFT-10 | Bowcraft and fletching | P1 | 03 | merged v0.313 | Opus | `claude/project-thread-tibcf5` | built: log → bundle of shafts → 40 arrows/bolts with 10 feathers + 1 shard; feathers from harpies and fletchers' shelves; arrows list 1, no buy-back (`CRAFTING_BOWCRAFT.md`) | ammunition affordable; exceptional ammo prestige-only unless reviewed |
| CRAFT-11 | Inscription and cartography | P1 | 03, 16 | ready (03 merged) | Sonnet | — | buy-back arbitrage (CR-EC-02); paper chain missing | scrolls and maps have player uses; no NPC faucet |
| CRAFT-12 | Cooking, fishing, provisioning | P1 | 03 | ready (03 merged) | Sonnet | — | thin catalogue | food with a use; rods with material/quality |
| CRAFT-13 | Specialist crafting | P1/P2 | 02 | later | Sonnet | — | masonry/glass after the era | launch-critical list decided |
| CRAFT-14 | Crafting UI | P0 | 03 (spec can start now) | 14a merged v0.312; 14b open | Opus design, Sonnet build | `claude/project-thread-hqk3xa` | 14a built: spec `CRAFTING_UI_SPEC.md`; `src/craft-ui.js` one window (two panes on wide screens, one on phones and the Deck at Handheld size), search over the whole catalogue, Ready and ★ filters, favourites and last made in interface settings, Normal / Exceptional outcome from `SF.craftOutputs`, tool uses of its maximum, maker's mark; HUD kept clear; test `tests/craft-ui-smoke/run.py`. Not done (14b): sort, make-until-out, batch strip, Inscription by circle, per-material art, two-client online preview check | real-browser tests on desktop, phone, Deck |
| CRAFT-15 | Original art and material variants | P0 | 03, 04 | later | Sonnet + Ludo/Blender | — | first pass `audits/CRAFTING_ASSET_GAPS.md`; owner PC offline | every product drawn right in every material |
| CRAFT-16 | Player economy | P0 | 01 | 16a merged v0.313 (owner said yes to all three calls, 2026-12-16) | Opus | `claude/project-thread-0p6884` | design `PLAYER_ECONOMY_ARCHITECTURE.md` §8 as built: `src/pricing.js` reference prices from inputs (hand price floor), buy-back from the hand price capped at 70 % of GM input cost, Poor shop-made gear and tools, plate/chain tunic/closed helms/great weapons player-only, `registry.js --gate`; knife/tongs list now above input cost. Left: market-share measurement (CRAFT-21), NPC restock slowing where player vendors stock a good | 0 buy-back faucets; NPC = safety net; sinks 25–40 % |
| CRAFT-17 | Player vendors | P0 | 03, 19 | later | Opus arch, Sonnet impl | — | vendors exist (UOR-4a); add filters, history, tool/durability display | buyers can tell every variant apart |
| CRAFT-18 | Commissions and purchase orders | P0 | 03, 19 | later | Opus | — | contracts with escrow exist (SBX-4) | exact item matching; atomic pay; no double pay |
| CRAFT-19 | Server authority and persistence | P0 | 01 | 19a merged v0.312 | Opus | — | CR-QA-001 fixed in #566; 19a: kill tests prove no dup and no lost properties; craft now confirmed after commit, failed write told, piece held until committed | kill tests prove no dup, no lost properties |
| CRAFT-20 | Adversarial QA | P0 | 17, 18, 19, 14 | later | Opus + Sonnet | — | — | full recipe and lifecycle matrices pass |
| CRAFT-21 | Population sims 20–3,000 × 7/30/90 days | P0 | 05–12, 16 | later | Opus | — | no share-by-value today (CR-EC-06) | published seeds, scripts, outputs |
| CRAFT-22 | Wiki from the registry | P1 | 21 | later | Sonnet | — | wiki generator exists (`tools/wiki/build_wiki.js`) | only merged recipes, current values |
| CRAFT-23 | Release gate | P0 | 20, 21, 22, 15 | later | Opus | — | — | the brief's section 30 list, every line evidenced |

## Bugs found by CRAFT-01

| Id | State | PR |
|---|---|---|
| CR-QA-001 lockbox key outside the capacity check (online and offline) | fixed | #566 (with this plan) |
| CR-QA-004 offline trapped box never gets its maker's power (code inside a comment) | fixed | #566 |
| CR-QA-005 fine tool sells as 3× a new tool | CRAFT-04 | fixed: buy-back by uses / maxu, fine tools 300 |
| CR-QA-006 iron smelting is Blacksmithy, coloured smelting Mining | design call in CRAFT-05 | |
