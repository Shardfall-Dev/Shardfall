# Shardfall audio

Sound pack **v1.3.0** (188 events, 357 takes; the whole list: `docs/audio/SOUND_LIST.md`). v1.0.0 came with game build v0.17 and the Saltmarsh soundtrack with v0.18. A sound that has not changed keeps the version it was made in, so players do not download it again; `releaseVersion` in the manifest is the pack's. Where every newer sound comes from, with its licence: [audio/SOURCES.md](audio/SOURCES.md).

## Files

- `assets/audio/manifest.json` — event IDs → alternative takes (paths relative to `assets/audio/`) and linear mix gain. `releaseVersion` is the pack version.
- `assets/audio/sfx/*.wav` — mono 16-bit PCM, 32 kHz. Each WAV already contains every timed layer of the sound (a door's handle, bolt and hinge are one file).
- `assets/audio/web/` — the small copies the web build loads, made by `tools/encode_web_audio.sh` (ffmpeg): `sfx/*.m4a` (AAC mono 48 kb/s, 2.1 MB in all instead of 14 MB) and `music/*.m4a` (AAC stereo 96 kb/s, 4.9 MB instead of 7.9 MB). Re-run the script after changing any WAV or MP3; the build refuses to run if a copy is missing.
- `assets/music/v1.0.0/` — the Saltmarsh soundtrack masters (MP3 and MIDI) and `soundtrack.json`.
- The MIDI performances, `Shardfall_Foley_v1.0.0.sf2` SoundFont, key map and preview MP3 ship with the pack ZIP for editing only. They are not in the game or the repo. To edit, open a `.mid` in a sampler/DAW with that SoundFont, bank 0, keeping the programs and channels in the file (a generic bank plays different sounds).

## Build

- `./build.sh 0.18` → `Shardfall_v0.18.html`, the **web build** (3.7 MB). `tools/embed_audio.py --hosted` puts in only the manifest, each take's loudest-moment offset (`peak`) and length (`dur`) and the music list (`MUSIC`). Sounds load from `assets/audio/web/` beside the page, so the page must be served: GitHub Pages does this on every merge to main (`.github/workflows/pages.yml`), and locally `python3 -m http.server` in the repo folder, then open `http://localhost:8000/Shardfall_v0.18.html`. Opened straight from disk, the game runs but stays silent.
- `./build.sh 0.18 --offline` → `Shardfall_v0.18_offline.html`, one 22 MB file with every take embedded (base64) that plays from disk. No music. Not committed (`.gitignore`).
- Loading in the web build: after the first tap, every take (about 2 MB) downloads quietly in the background, four at a time, so a sound heard for the first time is usually ready; it is decoded only when first played. A browser that cannot decode AAC gets the WAV master instead.

## Adding or replacing a sound

1. Put the source files in a folder outside the repo and describe the take in `tools/audio/pack-v<version>.json` (layers, level).
2. `python3 tools/audio/make_pack.py tools/audio/pack-v<version>.json --src DIR` cuts the WAVs at the level asked for, never above -1 dBFS.
3. `tools/audio/encode_new.sh` makes the web copies that are missing and leaves the others alone (`tools/encode_web_audio.sh` re-encodes everything).
4. Add the event to `assets/audio/manifest.json` and its source and licence to `docs/audio/SOURCES.md`, then `./build.sh`.

A sound that keeps going (`world.fire`) has `"loop": seconds` in the manifest and is played with `SFXA.bed(id, event, { pos, range, gain })` a few times a second; it follows your distance and stops by itself when the calls end.

## Runtime

- `src/audio.js` (`window.SFXA`) — the engine: one shared AudioContext, master gain 0.70 × manifest gain, SFX / ambience / music buses, lazy decode once per take with a cache, a new BufferSource per playback, 14 voices with priority stealing (UI › strikes, danger cues and doors › actions › footsteps › ambience), audio-only randomness and no repeated take per emitter. Unlocks from the first trusted pointer, touch or key anywhere on the page (HUD included). Mute fades the master immediately and cancels pending sounds; backgrounding suspends the context and drops pending sounds; a sound whose take decodes after its moment is dropped.
- `src/game.js`, sound section — what plays where. World sounds pan by screen X, fade with distance and cull at 18 m (28 m for blasts, the boss bell, Saltstorm, the beacon and the bell landmark). Hidden creatures, other dungeon levels and rooms out of sight make no sound.

## Music

- One looping track at a time on the music bus (0.38 under the master), 2.2 s crossfade. `SFXA.music(id)` sets the track; `SFXA.musicOn` is the Menu's **Music on/off** button, saved with the settings. Mute silences music too.
- A track downloads only when an area first wants it; the compressed bytes stay cached, but only the playing track stays decoded, to keep memory low on phones. Loops run from 0 to `loop_end_seconds` in `soundtrack.json`.
- By area (`ZONE_MUSIC` in `src/game.js`): Saltmarsh Quay and the Homestead Belt → *Saltmarsh Home*; Shore Beacon → *Lanterns on the Quay*; protected road, Brine Roads, Crossroads, Pinewatch → *Beyond the Tidegate*; Reedwater Ford, Siltmarsh, Ashfen, the outlaw camp, Wreck Strand → *Mist on the Causeway*; the Sunken Bell and its vaults → *The Empty Watch*. The first track starts at once; after that a new area's track waits 3 s so walking along a border does not flip it. Ghosts hear no music.

## What triggers what

| Area | Cues |
|---|---|
| Weapons | `weapon.draw`/`weapon.stow` on committed draw/stow; `swing.*` by weapon family, scheduled so the loudest moment lands on the contact frame (`P.swing.t1`); `bow.release`/`crossbow.release` at ammo use |
| Impacts | one owner (`hitSound`): `hit.bone` drowned skeletons, `hit.armor` shells and plate (snapper, wreck crab, sentinel, captain, Bellkeeper; the player in chain/plate), `hit.blunt` hammer or fists on soft targets, else `hit.flesh`; `block.shield` on a resolved shield block. Whiffs, spells, poison ticks and area damage make no impact sound |
| Player | `player.hurt` (rate-limited; quieter for poison), `player.death` instead of hurt on a lethal blow, `player.revive` |
| Creatures | `<species>.alert` entering aggro on the player, `<species>.attack` on the telegraph (else `combat.warn`), `rat.death`/`skeleton.death` in `killMon`; `boss.bell` on the Bellkeeper's slam telegraph, `combat.blast` for the slam and cinder flasks |
| Doors | the six kit doors toggle with Interact, E or a tap on the leaf: `door.wood.open`/`close` once per real change. Iron doors, locked, knock and gate chain are reserved |
| Chests, locks, traps | `lock.pick` at the attempt, `door.unlock` on success, `chest.open` as the lid opens (reopening an open chest's panel is `ui.open`), `trap.set`, `trap.spring`. `chest.close` is reserved |
| Footsteps | two per Walk-clip cycle; deck and floor first (boardwalk and timber floors wood, flagstone stone), then the ground (cobble stone, grass, dirt, sand, mud, shallow water). Softer while hidden; none while idle, blocked or a ghost |
| Magic | `magic.prepare` on reaching held, `magic.fizzle` on fizzle or interruption, `magic.release` at launch of travelling spells, element at the target or ground point (see `SPELL_SND`) |
| Work | `gather.mine`/`chop`/`forage` per stroke (yield or not), `fish.cast`/`fish.catch`, `skin.cut`, `craft.*` by recipe skill and station per resolved attempt, `craft.fail` on failure |
| Inventory and UI | `loot.rummage` opening a corpse, one `loot.coin` per gold transfer (Take All aggregates), `item.equip`/`drink`/`bandage`/`eat`, `ui.open`/`close`/`page` on deliberate panel changes only, `skill.gain` (≤ 1 per 1.5 s), bard songs, `quest.accept`/`complete`, `world.beacon` |
| Ambience | sparse one-shots: surf and gulls by the water, drips underground, hearth near forges (fires crackle without a pause, `world.fire`), marsh in the wetlands, wind on the headland and in the pines, the bell near the Sunken Bell (not again while you stand still). Rain is reserved until there is weather |

## Versioning sound releases

Every sound release gets `vMAJOR.MINOR.PATCH`, carried in the ZIP, every audio filename, the MIDI, SoundFont, preview and handoff. The take number stays separate (`door.wood.open_01_v1.0.0.wav`). Raise `releaseVersion` with every release and give new files its number; keep compatible event IDs stable. Patch = fixes, minor = added sounds, major = breaking event changes.

## Generated ambience and moods (`src/ambience.js`)

Made with Web Audio at run time: no files, no download, no licence, no Ludo credits. Loaded lazily (nothing is built until its place needs it; a bed silent for 25 s is switched off again).

- **Beds** (continuous, levels follow the place and the hour, 1.5 s crossfade): wind (more on headlands, the ridge, in the pines and at night), surf (by water), crickets (night, outdoors), town murmur (day and dusk in protected towns), inn chatter (inside inns), dungeon drone (every dungeon level, heavier with depth).
- **Scatter** one-shots: birds by day (more in forests), owls at night, frogs in the marsh at dusk and night, drips and distant stone in dungeons, forge clangs within 24 tiles of a forge or anvil by day, mug clinks in inns.
- **Moods** (a small generative score on the music bus, replacing the recorded track where it fits): `dungeon` (every dungeon except the Sunken Bell, which keeps *The Empty Watch*), `night` (wilds after 21:00), `tavern` (a lute jig in D dorian inside inns, never the same twice). **Danger**: a sting when a fight starts (at most one per 25 s), a low pulse while it lasts, the recorded track and moods ducked.
- **Options**: Ambience and Music volume sliders (0–100, saved as `ambVol` / `musicVol`), beside Sound and Music on/off. `SFXA.setVolume('amb' | 'music', 0..1)`.
- The place comes from `SFXA.ambState()` (the sound section of `src/game.js`), polled four times a second, offline and online alike. Test: `python3 tests/ambience-smoke/run.py Shardfall_v0.NNN.html`.

## Second score (music-v1.1)

Ten original instrumental cues in `assets/music/v1.1.0/` (ids `s2-*`; README there lists them): towns after dark, wilds by day and night, roads, the sea, inns, dungeons, Wyrmhold, Abeerdoom's court. They were generated with Ludo `createMusic` from written descriptions of the instrumentation and mood only; no existing tune was supplied. `scoreList(zone, state)` in `src/game.js` returns a short playlist by place and hour (state from `SFXA.ambState`); each cue plays through once, then another from the list takes over with the normal crossfade, never the same cue twice running. The five v1.0.0 cues stay in the rotation, and the Sunken Bell keeps its own. While the second score is loaded (`SFXA.scoreOn`) the synthesised moods in `src/ambience.js` stay silent; they remain as the fallback. The Music slider scales the cues. Levels and playlists are untuned guesses until someone has listened. Add a cue: put its MP3 and an entry in `soundtrack.json`, run `tools/encode_web_audio.sh` (re-encodes everything; commit only the new `.m4a`), and add it to a list in `scoreList`.
