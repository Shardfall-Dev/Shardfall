#!/bin/sh
# encode.sh <frames-dir> <out.mp4> [fps=30] [preset=hd|qhd|uhd]   frames (frame_#####.jpg) → H.264 MP4, yuv420p, no audio, no metadata title.
# qhd frames are 2562x1440 and are cropped to 2560x1440. Encode once, from the original frames; check edits on stills first (ffmpeg -ss N -i ... -frames:v 1).
set -e
D="${1:?frames dir}"; O="${2:?out.mp4}"; FPS="${3:-30}"; P="${4:-hd}"
VF="null"; [ "$P" = qhd ] && VF="crop=2560:1440:1:0"
ffmpeg -v error -y -framerate "$FPS" -i "$D/frame_%05d.jpg" -vf "$VF" -c:v libx264 -preset medium -crf 16 -pix_fmt yuv420p -movflags +faststart -map_metadata -1 "$O"
echo "$O"
