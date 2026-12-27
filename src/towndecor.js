/* ---------------- Town decoration (town-v1 kit, owner request 2026-11-29: "it can't be so empty") ----------------
   The props are Ludo paintings packed by tools/envkit/town_pack.py into src/envkit-art-town.js (ENV_SPR ids td_*).
   townDecor() runs once after the whole world is generated. It dresses every town in three passes, all deterministic
   (hash of the tile, never Math.random), so the server's exported colliders and every client agree:
     1. streets: lanterns, benches, flower beds, planters, shrubs and small trees on the grass and earth beside the roads
     2. walls:   barrels, crates, sacks, firewood, pots and rubbish against the outside walls (never on a door side)
                 and back yards behind homes: vegetable plots, chicken coops, washing lines, beehives
     3. inside:  what each shop sells, on display along its back and side walls (armour stands and weapon racks at the
                 smith and armourer, potions at the alchemist, bolts of cloth at the tailor, casks at the inn ...)
   Hand-placed set pieces per town (fountains, statues, market stalls, banners) come from TD_SETS; a district that is designed
   prop by prop (Exchange Square, the castle courtyard, Crown Green, the Greymantle yard, the East market, the Royal Docks quays) is an authored zone (TD_AUTHORED) that
   the automatic passes leave alone.
   Nothing is placed on a road, a door approach, a building, water, a blocking tile or another collider, and every
   collidable prop keeps a free ring around it, so no street, door or alley closes. ?decor=off leaves it all out. */
const TD_OFF = typeof location !== 'undefined' && /[?&]decor=off\b/.test(location.search || '');
const TD_DEBUG = typeof location !== 'undefined' && /[?&]decor=debug\b/.test(location.search || '');
const TD = { n: 0, towns: {}, pts: [], keep: [], why: {}, zones: [], authored: [] };
const tdNo = w => { TD.why[w] = (TD.why[w] || 0) + 1; return false; };
const TD_DENSITY = { abeerdoom: 1, vespar: .7, mynoc: .45, quay: .6 };   // the capital is packed; the mining town stays a working town

/* interiors: building role / kind / id → display props (first match wins) */
const TD_SHOP = [
  [/hall|throne|council|hold/, ['td_armor_royal', 'td_candelabra', 'td_armor_plate', 'td_candelabra', 'td_shield_display']],
  [/barracks|guard|watch/, ['td_armor_chain', 'td_weapon_rack', 'td_armor_plate', 'td_polearm_rack', 'td_shield_display']],
  [/armour|armor|arms|armoury/, ['td_armor_plate', 'td_armor_chain', 'td_shield_display', 'td_armor_leather', 'td_weapon_rack']],
  [/smith|forge|weapon/, ['td_weapon_rack', 'td_polearm_rack', 'td_shield_display', 'td_armor_chain']],
  [/bow|fletch/, ['td_bow_rack', 'td_bow_rack', 'td_barrels']],
  [/tailor|needle|cloth|outfit|weav/, ['td_shelf_cloth', 'td_dress_form', 'td_shelf_cloth', 'td_dress_form']],
  [/mortar|reagent|alchem|mage|spire|herb/, ['td_shelf_potions', 'td_alchemy_table', 'td_herb_rack', 'td_shelf_potions']],
  [/heal|mercy|ward|temple|chapel/, ['td_shelf_potions', 'td_herb_rack', 'td_candelabra', 'td_candelabra']],
  [/jewel|mint/, ['td_jewel_table', 'td_jewel_table', 'td_candelabra']],
  [/inn|tavern|kettle/, ['td_cask_rack', 'td_barrels', 'td_cask_rack']],
  [/butcher|kitchen/, ['td_butcher_block', 'td_barrels', 'td_sacks']],
  [/fish/, ['td_fish_crates', 'td_fish_crates', 'td_barrels']],
  [/tann/, ['td_hide_rack', 'td_hide_rack', 'td_barrels']],
  [/music|lute|bard|conserv/, ['td_instruments', 'td_instruments', 'td_candelabra']],
  [/scribe|library|charter|office|architect/, ['td_scroll_shelf', 'td_scroll_shelf', 'td_candelabra']],
  [/provision|chandl|supply|trade|store|exchange|general|weigh|ware|custom/, ['td_shelf_provisions', 'td_sacks', 'td_barrels', 'td_crates', 'td_shelf_provisions']],
  [/stable|mews/, ['td_hay_bales', 'td_sacks', 'td_barrels']],
  [/joinery|carpent|tinker|shipwright/, ['td_firewood', 'td_crates', 'td_cart_wheel']] ];
/* outside walls by building type, and the back yards of homes */
const TD_WALL = { home: ['td_barrels', 'td_flowerpots', 'td_firewood', 'td_flowerpots', 'td_planter_box', 'td_sacks', 'td_rubbish'],
  shop: ['td_crates', 'td_barrels', 'td_sacks', 'td_flowerpots', 'td_barrels', 'td_rubbish'], work: ['td_firewood', 'td_crates', 'td_cart_wheel', 'td_barrels', 'td_rubbish'] };
const TD_YARD = ['td_veg_plot', 'td_washing_line', 'td_chicken_coop', 'td_veg_plot', 'td_beehives', 'td_washing_line', 'td_pig_pen'];
const TD_STREET = ['td_bench_wood', 'td_flowerbed', 'td_tree_small', 'td_shrub_round', 'td_planter_box', 'td_tree_small_b', 'td_shrub_flowering', 'td_bench_stone', 'td_tree_blossom', 'td_flowerbed', 'td_tree_planter', 'td_shrub_round'];

function tdHas(id) { return typeof ENV_SPR !== 'undefined' && !!ENV_SPR[id]; }
function tdRad(id) { const c = ENV_COL[id]; return c ? Math.max(c[0][2], c[0][3]) : 0; }
function tdInB(x, y, m) { for (const B of KBUILD) if (x >= B.x - m && x < B.x + B.w + m && y >= B.y - m && y < B.y + B.h + m) return B; return null; }
function tdDoorNear(x, y, r) { for (const B of KBUILD) { const d = B.door; if (!d) continue; if (d.axis === 'z') { const fx = d.side === 'E' ? d.x + 1.5 : d.x - 1.5; if (Math.abs(y - (d.y + .5)) < 1.6 + r && Math.abs(x - fx) < 2.6 + r) return true; continue; } const fy = d.side === 'S' ? d.y + 1.5 : d.y - 1.5; if (Math.abs(x - (d.x + .5)) < 1.6 + r && Math.abs(y - fy) < 2.6 + r) return true; } return false; }
let TD_GROUND = null;   // made on first use (T is defined later in the build)
/* a spot is free when the ground is open, nothing blocks within the prop's radius plus a walking ring, it is outside every
   building (or inside the given one) and clear of door approaches and other decoration */
function tdFree(x, y, id, o) {
  o = o || {}; if (!TD_GROUND) TD_GROUND = new Set([T.G, T.DI, T.HB]); const r = tdRad(id), ring = o.tight ? .05 : .45, R = r + ring;
  for (let yy = Math.floor(y - R); yy <= Math.floor(y + R); yy++) for (let xx = Math.floor(x - R); xx <= Math.floor(x + R); xx++) {
    const t = tAt(xx, yy); if (BLK[t] || t === T.WA || t === T.SH || t === T.BR || t === T.SD || t === T.SU || t === T.CH) return tdNo('tile');
    if (!o.inside && !o.road && (t === T.RD || t === T.FL) && r > 0 && Math.abs(xx + .5 - x) < r + .5 && Math.abs(yy + .5 - y) < r + .5 && (xx !== Math.floor(x) || yy !== Math.floor(y) ? r > .5 : true)) return tdNo('road'); }
  if (!o.inside && !(o.ground || TD_GROUND).has(tAt(Math.floor(x), Math.floor(y))) && !o.road) return tdNo('ground');
  if (colBlocked(x, y, Math.max(R, .3))) return tdNo('col');
  if (o.inside) { const B = o.inside; if (x - r < B.x + .2 || x + r > B.x + B.w - .2 || y - r < B.y + .2 || y + r > B.y + B.h - .2) return tdNo('inside'); }
  else if (tdInB(x, y, o.wall ? 0 : .6)) return tdNo('bld');
  if (tdDoorNear(x, y, r)) return tdNo('door');
  const k = Math.floor(y) * W + Math.floor(x), a = o.wall ? null : PIECES.get(k); if (a && a.some(p => !/^(floor_|ground_|road_|verge_)/.test(p.id))) return tdNo('piece');
  for (const k of TD.keep) if (Math.abs(k[0] - x) < k[2] + r && Math.abs(k[1] - y) < k[2] + r) return tdNo('keep');
  for (const p of TD.pts) if (Math.abs(p[0] - x) < p[2] + r + .35 && Math.abs(p[1] - y) < p[2] + r + .35) return tdNo('near');
  return true;
}
/* outdoors only the big pieces block (fountains, wells, statues, stalls, wagons, pens, trees, gallows ...); the small clutter
   (barrels, crates, benches, lanterns, shrubs, pots) is walk-through, so townsfolk, travellers, raiders and ghosts keep the
   same routes the living world was tuned on. Shop interiors and hand-placed set pieces keep their colliders. */
const TD_SOLID = /fountain|well|statue|obelisk|gallows|stocks|scaffold|stall_|flower_cart|hay_wagon|pig_pen|chicken_coop|tree_|hedge|beehives/;
function tdPut(id, x, y, o) {
  if (!tdHas(id)) return null; o = o || {};
  if (!o.authored && !o.inside && tdZoneAt(x, y)) return tdNo('authored') || null;   // an authored zone takes only its own slots (shop interiors still dress)
  if (!o.force && !tdFree(x, y, id, o)) return null;
  const po = { col: !o.nocol && !!ENV_COL[id] && (!!o.inside || o.force || TD_SOLID.test(id)) }; if (o.d !== undefined) po.d = o.d; const p = kitProp(id, x, y, po); if (!p) return null;
  TD.pts.push([x, y, /statue|stall|well|fountain|obelisk|wagon|gallows|banner/.test(id) ? Math.max(tdRad(id), 1.7) : (tdRad(id) || .2)]); TD.n++; if (o.town) TD.towns[o.town] = (TD.towns[o.town] || 0) + 1;
  if (/lantern|brazier|torch/.test(id)) LIGHTS.push({ x, y, r: id === 'td_brazier' ? 5 : 4.5 });
  return p;
}
const tdPick = (list, h) => list[h % list.length];

function* tdStreets(z, dens) {
  const near = (x, y, t) => tAt(x + 1, y) === t || tAt(x - 1, y) === t || tAt(x, y + 1) === t || tAt(x, y - 1) === t;
  let lastLamp = [], lastSet = [];
  const far = (list, x, y, d) => list.every(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) >= d);
  if (!TD_GROUND) TD_GROUND = new Set([T.G, T.DI, T.HB]);
  for (let y = z.y0; y <= z.y1; y++) { if (y % 12 === 11) yield; for (let x = z.x0; x <= z.x1; x++) {
    const t = tAt(x, y); if (!TD_GROUND.has(t) || !near(x, y, T.RD)) continue;
    const h = hash(x * 7 + 3, y * 13 + 5);
    if (far(lastLamp, x, y, 11) && (h & 7) < 3 && ![1, 2, 3, 4, 5, 6].some(d => [[d, 0], [-d, 0], [0, d], [0, -d]].some(([dx, dy]) => tAt(x + dx, y + dy) === T.LP))) {
      if (tdPut((h >>> 4) % 5 ? 'td_lantern' : 'td_lantern_double', x + .5, y + .5, { town: z.id, nocol: 1 })) { lastLamp.push([x, y]); continue; } }
    if ((h % 1000) / 1000 < .3 * dens && far(lastSet, x, y, 3)) {
      const id = tdPick(TD_STREET, h >>> 8);
      if (tdPut(id, x + .5, y + .5, { town: z.id, nocol: 1 })) lastSet.push([x, y]); } } }
  yield;
  // greenery in open grass inside the town (not beside a road): small trees, shrubs, flowers, grass tufts
  for (let y = z.y0; y <= z.y1; y += 2) for (let x = z.x0; x <= z.x1; x += 2) {
    if (tAt(x, y) !== T.G || near(x, y, T.RD)) continue; const h = hash(x * 31 + 7, y * 17 + 11);
    if ((h % 1000) / 1000 > .09 * dens) continue;
    tdPut(tdPick(['td_tree_small', 'td_shrub_round', 'td_grass_tuft', 'td_shrub_flowering', 'td_tree_cypress', 'td_grass_tuft', 'td_tree_small_b', 'td_flowerbed'], h >>> 9), x + .5, y + .5, { town: z.id }); }
}
/* open grass inside a town gets small set pieces on a 9-tile grid: a little park, an orchard corner, a kitchen garden,
   a stone plaza; each piece is tried on its own, so a crowded spot just gets fewer of them */
const TD_PARKS = [
  [['td_tree_small', 0, 0], ['td_bench_wood', -1.6, 1.2], ['td_bench_wood', 1.4, 1.4], ['td_flowerbed', -1.8, -1.6], ['td_flowerbed', 1.8, -1.4], ['td_shrub_round', 2.6, .4], ['td_shrub_flowering', -2.6, .2], ['td_lantern', 0, 2.6]],
  [['td_tree_small', -1.5, -1.5], ['td_tree_small_b', 1.5, -1.5], ['td_tree_blossom', -1.5, 1.5], ['td_tree_small', 1.5, 1.5], ['td_beehives', 0, 0], ['td_grass_tuft', 2.8, 0]],
  [['td_veg_plot', 0, 0], ['td_hay_bales', 2.4, -.8], ['td_firewood', -2.4, .8], ['td_flowerpots', 2.2, 1.6], ['td_tree_small_b', -2.4, -2]],
  [['td_statue_lion', 0, 0], ['td_tree_planter', -1.6, -1.6], ['td_tree_planter', 1.6, -1.6], ['td_tree_planter', -1.6, 1.6], ['td_tree_planter', 1.6, 1.6], ['td_bench_stone', 0, 2.4]],
  [['td_obelisk', 0, 0], ['td_shrub_round', -1.6, 0], ['td_shrub_round', 1.6, 0], ['td_flowerbed', 0, 2], ['td_tree_cypress', -2.4, -1.6], ['td_tree_cypress', 2.4, -1.6]],
  [['td_tree_blossom', 0, -.6], ['td_bench_stone', 0, 1.4], ['td_flowerbed', -2, .6], ['td_flowerbed', 2, .6], ['td_shrub_flowering', -1.6, -2], ['td_shrub_flowering', 1.6, -2]] ];
function* tdParks(z, dens) {
  const open = (x, y) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (tAt(x + dx, y + dy) !== T.G) return false; return !tdInB(x, y, 3); };
  for (let y = z.y0 + 4; y <= z.y1 - 4; y += 9) { if (y % 2) yield; for (let x = z.x0 + 4; x <= z.x1 - 4; x += 9) {
    const h = hash(x * 3 + 17, y * 5 + 23); if ((h % 1000) / 1000 > .55 * dens || !open(x, y)) continue;
    const fl = (h >>> 5) & 1 ? -1 : 1; for (const [id, dx, dy] of TD_PARKS[(h >>> 10) % TD_PARKS.length]) tdPut(id, x + .5 + dx * fl, y + .5 + dy, { town: z.id }); } }
}
/* big paved squares (7×7 of open cobbles) get market corners, wells, planted trees and statues; only in the busy towns */
const TD_PLAZA = [
  [['td_brazier', 0, 0], ['td_barrels', 1.6, .8], ['td_lantern_double', -1.8, -1.2]],
  [['td_tree_planter', -1.4, -1.4], ['td_tree_planter', 1.4, -1.4], ['td_tree_planter', -1.4, 1.4], ['td_tree_planter', 1.4, 1.4], ['td_bench_stone', 0, 0]],
  [['td_stall_produce', -1.4, 0], ['td_stall_pottery', 1.6, 0], ['td_crates', 0, 1.8], ['td_sacks', -2.6, 1.6]],
  [['td_flowerbed', 0, 0], ['td_lantern_double', 0, -1.8], ['td_bench_wood', 0, 1.8]],
  [['td_statue_knight', 0, 0], ['td_flowerpots', -1.2, 1], ['td_flowerpots', 1.2, 1]],
  [['td_stall_bread', -1.4, 0], ['td_stall_cloth', 1.6, 0], ['td_handcart', 0, 2]],
  [['td_flower_cart', 0, 0], ['td_banner_red', -1.6, -1], ['td_banner_blue', 1.6, -1]] ];
function tdPlazas(z, dens) {
  if (dens < .7) return;
  const open = (x, y) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (tAt(x + dx, y + dy) !== T.RD) return false; return !tdInB(x, y, 3); };
  for (let y = z.y0 + 3; y <= z.y1 - 3; y += 8) for (let x = z.x0 + 3; x <= z.x1 - 3; x += 8) {
    const h = hash(x * 11 + 5, y * 7 + 29); if ((h % 1000) / 1000 > .6 * dens || !open(x, y)) continue;
    const fl = (h >>> 5) & 1 ? -1 : 1; for (const [id, dx, dy] of TD_PLAZA[(h >>> 10) % TD_PLAZA.length]) tdPut(id, x + .5 + dx * fl, y + .5 + dy, { town: z.id, road: 1 }); }
}
function tdNearRoad(x, y, d) { for (let yy = Math.floor(y - d); yy <= Math.floor(y + d); yy++) for (let xx = Math.floor(x - d); xx <= Math.floor(x + d); xx++) { const t = tAt(xx, yy); if (t === T.RD || t === T.DI || t === T.BR || t === T.SBR) return true; } return false; }
function tdKind(B) { B = B.main || B; const s = (B.role || '') + ' ' + (B.kind || '') + ' ' + (B.id || ''); if (/home|house|cottage/.test(s)) return 'home'; if (/smith|forge|joinery|tann|tinker|ship|mine|stable|mews|ware/.test(s)) return 'work'; return 'shop'; }
function tdAlley(B, x, y, dx, dy) {   // another building within 5 tiles straight out from this wall
  for (let d = .5; d <= 5; d += .5) { const px = x + dx * d, py = y + dy * d;
    for (const O of KBUILD) if (O !== B && px >= O.x - .2 && px <= O.x + O.w + .2 && py >= O.y - .2 && py <= O.y + O.h + .2) return true; }
  return false;
}
function tdWalls(z, dens) {
  for (const B of KBUILD) {
    if (B.cx < z.x0 || B.cx > z.x1 || B.cy < z.y0 || B.cy > z.y1) continue;
    const kind = tdKind(B), list = TD_WALL[kind], side = B.door ? B.door.side : 'S', h0 = hash(B.x * 5 + 1, B.y * 9 + 2);
    // spots just outside the walls, on the two faces the camera sees (south +y and east +x; the door is skipped by tdFree),
    // then the west end; the back (north) is hidden behind the roof, so only yards go there
    const spots = [];
    for (let i = .7; i < B.w - .5; i += 1.3) spots.push([B.x + i, B.y + B.h + .55, 0, 1]);
    for (let j = .7; j < B.h - .5; j += 1.3) spots.push([B.x + B.w + .55, B.y + j, 1, 0]);
    for (let j = .7; j < B.h - .5; j += 1.3) spots.push([B.x - .55, B.y + j, -1, 0]);
    let n = 0; const want = Math.round((2.5 + (h0 % 3)) * dens + .4);
    for (let k = 0; k < spots.length && n < want; k++) { const [x, y] = spots[(k * 5 + h0) % spots.length], h = hash(Math.round(x * 10), Math.round(y * 10));
      // beside a road or in a narrow alley between two buildings the prop is walk-through, so no lane closes
      const [, , dx, dy] = spots[(k * 5 + h0) % spots.length];
      if (tdPut(tdPick(list, h), x, y, { town: z.id, wall: true, tight: true, nocol: tdNearRoad(x, y, 2) || tdAlley(B, x, y, dx, dy) })) n++; }
    if (kind === 'home' && (h0 >>> 3) % 3 !== 0) {   // the back yard
      const by = side === 'S' ? B.y - 2.4 : B.y + B.h + 2.4, id = tdPick(TD_YARD, h0 >>> 5);
      tdPut(id, B.x + B.w / 2 + ((h0 >>> 7) % 3 - 1), by, { town: z.id }); }
  }
}
function tdInside(z) {
  for (const B of KBUILD) {
    if (B.main || B.cx < z.x0 || B.cx > z.x1 || B.cy < z.y0 || B.cy > z.y1 || tdKind(B) === 'home') continue;   // L wings: the main block dresses
    const s = (B.role || '') + ' ' + (B.kind || '') + ' ' + (B.id || ''); const row = TD_SHOP.find(([re]) => re.test(s)); if (!row) continue;
    const side = B.door ? B.door.side : 'S', backY = side === 'S' ? B.y + .62 : B.y + B.h - .62, list = row[1]; let i = 0;
    const spots = [];
    for (let fx = 1.1; fx < B.w - .8; fx += 1.25) spots.push([B.x + fx, backY]);
    for (let fy = 1.6; fy < B.h - 1.4; fy += 1.3) { spots.push([B.x + .62, side === 'S' ? B.y + fy : B.y + B.h - fy]); spots.push([B.x + B.w - .62, side === 'S' ? B.y + fy : B.y + B.h - fy]); }
    for (const [x, y] of spots) { if (i >= list.length + 1) break; if (tdPut(list[i % list.length], x, y, { town: z.id, inside: B, tight: true })) i++; }
  }
}

/* hand-placed set pieces (global coordinates) per town; each is tried, and skipped when the ground there is not free */
const TD_SETS = {
  abeerdoom: [
    // Exchange Square is an authored zone now (TD_AUTHORED.abeerdoom.exchange_square below)
    // the castle courtyard, Crown Green and the Greymantle Hold yard are authored zones too (masterplan Stage 2)
    // the East market and the two Royal Docks quays are authored zones too (masterplan Stage 3); the mews moved into the West Gate yard zone (Stage 6)
  ],
  vespar: [], mynoc: [], quay: [] };

/* authored zones (Abeerdoom urban masterplan Stage 1, docs/design/abeerdoom-urban-masterplan/STAGE0_SURVEY.md §5): a district
   owns a rectangle and lists every prop in it by slot. The slots are placed first, with the normal tdPut and every tdFree rule
   (never forced); then no automatic pass (sets, walls, streets, parks, plazas) puts anything inside the rectangle. A slot that
   does not fit is skipped and reported in TD.authored with its reason, never moved or replaced. ?decor=debug prints the list. */
const TD_AUTHORED = {
  abeerdoom: [
    { id: 'exchange_square', rect: [383.5, 1032.5, 444.9, 1062.9], slots: [
      // one focal fountain with inward benches and beds
      ['fountain.focal', 'td_fountain', 426.5, 1050.5], ['fountain.bench_w', 'td_bench_stone', 423.0, 1050.5], ['fountain.bench_e', 'td_bench_stone', 430.0, 1050.5],
      ['fountain.bed_nw', 'td_flowerbed', 423.5, 1052.6], ['fountain.bed_ne', 'td_flowerbed', 429.5, 1052.6],
      // the West Bank forecourt, kept clear and framed (the king walk leaves the door along y 1033.5)
      ['forecourt.lamp_w', 'td_lantern', 397.5, 1036.0], ['forecourt.lamp_e', 'td_lantern', 403.5, 1036.0],
      ['forecourt.planter_w', 'td_planter_box', 396.5, 1038.5], ['forecourt.planter_e', 'td_planter_box', 404.5, 1038.5],
      // market row A west of King's Way and row B in front of Brightwater Provisions, stock at the stalls' backs
      ['rowA.stall_produce', 'td_stall_produce', 410.5, 1037.5], ['rowA.stall_bread', 'td_stall_bread', 410.5, 1041.5],
      ['rowA.flower_cart', 'td_flower_cart', 407.0, 1036.0], ['rowA.stock_crates', 'td_crates', 407.8, 1039.5],
      ['rowB.stall_cloth', 'td_stall_cloth', 433.5, 1038.5], ['rowB.stall_pottery', 'td_stall_pottery', 433.5, 1042.5], ['rowB.stock_sacks', 'td_sacks', 436.2, 1040.5],
      // the delivery corner beside the cart and packhorse
      ['delivery.crates', 'td_crates', 387.5, 1052.8], ['delivery.barrels', 'td_barrels', 389.2, 1052.8],
      // door aprons: the King's Rest and the Exchange Hall
      ['kingsrest.planter_w', 'td_planter_box', 394.0, 1062.3], ['kingsrest.planter_e', 'td_planter_box', 400.0, 1062.3],
      ['exhall.lamp_w', 'td_lantern', 425.0, 1062.3], ['exhall.lamp_e', 'td_lantern', 431.0, 1062.3],
      // edge trees, the shrine framed by a lamp pair, corner lamps, a bench by the herald
      ['edge.tree_nw', 'td_tree_planter', 386.5, 1040.5], ['edge.tree_w', 'td_tree_planter', 386.5, 1047.0],
      ['edge.tree_se', 'td_tree_planter', 442.5, 1060.5], ['edge.tree_ne', 'td_tree_planter', 443.0, 1052.0],
      ['shrine.lamp_w', 'td_lantern_double', 409.0, 1050.5], ['shrine.lamp_e', 'td_lantern_double', 420.0, 1050.5],
      ['square.lamp_ne', 'td_lantern', 443.5, 1036.5], ['square.lamp_sw', 'td_lantern', 394.5, 1056.0],
      ['herald.bench', 'td_bench_wood', 436.5, 1035.2] ] },
    /* masterplan Stage 2: the royal and fortified spaces. Ceremonial and military, never a market: no stalls, wells or handcarts.
       The king walk (gate → y 990.5 → the diagonal to x 313.5 → the hall door), the guard posts and the dummies stay clear. */
    { id: 'castle_court', rect: [261.0, 964.2, 376.0, 1016.9], slots: [
      // the gate: braziers inside the gatehouse, torches on the curtain wall either side
      ['gate.brazier_n', 'td_brazier', 368.8, 986.5], ['gate.brazier_s', 'td_brazier', 368.8, 994.5],
      ['gate.torch_n', 'td_torch_post', 374.4, 978.5], ['gate.torch_s', 'td_torch_post', 374.4, 1002.5],
      // the procession avenue along y 990.5: planted trees with red and blue banners between them
      ['avenue.tree_n1', 'td_tree_planter', 364.5, 987.2], ['avenue.tree_s1', 'td_tree_planter', 364.5, 993.8],
      ['avenue.banner_n1', 'td_banner_red', 361.5, 986.8], ['avenue.banner_s1', 'td_banner_red', 361.5, 994.2],
      ['avenue.tree_n2', 'td_tree_planter', 358.5, 987.2], ['avenue.tree_s2', 'td_tree_planter', 358.5, 993.8],
      ['avenue.banner_n2', 'td_banner_blue', 355.5, 986.8], ['avenue.banner_s2', 'td_banner_blue', 355.5, 994.2],
      ['avenue.tree_n3', 'td_tree_planter', 352.5, 987.2], ['avenue.tree_s3', 'td_tree_planter', 352.5, 993.8],
      ['avenue.banner_n3', 'td_banner_red', 349.5, 986.8], ['avenue.banner_s3', 'td_banner_red', 349.5, 994.2],
      ['avenue.tree_n4', 'td_tree_planter', 346.5, 987.2], ['avenue.tree_s4', 'td_tree_planter', 346.5, 993.8],
      ['avenue.lamp_n', 'td_lantern_double', 343.0, 987.0], ['avenue.lamp_s', 'td_lantern_double', 343.0, 994.0],
      // the turn to the hall: lamps along the diagonal and the last stretch north to the door
      ['turn.tree_n1', 'td_tree_planter', 335.6, 985.4], ['turn.lamp_n', 'td_lantern_double', 329.1, 982.9], ['turn.tree_n2', 'td_tree_planter', 322.6, 980.4],
      ['turn.tree_s1', 'td_tree_planter', 333.4, 991.0], ['turn.lamp_s', 'td_lantern_double', 326.9, 988.5], ['turn.tree_s2', 'td_tree_planter', 320.4, 986.0],
      // the colours: a line of banners south of the turn, and a quiet corner between the hall and the drill ground
      ['colours.banner_1', 'td_banner_red', 302.0, 996.5], ['colours.banner_2', 'td_banner_blue', 308.0, 996.5], ['colours.banner_3', 'td_banner_blue', 328.0, 996.5], ['colours.banner_4', 'td_banner_red', 334.0, 996.5],
      ['corner.tree_w', 'td_tree_planter', 326.0, 970.5], ['corner.tree_e', 'td_tree_planter', 334.0, 970.5], ['corner.bench', 'td_bench_stone', 330.0, 975.0], ['corner.bed', 'td_flowerbed', 330.0, 970.5],
      ['hallway.lamp_w', 'td_lantern_double', 310.5, 975.5], ['hallway.lamp_e', 'td_lantern_double', 316.5, 975.5],
      ['hallway.bed_w', 'td_flowerbed', 310.0, 978.5], ['hallway.bed_e', 'td_flowerbed', 317.0, 978.5],
      // the Great Hall door: a pair of knights framing it, flowerbeds and planters along the hall front
      ['hall.knight_w', 'td_statue_knight', 308.5, 970.0], ['hall.knight_e', 'td_statue_knight', 318.5, 970.0],
      ['hall.bed_w1', 'td_flowerbed', 302.0, 966.0], ['hall.bed_w2', 'td_flowerbed', 305.5, 966.0],
      ['hall.bed_e1', 'td_flowerbed', 321.5, 966.0], ['hall.bed_e2', 'td_flowerbed', 325.0, 966.0],
      ['hall.brazier_w', 'td_brazier', 304.0, 970.5], ['hall.brazier_e', 'td_brazier', 323.0, 970.5],
      // the council chamber front
      ['council.planter_w', 'td_planter_box', 272.5, 965.6], ['council.planter_e', 'td_planter_box', 282.5, 965.6],
      ['council.lamp_w', 'td_lantern', 270.0, 966.0], ['council.lamp_e', 'td_lantern', 285.0, 966.0],
      // the training corner by the dummies, in front of the barracks
      ['drill.weapon_rack', 'td_weapon_rack', 341.5, 970.0], ['drill.polearm_rack', 'td_polearm_rack', 356.0, 970.0],
      ['drill.shields', 'td_shield_display', 358.5, 973.5], ['drill.armour', 'td_armor_chain', 358.5, 977.0],
      ['drill.target_w', 'td_hay_bales', 341.0, 975.5], ['drill.bench', 'td_bench_wood', 348.5, 977.5], ['drill.barrels', 'td_barrels', 353.0, 978.0],
      ['barracks.rack_w', 'td_weapon_rack', 346.0, 965.5], ['barracks.rack_e', 'td_polearm_rack', 357.0, 965.5], ['barracks.brazier', 'td_brazier', 362.0, 966.5],
      // the king's statue garden in the west court: beds, planted trees, benches facing it, a pair of lamps on the axis
      ['statue.king', 'td_statue_king', 288.5, 990.5],
      ['statue.bed_nw', 'td_flowerbed', 285.0, 987.0], ['statue.bed_ne', 'td_flowerbed', 292.0, 987.0], ['statue.bed_sw', 'td_flowerbed', 285.0, 994.0], ['statue.bed_se', 'td_flowerbed', 292.0, 994.0],
      ['statue.tree_nw', 'td_tree_planter', 281.0, 984.5], ['statue.tree_ne', 'td_tree_planter', 296.0, 984.5], ['statue.tree_sw', 'td_tree_planter', 281.0, 996.5], ['statue.tree_se', 'td_tree_planter', 296.0, 996.5],
      ['statue.bench_n', 'td_bench_stone', 288.5, 985.8], ['statue.bench_s', 'td_bench_stone', 288.5, 995.2],
      ['statue.lamp_w', 'td_lantern_double', 279.0, 990.5], ['statue.lamp_e', 'td_lantern_double', 298.0, 990.5],
      // the queen's walk: two rows of planted trees with benches between them, south of the statue garden
      ['walk.tree_n1', 'td_tree_planter', 270.5, 1003.5], ['walk.tree_n2', 'td_tree_planter', 276.5, 1003.5], ['walk.tree_n3', 'td_tree_planter', 282.5, 1003.5], ['walk.tree_n4', 'td_tree_planter', 288.5, 1003.5], ['walk.tree_n5', 'td_tree_planter', 294.5, 1003.5],
      ['walk.tree_s1', 'td_tree_planter', 270.5, 1010.5], ['walk.tree_s2', 'td_tree_planter', 276.5, 1010.5], ['walk.tree_s3', 'td_tree_planter', 282.5, 1010.5], ['walk.tree_s4', 'td_tree_planter', 288.5, 1010.5], ['walk.tree_s5', 'td_tree_planter', 294.5, 1010.5],
      ['walk.bench_1', 'td_bench_stone', 273.5, 1007.0], ['walk.bench_2', 'td_bench_stone', 285.5, 1007.0], ['walk.bed_1', 'td_flowerbed', 279.5, 1007.0], ['walk.bed_2', 'td_flowerbed', 291.5, 1007.0],
      // the west wall: planted trees and torches
      ['west.tree_n', 'td_tree_planter', 264.5, 974.5], ['west.tree_s', 'td_tree_planter', 264.5, 1012.5], ['west.torch_n', 'td_torch_post', 263.0, 982.0], ['west.torch_s', 'td_torch_post', 263.0, 1000.0],
      ['west.bed_n', 'td_flowerbed', 268.0, 970.0], ['west.lamp', 'td_lantern', 270.0, 993.5],
      ['west.tree_c1', 'td_tree_planter', 270.5, 984.0], ['west.tree_c2', 'td_tree_planter', 270.5, 997.5], ['west.bench', 'td_bench_stone', 267.5, 990.5], ['west.lamp_n', 'td_lantern', 270.0, 987.5],
      // the north edge of the court between the council chamber and the hall: planted trees and lamps
      ['north.tree_1', 'td_tree_planter', 275.5, 969.5], ['north.tree_2', 'td_tree_planter', 281.5, 969.5], ['north.tree_3', 'td_tree_planter', 290.5, 969.5], ['north.tree_4', 'td_tree_planter', 296.5, 969.5],
      ['north.lamp', 'td_lantern', 286.0, 969.5], ['north.lamp_e', 'td_lantern', 328.0, 972.0],
      // the knights' memorial in the middle of the south court: an obelisk with beds, planted trees, benches and lamps
      ['memorial.obelisk', 'td_obelisk', 318.5, 1004.0], ['memorial.bed_w', 'td_flowerbed', 315.0, 1004.0], ['memorial.bed_e', 'td_flowerbed', 322.0, 1004.0],
      ['memorial.tree_nw', 'td_tree_planter', 314.0, 1000.0], ['memorial.tree_ne', 'td_tree_planter', 323.0, 1000.0], ['memorial.tree_sw', 'td_tree_planter', 314.0, 1008.0], ['memorial.tree_se', 'td_tree_planter', 323.0, 1008.0],
      ['memorial.bench_n', 'td_bench_stone', 318.5, 999.5], ['memorial.lamp_w', 'td_lantern_double', 310.5, 1004.0], ['memorial.lamp_e', 'td_lantern_double', 326.5, 1004.0],
      // the parade ground (south-east): kept open, framed by banners on its south edge and braziers at its corners
      ['parade.brazier_w', 'td_brazier', 332.0, 1000.5], ['parade.brazier_e', 'td_brazier', 370.0, 1000.5],
      ['parade.banner_1', 'td_banner_red', 334.0, 1014.5], ['parade.banner_2', 'td_banner_blue', 342.0, 1014.5], ['parade.banner_3', 'td_banner_red', 350.0, 1014.5],
      ['parade.banner_4', 'td_banner_blue', 358.0, 1014.5], ['parade.banner_5', 'td_banner_red', 366.0, 1014.5],
      ['parade.banner_n1', 'td_banner_blue', 340.0, 998.5], ['parade.banner_n2', 'td_banner_red', 348.0, 998.5], ['parade.banner_n3', 'td_banner_blue', 356.0, 998.5], ['parade.banner_n4', 'td_banner_red', 364.0, 998.5],
      ['butts.target_1', 'td_hay_bales', 345.0, 1008.5], ['butts.target_2', 'td_hay_bales', 350.0, 1008.5], ['butts.target_3', 'td_hay_bales', 355.0, 1008.5], ['butts.bows', 'td_bow_rack', 350.0, 1003.5],
      ['parade.rack', 'td_weapon_rack', 338.0, 1014.0], ['parade.polearms', 'td_polearm_rack', 362.0, 1014.0], ['parade.torch_e', 'td_torch_post', 374.4, 1012.0], ['parade.plate', 'td_armor_plate', 371.5, 1006.0], ['parade.mail', 'td_armor_chain', 371.5, 1009.0],
      // the stores corner beside the cart way to the Castle Stores
      ['stores.barrels', 'td_barrels', 304.5, 1013.5], ['stores.crates', 'td_crates', 305.5, 1015.5], ['stores.sacks', 'td_sacks', 319.0, 1014.0],
      ['stores.firewood', 'td_firewood', 321.0, 1015.8], ['stores.hay', 'td_hay_bales', 302.0, 1015.6], ['stores.wheel', 'td_cart_wheel', 318.5, 1011.5] ] },
    /* Crown Green: a formal green before the drawbridge. Knights at the drawbridge end, lions flanking the approach from Crown
       Road, banners, the obelisk on the King's Lantern's axis, flowerbeds; Crown Road (y 990.5) and Castle Lane (x 388.5) stay open */
    { id: 'crown_green', rect: [384.9, 975.5, 404.9, 1004.9], slots: [
      ['draw.knight_n', 'td_statue_knight', 386.6, 987.45], ['draw.knight_s', 'td_statue_knight', 386.6, 993.55],
      ['approach.lion_n', 'td_statue_lion', 402.5, 987.4], ['approach.lion_s', 'td_statue_lion', 402.5, 993.6],
      ['banner.nw', 'td_banner_red', 391.0, 984.0], ['banner.ne', 'td_banner_blue', 398.0, 984.0], ['banner.sw', 'td_banner_blue', 391.5, 997.0], ['banner.se', 'td_banner_red', 398.0, 997.0],
      ['lantern.bed_nw', 'td_flowerbed', 391.5, 987.5], ['lantern.bed_ne', 'td_flowerbed', 397.5, 987.5], ['lantern.bed_sw', 'td_flowerbed', 391.5, 993.5], ['lantern.bed_se', 'td_flowerbed', 397.5, 993.5],
      ['north.tree_w', 'td_tree_planter', 387.0, 977.5], ['north.tree_e', 'td_tree_planter', 402.5, 977.5],
      ['north.bed_w', 'td_flowerbed', 391.5, 977.8], ['north.bed_c', 'td_flowerbed', 394.5, 977.8], ['north.bed_e', 'td_flowerbed', 397.5, 977.8],
      ['north.bench_w', 'td_bench_stone', 391.5, 980.8], ['north.bench_e', 'td_bench_stone', 397.5, 980.8], ['north.lamp', 'td_lantern_double', 394.5, 981.2],
      ['south.obelisk', 'td_obelisk', 394.5, 1000.5], ['south.bed_w', 'td_flowerbed', 391.0, 1003.0], ['south.bed_e', 'td_flowerbed', 398.0, 1003.0],
      ['south.tree_e1', 'td_tree_planter', 402.5, 998.0], ['south.tree_e2', 'td_tree_planter', 402.5, 1003.5], ['south.lamp', 'td_lantern', 391.0, 1000.5],
      ['east.lamp_n', 'td_lantern', 404.3, 984.0], ['east.lamp_s', 'td_lantern', 404.3, 997.0] ] },
    /* Greymantle Hold yard: a fortified estate's working yard, never a fair. The door-to-gate axis (x 461–466) stays clear */
    { id: 'greymantle_yard', rect: [430.6, 820.2, 496.4, 857.4], slots: [
      ['gate.brazier_w', 'td_brazier', 459.5, 854.5], ['gate.brazier_e', 'td_brazier', 468.0, 854.5],
      // the door-to-gate avenue: planted trees between the lamps, the estate's banners along the front of the hold
      ['axis.tree_w1', 'td_tree_planter', 459.5, 826.5], ['axis.tree_e1', 'td_tree_planter', 467.5, 826.5], ['axis.tree_w2', 'td_tree_planter', 459.5, 838.5], ['axis.tree_e2', 'td_tree_planter', 467.5, 838.5],
      ['axis.tree_w3', 'td_tree_planter', 459.5, 850.5], ['axis.tree_e3', 'td_tree_planter', 467.5, 850.5],
      ['front.banner_1', 'td_banner_blue', 444.0, 823.5], ['front.banner_2', 'td_banner_red', 450.5, 823.5], ['front.banner_3', 'td_banner_red', 473.5, 823.5], ['front.banner_4', 'td_banner_blue', 480.0, 823.5],
      ['door.banner_w', 'td_banner_red', 457.0, 823.5], ['door.banner_e', 'td_banner_blue', 466.5, 823.5],
      ['axis.lamp_w1', 'td_lantern_double', 459.0, 832.0], ['axis.lamp_e1', 'td_lantern_double', 468.0, 832.0], ['axis.lamp_w2', 'td_lantern_double', 459.0, 845.0], ['axis.lamp_e2', 'td_lantern_double', 468.0, 845.0],
      // the stable side (west): hitching rail and trough by the gate, the hay wagon, bales, sacks and barrels
      ['stable.rail', 'td_hitching_rail', 452.0, 853.5], ['stable.trough', 'td_trough', 448.5, 853.5], ['stable.hay', 'td_hay_bales', 444.5, 853.5],
      ['stable.wagon', 'td_hay_wagon', 446.0, 845.5], ['stable.bales_1', 'td_hay_bales', 442.5, 840.0], ['stable.bales_2', 'td_hay_bales', 442.5, 837.0],
      ['stable.sacks', 'td_sacks', 444.0, 828.0], ['stable.barrels', 'td_barrels', 442.0, 827.0], ['stable.crates', 'td_crates', 446.0, 826.5], ['stable.wheel', 'td_cart_wheel', 450.0, 839.0], ['stable.handcart', 'td_handcart', 452.5, 834.5], ['stable.crates_2', 'td_crates', 447.5, 831.5],
      ['stable.hay_2', 'td_hay_bales', 455.0, 842.5], ['stable.sacks_2', 'td_sacks', 455.5, 846.5], ['stable.firewood', 'td_firewood', 450.5, 828.0],
      ['stable.barrels_2', 'td_barrels', 454.5, 830.5], ['stable.rail_2', 'td_hitching_rail', 441.5, 848.5], ['stable.trough_2', 'td_trough', 441.5, 832.5],
      // the arms side (east): racks, shields and mail on stands, bales as targets, a bench for the men-at-arms
      ['arms.weapon_rack', 'td_weapon_rack', 483.5, 826.0], ['arms.polearms', 'td_polearm_rack', 483.5, 830.0], ['arms.shields', 'td_shield_display', 486.0, 834.5],
      ['arms.mail', 'td_armor_chain', 486.0, 838.5], ['arms.plate', 'td_armor_plate', 486.0, 842.0], ['arms.target_1', 'td_hay_bales', 476.0, 846.5], ['arms.target_2', 'td_hay_bales', 479.5, 846.5],
      ['arms.bench', 'td_bench_wood', 477.5, 838.0], ['arms.target_3', 'td_hay_bales', 483.0, 846.5], ['arms.barrels', 'td_barrels', 485.5, 851.0], ['arms.brazier', 'td_brazier', 474.0, 828.0],
      ['arms.leather', 'td_armor_leather', 486.0, 830.0], ['arms.bows', 'td_bow_rack', 479.5, 851.5], ['arms.brazier_2', 'td_brazier', 472.5, 841.0],
      ['arms.crates', 'td_crates', 471.5, 853.0], ['arms.bench_2', 'td_bench_wood', 477.5, 832.5], ['arms.lamp', 'td_lantern', 481.5, 838.0],
      // the walls: cypress rows on the grass margins, firewood and a kitchen plot on the west, beehives and a coop on the east
      ['west.cypress_1', 'td_tree_cypress', 434.5, 826.0], ['west.cypress_2', 'td_tree_cypress', 434.5, 834.0], ['west.cypress_3', 'td_tree_cypress', 434.5, 850.0],
      ['west.firewood', 'td_firewood', 437.5, 830.0], ['west.veg', 'td_veg_plot', 435.0, 841.5], ['west.torch', 'td_torch_post', 438.5, 846.0],
      ['east.cypress_1', 'td_tree_cypress', 492.5, 826.0], ['east.cypress_2', 'td_tree_cypress', 492.5, 842.0], ['east.cypress_3', 'td_tree_cypress', 492.5, 850.0],
      ['east.beehives', 'td_beehives', 493.0, 834.0], ['east.coop', 'td_chicken_coop', 491.5, 854.0], ['east.torch', 'td_torch_post', 489.5, 846.0],
      ['door.planter_w', 'td_planter_box', 456.0, 821.0], ['door.planter_e', 'td_planter_box', 467.5, 821.0] ] }    ,
    /* East market (masterplan Stage 3, drawing 04): the neighbourhood counterpart of Exchange Square. The bank forecourt
       (x 558–567 from East Row to the aisle) stays open and is only framed; a small garden on the west; two short rows of
       everyday stalls facing the aisle (y 1061–1065, x 569–599); low planting on both margins, a scribe's pitch opposite
       Inkwell & Quill and one compact seating node. No monument, no knights. */
    { id: 'east_market', rect: [550.0, 1051.0, 603.0, 1075.0], slots: [
      // the East Bank forecourt: framed by lamps and low beds, never filled
      ['forecourt.lamp_w', 'td_lantern', 557.0, 1052.4], ['forecourt.lamp_e', 'td_lantern', 568.0, 1052.4], ['forecourt.bed_w', 'td_flowerbed', 554.0, 1052.6], ['forecourt.bed_e', 'td_flowerbed', 571.5, 1052.6],
      // the small garden west of the market
      ['garden.tree_n', 'td_tree_small', 553.5, 1058.0], ['garden.tree_s', 'td_tree_small_b', 553.8, 1068.5], ['garden.bed_1', 'td_flowerbed', 553.5, 1061.5], ['garden.bed_2', 'td_flowerbed', 553.5, 1065.0],
      ['garden.bench_n', 'td_bench_wood', 556.2, 1060.0], ['garden.bench_s', 'td_bench_stone', 556.2, 1066.5], ['garden.lamp', 'td_lantern', 555.8, 1063.3],
      ['garden.shrub_1', 'td_shrub_flowering', 551.5, 1056.5], ['garden.shrub_2', 'td_shrub_round', 551.5, 1063.3], ['garden.shrub_3', 'td_shrub_flowering', 551.5, 1070.0], ['garden.planter', 'td_planter_box', 555.0, 1071.5],
      // retail row north of the aisle: produce, bread and a butcher, stock at their backs
      ['rowN.stall_produce', 'td_stall_produce', 572.5, 1058.5], ['rowN.stall_bread', 'td_stall_bread', 578.0, 1058.5], ['rowN.stall_meat', 'td_stall_meat', 583.5, 1058.5],
      ['rowN.crates', 'td_crates', 572.5, 1056.0], ['rowN.sacks', 'td_sacks', 578.0, 1056.0], ['rowN.barrels', 'td_barrels', 583.5, 1056.0],
      ['rowN.handcart', 'td_handcart', 588.5, 1056.3], ['rowN.flower_cart', 'td_flower_cart', 590.0, 1058.8],
      // retail row south of the aisle: cloth, pottery, fish and a second greengrocer
      ['rowS.stall_cloth', 'td_stall_cloth', 572.5, 1068.5], ['rowS.stall_pottery', 'td_stall_pottery', 578.0, 1068.5], ['rowS.stall_fish', 'td_stall_fish', 583.5, 1068.5], ['rowS.stall_produce', 'td_stall_produce', 589.0, 1068.5],
      ['rowS.pots', 'td_flowerpots', 578.0, 1071.0], ['rowS.barrels', 'td_barrels', 583.5, 1071.0], ['rowS.crates', 'td_crates', 572.5, 1071.0], ['rowS.sacks', 'td_sacks', 589.0, 1071.0],
      // the compact seating node in the north-east corner
      ['seat.planter', 'td_tree_planter', 598.0, 1056.5], ['seat.bench_w', 'td_bench_stone', 595.5, 1058.4], ['seat.bench_e', 'td_bench_stone', 600.4, 1058.4], ['seat.lamp', 'td_lantern', 598.0, 1059.4],
      // the scribe's pitch across East Row from Inkwell & Quill
      ['scribe.board', 'td_notice_board', 575.0, 1052.8], ['scribe.bench', 'td_bench_wood', 577.7, 1053.2], ['scribe.shelf', 'td_scroll_shelf', 580.3, 1052.8],
      // low planting along the north margin
      ['north.lamp_1', 'td_lantern', 584.0, 1052.4], ['north.bed', 'td_flowerbed', 587.5, 1052.6], ['north.planter', 'td_planter_box', 591.0, 1052.6], ['north.tree', 'td_tree_planter', 595.0, 1052.8], ['north.lamp_2', 'td_lantern', 598.5, 1052.4], ['north.shrub', 'td_shrub_round', 601.5, 1052.6],
      // and along the south margin
      ['south.tree_w', 'td_tree_planter', 556.5, 1073.4], ['south.lamp_1', 'td_lantern', 561.5, 1073.4], ['south.bed_1', 'td_flowerbed', 565.5, 1073.4], ['south.shrub_1', 'td_shrub_round', 569.5, 1073.4], ['south.bench', 'td_bench_wood', 574.5, 1073.4],
      ['south.tree', 'td_tree_small', 579.5, 1073.4], ['south.lamp_2', 'td_lantern', 584.5, 1073.4], ['south.planter', 'td_planter_box', 589.0, 1073.4], ['south.tree_e', 'td_tree_planter', 593.5, 1073.4], ['south.lamp_3', 'td_lantern', 598.0, 1073.4], ['south.shrub_2', 'td_shrub_flowering', 601.5, 1073.4],
      // the east edge
      ['edge.shrub_1', 'td_shrub_round', 601.8, 1062.0], ['edge.shrub_2', 'td_shrub_flowering', 601.8, 1066.0], ['edge.shrub_3', 'td_shrub_round', 601.8, 1070.0] ] },
    /* Royal Docks, west quay and the warehouse street above it (masterplan Stage 3): a working waterfront. Cargo clusters at the
       warehouse, customs and chandlery doors, nets and fish crates at the fish hall, timber at the shipwright, a passage
       (y 1115.5–1119.5) and the pier roots (x 351–353, 392–394, 433–435) kept clear, torches at the piers. No park furniture,
       no statues, no market stalls (one fish stall at the fish hall). */
    { id: 'royal_quay', rect: [322.0, 1106.0, 474.9, 1123.0], slots: [
      // door aprons: Warehouse 1 (334.5), the Shipwright (354.5), Warehouse 2 (373.5), Customs House (395.5)
      ['ware1.crates_w', 'td_crates', 331.0, 1107.6], ['ware1.barrels_w', 'td_barrels', 326.8, 1107.6], ['ware1.sacks_e', 'td_sacks', 338.0, 1107.8], ['ware1.crates_e', 'td_crates', 340.4, 1107.5],
      ['yard.firewood_w', 'td_firewood', 350.8, 1107.7], ['yard.wheel', 'td_cart_wheel', 358.0, 1107.8], ['yard.firewood_e', 'td_firewood', 360.6, 1107.5],
      ['ware2.barrels_w', 'td_barrels', 369.9, 1107.8], ['ware2.crates_w', 'td_crates', 367.6, 1107.5], ['ware2.sacks_e', 'td_sacks', 377.0, 1107.8], ['ware2.crates_e', 'td_crates', 379.2, 1107.5],
      ['customs.crates_w', 'td_crates', 391.9, 1107.6], ['customs.barrels_w', 'td_barrels', 389.5, 1108.0], ['customs.sacks_e', 'td_sacks', 399.0, 1107.8], ['customs.crates_e', 'td_crates', 401.3, 1107.5],
      // the Gull & Anchor (429.5), the chandlery (445.5) and the west fish hall (459.5)
      ['gull.barrels_w', 'td_barrels', 425.8, 1107.8], ['gull.barrels_e', 'td_barrels', 433.2, 1107.8], ['gull.bench', 'td_bench_wood', 436.0, 1108.3],
      ['chandlery.sacks', 'td_sacks', 441.8, 1107.8], ['chandlery.barrels', 'td_barrels', 449.0, 1107.8], ['chandlery.hay', 'td_hay_bales', 451.0, 1108.4],
      ['fish_w.stall', 'td_stall_fish', 454.0, 1108.4], ['fish_w.crates_a', 'td_fish_crates', 463.0, 1107.8], ['fish_w.crates_b', 'td_fish_crates', 465.2, 1108.6], ['fish_w.nets', 'td_washing_line', 467.2, 1107.4],
      // the walls between the doors: stock waiting to go in
      ['fill.crates_1', 'td_crates', 345.0, 1107.6], ['fill.firewood_1', 'td_firewood', 347.2, 1107.8], ['fill.barrels_1', 'td_barrels', 364.0, 1107.7], ['fill.sacks_1', 'td_sacks', 382.6, 1107.8],
      ['fill.crates_2', 'td_crates', 405.4, 1107.6], ['fill.barrels_2', 'td_barrels', 408.4, 1107.8], ['fill.hay_1', 'td_hay_bales', 413.5, 1107.9], ['fill.sacks_2', 'td_sacks', 418.4, 1107.8], ['fill.crates_3', 'td_crates', 421.0, 1107.5],
      ['fill.barrels_3', 'td_barrels', 438.6, 1107.8], ['fill.crates_4', 'td_crates', 471.0, 1106.7],
      // lamps along Quay Street's north side
      ...[326.5, 346.0, 364.5, 384.0, 409.5, 421.5, 439.0, 468.5, 473.0].map((x, i) => ['street.lamp_' + (i + 1), 'td_lantern', x, 1109.6]),
      ['edge.crates_2', 'td_crates', 334.5, 1115.0], ['edge.barrels_2', 'td_barrels', 348.0, 1115.0], ['edge.sacks_2', 'td_sacks', 362.0, 1115.0], ['edge.hay', 'td_hay_bales', 380.0, 1115.0],
      ['edge.crates_3', 'td_crates', 408.5, 1115.0], ['edge.barrels_3', 'td_barrels', 430.0, 1115.0], ['edge.crates_4', 'td_crates', 440.5, 1115.0], ['edge.barrels_4', 'td_barrels', 462.0, 1115.0],
      // the quay edge on the street side: carts and stock beside the passage, never in it
      ['edge.handcart_1', 'td_handcart', 343.5, 1114.9], ['edge.wagon', 'td_hay_wagon', 372.5, 1115.2], ['edge.barrels_1', 'td_barrels', 389.0, 1115.0], ['edge.crates_1', 'td_crates', 399.0, 1115.0],
      ['edge.handcart_2', 'td_handcart', 424.5, 1114.9], ['edge.sacks', 'td_sacks', 452.0, 1114.9], ['edge.lamp_1', 'td_lantern', 330.5, 1114.5], ['edge.lamp_2', 'td_lantern', 416.5, 1114.5], ['edge.stocks', 'td_stocks', 474.5, 1114.5],
      // the old fish crates at the quay (formerly a TD_SETS entry)
      ['quay.fish_crates', 'td_fish_crates', 400.5, 1118.5],
      // cargo clusters on the water side, clear of the pier roots
      ['c1.crates', 'td_crates', 326.0, 1120.8], ['c1.barrels', 'td_barrels', 328.3, 1121.2], ['c1.sacks', 'td_sacks', 330.4, 1120.6],
      ['c2.crates', 'td_crates', 338.0, 1120.9], ['c2.barrels', 'td_barrels', 340.4, 1121.3], ['c2.hay', 'td_hay_bales', 343.0, 1120.7],
      ['c3.sacks', 'td_sacks', 365.0, 1121.3], ['c3.crates', 'td_crates', 367.4, 1121.0], ['c3.barrels', 'td_barrels', 369.8, 1121.3],
      ['c4.sacks', 'td_sacks', 382.0, 1121.3], ['c4.handcart', 'td_handcart', 384.6, 1120.6], ['c4.crates', 'td_crates', 387.2, 1121.2],
      ['c5.crates', 'td_crates', 404.0, 1121.0], ['c5.barrels', 'td_barrels', 406.4, 1121.3], ['c5.fish', 'td_fish_crates', 408.8, 1120.9],
      ['c6.sacks', 'td_sacks', 418.0, 1121.3], ['c6.crates', 'td_crates', 420.4, 1120.9], ['c6.barrels', 'td_barrels', 422.8, 1121.3],
      ['c7.hay', 'td_hay_bales', 442.0, 1121.0], ['c7.crates', 'td_crates', 444.8, 1121.2], ['c7.sacks', 'td_sacks', 447.2, 1120.8],
      ['c8.barrels', 'td_barrels', 455.0, 1121.3], ['c8.crates', 'td_crates', 457.4, 1120.9], ['c8.sacks', 'td_sacks', 459.8, 1121.3],
      ['d.crates_1', 'td_crates', 333.5, 1119.9], ['d.barrels_1', 'td_barrels', 346.4, 1119.9], ['d.crates_2', 'td_crates', 372.0, 1120.0], ['d.sacks_1', 'td_sacks', 378.0, 1120.1], ['d.barrels_2', 'td_barrels', 413.4, 1120.0],
      ['d.crates_3', 'td_crates', 426.0, 1120.0], ['d.fish_1', 'td_fish_crates', 449.8, 1120.8], ['d.barrels_3', 'td_barrels', 462.4, 1120.9], ['d.hay_1', 'td_hay_bales', 452.4, 1120.2],
      // torches at the pier roots (the piers run south from x 352, 393 and 434)
      ['pier1.torch_w', 'td_torch_post', 349.2, 1121.4], ['pier1.torch_e', 'td_torch_post', 355.6, 1121.4], ['pier2.torch_w', 'td_torch_post', 390.2, 1121.4], ['pier3.torch_w', 'td_torch_post', 430.8, 1121.4], ['pier3.torch_e', 'td_torch_post', 438.4, 1121.4] ] },
    /* Royal Docks, east quay: the same working waterfront on the far side of the Dock Bridge */
    { id: 'east_quay', rect: [500.0, 1106.0, 586.9, 1123.0], slots: [
      // door aprons: the east fish hall (510.5), East Quay Warehouse (528.5), Spice Warehouse (560.5), the Harbourmaster (577.5)
      ['fishhall.stall', 'td_stall_fish', 505.0, 1108.4], ['fishhall.crates_a', 'td_fish_crates', 514.0, 1107.8], ['fishhall.crates_b', 'td_fish_crates', 516.2, 1108.6], ['fishhall.nets', 'td_washing_line', 519.5, 1107.6],
      ['ware3.crates_w', 'td_crates', 524.9, 1107.6], ['ware3.barrels_w', 'td_barrels', 522.6, 1108.0], ['ware3.sacks_e', 'td_sacks', 532.0, 1107.8], ['ware3.crates_e', 'td_crates', 534.4, 1107.5],
      ['ware4.crates_w', 'td_crates', 556.9, 1107.6], ['ware4.barrels_w', 'td_barrels', 554.5, 1108.0], ['ware4.sacks_e', 'td_sacks', 564.0, 1107.8], ['ware4.crates_e', 'td_crates', 566.3, 1107.5],
      ['harbour.board', 'td_notice_board', 573.6, 1108.2], ['harbour.bench', 'td_bench_wood', 581.4, 1108.4], ['harbour.pots', 'td_flowerpots', 584.0, 1107.8],
      ...[502.5, 523.0, 541.0, 557.5, 571.0, 585.0].map((x, i) => ['street.lamp_' + (i + 1), 'td_lantern', x, 1109.6]),
      ['fill.crates_1', 'td_crates', 540.0, 1107.6], ['fill.barrels_1', 'td_barrels', 542.4, 1107.8], ['fill.sacks_1', 'td_sacks', 546.0, 1107.8], ['fill.hay_1', 'td_hay_bales', 537.4, 1108.0], ['fill.crates_2', 'td_crates', 570.0, 1106.7],
      ['edge.crates_2', 'td_crates', 512.0, 1115.0], ['edge.barrels_2', 'td_barrels', 525.0, 1115.0], ['edge.sacks_2', 'td_sacks', 531.0, 1115.0], ['edge.hay', 'td_hay_bales', 556.0, 1115.0], ['edge.barrels_3', 'td_barrels', 565.0, 1115.0],
      ['d.crates_1', 'td_crates', 509.0, 1120.0], ['d.barrels_1', 'td_barrels', 530.0, 1120.0], ['d.crates_2', 'td_crates', 551.4, 1120.0], ['d.fish_1', 'td_fish_crates', 566.0, 1120.8], ['d.barrels_2', 'td_barrels', 577.0, 1120.0], ['d.sacks_2', 'td_sacks', 584.0, 1120.9],
      ['edge.handcart_1', 'td_handcart', 538.5, 1114.9], ['edge.wagon', 'td_hay_wagon', 548.0, 1115.2], ['edge.handcart_2', 'td_handcart', 573.5, 1114.9], ['edge.barrels', 'td_barrels', 502.5, 1115.0], ['edge.crates', 'td_crates', 580.0, 1115.0],
      ['edge.lamp_1', 'td_lantern', 504.5, 1114.5], ['edge.lamp_2', 'td_lantern', 584.5, 1114.5],
      ['quay.fish_crates', 'td_fish_crates', 516.5, 1118.5],
      ['c1.crates', 'td_crates', 502.0, 1120.9], ['c1.barrels', 'td_barrels', 504.4, 1121.3], ['c1.sacks', 'td_sacks', 506.6, 1120.7],
      ['c2.sacks', 'td_sacks', 513.0, 1121.3], ['c2.crates', 'td_crates', 515.4, 1120.9],
      ['c3.hay', 'td_hay_bales', 534.0, 1121.0], ['c3.crates', 'td_crates', 536.8, 1121.2], ['c3.barrels', 'td_barrels', 539.0, 1121.3],
      ['c4.sacks', 'td_sacks', 544.0, 1121.3], ['c4.crates', 'td_crates', 546.4, 1120.9], ['c4.barrels', 'td_barrels', 548.8, 1121.3],
      ['c5.crates', 'td_crates', 570.0, 1121.0], ['c5.barrels', 'td_barrels', 572.4, 1121.3], ['c5.sacks', 'td_sacks', 574.6, 1120.8],
      ['c6.hay', 'td_hay_bales', 579.0, 1121.0], ['c6.crates', 'td_crates', 581.6, 1121.2],
      ['pier4.torch_w', 'td_torch_post', 519.2, 1121.4], ['pier4.torch_e', 'td_torch_post', 525.8, 1121.4], ['pier5.torch_w', 'td_torch_post', 555.2, 1121.4], ['pier5.torch_e', 'td_torch_post', 561.8, 1121.4] ] },
    /* stage4:begin */
    /* masterplan Stage 4 (generated by tools/abeerdoom/stage4/gen.py, then hand-tuned): the trades, culture and homes */
    // Lyre Garden and the conservatory approach
    { id: 'lyre_garden', rect: [386.0, 906.5, 413.0, 938.0], slots: [
      ['approach', 'td_flowerbed', 398.4, 908.6], ['approach', 'td_flowerbed', 406.4, 908.6], ['approach', 'td_flowerbed', 398.4, 915.4],
      ['approach', 'td_flowerbed', 406.4, 915.4], ['approach', 'td_lantern', 397.2, 913.1], ['approach', 'td_lantern', 407.6, 913.1],
      ['garden0', 'td_shrub_flowering', 388.0, 926.0], ['garden1', 'td_shrub_round', 388.0, 933.0], ['garden2', 'td_shrub_round', 411.6, 926.0],
      ['garden3', 'td_shrub_flowering', 411.6, 934.0], ['garden4', 'td_tree_small', 388.6, 918.0], ['garden5', 'td_tree_small_b', 411.0, 919.0],
      ['garden6', 'td_tree_blossom', 389.5, 936.0], ['garden7', 'td_tree_blossom', 409.0, 937.0], ['conservatory.f0', 'td_flowerbed', 400.1, 907.3],
      ['conservatory.f1', 'td_flowerbed', 404.9, 907.3], ['conservatory.f2', 'td_lantern_double', 396.3, 907.4], ['conservatory.f3', 'td_lantern_double', 408.7, 907.4],
      ['conservatory.f4', 'td_instruments', 394.7, 907.5], ['sundial', 'td_sundial', 398.5, 936.6], ['g.hxnw', 'td_hedge_x', 394.8, 918.3, { nocol: 1 }],
      ['g.hxne', 'td_hedge_x', 402.2, 918.3, { nocol: 1 }], ['g.hxsw', 'td_hedge_x', 394.8, 930.7, { nocol: 1 }], ['g.hxse', 'td_hedge_x', 402.2, 930.7, { nocol: 1 }],
      ['g.hywn', 'td_hedge_y', 392.3, 920.8, { nocol: 1 }], ['g.hyws', 'td_hedge_y', 392.3, 928.2, { nocol: 1 }], ['g.hyen', 'td_hedge_y', 404.7, 920.8, { nocol: 1 }],
      ['g.hyes', 'td_hedge_y', 404.7, 928.2, { nocol: 1 }], ['g.bednw', 'td_flowerbed', 394.7, 920.7], ['g.bnnw', 'td_bench_stone', 394.7, 919.4],
      ['g.bwnw', 'td_bench_stone_y', 393.4, 920.7], ['g.shnw', 'td_shrub_round', 393.5, 919.5], ['g.bedsw', 'td_flowerbed', 394.7, 928.3],
      ['g.bnsw', 'td_bench_stone', 394.7, 929.6], ['g.bwsw', 'td_bench_stone_y', 393.4, 928.3], ['g.shsw', 'td_shrub_round', 393.5, 929.5],
      ['g.bedne', 'td_flowerbed', 402.3, 920.7], ['g.bnne', 'td_bench_stone', 402.3, 919.4], ['g.bwne', 'td_bench_stone_y', 403.6, 920.7],
      ['g.shne', 'td_shrub_round', 403.5, 919.5], ['g.bedse', 'td_flowerbed', 402.3, 928.3], ['g.bnse', 'td_bench_stone', 402.3, 929.6],
      ['g.bwse', 'td_bench_stone_y', 403.6, 928.3], ['g.shse', 'td_shrub_round', 403.5, 929.5], ['g.lampx-1', 'td_lantern_double', 390.8, 924.5],
      ['g.lampy-1', 'td_lantern_double', 398.5, 916.8], ['g.lampx1', 'td_lantern_double', 406.2, 924.5], ['g.lampy1', 'td_lantern_double', 398.5, 932.2]
    ] },
    // west of King's Way, behind the conservatory
    { id: 'lute_north', rect: [386.0, 868.5, 413.0, 906.5], slots: [
      ['conservatory.r0', 'td_tree_small', 397.5, 894.0], ['conservatory.r1', 'td_tree_small_b', 407.5, 894.0], ['conservatory.r2', 'td_shrub_flowering', 402.5, 894.3], ['conservatory.sw', 'td_shrub_round', 392.7, 899.5],
      ['conservatory.se', 'td_shrub_flowering', 411.3, 902.5], ['grove', 'td_tree_small_b', 392.0, 880.0], ['grove', 'td_tree_small', 398.0, 874.0], ['grove', 'td_tree_small_b', 406.0, 884.0],
      ['grove', 'td_tree_small', 390.0, 890.0], ['grove', 'td_tree_small', 404.0, 892.0]
    ] },
    // the inn, the north homes and the rears of the Lute Lane shops
    { id: 'lute_quarter', rect: [413.0, 868.5, 474.0, 906.5], slots: [
      ['lute.f0', 'td_barrels', 423.1, 872.7], ['lute.f1', 'td_barrels', 429.9, 872.7], ['lute.f2', 'td_bench_wood', 421.2, 872.9], ['lute.f3', 'td_bench_wood', 431.8, 872.9],
      ['lute.r0', 'td_bench_wood', 425.6, 881.7], ['lute.r1', 'td_bench_wood', 431.4, 881.7], ['lute.r2', 'td_barrels', 428.5, 881.7], ['lute.r3', 'td_lantern_double', 428.5, 883.4],   // the beer garden in the angle of the L (the wing stands on x 420-424)
      ['lute.r4', 'td_tree_small', 425.0, 887.6], ['lute.r5', 'td_tree_small_b', 433.5, 883.0], ['lute.r6', 'td_bench_wood', 425.6, 884.4], ['lute.r7', 'td_bench_wood', 431.4, 884.4],
      ['lute.r8', 'td_flowerpots', 428.5, 885.2], ['home1.f0', 'td_flowerpots', 437.8, 872.8], ['home1.f1', 'td_flowerpots', 443.2, 872.8], ['home1.r0', 'td_beehives', 439.6, 886.3],
      ['home1.r1', 'td_shrub_flowering', 442.4, 885.8], ['home1.r2', 'td_tree_small_b', 443.7, 886.6], ['home2.f0', 'td_flowerpots', 449.8, 872.8], ['home2.f1', 'td_shrub_flowering', 455.2, 872.8],
      ['home2.r0', 'td_washing_line', 451.0, 886.3], ['home2.r1', 'td_barrels', 455.4, 881.5], ['home2.r2', 'td_flowerpots', 448.5, 885.5], ['home3.f0', 'td_flowerpots', 461.8, 872.8],
      ['home3.f1', 'td_planter_box', 467.2, 872.8], ['home3.r0', 'td_chicken_coop', 463.0, 882.2], ['home3.r1', 'td_hay_bales', 466.6, 881.7], ['home3.r2', 'td_firewood', 460.4, 881.6],
      ['guildhall.r0', 'td_tree_small', 451.5, 894.0], ['guildhall.r1', 'td_tree_small_b', 461.5, 894.0], ['guildhall.r2', 'td_shrub_round', 456.5, 894.4], ['guildhall.sw', 'td_shrub_flowering', 446.7, 899.5],
      ['guildhall.se', 'td_shrub_round', 465.3, 902.5], ['bowyer.r0', 'td_crates', 425.3, 892.4], ['bowyer.r1', 'td_hay_bales', 426.8, 892.3], ['bowyer.se', 'td_barrels', 431.3, 903.2],
      ['clothier.r0', 'td_washing_line', 439.5, 895.8], ['clothier.r1', 'td_barrels', 443.0, 896.4], ['clothier.sw', 'td_flowerpots', 432.7, 900.8], ['north.lamp6b', 'td_lantern', 431.0, 869.9],
      ['north.lamp8b', 'td_lantern', 459.0, 869.9], ['kings.lamp1a', 'td_lantern', 413.6, 871.0], ['kings.lamp2b', 'td_lantern', 418.9, 886.6], ['kings.lamp3a', 'td_lantern', 413.6, 897.0],
    ] },
    // Lute Lane: bowyer, clothier, guildhall fronts, healer and homes
    { id: 'lute_lane', rect: [413.0, 906.5, 474.0, 925.0], slots: [
      ['guildhall.f0', 'td_banner_blue', 452.7, 907.2], ['guildhall.f1', 'td_banner_red', 460.3, 907.2], ['guildhall.f2', 'td_planter_box', 450.0, 907.2], ['guildhall.f3', 'td_planter_box', 463.0, 907.2],
      ['guildhall.f4', 'td_lantern', 449.1, 907.5], ['guildhall.f5', 'td_lantern', 463.9, 908.0], ['bowyer.f0', 'td_bow_rack', 422.6, 907.4], ['bowyer.f1', 'td_hay_bales', 428.5, 907.4],
      ['clothier.f0', 'td_dress_form', 436.6, 907.3], ['clothier.f1', 'td_flowerpots', 442.4, 907.2], ['healer_w.f0', 'td_herb_rack', 422.5, 914.8], ['healer_w.f1', 'td_flowerbed', 428.5, 914.7],
      ['healer_w.f2', 'td_flowerpots', 420.9, 914.8], ['healer_w.r0', 'td_veg_plot', 421.3, 924.6], ['healer_w.r1', 'td_herb_rack', 419.9, 924.7], ['healer_w.r2', 'td_shrub_round', 429.1, 924.7],
      ['healer_w.se', 'td_flowerpots', 431.3, 919.9], ['home4.f0', 'td_flowerpots', 435.8, 914.8], ['home4.f1', 'td_flowerpots', 441.2, 914.8], 
      ['home5.f0', 'td_flowerpots', 447.8, 914.8], ['home5.f1', 'td_shrub_flowering', 453.2, 914.8],
      ['home5.r0', 'td_washing_line', 451.0, 924.4], ['home5.r1', 'td_barrels', 453.4, 923.5], ['home5.r2', 'td_flowerpots', 445.9, 924.6], ['home6.f0', 'td_flowerpots', 459.8, 914.8],
      ['home6.f1', 'td_planter_box', 465.2, 914.8], ['home6.r0', 'td_chicken_coop', 461.0, 924.2], ['home6.r1', 'td_hay_bales', 464.6, 923.7], ['home6.r2', 'td_firewood', 458.4, 923.6],
      ['lute.lamp3b', 'td_lantern', 419.0, 913.4], ['lute.lamp3a', 'td_lantern', 419.0, 909.6], ['lute.lamp4b', 'td_lantern', 433.0, 914.4], ['lute.lamp4a', 'td_lantern', 433.0, 909.6],
      ['lute.lamp5b', 'td_lantern', 446.5, 914.4], ['lute.lamp5a', 'td_lantern', 447.0, 909.6], ['lute.lamp6b', 'td_lantern', 460.5, 914.4], ['lute.lamp6a', 'td_lantern', 461.0, 909.6],
      ['kings.lamp4b', 'td_lantern', 418.4, 910.0], ['kings.lamp5a', 'td_lantern', 413.6, 923.0]
    ] },
    // Guild Street: joinery, tannery, forge, armoury, homes
    { id: 'guild_street', rect: [413.0, 925.0, 474.0, 961.0], slots: [
      ['joinery.f0', 'td_firewood', 422.3, 937.3], ['joinery.f1', 'td_cart_wheel', 428.7, 937.3], ['joinery.f2', 'td_firewood', 430.3, 937.5], ['joinery.r0', 'td_crates', 425.4, 927.0],
      ['joinery.r1', 'td_firewood', 422.2, 927.0], ['joinery.r2', 'td_barrels', 429.1, 926.4], ['joinery.r3', 'td_cart_wheel', 430.5, 926.2], ['joinery.sw', 'td_firewood', 418.7, 930.8],
      ['tannery.f0', 'td_hide_rack', 436.2, 937.4], ['tannery.f1', 'td_hide_rack', 442.8, 937.4], ['tannery.f2', 'td_barrels', 444.5, 937.4], ['tannery.r0', 'td_barrels', 436.4, 927.0],
      ['tannery.r1', 'td_trough', 443.1, 926.4], ['tannery.r2', 'td_rubbish', 443.3, 925.5], ['tannery.r3', 'td_hide_rack', 444.7, 926.3], ['tannery.se', 'td_barrels', 445.3, 933.2],
      ['home7.f0', 'td_flowerpots', 451.4, 939.2], ['home7.f1', 'td_flowerpots', 455.4, 939.2], ['home7.r0', 'td_beehives', 453.1, 925.3], ['home7.r1', 'td_shrub_flowering', 454.4, 926.2],
      ['home7.r2', 'td_tree_small_b', 455.7, 925.4], ['home8.f0', 'td_flowerpots', 461.4, 939.2], ['home8.f1', 'td_shrub_flowering', 467.2, 937.2], ['home8.r0', 'td_washing_line', 463.0, 925.7],
      ['home8.r1', 'td_barrels', 467.4, 928.5], ['home8.r2', 'td_flowerpots', 460.5, 926.5], ['forge.f0', 'td_weapon_rack', 422.9, 942.5], ['forge.f1', 'td_polearm_rack', 421.0, 942.5],
      ['forge.f2', 'td_barrels', 430.1, 942.7], ['forge.f3', 'td_firewood', 431.9, 942.6], ['forge.r0', 'td_firewood', 423.0, 951.6], ['forge.r1', 'td_crates', 426.5, 951.6],
      ['forge.r2', 'td_barrels', 430.0, 951.6], ['forge.r3', 'td_cart_wheel', 420.9, 951.6], ['forge.r4', 'td_firewood', 432.1, 951.8], ['forge.sw', 'td_crates', 418.7, 946.1],
      ['forge.se', 'td_sacks', 433.3, 947.9], ['armoury.f0', 'td_armor_plate', 437.6, 942.6], ['armoury.f1', 'td_shield_display', 443.4, 942.6], ['armoury.r0', 'td_crates', 438.9, 955.6],
      ['armoury.r1', 'td_barrels', 441.9, 955.6], ['armoury.r2', 'td_weapon_rack', 440.4, 955.7], ['armoury.se', 'td_polearm_rack', 445.3, 947.9], ['home9.f0', 'td_flowerpots', 449.8, 942.8],
      ['home9.f1', 'td_planter_box', 455.2, 942.8], ['home9.r2', 'td_firewood', 448.4, 951.6],
      ['home10.f0', 'td_flowerpots', 461.8, 942.8], ['home10.f1', 'td_planter_box', 467.2, 942.8], ['home10.r0', 'td_chicken_coop', 462.3, 956.2], ['home10.r1', 'td_hay_bales', 465.0, 955.7],
      ['home10.r2', 'td_firewood', 460.3, 955.6], ['guild.lamp3b', 'td_lantern', 413.5, 942.4], ['guild.lamp3a', 'td_lantern', 413.5, 937.6], ['guild.lamp5b', 'td_lantern', 438.5, 942.4],
      ['guild.lamp5a', 'td_lantern', 437.5, 937.6], ['guild.lamp6b', 'td_lantern', 450.0, 941.9], ['guild.lamp6a', 'td_lantern', 449.9, 938.7], ['guild.lamp7b', 'td_lantern', 462.0, 941.9],
      ['guild.lamp7a', 'td_lantern', 462.5, 939.0], ['kings.lamp6b', 'td_lantern', 418.9, 936.0], ['kings.lamp7a', 'td_lantern', 413.6, 949.0]
    ] },
    // Crown Office and Guild Street west
    { id: 'crown_office', rect: [386.0, 938.0, 413.0, 961.0], slots: [
      ['office.f0', 'td_planter_box', 396.7, 959.2], ['office.f1', 'td_planter_box', 404.3, 959.2], ['office.f2', 'td_notice_board', 392.7, 959.5], ['office.f3', 'td_signpost', 409.1, 959.5],
      ['office.f4', 'td_lantern_double', 411.4, 951.2], ['office.f5', 'td_lantern_double', 411.4, 955.8], ['office.r0', 'td_tree_small', 394.5, 946.0], ['office.r1', 'td_tree_small_b', 406.5, 945.8],
      ['office.r2', 'td_shrub_flowering', 398.0, 946.4], ['office.r3', 'td_shrub_round', 403.0, 946.4], ['office.sw', 'td_shrub_round', 388.7, 951.5], ['office.se', 'td_shrub_flowering', 411.3, 948.8],
      ['guild.lamp1b', 'td_lantern', 390.0, 942.4], ['guild.lamp2b', 'td_lantern', 402.0, 942.4]
    ] },
    // Crown Road: homes, the Drawbridge, the Mint
    { id: 'crown_road', rect: [405.0, 961.0, 474.0, 1010.0], slots: [
      ['drawbridge.f0', 'td_barrels', 450.7, 985.2], ['drawbridge.f1', 'td_barrels', 458.3, 985.2], ['drawbridge.f2', 'td_bench_wood', 448.8, 985.1], ['drawbridge.f3', 'td_hitching_rail', 461.5, 985.3],
      ['drawbridge.f4', 'td_trough', 459.9, 985.1], ['drawbridge.r0', 'td_bench_wood', 451.0, 972.3], ['drawbridge.r1', 'td_bench_wood', 458.0, 972.3], ['drawbridge.r2', 'td_lantern_double', 454.5, 971.4],
      ['drawbridge.r3', 'td_barrels', 454.5, 972.3], ['drawbridge.r4', 'td_tree_small', 448.0, 971.6], ['drawbridge.r5', 'td_tree_small_b', 461.0, 971.6], ['drawbridge.sw', 'td_hay_bales', 444.7, 977.5],
      ['drawbridge.se', 'td_barrels', 463.3, 980.5], ['home11.f0', 'td_flowerpots', 423.4, 989.2], ['home11.f1', 'td_shrub_flowering', 427.1, 989.0], ['home11.r0', 'td_washing_line', 424.0, 975.7],
      ['home11.r1', 'td_barrels', 427.4, 976.5], ['home11.r2', 'td_flowerpots', 420.6, 976.5], ['home12.f0', 'td_flowerpots', 433.4, 989.2], ['home12.f1', 'td_planter_box', 439.2, 985.2],
      ['home12.r0', 'td_chicken_coop', 435.0, 975.8], ['home12.r1', 'td_hay_bales', 438.6, 976.3], ['home12.r2', 'td_firewood', 432.4, 976.4], ['home13.f0', 'td_flowerpots', 421.8, 994.8],
      ['home13.f1', 'td_flowerpots', 427.2, 994.8], 
      ['home14.f0', 'td_flowerpots', 433.8, 994.8], ['home14.f1', 'td_shrub_flowering', 439.2, 994.8], ['home14.r0', 'td_firewood', 433.5, 1007.6], ['home14.r1', 'td_firewood', 435.3, 1007.7],
      ['home14.r2', 'td_sacks', 437.1, 1007.6], ['home14.r3', 'td_tree_small', 432.1, 1008.4], ['mint.f0', 'td_torch_post', 450.1, 994.7], ['mint.f1', 'td_torch_post', 456.9, 994.7],
      ['mint.f2', 'td_weapon_rack', 447.5, 994.7], ['mint.f3', 'td_polearm_rack', 459.5, 994.7], ['mint.r0', 'td_crates', 451.0, 1005.7], ['mint.r1', 'td_sacks', 456.0, 1005.7],
      ['mint.r2', 'td_handcart', 453.5, 1006.2], ['mint.r3', 'td_barrels', 459.0, 1005.7], ['mint.se', 'td_crates', 461.3, 1001.2], ['crown.lamp3b', 'td_lantern_double', 413.0, 992.9],
      ['crown.lamp3a', 'td_lantern_double', 413.0, 987.1], ['crown.lamp6b', 'td_lantern_double', 449.0, 992.9], ['crown.lamp6a', 'td_lantern_double', 449.0, 987.1], ['crown.lamp7b', 'td_lantern_double', 461.0, 992.9],
      ['crown.lamp7a', 'td_lantern_double', 461.0, 987.1], ['crown.tree0', 'td_tree_planter', 407.0, 993.5], ['crown.tree1', 'td_tree_planter', 407.0, 986.5], ['crown.tree2', 'td_tree_planter', 418.0, 993.5],
      ['crown.tree3', 'td_tree_planter', 420.0, 986.5], ['crown.tree4', 'td_tree_planter', 431.0, 993.5], ['crown.tree5', 'td_tree_planter', 431.0, 986.5], ['crown.tree6', 'td_tree_planter', 443.0, 993.5],
      ['crown.tree7', 'td_tree_planter', 443.0, 986.5], ['crown.tree8', 'td_tree_planter', 455.5, 993.5], ['crown.tree10', 'td_tree_planter', 467.0, 993.5], ['crown.tree11', 'td_tree_planter', 468.0, 986.5],
      ['kings.lamp8b', 'td_lantern', 418.9, 962.0], ['kings.lamp9a', 'td_lantern', 413.1, 975.0], ['kings.lamp10b', 'td_lantern', 419.9, 987.5], ['kings.lamp11a', 'td_lantern', 413.1, 1001.0],
    ] },
    // North Road frontage and the Lantern Gate
    { id: 'east_north', rect: [507.0, 868.5, 640.0, 893.0], slots: [
      ['lantern.f0', 'td_barrels', 559.7, 870.8], ['lantern.f1', 'td_barrels', 567.3, 870.8], ['lantern.f2', 'td_bench_wood', 557.7, 870.9], ['lantern.f3', 'td_bench_wood', 569.3, 870.9],
      ['lantern.r0', 'td_bench_wood', 560.0, 881.7], ['lantern.r1', 'td_bench_wood', 567.0, 881.7], ['lantern.r2', 'td_barrels', 563.5, 881.7], ['lantern.r3', 'td_lantern_double', 563.5, 883.4],
      ['lantern.r4', 'td_tree_small', 556.9, 882.6], ['lantern.r5', 'td_tree_small_b', 570.1, 883.0], ['lantern.r6', 'td_flowerpots', 563.5, 885.0], ['lantern.sw', 'td_hay_bales', 554.7, 874.8],
      ['home20.f0', 'td_flowerpots', 513.8, 872.8], ['home20.f1', 'td_shrub_flowering', 519.2, 872.8], 
      ['home21.f0', 'td_flowerpots', 525.8, 872.8], ['home21.f1', 'td_planter_box', 531.2, 872.8], ['home21.r0', 'td_chicken_coop', 526.3, 886.2],
      ['home21.r1', 'td_hay_bales', 529.0, 885.7], ['home21.r2', 'td_firewood', 524.3, 885.6], ['home22.f0', 'td_flowerpots', 537.8, 872.8], ['home22.f1', 'td_flowerpots', 543.2, 872.8],
      ['home22.r0', 'td_beehives', 538.7, 886.3], ['home22.r1', 'td_shrub_flowering', 541.4, 885.8], ['home22.r2', 'td_tree_small_b', 542.7, 886.6], ['home23.f0', 'td_flowerpots', 577.8, 872.8],
      ['home23.f1', 'td_shrub_flowering', 583.2, 872.8], ['home23.r0', 'td_firewood', 578.0, 881.6], ['home23.r1', 'td_firewood', 580.4, 881.7], ['home23.r2', 'td_sacks', 582.8, 881.6],
      ['home23.r3', 'td_tree_small', 576.2, 882.4], ['home24.f0', 'td_flowerpots', 591.8, 872.8], ['home24.f1', 'td_planter_box', 597.2, 872.8], ['home24.r0', 'td_veg_plot', 594.0, 886.2],
      ['home24.r1', 'td_firewood', 591.6, 885.5], ['home24.r2', 'td_shrub_round', 596.5, 885.7], ['home25.f0', 'td_flowerpots', 613.8, 872.8], ['home25.f1', 'td_flowerpots', 619.2, 872.8],
      ['home25.r0', 'td_veg_plot', 613.8, 882.2], ['home25.r1', 'td_veg_plot', 618.4, 882.2], ['north.lamp12b', 'td_lantern', 514.5, 869.9], ['north.lamp14b', 'td_lantern', 533.0, 869.9],
      ['north.lamp16b', 'td_lantern', 561.0, 869.9], ['north.lamp18b', 'td_lantern', 589.0, 869.9]
    ] },
    // Orchard Lane homes
    { id: 'east_orchard', rect: [507.0, 893.0, 548.5, 912.0], slots: [
      ['home26.f0', 'td_flowerpots', 513.8, 896.8], ['home26.f1', 'td_shrub_flowering', 519.2, 896.8], ['home26.r0', 'td_washing_line', 517.0, 910.3], ['home26.r1', 'td_barrels', 519.5, 909.5],
      ['home26.r2', 'td_flowerpots', 512.6, 905.5], ['home27.f0', 'td_flowerpots', 525.8, 896.8], ['home27.f1', 'td_planter_box', 531.2, 896.8], ['home27.r0', 'td_chicken_coop', 526.3, 910.2],
      ['home27.r1', 'td_hay_bales', 529.0, 909.7], ['home27.r2', 'td_firewood', 524.3, 909.6], ['home28.f0', 'td_flowerpots', 537.8, 896.8], ['home28.f1', 'td_flowerpots', 543.2, 896.8],
      ['home28.r0', 'td_beehives', 538.7, 910.3], ['home28.r1', 'td_shrub_flowering', 541.4, 909.8], ['home28.r2', 'td_tree_small_b', 542.7, 910.6], ['orchard.lamp2b', 'td_lantern', 524.0, 896.3],
    ] },
    // Gazebo Garden
    { id: 'gazebo_garden', rect: [554.0, 895.0, 606.0, 944.0], slots: [
      ['corner_tree0', 'td_tree_small', 559.5, 903.0], ['corner_bench0', 'td_bench_wood', 561.9, 904.2], ['corner_bed0', 'td_flowerbed', 560.7, 906.4],
      ['corner_tree1', 'td_tree_blossom', 600.5, 903.0], ['corner_bed1', 'td_flowerbed', 598.3, 906.4], ['corner_tree2', 'td_tree_small', 559.5, 939.5],
      ['corner_bench2', 'td_bench_wood', 561.9, 938.3], ['corner_bed2', 'td_flowerbed', 561.7, 936.1], ['corner_tree3', 'td_tree_blossom', 600.5, 939.5],
      ['corner_bench3', 'td_bench_wood', 598.1, 938.3], ['corner_bed3', 'td_flowerbed', 598.3, 936.1], ['edge0', 'td_shrub_flowering', 587.5, 905.5],
      ['edge3', 'td_shrub_flowering', 602.0, 914.5], ['edge4', 'td_shrub_round', 570.5, 899.5], ['edge5', 'td_flowerbed', 570.5, 941.0],
      ['edge6', 'td_shrub_flowering', 586.0, 934.5], ['edge7', 'td_shrub_round', 556.0, 925.5], ['ring3', 'td_tree_small_b', 575.8, 927.0],
      ['ring4', 'td_shrub_round', 571.2, 928.1], ['ring6', 'td_tree_small', 562.3, 925.4], ['ring7', 'td_shrub_flowering', 559.1, 921.9],
      ['ring9', 'td_tree_small_b', 557.0, 912.8], ['ring10', 'td_shrub_round', 558.4, 908.3], ['ring12', 'td_tree_small', 565.2, 902.0],
      ['ring13', 'td_shrub_flowering', 569.8, 900.9], ['ring15', 'td_tree_small_b', 578.7, 903.6], ['ring16', 'td_shrub_round', 581.9, 907.1],
      ['orchard.lamp6b', 'td_lantern', 578.0, 896.3], ['f.hxnw', 'td_hedge_x', 566.8, 908.3, { nocol: 1 }], ['f.hxne', 'td_hedge_x', 574.2, 908.3, { nocol: 1 }],
      ['f.hxsw', 'td_hedge_x', 566.8, 920.7, { nocol: 1 }], ['f.hxse', 'td_hedge_x', 574.2, 920.7, { nocol: 1 }], ['f.hywn', 'td_hedge_y', 564.3, 910.8, { nocol: 1 }],
      ['f.hyws', 'td_hedge_y', 564.3, 918.2, { nocol: 1 }], ['f.hyen', 'td_hedge_y', 576.7, 910.8, { nocol: 1 }], ['f.hyes', 'td_hedge_y', 576.7, 918.2, { nocol: 1 }],
      ['f.bednw', 'td_flowerbed', 566.7, 910.7], ['f.bnnw', 'td_bench_stone', 566.7, 909.4], ['f.bwnw', 'td_bench_stone_y', 565.4, 910.7],
      ['f.shnw', 'td_shrub_round', 565.5, 909.5], ['f.bedsw', 'td_flowerbed', 566.7, 918.3], ['f.bnsw', 'td_bench_stone', 566.7, 919.6],
      ['f.bwsw', 'td_bench_stone_y', 565.4, 918.3], ['f.shsw', 'td_shrub_round', 565.5, 919.5], ['f.bedne', 'td_flowerbed', 574.3, 910.7],
      ['f.bnne', 'td_bench_stone', 574.3, 909.4], ['f.bwne', 'td_bench_stone_y', 575.6, 910.7], ['f.shne', 'td_shrub_round', 575.5, 909.5],
      ['f.bedse', 'td_flowerbed', 574.3, 918.3], ['f.bnse', 'td_bench_stone', 574.3, 919.6], ['f.bwse', 'td_bench_stone_y', 575.6, 918.3],
      ['f.shse', 'td_shrub_round', 575.5, 919.5], ['f.lampx-1', 'td_lantern_double', 562.8, 914.5], ['f.lampy-1', 'td_lantern_double', 570.5, 906.8],
      ['f.lampx1', 'td_lantern_double', 578.2, 914.5], ['f.lampy1', 'td_lantern_double', 570.5, 922.2]
    ] },
    // Lamplighter Lane homes
    { id: 'east_lamp', rect: [507.0, 944.0, 548.5, 977.0], slots: [
      ['home29.f0', 'td_flowerpots', 515.3, 961.2], ['home29.f1', 'td_shrub_flowering', 519.4, 961.2], ['home29.r0', 'td_washing_line', 516.0, 947.7], ['home29.r1', 'td_barrels', 519.4, 948.5],
      ['home29.r2', 'td_flowerpots', 512.6, 948.5], ['home30.f0', 'td_flowerpots', 525.3, 963.2], ['home30.f1', 'td_planter_box', 531.2, 959.2], ['home30.r0', 'td_chicken_coop', 527.0, 947.8],
      ['home30.r1', 'td_hay_bales', 530.6, 948.3], ['home30.r2', 'td_firewood', 524.4, 948.4], ['home31.f0', 'td_flowerpots', 537.8, 959.2], ['home31.f1', 'td_flowerpots', 543.2, 959.2],
      ['home31.r0', 'td_beehives', 538.2, 947.7], ['home31.r1', 'td_shrub_flowering', 541.9, 948.2], ['home31.r2', 'td_tree_small_b', 543.6, 947.4], ['lamp.lamp1a', 'td_lantern', 511.0, 959.7],
      ['lamp.lamp2b', 'td_lantern', 523.0, 964.3], ['lamp.lamp3a', 'td_lantern', 535.0, 959.7], ['lamp.lamp4b', 'td_lantern', 546.5, 964.3], ['needle.r0', 'td_washing_line', 511.3, 971.8],
      ['needle.r1', 'td_flowerpots', 515.1, 976.3]
    ] },
    // Temple Street west of Bell Street
    { id: 'east_temple_street', rect: [498.0, 977.0, 548.5, 1008.0], slots: [
      ['needle.f0', 'td_dress_form', 508.6, 987.3], ['needle.f1', 'td_flowerpots', 514.4, 987.2], ['needle.se', 'td_shrub_round', 517.3, 983.2], ['home32.f0', 'td_flowerpots', 523.3, 989.2],
      ['home32.f1', 'td_shrub_flowering', 527.1, 989.0], ['home32.r0', 'td_washing_line', 529.2, 979.1], ['home32.r1', 'td_barrels', 529.1, 977.5], ['home32.r2', 'td_flowerpots', 520.6, 978.5],
      ['home33.f0', 'td_flowerpots', 533.2, 989.2], ['home33.f1', 'td_planter_box', 539.2, 987.2], ['home33.r0', 'td_chicken_coop', 535.0, 977.8], ['home33.r1', 'td_hay_bales', 538.6, 978.3],
      ['home33.r2', 'td_firewood', 532.4, 978.4], ['spire.f0', 'td_herb_rack', 508.5, 992.8], ['spire.f1', 'td_lantern_double', 514.5, 992.7], ['spire.r0', 'td_tree_small', 509.6, 1007.6],
      ['spire.r1', 'td_shrub_flowering', 512.8, 1007.6], ['spire.r2', 'td_flowerbed', 511.0, 1007.7], ['spire.sw', 'td_shrub_round', 504.7, 996.8], ['mortar.f0', 'td_herb_rack', 521.7, 992.8],
      ['mortar.f1', 'td_barrels', 527.3, 992.8], ['mortar.r0', 'td_veg_plot', 524.4, 1006.2], ['mortar.r1', 'td_herb_rack', 526.6, 1005.7], ['mortar.se', 'td_flowerpots', 529.3, 997.9],
      ['mercy.f0', 'td_flowerbed', 535.2, 992.7], ['mercy.f1', 'td_flowerbed', 541.8, 992.7], ['mercy.f2', 'td_bench_wood', 533.1, 992.9], ['mercy.f3', 'td_herb_rack', 543.9, 992.8],
      ['mercy.r0', 'td_veg_plot', 536.0, 1004.2], ['mercy.r1', 'td_veg_plot', 541.0, 1004.2], ['mercy.r2', 'td_shrub_round', 544.3, 1003.8], ['mercy.sw', 'td_flowerpots', 530.7, 996.8],
      ['temple.lamp2b', 'td_lantern', 509.5, 992.9], ['temple.lamp2a', 'td_lantern', 509.5, 987.1], ['temple.lamp3b', 'td_lantern', 520.5, 992.9], ['temple.lamp3a', 'td_lantern', 520.5, 987.1],
      ['temple.lamp4b', 'td_lantern', 532.0, 992.9], ['temple.lamp4a', 'td_lantern', 531.3, 987.1], ['temple.lamp5b', 'td_lantern', 545.0, 992.9], ['temple.lamp5a', 'td_lantern', 545.0, 987.1],
      ['bell.lamp11a', 'td_lantern', 545.4, 1001.0]
    ] },
    // the Hall of Lanterns and its approach
    { id: 'east_temple', rect: [549.5, 962.0, 606.0, 1008.0], slots: [
      ['temple.f0', 'td_brazier', 563.9, 987.0], ['temple.f1', 'td_brazier', 571.1, 987.0], ['temple.f2', 'td_lantern_double', 561.3, 987.1], ['temple.f3', 'td_lantern_double', 573.7, 987.1],
      ['temple.f4', 'td_flowerbed', 559.1, 987.1], ['temple.f5', 'td_flowerbed', 575.9, 987.1], ['temple.f6', 'td_tree_planter', 557.1, 987.2], ['temple.f7', 'td_tree_planter', 577.9, 987.2],
      ['temple.r0', 'td_tree_cypress', 559.5, 964.0], ['temple.r1', 'td_tree_cypress', 564.5, 964.0], ['temple.r2', 'td_tree_cypress', 570.5, 964.0], ['temple.r3', 'td_tree_cypress', 575.5, 964.0],
      ['temple.r4', 'td_bench_stone', 562.0, 963.6], ['temple.r5', 'td_bench_stone', 573.0, 963.6], ['home34.f0', 'td_flowerpots', 585.8, 987.2], ['home34.f1', 'td_planter_box', 591.2, 987.2],
      ['home34.r0', 'td_veg_plot', 588.0, 973.8], ['home34.r1', 'td_firewood', 585.6, 974.5], ['home34.r2', 'td_shrub_round', 590.5, 974.3], ['eastward.f0', 'td_torch_post', 560.0, 992.7],
      ['eastward.f1', 'td_torch_post', 567.0, 992.7], ['eastward.f2', 'td_weapon_rack', 557.9, 992.7], ['eastward.f3', 'td_stocks', 569.3, 992.6], ['eastward.f4', 'td_notice_board', 570.9, 992.8],
      ['eastward.r0', 'td_hay_bales', 560.5, 1003.8], ['eastward.r1', 'td_hay_bales', 563.5, 1003.8], ['eastward.r2', 'td_crates', 567.0, 1003.7], ['eastward.r3', 'td_weapon_rack', 569.5, 1003.7],
      ['eastward.sw', 'td_barrels', 554.7, 996.8], ['home36.f0', 'td_flowerpots', 577.8, 992.8], ['home36.f1', 'td_planter_box', 583.2, 992.8], ['home36.r0', 'td_chicken_coop', 579.0, 1002.2],
      ['home36.r1', 'td_hay_bales', 582.6, 1001.7], ['home36.r2', 'td_firewood', 576.4, 1001.6], ['home37.f0', 'td_flowerpots', 591.8, 992.8], ['home37.f1', 'td_flowerpots', 597.2, 992.8],
      ['home37.r0', 'td_beehives', 592.2, 1002.3], ['home37.r1', 'td_shrub_flowering', 595.9, 1001.8], ['home37.r2', 'td_tree_small_b', 597.6, 1002.6], ['temple.lamp6b', 'td_lantern_double', 556.5, 992.9],
      ['temple.lamp6a', 'td_lantern_double', 556.0, 987.1], ['temple.lamp7b', 'td_lantern_double', 568.0, 992.9], ['temple.lamp7a', 'td_lantern_double', 569.5, 987.1], ['temple.lamp8a', 'td_lantern_double', 581.0, 987.1],
      ['temple.lamp9b', 'td_lantern_double', 592.5, 992.9], ['temple.lamp9a', 'td_lantern_double', 593.0, 987.1], ['temple.lamp10b', 'td_lantern_double', 604.5, 992.9], ['temple.lamp10a', 'td_lantern_double', 604.5, 987.6],
      ['bell.lamp8b', 'td_lantern', 550.6, 963.0], ['bell.lamp10b', 'td_lantern', 550.6, 987.5]
    ] },
    // East Lane homes
    { id: 'east_lane', rect: [606.5, 962.0, 622.0, 1003.0], slots: [
      ['home35.f0', 'td_flowerpots', 614.8, 987.2], ['home35.f1', 'td_shrub_flowering', 620.2, 987.2], ['home35.r0', 'td_washing_line', 617.0, 975.7], ['home35.r1', 'td_barrels', 620.4, 976.5],
      ['home35.r2', 'td_flowerpots', 613.6, 976.5], ['home38.f0', 'td_flowerpots', 613.8, 992.8], ['home38.f1', 'td_flowerpots', 619.2, 992.8], ['home38.r0', 'td_beehives', 612.1, 1002.5],
      ['home38.r1', 'td_shrub_flowering', 620.1, 1002.6], ['home38.r2', 'td_tree_small_b', 621.1, 1002.7], ['eastlane.lamp8b', 'td_lantern', 608.4, 962.5], ['eastlane.lamp10b', 'td_lantern', 608.4, 987.5],
    ] },
    // East Gate rest bay
    { id: 'east_gate', rect: [622.0, 981.0, 641.0, 1001.0], slots: [
      ['lamp_nw', 'td_lantern_double', 625.2, 985.7], ['lamp_ne', 'td_lantern_double', 635.8, 986.2], ['sign_bank', 'td_signpost', 628.6, 984.8], ['sign_gate', 'td_signpost', 633.0, 985.8],
      ['sign_road', 'td_signpost', 639.4, 985.6], ['bench_2', 'td_bench_wood', 634.4, 994.5], ['lamp_sw', 'td_lantern', 624.9, 994.5], ['lamp_se', 'td_lantern', 636.4, 994.5],
      ['tree_1', 'td_tree_small', 626.0, 998.4], ['tree_2', 'td_tree_small_b', 631.0, 999.6], ['tree_3', 'td_tree_small', 636.0, 998.2], ['tree_4', 'td_tree_blossom', 640.0, 997.4],
      ['trough', 'td_trough', 633.6, 996.9], ['rail', 'td_hitching_rail', 638.2, 996.8], ['bench_3', 'td_bench_wood', 628.6, 997.0], ['lamp_bay', 'td_lantern', 631.2, 997.0],
      ['bed_1', 'td_flowerbed', 627.4, 1000.4], ['bed_2', 'td_flowerbed', 635.0, 1000.4], ['tree_5', 'td_tree_small', 627.0, 983.2], ['tree_6', 'td_tree_small_b', 633.5, 982.6],
      ['shrub_1', 'td_shrub_round', 630.2, 983.6], ['shrub_2', 'td_shrub_flowering', 638.4, 983.8]
    ] },
    // Trading House and the East Row homes
    { id: 'east_row_w', rect: [498.0, 1027.0, 548.5, 1066.0], slots: [
      ['tradehouse.f0', 'td_crates', 509.7, 1045.0], ['tradehouse.f1', 'td_barrels', 517.3, 1045.0], ['tradehouse.r0', 'td_crates', 510.5, 1032.4], ['tradehouse.r1', 'td_sacks', 513.5, 1032.4],
      ['tradehouse.r2', 'td_barrels', 516.5, 1032.4], ['tradehouse.r3', 'td_handcart', 519.3, 1032.0], ['tradehouse.sw', 'td_sacks', 504.7, 1037.5], ['tradehouse.se', 'td_crates', 521.3, 1040.5],
      ['home39.f0', 'td_flowerpots', 525.8, 1045.2], ['home39.f1', 'td_flowerpots', 531.2, 1045.2], ['home39.r0', 'td_beehives', 527.7, 1031.7], ['home39.r1', 'td_shrub_flowering', 530.4, 1032.2],
      ['home39.r2', 'td_tree_small_b', 531.7, 1031.4], ['home40.f0', 'td_flowerpots', 537.8, 1045.2], ['home40.f1', 'td_shrub_flowering', 543.2, 1045.2], ['home40.r0', 'td_washing_line', 540.0, 1033.7],
      ['home40.r1', 'td_barrels', 543.4, 1034.5], ['home40.r2', 'td_flowerpots', 536.6, 1034.5], ['home42.f0', 'td_flowerpots', 507.8, 1052.8], ['home42.f1', 'td_shrub_flowering', 513.2, 1052.8],
      ['home42.r3', 'td_tree_small', 506.2, 1062.4],
      ['home43.f0', 'td_flowerpots', 519.8, 1052.8], ['home43.f1', 'td_planter_box', 525.2, 1052.8], 
      ['home44.f0', 'td_flowerpots', 531.8, 1052.8], ['home44.f1', 'td_flowerpots', 537.2, 1052.8], ['home44.r0', 'td_veg_plot', 532.2, 1065.6],
      ['home44.r1', 'td_veg_plot', 535.7, 1065.6], ['eastrow.lamp1b', 'td_lantern', 499.0, 1051.4], ['eastrow.lamp1a', 'td_lantern', 499.0, 1043.1], ['eastrow.lamp3a', 'td_lantern', 523.0, 1044.1],
      ['eastrow.lamp4a', 'td_lantern', 535.0, 1044.1], ['eastrow.lamp5b', 'td_lantern', 546.5, 1051.9], ['eastrow.lamp5a', 'td_lantern', 546.5, 1044.1], ['bell.lamp13a', 'td_lantern', 545.4, 1027.5],
      ['bell.lamp15a', 'td_lantern', 545.4, 1053.0]
    ] },
    // homes east of the bank
    { id: 'east_row_e', rect: [586.0, 1026.0, 622.0, 1051.0], slots: [
      ['home41.f0', 'td_flowerpots', 589.8, 1045.2], ['home41.f1', 'td_shrub_flowering', 595.2, 1045.2], ['home41.r0', 'td_washing_line', 592.0, 1033.7], ['home41.r1', 'td_barrels', 595.4, 1034.5],
      ['home41.r2', 'td_flowerpots', 588.6, 1034.5], ['home45.f0', 'td_flowerpots', 613.8, 1045.2], ['home45.f1', 'td_planter_box', 619.2, 1045.2], ['home45.r0', 'td_chicken_coop', 615.0, 1033.8],
      ['home45.r1', 'td_hay_bales', 618.6, 1034.3], ['home45.r2', 'td_firewood', 612.4, 1034.4], ['eastlane.lamp13a', 'td_lantern', 603.6, 1027.0], ['eastlane.lamp14b', 'td_lantern', 608.4, 1040.0],
    ] },
    /* stage4:end */
    /* stage6:begin */
    // the West Gate yard: the King's Mews forecourt north of the road, the travellers' camp south of it, the gate's lamps and board
    { id: 'west_gate_yard', rect: [268, 1086, 308, 1124], slots: [
      ['mews.hay_wagon', 'td_hay_wagon', 284.5, 1104.5], ['mews.hay_bales', 'td_hay_bales', 300.5, 1100.5], ['mews.rail_e', 'td_hitching_rail', 294.5, 1107.0],
      ['mews.rail_w', 'td_hitching_rail', 281.5, 1107.0], ['mews.trough', 'td_trough', 289.0, 1104.5], ['mews.sacks', 'td_sacks', 280.6, 1100.4], ['mews.firewood', 'td_firewood', 301.4, 1097.6],
      ['mews.lamp_w', 'td_lantern', 282.0, 1101.0], ['mews.lamp_e', 'td_lantern', 297.0, 1101.0], ['mews.planter', 'td_planter_box', 289.0, 1102.0],
      ['gate.lamp_n', 'td_lantern', 303.6, 1108.4], ['gate.lamp_s', 'td_lantern', 303.6, 1116.6], ['gate.banner_n', 'td_banner_red', 305.0, 1107.5], ['gate.banner_s', 'td_banner_red', 306.0, 1117.5],
      ['gate.board', 'td_notice_board', 298.5, 1107.0], ['gate.stocks', 'td_stocks', 298.6, 1116.4],
      ['camp.handcart', 'td_handcart', 281.6, 1118.4], ['camp.barrels', 'td_barrels', 284.0, 1119.0], ['camp.crates', 'td_crates', 276.6, 1117.6], ['camp.brazier', 'td_brazier', 279.4, 1120.4],
      ['camp.bench', 'td_bench_wood', 277.6, 1115.8], ['camp.hay', 'td_hay_bales', 288.4, 1118.6], ['camp.wheel', 'td_cart_wheel', 291.6, 1119.4], ['camp.trough', 'td_trough', 294.0, 1118.6],
      ['camp.tree', 'td_tree_small', 273.4, 1114.4], ['camp.tree2', 'td_tree_small_b', 272.4, 1108.0], ['road.lamp_w', 'td_lantern', 274.0, 1110.0]
    ] },
    // the King's Mine forge yard: the forge and smith on the west, the ore stacks and carts in the middle, the foreman's side on the east
    { id: 'mine_yard', rect: [554, 849, 597, 862], slots: [
      ['forge.firewood_a', 'td_firewood', 563.0, 851.5], ['forge.firewood_b', 'td_firewood', 565.5, 850.5], ['forge.water', 'td_barrels', 564.6, 859.0], ['forge.trough', 'td_trough', 569.4, 859.6],
      ['forge.rack', 'td_weapon_rack', 571.0, 852.0], ['forge.brazier', 'td_brazier', 573.6, 853.4], ['forge.slag', 'td_rubbish', 558.0, 853.4], ['forge.bench', 'td_bench_wood', 561.6, 860.2],
      ['ore.crates_a', 'td_crates', 576.0, 858.8], ['ore.sacks_a', 'td_sacks', 577.8, 859.0], ['ore.cart_a', 'td_handcart', 581.6, 857.6], ['ore.cart_b', 'td_handcart', 584.6, 853.6],
      ['ore.crates_b', 'td_crates', 580.2, 852.2], ['ore.wheel', 'td_cart_wheel', 583.0, 860.4], ['ore.hay', 'td_hay_bales', 559.6, 857.4],
      ['road.lamp_w', 'td_lantern', 588.6, 852.6], ['road.lamp_e', 'td_lantern', 593.4, 852.6], ['yard.board', 'td_notice_board', 586.2, 850.6], ['yard.torch', 'td_torch_post', 575.0, 850.4],
      ['foreman.barrels', 'td_barrels', 595.4, 858.6], ['foreman.sacks', 'td_sacks', 594.0, 859.4], ['foreman.lamp', 'td_lantern', 596.0, 853.8]
    ] },
    /* stage6:end */
  ] };
TD.free = tdFree; TD.AUTH = TD_AUTHORED;   // for the smoke tests and slot placement tools
function tdZoneAt(x, y) { for (const z of TD.zones) { const [x0, y0, x1, y1] = z.rect; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return z; } return null; }
function* tdAuthored(town) {
  for (const z of TD_AUTHORED[town] || []) {
    yield;
    for (const [slot, id, x, y, o] of z.slots) { const w0 = Object.assign({}, TD.why), p = tdPut(id, x, y, Object.assign({ town, road: 1, authored: 1 }, o));
      const why = p ? null : !tdHas(id) ? 'noart' : Object.keys(TD.why).find(k => (TD.why[k] || 0) !== (w0[k] || 0)) || '?';
      TD.authored.push({ zone: z.id, slot, id, x, y, placed: !!p, why }); }
    TD.zones.push(z); }   // closed to the automatic passes only after its own slots are in
}
/* the old canvas stand-ins (owner, 2026-11-29: "remove placeholders like this well or signs") are redrawn with the kit:
   every placed landmark keeps its spot, collider and save meaning; only its picture changes */
const TD_SWAP = { well: 'td_well', bench: 'td_bench_wood', noticeboard: 'td_notice_board', trough: 'td_trough', hay: 'td_hay_bales', crates: 'td_crates', sacks: 'td_sacks',
  cartwheel: 'td_cart_wheel', laundry: 'td_washing_line', hide_frame: 'td_hide_rack', hides: 'td_hide_rack', casks: 'td_cask_rack', armour_stand: 'td_armor_plate', block: 'td_butcher_block',
  hitch: 'td_hitching_rail', lamps: 'td_candelabra', wagon: 'td_hay_wagon', rack: 'td_weapon_rack', sign: 'td_signpost', butt: 'td_barrels', ab_banner: 'td_banner_red', bigtree: ['tree_woak_a', 'tree_noak_a', 'tree_wbeech', 'tree_noak_c', 'tree_woak_b', 'tree_nash_a'],
  awning: ['td_stall_produce', 'td_stall_cloth', 'td_stall_bread', 'td_stall_pottery', 'td_stall_fish', 'td_stall_meat'], stall: ['td_hay_bales', 'td_hitching_rail', 'td_trough'] };   // a horse's box in a stable, not a market stall
function tdSwap() {
  for (const a of PIECES.values()) for (const p of a) { const w = p.lm && TD_SWAP[p.lm]; if (!w) continue;
    const id = Array.isArray(w) ? w[hash(Math.round(p.x * 4), Math.round(p.y * 4)) % w.length] : w; if (!tdHas(id)) continue;
    p.draw = (g, q) => envDraw(g, id, q.x, q.y); TD.swapped = (TD.swapped || 0) + 1; }
}
function* townDecor() {   // in steps (genWorldSteps, src/game.js)
  if (TD_OFF || !tdHas('td_lantern')) return;
  tdSwap();
  // the town's own landmarks keep a clear ring (gazebos, towers, wagons, stalls ... and every kit prop already placed)
  for (const a of PIECES.values()) for (const p of a) if (p.lm || (ENV_COL[p.id] && !/^(wall_|corner_|door|post_|gate_|fence_)/.test(p.id))) TD.pts.push([p.x, p.y, /^ab_|gazebo|bandstand|tower|tent|boat|ferry|portal|dome|keep|crypt/.test(p.lm || '') ? 2.6 : .8]);
  // ground that must stay clear: moongates, shrines, named anchors and walk points, signposts, crafting stations
  if (typeof ANN !== 'undefined') { for (const g of ANN.gates) TD.keep.push([g.x, g.y, 5]); for (const a of ANN.anchorList) TD.keep.push([a.x, a.y, 1.5]); for (const s of ANN.signs) TD.keep.push([s.x, s.y, 1.2]); }
  // the towns' named walks (the routes their smoke tests time) stay open along their whole length
  for (const plan of [typeof AB_PLAN !== 'undefined' && AB_PLAN]) for (const w of (plan && plan.walks) || []) {
    const pts = w.pts || []; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let k = 0; k <= n; k++) TD.keep.push([ax + (bx - ax) * k / Math.max(1, n), ay + (by - ay) * k / Math.max(1, n), 1.1]); } }
  for (const s of SHRINES) TD.keep.push([s.x + .5, s.y + .5, 3]); for (const s of STATIONS) TD.keep.push([s.x + .5, s.y + .5, 2]);
  const zones = [];
  const ids = new Set((typeof ANN !== 'undefined' ? ANN.towns : []).map(t => t.id));
  if (typeof ANN !== 'undefined') for (const z of ANN.zones) if (ids.has(z.id) || z.id === 'abeerdoom') zones.push(z);
  if (typeof AB_PLAN !== 'undefined' && !zones.some(z => z.id === 'abeerdoom')) { const [x0, y0, x1, y1] = AB_PLAN.box; zones.push({ id: 'abeerdoom', x0, y0, x1, y1 }); }
  if (typeof ZONES !== 'undefined' && ZONES.quay) zones.push(Object.assign({ id: 'quay' }, ZONES.quay));
  for (const z of zones) { yield; yield* tdAuthored(z.id); }
  if (TD_DEBUG && TD.authored.length && typeof console !== 'undefined') { console.info('[decor] authored slots: ' + TD.authored.filter(a => a.placed).length + ' of ' + TD.authored.length + ' placed'); console.table(TD.authored); }
  yield;
  for (const z of zones) for (const [id, x, y, o] of (TD_SETS[z.id] || [])) tdPut(id, x, y, Object.assign({ town: z.id }, o));
  for (const z of zones) { const dens = TD_DENSITY[z.id] !== undefined ? TD_DENSITY[z.id] : .5; yield; tdInside(z); yield; tdWalls(z, dens); yield; yield* tdStreets(z, dens); yield; yield* tdParks(z, dens); yield; tdPlazas(z, dens); }
}
