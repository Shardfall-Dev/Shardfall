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
function tdDoorNear(x, y, r) { for (const B of KBUILD) { const d = B.door; if (!d) continue; const fy = d.side === 'S' ? d.y + 1.5 : d.y - 1.5; if (Math.abs(x - (d.x + .5)) < 1.6 + r && Math.abs(y - fy) < 2.6 + r) return true; } return false; }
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

function tdStreets(z, dens) {
  const near = (x, y, t) => tAt(x + 1, y) === t || tAt(x - 1, y) === t || tAt(x, y + 1) === t || tAt(x, y - 1) === t;
  let lastLamp = [], lastSet = [];
  const far = (list, x, y, d) => list.every(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) >= d);
  if (!TD_GROUND) TD_GROUND = new Set([T.G, T.DI, T.HB]);
  for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) {
    const t = tAt(x, y); if (!TD_GROUND.has(t) || !near(x, y, T.RD)) continue;
    const h = hash(x * 7 + 3, y * 13 + 5);
    if (far(lastLamp, x, y, 11) && (h & 7) < 3 && ![1, 2, 3, 4, 5, 6].some(d => [[d, 0], [-d, 0], [0, d], [0, -d]].some(([dx, dy]) => tAt(x + dx, y + dy) === T.LP))) {
      if (tdPut((h >>> 4) % 5 ? 'td_lantern' : 'td_lantern_double', x + .5, y + .5, { town: z.id, nocol: 1 })) { lastLamp.push([x, y]); continue; } }
    if ((h % 1000) / 1000 < .3 * dens && far(lastSet, x, y, 3)) {
      const id = tdPick(TD_STREET, h >>> 8);
      if (tdPut(id, x + .5, y + .5, { town: z.id, nocol: 1 })) lastSet.push([x, y]); } }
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
function tdParks(z, dens) {
  const open = (x, y) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (tAt(x + dx, y + dy) !== T.G) return false; return !tdInB(x, y, 3); };
  for (let y = z.y0 + 4; y <= z.y1 - 4; y += 9) for (let x = z.x0 + 4; x <= z.x1 - 4; x += 9) {
    const h = hash(x * 3 + 17, y * 5 + 23); if ((h % 1000) / 1000 > .55 * dens || !open(x, y)) continue;
    const fl = (h >>> 5) & 1 ? -1 : 1; for (const [id, dx, dy] of TD_PARKS[(h >>> 10) % TD_PARKS.length]) tdPut(id, x + .5 + dx * fl, y + .5 + dy, { town: z.id }); }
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
function tdKind(B) { const s = (B.role || '') + ' ' + (B.kind || '') + ' ' + (B.id || ''); if (/home|house|cottage/.test(s)) return 'home'; if (/smith|forge|joinery|tann|tinker|ship|mine|stable|mews|ware/.test(s)) return 'work'; return 'shop'; }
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
    if (B.cx < z.x0 || B.cx > z.x1 || B.cy < z.y0 || B.cy > z.y1 || tdKind(B) === 'home') continue;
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
    // the East market and the two Royal Docks quays are authored zones too (masterplan Stage 3); only the mews stay here
    ['td_hay_wagon', 284.5, 1104.5, {}], ['td_hay_bales', 300.5, 1100.5, {}], ['td_hitching_rail', 294.5, 1110.5, {}] ],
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
      ['pier4.torch_w', 'td_torch_post', 519.2, 1121.4], ['pier4.torch_e', 'td_torch_post', 525.8, 1121.4], ['pier5.torch_w', 'td_torch_post', 555.2, 1121.4], ['pier5.torch_e', 'td_torch_post', 561.8, 1121.4] ] }
  ] };
function tdZoneAt(x, y) { for (const z of TD.zones) { const [x0, y0, x1, y1] = z.rect; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return z; } return null; }
function tdAuthored(town) {
  for (const z of TD_AUTHORED[town] || []) {
    for (const [slot, id, x, y, o] of z.slots) { const w0 = Object.assign({}, TD.why), p = tdPut(id, x, y, Object.assign({ town, road: 1, authored: 1 }, o));
      const why = p ? null : !tdHas(id) ? 'noart' : Object.keys(TD.why).find(k => (TD.why[k] || 0) !== (w0[k] || 0)) || '?';
      TD.authored.push({ zone: z.id, slot, id, x, y, placed: !!p, why }); }
    TD.zones.push(z); }   // closed to the automatic passes only after its own slots are in
}
/* the old canvas stand-ins (owner, 2026-11-29: "remove placeholders like this well or signs") are redrawn with the kit:
   every placed landmark keeps its spot, collider and save meaning; only its picture changes */
const TD_SWAP = { well: 'td_well', bench: 'td_bench_wood', noticeboard: 'td_notice_board', trough: 'td_trough', hay: 'td_hay_bales', crates: 'td_crates', sacks: 'td_sacks',
  cartwheel: 'td_cart_wheel', laundry: 'td_washing_line', hide_frame: 'td_hide_rack', hides: 'td_hide_rack', casks: 'td_cask_rack', armour_stand: 'td_armor_plate', block: 'td_butcher_block',
  hitch: 'td_hitching_rail', lamps: 'td_candelabra', wagon: 'td_hay_wagon', rack: 'td_weapon_rack', sign: 'td_signpost', butt: 'td_barrels', ab_banner: 'td_banner_red', bigtree: ['tree_woak_a', 'tree_wbeech', 'tree_woak_b'],
  awning: ['td_stall_produce', 'td_stall_cloth', 'td_stall_bread', 'td_stall_pottery', 'td_stall_fish', 'td_stall_meat'], stall: ['td_stall_produce', 'td_stall_pottery', 'td_stall_bread'] };
function tdSwap() {
  for (const a of PIECES.values()) for (const p of a) { const w = p.lm && TD_SWAP[p.lm]; if (!w) continue;
    const id = Array.isArray(w) ? w[hash(Math.round(p.x * 4), Math.round(p.y * 4)) % w.length] : w; if (!tdHas(id)) continue;
    p.draw = (g, q) => envDraw(g, id, q.x, q.y); TD.swapped = (TD.swapped || 0) + 1; }
}
function townDecor() {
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
  for (const z of zones) tdAuthored(z.id);
  if (TD_DEBUG && TD.authored.length && typeof console !== 'undefined') { console.info('[decor] authored slots: ' + TD.authored.filter(a => a.placed).length + ' of ' + TD.authored.length + ' placed'); console.table(TD.authored); }
  for (const z of zones) for (const [id, x, y, o] of (TD_SETS[z.id] || [])) tdPut(id, x, y, Object.assign({ town: z.id }, o));
  for (const z of zones) { const dens = TD_DENSITY[z.id] !== undefined ? TD_DENSITY[z.id] : .5; tdInside(z); tdWalls(z, dens); tdStreets(z, dens); tdParks(z, dens); tdPlazas(z, dens); }
}
