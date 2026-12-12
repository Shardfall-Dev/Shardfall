# Boats, ferries and the public moongates online (UOR-1e)

Offline, a tap on a boat captain or ferry crew carries the player to the other end of their route
(`src/anniabreen.js` `annTalk` / `annTravel`, `src/abeerdoom.js` `abTalk`), and the three public
moongates plus Abeerdoom's open a picker of destinations (`annGateTo`). Until this step none of it existed
online: the captains were not on the server at all, so Moonglen and the ferry island could not be reached
by a character online. Now the server does both, with the offline rules.

## Data (exported by `tools/export-world.py`)

- `server/data/economy.json` `posts`: every captain and ferry crew as a post of kind `boat` with the
  route its role names (`ferry` → `ferry`, `boat` → `moon`, `packet` → `packet`, `royalboat` → `royal`).
  They are placed as keepers like bankers and shopkeepers (`actor.enter` kind `npc`, `counter: 'boat'`),
  so the wardrobe dresses them as offline. Seven today: Tam and Wenna (the ferry), Rhea and Hollis
  (Vespar–Moonglen), Ysolde and Bram (Vespar–Saltmarsh Quay), Orla Wavecrest (the royal packet).
- `server/data/resources.json` `voyages`: `routes` (`ANN.routes`: id, kind `ferry` | `boat`, ends `a` and
  `b` with the place's name) and `gates` (`ANN.gates`: id, name, the gate's point and `land`, the point
  where a traveller steps out, from the game's own `annArrival`).
- The export fails if a route has no captain, a captain names no route, or fewer than four routes or
  three moongates come out.

## Rules (`server/src/world/voyages.ts`, `World.voyage`)

- `voyage { at }` beside a captain (the counters' reach, 4 m + 0.5): carried to the end of the route
  farther from the captain, free. Refused for a ghost ("I cannot carry the dead. Find a healer first."),
  in a fight (struck or striking in the last 6 s, `game.js inCombat`: "You cannot leave in the middle of a
  fight."), and by Recall's travel check (overweight, rooted, a blocked landing).
- `voyage { to }` standing at a public moongate (within 3.3 m, the offline picker's reach, + 0.5): steps
  out at the gate named, at its landing point. No fight check, as offline; ghosts, overweight and rooted
  are refused as for Recall. Choosing the gate you stand at is refused.
- The move is Rune Gate's: queued steps dropped, the weapon lowered, the position saved; the traveller
  hears `combat { k: 'voyage', kind: 'ferry' | 'boat' | 'gate', to, msg }` with the offline line. Pets
  that follow catch up by themselves (a pet more than 24 m behind jumps to its owner, as after Recall).
- A captain keeps no counter: `counter { op: 'open' }` at one is refused ("Speak to the captain to sail.").
- `welcome.authoritative.voyages` says the server does this; `World.stats.voyages` counts the trips.

## The page (`src/online.js`)

A tap or Interact on a captain sends `voyage { at }` (a ghost gets the captain's line without asking the
server). The moongate picker is the game's own; online its Travel button sends `voyage { to }` instead of
moving the player. The arrival line and sound are the offline ones.

## The royal packet's Vespar end (fixed)

The royal packet's Vespar end used to land at (1669.5, 594.6), in open water west of Vespar's piers, because
`src/abeerdoom.js` pushes that route after Anniabreen's stretch but gave it Vespar's pre-stretch coordinates; and
nobody at Vespar sailed it back. Now the end is the north end of Vespar's pier, moved by Vespar's own rigid
shift (read off the `moon` route), and Mate Corwin Tidewell stands there to sail back to the Royal Docks, offline
and online alike (he is added last in `populate()`, so no older actor's id moves).

Tests: `tests/server/unit/voyages.test.ts`.
