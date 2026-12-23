# The people on the road can be hurt, and helped

`ROAD_RESCUE=on`, off by default. Code: `server/src/world/rescue.ts`, hooked into the road encounters (`roadlife.ts`, [LIVING_WORLD_2](../design/LIVING_WORLD_2.md)). From the Living Wilderness plan's wounded survivor.

## What players see

- Pilgrims, pedlars and lost travellers can be set upon by what really lives there: a hostile or territorial creature that would fight a townsperson, or a brigand. Passive animals (a grey wolf, a bear) leave them alone, and a character nearer to the creature is its first choice.
- With the attacker upon them they stop, cower and cry for help. Whoever walks with them stops too.
- At no health left they lie wounded. **Nobody dies.** The attacker turns away, and nothing goes for that party again.
- A player within reach can bandage them: tap them and press **Bandage** in the target frame, or use Bandage other. It is the ordinary treatment (one bandage, 5 s, the usual chance, slips and learning).
- Helped, they thank the player by name and say what hurt them and where it is now, or that it is dead, or that they did not see where it went. That is read from the world when they speak.
- Unhelped, they get up alone after 3 minutes with a third of their health. Then the party walks on to its town.

## Rules

- No reward: no gold, items, loot, fame or karma. A reward would be the owner's decision.
- One of a party is beaten down, once, so nobody can keep a patient beside a hound to practise on.
- Characters cannot attack these people; only creatures can hurt them.
- Nothing is saved. The passers-by are the session's, and leave with their encounter once nobody sees them.
- Greenhands may help; the attacker holds back from them as always.
- Numbers are in `RESCUE` (`rescue.ts`): health 45, 180 s on the ground, cower 4 s.

## Protocol

No version change. `actor.enter` of such a person carries `road: 1`, `hp`, `max`; `act` is `wounded` while they lie there. `folk` messages about them carry `hp`. Blows and healing are the ordinary `combat` events.

## Tests

- `tests/server/unit/rescue.test.ts`: off by default, beaten down but never dead, companions wait, the bandage, the truth of what they say, refusals, two healers at once, getting up alone, brigands, passive beasts, nothing left behind.
- `tests/e2e/rescue_flow.py`: two real browsers (computer and phone) on the real stack. The encounter is staged by `rescue_server.ts`; the fight and the rescue are the server's. Not in CI yet: it needs a line in `.github/workflows/server.yml`.

## Open

- How often: in a simulation of 25 characters wandering the wilds, about one beaten party in seven player-minutes before the one-per-party rule, so less often now. Tune it with a playtest before turning it on.
- Offline is unchanged: there a townsperson knocked down already gets up after a while.
