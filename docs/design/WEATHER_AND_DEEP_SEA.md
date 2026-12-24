# Weather and deep-sea fishing (UOR-9a, UOR-6d)

Two era features from the Renaissance plan (`UOR_AUDIT_AND_PLAN.md` rows UOR-9a and UOR-6d), offline and online in one change.
UO in spirit, our own names. Owner brief (12-11, via the coordinator): weather is atmosphere (visibility and mood, no harsh
penalties), cheap on phones with an Options toggle, the same sky for everyone online; deep-sea fishing yields deep-sea fish, rare
catches, bottled letters that lead to sunken treasure through the treasure map system, and a sea serpent chance.

## 1. Weather

Rules: `shared/weather.js` (`SF_WEATHER`), pure, shared by the page and the server. Drawing and sound: `src/weather.js`.

- **Regional and seeded.** The world is cut into 240-tile cells (the cut is warped a little so borders wander). Each cell draws its
  weather for each *front* (15 minutes of real time) from a hash of the cell and the front number, weighted by climate. Same time and
  place, same weather, on every page and on the server, with nothing sent. Online the welcome carries the server's wall clock
  (`welcome.weather.now`), so a page with a wrong clock still agrees (`wxSync`).
- **Kinds:** clear, cloud, rain, storm, fog, snow. Climates: north (`y < 330`: snow now and then), Saltmarsh (fog), south (drier),
  temperate. A front fades in and out over 90 s unless its neighbour is the same kind.
- **Lightning** in a storm: one possible strike per cell every 12 s, from the same hash, so everyone in a storm sees the flash at the
  same moment; thunder follows 0.5–2.7 s later.
- **No weather** in dungeon levels or upstairs (sealed pockets). Under a roof: no rain on screen, sound damped.
- **Drawing** (`src/weather-fx.js`; every picture is painted in code, once, so there are no art files):
  - on the ground, under everything that stands (`wxGround`, from `render()`): wet ground, puddles with drop rings (they gather in
    low spots, fill in about 20 s of rain and dry in a minute and a half), settled snow (thinner on paths, painted into a cached
    layer and laid down as one picture), grass tufts that lean with the gusts;
  - trees, shrubs and reeds lean a few pixels, more in a storm (`wxSway`, from `envDraw`; drawn as three straight bands);
  - over the lit scene (`wxDraw`): lamp reflections on wet ground at night, rain in two depths, soft snowflakes in three, drifting
    fog that stays thin round your own character (put together at a quarter size), a forked bolt with a double flash, torn leaves.
  - Under a roof there is no rain or snow on screen. Plants stop moving while frames run long. Automated browsers keep still plants
    unless the address has `?weather=`.
- **Sound**: rain bed, wind and thunder on the sound pack's ambience bus (`SFXA.audioGraph()`): the pack's recorded takes, with
  filtered noise where a take is missing. The wind follows the same gust curve as the plants (`wxGust`), and under a roof the rain
  is muffled. No Ludo credits. The ambience system (PR #409) can read `WX.here` (`{ kind, i }` or null) for its own beds.
- **Options → Weather**: Full / Light (fewer drops, still plants, no reflections or flashes: easier on phones and on eyes) / Off (clear and quiet). Stored with
  the other device settings, online too. `?weather=rain|storm|fog|snow|cloud|clear` forces it for screenshots and tests.
- **Rules it touches:** deep-sea fishing (a storm doubles the serpent chance and washes up more letters) and campfires (SBX-13,
  below). No damage, slowing or sight limit.
- **Rain on campfires (SBX-13, 2026-12-14):** `SF_WEATHER.douseStep` / `DOUSE_S` (20 s) / `TOO_WET` / `DOUSED`. Where it is wet
  (`wet()`: rain or a storm at strength .3 or more) kindling will not catch, and none is spent. A burning campfire that the rain
  reaches goes out after 20 s of it; a shower that passes sooner spares it. Fog, cloud and snow do nothing. Offline: `campWet` and
  `campTick` in `src/game.js`; online: `World.campWet` / `campStep` / `lightKindling` (the wall clock, as for fishing), the lighter
  hears `gather { k: 'camp', ph: 'doused' }`. No roof check either side: the rule is about the open sky, and upper floors and
  dungeon levels have no weather.
- **Dark nights (SBX-13):** Options → Nights, Classic / Dark (default) / Darkest (`nightLook`, `nightEye` in `src/weather.js`,
  used by `drawLight` in `src/living.js`). Only the drawn overlay deepens (Dark: night at most .84 and bluer; Darkest .9;
  dungeons .86 / .9); `SIM.lightAt`, which creatures and the server use, is unchanged. The patch round your own character is a
  smooth falloff that only thins the dark (it used to clear it fully inside a hard rim, which showed as a flat bright-green disc
  of grass at night and dusk); Night Sight widens it. Lamp and fire holes fall off smoothly too, and a burning campfire (a
  `camp` station, offline and online) is a light. `?nights=classic|dark|darkest` forces it; automated browsers get Classic unless
  they ask, so pixel checks keep their numbers. Cost: one more cached sprite, no per-frame gradients.
- **Hearthwake** (PR #411) draws its own town snow in its window; weather snow is separate and only in the cold north.

## 2. Deep-sea fishing

Rules: `shared/deepsea.js` (`SF_DEEPSEA`). Game: `src/deepsea.js` and two hooks in `game.js finishGather`. Server:
`server/src/world/gather.ts` (`spotAt`, `deepCatch`) and `world.ts` (`seaOf`, `deepAfter`, `seaSerpent`).

- **Deep water** is a water tile with no land within 4 tiles. Casting there (rod, 8 m reach) is *Deep-sea fishing*: the third
  fishing grade's difficulty (`SF.NODE_TIER_DIFF[2]`), so it teaches higher Fishing. Ships (UOR-6, PRs #403/#405) carry an angler
  over it; until they land, headlands, pier ends and ferries reach it.
- **Catch** after a good cast (`roll`): grey sea cod, silverjack, blackwater eel (by weight; better anglers find more eel and
  silverjack); a **crownscale** 1 % from Fishing 70 (sells 150); a **bottled letter** 2 % from Fishing 40 (+1 % in a storm); from
  Fishing 50, outside town ground, a **serpent** 2 % (×2 in a storm) that comes ashore after the angler. New cooking recipe: any deep
  fish → 2 grilled sea steaks (Cooking 20).
- **Bottled letter** (`sosnote { level, seed, tx, ty }`): its level from the angler's Fishing (1 below 60, 2 from 60, 3 from 75, 4
  from 90, 5 half the time at 100). Its wreck is deep water with standable, unprotected ground within 7 tiles (so it can be fished
  from land), away from the dungeon pockets and the upper floors' sea, decided by the letter's own seed. **Read** shows the letter
  and pins the wreck on the map (no skill needed, as the era's messages).
- **The wreck**: a good deep cast within 6 tiles of a letter's spot hauls the chest 20 % + 0.2 % per Fishing point. The chest comes
  ashore on the nearest free ground beside the angler (within 2 tiles) as a **dug treasure chest** of the letter's level: same tier,
  trap, loot and decay as treasure maps (`treasureLoot`), kept through a reload or restart by the treasure system. A level 3+ wreck
  brings a serpent (not on town ground). The letter is spent. No ground beside you: the chest slips away and the letter is kept.
- **Serpent**: the existing giant serpent (no new creature art), online through a `tm:giant_serpent` spawner that never fills by itself.
  Never on town ground; never below Fishing 50, so new players at the starter shores never meet it.

## 3. Online (server authority)

- Every deep cast is decided by the server with its own stream: `gather.ts deepCatch` changes the pack inside the stroke's command
  (all or nothing); the journal row (`gather.fishing`) lists what came and the spent letter (`from`, with its sid) and says
  `detail.deep`. The world places the wreck's chest and the serpent after the command (`deepAfter`), telling the realm
  `combat { k: 'treasure', … }` as a dug chest does.
- The stroke message carries `deep: { k: 'fish' | 'rare' | 'bottle' | 'serpent' | 'calm' | 'wreck' | 'lost', … }`; the page only
  words it (`dsOnlineNews`). The storm check uses the server's wall clock (`world.wallNow`).
- Data: `server/data/population.json` gains the `tm:giant_serpent` spawner, `economy.json` the new prices (re-exported with
  `tools/export-world.py`).

## 4. Tests

`tests/world-smoke/weather_sea.py` (browser, in the world-smoke list) and `tests/server/unit/deepsea.test.ts` (server).
SBX-13: `tests/world-smoke/night_rain.py` (browser: nights, the soft patch, rain on campfires) and the SBX-13 cases in
`tests/server/unit/camping.test.ts` (server: douse, short shower, refused kindling, the pure rule).
