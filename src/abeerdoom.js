/* ================= ABEERDOOM: the royal capital of Anniabreen (v0.86) =================
   Shardfall's equivalent of the classic two-bank capital, drawn from its geography and routes, never its art or names:
   the moated royal castle on the west side of the city, the river running north → south between two developed banks,
   West Bank on its busy square by the castle, East Bank in its own neighbourhood across the water, the conservatory and a
   small fortified estate in the north, the cemetery outside the north-west corner, the docks on the southern harbour and
   the western way out over a bridge beside the stables. Reference table and design notes: docs/design/abeerdoom-plan.md.

   The Crownlands: the world grows west. Abeerdoom stands on new land raised from the open sea west of the old mainland
   and south of the Saltmarsh isle (the world grid itself is unchanged, so no saved position moves). The Crownlands join
   the mainland north of Bracken Sound; the East Road meets the forest road at the Brackenwold landing.

   Everything here is in GLOBAL world coordinates (no Anniabreen stretch): AB_PLAN is the one source of truth for the
   buildings, doors, bridges, water, landmarks and anchors; genAbeerdoom builds it, the people and tests read it.
   Building rule (src/game.js kitBuilding): floor cells [x, x+w) × [y, y+d), d even, the door in the middle of the south (S)
   or north (N) wall at x + (w >> 1). One clear tile between neighbours. */
const AB_PLAN = {
  version: '1.0.0',
  box: [254, 786, 640, 1150],                 // the city (zone 'abeerdoom'); the cemetery inside it is its own unguarded zone
  prot: [[254, 916, 640, 1124], [356, 786, 640, 916]],
  grave: [292, 808, 356, 872],                // Abeerdoom Cemetery (zone 'abgrave', not protected)
  skaraBox: [750, 805, 962, 925],             // Brackenwold's rigid block and landing: never filled
  /* the new land, clockwise from the north-west (global); the coast is roughened by noise away from the city and the neck */
  land: [[90, 700], [180, 662], [300, 646], [420, 654], [540, 644], [660, 656], [780, 650], [880, 656], [935, 672], [935, 792], [860, 798], [770, 800], [722, 822],
    [704, 880], [708, 960], [696, 1040], [664, 1084], [612, 1112], [560, 1132], [500, 1138], [440, 1138], [380, 1136], [320, 1138], [276, 1160], [236, 1212],
    [190, 1262], [130, 1288], [76, 1258], [48, 1176], [44, 1070], [58, 950], [66, 840], [72, 760]],
  /* water: the river (north → south, out into the harbour), the royal moat, the Kingsditch to the harbour, the estate moat */
  river: [[507, 700], [507, 790], [506, 850], [500, 890], [490, 925], [482, 960], [480, 1000], [481, 1040], [483, 1080], [484, 1110], [484, 1150]], riverHw: 5,
  moat: { outer: [252, 916, 384, 1072], inner: [259, 923, 377, 1065] },
  ditch: [[316, 1066], [316, 1126]], ditchHw: 4.5,
  holdMoat: { outer: [424, 794, 503, 863], inner: [430, 800, 497, 858] },
  harbour: [[300, 1123, 474, 1150], [474, 1116, 494, 1150], [494, 1123, 586, 1150]],
  pond: [588, 920, 7, 5],
  /* bridges: deck rectangles (stone 'SBR' over the river and ditch, timber 'BR' drawbridges); why = the route it carries */
  bridges: [
    { id: 'north', n: 'North Bridge', t: 'SBR', rect: [490, 865, 518, 868], why: 'the north road: the conservatory quarter and Greymantle Hold to the east bank' },
    { id: 'crown', n: 'Crown Bridge', t: 'SBR', rect: [468, 988, 494, 991], why: 'the quiet cross-town way: Hall of Lanterns → Crown Road → the castle gate' },
    { id: 'exchange', n: 'Exchange Bridge', t: 'SBR', rect: [468, 1045, 496, 1050], why: 'market traffic: West Bank and Exchange Square ↔ East Row and East Bank (the principal crossing, wide enough for carts)' },
    { id: 'dock', n: 'Dock Bridge', t: 'SBR', rect: [470, 1110, 498, 1113], why: 'the waterfront: the Royal Docks ↔ the east quay, over the river mouth' },
    { id: 'west', n: 'West Bridge', t: 'SBR', rect: [308, 1110, 325, 1113], why: 'the way west out of the city, over the Kingsditch beside the King’s Mews' },
    { id: 'draw', n: 'Royal drawbridge', t: 'BR', rect: [378, 988, 384, 992], moat: true, why: 'over the royal moat: Crown Green → the gatehouse (not a river bridge)' },
    { id: 'holddraw', n: 'Greymantle drawbridge', t: 'BR', rect: [462, 859, 465, 864], moat: true, why: 'over the estate moat: the north road → Greymantle Hold' } ],
  /* the royal castle: a curtain wall two tiles thick on the moat's inner edge, the gate in the east wall */
  castle: { wall: [259, 923, 377, 1065], gate: [376, 988, 377, 992], court: [262, 968, 374, 1016], gardens: [262, 926, 374, 944], yard: [262, 1033, 334, 1062], lane: [335, 1017, 339, 1033], rose: [342, 1020, 374, 1062],
    towers: [[260.5, 924.5], [376.5, 924.5], [260.5, 1064.5], [376.5, 1064.5], [260.5, 994.5], [318.5, 924.5], [318.5, 1064.5], [260.5, 958.5], [260.5, 1030.5]], gateTowers: [[377, 985.6], [377, 995.4]],
    throne: [313.5, 947.6] },
  hold: { wall: [430, 800, 497, 858], gate: [462, 858, 465, 858], court: [440, 822, 488, 856], towers: [[430.5, 800.5], [497, 800.5], [430.5, 858], [497, 858]] },
  districts: [
    { id: 'exchange', n: 'Exchange Square', rect: [384, 1018, 470, 1080] },
    { id: 'trades', n: 'Guild Street', rect: [386, 924, 472, 1004] },
    { id: 'royal', n: 'Royal Castle', rect: [252, 916, 404, 1072] },
    { id: 'north', n: 'Lute Quarter', rect: [384, 866, 472, 924] },
    { id: 'east', n: 'East Abeerdoom', rect: [498, 866, 636, 1080] },
    { id: 'docks', n: 'Royal Docks', rect: [300, 1080, 590, 1124] },
    { id: 'gates', n: 'West Gate', rect: [268, 1086, 308, 1124] },
    { id: 'mine', n: 'The King’s Mine', rect: [540, 786, 640, 864] },
    { id: 'grave', n: 'Abeerdoom Cemetery', rect: [292, 808, 356, 872] } ],
  buildings: [
    // royal precinct (inside the castle)
    { id: 'hall', role: 'ab_hall', n: 'Great Hall of Abeerdoom', x: 298, y: 946, w: 30, d: 18, door: 'S', mat: 'stone', district: 'royal', kind: 'throne' },
    { id: 'council', role: 'ab_council', n: 'Council Chamber and Royal Library', x: 266, y: 950, w: 22, d: 10, door: 'S', mat: 'stone', district: 'royal', kind: 'library' },
    { id: 'barracks', role: 'ab_barracks', n: 'Royal Barracks', x: 338, y: 948, w: 26, d: 10, door: 'S', mat: 'stone', district: 'royal', kind: 'barracks' },
    { id: 'kitchens', role: 'ab_kitchens', n: 'Castle Kitchens', x: 268, y: 1022, w: 16, d: 8, door: 'S', mat: 'stone', district: 'royal', kind: 'kitchen' },
    { id: 'stores', role: 'ab_stores', n: 'Castle Stores', x: 290, y: 1022, w: 14, d: 8, door: 'S', mat: 'stone', district: 'royal', kind: 'stores' },
    { id: 'hold', role: 'ab_hold', n: 'Greymantle Hold', x: 452, y: 812, w: 18, d: 8, door: 'S', mat: 'stone', district: 'north', kind: 'hold' },
    // the Lute Quarter (north of Guild Street)
    { id: 'lute', role: 'ab_lute_inn', n: 'The Lute & Laurel', x: 420, y: 874, w: 12, d: 6, door: 'N', mat: 'whitewash', wing: { at: 'W', w: 4, d: 6, door: 'W' }, district: 'north', kind: 'inn', svc: 'inn' },   // shapes masterplan: an L on the corner of North Road and King's Way, its wing along King's Way with a side door onto it, the beer garden in the angle
    { id: 'conservatory', role: 'ab_music', n: 'Abeerdoom Conservatory', x: 394, y: 896, w: 16, d: 10, door: 'S', mat: 'stone', district: 'north', kind: 'music', svc: 'music' },
    { id: 'bowyer', role: 'ab_bowyer', n: 'Yew & Fletch', x: 422, y: 894, w: 6, d: 12, door: 'S', mat: 'timber', district: 'north', turn: 1, kind: 'shop', svc: 'bowyer' },
    { id: 'clothier', role: 'ab_clothier', n: 'Weft & Warp', x: 434, y: 898, w: 10, d: 8, door: 'S', mat: 'timber', district: 'north', kind: 'shop', svc: 'clothier' },
    { id: 'guildhall', role: 'ab_guildhall', n: 'Hall of the Free Guilds', x: 448, y: 896, w: 16, d: 10, door: 'S', mat: 'stone', district: 'north', kind: 'guild', svc: 'guild' },
    { id: 'healer_w', role: 'ab_healer_w', n: 'House of the White Hand', x: 422, y: 916, w: 6, d: 10, door: 'N', mat: 'stone', district: 'north', turn: 1, kind: 'healer', svc: 'healer' },
    { id: 'joinery', role: 'ab_joinery', n: 'Oakheart Joinery', x: 420, y: 928, w: 10, d: 8, door: 'S', mat: 'timber', district: 'trades', kind: 'works', svc: 'carpenter' },
    { id: 'tannery', role: 'ab_tannery', n: 'Hidewater Tannery', x: 434, y: 928, w: 10, d: 8, door: 'S', mat: 'timber', open: 'S', district: 'trades', kind: 'works', svc: 'tanner' },
    { id: 'office', role: 'ab_office', n: 'The Crown Office', x: 390, y: 948, w: 20, d: 10, door: 'E', gable: 1, mat: 'stone', district: 'trades', kind: 'hall', svc: 'directions' },   // shapes masterplan: the door on the east gable, onto King's Way (its old south door faced the back of Crown Green)
    // Guild Street and Crown Road
    { id: 'forge', role: 'ab_smith', n: 'Kingsforge', x: 420, y: 944, w: 12, d: 6, door: 'N', mat: 'stone', open: 'N', district: 'trades', kind: 'forge', svc: 'smith' },
    { id: 'armoury', role: 'ab_armourer', n: 'Steelward Armoury', x: 437, y: 944, w: 6, d: 10, door: 'N', mat: 'stone', district: 'trades', turn: 1, kind: 'shop', svc: 'armourer' },
    { id: 'drawbridge', role: 'ab_drawbridge_inn', n: 'The Drawbridge', x: 446, y: 974, w: 16, d: 10, door: 'S', mat: 'timber', district: 'trades', kind: 'inn', svc: 'tavern' },
    { id: 'mint', role: 'ab_mint', n: 'Royal Mint', x: 446, y: 996, w: 14, d: 8, door: 'N', mat: 'stone', district: 'trades', kind: 'hall' },
    // Exchange Square
    { id: 'westbank', role: 'ab_westbank', n: 'West Bank', x: 392, y: 1021, w: 16, d: 10, door: 'S', mat: 'stone', district: 'exchange', kind: 'bank', svc: 'bank' },
    { id: 'jeweller', role: 'ab_jeweller', n: 'The Silver Stag', x: 423, y: 1021, w: 6, d: 10, door: 'S', mat: 'stone', district: 'exchange', turn: 1, kind: 'shop', svc: 'jeweller' },
    { id: 'provisions', role: 'ab_provisions', n: 'Brightwater Provisions', x: 436, y: 1019, w: 6, d: 12, door: 'S', mat: 'timber', district: 'exchange', turn: 1, kind: 'shop', svc: 'provisioner' },
    { id: 'kingsrest', role: 'ab_kingsrest_inn', n: 'The King’s Rest', x: 390, y: 1066, w: 14, d: 8, door: 'N', mat: 'darktimber', wing: { at: 'W', w: 6, d: 6, door: 'S' }, district: 'exchange', kind: 'inn', svc: 'inn' },
    { id: 'exchangehall', role: 'ab_exchange', n: 'Exchange Hall', x: 422, y: 1066, w: 12, d: 8, door: 'N', mat: 'stone', district: 'exchange', kind: 'shop', svc: 'outfitter' },
    // the Royal Docks
    { id: 'ware1', role: 'ab_ware1', n: 'King’s Warehouse', x: 326, y: 1096, w: 16, d: 10, door: 'S', mat: 'stone', district: 'docks', kind: 'works' },
    { id: 'shipwright', role: 'ab_shipwright', n: 'Kingsway Shipwrights', x: 346, y: 1096, w: 16, d: 10, door: 'S', mat: 'timber', open: 'S', district: 'docks', kind: 'works', svc: 'shipwright' },
    { id: 'ware2', role: 'ab_ware2', n: 'Customs Warehouse', x: 366, y: 1096, w: 14, d: 10, door: 'S', mat: 'stone', district: 'docks', kind: 'works' },
    { id: 'customs', role: 'ab_customs', n: 'Customs House', x: 388, y: 1094, w: 14, d: 12, door: 'S', mat: 'stone', district: 'docks', kind: 'hall', svc: 'customs' },
    { id: 'gull', role: 'ab_gull_inn', n: 'The Gull & Anchor', x: 422, y: 1096, w: 14, d: 10, door: 'S', mat: 'timber', district: 'docks', kind: 'inn', svc: 'tavern' },
    { id: 'chandlery', role: 'ab_chandlery', n: 'Saltrope Chandlery', x: 440, y: 1098, w: 10, d: 8, door: 'S', mat: 'timber', district: 'docks', kind: 'shop', svc: 'provisioner' },
    { id: 'fish_w', role: 'ab_fish_w', n: 'The Silver Net', x: 454, y: 1100, w: 10, d: 6, door: 'S', mat: 'timber', district: 'docks', kind: 'shop', svc: 'fishmonger' },
    { id: 'mews', role: 'ab_mews', n: 'The King’s Mews', x: 284, y: 1094, w: 14, d: 6, door: 'S', mat: 'timber', open: 'S', district: 'gates', kind: 'stable', svc: 'stable' },
    // East Abeerdoom
    { id: 'lantern', role: 'ab_lantern_inn', n: 'The Lantern Gate', x: 556, y: 872, w: 14, d: 8, door: 'N', mat: 'timber', district: 'east', kind: 'inn', svc: 'inn' },
    { id: 'needle', role: 'ab_needle', n: 'The Gilded Needle', x: 508, y: 974, w: 6, d: 12, door: 'S', mat: 'timber', district: 'east', turn: 1, kind: 'shop', svc: 'tailor' },
    { id: 'temple', role: 'ab_temple', n: 'Hall of Lanterns', x: 556, y: 966, w: 22, d: 20, door: 'S', mat: 'stone', district: 'east', kind: 'temple', svc: 'temple' },
    { id: 'spire', role: 'ab_spire', n: 'The Azure Spire', x: 508, y: 994, w: 6, d: 12, door: 'N', mat: 'stone', district: 'east', turn: 1, kind: 'mage', svc: 'mage' },
    { id: 'mortar', role: 'ab_mortar', n: 'Mortar & Moon', x: 521, y: 994, w: 6, d: 10, door: 'N', mat: 'timber', district: 'east', turn: 1, kind: 'shop', svc: 'reagents' },
    { id: 'mercy', role: 'ab_mercy', n: 'Mercy House', x: 532, y: 994, w: 12, d: 8, door: 'N', mat: 'stone', district: 'east', kind: 'healer', svc: 'healer' },
    { id: 'eastward', role: 'ab_eastward', n: 'Eastward Watch House', x: 556, y: 994, w: 14, d: 8, door: 'N', mat: 'stone', district: 'east', kind: 'hall', svc: 'watch' },
    { id: 'tradehouse', role: 'ab_tradehouse', n: 'Rivergate Trading House', x: 506, y: 1034, w: 14, d: 10, door: 'S', mat: 'stone', district: 'east', kind: 'shop', svc: 'provisioner' },
    { id: 'eastbank', role: 'ab_eastbank', n: 'East Bank', x: 556, y: 1034, w: 12, d: 10, door: 'S', mat: 'stone', district: 'east', kind: 'bank', svc: 'bank' },
    { id: 'scribe', role: 'ab_scribe', n: 'Inkwell & Quill', x: 572, y: 1036, w: 10, d: 8, door: 'S', mat: 'stone', district: 'east', kind: 'shop', svc: 'scribe' },
    { id: 'fishhall', role: 'ab_fishhall', n: 'Netmenders’ Fish Hall', x: 504, y: 1098, w: 12, d: 8, door: 'S', mat: 'timber', district: 'east', kind: 'shop', svc: 'fishmonger' },
    { id: 'ware3', role: 'ab_ware3', n: 'East Quay Warehouse', x: 520, y: 1096, w: 16, d: 10, door: 'S', mat: 'stone', district: 'east', kind: 'works' },
    { id: 'ware4', role: 'ab_ware4', n: 'Spice Warehouse', x: 552, y: 1096, w: 16, d: 10, door: 'S', mat: 'stone', district: 'east', kind: 'works' },
    { id: 'harbour', role: 'ab_harbour', n: 'Harbourmaster’s House', x: 572, y: 1098, w: 10, d: 8, door: 'S', mat: 'stone', district: 'east', kind: 'hall', svc: 'harbour' },
    // the King's Mine (owner, 2026-11-29): the armour and weapon shop below the mountain
    // the cemetery (unguarded zone 'abgrave'): the royal tombs and the chapel where the dead are blessed
    { id: 'mausoleum', role: 'ab_mausoleum', n: 'The Royal Mausoleum', x: 300, y: 815, w: 14, d: 10, door: 'S', mat: 'stone', district: 'grave', kind: 'tomb' },
    { id: 'chapel', role: 'ab_chapel', n: 'Chapel of Rest', x: 300, y: 847, w: 12, d: 8, door: 'N', mat: 'stone', district: 'grave', kind: 'chapel' },
    { id: 'arms', role: 'ab_arms', n: 'Hammer & Mail, armour and weapons', x: 602, y: 850, w: 14, d: 8, door: 'S', mat: 'stone', wing: { at: 'W', w: 4, d: 6 }, district: 'mine', kind: 'shop' } ],
  /* homes: [x, y, w, d, door, mat] — houses between the stone civic buildings. Door E / W: the house is turned (ridge "/") and fronts a north-south lane shared with its neighbour (an E house and the W house across a 4-tile lane); N / S: fronts the east-west street (every other one turned, its door on the gable end). A turned house is deeper than it is wide (w < d), so its long walls and ridges run SW to NE on screen; an unturned one is wider than deep. Footprints vary (4 to 8 wide, 6 to 10 deep) and so do walls and roofs (timber, whitewash, dark timber); a 7th entry gives a slate-roofed house an L wing (kitBuildingL: { at, w, d }) */
  homes: [[438, 874, 6, 10, 'E', 'darktimber'], [448, 874, 6, 10, 'W', 'timber'], [460, 874, 8, 6, 'N', 'timber'], [436, 916, 6, 10, 'E', 'darktimber'],
    [446, 916, 4, 8, 'W', 'whitewash'], [458, 916, 8, 6, 'N', 'darktimber', { at: 'S', w: 4, d: 4 }], [450, 928, 6, 10, 'E', 'timber'], [460, 928, 6, 10, 'W', 'darktimber'],
    [450, 944, 6, 10, 'E', 'timber'], [460, 944, 6, 10, 'W', 'timber'], [422, 978, 6, 10, 'E', 'whitewash'], [432, 978, 6, 10, 'W', 'timber'],
    [422, 996, 6, 12, 'E', 'whitewash'], [432, 996, 6, 10, 'W', 'whitewash'], [438, 1066, 8, 6, 'N', 'darktimber', { at: 'E', w: 4, d: 6 }],
    [454, 1034, 4, 8, 'E', 'darktimber'], [462, 1034, 6, 6, 'W', 'darktimber', { at: 'S', w: 6, d: 4 }], [456, 1056, 4, 8, 'E', 'whitewash'], [464, 1056, 6, 10, 'W', 'timber'],
    [514, 874, 6, 10, 'E', 'whitewash'], [524, 874, 6, 10, 'W', 'whitewash'], [537, 874, 6, 10, 'N', 'darktimber'], [576, 874, 8, 6, 'N', 'darktimber'],
    [591, 874, 6, 10, 'N', 'darktimber'], [612, 874, 8, 6, 'N', 'whitewash'], [514, 898, 6, 10, 'E', 'timber'], [524, 898, 6, 10, 'W', 'whitewash'],
    [537, 898, 6, 10, 'E', 'whitewash'], [514, 950, 6, 10, 'E', 'darktimber'], [524, 950, 6, 10, 'W', 'whitewash'], [536, 950, 8, 8, 'S', 'darktimber'],
    [522, 978, 6, 10, 'E', 'whitewash'], [532, 980, 4, 8, 'W', 'darktimber'], [585, 976, 6, 10, 'S', 'timber'], [612, 978, 10, 8, 'S', 'timber'],
    [576, 994, 8, 6, 'N', 'darktimber', { at: 'S', w: 4, d: 4 }], [590, 994, 8, 6, 'N', 'whitewash'], [613, 994, 6, 10, 'W', 'whitewash'], [526, 1034, 6, 10, 'E', 'whitewash'],
    [536, 1036, 4, 8, 'W', 'whitewash'], [588, 1036, 8, 8, 'S', 'darktimber'], [508, 1054, 6, 10, 'E', 'darktimber'], [518, 1054, 6, 10, 'W', 'timber'],
    [531, 1054, 6, 10, 'N', 'timber'], [612, 1036, 8, 8, 'S', 'whitewash'] ],
  /* streets: t 'RD' grey cobbles, 'DI' packed earth; w = half width (annAlong radius) */
  streets: [
    { id: 'mineroad', n: 'Mine Road', t: 'RD', w: 1.6, pts: [[591, 866], [591, 848]] },
    { id: 'north', n: 'North Road', t: 'RD', w: 1.6, pts: [[362, 867], [400, 867], [470, 867], [530, 867], [606, 867], [640, 866], [690, 858]] },
    { id: 'kings', n: 'King’s Way', t: 'RD', w: 1.6, pts: [[416, 867], [416, 1114]] },
    { id: 'lute', n: 'Lute Lane', t: 'RD', w: 1.1, pts: [[388, 912], [474, 912]] },
    { id: 'guild', n: 'Guild Street', t: 'RD', w: 1.1, pts: [[388, 940], [474, 940]] },
    { id: 'crown', n: 'Crown Road', t: 'RD', w: 1.6, pts: [[385, 990], [470, 990]] },
    { id: 'castle', n: 'Castle Lane', t: 'RD', w: 1.1, pts: [[388, 1004], [388, 1034]] },
    { id: 'exchange', n: 'Exchange Row', t: 'RD', w: 2.6, pts: [[444, 1048], [470, 1048]] },
    { id: 'cooper', n: 'Cooper’s Row', t: 'RD', w: 1, pts: [[324, 1086], [474, 1086]] },
    { id: 'quay', n: 'Quay Street', t: 'RD', w: 1.6, pts: [[300, 1112], [472, 1112]] },
    { id: 'quaye', n: 'East Quay', t: 'RD', w: 1.4, pts: [[496, 1112], [586, 1112]] },
    { id: 'temple', n: 'Temple Street', t: 'RD', w: 1.6, pts: [[494, 990], [636, 990]] },
    { id: 'eastrow', n: 'East Row', t: 'RD', w: 2.6, pts: [[496, 1048], [604, 1048]] },
    { id: 'bell', n: 'Bell Street', t: 'RD', w: 1.3, pts: [[548, 868], [548, 1110]] },
    { id: 'eastlane', n: 'East Lane', t: 'RD', w: 1.1, pts: [[606, 868], [606, 1100]] },
    { id: 'orchard', n: 'Orchard Lane', t: 'RD', w: 1, pts: [[508, 894], [604, 894]] },
    { id: 'lamp', n: 'Lamplighter Lane', t: 'RD', w: 1, pts: [[508, 962], [604, 962]] },
    { id: 'gravepath', n: 'Cemetery path', t: 'DI', w: 1, pts: [[353, 840], [362, 840], [362, 867]] },
    { id: 'west', n: 'West Road', t: 'RD', w: 1.5, pts: [[308, 1112], [280, 1112], [240, 1106], [190, 1070], [150, 1030], [124, 992]] },
    { id: 'east', n: 'East Road', t: 'RD', w: 1.5, pts: [[632, 990], [652, 980], [668, 940], [684, 880], [700, 830], [730, 790], [800, 774], [870, 776], [949, 792], [949, 870]] },
    { id: 'gatespur', n: 'Moongate path', t: 'DI', w: 1, pts: [[642, 990], [652, 1004]] } ],
  areas: [
    { id: 'mineyard', n: 'the mine forge yard', t: 'RD', rect: [554, 849, 597, 862] },
    { id: 'green', n: 'Crown Green', t: 'RD', rect: [385, 976, 404, 1004] },
    { id: 'square', n: 'Exchange Square', t: 'RD', rect: [384, 1033, 444, 1062] },
    { id: 'quayside', n: 'Royal Docks quay', t: 'RD', rect: [300, 1114, 474, 1122] },
    { id: 'quaysidee', n: 'East quay', t: 'RD', rect: [496, 1114, 586, 1122] },
    { id: 'lyre', n: 'Lyre Garden', t: 'G', rect: [386, 915, 410, 936] },
    { id: 'eastmarket', n: 'East market', t: 'RD', rect: [552, 1054, 600, 1072] },
    { id: 'westgate', n: 'West Gate yard', t: 'DI', rect: [270, 1102, 307, 1122] },
    { id: 'eastgate', n: 'East Gate', t: 'RD', rect: [624, 985, 636, 995] },
    { id: 'gazebo', n: 'Gazebo Garden', t: 'G', rect: [556, 900, 602, 942] } ],
  shrine: [414, 1050],
  gate: [654, 1008],                          // the Abeerdoom moongate, east of the East Gate
  anchors: {
    gate_east: [631.5, 990.5], gate_west: [302.5, 1112.5], gate_north: [362.5, 869.5], road_in: [700.5, 830.5],
    westbank_door: [400.5, 1032.4], westbank_counter: [400.5, 1024.6], eastbank_door: [562.5, 1045.4], eastbank_counter: [562.5, 1036.6],
    square: [414.5, 1047.5], herald_post: [441.5, 1036.5], noticeboard: [439.6, 1034.4], cart: [386.8, 1057.5], packhorse: [389.6, 1059.4],
    green: [394.5, 990.5], drawbridge: [381.5, 990.5], gatehouse: [375.5, 990.5], courtyard: [340.5, 990.5], hall_door: [313.5, 965.4], throne: [313.5, 948.9], audience: [313.5, 950.9],
    barracks_door: [351.5, 959.4], kitchen_door: [276.5, 1031.4], service_yard: [298.5, 1046.5],
    post_draw_n: [385.5, 985.5], post_draw_s: [385.5, 995.5], post_gate_n: [372.5, 986.6], post_gate_s: [372.5, 994.4], post_hall_w: [311.5, 966.6], post_hall_e: [315.5, 966.6],
    post_square: [446.5, 1043.5], post_exchange_br: [465.5, 1052.5], post_crown_br: [495.5, 993.5], post_north_br: [520.5, 870.5], post_dock: [466.5, 1116.5], post_west_n: [305.5, 1109.5], post_west_s: [305.5, 1115.5],
    post_east_n: [628.5, 986.5], post_east_s: [628.5, 994.5], post_hold: [463.5, 866.5], post_grave: [358.5, 842.5],
    dock_ship: [393.5, 1124.5], customs_door: [395.5, 1107.4], warehouse_door: [334.5, 1107.4], market_drop: [436.5, 1056.5], conservatory_door: [402.5, 907.4], gazebo: [570.5, 914.5],
    mine_mouth: [591.5, 846.6], mine_floor: [592.5, 813.5], mine_back: [600.5, 803.5], mine_forge: [566.5, 855.6], mine_smith: [567.5, 856.8], mine_foreman: [595.5, 849.6], arms_door: [609.5, 858.6],
    lute_inn: [426.5, 876.5], gull_inn: [429.5, 1100.5], drawbridge_inn: [454.5, 980.5], east_quay: [540.5, 1118.5] },
  labels: [['West Bank', 400, 1018, false], ['East Bank', 562, 1031, false], ['Royal Castle', 318, 935, false], ['Royal Docks', 404, 1132, false], ['Exchange Square', 414, 1060, true],
    ['Crown Green', 394, 1002, true], ['Lute Quarter', 430, 892, true], ['Guild Street', 452, 942, true], ['Greymantle Hold', 464, 796, true], ['Abeerdoom Cemetery', 324, 806, true],
    ['Hall of Lanterns', 567, 964, true], ['Gazebo Garden', 579, 944, true], ['King’s Mews', 291, 1090, true], ['West Bridge', 316, 1118, true], ['Exchange Bridge', 482, 1054, true],
    ['The King’s Mine', 592, 800, false], ['Crown Bridge', 482, 985, true], ['North Bridge', 504, 862, true], ['Dock Bridge', 484, 1118, true], ['River Abbe', 500, 930, true], ['East Gate', 630, 1000, true], ['Westwatch', 118, 976, true], ['The Crownlands', 300, 760, false] ],
  /* the King's Mine: a mountain of cliff (T.CL) with a cave hollowed out of it (T.CF) and an adit to the south face. UO-style
     mining: every mountain tile and every tile of the mine floor can be mined (abMineNode), not only loose rocks */
  mine: { c: [592, 816], rx: 46, ry: 28, cave: { c: [592, 810], rx: 28, ry: 14 }, adit: [589, 822, 594, 847], rect: [540, 784, 640, 850] },
  /* the acceptance walks (tests/abeerdoom-smoke times them at full stick) */
  walks: [
    { id: 'mine', n: 'North Road → Mine Road → the mine mouth → the cave floor', pts: [[591.5, 867.5], [591.5, 852.5], [591.5, 846.5], [591.5, 830.5], [592.5, 813.5]] },
    { id: 'arrival', n: 'East Road → East Gate → Exchange Bridge → West Bank counter', pts: [[700.5, 830.5], [684, 880], [668, 940], [652, 980], [634, 990.5], [606.5, 990.5], [606.5, 1047.5], [470, 1047.5], [444, 1047.5], [400.5, 1047.5], [400.5, 1033.5], [400.5, 1026]] },
    { id: 'banks', n: 'West Bank → Exchange Bridge → East Bank', pts: [[400.5, 1033.5], [400.5, 1047.5], [444, 1047.5], [496, 1047.5], [562.5, 1047.5], [562.5, 1044.2], [562.5, 1038]] },
    { id: 'return', n: 'East Bank → Bell Street → Crown Bridge → Guild Street market', pts: [[562.5, 1038], [562.5, 1047.5], [548.5, 1047.5], [548.5, 990.5], [494, 990.5], [470, 990.5], [416.5, 990.5], [416.5, 940.5], [426.5, 940.5], [426.5, 945.5]] },
    { id: 'king', n: 'West Bank → Castle Lane → Crown Green → drawbridge → courtyard → throne', pts: [[400.5, 1033.5], [389.5, 1033.5], [388.5, 1004], [388.5, 990.5], [381.5, 990.5], [372, 990.5], [340.5, 990.5], [313.5, 980], [313.5, 967], [313.5, 958], [313.5, 952.5]] },
    { id: 'cargo', n: 'Dock → Customs House → King’s Warehouse → Exchange Square market', pts: [[393.5, 1121.5], [393.5, 1112.5], [395.5, 1112.5], [395.5, 1108.5], [395.5, 1112.5], [334.5, 1112.5], [334.5, 1108.5], [334.5, 1112.5], [416.5, 1112.5], [416.5, 1055.5], [436.5, 1055.5]] } ]
};
const AB = { built: false, mask: null, b: {}, anchors: {}, homes: [], spawns: [], mine: null, cem: null };   // mine: 1 = mountain face, 2 = mine floor (AB_PLAN.mine.rect)
Object.assign(ANN_ZONE_NAME, { abeerdoom: 'Abeerdoom · protected', abgrave: 'Abeerdoom Cemetery · unguarded', crownlands: 'The Crownlands · wilderness' });
Object.assign(ANN_ZONE_MUSIC, { abeerdoom: '02-lanterns-on-the-quay', abgrave: '04-the-empty-watch', crownlands: '05-beyond-the-tidegate' });
Object.assign(ANN_SHOPS, {
  jeweller: ['ring', 'bracelet', 'necklace'],
  carpenter: ['hatchet', 'pine', 'wooden_shield', 'buckler', 'repairkit', 'strap'],
  weaponsmith: ['dagger', 'kryss', 'spear', 'sword', 'battleaxe', 'glaive', 'mace', 'waraxe', 'hammer', 'bardiche'] });   // Hammer & Mail by the King's Mine
if (typeof SK !== 'undefined' && SK.TRAINERS && !SK.TRAINERS.weaponsmith) SK.TRAINERS.weaponsmith = ['blacksmithy', 'armslore'];

const abIn = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
/* zone of a global tile, or null outside the capital and the Crownlands */
function abZone(x, y) {
  if (!AB.built) return null;
  if (abIn(AB_PLAN.grave, x, y)) return 'abgrave';
  if (abIn(AB_PLAN.box, x, y) && tAt(x, y) !== T.WA) return 'abeerdoom';
  const m = AB.mask; if (m && x >= 0 && y >= 0 && x < W && y < H && m[y * W + x]) return tAt(x, y) === T.WA ? 'sea' : 'crownlands';
  return null;
}
/* the new land, its coast and wilderness: only open sea is filled; Brackenwold, the Saltmarsh isle and the old mainland stay as they were */
function* abLand(r) {
  const L = AB_PLAN.land, x0 = 30, y0 = 630, x1 = 962, y1 = 1320, w = x1 - x0, h = y1 - y0, nA = annNoise(r, 34, w, h), nB = annNoise(r, 34, w, h), nF = annNoise(r, 16, w, h), nF2 = annNoise(r, 6, w, h);
  const mask = AB.mask = new Uint8Array(W * H), calm = (x, y) => abIn([AB_PLAN.box[0] - 30, AB_PLAN.box[1] - 40, AB_PLAN.box[2] + 30, AB_PLAN.box[3] + 10], x, y) || (x > 840 && y < 800);
  for (let y = y0; y <= y1; y++) { if (y % 24 === 23) yield; for (let x = x0; x <= x1; x++) {
    if (tAt(x, y) !== T.WA || abIn(AB_PLAN.skaraBox, x, y) || y < 640) continue;
    const ja = nA(x - x0, y - y0) - .5, jb = nB(x - x0, y - y0) - .5, k = calm(x, y) ? 0 : 1;
    if (!annInPoly(x + ja * 40 * k, y + jb * 40 * k, L)) continue;
    mask[y * W + x] = 1; tSet(x, y, T.G);
  } }
  yield;
  // join the old mainland's beach where the Crownlands meet it (north of Bracken Sound)
  for (let y = 650; y <= 800; y++) for (let x = 860; x <= 962; x++) if (tAt(x, y) === T.SA && !abIn(AB_PLAN.skaraBox, x, y)) { let sea = false; for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (tAt(x + dx, y + dy) === T.WA) sea = true; if (!sea) tSet(x, y, T.G); }
  yield;
  // beaches, then woods (the Kingswood in the north-west), meadows and scattered rock
  for (let y = y0; y <= y1; y++) { if (y % 128 === 127) yield; for (let x = x0; x <= x1; x++) { if (!mask[y * W + x] || tAt(x, y) !== T.G) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (tAt(x + dx, y + dy) === T.WA) { tSet(x, y, T.SA); break; } } }
  yield;
  for (let y = y0; y <= y1; y++) { if (y % 128 === 127) yield; for (let x = x0; x <= x1; x++) {
    if (!mask[y * W + x] || tAt(x, y) !== T.G || abIn(AB_PLAN.box, x, y)) continue;
    const f = nF(x - x0, y - y0) * .7 + nF2(x - x0, y - y0) * .3, west = x < 250;
    if (f > (west ? .46 : .62) && r() < (west ? .5 : .3)) tSet(x, y, T.TR); else if (r() < .004) tSet(x, y, T.MR); else if (hash(x, y) % 113 === 0 && f < .3) tSet(x, y, T.RK);
  } }
  yield;
  // one tree in a 3×3 cell, so every wood stays walkable (as the mainland)
  { const cell = new Set(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!mask[y * W + x] || tAt(x, y) !== T.TR) continue; const k = Math.floor(x / 3) + ',' + Math.floor(y / 3); if (x % 3 === 2 || y % 3 === 2 || cell.has(k)) tSet(x, y, T.G); else cell.add(k); } }
}

/* ---------------- the builder (called by genWorld after the frontier) ---------------- */
function* genAbeerdoom(carve, disc) {   // in steps (genWorldSteps, src/game.js)
  const M = AB_PLAN, r = mulberry(2072), S = tSet, Gt = tAt;   // its own seeded stream: nothing else in the world moves
  yield* abLand(r); yield;
  const [bx0, by0, bx1, by1] = M.box, mark = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) AB.mask[y * W + x] = 1; };
  const lm = (kind, x, y, o) => { o = o || {}; const p = place('__lm', x, y, { d: o.d !== undefined ? o.d : x + y }); p.draw = LMD[kind]; p.lm = kind; Object.assign(p, o.extra || {}); if (o.col) addCol(x - o.col, y - o.col, x + o.col, y + o.col); return p; };
  const fill = (rect, t, only) => { const [x0, y0, x1, y1] = rect; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (only && !only(Gt(x, y))) continue; S(x, y, t); mark(x, y); } };
  const water = (pts, hw) => annAlong(pts, hw + 1.3, (x, y, d) => { if (d <= hw) S(x, y, T.WA); else if (Gt(x, y) !== T.WA) S(x, y, T.SH); mark(x, y); });
  const land = t => t !== T.WA && t !== T.SH;
  // 1. clear the city ground (and the slope north of it) to open grass
  for (let y = by0 - 14; y <= by1; y++) for (let x = bx0 - 4; x <= bx1 + 2; x++) { if (!annInPoly(x, y, M.land)) continue; S(x, y, T.G); mark(x, y); }
  yield;
  // 2. water: the harbour, the river, the royal moat and the Kingsditch, the estate moat, the garden pond
  for (const h of M.harbour) fill(h, T.WA);
  disc(M.river[0][0], M.river[0][1], 5, (x, y) => { S(x, y, T.WA); mark(x, y); });
  water(M.river, M.riverHw);
  const ring = (o, i) => { const [ox0, oy0, ox1, oy1] = o, [ix0, iy0, ix1, iy1] = i; for (let y = oy0; y <= oy1; y++) for (let x = ox0; x <= ox1; x++) { if (abIn(i, x, y)) continue; const e = Math.min(x - ox0, ox1 - x, y - oy0, oy1 - y); S(x, y, e === 0 ? T.SH : T.WA); mark(x, y); } void ix0; void iy0; void ix1; void iy1; };
  ring(M.moat.outer, M.moat.inner); water(M.ditch, M.ditchHw); ring(M.holdMoat.outer, M.holdMoat.inner);
  { const [px, py, rx, ry] = M.pond; for (let y = py - ry - 1; y <= py + ry + 1; y++) for (let x = px - rx - 1; x <= px + rx + 1; x++) { const d = Math.hypot((x - px) / rx, (y - py) / ry); if (d < 1) S(x, y, T.WA); else if (d < 1.25) S(x, y, T.SH); } }
  // 2b. the King's Mine: the mountain, the cave inside it, the adit, pillars and loose boulders
  abMineCarve(r, S, Gt, mark);
  // 3. the castle and the hold: curtain walls (castle stone), the gate gaps, paved court, gardens, yards
  const C = M.castle, curtain = (wr, thick, gaps) => { const [x0, y0, x1, y1] = wr; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const e = Math.min(x - x0, x1 - x, y - y0, y1 - y); if (e >= thick) continue; if (gaps.some(g => abIn(g, x, y))) { S(x, y, T.RD); continue; } S(x, y, T.CW); } };
  fill([C.wall[0], C.wall[1], C.wall[2], C.wall[3]], T.G);
  curtain(C.wall, 2, [C.gate]); fill(C.court, T.RD); fill(C.gardens, T.HB); fill(C.yard, T.DI); fill(C.lane, T.DI); fill(C.rose, T.G);
  fill([C.court[0] + 46, 1017, C.court[0] + 54, 1021], T.DI);   // a cart way from the court to the stores
  const Hd = M.hold; fill(Hd.wall, T.G); curtain(Hd.wall, 1, [Hd.gate]); fill(Hd.court, T.RD); fill([Hd.gate[0], Hd.court[3], Hd.gate[2], Hd.gate[3] - 1], T.RD);
  // the cemetery (owner, 2026-11-29: "fence, buildings inside, grave pits"): an iron fence with the gate on the north road, a cross of
  // dirt aisles, the Royal Mausoleum and the Chapel of Rest, the crypt, a dead oak, rows of headstones over turned earth, open graves
  abCemetery(S, Gt);
  // 4. squares, yards, then streets on top, then the bridges (their decks replace water; parapets stand on the water edges)
  for (const a of M.areas) fill(a.rect, T[a.t], land);
  const keepTown = ANN.zones.filter(z => z.id === 'skaraland');   // the East Road stops at the landing's edge: old towns stay tile-for-tile as they were
  for (const st of M.streets) annAlong(st.pts, st.w, (x, y) => { const t = Gt(x, y); if (keepTown.some(z => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1)) return; if (t === T.WA || t === T.SH || t === T.CW || t === T.WL || t === T.FL) return; S(x, y, T[st.t]); mark(x, y); });
  for (const b of M.bridges) { const [x0, y0, x1, y1] = b.rect, t = T[b.t];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = Gt(x, y); S(x, y, k === T.WA || k === T.SH || k === T.BR || k === T.SBR ? t : T.RD); }
    if (b.t === 'SBR') for (const yy of [y0 - 1, y1 + 1]) { const ey = yy + (yy === y0 - 1 ? 1 : 0); let run = 0;
      for (let x = x0; x <= x1; x++) if (Gt(x, yy) === T.WA || Gt(x, yy) === T.SH) { const p = place('ab_parapet', x, ey, { d: x + yy + .5 }); p.draw = abParapet; run++; }
      if (run) for (const px of [x0, x1 + 1]) { const p = place('ab_bridgepost', px, ey, { d: px + yy + .6 }); p.draw = abBridgePost; } } }
  yield;
  // 5. buildings (kit modules: grey granite for civic stone, limewash plaster homes, dark timber workshops), then door paths
  const mat = (m, role) => kitTownMat('abeerdoom', m, role);
  const doorPath = (bx, by, side) => { const st = side === 'S' ? 1 : -1; for (let k = 0; k < 12; k++) { const yy = by + k * st, t = Gt(bx, yy); if (k && (t === T.RD || t === T.DI || t === T.SBR || t === T.BR)) break; if (t === T.G || t === T.HB || t === T.TR || t === T.MR) S(bx, yy, T.DI); else if (k) break; } };
  const sidePath = (bx, by, side) => { const st = side === 'E' ? 1 : -1; for (let k = 0; k < 12; k++) { const xx = bx + k * st, t = Gt(xx, by); if (k && (t === T.RD || t === T.DI || t === T.SBR || t === T.BR)) break; if (t === T.G || t === T.HB || t === T.TR || t === T.MR) S(xx, by, T.DI); else if (k) break; } };
  const build = (b, home) => {
    const wr = b.wing ? (b.turn || b.door === 'E' || b.door === 'W' ? [b.x + b.w, b.wing.at === 'S' ? b.y + b.d - b.wing.d : b.y] : [b.wing.at === 'E' ? b.x + b.w - b.wing.w : b.x, b.y + b.d]) : null;   // an L wing (Building shapes Stage 3)
    for (const [rx, ry, rw, rd] of [[b.x, b.y, b.w, b.d], ...(wr ? [[wr[0], wr[1], b.wing.w, b.wing.d]] : [])]) for (let y = ry - 1; y <= ry + rd; y++) for (let x = rx - 1; x <= rx + rw; x++) { const t = Gt(x, y); if (t === T.TR || t === T.MR || t === T.RK) S(x, y, T.G); }
    const B = (b.wing ? kitBuildingL : kitBuilding)(b.x, b.y, b.w, b.d, b.door, mat(b.mat, home ? 'ab_home' : b.role), home ? 'house' : b.role, { open: b.open, turn: b.turn, gable: b.gable, wing: b.wing });
    Object.assign(B, { id: home ? b.id : 'ab_' + b.id, n: b.n, kind: b.kind, town: 'abeerdoom', beds: home ? 2 : 0 });
    if (b.open && typeof ENV_SPR !== 'undefined' && ENV_SPR.floor_earth) B.floor = 'floor_earth';
    if (!b.open && b.door !== 'E' && b.door !== 'W') doorPath(b.x + (b.w >> 1), b.door === 'S' ? b.y + b.d : b.y - 1, b.door);
    else if (!b.open && B.door && B.door.axis === 'z') sidePath(B.door.side === 'E' ? B.door.x : B.door.x - 1, B.door.y, B.door.side);   // an east or west door (a gable door, a lone turned house) gets its path to the street too
    for (const wg of B.wings || []) if (wg.door) { const d = wg.door; if (d.axis === 'z') sidePath(d.side === 'E' ? d.x : d.x - 1, d.y, d.side); else doorPath(d.x, d.side === 'S' ? d.y : d.y - 1, d.side); }   // an L wing's own door
    return B; };
  for (const b of M.buildings) AB.b[b.id] = build(b);
  AB.homes = M.homes.map(([x, y, w, d, door, mt, wg], i) => { const b = { id: 'ab_home' + (i + 1), n: 'House', x, y, w, d, door, turn: door === 'N' || door === 'S' ? i % 2 : 0, mat: mt || 'timber', kind: 'home', wing: wg }; const B = build(b, true); AB.b[b.id] = B; return Object.assign({ B }, b); });
  // the lanes: an E house and the W house across from it share a north-south lane, cut from the street at each end through the door tiles
  for (const h of AB.homes) if (h.door === 'E') { const o = AB.homes.find(q => q.door === 'W' && q.y < h.y + h.d && h.y < q.y + q.d && q.x > h.x + h.w && q.x - h.x - h.w <= 6); if (!o) continue;
    const x0 = h.x + h.w, x1 = o.x - 1, y0 = Math.min(h.y, o.y), y1 = Math.max(h.y + h.d, o.y + o.d) - 1, lay = (x, y) => { const t = Gt(x, y); if (t === T.G || t === T.HB || t === T.TR || t === T.MR || t === T.DI) S(x, y, T.DI); };
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) lay(x, y);
    for (const st of [-1, 1]) for (let k = 1; k < 16; k++) { const y = st < 0 ? y0 - k : y1 + k; if (Gt(x0, y) === T.RD || Gt(x1, y) === T.RD || Gt(x0, y) === T.SBR) break; for (let x = x0; x <= x1; x++) lay(x, y); } }
  yield;
  // 6. stations: the Kingsforge (forge + anvil), the joinery bench, the tannery; the shrine on the square (the soul's binding and the new arrival)
  { const f = AB.b.forge, fx = f.x + 2, fy = f.y + 3; S(fx, fy, T.FG); S(fx + 1, fy + 1, T.AN); STATIONS.push({ k: 'forge', x: fx, y: fy, town: 'abeerdoom' }, { k: 'anvil', x: fx + 1, y: fy + 1, town: 'abeerdoom' });
    const j = AB.b.joinery; S(j.x + 2, j.y + 1, T.BN); S(j.x + 7, j.y + 1, T.BN); STATIONS.push({ k: 'bench', x: j.x + 2, y: j.y + 1, town: 'abeerdoom' }, { k: 'bench', x: j.x + 7, y: j.y + 1, town: 'abeerdoom' });
    const c = AB.b.mint; void c;
    // the King's Mine forge yard: a smelting forge and an anvil in the open, under the mountain
    const A = M.anchors, [mfx, mfy] = [Math.floor(A.mine_forge[0]) - 1, Math.floor(A.mine_forge[1]) - 2]; S(mfx, mfy, T.FG); S(mfx + 2, mfy, T.AN);
    STATIONS.push({ k: 'forge', x: mfx, y: mfy, town: 'abeerdoom' }, { k: 'anvil', x: mfx + 2, y: mfy, town: 'abeerdoom' });
    // the Castle Kitchens hearth: a permanent public cooking fire against the north wall, east of the butcher's block and clear of the south door
    const kc = AB.b.kitchens; if (kc) { const hx = kc.x + 11, hy = kc.y + 1; S(hx, hy, T.FP); STATIONS.push({ k: 'fire', x: hx, y: hy, town: 'abeerdoom' }); }
    // Mortar & Moon: the capital's alchemy still (Abeerdoom had none, so a starting alchemist could not brew a single potion); west side inside, clear of the north door, the walk in and Nim Halloway
    const mm = AB.b.mortar; if (mm) { const sx = mm.x + 1, sy = mm.y + 3; S(sx, sy, T.ST); STATIONS.push({ k: 'still', x: sx, y: sy, town: 'abeerdoom' }); } }
  S(M.shrine[0], M.shrine[1], T.AK); SHRINES.push({ id: 'abeerdoom', n: 'Abeerdoom shrine', x: M.shrine[0], y: M.shrine[1] });
  // 7. lamps along the main routes, on the bridges' ends and at the gates
  for (const [x, y] of [[412, 1036], [446, 1036], [412, 1061], [446, 1060], [384, 986], [384, 995], [418, 986], [418, 942], [418, 914], [418, 870], [466, 1044], [466, 1052], [498, 1044], [498, 1052],
    [466, 986], [496, 986], [488, 870], [520, 864], [546, 986], [550, 1044], [550, 1052], [604, 986], [626, 984], [626, 996], [300, 1108], [328, 1108], [418, 1110], [470, 1108], [500, 1108],
    [356, 864], [608, 1044], [446, 1110], [550, 1108]]) if (Gt(x, y) === T.G || Gt(x, y) === T.DI || Gt(x, y) === T.RD) S(x, y, T.LP);
  // 8. anchors
  AB.anchors = {}; for (const [k, [x, y]] of Object.entries(M.anchors)) { const o = { k, x, y }; AB.anchors[k] = o; ANN.anchors['ab_' + k] = o; ANN.anchorList.push(o); }
  yield;
  // 9. dressing: castle towers and gatehouse, the throne and banners, the square, the docks, the cemetery, gardens
  for (const [x, y] of C.towers) lm('ab_tower', x, y, { col: 1.15, d: x + y + 1 });
  for (const [x, y] of Hd.towers) lm('ab_tower', x, y, { col: .9, d: x + y + 1, extra: { small: 1 } });
  for (const [x, y] of C.gateTowers) lm('ab_gatetower', x, y, { col: .95, d: x + y + 1 });
  lm('ab_portcullis', 377.05, 990.5, { d: 377 + 990.5 + .9 }); lm('ab_drawbridge', 381, 990.5, { d: 1365 });   // the deck is ground: under everyone who can stand on it (its nearest corner is 377.6 + 988.1); at the middle of the bridge it covered whoever walked the gate half (Discord, 2026-12-28)
  for (const [dy, d] of [[-2.3, 1368.5], [2.5, 1377.6]]) lm('ab_drawchain', 381, 990.5, { d, extra: { dy } });   // the far chain just over the arch, behind people; the near one in front of them
  lm('ab_portcullis', 463.6, 858.1, { d: 463.6 + 858 + .9, extra: { small: 1 } });
  { const [tx, ty] = C.throne; lm('ab_canopy', tx, ty - .45, { d: tx + ty - 1 }); lm('ab_throne', tx, ty, { col: .45 }); for (const dx of [-5, 5]) lm('ab_banner', tx + dx, ty - .5, { d: tx + dx + ty - 1 });
    for (const dx of [-9, -3, 3, 9]) for (const dy of [5.5, 10.5]) lm('ab_pillar', tx + dx, ty + dy, { col: .3 }); lm('rug', tx + .5, ty + 6, { extra: { len: 8 } }); }
  for (const [x, y] of [[372.6, 984], [372.6, 997], [384.4, 984], [384.4, 997], [312, 966.3], [316, 966.3]]) lm('ab_banner', x, y, { d: x + y + .2, extra: { pole: 1 } });
  for (const [x, y] of [[344.5, 972.5], [348.5, 972.5], [352.5, 972.5]]) lm('dummy', x, y, { col: .3 });   // the courtyard's well went in masterplan Stage 2: the court is ceremonial (TD_AUTHORED castle_court)
  lm('monument', 394.5, 990.5, { col: .7, extra: { royal: 1 } });   // the King’s Lantern on Crown Green
  { const A = M.anchors; lm('noticeboard', A.noticeboard[0], A.noticeboard[1], { col: .2 }); lm('wagon', A.cart[0], A.cart[1], { col: .9 }); lm('hitch', A.packhorse[0] + 1.6, A.packhorse[1] - .2); lm('ab_packhorse', A.packhorse[0], A.packhorse[1], { col: .45 });
    /* the square's stalls, well and benches are authored decoration now (TD_AUTHORED in src/towndecor.js, masterplan Stage 1) */ }
  for (const x of [351, 393, 433, 521, 557]) { for (let y = 1123; y <= 1140; y++) { const k = Gt(x, y); if (k === T.WA || k === T.SH) { S(x, y, T.BR); S(x + 1, y, T.BR); S(x + 2, y, T.BR); } }
    for (const [px, py] of [[x, 1140], [x + 3, 1140], [x, 1132], [x + 3, 1132]]) place('dock_piling', px + .1, py + .5); lm('boat', x + 8, 1135, { extra: { big: 1, o: 'z', ship: 'caravel' } }); }
  for (const [x, y] of [[360, 1118], [378, 1117], [410, 1118], [446, 1118], [510, 1118], [530, 1117], [566, 1118]]) { place('crate_shipping', x + .5, y + .5, { col: true }); place('barrel_dock', x + 1.6, y + .3, { col: true }); }
  for (const [x, y] of [[396, 1122], [436, 1122], [524, 1122], [560, 1122]]) place('bollards_rope', x + .5, y + .4, { col: true });
  lm('ab_watchtower', 468.5, 1119.5, { col: 1 }); abCemeteryDress(lm);
  lm('ab_gazebo', M.anchors.gazebo[0], M.anchors.gazebo[1], { col: .8 }); for (const [x, y] of [[562.5, 906], [596, 936], [560, 936], [598, 904]]) lm('bigtree', x, y, { col: .35 });
  for (const [x, y] of [[390, 918], [406, 932], [398, 928]]) lm('bigtree', x + .5, y + .5, { col: .35 }); lm('ab_bandstand', 398.5, 924.5, { col: .9 });
  for (const [x, y] of [[346, 1030], [366, 1028], [350, 1052], [370, 1054], [266, 930], [300, 934], [340, 932], [370, 930]]) lm('bigtree', x + .5, y + .5, { col: .35 });
  { const W2 = M.anchors; lm('trough', 291.5, 1103.5, { col: .4 }); lm('hay', 296.6, 1102.4, { col: .5 }); for (let x = 276; x <= 302; x++) for (const y of [1102, 1108]) if (Gt(x, y) === T.DI && (x < 286 || x > 289)) S(x, y, T.FN); void W2; }
  lm('ab_tower', 118.5, 982.5, { col: 1.1, d: 118 + 982 + 1 });   // Westwatch: an old watchtower at the end of the West Road
  // interiors: reuse the Mynoc furniture rules by building kind; the throne hall, barracks and the rest have their own
  for (const b of M.buildings) abFurnish(b, lm);
  for (const h of AB.homes) annMynocFurnish({ x: h.x, y: h.y, w: h.w, d: h.d, kind: 'home', home: 2, id: h.id }, lm);
  // shop signs: genShopSigns (src/shopicons.js) hangs the painted sign on every shop in every town (owner, 2026-12-18)
  // signs along the routes
  const sign = (x, y, lines) => { lm('sign', x, y, { col: .12 }); ANN.signs.push({ x, y, lines }); };
  sign(636.5, 984.5, ['Abeerdoom · East Gate', '← East Bank · Exchange Bridge · West Bank', '→ the East Road to Brackenwold and the mainland']);
  sign(445.5, 1042.5, ['Exchange Square', '→ Exchange Bridge · East Bank', '↑ King’s Way · Guild Street', '↖ Crown Green · the Royal Castle', '↓ the Royal Docks']);
  sign(497.5, 1043.5, ['East Row', '→ East Bank', '← Exchange Bridge · West Bank']);
  sign(419.5, 993.5, ['Crown Road', '← Crown Green · the Royal Castle', '→ Crown Bridge · Hall of Lanterns']);
  sign(306.5, 1107.5, ['West Gate · the King’s Mews', '← the West Road to Westwatch', '↙ the Sunken Bell (a short walk)', '→ the Royal Docks · Exchange Square']);
  sign(361.5, 872.5, ['North Road', '↖ Abeerdoom Cemetery (unguarded)', '→ North Bridge · Lute Quarter']);
  sign(700.5, 826.5, ['↙ Abeerdoom, the royal capital', '→ Brackenwold landing · the forest road']);
  sign(946.5, 872.5, ['← Abeerdoom, the royal capital', '↓ Brackenwold ferry']);
  // 10. hearth and window light where people gather at night
  for (const [x, y, rr] of [[313.5, 950, 6], [426, 877, 5], [454, 979, 6], [397, 1069, 5], [429, 1100, 6], [563, 875, 5], [400, 1026, 4], [562, 1038, 4], [567, 975, 6], [402, 901, 5]]) LIGHTS.push({ x, y, r: rr });
  // 11. zones, the town marker, labels, the moongate, the boat
  ANN.towns.push({ id: 'abeerdoom', n: 'Abeerdoom', x: 414, y: 1050 });
  for (const [n, x, y, minor] of M.labels) ANN.labels.push({ n, x, y, minor: !!minor });
  { const g = { id: 'abeerdoom', n: 'Abeerdoom', x: M.gate[0] + .5, y: M.gate[1] + .5 }; disc(g.x, g.y, 3.5, (x, y) => { S(x, y, T.RD); mark(x, y); }); ANN.gates.push(g); lm('gate', g.x, g.y);
    for (const [x, y] of [[648.5, 1004.5], [660.5, 1004.5], [654.5, 1015.2]]) lm('stone', x, y, { col: .3 }); }
  /* the royal packet's Vespar end: the north end of Vespar's pier, moved by the same rigid shift the stretch gave Vespar (read off the
     'moon' route, whose Vespar end is on that pier in local (1029.5 + AO, 596.5)); this route is pushed after the stretch, so it must not
     use the local frame (it once landed 325 tiles west of the piers) */
  { const vm = ANN.routes.find(r => r.id === 'moon'), dx = vm.a.x - (1029.5 + AO), dy = vm.a.y - 596.5;
    ANN.routes.push({ id: 'royal', kind: 'boat', a: { x: 393.5, y: 1137.5, n: 'the Royal Docks' }, b: { x: 1029.5 + AO + dx, y: 590.6 + dy, n: 'Vespar' } }); }
  for (const [x0, y0, x1, y1] of M.prot) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!abIn(M.grave, x, y) && x < W && y < H) PROT[y * W + x] = 1;
  // 12. people (bound to their buildings by role), the royal court and the guard
  abPeople();
  // 13. the cemetery's dead: easy first loot and training (owner's rule: every city keeps one, as the classic towns did)
  const [gx0, gy0, gx1, gy1] = M.grave, gcx = (gx0 + gx1) / 2 + 2, gcy = (gy0 + gy1) / 2 + 2;
  // cem: 'abeerdoom' gives these kills the cemetery first-loot roll (cemLoot), as in the other towns
  // by day a few easy dead; at night more rise, with a skeletal knight, and now and then the lich (both sink at dawn)
  for (const s of [{ type: 'skeleton', max: 3, night: 6, r: 22 }, { type: 'zombie', max: 2, night: 3, r: 20 }, { type: 'ghoul', max: 1, night: 2, r: 20 }, { type: 'skeletal_knight', max: 0, night: 1, r: 16 }, { type: 'lich', max: 0, night: 1, r: 8, delay: 1800, rare: 1 }]) {
    if (!MON[s.type] && !(typeof B2 !== 'undefined' && B2[s.type])) continue;
    const sp = { type: s.type, x: gcx, y: gcy, r: s.r, max: s.max, n: 0, next: 0, region: 'graves:abeerdoom', ab: 1, cem: 'abeerdoom', nightMax: s.night }; if (s.delay) { sp.delay = s.delay; sp.next = 600; } SPAWNS.push(sp); AB.spawns.push(sp); }
  // the King's Mine: the portal at the adit, spoil, ore cart and rails, lanterns inside, the forge yard's chimney and tub
  { const A = M.anchors, mx = A.mine_mouth[0], my = A.mine_mouth[1];
    lm('portal', mx, my - 1.6, { d: Math.floor(mx) + Math.floor(my) }); lm('spoil', mx + 7, my + .4, { col: .8 }); lm('ore_cart', mx + 4.2, my + 2.2, { col: .45 }); lm('timber', mx - 5.6, my + 1.2, { col: .4 });
    lm('lantern', mx - 2.2, my - .4); lm('lantern', mx + 2.2, my - .4);
    for (const [x, y] of [[mx, 836], [mx, 824], [580, 810], [604, 810], [592, 802], [612, 806], [574, 804]]) { if (abMineAt(Math.floor(x), Math.floor(y)) === 2) lm('lantern', x, y); LIGHTS.push({ x, y, r: 4.5 }); }
    const fx = Math.floor(A.mine_forge[0]) - 1, fy = Math.floor(A.mine_forge[1]) - 2;
    lm('chimney', fx + .5, fy - .7, { d: fx + fy + .2 }); lm('bellows', fx - .5, fy + .3); lm('slack_tub', fx + 3.6, fy + 1.2, { col: .3 }); lm('rack', fx - 2.4, fy + .4); lm('ore_bin', fx + 6.2, fy + .6, { col: .4 });
    lm('awning', fx + 1.5, fy + 1.4); LIGHTS.push({ x: fx + .5, y: fy + .5, r: 5 });
    sign(588.5, 864.6, ['The King’s Mine', '↑ the mine: mine the mountain and the cave floor (bring a pickaxe)', '← the mine forge · Tobias Ironhand', '→ Hammer & Mail · armour and weapons']); }
  SF_ART.whenQuiet(abArtWarm);
  AB.built = true;
}


/* ---------------- the King's Mine (owner, 2026-11-29) ---------------- */
function abMineCarve(r, S, Gt, mark) {
  const Mi = AB_PLAN.mine, [rx0, ry0, rx1, ry1] = Mi.rect, mw = rx1 - rx0 + 1, M8 = AB.mine = new Uint8Array(mw * (ry1 - ry0 + 1));
  const set = (x, y, v) => { M8[(y - ry0) * mw + (x - rx0)] = v; };
  const n = (x, y, k) => ((hash(x * 3 + k, y * 5 - k) % 1000) / 1000 - .5);   // tile noise for a ragged mountain and cave edge
  const [cx, cy] = Mi.c, cv = Mi.cave, [ax0, ay0, ax1, ay1] = Mi.adit;
  for (let y = ry0; y <= ry1; y++) for (let x = rx0; x <= rx1; x++) {
    const t = Gt(x, y); if (t === T.WA || t === T.SH) continue;
    const d = Math.hypot((x - cx) / Mi.rx, (y - cy) / Mi.ry) + n(x >> 1, y >> 1, 1) * .16;
    if (d >= 1) continue;
    const dc = Math.hypot((x - cv.c[0]) / cv.rx, (y - cv.c[1]) / cv.ry) + n(x >> 1, y >> 1, 2) * .22, adit = x >= ax0 && x <= ax1 && y >= ay0 && y <= ay1;
    if (dc < 1 || adit) { S(x, y, T.CF); set(x, y, 2); } else { S(x, y, T.CL); set(x, y, 1); }
    mark(x, y);
  }
  // stone pillars that hold the roof up, and loose boulders on the floor (T.RK: mineable as before)
  for (const [px, py] of [[576, 806], [604, 804], [586, 816], [610, 814], [596, 802]]) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (abMineAt(px + ox, py + oy) === 2) { S(px + ox, py + oy, T.CL); set(px + ox, py + oy, 1); }
  for (const [bx, by] of [[570, 812], [582, 803], [600, 818], [615, 808], [592, 799], [578, 818]]) if (abMineAt(bx, by) === 2) S(bx, by, T.RK);
  // keep the adit and a clear lane from it to the middle of the cave
  for (let y = 808; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) if (abMineAt(x, y)) { S(x, y, T.CF); set(x, y, 2); }
}
/* 1 = a mountain tile, 2 = a mine-floor tile, 0 = neither */
function abMineAt(x, y) { const M8 = AB.mine; if (!M8) return 0; const [rx0, ry0, rx1, ry1] = AB_PLAN.mine.rect; if (x < rx0 || y < ry0 || x > rx1 || y > ry1) return 0; return M8[(y - ry0) * (rx1 - rx0 + 1) + (x - rx0)]; }
/* UO-style mining: the mountain itself and the whole mine floor are ore (src/game.js nodeAt asks here for tiles NODE does not know) */
function abMineNode(x, y, t) {
  const m = abMineAt(x, y); if (!m) return null;
  if (m === 1 && t === T.CL) return { kind: 'node', x, y, t, skill: 'mining', name: 'mountainside' };
  if (m === 2 && t === T.CF) return { kind: 'node', x, y, t, skill: 'mining', name: 'mine floor' };
  return null;
}
/* ore grade in the mine: the outer faces and the front of the cave are iron (tier 0, for beginners); the back of the cave is
   richer (tier 1), with the odd better seam (tier 2). -1 = not the mine */
/* PL-09-01: the trees of the starter grounds (WILDS_STARTER.safe round the gates) are common pine a new character can fell. Every tree on
   the mainland was grade 2 or better (Lumberjacking 30), so Timber for the Hearth, the crook and Maud's pine logs could not be done and
   nobody who began in the capital could learn the axe. The odd rich tree (one in 41, as everywhere) stays; past the ring nothing changes */
function abGroveTier(x, y) {
  if (tAt(x, y) !== T.TR || typeof wildsStarterGates !== 'function') return -1;
  let G = abGroveTier.gates; if (!G) { G = wildsStarterGates(); if (G.length) abGroveTier.gates = G; }
  const R = WILDS_STARTER.safe; if (!G.some(g => Math.hypot(x - g[0], y - g[1]) < R)) return -1;
  return hash(x, y) % 41 === 0 ? 3 : 0;
}
function abMineTier(x, y) {
  const m = abMineAt(x, y); if (!m) return -1; const h = hash(x, y);
  if (m === 1) return h % 19 === 0 ? 1 : 0;
  return y >= AB_PLAN.mine.cave.c[1] ? (h % 13 === 0 ? 1 : 0) : (h % 23 === 0 ? 2 : 1);
}

/* ---------------- castle stone art (src/abeerdoom-art.js, tools/abeerdoom/stone_v2.py) ---------------- */
const AB_IMG = {};
function abImg(n) {
  if (typeof AB_ART === 'undefined' || !AB_ART[n] || typeof Image === 'undefined') return null;
  let i = AB_IMG[n]; if (!i) { i = AB_IMG[n] = SF_ART.img(AB_ART[n], { count: SF_ART.st.world, low: !SF_ART.st.world }); }
  return i.complete && i.naturalWidth ? i : null;
}
/* draw a stone piece whose footprint's north corner is tile corner (x0, y0); false while the image is not ready */
function abSpr(g, n, x0, y0) { const im = abImg(n); if (!im) return false; const p = AB_ART_PIV[n], X = Math.round(SX(x0, y0) - p[0]), Y = Math.round(SY(x0, y0) - p[1]), a = g.globalAlpha;
  if (COVER.on && coversYou(X, Y, im.width, im.height)) g.globalAlpha = a * .45; g.drawImage(im, X, Y); g.globalAlpha = a; return true; }   // a tower in front of you fades (game.js drawPiece)
/* a hanging iron chain from (x0, y0) to (x1, y1) in screen pixels (the drawbridge's lifting chains): an eye bolt at the low end, a dark
   chain hole at the high end, links every 4.5 px alternating face-on and edge-on, outlined dark with a lit upper edge */
function abChain(g, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 2) return; const ux = dx / L, uy = dy / L, ang = Math.atan2(dy, dx), n = Math.max(2, Math.round(L / 4.5));
  g.save(); g.lineCap = 'round';
  g.fillStyle = '#17120e'; g.beginPath(); g.ellipse(x1, y1, 3.2, 2.4, 0, 0, 7); g.fill();                         // the chain hole in the wall
  g.strokeStyle = '#1c1712'; g.lineWidth = 2.6; g.beginPath(); g.arc(x0, y0 - 1.5, 2.6, 0, 7); g.stroke();             // the eye bolt on the deck
  g.strokeStyle = '#8b8b88'; g.lineWidth = 1; g.beginPath(); g.arc(x0, y0 - 1.5, 2.6, Math.PI, 2 * Math.PI); g.stroke();
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, cx = x0 + dx * t, cy = y0 + dy * t;
    if (i % 2 === 0) {   // face-on: an open oval along the chain
      g.strokeStyle = '#1c1712'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(cx, cy, 3.1, 1.8, ang, 0, 7); g.stroke();
      g.strokeStyle = '#7d7d79'; g.lineWidth = 1.1; g.beginPath(); g.ellipse(cx, cy, 3.1, 1.8, ang, 0, 7); g.stroke();
      g.strokeStyle = '#b9b8b2'; g.lineWidth = .9; g.beginPath(); g.ellipse(cx, cy, 3.1, 1.8, ang, Math.PI * 1.05, Math.PI * 1.7); g.stroke();
    } else {             // edge-on: a short bar
      g.strokeStyle = '#1c1712'; g.lineWidth = 2.8; g.beginPath(); g.moveTo(cx - ux * 2.6, cy - uy * 2.6); g.lineTo(cx + ux * 2.6, cy + uy * 2.6); g.stroke();
      g.strokeStyle = '#8f8f8a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - ux * 2.2, cy - uy * 2.2); g.lineTo(cx + ux * 2.2, cy + uy * 2.2); g.stroke();
    }
  }
  g.restore();
}
function abArtWarm() { if (typeof AB_ART !== 'undefined') for (const n in AB_ART) abImg(n); }
function abParapet(g, p) { if (!abSpr(g, 'parapet_x_v' + (hash(p.x, p.y) % 3), p.x, p.y)) envDraw(g, 'fence_stone_x', p.x, p.y); }
function abBridgePost(g, p) { abSpr(g, 'bridgepost_v0', p.x, p.y); }

/* interiors: furniture by building kind (the Mynoc rules for shops and homes; the royal rooms here) */
function abFurnish(b, lm) {
  const { x, y, w, d } = b, F = (k, fx, fy, o) => lm(k, x + fx, y + fy, o), mid = w / 2;
  const like = { bank: 'bank', forge: 'forge', inn: 'inn', music: 'music', guild: 'guild', stable: 'stable', healer: 'ward', hall: 'petition', library: 'charter', stores: 'supply', kitchen: 'butcher' };
  const map = { tannery: 'tannery', joinery: 'tinker', armoury: 'armourer', provisions: 'supply', chandlery: 'supply', tradehouse: 'milepost', exchangehall: 'milepost', jeweller: 'armourer', needle: 'supply', clothier: 'supply',
    bowyer: 'tinker', mortar: 'supply', fish_w: 'butcher', fishhall: 'butcher', scribe: 'architect', shipwright: 'weigh', ware1: 'weigh', ware2: 'weigh', ware3: 'weigh', ware4: 'weigh', spire: 'architect' };
  if (b.kind === 'throne') {   // the great hall: the throne, canopy and banners at the north end (placed in genAbeerdoom), benches down both sides
    for (const ty of [7, 9.5, 12]) { F('bench', 4, ty); F('bench', w - 4, ty); } F('table', 5.5, 3, { extra: { long: 1 } }); F('table', w - 5.5, 3, { extra: { long: 1 } }); F('hearth', 2, .45, { extra: { big: 1 } }); F('hearth', w - 2, .45, { extra: { big: 1 } }); return; }
  if (b.kind === 'barracks') { for (let k = 0; k < 6; k++) F('bed', 1.6 + k * 2.2, .9); F('rack', w - 1.4, .9); F('rack', w - 3.2, .9); F('chest', w - 1.2, d - 1.2); F('table', mid + 3, d - 3, { extra: { long: 1 } }); F('bench', mid + 3, d - 2.3); return; }
  if (b.kind === 'temple') { F('stage', mid, 1.2, { extra: { len: 6 } }); for (const ty of [6, 8.5, 11, 13.5]) for (const tx of [4, 7.5, w - 7.5, w - 4]) F('bench', tx, ty); F('lamps', 2, .9); F('lamps', w - 2, .9); return; }
  if (b.kind === 'tomb') { for (const tx of [3, 7, w - 3]) { F('chest', tx, 2.2); F('chest', tx, 5.2); } F('stage', mid, .9, { extra: { len: 4 } }); F('lamps', 1.4, .9); F('lamps', w - 1.4, .9); return; }   // stone coffins in two rows, the altar of the royal dead
  if (b.kind === 'chapel') { F('stage', mid, d - 1.2, { extra: { len: 4 } }); for (const ty of [1.8, 3.6]) for (const tx of [2.5, 4.5, w - 4.5, w - 2.5]) F('bench', tx, ty); F('lamps', 1.4, d - 1); return; }
  if (b.kind === 'hold') { F('hearth', mid, .45, { extra: { big: 1 } }); F('table', mid, 3.5, { extra: { long: 1 } }); F('bench', mid, 4.3); F('rack', 1.4, .9); F('shelf', w - 1.6, .55); return; }
  if (b.kind === 'mage') { F('shelf', 1.2, .55); F('shelf', 2.4, .55); F('desk', 3.4, 2.2); F('counter', 1.0, 3.2, { extra: { len: 4 } }); F('lamps', w - 1.4, .9); return; }
  const k = map[b.id] || like[b.kind]; if (k) annMynocFurnish({ x, y, w, d, id: k, kind: b.kind === 'home' ? 'home' : 'shop', door: b.door, wing: b.wing }, lm);
}
const AB_ICON = { inn: 'inn', tavern: 'inn', music: 'music', bowyer: 'tinker', clothier: 'supply', guild: 'guild', healer: 'ward', carpenter: 'architect', tanner: 'tannery', directions: 'petition', smith: 'forge',
  armourer: 'armourer', bank: 'bank', jeweller: 'armourer', provisioner: 'supply', outfitter: 'milepost', shipwright: 'weigh', customs: 'charter', fishmonger: 'butcher', stable: 'stable', tailor: 'supply',
  temple: 'ward', mage: 'architect', reagents: 'supply', watch: 'petition', scribe: 'architect', harbour: 'charter' };

/* ---------------- the people: keepers at their counters, the court, the guard (v1: posts; routines are the next phase) ---------------- */
const AB_PEOPLE = [
  // [role, name, building id | null, fx, fy (inside the building from its corner) | global x, y]
  ['banker', 'Aldous Penwright, West Bank banker', 'westbank', 6.5, 2.6], ['banker', 'Wynne Reed, West Bank clerk', 'westbank', 10.5, 2.6],
  ['banker', 'Ambrose Marsh, East Bank banker', 'eastbank', 4.5, 2.6], ['banker', 'Ysabel Fenn, East Bank clerk', 'eastbank', 8.5, 2.6],
  ['smith', 'Bertram Stoneharrow, royal smith', 'forge', 4.6, 3.4], ['armourer', 'Hester Vane, armourer', 'armoury', 3.0, 1.6],
  ['carpenter', 'Edwin Hartwood, joiner', 'joinery', 4.5, 1.6], ['tanner', 'Brisk Morrow, tanner', 'tannery', 4.5, 2.2],
  ['tailor', 'Lisbet Thorne, clothier', 'clothier', 3.0, 1.6], ['fletcher', 'Ewart Yarrow, bowyer', 'bowyer', 3.0, 1.6],
  ['jeweller', 'Mireille Dask, jeweller', 'jeweller', 3.0, 1.6], ['provisioner', 'Hal Brightwater, provisioner', 'provisions', 3.5, 1.6],
  ['outfitter', 'Wendel Crane, outfitter', 'exchangehall', 4.5, 1.6], ['innkeeper', 'Maud Ashgrove, innkeeper', 'kingsrest', 2.2, 1.6],
  ['innkeeper', 'Hugh Laurel, innkeeper', 'lute', 2.2, 1.6], ['innkeeper', 'Godric Danner, tavern keeper', 'drawbridge', 2.2, 1.6], ['innkeeper', 'Salt Hanna, tavern keeper', 'gull', 2.2, 1.6],
  ['innkeeper', 'Edda Lumen, innkeeper', 'lantern', 2.2, 1.6], ['healer', 'Brother Cael, healer', 'healer_w', 4.5, 2.6], ['healer', 'Sister Ilse, healer', 'mercy', 5.5, 2.6],
  ['mage', 'Magister Vell Arrant', 'spire', 3.5, 3.0], ['reagents', 'Nim Halloway, reagent seller', 'mortar', 3.0, 1.6], ['tailor', 'Corisande Gale, tailor', 'needle', 3.0, 1.6],
  ['provisioner', 'Silas Saltrope, chandler', 'chandlery', 3.0, 1.6], ['fishmonger', 'Old Brine Tess, fishmonger', 'fish_w', 3.0, 1.6], ['fishmonger', 'Dunstan Reel, fishmonger', 'fishhall', 3.0, 1.6],
  ['provisioner', 'Ottilie March, trader', 'tradehouse', 4.0, 1.6], ['musician', 'Maestra Lirien Vale, conservatory', 'conservatory', 8.0, 2.4], ['scholar', 'Archivist Benedek Rhee', 'council', 6.0, 2.2],
  ['scholar', 'Linus Ambry, scribe', 'scribe', 3.0, 1.6], ['priest', 'Mother Hildreth, Hall of Lanterns', 'temple', 11.0, 2.6], ['stable', 'Rolf Tanager, stablemaster', 'mews', 4.5, 2.6],
  ['shipwright', 'Bram Keelson, shipwright', 'shipwright', 6.0, 3.0], ['customs', 'Customs-reeve Helga Marr', 'customs', 7.0, 3.0], ['harbour', 'Harbourmaster Teague Dunmore', 'harbour', 5.0, 2.6],
  ['royalboat', 'Captain Orla Wavecrest, royal packet', null, 393.5, 1123.2], ['clerk', 'Osric Ashby, Crown Office clerk', 'office', 10.0, 2.6], ['trainer', 'Sergeant-at-arms Roderic Hale', 'barracks', 18.0, 5.0],
  ['smith', 'Tobias Ironhand, mine-forge smith', null, 567.5, 856.8], ['miner', 'Greta Delve, mine foreman', null, 595.5, 849.6],
  ['armourer', 'Edric Mailwright, armourer', 'arms', 3.5, 2.6], ['weaponsmith', 'Rosalind Edge, weaponsmith', 'arms', 10.5, 2.6],
  ['herald', 'Herald Wyn Colbert', null, 441.5, 1036.6], ['chamberlain', 'Chamberlain Aldric Vane', null, 310.2, 951.2], ['king', 'Lord Scottish', null, 313.5, 948.9],
  ['rogue', 'Nell Cutter, dock fixer', null, 452.5, 1117.5] ];
const AB_GUARD_POSTS = ['post_draw_n', 'post_draw_s', 'post_gate_n', 'post_gate_s', 'post_hall_w', 'post_hall_e', 'post_square', 'post_exchange_br', 'post_crown_br', 'post_north_br', 'post_dock', 'post_west_n', 'post_west_s', 'post_east_n', 'post_east_s', 'post_hold', 'post_grave'];
function abPeople() {
  for (const [role, name, bid, fx, fy] of AB_PEOPLE) { let x = fx, y = fy; if (bid) { const B = AB.b[bid]; x = B.x + fx; y = B.y + fy; } ANN.npcs.push({ role, name, x, y, town: 'abeerdoom' }); }
  AB_GUARD_POSTS.forEach((k, i) => { const a = AB_PLAN.anchors[k]; ANN.npcs.push({ role: 'guard', name: i < 6 ? 'Royal guard' : 'Abeerdoom watch', x: a[0], y: a[1], town: 'abeerdoom' }); });
}

/* ---------------- talk: the king's audience, the chamberlain, the herald, the royal packet and the trades with no shop ---------------- */
/* Owner, 2026-11-29: Lord Scottish wears a unique top-tier armour that no one else in the realm can own ("TOP OF THE TOPS").
   If it ever becomes items, nothing in SHOPS, loot or the GM spawn lists may hand them out; his royal outfit (ROLES.royal) stays the fallback. */
const AB_ROYAL = { npc: 'Lord Scottish', armour: 'royal', unique: true };   // the outfit_royal sheets (tools/art-pipeline/blender/make_royal.py): looks only, no item exists, so nobody can own it
const AB_COURT = { open: 9, close: 18 };   // the king holds court in the great hall from 09:00 to 18:00 (game hours)
const AB_SAY = {
  herald: () => [abCourtOpen() ? 'Hear ye! Lord Scottish holds court in the Great Hall today. All may seek an audience: through the gate, across the courtyard.' : 'Hear ye! The court rises at dusk and sits again at nine bells. Lord Scottish will hear the realm’s travellers then.',
    'Notices of the crown: the Royal Docks take cargo for Vespar; the cemetery beyond the north road is unguarded. Mind the dead.', 'West Bank and East Bank keep one ledger for the whole realm. Deposit here, draw it across the river.'],
  chamberlain: () => [abCourtOpen() ? 'His Majesty receives travellers now. Approach the throne and speak plainly.' : 'The king holds court from nine bells until six. Come back then and I will announce you.',
    'The kitchens and stores lie past the courtyard, south of the lane. The barracks are on your right as you enter.'],
  customs: ['Every crate from the quay comes through this house before it reaches the square.', 'Cargo for Vespar sails with the royal packet. Speak to Captain Wavecrest at the pier.'],
  shipwright: ['The keel on the slip is for the royal packet. Yours I build from a deed: ask and I will show you.', 'Timber from the Kingswood, pitch from Vespar. That is how a hull is made.'],
  harbour: ['Three piers on the west quay, two on the east. The royal packet sails for Vespar from the middle pier.', 'Watch the tide by the tower. The river runs fast under Dock Bridge.'],
  clerk: ['West Bank is on Exchange Square, by the castle moat. East Bank is across Exchange Bridge, along East Row.', 'The castle gate is west of Crown Green. The court sits from nine bells to six.', 'The Kingsforge and the guild shops are on Guild Street. The docks are at the end of King’s Way.'],
  priest: ['The lanterns here are lit for every traveller who does not come home.', 'Rest a while. The Hall of Lanterns is open to all.'],
  scholar: ['The royal library keeps the chronicles of Anniabreen, from the founding of the crown.', 'Quiet, please. The council meets at the table by the window.'],
  rogue: ['Looking to keep your hands quick and your steps quiet? I can teach that. For a fair price, and no questions.', 'The watch does not walk the back of the quay after dark. Nor do I tell them what I see.'],
  musician: ['The conservatory plays on the bandstand in the Lyre Garden in the evenings.', 'Scales first, then the songs. Every student learns them in that order.'] };
const abCourtOpen = () => { const h = typeof hourOfDay === 'function' ? hourOfDay() : 12; return h >= AB_COURT.open && h < AB_COURT.close; };
/* Lord Scottish's audience: a short conversation that changes with the hour and with what the player has done */
/* the first objective of a character who starts in Abeerdoom: present yourself at court. After the audience the capital sets no
   errand (the Saltmarsh beacon errand stays in the journal for those who travel there); undefined = not an Abeerdoom start */
function abObjective() {
  if (!P || !P.created || P.created.town !== 'abeerdoom' || Q().beacon) return undefined;
  if (((P.cx || {}).abAud || {}).n) return null;
  return { t: 'Present yourself at court: speak to Lord Scottish', lead: true, way: abCourtWay(P.x, P.y), at: ents.find(e => e.kind === 'npc' && e.role === 'king' && e.town === 'abeerdoom') || { x: 313, y: 948 } };
}
/* the way to the king, for the arrow: to the green before the drawbridge, over it through the gate, then to the Great Hall's door; null
   inside the hall, where he is in plain sight */
function abCourtWay(x, y) {
  const A = AB_PLAN.anchors, [x0, y0, x1, y1] = AB_PLAN.castle.wall, H = AB_PLAN.buildings.find(b => b.id === 'hall'), to = (a, n) => ({ x: a[0], y: a[1], n });
  if (x >= H.x && x < H.x + H.w && y >= H.y && y < H.y + H.d) return null;
  if (Math.abs(x - A.hall_door[0]) < 3 && Math.abs(y - A.hall_door[1]) < 7) return null;   // at the hall's door he is straight ahead: the arrow used to go out here, four metres short of the doorway
  if (x > x0 && x < x1 - 4 && y > y0 && y < y1) return to(A.hall_door, 'The Great Hall');
  /* the drawbridge is four metres wide: from beside it the straight line to the gate ran into the moat (2026-12-27), so first its middle */
  if (x > AB_PLAN.moat.outer[2] && x < A.green[0] + 6 && Math.abs(y - A.gatehouse[1]) < 14 && Math.abs(y - A.gatehouse[1]) > 1.3) return to([A.drawbridge[0] + 6, A.gatehouse[1]], 'The drawbridge');
  if (x >= x1 - 4 && x < A.green[0] + 6 && Math.abs(y - A.gatehouse[1]) < 5) return to([x1 - 8, A.gatehouse[1]], 'Castle gate');
  /* from Exchange Square the straight line to the green ends at the back wall of the West Bank (a newcomer who followed the arrow walked
     in at its door and stood against the wall): first the lane between the bank and the jeweller, then the green */
  const B = AB_PLAN.buildings.find(b => b.id === 'westbank'), J = AB_PLAN.buildings.find(b => b.id === 'jeweller');
  if (B && J && y > B.y - 2.5 && x > B.x - 1 && x < A.square[0] + 60) { const lx = (B.x + B.w + J.x) / 2;
    if (x >= B.x && x < B.x + B.w && y >= B.y && y < B.y + B.d) return to([A.westbank_door[0], B.y + B.d + 2.5], 'The door');
    if (y > B.y + B.d + 1.5 && Math.abs(x - lx) > 5) return to([lx, B.y + B.d + 3], 'This way to the castle');
    return to([lx, B.y - 8], 'This way to the castle'); }
  return to(A.green, 'Castle gate');
}
/* the first audience's words: said over ten seconds while the arrow already points on, so the journal keeps them (new-player QA 2026-12-27, NPE-14) */
const abKingLetter = 'A thief has taken a letter from our own table and fled by the North Gate. Sergeant Hale, in the barracks beside this hall, has the tale. Go to him if it please you. If not, walk our streets in peace, and make your own name.';
const abKingWords = (late, who, where) => [(late ? 'The court has risen, but a newcomer is always heard. ' : '') + 'Welcome to Abeerdoom, traveller. We are Lord Scottish, and this city is the heart of Anniabreen.', 'Our banks on both sides of the river keep faith with every honest purse. Our docks reach Vespar. Our gates open east and west.',
  who === 'LT1' ? abKingLetter : who ? `Walk our streets in peace. The guard keeps it. ${who} has work for a newcomer${where ? ' ' + where : ''}. Go, and make your name.` : 'Walk our streets in peace. The guard keeps it. Beyond the walls, the realm is wild, and it is yours to make.'];
/* where a newcomer goes from the king: the stolen letter (GQD.LT1, owner 2026-12-27) for every trade, then the work for the skills they chose */
const abFirstLead = () => gqOpen('LT1') ? { q: 'LT1' } : (P.cx.recs || []).find(r => GQD[r.q] && gq(r.q).s === 'none');
/* what became of his letter, said at a later audience. Words only */
const abLetterWords = () => { const q = gq('LT1'); return q.s !== 'done' ? [] : [q.end === 'sell' ? 'A letter of ours was read aloud in Vespar before it was read here. Someone was paid for that. We wonder who.' : q.end === 'keep' ? 'We are still short of one letter. You have not seen it? No. Of course not.' : 'You brought our letter home with its seal whole, and asked for nothing. We do not forget it.']; };
/* aud: online, which audience this is by the server's count (0: the court has risen); offline the page counts and keeps the hours */
function abAudience(n, aud) {
  if (P.ghost) return say(n, 'Even the departed find the throne’s mercy. Seek a healer, and return to us whole.');
  const st = P.cx.abAud || (P.cx.abAud = { n: 0 }), late = !abCourtOpen();   // a newcomer's first audience is given at any hour: the arrow sends them here, and the court is shut for more than half the day
  if (performance.now() < (n.saying || 0)) return;   // still speaking to you: a click talks at once, and E pressed after it cut his welcome short with 'The court has risen'
  if (aud === undefined ? late && st.n : !aud) return say(n, 'The court has risen. Return at nine bells, traveller, and you shall have our ear.');
  st.n = aud || st.n + 1;
  const kills = (P.kills || 0), towns = ['mynoc', 'vespar', 'skara', 'moonglen'].filter(t => (P.cx.seen || {})[t]).length;
  /* the first audience sends the newcomer on (2026-12-23): the king names whoever has work for the skills they chose and the arrow
     leads there. Before, the errand line emptied here and the next step was hidden in the journal behind a Track button. */
  const rec = st.n === 1 ? abFirstLead() : null, recD = rec && GQD[rec.q], recN = recD && gqNpc(recD),
    recG = recD && GUILDS.find(g => g.k === recD.guild), recWho = recN ? recN.name.split(',')[0] : '';
  const lines = st.n === 1 ? abKingWords(late, recN && (rec.q === 'LT1' ? 'LT1' : recWho), recG && recG.where)
    : st.n === 2 ? [...abLetterWords(), 'The crown remembers those who return. Tell us, where have your travels taken you?', towns ? 'You have seen ' + towns + ' of our towns. Mynoc’s forges, Vespar’s quays… the realm is wider than our walls.' : 'Mynoc for ore, Vespar for trade, Moonglen for learning, Brackenwold for the bow. See them, and come tell us.']
    : [pick([...abLetterWords(), 'The cemetery north of the city troubles us. The dead do not rest there. Put them down, and the city sleeps easier.', 'Our smiths on Guild Street work Mynoc iron. Bring them ore, and they will make you a blade fit for the guard.',
      'A crown is a promise kept every day. We keep ours. Keep yours.', kills > 50 ? 'They speak of your deeds in the Drawbridge tavern. The crown is pleased.' : 'Every great name in Anniabreen began as a stranger at our gate.'])];
  n.saying = performance.now() + lines.length * 3200;
  lines.forEach((t, i) => at(i * 3.2, () => say(n, t)));
  if (st.n === 1) { log('You have been received at court by Lord Scottish, King of Anniabreen.', '#ffe08a');
    const tc = matchMedia('(pointer: coarse)').matches;
    if (recN && !P.cx.track) P.cx.track = rec.q;   // only suggested still: nothing is accepted until they speak to the giver
    if (recN && P.cx.track === rec.q) logKeep(`${recWho} has work for you: follow the golden arrow. What you do is yours to choose: the journal${tc ? '' : ' (L)'} lists who else has work.`, '#ffe08a', 25);
    else log(`What next is yours to choose. The journal${tc ? '' : ' (L)'} lists who has work in the city.`, '#b6a68a'); }
}
function abTalk(n) {
  if (n.town !== 'abeerdoom') return false;
  if (n.role === 'king') { abAudience(n); return true; }
  if (n.role === 'royalboat') { if (P.ghost) return say(n, 'I cannot carry the dead. Find a healer first.'), true; const rt = ANN.routes.find(r => r.id === 'royal'); if (!rt) return false;
    const fromA = Math.hypot(rt.a.x - n.x, rt.a.y - n.y) < Math.hypot(rt.b.x - n.x, rt.b.y - n.y); const to = fromA ? rt.b : rt.a; annTravel(to, `You sail to ${to.n}.`, 'boat'); return true; }
  if (n.role === 'shipwright' && typeof shipwrightTalk === 'function' && shipwrightTalk(n)) return true;   // UOR-6: ship deeds (src/ships.js)
  const s = AB_SAY[n.role]; if (s) { say(n, pick(typeof s === 'function' ? s() : s)); return true; }
  if (n.role === 'guard') { if (P.ghost) return resurrect(), true; say(n, pick(['Keep the peace in the king’s city.', 'The castle gate is open by day. Mind your manners in the hall.', 'Beyond the gates the road is wild. The dead walk in the cemetery past the north road.', 'Looking for a first dungeon? The Sunken Bell lies just past the West Gate, down by the shore.'])); return true; }
  return false;
}
/* the royal packet's mate at Vespar, on the pier at the packet's Vespar end, sails it back to the Royal Docks (abVesparTalk below).
   populate() adds him after everyone else, so no older actor's id moves */
function abVesparMate(npc) {
  const rt = ANN.routes.find(r => r.id === 'royal'); if (!rt) return;
  const e = npc('royalboat', 'Mate Corwin Tidewell, royal packet', rt.b.x + 1, rt.b.y); e.town = 'vespar';
}
/* the capital's tinker, at the joinery's second bench (a player asked for one, 2026-12-24). populate() adds him last: guards' rounds and
   townsfolk's habits are keyed by actor id, so an actor placed earlier would shift them all */
function abTinker(npc) {
  const J = AB.b.joinery; if (!J) return;
  const e = npc('tinker', 'Odo Cogwell, tinker', J.x + 7.5, J.y + 2.6); e.town = 'abeerdoom';
}
/* the capital's teachers of the skills nobody there taught (2026-12-25): a beggar on Exchange Square and the watch's tracker in the Eastward
   Watch House. They sell nothing. populate() adds them after everyone else, for the same reason as the tinker */
function abLateTeachers(npc) {
  const E = AB.b.eastward; if (!E) return;
  npc('beggar', 'Old Jem Threadbare, beggar', 407.5, 1059.5).town = 'abeerdoom';
  npc('tracker', 'Runa Tracewell, watch tracker', E.x + 10.5, E.y + 2.6).town = 'abeerdoom';
}
/* the Vespar captain of the royal packet answers on the far end too */
function abVesparTalk(n) {
  if (n.role !== 'royalboat' || n.town === 'abeerdoom') return false; return abTalk(Object.assign({}, n, { town: 'abeerdoom' }));
}

/* ---------------- the Crownlands wildlife: its own seeded stream, after everything else, so no other spawn moves ---------------- */
function abEcoGenerate() {
  if (!AB.mask) return; const rng = SIM.stream(2072, 'crownlands'), C = ECO_CELL;
  for (let cy = 4; cy <= 9; cy++) for (let cx = 0; cx <= 6; cx++) {
    const x0 = cx * C, y0 = cy * C, pool = [], forest = []; let land = 0, tot = 0, prot = 0;
    for (let y = y0 + 1; y < Math.min(H, y0 + C); y += 3) for (let x = x0 + 1; x < Math.min(W, x0 + C); x += 3) { tot++; if (!AB.mask[y * W + x]) continue; const t = tAt(x, y); if (t === T.WA) continue; land++;
      if (protAt(x, y) || abIn(AB_PLAN.grave, x, y)) { prot++; continue; } if (t === T.G && hash(x, y) % 7 === 0 && ecoFarFromProt(x, y, ECO_EDGE_GAP)) (tAt(x + 3, y) === T.TR || tAt(x - 3, y) === T.TR || tAt(x, y + 3) === T.TR ? forest : pool).push([x, y]); }
    if (land < tot * .3 || !(pool.length + forest.length)) continue;
    const id = 'wild:crown' + cx + ',' + cy, biome = forest.length > pool.length * .25 ? 'forest' : 'plains'; ECOS.regions.set(id, { id, kind: biome, name: 'Crownlands ' + cx + ',' + cy, x: x0 + C / 2, y: y0 + C / 2 });
    const mix = biome === 'forest' ? [['deer', 3, 3], ['hare', 2, 1], ['boar', 1, 1], ['timber_wolf', 2, 2]] : [['hare', 2, 1], ['deer', 2, 2], ['sheep', 3, 3], ['horse', 2, 2], ['grey_wolf', 2, 2]];
    for (const [type, max, pack] of mix) { if (!MON[type]) continue; const from = forest.length && biome === 'forest' ? forest : pool.length ? pool : forest; const [sx, sy] = from[Math.floor(rng() * from.length)];
      SPAWNS.push({ type, x: sx + .5, y: sy + .5, r: 26, max, pack, n: 0, next: 0, region: id, eco: 1, biome }); }
  }
  ECOS.regions.set('graves:abeerdoom', { id: 'graves:abeerdoom', kind: 'graveyard', name: 'Abeerdoom Cemetery', x: (AB_PLAN.grave[0] + AB_PLAN.grave[2]) / 2, y: (AB_PLAN.grave[1] + AB_PLAN.grave[3]) / 2 });
}

/* ---------------- castle walls (tile T.CW) and the capital's landmark art (procedural, classic grey stone; Ludo art replaces by id) ---------------- */
const ABC = { stone: '#a7a59f', stoneL: '#c2c0b9', stoneD: '#7b7a75', stoneDD: '#5f5e5a', mortar: 'rgba(40,38,36,.35)', burg: '#6a1f2b', burgL: '#8e2c3a', gold: '#c9a646', wood: '#5a3e26', woodL: '#7a5634', iron: '#3c3f44', water: '#2e4f73' };
/* ---- the cemetery (zone 'abgrave', unguarded). Fence = T.FN, headstones = T.GV, turned earth and aisles = T.DI, so the shared
   collision and the server see it as they see any fence or grave. Art: the cemetery kit (assets/art/envkit/cemetery-v1, the same
   kit the other towns' cemeteries use); without it the generic fence and the procedural headstone draw. ---- */
const AB_CEM = { gate: [839, 840], aisleY: [839, 840], aisleX: [323, 324], crypt: [346.5, 818.5], tree: [337, 831] };
function abCemFree(x, y) {   // ground the graves may take: clear of aisles, buildings, the crypt and the tree
  const C = AB_CEM, M = AB_PLAN, g = M.grave;
  if (x <= g[0] + 5 || x >= g[2] - 5 || y <= g[1] + 5 || y >= g[3] - 5) return false;
  if (y >= C.aisleY[0] - 1 && y <= C.aisleY[1] + 1) return false;
  if (x >= C.aisleX[0] - 1 && x <= C.aisleX[1] + 1) return false;
  for (const b of M.buildings) if (b.district === 'grave' && x >= b.x - 2 && x <= b.x + b.w + 1 && y >= b.y - 2 && y <= b.y + b.d + 1) return false;
  if (Math.abs(x + .5 - C.crypt[0]) <= 3 && Math.abs(y + .5 - C.crypt[1]) <= 3) return false;
  if (Math.abs(x - C.tree[0]) <= 1 && Math.abs(y - C.tree[1]) <= 2) return false;
  return true;
}
function abCemetery(S, Gt) {
  const [X0, Y0, X1, Y1] = AB_PLAN.grave, x0 = X0 + 4, y0 = Y0 + 4, x1 = X1 - 4, y1 = Y1 - 4, C = AB_CEM;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const e = x === x0 || x === x1 || y === y0 || y === y1;
    if (e) S(x, y, x === x1 && y >= C.gate[0] && y <= C.gate[1] ? T.DI : T.FN); else S(x, y, T.G);
  }
  for (let x = x0 + 1; x < x1; x++) for (const y of C.aisleY) S(x, y, T.DI);
  for (let y = y0 + 1; y < y1; y++) for (const x of C.aisleX) S(x, y, T.DI);
  for (const b of AB_PLAN.buildings) if (b.district === 'grave') {   // a walk from each door to the cross aisle
    const dx = b.x + (b.w >> 1); if (b.door === 'S') for (let y = b.y + b.d; y < C.aisleY[0]; y++) S(dx, y, T.DI); else for (let y = b.y - 1; y > C.aisleY[1]; y--) S(dx, y, T.DI); }
  // graves in rows: the headstone at the head, two tiles of turned earth below with a mound, an open pit or scattered bones; a walk every fourth row
  let graves = 0, pits = 0;
  for (let gy = y0 + 2; gy + 2 < y1; gy += 4) for (let gx = x0 + 2; gx < x1 - 1; gx += 2) {
    if (![0, 1, 2].every(k => abCemFree(gx, gy + k))) continue;
    const h = hash(gx * 3 + 1, gy * 5 + 2); if (h % 11 === 0) continue;   // gaps in the rows
    S(gx, gy, T.GV); S(gx, gy + 1, T.DI); S(gx, gy + 2, T.DI); graves++;
    const open = h % 9 === 0; if (open) pits++;
    const p = place(open ? 'grave_open_z' : h % 5 === 0 ? 'grave_bones_z' : 'grave_mound_z', gx + .5, gy + 2, { d: gx + gy + 1.2 }); if (typeof ENV_SPR === 'undefined' || !ENV_SPR[p.id]) p.draw = () => {};
  }
  AB.cem = { graves, pits };
}
function abCemeteryDress(lm) {   // after the ground and buildings: the crypt, the dead oak, the gate arch, bones on the grass
  const C = AB_CEM, kit = typeof ENV_SPR !== 'undefined' && ENV_SPR.crypt_stone, [X0, Y0, X1, Y1] = AB_PLAN.grave;
  if (kit) { kitProp('crypt_stone', C.crypt[0], C.crypt[1]); kitProp('tree_dead_oak', C.tree[0] + .5, C.tree[1] + .5); place('gate_iron_z', X1 - 4 + .5, C.gate[0], { d: X1 - 4 + C.gate[0] + 1.6 }); }
  else { lm('ab_crypt', C.crypt[0], C.crypt[1], { col: 1.6 }); lm('bigtree', C.tree[0] + .5, C.tree[1] + .5, { col: .35 }); }
  if (!kit) return;
  for (let y = Y0 + 5; y < Y1 - 4; y++) for (let x = X0 + 5; x < X1 - 4; x++) { const h = hash(x * 7 + 3, y * 11 + 5); if (tAt(x, y) !== T.G || h % 23 || !abCemFree(x, y)) continue;
    place(['bones_1', 'bones_2', 'bones_skulls', 'bones_1', 'bones_skeleton'][(h >> 5) % 5], x + .5, y + .5); }
}
/* the cemetery's fence and headstones draw with the kit (called from envTall) */
function abTall(g, t, x, y) {
  if (t !== T.FN && t !== T.GV) return false;
  if (!abIn(AB_PLAN.grave, x, y) || typeof ENV_SPR === 'undefined' || !ENV_SPR.fence_iron_x) return false;
  if (t === T.GV) { envDraw(g, 'grave_stone_' + (1 + hash(x, y) % 8), x + .5, y + .5); return true; }
  const l = tAt(x - 1, y) === T.FN, r = tAt(x + 1, y) === T.FN, u = tAt(x, y - 1) === T.FN, d = tAt(x, y + 1) === T.FN, cx = x + .5, cy = y + .5;
  if (r) envDraw(g, 'fence_iron_x', cx, cy);
  if (d) envDraw(g, 'fence_iron_z', cx, cy);
  if ((l || r) && (u || d) || (l + r + u + d) < 2 || hash(x, y) % 4 === 0) envDraw(g, 'fence_iron_post', cx, cy);
  return true;
}
function abWallTile(g, x, y) {
  if (ROYAL.under.has(y * W + x)) return;   // inside a tower of the royal castle (src/royalcastle.js)
  { const w = (a, b) => tAt(a, b) === T.CW, m = (w(x, y - 1) ? 0 : 1) | (w(x + 1, y) ? 0 : 2) | (w(x, y + 1) ? 0 : 4) | (w(x - 1, y) ? 0 : 8);
    if (abSpr(g, 'cw_m' + m + '_v' + (hash(x, y) % 3 === 0 ? 1 : 0), x, y)) return; }   // the weathered stone set; the drawing below is the fallback
  const Hh = 96, p = block(g, x, y, Hh, ABC.stoneL, ABC.stone, ABC.stoneD), h = hash(x, y);
  g.strokeStyle = ABC.mortar; g.lineWidth = 1;
  for (let i = 1; i < 8; i++) { const o = Hh * i / 8; g.beginPath(); g.moveTo(p.L[0], p.L[1] - o); g.lineTo(p.B[0], p.B[1] - o); g.lineTo(p.Rr[0], p.Rr[1] - o); g.stroke();
    const off = (i + (h & 1)) % 2 ? .33 : .66; for (const [a, b] of [[p.L, p.B], [p.B, p.Rr]]) { const mx = a[0] + (b[0] - a[0]) * off, my = a[1] + (b[1] - a[1]) * off; g.beginPath(); g.moveTo(mx, my - o); g.lineTo(mx, my - o + Hh / 8); g.stroke(); } }
  // crenellations on top: two merlons per face
  const top = (q, z) => [q[0], q[1] - z];
  for (const [a, b, c] of [[p.L, p.B, ABC.stone], [p.B, p.Rr, ABC.stoneD]]) for (const t0 of [.1, .6]) { const t1 = t0 + .3, A = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], B2p = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1];
    g.fillStyle = c; poly(g, [top(A, Hh), top(B2p, Hh), top(B2p, Hh + 12), top(A, Hh + 12)]); g.fillStyle = ABC.stoneL; poly(g, [top(A, Hh + 12), top(B2p, Hh + 12), [B2p[0], B2p[1] - Hh - 14], [A[0], A[1] - Hh - 14]]); }
  if (h % 7 === 0) { g.fillStyle = '#1e1c1a'; const mx = (p.L[0] + p.B[0]) / 2, my = (p.L[1] + p.B[1]) / 2; g.fillRect(mx - 1.5, my - 60, 3, 14); }   // an arrow slit
  if (h % 5 === 0) { g.fillStyle = 'rgba(70,90,60,.35)'; g.fillRect(p.B[0] - 6, p.B[1] - 10, 10, 8); }   // damp at the foot
}
const AB_LMD = {
  ab_tower(g, p) { { const fw = p.small ? 2 : 3, n = (p.small ? 'gatetower_v' : 'tower_v') + (hash(Math.floor(p.x), Math.floor(p.y)) & 1); if (abSpr(g, n, Math.round(p.x - fw / 2), Math.round(p.y - fw / 2))) return; }
    const X = SX(p.x, p.y), Y = SY(p.x, p.y), r = p.small ? 26 : 36, h = p.small ? 120 : 168; annShadow(g, X + 18, Y + 4, r * 1.4, r * .5);
    g.fillStyle = ABC.stone; g.fillRect(X - r, Y - h, r, h); g.fillStyle = ABC.stoneD; g.fillRect(X, Y - h, r, h);
    g.fillStyle = ABC.stone; g.beginPath(); g.ellipse(X, Y, r, r * .5, 0, 0, Math.PI); g.fill();
    g.fillStyle = ABC.mortar; for (let i = 10; i < h; i += 12) { g.fillRect(X - r, Y - i, 2 * r, 1); g.fillRect(X - r + ((i / 12) % 2) * 9 + 4, Y - i, 1, 12); g.fillRect(X + ((i / 12) % 2) * 9 + 8, Y - i, 1, 12); }
    g.fillStyle = ABC.stoneL; g.beginPath(); g.ellipse(X, Y - h, r + 4, (r + 4) * .5, 0, 0, 7); g.fill();
    for (let k = 0; k < 6; k++) { const a = Math.PI * (k / 5), mx = X - Math.cos(a) * (r + 2), my = Y - h + Math.sin(a) * (r + 2) * .5; g.fillStyle = k < 3 ? ABC.stone : ABC.stoneD; g.fillRect(mx - 5, my - 14, 10, 14); g.fillStyle = ABC.stoneL; g.fillRect(mx - 5, my - 16, 10, 3); }
    g.fillStyle = '#1e1c1a'; g.fillRect(X - r * .5 - 2, Y - h * .6, 4, 16); g.fillRect(X + r * .4, Y - h * .45, 4, 14);
    if (!p.small) { g.fillStyle = ABC.wood; g.fillRect(X - 1, Y - h - 46, 2, 34); g.fillStyle = ABC.burg; poly(g, [[X + 1, Y - h - 46], [X + 22, Y - h - 41 + Math.sin(GT * 3 + p.x) * 2], [X + 1, Y - h - 34]]); g.fillStyle = ABC.gold; g.fillRect(X + 6, Y - h - 42, 3, 3); } },
  ab_gatetower(g, p) { if (abSpr(g, 'gatetower_v' + (hash(Math.floor(p.x), Math.floor(p.y)) & 1), Math.round(p.x - 1), Math.round(p.y - 1))) return; AB_LMD.ab_tower(g, Object.assign({}, p, { small: 0 })); },
  ab_portcullis(g, p) { const X = SX(p.x, p.y), Y = SY(p.x, p.y), sc = p.small ? .7 : 1, w = 46 * sc, h = 96 * sc;   // the arch over the gate, the portcullis raised into it
    g.fillStyle = ABC.stoneD; poly(g, [[X - w, Y - h + 24 * sc], [X + w, Y - h - 8 * sc], [X + w, Y - h - 34 * sc], [X - w, Y - h - 2 * sc]]);
    g.strokeStyle = ABC.iron; g.lineWidth = 3; for (let i = -3; i <= 3; i++) { const x0 = X + i * w / 4, y0 = Y - h + 8 * sc - i * 4 * sc; g.beginPath(); g.moveTo(x0, y0 - 24 * sc); g.lineTo(x0, y0 + 6 * sc); g.stroke(); }
    g.lineWidth = 2; for (const k of [0, 1]) { g.beginPath(); g.moveTo(X - w * .8, Y - h + 4 * sc - k * 14 * sc + 10 * sc); g.lineTo(X + w * .8, Y - h - 6 * sc - k * 14 * sc - 4 * sc); g.stroke(); }
    g.fillStyle = ABC.burg; poly(g, [[X - 12 * sc, Y - h - 30 * sc], [X + 12 * sc, Y - h - 36 * sc], [X + 12 * sc, Y - h - 6 * sc], [X, Y - h + 2 * sc], [X - 12 * sc, Y - h]]); g.fillStyle = ABC.gold; g.beginPath(); g.arc(X, Y - h - 18 * sc, 4 * sc, 0, 7); g.fill(); },
  ab_drawbridge(g, p) { const pt = (x, y) => [SX(x, y), SY(x, y)]; g.fillStyle = ABC.woodL; poly(g, [pt(p.x - 3.4, p.y - 2.4), pt(p.x + 3.6, p.y - 2.4), pt(p.x + 3.6, p.y + 2.6), pt(p.x - 3.4, p.y + 2.6)]);
    g.strokeStyle = 'rgba(30,20,12,.5)'; g.lineWidth = 1; for (let k = -3; k <= 3; k += .7) { const a = pt(p.x + k, p.y - 2.4), b = pt(p.x + k, p.y + 2.6); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } },
  // the lifting chains (owner 12-18: two thin lines "like a placeholder"): forged links from an iron eye on the deck's outer edge up to a
  // chain hole in the gatehouse wall, each link alternately face-on (an open oval) and edge-on (a short bar), dark outline under a lit top
  ab_drawchain(g, p) { const pt = (x, y) => [SX(x, y), SY(x, y)], a = pt(p.x + 3.5, p.y + p.dy), b = pt(p.x - 3.4, p.y + p.dy); abChain(g, a[0], a[1], b[0], b[1] - 70); },
  ab_throne(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y + 2, 16, 6); mynBox(g, p.x - .4, p.y - .3, .8, .6, 18, ABC.gold, '#9a7c2a', '#7a6020');
    mynBox(g, p.x - .4, p.y - .35, .8, .12, 62, ABC.burgL, ABC.burg, '#4a1520'); g.fillStyle = ABC.gold; g.beginPath(); g.arc(X - 4, Y - 66, 4, 0, 7); g.fill(); g.fillStyle = ABC.burgL; g.fillRect(X - 10, Y - 26, 18, 6); },
  ab_canopy(g, p) { const [X, Y] = mynXY(p); g.fillStyle = ABC.burg; poly(g, [[X - 42, Y - 120], [X + 42, Y - 140], [X + 42, Y - 60], [X - 42, Y - 40]]); g.fillStyle = ABC.burgL; poly(g, [[X - 46, Y - 124], [X + 46, Y - 146], [X + 46, Y - 136], [X - 46, Y - 114]]);
    g.fillStyle = ABC.gold; for (let k = -40; k <= 40; k += 10) g.fillRect(X + k - 1, Y - 120 - (k + 40) * .24 + 8, 3, 6);
    // the crown-and-stag device: a pale stag's head under a gold crown
    g.fillStyle = '#e4dccb'; g.beginPath(); g.ellipse(X, Y - 88, 7, 9, 0, 0, 7); g.fill(); g.strokeStyle = '#e4dccb'; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X + s * 4, Y - 96); g.lineTo(X + s * 12, Y - 108); g.lineTo(X + s * 16, Y - 106); g.moveTo(X + s * 9, Y - 102); g.lineTo(X + s * 7, Y - 110); g.stroke(); }
    g.fillStyle = ABC.gold; poly(g, [[X - 9, Y - 112], [X + 9, Y - 112], [X + 9, Y - 120], [X + 5, Y - 116], [X, Y - 122], [X - 5, Y - 116], [X - 9, Y - 120]]); },
  ab_banner(g, p) { const [X, Y] = mynXY(p), top = p.pole ? 92 : 104; if (p.pole) { g.fillStyle = ABC.wood; g.fillRect(X - 1.5, Y - top - 8, 3, top + 8); }
    g.fillStyle = ABC.burg; poly(g, [[X - 9, Y - top], [X + 9, Y - top - 4], [X + 9, Y - top + 44], [X, Y - top + 52], [X - 9, Y - top + 48]]); g.fillStyle = ABC.gold; g.fillRect(X - 9, Y - top - 1, 18, 3);
    g.fillStyle = '#e4dccb'; g.beginPath(); g.ellipse(X, Y - top + 22, 3.5, 4.5, 0, 0, 7); g.fill(); g.fillStyle = ABC.gold; g.fillRect(X - 4, Y - top + 12, 8, 3); },
  ab_pillar(g, p) { mynBox(g, p.x - .25, p.y - .25, .5, .5, 96, ABC.stoneL, ABC.stone, ABC.stoneD); },
  ab_packhorse(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y + 2, 22, 7); g.fillStyle = '#6b4a30'; g.beginPath(); g.ellipse(X, Y - 26, 20, 10, -.2, 0, 7); g.fill(); g.fillRect(X - 16, Y - 22, 4, 22); g.fillRect(X - 6, Y - 20, 4, 20); g.fillRect(X + 8, Y - 24, 4, 22); g.fillRect(X + 15, Y - 26, 4, 22);
    g.beginPath(); g.moveTo(X - 18, Y - 30); g.lineTo(X - 30, Y - 48); g.lineTo(X - 36, Y - 44); g.lineTo(X - 24, Y - 26); g.fill(); g.fillStyle = '#3a2818'; g.fillRect(X - 32, Y - 52, 3, 8);
    g.fillStyle = '#b9ab8a'; g.fillRect(X - 10, Y - 42, 18, 12); g.fillStyle = '#8f8264'; g.fillRect(X - 8, Y - 32, 14, 8); },
  ab_watchtower(g, p) { AB_LMD.ab_tower(g, Object.assign({}, p, { small: 1 })); const X = SX(p.x, p.y), Y = SY(p.x, p.y); g.fillStyle = 'rgba(255,200,90,.85)'; g.fillRect(X - 3, Y - 140, 6, 6); },
  ab_crypt(g, p) { mynBox(g, p.x - 1.6, p.y - 1.4, 3.2, 2.8, 56, '#8e8c86', '#7a7872', '#5e5c58'); const [X, Y] = mynXY(p); g.fillStyle = '#1e1c1a'; g.fillRect(X - 8, Y - 40, 14, 28); g.fillStyle = '#8e8c86'; poly(g, [[X - 30, Y - 70], [X + 4, Y - 96], [X + 40, Y - 76], [X + 4, Y - 52]]); },
  ab_gazebo(g, p) { if (typeof ENV_SPR !== 'undefined' && ENV_SPR.td_gazebo) return envDraw(g, 'td_gazebo', p.x, p.y);   // the stone pavilion from the town kit (td_gazebo); the shapes below are the fallback if the kit is missing
    const [X, Y] = mynXY(p); annShadow(g, X, Y + 2, 34, 12); g.fillStyle = '#e4dccb'; for (const [dx, dy] of [[-26, -4], [26, -4], [-14, 8], [14, 8], [0, -14]]) g.fillRect(X + dx - 2, Y + dy - 58, 4, 58);
    g.fillStyle = '#5a7a8a'; poly(g, [[X - 36, Y - 56], [X, Y - 92], [X + 36, Y - 56], [X, Y - 40]]); g.fillStyle = '#486472'; poly(g, [[X, Y - 92], [X + 36, Y - 56], [X, Y - 40]]); },
  ab_bandstand(g, p) { if (typeof ENV_SPR !== 'undefined' && ENV_SPR.td_gazebo) return envDraw(g, 'td_gazebo', p.x, p.y); mynBox(g, p.x - 1.4, p.y - 1.4, 2.8, 2.8, 10, '#8a6a48', '#6a4c32', '#4a3424'); AB_LMD.ab_gazebo(g, p); } };
for (const [k, f] of Object.entries(AB_LMD)) if (!LMD[k]) LMD[k] = f;
