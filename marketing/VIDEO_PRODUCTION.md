# Video production

How we make every video: the seven series, the footage rules, the automated factory, the specs per platform and the approval
sheet. The factory itself is built in PR 3 of this programme under `tools/marketing/` on top of the trailer capture harness
(`tools/trailer/`, see its README).

## 1. Footage rules (owner brief, binding)

1. **Only real game output.** Every frame of gameplay is rendered by the current build (`Shardfall_vX.Y.html`) or a real
   client connected to a real server. No AI-generated gameplay, no painted-over frames, no mock UI. Reels may open on a
   painted scene animated with AI (owner, 2026-12-23), plainly a painting and labelled: [REELS_PROMPT.md](REELS_PROMPT.md).
2. **Staging is allowed and labelled.** We may place the hero, set the hour and weather, spawn creatures, dress characters and
   script the hero's walk (the same `__SF` hooks the test suites use, or GM tools). A staged scene is never presented as a real
   player encounter: if a viewer could take it for one, the frame carries **"Staged in-game scene"** and the description says how
   it was made. Our own characters are never called "players"; GM-spawned NPCs are never shown as players.
3. **Only features in `main`.** Each video's approval sheet lists the [FEATURE_TRUTH.md](FEATURE_TRUTH.md) rows it shows.
   Experimental features carry their caveat on screen or in the caption.
4. **Online footage** comes from a local or test server with our own test accounts, filmed in real time, and is labelled
   "filmed on a test server" until the public realm opens. No player counts, no server status.
5. **Variety**: different heroes (male and female, skin tones, hair), armour families (cloth, leather, studded, bone, chain,
   ring, plate), material colours (the game's ten metals, iron through dull copper, shadow iron, copper, bronze, golden, agapite,
   verite and valorite to mithril, and its woods), weapons (swords, maces, axes, polearms, bows, staves), spells, cities, forests, mountains, dungeons, boats, day
   and night, weather.
6. **Restraint**: straight cuts and short dissolves; no shake, glitch, whoosh or spin transitions; no fake camera moves.
7. **Promotional art** (thumbnails' backgrounds, key art) may use Ludo or Blender renders of our own models, never presented as
   gameplay. Thumbnails are built from real frames first.

## 2. The seven series

| Series | Pillar | Length | Must show (real, in `main`) | Hook ideas (first 2 s) | Avoid |
| --- | --- | --- | --- | --- | --- |
| **The World of Anniabreen** | A world, not a theme park | 20–40 s short; 2–4 min long | Abeerdoom at dawn, markets, inns, Mynoc forge, Vespar docks, Moonglen, forests, mountain roads, weather, dark nights with lamps, townsfolk routines | A town waking: shutters, guards changing, the first trader | Empty streets, the same plaza twice |
| **Death Has Consequences** | Death has consequences | 20–45 s short; 3 min explainer | War mode, a duel (staged, labelled), the corpse with the gear, looting, name colours blue → grey → red, guards attacking a red, the ghost, resurrection, Greenhand protection | A corpse being looted / a name turning red | Implying a live player was killed; gore beyond the game's own |
| **Masters of Craft** | What you make matters | 20–40 s short; 4–6 min guide | Mining → smelting → smithing → Exceptional → maker's mark; different ore colours; carpentry and furniture; alchemy kegs; a vendor in a house; trade goods between towns | The hammer strike and the Exceptional item appearing | "Best gear only from crafters" until CRAFT-16a lands |
| **Beyond the City Walls** | A world / anyone can be anything | 20–45 s short; 3 min dungeon tour | Each dungeon's look, a level descent, traps, a boss, loot on the floor, different fighting styles (sword and shield, archer, mage, tamer with a pet) | A boss rising / an archer's volley in a dark corridor | Spell and bow shots before v0.311 effects (now landed: fine) |
| **Life in Anniabreen** | Play where you are / world | 20–40 s short | Buying and sailing a ship, the ferry, fishing and deep-sea fishing, inns, riding horses, pack animals, notice boards, escorts, the Hearthwake winter event (18 Dec – 6 Jan) | A ship pulling away from the quay | Ships as close-ups (first-pass art); wide shots only |
| **Developer Diaries** | All | 3–6 min | Real development: what changed this week, before/after, honest problems (bugs found by QA, what we cut) | The before/after frame | Roadmap promises with dates |
| **Tales of Anniabreen** | A world | 45–90 s | A short story from the lore bible (`docs/lore/LORE_BIBLE.md`, canon only; new canon goes to the owner first), narrated, filmed in the places it names | The first line of the tale over a still, quiet frame | Lore flagged as not yet canon |

## 3. The video factory (built in PR 3)

One command makes one video in every format, plus everything needed to publish it, into a folder for approval:

```
tools/marketing/get-voice.sh                                   # once: the Kokoro model (am_michael) and Python packages
tools/marketing/make.sh marketing/videos/<series>/<episode>.json   # SITE=https://… adds the website to end cards and links
→ /mnt/project-files/marketing/videos/<date>-<slug>/
    <slug>_16x9.mp4   <slug>_9x16.mp4   <slug>_1x1.mp4
    <slug>.srt        thumbnail_16x9.jpg   thumbnail_9x16.jpg
    APPROVAL.md       (title, description, captions, hashtags per platform; truth rows; staged scenes; music; voice)
    manifest.json     (every shot: build, commit, staged or not, frames, capture time)
```

The steps run separately too: `tools/marketing/shoot.js` (film), `narrate.py` (voice), `compose.py` (edit and render); see
`tools/marketing/README.md`. 16:9 and 9:16 are filmed as separate takes (each framed for its shape); 1:1 is a centre crop
of the 16:9 take. A first sample per series is in `marketing/videos/` (one episode file each).

Pipeline:

1. **Launch** the current build in headless Chromium (`tools/trailer/lib/capture.js`, virtual clock, fixed seed).
2. **Stage** each shot from a scene file: place, hour, weather, loadout (`tools/trailer/loadouts/`), spawns, war stance, walk
   route or dolly.
3. **Record** frames bit-exact (one frame per virtual step), at a 16:9 master large enough to crop 9:16 and 1:1 without
   upscaling; the engine's own sound log is kept.
4. **Compose** shots on an edit list (EDL) with straight cuts or short dissolves, title and end cards in the brand fonts.
5. **Narrate** each line with the Michael voice (Kokoro `am_michael`, 48 kHz), placed by the EDL.
6. **Music** from our own cues (`assets/music/v1.1.0/MP3`), ducked under narration, faded at the ends; the engine's own sound
   effects mixed low.
7. **Subtitles** from the script (burned in on 9:16 and 1:1, `.srt` for YouTube).
8. **Render** 16:9 (1920×1080), 9:16 (1080×1920), 1:1 (1080×1080), H.264 + AAC, loudness about −14 LUFS.
9. **Write** titles, descriptions, captions and hashtags per platform from the episode file, and two thumbnails from chosen
   frames with the title in Cinzel.
10. **Save** to the approval folder. Nothing is uploaded.

## 4. Specs per platform

| Platform | Aspect | Resolution | Length | Captions | Thumbnail | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| YouTube | 16:9 | 1920×1080 (or 2560×1440) | 2–6 min | `.srt` upload | 1280×720 JPG, < 2 MB | chapters in the description |
| YouTube Shorts | 9:16 | 1080×1920 | 15–45 s (≤ 60 s) | burned in | first frame matters | title ≤ 60 characters |
| TikTok | 9:16 | 1080×1920 | 15–45 s | burned in, keep out of the bottom 20 % and right 15 % | cover frame | |
| Instagram Reels | 9:16 (feed 1:1 / 4:5) | 1080×1920 | 15–45 s | burned in | cover 1080×1920 | |
| X | 16:9 or 1:1 | 1920×1080 / 1080×1080 | ≤ 2:20 | burned in | — | |
| Facebook | 1:1 or 16:9 | 1080×1080 | 30–90 s | burned in | — | |
| Reddit | 16:9 | 1920×1080 | ≤ 60 s for native video | burned in | — | follow each community's rules |

## 5. Narration

- Voice: Kokoro `am_michael` (open-weights TTS, Apache-2.0), the same voice as the 30 s trailers. Calm, low, unhurried.
- Scripts in the episode file; one WAV per line; numbers written as words where the voice stumbles.
- A short usually has 2–4 lines, never wall-to-wall talk; long-form has narration on about half its length.
- The narrator never claims anything not in [FEATURE_TRUTH.md](FEATURE_TRUTH.md).

## 6. Approval sheet (`APPROVAL.md`, one per video)

```
Title (per platform) · Description · Caption · Hashtags
Series and pillar
Build and commit filmed
Truth rows shown (FEATURE_TRUTH)
Staged scenes: which shots, how staged, label shown? (yes/no)
Online footage: server (local/test), accounts (ours)
Music cue(s) and source · Voice
Checks: no banned names, no "play now", no counts, no exact date, legal line if Ultima Online is named
Owner decision: approved / changes / rejected — date
Published: platform, link, date
```

## 7. Blender and Ludo needs (owner's PC / owner approval)

Not done by the cloud factory; listed for the PC thread:

- Key art: a plate-armoured knight and a robed mage in front of Abeerdoom, rendered from our 3D models (YouTube banner, press
  kit, thumbnails background). Blender on the owner's PC.
- A turntable of the player ship model for the sailing series. Blender on the owner's PC.
- Optional Ludo (≤ 20 credits without asking again): thumbnail backgrounds, a parchment title card texture. Logged in the Ludo
  ledger.
