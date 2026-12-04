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
    { no: 8, id: 'supply', role: 'mynoc_supply', n: 'Wick & Wedge', x: 571, y: 281, w: 8, d: 4, door: 'S', mat: 'timber', district: 'workers', turn: 1, wing: { at: 'N', w: 4, d: 4 }, kind: 'shop', rooms: 1 },
    { no: 9, id: 'milepost', role: 'mynoc_milepost', n: 'The Milepost', x: 546, y: 322, w: 8, d: 4, door: 'S', mat: 'timber', district: 'arrival', kind: 'shop' },
    { no: 10, id: 'ward', role: 'mynoc_ward', n: 'The Quiet Ward', x: 577, y: 302, w: 4, d: 8, door: 'W', mat: 'stone', district: 'rivet', kind: 'healer' },
    { no: 11, id: 'petition', role: 'mynoc_petition', n: 'Petition House', x: 524, y: 314, w: 4, d: 8, door: 'S', mat: 'stone', district: 'arrival', turn: 1, kind: 'hall' },
    { no: 12, id: 'oath', role: 'mynoc_oath', n: 'The Iron Oath', x: 497, y: 318, w: 10, d: 4, door: 'N', mat: 'timber', wing: { at: 'W', w: 4, d: 4 }, district: 'artisan', kind: 'guild' },
    { no: 13, id: 'weigh', role: 'mynoc_weigh', n: 'The Weigh House', x: 577, y: 292, w: 8, d: 4, door: 'S', mat: 'timber', open: 'S', district: 'ore', kind: 'works' },
    { no: 14, id: 'guild', role: 'mynoc_guild', n: 'Deepdelvers’ Hall', x: 555, y: 278, w: 12, d: 6, door: 'S', mat: 'stone', district: 'workers', kind: 'guild' },
    { no: 15, id: 'tinker', role: 'mynoc_tinker', n: 'Cog & Pin', x: 569, y: 306, w: 6, d: 4, door: 'E', gable: 1, mat: 'timber', district: 'rivet', kind: 'shop', rooms: 1 },
    { no: 16, id: 'architect', role: 'mynoc_architect', n: 'Beam & Measure', x: 499, y: 300, w: 8, d: 6, door: 'S', mat: 'stone', district: 'artisan', kind: 'shop' },
    { no: 17, id: 'tannery', role: 'mynoc_tannery', n: 'Barkvat Yard', x: 612, y: 322, w: 8, d: 4, door: 'S', mat: 'timber', open: 'S', district: 'edge', kind: 'works' },
    { no: 18, id: 'inn', role: 'mynoc_inn', n: 'The Copper Kettle', x: 537, y: 278, w: 12, d: 6, door: 'S', mat: 'timber', district: 'workers', kind: 'inn', rooms: 3 },
    // homes: a foreman's house, a shared bunkhouse and miners' cottages stepping up the slope (rooms over shops above)
    { id: 'foreman', role: 'mynoc_foreman', n: 'Foreman’s house', x: 513, y: 254, w: 6, d: 10, door: 'S', mat: 'stone', district: 'workers', turn: 1, kind: 'home', home: 4 },
    { id: 'bunkhouse', role: 'mynoc_bunkhouse', n: 'Bunkhouse', x: 544, y: 268, w: 12, d: 4, door: 'S', mat: 'timber', district: 'workers', kind: 'home', home: 8 },
    { id: 'cottage1', role: 'cottage', n: 'Cottage', x: 507, y: 277, w: 4, d: 8, door: 'E', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage2', role: 'cottage', n: 'Cottage', x: 514, y: 277, w: 4, d: 8, door: 'W', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage3', role: 'cottage', n: 'Cottage', x: 507, y: 265, w: 4, d: 8, door: 'E', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage4', role: 'cottage', n: 'Cottage', x: 514, y: 267, w: 4, d: 6, door: 'W', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage5', role: 'cottage', n: 'Cottage', x: 530, y: 267, w: 6, d: 4, door: 'S', mat: 'timber', district: 'workers', turn: 1, wing: { at: 'S', w: 4, d: 4 }, kind: 'home', home: 2 },
    { id: 'cottage6', role: 'cottage', n: 'Cottage', x: 525, y: 256, w: 4, d: 8, door: 'E', mat: 'timber', district: 'workers', kind: 'home', home: 2 },
    { id: 'cottage7', role: 'cottage', n: 'Cottage', x: 532, y: 256, w: 4, d: 8, door: 'W', mat: 'timber', district: 'workers', kind: 'home', home: 2 } ],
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
    { id: 'gap', n: 'Bunk Steps', t: 'DI', w: .9, pts: [[552, 274], [552, 288], [555, 292], [555, 301]] },
    { id: 'west', n: 'West Steps', t: 'DI', w: .9, pts: [[503, 273.5], [503, 287.5], [503, 307]] } ],
  /* the Vespar cart road's first points (the rest of AL.cart is unchanged) */
  cart: [[556, 312], [590, 312], [600, 321], [631, 336]],
  areas: [
    { id: 'square', n: 'Charter Square', t: 'RD', rect: [534, 302, 558, 314] },
    { id: 'forgeyard', n: 'Forge yard', t: 'DI', rect: [558, 298, 575, 304] },
    { id: 'camp', n: 'Mining camp', t: 'DI', rect: [585, 286, 597, 298] },
    { id: 'paddock', n: 'Bridle Yard paddock', t: 'HB', rect: [596, 311, 607, 317], fence: [595, 311, 608, 318], gaps: [[596, 311], [597, 311], [598, 311], [599, 311], [600, 311], [601, 311], [602, 311], [603, 311], [604, 311], [605, 311], [606, 311], [607, 311], [602, 318], [603, 318]] },
    { id: 'practice', n: 'Iron Oath practice yard', t: 'DI', rect: [497, 310, 509, 316], fence: [496, 309, 510, 317], gaps: [[503, 309], [502, 317], [503, 317]] },
    { id: 'caravan', n: 'Caravan camp', t: 'DI', rect: [510, 328, 529, 341] },
    { id: 'herbs', n: 'Quiet Ward herb beds', t: 'CP', rect: [587, 307, 592, 309] },
    { id: 'tanyard', n: 'Barkvat frames', t: 'DI', rect: [621, 322, 628, 328] },
    { id: 'kitchen', n: 'Butcher’s delivery yard', t: 'DI', rect: [527, 276, 533, 279] } ],
  /* exposed bedrock: Steep Row bends around it */
  /* lanes [x0, y0, x1, y1]: packed-earth ways for the doors on the west and east walls: the two alleys between cottages, the Cut between Cog & Pin and the Quiet Ward */
  lanes: [[511, 281, 513, 287], [511, 268, 513, 273], [529, 260, 531, 265], [575, 306, 577, 309]],
  bedrock: [[521, 268, 527, 275]],
  shrine: [548, 303],
  anchors: {
    gate_south: [534.5, 340.5], arrival_sign: [537.5, 331.5], monument: [546.5, 309.5], well: [539.5, 311.5], noticeboard: [533.6, 301.7],
    benches: [552.5, 311.2], benches2: [540.5, 304.6], bank_door: [545.5, 300.6], caravan_camp: [520.5, 334.5], mining_camp: [591.5, 292.5],
    mine_mouth: [589.5, 286.6], cart_pulloff_mine: [593.5, 297.6], cart_pulloff_forge: [573.5, 303.6], outdoor_anvil: [565.5, 300.6], slack_tub: [567.6, 300.4],
    weigh_scale: [582.5, 298.4], ore_bins: [586.4, 296.2], practice_yard: [503.5, 313.5], stable_loading: [603.5, 319.5], inn_kitchen_door: [536.4, 281.5],
    inn_porch: [543.5, 285.4], butcher_yard: [530.5, 277.6], survey_1: [508.5, 307.5], survey_2: [520.5, 309.6], survey_3: [538.5, 316.5],
    post_mine_road: [586.5, 300.6], post_square: [552.5, 313.4], tannery_frames: [624.5, 325.5], tinker_wheel: [574.2, 310.9], petition_sign: [535.6, 324.5] },
  labels: [['Hammerback Ridge', 618, 246, false], ['Charter Square', 546, 316, true], ['Lamp Lane', 520, 289, true], ['Ore Road', 574, 304, true],
    ['Fiddle Street', 514, 309, true], ['Rivet Row', 580, 313, true], ['Caravan camp', 520, 342, true], ['Mining camp', 591, 299, true], ['Barkvat Yard', 618, 330, true] ],
  /* the three walks the layout was designed around (tests/mynoc-smoke times them) */
  walks: [
    { id: 'arrival', n: 'First visit: South Gate → Counting House', pts: [[534.5, 340.5], [539, 324], [543, 314], [545.5, 305], [545.5, 298.4]], target: [5, 12] },
    { id: 'miner', n: 'Working miner: Counting House → Wick & Wedge → Lamp Lane → mine mouth', pts: [[545.5, 298.4], [545.5, 305], [555, 305], [555, 292], [552, 288.5], [552, 287.5], [575, 287.5], [575, 286], [575, 287.5], [589.5, 287.5]], target: [10, 22] },
    { id: 'cart', n: 'Loaded cart: mine mouth → mining camp → Weigh House → Redbell Forge', pts: [[589.5, 287.5], [592, 295], [586, 299.5], [582.5, 299.4], [576, 300.5], [567, 302.5], [565.5, 301.9]], target: [4, 12] } ]
};

/* ---------------- the builder: called by genAnniabreen in the local frame (before annStretch) ----------------
   H: the helpers genAnniabreen defines (S, Gt, lm, npc, town, prot, shrine, label) */
function annMynoc(H) {
  const M = MYNOC_PLAN, { S, Gt, lm, npc } = H, ok = t => t !== T.CL && t !== T.WA && t !== T.SH && t !== T.CF;
  ANN.mynoc = {}; ANN.anchors = {}; ANN.anchorList = [];
  // 1. clear the town ground (cliff, river and the adit stay)
  for (let y = 252; y <= M.box[3]; y++) for (let x = 492; x <= 640; x++) { const t = Gt(x, y); if (ok(t) && t !== T.G) S(x, y, T.G); }
  // 2. yards and the square, then the streets on top
  for (const a of M.areas) { const [x0, y0, x1, y1] = a.rect; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ok(Gt(x, y))) S(x, y, T[a.t]); }
  for (const st of M.streets) annAlong(st.pts, st.w, (x, y) => { if (ok(Gt(x, y))) S(x, y, T[st.t]); });
  for (const a of M.areas) if (a.fence) { const [x0, y0, x1, y1] = a.fence, gap = new Set((a.gaps || []).map(g => g[0] + ',' + g[1]));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x === x0 || x === x1 || y === y0 || y === y1) && !gap.has(x + ',' + y) && ok(Gt(x, y))) S(x, y, T.FN); }
  for (const [x0, y0, x1, y1] of M.bedrock) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const e = Math.min(x - x0, x1 - x, y - y0, y1 - y); if (e > 0 || hash(x, y) % 3) S(x, y, T.CL); }
  // a wooded fringe on the mine approach and the slope above the cottages
  for (const [x, y] of [[566, 273], [571, 270], [577, 273], [583, 270], [586, 275], [569, 276], [562, 270], [580, 266], [507, 262], [499, 268], [498, 279], [500, 292], [538, 263], [546, 262], [556, 264], [610, 300], [604, 313]]) if (Gt(x, y) === T.G) S(x, y, T.TR);
  // 3. buildings: kit modules, then a short door path to the street
  for (const b of M.buildings) {
    const B = (b.wing ? kitBuildingL : kitBuilding)(b.x + AO, b.y, b.w, b.d, b.door, kitTownMat('mynoc', b.mat, b.role), b.role, { open: b.open, turn: b.turn, gable: b.gable, wing: b.wing });   // wing: an L (Building shapes Stage 3); gable: an E / W door on the short end wall of a "\\" building
    Object.assign(B, { id: 'mynoc_' + b.id, n: b.n, no: b.no || 0, kind: b.kind, rooms: b.rooms || 0, beds: b.home || 0, town: 'mynoc' });
    if (b.open && typeof ENV_SPR !== 'undefined' && ENV_SPR.floor_earth) B.floor = 'floor_earth';   // packed earth in the open-front work buildings once the art kit's tile is in
    ANN.mynoc[b.role === 'cottage' ? b.id : b.role] = B;
    if (b.open || b.door === 'E' || b.door === 'W') continue; const dx = b.x + (b.w >> 1), st = b.door === 'S' ? 1 : -1, dy = b.door === 'S' ? b.y + b.d : b.y - 1;
    for (let k = 0; k < 3; k++) { const yy = dy + k * st, t = Gt(dx, yy); if (t !== T.G && k) break; if (t === T.G) S(dx, yy, T.DI); }
  }
  // lanes: short north-south ways beside the turned buildings whose doors open on the west or east wall (a house's door onto the street, two doors across an alley)
  for (const [x0, y0, x1, y1] of M.lanes) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = Gt(x, y); if (t === T.G || t === T.TR || t === T.DI) S(x, y, T.DI); }
  // 4. the forge and anvil stations (the player's smithing), the shrine on its old tile, lantern posts at the junctions
  const fg = [562, 295], an = [563, 296]; S(fg[0], fg[1], T.FG); S(an[0], an[1], T.AN);   // the anvil within 2 m of the forge (anvilHasForge)
  STATIONS.push({ k: 'forge', x: fg[0] + AO, y: fg[1], town: 'mynoc' }, { k: 'anvil', x: an[0] + AO, y: an[1], town: 'mynoc' });
  H.shrine('mynoc', 'Mynoc shrine', M.shrine[0], M.shrine[1]);
  for (const [x, y] of [[533, 314], [558, 314], [534, 301], [556, 301], [541, 330], [574, 298], [588, 301], [549, 289], [533, 289], [509, 306], [585, 313]]) if (Gt(x, y) === T.G || Gt(x, y) === T.DI) { S(x, y, T.LP); LIGHTS.push({ x: x + AO + .5, y: y + .5, r: 3.5 }); }
  // 5. anchors (moved with the town by annStretch; ANN.anchors[k] = {x, y} in world coordinates afterwards)
  for (const [k, [x, y]] of Object.entries(M.anchors)) { const o = { k, x: x + AO, y }; ANN.anchors[k] = o; ANN.anchorList.push(o); }
  // 6. dressing: landmarks, yards, the mine and the camps (placeholder art, replaced by id when the kit lands)
  const A = M.anchors, P2 = (k, x, y, o) => lm(k, x, y, o);
  P2('monument', A.monument[0], A.monument[1], { col: .7 }); P2('well', A.well[0], A.well[1], { col: .55 });
  P2('bench', A.benches[0], A.benches[1], { col: .3 }); P2('bench', A.benches2[0], A.benches2[1], { col: .3 }); P2('noticeboard', A.noticeboard[0], A.noticeboard[1], { col: .2 });
  // the forge yard: chimney over the hearth, outdoor anvil, slack tub, bar rack, cart pull-off with an ore cart
  P2('chimney', fg[0] + .5, fg[1] - .7, { d: fg[0] + fg[1] + .2 }); P2('bellows', fg[0] - .5, fg[1] + .3); P2('slack_tub', A.slack_tub[0], A.slack_tub[1], { col: .3 }); P2('anvil', A.outdoor_anvil[0], A.outdoor_anvil[1], { col: .3 });
  P2('rack', 568.5, 296.2); P2('ore_cart', A.cart_pulloff_forge[0], A.cart_pulloff_forge[1], { col: .45 });
  // the weigh house: the covered cart scale in the road's pull-off, bins, the chalk tally
  P2('cart_scale', A.weigh_scale[0], A.weigh_scale[1], { d: A.weigh_scale[0] + A.weigh_scale[1] + .6 }); P2('ore_bin', A.ore_bins[0], A.ore_bins[1], { col: .4 }); P2('ore_bin', 579.2, 293.4); P2('tally', 583.6, 293.2);
  // the mine: the dressed portal, rails, spoil, the camp (tents, timber, fire, carts)
  P2('portal', 589.5, 284.2, { d: 589 + 284 + 1.2 }); P2('rails', 590.5, 288, { extra: { x1: 594 + AO, y1: 296 } }); P2('spoil', 595.6, 291.2, { col: .8 });
  P2('tent', 587.2, 291.0, { col: .7 }); P2('tent', 586.6, 295.4, { col: .7 }); P2('campfire', 589.6, 293.6); P2('timber', 593.8, 288.6, { col: .4 });
  P2('ore_cart', A.cart_pulloff_mine[0], A.cart_pulloff_mine[1], { col: .45 }); P2('lantern', 587.6, 285.4); P2('lantern', 591.6, 285.4);
  for (const [x, y] of A.mine_mouth ? [[588.6, 285.6], [590.8, 289.6]] : []) LIGHTS.push({ x: x + AO, y, r: 4 });
  // the caravan camp and the arrival
  P2('wagon', 515.5, 331.5, { col: .9 }); P2('wagon', 524.6, 337.2, { col: .9 }); P2('tent', 519.5, 336.6, { col: .7 }); P2('tent', 512.8, 337.4, { col: .7 }); P2('campfire', 520.4, 333.4);
  P2('hitch', 527.6, 331.2); P2('crates', 513.2, 329.4, { col: .4 });
  // the stable, the tannery, the practice yard, the tinker, the healer
  P2('trough', 600.5, 313.5, { col: .4 }); P2('hay', 604.6, 312.4, { col: .5 }); P2('hay', 598.6, 308.2); P2('trough', 605.5, 308.6);
  P2('hide_frame', 622.6, 323.6, { col: .3 }); P2('hide_frame', 625.6, 323.6, { col: .3 }); P2('hide_frame', 622.6, 326.8, { col: .3 }); P2('vat', 627.4, 326.6, { col: .4 }); P2('vat', 614.4, 324.4); P2('beam', 617.6, 324.8);
  P2('butt', 506.5, 311.5, { col: .3 }); P2('butt', 508.5, 314.5, { col: .3 }); P2('rack', 498.4, 311.4); P2('rack', 498.4, 314.6);
  P2('cartwheel', A.tinker_wheel[0], A.tinker_wheel[1]); P2('laundry', 512.5, 286.4); P2('laundry', 509.5, 276.4); P2('sacks', 529.4, 278.2); P2('crates', 532.4, 277.4);
  P2('awning', 550.5, 326.6); P2('crates', 554.8, 327.4, { col: .4 }); P2('sacks', 547.4, 327.6);
  P2('truss', 507.6, 307.0); P2('stonework', 497.8, 306.6, { col: .3 });
  // the founders' signpost at the arrival, and the Petition House sign on the road
  P2('sign', A.arrival_sign[0], A.arrival_sign[1], { col: .12 }); ANN.signs.push({ x: A.arrival_sign[0] + AO, y: A.arrival_sign[1], lines: ['↑ Charter Square · Counting House', '↖ Petition House: directions, work, help', '→ The Milepost · ↙ caravan camp'] });
  P2('sign', A.petition_sign[0], A.petition_sign[1], { col: .12 }); ANN.signs.push({ x: A.petition_sign[0] + AO, y: A.petition_sign[1], lines: ['Petition House', 'Ask here for directions, work or help'] });
  P2('sign', 553.5, 288.6, { col: .12 }); ANN.signs.push({ x: 553.5 + AO, y: 288.6, lines: ['→ Mynoc Mine · Wick & Wedge', '← Copper Kettle · cottages', '↓ Charter Square'] });
  P2('sign', 574.5, 304.6, { col: .12 }); ANN.signs.push({ x: 574.5 + AO, y: 304.6, lines: ['↗ Weigh House · Mynoc Mine', '← Redbell Forge', '↓ Rivet Row · Quiet Ward · Vespar road'] });
  // 7. interiors and pictorial trade signs
  for (const b of M.buildings) annMynocFurnish(b, lm);
  for (const b of M.buildings) if (b.no) { const dx = b.x + (b.w >> 1); lm('shopsign', dx + 1.15, b.door === 'S' ? b.y + b.d + .14 : b.y - .1, { d: dx + 1 + b.y + b.d + 1.1, extra: { icon: b.id, h: 1.7 } }); }
  // 8. hearth and window light where people gather at night
  for (const [x, y, r] of [[562.5, 295.5, 6], [543, 281, 6], [517, 303, 5], [545.5, 298, 3.5], [561, 281, 4], [575, 283, 3.5], [581, 308, 3.5]]) LIGHTS.push({ x: x + AO, y, r });
  // 9. zones, protection, people and names
  const [z0, z1, z2, z3] = M.mineZone, [w0, w1, w2, w3] = M.zone, [p0, p1, p2, p3] = M.prot;
  H.town('mine', null, z0, z1, z2, z3); H.town('mynoc', 'Mynoc', w0, w1, w2, w3, 546, 308); H.prot(p0, p1, p2, p3);
  npc('banker', 'Hobb, Mynoc banker', 545.5, 296.7, 'mynoc'); npc('smith', 'Brega, forgemistress', 564.6, 296.6, 'mynoc'); npc('miner', 'Tollin, mine stores', 575.5, 282.0, 'mynoc');
  npc('healer', 'Sister Ewe, healer', 579.5, 307.6, 'mynoc'); npc('guard', 'Mynoc warden', A.post_square[0], A.post_square[1], 'mynoc'); npc('guard', 'Mynoc warden', A.post_mine_road[0], A.post_mine_road[1], 'mynoc');
  H.label('Mynoc Mine', 614, 212, true); for (const [n, x, y, minor] of M.labels) H.label(n, x, y, minor);
}
/* An inn's common room, lived in: the bar and its back shelf and kegs along the north wall, a hearth beside the door side, rows of round
   tables with a chair on every side facing the table (four facings from two paintings), long tables with settles, rugs,
   barrels in the corner, and guest beds where an L wing gives a back room. Kit paintings (town-v1 inn_* and chair_*), no colliders: patrons walk through. */
function annInnFurnish(b, lm) {
  const { x, y, w, d } = b, door = b.door || 'S', dc = (w >> 1) + .5, F = (k, fx, fy, o) => lm(k, x + fx, y + fy, o), H = (a, c) => Math.abs((hash(Math.round(x), Math.round(y)) * 31 + a * 17 + c * 7) >>> 3) % 100;
  const aisle = (fx, fy) => (door === 'N' && Math.abs(fx - dc) < .9 && fy < 2.6) || (door === 'S' && Math.abs(fx - dc) < .9 && fy > d - 2.6) || (door === 'E' && fx > w - 2.6 && Math.abs(fy - (d >> 1) - .5) < 1.6) || (door === 'W' && fx < 2.6 && Math.abs(fy - (d >> 1) - .5) < 1.6);
  // every chair is also a seat (ANN.seatMap, keyed by place so a second generation replaces rather than doubles): the world position nudged a hair toward
  // the table (so the patron sorts in front of a chair behind him and behind a chair in front), and the point he faces. townlife.js (lifeSit) seats the evening crowd.
  const chair = (k, fx, fy, tx, ty) => { const p = F(k, fx, fy), ox = p.x - (x + fx), oy = p.y - (y + fy), X = x + tx + ox, Y = y + ty + oy, l = Math.hypot(X - p.x, Y - p.y) || 1;
    (ANN.seatMap || (ANN.seatMap = new Map())).set(p.x.toFixed(2) + ',' + p.y.toFixed(2), { x: p.x + (X - p.x) / l * .14, y: p.y + (Y - p.y) / l * .14, tx: X, ty: Y, occ: null, bad: 0 }); };
  // north wall: bar on the left (the keeper stands behind it at 2.2, 1.6), the hearth on the right
  F('inn_shelf', 1.5, .62); F('inn_shelf', 3.1, .62); F('inn_keg', 4.5, 1.0); F('counter', 1.0, 2.3, { extra: { len: 3 } }); F('mugs', 1.9, 2.3); F('mugs', 3.0, 2.3);
  for (const sx of [1.5, 2.6, 3.7]) F('stool', sx, 3.0);
  F('inn_hearth', w - 2.7, .95); F('candles', w - 4.7, 1.0);
  if (d >= 7) F('inn_barrels', w - .9, d - 1.0, { d: x + w + y + d }); F('inn_barrels', .8, d - .9);
  const n = d >= 10 ? 3 : d >= 8 ? 2 : 1, rows = n === 1 ? [d - 2.4] : Array.from({ length: n }, (_, i) => 3.6 + i * (d - 2.0 - 3.6) / (n - 1));
  let t = 0;
  rows.forEach((v, ri) => {
    for (let u = ri === 0 ? 5.4 : 2.5; u <= w - 1.5; u += 2.9) {
      if (aisle(u, v)) continue; t++;
      const rugged = H(ri, Math.round(u)) % 3 === 0; if (rugged) F('inn_rug', u, v, { d: x + u + y + v - 6 });
      if (t % 4 === 0 && u + 2.6 <= w - 1.2) {   // a long table with chairs along both sides and at one end
        F('inn_table_long', u + .9, v);
        for (const cu of [u + .3, u + 1.5]) { chair('chair_ne', cu, v - .95, cu, v); chair('chair_sw', cu, v + .95, cu, v); }
        chair('chair_nw', u + 2.45, v, u + .9, v); chair('chair_se', u - .55, v, u + .9, v); continue; }
      F('inn_table', u, v);
      const seats = [['chair_se', -.95, 0], ['chair_nw', .95, 0], ['chair_sw', 0, -.95], ['chair_ne', 0, .95]];
      seats.forEach(([k, du, dv], i) => { if (H(t, i) % 7 === 0) return; if (aisle(u + du, v + dv)) return; chair(k, u + du, v + dv, u, v); });
    }
  });
  if (rows.length > 1) F('inn_settle_e', .95, rows[1]);
  // hanging lights (inn-v1 kit, Blender): one style per inn over the tables, a lantern over the bar; each lights the room at night
  const style = H(7, 7) % 2 ? 'ic_crown' : 'ic_wheel', nc = w >= 15 ? 3 : w >= 10 ? 2 : 1, cv = rows.length > 1 ? (rows[0] + rows[1]) / 2 : rows[0];
  const hang = (spr, fx, fy, r) => { const p = F('hanging', fx, fy, { d: x + fx + y + fy + 1.2, extra: { spr } }); LIGHTS.push({ x: p.x, y: p.y, r }); return p; };
  for (let i = 0; i < nc; i++) hang(style, Math.round((i + 1) * w / (nc + 1) * 2) / 2 + .5, cv, 5.5);
  hang('ic_lantern', 2.6, 1.9, 3.5);
  // the guest chamber in an L wing: beds, chests, a rug and a candle
  if (b.wing && (door === 'N' || door === 'S')) {
    const wu = b.wing.at === 'E' ? w - b.wing.w : 0, wv = door === 'N' ? d : -b.wing.d, back = door === 'N' ? d + b.wing.d - 1.3 : wv + 1.3;
    const wd = b.wing.door, du = (b.wing.w >> 1) + .5;   // beds that fit the wing, none in front of its own door (a gable door's column, or the side of a long-wall door)
    for (let k = 0; k < 3; k++) { const u = 1.1 + k * 1.9; if (u > b.wing.w - .9) break; if ((wd === 'S' || wd === 'N') && Math.abs(u - du) < 1.3) continue; if ((wd === 'W' && u < 2.2) || (wd === 'E' && u > b.wing.w - 2.2)) continue; F('bed', wu + u, back); }
    if (wd !== 'W') F('chest', wu + .8, back - 1.6); if (wd !== 'E') F('chest', wu + b.wing.w - .9, back - 1.6);
    F('inn_rug', wu + b.wing.w / 2, door === 'N' ? d + 2.6 : wv + 3.4, { d: x + y + d + wv + 2 }); F('candles', wu + b.wing.w - .8, door === 'N' ? d + .9 : wv + b.wing.d - .8);
    hang('ic_lantern', wu + b.wing.w / 2, wv + b.wing.d / 2, 3.5);
  }
}
/* customer side and work side of each interior (placeholder art keyed by id) */
/* Interiors: every public building has a WORK side (back wall, behind the counter or round the hearth) and a CUSTOMER side
   (between the counter and the door: a rug, a bench or a stool, goods on show). The door is at x + (w >> 1) on the south wall,
   so the column in front of it stays clear. Placeholder props; the art kit replaces them by id. */
function annMynocFurnish(b, lm) {
  const { x, y, w, d } = b, F = (k, fx, fy, o) => lm(k, x + fx, y + fy, o), mid = w / 2, dc = (w >> 1) + .5, rug = (fy, len) => F('rug', dc, fy, { extra: { len: len || 1.6 } });
  switch (b.kind === 'home' ? 'home' : b.id) {
    case 'bank':   // work: strongbox, ledger shelf, scales behind the counter. customer: rug and a waiting bench
      F('shelf', 1.2, .55); F('strongbox', w - 1.2, .7); F('strongbox', w - 2.2, .7); F('desk', 3.4, .9); F('scales', 2.4, 1.3);
      F('counter', 1.0, 1.8, { extra: { len: w - 2 } }); rug(2.9, 2.2); F('bench', 1.6, 3.2); F('bench', w - 1.6, 3.2); break;
    case 'forge':  // open front. work: rack, coal, quench, grindstone round the forge. customer: a finished-goods rack at the front
      F('rack', 1.2, .8); F('coal', 8.6, 1.0); F('quench', 6.6, 2.6); F('grindstone', 4.4, 1.2); F('bellows', 1.6, 1.6); F('rack', 8.2, 3.0); F('crates', 9.0, 3.2); break;
    case 'inn': annInnFurnish(b, lm); break;   // a lived-in common room: see annInnFurnish
    case 'music':  // work: stage, instrument cases. customer: two rows of benches
      F('stage', mid, 1.2, { extra: { len: 4 } }); F('cases', w - 1.2, .8); F('cases', 1.2, .8); for (const ty of [3.2, 4.4]) for (const tx of [2.5, 4.5, 8.5, 10.0]) F('bench', tx, ty); break;
    case 'charter': // work: clerks' desks, record shelves, the charter on the wall. customer: petition bench and rug
      F('shelf', 1.2, .55); F('shelf', 2.4, .55); F('shelf', w - 2.2, .55); F('map', mid, .5); F('desk', 2.5, 2.2); F('desk', 7.5, 2.2); rug(3.6, 2.4); F('bench', 2.5, 4.6); F('bench', 7.5, 4.6); break;
    case 'petition': // work: two advisers' desks and a shelf of notices. customer: a waiting bench
      F('shelf', 1.2, .55); F('map', w - 1.6, .5); F('desk', 2.2, 1.6); F('desk', 5.6, 1.6); rug(2.6); F('bench', 2.0, 3.2); break;
    case 'guild':  // work: shift board, seam maps, lamps. customer: the long tables where shifts are given out
      F('board', mid, .5); F('map', w - 2, .5); F('lamps', 1.2, .9); F('desk', 2.2, 1.5); F('table', 3.5, 2.8, { extra: { long: 1 } }); F('table', 8.5, 2.8, { extra: { long: 1 } }); F('bench', 3.5, 3.6); F('bench', 8.5, 3.6); F('picks', w - 1.2, 1.4); break;
    case 'weigh':  // open front. work: tally board, bins, sacks behind the weighmaster's counter. customer: the cart scale is outside
      F('tally', 1.2, .5); F('ore_bin', 5.2, 1.0); F('ore_bin', 6.6, 1.0); F('sacks', 3.4, .9); F('counter', 1.0, 2.0, { extra: { len: 3 } }); F('scales', 2.0, 1.4); break;
    case 'stable': for (let k = 1; k < w; k += 3) F('stall', k + .5, 1.6); F('hay', w - 1.0, .7); F('trough', 1.5, 3.2); break;
    case 'tannery': F('vat', 1.6, 1.5); F('vat', 3.4, 1.5); F('hide_frame', 5.0, .9); F('hides', 6.4, 1.0); F('counter', 4.6, 2.8, { extra: { len: 2.6 } }); break;
    case 'architect': // work: drafting table, model truss, plan shelf. customer: a desk with plans laid out, two stools
      F('shelf', 1.2, .55); F('drafting', 2.6, 1.6); F('truss', 6.2, 1.2); F('desk', 3.4, 3.6); F('stool', 2.6, 4.3); F('stool', 4.2, 4.3); rug(4.6); break;
    case 'tinker': // work: bench, gears, a half-mended wheel. customer: counter and stool
      F('workbench', 1.8, .9); F('gears', 4.2, .8); F('cartwheel', 4.8, 1.6); F('counter', 1.0, 2.3, { extra: { len: 3 } }); F('stool', 2.0, 3.2); break;
    case 'armourer': // work: anvil and stands behind the counter. customer: a stand on show by the door, rug
      F('armour_stand', 1.4, .9); F('armour_stand', 4.6, .9); F('anvil', 3.0, 1.2); F('counter', 1.0, 2.2, { extra: { len: 3 } }); F('armour_stand', 4.8, 3.0); rug(3.2); break;
    case 'ward':   // work: beds and the herb table. customer: a bench for the waiting sick
      for (const tx of [1.5, 3.5, 5.5]) F('bed', tx, .9); F('shelf', w - 1.2, .55); F('herbs', 1.6, 2.4); F('bench', 5.4, 3.0); rug(3.0); break;
    case 'butcher': F('hooks', 3.8, .55); F('block', 2.2, 1.4); F('casks', 5.0, .8); F('counter', 1.0, 2.4, { extra: { len: 3 } }); rug(3.2); break;
    case 'supply': F('shelf', 1.2, .55); F('shelf', 3.4, .55); F('rope', 5.6, .9); F('picks', 6.8, .8); F('lamps', 2.5, 1.3); F('counter', 1.0, 2.3, { extra: { len: w - 3 } }); F('crates', w - 1.0, 3.0); rug(3.2); break;
    case 'milepost': F('shelf', 1.2, .55); F('packs', 4.8, .9); F('sacks', 6.6, 1.2); F('counter', 1.0, 2.3, { extra: { len: 4 } }); F('crates', w - 1.0, 3.0); rug(3.2); break;
    case 'oath':   // north door onto its yard. work: weapon racks and the dummy. customer: the veterans' table
      F('rack', 1.4, .9); F('rack', 3.2, .9); F('dummy', 2.4, 2.4); F('table', 7.5, 1.6); F('bench', 7.5, 2.3); F('chest', w - 1.0, 3.0); break;
    case 'home': { const beds = Math.min(b.home || 2, Math.floor(w / 2)); for (let k = 0; k < beds; k++) F('bed', 1.2 + k * 2, .9); F('hearth', w - 1, .45); F('table', w - 1.8, d - 1.4); F('stool', w - 2.6, d - 1.0); F('chest', .9, d - 1.0); break; }
  }
}

/* ---------------- placeholder art for the town's props (procedural, in the kit palette; the art kit replaces them by id) ----------------
   Light from the top left: +x faces (east, lower right) are darkest, +y faces (south, lower left) middle, tops lightest. */
const MYC = { timber: '#4a3424', timberL: '#6a4c32', timberD: '#33241a', stone: '#8c8a84', stoneL: '#a6a39b', stoneD: '#6b6964', slate: '#4b525c', iron: '#55585e', ironL: '#7c8088',
  copper: '#a86a38', lime: '#d9d3c2', cloth: '#b9ab8a', clothD: '#8f8264', hay: '#c9a94e', mud: '#5d4a33', ore: '#6f6658', fire: '#ffb347', leather: '#9a6a40' };
function mynBox(g, x0, y0, sx, sy, h, top, south, east, lift) {
  const L = (lift || 0) * HPX, P = (x, y, z) => [SX(x, y), SY(x, y) - z - L];
  const A = P(x0, y0, h), B = P(x0 + sx, y0, h), C = P(x0 + sx, y0 + sy, h), D = P(x0, y0 + sy, h), Bg = P(x0 + sx, y0, 0), Cg = P(x0 + sx, y0 + sy, 0), Dg = P(x0, y0 + sy, 0);
  if (south) annPoly(g, south, [D, C, Cg, Dg]); if (east) annPoly(g, east, [C, B, Bg, Cg]); if (top) annPoly(g, top, [A, B, C, D]);
}
const mynXY = p => [Math.round(SX(p.x, p.y)), Math.round(SY(p.x, p.y))];
const MYNOC_LMD = {
  monument(g, p) { const [X, Y] = mynXY(p); annShadow(g, X + 8, Y + 2, 30, 11); mynBox(g, p.x - .7, p.y - .7, 1.4, 1.4, 12, MYC.stoneL, MYC.stone, MYC.stoneD); mynBox(g, p.x - .4, p.y - .4, .8, .8, 70, MYC.stoneL, MYC.stone, MYC.stoneD, 12 / HPX);
    // the founders: a miner's pick and hammer crossed in copper on the shaft, a lamp on top
    g.strokeStyle = MYC.copper; g.lineWidth = 3; g.beginPath(); g.moveTo(X - 9, Y - 40); g.lineTo(X + 3, Y - 60); g.moveTo(X + 3, Y - 40); g.lineTo(X - 9, Y - 60); g.stroke();
    g.fillStyle = MYC.iron; g.fillRect(X - 5, Y - 96, 10, 8); g.fillStyle = `rgba(255,200,110,${.75 + .2 * Math.sin(GT * 3)})`; g.fillRect(X - 3, Y - 94, 6, 5); },
  well(g, p) { const [X, Y] = mynXY(p); annShadow(g, X + 4, Y + 2, 22, 9); g.fillStyle = MYC.stoneD; g.beginPath(); g.ellipse(X, Y - 4, 20, 10, 0, 0, 7); g.fill(); g.fillStyle = MYC.stone; g.fillRect(X - 20, Y - 16, 40, 12);
    g.fillStyle = MYC.stoneL; g.beginPath(); g.ellipse(X, Y - 16, 20, 10, 0, 0, 7); g.fill(); g.fillStyle = '#1d2a33'; g.beginPath(); g.ellipse(X, Y - 16, 14, 6.5, 0, 0, 7); g.fill();
    g.fillStyle = MYC.timber; g.fillRect(X - 18, Y - 50, 4, 36); g.fillRect(X + 14, Y - 50, 4, 36); annPoly(g, MYC.slate, [[X - 26, Y - 48], [X, Y - 64], [X + 26, Y - 48], [X, Y - 40]]); g.fillStyle = MYC.timberL; g.fillRect(X - 14, Y - 40, 28, 3); },
  bench(g, p) { mynBox(g, p.x - .55, p.y - .15, 1.1, .3, 9, MYC.timberL, MYC.timber, MYC.timberD); },
  noticeboard(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 14, 5); g.fillStyle = MYC.timber; g.fillRect(X - 14, Y - 44, 3, 44); g.fillRect(X + 11, Y - 44, 3, 44);
    annPoly(g, MYC.timberL, [[X - 16, Y - 48], [X + 16, Y - 48], [X + 16, Y - 24], [X - 16, Y - 24]]); annPoly(g, MYC.slate, [[X - 19, Y - 48], [X, Y - 56], [X + 19, Y - 48]]);
    for (const [ox, oy, c] of [[-12, -45, '#efe7cf'], [-2, -44, '#e2d6b4'], [7, -46, '#f3eddc'], [-9, -36, '#e8dcc0'], [3, -35, '#efe7cf']]) { g.fillStyle = c; g.fillRect(X + ox, Y + oy, 7, 8); } },
  bellows(g, p) { const [X, Y] = mynXY(p), s = Math.sin(GT * 2.2) * 2; annPoly(g, MYC.leather, [[X - 12, Y - 10], [X + 8, Y - 14 + s], [X + 8, Y - 4], [X - 12, Y - 4]]); g.fillStyle = MYC.timberD; g.fillRect(X + 6, Y - 16 + s, 3, 13); },
  slack_tub(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 12, 5); g.fillStyle = MYC.timberD; g.fillRect(X - 11, Y - 14, 22, 12); g.fillStyle = MYC.timber; g.beginPath(); g.ellipse(X, Y - 14, 11, 5, 0, 0, 7); g.fill();
    g.fillStyle = '#26323a'; g.beginPath(); g.ellipse(X, Y - 14, 8.5, 3.5, 0, 0, 7); g.fill(); g.fillStyle = MYC.iron; g.fillRect(X - 11, Y - 10, 22, 2); },
  anvil(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 11, 4); g.fillStyle = MYC.timber; g.fillRect(X - 5, Y - 10, 10, 10); annPoly(g, MYC.iron, [[X - 12, Y - 16], [X + 9, Y - 16], [X + 15, Y - 13], [X + 9, Y - 11], [X - 9, Y - 11]]); g.fillStyle = MYC.ironL; g.fillRect(X - 10, Y - 17, 18, 2); },
  quench(g, p) { MYNOC_LMD.slack_tub(g, p); }, coal(g, p) { const [X, Y] = mynXY(p); annPoly(g, '#1f1d1c', [[X - 12, Y], [X - 4, Y - 9], [X + 6, Y - 7], [X + 12, Y]]); g.fillStyle = '#3a3634'; g.fillRect(X - 4, Y - 6, 3, 2); },
  rack(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timber; g.fillRect(X - 12, Y - 30, 3, 30); g.fillRect(X + 9, Y - 30, 3, 30); g.fillRect(X - 12, Y - 28, 24, 3); g.fillRect(X - 12, Y - 14, 24, 2);
    for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? MYC.ironL : MYC.iron; g.fillRect(X - 9 + k * 4, Y - 26, 2, 22); } },
  ore_cart(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y + 1, 18, 7); mynBox(g, p.x - .45, p.y - .3, .9, .6, 14, '#3d3a36', MYC.timber, MYC.timberD, 4 / HPX);
    g.fillStyle = MYC.ore; for (let k = 0; k < 7; k++) g.fillRect(X - 10 + k * 3, Y - 22 - (k % 3), 4, 4); g.fillStyle = MYC.iron; for (const ox of [-11, 9]) { g.beginPath(); g.arc(X + ox, Y - 3, 4, 0, 7); g.fill(); } },
  cart_scale(g, p) { const [X, Y] = mynXY(p); // a timber deck in the road under a slate canopy, the beam and the weights
    mynBox(g, p.x - 1.1, p.y - .7, 2.2, 1.4, 4, '#7a6a52', MYC.timber, MYC.timberD);
    for (const [ox, oy] of [[-1.1, -.7], [1.1, -.7], [-1.1, .7], [1.1, .7]]) { const q = [SX(p.x + ox, p.y + oy), SY(p.x + ox, p.y + oy)]; g.fillStyle = MYC.timberD; g.fillRect(q[0] - 2, q[1] - 66, 4, 66); }
    const c = (ox, oy) => [SX(p.x + ox, p.y + oy), SY(p.x + ox, p.y + oy) - 66]; annPoly(g, MYC.slate, [c(-1.3, -.9), c(1.3, -.9), c(1.3, .9), c(-1.3, .9)]); annPoly(g, '#3b4149', [c(-1.3, .9), c(1.3, .9), [c(1.3, .9)[0], c(1.3, .9)[1] + 5], [c(-1.3, .9)[0], c(-1.3, .9)[1] + 5]]);
    g.fillStyle = MYC.iron; g.fillRect(X - 26, Y - 46, 52, 3); g.fillRect(X - 1, Y - 60, 3, 16); g.fillStyle = MYC.ironL; g.fillRect(X + 18, Y - 44, 6, 8); },
  ore_bin(g, p) { const [X, Y] = mynXY(p); mynBox(g, p.x - .45, p.y - .45, .9, .9, 18, null, MYC.timberL, MYC.timber); g.fillStyle = MYC.ore; g.beginPath(); g.ellipse(X, Y - 26, 18, 8, 0, Math.PI, 0); g.fill(); g.fillStyle = '#8b7e66'; g.fillRect(X - 6, Y - 30, 4, 3); g.fillRect(X + 4, Y - 28, 3, 3); },
  tally(g, p) { const [X, Y] = mynXY(p); g.fillStyle = '#26282a'; g.fillRect(X - 10, Y - 40, 20, 16); g.fillStyle = '#e8e6de'; for (let k = 0; k < 6; k++) g.fillRect(X - 8 + k * 3, Y - 37, 1, 9); g.fillRect(X - 9, Y - 33, 18, 1); g.fillStyle = MYC.timber; g.fillRect(X - 1, Y - 24, 2, 24); },
  tent(g, p) { const [X, Y] = mynXY(p); annShadow(g, X + 4, Y + 2, 26, 10); annPoly(g, MYC.cloth, [[X - 26, Y], [X - 2, Y - 34], [X + 4, Y + 10]]); annPoly(g, MYC.clothD, [[X - 2, Y - 34], [X + 26, Y - 4], [X + 4, Y + 10]]); annPoly(g, '#3a3226', [[X - 6, Y + 4], [X - 2, Y - 18], [X + 2, Y + 6]]); },
  campfire(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.stoneD; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; g.fillRect(X + Math.cos(a) * 10 - 2, Y + Math.sin(a) * 4 - 2, 4, 3); }
    const f = Math.sin(GT * 11) * 2; annPoly(g, '#e2672a', [[X - 6, Y], [X, Y - 16 - f], [X + 6, Y]]); annPoly(g, MYC.fire, [[X - 3, Y], [X, Y - 10 + f], [X + 3, Y]]);
    for (let k = 0; k < 3; k++) { const t = (GT * .4 + k / 3) % 1; g.fillStyle = `rgba(170,165,160,${.4 * (1 - t)})`; g.beginPath(); g.arc(X + t * 8, Y - 20 - t * 40, 3 + t * 7, 0, 7); g.fill(); } },
  timber(g, p) { const [X, Y] = mynXY(p); for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) { const ox = X - 12 + k * 9 + r * 4.5, oy = Y - 5 - r * 7; g.fillStyle = MYC.timberL; g.beginPath(); g.ellipse(ox, oy, 4.5, 4, 0, 0, 7); g.fill(); g.fillStyle = '#c9a77a'; g.beginPath(); g.ellipse(ox, oy, 2.5, 2.2, 0, 0, 7); g.fill(); } },
  wagon(g, p) { const [X, Y] = mynXY(p); annShadow(g, X + 4, Y + 2, 34, 13); mynBox(g, p.x - 1.1, p.y - .5, 2.2, 1, 12, MYC.timberL, MYC.timber, MYC.timberD, 8 / HPX);
    const c = (ox, oy, z) => [SX(p.x + ox, p.y + oy), SY(p.x + ox, p.y + oy) - z]; annPoly(g, MYC.cloth, [c(-1, -.5, 20), c(1, -.5, 20), c(1, -.5, 44), c(-1, -.5, 44)]);
    annPoly(g, '#d4c8a8', [c(-1, -.5, 44), c(1, -.5, 44), c(1, .5, 44), c(-1, .5, 44)]); annPoly(g, MYC.clothD, [c(-1, .5, 20), c(1, .5, 20), c(1, .5, 44), c(-1, .5, 44)]);
    g.fillStyle = MYC.timberD; for (const [ox, oy] of [[-.8, .5], [.8, .5]]) { const q = c(ox, oy, 6); g.beginPath(); g.arc(q[0], q[1], 7, 0, 7); g.fill(); g.fillStyle = MYC.timberL; g.fillRect(q[0] - 1, q[1] - 1, 2, 2); g.fillStyle = MYC.timberD; } },
  hitch(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timber; g.fillRect(X - 14, Y - 20, 3, 20); g.fillRect(X + 11, Y - 20, 3, 20); g.fillStyle = MYC.timberL; g.fillRect(X - 15, Y - 21, 30, 3); },
  crates(g, p) { mynBox(g, p.x - .4, p.y - .35, .7, .7, 16, '#a3824f', '#87683d', '#6a512e'); mynBox(g, p.x + .1, p.y - .1, .5, .5, 12, '#a3824f', '#87683d', '#6a512e'); },
  sacks(g, p) { const [X, Y] = mynXY(p); for (const [ox, oy] of [[-7, 0], [6, 2], [0, -8]]) { g.fillStyle = MYC.cloth; g.beginPath(); g.ellipse(X + ox, Y + oy - 7, 7, 8, 0, 0, 7); g.fill(); g.fillStyle = MYC.clothD; g.fillRect(X + ox - 2, Y + oy - 15, 4, 3); } },
  trough(g, p) { mynBox(g, p.x - .6, p.y - .25, 1.2, .5, 9, '#3a5664', MYC.timber, MYC.timberD); },
  hay(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 16, 6); mynBox(g, p.x - .4, p.y - .3, .8, .6, 16, '#d9bd66', MYC.hay, '#a88a3a'); },
  hide_frame(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 14, 5); g.fillStyle = MYC.timberD; g.fillRect(X - 16, Y - 46, 3, 46); g.fillRect(X + 13, Y - 46, 3, 46); g.fillRect(X - 16, Y - 46, 32, 3); g.fillRect(X - 16, Y - 10, 32, 3);
    annPoly(g, '#c49a6a', [[X - 11, Y - 40], [X + 2, Y - 43], [X + 11, Y - 38], [X + 9, Y - 16], [X - 2, Y - 13], [X - 10, Y - 17]]); g.strokeStyle = '#3a2a1a'; g.lineWidth = 1;
    for (const [a, b] of [[[-13, -44], [-10, -39]], [[13, -44], [10, -38]], [[-13, -12], [-10, -17]], [[13, -12], [9, -16]]]) { g.beginPath(); g.moveTo(X + a[0], Y + a[1]); g.lineTo(X + b[0], Y + b[1]); g.stroke(); } },
  vat(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 14, 6); g.fillStyle = MYC.timberD; g.fillRect(X - 13, Y - 16, 26, 14); g.fillStyle = MYC.timber; g.beginPath(); g.ellipse(X, Y - 16, 13, 6, 0, 0, 7); g.fill(); g.fillStyle = '#5a3d1e'; g.beginPath(); g.ellipse(X, Y - 16, 10, 4.5, 0, 0, 7); g.fill(); },
  beam(g, p) { const [X, Y] = mynXY(p); annPoly(g, MYC.timberL, [[X - 16, Y - 6], [X + 14, Y - 20], [X + 16, Y - 16], [X - 14, Y - 2]]); g.fillStyle = MYC.timberD; g.fillRect(X - 12, Y - 8, 3, 8); g.fillRect(X + 10, Y - 18, 3, 16); },
  butt(g, p) { LMD.butt(g, p); },
  cartwheel(g, p) { const [X, Y] = mynXY(p); g.strokeStyle = MYC.timberL; g.lineWidth = 3; g.beginPath(); g.ellipse(X, Y - 14, 7, 14, 0, 0, 7); g.stroke(); g.lineWidth = 1.5; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; g.beginPath(); g.moveTo(X, Y - 14); g.lineTo(X + Math.cos(a) * 7, Y - 14 + Math.sin(a) * 14); g.stroke(); } g.fillStyle = MYC.iron; g.fillRect(X - 2, Y - 16, 4, 4); },
  laundry(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timberD; g.fillRect(X - 22, Y - 34, 2, 34); g.fillRect(X + 20, Y - 34, 2, 34); g.strokeStyle = '#3a3026'; g.lineWidth = 1; g.beginPath(); g.moveTo(X - 21, Y - 32); g.quadraticCurveTo(X, Y - 27, X + 21, Y - 32); g.stroke();
    const s = Math.sin(GT * 1.7) * 1.5; for (const [ox, c] of [[-14, '#e9e4d6'], [-5, '#a9b7c2'], [5, '#c9a87e'], [13, '#efe9dc']]) { g.fillStyle = c; g.fillRect(X + ox - 3 + s, Y - 30, 7, 11); } },
  awning(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timber; g.fillRect(X - 24, Y - 40, 2, 40); g.fillRect(X + 22, Y - 40, 2, 40); annPoly(g, '#8a3a2a', [[X - 28, Y - 44], [X + 28, Y - 44], [X + 24, Y - 34], [X - 24, Y - 34]]);
    g.fillStyle = '#d6c8a6'; for (let k = 0; k < 7; k += 2) g.fillRect(X - 26 + k * 7.5, Y - 44, 7, 10); },
  truss(g, p) { const [X, Y] = mynXY(p); g.strokeStyle = MYC.timberL; g.lineWidth = 3; g.beginPath(); g.moveTo(X - 18, Y - 6); g.lineTo(X, Y - 26); g.lineTo(X + 18, Y - 6); g.closePath(); g.moveTo(X, Y - 26); g.lineTo(X, Y - 6); g.stroke(); },
  stonework(g, p) { mynBox(g, p.x - .35, p.y - .35, .7, .7, 12, MYC.stoneL, MYC.stone, MYC.stoneD); mynBox(g, p.x - .2, p.y - .2, .4, .4, 10, '#bfb8a8', '#a39c8c', '#857e70', 12 / HPX); },
  scales(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timberD; g.fillRect(X - 1, Y - 30, 3, 14); g.fillStyle = MYC.copper; g.fillRect(X - 12, Y - 31, 25, 2);
    for (const ox of [-11, 11]) { g.beginPath(); g.ellipse(X + ox, Y - 22, 5, 2, 0, 0, 7); g.fill(); } },
  rug(g, p) { const n = p.len || 1.6, c = (ox, oy) => [SX(p.x + ox, p.y + oy), SY(p.x + ox, p.y + oy)];
    annPoly(g, '#6b3a2e', [c(-n / 2, -.45), c(n / 2, -.45), c(n / 2, .45), c(-n / 2, .45)]); annPoly(g, '#8e5a3a', [c(-n / 2 + .12, -.3), c(n / 2 - .12, -.3), c(n / 2 - .12, .3), c(-n / 2 + .12, .3)]); },
  stool(g, p) { mynBox(g, p.x - .18, p.y - .18, .36, .36, 8, MYC.timberL, MYC.timber, MYC.timberD); },
  chest(g, p) { mynBox(g, p.x - .4, p.y - .25, .8, .5, 13, '#6a4c32', MYC.timber, MYC.timberD); const [X, Y] = mynXY(p); g.fillStyle = MYC.iron; g.fillRect(X - 2, Y - 13, 4, 4); },
  grindstone(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 12, 4); g.fillStyle = MYC.timber; g.fillRect(X - 10, Y - 12, 3, 12); g.fillRect(X + 7, Y - 12, 3, 12);
    g.fillStyle = MYC.stoneL; g.beginPath(); g.ellipse(X, Y - 16, 4, 10, 0, 0, 7); g.fill(); g.fillStyle = MYC.stoneD; g.fillRect(X - 1, Y - 17, 2, 2); },
  dummy(g, p) { const [X, Y] = mynXY(p); annShadow(g, X, Y, 10, 4); g.fillStyle = MYC.timberD; g.fillRect(X - 1, Y - 44, 3, 44); g.fillRect(X - 13, Y - 34, 27, 3);
    g.fillStyle = MYC.hay; g.fillRect(X - 7, Y - 40, 15, 22); g.beginPath(); g.arc(X + .5, Y - 46, 6, 0, 7); g.fill(); },
  herbs(g, p) { mynBox(g, p.x - .6, p.y - .3, 1.2, .6, 13, '#7a5a3a', MYC.timber, MYC.timberD); const [X, Y] = mynXY(p);
    for (let k = 0; k < 5; k++) { g.fillStyle = ['#6f8f4a', '#9aa86a', '#5d7a3c'][k % 3]; g.fillRect(X - 14 + k * 6, Y - 20, 4, 6); } },
  strongbox(g, p) { mynBox(g, p.x - .35, p.y - .25, .7, .5, 16, MYC.ironL, MYC.iron, '#3e4146'); },
  counter(g, p) { const n = p.len || 3; mynBox(g, p.x, p.y - .2, n, .4, 18, '#8a6a46', MYC.timber, MYC.timberD); },
  shelf(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timberD; g.fillRect(X - 14, Y - 50, 28, 46); g.fillStyle = MYC.timberL; for (const oy of [-40, -26, -12]) g.fillRect(X - 14, Y + oy, 28, 2);
    for (let k = 0; k < 6; k++) { g.fillStyle = ['#a07a4a', '#7a8a6a', '#b98a5a', '#6a6a7a'][k % 4]; g.fillRect(X - 12 + (k % 3) * 9, Y - 47 + Math.floor(k / 3) * 14, 6, 6); } },
  table(g, p) { const l = p.long ? 2.4 : 1; mynBox(g, p.x - l / 2, p.y - .35, l, .7, 13, '#7a5a3a', MYC.timber, MYC.timberD); },
  desk(g, p) { mynBox(g, p.x - .6, p.y - .3, 1.2, .6, 13, '#7a5a3a', MYC.timber, MYC.timberD); const [X, Y] = mynXY(p); g.fillStyle = '#efe7cf'; g.fillRect(X - 5, Y - 17, 8, 4); },
  hearth(g, p) { const [X, Y] = mynXY(p), s = p.big ? 1.3 : 1; mynBox(g, p.x - .5 * s, p.y - .3, s, .45, 34 * s, MYC.stoneL, MYC.stone, MYC.stoneD); const f = .7 + .3 * Math.sin(GT * 7); g.fillStyle = `rgba(255,150,60,${f})`; g.fillRect(X - 7 * s, Y - 14 * s, 14 * s, 9 * s); },
  casks(g, p) { const [X, Y] = mynXY(p); for (const ox of [-8, 6]) { g.fillStyle = MYC.timberL; g.beginPath(); g.ellipse(X + ox, Y - 9, 7, 9, 0, 0, 7); g.fill(); g.fillStyle = MYC.iron; g.fillRect(X + ox - 7, Y - 12, 14, 1); g.fillRect(X + ox - 7, Y - 6, 14, 1); } },
  stage(g, p) { mynBox(g, p.x - (p.len || 4) / 2, p.y - .6, p.len || 4, 1.2, 8, '#8a6a46', MYC.timber, MYC.timberD); },
  cases(g, p) { const [X, Y] = mynXY(p); annPoly(g, '#5a2e1e', [[X - 10, Y - 4], [X - 6, Y - 26], [X + 2, Y - 30], [X + 6, Y - 22], [X + 4, Y - 4]]); },
  board(g, p) { MYNOC_LMD.tally(g, p); }, map(g, p) { const [X, Y] = mynXY(p); g.fillStyle = '#d8cba6'; g.fillRect(X - 10, Y - 46, 20, 16); g.strokeStyle = '#7a4a2a'; g.beginPath(); g.moveTo(X - 8, Y - 34); g.lineTo(X - 2, Y - 42); g.lineTo(X + 7, Y - 38); g.stroke(); },
  lamps(g, p) { const [X, Y] = mynXY(p); for (const ox of [-6, 4]) { g.fillStyle = MYC.iron; g.fillRect(X + ox, Y - 22, 5, 7); g.fillStyle = '#ffd27a'; g.fillRect(X + ox + 1, Y - 20, 3, 3); } },
  chair_sw(g, p) { envDraw(g, 'td_chair_sw', p.x, p.y); }, chair_se(g, p) { envDraw(g, 'td_chair_se', p.x, p.y); }, chair_ne(g, p) { envDraw(g, 'td_chair_ne', p.x, p.y); }, chair_nw(g, p) { envDraw(g, 'td_chair_nw', p.x, p.y); },
  inn_table(g, p) { envDraw(g, 'td_inn_table', p.x, p.y); }, inn_table_long(g, p) { envDraw(g, 'td_inn_table_long', p.x, p.y); }, inn_shelf(g, p) { envDraw(g, 'td_inn_shelf_bottles', p.x, p.y); },
  inn_hearth(g, p) { envDraw(g, 'td_inn_fireplace', p.x, p.y); }, inn_keg(g, p) { envDraw(g, 'td_inn_keg', p.x, p.y); }, inn_rug(g, p) { envDraw(g, 'td_inn_rug', p.x, p.y); },
  inn_settle_e(g, p) { envDraw(g, 'td_inn_settle_e', p.x, p.y); }, inn_chandelier(g, p) { envDraw(g, 'td_inn_chandelier', p.x, p.y, 1.75); },
  hanging(g, p) { if (ENV_SPR[p.spr]) envDraw(g, p.spr, p.x, p.y); else envDraw(g, 'td_inn_chandelier', p.x, p.y, 1.75); },   // a light hung from the ceiling (inn-v1 kit; the sprite's anchor is the floor under it). Before the kit: the old painted chandelier
  inn_barrels(g, p) { envDraw(g, 'td_barrels', p.x, p.y); }, candles(g, p) { envDraw(g, 'td_candelabra', p.x, p.y); },
  mugs(g, p) { const [X, Y] = mynXY(p); for (const [ox, oy] of [[-5, 1], [3, -1], [9, 2]]) { g.fillStyle = '#8d9096'; g.fillRect(X + ox - 2, Y - 25 + oy, 5, 6); g.fillStyle = '#d9a441'; g.fillRect(X + ox - 1, Y - 25 + oy, 3, 2); g.fillStyle = '#6b6f75'; g.fillRect(X + ox + 3, Y - 23 + oy, 2, 3); } },
  stall(g, p) { mynBox(g, p.x - .1, p.y - 1.4, .2, 2.4, 22, MYC.timberL, MYC.timber, MYC.timberD); MYNOC_LMD.hay(g, { x: p.x + .9, y: p.y - .9 }); },
  hides(g, p) { const [X, Y] = mynXY(p); for (const [ox, c] of [[-8, '#a8774a'], [0, '#c49a6a'], [8, '#8f6238']]) { g.fillStyle = c; g.fillRect(X + ox - 4, Y - 30, 8, 22); } },
  drafting(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timberD; g.fillRect(X - 10, Y - 14, 2, 14); g.fillRect(X + 8, Y - 14, 2, 14); annPoly(g, '#e8dfc6', [[X - 14, Y - 14], [X + 12, Y - 20], [X + 16, Y - 14], [X - 10, Y - 8]]); },
  workbench(g, p) { mynBox(g, p.x - .7, p.y - .3, 1.4, .6, 14, '#7a5a3a', MYC.timber, MYC.timberD); const [X, Y] = mynXY(p); g.fillStyle = MYC.iron; g.fillRect(X + 4, Y - 22, 6, 6); },
  gears(g, p) { const [X, Y] = mynXY(p); g.strokeStyle = MYC.copper; g.lineWidth = 2; for (const [ox, r] of [[-4, 5], [5, 3.5]]) { g.beginPath(); g.arc(X + ox, Y - 20, r, 0, 7); g.stroke(); } },
  armour_stand(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timberD; g.fillRect(X - 1, Y - 40, 2, 40); g.fillRect(X - 8, Y - 2, 16, 2); annPoly(g, MYC.ironL, [[X - 9, Y - 38], [X + 9, Y - 38], [X + 7, Y - 18], [X - 7, Y - 18]]); g.fillStyle = MYC.iron; g.fillRect(X - 7, Y - 30, 14, 2); g.beginPath(); g.arc(X, Y - 44, 5, 0, 7); g.fill(); },
  bed(g, p) { mynBox(g, p.x - .45, p.y - .35, .9, 1.3, 9, '#d8d0bc', MYC.timber, MYC.timberD); mynBox(g, p.x - .35, p.y - .3, .7, .3, 4, '#efe9dc', null, null, 9 / HPX); },
  block(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.timberL; g.beginPath(); g.ellipse(X, Y - 14, 10, 5, 0, 0, 7); g.fill(); g.fillStyle = MYC.timber; g.fillRect(X - 10, Y - 14, 20, 12); g.fillStyle = '#9a2e22'; g.fillRect(X - 3, Y - 17, 8, 3); },
  hooks(g, p) { const [X, Y] = mynXY(p); g.fillStyle = MYC.iron; g.fillRect(X - 14, Y - 50, 28, 2); for (const ox of [-9, 0, 9]) { g.fillStyle = '#8f3a2c'; g.fillRect(X + ox - 3, Y - 46, 6, 14); } },
  rope(g, p) { const [X, Y] = mynXY(p); g.strokeStyle = '#b39a64'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(X, Y - 6 - k * 4, 9 - k, 4, 0, 0, 7); g.stroke(); } },
  picks(g, p) { const [X, Y] = mynXY(p); g.strokeStyle = MYC.timberL; g.lineWidth = 2; for (const ox of [-6, 0, 6]) { g.beginPath(); g.moveTo(X + ox, Y); g.lineTo(X + ox + 2, Y - 28); g.stroke(); g.fillStyle = MYC.iron; g.fillRect(X + ox - 5, Y - 30, 12, 3); } },
  packs(g, p) { const [X, Y] = mynXY(p); for (const [ox, c] of [[-7, '#6a5038'], [6, '#7a6a48']]) { g.fillStyle = c; g.fillRect(X + ox - 5, Y - 18, 10, 14); g.fillStyle = '#c9b78a'; g.fillRect(X + ox - 6, Y - 22, 12, 4); } },
  /* a pictorial trade sign on a bracket beside the door: the picture tells the trade with labels hidden */
  shopsign(g, p) { const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y)) - 70; g.fillStyle = MYC.iron; g.fillRect(X - 2, Y - 3, 20, 2); g.fillRect(X + 15, Y - 1, 1, 5);
    const bx = X + 4, by = Y + 4; annPoly(g, '#3d2c1e', [[bx, by], [bx + 22, by], [bx + 22, by + 18], [bx, by + 18]]); annPoly(g, '#c9b48a', [[bx + 2, by + 2], [bx + 20, by + 2], [bx + 20, by + 16], [bx + 2, by + 16]]);
    const cx = bx + 11, cy = by + 9; g.fillStyle = '#2b2622'; g.strokeStyle = '#2b2622'; g.lineWidth = 2; const I = MYNOC_ICON[p.icon]; if (I) I(g, cx, cy); }
};
/* sign pictures (14×12 px inside the board) */
const MYNOC_ICON = {
  forge(g, x, y) { annPoly(g, '#2b2622', [[x - 6, y - 2], [x + 5, y - 2], [x + 7, y], [x + 3, y + 1], [x + 2, y + 5], [x - 3, y + 5], [x - 3, y + 1], [x - 6, y]]); },
  armourer(g, x, y) { annPoly(g, '#55585e', [[x - 5, y - 5], [x + 5, y - 5], [x + 4, y + 5], [x - 4, y + 5]]); g.fillRect(x - 1, y - 5, 2, 10); },
  charter(g, x, y) { g.fillStyle = '#efe7cf'; g.fillRect(x - 5, y - 5, 10, 10); g.fillStyle = '#9a2e22'; g.beginPath(); g.arc(x + 3, y + 3, 2.5, 0, 7); g.fill(); },
  bank(g, x, y) { g.fillStyle = '#b8902f'; for (const [ox, oy] of [[-4, 2], [0, 2], [4, 2], [-2, -1], [2, -1], [0, -4]]) { g.beginPath(); g.ellipse(x + ox, y + oy, 2.5, 1.5, 0, 0, 7); g.fill(); } },
  stable(g, x, y) { g.lineWidth = 2.5; g.strokeStyle = '#55585e'; g.beginPath(); g.arc(x, y, 5, Math.PI * .15, Math.PI * .85, true); g.stroke(); },
  music(g, x, y) { g.fillStyle = '#5a2e1e'; g.beginPath(); g.ellipse(x - 1, y + 2, 4, 3.5, 0, 0, 7); g.fill(); g.fillRect(x + 1, y - 6, 2, 8); },
  butcher(g, x, y) { g.fillStyle = '#7c8088'; g.fillRect(x - 6, y - 4, 9, 6); g.fillStyle = '#4a3424'; g.fillRect(x + 3, y - 2, 4, 2); },
  supply(g, x, y) { g.fillStyle = '#55585e'; g.fillRect(x - 3, y - 6, 6, 7); g.fillStyle = '#ffd27a'; g.fillRect(x - 1, y - 4, 2, 3); g.fillStyle = '#4a3424'; g.fillRect(x - 6, y + 3, 12, 2); },
  milepost(g, x, y) { g.fillStyle = '#6a5038'; g.fillRect(x - 4, y - 3, 8, 8); g.fillStyle = '#c9b78a'; g.fillRect(x - 5, y - 5, 10, 2); },
  ward(g, x, y) { g.fillStyle = '#9a2e22'; g.fillRect(x - 1.5, y - 5, 3, 10); g.fillRect(x - 5, y - 1.5, 10, 3); },
  petition(g, x, y) { g.fillStyle = '#2b2622'; g.font = 'bold 11px serif'; g.fillText('?', x - 3, y + 4); },
  oath(g, x, y) { g.strokeStyle = '#55585e'; g.beginPath(); g.moveTo(x - 5, y + 5); g.lineTo(x + 5, y - 5); g.moveTo(x + 5, y + 5); g.lineTo(x - 5, y - 5); g.stroke(); },
  weigh(g, x, y) { g.fillRect(x - 6, y - 4, 12, 1.5); g.fillRect(x - .7, y - 5, 1.5, 10); g.beginPath(); g.arc(x - 5, y, 2.5, 0, Math.PI); g.arc(x + 5, y, 2.5, 0, Math.PI); g.fill(); },
  guild(g, x, y) { g.strokeStyle = '#4a3424'; g.beginPath(); g.moveTo(x - 4, y + 5); g.lineTo(x + 3, y - 4); g.stroke(); g.fillStyle = '#55585e'; annPoly(g, '#55585e', [[x - 2, y - 6], [x + 7, y - 2], [x + 3, y - 3]]); },
  tinker(g, x, y) { g.strokeStyle = '#a86a38'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke(); g.fillStyle = '#a86a38'; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; g.fillRect(x + Math.cos(a) * 5.5 - 1, y + Math.sin(a) * 5.5 - 1, 2, 2); } },
  architect(g, x, y) { g.strokeStyle = '#2b2622'; g.beginPath(); g.moveTo(x - 5, y + 5); g.lineTo(x, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x - 3, y + 1); g.lineTo(x + 3, y + 1); g.stroke(); },
  tannery(g, x, y) { annPoly(g, '#9a6a40', [[x - 5, y - 5], [x + 5, y - 5], [x + 3, y], [x + 5, y + 5], [x - 5, y + 5], [x - 3, y]]); },
  inn(g, x, y) { g.fillStyle = '#a86a38'; g.fillRect(x - 5, y - 2, 9, 7); g.fillRect(x - 6, y - 4, 11, 2); g.fillRect(x + 4, y - 1, 3, 4); g.fillStyle = '#c98a4a'; g.fillRect(x - 4, y - 1, 2, 5); } };

if (typeof kitSwapProps === 'function') kitSwapProps(MYNOC_LMD);

/* ---------------- towed carts (the ore carter, src/mynoc-people.js: e.towing === 'orecart', e.life.cart = ore aboard) ----------------
   The cart trails 1.15 tiles behind on a rope: it keeps its distance and turns to follow. Drawn behind or in front of the
   puller by depth. Cosmetic only: it has no collider and never blocks a path. */
function mynocTow(e, front) {
  let c = e.tow; if (!c || Math.hypot(c.x - e.x, c.y - e.y) > 4) c = e.tow = { x: e.x - .8, y: e.y - .8 };
  if (!front) { const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy) || 1; if (d > 1.15) { c.x = e.x + dx / d * 1.15; c.y = e.y + dy / d * 1.15; } }
  if ((c.x + c.y > e.x + e.y) !== front) return;
  const load = e.life && e.life.cart > 0 ? e.life.cart : 0, dx = e.x - c.x, dy = e.y - c.y, along = Math.abs(dx) > Math.abs(dy);
  const g = ctx, X = Math.round(SX(c.x, c.y)), Y = Math.round(SY(c.x, c.y));
  annShadow(g, X, Y + 1, 18, 7); const sx = along ? .9 : .6, sy = along ? .6 : .9; mynBox(g, c.x - sx / 2, c.y - sy / 2, sx, sy, 14, '#3d3a36', MYC.timber, MYC.timberD, 4 / HPX);
  g.strokeStyle = MYC.timberL; g.lineWidth = 2; g.beginPath(); g.moveTo(X, Y - 12); g.lineTo(Math.round(SX(e.x, e.y)), Math.round(SY(e.x, e.y)) - 14); g.stroke();
  if (load) { g.fillStyle = MYC.ore; const n = Math.min(9, 3 + load); for (let k = 0; k < n; k++) g.fillRect(X - 10 + (k % 5) * 4, Y - 22 - Math.floor(k / 5) * 3 - (k % 2), 4, 4); g.fillStyle = '#8b7e66'; g.fillRect(X - 3, Y - 26, 3, 2); }
  g.fillStyle = MYC.iron; for (const [ox, oy] of along ? [[-.3, .3], [.3, .3]] : [[.3, -.3], [.3, .3]]) { const q = [SX(c.x + ox, c.y + oy), SY(c.x + ox, c.y + oy)]; g.beginPath(); g.arc(q[0], q[1] - 3, 4, 0, 7); g.fill(); }
}
