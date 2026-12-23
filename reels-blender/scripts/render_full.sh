#!/bin/sh
# full sequence:  [SCALE=0.75] sh render_full.sh SHOT_SCRIPT NAME OUT.mp4 SAMPLES [post options]     finished frames are kept, so it can be stopped and restarted
cd "$(dirname "$0")"; R=$(cd ../.. && pwd -W 2>/dev/null || pwd); W=$R/work; mkdir -p $W; S=$1; N=$2; OUT=$3; SM=$4; shift 4
BL="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"; T0=$(date +%s)
"$BL" -b --factory-startup -P $S -- --out $W/${N}_f --frames 1-120 --samples $SM --scale ${SCALE:-1} --resume 1 $BARGS > ../../work/${N}_full.log 2>&1
echo "render $(( $(date +%s) - T0 )) s, frames: $(ls ../../work/${N}_f/*.npy | wc -l)"
py post.py $W/${N}_f $W/${N}_p --width 1080 "$@" && "$BL" -b --factory-startup -P encode.py -- $W/${N}_p $R/reels-blender/$OUT 2>&1 | grep -E 'ENCODED|Error|Traceback'
