# Using things online: bandages, potions and food (MP-05-03)

Online, a character uses a bandage, a potion or food on the server. The client names a backpack item by its server id; the
server checks the use with the game's own rules (`src/rules.js`, `src/skills.js`), spends the item, and says what happened.
Code: `server/src/world/use.ts` (state and pure helpers) and `World.useItem` / `useStep` / `finishBandage` in
`server/src/world/world.ts`. Tests: `tests/server/unit/use.test.ts`, and the browser flow (`tests/e2e/online_flow.py`: A eats).

## The command

`item { op: 'use', item, on? }`: `item` is the server id of a stack in the backpack; `on` is the nid of another character, for a
bandage only (without it a bandage treats yourself). It goes through the value queue like every item command: it is applied in
memory, saved with the character's items (health and mana are written in the same transaction), and confirmed with
`combat { k: 'saved' }`. A message of type `use` stays reserved and refused (`not_authoritative`).

What the user hears: `combat { k: 'use', id, ph, msg?, … }`, where `ph` is `begin` (a bandage started: `kind`, `dur`, `t`),
`slip`, `done` (`amt` for health given, `cd` for a potion's cooldown, `fed` for food), `tended` (the patient of someone else's
bandage), `poisoned`, `poisonfades` or `note`; `msg` is the line to show. Everyone in view sees `heal { a, t, amt, hp }`,
`cured { a, t }`, `poison { t, dmg, hp }` (a poison tick) and `res { t, name, by }` (a ghost brought back by a bandage).

## The rules (as offline)

| Use | Offline | Online |
| --- | --- | --- |
| Bandage | `game.js firstAid`, `finishFirstAid`; `SF.firstAidCheck`, `firstAidResolve` | Spent at the start. 15 s on yourself, 5 s on another (cure 18 / 6, resurrection 10). Any damage to the healer while it works is a slip. At the end the patient is checked again (still there, within 2 m plus 0.5 m for lag, in sight, still needing the same treatment). Heal, cure from 60 Healing / 60 Anatomy, resurrect another character's ghost from 80 / 80 (25 % health, like a shrine). Each real treatment teaches Healing and Anatomy (check 0–120). |
| Healing draught, stamina tonic, antidote, mana tonic | `game.js useConsumable`, `SF.CONSUMABLES` | Each family's cooldown and the shared `SF.CONSUME_GAP` between any two. |
| Cinder flask | thrown at the ground | Refused: not online yet. |
| Food | `game.js eat` | One bite of the chosen stack; fed for 5 minutes (out of combat and not poisoned, 1 HP/s instead of 0.1). Poisoned food (`it.poison`) poisons. |
| Poison | `SF.poisonOnto`, `SF.POISON` every `SF.POISON_GAP` s | Same ticks; no health comes back while poisoned. Its only source online so far is poisoned food. |

## What is kept, and for how long

The state (an application in progress, cooldowns, poison, being fed) is kept in memory by character id, so a reconnect keeps it.
It is not saved: after a server restart every cooldown is ready, nobody is poisoned and nobody is fed. A bandage in progress ends
when its healer leaves the world; the bandage was spent at the start, as offline when the patient walks away.

## Not online yet (MP-05-03b)

- Creature venom (the species export has no `poison` yet) and so poison from blows; weapon venom (Poisoning).
- Pets and allies as patients (Veterinary), the cinder flask, the hotbar saved online (it can be used and changed on the page; the
  change is not written to the server yet).
- The bandaging animation for others in view.
