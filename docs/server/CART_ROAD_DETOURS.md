# Cart road side routes

This follows the direct-road measurement in #800. It surveys two optional side routes on the exported Mynoc–Vespar cart road. The survey reads terrain, cart waypoints and the housing exclusion mask. It makes no world-state or item changes.

## Results on build 0.328

| Detour | Entry → pickup candidate → rejoin | Distance off the road | Walking route vs. direct | Extra walk estimate |
| --- | --- | ---: | ---: | ---: |
| Western approach | (1555.5, 517.5) → (1575.5, 619.5) → (1677.5, 639.5) | 58 m | 247 m vs. 173 m | 18 s |
| Eastern approach | (1677.5, 639.5) → (1746.5, 659.5) → (1806.5, 743.5) | 28 m | 193 m vs. 166 m | 7 s |

Both routes start and rejoin at different waypoints and pass a clear 3-by-3 tile footprint at the proposed site. Each footprint checks standability, stairs and the static housing exclusion reasons. The route stays away from the cart road except near its endpoints and approaches and leaves the site without retracing the same tiles outside its immediate vicinity. The unit test walks the result with shared collision and doors closed. The estimates use the unencumbered walking speed. They omit combat, route finding by players, and search time.

Both detours add only about 25 seconds to the direct crossing. Treat them as candidates for location and legibility testing. They cannot turn the trip into a 45–60 minute session by distance alone. A first playtest can put the existing Fruit Basket at one candidate, leave the other empty, and ask players to find evidence without telling them which one is active. Swap the sites between runs. Check that the ordinary sightline and approach are readable before adding Tracking clues.

These coordinates remain proposals. Before any authorized pilot, validate live houses, actors, protected and claimed land, sightlines, and the ability to turn back. The static screen sees the exported map only. Keep the first payout to existing ordinary materials or a cosmetic pickup and preserve player-made gear progression. Measure search time and the cost of empty detours over a real outing before choosing live rates.

## Reproduce

Run `node --import tsx tools/qa/cart_road_detours.ts` for JSON waypoints and timing estimates. Run `node --import tsx tests/server/unit/cart-road-detours.test.ts` for the path and footprint checks.
