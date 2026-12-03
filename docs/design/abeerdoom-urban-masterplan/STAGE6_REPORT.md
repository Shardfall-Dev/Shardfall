# Stage 6: the West Gate, the King's Mine, and a watch that covers the city

Built 2026-12-03 on `main` v0.135 plus the Stage 5 branch (PR #234, merged into this branch because it was not yet on `main`). Read with [STAGE5_REPORT.md](STAGE5_REPORT.md).

## Measured first: the guards

- Abeerdoom's law was `NPC_JURISDICTION` (60 m) round the town's centre, Exchange Square. The city box is 386 by 364 m, so the West Gate yard, the King's Mine, the East Gate and the castle's far side were *wilds* to the law: a player killer there was never a target and no guard moved.
- The 17 named guards at fixed posts had no `life`, so they never fought (only `LIFE.npcs` guards do). In practice only the 8 Stage 5 shift guards (4 on duty at a time) defended a city that size.
- A cry for help reached guards within 30 m, two at most.

## What changed

| Change | Where |
|---|---|
| Jurisdiction is the walled city (the plan's box, a little past its gates). The cemetery stays unguarded; the Crownlands stay wild. | `ablJur` (`src/abeerdoom-life.js`), used by `npcInJurisdiction` and `lawRegion` |
| The 17 named posts hold their posts and fight; four wardens are new: two at the West Gate, two on Mine Road. | `ABL.fixed`, `ABL_WARDENS`, `ablGuardThink` |
| A cry for help in Abeerdoom reaches the whole city (120 m): up to three guards, only those with a clear dry walk to the caller. Elsewhere the old 30 m, two guards. | `npcCallGuards`, `ablClearLine` |
| UO-style "Guards!": saying it overhead brings the watch for a criminal or murderer you can see (18 m, in sight). One cry per 6 s; nothing happens with nobody in sight or outside a guarded place. | `lawCallOut` (`src/law.js`), hooked in `chatSay` |
| West Gate yard (27 slots) and King's Mine forge yard (22 slots) are authored zones; the mews props moved in from `TD_SETS`. | `TD_AUTHORED` `stage6` block |
| 6 more citizens: a groom and two travellers (camp south of the West Road), three haulers (ore stacks and carts in the forge yard). | `ABL_ROSTER`, places `wg`, `mineyard` |

No chat window was added (overhead speech only), no new rules beyond the existing law and guard code, no save-format change, no art.

## Limits, said plainly

- Client-side offline only. The server does not simulate Abeerdoom's guards, citizens or the law, so none of this exists online. No fake actors were added.
- Guards steer in a straight line (`allyStep`), so the wide call checks a clear line first; a guard across the river or behind a building does not answer. A guard walks, it does not run.
- The offline "player killers" are the grey or red NPC adventurers and outlaws; the player is a lawful target when grey or red.
- **Navigator gap not fixed:** the NPC navigator still finds no way from the Lyre Garden to the Gazebo Garden (Stage 5 keeps citizens off that pair).
- **The final scored acceptance pass (every district 1 to 5 on the masterplan section 8 criteria, same-viewpoint screenshots by day and night, desktop and phone) was not done in this PR.** It needs a visual review. Only the two new yards were checked, by the placement tests.

## Tests run

See the PR description for results. `tests/abeerdoom-smoke/run.py` gained: both zones (every slot placed, nothing automatic inside), 34 citizens with no first-name clashes, the law covering West Gate, mine, East Gate, castle and square and not the cemetery or Crownlands, the wardens, a crime in four places drawing guards, and an empty "Guards!" summoning nobody. The "citizens out of doors at 20:00" ceiling moved from 20 to 26 with the larger roster.
