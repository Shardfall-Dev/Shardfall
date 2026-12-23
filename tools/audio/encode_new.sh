#!/bin/sh
# Web copies (AAC, mono, 48 kb/s) for the sounds that have none yet. Unlike tools/encode_web_audio.sh it leaves the
# existing copies alone: the encoder is not deterministic, so re-encoding everything would change every file.
set -e
cd "$(dirname "$0")/../.."
for f in assets/audio/sfx/*.wav; do
  o=assets/audio/web/sfx/$(basename "$f" .wav).m4a
  if [ ! -f "$o" ] || [ "$f" -nt "$o" ]; then ffmpeg -nostdin -loglevel error -y -i "$f" -map_metadata -1 -ac 1 -c:a aac -b:a 48k "$o"; echo "$o"; fi
done
