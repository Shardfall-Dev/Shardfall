# Runbooks (MP-09-03)

These are steps for the person on call when something goes wrong with an online realm. Each runbook names the signal, what
the server already does on its own, and what you do, in order. Backups and the restore drill: [BACKUPS.md](BACKUPS.md).
On Fly.io (the recommended host, [LAUNCH.md](LAUNCH.md)) "stop the server" is `fly machine stop <id> -a <app>` (it gets
SIGTERM and 30 s to save everyone), "restart" is `fly machine restart <id> -a <app>`, "set a secret" is `fly secrets set` or
`server/deploy/deploy.sh secrets`, and "roll back" is `fly releases -a <app>` then `fly deploy --image <previous image>`.
Fly's health check takes a Machine that answers 503 out of routing but does **not** restart it. A stalled tick restarts by itself
(the watchdog exits after `TICK_STALL_EXIT_SECONDS`, 60 s); Fly starts a failed process again at most ten times
within five minutes, then lets the Machine stop; start it by hand if it stays stopped. The owner's one-page version is [SERVER_DOWN.md](../launch/SERVER_DOWN.md).

**Tools on hand.** Each of these is already in the server:

- `GET /api/health`: 503 when the world tick has stalled for 5 s or the process is fenced.
- `GET /api/ready`: database and Auth reachability, `living.fenced`, and `saving` (section 5).
- `GET /api/metrics` (bearer `METRICS_TOKEN`): integrity counters `quarantined` and `dupIds`, database errors, and queues.
- `npm run db:status`: read-only. Each realm's owner epoch, how long since its last world save, the economy audit, items
  quarantined in the last day, migrations, and open sessions.
- GM endpoints (MP-09-02, [GAME_MASTER.md](GAME_MASTER.md)), each one audited:
  - `GET /api/gm/economy`: the supply audit;
  - `GET /api/gm/quarantine`;
  - `GET /api/gm/characters/:id/items`;
  - `POST /api/gm/kick`;
  - `POST /api/gm/grant` and `POST /api/gm/revoke`: compensations, each one journal row naming the GM and the reason.
- The economy journal `game.econ_journal`. It is append-only (a trigger refuses updates, deletes and truncates). Every gold
  and item movement has a row, and every command's retry key is on its row ([ECONOMY_LEDGER.md](ECONOMY_LEDGER.md)).

**Rules for every incident.**

- Take a backup before you change anything by hand: `npm run db:backup`.
- Never edit `game.items` or `game.characters` by hand while a server runs on that realm. The world holds characters in
  memory and writes them whole, so it would overwrite your edit or duplicate it. Use the GM compensations, or stop the server
  first.
- Write down what you saw and did, with times in UTC, in the incident's issue.

---

## 1. Database down

**Signals:**

- `/api/ready` shows `db: false`.
- The logs show `postgres connection lost` or `postgres pool error`.
- Players see `unsaved` after item commands.
- The metrics show database errors climbing.

**What the server does on its own** (MP-02-06, [CONSERVATION.md](CONSERVATION.md)):

- It stays up. A lost connection never takes the process down.
- Commands are acknowledged as `saved` only after their commit (MP-02-03).
- Failed character writes are retried, and nothing is acknowledged that was not written.
- A database that goes silent is given up after 15 s a query, and its connections are replaced.
- After 30 s without saving, every player is told once, and once more when saving works again.
- A server that starts while the database is away waits for it (log: `the database does not answer`).
- `/api/health` stays 200 while the tick runs, so the host does not restart-loop the server over a database outage.

**What you do:**

1. Check whether it is the database or the path to it. Look at the host's status page and the provider's dashboard, and run
   `psql "$DATABASE_URL" -c 'select 1'` from another machine.
2. **Short outage (minutes):** do nothing to the server. When the database is back, the pool reconnects and pending writes
   go through. Then run `npm run db:status`: drift must be 0, and no realm's last world save should be older than about a
   minute.
3. **Long outage, or the database will not come back:**
   1. Only when you are sure it is not coming back (stopping drops everything not saved since the outage began): stop the server cleanly, so it does not keep players playing on writes that cannot land. Players lose only what was
      never acknowledged as `saved`.
   2. Restore the latest backup into a **new, empty** database: `RESTORE_DATABASE_URL=… npm run db:restore -- <backup>`.
      It must end "restored and identical to the backup".
   3. Point `DATABASE_URL` at the new database and start the server. It takes the next epoch and reconciles the ground.
   4. Everyone signs in again (sessions are not in backups). Announce how far back the world went: the manifest's
      `createdAt`.
4. Afterwards: run `npm run db:status` and `GET /api/gm/economy` (drift 0), and add a row to BACKUPS.md's drill log with the
   real times.

## 2. Duplicated items or gold ("dupe")

**Signals:**

- `GET /api/gm/economy` shows drift other than 0, or `holdersOffCount` above 0.
- `/api/metrics` `integrity.dupIds` climbs, and the log shows `duplicate item id reissued`.
- The log or the quarantine shows `stored items quarantined`.
- The log shows `item custody conflict`. A save named an item that someone else holds, so it was refused. That character's
  progress is **not being saved** while this repeats, so treat it as urgent: alert on this text. What to keep and what never to
  do is in [ITEM_CUSTODY.md](ITEM_CUSTODY.md).
- A player reports one, or prices fall overnight.

**What the server does on its own:**

- An item id met twice is reissued and counted. Every one is a defect.
- Stored rows that break the rules are moved to `game.item_quarantine` when their character enters play, and never played
  again. Gold set aside this way is a journal sink.
- Trade and theft write both sides in one transaction.

**What you do:**

1. **Size it.** In `GET /api/gm/economy`, `holdersOff` lists who holds more or less than the journal explains. The journal
   has every movement: `select * from game.econ_log where actor = '<character>' order by at desc limit 200`. Item
   movements carry the item's id (`items[].sid`): `select * from game.econ_trace('<item id>')` lists every row that names one
   item, in order. Look for the same `sid` arriving twice, and for the same retry key
   (`request_id`), which is refused by design.
2. **Stop the spread** if it is still happening: `POST /api/gm/kick` the characters involved. If it is not contained (an
   exploit anyone can repeat), stop the server. Nothing is lost by stopping: the server saves on shutdown.
3. **Find the cause before you fix the data.** Reproduce it against a restored copy, never against the live realm:
   `npm run db:drill` into a scratch database gives you one. Fix it in a PR with a test, using the conservation harness
   (`npm run test:conservation`) or a new case in `tests/server/kill-loot.test.ts` / `trade.test.ts`.
4. **Take back what was made.** Use `POST /api/gm/revoke` with the request id and a reason that names the incident. Each
   revoke is one journal row (`gm_revoke`), so the audit stays explained. Do not delete rows by hand.
5. **Rolling the whole realm back is a last resort, and it is the owner's call.** It undoes every honest player's progress
   since the backup. If the owner decides on it, follow "Long outage" in runbook 1 with the backup taken just before the
   dupe began.
6. Afterwards, `GET /api/gm/economy` must show drift 0 and no holders off.

## 3. A secret leaked

**Signals:** a secret in a commit, a log, a screenshot, a chat or a public build; an alert from GitHub's secret scanning; or
unexplained GM or admin activity in `game.audit_events` (`gm.*` rows).

The repository and the Pages builds are public. Anything committed even once counts as leaked, even if it is removed later.
Rotate it. Deleting the commit is not enough.

| Secret | Rotate | What rotating it does |
| --- | --- | --- |
| `GM_PASSWORD_HASH` (or the GM password) | `npm run gm:hash` with a new password. Set the new hash and restart | Every GM signs in again. Check `game.audit_events` for `gm.%` rows since the leak, and undo unwanted compensations with `gm.revoke` |
| `GM_ACCOUNT_IDS` / `GM_ROLES` | Remove the account and restart | That account loses GM rights at once |
| `SESSION_ENCRYPTION_KEY` | `openssl rand -base64 32`, set it, restart | Every stored provider token becomes unreadable, so everyone signs in again. Then revoke the sessions too (below) |
| `SUPABASE_SERVICE_ROLE_KEY` (secret key) | Supabase dashboard → API keys → roll it. Set the new key and restart | Account deletion uses the new key. The old key could have read or written Auth users: check the Auth logs |
| Database password (`DATABASE_URL`) | Reset it in the provider's dashboard. Set the new URL and restart | Then look for writes you did not make: `npm run db:status`, the GM economy audit, and `game.audit_events` |
| `METRICS_TOKEN` | Set a new one and restart | Only aggregates were exposed |
| A backup file | It holds characters and display names, not sessions or passwords. Rotate nothing, but tell the owner: whether to tell players is the owner's decision | none |

**Sign everyone out** after a key or database leak. This takes effect on each player's next request:

```sql
update game.sessions set revoked_at = now(), revoked_reason = 'incident <date>' where revoked_at is null;
```

Restart the server as well, to drop the WebSockets that are already open. Record the rotation, with the time and the reason,
in the incident's issue. Never record the secret itself.

## 4. Split brain (two servers on one realm)

**Signals:**

- `/api/health` is 503 with `fenced: true` on one process.
- `/api/ready` shows `living.fenced`.
- Players are dropped with close code 1013, or get `try_later`.
- The world's owner epoch climbs again and again in `npm run db:status`, because two processes keep taking it from each
  other.

**What the server does on its own** ([ADR-0001](adr/ADR-0001-realm-write-fencing.md)):

- The process that started last owns the realm. It takes the next epoch at boot.
- Every write that touches realm data checks the epoch inside its own transaction. An older process's write fails, and that
  process stops: it refuses commands, closes every socket and stays 503.
- It never tries to win the realm back. No write can land from both processes, so there is nothing to merge.

**What you do:**

1. Find every process that points at this database: the host's machine list, and any developer machine with that
   `DATABASE_URL`. Exactly one process per realm is supported (DEPLOYMENT.md). Two that keep restarting each other are a
   host setting, such as auto-scaling or a second region, or a forgotten local server.
2. Stop the fenced one or ones (503, `fenced`). Keep the newest. If the newest is the wrong one, for example a developer's
   laptop, stop that instead, then restart the right one: it takes the realm.
3. Check that the epoch holds still. Run `npm run db:status` twice, a minute apart: the epoch should be the same, and the
   last world save recent.
4. Check the economy: `GET /api/gm/economy` drift 0. A known limit of MP-02-01 is that a two-sided transfer cut by a
   takeover can be split. Trade and theft are now written in one transaction, so a split shows up as holders off. Repair it
   with GM compensations.
5. Fix the cause in the host's settings: one replica, no auto-scaling, one region.

## 5. Saving is behind

**Signals:**

- The realm watch opens a realm alert that says "saving is behind".
- `/api/ready` shows `saving.behind: true`. `saving.world` has the seconds since a whole save of the world (`sinceWholeMs`),
  how many saves in a row were not whole (`notWhole`) and the rows left out (`late`). `saving.oldestMs` is how long the
  longest-waiting character has been unsaved.

The alert comes after two world saves in a row that were not whole, 150 s without a whole one, or a character unsaved for
two minutes. Both endpoints keep answering 200, so the host never takes the realm out of routing for it.

**What the server does on its own:** it keeps trying. Every other row and character goes on being saved.

**What you do:**

1. If `db` is false too, it is runbook 1.
2. **Do not restart first.** A restart goes back to the last save of whatever is behind. Take a backup (`npm run db:backup`).
3. Read the log: `saving a realm failed`, `a part of the realm could not be saved` (it names the systems) or
   `saving items failed` (it names the character), each with the database's reason.
4. Remove what the database refuses if a Game Master can (a notice, an advert). The next save, within a minute, goes in.
5. When `saving.behind` is false again, a restart is safe. Fix the cause in the code before anything else ships.

## Restore from backup (any runbook)

1. Choose the backup. Check it: `npm run db:verify -- <dir>`.
2. Create a new, empty database, or a new project, on the same PostgreSQL major version or a newer one.
3. `RESTORE_DATABASE_URL=… npm run db:restore -- <dir>`. It must end "restored and identical to the backup". If it lists
   differences, stop and keep both databases for inspection.
4. Stop the old server. Set `DATABASE_URL` to the new database and start the server.
5. `npm run db:status` on the new database: migrations show nothing pending, and drift is 0.
6. Keep the old database, untouched, until the owner says it can go.
