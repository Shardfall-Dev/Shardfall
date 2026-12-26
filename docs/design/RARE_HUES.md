# Rare-coloured animals

Owner request (Asmax, 2026-12-19, while testing a tamer): "we should add some rare colours of animal, very small chance to spawn after kill. Like sick colored horse or other animal, could be good for trade", then "No its not pokemon, rare spawn".

So this is the old shard's rare-hue mount, not a collection game: a respawn now and then comes in an unusual colour, and the only thing that makes it special is that it is rare and keeps its colour, which gives tamers something to hunt for and trade.

## The rule

- **When:** a spawner brings a tameable animal back into the world after one was killed or tamed (a respawn). The boot fill, a population read back from a save and a creature called by a spell or a boss never roll. Offline `src/ecology.js` `spawnTick(false)`; online `server/src/world/creatures.ts` `spawnInto` when not booting.
- **Who:** any kind with a taming minimum (`SF.SK.TAME_MIN`) that is not a pack animal and not a boss. Every other creature keeps its ordinary coats.
- **Chance:** `SF_RAREHUES.CHANCE` = 0.001, one respawn in a thousand. A realm holds about 1,900 tameable animals (`server/data/population.json`). A hunter who kills 60–100 animals an hour meets a rare coat about once a day of play; a realm of a few hundred players sees a handful an hour, spread over the whole map and mostly far from a tamer who can take them. Rare enough to be worth trading, common enough that every serious tamer will meet one. Online the roll draws from the population's own `hues` stream, offline from its own dice, so no other roll moves.
- **Grades** (owner, 12-19: "Make grade of rare horses. Make horse half transparent ultra rare etc."): once a respawn comes out rare, a second draw picks its grade (`SF_RAREHUES.GRADE_SHARE`): **rare** 80 %, **very rare** 18 %, **ultra rare** 2 %. Per respawn that is about 1 in 1,250 rare, 1 in 5,500 very rare and **1 in 50,000 ultra rare**: on a busy realm a few ultra rares a week, most far from a tamer. Animal Lore names the grade ("Its coat is an ultra rare spectral.").
- **Which coat:** each kind has 2–4 rare and very rare coats (`SF_RAREHUES.BY`, others take `DEFAULT`), none that its ordinary coats already wear, and every eligible kind may come **spectral** (ultra rare). A third draw picks evenly among the kind's coats of the rolled grade; a kind with none of that grade takes one a grade lower. The coats are original names:

| Coat | Grade | Colour | Example |
|---|---|---|---|
| sickly green | rare | `#8aa83a` | a sickly green horse |
| ember red | rare | `#a3301c` | an ember red reed boar |
| frost blue | rare | `#7fb2e6` | a frost blue dire wolf |
| shadow black | rare | `#232b50` | a shadow black horse |
| dusk violet | rare | `#6b4aa0` | a dusk violet brown bear |
| pale ghostly | very rare | `#b8e6ee` | a pale ghostly horse |
| gilded | very rare | `#d0a23a` | a gilded horse |
| spectral | ultra rare | `#a8bcff`, drawn half see-through | a spectral horse |

- **Looks:** the coat paints the bestiary sheet's colour mask (the same luminance-keeping recolour the ordinary coat variants use, `bsCell` in `src/game.js`) as a variant of its own (`'h:<coat>'`), so ordinary coats never shift. A sheet without a mask is painted whole; procedural art is drawn in the coat's colour. A rider's horse is drawn in its coat (online the rider's payload and `combat { k: 'ride' }` carry `rh`).
- **Name:** the coat goes before the kind's name: "pale ghostly horse", "your pale ghostly horse". Animal Lore adds its grade: "Its coat is a very rare pale ghostly." The spectral coat is drawn at half opacity (`SF_RAREHUES.alpha`, in `bsBlit` and the other creature draws), its corpse and a ridden spectral horse too.
- **Cosmetic only:** no stat, skill, taming minimum, slot, loot, price or AI change. The species row is untouched.

## Kept for life

The coat is one field, `hue`, wherever the animal goes, with no save-format change and no migration:

- offline: the creature row (14th field of `SIM.packCreatures`; a row with a coat and no rolled pack holds `null` for the bag), `pets[]`, `char.stabled`, `char.mount`, `char.petGhosts`, the corpse;
- online: `Creature.hue`, `PetState.hue`, the pet and stabled rows in `game.characters.pets` (`server/src/world/pets.ts` `cleanRows` / `cleanStabled` keep only a coat the kind can wear), the population save, the trade window (the offer names the coat; the row moves whole), riding, bonding, death and revival.

An unknown or mismatched coat read from a save or a client is read as none.

## Game Masters

- Offline: the GM panel's spawn tab has a **Rare coat** choice; a kind that cannot wear it is spawned plain and the panel says which coats it can wear.
- Online: `POST /api/gm/events/spawn` takes `hue` (refused unless the kind is tameable and can wear it; journaled with the spawn). A rare-coated event animal is the one event creature a player may tame (the event's prize); once tamed it leaves the event's group, so stopping the event never banishes it.

## Tests

- `tests/pet-smoke/rarehues.py` (offline, real page): table, the sample rate, respawn vs boot, the creature save, drawing, taming, Animal Lore, the pet save, ghost, stables, riding, a page reload, the GM panel.
- `tests/server/unit/rarehues.test.ts` (server): table and rate, respawn vs boot, population save and read-back, taming, payloads, a new session, riding, stables, secure trade, GM event prize.

## Not done

- A body on the ground shows the coat while the server runs; after a restart it lies in an ordinary one (the coat is not saved with remains).
- No Ludo or Blender art: the coats are recolours of the existing sheets (0 credits).
