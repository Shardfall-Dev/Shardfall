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
- within 3 m (`SF.TAME.range`) and in sight, with at least the minimum in Animal Taming, not while it is fighting you, with a
  pet slot free (`SF.SK.PET_LIMIT`, 5), and at most one try every 10 s;
- the attempt takes 4 s (`SF.TAME.time`); moving more than half a metre, `pet { op: 'stop' }` or dying ends it. The creature
  holds still while it lasts;
- then the skill check on the taming window (minimum − 25 to minimum + 25), which can teach Animal Taming. Success: "It seems to
  accept you as master." The creature leaves the wild (its spawner refills at its own pace, its pack lets it go, whoever fought
  it gives up) and keeps its actor id. Failure: by the beast's bite chance (rat 20%, hound 45%, boar, bear and mire spider 50%,
  mud snapper 60%; the others never) it turns on you.

## Pets

- A pet follows a step behind its owner, and is beside the owner again at once when the owner is more than 24 m away (stairs,
  Rune Recall, Rune Gate). It walks on town ground, where wild creatures cannot.
- `pet { op: 'follow' | 'stay', nid? }` and `pet { op: 'attack', nid?, at }` command one pet (`nid`) or all of them. A pet more
  than 24 m away or out of sight does not hear; a harder one obeys by the control chance (80% Taming + 20% Animal Lore against
  its minimum; anyone commands one of 45 or less). Attack names a creature within 14 m.
- A pet fights with its species' own numbers (attack against defence, damage through the other's natural armour; no parry,
  proc, gain or wear). A creature it strikes turns on it. A kill leaves remains as any kill does, credited to the owner.
- A pet that dies is gone (no remains), as offline. `pet { op: 'release', nid }` lets one go for good.
- A pet heals half a point a second once it has not been hurt for 6 s.
- No character's blow, arrow or spell reaches a pet (not your own, not someone else's): the PvP contract (MP-07-00) decides that.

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

## Not online yet

- Loyalty does not fall online: feeding (`SK.DIET`) is not online, so a pet stays wonderfully happy. Feeding and loyalty come
  together.
- Veterinary (bandaging a pet), Animal Lore's study, Herding, healing spells on a pet.
- Pets defending you unasked (offline they only attack on order too).
- Summoned creatures (Magery) are pets that carry their spell's numbers (`c.summon`): see `docs/server/MAGIC.md` "Summons" (MP-05-06b).
- PvP: a character cannot attack a pet, a pet cannot attack a character.
