/* ================= MYNOC v2: the first art-directed town (the Minoc of Shardfall) =================
   Mynoc keeps its name, zone id ('mynoc'), shrine, mine, roads, NPC names and saves. v0.55 rebuilds it as a lived-in
   mining town from its routes: a southern arrival past the caravan camp, Charter Square (bank, hall, monument, well),
   the ore road east (mine mouth → mining camp → weigh house → forge yard), the workers' quarter on Lamp Lane below
   the ridge, quiet Fiddle Street to the west, Rivet Row and the Vespar cart road to the south-east, and the
   tannery and stable on the outskirts.
   Everything here is data in the Anniabreen local frame (global = local + AO + the town's rigid move; see
   annStretch). genMynoc (src/anniabreen.js) builds it; the plan, tests and the people thread read the same table.
   Building rule (src/game.js kitBuilding): floor cells [x, x+w) × [y, y+d), d even, walls on grid edges, the door
   in the middle of the south (S) or north (N) wall at x + (w >> 1). Keep one clear tile between neighbours. */
const MYNOC_PLAN = {
  version: '2.0.0',
  box: [486, 186, 664, 344],              // the town's rigid block (copied tile for tile by annStretch)
  move: [202, 90],                        // its whole-tile move to the stretched world (pinned: the v0.23 value)
  zone: [486, 250, 664, 344], mineZone: [584, 192, 654, 287], prot: [486, 186, 664, 344],
  districts: [
    { id: 'arrival', n: 'South Gate', rect: [506, 316, 560, 344] },
    { id: 'civic', n: 'Charter Square', rect: [522, 292, 558, 316] },
    { id: 'ore', n: 'Ore Road', rect: [556, 286, 600, 305] },
    { id: 'workers', n: 'Lamp Lane quarter', rect: [502, 256, 580, 290] },
    { id: 'artisan', n: 'Fiddle Street', rect: [494, 298, 524, 324] },
    { id: 'rivet', n: 'Rivet Row', rect: [558, 305, 612, 320] },
    { id: 'edge', n: 'Barkvat edge', rect: [610, 314, 640, 336] } ],
  /* the 18 establishments, then the homes. no = the brief's number; role = building role (townlife binds by it) */
  buildings: [
    { no: 1, id: 'forge', role: 'mynoc_smith', n: 'Redbell Forge', x: 560, y: 294, w: 10, d: 4, door: 'S', mat: 'stone', open: 'S', district: 'ore', kind: 'forge' },
    { no: 2, id: 'armourer', role: 'mynoc_armourer', n: 'Rivet House', x: 561, y: 306, w: 6, d: 4, door: 'S', mat: 'stone', district: 'rivet', kind: 'shop', rooms: 1 },
    { no: 3, id: 'charter', role: 'mynoc_charter', n: 'Charter Hall', x: 525, y: 294, w: 10, d: 6, door: 'S', mat: 'stone', district: 'civic', kind: 'hall' },
    { no: 4, id: 'bank', role: 'mynoc_bank', n: 'The Counting House', x: 541, y: 296, w: 9, d: 4, door: 'S', mat: 'stone', district: 'civic', kind: 'bank' },
    { no: 5, id: 'stable', role: 'mynoc_stable', n: 'Bridle Yard', x: 597, y: 306, w: 10, d: 4, door: 'S', mat: 'timber', open: 'S', district: 'rivet', kind: 'stable' },
    { no: 6, id: 'music', role: 'mynoc_music', n: 'The Hollow Fiddle', x: 511, y: 300, w: 12, d: 6, door: 'S', mat: 'timber', district: 'artisan', kind: 'hall' },
    { no: 7, id: 'butcher', role: 'mynoc_butcher', n: 'The Cleaver Block', x: 527, y: 280, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'shop', rooms: 1 },
    { no: 8, id: 'supply', role: 'mynoc_supply', n: 'Wick & Wedge', x: 571, y: 281, w: 8, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'shop', rooms: 1 },
    { no: 9, id: 'milepost', role: 'mynoc_milepost', n: 'The Milepost', x: 546, y: 322, w: 8, d: 4, door: 'S', mat: 'timber', district: 'arrival', kind: 'shop' },
    { no: 10, id: 'ward', role: 'mynoc_ward', n: 'The Quiet Ward', x: 577, y: 306, w: 8, d: 4, door: 'S', mat: 'stone', district: 'rivet', kind: 'healer' },
    { no: 11, id: 'petition', role: 'mynoc_petition', n: 'Petition House', x: 522, y: 318, w: 8, d: 4, door: 'S', mat: 'stone', district: 'arrival', kind: 'hall' },
    { no: 12, id: 'oath', role: 'mynoc_oath', n: 'The Iron Oath', x: 497, y: 318, w: 10, d: 4, door: 'N', mat: 'timber', district: 'artisan', kind: 'guild' },
    { no: 13, id: 'weigh', role: 'mynoc_weigh', n: 'The Weigh House', x: 577, y: 292, w: 8, d: 4, door: 'S', mat: 'timber', open: 'S', district: 'ore', kind: 'works' },
    { no: 14, id: 'guild', role: 'mynoc_guild', n: 'Deepdelvers’ Hall', x: 555, y: 278, w: 12, d: 6, door: 'S', mat: 'stone', district: 'workers', kind: 'guild' },
    { no: 15, id: 'tinker', role: 'mynoc_tinker', n: 'Cog & Pin', x: 569, y: 306, w: 6, d: 4, door: 'S', mat: 'timber', district: 'rivet', kind: 'shop', rooms: 1 },
    { no: 16, id: 'architect', role: 'mynoc_architect', n: 'Beam & Measure', x: 499, y: 300, w: 8, d: 6, door: 'S', mat: 'stone', district: 'artisan', kind: 'shop' },
    { no: 17, id: 'tannery', role: 'mynoc_tannery', n: 'Barkvat Yard', x: 612, y: 322, w: 8, d: 4, door: 'S', mat: 'timber', open: 'S', district: 'edge', kind: 'works' },
    { no: 18, id: 'inn', role: 'mynoc_inn', n: 'The Copper Kettle', x: 537, y: 278, w: 12, d: 6, door: 'S', mat: 'timber', district: 'workers', kind: 'inn', rooms: 3 },
    // homes: a foreman's house, a shared bunkhouse and miners' cottages stepping up the slope (rooms over shops above)
    { id: 'foreman', role: 'mynoc_foreman', n: 'Foreman’s house', x: 512, y: 258, w: 8, d: 6, door: 'S', mat: 'stone', district: 'workers', kind: 'home', home: 4 },
    { id: 'bunkhouse', role: 'mynoc_bunkhouse', n: 'Bunkhouse', x: 544, y: 268, w: 12, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 8 },
    { id: 'cottage1', role: 'cottage', n: 'Cottage', x: 505, y: 281, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage2', role: 'cottage', n: 'Cottage', x: 514, y: 281, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage3', role: 'cottage', n: 'Cottage', x: 505, y: 268, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage4', role: 'cottage', n: 'Cottage', x: 514, y: 268, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage5', role: 'cottage', n: 'Cottage', x: 530, y: 267, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage6', role: 'cottage', n: 'Cottage', x: 523, y: 260, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage7', role: 'cottage', n: 'Cottage', x: 532, y: 260, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 2 } ],
  /* streets: t 'RD' cobbles, 'DI' packed earth; w = half width in tiles (annAlong radius) */
  streets: [
    { id: 'arrival', n: 'South Road', t: 'RD', w: 1.6, pts: [[531, 344], [535, 334], [539, 324], [543, 314]] },
    { id: 'ore', n: 'Ore Road', t: 'RD', w: 1.6, pts: [[557, 303], [567, 302.5], [576, 300.5], [586, 299.5], [592, 295], [590, 287]] },
    { id: 'lamp', n: 'Lamp Lane', t: 'DI', w: 1.1, pts: [[504, 287.5], [526, 287.5], [536, 288], [560, 287.5], [588, 287.5]] },
    { id: 'fiddle', n: 'Fiddle Street', t: 'RD', w: 1.1, pts: [[495, 307.5], [534, 307.5]] },
    { id: 'rivet', n: 'Rivet Row', t: 'RD', w: 1.1, pts: [[556, 312], [590, 312]] },
    { id: 'cut', n: 'Tinker’s Cut', t: 'DI', w: .9, pts: [[576, 302], [576, 311]] },
    { id: 'kettle', n: 'Kettle Lane', t: 'DI', w: .9, pts: [[535, 288], [535, 279], [534, 276]] },
    { id: 'steep', n: 'Steep Row', t: 'DI', w: .9, pts: [[504, 273.5], [520, 273.5], [524, 277], [530, 277], [534, 275], [541, 273.5], [557, 273.5]] },
    { id: 'ridge', n: 'Ridge Row', t: 'DI', w: .9, pts: [[510, 264.5], [541, 264.5], [541, 273]] },
    { id: 'gap', n: 'Bunk Steps', t: 'DI', w: .9, pts: [[552, 274], [552, 287]] },
    { id: 'west', n: 'West Steps', t: 'DI', w: .9, pts: [[503, 273.5], [503, 287.5], [503, 307]] } ],
  /* the Vespar cart road's first points (the rest of AL.cart is unchanged) */
  cart: [[556, 312], [590, 312], [600, 321], [631, 336]],
  areas: [
    { id: 'square', n: 'Charter Square', t: 'RD', rect: [534, 302, 558, 314] },
    { id: 'forgeyard', n: 'Forge yard', t: 'DI', rect: [558, 298, 575, 304] },
    { id: 'camp', n: 'Mining camp', t: 'DI', rect: [585, 286, 597, 298] },
    { id: 'paddock', n: 'Bridle Yard paddock', t: 'HB', rect: [596, 311, 607, 316], fence: [595, 310, 608, 317], gaps: [[602, 317], [603, 317]] },
    { id: 'practice', n: 'Iron Oath practice yard', t: 'DI', rect: [497, 310, 509, 316], fence: [496, 309, 510, 317], gaps: [[503, 309], [502, 317], [503, 317]] },
    { id: 'caravan', n: 'Caravan camp', t: 'DI', rect: [510, 328, 529, 341] },
    { id: 'herbs', n: 'Quiet Ward herb beds', t: 'CP', rect: [587, 307, 592, 309] },
    { id: 'tanyard', n: 'Barkvat frames', t: 'DI', rect: [621, 322, 628, 328] },
    { id: 'kitchen', n: 'Butcher’s delivery yard', t: 'DI', rect: [527, 276, 533, 279] } ],
  /* exposed bedrock: Steep Row bends around it */
  bedrock: [[521, 268, 527, 275]],
  shrine: [548, 303],
  anchors: {
    gate_south: [534.5, 340.5], arrival_sign: [537.5, 331.5], monument: [546.5, 309.5], well: [539.5, 311.5], noticeboard: [533.6, 301.7],
    benches: [552.5, 311.2], benches2: [540.5, 304.6], bank_door: [545.5, 300.6], caravan_camp: [520.5, 334.5], mining_camp: [591.5, 292.5],
    mine_mouth: [589.5, 286.6], cart_pulloff_mine: [593.5, 297.6], cart_pulloff_forge: [573.5, 303.6], outdoor_anvil: [565.5, 300.6], slack_tub: [567.6, 300.4],
    weigh_scale: [582.5, 298.4], ore_bins: [586.4, 296.2], practice_yard: [503.5, 313.5], stable_loading: [603.5, 318.6], inn_kitchen_door: [536.4, 281.5],
    inn_porch: [543.5, 285.4], butcher_yard: [530.5, 277.6], survey_1: [506.5, 309.6], survey_2: [520.5, 309.6], survey_3: [538.5, 316.5],
    post_mine_road: [586.5, 300.6], post_square: [552.5, 313.4], tannery_frames: [624.5, 325.5], tinker_wheel: [574.2, 310.9], petition_sign: [535.6, 324.5] },
  labels: [['Hammerback Ridge', 618, 246, false], ['Charter Square', 546, 316, true], ['Lamp Lane', 520, 289, true], ['Ore Road', 574, 304, true],
    ['Fiddle Street', 514, 309, true], ['Rivet Row', 580, 313, true], ['Caravan camp', 520, 342, true], ['Mining camp', 591, 299, true], ['Barkvat Yard', 618, 330, true] ],
  /* the three walks the layout was designed around (tests/mynoc-smoke times them) */
  walks: [
    { id: 'arrival', n: 'First visit: South Gate → Counting House', pts: [[534.5, 340.5], [539, 324], [543, 314], [545.5, 304], [545.5, 298.4]], target: [12, 22] },
    { id: 'ore', n: 'Ore run: Counting House → mine mouth → weigh house → forge', pts: [[545.5, 298.4], [545.5, 303], [557, 303], [576, 300.5], [586, 299.5], [589.5, 288], [582.5, 299], [565.5, 300.6]], target: [16, 30] },
    { id: 'home', n: 'Shift end: mine mouth → Lamp Lane → Copper Kettle → cottage', pts: [[589.5, 287.5], [560, 287.5], [543.5, 286], [543.5, 282], [543.5, 286], [535, 287.5], [535, 279], [530, 277], [517, 273.5], [517, 272.4]], target: [12, 24] } ]
};
