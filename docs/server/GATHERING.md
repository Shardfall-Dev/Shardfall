# Gathering online (MP-04-05 resource nodes, MP-05-04 mining, lumberjacking, foraging, fishing)

Online, the server keeps every resource node and resolves every stroke. The rules are the offline game's
(`src/game.js` `startGather`, `finishStroke`, `finishGather`, `startSurvey`; `src/rules.js` `SF.REGIONS`, `SF.DUNGEON_ORE`,
`SF.strokeMaterial`, `SF.STROKE_YIELD`, `SF.GATHER_TIME`, the work tools). Code: `server/src/world/gather.ts` (nodes, one stroke),
`server/src/world/world.ts` (the `gather` command and the task in the tick), `src/online.js` (the page).

## Where the nodes are

`tools/export-world.py` exports them from the game build (`src/online.js onResourceSource`):

- `server/data/resources.bin.gz`: one byte per tile, `kind | grade << 2` (kind 1 mining, 2 lumberjacking, 3 forage). Every tile
  the game's `nodeAt` gathers from: trees, rock faces, reed beds, shell banks, marshroot, salt crust, the King's Mine mountainside
  and floor; the grade is the game's `nodeTier` (Quay training faces, the King's Mine, dungeon levels, the frontier, distance).
- `server/data/resources.json`: the layer's hash, the dungeon levels whose rock faces roll from their own table
  (`SF.DUNGEON_ORE`: Hollowdeep, Liar's Keep, Gilt Maw, Sorrowstone, Wyrmhold), what each forage ground gives, and the fishing
  grades (grade 1 within 120 tiles of the Quay, else 2). Fishing needs no node: any water tile.
- `--check` fails when the build's nodes differ from the committed files.

## Nodes

A node is made the first time anyone works it (`game.js newNode`): its stock from its grade's region (`SF.REGIONS[grade].stock`,
a dungeon level's own stock, 6 to 11 for forage) and, for a rock face or a tree, one specialty rolled from its table. Every
stroke that yields takes one. At 0 it is exhausted until its refill time (`SF.REGIONS[grade].refill`, 300 s for forage), then it
comes back as a new generation with a new specialty. A generation number is never reused within a realm, so a survey of one
generation never names the next one's seam.

Nodes are the realm's, shared by everyone in it: two miners at one face empty it together, and whoever finds it empty is told so.
Everyone in view hears when a node is emptied or comes back (`combat { k: 'node', x, y, empty }`), so a felled tree shows its
stump and a spent face its mark for everyone.

The realm's nodes are a living-world system (key `resources` in `game.world_state`, docs/server/LIVING_WORLD.md): saved with the
world every minute and at shutdown, restored at boot. The time the server was down counts toward a refill. At most
`NODES.keep` (30 000) nodes are kept; past that the least recently used ones that are not waiting for a refill are forgotten
(they come back full, as a new generation). The nobody-online test holds: nodes need no pulse, only their refill time.

## A stroke

`gather { op: 'start', x, y }` names a tile. The server checks what `game.js startGather` checks: a node there (or water to fish),
within 2 tiles (8 for fishing; 0.35 more for latency), not a ghost, the tool (pickaxe, hatchet or rod, in the pack or in the
hand), the grade's skill minimum (`SF.NODE_TIER_MIN`) for mining and lumberjacking, stock left, not overweight. Then the task
runs for `SF.GATHER_TIME` seconds; walking more than half a tile ends it, as offline.

When the time is up the stroke is resolved as one command (MP-01-04: all or nothing; a stroke the world could not undo stops the
process like any command):

- mining and lumberjacking (`finishStroke`): the hit chance is `SF.opposed(skill, grade difficulty)`; a hit yields 3 ore or 2 logs
  of the common material or, if the character's skill reaches the specialty's gate, the specialty half the time; 12% of mining hits
  also give 2 iron shards. If the backpack cannot take the yield, nothing happens at all (no stock, no skill, no wear).
- foraging: no skill and no tool in the Second Age; 1 reagent (2 at grade 3 and up) of the ground's kind, with its grade.
- fishing: the rod wears with every cast; a bite is a brine perch (with its grade); with a full pack the fish slips back.
- the tool loses one use per stroke and breaks at 0 (a held one leaves the hand and others see the hand empty); the skill learns
  from the stroke as offline (`SK.use` with the harvest windows), stats with it.
- the yield is saved at once with one economy journal row (`op 'gather.<skill>'`, items to the character, no gold); a stroke that
  only wore the tool is saved with the next save, like weapon wear.

The next stroke starts by itself while the character stays, the node lasts and nothing stops it (offline `again`).
`gather { op: 'survey', x, y }` surveys a rock face or reads a tree's grain (2 s): the answer names the specialty if the
character's skill reaches its gate. `gather { op: 'stop' }` ends what the character is doing.

Messages: `shared/protocol.js` (MP-05-04 paragraph). The page shows the game's own task bar, log lines, sounds and target panel
(Mine / Chop / Fish / Gather and Survey); E (Interact) works as offline: the selected node in reach, else the nearest one, else water.

## Not done here

- Quest hooks (the Quay and Abeerdoom tutorials' harvest steps) and Dena's loan pick at the Quay faces: quests are not online.
- Carving corpses. Smelting and crafting are online since MP-05-05 (`docs/server/CRAFTING.md`).
- A gathering yield is told to the page before its write commits (the stroke is not a client request, so MP-02-03's confirmation
  does not apply); a crash in that moment loses at most that stroke's yield, never anything else.

## Tests

`tests/server/unit/gather.test.ts` (the layer, protocol, a face mined out and refilled, moving, reach, ghosts, capacity,
contention, grades and survey, dungeon ore, fishing, a held pick breaking, the restart), and the browser flow
(`tests/e2e/online_flow.py`) mines at a Quay face with E.
