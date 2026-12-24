# Completed-feature integration checklist

Owner rule (Asmax, 2026-12-18, full merge reconciliation audit): a task is not DONE because code was written. Copy this list into
the PR body of every feature or fix, and tick it as each step really happens. Until every box is ticked, say "in PR #n",
"merged, not deployed" or "deployed, not verified", never "done" or "fixed", in chat, in QA results files and in trackers.
A builder stops at "in PR #n" (CLAUDE.md, hard limits); the merge queue and whoever checks the deployed build tick the rest.

- [ ] **Implemented**: the whole feature, offline and online where both apply (say which half is left if one is).
- [ ] **Committed and pushed** on a `claude/*` branch, PR open with the attribution lines.
- [ ] **Merged**: the PR, or the train that carries it, is in `main` (`python3 tools/audit/pr_survival.py` shows it `IN_MAIN` or `LANDED_VIA_OTHER_PR`).
- [ ] **Integrated with current main**: no stacked base left open under it; built under main's current version.
- [ ] **Regression tests pass and CI runs them**: the new test is in `ci.yml`, a runner list or `npm run test:*` (`python3 tools/audit/release_check.py --offline` shows no `unrun` failure).
- [ ] **Assets present**: every sheet, icon, sound and model the code names is committed (`node tests/gear-assets.test.js`, icon checks).
- [ ] **Deployed**: the Pages deploy (site, `/play/`) or the server deploy ran from a commit at or after the merge (`release_check.py` `deploy` passes; `release_check.py` `realm` reads the commit the realm runs from its `/api/health`).
- [ ] **Verified through real functionality**: played in the deployed build, or a browser/two-client suite ran against it; say which.
- [ ] **Registry and docs updated**: a row in an inventory TSV, `python3 tools/audit/build_registry.py` rerun, trackers and FEATURE_TRUTH say the true state.
