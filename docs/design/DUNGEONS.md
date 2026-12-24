# Shardfall dungeons

Owner decisions (Asmax, 2026-11-29): every dungeon has its own theme and difficulty tier; inside a dungeon the upper levels are easier and each level down is harder, with the boss at the bottom. Every dungeon has real mining veins, and the deeper the level, the better the ore. Only existing creatures: bosses are existing creatures scaled up, tinted and given the boss flag; the Crimson Tithe cult (Wyrmhold, the one brutal dungeon) is ordinary human NPCs. Art is Blender on the owner's PC; 0 Ludo credits. A "Reduced gore" option (heads become effigies, blood becomes dark water) lands together with Wyrmhold's gore (built: Options → Reduced gore). Build order starts with Hollowdeep; one dungeon per PR and version.

## How a dungeon works in the game

- **Same map, no loading screen.** Each level is a sealed 90×90 pocket of the one world map (`LEVELS` in `src/game.js`: `dg` dungeon, `zone`, `name`, mining `grade`). Stairs move you there at once (`STAIRS`, `worldTick`), with a half-second fade from black. A save is still a spot on the map, so no save format change is needed for a new dungeon.
- Pockets sit in empty sea, away from all land (Sunken Bell: the Saltmarsh corners; Hollowdeep: x 10–300, y 1420–1510; Liar's Keep: x 310–600, y 1420–1510; Gilt Maw: x 2330–2610, y 1420–1510 in the south-east sea; Sorrowstone: x 2330–2610, y 1315–1405 and x 2520–2610, y 1220–1310 in the eastern sea just north of Gilt Maw. On the south-west row only x 610–700 is still clear of the Southern Reach. Wyrmhold: x 2330–2515, y 1125–1310 (four pockets at x 2330 and 2425, y 1125 and 1220). Still clear for later: x 2520–2610 at y 1125, and x 2330–2610 at y 1030; scan for 98×98 squares of open water before use). Underground, the renderer draws only the level you are on and only that level's own props (`p.dun`).
- A new dungeon generates from its own seeded stream after the rest of the world, so nothing outside its pockets moves (the Hollowdeep smoke test and `tools/export-world.py --check` both see this).
- Rock faces in a level roll their ore from that level's table (`SF.DUNGEON_ORE[zone]` in `src/rules.js`); mining gates (`SF.METAL[m].mine`) still apply. Levels without a table use their grade's region table (`SF.REGIONS`).
- Creatures: spawners in rooms, one ecosystem region per level (`dungeon:<zone>`). Bosses use the Bellkeeper's rules (`boss`, `delay`, `aoe`, `ranged2`, `ward`).
- **Sunken Bell art:** the Blender kit `bell-v1` (`docs/art/ENVKIT_BELL_V1.md`, 0 Ludo credits): barnacle columns, nets, kelp, barrels, anchor, chain, ribs, pews, lamps and the fallen bell, dressed through `dunDress` (stream 7300 plus the level).
- Online: all six dungeons run on the server too (MP-05-09): stairs, every spawner and boss, dungeon ore and the Reduced gore option (`docs/server/MP_BACKLOG.md`).

## Hollowdeep (tier 3, v0.91) — built

The abandoned mine under the Northern Ridge (Despise in spirit). `src/hollowdeep.js`, test `tests/hollowdeep-smoke/run.py`.

| Level | Zone | Mining grade | Creatures | Rock faces | Ore table (specialty roll per face) |
|---|---|---|---|---|---|
| 1 · upper galleries | `hd1` | G2 (needs 55) | ratmen, lizardmen, one earth elemental | 8 | iron 14, dull copper 10, shadow iron 12, copper 18, bronze 18, golden 14, agapite 10, verite 4 |
| 2 · drowned shafts | `hd2` | G3 (needs 80) | ogres, trolls, earth elementals, lizardmen | 10 | iron 8, copper 8, bronze 14, golden 18, agapite 22, verite 20, valorite 8, mithril 2 |
| 3 · the hollow heart | `hd3` | G3 | earth elemental packs, trolls, ogres; the Hollow Mother | 12 + up to 5 in the boss cavern | iron 4, bronze 8, golden 14, agapite 22, verite 28, valorite 18, mithril 6 |

Faces hold 18 / 20 / 24 strokes (a surface G3 seam holds 16). Level 1 is richer than the G2 frontier, level 2 matches the G3 Bell seams, level 3 is the best ore in Anniabreen; valorite is never on level 1 and stays under a quarter of the faces even at the bottom (and a stroke yields it half the time, at Mining 99).

- **Entrance:** the cave mouth at the Hollowdeep site (an earth elemental still guards it outside). The miners' old camp by the stairs on level 1 has a working forge and anvil, timber, crates and a pick rack; nothing spawns there.
- **The Hollow Mother:** the earth elemental at 2.6× size (art scale 1.75), moss-tinted from the earth elemental's own sheet, 700 hp, 40–56 melee, a 2.8 m stomp, a thrown stone (26–36, range 8) and a ward. Loot: 350–600 gold, iron bars, verite and valorite ore; plate chest and leggings, great helm, war hammer and a pickaxe as rare drops; two tier-3 chests in her cavern.
- **Chests:** level 1 tier 1–2, level 2 tier 2, level 3 tier 3 (trapped half the time from tier 2, as in the Bell).
- **Art:** the Blender kit `hollowdeep-v1` (`docs/art/ENVKIT_HOLLOWDEEP_V1.md`): kit floors (`dunGroundId`), rock faces, smelter and lanterns drawn in place of their tiles (`dunTall`), props through `hdProp` (kit piece where it exists, procedural fallback). A surveyed, identified face is tinted to its metal from the R mask (`hdTinted`).

## Liar's Keep (tier 2) — built

The ruined tower of illusions on Moonglen (Deceit in spirit): nothing is what it seems. `src/liarskeep.js`, test `tests/liarskeep-smoke/run.py`. It sits between the Sunken Bell and Hollowdeep: creatures average about 55 / 59 / 62 difficulty by level (the Bell runs 55 to 73, Hollowdeep 64 to 80), and its boss has 560 hit points (Bellkeeper 450, Hollow Mother 700).

| Level | Zone | Mining grade | Creatures | Rock faces | Ore table (specialty roll per face) |
|---|---|---|---|---|---|
| 1 · the gatehall | `lk1` | G1 | skeletons, zombies, ratmen | 4 | iron 40, dull copper 24, shadow iron 18, copper 14, bronze 4 |
| 2 · the mirror stair | `lk2` | G2 | mummies, ghouls, skeletal mages, ratmen; two mimic chests; a vault | 5 | iron 20, dull copper 12, shadow iron 14, copper 20, bronze 18, golden 10, agapite 6 |
| 3 · the throne of lies | `lk3` | G2 | wraiths, skeletal knights, a mummy; two mimic chests; a vault; the False King | 6 | iron 16, dull copper 10, shadow iron 12, copper 18, bronze 20, golden 14, agapite 8, verite 2 |

Faces hold 12 / 14 / 16 strokes. Level 1 beats the G1 table, level 2 is about G2, level 3 stays under Hollowdeep's first level; there is no valorite anywhere in the keep.

- **Entrance:** the old keep's door on Moonglen (the mummy that guards it outside stays). The mouth's minimap badge lights up because the site is open.
- **The False King:** the mummy at 1.6× (art scale 1.45), its own sheet painted gold through the colour mask, with a crown drawn on his head. 560 hp, 42–58 melee, a 2.4 m slam, a thrown curse (spell circle 5, range 8). At half his life he splits once: two pale reflections of him (60 hp, no loot) step out and fade after 40 s. Loot: 250–450 gold, bandages and cloth; ring, necklace, bracelet, robe, cloak and kryss as rare (magic) drops; two tier-3 chests in the throne hall.
- **Mimic chests:** two on each of levels 2 and 3. Opening one wakes a mimic (110 hp, 22–32, procedural chest art that gapes when it moves or bites; gold, lockpicks, rare jewellery). Detecting Hidden marks one as "trapped", and interacting then warns first ("it breathes"). A slain mimic's chest comes back after 15 minutes, never while you stand beside it.
- **False walls and levers:** levels 2 and 3 each hide a small vault reached by a one-wide passage whose first stone is a false wall. A lever in the hall beside it opens it (and one inside the vault means nobody is shut in after a reload; the walls close again on a fresh load). Each vault holds two chests, tier 3 on the throne level.
- **Chests:** level 1 tier 1–2, level 2 tier 2, level 3 tier 2–3 (trapped half the time from tier 2, as in the Bell).
- **Art:** the Blender kit `keep-v1` (`docs/art/ENVKIT_KEEP_V1.md`): gilt cracked mirrors, theatre masks, drapes, banners, candelabra, the throne, levers (the sprite flips when the wall opens), statues, armour stands, banquet tables, bookcases, columns, rubble and glass shards; extra hall dressing through `dunDress`. The carpet and the mimic stay procedural.

## Gilt Maw (tier 4) — built

A collapsed treasury swallowed by a serpent nest (Covetous in spirit): gold everywhere, and nearly all of it bites. `src/giltmaw.js`, test `tests/giltmaw-smoke/run.py`. It sits above Hollowdeep: creatures average about 67 / 86 / 89 difficulty by level (Hollowdeep 64 to 82), and its boss has 900 hit points (Hollow Mother 700).

| Level | Zone | Mining grade | Creatures | Rock faces | Ore table (specialty roll per face) |
|---|---|---|---|---|---|
| 1 · the counting rooms | `gm1` | G2 | alligators, lizardmen, a giant serpent; 3 hoard piles | 4 | iron 8, dull copper 6, shadow iron 12, copper 18, bronze 22, golden 20, agapite 10, verite 4 |
| 2 · the vault coils | `gm2` | G3 | giant serpents, ogres as vault guards, alligators; 4 hoard piles | 5 | iron 4, copper 10, bronze 18, golden 30, agapite 24, verite 12, valorite 2 |
| 3 · the hoard | `gm3` | G3 | giant serpent pairs, ogres; 6 hoard piles round the boss; the Gilded Wyrm | 6 | bronze 10, golden 32, agapite 32, verite 22, valorite 4 |

Faces hold 16 / 18 / 20 strokes. The golden dungeon: golden and agapite are at least 30% of every level; level 1 beats Hollowdeep's first level, the deep levels stay under Hollowdeep's (still the mining dungeon); valorite at most 4%, no mithril.

- **Entrance:** the old sealed cave in the north-east cliffs above Vespar (`FRONT_SITES` `giltmaw`, about 1923, 606). The mouth's minimap badge lights up because the site is open.
- **The creatures:** the alligator and the giant serpent had their own pack v1.3.0 sheets but no stat line; they are now Bestiary 2.0 own-art creatures (`B2` in `src/bestiary2.js`, alligator from the bear by the official uo.com numbers, giant serpent from the troll by the community numbers, its bite poisons one time in three). The living wilds already listed them for the swamps, so four wild spawners appear there too (new keys; no older spawner moved).
- **The Gilded Wyrm:** the giant serpent at 2.6× (art scale 2.3), its own sheet painted gold through the colour mask. 900 hp, 44–60 melee with a Deadly-capped poison bite, a 2.8 m tail sweep, spat venom (22–32, range 7). At half its life the hoard stirs once: three wyrm brood (70 hp, no loot) come out and slither away after 45 s. Loot: 700–1100 gold, spined hides, golden and agapite ore; ring, necklace, bracelet, verite and (rarely) valorite ore as rare drops; three tier-3 chests in the hoard hall.
- **Greed:** every chest in the Maw is trapped (70 on level 1, 85 below; Remove Trap or pay for it). Hoard piles pay 25–70 / 50–120 / 90–200 gold once; a pile may wake what sleeps in it (an alligator up top, a giant serpent below, about a third to nearly half the time). Take more than three piles on one level and the Maw curses you (poison). Taken piles refill after 20 minutes out of sight, and the level forgives you once all of its piles have.
- **Art:** the Blender kit `keep-v1` (`docs/art/ENVKIT_KEEP_V1.md`): hoard heaps (a small heap once taken), coin spills and stacks, counting tables, cracked round vault doors, serpent bones, gilded urns, braziers and columns, the golden idol, broken chests and shed skins; extra hall dressing through `dunDress`.

## Sorrowstone (tier 5) — built

An old crypt city of shame and grief: cold, quiet and mournful rather than gory. `src/sorrowstone.js`, test `tests/sorrowstone-smoke/run.py`. It sits above Gilt Maw: creatures average about 68 / 75 / 83 / 92 difficulty by level (Gilt Maw 67 to 89), and its boss has 1150 hit points (Gilded Wyrm 900). Bring magic cover: liches, elder liches and pale wraiths cast.

| Level | Zone | Mining grade | Creatures | Rock faces | Ore table (specialty roll per face) |
|---|---|---|---|---|---|
| 1 · the mourning court | `sr1` | G3 | mummies, ghouls, skeletal knights, a lich; 3 tombs, 1 shrine | 4 | iron 6, shadow iron 8, copper 20, bronze 26, golden 24, agapite 12, verite 4 |
| 2 · the ossuary | `sr2` | G3 | pale wraiths, mummies, skeletal knights, a lich; 4 tombs, 1 shrine | 5 | copper 10, bronze 22, golden 30, agapite 24, verite 12, valorite 2 |
| 3 · the bone cloisters | `sr3` | G3 | grave knights, skeletal knights, pale wraiths, liches; 4 tombs, 2 shrines | 5 | bronze 14, golden 28, agapite 30, verite 24, valorite 4 |
| 4 · the weeping throne | `sr4` | G3 | grave knights, elder liches, pale wraiths; 2 tombs, 2 shrines; the Lich of Sorrowstone | 6 | bronze 6, golden 22, agapite 34, verite 32, valorite 6 |

Faces hold 18 / 20 / 22 / 24 strokes. Every level beats Gilt Maw's matching level; the deepest stays under Hollowdeep's (still the mining dungeon); valorite at most 6%, no mithril.

- **Entrance:** the old sealed crypt in Mirefen in the Southern Reach (`FRONT_SITES` `sorrowstone`, 842, 1428). The mouth's map badge lights up because the site is open. The surface camp round it (`B2_SITES.sorrowstone`) is unchanged.
- **The creatures:** only existing undead and colour variants of their sheets: the pale wraith (the wraith painted grave-white, 150 hp, a circle 5 wail at range; the banshee stand-in), the grave knight (the skeletal knight's skeleton sheet in verdigris-black, 300 hp) and the elder lich (the Lich Lord's sheet in mourning violet, 380 hp, circle 6 bolts).
- **The Lich of Sorrowstone:** the Lich Lord at 2.4× (art scale 1.6), painted pale through its colour mask, on the Weeping Throne. 1150 hp, 46–64 melee, circle 7 bolts (40–56, range 10), a 3 m cold wave round it. At two thirds and at one third of its life it raises two grave knights from the throne hall's sarcophagi (140 hp, no loot, they crumble after a minute). Loot: 900–1400 gold, bone and reagents; robe, cloak, spellbook, ring, necklace, bone helm, verite and (rarely) valorite ore as rare drops; three tier-3 chests in the throne hall.
- **Shame:** every chest is trapped (95). Tombs (sarcophagi) hold grave goods once: 40–90 / 60–130 / 90–180 / 120–240 gold by level, a handful of reagents or bone, now and then a robe, cloak, spellbook or ring. Opening one may wake its dead (a mummy up top, a skeletal knight, then a grave knight; about a third to nearly half the time), and robbing a third tomb on one level draws a pale wraith that mourns the dead. Robbed tombs close again after 25 minutes out of sight.
- **Grief:** mourning shrines (1 / 1 / 2 / 2): lighting a candle heals you fully, restores mana and stamina, cures poison and forgives that level's shame. The shrine then burns down and is relit after 15 minutes out of sight.
- **Art:** the Blender kit `crypt-v1` (`docs/art/ENVKIT_CRYPT_V1.md`, rendered on the owner's PC, 0 Ludo credits): sarcophagi (closed and robbed), mourning shrines (lit and burnt down), veiled weeping statues, a kneeling winged mourner, ossuary walls of skulls, bone heaps, a skull pyramid, bone arches, pale columns, cold-fire braziers, coffins, urns, floor candles, carved floor slabs and the Weeping Throne; extra hall dressing through `dunDress` (stream 7171 plus the level).
- **Seeds:** layout `mulberry(7151)`, chests and traps `mulberry(7157)`, generated after Gilt Maw, so nothing outside the four pockets and the mouth's stair tile moves. Dungeon spawners are not exported to the server (as for every dungeon).

## Wyrmhold (tier 6) — built

The one very brutal dungeon: the Crimson Tithe, a human cult that pays a daemon in blood. `src/wyrmhold.js`, test `tests/wyrmhold-smoke/run.py`. It sits above Sorrowstone: creatures average about 80 / 85 / 89 / 93 difficulty by level (Sorrowstone 68 to 92), and its boss has 1600 hit points (the Lich of Sorrowstone 1150), the strongest in the game. Bring a group, healing and magic cover.

| Level | Zone | Mining grade | Creatures | Rock faces | Ore table (specialty roll per face) |
|---|---|---|---|---|---|
| 1 · the Tithe Gate | `wh1` | G3 | acolytes, gargoyles, a stone gargoyle, a flayer, a priest; 1 cage | 4 | copper 8, bronze 22, golden 30, agapite 24, verite 12, valorite 4 |
| 2 · the Trophy Halls | `wh2` | G3 | flayers, acolytes, priests, a stone gargoyle, a dread spider; 2 cages, 1 bowl | 5 | bronze 12, golden 28, agapite 32, verite 22, valorite 6 |
| 3 · the Slaughter Pits | `wh3` | G3 | cyclops and ogre butchers, giant serpents in the pits, flayers, priests; 2 cages, 1 bowl, blood channels | 5 | bronze 4, golden 20, agapite 34, verite 30, valorite 12 |
| 4 · the Red Altar | `wh4` | G3 | daemons, a Tithe high priest, priests, a cyclops; 1 cage, 1 bowl, blood channels; the Archdaemon | 6 | golden 12, agapite 28, verite 38, valorite 22 |

Faces hold 20 / 22 / 24 / 26 strokes. Every level beats Sorrowstone's matching level, and the Red Altar is the only place where valorite is a common roll (still under a quarter; mining gates apply).

- **Entrance:** the Greyspine cave in the far east (`FRONT_SITES` `wyrmhold`, 1985, 1206), still guarded by its two gargoyles. The mouth's map badge lights up because the site is open. With Wyrmhold built, every frontier dungeon mouth is open.
- **The Crimson Tithe:** ordinary humans, drawn by `src/npc3d.js` and dressed by `SF.WARDROBE.HOSTILE` (`tithe_acolyte` with cleaver and blood-red apron, `tithe_flayer` in leathers with a butcher knife, `tithe_priest` in a red robe and bone mask, `tithe_high_priest` in a dark robe and closed helm). Faction `tithe`: hostile to people, allied with daemons, giants and gargoyles. Flayers' blows open bleeding wounds (24 over 6 s, 40% of hits). Priests, once in a fight, slash a palm and call one bound daemon (gone after 45 s), then wait 40 s.
- **The daemon:** the pack's own daemon sheet (bestiary v1 art) gets a Bestiary 2.0 stat line (community values, 336 hp, circle 6). The bound daemon (170 hp, no loot) and the Archdaemon are colour variants of that sheet.
- **The Archdaemon:** the daemon at 1.45× height (art scale 1.5×), painted blood-red, on the Red Altar. 1600 hp, 52–72 melee, a 3.2 m wing sweep, circle 7 bolts (46–62, range 10). At two thirds of its life six hidden pools round the altar flood for 40 s (12 damage a second while you stand in one); at one third it tears two bound daemons out of the altar fire. Loot: 1400–2200 gold, reagents, valorite ore; dragon or plate helm, jewellery, spellbook and bone harvester as rare drops; four chests in the altar hall.
- **Brutal:** every chest is trapped (trap 100). Cages hold a captive: freeing one pays 80–320 gold by level and a gift, but the cage door raises the alarm and cultists come for you. Offering bowls pay well and call a bound daemon down on you. Blood channels in the pits and at the altar slow you. Cages fill again after 25 minutes and bowls after 20, out of sight.
- **Reduced gore** (Options): every gory piece (heads, blood pools and channels, carcasses, gibbets, the altar) swaps for its twin: heads become straw-and-cloth effigies, blood becomes dark water, carcasses become sacks. The default is full gore; the setting is saved with the other options, not in the character.
- **Art:** the Blender kit `tithe-v1` (`docs/art/ENVKIT_TITHE_V1.md`, rendered on the owner's PC, 0 Ludo credits): 30 pieces, gore ones with reduced-gore twins; extra hall dressing through `dunDress` (stream 8181 plus the level).
- **Seeds:** layout `mulberry(8161)`, everything else `mulberry(8167)`, generated after Sorrowstone, so nothing outside the four pockets and the mouth's stair tile moves. Dungeon spawners are not exported to the server (as for every dungeon).

## The full plan (draft 2, 2026-11-29)


**Revision 2:** built only from creatures we already have. No new Ludo creatures. Bosses are existing creatures made bigger, tinted or given the boss flag (colour variants, as the creature art rule allows). The Crimson Tithe cult is human NPCs only, dressed with the layered-armour system. Ludo spend drops to about 0 to 10 credits.

Design only, no code. Realm: Anniabreen. Original names only; UO in spirit.
Sources read: `src/frontier.js` (five sealed mouths), `src/game.js` (Sunken Bell, 3 levels, Bellkeeper), `docs/WORLD_SIMULATION_PROGRESS.md` (section 17), `docs/bestiary/ART_MANIFEST.md`, Ludo ledger. Creature ids marked **(verify)** should be checked against `MON` before build; **NEW** now only means a new data entry (a retint or boss variant of an existing sheet), never new art.

### 1. Difficulty ladder (across all six)

Rule inside every dungeon: **level 1 is easy, each level down is harder.** Boss on the deepest level. Mobs scale about +35% HP and +25% damage per level; loot tier rises with depth.

| Tier | Dungeon | Where | Levels | Intended for | Boss |
|---|---|---|---|---|---|
| 1 | Sunken Bell | by Abeerdoom, south-west of the West Gate (playable; moved 2026-12-03) | 3 | fresh characters | Bellkeeper (450 hp, exists) |
| 2 | Liar's Keep | Moonglen north tip | 3 | early adventurers | the False King (boss mummy) |
| 3 | Hollowdeep | north ridge | 3 | mid, melee/tank | the Hollow Mother |
| 4 | Gilt Maw | NE cliffs by Vespar | 3 | mid-high, poison/ranged | the Gilded Wyrm |
| 5 | Sorrowstone | SW crypt, Mirefen | 4 | high, needs magic cover | the Lich of Sorrowstone |
| 6 | Wyrmhold | far east, Greyspine | 4 | endgame, groups | the Archdaemon (boss daemon) |

Rough boss HP: 450 / 700 / 1000 / 1400 / 1900 / 2800. Numbers are placeholders to be tuned with the sim tools.

### 2. The one very brutal dungeon: Wyrmhold (tier 6)

Recommendation: the brutal one is **Wyrmhold**. It already sits in the far east with gargoyles and fits a demon cult. If you prefer another dungeon, the cult kit below moves unchanged.

**The Crimson Tithe**, a new cult that bargains with demons. It is just NPCs: ordinary humans, no special creature art.
- Look: butcher's aprons, blood-stained red robes, hooded priests, iron masks. Cultists use the existing layered gear system and `docs/art/NPC_COSTUME_MATRIX.md` (new cult robes, aprons and masks from Blender recolour masks, no Ludo).
- Ranks: Acolyte (melee, cleaver), Flayer (fast, bleed), Tithe-Priest (casts, summons imp), High Priest.
- Allies: daemon (exists), gargoyles (exist, the old Wyrmhold guards), cyclops and ogres (exist) as chained "butchers", dread spiders and giant serpents as pit beasts. No imp: Tithe-Priests summon a daemon instead.
- Boss: the Archdaemon, the existing daemon scaled up with a dark-red tint and the boss flag, plus a blood-pool phase. Deepest level.
- Levels: 1 **The Tithe Gate** (cultists on watch, gargoyles, easy), 2 **The Trophy Halls** (rows of hanging heads, flayers, priests), 3 **The Slaughter Pits** (cyclops, blood channels, dread spiders), 4 **The Red Altar** (daemons, High Priest, Archdaemon).
- Set dressing: decapitated human heads on chains and hooks (sprite kit, varied, some with hair/helmets), skull pyramids, blood channels and pools (decals, animated drip), gibbets, butcher tables, cages, bone chandeliers, red candle altars, inverted bells (nod to Ashfen).
- Loot: Tithe cleaver and flaying knife, blood-red robe set (recolour masks), daemon-bone items, rare Archdaemon crown piece.
- **Gore setting:** add a "Reduced gore" option (heads become wooden effigies, blood becomes dark water). Needed for App Store rating and younger players, and costs one prop swap table. Tell me if you want it.

### 3. The other five

### Sunken Bell (tier 1, exists)
Entrance (owner, 2026-12-03): the ruin on the harbour shore about 80 m south-west of Abeerdoom's West Gate (`ZONES.bellsite`, `genBellSite` in `src/game.js`), with a path to the West Road, a signpost and a line on the West Gate sign. The old ruin in Ashfen keeps its stones but its stair is rubble; the north Ashfen hatch still reaches level 1. The interior did not move.
Theme: drowned salvage ruin, brine and rust. Keep it the gentle starter.
Levels: upper vault (rats, wisps), drowned nave (sentinels, captains), bell chamber (Bellkeeper). Already built.
Additions: small, optional. Barnacle kit, hanging fishing nets and lanterns, a "sunken choir" ambience.
Loot: starter gear, salvage materials. Ludo: about 4 credits (a retexture tile or two). Blender: barnacle and net props.

### Liar's Keep (tier 2)
Theme: deceit, a ruined tower of illusions. Nothing is what it seems.
Levels: 1 **Gatehall** (skeletons, ratmen, cracked mirrors), 2 **The Mirror Stair** (mummies, false walls, mimic chests), 3 **The Throne of Lies** (wraith court, the False King).
Creatures: skeleton, ratman, mummy, wraith (exist). Mimic chest is a procedural chest-prop creature (no Ludo). False King is a crowned mummy: tinted, scaled up, boss flag.
Mechanics hooks: secret doors, trapped fake loot, a "reveal" lever. Set dressing: cracked mirrors, masks on walls, theatre curtains, torn banners.
Loot: illusion-themed rings, decoy-proof keys, bandage and cloth gear.

### Hollowdeep (tier 3)
Theme: despair under the mountain, an abandoned dwarven-style mining deep. Dark, wet, claustrophobic.
Levels: 1 **Upper Galleries** (ratmen, lizardmen, earth elementals single), 2 **The Drowned Shafts** (ogres, trolls, earth elementals), 3 **The Hollow Heart** (earth elemental packs, the Hollow Mother, a huge elemental).
Creatures: earth_elemental, ogre, troll, lizardman, ratman (exist, **verify**). Cave slime dropped. Hollow Mother is a giant earth elemental variant (boss flag, scaled, mossy tint).
Set dressing: broken carts, rails, collapsed beams, glowing fungus, iron cages, ore veins. Reuses the Mynoc mine kit.
Loot: ore, gems, smith tools, heavy armour pieces.

### Gilt Maw (tier 4)
Theme: greed. A collapsed treasury swallowed by a serpent nest. Gold everywhere, nearly all of it poisoned or trapped.
Levels: 1 **The Counting Rooms** (alligators, lizardmen, coin-trapped chests), 2 **The Vault Coils** (giant serpents, ogres as vault guards), 3 **The Hoard** (serpent brood, the Gilded Wyrm).
Creatures: giant_serpent, alligator (PR #115, **verify merged**), lizardman, ogre. Gilded Wyrm is a giant serpent with a gold tint, scaled up, boss flag.
Mechanics hooks: trapped chests, coin piles that wake things, a "take too much" curse. Set dressing: gold piles, cracked vault doors, serpent skeletons, coins glinting.
Loot: gold, jewellery, serpent-skin items, trapped-chest loot tables.

### Sorrowstone (tier 5)
Theme: shame and grief, an old crypt city. Cold, quiet, mournful rather than gory.
Levels: 1 **The Mourning Court** (skeletons, zombies), 2 **The Ossuary** (wraiths, mummies, pale wraiths), 3 **The Bone Cloisters** (skeletal knights, lich acolytes), 4 **The Weeping Throne** (lich, undead guard).
Creatures: skeleton, zombie, wraith, mummy, lich_lord (exist), skeletal knight (exists per README). The wraith, tinted pale, stands in for the banshee.
Set dressing: sarcophagi, candle shrines, bone arches, weeping statues, mist. Reuses the cemetery kit (`cemetery-v1`).
Loot: robes, wands, reagents, necromancer items.

### 4. Art pipeline (Blender on your PC, Ludo only if you choose)

Everything is Blender on the RTX 4090: sets, props, vein sprites, and cult NPC clothing. Creatures are recolours and scale variants of sheets we already own, so Ludo is not needed.

| Dungeon | Blender (your PC, free) | New creature art | Ludo credits |
|---|---|---|---|
| Sunken Bell | barnacle/net props | none | 0 |
| Liar's Keep | mirror, mask, curtain kit, mimic chest prop | none (mummy retint) | 0 |
| Hollowdeep | mine-kit extension, fungus, cages | none (elemental variant) | 0 |
| Gilt Maw | vault kit, gold piles, doors | none (serpent retint) | 0 |
| Sorrowstone | crypt kit extension, statues, sarcophagi | none (pale wraith) | 0 |
| Wyrmhold | Tithe kit: heads, hooks, gibbets, blood decals, altar; cult robes, aprons, masks | none (daemon boss variant) | 0 |
| **Total** | | | **0 baseline** |

Optional Ludo (only if you approve, otherwise skip): up to about 10 credits in total for a couple of texture references (vault gold, blood-stained stone). That leaves essentially the whole 445 credit balance for the rest of Bestiary 2.0.
Order I suggest: Wyrmhold kit first (largest, most distinctive), then Liar's Keep, Hollowdeep, Sorrowstone, Gilt Maw.

Check before build: the daemon, alligator, giant serpent and skeletal knight must have `MON` entries and sheets; if one is missing it is a wiring job, not new art. Colour variants must follow the creature rule: R-mask recolour, no layered armour on creatures.

### 5. Build order and cost of code

Each dungeon is one PR and one version, per the existing rule "one step per dungeon interior". Interiors reuse the Sunken Bell level builder in `src/game.js`. Each new creature needs the usual `MON` entry, population export (`python3 tools/export-world.py`), catalogue entry and a smoke test. Ecosystem and faction hooks: add a `crimson_tithe` faction hostile to the player and to the gargoyles' enemies as needed.

### 6. Open questions for Asmax

1. Is Wyrmhold the brutal one, or do you want another?
2. Reduced-gore option: yes or no?
3. Which dungeon do you want built first?
4. Ludo is now optional (about 10 credits for textures at most). Skip it entirely?

### 7. Mining in the dungeons (added after Asmax's note)

Rule: every dungeon has real mining veins, and **the deeper the level, the higher the chance of better metal.** Metals come from the game's own ladder (`SF.METAL_DMG`, `src/rules.js`): iron, dull copper, shadow iron, copper, bronze, golden, agapite, verite, valorite. Mining skill still gates the coloured ores, as it does on the surface. The exact skill thresholds come from the existing mining rules, so I propose only the chance tables here.

Mechanics (proposal): vein nodes use the existing resource-node system (deplete, refill, persist). Each level has a fixed vein count (about 3 / 4 / 5 / 6 by depth) placed in dressed "mining spots" (a lit cart, pick racks, a collapsed seam). Each node rolls ore by level: a weighted table, so the best ore is a rare roll even on the deepest level. Mining deep is dangerous: noise can pull nearby mobs (optional, reuses hearing).

| Dungeon | Level 1 | Level 2 | Level 3 | Level 4 |
|---|---|---|---|---|
| Sunken Bell (tier 1) | iron 90%, dull copper 10% | iron 75%, dull copper 25% | dull copper 70%, shadow iron 30% | n/a |
| Liar's Keep (tier 2) | iron 80%, dull copper 20% | dull copper 55%, shadow iron 35%, copper 10% | shadow iron 50%, copper 35%, bronze 15% | n/a |
| Hollowdeep (tier 3, the mining dungeon) | dull copper 40%, shadow iron 40%, copper 20% | copper 40%, bronze 35%, shadow iron 25% | bronze 45%, golden 40%, agapite 15% | n/a |
| Gilt Maw (tier 4) | shadow iron 35%, copper 35%, bronze 30% | bronze 40%, golden 40%, agapite 20% | golden 45%, agapite 40%, verite 15% | n/a |
| Sorrowstone (tier 5) | copper 40%, bronze 40%, golden 20% | bronze 30%, golden 45%, agapite 25% | golden 35%, agapite 45%, verite 20% | agapite 45%, verite 40%, valorite 15% |
| Wyrmhold (tier 6) | bronze 35%, golden 40%, agapite 25% | golden 35%, agapite 45%, verite 20% | agapite 40%, verite 45%, valorite 15% | verite 45%, valorite 55% |

Percentages are placeholders to tune. Highlights: **Hollowdeep** is the mining dungeon (most veins, a smelting forge near the entrance, miners' camps), **Gilt Maw** gives golden and agapite, and **Wyrmhold's** lowest level is the only dungeon with mostly valorite. Valorite should stay rare overall.

Art for mining: Blender builds the vein sprites (one rock face per ore colour, a recolour mask like the armour system, so nine colours cost no extra meshes), plus carts, pick racks and ore piles. Ludo: none.

Server note: ore drops are loot, so the roll must be seeded and server-authoritative in online play.

Reconcile before build: `docs/Shardfall_Crafting_Guide.md` already sets surface gathering tiers (G3 "Sunken Bell seams" there is Iron 10, Copper 10, Bronze 14, Golden 16, Agapite 22, Verite 20, Valorite 8). The Sunken Bell row above is much gentler than that, so the Bell's tables should follow the guide, and the tables for the other dungeons should be scaled to sit above it. I will align the numbers when a dungeon is actually built.
