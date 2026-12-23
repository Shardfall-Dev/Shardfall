# Anniabreen Online: the soundtrack, redone (v2.0.0)

All 25 cues of the game, written again in one style after Asmax accepted two samples on 2026-12-23. The ids are the ones the game already uses, so
where and when each cue plays did not change (`scoreList` in `src/game.js`).

| Cue | Used for | Instruments | Length |
| --- | --- | --- | --- |
| Saltmarsh Home (`01-saltmarsh-home`) | the starting quay and its homes | tenor recorder, folk harp, violin, clarinet | 1:57 |
| Lanterns on the Quay (`02-lanterns-on-the-quay`) | the beacon shore, Vespar and Moonglen shores | clarinet, violin, concert harp | 1:38 |
| Mist on the Causeway (`03-mist-on-the-causeway`) | marshes | bass flute, bowed psaltery, harp | 2:17 |
| The Empty Watch (`04-the-empty-watch`) | ruins, graveyards, dungeons | horn, tubular bells, oboe, strings | 2:08 |
| Beyond the Tidegate (`05-beyond-the-tidegate`) | open road and pine country | oboe, flute, violin, plucked strings | 2:02 |
| Bread on the Sill (`s2-town-day`) | towns by day | recorder, flute, strumstick, harp | 1:40 |
| Candles in the Window (`s2-town-night`) | towns after dark | tenor recorder, clarinet, harp | 1:48 |
| Heather and Lark (`s2-wilds-day`) | wilds by day | flute, oboe, violins, plucked strings | 1:44 |
| Owls over the Heath (`s2-wilds-night`) | wilds at night | bass flute, harp, bowed psaltery | 2:01 |
| A Day's Walk East (`s2-road`) | roads and the Crownlands | recorder, fiddle, strumstick, hand drums | 2:06 |
| Salt on the Rail (`s2-sea`) | docks, shores, open water | flute, violin, horn, harp | 1:49 |
| The Third Tankard (`s2-inn`) | inns | recorder, fiddle, strumstick, hand drums, tambourine | 1:42 |
| Where the Lamp Stops (`s2-dungeon`) | dungeons | bass flute, horn, low strings, bells | 2:12 |
| The Tithe Comes Due (`s2-boss`) | Wyrmhold below its first level | organ, brass, violins, drums | 2:17 |
| The Long Carpet (`s2-court`) | Abeerdoom by day | oboe, bassoon, violins, harp | 1:45 |
| Banners over the Bay (`s2-city-abeerdoom`) | Abeerdoom by day | horn, violins, oboe, trumpet, harp, timpani | 1:51 |
| Anvil Song (`s2-city-mynoc`) | Mynoc and its mine by day | clarinet, fiddle, bassoon, struck metal | 1:52 |
| Three Bridges (`s2-city-vespar`) | Vespar by day | clarinet, violin, recorder, plucked strings | 1:38 |
| Under the Bracken (`s2-city-brackenwold`) | Brackenwold by day | recorder, psaltery, fiddle, folk harp | 1:40 |
| Lamps in the Tide (`s2-city-moonglen`) | Moonglen by day | bass flute, glass harp, hand chimes, harp | 2:17 |
| Hold the Ford (`s2-fight-1`) | fights above ground | horns, violins, trumpet, drums | 1:51 |
| Steel at Dusk (`s2-fight-2`) | fights above ground and in the Sunken Bell | violins, trumpet, horn, drums | 1:43 |
| The Black Door (`s2-fight-boss`) | fights in dungeons | horns, violins, trumpet, brass, drums | 1:45 |
| Over Seven Hills (`s2-travel-1`) | roads and open country by day | recorder, fiddle, horn, strumstick | 2:10 |
| Weather Coming (`s2-travel-2`) | roads and open country by day | flute, fiddle, recorder, harp | 1:38 |

- **Original:** every melody, chord and drum pattern is written out in `tools/music/` (one text file per group of cues). No existing tune was given, quoted or used as a model.
- **Sound:** played by recorded instruments, no generated audio. Rendered with music-skill (https://github.com/owoevan-dev/music-skill, MIT, commit a1ac2f3688aad82f15b09450b843ba782cbcf656) from these sample sets: VCSL and VSCO 2 Community Edition by Versilian Studios (CC0), and the University of Iowa Musical Instrument Samples (free for any use). 0 Ludo credits.
- **Files:** `MP3/` are the masters (96 kb/s stereo, about -18 LUFS like the older cues, cut to loop); `MIDI/` the scores. `tools/encode_web_audio.sh` makes the AAC copies the game loads. A cue is downloaded only when a place first asks for it, about 1.3 MB each.
- **Again:** `tools/music/render.sh` says how. v1.0.0 and v1.1.0 stay in the repository as archives; to go back, name them again in `tools/embed_audio.py` and `tools/encode_web_audio.sh`.
