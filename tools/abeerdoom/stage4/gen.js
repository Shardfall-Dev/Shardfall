/* Stage 4 slot generator. Runs inside the probe build (townDecor exposes __DBG) where the Stage 4 zones exist with no slots,
   so the automatic passes left their rectangles empty. Every slot is tried at its nominal spot and a few nearby fallbacks with
   the game's own tdFree, placed with tdPut (so later slots see earlier ones) and reported with the coordinates that worked.
   The output is a plain slot list that tools/abeerdoom/stage4/splice.py writes into src/towndecor.js. */
(zones) => {
  const { KBUILD, tdFree, tdPut, tAt, TD } = window.__DBG(); const S = window.__SF, T = S.T, PLAN = S.AB_PLAN;
  const ground = t => t === T.G || t === T.DI || t === T.HB;
  const out = {}, fails = []; let Z = null; const r1 = v => Math.round(v * 10) / 10;
  const num = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const ring = (x, y, reach) => { const L = [[x, y]]; const pts = [];
    for (const dx of [-2.5, -2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2, 2.5]) for (const dy of [-2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2]) if (dx || dy) { const d = Math.hypot(dx, dy); if (d <= (reach || 1.6)) pts.push([d, x + dx, y + dy]); }
    pts.sort((a, b) => a[0] - b[0]); for (const p of pts) L.push([p[1], p[2]]); return L; };
  const clearCorr = [];   // corridors that must stay empty: [x0, y0, x1, y1]
  const queue = []; let collecting = true;
  function put(slot, id, x, y, reach, onRoad) {
    if (collecting) { queue.push([slot, id, x, y, reach, onRoad]); return true; }
    return place1(slot, id, x, y, reach, onRoad); }
  function place1(slot, id, x, y, reach, onRoad) {
    let why = null;
    for (const [cx, cy] of ring(x, y, reach)) { const px = r1(cx), py = r1(cy);
      if (px < Z.r[0] + .3 || px > Z.r[2] - .3 || py < Z.r[1] + .3 || py > Z.r[3] - .3) continue;
      if (clearCorr.some(c => px > c[0] && px < c[2] && py > c[1] && py < c[3])) continue;
      if (!ground(tAt(Math.floor(px), Math.floor(py))) && !(onRoad && tAt(Math.floor(px), Math.floor(py)) === T.RD)) continue;
      const o = { town: 'abeerdoom', road: 1, authored: 1 };
      if (tdFree(px, py, id, o) && tdPut(id, px, py, o)) { out[Z.id].push([slot, id, px, py]); return true; } }
    { const w0 = Object.assign({}, TD.why), nx = r1(x), ny = r1(y); tdFree(nx, ny, id, { town: 'abeerdoom', road: 1, authored: 1 }); why = Object.keys(TD.why).filter(k => (TD.why[k] || 0) !== (w0[k] || 0)).join('+') || (ground(tAt(Math.floor(nx), Math.floor(ny))) ? 'zone/corridor' : 'ground'); }
    fails.push([Z.id, slot, id, r1(x), r1(y), why]); return false; }
  const inZ = (x, y, z) => x >= z.r[0] && x <= z.r[2] && y >= z.r[1] && y <= z.r[3];
  const geo = b => { const d = b.door, s = d.side === 'S', f = s ? 1 : -1; return { f, fe: s ? b.y + b.h : b.y, re: s ? b.y : b.y + b.h, dx: d.x + .5, cx: b.x + b.w / 2, sx: b.x, ex: b.x + b.w, sy: b.y, ey: b.y + b.h }; };
  const front = (g, t) => g.fe + g.f * t, rear = (g, t) => g.re - g.f * t;

  /* ---------- kits: [id, offset along the facade from the door, depth from the wall]; front = street side, rear = service side ---------- */
  const KIT = {
    forge: { front: [['td_weapon_rack', -3.6, 1.5], ['td_polearm_rack', -5.5, 1.5], ['td_barrels', 3.6, 1.3], ['td_firewood', 5.4, 1.4]], rear: [['td_firewood', -3.5, 1.6], ['td_crates', 0, 1.6], ['td_barrels', 3.5, 1.6], ['td_cart_wheel', -5.6, 1.6], ['td_firewood', 5.6, 1.8]], side: [['w', 'td_crates'], ['e', 'td_sacks']] },
    armoury: { front: [['td_armor_plate', -2.9, 1.4], ['td_shield_display', 2.9, 1.4]], rear: [['td_crates', -2, 1.6], ['td_barrels', 2, 1.6], ['td_weapon_rack', 0, 1.7]], side: [['e', 'td_polearm_rack']] },
    joinery: { front: [['td_firewood', -3.2, 1.3], ['td_cart_wheel', 3.2, 1.3], ['td_firewood', 4.8, 1.5]], rear: [['td_crates', 0, 1.6], ['td_firewood', -3.2, 1.6], ['td_barrels', 3.2, 1.6], ['td_cart_wheel', 5.0, 1.8]], side: [['w', 'td_firewood']] },
    tannery: { front: [['td_hide_rack', -3.3, 1.4], ['td_hide_rack', 3.3, 1.4], ['td_barrels', 5.0, 1.4]], rear: [['td_barrels', -3, 1.6], ['td_trough', 0, 1.6], ['td_rubbish', 3, 1.7], ['td_hide_rack', 5.2, 1.7]], side: [['e', 'td_barrels']] },
    office: { front: [['td_planter_box', -3.8, 1.2], ['td_planter_box', 3.8, 1.2], ['td_notice_board', -7.8, 1.5], ['td_signpost', 8.6, 1.5], ['td_lantern_double', -6.0, 1.3], ['td_lantern_double', 6.0, 1.3]], rear: [['td_tree_small', -6, 2.0], ['td_tree_small_b', 6, 2.2], ['td_shrub_flowering', -2.5, 1.6], ['td_shrub_round', 2.5, 1.6]], side: [['w', 'td_shrub_round'], ['e', 'td_shrub_flowering']] },
    bowyer: { front: [['td_bow_rack', -2.9, 1.4], ['td_hay_bales', 3.0, 1.4]], rear: [['td_crates', 0, 1.6], ['td_hay_bales', 2.5, 1.7]], side: [['e', 'td_barrels']] },
    clothier: { front: [['td_dress_form', -2.9, 1.3], ['td_flowerpots', 2.9, 1.2]], rear: [['td_washing_line', 0, 2.2], ['td_barrels', 3.5, 1.6]], side: [['w', 'td_flowerpots']] },
    guildhall: { front: [['td_banner_blue', -3.8, 1.2], ['td_banner_red', 3.8, 1.2], ['td_planter_box', -6.0, 1.2], ['td_planter_box', 6.0, 1.2], ['td_lantern', -7.4, 1.5], ['td_lantern', 7.4, 1.5]], rear: [['td_tree_small', -5, 2.0], ['td_tree_small_b', 5, 2.0], ['td_shrub_round', 0, 1.6]], side: [['w', 'td_shrub_flowering'], ['e', 'td_shrub_round']] },
    lute: { front: [['td_barrels', -3.4, 1.3], ['td_barrels', 3.4, 1.3], ['td_bench_wood', -5.3, 1.1], ['td_bench_wood', 5.3, 1.1]], rear: [['td_bench_wood', -3.2, 1.7], ['td_bench_wood', 3.2, 1.7], ['td_barrels', 0, 1.7], ['td_lantern_double', 0, 3.4], ['td_tree_small', -6, 2.6], ['td_tree_small_b', 6, 3.0], ['td_bench_wood', -3.2, 4.4], ['td_bench_wood', 3.2, 4.4], ['td_flowerpots', 0, 5.2]], side: [] },
    conservatory: { front: [['td_flowerbed', -3.4, 1.3], ['td_flowerbed', 3.4, 1.3], ['td_lantern_double', -6.2, 1.4], ['td_lantern_double', 6.2, 1.4], ['td_instruments', -7.8, 1.5]], rear: [['td_tree_small', -5, 2.0], ['td_tree_small_b', 5, 2.0], ['td_shrub_flowering', 0, 1.7]], side: [['w', 'td_shrub_round'], ['e', 'td_shrub_flowering']] },
    healer_w: { front: [['td_herb_rack', -3.0, 1.2], ['td_flowerbed', 3.0, 1.3], ['td_flowerpots', -4.6, 1.2]], rear: [['td_veg_plot', 0, 2.2], ['td_herb_rack', -3, 1.7], ['td_shrub_round', 3.2, 1.8]], side: [['e', 'td_flowerpots']] },
    drawbridge: { front: [['td_barrels', -3.8, 1.2], ['td_barrels', 3.8, 1.2], ['td_bench_wood', -5.7, 1.1], ['td_hitching_rail', 7.0, 1.3], ['td_trough', 5.4, 1.1]], rear: [['td_bench_wood', -3.5, 1.7], ['td_bench_wood', 3.5, 1.7], ['td_lantern_double', 0, 2.6], ['td_barrels', 0, 1.7], ['td_tree_small', -6.5, 2.4], ['td_tree_small_b', 6.5, 2.4]], side: [['w', 'td_hay_bales'], ['e', 'td_barrels']] },
    mint: { front: [['td_torch_post', -3.4, 1.3], ['td_torch_post', 3.4, 1.3], ['td_weapon_rack', -6.0, 1.3], ['td_polearm_rack', 6.0, 1.3]], rear: [['td_crates', -2.5, 1.7], ['td_sacks', 2.5, 1.7], ['td_handcart', 0, 2.2], ['td_barrels', 5.5, 1.7]], side: [['e', 'td_crates']] },
    lantern: { front: [['td_barrels', -3.8, 1.2], ['td_barrels', 3.8, 1.2], ['td_bench_wood', -5.8, 1.1], ['td_bench_wood', 5.8, 1.1]], rear: [['td_bench_wood', -3.5, 1.7], ['td_bench_wood', 3.5, 1.7], ['td_barrels', 0, 1.7], ['td_lantern_double', 0, 3.4], ['td_tree_small', -6.6, 2.6], ['td_tree_small_b', 6.6, 3.0], ['td_flowerpots', 0, 5.0]], side: [['w', 'td_hay_bales']] },
    needle: { front: [['td_dress_form', -2.9, 1.3], ['td_flowerpots', 2.9, 1.2]], rear: [['td_washing_line', 0, 2.2], ['td_flowerpots', 3.6, 1.7]], side: [['e', 'td_shrub_round']] },
    spire: { front: [['td_herb_rack', -3.0, 1.2], ['td_lantern_double', 3.0, 1.3]], rear: [['td_tree_small', -3, 2.0], ['td_shrub_flowering', 3, 1.8], ['td_flowerbed', 0, 1.9]], side: [['w', 'td_shrub_round']] },
    mortar: { front: [['td_herb_rack', -2.8, 1.2], ['td_barrels', 2.8, 1.2]], rear: [['td_veg_plot', 0, 2.2], ['td_herb_rack', 3, 1.7]], side: [['e', 'td_flowerpots']] },
    mercy: { front: [['td_flowerbed', -3.3, 1.3], ['td_flowerbed', 3.3, 1.3], ['td_bench_wood', -5.4, 1.1], ['td_herb_rack', 5.4, 1.2]], rear: [['td_veg_plot', -2.5, 2.2], ['td_veg_plot', 2.5, 2.2], ['td_shrub_round', 5.8, 1.8]], side: [['w', 'td_flowerpots']] },
    eastward: { front: [['td_torch_post', -3.5, 1.3], ['td_torch_post', 3.5, 1.3], ['td_weapon_rack', -5.6, 1.3], ['td_stocks', 5.8, 1.4], ['td_notice_board', 7.4, 1.2]], rear: [['td_hay_bales', -3, 1.8], ['td_hay_bales', 0, 1.8], ['td_crates', 3.5, 1.7], ['td_weapon_rack', 6.0, 1.7]], side: [['w', 'td_barrels']] },
    tradehouse: { front: [['td_crates', -3.8, 1.0], ['td_barrels', 3.8, 1.0]], rear: [['td_crates', -3, 1.6], ['td_sacks', 0, 1.6], ['td_barrels', 3, 1.6], ['td_handcart', 5.8, 2.0]], side: [['w', 'td_sacks'], ['e', 'td_crates']] },
    temple: { front: [['td_brazier', -3.6, 1.0], ['td_brazier', 3.6, 1.0], ['td_lantern_double', -6.2, 1.1], ['td_lantern_double', 6.2, 1.1], ['td_flowerbed', -8.4, 1.1], ['td_flowerbed', 8.4, 1.1], ['td_tree_planter', -10.4, 1.2], ['td_tree_planter', 10.4, 1.2]], rear: [['td_tree_cypress', -8, 2.0], ['td_tree_cypress', -3, 2.0], ['td_tree_cypress', 3, 2.0], ['td_tree_cypress', 8, 2.0], ['td_bench_stone', -5.5, 2.4], ['td_bench_stone', 5.5, 2.4]], side: [] } };
  const HOME_REAR = [
    [['td_veg_plot', 0, 2.2], ['td_firewood', -3.2, 1.5], ['td_shrub_round', 3.4, 1.7]],
    [['td_washing_line', 0, 2.3], ['td_barrels', 3.4, 1.5], ['td_flowerpots', -3.4, 1.5]],
    [['td_beehives', -1.8, 2.3], ['td_shrub_flowering', 1.9, 1.8], ['td_tree_small_b', 3.6, 2.6]],
    [['td_chicken_coop', -1, 2.2], ['td_hay_bales', 2.6, 1.7], ['td_firewood', -3.6, 1.6]],
    [['td_firewood', -2, 1.6], ['td_firewood', 0.4, 1.7], ['td_sacks', 2.8, 1.6], ['td_tree_small', -3.8, 2.4]],
    [['td_veg_plot', -2.2, 2.2], ['td_veg_plot', 2.4, 2.2]]];
  const HOME_FRONT = ['td_planter_box', 'td_shrub_flowering', 'td_flowerpots'];

  function building(b, kit, homeIndex) {
    const g = geo(b), tag = b.id.replace(/^ab_/, '');
    const place = (list, side) => list.forEach(([id, ox, t], k) => put(tag + '.' + side + k, id, g.dx + ox, side === 'f' ? front(g, t) : rear(g, t), 1.7, side === 'f' && t <= 1.6));
    if (kit) { place(kit.front, 'f'); place(kit.rear, 'r');
      for (const [w, id] of kit.side) put(tag + '.s' + w, id, w === 'w' ? g.sx - 1.3 : g.ex + 1.3, b.y + b.h * (w === 'w' ? .35 : .65), 1.8); }
    else {   // a home: pots flanking the door, one rear composition
      put(tag + '.f0', 'td_flowerpots', g.dx - 2.7, front(g, 1.2), 1.4, true); put(tag + '.f1', HOME_FRONT[homeIndex % 3], g.dx + 2.7, front(g, 1.2), 1.4, true);
      HOME_REAR[homeIndex % HOME_REAR.length].forEach(([id, ox, t], k) => put(tag + '.r' + k, id, g.cx + ox, rear(g, t), 1.7)); }
  }
  const kitFor = b => { const id = b.id.replace(/^ab_/, ''); if (/^home/.test(id)) return null; return KIT[id] ? KIT[id] : undefined; };

  /* ---------- streets ---------- */
  function lamps(street, pitch, phase, ids) {
    const s = PLAN.streets.find(q => q.id === street); if (!s) return; let k = 0;
    for (let i = 1; i < s.pts.length; i++) { const [ax, ay] = s.pts[i - 1], [bx, by] = s.pts[i], horiz = ay === by, len = Math.abs(horiz ? bx - ax : by - ay), dir = Math.sign(horiz ? bx - ax : by - ay), off = s.w + 1.3;
      for (let d = phase; d < len; d += pitch) { const p = horiz ? [ax + dir * d, ay] : [ax, ay + dir * d], side = (k++ % 2) ? 1 : -1, sd = ids.pair ? [1, -1] : [side];
        for (const sg of sd) { const q = horiz ? [p[0], p[1] + sg * off] : [p[0] + sg * off, p[1]]; if (inZ(q[0], q[1], Z)) put(street + '.lamp' + k + (sg > 0 ? 'b' : 'a'), ids.id, q[0], q[1], 1.2); } } } }
  function trees(street, pitch, phase, id) {
    const s = PLAN.streets.find(q => q.id === street); let k = 0;
    for (let i = 1; i < s.pts.length; i++) { const [ax, ay] = s.pts[i - 1], [bx, by] = s.pts[i], horiz = ay === by, len = Math.abs(horiz ? bx - ax : by - ay), dir = Math.sign(horiz ? bx - ax : by - ay), off = s.w + 1.9;
      for (let d = phase; d < len; d += pitch) for (const sg of [1, -1]) { const q = horiz ? [ax + dir * d, ay + sg * off] : [ax + sg * off, ay + dir * d]; if (inZ(q[0], q[1], Z)) put(street + '.tree' + (k++), id, q[0], q[1], 1.4); } } }
  const plain = id => ({ id, pair: false }), pair = id => ({ id, pair: true });

  const bandstand = [398.5, 924.5], gazebo = [570.5, 914.5];
  const arcAt = (c, R, deg) => [c[0] + R * Math.cos(deg * Math.PI / 180), c[1] + R * Math.sin(deg * Math.PI / 180)];

  const ZS = zones.map(([id, rect]) => ({ id, r: rect })); for (const z of ZS) out[z.id] = [];
  for (const [id, rect] of zones) {
    Z = { id, r: rect };
    const bs = KBUILD.filter(b => b.door && inZ(b.cx, b.cy, Z)).sort((a, b) => a.y - b.y || a.x - b.x);
    let hi = 0; for (const b of bs) { const k = kitFor(b); if (k === undefined) { fails.push([id, b.id, 'no kit']); continue; } building(b, k, k ? 0 : hi++ + (num(b.id) % 3)); }
    if (id === 'lute_quarter') { lamps('north', 14, 3, plain('td_lantern')); lamps('kings', 13, 4, plain('td_lantern')); }
    if (id === 'lute_north') { lamps('kings', 13, 4, plain('td_lantern')); for (const [x, y] of [[392, 880], [398, 874], [406, 884], [390, 890], [404, 892], [396, 900]]) put('grove', num(x + ',' + y) % 2 ? 'td_tree_small' : 'td_tree_small_b', x, y, 2); }
    if (id === 'lute_lane') { lamps('lute', 14, 3, pair('td_lantern')); lamps('kings', 13, 4, plain('td_lantern')); }
    if (id === 'guild_street') { lamps('guild', 12, 2, pair('td_lantern')); lamps('kings', 13, 4, plain('td_lantern')); }
    if (id === 'crown_office') { lamps('guild', 12, 2, pair('td_lantern')); lamps('kings', 13, 4, plain('td_lantern')); }
    if (id === 'crown_road') { lamps('crown', 12, 4, pair('td_lantern_double')); trees('crown', 12, 10, 'td_tree_planter'); lamps('kings', 13, 4, plain('td_lantern')); }
    if (id === 'east_north') lamps('north', 14, 3, plain('td_lantern'));
    if (id === 'east_orchard') lamps('orchard', 13, 3, plain('td_lantern'));
    if (id === 'east_lamp') lamps('lamp', 12, 3, plain('td_lantern'));
    if (id === 'east_temple_street') { lamps('temple', 12, 3, pair('td_lantern')); lamps('bell', 13, 3, plain('td_lantern')); }
    if (id === 'east_temple') { lamps('temple', 12, 3, pair('td_lantern_double')); lamps('bell', 13, 3, plain('td_lantern')); }
    if (id === 'east_lane') { lamps('temple', 12, 3, pair('td_lantern')); lamps('eastlane', 13, 3, plain('td_lantern')); }
    if (id === 'east_row_w') { lamps('eastrow', 12, 3, pair('td_lantern')); lamps('bell', 13, 3, plain('td_lantern')); }
    if (id === 'east_row_e') { lamps('eastrow', 12, 3, pair('td_lantern')); lamps('eastlane', 13, 3, plain('td_lantern')); }

    if (id === 'lyre_garden') {
      clearCorr.push([400.2, 906.6, 404.8, 916.2]);   // the conservatory approach to the garden path
      for (const [x, y, i] of [[398.4, 908.6, 'td_flowerbed'], [406.4, 908.6, 'td_flowerbed'], [398.4, 915.4, 'td_flowerbed'], [406.4, 915.4, 'td_flowerbed'], [397.2, 912.6, 'td_lantern'], [407.6, 912.6, 'td_lantern']]) put('approach', i, x, y, 1.2);
      // seating on a ring facing the bandstand (the performance spot), beds between the benches
      for (let k = 0; k < 12; k++) { const [x, y] = arcAt(bandstand, 5.6, k * 30 + 15); if (k % 2 === 0) put('seat' + k, 'td_bench_stone', x, y, 1.3); else put('bed' + k, 'td_flowerbed', x, y, 1.3); }
      [30, 90, 150, 210, 270, 330].forEach((a, k) => { const [x, y] = arcAt(bandstand, 8.4, a); put('lamp' + k, 'td_lantern', x, y, 1.4); });
      [[388.0, 926.0, 'td_shrub_flowering'], [388.0, 933.0, 'td_shrub_round'], [411.6, 926.0, 'td_shrub_round'], [411.6, 934.0, 'td_shrub_flowering'], [388.6, 918.0, 'td_tree_small'], [411.0, 919.0, 'td_tree_small_b'], [389.5, 936.0, 'td_tree_blossom'], [409.0, 937.0, 'td_tree_blossom'],
        [392.5, 922.0, 'td_flowerbed'], [404.5, 922.0, 'td_flowerbed'], [392.5, 930.0, 'td_flowerbed'], [404.5, 930.0, 'td_flowerbed'], [394.0, 930.6, 'td_bench_stone'], [403.0, 930.6, 'td_bench_stone'], [398.5, 935.8, 'td_flowerbed']].forEach(([x, y, i], k) => put('garden' + k, i, x, y, 1.6));
    }
    if (id === 'gazebo_garden') {
      for (let k = 0; k < 12; k++) { const [x, y] = arcAt(gazebo, 7.2, k * 30 + 15); if (k % 3 === 1) put('bed' + k, 'td_flowerbed', x, y, 1.2); else if (k % 3 === 0) put('seat' + k, 'td_bench_stone', x, y, 1.2); else put('shrub' + k, 'td_shrub_round', x, y, 1.2); }
      [45, 135, 225, 315].forEach((a, k) => { const [x, y] = arcAt(gazebo, 10.4, a); put('lamp' + k, 'td_lantern_double', x, y, 1.4); });
      [0, 90, 180, 270].forEach((a, k) => { const [x, y] = arcAt(gazebo, 10.2, a + 20); put('outer' + k, k % 2 ? 'td_flowerbed' : 'td_shrub_flowering', x, y, 1.4); });
      [[559.5, 903.0], [600.5, 903.0], [559.5, 939.5], [600.5, 939.5]].forEach(([x, y], k) => { put('corner_tree' + k, k % 2 ? 'td_tree_blossom' : 'td_tree_small', x, y, 1.8); put('corner_bench' + k, 'td_bench_wood', x + (k % 2 ? -2.4 : 2.4), y + (k < 2 ? 1.2 : -1.2), 1.4); put('corner_bed' + k, 'td_flowerbed', x + (k % 2 ? -2.2 : 2.2), y + (k < 2 ? 3.4 : -3.4), 1.4); });
      [[587.5, 905.5], [587.5, 924.0], [553.8, 914.5], [602.0, 914.5], [570.5, 899.5], [570.5, 941.0], [586.0, 934.5], [556.0, 925.5]].forEach(([x, y], k) => put('edge' + k, ['td_shrub_flowering', 'td_shrub_round', 'td_flowerbed'][k % 3], x, y, 1.6));
      // a second, looser ring: trees, shrubs and beds between the lamps, so the garden reads as planted
      for (let k = 0; k < 18; k++) { const [x, y] = arcAt(gazebo, 13.6, k * 20 + 7); put('ring' + k, ['td_tree_small', 'td_shrub_flowering', 'td_flowerbed', 'td_tree_small_b', 'td_shrub_round', 'td_flowerbed'][k % 6], x, y, 1.6); }
      lamps('orchard', 13, 5, plain('td_lantern'));
    }
    if (id === 'east_gate') {
      // the paved plaza (x 624-636, y 985-995) keeps its centre open: lamps and way-signs on its north edge, benches on the south edge
      put('lamp_nw', 'td_lantern_double', 625.2, 985.7, 1.0, true); put('lamp_ne', 'td_lantern_double', 635.8, 985.7, 1.0, true);
      put('sign_bank', 'td_signpost', 628.6, 985.8, 1.2, true); put('sign_gate', 'td_signpost', 633.0, 985.8, 1.2, true); put('sign_road', 'td_signpost', 639.4, 986.6, 1.4, true);
      put('bench_1', 'td_bench_wood', 627.6, 994.5, 1.2, true); put('bench_2', 'td_bench_wood', 634.4, 994.5, 1.2, true);
      put('lamp_sw', 'td_lantern', 624.9, 994.5, 1.0, true); put('lamp_se', 'td_lantern', 636.4, 994.5, 1.0, true);
      // the rest bay on the grass south of the plaza: shade trees, a trough and a hitching rail, beds, a seat under the trees
      put('tree_1', 'td_tree_small', 626.0, 998.4, 1.8); put('tree_2', 'td_tree_small_b', 631.0, 999.6, 1.8); put('tree_3', 'td_tree_small', 636.0, 998.2, 1.8); put('tree_4', 'td_tree_blossom', 640.0, 997.4, 1.6);
      put('trough', 'td_trough', 633.6, 996.9, 1.4); put('rail', 'td_hitching_rail', 638.2, 996.8, 1.4); put('bench_3', 'td_bench_wood', 628.6, 997.0, 1.4); put('lamp_bay', 'td_lantern', 631.2, 997.0, 1.2);
      put('bed_1', 'td_flowerbed', 627.4, 1000.4, 1.4); put('bed_2', 'td_flowerbed', 635.0, 1000.4, 1.4);
      // the north margin: two shade trees and a shrub
      put('tree_5', 'td_tree_small', 627.0, 983.2, 1.8); put('tree_6', 'td_tree_small_b', 633.5, 982.6, 1.8); put('shrub_1', 'td_shrub_round', 630.2, 983.6, 1.4); put('shrub_2', 'td_shrub_flowering', 638.4, 983.8, 1.4);
    }
  }
  collecting = false;
  for (const z of ZS) { Z = z; for (const q of queue) { const zz = ZS.find(k => inZ(q[2], q[3], k)); if (zz === z) place1(q[0], q[1], q[2], q[3], q[4], q[5]); } }
  for (const q of queue) if (!ZS.some(k => inZ(q[2], q[3], k))) fails.push(['(no zone)', q[0], q[1], r1(q[2]), r1(q[3])]);
  return { out, fails };
}
