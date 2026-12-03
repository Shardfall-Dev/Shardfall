# GM equipment programme, Stage 6b: gear graphics beyond idle (Batch 03 Stage 6, main v0.131, 2026-12-03)

Extends `docs/qa/GM_EQUIPMENT_STAGE6_2026-12-03.md` (idle only) to every animation clip. Ran in Chrome (Playwright) on `Shardfall_v0.131.html` over HTTP. The test drives the game's own renderer (`drawPlayer3D`) frame by frame through a new `e.clipAt = [clip, frame]` override (no effect on play) and measures the pixels. Screenshots (contact sheets): project files `gear-regression/stage6b/`.

## What ran (`tests/gm-smoke/clips.py`, about 5 minutes, not wired into CI)

| Area | Coverage that ran |
|---|---|
| Sheet data | 2,732 sheets (both bodies, every job and clip): load, are 8 rows of whole frames at the clip's frame count; no blank outfit cell. |
| Weapon attacks | All 49 weapon ids x male and female x 8 directions x every frame of their family clip (Slash1h, Thrust1h, Bash1h, Polearm, Bow, Crossbow): 6,272 frames. Weapon drawn? attached to the hand? |
| Weapon, other clips | The same 49 weapons in Idle, WarIdle, Walk, Run, WarWalk, WarRun (frames 0 and middle, 8 directions, both bodies): 9,408 frames. |
| Cast, hit, death | The 49 weapons in Cast1h, Hit and Death (first, middle, last frame, 4 directions, both bodies). |
| Armour layers | Full sets leather, chain, plate, bone, dragon (chest, arms, legs, gloves, boots, helm), plus robe, cloak, tabard and common clothes: all 15 clips x 8 directions x 3 frames x both bodies (720 frames per set): every piece sheet present, nothing empty, inside the 128 px cell, feet on the anchor in locomotion. Plate set with sword plus wooden or heater shield in attack, cast, hit, death and war idle. |
| Not covered | Real in-game triggering of each clip through combat (the renderer is driven directly); NPC and creature sheets; weapon procs and spell effects art; phone viewport (the canvas draw does not depend on it). |

## Findings

| ID | Sev | Finding | Side | Action |
|---|---|---|---|---|
| S6B-1 | P2 | **The held weapon disappears while casting, when hit, and on death.** The 49 weapon sheets carry only Idle, WarIdle, Walk, Run, WarWalk, WarRun and their own attack clip; none has Cast1h, Hit or Death (147 of 147 weapon x clip pairs). The shield and armour stay, so a flinching knight loses the sword for 0.3 s every hit and dies empty-handed (`gear-regression/stage6b/clips_plate_sword_shield_male.png`, rows 4 to 6). | art: render | Needs weapon sheets for Cast1h, Hit, Death (49 weapons x 2 bodies, about 15,700 frames, same pipeline `tools/art-pipeline/build_hero3d.py`). Not done here: renders run on the owner's PC. A code fallback (drawing the idle weapon frame) would misplace the weapon, so none was added. |
| S6B-2 | P3 | **Death and Hit frames are cut by the 128 px cell.** Bare body: Death clips 21 of 64 (male) and 18 of 64 (female) cells touch the cell edge, up to 75 px; Hit 10 of 32 and 9 of 32. A fallen body lies wider than the cell, so the sprite shows a straight cut on the left or right (`clips_plate_sword_shield_*.png`, bottom row). Same for every outfit. | art: render | Wider cell for Death (and Hit) at the next render pass. |
| S6B-3 | P3 | Thrust1h (3 male, 7 female cells) and Polearm (2 male, 16 female cells) hands and weapons touch the cell edge for every outfit. Extends the accepted long-weapon clipping to the bodies and armour themselves. | art: render | Accepted-class; same fix as S6B-2. |
| S6B-4 | P3 | Parts of the weapon float clear of the figure by a few pixels in some frames: 132 attack frames (scythe frame 3 facing S: the blade separates from the pole; crescent blade, executioner's axe, two-handed axe) and 458 walk, run and stance frames (broadsword, northern sword, katana walking SW or SE: the grip is hidden behind the body, the blade shows beside it with a small gap, `p_broadsword_Walk_1.png`). | art: weapon model or holdout | Review at the next render pass; heuristic counts, not all are visible at 1x. |
| S6B-5 | info | 73 attack frames and 79 locomotion frames draw no weapon pixel at all: the weapon is entirely behind the body (holdout) in that direction. Expected for the holdout method. | | Not a defect. |

No code-side defect was found: every piece sheet exists for every clip, no frame is empty, feet stay on the anchor in all locomotion clips (0 off-anchor frames in 9 sets x 2 bodies), male and female agree.

## Regression test

`python3 tests/gm-smoke/clips.py Shardfall_vX.html [chrome] [--shots DIR] [--report FILE.json]`. Sheet-data and "does not draw" checks fail hard. The art gaps above are counted and graded against `tests/gm-smoke/clips_baseline.json`: the run fails if a count grows (a new regression), and tells you to lower the baseline when a re-render shrinks one (`--update-baseline`). The failing state is what the counts above show against a zero baseline; the passing state is the recorded baseline.
