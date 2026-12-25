/* ================= DAYLIGHT: the light of the world as it is drawn (docs/art/DAYLIGHT.md) =================
   Options → Light: Full (this file, the default) or Simple (the older flat overlay in src/living.js drawLight, for a slow phone).
   Only the picture. How dark it is still comes from SIM.lightAt through lightNow() and nightLook() (Night Sight, dungeons, Options →
   Nights), so creatures' senses, hiding and the server see exactly the light they always did.
     · the scene is multiplied by a small light map (1/DL_Q of the back buffer): the hour's own colour, the mood of the place, and a warm
       pool on the ground round every lamp, fire, lit window and spell. Multiplying keeps the contrast the old overlay washed out;
     · lamp heads and flames bloom and flicker softly (not under Reduced effects or the system's reduced motion);
     · windows light up at dusk house by house and go out as people go to bed; a lamp indoors no longer shines through the roof;
     · buildings and everybody on foot cast soft shadows that are long at dawn and dusk and short at noon;
     · a thin mist drifts over the ground in the morning, thicker by water, in woods and on the marsh.
   Hooks: drawLight (living.js) → draw; drawEnt0 → shadow; drawPiece → pane; render → ground. This file sits after src/living.js. */
const DL_Q = 4;
const DAYL = (() => {
  let forced = null; try { const q = new URLSearchParams(location.search).get('light'); if (q === 'full' || q === 'simple') forced = q; } catch (e) { }
  const mode = () => forced || (SETTINGS.light === 'simple' ? 'simple' : 'full'), full = () => mode() === 'full';
  const calmMq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion:reduce)') : null, calm = () => SETTINGS.fx === 'reduced' || !!(calmMq && calmMq.matches);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /* ---- a slow device sheds the extras by itself: when frames stay under about 40 a second for three seconds, first the mist goes, then
     the long shadows and the day's tint. What is left costs about what the older light cost (lamps, windows, dawn and dusk all stay). It
     stays shed until the page is opened again or Light is chosen anew. Automated browsers keep everything (the same picture every run) ---- */
  const G = { off: 0, ms: 16, t: 0 };
  function pace(dt) { if (!(dt > 2 && dt < 250) || !detlPhone()) return; G.ms += (dt - G.ms) * .03; G.t += dt; if (G.ms < 25) G.t = 0; else if (G.t > 3000 && detlMode() !== 'full') { if (!detlStep(1)) { if (G.off < 2) G.off++; else detlStep(2); } G.t = 0; G.ms = 16; } }   // src/detail.js: a coarser screen canvas first, and last of all
  let paceAt = 0;

  /* ---- the hour's colour: what is left of white light where it is fully "dark" (0..1 a channel) ---- */
  const HUES = [[0, [.075, .135, .29]], [4.4, [.075, .135, .29]], [5.3, [.36, .24, .52]], [6, [.95, .44, .34]], [6.8, [1, .62, .26]], [8, [1, .9, .7]], [16.4, [1, .88, .62]],
    [17.4, [1, .43, .15]], [18.4, [.94, .27, .16]], [19.3, [.36, .25, .45]], [20.4, [.075, .135, .29]], [24, [.075, .135, .29]]];
  function hue(h) { let i = 0; while (i < HUES.length - 2 && h >= HUES[i + 1][0]) i++; const a = HUES[i], b = HUES[i + 1], s = smooth((h - a[0]) / (b[0] - a[0])); return a[1].map((v, j) => v + (b[1][j] - v) * s); }

  /* ---- the mood of a place: a slight tint by day and night, and how readily mist gathers there ---- */
  const MOOD = { town: [1, .988, .955, .35], woods: [.95, 1, .945, .8], pine: [.94, .995, .97, .8], marsh: [.945, 1, .94, 1], fields: [1, .996, .95, .6], ridge: [.955, .98, 1, .45], ash: [1, .95, .9, .25],
    grave: [.92, .945, 1, .9], south: [1, .98, .925, .3], sea: [.97, 1, 1, .5],
    bell: [.86, 1, .98, 0], hollowdeep: [.84, 1, .95, 0], liarskeep: [.97, .9, 1, 0], giltmaw: [1, .95, .8, 0], sorrowstone: [.88, .95, 1, 0], wyrmhold: [1, .87, .84, 0] };
  const ZMOOD = { pine: 'pine', silt: 'marsh', mirefen: 'marsh', ford: 'marsh', ashfen: 'ash', camp: 'ash', ridge: 'ridge', greyspine: 'ridge', abgrave: 'grave', bellruin: 'grave', sea: 'sea', wreck: 'sea', woods: 'woods', mglen: 'woods', quay: 'town', abeerdoom: 'town', safe: 'fields', homes: 'fields', reach: 'south' };
  const M = { cur: null, want: [1, 1, 1, 0], at: -9, x: 0, y: 0, dun: false, last: 0 };
  function moodAt(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y), lv = levelOf(tx, ty); if (lv) return MOOD[lv.dg] || MOOD.bell;
    const z = zoneAt(tx, ty) || '', m = (MOOD[ZMOOD[z]] || (/^cem_/.test(z) ? MOOD.grave : protAt(tx, ty) ? MOOD.town : ty > 1100 ? MOOD.south : MOOD.fields)).slice();
    let tr = 0, wa = 0; for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) { const t = tAt(tx + dx, ty + dy); if (t === T.TR) tr++; else if (t === T.WA || t === T.SH || t === T.RB || t === T.MR) wa++; }
    const w = clamp(tr / 30, 0, 1); for (let j = 0; j < 4; j++) m[j] += (MOOD.woods[j] - m[j]) * w * (z === 'abeerdoom' ? .4 : .8); m[3] = clamp(m[3] + wa / 169 * 1.6, 0, 1); return m;
  }
  function mood(inDun) {
    const now = performance.now(), jump = Math.hypot(P.x - M.x, P.y - M.y);
    if (!M.cur || jump > 3 || now - M.at > 3000) { M.want = moodAt(P.x, P.y); if (!M.cur || jump > 20 || M.dun !== inDun) M.cur = M.want.slice(); M.at = now; M.x = P.x; M.y = P.y; M.dun = inDun; }
    const k = clamp((now - M.last) / 1800, 0, 1); M.last = now; for (let j = 0; j < 4; j++) M.cur[j] += (M.want[j] - M.cur[j]) * k; return M.cur;
  }

  /* ---- soft round shapes, drawn once per colour and scaled ---- */
  const TINT = { lamp: [255, 184, 100], fire: [255, 150, 70], window: [255, 172, 88], bolt: [190, 220, 255], magic: [178, 150, 255], wisp: [255, 150, 74], fungus: [92, 226, 190], eye: [214, 224, 255] }; Object.assign(TINT, DMOOD.TINT);   // each dungeon's own flame (src/dungeonmood.js)
  const SPR = new Map();
  function spr(kind) {
    let c = SPR.get(kind); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48), t = TINT[kind] || TINT.lamp;
    for (let i = 0; i <= 10; i++) { const r = i / 10, f = Math.pow(1 - r * r, 1.35), w = Math.pow(1 - r, 2) * .3; gr.addColorStop(r, `rgba(${t.map(v => Math.round(v + (255 - v) * w)).join(',')},${f.toFixed(3)})`); }
    g.fillStyle = gr; g.fillRect(0, 0, 96, 96); SPR.set(kind, c); return c;
  }
  const flick = (kind, ph) => { if (kind[0] === 'd' && kind[2] === '_') return DMOOD.flick(kind, ph); const a = kind === 'fire' ? .11 : kind === 'lamp' ? .055 : 0; return a && !calm() ? 1 - a + a * (.5 * Math.sin(GT * 8.3 + ph) + .3 * Math.sin(GT * 15.7 + ph * 2.3) + .2 * Math.sin(GT * 2.9 + ph * 1.7)) : 1; };

  /* ---- fixed lamps: which building each hangs in, and where its flame is drawn (looked up once) ---- */
  /* does a building nearer the camera stand between us and a flame `up` px above (x, y)? A step of one tile towards the camera on both axes is 32 px down the screen */
  function hidden(x, y, up) { for (let t = .5; t <= 7; t += .5) { const b = insideBuild(x + t, y + t); if (b && up + 32 * t < (b.storey ? 9 : 4.6) * HPX * .8) return true; } return false; }
  function lampFacts(l) {
    l._dlK = KBUILD.length; const x = l.x + .5, y = l.y + .5; l._dlIn = insideBuild(x, y); l._dlHead = null;
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1; tx++) for (const p of PIECES.get(ty * W + tx) || []) { const s = ENV_SPR[p.id]; if (!s || p.draw || !/lantern|brazier|torch|candle|cresset|ghostlamp/.test(p.id)) continue;
      const d = Math.hypot(p.x - x, p.y - y); if (d < 1.3 && (!l._dlHead || d < l._dlHead[3])) l._dlHead = [p.x, p.y, p.id === 'lantern_wall_lit' ? (p.h || 0) * HPX + s[6] * .4 : (p.h || 0) * HPX + s[6] * .8, d]; }
    if (l.up) l._dlHead = [x, y, l.up, 0];   // a light that says how high its flame hangs (the street lamps, src/streetlife.js)
    const lv = levelOf(Math.floor(l.x), Math.floor(l.y));
    if (tAt(Math.floor(l.x), Math.floor(l.y)) === T.LP) { const id = lv ? DUN_LAMP[lv.dg] || 'hd_lantern' : 'lantern_post', s = ENV_SPR[id]; if (s) l._dlHead = [Math.floor(l.x) + .5, Math.floor(l.y) + .5, s[6] * (id === 'hd_lantern' ? .56 : .82), 0]; }   // underground every dungeon has a lamp of its own (src/hollowdeep.js); the mine's hangs half way up its post
    l._dlHid = l._dlHead ? hidden(l._dlHead[0], l._dlHead[1], l._dlHead[2]) : hidden(x, y, 20);
    l._dlKind = l.kind || (lv && lv.zone === 'hd3' && l.r === 3 ? 'fungus' : DMOOD.kind(l, lv) || 'lamp');
  }

  /* ---- windows: the glass of each window sprite, found once from its own pixels, filled with lamplight ---- */
  const PANE = new Map(), isWin = id => /^wall_.*_window_[xz]/.test(id) && !/abtomb/.test(id);
  /* mortar between dark stones can look like glass: a small patch away from the panes goes dark again */
  function paneSpecks(a, w, h) {
    const seen = new Uint8Array(w * h), all = []; let gone = 0;
    for (let k = 0; k < w * h; k++) { if (seen[k] || !a[k * 4 + 3]) continue; const q = [k]; seen[k] = 1;
      for (let i = 0; i < q.length; i++) { const x = q[i] % w, y = (q[i] - x) / w; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, n = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[n] && a[n * 4 + 3]) { seen[n] = 1; q.push(n); } } }
      all.push(q); }
    const big = Math.max(0, ...all.map(q => q.length)); for (const q of all) if (q.length < Math.max(6, big * .4)) { gone += q.length; for (const n of q) a[n * 4 + 3] = 0; }
    return gone;
  }
  function paneOf(id) {
    let c = PANE.get(id); if (c !== undefined) return c; const s = ENV_SPR[id], im = s && ENVI[s[0]]; if (!s || !im || !(im.naturalWidth || im.width)) return null; c = null;
    try {
      const w = s[3], h = s[4]; c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
      if (s[7]) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(im, s[1], s[2], w, h, 0, 0, w, h); g.setTransform(1, 0, 0, 1, 0, 0);
      const d = g.getImageData(0, 0, w, h), a = d.data, x0 = Math.floor(w * .3), x1 = Math.ceil(w * .72), y0 = Math.floor(h * .27), y1 = Math.ceil(h * .62), dark = /abgrey/.test(id); let n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, r = a[i], gg = a[i + 1], b = a[i + 2];
        const glass = x >= x0 && x < x1 && y >= y0 && y < y1 && (a[i + 3] < 40 || (dark ? r + gg + b < 150 : b > r + 5 && b >= gg - 1 && r + gg + b < 330));
        if (glass) { const k = (y - y0) / (y1 - y0); a[i] = 255; a[i + 1] = 206 - 46 * k; a[i + 2] = 118 - 50 * k; a[i + 3] = 235; n++; } else a[i + 3] = 0; }
      n -= paneSpecks(a, w, h);
      g.clearRect(0, 0, w, h); if (n > 12) g.putImageData(d, 0, 0); else c = null;
    } catch (e) { c = null; }
    PANE.set(id, c); return c;
  }
  /* how lit a house's window is at an hour: each house has its own bedtime and rising time, and a few rooms stay dark */
  const LATE = /inn|tavern|guard|temple|castle|keep/i;
  function windowLit(p, h) {
    if (p._dlW === undefined) { const b = p.grp && (p.grp.main || p.grp), a = hash(Math.floor(b ? b.x : p.x) + 7, Math.floor(b ? b.y : p.y) + 3), c = hash(Math.floor(p.x * 2) + 31, Math.floor(p.y * 2) + (p.up ? 97 : 5));
      p._dlW = !isWin(p.id) || !b ? 0 : (c >>> 3) % 9 === 0 ? 0 : { on: 17.4 + (a % 100) / 90 + (c % 50) / 100, off: LATE.test(b.role || b.n || '') ? 29.5 : 22 + ((a >>> 4) % 100) / 32 + (c % 50) / 100, up: 4.9 + ((a >>> 6) % 100) / 80 }; }
    const w = p._dlW; if (!w) return 0; const t = h < 12 ? h + 24 : h;
    return Math.max(smooth((t - w.on) / .12) * (1 - smooth((t - w.off) / .12)), smooth((h - w.up) / .12) * (1 - smooth((h - 7.1) / .5)));
  }
  let panes = [];
  function pane(g, p, alpha) {
    if (p._dlW === 0 || F.simple || F.dun || F.dark < .06) return; const v = windowLit(p, F.h); if (v < .02) return; const c = paneOf(p.id); if (!c) return;
    const s = ENV_SPR[p.id], a = g.globalAlpha; g.globalAlpha = a * v * clamp(F.dark * 2.4, .3, 1) * (alpha === undefined ? 1 : alpha);
    g.drawImage(c, Math.round(SX(p.x, p.y) - s[5]), Math.round(SY(p.x, p.y) - (p.h || 0) * HPX - s[6])); g.globalAlpha = a;
    if (alpha > .5 && (p.near || F.here === (p.grp.main || p.grp))) panes.push(p, v);   // a far wall's window lies behind the roof
  }

  /* ---- the sun: how long and how deep shadows are. They fall to the lower right, as the shadows painted into the trees and props do ---- */
  const F = { h: 12, dark: 0, dun: false, simple: true, sun: 0, len: 1, sx: 1, sy: 0 };
  function frame(inDun) {
    if (!navigator.webdriver) { const t = performance.now(); pace(t - paceAt); paceAt = t; }
    F.simple = !full(); F.dun = !!inDun; F.h = hourOfDay(); F.dark = lightNow().dark; panes.length = 0; if (F.simple) return; F.here = VIEW ? VIEW.host : insideBuild(P.x, P.y);
    const h = F.h, w = typeof WX !== 'undefined' && WX.here ? WX.here.i * (WX.here.kind === 'snow' ? .6 : .8) : 0, day = smooth((h - 5.7) / 1.1) * (1 - smooth((h - 17.9) / 1.1)), noon = 1 - Math.min(1, Math.abs(h - 12) / 6.2);
    F.sun = day * (1 - w); F.len = .55 + 1.9 * Math.pow(1 - noon, 1.6); if (!F.sun) F.len = 1;
    const a = (h - 12) / 6 * .3; F.sx = Math.cos(a); F.sy = Math.sin(a);   // a world direction, east by default: it swings a little from morning to evening
    F.moon = (1 - day) * .4 * (1 - w); F.sh = Math.max(F.sun, F.moon);
  }
  /* buildings' shadows on the ground: one path for all of them (so two shadows never add up), filled three times for a soft edge */
  function ground(g, v) {
    if (G.off > 1 || F.simple || F.dun || v.st || F.sh < .05) return; g.save(); g.fillStyle = `rgba(14,18,44,${(.125 * F.sh).toFixed(3)})`;
    const list = []; for (const b of KBUILD) { const X = SX(b.x + b.w / 2, b.y + b.h / 2) - v.x, Y = SY(b.x + b.w / 2, b.y + b.h / 2) - v.y, R = (b.w + b.h) * 32 + 260; if (X > -R && Y > -R && X < v.w + R && Y < v.h + R) list.push(b); }
    for (let k = 0; k < 3 && list.length; k++) { g.beginPath();
      for (const b of list) { const L = ((b.main || b).storey ? 3.6 : 2.1) * F.len * (.8 + k * .18), dx = L * F.sx, dy = L * F.sy, x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h;
        const pts = dy >= 0 ? [[x0, y0], [x1, y0], [x1 + dx, y0 + dy], [x1 + dx, y1 + dy], [x0 + dx, y1 + dy], [x0, y1]] : [[x0, y0], [x0 + dx, y0 + dy], [x1 + dx, y0 + dy], [x1 + dx, y1 + dy], [x1, y1], [x0, y1]];
        pts.forEach((q, i) => { const X = SX(q[0], q[1]), Y = SY(q[0], q[1]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); }
      g.fill(); }
    g.restore();
  }
  /* somebody's shadow: the small dark patch under the feet, as always, and by sun or moon the long soft one beside it */
  /* the three soft ellipses are drawn once for each size and hour and copied: everybody in view has them, every frame */
  const SH = new Map();
  function shadow(g, x, y, big) {
    const long = !(G.off > 1 || F.simple || F.dun || F.sh < .05), L = 17 * big * F.len, dx = long ? Math.round((F.sx - F.sy) * L * 2) / 2 : 0, dy = long ? Math.round((F.sx + F.sy) * L) / 2 : 0, sh = long ? Math.round(F.sh * 50) / 50 : 0;
    const k = big + '|' + dx + '|' + dy + '|' + sh; let c = SH.get(k);
    if (!c) { if (SH.size > 80) SH.clear(); const n = Math.hypot(dx, dy) || 1, R = n * .95 + 6 * big, cs = dx / n, sn = dy / n, hx = long ? Math.hypot(R * cs, 5.5 * big * sn) : 0, hy = long ? Math.hypot(R * sn, 5.5 * big * cs) : 0, far = (h, d, m) => Math.ceil(Math.max(m, h + d * .8)) + 2;
      c = document.createElement('canvas'); c.ox = far(hx, -dx, 13 * big); c.oy = far(hy, -dy, 6 * big); c.width = c.ox + far(hx, dx, 13 * big + 1); c.height = c.oy + far(hy, dy, 6 * big); shadowNew(c.getContext('2d'), c.ox, c.oy, big, long, dx, dy, sh); SH.set(k, c); }
    npDraw.call(g, c, Math.round(x) - c.ox, Math.round(y) - c.oy);   // npDraw: a shadow is not part of a body's height for its name
  }
  function shadowNew(g, x, y, big, long, dx, dy, sh) {
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + 1, y, 13 * big, 6 * big, 0, 0, 7); g.fill(); if (!long) return;
    const a = Math.atan2(dy, dx), n = Math.hypot(dx, dy);
    g.fillStyle = `rgba(14,18,44,${(.15 * sh).toFixed(3)})`; g.beginPath(); g.ellipse(x + dx * .8, y + dy * .8, n * .95 + 6 * big, 5.5 * big, a, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + dx * .7, y + dy * .7, n * .75 + 4 * big, 4 * big, a, 0, 7); g.fill();
  }

  /* ---- morning mist: one soft tile that repeats, laid on the world and drifting with the air ---- */
  const MIST = { c: null, w: 192, h: 96 };
  function mistTile() {
    if (MIST.c) return MIST.c; const w = MIST.w, h = MIST.h, c = MIST.c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.fillStyle = 'rgba(226,232,240,.1)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { const X = r() * w, Y = r() * h, R = 27 + r() * 38, a = .07 + r() * .12; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(X + ox, Y + oy); g.scale(1, .42); const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, `rgba(226,232,240,${a})`); gr.addColorStop(.5, `rgba(226,232,240,${a * .5})`); gr.addColorStop(1, 'rgba(226,232,240,0)'); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); g.restore(); } }
    return c;
  }
  function mistLevel(h, damp) { const m = smooth((h - 4.2) / 1.5) * (1 - smooth((h - 7.4) / 1.8)), n = (h > 21 || h < 5 ? .22 : 0) * smooth((damp - .75) / .25); return Math.max(m, n) * damp; }
  /* the air over the ground: the gold of a low sun (grass and stone hold too little red to turn warm by multiplying alone) and the mist,
     put together small, at the light map's size, and laid over the scene in one go */
  let ac = null, ag = null;
  function air(LW, LH, camX, camY, h, low, a) {
    const eve = h > 12, w = Math.ceil(LW / DL_Q), hh = Math.ceil(LH / DL_Q); if (low < .05) low = 0; if (!low && a < .02) return;
    if (G.off) { if (low) { ctx.fillStyle = eve ? `rgba(255,110,58,${(.12 * low).toFixed(3)})` : `rgba(255,136,62,${(.11 * low).toFixed(3)})`; ctx.fillRect(0, 0, LW, LH); } return; }   // a slow device: the gold alone, flat
    if (!ac) { ac = document.createElement('canvas'); ag = ac.getContext('2d'); } if (ac.width !== w || ac.height !== hh) { ac.width = w; ac.height = hh; } const g = ag; g.globalAlpha = 1; g.clearRect(0, 0, w, hh);
    if (low) { const gr = g.createLinearGradient(0, 0, w, hh), c = eve ? [[118, 58, .24], [104, 58, .11]] : [[150, 66, .2], [126, 58, .11]]; gr.addColorStop(0, `rgba(255,${c[0][0]},${c[0][1]},${(c[0][2] * low).toFixed(3)})`); gr.addColorStop(.6, `rgba(255,${c[1][0]},${c[1][1]},${(c[1][2] * low).toFixed(3)})`); gr.addColorStop(1, `rgba(236,110,80,${(.05 * low).toFixed(3)})`); g.fillStyle = gr; g.fillRect(0, 0, w, hh); }
    if (a >= .02) { const c = mistTile(), tw = MIST.w, th = MIST.h, t = calm() ? 0 : GT, mod = (v, n) => ((v % n) + n) % n, x0 = -mod((camX - t * 7) / DL_Q, tw), y0 = -mod((camY + Math.sin(t * .05) * 30) / DL_Q, th); g.globalAlpha = a; for (let y = y0; y < hh; y += th) for (let x = x0; x < w; x += tw) g.drawImage(c, x, y); }
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(ac, 0, 0, w, hh, 0, 0, w * DL_Q, hh * DL_Q); ctx.restore();   // unsmoothed: so faint and slow a change shows no steps, and it costs far less
  }

  /* ---- the light map ---- */
  let mc = null, mg = null, hc = null, hg = null;
  function draw(LW, LH, camX, camY) {
    const L0 = lightNow(), L = nightLook(L0), inDun = !!L.dungeon, dk = L.dark, md = mood(inDun), h = F.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dk <= .02) {   // plain day: the place's own tint, no map
      const lo = 1 - Math.min(md[0], md[1], md[2]); if (lo > .015 && G.off < 2) { ctx.fillStyle = `rgba(${[0, 1, 2].map(j => Math.round(clamp((md[j] - 1 + lo) / lo, 0, 1) * 255)).join(',')},${lo.toFixed(3)})`; ctx.fillRect(0, 0, LW, LH); }   // a plain fill, not a multiply: a third of the cost, the same to the eye this faint
      return after(LW, LH, camX, camY, md, h, 0, 0);
    }
    const w = Math.ceil(LW / DL_Q), hh = Math.ceil(LH / DL_Q); if (!mc) { mc = document.createElement('canvas'); mg = mc.getContext('2d'); } if (mc.width !== w || mc.height !== hh) { mc.width = w; mc.height = hh; }
    const dm = inDun ? DMOOD.here() : null, tint = dm ? dm.tint : inDun ? [.16, .17, .26] : hue(h), lift = nightMode() === 'classic' ? 1 + .22 * dk : 1, amb = tint.map((v, j) => ((1 - dk) + dk * v) * md[j] * lift), rgb = (k, warm) => `rgb(${amb.map((v, j) => Math.round(clamp(v * k * (1 + warm[j]), 0, 1) * 255)).join(',')})`;
    const g = mg; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    const low = inDun ? 0 : clamp(1 - Math.min(Math.abs(h - 6.5), Math.abs(h - 18)) / 1.5, 0, 1);   // the sun near the horizon: warmer on its side of the view
    if (low > .02) { const gr = g.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, rgb(1 + .22 * low, [.08 * low, .05 * low, -.08 * low])); gr.addColorStop(1, rgb(1 + .06 * low, [-.09 * low, -.02 * low, .16 * low])); g.fillStyle = gr; } else g.fillStyle = rgb(1, [0, 0, 0]);
    if (dm) { const q = pxOf(P.x, P.y), cx = (q[0] - camX) / DL_Q, cy = (q[1] - 20 - camY) / DL_Q, R = Math.hypot(w, hh) * .6, b = DMOOD.pulse(dm), gr = g.createRadialGradient(cx, cy, R * .22, cx, cy, R);   // underground the dark closes in from the edges of the view
      gr.addColorStop(0, rgb(1, [.28 * b, 0, 0])); gr.addColorStop(1, rgb(1 - dm.edge, [.2 * b, 0, 0])); g.fillStyle = gr; }
    g.fillRect(0, 0, w, hh); if (dm) DMOOD.haze(dm, g, w, hh, camX, camY, DL_Q); g.globalCompositeOperation = 'screen';
    const heads = [], glow = [], here = F.here;
    const pool = (x, y, r, kind, a, flat, up) => { const q = pxOf(x, y), X = q[0] - camX, Y = q[1] - (up || 0) - camY, rx = r * HW * 1.62, ry = rx * (flat || .72); if (X < -rx || Y < -ry || X > LW + rx || Y > LH + ry) return false; g.globalAlpha = clamp(a, 0, 1); g.drawImage(spr(kind), (X - rx) / DL_Q, (Y - ry) / DL_Q, rx * 2 / DL_Q, ry * 2 / DL_Q); return true; };
    const base = clamp(dk * 1.35, 0, 1), eye = nightEye(nightSight()); pool(P.x, P.y, eye.r * .84, 'eye', eye.a * dk * .8, .8, 20);
    for (const l of LIGHTS) {
      const x = l.x + .5, y = l.y + .5, q = pxOf(x, y); if (Math.abs(q[0] - camX - LW / 2) > LW / 2 + 330 || Math.abs(q[1] - camY - LH / 2) > LH / 2 + 220) continue;
      if (l._dlK !== KBUILD.length) lampFacts(l); if (l._dlIn && l._dlIn !== here && !(l._dlIn.door && l._dlIn.door.open)) continue;   // indoors, under a roof: its windows show it
      const f = flick(l._dlKind, l.x * 3.1 + l.y * 1.7), hid = l._dlHid && !(l._dlIn && l._dlIn === here); if (pool(x, y, l.r * (.97 + .03 * f), l._dlKind, base * f * (hid ? .7 : 1), .72, 8) && !hid) { const hd = l._dlHead; heads.push(hd ? hd[0] : x, hd ? hd[1] : y, hd ? hd[2] : 20, l._dlKind, f); glow.push(x, y, l.r, l._dlKind, f); }
    }
    for (const s of STATIONS) if (s.camp) { const f = flick('fire', s.x); if (pool(s.x + .5, s.y + .5, 5.5, 'fire', base * f, .72, 8)) { heads.push(s.x + .5, s.y + .5, 14, 'fire', f); glow.push(s.x + .5, s.y + .5, 5.5, 'fire', f); } }
    if (!inDun && L0.dark > .25) for (const d of DOORS) if (d.axis === 'z') pool(d.x + .5, d.y + .5, 2.4, 'window', base * .8, .66, 8); else pool(d.x + .5, d.y + .5, 2.4, 'window', base * .8, .66, 8);
    if (dm) DMOOD.pools(dm, pool, glow, base);
    for (const l of frameLights(L0.dark, inDun, true)) { if (pool(l[0], l[1], l[2], l[3], base, .8, 20) && l[3] !== 'wisp') heads.push(l[0], l[1], 24, l[3], 1); }
    for (let i = 0; i < panes.length; i += 2) { const p = panes[i], v = panes[i + 1], z = /_z(_b)?$/.test(p.id), up = (p.h || 0) * HPX, wx = p.x + (z ? 0 : .5), wy = p.y + (z ? .5 : 0);
      pool(wx, wy, .8, 'window', base * v, 1.1, 50 + up); if (p.near) pool(wx + (z ? 1.1 : 0), wy + (z ? 0 : 1.1), 1.7, 'window', base * v * (up ? .25 : .55), .62, 0); }
    /* scaled up softly to half size first, then doubled plainly: so soft a map shows no steps, and the big multiply costs half as much */
    if (!hc) { hc = document.createElement('canvas'); hg = hc.getContext('2d', { alpha: false }); } if (hc.width !== w * 2 || hc.height !== hh * 2) { hc.width = w * 2; hc.height = hh * 2; } hg.imageSmoothingEnabled = true; hg.drawImage(mc, 0, 0, w * 2, hh * 2);
    if (dm) DMOOD.under(dm, ctx, LW, LH, camX, camY);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = false; ctx.drawImage(hc, 0, 0, w * 2, hh * 2, 0, 0, w * DL_Q, hh * DL_Q);
    ctx.restore(); after(LW, LH, camX, camY, md, h, dk, low);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gk = clamp(dk * .62, 0, .5);   // the bloom round each flame: small, so it costs little
    if (dk > .2) for (let i = 0; i < glow.length; i += 5) { const q = pxOf(glow[i], glow[i + 1]), R = glow[i + 2] * HW * .62, X = q[0] - camX, Y = q[1] - 4 - camY; if (X < -R || Y < -R || X > LW + R || Y > LH + R) continue; ctx.globalAlpha = gk * .46 * glow[i + 4]; ctx.drawImage(spr(glow[i + 3]), X - R, Y - R * .6, R * 2, R * 1.2); }   // warm light on the ground itself: grass alone would only turn a brighter green
    for (let i = 0; i < heads.length; i += 5) { const q = pxOf(heads[i], heads[i + 1]), X = q[0] - camX, Y = q[1] - heads[i + 2] - camY, k = heads[i + 3], R = (k === 'fire' ? 46 : k === 'fungus' ? 30 : 34) * heads[i + 4]; if (X < -R || Y < -R || X > LW + R || Y > LH + R) continue; ctx.globalAlpha = gk * heads[i + 4]; ctx.drawImage(spr(k), X - R, Y - R, R * 2, R * 2); }
    ctx.restore(); if (dm) DMOOD.over(dm, ctx, LW, LH, camX, camY);
  }
  function after(LW, LH, camX, camY, md, h, dk, low) {
    if (F.dun) return; const wet = typeof WX !== 'undefined' && WX.here && WX.here.kind !== 'cloud';   // rain, fog and snow have their own air (src/weather.js)
    air(LW, LH, camX, camY, h, low, VIEW || wet ? 0 : mistLevel(h, md[3]) * (1 - dk * .55) * (insideBuild(P.x, P.y) ? .5 : 1) * .8);
  }
  return { full, mode, frame, draw, shadow, pane, ground, F, moodAt, hue, mistLevel, windowLit, paneOf, G, pace, force: m => { forced = m; G.off = detlMode() === 'low' ? 2 : 0; G.t = 0; G.ms = 16; } };
})();
/* Options → Light (its button, ACT.optlight, is in src/weather.js with the other sky settings) */
function dlOptionRow(row, seg) { return detlOptionRow(row, seg) + row('Light', seg('optlight', DAYL.mode(), [['full', 'Full'], ['simple', 'Simple']]), 'Full: warm dawns and dusks, lit windows, lamplight on the ground, soft shadows and morning mist. Simple: the plain older light, for a slow phone. Only the picture changes.'); }
window.__DAYL = DAYL;
