# tools/crafting

`registry.js` — the crafting runtime registry (Crafting Master Plan V2.0, CRAFT-01). It loads the game's rules exactly as the server
does (`shared/game-rules-adapter.js`) plus the Inscription recipes, and writes `docs/crafting/manifests/`:

| File | What |
|---|---|
| `recipes.json` | every recipe: skill, station, tool, inputs, materials and their gates, chance at the minimum and at GM, exceptional chance, failure loss, seconds, tool wear, weight, quality effects, maker's mark, NPC sellers, list price, NPC buy-back, expected cost at GM, test mention |
| `items.json` | every item and its acquisition routes (craftable, refinable, gatherable, npc, loot, quest, player-trade) |
| `materials.json`, `quality_profiles_current.json`, `tool_durability_current.json` | the tables as they are |
| `npc_supply.json` | shop roles and counters, purse rules, the realm buy-back ceiling, and an upper bound of NPC supply per real hour for every crafted good NPCs sell |
| `summary.json` | counts used in the audits |
| `progression.json` | with `--progress`: 5 seeded GM runs per crafting skill with the real gain rules |

```
node tools/crafting/registry.js              # write the manifests (about 2 s)
node tools/crafting/registry.js --progress   # also the progression runs (about 10 s)
node tools/crafting/registry.js --check      # exit 1 if the committed manifests are stale (progression.json is not checked)
node tools/crafting/registry.js --gate       # exit 1 if a crafted good breaks the CRAFT-16a price rules (a shop pays over its GM input cost, or an NPC sells it under that)
```

Run it in every PR that changes recipes, items, prices or shop lists, and commit the result.

## Checking it against the built game

On 2026-12-16 the built `Shardfall_v0.311.html`, opened in Chromium, had exactly the same 240 recipe ids and 386 item ids as this
tool (after `SF.SK.addInscription()`). To repeat: open the newest build with Playwright, wait for load, call
`SF.SK.addInscription()`, and compare `SF.RECIPES.map(r => r.id)` and `Object.keys(SF.ITEMS)` with `recipes.json` / `items.json`.

## Reproducing CR-QA-001 (lockbox key over capacity)

With `npm ci` done, a character with Tinkering 100, tongs, 2 iron bars and 2 pine, and the pack filled so it is exactly full once
the lockbox is in: `attempt()` from `server/src/world/craft.ts` with a roll of 0 makes the box and its key and leaves the pack 0.1 kg
over its capacity. The regression test is in `tests/server/unit/craft.test.ts` (it fails without the fix).
