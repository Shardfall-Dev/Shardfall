/* ================= BACK CAPE (owner 2026-12-19): the UO-style cloak worn on the back =================
   A cape hangs from the shoulders down the back over normal clothes, so a shirt or a suit of armour stays in full view (the hooded
   cloak, 'cloak', is a whole body garment and stays its own item). The art is one neutral grey sheet per body and clip, rendered with
   the body as holdout (tools/art-pipeline/blender/make_gear_piece.py cape, HERO3D.capes); the game dyes it here: the item's dye, else
   the cloak colour the creator picked (SF.GEAR.cloakHex), keeping the painted folds. drawPlayer3D draws it over the figure and under
   the neck, belt, hair, shield, weapon and helmet overlays; the paper doll draws the same render behind the body (paperdoll-v2.js). */
const CAPE = { strips: new Map(), px: 0, MAXPX: 8e6 };
const capeJob = id => { const m = id && typeof HERO3D !== 'undefined' && HERO3D.capes && HERO3D.capes[id]; return m ? 'cape_' + m : null; };
const capeHex = (it, look) => { const d = it && typeof it.dye === 'string' && /^#[0-9a-f]{6}$/i.test(it.dye) ? it.dye : null; return d || (SF.GEAR && SF.GEAR.cloakHex ? SF.GEAR.cloakHex(look) : '#2f6766'); };
/* recolour an RGBA buffer in place: each pixel's brightness against the sheet's mean, times the dye (soft shoulder on the highlights) */
function capeTintPixels(a, hex, hem, mask) {   // mask: the pixels that take the hem's colour (capeHem)
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), cloth = rgb(hex), edge = hem && mask ? rgb(hem) : null; let t = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 128) { const l = .299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2]; if (l > 40) { t += l; n++; } }
  const ref = n ? t / n : 150;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue; let k = (.299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2]) / ref; if (k > 1) k = 1 + (k - 1) * .6;
    const col = edge && mask[i >> 2] ? edge : cloth; for (let q = 0; q < 3; q++) { const v = col[q] * k; a[i + q] = v > 255 ? 255 : v; }
  }
  return a;
}
/* named cloaks (SF.RARES.DROPS.CLOAKS): the hem is the cloth's lowest `px` pixels in every column; the sparks are cloth pixels picked by
   their place in the frame, in two sets that take turns. part: 'hem', 0 or 1. */
const capeRare = it => (it && it.rhue ? SF.RARES.DROPS.hueOf(it) : null);
function capeHem(a, w, h, px) {
  const m = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) { let y = h - 1; while (y >= 0 && a[(y * w + x) * 4 + 3] <= 128) y--; for (let n = 0; n < px && y >= 0 && a[(y * w + x) * 4 + 3] > 128; n++, y--) m[y * w + x] = 1; }
  return m;
}
const capeSpark = (x, y, part) => { const n = ((x * 73856093) ^ (y * 19349663)) >>> 0; return n % 29 === 0 && ((n / 29) & 1) === part; };
function capeFxStrip(key, im, dir, hex, H, C, part) { return capeKeep(key + '/' + dir + '/' + hex + '/' + part, im, dir, H, (a, w) => {
  const hem = part === 'hem' ? capeHem(a, w, H, 2) : null, col = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  for (let i = 0, p = 0; i < a.length; i += 4, p++) { const on = a[i + 3] > 128 && (hem ? hem[p] : capeSpark((p % w) % C, p / w | 0, part)); a[i + 3] = on ? 255 : 0; if (on) for (let q = 0; q < 3; q++) a[i + q] = col[q]; }
}); }
/* the collar behind the neck pokes through the render's head in specks, which lay on the face as bits of coloured cloth (all bodies, most
   directions). In each frame, cloth of up to CAPE_SPECK pixels that shares no side with the rest and starts above the shoulders is taken out. */
const CAPE_SPECK = 26;
function capeSpecks(a, w, H, C) {
  const seen = new Uint8Array(w * H), on = p => a[p * 4 + 3] > 40;
  for (let f = 0; f + C <= w; f += C) {
    const parts = []; let big = null;
    for (let y = 0; y < H; y++) for (let x = f; x < f + C; x++) {
      const p0 = y * w + x; if (seen[p0] || !on(p0)) continue; const q = [p0]; let sy = 0; seen[p0] = 1;
      for (let i = 0; i < q.length; i++) { const px = q[i] % w, py = (q[i] - px) / w; sy += py;
        for (const n of [px > f ? q[i] - 1 : -1, px < f + C - 1 ? q[i] + 1 : -1, py ? q[i] - w : -1, py < H - 1 ? q[i] + w : -1]) if (n >= 0 && !seen[n] && on(n)) { seen[n] = 1; q.push(n); } }
      const part = { q, top: y, mid: sy / q.length }; parts.push(part); if (!big || q.length > big.q.length) big = part;
    }
    for (const part of parts) if (part !== big && part.q.length <= CAPE_SPECK && part.mid < big.top + 12) for (const p of part.q) a[p * 4 + 3] = 0;
  }
}
function capeStrip(key, im, dir, hex, H, hem, C) { return capeKeep(key + '/' + dir + '/' + hex + (hem || ''), im, dir, H, (a, w) => { capeSpecks(a, w, H, C); capeTintPixels(a, hex, hem, hem && capeHem(a, w, H, 4)); }); }
/* one direction's row of a sheet, painted once and kept, the longest unused going first */
function capeKeep(k, im, dir, H, paint) {
  let s = CAPE.strips.get(k); if (s) { CAPE.strips.delete(k); CAPE.strips.set(k, s); return s; }
  const w = im.width; s = document.createElement('canvas'); s.width = w; s.height = H; const g = s.getContext('2d');
  g.drawImage(im, 0, dir * H, w, H, 0, 0, w, H);
  try { const d = g.getImageData(0, 0, w, H); paint(d.data, w); g.putImageData(d, 0, 0); } catch (_) { return null; }   // a tainted canvas (file://): the grey sheet
  CAPE.strips.set(k, s); CAPE.px += w * H;
  while (CAPE.px > CAPE.MAXPX && CAPE.strips.size > 1) { const [k0, s0] = CAPE.strips.entries().next().value; CAPE.strips.delete(k0); CAPE.px -= s0.width * s0.height; }
  return s;
}
/* one frame of the cape in its colour, drawn at X, Y (the figure's top-left); nothing while its sheet is still loading */
function capeOver(g, body, job, clip, f, dir, it, look, X, Y, still) {   // still: a figure kept as a picture (other people): its effect does not move
  const s = job && h3Sheet(body, job, clip, false); if (!s) return false;
  const B = h3Box(clip), C = B.w, H = B.h, R = capeRare(it), fx = R && R.fx, key = body + '/' + job + '/' + clip, st = capeStrip(key, s, dir, capeHex(it, look), H, R && R.hem, C), a0 = g.globalAlpha;
  if (fx && fx[0] === 'see') g.globalAlpha = a0 * fx[1];
  if (st) g.drawImage(st, f * C, 0, C, H, X, Y, C, H); else g.drawImage(s, f * C, dir * H, C, H, X, Y, C, H);
  g.globalAlpha = a0;
  const put = (part, al, dx, dy) => { const o = al > .02 && capeFxStrip(key, s, dir, fx[1], H, C, part); if (o) { g.globalAlpha = a0 * al; g.drawImage(o, f * C, 0, C, H, X + dx, Y + dy, C, H); } };
  if (fx && fx[0] === 'glow') { const b = still ? .75 : .7 + .2 * Math.sin(GT * 2.3) + .1 * Math.sin(GT * 7.1); put('hem', b, 0, 0); for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) put('hem', b * .3, dx, dy); }
  if (fx && fx[0] === 'stars') for (const part of [0, 1]) put(part, still ? .8 : Math.max(0, Math.sin(GT * 1.7 + part * Math.PI)), 0, 0);
  g.globalAlpha = a0;
  return true;
}
/* a rare-coloured piece's backpack icon in its colours, once the atlas is there (src/mattint.js) */
function rareIconUrl(r, it) {
  const R = capeRare(it); if (!R || !r) return null; const key = 'rare|' + r.join(',') + '|' + R.id; let u = MT.icons.get(key); if (u) return u;
  if (!MT.atlas) { mtLoadAtlas(); return null; }
  const c = document.createElement('canvas'); c.width = r[2]; c.height = r[3]; const g = c.getContext('2d'); g.drawImage(MT.atlas, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
  try { const d = g.getImageData(0, 0, r[2], r[3]), a = d.data; capeTintPixels(a, R.hex, R.hem, R.hem && capeHem(a, r[2], r[3], 6)); capeShow(a, r[2], R, 2); g.putImageData(d, 0, 0); u = c.toDataURL(); } catch (_) { return null; }
  if (MT.icons.size > 400) MT.icons.delete(MT.icons.keys().next().value); MT.icons.set(key, u); return u;
}
/* an effect as a still picture, for icons and the paper doll; size: the side of one spark */
function capeShow(a, w, R, size) {
  const fx = R.fx; if (!fx || fx[0] === 'glow') return;
  const col = fx[0] === 'stars' ? [1, 3, 5].map(i => parseInt(fx[1].slice(i, i + 2), 16)) : null;
  for (let i = 0, p = 0; i < a.length; i += 4, p++) { if (!a[i + 3]) continue; if (!col) a[i + 3] *= fx[1]; else { const x = (p % w) / size | 0, y = (p / w | 0) / size | 0; if (capeSpark(x, y, 0) || capeSpark(x, y, 1)) for (let q = 0; q < 3; q++) a[i + q] = col[q]; } }
}
globalThis.__CAPE = { CAPE, job: capeJob, hex: capeHex, tint: capeTintPixels };
