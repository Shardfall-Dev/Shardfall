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

## Follow-up: the garden walk and the scored acceptance pass

### The Lyre Garden to Gazebo Garden gap, fixed

Cause: not a missing bridge. The Lyre Garden (x 386-410) and the Gazebo Garden (x 556-602) both sit north of the river; the only dry way between them runs south over the Exchange Bridge (y about 1054) and back north. `navRequest` boxes every search to the two points plus 40 tiles, so a walk along y 925 to y 930 could never see y 1054 and answered "unreachable". Walks from either garden to the square and from the square to the other garden were found, which is why only this pair failed. Fix: `lifeGo` gives Abeerdoom walkers `pad: 130`, and `navRequest` reads `o.pad` (default 40, so every other caller is unchanged). Stage 5's workaround that kept citizens off that pair is removed. Checked in the real game: both directions are found (7 to 8 waypoints); new smoke check in `tests/abeerdoom-smoke/run.py`.

### Scored acceptance pass

Evidence: `/mnt/project-files/abeerdoom/acceptance/`, 24 viewpoints, each at desktop 1280x720 and phone 844x390, by day (12:00) and night (23:30): 96 JPEGs named `<view>_<device>_<day|night>.jpg`, plus `_actors.json` (NPCs within 14 tiles of each view). Same camera spot per view for day and night, so they compare one to one. Scores are one reviewer's reading of those screenshots against the masterplan (sections 3 to 9), 1 (broken) to 5 (finished): **R** routes and door approaches clear, **C** composition (one focal feature, edges planted, no mixed styles), **L** life (people in view against the section 7 headcounts), **N** night (lamps, doors lit, nothing lost in the dark).

| District (views) | R | C | L | N | Notes |
|---|---|---|---|---|---|
| Exchange Square (bank approach, fountain, herald row) | 5 | 4 | 5 | 4 | Fountain view shows 11 people at noon (goal 8-14). Paving is wide and plain by design. |
| Guild Street / Crown Road | 5 | 4 | 3 | 4 | Racks and yards read as trades. 3 people at noon on the street, 0 on Crown Road (goal 4-8 for trades). |
| Royal Castle: Crown Green, court, avenue | 5 | 5 | 2 | 4 | Banners, lions, planters and lamps in pairs; the approach is clear. 0 to 3 people (goal 3-6): the court is quiet apart from the guards. |
| Greymantle Hold yard | 5 | 3 | 1 | 3 | Plain yard with hay and barrels; no one in view. The plan keeps it to its existing inhabitants. |
| Lute Quarter / Lyre Garden | 5 | 5 | 2 | 5 | Best-looking garden at night. 0 to 1 people in view by day; the bandstand crowd gathers in the evening. |
| East residential, Gazebo Garden, temple approach | 5 | 4 | 2 | 4 | Quiet seating loop works; 0 to 1 people (goal 2-5 for residential). |
| East Bank and East Market | 5 | 5 | 2 | 4 | Stalls read as one family; 0 to 2 people at noon (goal 5-9). Weakest life number in the city. |
| Royal Docks (quay west, east, fish hall) | 5 | 4 | 3 | 4 | Cargo clusters sit by doors; 4 people at the west pier, 0 to 2 elsewhere (goal 4-8). |
| West Gate yard | 5 | 5 | 3 | 4 | Hitching rail, trough, hay and the groom read well. |
| East Gate | 5 | 4 | 3 | 4 | Signposts and a short rest bay; watch on duty. |
| King's Mine forge yard and mouth | 5 | 4 | 4 | 4 | Forge, racks, ore and haulers (4 in view); mine mouth is bare rock by design. |
| Cemetery gate | 5 | 4 | 1 | 4 | Quiet and unguarded as intended; a zombie in view. |

Findings, none fixed here (all would grow this diff or need art or design decisions):

1. **Life is the one criterion below target.** The East Market, residential streets, castle court and Crown Road show 0 to 2 people at noon against goals of 5 to 9, 2 to 5 and 3 to 6. The Stage 5 and 6 roster is 34 citizens across a 386 by 364 m city. More routine stops at the East Market and the castle court would be a data change in `ABL_ROSTER` and `LIFE_SCHED`, worth its own small PR.
2. On the phone the quest and message log under the status panel covers about a quarter of the left side of every view. It is HUD, not Abeerdoom, and was not touched.
3. Greymantle's yard is the plainest composition; it has no authored zone beyond Stage 2's.
4. No overlapping props, blocked door approaches, floating items or placement artefacts were seen in any of the 96 shots; no small visual fix was needed, so the city is unchanged apart from the walk.

### Life follow-up (finding 1)

Ten data rows in `ABL_ROSTER` and one schedule (`LIFE_SCHED.local`: stroll one quarter 07:30 to 13:00 and 14:00 to 19:00, lunch at an inn, supper at an inn). New places `court`, `crown`, `eastres`, `eastrow`; the East Market reuses `em`. Citizens 34 to 44. People within 14 tiles at 12:00, before and after: East Market 0-2 to 9, castle court 0 to 3, Crown Road 0 to 2, east homes 2 (unchanged, goal 2-5), temple approach 1 (unchanged). Crown Road still sits just under its 3-6 goal. The smoke test's frame-cost check passed (square 8.5 ms, castle 7.5 ms, docks 8.7 ms against Mynoc 9.7 ms), and the full game day finds nobody stuck. One local first placed on Lamplighter Street stood in a prop, so that row now strolls the east residential streets instead.
