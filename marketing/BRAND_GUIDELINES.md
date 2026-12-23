# Brand guidelines

How Anniabreen Online looks and speaks everywhere outside the game: videos, thumbnails, posts, press, outreach. The website's
design system ([docs/website/STAGE1_PLAN.md §2–3](../docs/website/STAGE1_PLAN.md)) is the source; this file adapts it to video
and social media. If the two disagree, the website wins and this file is fixed.

## 1. Names

| Use | Write | Never |
| --- | --- | --- |
| The game | **Anniabreen Online** (first mention), then *Anniabreen Online* or *the game* | "Shardfall" in anything players see (it is the internal code name; it clashed with other games) |
| The realm | **Anniabreen** | Any classic-MMO realm name |
| The capital | **Abeerdoom**, royal capital, where every character starts | — |
| The king | **Lord Scottish**, King of Anniabreen (exact name) | "Lord British" or any near-copy |
| Towns | Abeerdoom, Mynoc, Vespar, Moonglen, Brackenwold | Classic-UO town names and near-copies (Britain, Minoc, Vesper, Moonglow, Skara Brae, …) |
| Factions | The **Crown's Oath** and the **Scarlet Pact** (the Banner War) | Classic faction names |
| New-player status | **Greenhand** | "Young player" as a proper name |
| Dungeons | Sunken Bell, Liar's Keep, Hollowdeep, Gilt Maw, Sorrowstone, Wyrmhold | Classic dungeon names |

Handles (to create, owner decision M1): `AnniabreenOnline` everywhere; hashtags `#AnniabreenOnline` (always) plus one or two of
`#MMORPG #sandbox #indiegame #fullloot #isometric #gamedev #SteamDeck`, never more than four on a post.

## 2. The classic reference, used honestly

Owner decision 2026-12-14 ([docs/STANDING_DECISIONS.md](../docs/STANDING_DECISIONS.md)): we may describe the game as **"the
spiritual successor to Ultima Online"** (full loot, open PvP, true sandbox) as a descriptive, nominative reference.

- Allowed: naming Ultima Online / UO in a sentence that describes what inspired us; posting in UO communities where their rules
  allow it; saying "if you miss classic UO, this is for you".
- Required wherever we name it in public copy: **"Anniabreen Online is an independent game and is not affiliated with or
  endorsed by Electronic Arts or Broadside."**
- Never: UO logos, art, screenshots, music, fonts, place names, faction names, creature names, item names, "official",
  "sequel", "remake", "UO 2", any wording that suggests endorsement, or comparisons that belittle the original.
- The ban list the website checks (`tests/check-site.py`) applies to every marketing asset too: no Britannia, Britain,
  Trammel, Felucca, Lord British, Minoc, Yew, Skara, Moonglow, Vesper, Magincia, Ilshenar, Malas, Tokuno, T2A, Origin
  Systems, Garriott, Starr Long, Ophidian, Mondain, OSI, Despise, Destard, Deceit.
- Other games are named only descriptively ("for fans of …") and never their art or branding.

## 3. Logo and marks

Files in `site/src/img/`: `logo.svg` (stacked: shield mark over the wordmark), `logo-horizontal.svg`, `logo-mark.svg`,
`logo-mark-180.png`, `og-card.jpg`. Heraldry: `heraldry-oath-1.webp`, `heraldry-pact-1.webp`; seals `seal-1/2.webp`.

- The shield mark is gold (`#ffbc2f`) on a near-black field. Keep clear space of one shield width around it.
- On video: the wordmark appears once, at the end card, bottom-centre or centre, at most 40 % of the frame width. The mark (not
  the wordmark) may sit as a small watermark (bottom-right, 6 % of the width, 60 % opacity) on shorts.
- Never recolour, stretch, outline, add glow, animate letter by letter, or place the logo over a busy scene without the dark
  band behind it.
- Do not make a second logo. New marketing marks come from these files.

## 4. Colour

From the website tokens (`docs/website/STAGE1_PLAN.md §3.1`):

| Token | Hex | Use on video and social |
| --- | --- | --- |
| night | `#14100c` | title cards, end cards, letterbox bands, subtitle box |
| stone | `#2a241e` | panels behind text |
| parchment | `#efe3c4` | body text on dark, quote cards |
| gold | `#c9a24a` | rules, thin borders, the first word of a title; never large fills |
| gold-text | `#e9cf86` | headline text on dark |
| burgundy | `#6e1f1f` | "Death Has Consequences" accents, warnings |
| forest | `#2f4a2e` | "Masters of Craft" accents |
| Crown's Oath | `#2a4fa8` / `#d8b03a` | Banner War content only |
| Scarlet Pact | `#b01e24` / `#141010` | Banner War content only |

Series accent (a thin rule and the series label): World — gold; Death — burgundy; Craft — forest; Beyond the Walls — stone
with gold; Life — parchment on stone; Developer Diaries — plain parchment; Tales — gold on night.

No neon, no gradients beyond a soft vignette, no glass, no emoji in titles.

## 5. Type

| Role | Face | Where |
| --- | --- | --- |
| Display (titles, end cards, thumbnails) | **Cinzel** 600/700 | short phrases only, all caps optional |
| Body, subtitles, captions | **EB Garamond** 400/600 | subtitles 600 weight with a 2 px dark outline |
| Rare in-world heading | **IM Fell English SC** | Tales of Anniabreen only |

All SIL Open Font License, already self-hosted in `site/src/fonts/` (with licence files). Subtitles: at most two lines, 42
characters a line, bottom third on 16:9, centre-lower third (above platform UI) on 9:16.

## 6. Footage look

- Gameplay is real game output only (reels may add AI-animated paintings, [REELS_PROMPT.md](REELS_PROMPT.md)). HUD hidden for cinematic shots; HUD shown when the point is a system (crafting window, paperdoll,
  name colours). Say which in the approval sheet.
- Camera: the game's own isometric camera. Slow, steady moves (the hero walks; the camera follows). No fake drone sweeps, no
  AI-generated in-betweens, no upscaled "4K" claims on footage rendered smaller.
- Colour: as the game renders. A light, uniform grade is fine (contrast, slight warmth); no grade that changes what the game
  looks like.
- Variety: rotate heroes (male/female, skin tones, armour families, dye colours, weapons), towns, biomes, times of day.
  No more than two consecutive shots of the same character in one piece.
- Transitions: straight cuts and short dissolves (6–10 frames). No spins, zooms-through-objects, glitches, shakes or
  whooshes on every cut.
- Staged scenes (GM-spawned monsters, our own characters fighting each other, test realm) carry a small corner label
  **"Staged in-game scene"** where the viewer could otherwise think it was a real player encounter, and the description
  says so.

## 7. Voice and copy

The website's tone rules apply: a situation instead of an adjective; a number only if it is in the game; short sentences;
British spelling as in the game (armour, colour). Narration is calm and confident, not a movie-trailer growl.

Write | Don't write
--- | ---
"A blade with your name on it." | "Forge your destiny!"
"You can lose everything you carry. So can they." | "Epic PvP action awaits!"
"No classes. Your skills grow by use." | "Unleash limitless possibilities"
"Opens in your browser. No install." | "Next-gen MMO experience"
"Coming soon™." | "Launching soon on all platforms!"
"Controller support is in testing." | "Fully optimised for Steam Deck"

Banned words in our own copy: *epic, immersive, unleash, embark, revolutionary, next-gen, ultimate, game-changer, AAA,
breathtaking, limitless, forge your destiny, like never before*. Banned claims: everything in
[FEATURE_TRUTH.md](FEATURE_TRUTH.md) "Words we must not use".

Hooks (first two seconds of a short) show the event, not a logo: a corpse being looted, a name turning red, a hammer on an
anvil with the item appearing, a ship leaving the quay, a boss rising.

## 8. Calls to action

Until the realm is open the only calls to action are: **visit the website**, **join the Discord** (once it exists),
**sign up for the playtest** (once the form exists), **follow**. Never "play now". Link format: the website root with UTM tags
(see [ANALYTICS.md](ANALYTICS.md)).

## 9. Music and voice

- Music: our own cues in `assets/music/v1.1.0/MP3` (made for the game with Ludo; ledger `docs/art/bestiary2/ludo_ledger.tsv`) or new cues made the same
  way. No commercial tracks, no "trending sounds" with unclear rights on our own uploads.
- Voice: the narrator is Kokoro `am_michael` (an open-weights text-to-speech voice, Apache-2.0 model). It is a synthetic
  voice; if anyone asks, say so. Never present it as a named voice actor.

## 10. Honesty rules (from the owner's brief, binding)

No fake gameplay. No AI-generated cinematic footage presented as gameplay. No invented player populations. No footage of
features that are not in `main`. No generic AI marketing language. No copying art or branding from other games. No misleading
release promises. Our greatest marketing asset is the game itself.
