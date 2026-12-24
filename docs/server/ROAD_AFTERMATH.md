# What a robbery leaves on the cart road

On by default (Asmax, 2026-12-23); `ROAD_AFTERMATH=off` turns it off. Server `server/src/world/aftermath.ts`, client `src/roadscene.js`. It is the first
slice of the Living Wilderness plan's broken wagon (W53), with the robbers' way out of W25.

## What players meet

| | |
| --- | --- |
| When | Tobin abandons his cart to raiders, or is killed while travelling (by anyone). Not at his market and not on guarded ground. |
| What lies there | The wrecked cart, lying along the road, a wheel off it, a broken crate, torn packing, and the cart's ruts on the side it came from. Pictures only: nothing to pick up, nothing in the way. |
| Boot prints | Only if raiders took something. They follow the raiders' own way back and end where the first of them has got to. If all are killed, they end there; if the server restarts, the trail stops where it was. Water keeps no prints. |
| Everyone | Sees the wreck and the first 10 m of prints. The log points it out once within 9 m. E beside it, or a tap, says what can be seen: how long ago, whether someone fell, which way the prints go. |
| Tracking | "People", within 8 m of the prints: reads them 10 m further plus half a metre for each point of skill, half of that once they are old. Another look further on carries on from there. Only the tracker sees it. |
| Time | Fresh for 10 minutes, weathered until 30, then gone. The time a server is down counts. |

At most three scenes a realm; losing the cart and then his life within 5 minutes and 60 m is one scene.

## Rules it keeps

- Evidence only: no item, no gold, no reward, no names. The real cargo is still the raid's own pile or body (`docs/server/MERCHANT.md`).
- It rolls no dice, so with the switch on the raids, the loot and every other system come out the same (tested).
- The words, the prints and how much a character can read of them are the server's; the page only draws them.

## Data

Saved as `road_scenes` in `game.world_state` (only while on), in wall-clock time. Told as combat `{ k: 'road' }` (shared/protocol.js) to
those within 46 m, once and again when it changes. Numbers: `ROAD` in `aftermath.ts`.

## Art

`cr_cart_wreck_x/_y`, `cr_wheel_flat`, `cr_ruts_x` and `cr_bootprints_x` of the camp kit (`tools/envkit/camp_kit.py`). A build without them
shows older pieces and draws the ruts and prints in code. The two ground pictures are turned to the real heading, so any bend of a trail
uses the same paint.

## Tests

`tests/server/unit/aftermath.test.ts` (rules, save, a simulated raid with the switch on and off) and `tests/e2e/road_flow.py` (two
browsers, one a phone, against the real server and database over two restarts). The browser flow is not in CI yet: a line in
`.github/workflows/server.yml` after `network_flow.py` adds it.

## Not built

A witness to ask; Forensic Evaluation at the wreck;
a cache the robbers carry the goods to.
