# Backups and the restore drill (MP-09-03)

Backlog task MP-09-03 ([MP_BACKLOG.md](MP_BACKLOG.md)). Code: `server/src/ops/backup.ts`. Tests: `tests/server/backup.test.ts`
(real server and database), `tests/server/unit/backup.test.ts`. What to do when something goes wrong: [RUNBOOKS.md](RUNBOOKS.md).

The tool needs only PostgreSQL and its client tools. It assumes no host, storage bucket or paid feature. Hosting is still the
owner's decision (MP-09-01). Supabase Pro's daily backups would be a second copy, not a replacement: they live in the same
account as the database, and restoring one means restoring the whole project.

## Commands

The connection strings come from the environment, never from the command line, so they stay out of shell history and
process lists. The client tools get the password through `PGPASSWORD`.

| Command | Reads | What it does |
| --- | --- | --- |
| `npm run db:backup -- [--out DIR]` | `DATABASE_URL`, `DATABASE_SSL` | Writes `DIR/shardfall-<UTC time>/` (default `./backups`, which git ignores) with `game.dump` and `manifest.json` |
| `npm run db:verify -- BACKUP_DIR` | none | Checks the dump against its manifest (size and SHA-256) and that `pg_restore` can read its contents |
| `npm run db:restore -- BACKUP_DIR` | `RESTORE_DATABASE_URL`, `RESTORE_DATABASE_SSL` | Restores into an **empty** database, compares, then migrates |
| `npm run db:drill -- [--out DIR]` | both | Backup, restore into an empty scratch database, compare, report the time taken |
| `npm run db:status` | `DATABASE_URL` | Read-only: each realm's owner epoch, how long since its last world save, the economy audit, items quarantined in the last day, migrations applied against this checkout, open sessions |

`DATABASE_SSL` works as it does for the server (`off`, `verify` or `no-verify`; localhost defaults to off and other hosts to
`verify`). For `pg_dump` this means `verify-full` checked against the system's CA store, `require`, or `disable`. `pg_dump` must be at least the
server's major version. A newer `pg_restore` is fine. Set `PG_DUMP` / `PG_RESTORE` / `PSQL` to point at other binaries, for example
`/usr/lib/postgresql/17/bin/pg_dump`.

On Supabase, use the direct connection (port 5432) or the session pooler. The transaction pooler will not work, because an
exported snapshot needs one session for the whole dump.

## What a backup is

- **One snapshot.** The tool opens a read-only repeatable-read transaction, exports its snapshot, and reads the fingerprint
  in that transaction. `pg_dump --snapshot` then dumps from the same snapshot. Commits that land during the dump are not in
  it, and nothing is half in. The test keeps a writer committing while the backup runs and checks that the restored data
  matches the manifest exactly.
- **What it contains:** the schemas `game` (realms, accounts, characters, items, the world's rows, the economy journal, the
  quarantine, the audit trail) and `game_meta` (applied migrations). It uses pg_dump's custom format and leaves out owners
  and grants, so it restores on any host.
- **Never in a backup:** the rows of `game.sessions` and `game.auth_flows`. A backup is less sensitive without them. A
  restored world signs everyone in again, so a session revoked after the backup cannot come back to life.
- **Not in a backup either:** Supabase Auth's users (the `auth` schema, with emails and password hashes). The Auth service
  owns them, and they are backed up with the Supabase project. A restored `game.accounts` row finds its player again through
  `auth_subject` when that player signs in to the same Auth project.
- **The manifest** is written last, through a rename, so a folder without one is an unfinished backup. It records when the
  backup was taken, the server's version and pg_dump's, the dump's size and SHA-256, and the **fingerprint**:
  - every table's row count, with a digest of its rows (the MD5 of each row's text, UTC, hashed in 4,096
    groups in a fixed order). Backups of format 1 hashed the whole table as one text, which PostgreSQL limits to 1 GB, about
    2.4 million journal rows; they can still be verified and restored;
  - every sequence's position;
  - the applied migrations;
  - for each realm: characters (live and deleted), items, journal rows, the journal's gold supply against the gold that
    exists, the drift between them, holders that disagree, the owner epoch, and the last world save.

## What a restore checks

1. **The file:** the manifest exists and has the right format, and the dump has the size and SHA-256 that the manifest
   names. A changed byte is refused.
2. **The version:** a backup taken at a migration this checkout does not have was written by a newer server. It is refused:
   restore it with the version that wrote it.
3. **The target:** a database that already has `game` or `game_meta` is refused. The tool never restores over a live
   database. Make an empty database, restore into it, then point the server at it.
4. **All or nothing:** `pg_restore` writes the archive as SQL, and `psql --single-transaction -v ON_ERROR_STOP=1` runs it.
   A newer client writes settings at the top of the script that an older server does not know. PostgreSQL 17's
   `transaction_timeout` is one, and a 16 server refuses it. Those lines are left out of the preamble, and only there:
   they set the default anyway. So a newer client restores into an older server. CI found this: its runner's client tools
   are newer than the PostgreSQL 16 it tests against.
5. **The comparison:** the restored data is fingerprinted in one snapshot and compared with the manifest, table by table,
   sequence by sequence, realm by realm. Any difference is listed, the command exits 1, and nothing is migrated. The
   restored database stays as it is, so you can inspect it. A sequence may come back *ahead* of the manifest, because pg_dump
   reads sequences as it goes and not from the snapshot. That only leaves a gap in the ids. A sequence that comes back
   *behind* the manifest is refused, because ids would be handed out twice.
6. **Newer migrations:** only after an identical comparison, the checkout's newer migrations run, as a deploy would run them.

When the server boots on the restored database, it takes the next realm epoch (fencing, ADR-0001). At boot it reconciles the
journal's ground with the restored ground row (ECONOMY_LEDGER.md), and it catches up the time it was down, within caps. The
test boots a server on a restored database: the character joins with every item it had, and the supply audit balances.

## Schedule and keeping copies

`.github/workflows/backup.yml` does this once switched on (LAUNCH.md step 6, repository variable `BACKUPS_ENABLED`), through
`server/deploy/backup-offsite.sh`: daily at 02:17 UTC `db:backup` → `db:verify` → a tar encrypted with `age` to a public key →
Cloudflare R2 (`<bucket>/production/daily/`, Sunday copies also in `weekly/`), pruned to 8 days and 5 weeks. A production
deploy (`deploy.yml`) first takes one into `predeploy/` (kept 30 days). On the 1st of each month the drill job downloads the
newest copy, decrypts it with the private key, and runs `db:restore` into an empty PostgreSQL of the same major version
(`PG_MAJOR`). It was tested end to end in the cloud sandbox on 2026-12-12, against a TLS-verified PostgreSQL 16 with its own CA
and a local stand-in for R2. The rules it follows:

- **Daily:** `npm run db:backup -- --out /backups`, from a scheduled job on the host or on a machine that can reach the
  database. Each backup is about the size of the data. An empty realm takes 35 KB.
- **Keep** 7 daily and 4 weekly backups, plus the last backup before every migration (take one by hand before
  `npm run migrate`).
- **Somewhere else:** copy each backup off the database's host. A backup holds accounts' display names and every
  character's data, so encrypt it at rest, for example with your storage's own encryption or `age`. Keep the key with the
  other secrets, never next to the backups.
- **Drill monthly**, and after any change to the schema: run `npm run db:drill` against a scratch database, and write the
  date and the time it took in the table below. A backup that has never been restored is not yet a backup.

## Player property drill (PL-02-04)

`tests/server/property-restore.test.ts` runs with every server change (`npm run test:server`, CI job Server). It proves that a
restore gives players back exactly what they owned, not only that the tables match:

1. A realm is filled as players fill it: gold and goods in backpacks and banks (GM grants, so every coin is journalled), a
   katana wielded, trained skills and stats, two pets (a bonded hound and a pack horse carrying cargo), a cottage with a locked
   down good and a secure container with goods inside, a hired vendor with two goods on sale, one bought by another player.
2. `backup` runs while the server is up; `restore` puts it into an empty database.
3. Every character (stats, skills, pets), every item (container, slot, quantity, properties), every house and its storage, the
   `vendors`, `ground` and `contracts` rows and the economy audit (sources, sinks, supply, gold that exists) are read back from
   the restored database and must be identical, field for field. A difference names the row that moved.
4. A fresh server boots on the restored database. The owner and the buyer sign in again: every item and both pets are back
   (the pets stand in the world), the house stands with its 3 stored things, the vendor with its good and its 40 gold. A sale
   on the restored vendor moves 75 gold once, and the supply audit still balances to the coin.
5. A tamper check proves the comparison is not blind: one coin in a bank, one pet's loyalty, one stored good or one coin of
   vendor takings changed after a restore each fail the comparison by name.

Set `PROPERTY_DRILL_REPORT=/path/report.json` to write the timings. Sizes for planning, measured in the cloud sandbox (4 cores,
PostgreSQL 16 on the same machine, 2026-12-16; a hosted restore adds the download and the network to the database):

| Data | Dump | Backup | Restore + compare | Server boot on it |
| --- | --- | --- | --- | --- |
| The drill realm: 3 characters, 30 items, a house, a vendor | 131 KB | 0.19 s | 0.21 s | 0.31 s |
| 5,000 characters, 200,000 items (pets, skills, bank and pack rows), 68 MB database | 9.6 MB | 2.2 s | 3.1 s | not measured |

What this means for recovery, from these numbers: restoring the data itself takes seconds at launch sizes, so the recovery
time is set by the people and steps around it (noticing, fetching and decrypting the copy, pointing the server at the restored
database: RUNBOOKS.md). The data that can be lost is everything since the last good copy: up to 24 hours with the daily backup
alone, less when a pre-deploy copy is newer. Shorter loss windows need Supabase point-in-time recovery, which is a paid add-on
and the owner's decision. The hosted drill (`.github/workflows/backup.yml`, monthly) measures the real numbers once backups are
switched on.

## Drill log

A hosted realm's drill without the off-site copy: Actions → **Ops probe and restore drill** → target, job `drill` (the
production environment asks the owner to approve the run). It reads the realm's database only.

| Date | Where | Data | Backup | Restore + compare | Result |
| --- | --- | --- | --- | --- | --- |
| 2026-12-11 | cloud sandbox, PostgreSQL 16, empty realm | 11 tables, 13 rows | 215 ms, 35 KB | 175 ms | identical |
| 2026-12-12 | cloud sandbox, `server/deploy/backup-offsite.sh` round trip (verify-full TLS, age, stand-in bucket) | 14 tables | 240 ms, 60 KB (72 KB encrypted) | 202 ms | identical |
| 2026-12-16 | **hosted:** staging realm (Supabase test project, session pooler, `no-verify` TLS) → empty PostgreSQL 17 on a GitHub runner, `.github/workflows/ops-probe.yml` run 49925560784 | 14 tables, 254 rows, 0 characters (empty realm, living world and journal only) | 15.8 s, 141.6 KB | 93 ms | identical |
| 2026-12-11 | `tests/server/backup.test.ts` (runs in CI with every server change) | a live server, one character, the ground, a writer committing during the dump | about 0.3 s | about 0.3 s | identical; server boots on it, audit balances |
| 2026-12-16 | `tests/server/property-restore.test.ts` (CI, every server change) | 3 characters with banks, gear, skills, pets, a house with storage, a vendor with goods | 0.19 s, 131 KB | 0.21 s | identical property field for field; server boots on it, sale works, audit balances |
| 2026-12-16 | cloud sandbox, PostgreSQL 16, bulk realm | 5,000 characters, 200,000 items | 2.2 s, 9.6 MB | 3.1 s | identical |
