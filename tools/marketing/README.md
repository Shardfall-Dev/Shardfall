# Marketing video factory

Makes short videos from the real game build for the owner's approval. Nothing is uploaded or posted. Rules:
`marketing/VIDEO_PRODUCTION.md` (footage rules, series, specs) and `marketing/FEATURE_TRUTH.md` (what may be claimed).

```
tools/marketing/get-voice.sh                                       # once: Kokoro model + voices into ~/.cache/kokoro, pip packages
tools/marketing/make.sh marketing/videos/<series>/<episode>.json   # film → narrate → compose
SKIP_SHOOT=1 tools/marketing/make.sh …                             # re-narrate and re-compose from the frames already filmed
SITE=https://anniabreen.com tools/marketing/make.sh …              # website on the end card and in the links
```

Needs node 22 with playwright (Chromium at /opt/pw-browsers/chromium or `CHROME`), ffmpeg with libass, python3 with Pillow
(raqm), numpy, fontTools and brotli. Work files: `work/marketing/<slug>/` (gitignored). Output:
`/mnt/project-files/marketing/videos/<date>-<slug>/` or the second argument of make.sh.

| Step | File | What it does |
|---|---|---|
| Film | `shoot.js EP [--work DIR] [--only a,b] [--aspects land,vert]` | Each shot from `tools/site/capture/shots.json` (`from`) plus its own keys, filmed on the virtual clock as JPEG frames, in a 16:9 and a 9:16 take, with the engine's sound log. Keys are listed at the top of the file. |
| Voice | `narrate.py EP WORK` | Each line in the Michael voice (Kokoro `am_michael`), 48 kHz WAV; `say` overrides what is spoken. |
| Edit | `compose.py EP WORK OUT [--site URL]` | Cuts or 0.3 s dissolves, hook title, subtitles, "Staged in-game scene" label on staged shots, watermark, end card; music ducked under the voice, the engine's sound effects, loudness −14 LUFS; 16:9, 9:16, 1:1, SRT, thumbnails, `manifest.json`, `APPROVAL.md`. |

An episode file (`marketing/videos/<series>/*.json`) holds the slug, series, hook, truth rows, music cue, voice lines with
their start times, shots, thumbnail, end card and the per-platform copy. Use `marketing/videos/world/world-01-a-town-that-wakes.json`
as the pattern. Staged shots (spawned creatures, test commands) must keep `staged` set: the label and the approval sheet come from it.

## Portrait safe zone (owner, 2026-12-19)

TikTok, Reels and Shorts crop the sides of a tall frame and cover the right edge (buttons) and the bottom (caption). Every 9:16 is therefore filmed natively in portrait at the shape of the safe rectangle (`PRESETS.vert` in `shoot.js`: 450x694 CSS px, phone layout, 810x1250 px) and `compose.py` places it at `SAFE` (x 110, y 220, 810x1250 of the 1080x1920 frame; about 220 px clear at the top, 450 at the bottom, 160 at the right) over a blurred copy of itself. Subtitles, hook, "Staged in-game scene" label and watermark sit inside that rectangle. Two checks fail a render: `shoot.js` stops when a HUD panel is cut by the portrait window edge (`"allowCut": true` on a shot or `--no-edgecheck` to override), and `check_safe.py` (run by `make.sh`) stops when anything but the blurred backdrop appears outside the rectangle. An episode can opt out with `"safeZone": false`.
