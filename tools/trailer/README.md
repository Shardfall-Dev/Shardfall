# Trailer capture tools (Anniabreen Online trailers, Stage 2)

Dev-only tooling for filming the two official trailers from the real game. Nothing here ships to players; no raw video is committed
(footage lives in the project files, `trailer/stage2/` onwards). Rules: genuine engine footage only, staging only through the same `__SF`
hooks the browser suites use, no URLs / Play Now / QR / fake counts in any frame, the game's name in everything players see is
**Anniabreen Online** (the canvas has no brand text; never film the browser title bar or the build file name).

Needs node 22 + `playwright` (`export NODE_PATH=$(npm root -g)` if it is installed globally), ffmpeg, Chromium (`/opt/pw-browsers/chromium`,
or set `CHROME`), and a built `Shardfall_vX.Y.html` in the repo root (the newest one is used; `--build` to pick another).

## Offline (class B) shots: virtual clock, bit-exact

```sh
node tools/trailer/run-scene.js tools/trailer/scenes/test_knight_brawl.json --preset hd --out /tmp/out
tools/trailer/encode.sh /tmp/out/test_knight_brawl /tmp/out/knight.mp4 30 hd
python3 tools/trailer/audio_render.py /tmp/out/test_knight_brawl.audio.json /tmp/out/knight_engine_audio.wav --seconds 6
```

- `lib/clock-init.js` replaces `requestAnimationFrame`, `performance.now`, `Date.now`, timers and `Math.random` with a virtual clock and a fixed seed.
  The game only advances when the harness calls `__TR.tick(1000/fps)`, so one video frame is exactly one step, independent of machine speed.
  Two runs of one scene give byte-identical frames (checked: 0 differing pixels over 180 frames). The game's own random stream is seeded too (`seed` in a scene).
- `lib/capture.js` (`Cap`): `open`, `newHero` (real creator path, a veteran, never Greenhand), `hud(show)`, `tp`, `hour`, `zoom`, `spawn`, `war`, `dress(loadout)`,
  `walkRoute` (the hero walks like a player on the stick, so animation is the real walk), `dolly` (camera slide: the camera always centres on the hero, so a camera
  move slides the hero's position; the hero stays in shot), `film`, `grab`. HUD hidden = the canvas alone (overhead names and chat bubbles are drawn in the canvas by owner rule and stay); `ui: true` keeps the whole page.
- Presets (`--preset`): `hd` 800x450 CSS @2.4 = 1920x1080 (the composition reference), `qhd` 854x480 @3 = 2562x1440 (crop 2 px to 2560, `encode.sh ... qhd` does), `uhd` 1280x720 @3 = 3840x2160,
  `phone` 844x390 touch. The game caps its pixel ratio at 3, so 1440p and 4K see slightly more world than `hd`: film final shots at one preset. The sprites are fixed-resolution pixel art; 1440p/4K are sharper text and edges, not more sprite detail.
- **Audio** is the engine's own: every sound the game starts is logged with virtual time, source file, gain, pan and loop flag (`<shot>.audio.json`); `audio_render.py` mixes those files into a 48 kHz WAV that starts with the first frame.
  Music and looping beds are left out by default (the trailers use their own score); procedural ambience beds have no file and are not rendered. Nothing is added from outside the game.
- `scenes/*.json`: one shot each (loadout, position, hour, zoom, spawns, war stance, route or dolly, seconds, class, note). Every shot appends a row to `manifest.csv` (shot, SHA, build, class, frames, fps, preset, page errors, note).
  `loadouts/*.json`: showcase characters from real item ids (`SF.ITEMS`), with `material`, `quality`, `dye`, and `stats` (a staged veteran's strength so heavy plate can be worn). Stage 3 fills and verifies the 15-20.
- Known limits: the clock is the page's; sound decoding and images load in real time, so the harness settles with short real waits before filming. Spell effects and the bow animation are being redone elsewhere: film no final spell or archery shots until they land.
  Keep the Gazebo and Lyre gardens out of frame until PR #532 lands. Ships only as wide shots.

## Online (class S) shots: real clients on a local server

The server runs on real time, so online shots cannot use the virtual clock; they are filmed in real time from real connected clients.

```sh
tools/trailer/online/srv.sh up       # Docker: Postgres 16 + Supabase Auth + Mailpit, migrate, server on :8787 (public dev keys only)
python3 tools/trailer/online/two_clients.py /tmp/out/shots   # two accounts, two characters, each sees the other, frames from both
tools/trailer/online/srv.sh down     # stop and wipe
```

Verified in a cloud container (12-14): Docker daemon starts (`dockerd`), the three images pull from Docker Hub (it answers HTTP 429 for a while: retry; other registries are not reachable), both clients enter the world and see each other.
Canvas capture runs at about 29-33 frames/s for one client at 1920x1080 (two clients filmed at once will be slower; film one client per take with the other as a scripted second actor, or lower the preset).
New accounts are Greenhand (green names, no PvP, no stealing): for PvP and war takes set the account's Greenhand off in the database (as the 12-13 playtest harness did) or play past it, and never label a take that was not online as online.

## Moving people by script

The game steps 20 times a second, its AI resets a creature's `speed` every step, and the renderer blends each actor from `_px, _py` to `x, y`. A script
that only writes `x, y` each video frame therefore films people who shake: the pose flips between Walk and Idle and the steps are uneven (owner,
2026-12-23). For a staged walker, own `x, y, _px, _py, speed` and `sect` with property getters that return the script's values and setters that ignore
writes, move the same distance every frame, and use every filmed frame once in the edit. Townspeople walking by themselves need none of this.
