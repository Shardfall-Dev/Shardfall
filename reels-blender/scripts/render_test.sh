#!/bin/sh
# test stills:  sh render_test.sh SHOT_SCRIPT NAME FRAMES [post options]
cd "$(dirname "$0")"; R=$(cd ../.. && pwd -W 2>/dev/null || pwd); W=$R/work; mkdir -p $W; S=$1; N=$2; F=$3; shift 3
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup -P $S -- --out $W/${N}_t --frames $F --scale 0.5 --samples ${SM:-48} $BARGS 2>&1 | grep -E 'FRAME|Error|error|line [0-9]|NOTE'
py post.py $W/${N}_t $W/${N}_tp "$@"
