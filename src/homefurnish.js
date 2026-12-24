/* ================= FURNISHED HOMES AND INNS (docs/art/HOME_KIT_V1.md) =================
   The home-v1 kit (Fantasy Props MegaKit, CC0, rendered with the game camera) laid out room by room, mixed with the furniture the towns
   already had. It runs at the end of the world's building, after the stairs, on fixed data and the building's own place (no dice), and only
   places pictures: nothing here has a collider and no tile changes, so paths, saves and the server's map stay as they were. The seats of
   an inn (ANN.seatMap) keep their places; only the chair under them changes. A player's own house is never touched.
     homes  0 poor    today's furniture stays, with a few plain things beside it
            1 plain   one new bed beside the old one, a bare table with two chairs, a cabinet or a cask rack, a chest
            2 rich    new beds, a laid table with four chairs on a rug, a bookcase, a cabinet, candles, casks
   ?homes=old leaves every room as it was. */
const HOMEF = { on: !/[?&]homes=old/.test(location.search), homes: [], inns: [], works: [] };
const hmfHash = (x, y, k) => Math.abs((hash(Math.round(x), Math.round(y)) * 31 + k * 7919) >> 4);
/* a piece's floor size along x and y, in tiles */
const HOMEF_SIZE = { hk_bed_blue_n: [1.5, 1.95], hk_bed_green_n: [1.5, 1.95], hk_bed_blue_w: [1.95, 1.5], hk_bed_green_w: [1.95, 1.5], hk_cot_n: [1.15, 1.5], hk_cot_w: [1.5, 1.15], hk_bookcase_n: [1.2, .36], hk_bookcase_w: [.36, 1.2], hk_cabinet_n: [1.3, .36], hk_cabinet_w: [.36, 1.3],
  hk_night_n: [.52, .3], hk_night_w: [.3, .52], hk_keg_n: [1.2, .65], hk_keg_w: [.65, 1.2], hk_chest_n: [1, .6], hk_chest_w: [.6, 1], hk_bench_x: [1.85, .36], hk_case_potions_n: [1.2, .36], hk_case_potions_w: [.36, 1.2], hk_case_goods_n: [1.2, .36], hk_case_goods_w: [.36, 1.2], hk_case_scrolls_n: [1.2, .36], hk_case_scrolls_w: [.36, 1.2],
hk_workbench_n: [1.4, .76], hk_workbench_w: [.76, 1.4], hk_smithbench_n: [1.65, .84], hk_smithbench_w: [.84, 1.65], hk_weapons_n: [1.2, .85], hk_weapons_w: [.85, 1.2], hk_hoard_n: [1.7, .95], hk_hoard_w: [.95, 1.7], hk_lectern: [.7, .6], hk_crates: [1.2, .7], hk_dummy: [.8, .8],  hk_bench_y: [.36, 1.85],
  hk_barrel: [.6, .6], hk_apples: [.6, .6], hk_crate_carrot: [.7, .6], hk_crate_apple: [.7, .6], hk_cauldron: [.6, .6], hk_vase: [.4, .4], hk_bucket: [.45, .45], hk_candles: [.6, .6], hk_stool: [.45, .45] };
const HOMEF_CHAIR = { chair_se: 'hk_chair_e', chair_nw: 'hk_chair_w', chair_sw: 'hk_chair_s', chair_ne: 'hk_chair_n' };   // the way each inn chair faces
ENV_SPR.hk_rug = ENV_SPR.td_inn_rug;   // the inn rug under our own name: the td_ pieces are the town decoration's, counted by its tests
const HOMEF_RUG = [.87, .82];   // the rug's picture hangs from its north corner: this far back puts its middle on the spot
const HOMEF_FRONT = .55;   // floor kept free before a piece that is used from the front

/* one room (a building's main block): what is taken on its floor, and the ways to put a piece down */
function hmfRoom(B) {
  const R = { x0: B.x, y0: B.y, x1: B.x + B.w, y1: B.y + B.h, taken: [], ways: [], put: [], B }, seed = hmfHash(B.x, B.y, 1);
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  R.free = r => r[0] >= R.x0 - .01 && r[1] >= R.y0 - .01 && r[2] <= R.x1 + .01 && r[3] <= R.y1 + .01 && !R.taken.some(t => hit(r, t));
  R.take = (x, y, w, d) => R.taken.push([x - w / 2, y - d / 2, x + w / 2, y + d / 2]);
  // every doorway of the building, a wing's too: a clear way in, two tiles deep and wider than the door
  for (const d of DOORS) { const [mx, my] = doorMid(d); if (mx < R.x0 - .6 || mx > R.x1 + .6 || my < R.y0 - .6 || my > R.y1 + .6) continue; if (d.axis === 'z') R.take(mx, my, 4, 1.5); else R.take(mx, my, 1.5, 4); }
  const st = B.storey && B.storey.stair; if (st) for (const [tx, ty] of [...st.t, [st.t[2][0] + 1, st.t[2][1]], [st.t[2][0], st.t[2][1] + 1], [st.t[2][0] + 1, st.t[2][1] + 1]]) R.taken.push([tx, ty, tx + 1, ty + 1]);
  R.each = f => { for (let ty = R.y0; ty < R.y1; ty++) for (let tx = R.x0; tx < R.x1; tx++) { const a = PIECES.get(ty * W + tx); if (a) for (const p of a.slice()) if (!p.grp && !p.roof && !p.up) f(p, a); } };
  R.add = (id, x, y, o) => { const p = place(id, x, y, o); p.hmf = 1; R.put.push([id, x, y]); return p; };
  /* against a wall ('n', 'w'), or low things along the near walls and corners ('c'); the first place that is free wins, from an end the house picks */
  R.wall = (base, k, front) => {
    for (const side of hmfHash(B.x, B.y, 30 + k) % 2 ? ['n', 'w'] : ['w', 'n']) { const id = base + '_' + (base === 'hk_bench' ? (side === 'n' ? 'x' : 'y') : side), s = HOMEF_SIZE[id]; if (!s || !ENV_SPR[id] || side === R.open) continue;
      const along = side === 'n' ? R.x1 - R.x0 - s[0] : R.y1 - R.y0 - s[1], n = Math.floor(along / .25);
      for (let i = 0; i <= n; i++) { const t = hmfHash(B.x, B.y, 40 + k) % 2 ? along - i * .25 : i * .25, x = side === 'n' ? R.x0 + s[0] / 2 + t : R.x0 + s[0] / 2 + .1, y = side === 'n' ? R.y0 + s[1] / 2 + .1 : R.y0 + s[1] / 2 + t, f = front || 0;
        const r = side === 'n' ? [x - s[0] / 2, y - s[1] / 2, x + s[0] / 2, y + s[1] / 2 + f] : [x - s[0] / 2, y - s[1] / 2, x + s[0] / 2 + f, y + s[1] / 2];
        if (!R.free(r)) continue; R.taken.push([r[0] - .08, r[1] - .08, r[2] + .08, r[3] + .08]); R.add(id, x, y); return { x, y, side, s }; } }
    return null; };
  R.corner = (id, k) => { const s = HOMEF_SIZE[id], c = []; if (!s || !ENV_SPR[id]) return null; const a = R.x0 + s[0] / 2 + .12, b = R.x1 - s[0] / 2 - .15, u = R.y0 + s[1] / 2 + .12, v = R.y1 - s[1] / 2 - .15;
    for (let i = 0; i < 4; i++) { const q = i * .7; c.push([b, u + q], [a, v - q], [b - q, v], [a + q, v], [b, v - q]); }
    for (let i = 0; i < c.length; i++) { const [x, y] = c[(i + (seed >> 5) + k * 3) % c.length], r = [x - s[0] / 2, y - s[1] / 2, x + s[0] / 2, y + s[1] / 2]; if (!R.free(r)) continue; R.taken.push(r); R.add(id, x, y); return { x, y }; }
    return null; };
  /* a table with chairs down its long sides, where the room is clear, as near as may be to the far half from the door */
  R.table = (kind, chairs, rug) => { const ax = R.x1 - R.x0 >= R.y1 - R.y0 ? 'x' : 'y', L = 2.1, D = 2.15; let best = null, bs = 1e9;
    for (const a of [ax, ax === 'x' ? 'y' : 'x']) { const w = a === 'x' ? L : D, d = a === 'x' ? D : L;
      for (let y = R.y0 + d / 2 + .1; y <= R.y1 - d / 2 - .1; y += .25) for (let x = R.x0 + w / 2 + .1; x <= R.x1 - w / 2 - .1; x += .25) { if (!R.free([x - w / 2, y - d / 2, x + w / 2, y + d / 2])) continue;
        const sc = Math.abs(x - R.x0 - (R.x1 - R.x0) * .6) + Math.abs(y - R.y0 - (R.y1 - R.y0) * .72); if (sc < bs) { bs = sc; best = { x, y, a, w, d }; } }
      if (best) break; }
    if (!best) return null; const { x, y, a } = best, X = a === 'x'; R.take(x, y, best.w, best.d);
    if (rug && x - R.x0 > .95 && R.x1 - x > .95 && y - R.y0 > .95 && R.y1 - y > .95) R.add('hk_rug', x - HOMEF_RUG[0], y - HOMEF_RUG[1], { d: x + y - 6 });   // only where the whole rug lies on the floor
    R.add('hk_table_' + kind + '_' + a, x, y, { d: x + y + .2 });
    for (let i = 0; i < chairs; i++) { const far = i % 2, s = i < 2 ? -.5 : .5, o = far ? .75 : -.75, t = chairs === 2 ? (far ? .5 : -.5) : s; if (X) R.add(far ? 'hk_chair_n' : 'hk_chair_s', x + t, y + o, { d: x + y + t + o + (far ? .3 : 0) }); else R.add(far ? 'hk_chair_w' : 'hk_chair_e', x + o, y + t, { d: x + y + t + o + (far ? .3 : 0) }); }
    return best; };
  return R;
}
/* how well off a house is: small cottages are poor, big houses mostly well off */
function hmfTier(B) { const a = B.w * B.h, h = hmfHash(B.x, B.y, 5) % 6; if (B.id === 'mynoc_foreman') return 2; if (B.id === 'mynoc_bunkhouse') return 0; return a <= 32 ? (h < 2 ? 1 : 0) : a < 56 ? (h < 1 ? 0 : h < 4 ? 1 : 2) : h < 1 ? 0 : h < 3 ? 1 : 2; }
function hmfLm(kind, x, y) { const p = place('__lm', x, y); p.draw = LMD[kind]; p.lm = kind; return p; }
function hmfHome(B) {
  const R = hmfRoom(B), tier = hmfTier(B), h = k => hmfHash(B.x, B.y, k), old = {}, lm = hmfLm;
  R.each(p => { if (p.lm) (old[p.lm] = old[p.lm] || []).push(p); });
  const drop = p => { const k = Math.floor(p.y) * W + Math.floor(p.x), a = PIECES.get(k), i = a ? a.indexOf(p) : -1; if (i >= 0) a.splice(i, 1); }, bed = n => 'hk_bed_' + ((h(9) + n * (h(10) % 2)) % 2 ? 'blue' : 'green');
  // a house the towns left empty (Vespar) gets its hearth and, when it is poor, today's plain furniture first
  if (!old.hearth) { const s = [1.7, 1]; for (const x of [R.x1 - .95, R.x0 + .95, (R.x0 + R.x1) / 2]) if (R.free([x - .85, R.y0, x + .85, R.y0 + 1])) { (old.hearth = []).push(lm('hearth', x, R.y0 + .45)); break; } void s; }
  if (tier) for (const k of ['table', 'stool', 'chest', 'bed']) { const a = old[k] || []; a.slice(k === 'bed' && tier === 1 ? 1 : 0).forEach(drop); old[k] = k === 'bed' && tier === 1 ? a.slice(0, 1) : []; }
  if (B.id === 'mynoc_foreman') R.take(B.x + 3.35, B.y + 7.3, .7, .7);   // where Foreman Hadley stands at home (src/mynoc-people.js)
  let cots = 0; if (old.bed && old.hearth) old.bed = old.bed.filter(p => { if (!old.hearth.some(q => Math.abs(q.x - p.x) < 1.5 && Math.abs(q.y - p.y) < 1.4)) return true; drop(p); cots++; return false; });   // a bed that stood in the hearth moves
  for (const [k, w, d] of [['hearth', 1.7, 1.5], ['bed', 1.3, 1.5], ['table', 1.2, 1.1], ['stool', .5, .5], ['chest', .9, .7]]) for (const p of old[k] || []) R.take(p.x, p.y + (k === 'hearth' ? .3 : 0), w, d);
  R.each(p => { if (!p.lm && !p.hmf) R.take(p.x, p.y, 1.1, .8); });   // the town decoration's own pieces stay
  for (const p of old.hearth || []) LIGHTS.push({ x: p.x - .5, y: p.y + .6, r: 4, kind: 'fire' });   // the hearth lights the room at night
  if (tier === 0) {
    if (!(old.bed || []).length) { const put = (kind, id, k) => { const q = R.wall(id, k); if (q) { drop(PIECES.get(Math.floor(q.y) * W + Math.floor(q.x)).find(p => p.hmf && p.x === q.x && p.y === q.y)); R.put.pop(); lm(kind, q.x, q.y); } };
      put('bed', 'hk_bed_blue', 1); const c = [R.x1 - 1.6, R.y1 - 1.3]; if (R.free([c[0] - .6, c[1] - .6, c[0] + .6, c[1] + .6])) { R.take(c[0], c[1], 1.4, 1.3); lm('table', c[0], c[1]); } }
    while (cots-- > 0) R.wall('hk_cot', 6);
    const plain = ['hk_bucket', 'hk_barrel', 'hk_crate_carrot', 'hk_stool', 'hk_cauldron', 'hk_crate_apple']; for (let i = 0; i < 3; i++) R.corner(plain[(h(11) + i * (1 + h(12) % 2)) % plain.length], i);
    if (h(13) % 3 === 0) R.wall('hk_night', 3); if (h(14) % 3 === 0) R.wall('hk_chest', 4);
  } else {
    const q = R.wall(bed(0), 1); if (q) R.wall('hk_night', 1); if (tier === 2 && B.w * B.h >= 60) R.wall(bed(1), 1 + h(8) % 2 * 6);
    const kinds = ['set', 'bare', 'books']; R.table(tier === 2 ? (h(15) % 4 === 0 ? 'books' : 'set') : kinds[1 + h(15) % 2 * (h(16) % 2)], tier === 2 ? 4 : 2, tier === 2 && h(22) % 3 > 0);
    if (tier === 2) { R.wall('hk_bookcase', 2, HOMEF_FRONT); if (h(23) % 3) R.wall('hk_cabinet', 3, HOMEF_FRONT); R.wall('hk_chest', 4, .3); if (h(17) % 2) R.wall('hk_keg', 5, .3); if (h(24) % 3) R.corner('hk_candles', 1); R.corner('hk_vase', 2); R.corner(h(18) % 2 ? 'hk_barrel' : 'hk_apples', 3); if (h(25) % 3 === 0) R.wall('hk_bookcase', 3, HOMEF_FRONT); if (h(26) % 3 === 0) R.wall('hk_bench', 6); }
    else { R.wall(['hk_cabinet', 'hk_keg', 'hk_bookcase'][h(19) % 3], 2, HOMEF_FRONT); R.wall('hk_chest', 4, .3); R.corner(['hk_barrel', 'hk_apples', 'hk_crate_apple'][h(20) % 3], 2); R.corner(h(21) % 2 ? 'hk_vase' : 'hk_bucket', 1); }
  }
  for (const w of B.wings || []) {   // an L wing is a second room, open to the first on the side they share
    const V = hmfRoom(w); V.open = w.y >= R.y1 - .5 ? 'n' : w.x >= R.x1 - .5 ? 'w' : null; V.each(p => { if (!p.hmf) V.take(p.x, p.y, 1.1, .8); });
    V.wall(tier ? bed(1) : 'hk_cot', 1); if (tier) V.wall('hk_night', 1); V.wall('hk_chest', 2); V.corner(h(27) % 2 ? 'hk_barrel' : 'hk_crate_apple', 1); V.corner(h(28) % 2 ? 'hk_stool' : 'hk_bucket', 2); R.put.push(...V.put); }
  HOMEF.homes.push({ B, tier, put: R.put });
}
/* an inn's common room: some tables get the new chairs (the seats stay where they were), the long tables are laid, a new cask rack behind
   the bar, new guest beds in the wing, and candles, a bookcase and barrels where the floor is free */
function hmfInn(B) {
  const R = hmfRoom(B), h = k => hmfHash(B.x, B.y, k), parts = [B, ...(B.wings || [])], sw = (p, id, dd) => { if (!ENV_SPR[id]) return; p.draw = (g, q) => envDraw(g, id, q.x, q.y); p.hk = id; if (dd) p.d += dd; R.put.push([id, p.x, p.y]); };
  const tables = [], chairs = [], lm = hmfLm;
  for (const q of parts) for (let ty = q.y; ty < q.y + q.h; ty++) for (let tx = q.x; tx < q.x + q.w; tx++) for (const p of PIECES.get(ty * W + tx) || []) { if (p.grp || !p.lm) continue;
    if (p.lm === 'inn_table' || p.lm === 'inn_table_long') tables.push(p); else if (HOMEF_CHAIR[p.lm]) chairs.push(p); else if (p.lm === 'inn_keg') sw(p, 'hk_keg_n'); else if (p.lm === 'bed' && (Math.floor(p.x) + h(3)) % 3) sw(p, 'hk_cot_n'); else if (p.lm === 'chest') sw(p, 'hk_chest_n'); }
  tables.forEach((t, i) => { t.hmfNew = t.lm === 'inn_table_long' || (i + h(4)) % 2 === 0; if (t.lm === 'inn_table_long') sw(t, 'hk_table_set_x', .2); });
  for (const c of chairs) { let b = null, bd = 9; for (const t of tables) { const d = Math.hypot(t.x - c.x, t.y - c.y); if (d < bd) { bd = d; b = t; } } if (b && b.hmfNew) sw(c, HOMEF_CHAIR[c.lm]); }
  // what is on the floor already, then the loose pieces by the walls
  R.each(p => { if (/rug|hanging|mugs/.test(p.lm || '')) return; if (p.lm === 'counter') return R.take(p.x + (p.len || 3) / 2, p.y - .7, (p.len || 3) + .6, 2.8); const t = /table_long/.test(p.lm || '') ? 2.6 : /table|hearth/.test(p.lm || '') ? 1.8 : 1; R.take(p.x, p.y, t, t > 1 ? 1.5 : .9); });
  if (!tables.length) {   // Brackenwold's and Moonglen's inns had bare floors
    const hx = R.x1 - 1.2; lm('inn_hearth', hx, R.y0 + .95); R.take(hx, R.y0 + .8, 1.9, 1.9); const c = lm('hanging', (R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2); c.spr = 'ic_wheel'; c.d += 1.2; LIGHTS.push({ x: c.x, y: c.y, r: 5.5 }); R.take((R.x0 + R.x1) / 2, R.y0 + .9, 1.6, 1.8); R.table('set', 4, 1); R.table('bare', 4); R.wall('hk_keg', 2, .4); }
  R.corner('hk_candles', 1); if (B.w * B.h >= 100) { R.wall('hk_bookcase', 2, HOMEF_FRONT); R.corner('hk_candles', 4); } R.corner('hk_apples', 2); R.corner('hk_barrel', 3); if (B.w * B.h >= 72) R.wall('hk_bench', 3);
  for (const q of parts) for (let ty = q.y; ty < q.y + q.h; ty++) for (let tx = q.x; tx < q.x + q.w; tx++) for (const p of PIECES.get(ty * W + tx) || []) { if (p.lm === 'inn_hearth') LIGHTS.push({ x: p.x - .5, y: p.y + .6, r: 4, kind: 'fire' }); if (p.lm === 'inn_rug' && !p.grp) { p.x -= HOMEF_RUG[0]; p.y -= HOMEF_RUG[1]; p.d = p.x + p.y - 6; } }   // hearths light the room, rugs lie under the furniture
  HOMEF.inns.push({ B, put: R.put });
}
/* upstairs: the same places and colliders (storeyFurnish), new beds, chests and stools in them; the bed's head to its wall, so a sleeper's place at its side stays clear */
function hmfUpstairs(st) {
  const M = { int_bed: 'hk_cot_n', int_chest: 'hk_chest_n', int_stool: 'hk_stool' }; let i = 0;
  for (const p of st.up) { const id = M[p.id]; if (!id || !ENV_SPR[id]) continue; if (p.id === 'int_bed' && i++ % 3 === 2) continue; p.id = id; p.hmf = 1; if (id === 'hk_cot_n') p.y += .22; }
}
function homeFurnish() {
  HOMEF.homes.length = HOMEF.inns.length = HOMEF.works.length = 0; if (!HOMEF.on || !ENV_SPR.hk_table_set_x) return;
  for (const B of KBUILD.slice()) { if (B.main) continue; if (B.kind === 'home' || (B.role === 'house' && !B.id)) hmfHome(B); else if (B.kind === 'inn' || /_inn$/.test(B.role || '')) hmfInn(B); else hmfWork(B); }
  for (const st of STOREYS) hmfUpstairs(st);
}
/* ================= SHOPS, WORKSHOPS, TEMPLES AND THE CASTLE =================
   The same kit and the same rule (pictures only). Each room has a trade; the trade says which of today's pieces are drawn with the new ones
   (swap), what stands by the walls (wall: tall pieces, used from the front; low: chests, stands and benches), what lies in the corners, what
   is on the counter (top), what hangs on the walls (hang), and the carpet's colour. Big rooms get more of it. Forge, anvil, vats, stalls,
   bars, thrones, armour stands and the decoration kit's pieces stay as they were. */
const HOMEF_TRADE = {
  bank: { shelf: 'case_scrolls', wall: ['bookcase'], low: ['hoard', 'chest', 'hoard'], corner: ['candles', 'vase'], top: 'coins', hang: 'red', carpet: 'red', light: 1 },
  smith: { shelf: 'case_goods', wall: ['smithbench'], low: ['weapons', 'chest'], corner: ['barrel', 'bucket', 'crates'], top: 'goods', hang: 'shield', light: 0 },
  arms: { shelf: 'case_goods', wall: ['smithbench'], low: ['weapons', 'weapons', 'chest'], corner: ['dummy', 'crates'], top: 'goods', hang: 'shield', carpet: 'brown', light: 1 },
  goods: { shelf: 'case_goods', wall: ['case_goods', 'cabinet'], low: ['chest', 'keg'], corner: ['crates', 'apples', 'crate_carrot', 'barrel', 'vase'], top: 'goods', hang: 'pegs', carpet: 'brown', light: 1 },
  potions: { shelf: 'case_potions', wall: ['case_potions', 'cabinet', 'bookcase'], low: ['chest'], corner: ['cauldron', 'candles', 'vase'], top: 'bottles', hang: 'wallshelf', carpet: 'green', light: 1 },
  books: { shelf: 'bookcase', wall: ['bookcase', 'case_scrolls', 'bookcase'], low: ['chest'], corner: ['lectern', 'candles', 'candles'], top: 'books', hang: 'blue', carpet: 'blue', table: 'books', light: 1 },
  hall: { shelf: 'case_scrolls', wall: ['bookcase', 'cabinet'], low: ['chest'], corner: ['candles', 'lectern', 'vase'], top: 'books', hang: 'red', carpet: 'red', table: 'bare', light: 1 },
  guild: { shelf: 'case_goods', wall: ['cabinet', 'bookcase'], low: ['keg', 'weapons', 'chest'], corner: ['barrel', 'candles', 'crates'], hang: 'blue', carpet: 'brown', light: 1 },
  barracks: { shelf: 'case_goods', wall: ['cabinet'], low: ['weapons', 'chest', 'weapons', 'chest'], corner: ['dummy', 'barrel', 'candles', 'dummy'], hang: 'red', table: 'set', light: 1 },
  kitchen: { shelf: 'case_goods', wall: ['case_goods', 'cabinet', 'case_goods'], low: ['keg', 'keg'], corner: ['cauldron', 'apples', 'crate_carrot', 'crate_apple', 'barrel', 'bucket'], top: 'goods', hang: 'pegs', table: 'bare', light: 1 },
  craft: { shelf: 'case_goods', wall: ['workbench', 'case_goods'], low: ['chest'], corner: ['crates', 'bucket', 'barrel'], top: 'goods', hang: 'pegs', light: 1 },
  store: { shelf: 'case_goods', wall: ['case_goods', 'workbench'], low: ['keg'], corner: ['crates', 'barrel', 'crates', 'crate_apple', 'barrel', 'crates'], top: 'goods', light: 1 },
  music: { shelf: 'case_scrolls', wall: ['case_scrolls', 'cabinet'], low: ['chest'], corner: ['candles', 'vase', 'lectern'], hang: 'blue', carpet: 'blue', light: 1 },
  temple: { shelf: 'bookcase', wall: ['bookcase'], low: ['chest'], corner: ['candles', 'candles', 'lectern', 'candles'], hang: 'blue', light: 1, altar: 1 },
  tomb: { corner: ['candles', 'candles'], hang: 'red', light: 0, altar: 1 },
  throne: { wall: ['bookcase', 'cabinet', 'bookcase'], low: ['hoard', 'chest'], corner: ['candles', 'candles', 'vase'], hang: 'red', light: 1, feast: 1 },
  stable: { corner: ['bucket', 'crate_carrot', 'barrel'], light: 0 } };
function hmfTrade(B) {
  const r = (B.role || '').replace(/^(ab|mynoc|vespar|skara|moon)_/, ''), k = B.kind;
  if (k === 'throne' || k === 'barracks' || k === 'temple' || k === 'tomb' || k === 'stable' || k === 'bank' || k === 'music') return k; if (k === 'chapel') return 'temple'; if (k === 'kitchen') return k; if (k === 'hold') return 'guild';
  const T = [[/^bank(er)?$|mint/, 'bank'], [/^(forge|smith)$/, 'smith'], [/^(armoury|armourer|arms|jeweller|trainer|oath|rangers)$/, 'arms'], [/^(mortar|apothecary|reagents|mage|spire|healer.*|ward|mercy)$/, 'potions'], [/^(library|council|scribe|observatory|petition|charter|college_hall|architect)$/, 'books'],
    [/^(office|customs|eastward|harbour|hall|keep|bw_keep)$/, 'hall'], [/^(guild|guildhall)$/, 'guild'], [/^(butcher|fish_w|fishhall)$/, 'kitchen'], [/^music$/, 'music'], [/^(joinery|tinker|workshop|bowyer|fletcher|shipwright|tannery)$/, 'craft'], [/^(ware\d|warehouse|stores|weigh)$/, 'store'], [/^stable$/, 'stable']];
  for (const [re, t] of T) if (re.test(r)) return t; return 'goods';
}
/* a carpet laid along x or y, one tile at a time so that each part is drawn when its own tile is; w is its width */
const HOMEF_CARPET = { red: ['#6e2029', '#87303a', '#c09a4c'], blue: ['#26395e', '#35507c', '#b9a468'], green: ['#27483a', '#38614d', '#b9a468'], brown: ['#5a3a26', '#74503a', '#b08a54'] };
function hmfCarpet(x0, y0, len, w, ax, col) {
  const [base, mid, gold] = HOMEF_CARPET[col], n = Math.max(1, Math.round(len));
  for (let i = 0; i < n; i++) { const a = i * len / n, b = (i + 1) * len / n, p = place('__lm', ax === 'x' ? x0 + (a + b) / 2 : x0 + w / 2, ax === 'x' ? y0 + w / 2 : y0 + (a + b) / 2); p.lm = 'carpet'; p.hmf = 1; p.d = p.x + p.y - 6;
    const P = (u, v) => ax === 'x' ? [SX(x0 + u, y0 + v), SY(x0 + u, y0 + v)] : [SX(x0 + v, y0 + u), SY(x0 + v, y0 + u)], q = (g, c, u0, v0, u1, v1) => annPoly(g, c, [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]), s = i === 0 ? .07 : 0, e = i === n - 1 ? .07 : 0, m = (a + b) / 2;
    p.draw = g => { q(g, base, a, 0, b, w); q(g, gold, a + s, .1, b - e, .15); q(g, gold, a + s, w - .15, b - e, w - .1); if (s) q(g, gold, a + .1, .1, a + .15, w - .1); if (e) q(g, gold, b - .15, .1, b - .1, w - .1);
      q(g, mid, a + s * 3, .24, b - e * 3, w - .24); annPoly(g, base, [P(m - .3, w / 2), P(m, w * .3), P(m + .3, w / 2), P(m, w * .7)]); annPoly(g, gold, [P(m - .1, w / 2), P(m, w * .42), P(m + .1, w / 2), P(m, w * .58)]); }; }
}
const HOMEF_TOP = .95;   // the height of a counter's top
/* where the keepers outside Abeerdoom stand (Abeerdoom's come from AB_PEOPLE); tests/world-smoke/homes.py finds any that is missing */
const HOMEF_KEEPERS = [[67.5, 274.5], [84.0, 274.5], [82.6, 272.6], [102.0, 274.0], [67.5, 324.5], [81.5, 324.5], [102.0, 324.5], [1409.5, 387.4], [1407.5, 386.7], [1403.6, 387.6], [1406.3, 397.7], [1404.5, 397.7], [1375.3, 385.6], [1387.5, 386.7], [1385.8, 388.6], [1446.4, 398.3], [1356.5, 393.2], [1370.6, 372.6], [1372.8, 372.5], [1417.5, 372.0], [1419.7, 373.5], [1390.5, 413.7], [1392.7, 413.7], [1421.5, 397.6], [1421.3, 396.6], [1421.5, 398.8], [1368.3, 407.5], [1368.4, 405.6], [1346.3, 410.5], [1344.4, 409.4], [1346.5, 410.3], [1423.7, 384.7], [1420.7, 385.5], [1406.5, 371.8], [1403.5, 370.4], [1413.7, 398.3], [1413.9, 398.8], [1345.3, 393.5], [1343.3, 394.7], [1342.4, 392.4], [1458.5, 413.3], [1460.3, 414.2], [1868.5, 773.4], [1881.0, 773.0], [1849.5, 735.4], [1861.5, 735.4], [1886.5, 735.4], [1912.5, 775.4], [827.5, 850.4], [825.5, 877.6], [824.3, 877.4], [846.5, 877.6], [845.3, 877.4], [905.5, 877.6], [924.5, 877.6], [2335.4, 923.6], [2333.8, 920.9], [2325.5, 834.6], [2371.5, 834.6], [2369.8, 836.4], [2326.8, 795.4], [2328.0, 795.4], [2327.5, 745.4], [2325.8, 743.4], [2328.2, 744.0], [2326.1, 745.6], [2345.8, 649.4]];
function hmfWork(B) {
  const R = hmfRoom(B), trade = hmfTrade(B), T = HOMEF_TRADE[trade], h = k => hmfHash(B.x, B.y, k), area = B.w * B.h, big = Math.min(4, 1 + Math.floor(area / 60)), w = B.w, d = B.h, mid = R.x0 + w / 2;
  const old = {}, sw = (p, id, dd) => { const z = HOMEF_SIZE[id]; if (!ENV_SPR[id] || z && (p.x - z[0] / 2 < R.x0 || p.x + z[0] / 2 > R.x1 || p.y - z[1] / 2 < R.y0 || p.y + z[1] / 2 > R.y1)) return;   // a piece too long for its place stays as it was
    p.draw = (g, q) => envDraw(g, id, q.x, q.y); p.hk = id; if (dd) p.d += dd; R.put.push([id, p.x, p.y]); }, drop = p => { const k = Math.floor(p.y) * W + Math.floor(p.x), a = PIECES.get(k), i = a ? a.indexOf(p) : -1; if (i >= 0) a.splice(i, 1); };
  R.each(p => { if (p.lm) (old[p.lm] = old[p.lm] || []).push(p); }); const of = k => old[k] || [], bare = !Object.keys(old).length;
  // today's pieces, drawn anew where they stand
  of('shelf').forEach((p, i) => { if (T.shelf) sw(p, 'hk_' + T.shelf + '_n'); }); of('bench').forEach(p => sw(p, 'hk_bench_x')); of('stool').forEach(p => sw(p, 'hk_stool')); of('bed').forEach((p, i) => { if (i % 3 !== 2) sw(p, 'hk_cot_n'); }); of('lamps').forEach(p => { sw(p, 'hk_candles'); LIGHTS.push({ x: p.x - .5, y: p.y - .5, r: 3.5 }); });
  if (trade !== 'tomb') of('chest').forEach(p => sw(p, 'hk_chest_n')); of('crates').forEach(p => sw(p, 'hk_crates')); of('workbench').forEach(p => sw(p, 'hk_workbench_n')); of('strongbox').slice(0, 1).forEach(p => sw(p, 'hk_chest_n')); of('dummy').forEach(p => sw(p, 'hk_dummy')); of('rack').forEach((p, i) => { if (i % 2) sw(p, 'hk_weapons_n'); });
  of('table').forEach((p, i) => { if (p.long) sw(p, 'hk_table_' + (i % 2 ? 'set' : T.table || 'bare') + '_x', .2); });
  // the carpets: today's flat boards become woven ones; a nave or a throne hall gets one from the door to the far end
  const th = of('ab_throne')[0]; for (const p of of('rug')) { drop(p); if (th || T.altar) continue; const L = Math.max(2.2, p.len || 1.6), c = T.carpet || 'brown'; hmfCarpet(p.x - L / 2, p.y - .6, L, 1.2, 'x', c); }
  const dr = B.door; if (th) hmfCarpet(th.x - .9, th.y + 1.2, R.y1 - th.y - 1.5, 1.8, 'y', 'red');
  if (T.altar && trade === 'temple' && dr && (dr.side === 'S' || dr.side === 'N')) { const s = of('stage')[0], x = dr.x + .5; if (dr.side === 'S') hmfCarpet(x - .8, R.y0 + 2.4, d - 2.7, 1.6, 'y', 'blue'); else hmfCarpet(x - .8, R.y0 + .4, d - 2.9, 1.6, 'y', 'blue'); void s; }
  for (const s of T.altar ? of('stage') : []) { const p = R.add('hk_altar_x', s.x, s.y - .1, { h: .16, d: s.x + s.y + .6 }); void p; for (const o of [-1, 1]) { R.add('hk_candles', s.x + o * 1.7, s.y, { h: .16, d: s.x + s.y + .5 }); } LIGHTS.push({ x: s.x - .5, y: s.y, r: 5 }); }
  // what is on the counters
  for (const c of T.top ? of('counter') : []) { const n = c.len || 3; for (let i = 0; i < n - .5; i += 3) R.add('hk_top_' + (i % 2 ? 'books' : T.top), c.x + .8 + i, c.y, { h: HOMEF_TOP, d: c.x + n + c.y + .3 }); }
  // what stands on the floor already, and where the keepers stand
  R.each(p => { if (p.hmf && !/altar|candles/.test(p.id)) return; if (/rug|carpet|hanging|mugs|scales/.test(p.lm || '')) return; const k = p.lm || p.id; if (k === 'counter') return R.taken.push([p.x - .5, p.y - 1.6, p.x + (p.len || 3) + .3, p.y + .8]); if (k === 'stage') return R.take(p.x, p.y, (p.len || 4) + .4, 2.4); if (k === 'stall') return R.take(p.x, p.y, 3, 3.2); const l = /table|bench/.test(k) ? 2.3 : /throne|canopy/.test(k) ? 3.4 : 1.2; R.take(p.x, p.y, l, l > 3 ? 3.4 : 1); });
  for (const q of AB_PEOPLE) if (B.town === 'abeerdoom' && 'ab_' + q[2] === B.id) R.take(R.x0 + q[3], R.y0 + q[4], 1, 1); for (const q of HOMEF_KEEPERS) if (R.x0 <= q[0] && q[0] < R.x1 && R.y0 <= q[1] && q[1] < R.y1) R.take(q[0], q[1], 1, 1);
  for (const q of STATIONS) if (q.x >= R.x0 && q.x < R.x1 && q.y >= R.y0 && q.y < R.y1) R.taken.push([q.x - .4, q.y - .4, q.x + 1.4, q.y + 1.9]);   // forge, anvil, bench and fire, and the step before them
  if (th) R.take(th.x, (th.y + R.y1) / 2, 3.2, R.y1 - th.y); else if (T.altar) R.take(dr ? dr.x + .5 : mid, (R.y0 + R.y1) / 2, 3, d);
  // new pieces by the walls, in the corners and in the middle
  if (T.feast) for (const x of [R.x0 + w * .22, R.x0 + w * .78]) for (const y of [R.y0 + d * .55]) { const r = [x - 1.1, y - 1.1, x + 1.1, y + 1.1]; if (!R.free(r)) continue; R.taken.push(r); R.add('hk_table_set_x', x, y, { d: x + y + .2 }); for (const [o, id, f] of [[-.75, 'hk_chair_s', 0], [.75, 'hk_chair_n', .3]]) for (const t of [-.5, .5]) R.add(id, x + t, y + o, { d: x + y + t + o + f }); }
  const lim = area < 30 ? 1 : area < 60 ? 2 : big + 1; (T.wall || []).slice(0, lim).forEach((k, i) => R.wall('hk_' + k, i + 2, HOMEF_FRONT)); (T.low || []).slice(0, lim).forEach((k, i) => R.wall('hk_' + k, i + 5, .3));
  if (area >= 60 && T.table && !of('table').length) R.table(T.table, 4, false);
  (T.corner || []).slice(0, area < 30 ? 2 : 2 + big).forEach((k, i) => { const q = R.corner('hk_' + k, i); if (q && k === 'candles') LIGHTS.push({ x: q.x - .5, y: q.y - .5, r: 3.5 }); });
  // on the north and west walls, between the windows' places and clear of tall pieces and doors
  if (T.hang) { const id = /red|blue/.test(T.hang) ? 'hk_banner_' + T.hang : 'hk_' + T.hang, tall = R.put.filter(p => /bookcase|case_/.test(p[0])).map(p => [p[1], p[2]]), step = 4, clear = (x, y) => !tall.some(t => Math.hypot(t[0] - x, t[1] - y) < 1.1) && !DOORS.some(o => { const m = doorMid(o); return Math.hypot(m[0] - x, m[1] - y) < 1.3; });
    let n = 0; for (let x = R.x0 + 2; x < R.x1 - .8 && n < 6; x += step) if (clear(x, R.y0)) { R.add(id + '_n', x, R.y0 + .22, { d: x + R.y0 + .6 }); n++; } n = 0; for (let y = R.y0 + 2; y < R.y1 - .8 && n < 5; y += step) if (clear(R.x0, y)) { R.add(id + '_w', R.x0 + .22, y, { d: R.x0 + y + .6 }); n++; } }
  if (T.light) { const nx = Math.max(1, Math.round(w / 8)), ny = Math.max(1, Math.round(d / 8)), spr = area >= 50 ? 'ic_wheel' : 'ic_lantern'; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = R.x0 + (i + .5) * w / nx + .5, y = R.y0 + (j + .5) * d / ny + .5; if (area >= 90) {   // a hall's lights stand on the floor, where there is room
      const at = [[x, y], [x + 1.5, y], [x - 1.5, y], [x, y + 1.5], [x, y - 1.5]].find(q => R.free([q[0] - .35, q[1] - .35, q[0] + .35, q[1] + .35])); if (at) { R.take(at[0], at[1], .7, .7); R.add('hk_candles', at[0], at[1]); LIGHTS.push({ x: at[0] - .5, y: at[1] - .5, r: 5 }); } continue; }
    const c = hmfLm('hanging', x, y); c.spr = spr; c.d += 1.2; LIGHTS.push({ x, y, r: 4.5 }); } }
  HOMEF.works.push({ B, trade, put: R.put, bare });
}
Object.assign(window.__SF, { HOMEF, HOMEF_SIZE, homeFurnish });
