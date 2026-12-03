# Stage 3b weapon render handoff (PC)

Branch `claude/project-thread-txpqxx`. Both bodies, 8 directions, GPU Eevee. Do not change `src/` or configs; the game is rebuilt after the sheets land.

1. `git fetch origin; git checkout claude/project-thread-txpqxx; git pull`. Blender 4.2 or newer.
2. Smoke test (one job, preview):
   `python tools/art-pipeline/build_hero3d.py --blender "<blender.exe>" --work work/hero3d --weapons katana --steps master,weapons,render,pack --preview`
3. Real run in batches. Steps exactly `master,weapons,render,pack` (not `embed`, not `fit`), `--outfits none --helmets none --shields none`, `--jobs 2`, never `--force`. A rerun resumes.
   - A swords: `broadsword,northern_sword,katana,scimitar,cutlass,bone_harvester,cleaver,butcher_knife,sai`
   - B axes and polearms: `axe,double_axe,executioner_axe,large_battle_axe,two_handed_axe,bardiche,scythe,crescent_blade,war_fork,short_spear,pike,lance,double_staff`
   - C blunt, staves, ranged: `club,mace,maul,hammer_pick,scepter,tetsubo,black_staff,gnarled_staff,quarterstaff,crook,composite_bow,repeating_crossbow`
   Skip pitchfork, wand, smith_hammer (not game items) and the 15 weapons already rendered.
4. After each batch: `git add assets/art/blender/hero3d/v1.0.0`, commit "Stage 3b weapon sheets: batch X (both bodies)", `git push origin claude/project-thread-txpqxx` (if rejected, `git pull --no-rebase`, never force). Report batch, sheet count, seconds per frame, failures.
5. Before pushing check 2 or 3 sheets per batch (one-handed, two-handed or polearm, ranged): weapon in hand in all 8 rows, nothing floating, transparent background. A wrong grip is fixed in `armor_sets_v1.json` (`grip_y`, `tilt_deg`), then rerun only that weapon with `--force --weapons <key>`.
