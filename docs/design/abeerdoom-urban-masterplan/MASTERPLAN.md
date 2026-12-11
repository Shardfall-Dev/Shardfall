# Abeerdoom — capital urban masterplan / design v1
## 1. Design intent and non-negotiables
A classic medieval RPG city should read as a set of places connected by beautiful streets, not a large paved field sprinkled with props. Design the *space between buildings*. The bank is a social destination; streets lead somewhere; people work and travel; quiet areas provide contrast. Keep current cobblestones, camera, scale, silhouette, bridges, landmarks, service IDs, protected zones, world coordinates, quests and saves. No copying UO art. Abeerdoom is the source spelling. This is a second-pass architectural plan, not a replacement for AB_PLAN or the original city plan.

## 2. Survey findings (source-backed)
- AB_PLAN is the authoritative geography in src/abeerdoom.js. The city box is [254,786,640,1150]; river, moats and bridges already have coherent logic. The original plan records 46 establishments and 45 homes. Preserve their functions and door locations.
- Exchange Square area is [384,1033,444,1062]; West Bank is [392,1021,16,10], S-facing door anchor [400.5,1032.4]. South edge King’s Rest and Exchange Hall have N doors. Shrine [414,1050], herald [441.5,1036.5], noticeboard [439.6,1034.4], cart [386.8,1057.5], packhorse [389.6,1059.4], market drop [436.5,1056.5] are existing meaningful anchors.
- src/towndecor.js has TD_SETS explicit placements and tdPlazas scanning open paving every 8 tiles, hashing into TD_PLAZA compositions; later parks/street/wall passes can add more. TD_DENSITY capital=1. tdFree validates physical clearance, not composition. tdSwap replaces earlier landmarks, e.g. awning/stall with hashed variants; this can contribute to visually mixed placement. Legacy well and benches already exist at [426.5,1044.5], [408.5,1044.6], [420.5,1054.6]. Do not assume every candidate survived rejection or that the screenshot is a complete map.
- src/game.js draws roof opacity .12 and near wall .35 only when player is inside the same group; no exterior entrance-reveal is apparent in those branches. DOORS, KBUILD, regDoor, doorAtScreen and nearDoor already exist. Reuse them.
- docs/server/LIVING_WORLD.md mandates server ownership, 56-tile live radius, 50ms live ticks and 5s abstract pulses; do not introduce independent online townsfolk authority. Verify actual implementation and pending merges first.

## 3. Spatial hierarchy
Use four spatial types: primary movement (unbroken cobble, bridge approaches, door corridors), civic room (landmark plus edge enclosure), productive pocket (market/service/workshop), and domestic/green buffer. Treat openness as intentional only when it supports processions, circulation, views or gatherings. Otherwise subdivide broad paving with edges, planted islands or coherent furniture groups. Never carpet a road with props. Define zones first, slots second, asset choices last. No symmetrical mandate for whole city: formal at castle and bank, organic elsewhere.

### Protected paths
King’s Way x≈416 north/south, Crown Road y≈990, North Road y≈867, Exchange Row y≈1048 east of x444, East Row y≈1048, Bell Street x≈548, Quay Street y≈1112, West Road and East Road. Reserve their existing traversable widths, crossings and routes from AB_PLAN.walks; do not hardcode a replacement graph. New routes should be as direct as current acceptance walks (original plan times: arrival 79s, banks 31s, return 44s, king 25s, cargo 39s; rebaseline current version). Aim for main plaza paths 4–6 clear tiles, secondary paths 2–3, door apron 3x3 minimum where physically possible, queue off the route. These are starting dimensions, not permission to narrow an existing wider route. Measure actual walkable space including collision radius.

## 4. Exchange Square: civic room and market
See 02 and 03 SVG. North at top in world x/y, not isometric screen orientation. Use existing West Bank and south-facing stores as frontage; preserve the southern inn and outfitter doors. Draw a clear bank-to-square axis from [400.5,1032.4], then connect to Exchange Bridge. No need for a giant fountain on this axis: the shrine is a distinct sacred function and must remain visible and reachable.

| Proposed zone (world bounds, provisional) | Layout and design |
|---|---|
| Forecourt [396,1033,405,1045] | Keep bank door threshold and approach clear. Bank sign above door, paired lamps outside approach, queue pockets at sides only after checking paths. No stalls or barrels directly in front. |
| Cross-square spine [384.5,1044,443.5,1049.4] | Clear primary movement, connect existing King’s Way and Exchange Row; actual AB_PLAN.walks and shrine approach override this envelope. |
| Merchant row A [408,1034,414,1043] | Candidate produce/bread stalls at [411,1036],[411,1040] facing accessible trading space, not each other’s backs. Fit around King’s Way, doors and existing landmarks; if not feasible reduce count or shift into approved market pocket. |
| Merchant row B [433,1038,440.5,1044] | Candidate cloth/pottery [436,1040],[439,1040]; preserve herald and noticeboard approach. Put stall stock at rear, leave 2 clear tiles customer frontage minimum. |
| Shrine buffer around [414,1050] | Keep existing shrine, spawn and square anchor; reserve existing TD.keep radii plus player/NPC access. No furniture obstructing interaction. |
| Fountain pocket [420,1052,430,1060.5] | Candidate fountain [425,1056], benches [421.6,1056],[428.4,1056],[425,1059.3] inward, four planting accents at corners; clear continuous path and sightline. Retain one well only if useful and spatially distinct; relocate decorative-only duplicate after verifying semantics. |
| Delivery [387,1051,397,1060] | Existing cart and horse anchors remain; place 1–2 storage clusters at edge, not loading route. |
| King’s Rest apron [399,1052,407,1061] | Open north door approach (actual door x397, y1066), extend connection to threshold; optional inn sign, two planters offset to sides. |
| Exchange Hall apron [433,1052,443,1061] | Preserve actual N door x428, y1066 and market drop [436.5,1056.5]; extend clear access, trim fountain if their approaches conflict. |

The drawings are zoning targets, not a drop-in map: south door approaches extend beyond square, and true collisions can require fewer props. Draw an explicit keep-clear path for each door, shrine, trader, herald and cargo anchor before accepting a single slot. Reserve forecourt even if tdPlazas would otherwise fill it. Use one focal feature per room; move decorative-only king statue to Crown Green if space is suitable, do not move a semantic landmark without migration. Start with 4 coordinated stalls rather than forcing six, one fountain, 2–3 seats, 4–6 landscape accents and 2–4 entrance lamps; count is a ceiling for first pass not a quota. Distinguish ceremonial space from commerce with edge planting, not a new unrelated road material. Add shop-specific hanging signs and clutter at the proper doors. No extra random plaza pass in authored areas.

## 5. East Bank: quieter retail counterpart
See 04 SVG. East Bank footprint [556,1034,12,10], S door [562.5,1045.4]. East market [552,1054,600,1072]. Preserve East Row and Bell Street. Reserve x558–567 y1044–1054 as forecourt connection; a small garden to west of market and two short retail rows facing aisle y1061–1065 in x569–599. Candidate 4–8 stalls depending on homes and clear routes. East Bank is a neighbourhood destination, not a clone of Exchange Square. Use low planting, everyday goods, a scribe frontage and one compact seating node. No royal statue or oversized monument. Verify the north-facing home approaches south of East Row before fitting the market. Maintain an uninterrupted bridge-to-bank connection.

## 6. District-by-district architectural programme
| District / actual envelope | Character | Plan and composition | Live activity |
|---|---|---|---|
| Guild Street / Crown Road [386,924,472,1004] | Trades and craftsmanship | Shopfront signs aligned to public doors, demonstration yards, grouped material racks against workshop walls; formal Crown Road clear. Use artisan props at service side, not in bank routes. | Smiths, apprentices, customers, deliveries |
| Royal Castle [252,916,404,1072] / Crown Green [385,976,404,1004] | Ceremonial hierarchy | Keep drawbridge centreline; paired guard/lamp/banner slots flank path, one chosen monument on axis only if not blocking approach, gardens as enclosed rooms, service yard away from throne. Retain royal moat and guard posts. | Guard shift, court hours, gardeners, servants |
| Lute Quarter [384,866,472,924] / Lyre Garden [386,915,410,936] | Culture and sociability | Conservatory approach framed with low beds, benches facing performance spot, tavern tables only in courtyards, modest street furniture. | Musician, students, visitors, evening tavern activity |
| East residential [498,866,636,1080] excluding bank | Domestic, temple and services | Divide by existing Orchard, Lamplighter, Temple and Bell Streets. Home front: signs/path/flowerpot. Rear: one garden, laundry or woodpile composition. Gazebo Garden [556,900,602,942] gets path loop and quiet seating; temple gets formal clear approach, healers accessibility. | Residents travel between homes, temples, shops, garden |
| Royal Docks [300,1080,590,1124] | Working waterfront | Cargo clusters near warehouse/customs doors, fish racks near fish hall, clear quay passage and gangway; barrels follow logistics, no random park furniture on working pier. | Dock workers, customs, merchants, fishing, packet arrivals |
| West Gate [268,1086,308,1124] | Arrival and stables | Hitching rail, hay and trough inside mews yard; gate approaches open; signage to bank and west road. | Grooms, guards, travellers |
| East Gate (area [624,985,636,995]) | Arrival and orientation | Clear approach, wayfinding to bank, moongate and mainland; short shaded rest bay off road. | Patrols, arriving travellers |
| King's Mine [540,786,640,864] | Productive mining campus | Forge yard [554,849,597,862] grouped ore/wood/tools, protected mine access and station apron; sparse greenery. | Miners, foreman, smith, haulers |
| Cemetery [292,808,356,872] | Quiet, unguarded danger | Preserve dirt path and undead routes; orderly graves and controlled vegetation; no commercial clutter or decorative civilian crowds. | Sparse environmental atmosphere only; preserve existing hostile ecology |
| Greymantle Hold [424,794,503,863] | Fortified northern estate | Preserve drawbridge, keep entrance clear; simple formal yard and interior service props. | Existing inhabitants/guards only according to actual implementation |

## 7. Urban life design
Use an activity *graph*: home → work/service → market/garden → home; guard post → patrol → post; cargo arrival → warehouse → market drop. Keep existing named service NPCs at required posts according to existing service contracts. Do not manufacture duplicate merchants or fake quest markers. Add or schedule people by meaningful destination, use existing simulation clock (120-minute day). Morning: workers and deliveries; day: bank/market peak, customers use service pockets; evening: inns and Lute Quarter; night: reduced commerce, guards and lanterns. Stagger by seeded offset, don't synchronise every actor at a bell. Never strand named service NPCs or remove required tutorials. If role currently unavailable, use static environmental storytelling until online contract is implemented.

Initial *visible headcount goals* for isolated representative camera views, not simultaneous district populations: Exchange 8–14 peak; East Market 5–9; trades 4–8; castle approach 3–6; docks 4–8; residential 2–5; at night fewer but never identical across districts. Measure current camera span and density first, adjust for real scale. Prefer 6 believable actors with routes and destination dwell over 25 wandering aimlessly. Allocate destinations with occupancy limit; avoid NPC crowds at bank threshold. No fake client-side actors in online mode unless owner and existing world contract explicitly permit; all interactive actors authoritative. Use existing offline townlife and online living architecture, preserve 56-tile live/abstract rules. Ambient smoke, water, lanterns and banners are visual-only and LOD/cull normally.

## 8. Visual language
Keep existing isometric projection and street sprites. Grey stone, weathered timber, warm subdued canvas, muted greens. Market stalls can share canopy palette but vary goods; civic lanterns a coherent family, utilitarian docks use existing timber lanterns; no alternating styles by hash within a civic composition. Use consistent shadows and anchors. Flowering trees only in planned gardens or intentional landmark approaches; do not spread every available sprite everywhere. Street decoration success is explicitly a protected baseline. See ASSET_GRAMMAR for detailed catalogue and 05 SVG.

## 9. Wayfinding
Every public building gets a meaningful approach and readable sign near its actual entrance. North-facing doors get local reveal (06 SVG), a short grounded threshold cue on approach, and mobile tap support. No through-wall use or global wall transparency. Entrance system is separate workstream; do not block architectural pilot on renderer rewrite. 

## 10. Building shapes: orientation, L shapes and door sides
Owner, 2026-12-03: "update our Abeerdoom / cities master plan with new shapes after L is done" and "doors on different sides, mix n match". The kit now builds both orientations, gable doors, doors on any wall and L shapes (docs/design/BUILDING_SHAPES.md, Stages 1 to 3 and 2c). This section says how a town uses them on purpose, so the shapes read as a planned medieval town and not as random rotation. It applies to Abeerdoom first and to every other town when it is next rebuilt (Mynoc, Vespar, Moonglen, Brackenwold, new towns). Two storeys (Stage 4) are left out until they merge.

### Terms
- **"\" building**: ridge along X, long walls run NW to SE on screen; door on the long south or north wall, or a gable door on the short east or west wall (`gable: 1`).
- **"/" building**: turned, ridge along Y, long walls run SW to NE; deeper than wide, at least 1.6 : 1 (CLAUDE.md rule); door on the long east or west wall, or a gable door on the short south or north wall (`turn: 1` with door S / N).
- **L**: a main block plus one wing at right angles (`wing: { at, w, d, door }`); wings only on the camera's side (south or east); valleys need a slate roof (whitewash, dark timber, the grey civic stone).
- **Visible door**: the camera looks from the south-east, so south and east doors face the player; north and west doors face away and need a threshold cue (a dirt path to the street, a lamp or sign beside the approach). Both are allowed: mixing them is the point, but a public building whose door faces away must still have its cue.

### Rules
1. **A door faces the street that serves it.** Pick the side from the street, never from habit. A building between two streets takes its door on the busier one; a corner plot can take a gable door onto the cross street.
2. **Orientation follows the frontage.** On an east-west street the row is mostly "\" buildings with long-wall doors; on a north-south street (King's Way, Bell Street, East Lane, the house lanes) mostly "/" buildings with east or west doors, or "\" buildings with gable doors. A block mixes both: never more than three neighbours in a row with the same orientation and door side.
3. **Corners turn.** Where two streets meet, prefer an L whose wing runs along the cross street, or a gable door onto it. Inns, guildhalls and the bigger houses are the first candidates; the angle of the L holds the yard (beer garden, work yard, kitchen garden), on the camera's side.
4. **Formal buildings stay formal.** The castle, the Great Hall, the banks, the temple and the Mint keep a single door on their axis; their squares and approaches were designed around those doors (§3 to §5). Shapes are for the streets between them.
5. **Packed, not random.** Keep the 2-tile gap between buildings and a 3 × 3 clear apron at every door; every door, whatever its side, gets its path to the street (`doorPath` / `sidePath` in `genAbeerdoom`). Re-place authored slots that a new footprint or door covers (`TD.free` spiral search, as Stage 2c did); never drop a zone's slot.
6. **Identity is kept.** A building keeps its id, role, name, keepers and service; keepers stand inside clear of the new door; anchors and acceptance walks are re-checked (tests/abeerdoom-smoke).
7. **Data, not code.** Shapes go in the town's plan data (`AB_PLAN`, `MYNOC_PLAN`, `house()` rows); the renderer is not touched per building.

### Applied in Abeerdoom (this change)
| Building | Before | After | Why |
|---|---|---|---|
| The Lute & Laurel (inn, corner of North Road and King's Way) | 12 × 6 timber block, one north door | whitewash L: the main block keeps its North Road door; a 4 × 6 wing runs south along King's Way with its own west door onto King's Way; the beer garden sits in the angle | rule 3: an inn on a corner gets a street door on both streets and an enclosed yard; the guest beds fit the wing and keep clear of its door |
| The Crown Office | south door onto the back of Crown Green, 6 tiles from any street | east gable door onto King's Way, lamps beside it | rule 1: the clerk who gives directions now opens onto the main north-south street; visible door |
| House at Bell Street and Orchard Lane (537, 898) | north door | east door onto Bell Street | rules 2 and 3: a corner house fronts the cross street, its door faces the camera; its neighbour to the north keeps its North Road door, so the row mixes |
| House on East Lane (613, 994) | north door onto a side yard | west door onto East Lane | rule 1: fronts its lane; mixes door sides in that row |

Shares after this change: of 49 establishments, 8 run "/" and 41 "\"; doors S 35, N 13, E 1 (plus the Lute's west wing door). Of 45 homes, 36 run "/"; doors E 15, W 15, N 10, S 5. The other towns are unchanged (their decoration fingerprints in tests/abeerdoom-smoke still match).

### Next candidates (one PR each, measured first)
- The Lantern Gate (East Abeerdoom): the same corner L as the Lute & Laurel, wing south along Bell Street.
- Mynoc: its corner plots (gable doors onto the cross street), and an L for the tavern if its yard allows.
- Vespar and Moonglen: alternate the rows of `house()` so no three neighbours share orientation and door side.
- Two storeys (Stage 4, PR #267): once merged, inns and guildhalls on corners first.
