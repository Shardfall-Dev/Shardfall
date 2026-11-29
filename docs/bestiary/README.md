# Bestiary 2.0

The UO-referenced creature catalogue and its production plan. Brief: `docs/art/BESTIARY_V2_PRODUCTION_PLAN.md`.

- `catalogue.json` — 206 creature archetypes (generated, do not edit): UO reference name, rig family, era tag, Shardfall ids, status, and the reference values under `official` (uo.com) or `community` (ServUO), never mixed.
- `COVERAGE.md` — what the catalogue covers and what it does not: official creatures not yet catalogued, official vs community conflicts, gaps that block an "official" claim (generated).
- `BESTIARY_V2_AUDIT.md` — every creature in the game against its reference, findings, difficulty bands, batch 1 placement.
- `ART_MANIFEST.md` — the costed Ludo + Blender production plan, batch by batch.
- `sources/` — dated snapshots of the sources the catalogue is built from.

Rebuild the catalogue: `python3 tools/bestiary/build_catalogue.py` (CI runs it with `--check`). Edit `tools/bestiary/catalogue_seed.txt` to add or change an archetype; refresh community facts with `python3 -I tools/bestiary/fetch_servuo_refs.py --classes-file <file>`.

Rules: never call a value official unless it comes from an official page; unknown stays unknown; Shardfall balance lives in the game (`src/bestiary2.js` derives new creatures from their base by the reference ratios) and is labelled as Shardfall's.
