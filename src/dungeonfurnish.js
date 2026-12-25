/* ================= DUNGEON FURNISHING (kit dungeonfurn-v1, docs/art/DUNGEON_FURNISHING_V1.md) =================
   Each dungeon's halls get their own things: a drowned chapel, a decayed manor, a mine, treasure halls, crypts, a dragon cult's lair.
   Pictures only. Laid out last, on its own seeded stream, from what already stands there: nothing here has a collider or a tile, so walking,
   sight, spawns, loot and saves are untouched (PIECES is not added to either). Two sorts, both chosen so nothing can hide behind them:
     wall pieces   stand on a hall's far walls (north, west) only, where the rock behind is solid as high as they reach. They are drawn in
                   narrow strips sorted against the wall itself, so whoever stands before one is always drawn over it
     floor pieces  lie flat and are drawn with the ground, under the marks of blows and spells, bodies, loot and everybody
   Kept clear: stairs, chests, lamps, ore, levers, false walls, passages, water, the blood channels, and every prop already there.
   ?dungeons=old leaves the halls as they were. */
const DUNF = { on: !/[?&]dungeons=old/.test(location.search), lv: {}, n: 0 };
/* what each dungeon has. wall: [name, tiles wide, metres high, metres deep, weight on each level (the last one repeats), light radius]
   floor: [name, weight on each level]; run: a carpet down some halls; seal: the picture in the middle of the boss's hall;
   land: the dungeon's one great piece [name, tiles wide, metres high, metres deep, light radius], on the far wall of the boss's hall
   (Hollowdeep has none: nothing is added to its drawing)
   down: the piece that says what waits below [name, tiles wide, metres high, metres deep, light radius], on the far wall nearest the stairs
   down, on every level that has them (Hollowdeep has none) */
const DUNF_KIT = {
  bell: { hero: ['organ', 'window', 'saint'], run: 'run', seal: 'mosaic', runs: [0, .6, .5], land: ['great', 3.4, 3.4, 1.7, 3.2], down: ['carillon', 2.6, 2.6, 1, 2.4],
    wall: [['window', 1.5, 2.3, .3, [1, 4, 4], 2], ['organ', 2.2, 2.2, .95, [0, 1, 1]], ['saint', 1.2, 2.1, .45, [1, 3, 3]], ['votive', 1.5, 1.2, .6, [2, 3, 3], 2.2], ['boat', 2.8, 1, 1.1, [3, 1, 1]], ['hymns', 1.3, 1.6, .6, [1, 3, 2]], ['cargo', 1.9, 1.1, .75, [5, 1, 1]], ['font', 1.1, 1, 1, [1, 2, 1]]],
    floor: [['glass', [1, 4, 4]], ['books', [1, 4, 2]], ['boards', [4, 2, 2]], ['star', [3, 3, 3]], ['pool', [4, 4, 5]]] },
  liarskeep: { hero: ['hearth', 'harpsi'], run: 'run', seal: 'mask', runs: [.6, .5, .7], land: ['glass', 3.8, 3.6, .7, 3], down: ['masks', 2.6, 2.7, .75, 2.2],
    wall: [['hearth', 2.3, 1.45, .85, [2, 2, 2]], ['harpsi', 2.1, 1.6, 1.1, [2, 1, 2], 1.6], ['clock', .8, 2.3, .5, [3, 3, 3]], ['sofa', 2.2, 1.1, 1.05, [3, 2, 2]], ['portraits', 1.7, 1.1, .4, [3, 4, 4]], ['sheeted', 1.2, 1.2, 1, [2, 3, 3]], ['wardrobe', 1.4, 2, .65, [2, 3, 1]]],
    floor: [['rug', [3, 2, 3]], ['letters', [3, 4, 3]], ['cards', [3, 2, 2]], ['glass', [2, 4, 4]], ['petals', [2, 2, 3]]] },
  hollowdeep: { hero: ['shore', 'bunk'], run: 'run', seal: 'crack', runs: [.8, .7, .4],
    wall: [['shore', 2.2, 1.7, .75, [4, 4, 5], 2], ['bunk', 2.1, 1.5, 1.2, [4, 2, 0]], ['mess', 1.9, 1.1, 1.15, [3, 1, 0], 2], ['sacks', 2, .9, .95, [3, 4, 2]], ['kegs', 1.6, 1.1, .85, [1, 3, 3]], ['board', 1.6, 1.7, .4, [3, 2, 1]]],
    floor: [['tools', [3, 3, 3]], ['gravel', [3, 4, 6]], ['rope', [3, 2, 1]], ['ore', [2, 3, 3]]] },
  giltmaw: { hero: ['spout', 'relief', 'guard'], run: 'run', seal: 'serpent', runs: [.6, .6, .7], land: ['maw', 3.6, 3.3, 1.7, 3.2], down: ['gilded', 2.5, 2.1, 1.35, 2],
    wall: [['shelves', 1.8, 1.6, .75, [2, 3, 4]], ['spout', 1.4, 2, 1.1, [1, 2, 2]], ['heap', 2.1, 1.1, 1.1, [1, 3, 5]], ['guard', .9, 2.2, .8, [3, 3, 3]], ['vases', 1.7, 1.1, .85, [4, 3, 2]], ['relief', 2.1, 1.7, .3, [4, 3, 3]]],
    floor: [['coins', [2, 4, 6]], ['trail', [2, 3, 3]], ['skin', [3, 3, 2]], ['plates', [1, 2, 4]], ['sand', [4, 2, 1]]] },
  sorrowstone: { hero: ['loculi', 'waxwall', 'mourners'], run: 'run', seal: 'eye', runs: [.4, .4, .5, .6], land: ['weeper', 3.3, 3.4, 1.3, 3.2], down: ['ossuary', 2.6, 2.9, .85, 2.6],
    wall: [['loculi', 2.1, 1.6, .55, [4, 4, 3, 3], 2], ['waxwall', 1.8, .9, .85, [2, 2, 2, 3], 2.6], ['upright', 1.8, 2, .9, [2, 3, 4, 3]], ['urns', 1.6, 1.5, .75, [3, 3, 3, 2]], ['drape', 2, 2, .6, [2, 2, 2, 4], 1.8], ['mourners', 1.7, 1.6, .65, [3, 2, 2, 3], 1.8]],
    floor: [['ledger', [4, 4, 3, 2]], ['petals', [4, 3, 2, 3]], ['bones', [1, 3, 4, 4]], ['wax', [2, 2, 2, 3]], ['dust', [3, 3, 3, 2]]] },
  wyrmhold: { hero: ['skull', 'reliquary', 'wing'], run: 'run', seal: 'circle', runs: [.5, .5, .5, .6], land: ['furnace', 3.6, 3.5, 1.4, 3.6], down: ['oathstone', 2.4, 3.1, 1.25, 2.4],
    wall: [['skull', 1.8, 2, 1.6, [1, 1, 2, 2], 1.8], ['spine', 2.6, 1.4, 1.1, [2, 2, 3, 3]], ['nest', 1.9, .8, 1.5, [1, 1, 3, 2]], ['reliquary', 1.6, 2.1, .75, [2, 3, 2, 3], 2], ['scrolls', 1.4, 1.6, .85, [2, 4, 1, 1]], ['arms', 1.7, 1.9, .6, [5, 2, 1, 1]], ['wing', 2.3, 2, .55, [2, 2, 2, 2]]],
    floor: [['claw', [3, 2, 4, 4]], ['scales', [2, 2, 4, 4]], ['ash', [2, 2, 4, 3]], ['bones', [2, 2, 3, 3]], ['wax', [1, 4, 1, 3]]] },
};
const dunfSpan = (a, b) => { const n = Math.ceil((b - a) * 2), out = []; for (let i = 0; i <= n; i++) out.push(a + (b - a) * i / n); return out; };   // points at most half a tile apart, both ends included
const dunfId = (dg, n) => 'dp_' + DUN_KEY[dg] + '_' + n;
const dunfRooms = L => L.dg === 'bell' ? (DUNF.bell || {})[L.id] : ({ liarskeep: LK, hollowdeep: HD, giltmaw: GMW, sorrowstone: SRS, wyrmhold: WHS }[L.dg] || { rooms: {} }).rooms[L.zone];
function dungeonFurnish() {
  if (!DUNF.on) return;
  for (const L of LEVELS) { const K = DUNF_KIT[L.dg], rooms = dunfRooms(L); if (!K || !rooms || !ENV_SPR[dunfId(L.dg, K.wall[0][0] + '_n')]) continue; dunfLevel(L, K, rooms, LEVELS.filter(l => l.dg === L.dg).indexOf(L)); }
}
function dunfLevel(L, K, rooms, depth) {
  const r = mulberry(91000 + L.id * 17), out = DUNF.lv[L.id] = { wall: [], floor: [] }, at = (list, i) => list[Math.min(i, list.length - 1)];
  // what is there already: every prop of this level, as a circle to keep out of
  const props = []; for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { const a = PIECES.get(y * W + x); if (a) for (const p of a) if (p.dun) props.push([p.x, p.y]); }
  const near = (list, x, y, d) => list.some(q => Math.abs(q[0] - x) < d && Math.abs(q[1] - y) < d);
  const keep = [], rock = (x, y) => tAt(x, y) === T.WL && !(L.dg === 'liarskeep' && Object.values(LK.falseWalls).some(f => f.some(w => Math.abs(w[0] - x) + Math.abs(w[1] - y) <= 2)));
  for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { const t = tAt(x, y); if (t !== T.WL && t !== T.CF) keep.push([x + .5, y + .5, t]); }
  for (const c of L.dg === 'wyrmhold' ? WHS.channels : []) for (let x = c.x0; x <= c.x1; x += .9) keep.push([x, (c.y0 + c.y1) / 2]);
  const tall = (id, w, h, cx, cy, n) => {   // the rock behind must be solid as far as the piece reaches up the screen
    for (let k = 0; k <= Math.ceil(h * 1.25); k++) for (const s of dunfSpan(-w / 2, w / 2)) { const x = n ? cx + s - k : cx - 1 - k, y = n ? cy - 1 - k : cy + s - k; if (!rock(Math.floor(x), Math.floor(y))) return false; } return true; };
  const pick = (list, i) => { const w = list.map(q => at(q[i], depth)); let q = r() * w.reduce((a, b) => a + b, 0); for (let k = 0; k < list.length; k++) if ((q -= w[k]) < 0) return list[k]; return list[0]; };
  const wall = (o, q, n, mid, used, had) => {   // piece q with its middle at `mid` along the hall's north (n) or west wall
    const [name, w, h, dep, , light] = q, id = dunfId(L.dg, name + (n ? '_n' : '_w')), x = n ? mid : o.x, y = n ? o.y : mid, a = mid - w / 2, b = mid + w / 2, len = n ? o.w : o.h;
    if (!ENV_SPR[id] || (had[name] || 0) >= (q[1] > 2 || o.w < 14 ? 1 : 2) || used.some(u => u[2] === name) && len < 12 || a < (n ? o.x : o.y) + .1 || b > (n ? o.x + o.w : o.y + o.h) - .1 || used.some(u => a < u[1] + .5 && b > u[0] - .5) || !tall(id, w, h, x, y, n)) return false;
    for (const s of dunfSpan(a, b)) { const px = n ? s : x + dep / 2, py = n ? y + dep / 2 : s; if (near(props, px, py, .5 + dep / 2) || near(keep, px, py, .75 + dep / 2)) return false; }
    if (STAIRS.some(t => Math.hypot(t.x + .5 - x, t.y + .5 - y) < 2.5)) return false;
    used.push([a, b, name]); had[name] = (had[name] || 0) + 1; out.wall.push({ id, x, y, n, name }); if (light) LIGHTS.push({ x: (n ? x : x + dep) - .5, y: (n ? y + dep : y) - .5, r: light, df: name }); DUNF.n++; return true; };
  const flat = (name, x, y) => { out.floor.push([dunfId(L.dg, 'f_' + name), x, y]); DUNF.n++; };
  const R = rooms.map(() => ({ U: [[], []], had: {} }));
  // by the stairs down: the nearest place on a far wall of this level where the piece fits
  if (K.down) for (const st of STAIRS) {
    if (st.x < L.x0 || st.x >= L.x0 + LV || st.y < L.y0 || st.y >= L.y0 + LV || tAt(st.x, st.y) !== T.SD) continue;
    const q = [K.down[0], K.down[1], K.down[2], K.down[3], null, K.down[4]], spots = [];
    // any stretch of far wall will do, a hall's or a passage's: the middle of the piece by half tiles, rock behind (wall() checks the rest)
    for (const n of [true, false]) for (let line = (n ? L.y0 : L.x0) + 1; line < (n ? L.y0 : L.x0) + LV; line++) for (let mid = (n ? L.x0 : L.y0) + 1; mid < (n ? L.x0 : L.y0) + LV - 1; mid += .5) {
      const d = Math.hypot((n ? mid : line) - st.x - .5, (n ? line : mid) - st.y - .5);
      if (d < 12 && tAt(Math.floor(n ? mid : line - 1), Math.floor(n ? line - 1 : mid)) === T.WL) spots.push({ n, line, mid, d }); }
    // first a spot with no older prop standing in front of it on the screen; failing that, the nearest of any
    const veiled = s => { const x = s.n ? s.mid : s.line, y = s.n ? s.line : s.mid; return props.some(([px, py]) => { const dx = px - x, dy = py - y; return dx + dy > 0 && dx + dy < 5 && Math.abs(dx - dy) < q[1]; }); };
    for (const s of spots.sort((a, b) => veiled(a) - veiled(b) || a.d - b.d)) {
      if (dunfSpan(s.mid - q[1] / 2, s.mid + q[1] / 2).some(v => [.1, q[3] / 2, q[3]].some(u => tAt(Math.floor(s.n ? v : s.line + u), Math.floor(s.n ? s.line + u : v)) !== T.CF))) continue;   // floor under all of it
      const a = s.mid - q[1] / 2 - .2, o = s.n ? { x: a, y: s.line, w: q[1] + .4, h: 4 } : { x: s.line, y: a, w: 4, h: q[1] + .4 }, used = [];
      if (!wall(o, q, s.n, s.mid, used, {})) continue;
      out.down = out.wall[out.wall.length - 1]; rooms.forEach((h, i) => { if ((s.n ? h.y : h.x) === s.line) R[i].U[s.n ? 0 : 1].push(...used); }); break; }
  }
  rooms.forEach((o, i) => {
    const { U, had } = R[i], hero = K.wall.filter(q => K.hero.includes(q[0]) && at(q[4], depth) > 0);
    // the dungeon's one great piece: the middle of the boss hall's north wall, else its west wall, as near the middle as it fits
    if (o.boss && K.land && !out.land) { const q = [K.land[0], K.land[1], K.land[2], K.land[3], null, K.land[4]]; for (const n of [true, false]) { const mid = n ? o.x + o.w / 2 : o.y + o.h / 2; for (let k = 0; k < 15 && !out.land; k++) if (wall(o, q, n, mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2), U[n ? 0 : 1], had)) out.land = out.wall[out.wall.length - 1]; } }
    // the hall's best piece in the middle of its north wall, or as near the middle as it fits
    if (i && hero.length) { const q = hero[Math.floor(r() * hero.length)]; for (let k = 0; k < 9; k++) if (wall(o, q, true, o.x + o.w / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2), U[0], had)) break; }
    for (const n of [true, false]) { const len = n ? o.w : o.h, want = Math.round(len / 3.2); for (let k = 0, made = U[n ? 0 : 1].length; k < 26 && made < want; k++) if (wall(o, pick(K.wall, 4), n, (n ? o.x : o.y) + 1 + r() * (len - 2), U[n ? 0 : 1], had)) made++; }
    const open = (x, y, d) => { for (let dy = -d; dy <= d; dy += d) for (let dx = -d; dx <= d; dx += d) if (tAt(Math.floor(x + dx), Math.floor(y + dy)) !== T.CF) return false; return x - d >= o.x && y - d >= o.y && x + d <= o.x + o.w && y + d <= o.y + o.h && !near(keep.filter(q => q[2] !== T.LP), x, y, d + .5); };
    const seal = o.boss && ENV_SPR[dunfId(L.dg, 'f_' + K.seal)], mx = o.x + o.w / 2, my = o.y + o.h / 2; if (seal) flat(K.seal, mx, my);
    if (!o.boss && i && K.run && r() < at(K.runs, depth)) { const n = o.w >= o.h, c = Math.floor(n ? my : mx) + .5; for (let s = (n ? o.x : o.y) + 1.5; s < (n ? o.x + o.w : o.y + o.h) - 1; s++) { if (r() < .12) continue; const x = n ? s : c, y = n ? c : s; if (open(x, y, .5) && !near(props, x, y, .7)) flat(K.run + (n ? '_x' : '_y'), x, y); } }
    const lit = [], rugs = [], want = Math.round(o.w * o.h / 16); for (let k = 0; k < 60 && lit.length < want; k++) { const x = o.x + .9 + r() * (o.w - 1.8), y = o.y + .9 + r() * (o.h - 1.8); if (!open(x, y, .8) || near(lit, x, y, 1.8) || near(props, x, y, .9) || (seal && Math.hypot(x - mx, y - my) < 3.6)) continue; const f = pick(K.floor, 1)[0]; if (f === 'rug') { if (lit.length > want / 2 || near(rugs, x, y, 4) || !open(x, y, 1.6) || near(props, x, y, 1.3)) continue; rugs.push([x, y]); } lit.push([x, y]); flat(f, x, y); }
  });
}
/* the floor pictures, over the stone and under everything else */
function dunfGround(g, lv, camX, camY, vw, vh) {
  const D = DUNF.lv[lv]; if (!D) return;
  for (const [id, x, y] of D.floor) { const X = SX(x, y) - camX, Y = SY(x, y) - camY; if (X > -220 && Y > -120 && X < vw + 220 && Y < vh + 120) envDraw(g, id, x, y, 0, .85); }
}
/* the wall pieces as strips 16 px wide: each is as deep as the bit of wall behind it, so it covers the wall and never a body before it */
const DUNF_STRIP = 16;
function dunfStrip(g, p) { const s = ENV_SPR[p.id], im = envIm(s[0]); if (im) g.drawImage(im, s[1] + p.o, s[2], p.w, s[4], p.X + p.o, p.Y, p.w, s[4]); }
function dunfVis(vis, lv, camX, camY, vw, vh) {
  const D = DUNF.lv[lv]; if (!D) return;
  for (const q of D.wall) {
    const s = ENV_SPR[q.id], X = Math.round(SX(q.x, q.y) - s[5]), Y = Math.round(SY(q.x, q.y) - s[6]); if (X + s[3] < camX || Y + s[4] < camY || X > camX + vw || Y > camY + vh) continue;
    if (!q.strips) { q.strips = []; for (let o = 0; o < s[3]; o += DUNF_STRIP) { const c = (o - s[5]) / HW, w = Math.min(DUNF_STRIP, s[3] - o); q.strips.push({ d: q.x + q.y + (q.n ? c : -c - w / HW) + .02, p: { draw: dunfStrip, id: q.id, o, w, X, Y } }); } }
    for (const v of q.strips) vis.push(v);
  }
}
if (window.__SF) Object.assign(window.__SF, { DUNF, DUNF_T: { DUNF, KIT: DUNF_KIT, LEVELS, LV, get LK() { return LK; }, CHESTS, STAIRS, PIECES, ENV_SPR, SX, SY, vis: dunfVis } });
