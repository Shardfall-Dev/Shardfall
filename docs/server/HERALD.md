# Herald adverts on the server (SBX-7)

Design: [../design/HERALD_ADVERTS.md](../design/HERALD_ADVERTS.md). Server notes:
- `server/src/world/herald.ts`: pure rules (`clean`, `wordsRefusal`, `hireCheck`, `hire`, `cancel`, `callFor`, `load`, `pack`) and `heraldSystem`
  (living-system key `herald`, version 1: restored through `load`, which re-checks every row, swept once a minute; the row is written only when it changes).
- `World.heraldCounter` is counter op `herald` at a bank (`act` `hire` { text, hours } or `cancel` { id }). Gold leaves the bank first, then the pack, inside
  `World.command` (an exception puts the gold back; the advert is then removed). `counter.herald` rows are journaled with category `herald` (a sink).
- `Roadlife.advert` (set by the world) replaces a crier's flavour call (`k % 3 === 2`, every second one) with `HERALD.callFor`.
- The bank's counter view carries `herald` only in a town with a crier; it lists the author's own adverts and never an account.
- Known window: the character's gold is saved at once, the advert row with the next world write. A crash between loses a paid advert (gold gone); a GM can compensate with `gm_grant`.
- GM: `server/src/gm/heralds.ts` (`notice` permission to remove, audited).
- Tests: `tests/server/unit/herald.test.ts`.
