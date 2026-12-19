# Things on the ground and rare finds

Owner, 2026-12-19 01:16 UTC (Polish): "w UO mozna bylo wszystko wszedzie klasc i zostawalo. Musimy zrobic tak samo, kazdy item
powinien moc lezec na ziemi. W takiej formie jak jest w backpack. Czaisz? I tam byly super rare spawny roznych rzeczy jak kosz z
owocami itp. Wyedukuj sie i tez to chce xD" (in UO you could put anything anywhere and it stayed; every item should be able to lie
on the ground, drawn as it is in the backpack; UO had very rare spawns such as a fruit basket; learn about it, we want that too).

## What the old game did (research)

- Every item on the ground was drawn as itself and could be picked up by anyone. Items dropped in the open decayed after about an
  hour (RunUO `Item.DecayTime` default one hour; it was the server's world-save cleanup that removed them).
- Inside a house, unlocked items decayed like anywhere else; locked-down and secured items never decayed. That is why players
  locked down their decorations.
- "Daily rares" or "spawned rares": ordinary-looking decorations (a fruit basket, wine bottles, books, pans, skull candles, flower
  vases and so on) that the world itself put at fixed spots, about once a day at server start, mostly in inns, kitchens, libraries
  and dungeons. Players camped the spots; the items had no stats and were collected and traded for show. Sources: uoguide.com
  "Rare", Stratics and community rare-collector pages (names and art not copied; ours are original).

## What we built

- **Every drop is its own thing.** Dropping an item puts it on the ground by itself, drawn with its backpack icon (rares and
  furniture a little larger, with a shadow). Drops by one person fan out on a small golden-angle spiral around their feet
  (`SF.GROUND.place`, ring 0.9 m, only on standable ground), so a row of things can be set out. A stack is one thing: picking it up
  takes the whole stack. Offline `dropPile` in `src/game.js`; online the `drop` case in `World` makes one `pk: 'drop'` pile per drop.
- **Decay: one hour everywhere** (`SF.GROUND.life` 3600 s offline, `ITEMS.pileLife` 3600 s online; was 10 minutes). Each drop decays
  on its own clock; a later drop no longer refreshes an older heap. Items in houses follow the house rules already in the game:
  locked-down things stay, unlocked ones decay.
- **Heaps stay heaps.** Bodies, ruins, ship cargo, stolen goods, GM chests and overflow heaps keep their bag and their own lives.
  A heap that holds one thing is drawn as that thing too.
- **Online.** A single-item pile tells everyone in view what it is (`one: [itemId, qty]` in the remains payload; other piles stay
  private as before, MP-03-03) and the client draws its icon; tapping it sends `takeall` (reach 2.2 m).
- **Rare finds.** Six new decoration rares (`SF.RARES.FINDS`: fruit basket, dusty wine bottles, stack of old books, forgotten frying
  pan, skull candle, vase of dried flowers), painted in code by `tools/rares/paint_finds.py` (icon pack v1.0.13, 0 Ludo credits).
  37 fixed spots (`SF.RARES.SPOTS`): town kitchens, inns, libraries, chapels and temples, and one at the deepest level of every
  dungeon, which gives one of that dungeon's own rares. A spot holds one find at a time. First wait after start 5 minutes to 1 day;
  after a find is taken 1 to 3 days; an untaken find lies 1 day (`SF.RARES.SPAWN`). Online `server/src/world/rarespots.ts` runs
  them under `World.guard('rarespots')` every 10 s on its own seeded stream (`RARE_SPOTS=off` turns it off); the waits are not
  saved, so a restart rolls fresh ones, and finds already lying are adopted. Offline the spot timers run on the wall clock and are
  saved (`rareSpots` in the save; older saves load with fresh waits).

## Calls taken while the owner was away (recommended answers)

1. One hour of decay for everything dropped, inside and outside, as in the old game; lock down in a house to keep it.
2. Each drop lies alone and is drawn as its icon; a click picks up the whole stack. No drop-at-cursor yet (follow-up).
3. Heaps (bodies, ruins, cargo, overflow) keep their bag; only one-thing piles show the item.
4. Rare finds at fixed spots with long, random waits, like the old daily rares; dungeon spots give that dungeon's rares.
5. Spot timers are not saved online (a restart rolls new waits), which keeps the save format of the realm unchanged.
6. The six finds' icons are painted in code (0 credits). Ludo-painted versions are an optional follow-up within budget.

## Tests

`tests/server/unit/rarespots.test.ts`, `tests/server/unit/ground-pile-kinds.test.ts`, `tests/server/unit/ground.test.ts`,
`tests/server/unit/items.test.ts` (drop rule and the `one` payload), `tests/world-smoke/ground_items.py` (offline: icons drawn,
fanned drops, pick up, decay, rare spots), `tests/backpack-smoke/icons.py` (pack v1.0.13, 398 icons).
