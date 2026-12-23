/* ================= FURNISHED HOMES AND INNS (docs/art/HOME_KIT_V1.md) =================
   The home-v1 kit (Fantasy Props MegaKit, CC0, rendered with the game camera) laid out room by room, mixed with the furniture the towns
   already had. It runs at the end of the world's building, after the stairs, on fixed data and the building's own place (no dice), and only
   places pictures: nothing here has a collider and no tile changes, so paths, saves and the server's map stay as they were. The seats of
   an inn (ANN.seatMap) keep their places; only the chair under them changes. A player's own house is never touched.
     homes  0 poor    today's furniture stays, with a few plain things beside it
            1 plain   one new bed beside the old one, a bare table with two chairs, a cabinet or a cask rack, a chest
            2 rich    new beds, a laid table with four chairs on a rug, a bookcase, a cabinet, candles, casks
   ?homes=old leaves every room as it was. */
const HOMEF = { on: !/[?&]homes=old/.test(location.search), homes: [], inns: [] };
const hmfHash = (x, y, k) => Math.abs((hash(Math.round(x), Math.round(y)) * 31 + k * 7919) >> 4);
/* a piece's floor size along x and y, in tiles */
const HOMEF_SIZE = { hk_bed_blue_n: [1.5, 1.95], hk_bed_green_n: [1.5, 1.95], hk_bed_blue_w: [1.95, 1.5], hk_bed_green_w: [1.95, 1.5], hk_cot_n: [1.15, 1.5], hk_cot_w: [1.5, 1.15], hk_bookcase_n: [1.2, .36], hk_bookcase_w: [.36, 1.2], hk_cabinet_n: [1.3, .36], hk_cabinet_w: [.36, 1.3],
  hk_night_n: [.52, .3], hk_night_w: [.3, .52], hk_keg_n: [1.2, .65], hk_keg_w: [.65, 1.2], hk_chest_n: [1, .6], hk_chest_w: [.6, 1], hk_bench_x: [1.85, .36], hk_bench_y: [.36, 1.85],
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
  HOMEF.homes.length = HOMEF.inns.length = 0; if (!HOMEF.on || !ENV_SPR.hk_table_set_x) return;
  for (const B of KBUILD.slice()) { if (B.main || B.open) continue; if (B.kind === 'home' || (B.role === 'house' && !B.id)) hmfHome(B); else if (B.kind === 'inn' || /_inn$/.test(B.role || '')) hmfInn(B); }
  for (const st of STOREYS) hmfUpstairs(st);
}
Object.assign(window.__SF, { HOMEF, HOMEF_SIZE, homeFurnish });
