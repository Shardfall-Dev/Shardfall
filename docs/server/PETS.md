# Taming and pets online (MP-05-07)

Online, Animal Taming and pets are the server's. The rules are the offline game's: `src/game.js` (`tameStart`, `TASKS.tame`,
`petTick`, `petCommand`, the pet save rows and `petLoadPos`) and `src/skills.js` (`TAME_MIN`, `tameWindow`, `controlChance`,
`PET_LIMIT`, `LOYALTY`). Code: `server/src/world/pets.ts` (the pure rules), `Population.adopt / petAt / petAct`
(`server/src/world/creatures.ts`) and `World.pet` (`server/src/world/world.ts`). Tests: `tests/server/unit/pets.test.ts`,
`tests/server/pets.test.ts` (over the gateway and PostgreSQL).

## Taming

`pet { op: 'tame', nid }` on a creature:

- only kinds with a taming minimum (`SF.SK.TAME_MIN`: hare, rat, deer, boar, hound, bear, mire spider, giant spider, mud
  snapper, dire wolf), never a boss or a called creature (summons, fixtures, mimics), never someone's pet;
- within 3 m (`SF.TAME.range`) and in sight, with at least the minimum in Animal Taming, not while it is too angry (it is after you
  and was struck in the last `SF.TAME.anger` 10 s, or a failed attempt turned it on you in the last `SF.TAME.spurned` 20 s; one that
  goes for you only on sight can be tamed, `docs/design/TAMING_PACE.md`), with a
  pet slot free (`SF.SK.PET_LIMIT`, 5), and at most one try every 10 s;
- the attempt takes 4 s (`SF.TAME.time`); moving more than half a metre, `pet { op: 'stop' }`, a blow at the creature (by anyone) or dying ends it. The creature
  holds still while it lasts;
- then the skill check on the taming window (minimum − 25 to minimum + 25), which can teach Animal Taming. Success: "It seems to
  accept you as master." The creature leaves the wild (its spawner refills at its own pace, its pack lets it go, whoever fought
  it gives up) and keeps its actor id. Failure: by the beast's bite chance (rat 20%, hound 45%, boar, bear and mire spider 50%,
  mud snapper 60%; the others never) it turns on you.

## Pets

- A pet follows a step behind its owner, and is beside the owner again at once when the owner is more than 24 m away. On
  a journey (a dungeon or house stair, Rune Recall, a Rune Gate, a moongate, a ferry) every pet that follows or guards within 24 m comes
  along at once (`World.petsAlong`); one left farther off, with no character near it, comes within a second once its owner is alive and
  stands where a pet may (`World.petsCatchUp`). One told to stay or stop waits where it is. It walks on town ground, where wild creatures cannot.
- `pet { op: 'guard' | 'halt', nid? }` (controls C14, `docs/controls/PETS_WINDOW.md`, meanings in `shared/petorders.js`): guard follows the owner and goes for whoever attacks the owner (a creature hunting them, or a character who harmed them in the last 8 s, under the law), then keeps guarding; halt (the Pets window's Stop) drops the target and stands passive. Both keep the control roll; guard and halt are saved in the row's `order` like stay.
- `pet { op: 'follow' | 'stay', nid? }` and `pet { op: 'attack', nid?, at }` command one pet (`nid`) or all of them. A pet more
  than 24 m away or out of sight does not hear; a harder one obeys by the control chance (80% Taming + 20% Animal Lore against
  its minimum; anyone commands one of 45 or less). Attack names a creature within 14 m.
- A pet fights with its species' own numbers (attack against defence, damage through the other's natural armour; no parry,
  proc, gain or wear). A creature it strikes turns on it. A kill leaves remains as any kill does, credited to the owner.
- A pet that dies is gone (no remains), as offline. `pet { op: 'release', nid }` lets one go for good.
- A pet can be sold or given to another player through the trade window (UOR-3g): `docs/server/TRADE.md` "Pets".
- A pet heals half a point a second once it has not been hurt for 6 s.
- Someone else's pet may be struck, shot and cursed, and a pet may be set on another character or another's pet: the PvP law,
  part 3c (`docs/design/PVP_LAW.md`). Harm to a pet is an attack on its owner; a pet's harm is its owner's attack. Never your own.

## Saved with the character

The pets are rows on the character (`game.characters.pets`, migration `20261205120000_character_pets.sql`): actor id, kind,
health, order (follow or stay), place and loyalty. They are written with the character's position save, leave the world with
their owner and come back with it: a pet told to stay waits where it was left if it can still stand there, the others appear
beside the owner. They are never part of the population's saved rows. Bad rows are dropped when read (unknown or untameable
kind, no health, repeated id), and at most five come back.

## The client

Your pets are the game's own pets (`kind 'pet'`: the blue ring, Follow / Stay / Dismiss, "Pets attack" on a creature), named
"your brown hare". Someone else's pet is drawn as a creature named "Dorna's brown hare"; tapping it shows the creature panel, and anything
you try on it is refused. Taming is the Tame button on a creature's panel, the Animal Taming ability or a hotbar slot, on the
selected creature.

## Care (MP-05-07b)

The offline rules again: `src/game.js` (`petLoyaltyTick`, `feedPet`, `vetStart` / `TASKS.vet`, `loreUse`, `herdPick` /
`herdUse`) and `src/skills.js` (`LOYALTY`, `DIET`, `FOOD`, `vetRange`, `vetChance`, `vetCureChance`, `HERD`). Code: `CARE` and
the helpers in `server/src/world/pets.ts`, `World.feedPet / vetStart / vetStep / loreUse / herdUse / loyaltyStep`,
`Population.unadopt / herd`. Tests: `tests/server/unit/pet-care.test.ts`.

- **Loyalty.** A pet loses a step (`SK.LOYALTY.step`, 10 minutes) for every 10 minutes it spends in the world since its last
  meal, from wonderfully happy (10). Only time in the world counts (a pet is in the world only with its owner, as offline only
  while you play): the rows carry `fedAgo`, the seconds since the meal, and a pet comes back with it. The owner hears
  combat { k: 'pet', ph: 'mood', loyal, hungry } at each step, `hungry` at 3. At 0 the pet goes wild where it stands
  (ph 'wild'): it leaves the character's rows and is a creature again, on its own pet spawner, so a restart does not bring it
  back; one standing where the wild cannot (town ground) simply runs off. Summoned creatures have no loyalty. Lower loyalty
  already lowers the control chance (MP-05-07).
- **Feeding.** `pet { op: 'feed', nid }` on a pet of yours within 2.5 m: one piece of the food its kind eats (`SK.DIET`, the
  first of `SK.FOOD` you carry, a clean piece before a poisoned one) and it is wonderfully happy again. Refused: "will not eat",
  "wants meat" (fish, greens or bread). The piece leaves the economy (journal `pet.feed`).
- **Veterinary.** `pet { op: 'vet', nid }` on a hurt or poisoned pet of yours within 1.5 m (`SF.VET`) with a bandage: 3 s (ph
  'treating'); `pet { op: 'stop' }` ends it. When it lands, the pet must still be yours, alive and within reach, and a bandage
  is used then (journal `pet.vet`; offline it was taken at the start and given back when the patient was gone). Veterinary and
  Animal Lore are checked (0-120, both can teach). A poisoned pet is cured by `vetCureChance` (from 60 real Veterinary and 60
  real Animal Lore), else healed by `vetRange` at `vetChance`. The owner hears ph 'treated' with the game's words; everyone in
  view sees the heal or the cure.
- **Animal Lore.** `pet { op: 'lore', nid }` on any creature within 8 m, once a second: Animal Lore 0-110. Success tells
  ph 'lore' with health, strength, dexterity (to the nearest ten, ±5, below 76 skill), armour, diet, taming minimum and, for a
  pet, its loyalty.
- **Herding.** `pet { op: 'herd', nid, x, y }` with a shepherd's crook in hand or in the pack, on a wild animal (species
  `cls` 'animal') within 8 m, to a spot within 12 m of you, once a second. Herding is checked on the animal's taming minimum
  (else its difficulty) ± 25. It walks there at 0.7 of its pace and lingers up to 5 s, at most 25 s in all; being hurt ends it.

## Spells on pets (MP-05-07c)

On the offline rules (`src/magic.js`: a 'friend' spell takes yourself, a pet or a creature; `game.js` fighter):

- **Friendly spells reach a pet**, anyone's: Lesser and Greater Mend (k 'mend' with the pet's `hp` and `max`, never above its
  most), Cure Venom (its creature poison), the stat boons and Ward of Protection (on the pet's `c.mg`, its population's clock, not
  saved). A pet can be the anchor of an area spell (Circle of Cure takes it in, as it always did; Circle of Protection now wards the
  pets inside along with the characters, `warded` lists both). Code: `World.petOf`, `FRIEND_TGT` in `world.ts`.
- **Hostile spells never reach your own pet** ("cannot be cast on your own pet", the spell stays held), and your hostile areas
  leave your own pets out. Someone else's pet takes them as an attack on its owner (the PvP law, part 3c).
- **In fights between creatures** (`beastBlow`'s `mx`): the defender's Ward of Protection adds to its armour, a pet's or a wild
  creature's (offline `magicArmor` on any creature); a wild striker's dexterity and strength boons or hexes move its aim and
  blows (offline `monAcc` / `monRaw`, kind 'mon' only, so a pet's own stat boons do not change its blows, as offline).
- The client lets you name your own pet (the blue ring) for a friendly spell, by tap or by selection (`OW_PET_TGT`).
- Restore Life: offline a dead pet is gone (no remains, no ghost), so there is nothing to bring back; the spell itself waits with
  the Restore Life group of MP-05-06b.

Tests `tests/server/unit/pet-spells.test.ts`.

## Not online yet

- Pets defending you unasked (offline they only attack on order too).
- Summoned creatures (Magery) are pets that carry their spell's numbers (`c.summon`): see `docs/server/MAGIC.md` "Summons" (MP-05-06b).
- PvP: a character cannot attack a pet, a pet cannot attack a character.

## Stables (UOR-5a)

A stabled pet is a row of the same `game.characters.pets` column with `st` (the real time, in ms, it went in): not in the world and not a follower (`server/src/world/pets.ts` `cleanStabled`; `cleanRows` skips it). A stable or a claim is a counter command at a stablemaster, written with the items in one transaction with its fee (the gateway's `progressOf` carries the pet rows; the position save leaves them to a pending item write). Design and rules: `docs/design/STABLES.md`.

## Pack animals (UOR-5b)

A pack animal is a pet whose row carries `pack` (its items, with their server ids). `World.packOp` loads and unloads it (`pet { op: 'pack' | 'load' | 'unload', nid, item?, qty? }`), `World.packDrop` leaves the pack as a pile when it dies, goes wild or is released. The pack is written with the items (the gateway's `progressOf` carries the pet rows). No gold or notes go in, so `auditSupply` still sees all gold in `game.items`. Design: `docs/design/STABLES.md`.

## Mounts (UOR-5c)

A ridden horse is a pet row with `rd: 1` in the same `game.characters.pets` column: out of the world, still a follower, at most one
(`cleanRows`). `pet { op: 'ride', nid }` and `pet { op: 'dismount' }` (`World.rideOp`); a heavy blow (`SK.rideThrown`) or death
puts the horse back beside the rider, told to stay. `a.ch.mount` (the kind, never saved) gives the rider's pace through
`shared/movement.js ctxFor` and the lance's charge in `combat.ts`. Everyone in view hears `combat { k: 'ride', t, rd }`; the player
and self payloads carry `rd`. Design: `docs/design/MOUNTS.md`.

## Control slots and bonded pets (SBX-14)

After the era, under our own names (owner, 2026-12-13: later ideas are welcome when they keep the UO spirit). Rules in
`src/skills.js` (`SK.petSlots`, `SK.slotRefusal`, `SK.BOND`), shared by the game and the server.

| What | Rule |
| --- | --- |
| Control slots | `SK.PET_LIMIT` (5) is the number of follower slots. A kind fills 1 to 4 slots by what it is worth in a fight (`SK.PET_SLOTS`, unlisted kinds 1): 4 the dread spider; 3 the bear, grizzly, alligator and dire wolf; 2 the boar, hound, black bear, spiders, great hart and snapper. Against another character every pet sent strikes, but the pack shares its damage (and its venom, bleeding and proc chances), so it does about what its hardest hitter would do alone, and only that pet's blows break a spell preparation. Tamed bears and alligators also find the joints of heavy armour (`World.PET_GAP`: armour takes at most 40 % of their blow): five rats, or a dire wolf and two easy pets. The ridden horse and a pet's spirit fill theirs. Taming, claiming from a stable, buying an animal and taking a pet in through a trade must fit (`pets.ts followerSlots`); a character who kept more than five slots of pets from before keeps them all (`cleanRows` still caps the rows at five). Over the limit, every pet still comes back (load, return, restart, a ridden horse, a spirit), may be stabled, traded away or let go, and nothing new comes in until the slots fit (QA-012, `tests/server/unit/pet-slots-restore.test.ts`). The row cap cannot drop a valid pet: every pet fills at least one slot and every way in checks the slots, so no character reaches six rows. Summons keep their own Magery count. |
| Bonding | A tamed pet's row counts `bond`, seconds in the world with its owner (capped at `SK.BOND.secs`, two hours). The first meal after that bonds it (`bd: 1`; the owner hears `combat { k: 'pet', ph: 'bonded' }`). A stabled pet keeps its bond (`StabledRow.bond` / `bd`); a pet that changes hands through a trade starts again. |
| A bonded pet dies | It leaves the world but keeps its row with `gh: 1` (its spirit): written with the character, still a follower, never in the world (`petsIn` skips it, like a ridden horse). Its pack falls as anyone's pile, as for every pet that dies. The owner hears `ph: 'died', ghost: true`. An unbonded pet that dies is gone, as before. |
| Calling it back | `pet { op: 'revive' }` (the first spirit): a bandage, 80 real Veterinary and 80 real Animal Lore, 10 s standing still (`ph: 'reviving'`), then Veterinary and Animal Lore are checked (0-120) and `SK.vetChance`; the bandage is used either way. Back beside its owner with a tenth of its health, still bonded (`ph: 'revived', ok`). Journal op `pet.vet` with `detail.revive`. Where it will stand is found first: with no room beside its owner the call ends ("There is no room here for your pet.") before the bandage or the rolls are spent. The used bandage and the revived row go in one item write, so a crash leaves either the spirit and the bandage or the live pet without it. A dropped connection or leaving the world ends the call, as for taming and bandaging (QA-019, `tests/server/unit/pet-revive-integrity.test.ts`). |
| Letting it go | `pet { op: 'free' }` drops the first spirit's row (`ph: 'freed'`). |
| What the owner is told | Once a second, when it changed, the owner hears `combat { k: 'pet', ph: 'now', l: [[nid, hp, order], …] }` (`petSlotsStep`): a pet that heals by itself or goes back to following after a fight. |
| Saving | No migration: `bond`, `bd` and `gh` are new optional fields of the rows in `game.characters.pets`; old rows read as unbonded. |

Counters on `/api/ready`: `petsBonded`, `petsGhosted`, `petsRevived`. Tests: `tests/server/unit/pet-depth.test.ts`.

## Pets that grow (pet training)

A pet slowly gets better at fighting by fighting worthy wild creatures (`src/skills.js` `SK.PET_GROW`, design
`docs/design/PET_TRAINING.md`): fighting, defence, tactics and toughness, at most +20 % over its species (half until it bonds), at
most once a minute per line. The world applies it in `dv` (attack, defence, blows) and `Population.petAt` (health); the row keeps it as
`gr`. The owner hears `combat { k: 'pet', ph: 'grew', t, line, msg }`; Animal Lore's report carries `grow`. No gains from characters,
pets, summons or practice creatures.

## Rare coats (owner 2026-12-19)

A respawned tameable animal may come in a rare coat (`shared/rarehues.js`, one in a thousand, from the population's own `hues` stream; never the boot fill). `Creature.hue` is sent on `actor.enter` as `hue` with the coat in the name, saved in the population rows, copied onto the pet row (`PetRow.hue`, `StabledRow.hue`, read back by `cleanRows` / `cleanStabled` only when the kind can wear it) and back onto the creature by `petAt`; a rider's payload and ride news carry `rh`. Cosmetic only. A Game Master's event animal in a rare coat may be tamed (`tameRefusal`'s `gm:` exception) and leaves its group when it is. Design: `docs/design/RARE_HUES.md`.
