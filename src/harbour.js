/* ================= HARBOURS AND SHIPS ON THE WATER: pictures only =================
   Ships get a shadow on the water, foam where the hull meets it, a bow wave and a wake under way, a pennant and a stern lantern.
   Piers get lantern posts, rope coils, crab pots, nets over the side, rowing boats tied alongside and gulls. Nothing here blocks,
   saves or sends anything: walking, boarding and sailing are as before. Props: src/harbour-art.js (tools/harbour/render_harbour.py). */
const HBR = { img: {}, chunk: new Map(), lit: [], C: 16 };
function hbrImg(id) {
  const v = typeof HARBOUR_ART !== 'undefined' && HARBOUR_ART[id]; if (!v) return null;
  let im = HBR.img[id]; if (!im) { im = HBR.img[id] = SF_ART.img(v[0], { low: true }); }
  return im.complete && im.naturalWidth ? { im, dx: v[1], dy: v[2], w: v[3], h: v[4] } : null;
}
if (typeof HARBOUR_ART !== 'undefined' && typeof Image !== 'undefined') SF_ART.whenQuiet(() => { for (const k in HARBOUR_ART) hbrImg(k); });   // the packed page asks for them after the first screen (src/artload.js)
function hbrSprite(g, id, X, Y) { const s = hbrImg(id); if (s) g.drawImage(s.im, Math.round(X + s.dx), Math.round(Y + s.dy), s.w, s.h); }
const hbrHash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const hbrPx = (g, x, y, w, h) => g.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, w || 2, h || 2);   // foam in the same 2 px grain as the water
const hbrDark = () => typeof lightNow === 'function' && lightNow().dark > .25;

if (typeof window !== 'undefined') window.__HBR = HBR;   // test hook

/* ---- a hull on the water: art = SHIP_ART[kind][facing] (water = the waterline's outline, bow, stern), (X, Y) the ship's centre ---- */
function hbrShadow(g, art, X, Y) {
  const w = art && art.water; if (!w) return;
  for (const [grow, dy, a] of [[1.1, 9, .16], [1.02, 6, .3]]) {
    g.fillStyle = `rgba(5,16,30,${a})`; g.beginPath(); w.forEach(([x, y], i) => { const px = X + x * grow, py = Y + y * grow + dy; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.fill();
  }
}
/* foam along the near side of the waterline (the far side is behind the hull), lapping at anchor, thick at the bow under way */
function hbrFoam(g, art, X, Y, speed) {
  const w = art && art.water; if (!w) return;
  let cx = 0, cy = 0; for (const [x, y] of w) { cx += x / w.length; cy += y / w.length; }
  const way = Math.min(1, speed / 1.5);
  for (let i = 0; i < w.length; i++) {
    const [ax, ay] = w[i], [bx, by] = w[(i + 1) % w.length], len = Math.hypot(bx - ax, by - ay); if (len < 2) continue;
    let nx = (by - ay) / len, ny = -(bx - ax) / len; if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
    if (ny < .15) continue;
    for (let d = 0; d < len; d += 4) {
      const px = ax + (bx - ax) * d / len, py = ay + (by - ay) * d / len, ph = Math.sin(GT * (2.2 + way * 4) + px * .11 + py * .07), o = 2 + ph * 2;
      g.fillStyle = `rgba(224,240,238,${(.55 + ph * .25 + way * .2).toFixed(2)})`; hbrPx(g, X + px + nx * o, Y + py + ny * o, 4, 2);
      if (ph > .35) { g.fillStyle = 'rgba(188,222,214,.6)'; hbrPx(g, X + px + nx * (o + 5), Y + py + ny * (o + 5)); }
    }
  }
}
/* under way: the stern's last few seconds leave a spreading V on the water, and the bow throws two curls */
function hbrWake(g, s, art) {
  const o = s._hw || (s._hw = { trail: [], x: s.x, y: s.y, t: GT, v: 0, next: 0 });
  const dt = GT - o.t;
  if (dt < 0 || Math.hypot(s.x - o.x, s.y - o.y) > 12) { o.trail = []; o.x = s.x; o.y = s.y; o.t = GT; o.v = 0; o.next = 0; return 0; }   // placed anew, or a jump
  if (dt >= .3) { o.v = Math.hypot(s.x - o.x, s.y - o.y) / dt; if (o.v > .2) { o.dx = (s.x - o.x) / (o.v * dt); o.dy = (s.y - o.y) / (o.v * dt); } o.x = s.x; o.y = s.y; o.t = GT; }
  const L = SHX.kind(s.kind).L / 2;
  if (o.v > .2 && GT >= o.next) { o.next = GT + .12; o.trail.push({ x: s.x - o.dx * L, y: s.y - o.dy * L, dx: o.dx, dy: o.dy, t: GT }); }
  while (o.trail.length && GT - o.trail[0].t > 4) o.trail.shift();
  const lift = art && art.stern ? art.stern[1] - (SY(s.x - (o.dx || 0) * L, s.y - (o.dy || 0) * L) - SY(s.x, s.y)) : 34;   // the sea lies this far below the deck on screen
  for (const p of o.trail) {
    const age = GT - p.t, a = Math.max(0, 1 - age / 4), spread = .6 + age * .7;
    for (const side of [-1, 1]) {
      const wx = p.x - p.dy * spread * side, wy = p.y + p.dx * spread * side, X = SX(wx, wy), Y = SY(wx, wy) + lift, h = hbrHash(Math.round(p.t * 100), side + 2);
      g.fillStyle = `rgba(230,246,244,${Math.min(1, a * 1.25).toFixed(2)})`; hbrPx(g, X, Y, age < 1.5 ? 10 : 6, age < 1.5 ? 4 : 2); hbrPx(g, X - p.dx * 6 + (h % 7) - 3, Y + 3);
    }
    if (age < 1.8) for (let k = 0; k < 9; k++) {
      const h = hbrHash(Math.round(p.t * 100), k + 9), u = (h % 100) / 100 - .5, wx = p.x - p.dy * u * 1.1, wy = p.y + p.dx * u * 1.1;
      g.fillStyle = `rgba(206,232,228,${(a * a * .75).toFixed(2)})`; hbrPx(g, SX(wx, wy) + (h >> 8) % 9 - 4, SY(wx, wy) + lift + (h >> 12) % 5 - 2);
    }
  }
  return o.v;
}
function hbrBowCurls(g, s, art, X, Y, speed) {
  if (speed < .2 || !art || !art.bow) return;
  const [bx, by] = art.bow, [sx, sy] = art.stern, l = Math.hypot(sx - bx, sy - by) || 1, ux = (sx - bx) / l, uy = (sy - by) / l;
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) {
    const f = (i / 14 + GT * 1.6) % 1, along = -6 + f * 60, out = side * (5 + f * 30), a = (1 - f) * Math.min(1, speed);
    g.fillStyle = `rgba(232,246,244,${a.toFixed(2)})`; hbrPx(g, X + bx + ux * along - uy * out, Y + by + (uy * along + ux * out) * .6, f < .4 ? 6 : 4, f < .4 ? 4 : 2);
  }
}
function hbrPennant(g, art, X, Y, colour) {
  if (!art || !art.heads) return;
  art.heads.forEach(([hx, hy], i) => {
    const x = X + hx, y = Y + hy;
    g.fillStyle = '#2e1c0e'; g.fillRect(x - 1, y - 10, 2, 11);
    for (let k = 0; k < 9; k++) { const wave = Math.round(Math.sin(GT * 5 - k * .8 + i * 2) * k / 4), h = Math.max(2, 8 - k); g.fillStyle = k % 6 < 3 ? colour : '#e6d8ae'; g.fillRect(x + 1 + k * 2, y - 10 + wave + (8 - h) / 2, 2, h); }
  });
}
function hbrSternLamp(g, art, X, Y) {
  if (!art || !art.stern) return;
  const x = X + art.stern[0] * .86, y = Y + art.stern[1] * .86 - 46;
  g.fillStyle = '#1c1c22'; g.fillRect(x - 3, y - 2, 6, 12); g.fillStyle = hbrDark() ? '#ffd27a' : '#8a7a4a'; g.fillRect(x - 2, y, 4, 7);
  if (hbrDark()) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y + 3, 1, x, y + 3, 18); gr.addColorStop(0, 'rgba(255,190,90,.55)'); gr.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = gr; g.fillRect(x - 18, y - 15, 36, 36); g.restore(); }
}

/* ---- gulls: a few white pixels, sitting on posts and wheeling over the pier heads by day ---- */
function hbrGullSit(g, X, Y, flip, seed) {
  const f = flip ? -1 : 1, look = Math.sin(GT * .7 + seed) > .6 ? -f : f, p = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(X + (f < 0 ? -x - w : x), Y + y, w, h); };
  p(-3, -2, 2, 2, '#d8973a'); p(1, -2, 2, 2, '#d8973a'); p(-6, -8, 12, 6, '#eef0ee'); p(-8, -8, 8, 4, '#98a4ae'); p(-10, -6, 4, 2, '#2c3036');
  g.fillStyle = '#f4f6f4'; g.fillRect(X + look * 2 - 3, Y - 14, 6, 6); g.fillStyle = '#d8973a'; g.fillRect(X + look * 2 + (look > 0 ? 3 : -7), Y - 11, 4, 2); g.fillStyle = '#1c1c20'; g.fillRect(X + look * 2 + (look > 0 ? 0 : -2), Y - 12, 2, 2);
}
function hbrGullFly(g, X, Y, seed, dir) {
  const beat = Math.sin(GT * 9 + seed), glide = Math.sin(GT * .8 + seed * 3) > .3, up = glide ? -2 : Math.round(beat * 3) * 2;
  g.fillStyle = 'rgba(5,16,30,.18)'; g.fillRect(X - 8, Y + 96, 16, 4);
  for (const s of [-1, 1]) { g.fillStyle = '#eef0ee'; g.fillRect(X + (s < 0 ? -8 : 2), Y + up * .5, 6, 2); g.fillStyle = '#aab4bc'; g.fillRect(X + (s < 0 ? -14 : 8), Y + up, 6, 2); g.fillStyle = '#2c3036'; g.fillRect(X + (s < 0 ? -16 : 14), Y + up, 2, 2); }
  g.fillStyle = '#f4f6f4'; g.fillRect(X - 2, Y - 2, 4, 6); g.fillStyle = '#d8973a'; g.fillRect(X + (dir > 0 ? 2 : -4), Y - 2, 2, 2);
}

/* ---- piers: a narrow run of boards with water on both sides and at one end (a bridge has land at both ends) ---- */
const hbrWet = (x, y) => { const t = tAt(x, y); return t === T.WA || t === T.SH; };
function hbrPier(x, y) {
  const run = (dx, dy) => { let n = 0; while (n < 24 && tAt(x + dx * (n + 1), y + dy * (n + 1)) === T.BR) n++; return n; };
  const w = run(-1, 0), e = run(1, 0), n = run(0, -1), s = run(0, 1), along = w + e > n + s ? 'x' : 'y';
  const [a0, a1, b0, b1] = along === 'x' ? [w, e, n, s] : [n, s, w, e];
  if (b0 + b1 + 1 > 4 || a0 + a1 + 1 < 6) return null;
  const [ux, uy] = along === 'x' ? [1, 0] : [0, 1], [vx, vy] = along === 'x' ? [0, 1] : [1, 0];
  if (!hbrWet(x - vx * (b0 + 1), y - vy * (b0 + 1)) || !hbrWet(x + vx * (b1 + 1), y + vy * (b1 + 1))) return null;
  const end0 = a0 < 24 && hbrWet(x - ux * (a0 + 1), y - uy * (a0 + 1)), end1 = a1 < 24 && hbrWet(x + ux * (a1 + 1), y + uy * (a1 + 1));
  if (!end0 && !end1) return null;
  return { along, ux, uy, vx, vy, far: b0 === 0, near: b1 === 0, head: end1 ? a1 : a0, out: end1 ? 1 : -1, len: a0 + a1 + 1 };
}
/* the packets and ferries tied up for good (the 'boat' landmarks) take the berth: no rowing boat under their hull,
   it lies seven tiles nearer the shore instead */
function hbrMoored(x, y) { for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) for (const p of PIECES.get((Math.floor(y) + j) * W + Math.floor(x) + i) || []) if (p.lm === 'boat' && Math.hypot(p.x - x, p.y - y) < 7) return true; return false; }
function hbrChunk(cx, cy) {
  const key = cx * 4096 + cy; let list = HBR.chunk.get(key); if (list) return list; list = [];
  const C = HBR.C;
  for (let y = cy * C; y < (cy + 1) * C; y++) for (let x = cx * C; x < (cx + 1) * C; x++) {
    if (tAt(x, y) !== T.BR) continue; const p = hbrPier(x, y); if (!p) continue;
    const i = p.head, h = hbrHash(x, y);
    const at = (dv, du) => [x + .5 + p.vx * dv + p.ux * (du || 0), y + .5 + p.vy * dv + p.uy * (du || 0)];
    const add = (kind, pt, extra) => list.push(Object.assign({ kind, x: pt[0], y: pt[1], h }, extra));
    if (p.far) {   // the far (north or west) edge: things that stand up, so they never hide the walk
      if (i === 0 || i % 7 === 4) add('lantern', at(-.34), { gull: i === 0 || h % 3 === 0 });
      else if (i % 9 === 2) add('coil', at(-.2));
      else if (i % 9 === 7) add('pots', at(-.18));
    }
    if (p.near) {  // the side you see: nets and boats
      if (i % 6 === 3 && p.len > 7) add('net', at(.5), { id: p.along === 'x' ? 'net_s' : 'net_e' });
      if (i === 0) add('coil', at(.2));
      if (i % 11 === 6 || i === 13) { const b = at(2.2); if ((i !== 13 || hbrMoored(...at(2.2, p.out * 7))) && !hbrMoored(b[0], b[1]) && hbrWet(Math.floor(b[0]), Math.floor(b[1])) && hbrWet(Math.floor(b[0] + p.ux), Math.floor(b[1] + p.uy)) && hbrWet(Math.floor(b[0] - p.ux), Math.floor(b[1] - p.uy)) && hbrWet(Math.floor(b[0] + p.vx), Math.floor(b[1] + p.vy))) add('boat', b, { id: 'rowboat_' + p.along, tie: at(.5) }); }
    }
    if (p.far && i === 0) add('flock', at(1));
  }
  HBR.chunk.set(key, list); return list;
}
function harbourDraw(g, vis, camX, camY, vw, vh) {
  HBR.lit.length = 0; if (!P) return;
  const C = HBR.C, night = hbrDark(), pc = Math.floor(P.x / C), pr = Math.floor(P.y / C), R = 3;
  const seen = (X, Y) => X > camX - 80 && X < camX + vw + 80 && Y > camY - 140 && Y < camY + vh + 140;
  const ships = typeof SHIPV !== 'undefined' ? SHIPV.list : [];
  for (let cy = pr - R; cy <= pr + R; cy++) for (let cx = pc - R; cx <= pc + R; cx++) for (const o of hbrChunk(cx, cy)) {
    const X = SX(o.x, o.y), Y = SY(o.x, o.y); if (!seen(X, Y)) continue;
    const d = o.x + o.y;
    if (o.kind === 'net') hbrSprite(g, o.id, X, Y + 2);
    else if (o.kind === 'boat') {
      if (ships.some(s => Math.hypot(s.x - o.x, s.y - o.y) < 7)) continue;   // a ship is moored here: the little boat has moved off
      const bob = Math.round(Math.sin(GT * 1.5 + (o.h % 63) / 10)), tx = SX(o.tie[0], o.tie[1]), ty = SY(o.tie[0], o.tie[1]), sea = 8;
      g.fillStyle = 'rgba(5,16,30,.28)'; g.beginPath(); g.ellipse(X, Y + sea + 4, 42, 13, o.id === 'rowboat_x' ? .46 : -.46, 0, 7); g.fill();
      hbrSprite(g, o.id, X, Y + sea + bob);
      for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) { const ph = Math.sin(GT * 2 + k * 2 + s + (o.h % 7)); if (ph < 0) continue; const ux = o.id === 'rowboat_x' ? 1 : -1; g.fillStyle = `rgba(214,236,232,${(ph * .6).toFixed(2)})`; hbrPx(g, X + ux * k * 24 - s * 3 * ux, Y + sea + k * 12 + s * 14, 6, 2); }
      g.strokeStyle = '#b09660'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tx, ty + 6); g.quadraticCurveTo((tx + X) / 2, (ty + Y) / 2 + 20, X - (X - tx) * .35, Y + sea - 8 + bob); g.stroke(); g.lineWidth = 1;
    } else if (o.kind === 'flock') {
      if (!night) for (let k = 0; k < 2 + o.h % 2; k++) {
        const sp = (.33 + k * .07) * (k % 2 ? -1 : 1), a = GT * sp + (o.h % 100) + k * 2.4, r = 3.5 + k * 1.6, wx = o.x + Math.cos(a) * r, wy = o.y + Math.sin(a) * r;
        const gx = Math.round(SX(wx, wy)), gy = Math.round(SY(wx, wy) - 96 - k * 14 - Math.sin(GT * 1.3 + k) * 6), dir = Math.sign(SX(o.x + Math.cos(a + sp) * r, o.y + Math.sin(a + sp) * r) - gx) || 1;
        vis.push({ d: wx + wy + 3, p: { draw: () => hbrGullFly(g, gx, gy, k + o.h % 9, dir) } });
      }
    } else if (o.kind === 'lantern') {
      if (night) HBR.lit.push([o.x + .3, o.y - .3, 3.4, 'lamp']);
      vis.push({ d, p: { draw: () => { hbrSprite(g, night ? 'lantern_lit' : 'lantern', X, Y); if (o.gull && !night) hbrGullSit(g, X, Y - 76, o.h & 1, o.h % 10); } } });
    } else vis.push({ d: d - .2, p: { draw: () => hbrSprite(g, o.kind, X, Y) } });
  }
  for (const s of ships) if (night && Math.hypot(s.x - P.x, s.y - P.y) < 40) { const t = SHX.tillerAt(s); HBR.lit.push([t[0], t[1], 3.2, 'lamp']); }
}
