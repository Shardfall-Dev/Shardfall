# Player ships online (UOR-6 step 2)

The offline ships of step 1 (`docs/design/SHIPS.md`, `shared/ships.js`, `src/ships.js`) on the server. The rules are the same
module on both sides (`SF_SHIPS`); the server owns every ship, her place, her hold and her keys. Server code:
`server/src/world/ships.ts` (constants, lines, the saved row) and the ship methods in `server/src/world/world.ts`
(`ship`, `shipValue`, `shipHears`, `shipStep`, `holdStow`, `shipwrightCounter`). Tests: `tests/server/unit/ships.test.ts`
(rules, transit, restart, the review's findings) and `tests/server/ships.test.ts` (PostgreSQL: place, crash, restart, dock).

## What a ship is

A ship is **remains with `ship`** (`Remains.ship: ShipState`): the ground system's body, never decaying while she is used,
whose container is her hold. She is saved in the realm's ground row (`game.world_state` key `ground`) as row kind `'s'`, id
`ship:<n>`, with `sh` (kind, facing, anchor, planks, lock, key id, name, owner, and `age`: the seconds she had been unused when
saved). Her hold's items are the row's items, as for a pile or a body.

**Deviation from the §6.1 contract** (`game.ships` rows in a new migration, hold items as item rows): the ground row already
gives every guarantee §6.1 asks for, and no migration was needed. What passes between a character and the ground is written in
that character's own item transaction (rule 7, `Living.capture`), so:

- **Placing** removes the deed and adds two keys (pack and bank) in the placer's transaction, and the same transaction writes
  the ground row with her. Until it commits she is *in transit* (`settling` key `ship:<id>`): every other writer's snapshot
  leaves her out, as the deed is still in the placer's saved pack. Never both, never neither.
- **Dry dock** removes her keys and gives the deed back in the docker's transaction, and that write's ground row no longer
  holds her; until it commits `World.docking` keeps her in every other writer's snapshot.
- **Stow** is a drop into the hold and **take / takeall** are takes from remains: the existing transit tracking applies.
- She is never docked or sunk while anything of hers waits on a write (`shipBusy`).
- **Wear** counts realm time only: `used` is the world clock, saved as `age`, so downtime never counts. A ship unused by her key
  holder for `DECAY_DAYS` sinks: her remains expire through the decay step, journaled as `decay` (a recorded sink).

## Protocol

- `ship { op, nid?, item?, x?, y?, text? }`, ops `place` (item: the deed, x, y), `board`, `leave`, `plank`, `lock`, `order`
  (text), `dock`. One ship command per character every 250 ms. `place` and `dock` move items: they run as value commands
  (answered after the commit) and are refused while a trade link is pending.
- `item { op: 'stow', item, from: <ship nid>, qty? }`; the hold opens and gives back with `item open / take / takeall` and the
  ship's nid. Stow is a ground op in the gateway (paced, refused while a trade link is pending).
- An order said aloud by someone aboard (`say`) is heard by the tillerman (`shipHears`). It may repeat ("Forward one" twice)
  but keeps the speech rate limit (`shared/chat.js` `take(now, text, again)`).
- The view: `actor.enter` kind `remains` with `ship { kind, f, anchor, planks, locked, name, owner, kt, cond, cmd?, say? }`
  (`kt`: a 32-bit tag of her key id, `SF_SHIPS.keyTag`, so a page knows its key fits; the key id is never sent). She moves in the
  state's `moves` (sect is her facing); `combat { k: 'ship', nid, ... }` tells everyone in view when she changes;
  `combat { k: 'ship', ph: 'note' | 'board' | 'leave' | 'placed' | 'docked' | 'sunk', msg }` tells one character.
- `state.you.sh`: the nid of the ship you stand on.
- Bram Keelson's counter is an economy post of kind `'ship'` (injected by `loadEconomy`, at his offline spot):
  `counter { op: 'open' | 'buy' | 'sell' }`, deeds from the pack then the bank, an unplaced deed bought back at 70 %; journal
  categories `ship_buy` / `ship_sell`.

## The moving platform

- A character aboard (`Actor.ship`) walks in a view of the world where only her deck is ground (`COL.aboard`, `World.walkWorld`):
  nobody aboard walks off the rails, and the page predicts with the same view (`shipWalkWorld` in `src/ships.js`).
- `World.step` runs the ships after creatures and the watch (`guard('ships')`): each sailing ship steps by the rules and carries
  everyone aboard, her pets in the hull and bodies or piles on her deck (never one lying on land beside her) by her delta. Each
  passenger is checked on her deck after the carry; one who would not stand there is put on a deck spot or, failing that, ashore.
- Membership ends when someone is off her hull (a stair, a spell, a shrine).
- The deck carries, it does not walk you: a spell being prepared, an arrow in the air and every other still work move with her (`World.carriedStill`).
- **Deviation from §6.3**: passengers are carried after their own steps, and the page does not apply her delta between states;
  she and those aboard move together when each state arrives (the page draws her and anyone on a deck at the newest position,
  never in the past). Smooth sailing between states is a later polish.

## Logging out and in

A character who leaves aboard lingers as anywhere (D-05) and is saved on her deck. At login the character is put back aboard
only if the saved place is not standing ground, lies in a ship's hull, and that ship is unlocked or the character carries her
key; otherwise (she sailed on, sank, was docked, or is locked against them) the nearest land within 40 paces.

**After the server stops without warning** a character's place and the ship's are written at different moments (30 s and 60 s), so
crew saved under sail could come back in open water beside her. The saved position therefore carries the ship's id (`ship`), and on a
character's first entry since the server started it goes back on that ship's deck wherever she lies, if she is within
`SHIPS.crashReach` (300) and not locked against it.

**Nobody is shut in.** From the deck anyone, a ghost too, may step ashore; without the key a locked plank stays locked and closes
behind them.

**Recall to the deck.** Rune Recall released on a ship's key (`cast { op: 'release', rune: <the key's id> }`) takes its holder to her
deck wherever she lies. Refused when no ship fits the key, when already aboard, mounted, dead, overloaded or rooted, and while she is
still being launched. Rune Gate and Mark Rune do not work on a key.

## Security review (independent, before the PR)

Findings and what was done:

| # | Sev | Finding | Fix |
| --- | --- | --- | --- |
| 1 | High | Key ids came from the seeded world stream (the same on every boot of public code) and were broadcast | Ship key ids from `crypto.randomInt`, never one in use; only `kt` is shown |
| 2 | High | Logging in on a pier edge beside a locked hull put you aboard, then into the hold | `shipAt`: never from standing ground, no pad, a locked ship needs her key |
| 3 | High | Holds had no byte bound; books written full could push the ground row past its 2 MB limit | 16 kB per item, 48 kB per hold, 600 kB for the realm's holds (`SHIPS.*Bytes`) |
| 4 | Med | `stow` skipped the gateway's ground-op gate (pace, trade link) | Added |
| 5 | Med | Spoken orders bypassed the chat limiter | Orders skip only the repeat check |
| 6 | Low | A ship towed remains lying on the pier beside her | Only remains inside the hull and not on land are carried |
| 7 | Low | Stowing into a ship whose placing had not committed | The hold is refused until it has |
| 8 | Low | A Paralyzing Blow escaped by a plank; per-tick actors × ships scan | Board/leave refused while rooted; one pass per tick |

Open (low or informational, recorded for later): a passenger put off at sea with no land within 40 paces stays where the carry
left them (no "home town" fallback yet); `remainsPayload.full` tells everyone in view whether a hold is empty; a passenger
blocks dry dock and a Greenhand squatter cannot be removed by force; guards may not reach a grey or red standing on a deck in
town (not verified); lockbox keys (`shared/locks.js`, MP-05) still come from the seeded stream and should get the same
treatment; the conservation harness has no ship case yet (the PostgreSQL test covers a crash after placing).
