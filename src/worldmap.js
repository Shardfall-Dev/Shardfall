/* ================= The world map as a hand-drawn chart (src/worldmap.js, docs/design/MAP_AND_JOURNAL.md) =================
   The full map (M) used to be the minimap's tile colours blown up. It is now a chart on parchment: washed land, an inked coast
   with shore lines in the water, little trees and crags once you are close, lettered towns, and three answers on top of it:
     where am I       the red arrow in a ring, "You", and the line under the map that names the place and whether it is guarded;
     where do I go    a dashed red line from you to the tracked objective (questObjective, the same one the HUD chip, the journal
                      and the guide arrow use), its metres and compass point, and an arrow on the edge when it is off the sheet;
     what is near me  the Nearby list: the closest town, bank, healer, shops, moongate, dock and dungeon mouth with metres and
                      direction; picking one turns the map to it.
   It shows exactly the places the old map showed (towns, moongates, ship routes, shop badges, dungeon mouths, the labels in
   ANN.labels, your own pins) and nothing else: no spawn, altar, rare spot or camp is added, and the sealed pockets of the world
   (dungeon levels, upper floors) are drawn as open sea. Still turned 45° (MAPROT / mapPt), north up-right.
   The heavy sheet (land, glyphs, lettering) is kept in WM.layer and redrawn only when the view changes; the arrow, the goal line
   and the pulse are drawn over it on every call. */
const WM = { layer: null, key: '', pend: false, raf: 0, rest: 0, view: null, built: 0, cost: 0, movT: 0, paper: null, asked: false, near: [], nearAt: null, sel: null, open: null, where: '', icons: {} };
const WM_INK = '#3a2614', WM_INK2 = '#5c4128', WM_RED = '#9a2a1c', WM_HALO = 'rgba(247,237,208,.94)', WM_DEEP = '#9dbcc0';
const WM_SERIF = 'Cinzel, Georgia, "Times New Roman", serif', WM_HAND = 'Georgia, "Times New Roman", serif';
const WM_DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], WM_DIR2 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const wmDir = (dx, dy) => Math.round(Math.atan2(dx, -dy) / (Math.PI / 4) + 8) % 8;   // world north is -y, east is +x
const wmHidden = (x, y) => !!levelOf(x, y) || (typeof STOREY_SEA !== 'undefined' && x >= STOREY_SEA.x0 && x < STOREY_SEA.x1 && y >= STOREY_SEA.y0 && y < STOREY_SEA.y1);

/* the painted sheet, one pixel a tile: built once, the first time the map opens */
function buildMapImgs() {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), N = W * H;
  const src = miniPixels(0, 0, W, H).data, id = g.createImageData(W, H), o = id.data;
  const sea = new Uint8Array(N); for (let i = 0; i < N; i++) if (map[i] === T.WA) sea[i] = 1;
  const pocket = (x0, y0, x1, y1) => { for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) sea.fill(1, y * W + Math.max(0, x0), y * W + Math.min(W, x1)); };
  for (const L of LEVELS) pocket(L.x0, L.y0, L.x0 + LV, L.y0 + LV);
  if (typeof STOREY_SEA !== 'undefined') pocket(STOREY_SEA.x0, STOREY_SEA.y0, STOREY_SEA.x1, STOREY_SEA.y1);
  /* how far each water tile is from land (capped), for the shore lines a chart draws round every coast */
  const d = new Uint8Array(N), CAP = 14; for (let i = 0; i < N; i++) d[i] = sea[i] ? CAP : 0;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { let v = d[i]; if (!v) continue; if (x && d[i - 1] + 1 < v) v = d[i - 1] + 1; if (y && d[i - W] + 1 < v) v = d[i - W] + 1; d[i] = v; }
  for (let y = H - 1, i = N - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, i--) { let v = d[i]; if (!v) continue; if (x < W - 1 && d[i + 1] + 1 < v) v = d[i + 1] + 1; if (y < H - 1 && d[i + W] + 1 < v) v = d[i + W] + 1; d[i] = v; }
  const road = new Uint8Array(64), wall = new Uint8Array(64), floor = new Uint8Array(64);
  for (const k of [T.RD, T.CW, T.BR, T.SBR]) if (k !== undefined) road[k] = 1;
  for (const k of [T.WL]) if (k !== undefined) wall[k] = 1;
  for (const k of [T.FL]) if (k !== undefined) floor[k] = 1;
  /* Four million tiles, once per visit: open sea is one colour and is filled in one go, and a run of tiles of one ground colour is washed once. */
  const o32 = new Uint32Array(o.buffer), s32 = new Uint32Array(src.buffer, src.byteOffset, N), px = (r, gg, b) => (255 << 24 | (b + .5) << 16 | (gg + .5) << 8 | (r + .5)) >>> 0;
  const SHORE = px(112, 146, 158), LIP = px(206, 220, 204), WALL = [92, 66, 44], FLOOR = [186, 124, 88], ROAD = [222, 198, 152]; o32.fill(px(157, 188, 192));
  let lc = -1, lr = 0, lg = 0, lb = 0;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { let r, gg, b;
    if (sea[i]) { const k = d[i]; if (k >= 12 && !PROT[i]) continue;                             // open sea
      if (k === 3 || k === 6) { if (!PROT[i]) { o32[i] = SHORE; continue; } r = 112; gg = 146; b = 158; }   // shore lines
      else if (k <= 1) { if (!PROT[i]) { o32[i] = LIP; continue; } r = 206; gg = 220; b = 204; }            // the pale lip of the shallows
      else { const t = Math.min(1, (k - 2) / 10); r = 194 - 37 * t; gg = 216 - 28 * t; b = 208 - 16 * t; } }
    else { const t = map[i], n = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 7 - 3;
      if ((x && sea[i - 1]) || (x < W - 1 && sea[i + 1]) || (y && sea[i - W]) || (y < H - 1 && sea[i + W])) { r = 96; gg = 72; b = 48; }   // the coast, in ink
      else if (wall[t]) [r, gg, b] = WALL;
      else if (floor[t]) [r, gg, b] = FLOOR;
      else if (road[t]) [r, gg, b] = ROAD;
      else { const c = s32[i]; if (c !== lc) { lc = c; const R = c & 255, G = c >> 8 & 255, B = c >> 16 & 255, l = .3 * R + .59 * G + .11 * B;   // a watercolour wash of the tile's own colour
          lr = (l + (R - l) * .62) * .94 * .74 + 244 * .3; lg = (l + (G - l) * .62) * .9 * .74 + 230 * .3; lb = (l + (B - l) * .62) * .74 * .74 + 196 * .3; }
        r = lr; gg = lg; b = lb; }
      r += n; gg += n; b += n; }
    if (PROT[i]) { const e = x > 0 && y > 0 && x < W - 1 && y < H - 1 && (!PROT[i - 1] || !PROT[i + 1] || !PROT[i - W] || !PROT[i + W]);
      if (e) { r = 168; gg = 50; b = 36; } else { r = r * .86 + 240 * .14; gg = gg * .86 + 190 * .14; b = b * .86 + 84 * .14; } }   // guarded ground: a warm wash inside a red line
    o32[i] = px(r, gg, b); }
  g.putImageData(id, 0, 0); mapBase = c;
}
/* the parchment the windows use (the skin's own texture, --t-parchment), laid over the sheet as paper grain */
function wmPaper() {
  if (WM.asked) return; WM.asked = true;
  const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(document.documentElement).getPropertyValue('--t-parchment') || ''); if (!m) return;
  const im = SF_ART.img(m[1], { low: true }); im.onload = () => { WM.paper = im; WM.key = ''; if (SCREEN === 'map') drawMap(); }; im.src = m[1];
}
function wmText(g, t, x, y, font, fill, halo) { g.font = font; g.lineJoin = 'round'; g.lineWidth = halo; g.strokeStyle = WM_HALO; g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y); }
function wmSpace(g, px) { try { g.letterSpacing = px + 'px'; } catch (e) { } }
/* a town drawn as a mapmaker draws one: gabled houses round a tower; the capital has three towers and a pennant */
function wmTown(g, x, y, k, capital) {
  g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = Math.max(1, k * .13); g.strokeStyle = WM_INK;
  const house = (hx, w, h, col) => { g.fillStyle = col; g.beginPath(); g.rect(hx - w / 2, -h, w, h); g.fill(); g.stroke(); g.fillStyle = '#a2543a'; g.beginPath(); g.moveTo(hx - w / 2 - k * .1, -h); g.lineTo(hx, -h - w * .62); g.lineTo(hx + w / 2 + k * .1, -h); g.closePath(); g.fill(); g.stroke(); };
  const tower = (tx, w, h) => { g.fillStyle = '#e9dcba'; g.beginPath(); g.rect(tx - w / 2, -h, w, h); g.fill(); g.stroke(); g.fillStyle = '#d2c298'; g.beginPath(); g.rect(tx - w * .7, -h - w * .35, w * 1.4, w * .35); g.fill(); g.stroke(); };
  if (capital) { tower(-k * .78, k * .42, k * 1.05); tower(k * .78, k * .42, k * 1.05); tower(0, k * .62, k * 1.5); g.fillStyle = '#e9dcba'; g.beginPath(); g.rect(-k * .78, -k * .62, k * 1.56, k * .62); g.fill(); g.stroke();
    g.fillStyle = WM_INK; g.beginPath(); g.rect(-k * .13, -k * .4, k * .26, k * .4); g.fill();
    g.beginPath(); g.moveTo(0, -k * 1.7); g.lineTo(0, -k * 2.3); g.stroke(); g.fillStyle = WM_RED; g.beginPath(); g.moveTo(0, -k * 2.3); g.lineTo(k * .55, -k * 2.13); g.lineTo(0, -k * 1.96); g.closePath(); g.fill(); }
  else { house(-k * .62, k * .7, k * .5, '#e9dcba'); tower(k * .1, k * .46, k * 1.05); house(k * .72, k * .64, k * .44, '#e2d3ae'); }
  g.restore();
}
/* the compass: an eight-point rose turned with the sheet, so its long point (N) leans up-right */
function wmRose(g, x, y, r) {
  g.save(); g.translate(x, y); g.fillStyle = 'rgba(247,237,208,.72)'; g.strokeStyle = WM_INK2; g.lineWidth = Math.max(1, r * .04); g.beginPath(); g.arc(0, 0, r * .98, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, r * .8, 0, 7); g.stroke();
  g.rotate(Math.PI / 4);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, L = i % 2 ? r * .46 : i ? r * .74 : r * .92, w = r * .13; g.save(); g.rotate(a);
    g.fillStyle = i === 0 ? WM_RED : WM_INK; g.beginPath(); g.moveTo(0, -L); g.lineTo(w, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    g.fillStyle = '#efe2bf'; g.beginPath(); g.moveTo(0, -L); g.lineTo(-w, 0); g.lineTo(0, 0); g.closePath(); g.fill(); g.strokeStyle = WM_INK; g.lineWidth = Math.max(.6, r * .03); g.beginPath(); g.moveTo(0, -L); g.lineTo(w, 0); g.lineTo(-w, 0); g.closePath(); g.stroke(); g.restore(); }
  g.restore(); g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; wmText(g, 'N', x + r * 1.22 * MAPK, y - r * 1.22 * MAPK, `700 ${r * .42}px ${WM_SERIF}`, WM_RED, r * .14); g.restore();
}
function wmMoongate(g, x, y, k) { g.save(); g.strokeStyle = WM_INK; g.lineWidth = k * .22; g.fillStyle = '#8fb1e6'; g.beginPath(); g.ellipse(x, y - k * .9, k * .62, k * .95, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#dbe8ff'; g.beginPath(); g.ellipse(x, y - k * .9, k * .26, k * .5, 0, 0, 7); g.fill(); g.restore(); }
function wmBoat(g, x, y, k) { g.save(); g.lineJoin = 'round'; g.strokeStyle = WM_INK; g.lineWidth = k * .2; g.fillStyle = '#8a5a30'; g.beginPath(); g.moveTo(x - k * 1.3, y - k * .25); g.lineTo(x + k * 1.3, y - k * .25); g.lineTo(x + k * .8, y + k * .55); g.lineTo(x - k * .8, y + k * .55); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(x, y - k * .25); g.lineTo(x, y - k * 1.9); g.stroke(); g.fillStyle = '#f3ead0'; g.beginPath(); g.moveTo(x + k * .12, y - k * 1.8); g.lineTo(x + k * 1.05, y - k * .55); g.lineTo(x + k * .12, y - k * .55); g.closePath(); g.fill(); g.stroke(); g.restore(); }

/* the sheet for the current view: paper, land, glyphs, lettering */
function wmLayer(c) {
  const L = WM.layer || (WM.layer = document.createElement('canvas')); if (L.width !== c.width || L.height !== c.height) { L.width = c.width; L.height = c.height; }
  const g = L.getContext('2d'), s = MV.s, D = DPR, cw = c.width, ch = c.height, sc = s / D;   // sc: screen points to a tile
  const X = (x, y) => mapPt(x, y)[0], Y = (x, y) => mapPt(x, y)[1];
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = WM_DEEP; g.fillRect(0, 0, cw, ch); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.setTransform(s * MAPK, s * MAPK, -s * MAPK, s * MAPK, -MV.ox * s, -MV.oy * s); g.drawImage(mapBase, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  /* trees and crags once a tile is wide enough to carry one: on a lattice fixed to the ground, so they do not swim as you drag */
  { const st = Math.pow(2, Math.ceil(Math.log2((sc >= 1.5 ? 10 : 12) * D / s))), u0 = Math.floor(MV.ox / st) - 1, u1 = Math.ceil((MV.ox + cw / s) / st) + 1, v0 = Math.floor(MV.oy / st) - 1, v1 = Math.ceil((MV.oy + ch / s) / st) + 1;
    const r = Math.max((sc >= 1.5 ? 3.6 : 2.7) * D, Math.min(8 * D, st * s * .4)), crown = new Path2D(), trunk = new Path2D(), crag = new Path2D(), reed = new Path2D(), wave = new Path2D(), far = Math.max(6, Math.round(st * .8));
    const open = (x, y) => x < 0 || y < 0 || x >= W || y >= H || map[y * W + x] === T.WA || wmHidden(x, y);
    for (let vi = v0; vi <= v1; vi++) for (let ui = u0; ui <= u1; ui++) { const h = hash(ui * 7 + 13, vi * 11 + (st * 4 | 0)), u = (ui + ((h & 255) / 255 - .5) * .7) * st, v = (vi + (((h >> 8) & 255) / 255 - .5) * .7) * st;
      const wx = (u + v) * MAPK, wy = (v - u) * MAPK, tx = Math.floor(wx), ty = Math.floor(wy), x = (u - MV.ox) * s, y = (v - MV.oy) * s, k = r * (.82 + ((h >> 16) & 7) / 18);
      if (open(tx, ty)) { if (((h >> 21) & 7) < 2 && open(tx - far, ty) && open(tx + far, ty) && open(tx, ty - far) && open(tx, ty + far)) { const w = 4.5 * D; wave.moveTo(x - w, y); wave.quadraticCurveTo(x - w / 2, y - w * .55, x, y); wave.quadraticCurveTo(x + w / 2, y + w * .55, x + w, y); } continue; }
      let t = map[ty * W + tx]; if (t !== T.TR && t !== T.RK && st > 2) { const q = Math.max(1, st >> 2); for (const [ax, ay] of [[q, 0], [-q, 0], [0, q], [0, -q]]) { const t2 = tx + ax >= 0 && ty + ay >= 0 && tx + ax < W && ty + ay < H ? map[(ty + ay) * W + tx + ax] : 0; if (t2 === T.TR || t2 === T.RK) { t = t2; break; } } }   // from afar one glyph stands for the wood round it
      if (t !== T.TR && t !== T.RK && t !== T.SH) continue;
      if (t === T.TR) { trunk.moveTo(x, y); trunk.lineTo(x, y - k * .7); crown.moveTo(x + k * .72, y - k * 1.15); crown.arc(x, y - k * 1.15, k * .72, 0, 6.3); }
      else if (t === T.RK) { crag.moveTo(x - k, y); crag.lineTo(x - k * .15, y - k * 1.25); crag.lineTo(x + k * .2, y - k * .7); crag.lineTo(x + k * .55, y - k * 1.0); crag.lineTo(x + k * 1.1, y); crag.moveTo(x - k * .15, y - k * 1.25); crag.lineTo(x + k * .05, y - k * .2); }
      else if ((h >> 20) & 1) { reed.moveTo(x - k * .4, y); reed.lineTo(x - k * .55, y - k * .7); reed.moveTo(x, y); reed.lineTo(x, y - k * .9); reed.moveTo(x + k * .4, y); reed.lineTo(x + k * .55, y - k * .7); } }
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = WM_INK2; g.lineWidth = Math.max(1, .9 * D); g.stroke(trunk); g.fillStyle = 'rgba(122,146,92,.92)'; g.fill(crown); g.stroke(crown);
    g.fillStyle = 'rgba(214,202,172,.55)'; g.fill(crag); g.stroke(crag); g.strokeStyle = 'rgba(76,96,60,.8)'; g.stroke(reed); g.strokeStyle = 'rgba(70,104,118,.5)'; g.stroke(wave); }
  /* paper grain over everything painted so far, a darker rim, and the mapmaker's double border */
  if (WM.paper) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .82; g.scale(D, D); g.fillStyle = g.createPattern(WM.paper, 'repeat'); g.fillRect(0, 0, cw / D + 1, ch / D + 1); g.restore(); }
  { const v = g.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .38, cw / 2, ch / 2, Math.hypot(cw, ch) * .56); v.addColorStop(0, 'rgba(96,60,20,0)'); v.addColorStop(1, 'rgba(96,60,20,.34)'); g.fillStyle = v; g.fillRect(0, 0, cw, ch); }
  g.strokeStyle = WM_INK; g.lineWidth = 2 * D; g.strokeRect(5 * D, 5 * D, cw - 10 * D, ch - 10 * D); g.lineWidth = Math.max(1, .75 * D); g.strokeRect(9 * D, 9 * D, cw - 18 * D, ch - 18 * D);

  /* lettering: most important first, and a name that would sit on another is left off until you come closer */
  const taken = [], phone = cw < 700 * D, R = (phone ? 20 : 30) * D;
  taken.push([cw - R * 3.1, 0, cw, R * 3.1], [0, ch - 46 * D, 190 * D, ch]);
  { const el = $('#mapwhere'), cr = c.getBoundingClientRect(), k = cw / (cr.width || 1), b = el && el.textContent ? el.getBoundingClientRect() : null; if (b) taken.push([(b.left - cr.left) * k - 4 * D, (b.top - cr.top) * k - 4 * D, (b.right - cr.left) * k + 4 * D, (b.bottom - cr.top) * k + 4 * D]); }
  const fits = (x, y, w, h, force) => { const b = [x - w / 2, y - h, x + w / 2, y + h * .3]; if (!force) { if (b[2] < 12 * D || b[0] > cw - 12 * D || b[3] < 12 * D || b[1] > ch - 12 * D) return false; for (const q of taken) if (b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) return false; } taken.push(b); return true; };
  /* the goal's cross and seal are drawn on top of the sheet (wmLive). The name of a town or of the land is moved just above or below them;
     a building's or a dungeon's name stays where it is, under its own mark. The goal's tag keeps off every name written here. */
  const go = wmGoal(), gp = go && !wmYou().below ? mapPt(go.x, go.y) : null; WM.names = [];
  const clear = (x, y, w, h) => gp && x - w / 2 < gp[0] + 12 * D && x + w / 2 > gp[0] - 12 * D && y - h < gp[1] + 9 * D && y + h * .3 > gp[1] - 30 * D ? (y - h / 2 < gp[1] ? gp[1] - 31 * D - h * .3 : gp[1] + 10 * D + h) : y;
  const label = (t, x, y, font, px, fill, force, space, move) => { g.font = font; wmSpace(g, space || 0); const w = g.measureText(t).width + 6 * D, h = px * 1.15; if (move) y = clear(x, y, w, h); const ok = fits(x, y, w, h, force); if (ok) { wmText(g, t, x, y, font, fill, Math.max(2.5, px * .26)); WM.names.push([x - w / 2, y - h, x + w / 2, y + h * .3]); } wmSpace(g, 0); return ok; };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const f = Math.max(11, Math.min(15, 9 + sc * 1.6)) * D;   // the size of an ordinary name
  /* ship routes: a dotted course over the water, a boat at each end */
  g.save(); g.lineCap = 'round'; g.lineWidth = 1.6 * D; g.setLineDash([1 * D, 6 * D]); g.strokeStyle = 'rgba(58,38,20,.8)';
  for (const r of ANN.routes) { g.beginPath(); g.moveTo(X(r.a.x, r.a.y), Y(r.a.x, r.a.y)); g.lineTo(X(r.b.x, r.b.y), Y(r.b.x, r.b.y)); g.stroke(); }
  g.restore(); for (const r of ANN.routes) for (const e of [r.a, r.b]) wmBoat(g, X(e.x, e.y), Y(e.x, e.y), 4.2 * D);
  /* towns: a drawn town from afar; among the streets only the name, moved up or down when something already stands there */
  const towns = ANN.towns.map(t => ({ n: t.n, x: t.x, y: t.y, cap: t.id === 'abeerdoom' })).concat([{ n: LM.quay.n, x: LM.quay.x, y: LM.quay.y }]);
  const townNames = () => { for (const t of towns) { const x = X(t.x, t.y), y = Y(t.x, t.y), k = (t.cap ? 8 : 6.5) * D * Math.min(1.25, Math.max(.8, .7 + sc * .2)), px = f * (t.cap ? 1.5 : 1.22), font = `700 ${px}px ${WM_SERIF}`;
    if (sc < 1.6) { wmTown(g, x, y + k * .3, k, t.cap); taken.push([x - k * 1.2, y - k * 1.8, x + k * 1.2, y + k * .4]); label(t.n, x, y - k * (t.cap ? 2.7 : 1.9), font, px, WM_INK, true, 1.2 * D, true); }
    else for (const dy of [-8 * D, -8 * D - px * 1.7, px * 1.9, -8 * D - px * 3.4, px * 3.6]) if (label(t.n, x, y + dy, font, px, WM_INK, false, 1.2 * D, true)) break; } };
  for (const q of ANN.gates) { const x = X(q.x, q.y), y = Y(q.x, q.y), k = 5 * D; if (x < -k * 2 || y < -k * 2 || x > cw + k * 2 || y > ch + k * 2) continue; wmMoongate(g, x, y, k); taken.push([x - k, y - k * 2, x + k, y + k * .3]); }   // moongates stand under the town names, never over them
  if (sc < 1.6) townNames();
  /* dungeon mouths (already on the old map, with their names) */
  { const r = Math.max(7, Math.min(11, 2 * sc + 6)) * D; for (const d of dungeonList()) { const x = X(d.x, d.y), y = Y(d.x, d.y); dungeonBadge(g, x, y, r, !d.open); taken.push([x - r, y - r, x + r, y + r]);
      label(d.n + (d.open ? '' : ' (sealed)'), x, y + r * 2.1, `italic 700 ${f * .95}px ${WM_HAND}`, f * .95, d.open ? '#5a1c10' : '#5a5148', true); } }
  /* moongates */
  for (const q of ANN.gates) { const x = X(q.x, q.y), y = Y(q.x, q.y), k = 5 * D; if (x < -k * 2 || y < -k * 2 || x > cw + k * 2 || y > ch + k * 2) continue; if (sc > .55) label(q.n, x, y + f * 1.05, `italic ${f * .86}px ${WM_HAND}`, f * .86, '#243c78'); }
  /* shop and service badges, as before, named once you are close */
  if (s >= 1.2) { const r = Math.max(5, Math.min(11, 2.6 * s + 3)) * D, seen = [];
    for (const B of KBUILD) { const k = shopKind(B.role); if (!k) continue; const x = X(B.cx, B.cy), y = Y(B.cx, B.cy); if (x < -r || y < -r || x > cw + r || y > ch + r) continue; shopBadge(g, k, x, y, r); taken.push([x - r, y - r, x + r, y + r]); seen.push([B, k, x, y]); }
    if (s >= 4) for (const [B, k, x, y] of seen.sort((a, b) => (b[1] === 'coin') - (a[1] === 'coin'))) label(B.n || SHOP_KIND_NAME[k], x, y + r * 1.15 + f * .8, `600 ${f * .82}px ${WM_HAND}`, f * .82, WM_INK, k === 'coin'); }   // the bank's name is never the one left off
  if (sc >= 1.6) townNames();
  /* Saltmarsh's landmarks */
  if (!phone || sc > 1) for (const k in LM) { if (k === 'quay') continue; const m = LM[k], x = X(m.x, m.y), y = Y(m.x, m.y); g.fillStyle = WM_INK; g.beginPath(); g.arc(x, y, 2 * D, 0, 7); g.fill(); label(m.n, x, y - 6 * D, `italic ${f * .88}px ${WM_HAND}`, f * .88, WM_INK2); }
  { const x = X(LM.gate.x + 6, LM.gate.y + 9), y = Y(LM.gate.x + 6, LM.gate.y + 9); if (sc > .9) label('full-loot beyond', x, y + 14 * D, `italic ${f * .8}px ${WM_HAND}`, f * .8, WM_RED); }
  /* the names of the land: wide, slanted and quiet */
  for (const l of ANN.labels) { if (l.dungeon) continue; if (l.minor && sc < (phone ? .8 : .5)) continue; const px = f * (l.minor ? .92 : 1.25);
    label(l.minor ? l.n : l.n.toUpperCase(), X(l.x, l.y), Y(l.x, l.y), `italic ${l.minor ? 400 : 700} ${px}px ${WM_HAND}`, px, l.minor ? 'rgba(74,52,30,.92)' : 'rgba(86,58,30,.82)', false, (l.minor ? 1 : 3.5) * D, true); }
  /* your own pins from the guilds, and the last vein surveyed */
  for (const pn of (P.cx.pins || []).concat(P.cx.vein ? [{ n: 'Surveyed: ' + P.cx.vein.n, x: P.cx.vein.x, y: P.cx.vein.y }] : [])) { const x = X(pn.x + .5, pn.y + .5), y = Y(pn.x + .5, pn.y + .5); g.fillStyle = '#1f6a66'; g.strokeStyle = WM_INK; g.lineWidth = D; g.beginPath(); g.arc(x, y, 3 * D, 0, 7); g.fill(); g.stroke(); label(pn.n, x, y + f, `italic ${f * .82}px ${WM_HAND}`, f * .82, '#14504c'); }
  /* the rose and a scale to judge a walk by */
  wmRose(g, cw - R * 1.75, R * 1.75, R);
  { const want = 110 * D / s, steps = [5, 10, 25, 50, 100, 250, 500, 1000], m = steps.find(v => v >= want) || 1000, w = m * s, x0 = 22 * D, y0 = ch - 22 * D;
    g.fillStyle = WM_HALO; g.fillRect(x0 - 5 * D, y0 - 17 * D, w + 10 * D, 24 * D); g.strokeStyle = WM_INK; g.lineWidth = 1.5 * D; g.beginPath(); g.moveTo(x0, y0 - 5 * D); g.lineTo(x0, y0); g.lineTo(x0 + w, y0); g.lineTo(x0 + w, y0 - 5 * D); g.moveTo(x0 + w / 2, y0); g.lineTo(x0 + w / 2, y0 - 3 * D); g.stroke();
    g.textAlign = 'center'; g.fillStyle = WM_INK; g.font = `600 ${11 * D}px ${WM_HAND}`; g.fillText(m + ' m', x0 + w / 2, y0 - 6 * D); }
}
/* where the arrow goes: yourself, the building under an upper floor, or the mouth of the dungeon you are in */
function wmYou() {
  const L = levelOf(Math.floor(P.x), Math.floor(P.y)), v = viewPos(); if (!L) return { x: v.x, y: v.y, up: !!v.st };
  const o = surfaceOf(P.x, P.y); return o && Number.isFinite(o.x) && !wmHidden(Math.floor(o.x), Math.floor(o.y)) ? { x: o.x, y: o.y, below: L.name || 'a dungeon' } : { below: L.name || 'a dungeon' };
}
function wmGoal() { const o = questObjective(); if (!o || !(o.way || o.at)) return null; const a = o.way || o.at, off = o.way || a.kind ? 0 : .5, w = surfaceOf(a.x + off, a.y + off); const v = !o.lead && arrowWay(o); return { t: o.t, via: v && Math.hypot(v.x - w.x, v.y - w.y) > 3 ? v : null, x: w.x, y: w.y, deep: !!w.stair, n: o.way ? o.way.n : (a.kind === 'npc' || !a.kind) && a.name ? a.name.split(',')[0] : '' }; }
function wmTag(g, t, x, y, px, col, D) { g.font = `600 ${px}px ${WM_HAND}`; const w = g.measureText(t).width + 10 * D, h = px * 1.5; g.fillStyle = 'rgba(247,237,208,.95)'; g.strokeStyle = col; g.lineWidth = Math.max(1, D); g.beginPath(); g.rect(x - w / 2, y - h / 2, w, h); g.fill(); g.stroke(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + px * .06); g.textBaseline = 'alphabetic'; }
/* drawn fresh every call: the goal, yourself, a place picked from the Nearby list */
function wmLive(g, c) {
  const D = DPR, cw = c.width, ch = c.height, you = wmYou(), goal = wmGoal(), has = you.x !== undefined, px = has ? mapPt(you.x, you.y) : null, pulse = (GT * .9) % 1, f = 12 * D;
  const zn = (($('#zone') || {}).textContent || '').split(' · ');   // the HUD's own place line, so the two never disagree
  let line = 'You are ' + (you.below ? 'below ground, in ' + you.below : (zn[0] === 'Open water' ? 'on open water' : zn[0] ? 'at ' + zn[0] : 'in the wilds') + (zn[1] ? ' (' + zn[1] + ')' : '')) + '.';
  g.save(); g.lineJoin = g.lineCap = 'round';
  if (goal && !you.below) { const [gx, gy] = mapPt(goal.x, goal.y), m = Math.round(Math.hypot(goal.x - you.x, goal.y - you.y)), dir = wmDir(goal.x - you.x, goal.y - you.y), inside = gx > 16 * D && gy > 16 * D && gx < cw - 16 * D && gy < ch - 16 * D;
    line += ' Your goal: ' + goal.t + (m > 2 ? ', ' + m + ' m ' + WM_DIRS[dir] : ', right here') + '.';
    if (has && m > 4) { g.strokeStyle = 'rgba(154,42,28,.9)'; g.lineWidth = 2.2 * D; g.setLineDash([7 * D, 6 * D]); g.lineDashOffset = -GT * 14 * D; g.beginPath(); g.moveTo(px[0], px[1]); if (goal.via && !you.up) { const [vx, vy] = mapPt(goal.via.x, goal.via.y); g.lineTo(vx, vy); g.stroke(); g.globalAlpha = .4; g.beginPath(); g.moveTo(vx, vy); } g.lineTo(gx, gy); g.stroke(); g.globalAlpha = 1; g.setLineDash([]); }   // first to the gate or corner the golden arrow shows; from there, faintly, only the direction
    if (inside) { const k = 7 * D, b = Math.sin(GT * 4) * 2 * D;   // the spot: a red cross in ink, a gold seal bobbing over it
      g.strokeStyle = WM_HALO; g.lineWidth = 5 * D; g.beginPath(); g.moveTo(gx - k, gy - k); g.lineTo(gx + k, gy + k); g.moveTo(gx + k, gy - k); g.lineTo(gx - k, gy + k); g.stroke(); g.strokeStyle = WM_RED; g.lineWidth = 2.6 * D; g.stroke();
      g.fillStyle = '#e8b93a'; g.strokeStyle = WM_INK; g.lineWidth = 1.5 * D; g.beginPath(); g.arc(gx, gy - 20 * D + b, 8 * D, 0, 7); g.fill(); g.stroke(); g.fillStyle = WM_INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${12 * D}px ${WM_SERIF}`; g.fillText('!', gx, gy - 19.5 * D + b); g.textBaseline = 'alphabetic';
      if (m > 4 && (!has || Math.hypot(gx - px[0], gy - px[1]) > 60 * D)) { const t = (goal.n ? goal.n + ' · ' : 'Goal · ') + m + ' m'; g.font = `600 ${f}px ${WM_HAND}`; const w = g.measureText(t).width + 10 * D;   // the tag goes under the cross, lower or above the seal: wherever no name is
        const ty = [20, 42, -42].map(d => gy + d * D).find(y => !(WM.names || []).some(q => gx - w / 2 < q[2] && gx + w / 2 > q[0] && y - f * .75 < q[3] && y + f * .75 > q[1])); wmTag(g, t, gx, ty === undefined ? gy + 20 * D : ty, f, WM_RED, D); } }
    else { const a = Math.atan2(gy - ch / 2, gx - cw / 2), ex = Math.max(34 * D, Math.min(cw - 34 * D, cw / 2 + Math.cos(a) * cw)), ey = Math.max(34 * D, Math.min(ch - 34 * D, ch / 2 + Math.sin(a) * ch)), t = Math.min((ex - cw / 2) / (Math.cos(a) * cw || 1e-9), (ey - ch / 2) / (Math.sin(a) * ch || 1e-9));
      const x = cw / 2 + Math.cos(a) * cw * Math.abs(t), y = ch / 2 + Math.sin(a) * ch * Math.abs(t), qx = Math.max(34 * D, Math.min(cw - 34 * D, x)), qy = Math.max(34 * D, Math.min(ch - 34 * D, y));
      g.save(); g.translate(qx, qy); g.rotate(a); g.fillStyle = '#e8b93a'; g.strokeStyle = WM_INK; g.lineWidth = 1.6 * D; g.beginPath(); g.moveTo(15 * D, 0); g.lineTo(-8 * D, -10 * D); g.lineTo(-3 * D, 0); g.lineTo(-8 * D, 10 * D); g.closePath(); g.fill(); g.stroke(); g.restore();
      wmTag(g, 'Goal · ' + m + ' m ' + WM_DIR2[dir], Math.max(70 * D, Math.min(cw - 70 * D, qx - Math.cos(a) * 46 * D)), Math.max(26 * D, Math.min(ch - 26 * D, qy - Math.sin(a) * 30 * D)), f, WM_RED, D); } }
  wbMap(g, D, cw, ch);   // the warband abroad in the realm (src/warband.js)
  if (typeof owBodies === 'function') for (const b of owBodies()) { const o = surfaceOf(b.x, b.y), [x, y] = mapPt(o.x, o.y); g.fillStyle = '#7a1a12'; g.strokeStyle = WM_HALO; g.lineWidth = 2 * D; g.beginPath(); g.arc(x, y, 5 * D, 0, 7); g.fill(); g.stroke(); wmTag(g, 'Your body', x, y - 18 * D, f, '#7a1a12', D); }   // above its mark: a body in a dungeon lies on the dungeon's own badge and name
  if (WM.sel && GT - WM.sel.t < 6) { const [x, y] = mapPt(WM.sel.x, WM.sel.y); g.strokeStyle = WM_RED; g.lineWidth = 2.5 * D; g.globalAlpha = .9 - pulse * .6; g.beginPath(); g.arc(x, y, (13 + pulse * 12) * D, 0, 7); g.stroke(); g.globalAlpha = 1; wmTag(g, WM.sel.n, x, y - 26 * D, f, WM_INK, D); }
  if (has) { const [x, y] = px, [ux, uy] = you.below || you.up ? [0, -1] : mapHeading(P), R2 = 10 * D;
    g.strokeStyle = WM_RED; g.lineWidth = 2 * D; g.globalAlpha = 1 - pulse; g.beginPath(); g.arc(x, y, (12 + pulse * 16) * D, 0, 7); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = 'rgba(247,237,208,.6)'; g.strokeStyle = WM_INK; g.lineWidth = 1.2 * D; g.beginPath(); g.arc(x, y, 13 * D, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#c8321f'; g.strokeStyle = '#2a140c'; g.lineWidth = 1.8 * D; g.beginPath(); g.moveTo(x + ux * R2, y + uy * R2); g.lineTo(x - ux * R2 * .7 - uy * R2 * .62, y - uy * R2 * .7 + ux * R2 * .62); g.lineTo(x - ux * R2 * .3, y - uy * R2 * .3); g.lineTo(x - ux * R2 * .7 + uy * R2 * .62, y - uy * R2 * .7 - ux * R2 * .62); g.closePath(); g.fill(); g.stroke();
    wmTag(g, you.below ? 'You, below' : you.up ? 'You, upstairs' : 'You', x, y + 25 * D, f, WM_INK, D); }
  g.restore();
  if (line !== WM.where) { WM.where = line; const el = $('#mapwhere'); if (el) el.textContent = line; }
  const gb = $('#mapgoalb'); if (gb && gb.hidden !== !goal) gb.hidden = !goal;
  if (WM.open && (!WM.nearAt || WM.gh !== ghKeeps() || Math.hypot(WM.nearAt.x - P.x, WM.nearAt.y - P.y) > 3)) wmNearFill();
}
function drawMap(force, moving) {
  const c = $('#mapc'); if (!c || !P || !c.width) return; if (force) WM.key = '';
  /* The sheet is painted from every tile of the realm the first time the map opens, which a slow phone feels: the screen shows at once
     with a line of text, and the painting follows a moment later. */
  if (!mapBase) { if (force) buildMapImgs(); else { if (!WM.pend) { WM.pend = true; const g = c.getContext('2d'), D = DPR; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#e6d8b2'; g.fillRect(0, 0, c.width, c.height); g.font = `italic ${17 * D}px ${WM_HAND}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = WM_INK2; g.fillText('Unrolling the chart…', c.width / 2, c.height / 2); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
        setTimeout(() => { if (!mapBase) buildMapImgs(); WM.pend = false; if (SCREEN === 'map') drawMap(); }, 40); }
      return; } }
  wmPaper();
  const now = performance.now(), slow = WM.cost > 10;
  if (moving) { WM.movT = now; clearTimeout(WM.rest); WM.rest = setTimeout(() => { if (SCREEN === 'map') drawMap(); }, 180);   // a drag or a pinch is drawn once a frame, however many pointer events a frame brings, and once more when it rests
    if (!WM.raf) WM.raf = requestAnimationFrame(() => { WM.raf = 0; if (SCREEN === 'map') drawMap(); }); return; }
  const key = [c.width, c.height, MV.s, MV.ox, MV.oy, WM.paper ? 1 : 0, (P.cx.pins || []).length, P.cx.vein ? P.cx.vein.x + ':' + P.cx.vein.y : '', KBUILD.length, ANN.labels.length, (go => go ? Math.round(go.x / 2) + ':' + Math.round(go.y / 2) : '')(wmGoal())].join();
  /* The sheet is redrawn whenever the view changes. Where that takes longer than a frame (a slow phone), a drag or pinch in progress
     slides and stretches the sheet already drawn and redraws it a few times a second, then once more when the fingers rest. */
  let v = null;
  if (key !== WM.key) { const L = WM.layer;
    if (!force && slow && L && WM.view && L.width === c.width && L.height === c.height && now - (WM.movT || 0) < 160 && now - WM.built < Math.max(120, WM.cost * 3)) v = WM.view;
    else { wmLayer(c); WM.key = key; WM.view = { s: MV.s, ox: MV.ox, oy: MV.oy }; WM.built = performance.now(); WM.cost = WM.built - now; } }
  const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
  if (v) { const k = MV.s / v.s; g.fillStyle = WM_DEEP; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, (v.ox - MV.ox) * MV.s, (v.oy - MV.oy) * MV.s); g.drawImage(WM.layer, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }
  else g.drawImage(WM.layer, 0, 0);
  wmLive(g, c);
}
/* turn the sheet to a point: s is map pixels to a tile */
function wmCentre(x, y, s) { const c = $('#mapc'), [u, v] = MAPROT(x, y); if (s) MV.s = Math.max(.4, Math.min(14, s)); MV.ox = u - c.width / 2 / MV.s; MV.oy = v - c.height / 2 / MV.s; }
function mapFindMe() { const y = wmYou(); if (y.x === undefined) { mapFit(); return; } wmCentre(y.x, y.y, Math.max(MV.s, 3.2 * DPR)); }
/* frame yourself and the goal together, with room round both */
function mapShowGoal(cap) { const y = wmYou(), go = wmGoal(), c = $('#mapc'); if (!go) return; if (y.x === undefined) { wmCentre(go.x, go.y, 3 * DPR); return; }
  const a = MAPROT(y.x, y.y), b = MAPROT(go.x, go.y), du = Math.abs(a[0] - b[0]) + 30, dv = Math.abs(a[1] - b[1]) + 30;
  MV.s = Math.max(.4, Math.min(cap || 6 * DPR, c.width * .72 / du, c.height * .6 / dv)); MV.ox = (a[0] + b[0]) / 2 - c.width / 2 / MV.s; MV.oy = (a[1] + b[1]) / 2 - c.height / 2 / MV.s; }

/* ---- Nearby: what is close, how far, which way ---- */
function wmIcon(kind) {
  if (WM.icons[kind]) return WM.icons[kind]; const c = document.createElement('canvas'); c.width = c.height = 56; const g = c.getContext('2d');
  if (kind === 'town') wmTown(g, 28, 44, 15, false); else if (kind === 'capital') wmTown(g, 28, 48, 13, true); else if (kind === 'gate') wmMoongate(g, 28, 44, 17); else if (kind === 'boat') wmBoat(g, 28, 38, 14); else if (kind === 'dungeon') dungeonBadge(g, 28, 28, 22, false); else if (kind === 'warband') wbPennant(g, 18, 50, 16, 2.4); else shopBadge(g, kind, 28, 28, 24);
  return WM.icons[kind] = c.toDataURL();
}
function wmNearList() {
  const y = wmYou(), px = y.x === undefined ? P.x : y.x, py = y.x === undefined ? P.y : y.y, out = [], best = {};
  const add = (key, kind, n, x, y2, sub) => { const d = Math.hypot(x - px, y2 - py); if (!best[key] || d < best[key].d) best[key] = { kind, n, x, y: y2, d, sub }; };
  for (const B of KBUILD) { const k = shopKind(B.role); if (!k) continue; add('s:' + k, k, SHOP_KIND_NAME[k], B.cx, B.cy, B.n && B.n !== SHOP_KIND_NAME[k] ? B.n : ''); }
  for (const q of ANN.gates) add('gate', 'gate', 'Moongate', q.x, q.y, q.n);
  for (const r of ANN.routes) for (const e of [[r.a, r.b], [r.b, r.a]]) add('boat', 'boat', 'Ship', e[0].x, e[0].y, 'to ' + e[1].n);
  for (const d of dungeonList()) add('dungeon', 'dungeon', d.n || 'Dungeon', d.x, d.y, d.open ? 'dungeon' : 'sealed');
  for (const k in best) if (best[k].d <= 450 || k === 'gate' || k === 'boat' || k === 'dungeon') out.push(best[k]);
  for (const t of ANN.towns.concat([{ id: 'quay', n: LM.quay.n, x: LM.quay.x, y: LM.quay.y }])) out.push({ kind: t.id === 'abeerdoom' ? 'capital' : 'town', n: t.n, x: t.x, y: t.y, d: Math.hypot(t.x - px, t.y - py), sub: t.id === 'abeerdoom' ? 'the capital' : 'town', town: true });
  { const w = wbNear(px, py); if (w) out.push(w); }   // the warband abroad in the realm (src/warband.js)
  out.sort((a, b) => a.d - b.d); const towns = out.filter(e => e.town).slice(0, 3); return out.filter(e => !e.town || towns.includes(e)).filter((e, i) => i < 16 || e.kind === 'warband').map(e => Object.assign(e, { dir: wmDir(e.x - px, e.y - py) }));
}
function wmNearFill() {
  const el = $('#mapNear'); if (!el) return; WM.near = wmNearList(); WM.nearAt = { x: P.x, y: P.y }; WM.gh = ghKeeps();
  const row = (e, i) => `<button class="mnr" data-a="mapgo" data-i="${i}"><img alt="" src="${wmIcon(e.kind)}"><span><b>${esc(e.n)}</b>${e.sub ? `<i>${esc(e.sub)}</i>` : ''}</span><em>${e.d < 6 ? 'here' : Math.round(e.d) + ' m'}<small>${e.d < 6 ? '' : WM_DIR2[e.dir]}</small></em></button>`;
  const close = WM.near.filter(e => e.d <= 120), far = WM.near.filter(e => e.d > 120);
  el.innerHTML = `<div class="mnh">Nearby</div>${close.length ? '' : '<p class="mnn">Nothing within a short walk. The nearest places:</p>'}${close.map(e => row(e, WM.near.indexOf(e))).join('')}${close.length && far.length ? '<div class="mnh mnh2">Further off</div>' : ''}${far.map(e => row(e, WM.near.indexOf(e))).join('')}` +
    `<div class="mnk"><div class="mnh mnh2">Reading the map</div><p><i class="k-you"></i>You, and the way you face</p><p><i class="k-goal"></i>Your tracked goal</p><p><i class="k-safe"></i>Guarded ground: you keep your belongings</p><p><i class="k-loot"></i>Past the red line: full loot</p>${ghKeeps() ? `<p class="mnn" data-gh>${ghKeeps()} After that, all you carry stays on your body.</p>` : ''}<p class="mnn">North is up-right, as in the world. Drag to move, pinch or scroll to zoom.</p></div>`;
}
function mapNearToggle(on) { WM.open = on === undefined ? !WM.open : on; const s = $('#mapScr'); s.classList.toggle('near', WM.open); const b = $('#mapnearb'); if (b) b.classList.toggle('ac', WM.open); if (WM.open) wmNearFill(); sizeMap(); WM.key = ''; }
function mapGo(i) { const e = WM.near[+i]; if (!e) return; WM.sel = { x: e.x, y: e.y, n: e.n, t: GT }; wmCentre(e.x, e.y, Math.max(MV.s, 2.6 * DPR)); if (matchMedia('(max-width:700px), (max-height:500px)').matches) mapNearToggle(false); }
/* opening the map: the list is open on a computer, shut on a phone until asked for; the view starts on the land you are on */
function mapOpened() { if (WM.open === null) WM.open = !matchMedia('(max-width:900px), (max-height:500px)').matches; WM.sel = null; WM.where = ''; mapNearToggle(WM.open); }
/* the first view: you and your goal together when there is one, else the country round you; the old whole-land view is the Fit button */
function mapStart() { const y = wmYou(), go = wmGoal(); if (y.x === undefined) { mapFit(); return; } if (go && Math.hypot(go.x - y.x, go.y - y.y) < 1500) mapShowGoal(3.2 * DPR); else wmCentre(y.x, y.y, 2.2 * DPR); }
