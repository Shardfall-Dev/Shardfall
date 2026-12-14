# Herald adverts on the server (SBX-7)

Design: [../design/HERALD_ADVERTS.md](../design/HERALD_ADVERTS.md). Server notes:
- `server/src/world/herald.ts`: pure rules (`clean`, `wordsRefusal`, `hireCheck`, `hire`, `cancel`, `callFor`, `load`, `pack`) and `heraldSystem`
  (living-system key `herald`, version 1: restored through `load`, which re-checks every row, swept once a minute; the row is written only when it changes).
- `World.heraldCounter` is counter op `herald` at a bank (`act` `hire` { text, hours } or `cancel` { id }). Gold leaves the bank first, then the pack, inside
  `World.command` (an exception puts the gold back; the advert is then removed). `counter.herald` rows are journaled with category `herald` (a sink).
- `Roadlife.advert` (set by the world) replaces a crier's flavour call (`k % 3 === 2`, every second one) with `HERALD.callFor`.
- The bank's counter view carries `herald` only in a town with a crier; it lists the author's own adverts and never an account.
- One transaction (QA-018, issue #492; closes the old known window where a crash after the gold's write lost a paid advert): a new advert is
  `pending` (the payer's character) until the payer's own write commits. That write carries the `herald` row with the gold (`World.heraldDue`,
  the gateway's capture, as a guild charter's), a world save never writes a pending advert (`pack(b, writer)`), and `World.heraldSaved` settles it
  after the commit. A failed write keeps both in memory and retries both; a crash leaves neither. A trade waits while an advert is pending.
- The pause between two hirings (`gapMs`) is saved with the row (`gap`, only pauses still running) and restored, so a restart, a call-off
  included, does not lift it; a row from before has none and gets each author's last saved advert as its pause.
- A saved row over the caps (six a town, three an account, one an account a town) is kept as it is: those adverts were paid for. They lapse as
  usual and the caps refuse any new one meanwhile.
- GM: `server/src/gm/heralds.ts` (`notice` permission to remove, audited).
- Tests: `tests/server/unit/herald.test.ts`, `tests/server/hourly-limits.test.ts` (restart, crash and failed-write cases against PostgreSQL).
