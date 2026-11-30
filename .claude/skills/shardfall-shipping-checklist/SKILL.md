---
name: shardfall-shipping-checklist
description: Use when shipping a new Shardfall build — versioning, building, running checks, updating docs, opening the PR and confirming the GitHub Pages link.
---

# Shardfall shipping checklist

The source of truth is `Shardfall-Dev/Shardfall`. Work on a feature branch, open a PR, and let the owner merge. Several sessions may be working on the repo at once, so treat `main` and the open PRs as moving targets.

Work through these steps in order. If you skip a step, say so in the final report.

## 1. Sync and scope
- Fetch `main` and read `README.md`, `AGENTS.md` and `CLAUDE.md`, plus the STATUS or design docs for the area you're touching.
- List the open PRs (`gh pr list`, or `gh api repos/Shardfall-Dev/Shardfall/pulls` where GraphQL isn't available). Check that none of them already builds the same thing or has claimed the version number you plan to use. If one overlaps, tell the owner before building on top of it.
- Create a named feature branch, for example `feature/<topic>` or `fix/<topic>-v0.43.1`. Never commit to `main`.
- Check for constraints the owner set for this release. For example, a stabilization release means no new mechanics, no balance, art, world or item-ID changes, and old saves must keep working.

## 2. Version number
- **Automerge flow (2026-11-29, `docs/AUTOMERGE.md`):** the merge queue chooses the version when it merges, so a builder PR keeps the current number: rebuild with `./build.sh <current version on main>` and head the README section `## vNEXT — <title>`. The rest of this step is for shipping by hand.
- Find the newest build: `ls Shardfall_v*.html | grep -v _offline | sort -V | tail -1`.
- Open PRs reserve their version numbers, including stacked PRs that run ahead of `main`. List the `Shardfall_v*.html` files each open PR adds: `for n in $(gh api repos/Shardfall-Dev/Shardfall/pulls --jq '.[].number'); do gh api repos/Shardfall-Dev/Shardfall/pulls/$n/files --jq ".[].filename | select(startswith(\"Shardfall_v\"))"; done`
- If another PR merges first with the same or a higher number, renumber this one: rebase onto `main`, move to the next free number, rebuild, and update the README section, file names and PR title. If it had a lower number, rebase and rebuild but keep this number.
- Pick the next free version: a patch (`0.43.1`) for fixes, a minor (`0.47`) for features. Every build gets a version number, and that number goes in every delivered file name (`Shardfall_v0.47.html`).
- `git rm` the old `Shardfall_v<old>.html`. The repo keeps only the current build.
- Change every `<old>` reference in `README.md` to the new version: the Play section, the `build.sh` examples and every test command.

## 3. Generated files (only when their inputs changed)
- Sounds: `tools/encode_web_audio.sh` (needs ffmpeg)
- Bestiary: `python3 tools/embed_bestiary.py`
- Backpack icons: `python3 tools/embed_backpack_icons.py`
- Equipment art: `python3 tools/embed_equipment_art.py > src/equipment-art.js`
- Painted candidates: `python3 tools/painted_candidates.py --embed`, then `--check`
- If you added a new `src/` file, add it to `build.sh` in the documented order.

## 4. Build
- `./build.sh <ver>` produces `Shardfall_v<ver>.html`. This web build gets committed.
- Never commit the `--offline` build. It's in `.gitignore`.

## 5. Checks (the same ones CI runs, see `.github/workflows/ci.yml`)
- `python3 tests/check-build.py Shardfall_v<ver>.html`
- Rules suites. Every one must pass. Keep this list in step with `ci.yml`:
  `for t in rules skills stats creation magery equipment combat procs world persist adventurers npcdeath ambush patrols phase7c inventory gear painted wardrobe bestiary2; do node tests/$t.test.js Shardfall_v<ver>.html || break; done`
- Server changes: `npm run typecheck` and `npm run test:unit`. Run `npm run test:server` too if the docker compose stack in `server/dev/` is available.
- Browser smoke suites (Playwright + Chrome), if the environment can run them. Always run `tests/stability-smoke/run.py` and `durability.py`, plus the suites for the areas you touched. If Chrome or Playwright isn't available, say which suites didn't run. CI runs all of them on the PR.
- For big world or simulation changes, also run `python3 tests/soak/run.py Shardfall_v<ver>.html`.
- Add new tests for new behaviour to `ci.yml` and to the README test list.

## 6. Save compatibility
- Old saves have to load. If the save format changes, bump the save version, write the migration, keep a backup copy (the `.prevN` pattern) and add a migration test.
- Never overwrite a save silently. The recovery screen (restore, export, delete) has to keep working.
- Offline saves are never authoritative online.

## 7. Docs
- Add a `## v<ver> — <title>` section to `README.md`, above the previous version. Write it in plain words: what changed, what didn't, what was left out and why.
- Update the Layout and test lists for any new files.
- Update the matching status docs: `docs/*/STATUS.md`, `docs/WORLD_SIMULATION_PROGRESS.md`, and the art gap lists if art is still missing.

## 8. Commit and open the PR
- Write a clear commit message that includes the version.
- Push the branch and open the PR against `main` (or against the PR it's stacked on, and say so in the title). The PR body includes:
  - the version and a summary
  - the branch, commit SHA and the main paths changed
  - test results: which suites passed and which didn't run
  - save compatibility notes
  - anything that overlaps or conflicts with other open PRs
- If you can't push, say so plainly and give the branch and commit details. Don't claim the build shipped.
- The automerge queue merges green `claude/*` PRs (docs/AUTOMERGE.md); otherwise the owner merges. Don't merge it yourself unless asked. Stop once the PR is open and CI is green.

## 9. After the merge: publishing
- A merge to `main` runs `ci.yml` and then `pages.yml`, which deploys the newest build to **https://shardfall-dev.github.io/Shardfall/**. A failed check blocks the deploy.
- If you can, confirm the Actions run went green and the live page shows the new version. The owner's son playtests on a Mac from this link, so it has to work.
- Publishing is automatic. Don't ask the owner to set up hosting.

## 10. Report to the owner
Keep it short:
- the version and the PR link (plus the live link once it's deployed)
- what changed, in 2–4 bullets
- which tests passed and which didn't run
- anything the owner needs to decide or test by hand
