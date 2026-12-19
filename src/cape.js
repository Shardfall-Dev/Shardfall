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
function capeTintPixels(a, hex) {
  const col = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); let t = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 128) { const l = .299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2]; if (l > 40) { t += l; n++; } }
  const ref = n ? t / n : 150;
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3]) continue; let k = (.299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2]) / ref; if (k > 1) k = 1 + (k - 1) * .6;
    for (let q = 0; q < 3; q++) { const v = col[q] * k; a[i + q] = v > 255 ? 255 : v; }
  }
  return a;
}
function capeStrip(key, im, dir, hex, H) {
  const k = key + '/' + dir + '/' + hex; let s = CAPE.strips.get(k); if (s) { CAPE.strips.delete(k); CAPE.strips.set(k, s); return s; }
  const w = im.width; s = document.createElement('canvas'); s.width = w; s.height = H; const g = s.getContext('2d');
  g.drawImage(im, 0, dir * H, w, H, 0, 0, w, H);
  try { const d = g.getImageData(0, 0, w, H); capeTintPixels(d.data, hex); g.putImageData(d, 0, 0); } catch (_) { return null; }   // a tainted canvas (file://): the grey sheet
  CAPE.strips.set(k, s); CAPE.px += w * H;
  while (CAPE.px > CAPE.MAXPX && CAPE.strips.size > 1) { const [k0, s0] = CAPE.strips.entries().next().value; CAPE.strips.delete(k0); CAPE.px -= s0.width * s0.height; }
  return s;
}
/* one frame of the cape in its colour, drawn at X, Y (the figure's top-left); nothing while its sheet is still loading */
function capeOver(g, body, job, clip, f, dir, it, look, X, Y) {
  const s = job && h3Sheet(body, job, clip, false); if (!s) return false;
  const B = h3Box(clip), C = B.w, H = B.h, st = capeStrip(body + '/' + job + '/' + clip, s, dir, capeHex(it, look), H);
  if (st) g.drawImage(st, f * C, 0, C, H, X, Y, C, H); else g.drawImage(s, f * C, dir * H, C, H, X, Y, C, H);
  return true;
}
globalThis.__CAPE = { CAPE, job: capeJob, hex: capeHex, tint: capeTintPixels };
