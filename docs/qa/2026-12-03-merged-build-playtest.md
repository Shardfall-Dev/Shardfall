# Merged-build playtest, main v0.141 (2026-12-03)

Single-player, no GM tools, real browser (Playwright + Chromium, software rendering), `Shardfall_v0.141.html` from `main` at 9f61f31f. Scripts are in `docs/qa/playtest-2026-12-03/` (they drive the game through `__SF` / `__CC` hooks, plus real keys for Tab and Space). PRs #248 and #249 were still pending and are not covered.

## What was run

| Area | How | Result |
|---|---|---|
| Boot every archetype, desktop 1280x720 and phone-landscape 844x390 (portrait 390x844 shows the "Turn your phone sideways" overlay, as designed) | `__CC.quick` for 11 templates x 2 viewports, page errors captured | All 22 start in Abeerdoom, no page or console errors. Advanced template correctly stays in the creator until three skills are chosen. |
| Starter kits | Read pack and equipment | Swordsman sword, mace/fencer/archer/mage/etc. start with a weapon or none as designed; **bard and rogue carry a dagger, tamer a crook** (shoes, shirt, trousers worn). Tamer gets 20 bandages. OK. |
| Abeerdoom tutorial BW1 | Talk to Hale, accept, war mode with Tab, kill both yard rats with Space, claim | Accept, 2 rats spawn and count, claim pays 15 gold + 5 bandages. OK. Trainer panel shows per-lesson price and cap 33.0 on phone. |
| Death and resurrection | Die in town (protected), then in the wilds (unprotected) and resurrect | Town death keeps the pack; wilds death moves tradeables to a body, ghost resurrects at 18 HP. OK. |
| Guards vs criminal acts | Attack a citizen in war mode in the plaza | Became "criminal", 15 witnesses, 4 guard calls, a guard engaged and took the player from 72 to 19 HP. OK. |
| Moongates | Travel to all four gates and back | Lands on a standable tile each time. OK. |
| Trade | Open Abeerdoom smith, buy a dagger | Shop opens with stock, buy charged 30 gold. OK. (Selling and the gear premium were not exercised.) |
| Crafting | Iron dagger at the Abeerdoom anvil | Dagger made, 1 bar and 1 strap used, skill gain shown. OK. |
| UI | Bag open on phone landscape, press Tab | War mode toggles with the bag open. OK. |
| Doors | Toggle a house door | Toggles. Roof fade not visually checked. |

## Findings

- **QA-0312-01, P2, new characters start inside a crowd of 14 citizens who all stand in place.** At 09:00 every citizen with a home 100 m or more away is standing in a ring within 5 m of the start shrine, none at home, none moving (`life.prof==='citizen'`: total 14, near 14, atHome 0, moving 0). They only disperse once the game clock passes about 10:00 (all moving by 11:00). A first-time player at 1x speed sees a motionless crowd for roughly the first game hour. Suspect the Stage 5 life seeding (`src/abeerdoom-life.js`) places citizens at a fallback spot until their first schedule boundary. Not a small fix: seed them at home or on their first waypoint. Later task.
- **QA-0312-02, P3, the crowd all wears the same dark hooded cloak.** Residents' equipment is only shirt and trousers, yet every one, and "Watchman Perrin" in the same crowd, draws as the identical dark hooded figure (`start-crowd-desktop.jpg`). It may be headless sprite loading, so check on a real GPU browser before filing as a wardrobe bug.
- **QA-0312-03, P3, bag window covers the right-hand action buttons on phone landscape** (`bag-phone-landscape.jpg`). Controls still work and Tab works, but Interact/Bandage/Attack are partly hidden behind the bag while it is open.
- **QA-0312-04, P3 (observation), a blacksmith starts with fists** ("Attack: Fists · ready"). Intended by the template list (no weapon skill), noted in case players expect a hammer.

No regressions needing an immediate fix were found, so this PR changes docs only.

## Not covered (do next)

Cemetery Gate skeleton quest (CG1) and Tobias's dagger quest (ED1), mining at the King's Mine and First Iron, the West Gate yard, Mynoc, Vespar and Moonglen turned buildings, roof fade at back-side doors, selling and the gear buy-back premium, pet taming, Hollowdeep, the full playthrough bot outside the gates (it needs a long run), real touch input (these runs used the viewport size only, no touch events), Safari.
