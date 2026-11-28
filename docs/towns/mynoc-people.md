# Mynoc: people, routines and services (v0.55)

Built in `src/mynoc-people.js`. Positions bind to building roles and named anchors from `src/mynoc.js` (MYNOC_PLAN), not to coordinates; a missing role or anchor falls back to an older building or the town centre.

## What already exists (must keep working)

The Minoc town is **Mynoc** (zone `mynoc`, `src/anniabreen.js`). Its people today:

| Actor id (from name) | Role | Today | In the new town |
|---|---|---|---|
| npc:hobb-mynoc-banker | banker | bank, 24 h | The Counting House, 24 h service point |
| npc:brega-forgemistress | smith (shop + trainer) | forge yard | Redbell Forge, smith |
| npc:tollin-mine-stores | miner (shop) | mine stores | Wick & Wedge, miners' provisioner |
| npc:sister-ewe-healer | healer | by the shrine | The Quiet Ward, 24 h resurrection and healing |
| npc:mynoc-warden, -2 | guard | patrol, one night watch | south gate and ore road |
| npc:durn-miner, npc:kessa-miner | resident miners | mine faces | crew A, bunkhouse |
| npc:fennick-woodcutter | resident | trees | kept, home in a cottage, sells pine to the forge |
| npc:mabry-cook | resident townsfolk | hall | cook at The Copper Kettle |
| npc:tobin-travelling-merchant | trader | Mynoc ↔ Vespar | arrives at the caravan camp |

Saves key townsfolk by these ids (`lifeSave`), so names stay. New residents are additive: an old save simply has no record for them and they start fresh.

## Resident roster (new names are original)

About 36 people with routines in Mynoc (today 13). Wardrobe roles are existing `SF.WARDROBE` roles unless marked NEW. Only clothing layers; creatures stay unarmoured.

| # | Establishment | Person | Role / wardrobe | Service |
|---|---|---|---|---|
| 01 | Redbell Forge | Brega (existing) | smith / blacksmith | smith shop + Blacksmithy, Arms Lore, Mining lessons; player forge and anvil |
| 01 | Redbell Forge | Jory, forge apprentice | resident / blacksmith | none (carries stock rack ↔ hearth) |
| 02 | Rivet House | Ansel, armourer | armourer (NEW shop) / blacksmith | armour-only stock; paid repairs (NEW, see gaps) |
| 03 | Charter Hall | Odo Harrow, town clerk | clerk (NEW) / noble | noticeboard dialogue: town news, raids on the cart road, work notices |
| 04 | Counting House | Hobb (existing) | banker | bank |
| 04 | Counting House | Pim, courier | resident / villager | none (calls after the morning weighing) |
| 05 | Bridle Yard | Wat, stablehand | stable / farmer | Taming, Animal Lore, Veterinary, Herding lessons (same as Dorn) |
| 06 | The Hollow Fiddle | Lark, fiddler | musician (NEW wardrobe: traveller + lute prop) | sells lutes; Musicianship, Peacemaking, Provocation, Enticement lessons |
| 07 | The Cleaver Block | Hesk, butcher | butcher (NEW shop; wardrobe cook) | raw and roast meat; buys hides and meat |
| 08 | Wick & Wedge | Tollin (existing) | miner shop | pickaxe, tongs, lantern oil, repair kit, bandage, roast meat |
| 09 | The Milepost | Dalla, outfitter | outfitter (NEW shop) / merchant | bedroll, kindling, blank map, cloak, boots, knife, rod, hatchet, bandage, roast meat, lantern oil (travel kit, no mining tools) |
| 10 | The Quiet Ward | Sister Ewe (existing) | healer | resurrection, Healing/Anatomy lessons |
| 10 | The Quiet Ward | Brother Tam, orderly | resident / priest | none (linen, herb beds) |
| 11 | Petition House | Counsellor Imre Vane | counsellor (NEW) / elder | directions to every service, work and help dialogue |
| 12 | The Iron Oath | Veteran Gorm Ashby | trainer | arms lessons (existing trainer list) |
| 12 | The Iron Oath | Rook and Elsie, recruits | resident / villager | none (drill in the yard) |
| 13 | The Weigh House | Sabine Coll, weighmaster | weighmaster (NEW) / assayer | buys ore and bars; ledger shows Mynoc's ore stores; residents' hauls arrive here |
| 14 | Deepdelvers' Hall | Marrok Dunn, shift boss | shiftboss (NEW) / miner | mining guild board (see gaps) |
| 15 | Cog & Pin | Tess Copperpot, tinker | tinker / tinker | tinker shop + Tinkering lessons |
| 16 | Beam & Measure | Oswin Marl, master builder | architect (NEW) / scholar | dialogue on local building |
| 16 | Beam & Measure | Fen, surveyor | resident / villager | none (takes measurements outside) |
| 17 | Barkvat Yard | Rurik, tanner | tanner (NEW shop) / tanner | hide, strap, leather pieces; buys hides |
| 18 | The Copper Kettle | Bess Kettleby, publican | innkeeper / innkeeper | innkeeper shop + Cooking, bard lessons |
| 18 | The Copper Kettle | Mabry (existing) | resident / cook | none (receives the butcher's delivery) |
| — | Mining camp | Garth, ore carter | resident / miner | none (drives the ore run) |
| — | Mine crews | Durn, Kessa (existing) + Brannoc, Ilsa, Cobb, Wynn | resident miners | none (real strokes on real nodes) |
| — | Foreman's house | Foreman Hadley | resident / villager | none (reads the noticeboard, visits the shift boss) |
| — | Caravan camp | Mother Orla, caravan cook; Dace, caravan hand | resident / trader | none (campfire, wagons) |
| — | Town | Fennick (existing), Old Wenna (elder) | resident | none |
| — | Guards | Mynoc warden ×2 (existing, posted at Charter Square and on the ore road) + ×2 new (south gate, monument) | guard | patrol; night watches at Charter Square, the south gate and the ore road |

Households: crew A and B miners in the bunkhouse; Garth, Fennick and Wenna in cottages; Hadley in the foreman's house; Jory, Tess, Hesk and Ansel in rooms over their shops; Bess and Mabry live in at the inn; the caravan folk sleep at the camp.

## Routines

All times in game hours. Schedules are preferences: danger, hunger and fatigue still override (existing `lifeThink`).

- **Shift change.** 05:30 crew A musters at Deepdelvers' Hall and the shift boss assigns faces; 06:00 up Lamp Lane to the mine. 13:15–14:15 handover at the mine mouth (crew B arrives from its 13:00 muster), a `ShiftChanged` event per miner. Crew A then leaves its last haul and goes to the Copper Kettle 15:00–19:30. Crew B works 14:15–21:30, then the tavern until 23:15. Hauls go to the mining camp; the town is quiet by 23:30.
- **Ore delivery.** Garth loads at the mining camp (ore from `LIFE.stock` hauls), pulls off at the mine pull-off, drives the ore road to the Weigh House (07:30, 11:00, 15:30), Sabine records the load (ledger line + chalk tally event), then the cart goes on to the forge yard pull-off and Jory carries bars in. Pim walks Weigh House → Counting House after the 07:30 weighing.
- **Forge cycle.** Brega 06:00–17:30: heat at the forge, hammer at the outdoor anvil, quench at the slack tub, on a loop with sound; Tess walks parts to the forge at 14:00 and back.
- **Butcher run.** Hesk prepares cuts 06:00–09:30, carries a wrapped order down the kitchen lane to Mabry at 10:00.
- **Evening trade.** Shops keep shop hours (06:30–18:00); the Milepost stays open to 20:00 for late arrivals; the tavern 09:30–01:00; Lark rehearses 13:00–16:00 and plays 19:00–22:30 at the Hollow Fiddle.
- **Night watch.** 19:00–06:00 three wardens stand watch (Charter Square, south gate, ore road) and one keeps patrolling; they answer crimes through the existing law system. Bank and Quiet Ward never close.
- **Background life.** Wat feeds animals 06:00 and leads the pack mule to the loading point at 08:00; Fen surveys three points 10:00–12:00; the clerk posts a notice at 09:00 and 16:30 and Hadley reads the board at 09:15; Old Wenna does the washing at the well; recruits drill 08:00–12:00 while residents walk round the yard, not through it; caravan folk keep the fire 18:00–23:00.

## Edge cases

- **Blocked doors and occupied spots.** The navigator's door handling and 6 s watchdog stay. Indoor spots are chosen only from floor tiles wholly clear of furniture and open to a side, spread by person, so nobody aims for a pocket behind a bed or counter.
- **Time skips and reloads.** Everyone resumes where the clock says (`lifeResume`), errands included: an errand in progress resumes at its current leg.
- **Old saves.** No save format change: new residents add records under the existing `life.npcs` map, and the camp and forge piles are extra keys in the existing `life.stock.mynoc` map. The test loads a save made by v0.43 and checks Durn keeps his purse and memory.
- **Leaving the region.** Tier C stops stepping them; they reappear by schedule (existing tiers rule). The ore cart and the merchant keep tier B on the road.
- **Death.** New residents use the existing NPC death and return rules (`src/npcdeath.js`).

## Performance

31 more actors with routines (68 in all). With every actor stepped (`?tiers=off`) a simulation step costs about 0.1 ms more than with `?mynocpeople=off` on the same machine (2.4 vs 2.3 ms). With tiers on, away from Mynoc they rest in tier C. `tests/perf/phone.py` now also measures Charter Square.

## Services with no backing system yet

1. **Paid armour repair** (Rivet House). Built: a Repair tab at Ansel's, gold for the lost durability, repaired at skill 95 with the usual risk to the maximum.
2. **Mining guild quests** (Deepdelvers' Hall). The only mining quest, M1 "A Vein by the Water", is given by Dena at the Saltmarsh Quay and uses the Quay faces. Moving it would break the starter route. Built for now: the shift boss shows the shift board and the town's ore, and sends new miners to Dena. A Mynoc mining quest is still to write.
3. **Weigh House buying ore.** Every shop already buys everything at 40%. Built: the weighmaster pays 60% for ore and 55% for bars (tanner and butcher pay more for hides and meat); the ore ledger is on the shift board and noticeboard.
4. **Pack animals and the ore cart.** No pack-animal or cart entity exists. The ore cart is drawn behind Garth from `e.towing` (layout thread); the pack mule is not built.
5. **Music performance.** No performance system; Lark's evening set is a schedule plus ambient music, and lessons use the existing bard trainers.
6. **Architect and housing.** No player housing; Oswin is dialogue only.
7. **Noticeboard.** No notice system; the clerk's board shows lines built from live state (ore weighed, raids, deaths, crew wanted).
8. **Shop stock** is infinite (phase 7 economy); deliveries move ledger numbers, not shop stock.
