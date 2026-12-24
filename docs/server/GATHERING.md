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

## Seen at work

Everyone in view can see what a player is busy with, so the page draws the
swing and the tool (`src/npc3d.js` `n3Clip`) and the chips, sparks and splashes (`src/worldfx.js` `others`), both from one clock (`toilAt`).
The server never sends strokes: twice a second `toilStep` (`server/src/world/toil.ts`) looks at who began, changed or ended their
work (idle at two looks running, so the pause between two items is no news) and sends each viewer one `combat { k: 'toil', l }` with a row per worker: `[nid, skill, x, y]` at a node, `[nid, craft]` at a
bench (`smelt` and `repair` too), `[nid]` when it ended. Whoever comes into view later reads it from the worker's `actor.enter`
(`wk`). It says nothing of the recipe, the item or the result, and a hidden worker is told to nobody.

## Busy ground

A node still runs dry and you still move on, as in the old game. What changes online is how soon a spent node comes back when many
people work the same stretch of land (`server/src/world/regrowth.ts`; the 12-18 staging hour of 100 load bots on v0.321 had its
gatherers almost idle by the last quarter: a grade 1 face holds 8 strokes, about 20 s of one miner's work, then rests 120 s).

- The land is cut into 32 m cells; the ground around a node is its cell and the eight around it (about 100 m a side, as far as a
  gatherer walks to the next node).
- **Supply**: what that ground gives by itself, in yielding strokes a second: the sum over its nodes of the same kind and grade of
  stock / refill (`SF.REGIONS`, a dungeon level's own stock, 6 to 11 for forage over 300 s). Worked out once a cell from the layer.
- **Demand**: the characters working that ground now, each counted once (where it last started or made a stroke, within 180 s, so a
  crowd standing at spent nodes still counts), times what one gatherer draws (`CROWD.draw`: 0.33 yielding strokes a second for
  mining and lumberjacking, 0.6 for forage). Townsfolk do not count; their strokes take the same refill time.
- A node that runs dry refills in its region's time divided by the speed-up `demand × 1.5 / supply`, never below 1 (one gatherer
  alone always gets the region's time, as offline) and never above `CROWD.max` (6), and never sooner than 20 s.

Economy: one gatherer still yields at most what one gatherer alone on fresh ground yields (a stroke takes its time), which is the
rate `tools/economy/shop_purses.py` and the economy sim already count for every miner, and a ground as a whole gives at most 6 times
its own supply. Nothing new is made: no extra stock, no bigger yields, no new nodes; spent nodes come back sooner only while the crowd
is there. Heads are not saved; a node's refill time is decided when it runs dry and saved with it as before.

`node --import tsx tools/economy/gather_crowd.ts [--heads 100] [--before]` plays a crowd for an hour on the real layer (the Quay
faces the load bots work, the King's Mine and the woods west of Abeerdoom, one third each), with the server's own nodes, and
checks that every ground still yields at least half the lone rate a head in the last quarter, that no head beats a gatherer
alone, and that no ground gives over 6 times its supply. 100 gatherers, seed 1 (yielding strokes a minute a head, lone 18.7):

| ground | before | busy ground |
| --- | --- | --- |
| Quay faces (34 heads, 148 faces) | 9.4 | 13.4 |
| King's Mine (33 heads) | 17.5 | 17.6 |
| Abeerdoom west woods (33 heads) | 14.8 | 14.9 |

At 200 gatherers the Quay goes from 5.3 to 13.0 and the west woods from 10.0 to 13.5. The King's Mine mountainside is big enough
for any launch crowd by itself. The offline game is one player, who never outdraws the ground: offline refills are unchanged.

## Ground banks (8 m squares)

Owner, 2026-12-18 ("we should make 8x8"): on top of every node's own stock, each 8 m square of land holds one shared bank per kind
(ore, wood, fish), as the old game's resource banks did. Rules, numbers and why: `docs/design/GROUND_BANKS.md`; code `SF.BANK` and
`SF.bank*` in src/rules.js (both games), `Nodes.bank` / `peekBank` / `bankRefillNow` in gather.ts, the refusal and the take in
`refuseStart` / `resolve`, the crowd speed-up for banks in regrowth.ts (`bankSupplyNear`, `CROWD.bankHeadroom` 3, `bankMax` 20,
`bankMinRefill` 30 s). The banks of squares worked this cycle are saved in the same `resources` row (`banks: [key, n, max, left]`;
a row from before has none and every square starts full; the time down counts toward the refill). Survey replies carry `ground`
(what the square still holds) and `groundLeft` (minutes until a dry square is back). Townsfolk and forage draw on no bank.

The crowd tool plays the banks too (`--no-banks` for without). 100 gatherers, seed 1, yielding strokes a minute a head in the last quarter hour (lone about 18.5):

| ground | busy ground, no banks | with banks |
| --- | --- | --- |
| Quay faces (34 heads, 148 faces) | 13.2 | 9.8 |
| King's Mine (33 heads) | 17.5 | 16.7 |
| Abeerdoom west woods (33 heads) | 15.3 | 14.2 |

All three checks pass at 100. At 200 the King's Mine (15.4) and the west woods (12.5) hold; the Quay faces (67 heads on 148
sparse faces) drop to 8.7, under the tool's half-the-lone-rate bar (9.2): that is the banks doing their job on a small, crowded
field, and the King's Mine beside Abeerdoom takes any launch crowd.

The load bots (`tests/server/load/population.ts`, `gameplay.ts`) now spread like players: 120 faces and 90 trees laid out near the
Quay (homes still among the nearest 40), where they used 40 faces and 30 trees, so a crowd moves on across the whole ground.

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
contention, grades and survey, dungeon ore, fishing, a held pick breaking, the restart), `tests/server/unit/regrowth.test.ts`
(busy ground: alone, a crowd, the bounds, a short run of the crowd tool), and the browser flow
(`tests/e2e/online_flow.py`) mines at a Quay face with E.
