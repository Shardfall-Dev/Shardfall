# Creation paperdoll v1

Ludo outputs for the character-creation paperdoll (URLs expire after 7 days, so the picks are kept here as WebP).
Owner approval: up to 60 credits (thread decision, 2026-11-29). Spent about 19.

| Step | Tool | Credits | Notes |
|---|---|---|---|
| Bodies | `createImage` Hand-Painted 3:4, n=4 each (male, female) | 4 | picks `m-base`, `f-base`: jobs 248a2e52-a9f1-4940-b63f-e42c15cb574f, b8a7d3fe-7cbd-44b1-86a6-85e55f304503 |
| Hair and beards | `editImage` of the base, one job each: 6 male styles, 5 beards, 6 female styles (platinum-grey hair, nothing else changed) | 8.5 | files `<m|f>-<style>.webp` |
| Cut-outs | `removeBackground` (creative_edit false) | 1 | `m-cut`, `f-cut` |

`source/` holds the picks at full size (864x1152). Rebuild the game pack: `python3 tools/art-pipeline/build_creation_paperdoll.py --embed` (writes `pack/` and `src/creation-art.js`). The receding style came back close to the short one; it is kept as painted.
