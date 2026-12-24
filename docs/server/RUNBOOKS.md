# Runbooks (MP-09-03)

These are steps for the person on call when something goes wrong with an online realm. Each runbook names the signal, what
the server already does on its own, and what you do, in order. Backups and the restore drill: [BACKUPS.md](BACKUPS.md).
On Fly.io (the recommended host, [LAUNCH.md](LAUNCH.md)) "stop the server" is `fly machine stop <id> -a <app>` (it gets
SIGTERM and saves everyone, within the 25 s the process allows itself (runbook 10)), "restart" is `fly machine restart <id> -a <app>`, "set a secret" is `fly secrets set` or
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

## 6. Server crash or hang

**Signals:** players dropped all at once; `/api/health` unreachable or 503; a restart in `fly logs -a <app>`; the realm watch
alerts.

**What the server does on its own:** on an uncaught error it logs `uncaught exception`, saves and exits 1, and Fly starts it
again. A hung or stalled tick is **not** restarted by Fly: do it by hand.

**What you do:**

1. `fly status -a <app>` and `fly logs -a <app>`. Keep the log lines from before the failure.
2. If health is 503 or nothing answers, `fly machine restart <id> -a <app>`. If `fenced: true`, use runbook 4 instead.
3. `npm run db:status`: drift 0 and a recent world save. If not, runbook 7.
4. If it crashes again on boot or within minutes, roll back the release (runbook 9). Running out of memory in the logs means a
   larger Machine, which costs money: the owner's call.

## 7. Economy corruption

For gold or goods that are wrong without a known copy bug (for a copy bug, runbook 2). **Signals:** `GET /api/gm/economy` drift
not 0 or holders off; prices or gold supply jump; many players report losses.

1. Take a backup now: `npm run db:backup`. It is the evidence.
2. Find the first bad row in `game.econ_journal` (by `at`, `actor`, `category`). If it is still happening, stop the server.
3. Reproduce on a restored copy, fix in a PR with a test, deploy.
4. Repair per player with `POST /api/gm/grant` and `/revoke`, naming the incident. Never edit rows.
5. Only if it cannot be repaired per player: restore an earlier backup (**owner's decision**; everyone loses progress since).
6. Finish with drift 0 and tell players what happened.

## 8. DDoS or connection flood

**Signals:** many refused upgrades or HTTP 429 in the logs and `/api/metrics`; the tick slows with no more real players; sign-up
or reset e-mails in bulk.

**What the server does on its own:** rate limits per address (tighter on sign-in), caps on sockets per account, per address and
in total (`WS_MAX_PER_ACCOUNT`, `WS_MAX_PER_IP`, `WS_MAX_CONNECTIONS`), and it closes sockets that never say hello.

**What you do:**

1. See where it comes from (`fly logs`, Cloudflare analytics).
2. With Cloudflare proxying the realm: switch on **Under Attack** mode, or add a WAF or rate-limiting rule for the path or
   source. This works only once the proxy and the origin lock (`CF_ORIGIN_SECRET`) are set up; without them the `fly.dev`
   address can be reached directly.
3. Sign-up abuse: set the Turnstile keys (DEPLOYMENT.md 3b), or close new sign-ups in Supabase (Authentication → Sign In /
   Providers).
4. Lower `WS_MAX_CONNECTIONS` or `WS_MAX_PER_IP` with `fly secrets set` (this restarts the server).
5. If the realm cannot cope, stop it until the flood ends, and say so on Discord. Do not buy capacity without the owner.

## 9. Failed deploy

**Signals:** the *Deploy server* run is red; health or ready fails after a release.

1. Read the run's log. If the **migration** (release command) failed, the old Machine was not replaced: fix and run again.
2. If the new release is up but broken: `fly releases -a <app> --image`, then `fly deploy --image <previous image> -a <app>`
   with the target's `server/deploy/fly.<target>.toml` and `--ha=false`.
3. An older image runs against newer migrations as long as they only added things. If a migration changed or removed data the
   old code needs, restore the pre-deploy backup instead (owner's decision; see *Restore from backup*). With
   `BACKUPS_ENABLED` off there is no pre-deploy backup.
4. Check exactly one Machine, `/api/health`, `/api/ready`, `npm run db:status`, and sign in once in a browser.

The rollback in step 2 has not yet been rehearsed on a hosted realm (launch item PL-01-12).

## 10. Emergency maintenance

1. Warn players: GM tools → notice to everyone (`POST /api/gm/broadcast`), with the time in UTC, and post it on Discord. A
   deploy tells players by itself (DEPLOYMENT.md, *Warning players before a deploy*); for a stop by hand repeat the notice yourself. Give at least 5 minutes if it can wait, so players can reach safety.
2. Take a backup if you will touch data: `npm run db:backup`.
3. `fly machine stop <id> -a <app>`. The server saves everyone as it stops. It allows itself **25 seconds** (`SHUTDOWN_GRACE_SECONDS`) before it exits
   regardless (`server/src/index.ts`), so with a full realm check `npm run db:status` afterwards.
4. Do the work, then `fly machine start <id> -a <app>`. Run the checks in runbook 9 step 4.
5. Say on Discord that the realm is back, and what changed or was lost.

## Restore from backup (any runbook)

1. Choose the backup. Check it: `npm run db:verify -- <dir>`.
2. Create a new, empty database, or a new project, on the same PostgreSQL major version or a newer one.
3. `RESTORE_DATABASE_URL=… npm run db:restore -- <dir>`. It must end "restored and identical to the backup". If it lists
   differences, stop and keep both databases for inspection.
4. Stop the old server. Set `DATABASE_URL` to the new database and start the server.
5. `npm run db:status` on the new database: migrations show nothing pending, and drift is 0.
6. Keep the old database, untouched, until the owner says it can go.
