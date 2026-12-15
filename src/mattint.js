/* ================= MATERIAL TINT (GM equipment Stage 2, GM-003): gear art takes the colour of its material =================
   A valorite plate chest is blue, a golden war axe gold, spined leather green: on the backpack and paper-doll icons, on the worn
   3D sprite (player and NPCs) and on every overlay (helmet, gorget, belt, shield, weapon). No per-material sheets and no new art:
   the mask is derived from the pixels themselves (docs/art/EQUIPMENT_MATERIAL_MASKS.md).
     · metal channel ("grey"): low-saturation pixels (rendered steel, mail, rivets, blades); a metal item's material lands here,
       and on studded leather the studs' metal (it.sec);
     · organic channel ("warm"): brown, warm, not-too-light pixels (leather, hide, wood); a hide or wood item's material lands here.
   Skin is saturated and light, so neither channel takes it; the darkest pixels (outlines, deep shade) are left alone. The recolour
   keeps the painted light and shade: the channel's mean brightness takes the material colour exactly, lighter pixels go towards
   white, darker ones towards black. Default materials (iron, regular leather, pine) keep the art exactly as approved; fixed
   materials (cloth, bone, dragon scale) are not tinted here. Colours come from the material tables (SF.METAL, EQ.HIDES, SF.WOOD
   via EQ.matColor), so crafting, the GM menu and the art always agree.
   Caches: icons (one data URL per tile × material) and sprite strips (one canvas per sheet × clip × direction × material,
   bounded by pixel count, least recently used out). NPC strips are built at most MT.PER_FRAME per frame; the player's never wait.
   ?mattint=0 turns the world-sprite tint off (the icons too). */
const MT = { strips: new Map(), px: 0, MAXPX: 12e6, frame: -1, built: 0, PER_FRAME: 2, icons: new Map(), atlas: null, atlasLoading: false, broken: false,
  off: (() => { try { return new URLSearchParams(location.search).get('mattint') === '0'; } catch (_) { return false; } })() };
const MT_DEFAULT = { iron: 1, regular: 1, pine: 1 };
/* the tint an item's art takes: { g: metal hex | null, w: organic hex | null, key } or null when the art already shows it */
function matTintSpec(it) {
  if (!it || MT.off) return null; const d = SF.ITEMS[it.id]; if (!d || d.fixedMat || !(d.slot || d.wpn || SF.WEAPONS[it.id] || d.tintable)) return null;   // worn gear only: ores, ingots and boards already have their own coloured tiles
  const m = SF.matOf(it), hex = mm => mm && !MT_DEFAULT[mm] ? EQ.matColor(mm) : null;
  let kind = d.prim; if (kind !== 'metal' && kind !== 'hide' && kind !== 'wood') kind = m && SF.METAL[m] ? 'metal' : m && SF.WOOD[m] ? 'wood' : m && EQ.HIDES[m] ? 'hide' : null;
  if (!kind) return null;
  const ok = mm => kind === 'metal' ? !!SF.METAL[mm] : kind === 'wood' ? !!SF.WOOD[mm] : !!EQ.HIDES[mm];
  const p = m && ok(m) ? hex(m) : null, s = d.sec === 'metal' && it.sec && SF.METAL[it.sec] ? hex(it.sec) : null;
  const g = kind === 'metal' ? p : s, w = kind === 'metal' ? null : p;
  return g || w ? { g, w, key: (g || '') + (w || '') } : null;
}
const mtRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/* recolour an RGBA buffer in place (pure; tests call it through __MATTINT) */
function matTintPixels(a, spec) {
  const soft = c => { const l = .299 * c[0] + .587 * c[1] + .114 * c[2]; return c.map(v => v + (l - v) * .2); }, G = spec.g && soft(mtRgb(spec.g)), W = spec.w && mtRgb(spec.w), n = a.length, wg = new Float32Array(n >> 2), ww = new Float32Array(n >> 2);
  let sg = 0, ng = 0, sw = 0, nw = 0;
  for (let i = 0, p = 0; i < n; i += 4, p++) {
    if (!a[i + 3]) continue; const R = a[i], Gc = a[i + 1], B = a[i + 2], mx = Math.max(R, Gc, B), mn = Math.min(R, Gc, B), sat = (mx - mn) / 255, L = .299 * R + .587 * Gc + .114 * B;
    const dark = Math.min(1, Math.max(0, (L - 28) / 20));
    if (G) { const k = Math.min(1, Math.max(0, (.16 - sat) / .08)) * dark; if (k > 0) { wg[p] = k; sg += L * k; ng += k; } }
    if (W && R >= Gc && Gc >= B * .85) { const k = Math.min(1, Math.max(0, (sat - .05) / .05)) * Math.min(1, Math.max(0, (150 - L) / 30)) * Math.min(1, Math.max(0, (L - 20) / 15)); if (k > 0) { ww[p] = k; sw += L * k; nw += k; } }
  }
  const mg = ng ? sg / ng : 128, mw = nw ? sw / nw : 128, tone = (c, t) => { t = Math.max(.12, 1 + (t - 1) * 1.45); return t > 1 ? c + (255 - c) * Math.min(1, (t - 1) * .6) : c * t; };   // v0.121: shading stretched 1.45x so a tinted metal keeps its form, not a flat fill
  for (let i = 0, p = 0; i < n; i += 4, p++) {
    let kg = wg[p] * .88, kw = ww[p]; if (!kg && !kw) continue;   // 12% of the painted steel stays through, with its speculars if (kg + kw > 1) { const s = kg + kw; kg /= s; kw /= s; }
    const R = a[i], Gc = a[i + 1], B = a[i + 2], L = .299 * R + .587 * Gc + .114 * B, f = 1 - kg - kw, tg = L / mg, tw = L / mw;
    a[i] = R * f + (kg ? tone(G[0], tg) * kg : 0) + (kw ? tone(W[0], tw) * kw : 0);
    a[i + 1] = Gc * f + (kg ? tone(G[1], tg) * kg : 0) + (kw ? tone(W[1], tw) * kw : 0);
    a[i + 2] = B * f + (kg ? tone(G[2], tg) * kg : 0) + (kw ? tone(W[2], tw) * kw : 0);
  }
  return a;
}
/* one direction row of a 3D sheet, recoloured for a material; null while it cannot be built this frame (draw the plain sheet) */
function matStrip(sheetKey, im, dir, spec, force) {
  if (!spec || !im || MT.broken) return null; const k = sheetKey + '/' + dir + '/' + spec.key; let s = MT.strips.get(k);
  if (s) { MT.strips.delete(k); MT.strips.set(k, s); return s; }
  if (!force) { const fr = typeof NPM !== 'undefined' ? NPM.frame : 0; if (MT.frame !== fr) { MT.frame = fr; MT.built = 0; } if (MT.built >= MT.PER_FRAME) return null; MT.built++; }
  const C = HERO3D.cell[0], w = im.width; s = document.createElement('canvas'); s.width = w; s.height = C; const g = s.getContext('2d');
  g.drawImage(im, 0, dir * C, w, C, 0, 0, w, C);
  if (!spec.plain) try { const d = g.getImageData(0, 0, w, C); matTintPixels(d.data, spec); g.putImageData(d, 0, 0); } catch (_) { MT.broken = true; return null; }   // a tainted canvas (file://): plain art from now on
  MT.strips.set(k, s); MT.px += w * C;
  while (MT.px > MT.MAXPX && MT.strips.size > 1) { const [k0, s0] = MT.strips.entries().next().value; MT.strips.delete(k0); MT.px -= s0.width * s0.height; }
  return s;
}
/* draw one overlay frame (helmet, gorget, belt, shield, weapon) in its item's material */
/* performance pass: an untinted overlay is drawn from a plain copy of its direction row too (same LRU as the tinted strips). Drawn
   straight from the sheet image, every frame paid for the browser decoding the whole sheet again once many sheets were loaded. */
const MT_PLAIN = { key: 'plain', plain: true };
function matOver(g, body, job, clip, f, dir, it, X, Y, force) {
  const s = job && h3Sheet(body, job, clip, false); if (!s) return;
  const gr = typeof WGRIP !== 'undefined' && WGRIP[body] && WGRIP[body][job] && WGRIP[body][job][clip];   // weapon sheets rendered off the hand: the fitted shift per direction and frame (src/weapon-grip.js)
  if (gr) { const k = (dir * ((HERO3D.clips[clip] || { n: 1 }).n) + f) * 2; X += gr.charCodeAt(k) - 60; Y += gr.charCodeAt(k + 1) - 60; }
  const C = HERO3D.cell[0], st = matStrip(body + '/' + job + '/' + clip, s, dir, matTintSpec(it) || (MT.off ? null : MT_PLAIN), force);
  if (st) g.drawImage(st, f * C, 0, C, C, X, Y, C, C); else g.drawImage(s, f * C, dir * C, C, C, X, Y, C, C);
}
/* backpack and paper-doll icons: the painted tile recoloured; null until the atlas is decoded (the caller keeps the plain tile) */
function matIconUrl(r, spec) {
  if (!spec || !r) return null; const key = r.join(',') + '|' + spec.key; let u = MT.icons.get(key); if (u) return u;
  if (!MT.atlas) { mtLoadAtlas(); return null; }
  const c = document.createElement('canvas'); c.width = r[2]; c.height = r[3]; const g = c.getContext('2d'); g.drawImage(MT.atlas, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
  try { const d = g.getImageData(0, 0, r[2], r[3]); matTintPixels(d.data, spec); g.putImageData(d, 0, 0); u = c.toDataURL(); } catch (_) { return null; }
  if (MT.icons.size > 400) MT.icons.delete(MT.icons.keys().next().value); MT.icons.set(key, u); return u;
}
function mtLoadAtlas() {
  if (MT.atlasLoading || typeof BAG_ICONS === 'undefined') return; MT.atlasLoading = true; const im = new Image();
  im.onload = () => { MT.atlas = im; if (typeof renderEqWin === 'function' && SETTINGS.eqOpen) renderEqWin(true); if (typeof renderPanel === 'function' && typeof PANEL !== 'undefined' && PANEL) renderPanel(); };
  im.src = BAG_ICONS.src;
}
if (!MT.off) mtLoadAtlas();
MT.rect = typeof BAG_ICONS !== "undefined" ? BAG_ICONS.rect.plate : null;   // (tests)
globalThis.__MATTINT = { MT, spec: matTintSpec, pixels: matTintPixels, strip: matStrip, iconUrl: matIconUrl, bagIcon: (it, s) => bagIcon(it, s), sheet: h3Sheet };
