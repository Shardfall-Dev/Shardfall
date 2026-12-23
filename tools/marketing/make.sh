#!/bin/sh
# Marketing video factory: one command, one episode, every format, ready for the owner's approval. Nothing is uploaded or posted.
#   tools/marketing/make.sh marketing/videos/<series>/<episode>.json [OUT_ROOT]
# Steps: shoot.js (film every shot from the real build, 16:9 and 9:16 takes) → narrate.py (Michael voice) → compose.py (edit, music, voice,
# subtitles, 16:9 / 9:16 / 1:1, thumbnails, APPROVAL.md). Work files go to work/marketing/<slug>/ (gitignored); results to
# OUT_ROOT/<date>-<slug>/ (default /mnt/project-files/marketing/videos). Set SITE=https://… to put the website on end cards and links.
# First time: tools/marketing/get-voice.sh. Needs node 22 + playwright, ffmpeg, Chromium (/opt/pw-browsers/chromium or CHROME), python3.
set -e
EP="${1:?episode.json}"; OUTR="${2:-/mnt/project-files/marketing/videos}"
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
SLUG="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['slug'])" "$EP")"
WORK="$ROOT/work/marketing/$SLUG"; OUT="$OUTR/$(date -u +%Y-%m-%d)-$SLUG"
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
[ -n "$SKIP_SHOOT" ] || node "$HERE/shoot.js" "$EP" --work "$WORK"
python3 -I "$HERE/narrate.py" "$EP" "$WORK"
python3 -I "$HERE/compose.py" "$EP" "$WORK" "$OUT" ${SITE:+--site "$SITE"}
[ ! -f "$OUT/$SLUG"_9x16.mp4 ] || python3 -I "$HERE/check_safe.py" "$OUT/$SLUG"_9x16.mp4   # fails the render when anything leaves the platform safe zone
echo "ready for approval: $OUT"
