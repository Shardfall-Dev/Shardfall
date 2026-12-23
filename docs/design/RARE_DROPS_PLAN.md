# Rare drops plan (draft 1, 2026-12-19)

Owner brief (Asmax, 2026-12-19 01:30 UTC, in Polish): design a big first plan of rare drops. Not drops that conquer the world, but lots
of house decorations, clothes the tailor cannot make, and some splendid cloaks. People must keep farming, so some items should be
super rare, some ultra rare, some only rare. Different spawns, different monsters, different NPCs, different drops.

**Built so far:** stage 1's roll, tiers and supply gate, and stage 3's decorations, the cloth colours and the named cloaks. **Live since 2026-12-23** (§11).

This is a **plan, not code**. It builds on what is in `main` or in flight and does not replace it:

| Already there | Where | What this plan does with it |
|---|---|---|
| SBX-9 rares: 19 decorations from bosses, strong creatures, deep chests, treasure, Hearthwake | `SF.RARES` in `src/furniture.js`, `docs/design/RARES.md` | Keeps every item and id; gives each a tier; folds the "strong creature" roll into the new family tables |
| Rare animal coats, graded rare / very rare / ultra rare (spectral is half see-through) | PR #756, `shared/rarehues.js` `SF_RAREHUES`, `docs/design/RARE_HUES.md` | Same three grades and the same coat names reused as cloth hues, so a spectral cloak matches a spectral horse |
| Items lying on the ground as themselves + UO-style world rare spawns (fruit baskets and the like at set spots) | thread "Let every item lie on the ground" (in flight, 37 spots, 6 new icons) | Not duplicated here. Those spawns are one more **source**; this plan only gives them tiers (§4.8) |
| Magic loot (power) | `SF.MAGIC_LOOT`, `docs/design/MAGIC_LOOT.md` | Untouched. Rares stay out of the power ladder entirely |
| Dye tubs, 16 plain hues, no black or white | `SF.DYE.HUES`, `docs/design/DYE_TUBS_AND_BOOKS.md` | Rare hues are deliberately colours the tubs can never make |

The broken cloak in character creation (colour can be picked, no cloak shows) is fixed in another thread. The cloak stages below
(§8 stage 5) depend on that fix.

## 1. Rules every rare keeps (prestige, never power)

1. **No power.** A rare gives no stat, skill, resist, slayer, speed or luck. A rare garment has exactly the protection of its plain
   counterpart in the same slot (a rare cloak protects like a cloak, a rare hat like a cloth cap, a mask like a cloth cap). No set
   bonuses, no "luck" stat that raises rare chances. Nothing a player wears or carries changes their own rare odds.
2. **No gold printed.** As SBX-9: never crafted, never sold by a keeper, `nosell`, keeper price 0. A rare is worth only what another
   player pays (trade window, player vendor, contracts). This keeps the gold-sink balance (25–40 %) and the B1–B7 weapon targets intact.
3. **Ordinary items otherwise.** Carried, banked, locked down, traded, stolen, looted from a body. Full loot applies: a rare cloak
   worn into the wilds can be lost. That risk is part of the prestige, and corpse decay is a real sink for rares nobody picked up.
4. **Same rules offline and online**, one table in shared rules (as `SF.RARES` today) evaluated by the game and the server. Online
   every roll is server-side; offline items never travel online (offline saves are never authoritative).
5. **Old saves keep loading.** New data on an item is optional properties only (as `dye` is); no save-format change is needed for
   stages 1–5. The item quarantine at load (MP-02-05) must be told about any new property in the same PR.
6. **Our own names only.** No classic UO item names, place names or art. "In the spirit of" the old game's rare culture only.

## 2. The three tiers

| Tier | Name in the tooltip | Colour | What it should feel like | Target (one character hunting its own level) |
|---|---|---|---|---|
| R | Rare | the existing rare colour | "Nice, another one for the shelf" | about 1 in every 2–5 hours of fighting |
| VR | Very rare | violet | "I have to show the guild" | about 1 in every 25–50 hours |
| UR | Ultra rare | gold, softly shimmering name | "Nobody on the realm has more than a few" | about 1 in 500+ hours; a few per item per month on the realm |

Grades use the same numbers as the rare coats (`g: 1 / 2 / 3`) so one helper can colour any rare, coat or item.

## 3. How a roll works

A kill (or chest, catch, dig) rolls **its own tables**, at most one rare per kill, ultra first:

1. **UR roll**, then **VR roll**, then **R roll**, each against the source's chance for that tier. The first hit picks one item
   from that tier of the table (equal weight unless the table says otherwise) and stops.
2. If the kill's own tables gave nothing, the **region table** (§4.2) rolls once, R and VR only.
3. Seasonal tables (Hearthwake today) roll after that, as now.

### 3.1 Chance by creature difficulty (`diff` in `server/data/population.json`)

| Band | Difficulty | R | VR | UR |
|---|---|---|---|---|
| A | under 40 | 1 in 400 | 1 in 6,000 | never |
| B | 40–69 | 1 in 250 | 1 in 3,000 | 1 in 60,000 |
| C | 70–89 | 1 in 150 | 1 in 1,800 | 1 in 30,000 |
| D | 90 and up (not a boss) | 1 in 100 | 1 in 1,000 | 1 in 15,000 |
| Boss | any boss (`boss: true`) | 10 % | 2.5 % | 0.4 % |

Today's boss chance is 12 % for one of its dungeon's rares; the boss row above is 12.9 % in total, so a boss stays about as generous,
but now has a very rare and an ultra rare of its own.

### 3.2 Who can win a roll

- Only a creature killed by players or their pets (the existing loot rights). Never pets, allies, practice creatures, GM event
  creatures (unless the GM gives a rare as a prize), summons, or a creature the town guards killed.
- **Greenhand (recommended call):** a Greenhand character rolls R only; VR and UR open when the standing ends (5 hours or renounced).
  Greenhands keep their belongings at death, so without this an army of fresh characters could farm ultras with no risk.
- **Spawn-camping brake ("dry spawner", recommended call):** when a spawner's creature gives a VR or UR, that spawner gives no VR
  or UR for 2 hours, and its R chance is halved for 30 minutes. Like the 8x8 ground banks, standing still dries the spot and moving
  on finds fresh luck. Macroing stays allowed; this just makes one camped spawner a poor rare farm.
- UR never comes from band A creatures, so a rat macro can never farm an ultra.

### 3.3 What that means in numbers (the gate)

Assumptions for launch (to be replaced by real telemetry): 150 players online, 40 % of them fighting, about 80 kills an hour each,
kills spread 30 % band A, 45 % B, 20 % C, 5 % D. That is about 115,000 kills a day on the realm.

| Tier | Per kill (weighted) | Per fighting hour, one player | Realm per day | Items in tier at full build | Each item, realm per month |
|---|---|---|---|---|---|
| R | 1 in 230 | 0.35 (one every ~3 h) | ~500 | ~70 | ~200 |
| VR | 1 in 2,800 | 0.03 (one every ~35 h) | ~40 | ~45 | ~27 |
| UR | 1 in 57,000 | 0.0014 (one every ~700 h) | ~2 (+ bosses) | ~20 | ~3–4 |

Stage 1 adds `tools/economy/rares_supply.js` (exit 0 required, like `shop_purses.py` and `trade_routes.ts`): it plays the real tables
against these assumptions and fails if a tier leaves its band: R 0.2–0.5 per fighting hour, VR 0.02–0.05, UR at most 0.002, and no UR
item above 5 a month on the realm. Rates are tuned there and in one constant table (`SF.RARES.CH`), never per creature.

## 4. Where rares come from (the tables)

Item names below are first drafts (lore pass later). Art column codes: **K** existing kit painting (0 credits), **T** tint or effect
of existing art (0 credits), **N** new art needed (Blender on the owner's PC, or Ludo with the owner's yes), **B** new garment shape
(Blender on the PC: world sheets + paper doll layer). Existing SBX-9 items are marked (SBX-9).

### 4.1 Creature families (the main farming loop)

One table per ecology faction (`f`). Every creature of that family rolls it with its own band's chances.

| Family (examples) | R | VR | UR |
|---|---|---|---|
| Undead (skeletons, zombies, liches, knights) | Vigil candles (K `sr_candles`), Ash urn of an unknown lord (K `sr_urn`), Wreath that never wilts (K `sr_wreath`), bone white cloth (T) | Hooded mourner statue (K `sr_mourner`), Pale ghostly cloak (T) | **Spectral cloak** (T, half see-through, matches the spectral horse) |
| Daemons (bound daemon, daemon) | Scorched sigil stone (K `wh_sigil`), pitch black cloth (T) | Starless robe (T, black with a violet sheen) | **Emberlit cloak** (T + glow effect, edge smoulders) |
| Giants (troll, ettin, ogre, cyclops) | Giant's knucklebones (N), Troll-hide rug (T of `kp_rug`) | Ettin's two-faced trophy (N) | Cyclops' great eye in a jar (N, ogre/cyclops only: band D) |
| Orcs | Orcish war paint pot (N icon only, deco), ember red cloth (T) | Orc-skull mask (B) | Bone-crowned war banner (N) |
| Predators (wolves, cougar, alligator, serpent) | Wolf-pelt rug (T), frost blue / shadow black cloth (T) | Wolf-pelt mantle (B) | Mantle of the white wolf (B, pale ghostly) |
| Wildlife (deer, bears, boar, hart) | Pale hide rug (T), mounted antlers (N) | Great hart's crown of antlers (N) | Golden boar figurine (N, grizzly only: band C) |
| Arachnids | Web-hung candelabra (T of `kp_candelabra`), spider-silk bolt (N icon) | Spider-silk cloak (T, silvered) | Widow's veil (B, dread spider only) |
| Elementals and constructs | Frost crystals / ember crystals (T of `hd_crystals`) | Living-stone gargoyle statue (T of `kp_statue`) | Heart of the earth, a glowing geode (N, gives light) |
| Harpies | Harpy-feather fan (N icon, deco) | Feathered cap (B) | — (diff ≤ 70: band B, UR via the table below only if a stronger harpy is added) |
| Lizardfolk | Swamp totem (N) | Swamp-hide mantle (B) | — |
| Vermin (rat, ratman) | sickly green cloth (T) | Ratman's trinket hoard (K `gm_hoard_small`) | Crown of the rat king (N, ratman only: band B) |
| Oozes (slime) | Jar of living slime (N icon) | — | — |
| Crimson Tithe (human cultists) | Cult candles (K `wh_candles`), Tithe idol (K `wh_idol`) | Robe of the blood moon (T) | Emberlit robe of the high priest (T + glow) |

### 4.2 Regions (different places, different drops)

Every wild kill of diff 30 or more inside a region (the nearest town shrine's land, as `src/wilds.js` already measures) rolls that
region's table once, after its family table missed: R 1 in 800, VR 1 in 10,000, no UR. Each region gets pieces in its own character,
and its watch colours as a cloak no tailor can dye (the guards' regional colours, `SF.WARDROBE` factions):

| Region | R | VR |
|---|---|---|
| Crownlands (Abeerdoom) | Lion statue (K `td_statue_lion`), Knight statue (K `td_statue_knight`), Sundial (K `td_sundial`) | Display armour of the old guard (K `td_armor_royal`), Crown watch cloak (T) |
| Vespar (river trade) | Flower cart (K `td_flower_cart`), Washing line (K `td_washing_line`), Wild beehive (K `td_beehives`) | Garden fountain (K `td_fountain`), Vespar watch cloak (T) |
| Mynoc (mining) | Canary cage (K `hd_cage`), Pick rack (K `hd_pick_rack`), Old winch (K `hd_winch`) | Singing stalagmite (K `hd_stalagmites`, hums when clicked), Mynoc watch cloak (T) |
| Brackenwold (forest coast) | Ever-blossom tree (K `td_tree_blossom`), Cypress in a tub (K `td_tree_cypress`) | Huntsman's cloak (T), Brackenwold watch cloak (T) |
| Moonglen (college) | College candelabra (K `kp_candelabra`), Star chart (N) | Scholar's orrery (N), Moonglen watch cloak (T) |
| Saltmarsh Quay and Ashfen | Drowned fisher's net (K `sb_net`), Pearl-shell heap (K `sb_shells`), The stocks (K `td_stocks`) | Ashfen rebel's hood (B), Saltmarsh watch cloak (T) |
| Southwatch | Watch obelisk (K `td_obelisk`), Chain display armour (K `td_armor_chain`) | Southwatch watch cloak (T) |

### 4.3 Human NPCs (they wear clothes, so they drop clothes)

| Who | R | VR | UR |
|---|---|---|---|
| Footpads (diff 38) | pitch black or bone white shirt / trousers (T) | Cutpurse's bandana (B) | never (band A) |
| Bandits and smugglers (diff 55) | Smuggler's oilskin cloak (T, deep tide), rare-hued sash (B, stage 6; until then a cloak) | Highwayman's half-mask (B), silvered or blood moon cloth (T) | The cutpurse king's purse (N deco: an overflowing purse, holds no gold) |
| Ashfen outlaws (camp) | Ashfen camp lantern (K `td_lantern` tint) | Ashfen rebel's hood (B) | — |
| Crimson Tithe | see §4.1 | | |
| Townsfolk, keepers, guards, adventurers | **never** (stealing or killing townsfolk must not become a rare farm) | | |

### 4.4 Dungeons: deeper is rarer

Inside a dungeon, kills roll their family table plus the **dungeon's own pool** (its SBX-9 rares and the new pieces below), and the
chance grows with depth (the dungeon rule "every level down is harder"): first level R 1 in 600, middle levels R 1 in 300 and VR 1 in
5,000, deepest level before the boss R 1 in 200, VR 1 in 2,500, UR 1 in 40,000.

| Dungeon (boss) | R (existing SBX-9 + new) | VR (boss and deepest level) | UR (boss, 0.4 %) |
|---|---|---|---|
| Sunken Bell (Bellkeeper) | Drowned chapel bell, Brine-green lantern, Sea-worn anchor (SBX-9); Leviathan rib (K `sb_ribs`) | Cloak of the drowned (T, deep tide with a wet sheen) | Bell of the deep (N or T of `sb_bell`, rings softly when clicked) |
| Liar's Keep (False King) | Heap of liars' masks, Unfinished chess game, Statue of a nameless herald (SBX-9); Gilt mirror that lies (K `kp_gilt_mirror`) | Banner of a fallen court (K `kp_banner`) | Mantle of the false king (T: gilded hue + the existing crest overlay) |
| Hollowdeep (Hollow Mother) | Deepglow crystals, Glowcap cluster, The last miner's lantern (SBX-9) | Moth-wing mantle (B) | Heart of Hollowdeep (N, glowing crystal that gives light) |
| Gilt Maw (Gilded Wyrm) | Gilded idol, Moneylender's balance, Coiled serpent statue (SBX-9); Shed wyrm skin (K `gm_shed_skin`) | Gilded mantle (T) | Wyrm egg, still warm (K `gm_eggs` + glow) |
| Sorrowstone and crypts (liches) | Ghostlight lamp, Weeping grave angel, Mourning bell (SBX-9); Ossuary shelf (K `sr_ossuary`) | Pale ghostly cloak (T) | Spectral cloak (T) |
| Wyrmhold (Archdaemon) | Empty tithe bowl, Toppled cult obelisk (SBX-9); Cult summoning bell (K `wh_bell`) | Starless robe (T) | Emberlit cloak (T + glow) |
| Blood altars (Thornback, Grudmaw, Cairnking, Mirewarden) | the altar's family table | one altar trophy each (N) | — |

Gore rule: no rare uses a gore piece (heads, hooks, gibbets); where a kit has a `_rg` (Reduced gore) twin the rare is not that piece.

### 4.5 Gathering and skinning

| Source | R | VR | UR |
|---|---|---|---|
| Mining (a vein, rolled per ore found, after the 8x8 bank allows the take) | Geode (T of `hd_crystals`, 4 colours) | Singing stalagmite (shared with Mynoc) | Star-iron meteorite (N, deepest dungeon veins only) |
| Lumberjacking | Heartwood burl (N icon, deco) | Old-forest bonsai (N) | — |
| Fishing (deep water) | Ship in a bottle (N), Pearl-shell heap (shared) | Mounted great fish (N) | Drowned crown (N, wreck chests from bottled letters, level 5) |
| Skinning a **rare-coat animal** (PR #756) | **always** a pelt rug in that coat's colour, of the coat's grade (T of `kp_rug`) | | |

Gathering rolls are R 1 in 1,500 per successful take, VR 1 in 20,000, UR only where marked. The skinning rule turns rare coats into a
second prize: tame it, or skin it for a rug that matches.

### 4.6 Chests and treasure

| Source | R | VR | UR |
|---|---|---|---|
| Dungeon chest, tier 1 | 0.5 % | — | — |
| Dungeon chest, tier 2 (deep levels) | 2 % (as now) | 0.2 % | — |
| Dug treasure, map levels 1–5 | 2, 3, 5, 7, 10 % (as now) | 0, 0.2, 0.5, 1, 2 % | level 5 only: 0.1 % (Starfall cloak) |

The **Starfall cloak** (T + effect: tiny sparks on the cloth at night) is the treasure hunter's ultra, found nowhere else.

### 4.7 Seasons and events

- Hearthwake keeps its two winter rares (SBX-9) and grows by a few each year from the winter kit (420 paintings, `winter-v1`).
- **Year mark (recommended call):** a seasonal rare carries its year in the tooltip ("Hearthwake fir, 2026"). Next winter's is a
  different item to a collector even if the art is the same.
- GM live events (SBX-8) may hand out any rare as a prize; event-only rares can be added for big events (owner's choice per event).

### 4.8 World spawns (the ground-items thread)

The fruit-basket style spawns at set spots in town buildings and dungeons are built in that thread. This plan only asks that each
spot's item gets a tier from §2 (most R, a few VR at hard-to-reach spots), and that a spot's respawn timer is long (hours) so they stay
a prize, not a farm. No other overlap.

## 5. The items, counted

| Kind | Existing | Stage 3 wave (0 credits) | Later (needs art) | Total at full build |
|---|---|---|---|---|
| Decorations (furniture rares) | 19 (SBX-9) | ~45 from the kits (`K`/`T` above: bell, crypt, keep, Gilt Maw, Hollowdeep, tithe, town, cemetery) | ~25 new hero pieces (`N`) | ~90 |
| Rare hues on cloth | 0 | 17 hues × 7 cloth pieces (shirt, trousers, robe, cloak, tabard, cap, gloves) | — | 17 hues |
| Named cloaks and robes (a base piece + hue + overlay + effect) | 0 | 14 (`T`) | +4 new cuts (hood, mantle) | ~18 |
| New garment shapes | 0 | 0 | ~14 (`B`): hood, hooded cloak, fur mantle, moth-wing mantle, wide-brim hat, feathered cap, bandana, half-mask, 3 animal masks, sash, doublet, surcoat | ~14 |
| World spawns | — | (their own thread: 6 new icons, 37 spots) | — | — |

### 5.1 The rare hues (cloth only)

Shared with the rare coats where the name exists, so a set can match:

| Grade | Hues |
|---|---|
| 1 Rare (9) | sickly green, ember red, frost blue, shadow black, dusk violet (all as the coats); pitch black, bone white, deep tide, verdigris |
| 2 Very rare (5) | pale ghostly, gilded (as the coats); silvered, blood moon, starless (black with a violet sheen) |
| 3 Ultra rare (3) | spectral (half see-through, as the horse), emberlit (edge glow, faint flicker), starfall (sparks at night) |

- The piece keeps an item property `rhue` (separate from `dye`). **Dye tubs refuse** a rare-hued piece and wash-out refuses it
  (recommended call: no accidents, and a tub can never copy one). Black and white stay out of `SF.DYE.HUES` for good.
- A rare-hued piece never loses condition from wear (recommended call): it is a display piece first, and a tailor cannot remake it.
  It can still be lost by full loot.
- Effects (alpha, glow, sparks) are drawn by the cloth layer of the world renderer and the paper doll, as the spectral coat's alpha is
  in `bsBlit`. Phones: effects drop to a plain tint at low quality settings.

### 5.2 Prestige extras (cheap, no power)

- **Provenance (recommended call):** a VR or UR carries "Found by <character> in <place>, <date>" and an UR also its realm number
  ("the 3rd ever found"). Set once by the server at the drop, journaled, never editable.
- **Collection book (later, stage 8):** a page in the character's journal listing which rares that character has ever found, with
  the tier counts. Bragging only, no reward.
- **Realm firsts:** the town crier announces the first-ever find of each UR on the realm ("…found the first Spectral cloak of
  Anniabreen!"). Uses the herald system (SBX-7), free.

## 6. Art plan

| Route | What | Cost | When |
|---|---|---|---|
| Existing kit paintings (`K`) | ~45 decorations already painted in `assets/art/envkit/*` and in the game; backpack icons cut by `tools/furniture/make_icons.py` (as SBX-9) | 0 credits, cloud thread | Stage 3 |
| Tints and effects (`T`) | rare hues on the 7 cloth pieces, named cloaks and robes (base cloak/robe + hue + existing `trim`/`crest` overlays + glow/alpha/spark), rugs and crystals recoloured | 0 credits, renderer code | Stages 2 and 5 |
| Blender on the owner's PC (`B`) | ~14 new garment shapes: each needs its HERO3D world layer (male and female, 8 directions, idle/walk/run/attack/cast/die), a paper doll v2 layer and an icon. One batch render on the PC (RTX 4090) through the existing pipeline (`tools/art-pipeline/`, `build_paperdoll_v2.py`) | 0 credits, owner's PC time; waits until Asmax is home | Stage 6 |
| Blender kit or Ludo (`N`) | ~25 hero decorations for VR/UR (orrery, ship in a bottle, wyrm egg glow, rat king's crown, meteorite…) | Blender kit 0 credits (preferred); Ludo ~0.5 credits per 3×3 icon grid, ~4.5 per 3D prop. **Ludo only after the owner approves a priced batch** (the balance was about 11 credits on 12-19) | Stage 7 |

Recommended: everything up to stage 5 ships with 0 Ludo credits. Stage 7 goes to the PC kit first; Ludo only for the few pieces the
owner picks.

## 7. Economy effect

- **Gold supply:** unchanged by the rares themselves (no keeper buys them). More hunting means more ordinary loot gold; the gold
  sink share (25–40 %) is watched by `npm run test:economy` as for any hunting change. Expected effect small, because rares pull
  players toward fighting they already do.
- **Gold moves between players:** rares are the first big player-to-player luxury market. That is the point: hunters earn gold from
  collectors, not from keepers.
- **Sinks that grow with it:** player vendors charge wages (vendor sales of rares feed that sink); houses need lock downs to show
  rares (more and bigger houses, more upkeep); herald adverts (SBX-7) for selling them. All existing, no new price.
- **Sinks of the items themselves:** full loot and corpse decay destroy some; worn cloth rares get lost in PvP. UR supply (~2 a day)
  is far below any level where they flood.
- **Watch:** the server journals every rare drop (`rare.drop` with tier, source, spawner); the conservation harness counts rares like
  any item, so a dupe shows up as a UR count above the journal's. A GM report lists UR drops per week.

## 8. Build order (one PR per stage, each stage tested before the next)

| Stage | What | Art | Model (suggested) | Needs |
|---|---|---|---|---|
| 0 | This plan | — | — | Owner calls in §9 |
| 1 | Tier framework: grades on every rare, tooltip colours, the roll order (§3), difficulty bands, family / region / NPC / dungeon-depth / chest tables as data, dry spawners, Greenhand rule, provenance, `rare.drop` journal, `tools/economy/rares_supply.js` gate. Existing 19 rares tiered; "strong creature" roll folded in. Offline + online | none (existing items only) | Opus medium | — |
| 2 | Rare hues on cloth: `rhue`, the 17 hues, dye tubs refuse, no wear, renderer alpha/glow/sparks on cloth layers and paper doll, icons recoloured; added to the tables | T, 0 credits | Opus medium | Cloak-in-creation fix (other thread) for cloaks to show |
| 3 | Decoration wave 1: ~45 kit paintings as rares, icons cut, placed in the tables | K/T, 0 credits | Sonnet medium | — |
| 4 | Gathering and skinning rares; rare-coat pelt rugs (after PR #756 lands) | K/T, 0 credits | Sonnet medium | #756 merged |
| 5 | Named cloaks and robes (14) from base pieces + hue + overlays + effects; realm-first herald lines | T, 0 credits | Sonnet medium | Stage 2 |
| 6 | Blender garment pack (~14 shapes) on the PC, then wired into the tables | B, 0 credits | art-engineer thread with Remote Control on the PC | Asmax home at the PC |
| 7 | Hero decorations (~25 `N` pieces) | PC kit first, Ludo only if approved | Sonnet + art-producer | Owner yes for any Ludo |
| 8 | Collection book, wiki pages (`/wiki/` prose: only what is in `main`), GM tools (GM spawn tab "Rare item", event prizes) | — | Sonnet medium | — |

Launch note: the launch plan freezes new continents, cities, dungeons and professions, not items. Stages 1–3 are small, code-only and
safe before launch; stages 6–7 depend on the owner's PC and can land after.

## 9. Owner calls

Taken as recommended for this draft (Asmax was asleep); each can be changed before stage 1 starts:

1. **Rates** (§3.1, §3.3): R about one per 3 h of fighting, VR one per ~35 h, UR one per ~700 h; a few of each UR item per month on
   the realm.
2. **Greenhand rolls R only**; VR and UR open when the standing ends.
3. **Dry spawner**: a spawner that gave a VR or UR gives none for 2 h.
4. **No UR from weak creatures** (difficulty under 40).
5. **Rare hues cannot be dyed or washed out**, and black and white stay rare-only.
6. **Rare garments never wear out** and protect exactly like their plain counterpart.
7. **Provenance line** ("Found by …") on VR and UR, realm number on UR, crier announces each UR's first find.
8. **Townsfolk, keepers and guards never drop rares.**
9. **Year mark on seasonal rares.**
10. **0 Ludo credits** through stage 5; stage 7 Ludo only with a priced yes.

Still open (need Asmax):

- A. Should rares be protected from full loot in any way (for example a house-only "keepsake" state)? Recommended: **no**, full loot
  is the point.
- B. Should a **collection book** give anything at all (a title, a cosmetic)? Recommended: a title only, no stat.
- C. Matching sets: spectral cloak + spectral horse — fine to share names and look? Recommended: yes.
- D. When to start: stage 1 now (before launch), or after launch? Recommended: stages 1–3 now, they are small and code-only.
- E. Item names: a lore pass (lore bible tone) before stage 3, or ship the draft names?

## 10. Streszczenie po polsku (dla Asmaxa)

- **Trzy poziomy:** rare (ok. 1 na 3 godziny walki), very rare (ok. 1 na 35 godzin), ultra rare (ok. 1 na 700 godzin; kilka sztuk
  danego przedmiotu na miesiąc na cały serwer). Żaden rare nie daje mocy: zero statystyk, zero "luck". Kupcy ich nie kupują, więc nie
  drukują złota; są warte tyle, ile zapłaci inny gracz. Full loot działa normalnie.
- **Różne źródła, różne dropy:** każda rodzina potworów ma swoją tabelę (nieumarli, demony, olbrzymy, orki, wilki, pająki…), każdy
  region swoją (Crownlands, Vespar, Mynoc, Brackenwold, Moonglen, Saltmarsh/Ashfen, Southwatch, w tym peleryny w barwach straży),
  ludzie (bandyci, przemytnicy, outlaws, kult) dropią ubrania, w lochach im głębiej tym rzadsze, bossowie mają własne very rare i
  ultra rare. Do tego górnictwo, drwalstwo, ryby i skórowanie (rzadkie futro → dywanik w tym kolorze), skrzynie i mapy skarbów.
- **Co:** ok. 90 dekoracji do domu (45 od razu z istniejących grafik, 0 kredytów), 17 rzadkich kolorów materiału (czerń, biel,
  srebrny, złoty, spektralny półprzezroczysty jak koń itd., farbiarka ich nie zrobi), ok. 18 nazwanych peleryn i szat (Peleryna
  Utopionych, Peleryna Żaru, Peleryna Spektralna, Peleryna Spadających Gwiazd z map skarbów) i ok. 14 nowych krojów ubrań (kaptur,
  futrzana narzutka, kapelusze, maski, szarfa) z Blendera na Twoim PC.
- **Ekonomia:** złoto przechodzi między graczami (łowcy zarabiają na kolekcjonerach), rośnie popyt na domy i vendorów (istniejące
  podatki/utrzymanie), full loot i rozkład zwłok usuwają część rare'ów. Każdy drop jest w dzienniku serwera (wykrywanie dupów).
- **Kolejność:** 1) system poziomów i tabel, 2) rzadkie kolory, 3) 45 dekoracji, 4) zbieractwo i futra, 5) peleryny, 6) nowe kroje
  ubrań na PC, 7) nowe grafiki ozdób, 8) księga kolekcji, wiki, narzędzia GM. Etapy 1–5 bez kredytów Ludo.
- **Decyzje wzięte domyślnie** i **pytania otwarte**: sekcja 9.

## 11. Stages 1, 2, 3 and 5 as built (on since 2026-12-23)

`SF.RARES.DROPS` in `src/furniture.js`, one table for the game and the server. `ON` is true since 2026-12-23 (Asmax's yes). If it is
set false, every kill, chest and hoard rolls `SF.RARES.CH` again, with the same dice in the same order (`tests/server/unit/raredrops.test.ts`).

- **One source, one find.** A source is a short list of steps (family, then dungeon depth or region, then season). The first hit ends the
  roll. A dug hoard gives one find at most, not one for its chest and one for its map. A tier with nothing in its pool gives the tier below.
- **Decided once.** `DROPS.offer(source, ctx, rng)` returns the decision as plain data, an empty one too: save it with the place, and make
  the item with `DROPS.take(offer)` once. It returns null while the roll is off; save nothing then. Kills and chests roll as they open.
- **Whose find, and where.** `ctx.who` is `'player'` (their pets too), `'greenhand'` (plain rares only) or empty (nothing). `ctx.x, y` gives
  the dungeon and depth, or the region of the nearest shrine (`DROPS.place`).
- **The finds.** `SF.RARES.MORE`: 54 decorations from paintings the kits already had, 0 Ludo, icons in pack v1.0.14. Each comes from one
  dungeon, family or region; a dungeon's rares and very rares also turn up in chests, hoards and on strong creatures. None is in a live pool.
- **The cloth colours (stage 2).** `DROPS.HUES`: 14 colours no dye tub holds, nine rare and five very rare. `DROPS.CLOTHS` puts them on plain
  clothes, 102 finds in all, each from one or two kinds of place. A find `cloak~bone` is an ordinary cloak with the props `rhue`, `dye` and
  `nodye`: the plain piece's protection, no wear, and no tub, wash, oath or merchant takes it. A stored row with a made-up colour is refused.
- **Named cloaks (stage 5).** `DROPS.CLOAKS`: 44 back capes with a name, a cloth colour and a hem of their own, 25 ultra rare and 19 very
  rare. An ultra also has an effect: a smouldering hem, sparks, or cloth you can see through (`src/cape.js`). On other people, the paper doll
  and the icon it stands still. A find is `cape~id`, kept by the same rules as the coloured cloths. Every ultra has one source, but the emberlit
  cloak (Wyrmhold and daemons) and the four of chests, hoards and strong creatures. Each region has an old watch cloak. Hoods and robes are
  not made: their sheets hold the whole body, so a hem or see-through cloth would take the wearer with it.
- **The clothing bless deed.** One very rare that is used, not shown (`SF.BLESS`, `docs/design/BLESS_DEED.md`), in three pools: `ANY`, criminals and the Tithe.
- **Changing it.** `BANDS`, `BOSS`, `DEPTH`, `REGION`, `CHEST`, `TMAP` and `CAMP` hold the chances; a row of `MORE` holds a find's tier and
  place. Then run `node tools/economy/rares_supply.js`.

Changed from the plan: a boss's ultra is 0.1 %, not 0.4 % (at 0.4 % each boss's own would come 9 to 17 times a month). Not made, because
they need tinting or new art: the rugs, crystals, webbed candelabra, gargoyle and Ashfen lantern. The scorched sigil was left out for its
pentagram. Filled in from other paintings: 17 pieces such as the drowned altar, the serpent's seat and the wishing well.

**The gate** counts the realm's supply exactly from the world export. It fails if a tier leaves its §3.3 band or a pool holds gold, gear
or anything with a stat, recipe or price. Since `ON` is true its other limits are failures too.

### What the gate says about these odds

| Finding | Number |
|---|---|
| One player's fighting | rare per 2.9 h, very rare per 35 h, ultra per 714 h, as planned |
| Plain rares | every one under its limit of 400 a month |
| Very rares | every one under its limit of 60 a month; the most common comes under 50 times |
| Ultras | 0.5 to 4.3 a month each, under the limit of 5 |
| Rolls with nothing of their tier to give | none |
| Hearthwake's live roll, for comparison | about 730 winter rares a day at the plan's 115,200 kills a day |

The realm's size, kills and chest counts are guesses (`REALM` in the tool). The limits of 400 and 60 a month for rare and very rare are
twice §3.3's estimates; only the ultra's 5 comes from the plan.

### What a find does as it drops

Built 2026-12-23, idle if `ON` is false (`server/src/world/rarefinds.ts`; offline `rareFound` in `src/game.js`).

- **Dry spawners.** After a very rare or ultra find the creature's spawner gives neither for 2 hours, and half the rares for 30 minutes. This is
  kept in memory only: a restart, or reloading the offline game, makes every spawner fresh.
- **Found by.** A very rare or ultra item carries `found` { by, at, on, no }, written once at the drop: "Found by Mira in Wyrmhold, 23 December
  2026. The 3rd ever found." The place is the dungeon, or the wilds near the closest town. `no` is an ultra's number on the realm, online only.
  No command writes it, and a character's stored item with a made-up line is refused.
- **Journal.** Each find is a row `rare.drop`: find, tier, source, spawner, creature, place, finder. The realm numbers are counted back from
  these rows at boot, so a find lost in a crash does not use up its number. Ultras per week: count the rows with `tier` 3.
- **Colours.** Orange, violet and a softly shimmering gold on the item's name, with the tier in words under it. The rares that are live today
  show "Rare" too.
- **Wiki.** `rare-finds.html` is written from these tables and would mark itself "coming soon" if `ON` were false.

### Left open when it went on

1. A camp's chance and pool, budgeted in the gate. Not needed for the rest: a camp gives nothing until it has one.
2. A cap on the walking figure is drawn undyed, whatever its colour (the paper doll shows it right). Any dyed cap has this today.

### To switch it off again

Set `ON: false` in `DROPS` (`src/furniture.js`) and rebuild as for any change to `src/`; finds already made stay. Two checks say on purpose that it ships on and
change with it: the first test of `tests/server/unit/raredrops.test.ts`, and in `tests/housing-smoke/rares.py` the `shipped` check.

### Asmax decides

- **Boss ultras** at 0.1 %, taken for now.
- **Hearthwake's 0.8 %.** It is live and generous beside everything here. Left as it is this winter; recommended lower for the next.
- **Camps.** What chance a wild camp's find gets. It is 0 until then.
- **The tiers and rates themselves** (§9), and the draft names.
