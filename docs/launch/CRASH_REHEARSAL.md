# Crash rehearsal (2026-12-23)

The realm was broken on purpose while load bots played it (the `gameplay` mix: fighting, crafting, trading, looting, houses,
ships). After each run every character, item, skill, pet, house and ship in the database was counted against the count before and
against the economy journal. Asmax's page for a real outage: [SERVER_DOWN.md](SERVER_DOWN.md).

This was a **local** realm: one machine with 4 cores, its own PostgreSQL 16, production's connection limits, and a stand-in for
Fly's restart rule (start again after a failure, ten times). It shows how the server behaves, not how fast Fly or Supabase are.

## Results, with the fixes below

"Back" is from the moment the cause ended (for a crash or a deploy, from the crash) until **all** steady players were in the
world again. Nothing was lost or doubled in any of these runs, apart from the unsaved seconds after a kill.

| What happened | Players | What players see | Back | Saving again |
| --- | --- | --- | --- | --- |
| Process killed in the middle of saving; 100 reconnect at once | 100 | dropped, "Reconnecting…" | 4 s | 4 s |
| Deploy during play | 60 | "The server is restarting. You will be back in a moment." | 4 s | 4 s |
| Second server started for the same realm | 40 | "The server is moving", moved to the new one; the old one stops serving after 1 s | 5 s | 5 s |
| Database refuses connections, 10 s | 60 | stay in; items wait: "could not save that yet" | never left | 0.6 s |
| … 2 minutes | 40 | the same, and once "The realm cannot save at the moment…" | never left | 0.2 s |
| … 10 minutes | 40 | the same | never left | 0.3 s |
| Database goes silent (nothing answers, nothing closes), 10 s | 40 | as above | never left | 5 s |
| … 2 minutes | 40 | as above, then "The realm is saving again." | never left | 2 s |
| … 10 minutes | 40 | the same | never left | 0.6 s |
| Database crashes and recovers, 15 s | 50 | items wait | never left | 0.1 s |
| Slow database, 250 ms and 1.5 s on every message | 60 | nothing; saves run up to 50 s late | never left | at once |
| Read-only database, 40 s | 40 | items wait, notice after half a minute | never left | 0.2 s |
| Database disk full, 30 s | 50 | items wait | never left | 1 s |
| Process dies while the database is away, 60 s | 40 | dropped, "Reconnecting…" | 17 s after the database | 17 s |
| Deploy while the database is away, 8 s | 50 | "The server is restarting…" | 8 s after the database | 9 s |

The 250 ms, disk-full, database-crash, 10 s refused and deploy-during-an-outage runs passed before the fixes and were not
repeated after them; every other row is with the fixes.

## What failed first, and the fix

1. **After ten silent seconds the realm never saved again.** Every connection waited for an answer that could not come, so all
   saves stood still until a restart, and nobody was told. Now an answer may take 15 s (`DB_LIMITS.answerMs`), and a
   connection that went quiet is thrown away (`server/src/db/pool.ts`).
2. **A crash during a database outage left the realm off for good.** Each start gave up at once and the host's ten tries were
   gone in 20 s. Now a start waits for the database (`server/src/db/wait.ts`). A wrong password or a missing database still
   stops it.
3. **After a read-only spell saving took 35 s to resume**, because open connections stayed read-only. They are now replaced.
4. **The page gave up** with a Disconnected window when the server answered "try again in a moment" at the join. It now tries
   again by itself (`src/online.js`).
5. **Players who only fight and walk were not told** that nothing was being saved. After 30 s everyone gets one line, and one
   more when saving works again.

## Known limits

- A kill loses what was not saved yet: skills and position, up to about 30 s of them (13 s at most in these runs). Goods the
  player was told are saved are never lost.
- A process that dies during a long outage loses the play since the outage began. That is why SERVER_DOWN.md says not to
  restart the server while the database is away.
- Right after a restart nobody holds a place yet, so 12 of the 120 stay reserved: at a full realm the last 12 wait until places
  free up ("The realm is full. Trying again…").
- Not rehearsed here: Fly's own network and restart times, Supabase's failover, and real phones. The page's new retry is covered
  by a source check, not by a browser run.

## Run it again

`npm run test:rehearsal -- --list` names the scenarios; for example
`npm run test:rehearsal -- --scenario db-silent --outage 120 --bots 60`. It needs PostgreSQL's programs (`PG_BIN`), starts its own
database and server, and exits 1 if anything is lost, doubled or does not come back. As root, set `PG_USER` to an ordinary
user. `disk-full` needs `--pgdir` on a small file system of its own. `tests/server/db-away.test.ts` holds the fixes in the ordinary suite.
