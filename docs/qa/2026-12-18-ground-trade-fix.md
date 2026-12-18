# QA-1812-01, -02, -03 fix: ordinary drops kept apart from special ground piles

Audit: `docs/qa/2026-12-18-ground-trade-audit.md` (QA PR #709). Base: `main` 23ddcec.

## Root cause
`World.item` `drop` joined the nearest pile of any kind within `ITEMS.pileJoin`, then renewed it to `ITEMS.pileLife` (600 s).
Every special ground container is a pile (`pile: true`), so a passerby's bandage went into fallen-house ruins (3600 s cut to
600 s), Tobin's cargo (240 s raised to 600 s, and he then carried the bandage off with his goods), a raider's stolen goods, a
pack animal's pack, a GM event chest or a fixture's overflow. Offline `src/game.js` `dropPile` already joined only unexpired
non-cargo piles named `dropped items`.

## Fix (server only, no balance change)
- Every pile now has a kind, `Remains.pk` (`server/src/world/items.ts` `PileKind`): `drop`, `ruins`, `cargo`, `stolen`, `pack`,
  `gm`, `fixture`, `other`. Each `addRemains` caller sets its own kind; a pile given none is known by its name (`pileKindOf`).
- A drop joins only an unexpired, not full `drop` pile; otherwise it starts its own `dropped items` pile (as offline).
- `takeBackCargo` takes back only from a `cargo` pile (also guards an id reused after the cargo pile decayed).
- The ground row saves `pk`; an older row without it is classified by its name. On restore each kind keeps its own lifetime
  bound (`pileLifeMost`): ruins their hour (as before), a GM event chest its `GM_EVENT.chestLife` (before: cut to 600 s by a
  restart), every other pile 600 s as before. In-transit takes (`Taken.head`) carry the kind too.
- Names, lifetimes, ledger rows, ids, caps, transit tracking and undo are unchanged.

## Evidence
`node --import tsx --test tests/qa/2026-12-18-audit-ground-trade.test.ts` (the QA probes, unchanged)

Before (main 23ddcec): 2 pass, 3 fail
```
ruins     {"before":3600,"after":600,"items":[["gold",50],["bandage",1]],"piles":1}
cargo     {"before":240,"after":600,"items":[["gold",50],["bandage",1]],"piles":1}
reclaimed {"loot":[{"id":"cookedmeat","qty":4},{"id":"bandage","qty":1}],"remaining":[]}
```
After: 5 pass, 0 fail
```
ruins     {"before":3600,"after":3600,"items":[["gold",50]],"piles":2}
cargo     {"before":240,"after":240,"items":[["gold",50]],"piles":2}
reclaimed {"loot":[{"id":"cookedmeat","qty":4}],"remaining":[["bandage",1]]}
```

New `tests/server/unit/ground-pile-kinds.test.ts` (8 tests: every special kind beside a drop, ruins at 601 s and at the hour,
three players on one spot, expired and full ordinary piles, undo, Tobin's reclaim after the drop's write has settled, a raider's
take, a GM event chest through a restart, all kinds through a restart then a new drop, older rows without `pk`):
before the fix 1 pass / 7 fail, after 8 / 8.

`npm run test:unit`: 1250 / 1250 pass. `npm run typecheck`: clean.
Not run here: `npm run test:server` (needs the Postgres stack; CI runs it), browser suites (no client change).
