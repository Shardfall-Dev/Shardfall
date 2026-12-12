# Shardfall · second score (v1.1.0)

Ten original instrumental cues in the classic late-1990s fantasy mood (lute, harp, flute, recorder, soft strings), generated with Ludo `createMusic` from written descriptions (no existing melody supplied or copied). Ledger: `docs/art/bestiary2/ludo_ledger.tsv` (rows tagged `music-v1.1`, 2 credits each).

| Cue | Used for |
| --- | --- |
| Market Morning | towns by day |
| Candle Hours | towns after dark |
| Open Meadow | wilds by day |
| Moon on the Heath | wilds at night |
| The Long Road | roads and the Crownlands |
| Harbour Light | docks, shores, open water |
| Hearth Jig | inns |
| Below the Stones | dungeons |
| The Red Tithe | Wyrmhold below its first level |
| The Crown Hall | Abeerdoom by day |

Files are 96 kb/s stereo MP3 masters (about 120 s each, 20 ms edge fades); `tools/encode_web_audio.sh` makes the AAC web copies. Selection lives in `scoreList` in `src/game.js`: by place and hour, each cue plays through once, then another from the list takes over (never the same twice running). The five v1.0.0 cues stay in the rotation. Tune lists by ear.
