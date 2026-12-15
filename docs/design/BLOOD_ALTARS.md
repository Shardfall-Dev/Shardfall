# Blood altars (SBX-10)

Row SBX-10 of [SANDBOX_AUDIT_2.md](SANDBOX_AUDIT_2.md): "an escalating spawn at a ruined altar in the wilds (waves grow, an
existing creature as boss, scaled and tinted like the dungeon bosses), full loot, open to all". The idea is from after the era;
the owner's call of 2026-12-13 lets such ideas in under the game's own names. Nothing here uses another game's names or art.

## 1. What a player sees

Four ruined altars stand in the wild land, each named on the world map. An altar is a cracked stone slab with blood on it, a
ring of standing and fallen stones cut with a red rune, four iron fire bowls and a dark stain on the old paving.

- **Idle.** Stand at the slab and press Interact: "old stones, stained dark. Step onto them to wake the rite."
- **The rite.** A living character who steps onto the stones (3.5 m from the middle) wakes it. Everyone within 40 m reads
  "The stones of … drink the blood of the land. Something in the wild answers!" and the first fire kindles. Creatures come out of
  a ring 7 to 12 m round the altar, one every 3 seconds, while fewer than the stage allows are out and the stage still wants more.
- **Stages.** Four, each with its own creature, a number of kills and a number that may be out at once; both grow from stage to
  stage, and the creatures get harder. Any death of the rite's creatures counts, whoever dealt it: a party, a rival, a pet, a
  guard. Each new stage kindles another fire and is called out.
- **The boss.** After the fourth stage the fires die back ("The altar is gathering itself…"); 6 seconds later the altar's
  champion rises on the slab, all four fires roaring.
- **Cooling.** The boss's death puts the altar to sleep for an hour (3,600 s): cold bowls, a dark slab; stepping on it does nothing.
- **Failing.** With nobody living within 36 m for 90 seconds, the rite fails: its creatures, the boss too, melt back into the wild
  and the altar is idle again.

## 2. The altars

| Altar | Land | Place (x, y) | From Abeerdoom's gates | Stages: creature, kills, at once | Boss |
| --- | --- | --- | --- | --- | --- |
| the Thornheart Altar | forest (mid band) | 1032.5, 696.5 | 497 m | timber wolf 8/3, dire wolf 8/3, orc 6/4, troll 3/2 | Thornback, troll of the altar (troll) |
| the Cairnwatch Altar | mountain (far band) | 1848.5, 312.5 | 1,393 m | grey wolf 8/3, harpy 8/4, troll 4/3, ettin 3/2 | the Cairn King (ettin) |
| the Drowned Altar | swamp (far band) | 936.5, 1416.5 | 524 m | mire spider 8/3, ratman 8/4, lizardman 6/4, giant serpent 3/2 | the Mire Warden (lizardman) |
| the Red Barrow Altar | plains (far band) | 1992.5, 1440.5 | 1,433 m | marsh hound 8/3, grey wolf 8/4, orc 6/4, ogre 3/2 | Grudmaw the Red (ogre) |

The places were chosen by a search over the encounter grid (`SF_ROADLIFE` cell codes): one altar for each kind of wild land, in the
far band where there is one (no far-band forest exists, so the Thornheart is mid band), never in the starter grounds, with nearly all
the ground within 14 m standable, more than 70 m from camps and frontier sites, more than 90 m from the banner war's forts,
off the roads and more than 400 m from each other. The creatures are the encounters' far-band beasts for that land: only existing
creatures.

**Bosses** (`SF_ALTARS.BOSSES`): the base creature's MON entry copied, scaled up (size, height, art scale), painted through its
sheet's colour mask (Bestiary 2.0 variants, as the Gilded Wyrm), given the boss flag and its own numbers and loot, never tamed.
480 to 600 life, above the camps' chiefs and under the dungeon bosses (the Hollow Mother 700, the Gilded Wyrm 900). The troll,
ettin and ogre sweep everyone close (aoe); the Mire Warden's bite poisons. Loot: 240 to 480 gold, ore or hides, and chances of
jewellery, a weapon and (rarely) valorite; offline, as every boss, a treasure map.

## 3. Choices this design made (the audit row left them open)

- **What wakes it:** stepping onto the stones, not an item or a fee. No new item, no UI, no gold sink to balance; the place is the
  trigger, which suits a "fought-over place in the open". Ghosts never wake or hold an altar.
- **What counts:** any death of the rite's creatures, by any hand. Group play without a party rule; a rival may steal the progress,
  which is the point of a contested place. A creature tamed or taken away leaves the rite without counting.
- **Who loots:** nobody owns the boss. Its body is ordinary remains: full loot, under the same rules as any creature's (the
  Greenhand standing and the PvP law apply as everywhere).
- **Failing:** 90 s with nobody near, rather than a timer on the whole rite. A group that keeps fighting is never cut off; an
  abandoned rite does not leave a pack of trolls standing in the wild.
- **Cooling:** an hour of real time after the boss, so one group cannot farm an altar back to back; four altars spread over the map.
- **Nothing is saved:** a rite is a passing event, like the road's encounters (rule 7 of `docs/server/LIVING_WORLD.md`). A reload
  offline or a restart online finds every altar idle with no creature of an old rite; the cooling is not saved either. No save
  format change.
- **Creatures keep to the altar:** they are fed (they hunt no deer) and their home is the altar's middle, so their leash brings
  them back.
- **No crier line of its own:** the boss has the boss flag, so the criers already call "… has fallen" when it dies (offline from
  the event bus, online from the death event).

## 4. Where it lives

- `shared/altars.js` (`SF_ALTARS`): sites, stages, bosses, lines, the state (`fresh`), `think` (once a second: wake, the next
  creature, the next stage, the boss, failing, cooled), `killed`, `unspawn`, the ring's spots (`spots`, a hash, the same offline and
  online), `view` (what onlookers are shown). Pure: no DOM, no network, no clock of its own.
- `src/altars.js`: the bosses (`altSpecies`, called by `src/ecology.js` `ecoSpecies` with the other derived species), the stones
  (`genAltars`, last of world generation: props only, nothing blocks, no tile changes, so the export of the terrain and colliders is
  unchanged), the drawing, the offline rite (`altTick`, from `game.js` `update`), Interact at the slab, and online the server's word
  (`altOnNews`). `?altars=off` leaves the rites out.
- `server/src/world/altars.ts` (`Altars`): the rites of every realm, once a second in `World.step` through `World.guard`. Creatures
  come from the `alt:<type>` spawners (`src/online.js` `onAltarSpawners`, exported in `server/data/population.json`, never filling
  by themselves) and are `passing` (never saved). Everyone within 40 m gets `combat { k: 'altar', id, ph, stage, kills, need, left,
  msg? }` at every change and every 5 s.

## 5. Tests

- `tests/server/unit/altars.test.ts`: the sites (open wild ground, encounter cells beyond the starter grounds, room on the ring,
  every creature and boss exported with a max-0 spawner, bosses scaled and under 700 life), the rite's state machine (wake, caps,
  stages growing, boss, cooling, failing, a spawn that could not be placed), the server class with a fake host (any hand's kill, a
  tamed creature, banishing), and a whole rite in a real World with the exported population (remains with gold, the crier's news,
  nothing in the saved population).
- `tests/world-smoke/altars.py` (in `tests/world-smoke/run.py`'s list): the stones and labels, the tinted bosses, the export, a
  whole rite offline with the boss's loot and cooling, walking away, a save and reload, the online state notes, Interact, and
  `?altars=off`.
