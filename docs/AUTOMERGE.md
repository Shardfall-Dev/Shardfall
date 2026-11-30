# Automerge queue

Started 2026-11-29 (owner: Asmax) to save Claude usage: no session has to watch CI, rebase or choose a version number.

## How a pull request flows

1. A builder opens a PR from a `claude/*` branch in this repository, with CI green, and stops. The builder rebuilds under the number `main` has now (`./build.sh <current>`) and heads the README section `## vNEXT — title`. No version choice.
2. `.github/workflows/automerge.yml` runs when Checks or Server finish, every 20 minutes, and by hand. One run at a time (concurrency group `automerge`). Each run:
   - **pick** (`.github/scripts/automerge-pick.sh`): the oldest eligible PR whose check runs are all green.
   - **build** (`.github/scripts/automerge-build.sh`, no token in its environment): merge `main` and the PR in a scratch branch; auto-resolve conflicts only in the generated build and `server/data`; choose the version; rename the build, set `src/head.html`, rewrite README and test references; rebuild; run `tests/check-build.py`, the wiki build, every rules suite, the bestiary catalogue check, `tools/export-world.py --check` (regenerating `server/data` if the merge changed the world) and, for server changes, typecheck and unit tests.
   - **push**: one commit `v<new>: <title> (#N)` to `main` (GitHub marks the PR merged), a comment on the PR, then `pages.yml` is started (a push made with the workflow token starts no workflow on its own). Pages runs every check again, browser suites and soak included, before it deploys.
   - If more PRs are ready, it starts the next run.
3. If a PR cannot be merged (conflict in real source, a fast check fails) the queue comments the log on the PR with `<!-- automerge-failed:<sha> -->` and leaves it. A new commit on the branch makes it eligible again.

## Who is eligible

All of: targets `main`; not a draft; the branch lives in this repository (**fork PRs are never merged**); the author is the owner or a collaborator; no `hold` label; branch starts with `claude/` or the PR has the `automerge` label; nothing under `.github/` changed (the workflow token cannot publish workflow changes: the owner or the Haiku merge-queue session merges those); every check run on the head commit is green or skipped and `build` and `server` exist; no failure comment for this exact commit.

## Version rules

- Next number = the newest build on `main` plus one minor step (`0.92` → `0.93`, and `0.99` → `0.100`: v1.0 is saved for launch, owner decision 2026-11-30) when the PR changes `src/`, `shared/`, `assets/`, `server/` or `build.sh`, or carries its own different build number. No bump otherwise.
- Labels: `no-bump` forces none, `bump` forces one, `patch` makes it a third-number step (`0.92` → `0.92.1`).
- A PR that already carries its own number (older PRs) is renumbered: README section heading, file name, title in `src/head.html`, README and test references.
- The old-number rules (PRs reserve numbers, renumber after another merges) apply only to merging by hand.

## Docs-only pull requests

`.github/scripts/changed-code.sh` marks a PR docs-only when every changed file is Markdown (anywhere), an image or text file under `docs/`, a Claude skill or agent file or `LICENSE`. Then `build`, `smoke`, `world`, `soak` and `server` are skipped and report as skipped, which satisfies any required check. JSON or TSV under `docs/` counts as code because tests read it. Pushes to `main` and the Pages deploy always run everything, except that `pages.yml` does not start for a push that only changes the files above.

## Safety

Fork PRs never run through the queue. The queue runs PR code only in the build step, which has no token (the checkout keeps no credentials); the token is used by the pick and push steps alone. Branch protection is not enabled on `main`; if it is turned on, allow `github-actions[bot]` to push or the queue will stop. Stop the queue by disabling the workflow in the Actions tab or by labelling PRs `hold`.
