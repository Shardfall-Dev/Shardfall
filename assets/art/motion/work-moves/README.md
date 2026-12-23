# Work moves: mining, chopping, fishing

`male.json` and `female.json` are bone rotations on the hero armature, 8 frames a move. They are what
`tools/art-pipeline/build_work_moves.py` renders from, so a render needs nothing but these files and the layer `.blend`s.
They were baked with `tools/art-pipeline/blender/bake_work_moves.py` from:

| Clip | Source | Licence |
| --- | --- | --- |
| Mine | Kimodo take `takes/mine` (text to motion, prompt in `prompt.txt`), generated on the owner's PC with kimodo.cpp, SOMA checkpoint | code Apache-2.0; checkpoint NVIDIA Open Model License, which allows commercial use of the output |
| Fish | Kimodo take `takes/fish`, same tool | same |
| Chop | `TreeChopping_Loop` from Quaternius, Universal Animation Library 2 (Standard), not committed here | CC0 1.0 |

At the anvil the player uses the hammer swing the sheets already have (`Bash1h`), so it adds no art.
The fishing rod is modelled in `tools/art-pipeline/blender/work_actions.py`.
