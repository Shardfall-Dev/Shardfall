/* ---------- weather you can see on the world (docs/design/WEATHER_AND_DEEP_SEA.md) ----------
   What src/weather.js's sky does to the ground, the plants and the air: wet ground with puddles and lamp reflections, snow that
   settles, grass tufts and trees moving with the wind, rain in two depths, soft snowflakes, drifting fog with clear air round you,
   and the lightning bolt. Every picture is made here in code, once (no new art files). Picture only: no rule reads any of it, it
   uses no game random numbers and sends nothing.
     · wxGround(g, …) from render(), right after the ground and before anything that stands on it, so it never covers a person,
       a creature or a thing on the floor;
     · wxSway(…) from envDraw: trees, shrubs and reeds lean with the gusts, their feet stay put;
     · wxAir(…) from wxDraw, over the lit scene.
   Options → Weather: Light keeps the puddles and settled snow and drops the sway, the tufts, the reflections, the bolt and the
   second fog layer; Off draws none of it. Automated browsers keep still plants unless the address asks for weather. */
const WXFX = { wet: 0, snow: 0, at: 0, amp: 0, gust: .5, tiles: new Map(), art: null, air: null, still: false, sway: new Map() };
try { WXFX.still = !!navigator.webdriver && !/[?&]weather=/.test(location.search); } catch (e) { }
/* one gust curve for the eyes and the ears, 0 .. 1 */
const wxGust = t => .5 + .3 * Math.sin(t * .7) + .2 * Math.sin(t * 1.9 + 1.3);
const wxHash = (x, y, s) => SF_WEATHER.hash3(x, y, s);
/* once a frame: how wet and how white the ground is by now, and how hard the plants lean. The ground takes about 20 s of rain to
   fill its puddles and a minute and a half to dry; walking into weather already under way finds it wet. */
function wxStep(w, mode) {
  const dt = GT - WXFX.at; WXFX.at = GT; const on = w && mode !== 'off', k = on ? w.kind : 'clear', i = on ? w.i : 0;
  const rain = k === 'rain' || k === 'storm' ? i : 0, snow = k === 'snow' ? i : 0, fresh = !(dt >= 0 && dt < 2);
  if (!on) { WXFX.wet = WXFX.snow = 0; }
  else if (fresh) { WXFX.wet = rain; WXFX.snow = snow; }
  else {
    WXFX.wet = rain > WXFX.wet ? Math.min(rain, WXFX.wet + dt / 20) : Math.max(rain, WXFX.wet - dt / 90);
    WXFX.snow = snow > WXFX.snow ? Math.min(snow, WXFX.snow + dt / 40) : Math.max(snow, WXFX.snow - dt / (rain ? 15 : 120));
  }
  WXFX.gust = wxGust(GT);
  /* px the top of a tree moves: a breath in still weather, a real bend in a storm */
  WXFX.amp = !on || mode !== 'full' || WXFX.still || VFX.dens < .6 ? 0 : ({ storm: 1.4 + 3.2 * i, rain: 1.2 + 1.4 * i, snow: 1.2, cloud: 1.4, fog: .5 }[k] || 1.1);
}
/* ---- the pictures, painted once ---- */
function wxCanvas(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return c; }
function wxArt() {
  if (WXFX.art) return WXFX.art;
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const blob = (g, x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.2832); g.fill(); };
  /* puddles: a few overlapping flat pools, dark water with a pale strip of sky in it */
  const puddle = [0, 1, 2, 3, 4].map(() => wxCanvas(48, 24, g => {
    const lobes = []; for (let k = 0; k < 4; k++) lobes.push([13 + r() * 22, 9 + r() * 6, 6 + r() * 8, 3 + r() * 3.5]);
    for (const l of lobes) blob(g, l[0], l[1], l[2] + 1.5, l[3] + 1, 'rgb(20,23,27)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgb(38,50,68)'; g.fillRect(0, 0, 48, 24);
    for (const l of lobes) blob(g, l[0] - 1, l[1] - 1, l[2] * .72, l[3] * .55, 'rgb(70,90,118)');
    blob(g, 18 + r() * 10, 9 + r() * 3, 5, 1, 'rgb(160,182,212)');
  }));
  /* rings where drops land in a puddle */
  const ring = [0, 1, 2, 3, 4, 5].map(f => wxCanvas(20, 10, g => { g.strokeStyle = `rgba(206,222,242,${(.75 - f * .11).toFixed(2)})`; g.lineWidth = 1; g.beginPath(); g.ellipse(10, 5, 2 + f * 1.4, 1 + f * .7, 0, 0, 6.2832); g.stroke(); }));
  /* settled snow: soft white with a few bright grains */
  const drift = [0, 1, 2, 3, 4].map(() => wxCanvas(120, 60, g => {
    g.scale(5 / 3, 5 / 3);
    for (let k = 0; k < 7; k++) { const x = 16 + r() * 40, y = 11 + r() * 14, R = 7 + r() * 11; g.save(); g.translate(x, y); g.scale(1, .5); const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, 'rgba(244,248,255,.95)'); gr.addColorStop(.6, 'rgba(236,242,252,.75)'); gr.addColorStop(1, 'rgba(232,238,250,0)'); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); g.restore(); }
    g.fillStyle = 'rgba(255,255,255,.95)'; for (let k = 0; k < 14; k++) g.fillRect(14 + r() * 44 | 0, 10 + r() * 16 | 0, 1, 1);
  }));
  /* grass tufts, each leaning five ways */
  const tuft = [0, 1, 2].map(v => {
    const blades = []; for (let k = 0; k < 6 + v; k++) blades.push([6 + r() * 10, 5 + r() * 6, (r() - .5) * 4, r() < .3 ? '#7f9444' : r() < .6 ? '#5d7a34' : '#48642a']);
    return [-2, -1, 0, 1, 2].map(lean => wxCanvas(24, 14, g => {
      blob(g, 11, 12.5, 7, 1.5, 'rgba(20,30,8,.28)');
      for (const b of blades) { const top = 13 - b[1]; for (let y = 13; y >= top; y--) { const q = (13 - y) / b[1]; g.fillStyle = b[3]; g.fillRect(Math.round(b[0] + (b[2] + lean * 1.7) * q * q), y, 1, 1); } }
    }));
  });
  /* snowflakes: three sizes, soft round dots */
  const flake = [1.3, 2, 2.9].map(R => wxCanvas(8, 8, g => { const gr = g.createRadialGradient(4, 4, 0, 4, 4, R); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.55, 'rgba(248,251,255,.9)'); gr.addColorStop(1, 'rgba(248,251,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 8); }));
  /* fog: one soft patch that repeats without a seam, two of them */
  const fog = [0, 1].map(() => wxCanvas(160, 96, (g, W0, H0) => {
    for (let k = 0; k < 22; k++) { const x = r() * W0, y = r() * H0, R = 20 + r() * 30, a = .14 + r() * .28; for (const ox of [-W0, 0, W0]) for (const oy of [-H0, 0, H0]) { g.save(); g.translate(x + ox, y + oy); g.scale(1, .45); const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, `rgba(220,226,232,${a.toFixed(2)})`); gr.addColorStop(1, 'rgba(220,226,232,0)'); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); g.restore(); } }
  }));
  const hole = wxCanvas(128, 128, g => { const gr = g.createRadialGradient(64, 64, 14, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(.5, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  /* a lamp seen in wet stone: a broken warm streak under it */
  const gleam = wxCanvas(24, 64, g => { for (let y = 0; y < 64; y += 2) { const q = y / 64, w = (1 - q * .6) * (9 + 7 * r()); g.fillStyle = `rgba(255,${180 - q * 40 | 0},96,${(.55 * (1 - q)).toFixed(3)})`; g.fillRect(12 - w / 2 + (r() - .5) * 4, y, w, 1); } });
  return WXFX.art = { puddle, ring, drift, tuft, flake, fog, hole, gleam };
}
/* ---- what lies on each tile, looked up once: bits 1 puddle, 2 snow, 4 tuft ---- */
function wxTile(x, y) {
  const k = y * W + x; let v = WXFX.tiles.get(k); if (v !== undefined) return v;
  const t = tAt(x, y), h = wxHash(x, y, 31), low = wxHash(x >> 2, y >> 2, 32);   // puddles gather in low spots
  v = 0;
  if (t === T.RD || t === T.DI) { if (h < (low < .45 ? .3 : .05)) v |= 1; v |= 2; }
  else if (t === T.FL) { if (h < (low < .45 ? .14 : .02)) v |= 1; v |= 2; }
  else if (t === T.G) { if (h < (low < .25 ? .12 : .005)) v |= 1; else if (h > .78) v |= 4; v |= 2; }
  else if (t === T.SA) v = h < .08 ? 3 : 2;
  if (v && insideBuildTile(x, y)) v = 0;   // floors under a roof stay dry
  if (v && PIECES.has(k)) v &= ~4;
  /* the wilds' ground cover (src/envkit-world.js worldDecor) already grows still grass: with it only every tenth tile gets a tuft
     that moves, and none on forest floor, mud, scree or dry grass */
  if ((v & 4) && WG.on && !WD_OFF && (h < .9 || wgMat(x, y) !== 6)) v &= ~4;
  if (WXFX.tiles.size > 6000) WXFX.tiles.clear();
  WXFX.tiles.set(k, v); return v;
}
/* settled snow: painted once, at full depth, into a layer that follows the camera (newLayer, src/game.js), a block at a time ahead of you.
   It used to be painted whole in one frame each time you had walked five tiles */
function wxCover(g, camX, camY, vw, vh, snow) {
  const L = WXFX.cover || (WXFX.cover = newLayer(true)); layReady(L, camX, camY, vw, vh, vw + 'x' + vh + ':' + MAPV, wxCoverPaint, false);
  const a = g.globalAlpha; g.globalAlpha = Math.min(1, snow * 1.2); layCopy(L, g, camX, camY, vw, vh); g.globalAlpha = a;
}
function wxCoverPaint(L, [bx, by, w, h]) {
  const A = wxArt(), c = L.g; c.save(); c.setTransform(1, 0, 0, 1, -L.x, -L.y); c.beginPath(); c.rect(bx, by, w, h); c.clip(); c.clearRect(bx, by, w, h);
  c.fillStyle = 'rgba(226,233,244,.2)'; c.fillRect(bx, by, w, h);
  wxEach(bx, by, w, h, 76, (x, y, X, Y) => {   // 76: a drift reaches 60 px from its middle, which lies up to 12 px off the tile's
    const v = wxTile(x, y), t = tAt(x, y); if (t === T.WA || t === T.SH) { wxTileOut(c, X, Y); return; }
    if (!(v & 2)) return; const n = wxHash(x, y, 77), trod = t === T.RD || t === T.DI || t === T.FL;
    c.globalAlpha = (.3 + .3 * wxHash(x, y, 78)) * (trod ? .45 : 1); c.drawImage(A.drift[n * 997 % 5 | 0], Math.round(X - 60 + (wxHash(x, y, 79) - .5) * 24), Math.round(Y - 30)); c.globalAlpha = 1;
  });
  c.restore();
}
/* no snow settles on water: the whole diamond of the tile is taken out (a 32 x 16 box at its middle left a chessboard over the sea, 2026-12-28).
   It is a stamp of whole pixels, never a drawn path: a path's soft edge comes out differently when the cover is painted a piece at a time. */
let wxHole = null;
function wxTileOut(c, X, Y) {
  wxHole = wxHole || wxCanvas(2 * HW + 2, 2 * HH, g => {
    for (let y = 0; y < 2 * HH; y++) { const w = Math.ceil(HW * (1 - Math.abs(y + .5 - HH) / HH)) + 1; g.fillRect(HW + 1 - w, y, 2 * w, 1); }
  });
  c.globalCompositeOperation = 'destination-out'; c.drawImage(wxHole, Math.round(X) - HW - 1, Math.round(Y) - HH); c.globalCompositeOperation = 'source-over';
}
/* every tile whose middle lies in a box of world pixels (pad px beyond it) */
function wxEach(bx, by, bw, bh, pad, fn) {
  const inv = (sx, sy) => [(sx / HW + sy / HH) / 2, (sy / HH - sx / HW) / 2], c = [inv(bx, by), inv(bx + bw, by), inv(bx, by + bh), inv(bx + bw, by + bh)];
  const x0 = Math.floor(Math.min(c[0][0], c[1][0], c[2][0], c[3][0])) - 1, x1 = Math.ceil(Math.max(c[0][0], c[1][0], c[2][0], c[3][0])) + 1, y0 = Math.floor(Math.min(c[0][1], c[1][1], c[2][1], c[3][1])) - 1, y1 = Math.ceil(Math.max(c[0][1], c[1][1], c[2][1], c[3][1])) + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = SX(x + .5, y + .5), Y = SY(x + .5, y + .5); if (X >= bx - pad && X <= bx + bw + pad && Y >= by - pad && Y <= by + bh + pad) fn(x, y, X, Y); }
}
/* the ground itself, under everybody: darker wet earth, puddles and their rings, settled snow, tufts */
function wxGround(g, camX, camY, vw, vh) {
  if (!P || wxMode() === 'off') return;
  const wet = WXFX.wet, snow = WXFX.snow, full = wxMode() === 'full', tufts = full && !WXFX.still && VFX.dens >= .6; if (wet < .03 && snow < .03 && !tufts) return;
  const A = wxArt(), inside = !!insideBuild(P.x, P.y);
  g.save();
  if (wet > .03 && !inside) { g.fillStyle = `rgba(8,16,32,${(.2 * wet).toFixed(3)})`; g.fillRect(camX, camY, vw, vh); }
  if (snow > .03) wxCover(g, camX, camY, vw, vh, snow);
  const rings = [], grass = [], raining = WX.here && (WX.here.kind === 'rain' || WX.here.kind === 'storm');
  wxEach(camX, camY, vw, vh, 30, (x, y, X, Y) => {
    let v = wxTile(x, y); if (!v) return; const h = wxHash(x, y, 77);
    if ((v & 5) && HWK.applied && HWK.cov && hwSnowOn()) { const c = HWK.cov[y * W + x]; if (c > 1 && c < 4) v &= ~5; }   // deep feast snow (src/hearthwake.js) lies over grass and low spots
    if (wet > .12 && snow < .3 && (v & 1)) {
      const s = .8 + .75 * wxHash(x, y, 82), px = X + (wxHash(x, y, 80) - .5) * 16, py = Y + (wxHash(x, y, 81) - .5) * 8; g.globalAlpha = Math.min(.78, (wet - .1) * 1.2);
      g.drawImage(A.puddle[h * 997 % 5 | 0], Math.round(px - 24 * s), Math.round(py - 12 * s), 48 * s, 24 * s);
      if (raining) rings.push(px, py, h);
    }
    if (tufts && (v & 4)) grass.push(X, Y, h, x + y * .6);
  });
  g.globalAlpha = 1;
  for (let i = 0; i < rings.length; i += 3) { const q = GT * 1.4 + rings[i + 2] * 9, c0 = Math.floor(q), f = (q - c0) * 9 | 0; if (f < 6) g.drawImage(A.ring[f], Math.round(rings[i] - 10 + (wxHash(c0, i, 5) - .5) * 18), Math.round(rings[i + 1] - 5 + (wxHash(c0, i, 6) - .5) * 8)); }
  for (let i = 0; i < grass.length; i += 4) {   // the gust runs across the field, one tuft after the next
    const ph = grass[i + 3], wind = WX.wind || .3, push = WXFX.amp * (.25 + .75 * wxGust(GT - ph * .12)) * .5, lean = Math.max(-2, Math.min(2, Math.round(push * Math.sign(wind) + Math.sin(GT * 3.1 + ph * 2.3) * .6)));
    const h = grass[i + 2], img = A.tuft[h * 991 % 3 | 0][lean + 2];
    g.drawImage(img, Math.round(grass[i] - 12 + (h * 131 % 1 - .5) * 30), Math.round(grass[i + 1] - 13 + (h * 71 % 1 - .5) * 10));
  }
  g.restore();
}
/* envDraw asks: does this sprite move in the wind, and by how much? → whole px its top is pushed sideways, 0 for still */
function wxSway(id, wx, wy, tall) {
  if (!WXFX.amp) return 0;
  let k = WXFX.sway.get(id); if (k === undefined) { k = /^(stump|shrub_stump)/.test(id) ? 0 : /^(tree_dead|tree_ndead)/.test(id) ? .3 : /^(tree_|td_tree)/.test(id) ? 1 : /^(shrub|reeds|td_bush|td_shrub)/.test(id) ? 1.3 : 0; WXFX.sway.set(id, k); }
  if (!k || !(tall > 8)) return 0;
  const wind = WX.wind || .3, lean = (.35 + .65 * wxGust(GT - wx * .09 - wy * .05)) * Math.sign(wind) * .8 + Math.sin(GT * 2.2 + wx * 1.7 + wy * 1.1) * .45;
  return Math.round(k * WXFX.amp * lean);
}
/* a leaning sprite in three bands: the top takes the whole push, the middle half of it, the foot stays. Straight copies, so it
   costs what a still tree costs on any canvas */
function wxLeaning(g, im, sx, sy, w, h, X, Y, push) {
  const a = Math.round(h * .4), b = Math.round(h * .7);
  g.drawImage(im, sx, sy, w, a, X + push, Y, w, a); g.drawImage(im, sx, sy + a, w, b - a, X + Math.round(push / 2), Y + a, w, b - a); g.drawImage(im, sx, sy + b, w, h - b, X, Y + b, w, h - b);
}
/* ---- the air ---- */
/* fog: put together at a quarter size, thinned round you, laid on the scene in one go */
function wxFog(g, LW, LH, camX, camY, i, full) {
  const A = wxArt(), Q = 4, w = Math.ceil(LW / Q), h = Math.ceil(LH / Q);
  let c = WXFX.air; if (!c) c = WXFX.air = document.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const a = c.getContext('2d'), mod = (v, n) => ((v % n) + n) % n; a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.clearRect(0, 0, w, h);
  a.fillStyle = 'rgba(208,214,222,.2)'; a.fillRect(0, 0, w, h);
  for (let k = 0; k < (full ? 2 : 1); k++) {
    const t = A.fog[k], sp = k ? -9 : 14, ox = -mod((camX * (k ? 1.15 : 1) - GT * sp) / Q, t.width), oy = -mod((camY + Math.sin(GT * .07 + k * 2) * 40) / Q, t.height);
    a.globalAlpha = k ? .7 : .95; for (let y = oy; y < h; y += t.height) for (let x = ox; x < w; x += t.width) a.drawImage(t, Math.round(x), Math.round(y));
  }
  const R = Math.max(w, h) * .42; a.globalCompositeOperation = 'destination-out'; a.globalAlpha = 1; a.drawImage(A.hole, w / 2 - R, h / 2 - R * .72, R * 2, R * 1.44);
  g.save(); g.imageSmoothingEnabled = true; g.globalAlpha = .76 * i; g.drawImage(c, 0, 0, w, h, 0, 0, w * Q, h * Q); g.restore();
}
/* rain in two depths: a fine far veil and longer drops close by, slanting with the gusts */
function wxRain(g, LW, LH, i, storm, wind, area, light) {
  const n = Math.round((storm ? 260 : 170) * i * area * (light ? .45 : 1)), d = wxDrops(n, LW, LH), far = light ? 0 : n * .6 | 0, slant = wind * (storm ? 5 : 3.5) * (.6 + .7 * WXFX.gust);
  for (const [from, to, len, v, col, wide] of [[0, far, storm ? 8 : 6, 6.5, 'rgba(176,196,222,.36)', 1], [far, n, storm ? 17 : 12, storm ? 13 : 10.5, storm ? 'rgba(214,226,244,.7)' : 'rgba(196,214,238,.66)', 1]]) {
    g.strokeStyle = col; g.lineWidth = wide; g.beginPath();
    const sl = slant * len / 12;
    for (let k = from; k < to; k++) { const p = d[k]; p.y += v * p.v; p.x += sl * v / len * p.v; if (p.y > LH) { p.y -= LH + len; p.x = Math.random() * LW; } if (p.x < -20) p.x += LW + 40; else if (p.x > LW + 20) p.x -= LW + 40; g.moveTo(p.x, p.y); g.lineTo(p.x - sl * p.v, p.y - len * p.v); }
    g.stroke();
  }
}
/* snow in three depths: small slow flakes far off, a few large ones close by */
function wxSnow(g, LW, LH, i, wind, area, light) {
  const A = wxArt(), n = Math.round(190 * i * area * (light ? .5 : 1)), d = wxDrops(n, LW, LH), push = wind * (.5 + WXFX.gust);
  for (let k = 0; k < n; k++) {
    const p = d[k], z = k % 10 < 5 ? 0 : k % 10 < 9 ? 1 : 2; p.y += (.6 + z * .45) * p.v; p.x += push * (.5 + z * .35) + Math.sin(GT * (1 + z * .3) + p.p) * (.25 + z * .2);
    if (p.y > LH) { p.y -= LH + 8; p.x = Math.random() * LW; } if (p.x < -6) p.x += LW + 12; else if (p.x > LW + 6) p.x -= LW + 12;
    g.drawImage(A.flake[z], Math.round(p.x) - 4, Math.round(p.y) - 4);
  }
}
/* a forked bolt, the same shape for everyone (seeded by the strike's own time), and the double flicker of its light */
function wxStrike(g, LW, LH, age, at, roof, bolt) {
  if (!(age >= 0 && age < 420)) return;
  const flash = age < 90 ? 1 - age / 140 : age < 150 ? .12 : Math.max(0, .75 * (1 - (age - 150) / 270));
  g.fillStyle = `rgba(228,236,255,${(flash * (roof ? .16 : .34)).toFixed(3)})`; g.fillRect(0, 0, LW, LH);
  if (roof || !bolt || age > 260 || (age > 90 && age < 150)) return;
  const seed = Math.floor(at / 1000) | 0, r = k => wxHash(seed, k, 913);
  let x = LW * (r(1) < .5 ? .08 + r(2) * .24 : .68 + r(2) * .24), y = -8; const end = LH * (.3 + r(3) * .3), path = [[x, y]], forks = [];
  for (let k = 0; y < end; k++) { x += (r(10 + k) - .5) * 34; y += 14 + r(40 + k) * 18; path.push([x, y]); if (r(70 + k) < .22) forks.push([x, y, x + (r(90 + k) - .5) * 80, y + 24 + r(99 + k) * 30]); }
  g.lineJoin = 'round';
  for (const [wide, col] of [[9, 'rgba(150,170,255,.22)'], [4, 'rgba(196,212,255,.6)'], [1.6, 'rgba(255,255,255,.98)']]) {
    g.strokeStyle = col; g.lineWidth = wide; g.beginPath(); path.forEach((q, k) => k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke();
    g.lineWidth = wide * .55; g.beginPath(); for (const f of forks) { g.moveTo(f[0], f[1]); g.lineTo((f[0] + f[2]) / 2 + 7, (f[1] + f[3]) / 2); g.lineTo(f[2], f[3]); } g.stroke();
  }
}
/* leaves torn loose and carried across the view in a storm */
function wxBlown(g, LW, LH, i, wind) {
  const dir = Math.sign(wind || 1), n = Math.round(9 * i);
  for (let k = 0; k < n; k++) {
    const per = 2.6 + (k % 5) * .5, q = GT / per + k * .37, c = Math.floor(q), a = q - c, y = wxHash(c, k, 3) * LH * .9 + a * 60 + Math.sin(a * 9 + k) * 14, x = dir > 0 ? a * (LW + 60) - 30 : LW + 30 - a * (LW + 60);
    g.fillStyle = k % 3 ? '#8a7434' : '#5f7a34'; g.fillRect(Math.round(x), Math.round(y), Math.sin(GT * 11 + k) > 0 ? 4 : 2, 2);
  }
}
/* lamps and lit doorways shine back off wet ground */
function wxGleams(g, LW, LH) {
  const dark = lightNow().dark, a = Math.min(1, WXFX.wet * 1.3) * Math.min(1, (dark - .12) * 2.2); if (a <= .03 || WXFX.snow > .3) return;
  const A = wxArt(); let n = 0; g.save(); g.globalCompositeOperation = 'lighter';
  for (const l of LIGHTS) {
    const X = SX(l.x + .5, l.y + .5) - CAM.x, Y = SY(l.x + .5, l.y + .5) - CAM.y; if (X < -20 || X > LW + 20 || Y < -60 || Y > LH) continue;
    if (insideBuildTile(l.x, l.y)) continue;
    g.globalAlpha = a * (.75 + .25 * Math.sin(GT * 5 + l.x)); g.drawImage(A.gleam, Math.round(X - 12 + Math.sin(GT * 2.3 + l.y) * 1.2), Math.round(Y + 2)); if (++n > 24) break;
  }
  g.restore();
}
window.__WXFX = WXFX;
