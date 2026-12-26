# Go / no-go

Filled in for each checkpoint. Launch never proceeds automatically: every row needs evidence, and the last row is the owner's.

## Checkpoint: closed founders' beta

| Gate | Result | Evidence | Checked by, date |
| --- | --- | --- | --- |
| G1 Infrastructure | — | | |
| G2 Authentication | — | | |
| G3 Backups | — | | |
| G4 Security | — | | |
| G5 Persistence | — | | |
| G6 Capacity (beta size) | — | | |
| G8 Gameplay | — | | |
| G9 Cross-platform (minimum) | — | | |
| G10 Moderation | — | | |
| G11 Community | — | | |
| Wipe policy for beta progress | wiped before launch; names, beta cape and title kept (owner, 2026-12-25) | `docs/server/BETA_KEEPSAKE.md` | Asmax |
| Beta list brought over to the launch realm **before its doors open** (`npm run beta:list -- status` shows it) | — | | |
| **Owner decision** | GO / NO-GO | | Asmax, date |

## Checkpoint: public stress weekend

Same rows plus: closed-beta findings triaged, admission limit set from G6, schedule and persistence policy published.

## Checkpoint: permanent realm (public launch)

All gates G1–G14 passed, release candidate commit and build named here, rollback rehearsed on that candidate, backups green for
7 days in a row, freeze in force.

| Release candidate | Commit | Build | Rollback tested | Owner decision |
| --- | --- | --- | --- | --- |
| — | — | — | — | — |

## Current recommendation (2026-12-16)

**NO-GO for any public access.** Staging is healthy, but realm domains, origin lock, off-site backups, hosted capacity, durable
bans and the security audit are not done. See the tracker for the shortest path.
