# Ground banks: 8 m squares of ore, wood and fish

Owner, 2026-12-18: "We should make 8x8" (right after deciding that macroing is allowed, as it was in the old game), and "I know it
came from design itself."

## What the old game did

The old game's world was built from 8×8-tile blocks, and its resources were kept per block: every 8×8 block of land held one bank
of ore, one of logs and one of fish (later shards cut wood smaller). Every rock, tree or water tile in a block drew on that one
bank. A bank was rolled when first worked (the emulator values that reproduce it: ore 10–34, fish 5–15), its respawn timer started
with the first take (10–20 minutes for ore and fish), and when the timer ran out the whole bank came back full with a fresh roll.
So a miner or a macro standing in one place emptied the block and had to walk eight tiles to the next one; a player who moved
around barely noticed. That is what let the old game allow unattended macroing without one spot feeding a character forever.

Sources: Raph Koster's "UO's resource system" series (the map broken into 8×8 chunks), the Stratics mining essay (8×8 resource
grids, about 20-minute respawn), and the RunUO emulator's harvest definitions (`Scripts/Engines/Harvest/Mining.cs`, `Fishing.cs`:
`BankWidth = 8`, `BankHeight = 8`, `MinTotal`/`MaxTotal`, `MinRespawn`/`MaxRespawn`). We take the idea only: our own numbers, our
own words, no names or text from the old game.

## What Anniabreen had before

Each rock face and tree had its own stock (`SF.REGIONS[grade].stock`, 8–16 strokes, a dungeon level's own stock) and refill
(120–720 s), and fishing had no limit at all. A character standing beside a few faces or trees could cycle them for ever (each came
back before the last one ran dry), and an angler on a pier never ran out. Busy-ground regrowth (PR #707) speeds refills up only
when many people work the same land.

## The rule

- The land is cut into `SF.BANK.size` = 8 m squares (tiles), aligned to the map grid (`SF.bankKey`). Each square holds one shared
  bank per kind: ore (mining), wood (lumberjacking), fish (fishing). Forage, flax and the townsfolk's own work draw on no bank.
- Every stroke, chop or bite that yields takes one from the node's own stock (as before) and one from its square's bank. A dry
  square refuses every node in it with "The rock / trees around here are worked out for now" (fish: "The fish have moved off from
  these waters for now"), "try 8 or more paces off, or come back in about N min". The node keeps the rest of its own stock.
- Size, rolled when the square is first worked: ore 2.5–4.25 × the node's own stock (starter ground 20–34 strokes, dungeons up to
  about 100), wood 2.5–5.5 × (20–44 on starter ground), fish 8–16 bites. A median square of land holds 3–4 nodes, so the bank only
  bites where nodes are packed (mines, thick woods, piers).
- One timer per square, started by the first take of the cycle (later takes never move it): ore 2–4 × the node's own refill
  (4–8 min on starter ground, 24–48 min on the richest), wood 2.5–4.5 ×, fish 10–20 min. When it runs out the square is full again
  with a fresh roll.
- Online, busy ground hastens a square's timer the same way it hastens a node's refill (`server/src/world/regrowth.ts`), measured
  against what the banks of that ground give by themselves; up to 20 times and never under 30 s. One gatherer alone, or one macro
  standing still, never hastens anything.
- Survey tells what the ground around the face or tree still holds.
- Offline the banks live only in the running game (a reload finds every square full; the save format is unchanged). Online the
  realm keeps the banks of squares worked this cycle in its `resources` row through a restart.

## What it changes (measured)

- One spot at the densest part of the King's Mine (several faces in reach), worked for an hour: 1,198 yields without banks, 492
  with them (`tests/server/unit/ground-banks.test.ts`).
- One miner who walks to the next face: unchanged (76 → 75 yielding strokes a minute summed by quarter, same test).
- Crowds of 100 at the Quay faces, the King's Mine and the west woods all stay above half the lone rate a head
  (`tools/economy/gather_crowd.ts`; table in `docs/server/GATHERING.md`). 67 people on the 148 sparse Quay training faces get
  about 47 % of the lone rate.
- Fishing now has a limit: a stationary angler reaches a few squares of water, about 8–16 bites each per 10–20 min.

Economy: nothing new is made. Per head nobody yields more than before; the banks only take away.

## Tests

`tests/server/unit/ground-banks.test.ts` (rules, shared squares online, fishing, restart and old rows, standing still against
walking), `tests/world-smoke/ground_banks.py` (the offline game), plus the gathering, regrowth, deep-sea and quest suites.
