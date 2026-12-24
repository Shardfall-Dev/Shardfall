/* ================= THE ROYAL CASTLE (docs/art/ROYAL_KIT_V1.md) =================
   Lord Scottish's seat in Abeerdoom, dressed with the royal-v1 kit (our own models, tools/envkit/royal_blender.py): spired towers, an
   arched gate with the royal arms, a porch and turrets on the Great Hall, a paved royal way across the court and the throne room. Runs
   right after homeFurnish, on fixed data, and only changes pictures: nothing here has a collider and no tile changes, so walking, doors,
   guards, saves and the server's map stay as they were. ?castle=old leaves the castle as it was. */
const ROYAL = { on: !/[?&]castle=old/.test(location.search), put: [], under: new Set(), tall: [] };
/* towers stand taller than the renderer's margin under the screen: put in the ones whose foot is just out of view */
function royalTall(vis, camX, camY, vw, vh) {
  for (const p of ROYAL.tall) { const X = SX(p.x, p.y) - camX, Y = SY(p.x, p.y) - camY; if (Y > vh + 40 && Y < vh + 460 && X > -130 && X < vw + 130 && !vis.some(v => v.p === p)) vis.push({ d: p.d, p }); }
}
/* flat stonework baked once per 4×4 tiles, so a whole hall costs a few drawImage calls; paint(tx, ty, poly) draws one tile */
function royalPaving(x0, y0, x1, y1, paint, lift) {
  for (let cy = y0; cy < y1; cy += 4) for (let cx = x0; cx < x1; cx += 4) {
    const ex = Math.min(x1, cx + 4), ey = Math.min(y1, cy + 4); let cv = null;
    const p = place('__lm', (cx + ex) / 2, (cy + ey) / 2, { d: cx + cy - 40 + lift }); p.lm = 'royalfloor'; p.rk = 1;
    p.draw = g => {
      const ox = SX(cx, ey), oy = SY(cx, cy);
      if (!cv) { cv = document.createElement('canvas'); cv.width = Math.ceil(SX(ex, cy) - ox); cv.height = Math.ceil(SY(ex, ey) - oy); const c = cv.getContext('2d');
        const poly = (col, pts) => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => { const X = SX(x, y) - ox, Y = SY(x, y) - oy; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.closePath(); c.fill(); };
        for (let ty = cy; ty < ey; ty++) for (let tx = cx; tx < ex; tx++) paint(tx, ty, poly); }
      g.drawImage(cv, Math.round(ox), Math.round(oy));
    };
  }
}
const rkQuad = (poly, col, x0, y0, x1, y1) => poly(col, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
/* the hall's floor: cream and slate marble, two squares to a tile each way, a royal blue border along the walls */
function royalMarble(H) {
  return (tx, ty, poly) => {
    const edge = tx === H.x || ty === H.y || tx === H.x + H.w - 1 || ty === H.y + H.h - 1, v = hash(tx, ty) % 3;
    if (edge) { rkQuad(poly, '#141f45', tx, ty, tx + 1, ty + 1); rkQuad(poly, ['#24386f', '#283e78', '#213366'][v], tx + .06, ty + .06, tx + .94, ty + .94); return; }
    const dark = (tx + ty) & 1; rkQuad(poly, dark ? '#6a6660' : '#a9a191', tx, ty, tx + 1, ty + 1);
    rkQuad(poly, dark ? ['#8b867e', '#918c84', '#868179'][v] : ['#c6beac', '#ccc5b4', '#beb6a4'][v], tx + .03, ty + .03, tx + .97, ty + .97);
    poly(dark ? 'rgba(255,255,255,.07)' : 'rgba(120,108,90,.16)', [[tx + .12, ty + .3 + v * .2], [tx + .5, ty + .42 + v * .1], [tx + .9, ty + .2 + v * .25], [tx + .52, ty + .5 + v * .1]]);
  };
}
/* the royal way: dressed pale stone with a blue and gold border */
function royalFlags(tx, ty, poly, edgeW, edgeE, axisX) {
  const v = hash(tx * 3, ty * 5) % 4; rkQuad(poly, '#77736a', tx, ty, tx + 1, ty + 1);
  for (const [a, b] of [[0, .5], [.5, 1]]) { const s = ((axisX ? ty : tx) + (a ? 1 : 0)) % 2 * .5, c = ['#b9b4a6', '#c1bcae', '#b0ab9e', '#bdb6a5'][(v + (a ? 2 : 0)) % 4];
    if (axisX) { rkQuad(poly, c, tx + .025, ty + a + .02, tx + Math.max(.05, s) - .02, ty + b - .02); rkQuad(poly, c, tx + s + .02, ty + a + .02, tx + .98, ty + b - .02); }
    else { rkQuad(poly, c, tx + a + .02, ty + .025, tx + b - .02, ty + Math.max(.05, s) - .02); rkQuad(poly, c, tx + a + .02, ty + s + .02, tx + b - .02, ty + .98); } }
  for (const [on, at] of [[edgeW, 0], [edgeE, 1]]) if (on) { const r = at ? [1 - .34, 1 - .08] : [.08, .34], g = at ? [1 - .42, 1 - .36] : [.36, .42];
    for (const [col, k] of [['#24418c', r], ['#b8923f', g]]) if (axisX) rkQuad(poly, col, tx, ty + k[0], tx + 1, ty + k[1]); else rkQuad(poly, col, tx + k[0], ty, tx + k[1], ty + 1); }
}
/* the crown's seal where the way turns: rings and rays inlaid in the court */
function royalSeal(x, y) {
  const p = place('__lm', x, y, { d: x + y - 12 }); p.lm = 'royalseal'; p.rk = 1;
  p.draw = g => {
    const disc = (r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, X = SX(x + Math.cos(a) * r, y + Math.sin(a) * r), Y = SY(x + Math.cos(a) * r, y + Math.sin(a) * r); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } g.fill(); };
    disc(4.3, '#6f6b62'); disc(4.1, '#c4bfb1'); disc(3.55, '#b8923f'); disc(3.42, '#24418c'); disc(2.55, '#b8923f'); disc(2.42, '#d2ccbd');
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, w = .11, r = i % 2 ? 1.75 : 2.35; g.fillStyle = i % 2 ? '#8d8779' : '#24418c'; g.beginPath();
      [[0, 0], [a - w * 2, .75], [a, r], [a + w * 2, .75]].forEach(([b, q], n) => { const X = SX(x + Math.cos(b) * q, y + Math.sin(b) * q), Y = SY(x + Math.cos(b) * q, y + Math.sin(b) * q); if (n) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.fill(); }
    disc(.62, '#b8923f'); disc(.48, '#24418c'); disc(.2, '#d9b65a');
  };
}
function royalDress() {
  ROYAL.put.length = 0; ROYAL.under.clear(); ROYAL.tall.length = 0; const H = AB.b && AB.b.hall; if (!ROYAL.on || !H || !ENV_SPR.rk_tower_a) return;
  const C = AB_PLAN.castle, [tx, ty] = C.throne, mid = H.x + H.w / 2 - 1.5, within = () => P && insideBuild(P.x, P.y) === H;
  const add = (id, x, y, o) => { o = o || {}; const p = place(id, x, y, { d: o.d !== undefined ? o.d : x + y }); p.rk = 1; ROYAL.put.push([id, x, y]); if (o.draw) p.draw = o.draw; return p; };
  /* indoor pieces show when you are in the hall (its roof is off), outdoor ones on the hall when you are not */
  const inside = (id, x, y, o) => add(id, x, y, Object.assign({ draw: (g, q) => { if (within()) envDraw(g, id, q.x, q.y); } }, o));
  const outside = (id, x, y, o) => add(id, x, y, Object.assign({ draw: (g, q) => envDraw(g, id, q.x, q.y, 0, within() ? .18 : 1) }, o));
  /* something tall thins out while you are behind it */
  const tall = (id, high, half) => (g, q) => { const hid = P && P.x + P.y < q.x + q.y && Math.abs(SX(P.x, P.y) - SX(q.x, q.y)) < half && SY(q.x, q.y) - SY(P.x, P.y) < high; envDraw(g, id, q.x, q.y, 0, hid ? .38 : 1); };
  /* a tower stands in the middle of its wall and is wider than it: the wall blocks inside it are not drawn, the ones behind go under it and
     the ones in front of it run out of its side */
  const [wx0, wy0, wx1, wy1] = C.wall, onWall = (v, a, b) => Math.abs(v - (a + 1)) < 1 ? a + 1 : Math.abs(v - b) < 1 ? b : v;
  const tower = (p, id, r, high, half) => { p.x = onWall(p.x, wx0, wx1); p.y = onWall(p.y, wy0, wy1); if (r < 1.6) p.y = p.y < (C.gate[1] + C.gate[3]) / 2 ? C.gate[1] - 2.5 : C.gate[3] + 3.5; p.d = p.x + p.y; p.draw = tall(id, high, half); ROYAL.tall.push(p);
    for (let y = Math.floor(p.y - r - 1); y <= p.y + r; y++) for (let x = Math.floor(p.x - r - 1); x <= p.x + r; x++) if (tAt(x, y) === T.CW && Math.hypot(x + .5 - p.x, y + .5 - p.y) < r + .1) ROYAL.under.add(y * W + x); };
  /* ---- today's castle pieces, drawn anew where they stand ---- */
  const towers = new Set(C.towers.map(String)), gates = new Set(C.gateTowers.map(String)), drop = p => { const a = PIECES.get(Math.floor(p.y) * W + Math.floor(p.x)), i = a ? a.indexOf(p) : -1; if (i >= 0) a.splice(i, 1); };
  for (const [, list] of PIECES) for (const p of list.slice()) {
    if (p.lm === 'ab_tower' && towers.has(String([p.x, p.y]))) tower(p, 'rk_tower_' + (hash(Math.floor(p.x), Math.floor(p.y)) & 1 ? 'a' : 'b'), 1.85, 360, 95);
    else if (p.lm === 'ab_gatetower' && gates.has(String([p.x, p.y]))) tower(p, 'rk_gatetower', 1.45, 310, 75);
    else if (p.lm === 'ab_portcullis' && !p.small) { p.x = 377; p.y = 990.5; p.draw = (g, q) => { const behind = P && P.x < q.x - .6 && P.x > q.x - 7 && Math.abs(P.y - q.y) < 4; envDraw(g, 'rk_gate', q.x, q.y, 0, behind ? .45 : 1); }; }
    else if (p.lm === 'ab_throne') p.draw = (g, q) => envDraw(g, 'rk_throne', q.x, q.y);
    else if (p.lm === 'ab_canopy') p.draw = (g, q) => { if (within()) envDraw(g, 'rk_canopy', q.x, q.y); };
    else if (p.lm === 'ab_pillar') p.draw = (g, q) => { if (within()) envDraw(g, 'rk_pillar', q.x, q.y); };
    else if (/^td_banner/.test(p.id) && p.x > C.wall[0] && p.x < C.wall[2] && p.y > C.wall[1] && p.y < C.wall[3]) p.draw = (g, q) => envDraw(g, 'rk_standard', q.x, q.y);
    else if (p.lm === 'ab_banner') p.draw = (g, q) => envDraw(g, 'rk_standard', q.x, q.y);
    else if (p.lm === 'carpet' && p.x > H.x && p.x < H.x + H.w && p.y > H.y && p.y < H.y + H.h) drop(p);
    else if (/^hk_banner_red_/.test(p.id) && p.x >= H.x && p.x <= H.x + H.w && p.y >= H.y && p.y <= H.y + H.h) drop(p);
  }
  /* ---- the throne room ---- */
  const near = (x, y, r, f) => { const out = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) for (const p of PIECES.get((Math.floor(y) + j) * W + Math.floor(x) + i) || []) if (Math.hypot(p.x - x, p.y - y) < r && f.test(p.id === '__lm' ? p.lm : p.id)) out.push(p); return out; };
  const clear = (x, y, r, f) => near(x, y, r, f).forEach(drop), tallThing = /bookcase|cabinet|hearth|case_|rk_standard|ab_banner/;
  royalPaving(H.x, H.y, H.x + H.w, H.y + H.h, royalMarble(H), 0);
  add('rk_dais', tx, H.y + 2, { d: tx + ty - 18, draw: (g, q) => { if (within()) envDraw(g, 'rk_dais', q.x, q.y); } });
  hmfCarpet(tx - .95, H.y + 4, H.y + H.h - H.y - 4.4, 1.9, 'y', 'blue');
  for (const dx of [-3, 3]) { clear(tx + dx, ty + 2.4, 1.6, /^hk_candles$/); inside('rk_brazier', tx + dx, ty + 2.4); LIGHTS.push({ x: tx + dx - .5, y: ty + 1.9, r: 4.5, kind: 'fire' }); }
  /* windows and banners along the north wall, in turn, wherever nothing tall stands in front and clear of the cloth of estate */
  for (let x = H.x + 2, last = -9, n = 0; x <= H.x + H.w - 2; x += .5) { if (x - last < 3 || Math.abs(x - tx) < 2.6 || near(x, H.y + .5, 1.6, tallThing).length) continue;
    inside(n++ % 2 ? 'rk_wallbanner' : 'rk_glass_n', x, H.y + .2, { d: x + H.y + .6 }); last = x; }
  [['rk_tapestry_w', 2.5], ['rk_glass_w', 5.5], ['rk_tapestry_w', 8.5], ['rk_glass_w', 11.5], ['rk_tapestry_w', 14.5]].forEach(([id, dy]) => near(H.x + .5, H.y + dy, 2, tallThing).length || inside(id, H.x + .2, H.y + dy, { d: H.x + H.y + dy + .6 }));
  for (const y of [H.y + 9.5, H.y + 14.5]) LIGHTS.push({ x: tx - .5, y: y - .5, r: 5.5 });
  /* a floor candle stand right behind a column reads as candles stuck on top of it: those go */
  const columns = []; for (let y = H.y; y < H.y + H.h; y++) for (let x = H.x; x < H.x + H.w; x++) for (const p of PIECES.get(y * W + x) || []) if (p.lm === 'ab_pillar') columns.push(p);
  for (let y = H.y; y < H.y + H.h; y++) for (let x = H.x; x < H.x + H.w; x++) for (const p of (PIECES.get(y * W + x) || []).slice()) if (p.id === 'hk_candles' && columns.some(q => Math.abs((q.x - q.y) - (p.x - p.y)) < 1.2 && q.x + q.y > p.x + p.y && q.x + q.y - p.x - p.y < 8)) drop(p);
  /* ---- the Great Hall from the court: porch, corner turrets, banners ---- */
  const door = H.door ? H.door.x + .5 : mid, south = H.y + H.h;
  outside('rk_porch', door, south + .1, { d: door + south + 16 });
  for (const x of [H.x + .1, H.x + H.w - .1]) for (const y of [H.y + .1, south - .1]) outside('rk_turret', x, y, { d: x + y + 1 });
  for (const dx of [-11.5, -7, 7, 11.5]) outside('rk_wallbanner', door + dx, south + .2, { d: door + dx + south + 1.5 });
  /* ---- the court: the royal way from the gate to the hall door, the seal at its turn ---- */
  const wx = Math.round(door), gy = 988, ex = Math.floor(C.gate[0]);
  royalPaving(wx - 2, south + 1, wx + 3, gy, (x, y, poly) => royalFlags(x, y, poly, x === wx - 2, x === wx + 2, false), 4);
  royalPaving(wx - 2, gy, ex, gy + 5, (x, y, poly) => royalFlags(x, y, poly, y === gy && x > wx + 2, y === gy + 4, true), 4);
  royalSeal(wx + .5, gy + 2.5);
  const free = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const p of PIECES.get((Math.floor(y) + j) * W + Math.floor(x) + i) || []) if (!p.rk && Math.hypot(p.x - x, p.y - y) < 1.3) return false; return true; };
  const line = (id, x, y) => { if (free(x, y)) { add(id, x, y); if (id === 'rk_brazier') LIGHTS.push({ x: x - .5, y: y - .5, r: 4, kind: 'fire' }); } };
  for (let y = south + 5, i = 0; y < gy - 4; y += 4, i++) for (const x of [wx - 3, wx + 4]) line(i % 2 ? 'rk_urn' : 'rk_standard', x, y);
  for (let x = wx + 9, i = 0; x < ex - 3; x += 5, i++) for (const y of [gy - 1, gy + 6]) line(i % 2 ? 'rk_urn' : 'rk_standard', x, y);
  for (const x of [wx - 3.5, wx + 4.5]) line('rk_brazier', x, south + 2.2);
  for (const [x, y] of [[wx - 5, gy - 3], [wx - 5, gy + 8], [wx + 6, gy + 8], [wx + 6, gy - 3]]) line('rk_stag', x, y);
  for (const y of [987.2, 993.8]) line('rk_brazier', 374.6, y);
}
Object.assign(window.__SF, { ROYAL, royalDress });
