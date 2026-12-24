/* ================= ENVIRONMENT KITS: material sets, kit ground regions, road verges (art: src/envkit-art.js) =================
   Kits are made by tools/envkit (Blender pieces + generated ground) and packed into src/envkit-art.js, which merges their
   sprites into ENV_SPR / ENV_COL. This file only says which sprites a building material or a ground region uses.
   Building materials (kitBuilding mat): stone / timber = the Saltmarsh kit; granite / whitewash = the Mynoc mining kit (v1). */
const KIT_MAT = {
  stone:     { wall: 'saltstone', corner: 'corner_saltstone', roofFar: 'roof_far_x', roofNear: 'roof_near_x', gableFar: 'gable_far_x', gableNear: 'gable_near_x', chimney: 'chimney_saltstone', floor: 'floor_flagstone', door: 'wood' },
  timber:    { wall: 'timber', corner: 'corner_timber', roofFar: 'roof_far_x', roofNear: 'roof_near_x', gableFar: 'gable_far_x', gableNear: 'gable_near_x', chimney: null, floor: 'floor_timber', door: 'wood' },
  granite:   { wall: 'granite', corner: 'corner_granite', roofFar: 'roof_slate_far_x', roofNear: 'roof_slate_near_x', gableFar: 'gable_granite_far_x', gableNear: 'gable_granite_near_x', chimney: 'chimney_cottage', floor: 'floor_flagstone', door: 'wood' },
  darktimber: { wall: 'darktimber', corner: 'corner_darktimber', roofFar: 'roof_slate_far_x', roofNear: 'roof_slate_near_x', gableFar: 'gable_darktimber_far_x', gableNear: 'gable_darktimber_near_x', chimney: null, floor: 'floor_timber', door: 'wood' },
  whitewash: { wall: 'whitewash', corner: 'corner_whitewash', roofFar: 'roof_slate_far_x', roofNear: 'roof_slate_near_x', gableFar: 'gable_whitewash_far_x', gableNear: 'gable_whitewash_near_x', chimney: 'chimney_cottage', floor: 'floor_timber', door: 'wood' },
  abgrey:    { wall: 'abgrey', corner: 'corner_abgrey', roofFar: 'roof_slate_far_x', roofNear: 'roof_slate_near_x', gableFar: 'gable_abgrey_far_x', gableNear: 'gable_abgrey_near_x', chimney: 'chimney_cottage', floor: 'floor_flagstone', door: 'wood' },
  abtomb:    { wall: 'abtomb', corner: 'corner_abtomb', roofFar: 'roof_slate_far_x', roofNear: 'roof_slate_near_x', gableFar: 'gable_abtomb_far_x', gableNear: 'gable_abtomb_near_x', chimney: null, floor: 'floor_flagstone', door: 'wood' } };
const kitMat = mat => KIT_MAT[mat] && (KIT_MAT[mat].wall === 'saltstone' || KIT_MAT[mat].wall === 'timber' || ENV_SPR['wall_' + KIT_MAT[mat].wall + '_x']) ? KIT_MAT[mat] : KIT_MAT[mat === 'granite' ? 'stone' : 'timber'];

/* Ground regions: inside a rectangle (global tiles) tile types draw with kit materials instead of the Saltmarsh ground.
   map: { tileType: material } with material one of the kit's ground_<m>_1..3 sets; roads lists the road materials that get verges. */
const KIT_REGIONS = [];
/* towns dressed in the mining kit: their plan's stone/timber become granite/whitewash once the kit art is loaded */
/* a town's buildings choose a skin by role: granite for halls and the bank, limewash for the Ward, Petition House and cottages, dark timber for
   the workshops, the inn, stable and tannery */
/* Abeerdoom: its stone buildings use the castle's weathered grey ashlar (abgrey, src/envkit-art-abeerdoom.js); the Royal Mausoleum a darker, mossier cut (abtomb); timber homes stay as they are */
const KIT_TOWN_SKIN = { mynoc: { wash: ['mynoc_ward', 'mynoc_petition', 'cottage'], dark: 'timber' }, abeerdoom: { stone: 'abgrey', roles: { ab_mausoleum: 'abtomb' } } };
function kitTownMat(town, mat, role) {
  const t = KIT_TOWN_SKIN[town]; if (!t) return mat;
  if (t.stone) { if (mat !== 'stone') return mat; const m = t.roles[role] || t.stone; return ENV_SPR['wall_' + m + '_x'] && ENV_SPR['corner_' + m] && ENV_SPR['gable_' + m + '_far_x'] ? m : mat; } let m = mat === 'stone' ? 'granite' : 'darktimber';
  if (t.wash.includes(role)) m = 'whitewash'; else if (mat === 'timber' && ['mynoc_bunkhouse', 'mynoc_music'].includes(role)) m = 'whitewash';
  if (!ENV_SPR['wall_' + m + '_x']) m = ENV_SPR.wall_granite_x && mat === 'stone' ? 'granite' : (ENV_SPR.wall_whitewash_x && mat === 'timber' ? 'whitewash' : mat);
  return m;
}
function kitRegion(x0, y0, x1, y1, map, roads) { const r = { x0, y0, x1, y1, map, roads: roads || {} }; KIT_REGIONS.push(r); return r; }
function kitRegionAt(x, y) { for (let i = KIT_REGIONS.length - 1; i >= 0; i--) { const r = KIT_REGIONS[i]; if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return r; } return null; }
const kitMatAt = (r, x, y) => r.map[tAt(x, y)] || null;
function kitGroundId(t, x, y) { if (!KIT_REGIONS.length) return null; const r = kitRegionAt(x, y); if (!r) return null; const m = r.map[t]; if (!m) return null; if (ENV_SPR['ground_' + m + '_q00']) return 'ground_' + m + '_q' + (x & 3) + (y & 3); return 'ground_' + m + '_' + VAR(hash(x, y)); }
/* a stone floor is one 4x4-tile pattern (ground_wflag_q<i><j>, textures v2), so the slabs run on from tile to tile */
const kitFloorId = (id, x, y) => id === 'floor_flagstone' && ENV_SPR.ground_wflag_q00 ? 'ground_wflag_q' + (x & 3) + (y & 3) : id;
/* verges: a road tile draws a grass fringe on each side whose neighbour is not road and a rounding at convex corners;
   a grass tile draws the road into a corner where both sides around it are road (stair-step roads read as curves) */
const KIT_SIDES = [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]], KIT_CORNERS = [['NE', 0, 1], ['SE', 2, 1], ['SW', 2, 3], ['NW', 0, 3]];
function kitOverlay(g, t, x, y) {
  if (!KIT_REGIONS.length) return false; const r = kitRegionAt(x, y); if (!r) return false; const m = r.map[t]; if (!m) return false;
  const nb = KIT_SIDES.map(([, dx, dy]) => kitMatAt(r, x + dx, y + dy));
  if (r.roads[m]) {
    const other = nb.map(n => n !== m);
    for (let i = 0; i < 4; i++) if (other[i]) envDraw(g, 'edge_' + m + '_' + KIT_SIDES[i][0], x, y);
    for (const [c, a, b] of KIT_CORNERS) if (other[a] && other[b]) envDraw(g, 'round_' + m + '_' + c, x, y);
    return true;
  }
  for (const [c, a, b] of KIT_CORNERS) { const ra = nb[a], rb = nb[b]; if (ra && ra === rb && r.roads[ra]) envDraw(g, 'fill_' + ra + '_' + c, x, y); }
  return true;
}
/* a kit prop with its collider; returns the placed piece (null when the sprite is missing) */
function kitProp(id, x, y, o) { if (!ENV_SPR[id]) return null; return place(id, x, y, Object.assign({ col: !!ENV_COL[id] }, o || {})); }

/* forge effects drawn over the kit sprites: the hearth's coals breathe with the bellows; the stack smokes */
function kitForgeFx(hearth, stack) {
  if (hearth) hearth.draw = (g, p) => { envDraw(g, p.id, p.x, p.y); const X = Math.round(SX(p.x, p.y)), Y = Math.round(SY(p.x, p.y) - .86 * HPX), f = .55 + .45 * Math.sin(GT * 2.6) * Math.sin(GT * 7.1 + 1);
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,${90 + f * 60 | 0},20,${.35 + f * .35})`; g.beginPath(); g.ellipse(X, Y, 13, 5, 0, 0, 7); g.fill();
    g.fillStyle = `rgba(255,200,90,${.25 + f * .4})`; g.beginPath(); g.ellipse(X - 1, Y, 6, 2.5, 0, 0, 7); g.fill(); g.fillStyle = `rgba(255,120,40,${.06 + f * .06})`; g.beginPath(); g.ellipse(X, Y + 4, 34, 15, 0, 0, 7); g.fill(); g.restore(); };
  if (stack) { const p = place('__fx', stack[0], stack[1], { d: stack[0] + stack[1] + 50 }); p.draw = (g) => { const X = SX(stack[0], stack[1]), Y = SY(stack[0], stack[1]) - stack[2] * HPX;
    for (let i = 0; i < 6; i++) { const t = (GT * .35 + i / 6) % 1, r = 4 + t * 12; g.fillStyle = `rgba(200,198,194,${.42 * (1 - t)})`; g.beginPath(); g.arc(X + Math.sin(GT * .8 + i) * 3 + t * 16, Y - t * 58, r, 0, 7); g.fill(); } }; }
}

/* ---- the street-corner style proof (developer flag ?kit=proof): the mining kit staged on open grass south-east of Mynoc,
   between the South Road and the Vespar cart road. It changes nothing without the flag and is never saved. ---- */
const KIT_PROOF = /[?&#]kit=proof\b/.test(typeof location !== 'undefined' ? location.search + location.hash : '');
function kitProof() {
  const [bx, by] = annWarp(562, 380); const X = Math.round(bx), Y = Math.round(by);   // whole tiles: floors and footprints line up
  for (let y = Y - 14; y <= Y + 14; y++) for (let x = X - 14; x <= X + 16; x++) { const t = tAt(x, y); if (t !== T.RD) tSet(x, y, T.G); }
  // the road bend: from the South Road east past the forge, then turning north-east towards the cottage
  const pts = [[X - 13, Y + 7], [X - 2, Y + 7], [X + 4, Y + 5], [X + 8, Y], [X + 9, Y - 6]];
  for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [cx, cy] = pts[i + 1], n = Math.ceil(Math.hypot(cx - ax, cy - ay) * 3);
    for (let k = 0; k <= n; k++) { const px = ax + (cx - ax) * k / n, py = ay + (cy - ay) * k / n; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dy) <= 1.6) tSet(Math.round(px + dx), Math.round(py + dy), T.DI); } }
  kitRegion(X - 34, Y - 22, X + 34, Y + 22, { [T.G]: 'hill', [T.TR]: 'hill', [T.DI]: 'packed', [T.FG]: 'packed', [T.AN]: 'packed' }, { packed: 1 });
  // Redbell Forge corner: an open-fronted granite forge facing the road, its hearth on the back wall under a broad stack
  const f = kitBuilding(X - 6, Y, 7, 4, 'S', 'granite', 'kit_forge', { open: true, chimney: [X - 3.5, Y + 3.2, 'chimney_forge'] });
  if (ENV_SPR.floor_earth) f.floor = 'floor_earth';
  kitForgeFx(kitProp('forge_hearth', X - 3.5, Y + 3.35), [X - 3.5, Y + 3.2, 4.65]); LIGHTS.push({ x: X - 3.5, y: Y + 3.8, r: 5 });
  kitProp('stock_rack', X - 0.2, Y + 3.3); kitProp('coal_heap', X - 5.6, Y + 5.6);
  kitProp('anvil_stump', X - 2.6, Y + 5.2); kitProp('slack_tub', X - 1.3, Y + 5.6); kitProp('bench_oak', X - 7.6, Y + 5.2);
  STATIONS.push({ k: 'anvil', x: Math.floor(X - 2.6), y: Math.floor(Y + 5.2), town: 'mynoc' });
  // a whitewashed cottage up the lane, a ridge larch, a rowan and the verge dressing
  kitBuilding(X + 3, Y - 10, 6, 4, 'S', 'whitewash', 'kit_cottage', { chimney: [X + 4.4, Y - 9.2, 'chimney_cottage'] });
  kitProp('tree_ridge_larch', X + 12.5, Y + 2.5); kitProp('tree_rowan', X - 9.5, Y - 2.5); kitProp('tree_ridge_larch', X - 11.5, Y + 1.5);
  kitProp('shrub_heather', X + 11.4, Y + 6.2); kitProp('shrub_heather', X - 4.5, Y + 9.7); kitProp('boulder_granite', X + 10.5, Y - 3.2); kitProp('shrub_heather', X + 1.5, Y - 4.5);
  return { x: X, y: Y, forge: f };
}

/* Mynoc interiors: kit sprites (tools/envkit, int_* ids) replace the canvas stand-ins; anything without a sprite keeps its canvas art.
   Each sprite is anchored on the prop's own footprint centre. A counter is a run of one-tile pieces from its left end. */
function kitSwapProps(LMD) {
  const one = { stool: 'stool', chest: 'chest', strongbox: 'strongbox', grindstone: 'grindstone', dummy: 'dummy', herbs: 'herbs', desk: 'desk', bed: 'bed', workbench: 'workbench', shelf: 'shelf' };
  for (const k in one) if (ENV_SPR['int_' + one[k]]) LMD[k] = (g, p) => envDraw(g, 'int_' + one[k], p.x, p.y);
  if (ENV_SPR.int_signpost) LMD.sign = (g, p) => envDraw(g, 'int_signpost', p.x, p.y);
  if (ENV_SPR.int_table) LMD.table = (g, p) => envDraw(g, p.long ? 'int_table_long' : 'int_table', p.x, p.y);
  if (ENV_SPR.int_counter) LMD.counter = (g, p) => { const n = p.len || 3; for (let i = 0; i < n; i++) envDraw(g, 'int_counter', p.x + i, p.y); };
}
