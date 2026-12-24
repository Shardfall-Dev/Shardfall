/* ================= FIGURE SHEETS, CUT TO THEIR PAINT (phone memory pass, part 2, 2026-12-24) =================
   Everything people wear is a sheet of its own per clip: 8 facings by up to 12 frames of 128 px cells, 6 MB of pixels, about 90 % of them empty.
   A walk through Abeerdoom draws from more than a hundred. So a sheet is opened the first time something is drawn from it: the painted part of
   each facing goes onto one small canvas and the decoded picture is let go. Everything made from a sheet (dyed cloth, tinted metal, hair, capes,
   whole figures) keeps only that part too. Where the paint lies is measured beforehand (HERO3D.box, tools/art-pipeline/hero3d_boxes.py).

   figSheet  one sheet: the browser's picture until something is drawn from it, its cut facings afterwards (h3Sheet in src/game.js holds them)
   figSoon   the same in the background: the browser unpacks the picture off the main thread and keeps no copy of it
   figRow    where one facing of a sheet or strip lies: { c: canvas, oy: its top on it, cx, cy: place in the cell, cw, ch: size }, frames side by side
   figBlit   one frame, drawn as if the whole cell were drawn at X, Y
   figPx     one facing at full size as pixels, to be recoloured in place; figCut puts the painted part of it onto a canvas of its own
   Sheets nothing was drawn from for a while are closed past a budget: the picture is asked for again first (from the browser's own cache, not
   decoded), and only when it is there the canvas goes, so a closed sheet can always be opened at once. */
const FIG = { px: 0, own: 0, max: (() => { try { return matchMedia('(pointer:coarse)').matches ? 10e6 : 30e6; } catch (_) { return 10e6; } })(), idle: 20000, open: new Set(), ext: null, sc: null, stop: 0, done: 0, opened: 0, soon: 0, closed: 0, late: 0, q: [], busy: 0, rest: false, ms: 0 };
const FIG_CH = {}; 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.split('').forEach((c, i) => { FIG_CH[c] = i * 4; });
const figFrames = clip => (HERO3D.clips[clip] || { n: 1 }).n;
class FigSheet {
  constructor(body, job, clip) { this.k = body + '/' + job + '/' + clip; this.at = [body, job, clip]; this.clip = clip; this.rows = null; this.c = null; this.t = 0; this.bg = 0; this.ask(); }   // bg: 1 = being unpacked in the background, -1 = that failed, open it on the spot
  ask() { this.im = SF_ART.img(SF_ART.sheet(HERO3D.base, this.k)); }
  get ready() { return !!this.rows || (this.im.complete && this.im.naturalWidth > 0); }
  get complete() { return !!this.rows || this.im.complete; }
  get naturalWidth() { return this.rows || this.im.naturalWidth ? this.width : 0; }
  get width() { return figFrames(this.clip) * h3Box(this.clip).w; }
  get height() { return 8 * h3Box(this.clip).h; }
  get src() { return SF_ART.sheet(HERO3D.base, this.k); }
  boxes() {
    const [b, j, clip] = this.at, B = h3Box(clip), T = HERO3D.box && HERO3D.box[b] && HERO3D.box[b][j], i = HERO3D.have[b][j].indexOf(clip) * 32, q = [];
    for (let r = 0; r < 8; r++) { if (!T) { q.push([0, 0, B.w, B.h]); continue; } const v = [0, 1, 2, 3].map(n => FIG_CH[T[i + r * 4 + n]]); q.push([v[0], v[1], Math.min(B.w, v[2]), Math.min(B.h, v[3])]); }
    return q;
  }
  opened() {
    this.t = performance.now(); if (!this.rows) { this.cut(this.im); FIG.opened++; } return this.rows;
  }
  cut(im) {
    const B = h3Box(this.clip), n = figFrames(this.clip), bx = this.boxes(), c = document.createElement('canvas'); let w = 1, h = 0;
    const rows = bx.map(([x0, y0, x1, y1]) => { const r = { c, oy: h, cx: x0, cy: y0, cw: x1 - x0, ch: y1 - y0 }; h += r.ch; w = Math.max(w, r.cw * n); return r; });
    c.width = w; c.height = Math.max(1, h); const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    rows.forEach((r, d) => { if (r.cw && r.ch) for (let f = 0; f < n; f++) g.drawImage(im, f * B.w + r.cx, d * B.h + r.cy, r.cw, r.ch, f * r.cw, r.oy, r.cw, r.ch); });
    this.c = c; this.im = null; FIG.px += w * c.height; FIG.open.add(this); this.rows = rows;
  }
  close() { if (!this.rows) return; const c = this.c; FIG.px -= c.width * c.height; FIG.open.delete(this); FIG.closed++; this.rows = this.c = null; setTimeout(() => { c.width = c.height = 0; }, 0); }   // emptied after this frame's drawing: Safari frees a canvas late otherwise
}
/* what is waited for (now) goes first, up to six at a time; the rest one after another with a pause between, so it never costs a frame.
   What is only near is asked for again a second later, so its line stays short (must: it is not, your own clothes). A picture that has not
   arrived yet is unpacked when it does */
function figSoon(s, now, must) {
  if (s.rows || s.bg < 0) return; if (!s.ready) { if (!s.want) { s.want = true; s.im.addEventListener('load', () => { s.want = false; figSoon(s, now, must); }, { once: true }); } return; }
  if (s.bg) { const i = now && !s.now ? FIG.q.indexOf(s) : -1; if (i >= 0) { s.now = true; FIG.q.splice(i, 1); FIG.q.unshift(s); figNext(); } return; }
  if (!now && !must && FIG.q.length > 30) return; if (typeof createImageBitmap !== 'function') { s.bg = -1; return; }
  s.bg = 1; s.now = !!now; if (now) FIG.q.unshift(s); else FIG.q.push(s); figNext();
}
async function figNext() {
  const s = FIG.q[0]; if (!s || (s.now ? FIG.busy > 5 : FIG.busy > 0 || FIG.rest)) return; FIG.q.shift(); if (s.rows) { s.bg = 0; return figNext(); } FIG.busy++; if (s.now) figNext();
  try {
    const r = await fetch(s.src, { cache: 'force-cache' }); if (!r.ok) throw new Error(r.status); const bm = await createImageBitmap(await r.blob());
    while (!s.rows && FIG.ms > (s.now ? 30 : 8)) { await new Promise(ok => setTimeout(ok, 16)); FIG.ms = 0; }   // no more than a few a frame
    if (!s.rows && H3.img[s.k] === s) { if (bm.width !== s.width) throw new Error('size'); const t0 = s.t = performance.now(); s.cut(bm); FIG.ms += performance.now() - t0; FIG.soon++; } bm.close(); s.bg = 0;
  } catch (_) { s.bg = -1; }
  FIG.busy--; if (!s.now) { FIG.rest = true; setTimeout(() => { FIG.rest = false; figNext(); }, 90); } figNext();
}
/* once a second (h3Far, src/game.js) */
function figTidy(now) {
  let over = FIG.px - FIG.own - FIG.max; for (const s of FIG.open) if (s.im && now - s.t < FIG.idle) s.im = null;   // drawn from again before its picture came back: it stays
  if (over <= 0) return;
  for (const s of [...FIG.open].sort((a, b) => a.t - b.t)) {
    if (over <= 0 || now - s.t < FIG.idle) break; over -= s.c.width * s.c.height;
    if (!s.im) s.ask(); else if (s.im.complete && s.im.naturalWidth) s.close(); else if (s.im.complete) s.im = null;   // the picture did not come (the line is down): the canvas stays
  }
}
function figRow(src, clip, dir) {
  if (src instanceof FigSheet) return src.opened()[dir]; if (src.cut) return src.cut;
  const B = h3Box(clip); return { c: src, oy: src.height > B.h ? dir * B.h : 0, cx: 0, cy: 0, cw: B.w, ch: B.h };   // a whole sheet or a whole row (tests)
}
/* what has been drawn since FIG.ext was set to [Infinity, Infinity, -Infinity, -Infinity] */
function figSeen(x0, y0, x1, y1) { const e = FIG.ext; if (!e) return; if (x0 < e[0]) e[0] = x0; if (y0 < e[1]) e[1] = y0; if (x1 > e[2]) e[2] = x1; if (y1 > e[3]) e[3] = y1; }
function figBlit(g, src, clip, fr, dir, X, Y) {
  const r = figRow(src, clip, dir); if (!r.cw || !r.ch) return;
  g.drawImage(r.c, fr * r.cw, r.oy, r.cw, r.ch, X + r.cx, Y + r.cy, r.cw, r.ch); if (FIG.ext) figSeen(X + r.cx, Y + r.cy, X + r.cx + r.cw, Y + r.cy + r.ch);
}
/* a part (sx, sy, sw, sh) of one frame's cell, drawn at dx, dy: the sitting figure */
function figPart(g, r, fr, sx, sy, sw, sh, dx, dy, dw, dh) {
  const x0 = Math.max(sx, r.cx), y0 = Math.max(sy, r.cy), x1 = Math.min(sx + sw, r.cx + r.cw), y1 = Math.min(sy + sh, r.cy + r.ch); if (x1 <= x0 || y1 <= y0) return; const kx = dw / sw, ky = dh / sh;
  g.drawImage(r.c, fr * r.cw + x0 - r.cx, r.oy + y0 - r.cy, x1 - x0, y1 - y0, dx + (x0 - sx) * kx, dy + (y0 - sy) * ky, (x1 - x0) * kx, (y1 - y0) * ky);
}
/* FIG.stop: while another person's figure is being put together (n3FigureFrame, src/npc3d.js) this is when the drawn frame has given it enough time.
   Then the next recolouring is not begun: FIG_LATER is thrown, everything recoloured so far is kept, and the figure goes on from there next frame. */
const FIG_LATER = { later: true };
function figPx(src, clip, dir) {
  if (FIG.stop) { if (FIG.done && performance.now() > FIG.stop) throw FIG_LATER; FIG.done++; }   // always at least one, so it does get finished
  const B = h3Box(clip), n = figFrames(clip), w = B.w * n, r = figRow(src, clip, dir); if (!FIG.sc) FIG.sc = document.createElement('canvas');
  const c = FIG.sc; if (c.width < w || c.height < B.h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, B.h); }
  const g = c.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, w, B.h); if (r.cw && r.ch) for (let f = 0; f < n; f++) g.drawImage(r.c, f * r.cw, r.oy, r.cw, r.ch, f * B.w + r.cx, r.cy, r.cw, r.ch);
  return g.getImageData(0, 0, w, B.h);
}
/* d: what figPx gave, recoloured (never with paint where there was none); like: the sheet or strip it came from */
function figCut(d, like, clip, dir) {
  const B = h3Box(clip), n = figFrames(clip), r = figRow(like, clip, dir), c = document.createElement('canvas'); c.width = Math.max(1, r.cw * n); c.height = Math.max(1, r.ch);
  if (r.cw && r.ch) { const g = c.getContext('2d'); for (let f = 0; f < n; f++) g.putImageData(d, f * r.cw - f * B.w - r.cx, -r.cy, f * B.w + r.cx, r.cy, r.cw, r.ch); }
  c.cut = { c, oy: 0, cx: r.cx, cy: r.cy, cw: r.cw, ch: r.ch }; return c;
}
/* one facing at full size on a canvas of its own (tests) */
function figWhole(src, clip, dir) { const d = figPx(src, clip, dir), c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d').putImageData(d, 0, 0); return c; }
