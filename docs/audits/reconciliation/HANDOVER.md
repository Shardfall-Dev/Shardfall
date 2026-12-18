# Full merge reconciliation audit: handover

Owner brief: Asmax, 2026-12-18 08:24 UTC ("ANNIABREEN ONLINE — FULL PROJECT MERGE, INTEGRATION & REGRESSION AUDIT").
Branch: `claude/project-thread-42g1zo`. Report: `docs/audits/FULL_MERGE_RECONCILIATION.md`.
This file says what is done, what is next, and how to re-run every step, so a new session can pick the audit up.

## Stages

| Stage | What | State |
|---|---|---|
| 0 | Fetch every ref: 682 branches, 708 PR heads (`refs/pr/*`), full history (the cloud clone was shallow: 51 commits) | done 12-18 |
| 1 | Branch and PR reconciliation: code survival of every PR, branches without PRs | done 12-18 |
| 2 | Feature inventory from trackers, plans, FEATURE_TRUTH, QA registers | in progress |
| 3 | Silent regression hunt: removed tests, unrun suites, train overwrites | in progress |
| 4 | Production deployment comparison | done (first pass) 12-18 |
| 5 | Gameplay verification (browser suites, unit suites, live builds) | in progress |
| 6 | Report, recovery plan, GitHub issues | in progress |
| 7 | Permanent release verification process | in progress |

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
