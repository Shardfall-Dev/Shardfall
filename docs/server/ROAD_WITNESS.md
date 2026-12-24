# The people on the road tell what they saw

`ROAD_WITNESS=on`, off by default. Code: `server/src/world/witness.ts`, asked by the road encounters (`roadlife.ts`, [LIVING_WORLD_2](../design/LIVING_WORLD_2.md)). It is the witness account of the Living Wilderness plan's clues.

## What players meet

Pilgrims, pedlars and lost travellers now and then say a line to whoever is within 12 m. With this on, the first of a party replaces some of those lines with something that is really there at that moment, within 60 m of them:

| They tell of | For example |
| --- | --- |
| Somebody lying hurt (`ROAD_RESCUE`) | "Somebody is lying hurt, not far to the west. Have you a bandage?" |
| A hostile camp in the wilds (`WILD_CAMPS`) | "Keep your voice down. There is a camp a good way to the north." |
| Dangerous creatures or brigands | "Not that way! A band of orcs, a good way to the east." |
| A wreck on the cart road (`ROAD_AFTERMATH`) | "There is a cart broken on the road, not far to the south. Nobody with it." |
| Friendly travellers' fire, a cold camp | "There is a fire not far to the east, and decent folk round it." |
| Deer, great harts, wild horses | "A herd of red deer, not far to the south, if you are hungry." |

The first of these that applies is told. Tapping the speaker within 45 seconds has them say it again.

## Rules it keeps

- **True.** It is read from the world when the line is said. What moves may be gone by the time a player gets there, as with any witness.
- **Rough.** A direction and "not far" or "a good way", no number and no mark on the map. Nearer than 16 m it is not mentioned.
- **Fair.** Never anything hidden, a character, a pet, a summon, a quest's creature or a Game Master's event. The great bosses go unnamed.
- **Not a nuisance.** Never two accounts running, and the same thing at most once in 90 seconds.
- No dice, items, gold, new creatures or saved data. With the switch on, everything else in the world goes the same way (tested).
- Nothing is looked up unless somebody speaks to a listener.

## Data

No protocol version change. The `folk` message of such a line carries `saw: 1`. Numbers are in `WITNESS` (`witness.ts`).

## Tests

- `tests/server/unit/witness.test.ts`: the words, the off switch, what is never told, no dice, when it looks.
- `tests/e2e/witness_flow.py`: two browsers, one a phone, against the real server. The scene is staged by `witness_server.ts`. Not in CI yet: it needs a line in `.github/workflows/server.yml`.

Offline is unchanged.
