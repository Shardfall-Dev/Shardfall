# Bestiary 2.0 — audit of every creature in the game

Baseline: main at v0.43.2 (0e700e5), audited 2026-11-28 for v0.61.2. Brief: `docs/art/BESTIARY_V2_PRODUCTION_PLAN.md` (branch `design/bestiary-2-uo-reference`).
Data: `docs/bestiary/catalogue.json` (206 archetypes, generated), `docs/bestiary/COVERAGE.md`, sources in `docs/bestiary/sources/`.

## Sources and how they are kept apart

- **Official** (O): the uo.com tameable-creatures table (`sources/uo-com_tameable-creatures_2026-11-28.tsv`): hit points, melee damage and taming minimums for 118 creatures. It describes the *current* live game, not T2A. The official bardic page publishes no per-creature barding difficulty, so none is recorded as official.
- **Community** (C): the ServUO emulator's creature scripts (`sources/servuo_creatures_2026-11-28.json`, made by `tools/bestiary/fetch_servuo_refs.py`): stats, skills, fame, karma, loot packs, carving, AI, poison for 212 creatures. Facts only, no code copied. Also post-AOS, not T2A.
- **Shardfall**: the game's own numbers. Never stored in the catalogue as reference values.
- Where both have a value, official wins; the 35 disagreements are listed in `COVERAGE.md`. Era tags are team recollection and marked `unverified` until a dated source is attached. Nothing here claims T2A accuracy yet.

## The 27 existing creatures

SF = Shardfall value as the game runs it (damage after the creature-damage doubling). ref = reference value (O official, C community). hp × = SF hp ÷ reference mid. Read live from the v0.54 build.

| Shardfall id | name | UO archetype | role | SF hp | SF dmg | SF atk | SF armor | SF taming | ref hits | ref dmg | ref melee | ref taming | hp × | sprite | sound | spawners |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rat | dock rat | Rat | animal, vermin, hostile | 20 | 6–12 | 22 | 4 | 0 | 6–6 O | 1–2 O | 4.0 | -0.9 | 3.3 | sheet | rat | 23 |
| boar | reed boar | Boar | animal, wildlife, territorial | 55 | 16–24 | 40 | 14 | 35 | 15–15 O | 3–6 O | 9.0 | 29.1 | 3.7 | bestiary v1.1.0 (draft01) | boar | 21 |
| hound | marsh hound | — (original) | animal, predators, hostile | 46 | 12–18 | 58 | 10 | 35.1 | — | — | — | — | — | bestiary v1.1.0 (draft01) | hound | 58 |
| snapper | mud snapper | — (original) | animal, wildlife, territorial | 60 | 18–28 | 45 | 30 | 77.1 | — | — | — | — | — | bestiary v1.1.0 (draft01) | crab | 2 |
| spider | mire spider | — (original) | animal, arachnids, hostile | 40 | 10–16 | 55 | 8 | 59.1 | — | — | — | — | — | bestiary v1.1.0 (draft01) | spider | 12 |
| smuggler | brine smuggler | Brigand | criminal, criminals, hostile | 60 | 14–22 | 55 | 20 | — | — | 10–23 C | 81.8 | — | — | scout tint | none | 4 |
| wisp | ash wisp | — (original) | monster, elementals, hostile | 30 | 18–26 | 60 | 0 | — | — | — | — | — | — | procedural | wisp | 6 |
| sentinel | bell sentinel | — (original) | monster, constructs, hostile | 120 | 24–36 | 65 | 40 | — | — | — | — | — | — | procedural | none | 7 |
| captain | drowned captain | — (original) | monster, undead, hostile | 160 | 28–40 | 75 | 25 | — | — | — | — | — | — | scout tint | none | 2 |
| bellkeeper | the Bellkeeper | — (original) | monster, constructs, hostile | 450 | 36–52 | 80 | 35 | — | — | — | — | — | — | procedural (boss) | none | 1 |
| slime | bog slime | Slime | monster, oozes, hostile | 35 | 8–14 | 35 | 2 | — | 15–19 O | 1–5 O | 26.6 | 23.1 | 2.1 | bestiary v1 | none | 9 |
| dire_wolf | dire wolf | Dire Wolf | animal, predators, hostile | 70 | 16–24 | 65 | 12 | 83.1 | 58–72 O | 11–17 O | 70.0 | 83.1 | 1.1 | bestiary v1 | hound | 19 |
| giant_spider | giant spider | Giant Spider | animal, arachnids, hostile | 75 | 16–24 | 62 | 12 | 71.1 | 46–60 O | 5–13 O | 57.5 | 59.1 | 1.4 | bestiary v1 | spider | 1 |
| orc | orc | Orc | monster, orcs, hostile | 80 | 18–28 | 60 | 22 | — | 58–72 C | 5–7 C | 60.0 | — | 1.2 | bestiary v1 | none | 1 |
| lizardman | lizardman | Lizardman | monster, lizardfolk, hostile | 75 | 16–26 | 62 | 18 | — | 58–72 C | 5–7 C | 60.0 | — | 1.2 | bestiary v1 | none | 1 |
| harpy | harpy | Harpy | monster, harpies, hostile | 65 | 14–22 | 60 | 8 | — | 58–72 C | 5–7 C | 75.0 | — | 1.0 | bestiary v1 | none | 1 |
| gargoyle | gargoyle | Gargoyle | monster, constructs, hostile | 110 | 22–32 | 68 | 36 | — | 88–105 C | 7–14 C | 60.0 | — | 1.1 | bestiary v1 | none | 1 |
| troll | troll | Troll | monster, giants, territorial | 160 | 28–40 | 70 | 24 | — | 106–123 C | 8–14 C | 60.0 | — | 1.4 | bestiary v1 | none | 1 |
| ettin | ettin | Ettin | monster, giants, territorial | 190 | 30–44 | 72 | 26 | — | 82–99 C | 7–17 C | 55.0 | — | 2.1 | bestiary v1 | none | 1 |
| earth_elemental | earth elemental | Earth Elemental | monster, elementals, hostile | 220 | 28–42 | 70 | 45 | — | 76–93 C | 9–16 C | 80.0 | — | 2.6 | bestiary v1 | none | 1 |
| lich_lord | the Lich Lord | Lich Lord | monster, undead, hostile | 520 | 32–48 | 85 | 30 | — | 250–303 C | 11–13 C | 70.0 | — | 1.9 | bestiary v1 (boss) | none | 0 |
| wreckcrab | wreck crab | — (original) | animal, wildlife, territorial | 34 | 6–12 | 35 | 15 | 41.1 | — | — | — | — | — | procedural | crab | 0 |
| skeleton | drowned skeleton | Skeleton | monster, undead, hostile | 55 | 14–22 | 58 | 12 | — | 34–48 C | 3–7 C | 50.0 | — | 1.3 | sheet | skeleton | 10 |
| bandit | road bandit | Brigand | criminal, criminals, hostile | 60 | 14–22 | 55 | 20 | — | — | 10–23 C | 81.8 | — | — | scout tint | none | 1 |
| deer | red deer | Hind | animal, wildlife, timid | 34 | 6–10 | 30 | 6 | 23.6 | 15–29 O | 4–4 O | 26.0 | 23.1 | 1.5 | bestiary v1.1.0 (draft01) | none | 79 |
| hare | brown hare | Rabbit | animal, wildlife, timid | 8 | 2–4 | 20 | 0 | 0 | 4–6 O | 1–1 O | 5.0 | -18.9 | 1.6 | bestiary v1.1.0 (draft01) | none | 152 |
| bear | brown bear | Brown Bear | animal, wildlife, territorial | 120 | 20–30 | 62 | 18 | 59.1 | 46–60 O | 6–12 O | 50.0 | 41.1 | 2.3 | procedural (new) | boar | 28 |

## The 14 creatures added in v0.61.2 (batch 1)

Derived from their base creature by the UO ratios (`src/bestiary2.js`, rules at the top of the file). Each uses its base's sprite, recoloured or resized; Ludo art replaces them in art batch 1 (`ART_MANIFEST.md`).

| Shardfall id | name | UO archetype | role | SF hp | SF dmg | SF atk | SF armor | SF taming | ref hits | ref dmg | ref melee | ref taming | hp × | sprite | sound | spawners |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| great_hart | great hart | Great Hart | animal, wildlife, timid | 53 | 10–18 | 43 | 12 | 59.1 | 27–41 O | 5–9 O | 38.6 | 59.1 | 1.6 | variant of deer (procedural, recoloured) | none | 3 |
| black_bear | black bear | Black Bear | animal, wildlife, passive | 120 | 16–24 | 62 | 16 | 35.1 | 46–60 O | 4–10 O | 50.0 | 35.1 | 2.3 | variant of bear (procedural, recoloured) | boar | 1 |
| grizzly_bear | grizzly bear | Grizzly Bear | animal, wildlife, territorial | 191 | 24–36 | 70 | 22 | 59.1 | 76–93 O | 8–13 O | 57.5 | 59.1 | 2.3 | variant of bear (procedural, recoloured) | boar | 5 |
| timber_wolf | timber wolf | Timber Wolf | animal, predators, passive | 44 | 8–12 | 45 | 9 | 23.1 | 34–48 O | 5–9 O | 50.0 | 23.1 | 1.1 | variant of dire_wolf (recoloured sheet) | hound | 2 |
| grey_wolf | grey wolf | Grey Wolf | animal, predators, passive | 44 | 6–8 | 48 | 9 | 53.1 | 34–48 O | 3–7 O | 52.5 | 53.1 | 1.1 | variant of dire_wolf (recoloured sheet) | hound | 15 |
| dread_spider | dread spider | Dread Spider | animal, arachnids, hostile | 177 | 30–44 | 72 | 24 | 95.1 | 118–132 O | 15–18 O | 67.5 | 95.1 | 1.4 | variant of giant_spider (recoloured sheet) | spider | 1 |
| orcish_mage | orcish mage | Orcish Mage | monster, orcs, hostile | 98 | 28–42 | 45 | 24 | — | 70–90 C | 4–14 C | 45.0 | — | 1.2 | variant of orc (recoloured sheet) | none | 1 |
| orcish_lord | orcish lord | Orcish Lord | monster, orcs, hostile | 134 | 28–42 | 73 | 24 | — | 95–123 C | 4–14 C | 72.5 | — | 1.2 | variant of orc (recoloured sheet) | none | 1 |
| orc_captain | orc captain | Orc Captain | monster, orcs, hostile | 95 | 30–46 | 83 | 26 | — | 67–87 C | 5–15 C | 82.5 | — | 1.2 | variant of orc (recoloured sheet) | none | 1 |
| skeletal_knight | skeletal knight | Skeletal Knight | monster, undead, hostile | 180 | 36–58 | 88 | 24 | — | 118–150 C | 8–18 C | 90.0 | — | 1.3 | variant of skeleton (recoloured sheet) | skeleton | 1 |
| skeletal_mage | skeletal mage | Skeletal Mage | monster, undead, hostile | 71 | 14–22 | 58 | 24 | — | 46–60 C | 3–7 C | 50.0 | — | 1.3 | variant of skeleton (recoloured sheet) | skeleton | 2 |
| stone_harpy | stone harpy | Stone Harpy | monster, harpies, hostile | 185 | 28–44 | 70 | 15 | — | 178–192 C | 8–16 C | 85.0 | — | 1.0 | variant of harpy (recoloured sheet) | none | 1 |
| stone_gargoyle | stone gargoyle | Stone Gargoyle | monster, constructs, hostile | 178 | 30–42 | 88 | 55 | — | 148–165 C | 11–17 C | 80.0 | — | 1.1 | variant of gargoyle (recoloured sheet) | none | 1 |
| lich | lich | Lich | monster, undead, hostile | 210 | 22–34 | 55 | 33 | — | 103–120 C | 24–26 C | — | — | 1.9 | variant of lich_lord (recoloured sheet) | none | 1 |

## Findings

1. **Taming minimums differed from today's official table.** Shardfall's `SK.TAME_MIN` followed a T2A-era community table (UOSA): brown bear 59.1 vs official 41.1, giant spider 71.1 vs 59.1, reed boar 35 vs 29.1, red deer 23.6 vs 23.1. **Owner's decision (2026-11-28): easier taming.** From v0.54 every creature with a UO match uses the official first-owner minimum (below 0 counts as 0); Shardfall originals keep theirs. The old table stays in the code as `SK.TAME_MIN_UOSA`, reference only. (The SF taming column above was read before this change.)
2. **Hit points: Shardfall runs 1.0–1.4× the reference for the bestiary-v1 humanoids, but 1.5–3.7× for starter animals** (rat 3.3×, boar 3.7×, bear 2.3×) and 2–2.6× for ettin, earth elemental and the Lich Lord. The reed boar has 55 HP against the official boar's 15. These are Shardfall balance choices, not errors, but they are undocumented; a balance pass should either document them or move toward the references. Not changed in v0.54.
3. **Damage doubling is applied exactly once.** Every MON entry is doubled once (`game.js` loop and `ecoSpecies` both guard on `_x2`); batch 1 derives from the undoubled base and doubles once. Verified by `tests/bestiary2-smoke`.
4. **The Lich Lord has no home.** It is in MON with bestiary-v1 art but no spawner; only the GM/dev spawn reaches it. Recommendation: put it deep in Sorrowstone (crypt) once dungeon interiors exist. v0.54 puts a plain lich, skeletal mages and skeletons at Sorrowstone's mouth.
5. **Sixteen creatures have no sound of their own** (orc, lizardman, harpy, troll, ettin, gargoyle, earth elemental, Lich Lord, slime, deer, hare, sentinel, captain, Bellkeeper, smuggler, bandit). Costed as optional audio in `ART_MANIFEST.md`.
6. **Art mix**: 2 legacy sheets (rat, skeleton), 11 bestiary v1 sheets, 6 v1.1 draft sheets, 5 procedural (wisp, sentinel, Bellkeeper, bear, wreck crab), 3 scout tints (smuggler, captain, bandit). The owner's decision: Ludo creatures replace v1 art; humans (smuggler, bandit, captain) belong to the layered human pipeline, not the creature pipeline.
7. **Fame and karma**: Shardfall has no fame or karma system. Community values are kept in the catalogue; gated.
8. **Barding difficulty**: Shardfall uses `MON.diff`; there is no official per-creature number to compare against.
9. **Shardfall originals kept**: marsh hound, mud snapper, wreck crab (quest), mire spider, ash wisp, bell sentinel, drowned captain, the Bellkeeper (boss). Their ids, quests and names are unchanged.

## Difficulty bands (Shardfall, not levels)

Threat = hp × mean damage ÷ 100, from the live build. Used to place spawns; the starter slice keeps band 1 only.

| Band | Threat | Creatures | Where |
|---|---|---|---|
| 1 starter | < 8 | hare, rat, deer, wreck crab, grey wolf, slime, timber wolf, mire spider, ash wisp, marsh hound, great hart | Saltmarsh, town edges, all plains and forest |
| 2 field | 8–20 | skeleton, bandit, smuggler, reed boar, harpy, skeletal mage, mud snapper, dire wolf, giant spider, lizardman, orc | wild cells, camps |
| 3 camp | 20–60 | black bear, gargoyle, brown bear, orcish mage, bell sentinel, orc captain, orcish lord, drowned captain, troll, grizzly bear, lich | camps, mountains, dungeon mouths |
| 4 elite | 60–100 | stone gargoyle, dread spider, stone harpy, ettin, earth elemental, skeletal knight | dungeon mouths, camp leaders |
| 5 boss | > 150 | the Bellkeeper, the Lich Lord | dungeon depths |

## Batch 1 placement

- Kragmaw orc camp: orcish mage ×2, orcish lord, orc captain (camp cap raised by 4).
- Ashen Barrows (graves, more at night): skeletal knight, skeletal mage ×2.
- Harpy Roost: stone harpy. Wyrmhold: stone gargoyle. Silkwood: dread spider.
- Sorrowstone (crypt mouth, previously empty): lich, skeletal mage ×2, skeleton ×2.
- Wild cells away from towns and outside the starter slice, from their own random stream so the existing population is unchanged: great hart, black bear, timber wolf (forest); grizzly bear, grey wolf (mountain); grey wolf (plains).
- Black bear, grey and timber wolf are passive (they fight back but never start a fight), per their community FightMode.Aggressor. Great hart is timid. The grizzly stays territorial (Shardfall danger choice).
