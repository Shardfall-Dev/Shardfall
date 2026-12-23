# Reel openings rendered in Blender

Three 4-second vertical shots (1080x1920, 30 fps, H.264 crf 14, no audio), built from scripts in Blender 5.3 (Cycles). No Ludo, no paid service.

| Shot | File | Notes |
|---|---|---|
| B, "The smith" | `shot_b_smith.mp4` | hammer contacts on frames 6, 40 and 75 |
| C, "The old monitor" | `shot_c_monitor.mp4` | `shot_c_corners.json`: the four screen corners per frame, for placing gameplay on the screen |
| A, "Still standing there" | `shot_a_forest.mp4` | uses our own hero models |

These are staged cinematic scenes, not gameplay footage. If used in public posts, label them so (see `marketing/FEATURE_TRUTH.md`).

Rebuild, from `scripts/`: `sh render_test.sh shot_b_smith.py name 1,60,120` for stills, `sh render_full.sh shot_b_smith.py name out.mp4 48` for the sequence.
`common.py` holds the shared scene helpers, `post.py` the paint and grade pass, `encode.py` the encode. Shot A needs `BARGS="--heroes DIR"`, the folder of built hero blends.
