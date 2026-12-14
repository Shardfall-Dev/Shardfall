# Abeerdoom: the royal capital plan (v0.86, phase 1; building table updated for the shapes masterplan)

Abeerdoom is the royal capital of Anniabreen and the town every new character starts in. It plays the part of the classic
two-bank capital: the same geography, routes and experience, with Shardfall's own names, buildings and art. Nothing here
copies classic artwork or names. The data is `AB_PLAN` in `src/abeerdoom.js` (global world coordinates, the one source of
truth); `genAbeerdoom` builds it, and `tests/abeerdoom-smoke/run.py` checks the built game against it.

Overhead map, drawn from the real world grid of a build:
`python3 tools/abeerdoom/render_map.py Shardfall_v0.86.html city.png` (`--wide` draws the Crownlands instead).

## Where it is: the Crownlands

The owner asked for the world to grow west rather than squeeze a capital onto the old map. The world grid (2620 × 1520 tiles)
already held open sea west of the old mainland and south of the Saltmarsh isle, so the new land is raised there: about
346,000 tiles of new country, **the Crownlands**, roughly x 44–935, y 644–1288. Because the grid frame does not change,
**no saved position moves** and there is no save format change.

- The Crownlands join the old mainland north of **Bracken Sound**; Brackenwold stays an island with its own landing.
- The **East Road** runs from Abeerdoom's East Gate to the Brackenwold landing, where it meets the old forest road.
- The **West Road** leaves by the West Gate and West Bridge and runs to **Westwatch**, an old tower in the Kingswood.
- The **royal packet** sails from the Royal Docks to Vespar; the **Abeerdoom moongate** stands outside the East Gate.
- New land is left out of the shared creature stream (`ecoGenerate`) and stocked afterwards from its own stream
  (`abEcoGenerate`, seed 2072), so every old spawn stays exactly where it was.

## Reference: the classic capital, landmark by landmark

The reference is the owner's map of the classic capital (the online PDF of the city map could not be fetched from this
environment). Positions are relative; distances in Abeerdoom are Shardfall's own and sized for the game's walking speed.

| Classic landmark | Position and neighbours in the classic city | Abeerdoom equivalent | Route kept |
|---|---|---|---|
| The king's moated castle | West side of the city, behind a moat, gate facing the town | **Royal Castle**: moat, Royal drawbridge, gatehouse, courtyard, Great Hall, throne | Bank → castle lane → green → drawbridge → courtyard → throne |
| The western bank | On the busy central square, a short walk from the castle gate | **West Bank** on **Exchange Square** | Starting spot → bank in under a minute |
| The eastern bank | Across the river in the eastern neighbourhood | **East Bank** on East Row | Bank to bank over the principal bridge |
| The river and its bridges | Runs north → south through the city into the harbour, several crossings | **River Abbe**, North, Crown, Exchange and Dock Bridges | Cross by one bridge, come back by another |
| The music conservatory | Northern part of the city | **Abeerdoom Conservatory** in the Lute Quarter | North road from the square |
| The rival lord's walled estate | Small fortified castle in the north | **Greymantle Hold**: walled, moated, its own drawbridge | North road → drawbridge |
| The cemetery | Outside the north-west corner | **Abeerdoom Cemetery**: unguarded, undead | North road → cemetery path |
| The docks | South and south-west waterfront | **Royal Docks**: piers, customs, warehouses, shipwright, taverns | Dock → customs → warehouse → market |
| The west bridge by the stables | The way out west, over water, beside the stables | **West Bridge** over the Kingsditch, beside **the King's Mews** | Square → Quay Street → West Gate → West Road |
| The east road out | Leaves the eastern side towards the rest of the realm | **East Gate** and the East Road to the Brackenwold landing | Arrival from the mainland |
| Healers, mages, smiths, inns | Spread across both banks | House of the White Hand, Mercy House, the Azure Spire, Kingsforge, five inns | Each within a short walk of a bank |

### Design choices

- The owner corrected the brief: the exit by the stables is on the **west** side. The West Bridge crosses the Kingsditch (the
  channel that drains the royal moat into the harbour), next to the King's Mews.
- The castle sits on the west bank of the river, as in the reference; the West Bank and Exchange Square are its town square.
- Greymantle Hold is a walled shell for now (phase 3 gives it people).
- Streets are cobblestone throughout ("Cobblestone 4ever", owner, 2026-11-29); only the cemetery path is dirt.

## River crossings and routes

River bridges are stone decks with parapets; the two moat crossings are timber drawbridges and are not river bridges.

| Crossing | Kind | Deck (x0, y0, x1, y1) | Carries |
|---|---|---|---|
| North Bridge | river, stone | 490, 865, 518, 868 | the north road: Lute Quarter and Greymantle Hold ↔ east bank |
| Crown Bridge | river, stone | 468, 988, 494, 991 | Hall of Lanterns → Crown Road → the castle gate |
| Exchange Bridge | river, stone (principal, wide) | 468, 1045, 496, 1050 | West Bank and Exchange Square ↔ East Row and East Bank |
| Dock Bridge | river mouth, stone | 470, 1110, 498, 1113 | Royal Docks ↔ East Quay |
| West Bridge | Kingsditch, stone | 308, 1110, 325, 1113 | the way out west, beside the King's Mews |
| Royal drawbridge | moat, timber | 378, 988, 384, 992 | Crown Green → gatehouse |
| Greymantle drawbridge | moat, timber | 462, 859, 465, 864 | north road → Greymantle Hold |

### Acceptance walks (real joystick, full stick, no sprint; v0.86 build)

| Walk | Route | Time |
|---|---|---|
| arrival | East Road → East Gate → Exchange Bridge → West Bank counter | 79 s |
| banks | West Bank → Exchange Bridge → East Bank | 31 s |
| return | East Bank → Bell Street → Crown Bridge → Guild Street market (a different bridge, no water walking) | 44 s |
| king | West Bank → Castle Lane → Crown Green → drawbridge → courtyard → throne | 25 s |
| cargo | Dock → Customs House → King's Warehouse → Exchange Square market | 39 s |

## Districts

Exchange Square (West Bank, the shrine, the herald), Guild Street and Crown Road (the trades), the Royal Castle, the Lute
Quarter (north), East Abeerdoom (East Bank, temple, mage, healers), the Royal Docks and the West Gate.

## Buildings and services

49 establishments and 45 homes. Since the building-shapes stages (v0.140 to v0.150) a building runs either way and its door can be on any wall: “/” buildings (turned, ridge along y) are deeper than wide, a gable door sits on a short end wall, and an L has a wing with or without its own door. How the city uses this is in [the shapes masterplan](abeerdoom-urban-masterplan/MASTERPLAN.md#10-building-shapes-orientation-l-shapes-and-door-sides). The table is generated from `AB_PLAN` as built (v0.150 plus this change).

| # | Name | District | Footprint (x, y, w×d) | Door | Shape | Build | Service | Keepers |
|---|---|---|---|---|---|---|---|---|
| 1 | Great Hall of Abeerdoom | Royal Castle | 298, 946, 30×18 | S | runs NW–SE (“\”) | stone | throne room: audience with the king | Chamberlain Aldric Vane; Lord Scottish |
| 2 | Council Chamber and Royal Library | Royal Castle | 266, 950, 22×10 | S | runs NW–SE (“\”) | stone | library and council | Archivist Benedek Rhee |
| 3 | Royal Barracks | Royal Castle | 338, 948, 26×10 | S | runs NW–SE (“\”) | stone | barracks: arms trainer | Sergeant-at-arms Roderic Hale |
| 4 | Castle Kitchens | Royal Castle | 268, 1022, 16×8 | S | runs NW–SE (“\”) | stone | castle kitchens | — |
| 5 | Castle Stores | Royal Castle | 290, 1022, 14×8 | S | runs NW–SE (“\”) | stone | castle stores | — |
| 6 | Greymantle Hold | Lute Quarter | 452, 812, 18×8 | S | runs NW–SE (“\”) | stone | walled estate | — |
| 7 | The Lute & Laurel | Lute Quarter | 420, 874, 12×6 | N | runs NW–SE (“\”), L (wing with its own door W) | whitewash | inn: rest, food, rumours | — |
| 8 | Abeerdoom Conservatory | Lute Quarter | 394, 896, 16×10 | S | runs NW–SE (“\”) | stone | music conservatory | — |
| 9 | Yew & Fletch | Lute Quarter | 422, 894, 6×12 | S (gable) | runs SW–NE (“/”) | timber | shop | Ewart Yarrow, bowyer |
| 10 | Weft & Warp | Lute Quarter | 434, 898, 10×8 | S | runs NW–SE (“\”) | timber | shop | Lisbet Thorne, clothier |
| 11 | Hall of the Free Guilds | Lute Quarter | 448, 896, 16×10 | S | runs NW–SE (“\”) | stone | guildhall | — |
| 12 | House of the White Hand | Lute Quarter | 422, 916, 6×10 | N (gable) | runs SW–NE (“/”) | stone | healer: resurrection and healing | Brother Cael, healer |
| 13 | Oakheart Joinery | Guild Street | 420, 928, 10×8 | S | runs NW–SE (“\”) | timber | workshop / storehouse | Edwin Hartwood, joiner |
| 14 | Hidewater Tannery | Guild Street | 434, 928, 10×8 | S, open front | runs NW–SE (“\”) | timber | workshop / storehouse | Brisk Morrow, tanner |
| 15 | The Crown Office | Guild Street | 390, 948, 20×10 | E (gable) | runs NW–SE (“\”) | stone | civic hall | Osric Ashby, Crown Office clerk |
| 16 | Kingsforge | Guild Street | 420, 944, 12×6 | N, open front | runs NW–SE (“\”) | stone | forge and anvil (crafting station) | — |
| 17 | Steelward Armoury | Guild Street | 437, 944, 6×10 | N (gable) | runs SW–NE (“/”) | stone | shop | — |
| 18 | The Drawbridge | Guild Street | 446, 974, 16×10 | S | runs NW–SE (“\”) | timber | inn: rest, food, rumours | — |
| 19 | Royal Mint | Guild Street | 446, 996, 14×8 | N | runs NW–SE (“\”) | stone | civic hall | — |
| 20 | West Bank | Exchange Square | 392, 1021, 16×10 | S | runs NW–SE (“\”) | stone | shared bank (one ledger for the realm) | Aldous Penwright, West Bank banker; Wynne Reed, West Bank clerk |
| 21 | The Silver Stag | Exchange Square | 423, 1021, 6×10 | S (gable) | runs SW–NE (“/”) | stone | shop | Mireille Dask, jeweller |
| 22 | Brightwater Provisions | Exchange Square | 436, 1019, 6×12 | S (gable) | runs SW–NE (“/”) | timber | shop | Hal Brightwater, provisioner |
| 23 | The King’s Rest | Exchange Square | 390, 1066, 14×8 | N | runs NW–SE (“\”), L (wing with its own door S) | darktimber | inn: rest, food, rumours | — |
| 24 | Exchange Hall | Exchange Square | 422, 1066, 12×8 | N | runs NW–SE (“\”) | stone | shop | — |
| 25 | King’s Warehouse | Royal Docks | 326, 1096, 16×10 | S | runs NW–SE (“\”) | stone | workshop / storehouse | — |
| 26 | Kingsway Shipwrights | Royal Docks | 346, 1096, 16×10 | S, open front | runs NW–SE (“\”) | timber | workshop / storehouse | Bram Keelson, shipwright |
| 27 | Customs Warehouse | Royal Docks | 366, 1096, 14×10 | S | runs NW–SE (“\”) | stone | workshop / storehouse | — |
| 28 | Customs House | Royal Docks | 388, 1094, 14×12 | S | runs NW–SE (“\”) | stone | civic hall | Customs-reeve Helga Marr |
| 29 | The Gull & Anchor | Royal Docks | 422, 1096, 14×10 | S | runs NW–SE (“\”) | timber | inn: rest, food, rumours | — |
| 30 | Saltrope Chandlery | Royal Docks | 440, 1098, 10×8 | S | runs NW–SE (“\”) | timber | shop | Silas Saltrope, chandler |
| 31 | The Silver Net | Royal Docks | 454, 1100, 10×6 | S | runs NW–SE (“\”) | timber | shop | Old Brine Tess, fishmonger |
| 32 | The King’s Mews | West Gate | 284, 1094, 14×6 | S, open front | runs NW–SE (“\”) | timber | stable | Rolf Tanager, stablemaster |
| 33 | The Lantern Gate | East Abeerdoom | 556, 872, 14×8 | N | runs NW–SE (“\”) | timber | inn: rest, food, rumours | — |
| 34 | The Gilded Needle | East Abeerdoom | 508, 974, 6×12 | S (gable) | runs SW–NE (“/”) | timber | shop | Corisande Gale, tailor |
| 35 | Hall of Lanterns | East Abeerdoom | 556, 966, 22×20 | S | runs NW–SE (“\”) | stone | temple | Mother Hildreth, Hall of Lanterns |
| 36 | The Azure Spire | East Abeerdoom | 508, 994, 6×12 | N (gable) | runs SW–NE (“/”) | stone | mage: spells, scrolls | Magister Vell Arrant |
| 37 | Mortar & Moon | East Abeerdoom | 521, 994, 6×10 | N (gable) | runs SW–NE (“/”) | timber | shop | Nim Halloway, reagent seller |
| 38 | Mercy House | East Abeerdoom | 532, 994, 12×8 | N | runs NW–SE (“\”) | stone | healer: resurrection and healing | Sister Ilse, healer |
| 39 | Eastward Watch House | East Abeerdoom | 556, 994, 14×8 | N | runs NW–SE (“\”) | stone | civic hall | — |
| 40 | Rivergate Trading House | East Abeerdoom | 506, 1034, 14×10 | S | runs NW–SE (“\”) | stone | shop | Ottilie March, trader |
| 41 | East Bank | East Abeerdoom | 556, 1034, 12×10 | S | runs NW–SE (“\”) | stone | shared bank (one ledger for the realm) | Ambrose Marsh, East Bank banker; Ysabel Fenn, East Bank clerk |
| 42 | Inkwell & Quill | East Abeerdoom | 572, 1036, 10×8 | S | runs NW–SE (“\”) | stone | shop | Linus Ambry, scribe |
| 43 | Netmenders’ Fish Hall | East Abeerdoom | 504, 1098, 12×8 | S | runs NW–SE (“\”) | timber | shop | Dunstan Reel, fishmonger |
| 44 | East Quay Warehouse | East Abeerdoom | 520, 1096, 16×10 | S | runs NW–SE (“\”) | stone | workshop / storehouse | — |
| 45 | Spice Warehouse | East Abeerdoom | 552, 1096, 16×10 | S | runs NW–SE (“\”) | stone | workshop / storehouse | — |
| 46 | Harbourmaster’s House | East Abeerdoom | 572, 1098, 10×8 | S | runs NW–SE (“\”) | stone | civic hall | Harbourmaster Teague Dunmore |
| 47 | The Royal Mausoleum | Cemetery | 300, 815, 14×10 | S | runs NW–SE (“\”) | stone | tomb (stone coffins, altar) | — |
| 48 | Chapel of Rest | Cemetery | 300, 847, 12×8 | N | runs NW–SE (“\”) | stone | chapel | — |
| 49 | Hammer & Mail, armour and weapons | The King’s Mine | 602, 850, 14×8 | S | runs NW–SE (“\”), L (wing no door) | stone | armour and weapon shop | Edric Mailwright, armourer; Rosalind Edge, weaponsmith |

Outside: Captain Orla Wavecrest, royal packet; Herald Wyn Colbert. Guards: 17 (6 royal guards, the rest the Abeerdoom watch).


## The court

- **Lord Scottish**, King of Anniabreen, stands at his throne in the Great Hall in a royal outfit: burgundy robe and
  cloak with gold trim and mantle; the crown-and-stag device is on the canopy and the banners.
- Court hours are 09:00 to 18:00 game time (`AB_COURT`). Speaking to him in court hours opens an audience (three staged
  speeches the first time, then shorter ones that change with what the player has seen); outside them he sends you away.
- **Chamberlain Aldric Vane** stands beside the throne; **Herald Wyn Colbert** announces the court hours on Exchange Square.
- Royal guards (6) hold the gate, courtyard and hall; the Abeerdoom watch (11) holds the bridges, gates and squares.
- **Later (owner):** Lord Scottish gets a unique top-tier armour set nobody else can own. The hook is `AB_ROYAL` in
  `src/abeerdoom.js` (`armour: null` until the set exists) and the note on `ROLES.royal` in `src/wardrobe.js`.

## The cemetery

Every city keeps a cemetery (owner's rule, 2026-11-29). Abeerdoom's lies outside the north-west corner (`AB_PLAN.grave`),
its own zone (`abgrave`), unguarded and not protected. Owner's ask (09:50): "fence, buildings inside, grave pits".

- A wrought-iron fence (`T.FN`, drawn with the cemetery kit `cemetery-v1`) with one two-tile gate and arch on the east side,
  where the cemetery path comes in from the North Road; the Abeerdoom watch post stands outside the gate.
- A cross of dirt aisles; the Royal Mausoleum (NW) and the Chapel of Rest (SW), both enterable stone buildings; the stone
  crypt (NE) and a dead oak.
- About 200 graves in rows: a headstone (`T.GV`, eight kit headstones) over two tiles of turned earth with a grave mound,
  scattered bones or an open pit; a walk every fourth row; bones and skulls on the grass. `abCemetery`, `abCemeteryDress`.
- Spawns (`graves:abeerdoom`): by day 3 skeletons, 2 zombies and a ghoul; at night up to 6, 3 and 2, plus a skeletal knight
  and, now and then, a lich (at most one, 1800 s between risings). Night extras sink at dawn.
- Checked by `tests/abeerdoom-smoke/run.py` (fence closed but for the gate, both buildings, graves and open pits).

## The King’s Mine

Owner's ask (09:45): a mine in the empty ground north-east of the city, mountain around it, an entrance, mining the mountain
itself and everything inside, a smith with forge, anvil and trainer outside, and an armour and weapon shop.

- `AB_PLAN.mine`: a mountain (`T.CL`) around a cave floor (`T.CF`) reached by a timbered adit from Mine Road.
- UO-style mining, scoped to this mine by the `AB.mine` mask: every mountain-face tile and every floor tile is ore
  (`abMineNode`). Tiers (`abMineTier`): the face and the front of the cave give tier 0 to 1, the back of the cave 1 to 2.
- The forge yard: smelting forge and anvil (stations), Tobias Ironhand (smith, trains blacksmithy, arms lore, mining),
  Greta Delve (mine foreman, trains mining). Hammer & Mail: Edric Mailwright (armourer) and Rosalind Edge (weaponsmith,
  new `weaponsmith` shop and trainer).

## Art

Castle walls, towers, gate towers and bridge parapets now draw weathered grey-stone sprites (`src/abeerdoom-art.js`,
generated by `tools/abeerdoom/stone_pack.py`; `docs/art/ABEERDOOM_STONE_V1.md`), with the procedural drawing as fallback.
Phase 1 used the game's existing kit buildings (`kitBuilding`, stone, timber, granite and whitewash) and simple procedural
pieces for the castle: curtain-wall blocks with courses, merlons and arrow slits, towers, gatehouse, portcullis, drawbridge,
throne, canopy and banners. No Ludo credits were spent. Phase 2 starts with a priced Ludo calibration set (grey stone wall,
outside corner, archway, one bridge segment) shown beside a Shardfall human, a Mynoc door and a street before anything else
is generated.

## Phases

1. **v0.86 (this):** the Crownlands, the city layout, castle, bridges, banks, shops, healers, stations, court, keepers,
   guards, cemetery, starting town, the acceptance tests.
2. **Art:** the Ludo calibration set, then grey stone for the castle, walls and bridges; reuse the PC-rendered parts.
3. **People:** porters and carters, the guard change, the court procession, the musician, tavern evenings, night patrols.
