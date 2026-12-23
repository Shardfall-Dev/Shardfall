#!/bin/sh
# renders the three old PC rooms one after another; safe to stop and start again (finished frames are kept)
cd "$(dirname "$0")/scripts"; R=$(cd ../.. && pwd -W 2>/dev/null || pwd)
BARGS="--corners $R/reels-blender/g_corners.json" sh render_full.sh shot_g_phone.py g g_phone.mp4 160
BARGS="--corners $R/reels-blender/h_corners.json" sh render_full.sh shot_h_name.py h h_name.mp4 160
BARGS="--corners $R/reels-blender/j_corners.json" sh render_full.sh shot_j_disc.py j j_disc.mp4 160
BARGS="--corners $R/reels-blender/i_corners.json" sh render_full.sh shot_i_door.py i i_door.mp4 160
