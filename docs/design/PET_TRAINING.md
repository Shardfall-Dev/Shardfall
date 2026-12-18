# Pets that grow (pet training)

Owner request 2026-12-17 ("hows taming? can we train pets? bond lvls? get them skills?", then "yes" to: pets slowly raise their own
fighting skills and stats by using them, bonded pets keep improving). Classic-era spirit: a pet gets better at what it does by doing
it. No talent trees, ability bars, levels, experience points or later-era pet training systems.

## Rules (`src/skills.js` `SK.PET_GROW`, shared by the game and the server)

Each tamed pet (never a summon) carries four lines of its own, saved on its row as `gr: { a, d, t, h }` (whole numbers):

| Line | Stored as | Raises | Learned when |
|---|---|---|---|
| Fighting (`a`) | tenths of a point | its attack (hit chance) | it swings at a worthy foe |
| Defence (`d`) | tenths of a point | its defence (being missed) | a worthy foe swings at it |
| Tactics (`t`) | tenths of a percent | its blows | its blow lands on a worthy foe |
| Toughness (`h`) | points of health | its health | a worthy foe's blow lands and it lives |

- **Only real fights teach.** The foe must be a wild creature: never a pet (yours, a friend's or anyone's), a summon, a character or a
  tutorial's practice creature, and its difficulty must be at least half the pet's own (`SK.growWorthy`: a deer teaches a boar, a rat
  does not; a deer does not teach a dire wolf). Characters and pets give nothing, so two friends cannot farm each other's pets.
- **Slowly.** Each line learns at most once a minute of world time (`cd` 60 s). The chance is 25 % at the start and falls as the line
  nears its limit, never below 4 %; toughness is rarer (× 0.35). Each success is one step (fighting, defence 0.1 point; tactics 0.2 %;
  toughness 1 health). Reaching the bonded limit takes a few hours of real fighting per line.
- **Limits (owner call pending, my number):** a pet can grow at most **+20 % over its species** on attack, defence, blows and health
  (`cap` 0.2). An **unbonded pet stops at half** of that (+10 %); a bonded pet keeps improving to the full +20 %. A wolf becomes a
  better wolf, never anything else: a fully grown dire wolf (attack 65 → 78, health 70 → 84, blows 16–24 → 19–29) is still well under a
  bear's health and far from any boss. This keeps tamers inside the PvP gear-gap spirit: a trained pet is an edge, not a new tier.
- **It stays with the pet:** through restarts, stables, riding, death as a bonded spirit and its revival, and a trade. A pet that
  changes hands keeps what it learned but, being unbonded with its new owner, learns no further past the half until it bonds again.
- **Animal Lore** shows it: "fighting +4.0, defence +3.8, tactics +10.0%, toughness +5 (49% of what it can learn; it learns no further
  than half until it bonds)", in tenths from 76 Animal Lore, whole numbers below. The owner hears "Your boar grows more skilled at
  fighting." with a small "learned" over the pet.

## Where it lives

- Rules: `src/skills.js` (`PET_GROW`, `growCaps`, `growClean`, `petGrown`, `growWorthy`, `growTry`, `growWords`, `GROW_LINE`).
- Game: `src/game.js` `fighter` (a pet fights as `SK.petGrown`), `strikeOne` → `petGrowFight` / `petGrow`, `loreUse`, the pet save
  rows, `petGhostOf` and revival; `src/stables.js`, `src/mounts.js` carry `gr`.
- Server: `server/src/world/world.ts` `dv` (a pet's species as its blows read it), `petGrowFoe` / `petGrow`, `petHits`,
  `creatureHitsPet`, `bondRow` / `bondState` (row ↔ state), stables, revival; `pets.ts` (`Grow`, `cleanRows`, `cleanStabled`,
  `loreReport`); `creatures.ts` `petAt` (health). Online the owner hears `combat { k: 'pet', ph: 'grew', t, line, msg }`.
- Save: no migration. `gr` is one more optional key on the existing pet row JSON (`game.characters.pets`, the offline save's `pets[]`,
  `stabled[]`, `petGhosts[]`, `mount`); older rows have none and read as untrained, a bad value is dropped.
- Tests: `tests/server/unit/pet-training.test.ts`, `tests/server/pet-training.test.ts` (gateway + PostgreSQL + restart),
  `tests/pet-smoke/run.py` (pets that grow).
