# Mynoc–Vespar detour discovery baseline

This browser smoke follows the two candidate detours from [the route survey](https://github.com/Shardfall-Dev/Shardfall/pull/801). The [separate pickup trial](https://github.com/Shardfall-Dev/Shardfall/pull/802) covers multiplayer ownership and restart recovery.

## Observed client behaviour

Chrome ran the built v0.328 HTML at 1280 × 720 and at 844 × 390 with touch enabled. For each candidate, the script positioned the character at the nearest point on the surveyed road segment, checked an empty control, then staged one Fruit Basket. The script checked terrain line of sight and counted draws of the basket icon within the scene canvas. It repeated the check from a walkable position 1.65 m from the basket and invoked the existing client pickup handler.

| Candidate | Distance from tested road point | Line of sight from road | Basket drawn from road | Basket drawn and picked up nearby |
| --- | ---: | --- | --- | --- |
| Western turnout | 58.0 m | Blocked | No | Yes |
| Eastern turnout | 27.7 m | Clear | No | Yes |

All four layout and site combinations passed. Both empty controls showed zero basket draws in each layout. The road observations apply to the sampled camera and positions. The smoke uses the offline HTML client and programmatic positioning and pickup. Online rendering, click and tap controls, clue recognition, and unassisted discovery time still need playtesting.

## Reproduce

Run against the existing build with Python Playwright and a Chromium-compatible browser. The optional fourth command argument saves an approach screenshot for each case.

```sh
python3 tests/loot-smoke/detour_discovery.py Shardfall_v0.328.html /usr/bin/chromium /tmp/detour-evidence
```

## Human playtest

Start at the eastern turnout because it is closer to the road and had a clear terrain sightline at the sampled point. On a disposable online realm, alternate a single staged basket and an empty turnout. Give testers the ordinary road itinerary and let them decide where to look. Record whether they leave the road, what prompted the turn, time to discovery, any false leads at the empty turnout, and whether they can rejoin the road. Repeat in the west to see how the blocked sightline affects discovery. Use the results to decide whether either location needs a subtle environmental clue before considering live placement.
