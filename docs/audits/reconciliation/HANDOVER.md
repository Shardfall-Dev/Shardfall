# Full merge reconciliation audit: handover

Owner brief: Asmax, 2026-12-18 08:24 UTC ("ANNIABREEN ONLINE — FULL PROJECT MERGE, INTEGRATION & REGRESSION AUDIT").
Branch: `claude/project-thread-42g1zo`. Report: `docs/audits/FULL_MERGE_RECONCILIATION.md`.
This file says what is done, what is next, and how to re-run every step, so a new session can pick the audit up.

## Stages

| Stage | What | State |
|---|---|---|
| 0 | Fetch every ref: 682 branches, 708 PR heads (`refs/pr/*`), full history (the cloud clone was shallow: 51 commits) | done 12-18 |
| 1 | Branch and PR reconciliation: code survival of every PR, branches without PRs | done 12-18 |
| 2 | Feature inventory from trackers, plans, FEATURE_TRUTH, QA registers (462 rows, 3 TSVs) | done 12-18 |
| 3 | Silent regression hunt: removed tests, unrun suites, train overwrites | done 12-18 |
| 4 | Production deployment comparison | done (first pass) 12-18 |
| 5 | Gameplay verification: 23 browser suites + 2 unit suites on v0.321 offline (report section 7) | done 12-18; online two-client and real devices not run |
| 6 | Report, recovery plan, GitHub issues #719-#736 | done 12-18 |
| 7 | Release verification: registry, release_check.py, DONE checklist, CLAUDE.md rule | done 12-18; CI wiring is FMR-008/FMR-009 (hand merge) |

## How to re-run

```sh
git fetch --unshallow origin main               # the cloud clone is shallow; merge bases are wrong without this
git fetch origin '+refs/pull/*/head:refs/pr/*'  # every PR head, also of deleted branches
python3 tools/audit/pr_survival.py              # writes docs/audits/reconciliation/pr_survival.csv
python3 tools/audit/release_check.py            # main vs the deployed site and server, unrun suites, open-PR queue
```

## Data files

- `pr_survival.csv`: every PR with the share of its added code lines still in main, and a class.
- `branches_without_pr.md`: branches with commits that never had a PR, and whether their content is in main.
- `feature_inventory.tsv`: every promised or completed feature with its status and evidence (Stage 2).

## Next session

1. Work the recovery order in the report, section 9. One landing at a time; re-run `pr_survival.py` after each one.
2. Re-run the audit after the backlog lands:
   - `release_check.py` must show no `claims` FAIL and no `queue` WARN for PRs older than 3 days.
   - Then rebuild the registry: `build_registry.py` after updating the TSV rows.
3. Run the open verification items:
   - Two-client online journeys: `tests/server` online suites via docker compose. See the memory note px-audit for the local harness.
   - A real Steam Deck and a real phone, by the owner.
   - The PC repo state (FMR-019).
