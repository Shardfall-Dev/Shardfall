#!/bin/sh
# Render cues of the v2.0.0 soundtrack:  tools/music/render.sh s2-inn [more ids]
# Needs music-skill (https://github.com/owoevan-dev/music-skill, MIT, commit a1ac2f36; set up with `bootstrap.py --system --no-surge`
# and the banks vcsl, vcsl_winds, vcsl_world, iowa_winds, vsco), ffmpeg and fluidsynth. MUSIC_SKILL = its scripts folder,
# MUSIC_CFG = the configuration bootstrap.py wrote, MUSIC_PY = its Python. Scores first: "$MUSIC_PY" tools/music/<file>.py writes
# work/music/<id>/song.json. Then this script writes the MP3 master and the MIDI file; tools/encode_web_audio.sh makes the web copies.
set -e
cd "$(dirname "$0")/../.."; out="${MUSIC_OUT:-work/music}"; pack=assets/music/v2.0.0
for id in "$@"; do
  rm -rf "$out/$id/final"
  "$MUSIC_PY" "$MUSIC_SKILL/studio.py" render "$out/$id/song.json" --config "$MUSIC_CFG" --output "$out/$id/final"
  ffmpeg -nostdin -loglevel error -y -i "$out/$id/final/loop.wav" -af volume=-4dB -map_metadata -1 -ar 44100 -c:a libmp3lame -b:a 96k "$pack/MP3/$id.mp3"   # the level of the older cues
  cp "$out/$id/final/score.mid" "$pack/MIDI/$id.mid"
done
