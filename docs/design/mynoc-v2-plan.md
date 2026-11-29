# Mynoc v2: the mining town plan

Mynoc is Shardfall's Minoc. It already exists in `src/anniabreen.js` (zone id `mynoc`, shrine `mynoc`, the Mynoc Mine, the
cart road to Vespar, the forest-fork road from the south, NPC ids such as `npc:hobb-mynoc-banker`). v0.55 rebuilds it in
place: same name, id, shrine tile, mine, roads, world connections and NPC names, so saves and quests keep working.

The data lives in `src/mynoc.js` (`MYNOC_PLAN`). The plan image is drawn from it on the real grid:
`node tools/mynoc/plan_json.js > plan.json && python3 tools/mynoc/render_plan.py terrain.json plan.json plan.png`.

## Facts from the existing game that shape the town

- **Projection:** 2:1 isometric, tile 64×32 px (`HW 32, HH 16`), one height unit = 39.19 px. Walls are 112 px sprites, about one storey.
- **Draw order:** every placed piece has a depth `d` (normally `x + y`); kit walls on the near side fade to 35 % and the roof to 12 % while the player is inside (the roof cutaway).
- **Character scale:** 128×128 cells, feet at (64, 106); a person is about 1.7 tiles tall on screen, a wall about 1.4.
- **Buildings:** `kitBuilding(x, y, w, d, door, mat, role)`: floor cells `[x, x+w) × [y, y+d)`, `d` even (roof pairs), walls on grid edges, the door in the middle of the south or north wall. v0.55 adds open fronts (forge, weigh house, stable, tannery).
- **Grid:** Anniabreen is drawn in a local frame, then stretched ×1.35 between towns (`annStretch`). Towns move as rigid blocks by whole tiles. Mynoc's block grows from `[500,192,654,322]` to `[486,186,664,344]` with its move pinned at `(202, 90)`, so every old Mynoc tile stays where it was in the world. Global = local + 640 + (202, 90).
- **Terrain:** the Hammerback spur (cliff) fills the north-east; the adit leaves it at (589, 284); the river rises at (603, 290) and runs south-east. Arrivals come from the south (forest fork) and the south-east (Vespar cart road).
- **Phones:** at most 600,000 back-buffer pixels; the town stays within the existing piece and light budgets (about 30 buildings, procedural props drawn only on screen).
- **Saves:** positions are global tiles; door state is keyed by door position (a moved door simply starts open); NPC ids come from names. No save format change is needed.

## The 18 establishments

| # | Brief | Name | Footprint (x, y, w×d) | Door | Build | District | People and activity |
|---|---|---|---|---|---|---|---|
| 1 | Blacksmith | Redbell Forge | 560, 294, 10×4 | S, open front | stone | Ore Road | Brega the forgemistress at hearth and outdoor anvil; apprentice carries stock. The player's forge and anvil |
| 2 | Armourer | Rivet House | 561, 306, 6×4 | S | stone, slate | Rivet Row | armourer fits customers; finished armour, repairs |
| 3 | Town hall | Charter Hall | 525, 294, 10×6 | S | stone base | Charter Square | clerk posts notices on the street noticeboard |
| 4 | Bank | The Counting House | 541, 296, 9×4 | S | dressed stone | Charter Square | Hobb the banker at the counter; courier after the morning weighing |
| 5 | Stable | Bridle Yard | 597, 306, 10×4 | S, open stalls | timber | Rivet Row / cart road | stablehand, muddy paddock, trough, loading point on the Vespar road |
| 6 | Music hall | The Hollow Fiddle | 511, 300, 12×6 | S | timber | Fiddle Street | rehearsal by day, small audience at night |
| 7 | Butcher | The Cleaver Block | 527, 280, 6×4 | S, rear yard | timber | Lamp Lane | morning cuts, delivery to the Kettle's kitchen by Kettle Lane |
| 8 | Miners' provisioner | Wick & Wedge | 571, 281, 8×4 | S | timber | Lamp Lane (walk to the mine) | Tollin's mine stores: lamp oil, rope, picks, handles |
| 9 | Travellers' provisioner | The Milepost | 546, 322, 8×4 | S, awning | timber | South Gate | bedrolls, packs, rations for arrivals |
| 10 | Healer | The Quiet Ward | 577, 306, 8×4 | S | whitewashed stone | Rivet Row (beside the ore road) | Sister Ewe; herb beds |
| 11 | Counsellors' hall | Petition House | 522, 318, 8×4 | S, road sign | stone | South Gate | local adviser: directions, work, help |
| 12 | Warriors' guild | The Iron Oath | 497, 318, 10×4 | N onto its yard | timber | Fiddle Street | veteran drills recruits in the fenced yard; the street passes outside it |
| 13 | Mining cooperative | The Weigh House | 577, 292, 8×4 | S, open front | timber | Ore Road | weighmaster, cart scale, ore bins, chalk tally |
| 14 | Miners' guild | Deepdelvers' Hall | 555, 278, 12×6 | S | old stone | Lamp Lane | shift boss, shift board, seam maps; home of mining quests |
| 15 | Tinker | Cog & Pin | 569, 306, 6×4 | S | timber | Rivet Row | tinker, repaired cartwheel outside |
| 16 | Architect | Beam & Measure | 499, 300, 8×6 | S | stone | Fiddle Street | master builder; surveyor at three survey points |
| 17 | Tanner | Barkvat Yard | 612, 322, 8×4 | S, open shed | timber | Barkvat edge | tanner, hide frames and vats by the river |
| 18 | Tavern | The Copper Kettle | 537, 278, 12×6 | S, porch; kitchen on Kettle Lane | timber | Lamp Lane | publican, cook, the miners' table; rooms upstairs |

Homes: Foreman's house (stone, 8×6), Bunkhouse (12×4, sleeps 8), seven miners' cottages (6×4) stepping up the slope on Lamp
Lane, Steep Row and Ridge Row, and rooms over the Kettle, the Cleaver Block, Wick & Wedge, Cog & Pin and Rivet House.

Landmarks: the founders' monument (Charter Square), Hammerback Ridge (the spur), the cave entrance (the Mynoc Mine mouth),
the mining camp (tents, rails, spoil, ore carts) and the caravan camp (wagons, tents, fire) by the South Road.

## Routes

- **Southern arrival:** the South Road passes the caravan camp, the Milepost and the Petition House sign, then opens onto Charter Square with the bank ahead.
- **Charter Square:** monument, well, benches, bank, Charter Hall and the noticeboard; the shrine stays on its old tile. The square is 25×13, so a cart passes someone at the bank.
- **Ore Road:** mine mouth → mining camp (cart pull-off) → Weigh House (scale) → forge yard (pull-off) → square. Tinker's Cut branches to Rivet Row (armourer, tinker, healer).
- **Workers' quarter:** Lamp Lane runs from the cottages to the mine mouth behind the forge and weigh house, so workers never cross the yards. Kettle Lane, Steep Row (bent round exposed bedrock) and Ridge Row lead home.
- **Artisan streets:** Fiddle Street (architect, music hall, Iron Oath) to the west; the Vespar cart road leaves by Rivet Row past the stable; the tannery sits downstream on the edge.

## The three walks

1. **First visit:** South Gate → Counting House (target 5–12 s at walking pace).
2. **Working miner:** Counting House → Wick & Wedge → Lamp Lane → mine mouth (10–22 s).
3. **Loaded cart:** mine mouth → mining camp → Weigh House scale → Redbell Forge (4–12 s at walking pace).

Each junction is marked by a landmark (monument, noticeboard, weigh scale, forge chimney), a change of surface (cobbled square and roads, packed-earth lanes, spoil at the mine) or a pictorial sign.
