/* ================= DUNGEON MOOD: the light and the air of each dungeon as drawn (docs/art/DUNGEON_MOOD.md) =================
   Six dungeons, six kinds of dark. Until now they shared one blue-black dark and one warm lamp. Each now has
     · its own dark, deeper in colour and closing in further from the edges of the view with every level down;
     · its own flame: the colour its lamps throw and the way they waver;
     · a light of its own in the boss's hall, over the picture in the floor, seen from the hall's door;
     · its own air: sea mist and drips, dust in candlelight, glints on gold, grave mist and pale lights, embers.
   Only the picture, and only under Options → Light: Full (src/daylight.js, which calls in here). How dark a dungeon is for the rules
   (lightNow, creatures' senses, hiding, Night Sight, the server) is untouched, and nothing here has a tile, a collider or a save.
   What it costs: the dark and the lamps are the light map src/daylight.js already draws (a fill and its lamp pools, in other colours);
   the air is one soft layer the size of the view, or a few dozen small sprites. Hollowdeep, the heaviest dungeon to draw, has no air
   at all: it costs what it cost. A slow device sheds the air with the morning mist (DAYL.G.off, src/detail.js); Reduced effects and
   the system's reduced motion keep the colours and hold everything still. ?mood=old shows the dungeons as they were. */
const DMOOD = (() => {
  const off = /[?&]mood=old/.test(location.search);
  /* dark: what is left of white light in the dark, on the first level and on the last. edge: how much of it is lost at the far edge
     of the view, first level and last. lamp: its flame [r, g, b, waver]. heart: the boss hall's light [r, g, b, radius in m, strength].
     fog: [r, g, b, strength, drift x, drift y in px a second]. Some furnishings throw a light of their own (lit). */
  const K = {
    bell: { dark: [[.09, .21, .2], [.045, .17, .19]], edge: [.3, .55], lamp: [176, 232, 150, .05], heart: [70, 255, 196, 7, .8], fog: [150, 206, 190, .3, 7, 2],
      lit: { window: [84, 190, 255], font: [84, 190, 255] }, drips: 16 },
    liarskeep: { dark: [[.2, .11, .25], [.16, .055, .23]], edge: [.34, .58], lamp: [255, 170, 122, .09], heart: [196, 84, 255, 7, .8], fog: [150, 120, 190, .1, -3, 1],
      lit: { harpsi: [196, 120, 255] }, gutter: 1, motes: [26, 235, 220, 255, .5] },
    hollowdeep: { dark: [[.13, .17, .18], [.07, .155, .16]], edge: [.3, .55], heart: [92, 226, 190, 6.5, .6] },
    giltmaw: { dark: [[.25, .17, .06], [.27, .145, .03]], edge: [.34, .6], lamp: [255, 190, 64, .07], heart: [255, 196, 48, 7, .8], fog: [214, 168, 76, .13, 4, -1], glints: /_f_(coins|trail|plates|serpent)$/ },
    sorrowstone: { dark: [[.1, .14, .27], [.05, .095, .27]], edge: [.32, .6], lamp: [104, 160, 255, .03], heart: [170, 206, 255, 7, .7], fog: [190, 206, 236, .34, -5, 1.5],
      lit: { waxwall: [255, 184, 100], drape: [150, 202, 255], mourners: [150, 202, 255], loculi: [150, 202, 255] }, sparks: [14, 200, 226, 255, 9, 5.5, 4, .5] },
    wyrmhold: { dark: [[.36, .13, .105], [.4, .07, .05]], edge: [.36, .62], lamp: [255, 98, 36, .17], heart: [255, 34, 18, 8, .95], fog: [150, 26, 14, .11, 2, -5],
      lit: { skull: [255, 30, 18], reliquary: [255, 60, 30] }, sparks: [56, 255, 124, 44, 34, 3.2, 3.4, 1], beat: 1 },
  };
  const TINT = {}; for (const d in K) { const k = K[d]; if (k.lamp) TINT['dm_' + d] = k.lamp.slice(0, 3); TINT['dm_' + d + '_h'] = k.heart.slice(0, 3); for (const n in k.lit || {}) TINT['dm_' + d + '_' + n] = k.lit[n]; }
  const calmMq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion:reduce)') : null, calm = () => SETTINGS.fx === 'reduced' || !!(calmMq && calmMq.matches);
  const mod = (v, n) => ((v % n) + n) % n, mix = (a, b, t) => a.map((v, j) => v + (b[j] - v) * t), h01 = (a, b) => (hash(a, b) % 4096) / 4096;

  /* ---- where we are: the level, how deep it lies in its dungeon (0 the first level, 1 the last) and the boss hall's picture ---- */
  const C = { L: null, k: null };
  function here() {
    if (off) return null; const L = levelOf(Math.floor(P.x), Math.floor(P.y)); if (L === C.L) return C.k ? C : null; C.L = L; C.k = L && K[L.dg]; if (!C.k) return null;
    const all = LEVELS.filter(l => l.dg === L.dg), d = all.length > 1 ? all.indexOf(L) / (all.length - 1) : 1, k = C.k; C.dg = L.dg; C.d = d; C.tint = mix(k.dark[0], k.dark[1], d); C.edge = k.edge[0] + (k.edge[1] - k.edge[0]) * d;
    const F = (typeof DUNF !== 'undefined' && DUNF.lv[L.id]) || { floor: [] }, seal = typeof DUNF_KIT !== 'undefined' && DUNF_KIT[L.dg] ? '_f_' + DUNF_KIT[L.dg].seal : '\n';
    C.hearts = F.floor.filter(f => f[0].endsWith(seal)).map(f => [f[1], f[2]]); C.glints = k.glints ? F.floor.filter(f => k.glints.test(f[0])) : [];
    /* the stairs down breathe the colour of what lies below; Wyrmhold's channels glow where they run (never under Reduced gore: there they are dark water) */
    C.down = STAIRS.filter(t => levelOf(t.x, t.y) === L && tAt(t.x, t.y) === T.SD).map(t => [t.x + .5, t.y + .5]);
    C.runs = L.dg === 'wyrmhold' && typeof WHS !== 'undefined' ? WHS.channels.filter(c => c.zone === L.zone).map(c => [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2]) : [];
    return C;
  }
  /* a furnishing's or a lamp's light underground: the dungeon's own flame, or the piece's own colour */
  function kind(l, lv) { const k = !off && lv && K[lv.dg]; if (!k) return null; if (l.df && k.lit && k.lit[l.df]) return 'dm_' + lv.dg + '_' + l.df; return k.lamp ? 'dm_' + lv.dg : null; }
  /* how a dungeon's flames waver. Liar's Keep: every candle in the keep gutters at once now and then, as if something had passed */
  function flick(kd, ph) {
    const d = kd.split('_')[1], k = K[d], a = k && k.lamp && kd === 'dm_' + d ? k.lamp[3] : 0; if (!a || calm()) return 1;
    let f = 1 - a + a * (.5 * Math.sin(GT * 8.3 + ph) + .3 * Math.sin(GT * 15.7 + ph * 2.3) + .2 * Math.sin(GT * 2.9 + ph * 1.7));
    if (k.gutter) { const T = 23, c = Math.floor(GT / T), t = GT - c * T - 4 - h01(c, 77) * 12; if (t > 0 && t < 2.2) f *= 1 - .62 * Math.sin(Math.PI * t / 2.2) * (.75 + .25 * Math.sin(GT * 31 + ph)); }
    return f;
  }
  /* the beat of the Red Altar: two close strokes and a rest, on Wyrmhold's last two levels */
  const beat = () => { const t = mod(GT, 1.9); return Math.max(0, Math.sin(Math.PI * t / .26)) * (t < .26 ? 1 : 0) + Math.max(0, Math.sin(Math.PI * (t - .34) / .3)) * (t > .34 && t < .64 ? .7 : 0); };
  const pulse = m => m.k.beat && m.d > .6 && !calm() ? beat() * (m.d > .9 ? 1 : .45) : 0;
  /* the light in the boss's hall: a wide pool over the picture in its floor */
  function pools(m, pool, glow, base) {
    const h = m.k.heart, b = pulse(m), s = calm() ? 1 : m.k.beat ? .78 + .3 * b : .86 + .14 * Math.sin(GT * 1.1);
    for (const q of m.hearts) if (pool(q[0], q[1], h[3] * (1 + .05 * b), 'dm_' + m.dg + '_h', base * h[4] * s, .72, 6)) glow.push(q[0], q[1], h[3] * .8, 'dm_' + m.dg + '_h', h[4] * s);
    const w = calm() ? .8 : .8 + .18 * Math.sin(GT * .9); for (const q of m.down) if (pool(q[0], q[1], 2.6, 'dm_' + m.dg + '_h', base * w, .72, 6)) glow.push(q[0], q[1], 2.4, 'dm_' + m.dg + '_h', w);
    if (m.runs.length && SETTINGS.gore !== 'reduced') for (const q of m.runs) pool(q[0], q[1], 2.1, 'dm_' + m.dg + '_h', base * (.42 + .2 * b), .5, 0);
  }

  /* ---- the air under the light: mist lies on the floor and is lit by the lamps it drifts past, like everything else ---- */
  const TILE = new Map(), TW = 192, TH = 96, UP = 4;
  function tile(rgb) {
    const key = rgb.join(','); let c = TILE.get(key); if (c) return c; c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d'); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const X = r() * TW, Y = r() * TH, R = 24 + r() * 40, a = .25 + r() * .5; for (const ox of [-TW, 0, TW]) for (const oy of [-TH, 0, TH]) { g.save(); g.translate(X + ox, Y + oy); g.scale(1, .42); const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, `rgba(${key},${a})`); gr.addColorStop(.5, `rgba(${key},${a * .45})`); gr.addColorStop(1, `rgba(${key},0)`); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); g.restore(); } }
    TILE.set(key, c); return c;
  }
  const shed = () => typeof DAYL !== 'undefined' && DAYL.G.off > 0;
  /* is this spot of the world's own picture (px) on a dungeon floor? */
  const onFloor = (px, py) => { const x = (px / HW + py / HH) / 2, y = (py / HH - px / HW) / 2, t = tAt(Math.floor(x), Math.floor(y)); return t === T.CF || t === T.SH; };
  /* where a level's floor is, an eighth of the world's own picture in size: mist lies on floors, never on the black rock between halls */
  const MASK = { id: 0, c: null, x: 0, y: 0 }, MQ = 8;
  function mask(L) {
    if (MASK.id === L.id) return MASK; MASK.id = L.id; MASK.x = SX(L.x0, L.y0 + LV) - HW; MASK.y = SY(L.x0, L.y0); const c = MASK.c || (MASK.c = document.createElement('canvas')); c.width = Math.ceil((LV * TW + TW) / MQ); c.height = Math.ceil((LV * TH + TH) / MQ);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath();
    for (let y = L.y0; y < L.y0 + LV; y++) for (let x = L.x0; x < L.x0 + LV; x++) { if (tAt(x, y) === T.WL) continue; const X = (SX(x, y) - MASK.x) / MQ, Y = (SY(x, y) - MASK.y) / MQ, w = HW / MQ, h = HH / MQ; g.moveTo(X, Y); g.lineTo(X + w, Y + h); g.lineTo(X, Y + h * 2); g.lineTo(X - w, Y + h); g.closePath(); }
    g.fill(); return MASK;
  }
  /* with the ground, under everything that stands on it: the mist on the floor and the rings of falling drops. g is in the world's own px */
  let fc = null, fg = null; const FQ = 4;
  function ground(g, camX, camY, vw, vh) {
    const m = here(); if (!m || shed() || !(typeof DAYL !== 'undefined' && DAYL.full())) return; const k = m.k, t = calm() ? 0 : GT;
    if (k.fog) { const f = k.fog, c = tile(f.slice(0, 3)), w = Math.ceil(vw / FQ), h = Math.ceil(vh / FQ), M = mask(m.L); if (!fc) { fc = document.createElement('canvas'); fg = fc.getContext('2d'); } if (fc.width !== w || fc.height !== h) { fc.width = w; fc.height = h; }
      const x0 = -mod((camX - t * f[4]) / FQ, TW), y0 = -mod((camY - t * f[5] + Math.sin(t * .07) * 24) / FQ, TH); fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, w, h); fg.globalAlpha = f[3] * (.7 + .3 * m.d); for (let y = y0; y < h; y += TH) for (let x = x0; x < w; x += TW) fg.drawImage(c, x, y); fg.globalAlpha = 1;
      /* keep it where the floor is: the part of the mask in view, then whatever of the view lies outside the level is wiped by hand */
      const sx0 = Math.max(0, (camX - M.x) / MQ), sy0 = Math.max(0, (camY - M.y) / MQ), sx1 = Math.min(M.c.width, (camX + vw - M.x) / MQ), sy1 = Math.min(M.c.height, (camY + vh - M.y) / MQ);
      if (sx1 > sx0 && sy1 > sy0) { const dx0 = (sx0 * MQ + M.x - camX) / FQ, dy0 = (sy0 * MQ + M.y - camY) / FQ, dx1 = (sx1 * MQ + M.x - camX) / FQ, dy1 = (sy1 * MQ + M.y - camY) / FQ;
        fg.globalCompositeOperation = 'destination-in'; fg.imageSmoothingEnabled = true; fg.drawImage(M.c, sx0, sy0, sx1 - sx0, sy1 - sy0, dx0, dy0, dx1 - dx0, dy1 - dy0); fg.globalCompositeOperation = 'source-over';
        if (dx0 > 0) fg.clearRect(0, 0, dx0, h); if (dx1 < w) fg.clearRect(dx1, 0, w - dx1, h); if (dy0 > 0) fg.clearRect(0, 0, w, dy0); if (dy1 < h) fg.clearRect(0, dy1, w, h - dy1);
        const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false; g.drawImage(fc, 0, 0, w, h, camX, camY, w * FQ, h * FQ); g.imageSmoothingEnabled = sm; } }
    if (k.drips && !calm()) { g.lineWidth = 1.5; const PW = vw + 160, PH = vh + 160;   // drops from the roof: rings spreading on the wet floor
      for (let i = 0; i < k.drips; i++) { const T0 = 2.2 + h01(i, 3) * 2.6, c = Math.floor((GT + i * 1.37) / T0), a = (GT + i * 1.37) / T0 - c, X = mod(hash(i, c) % PW - camX, PW) - 80 + camX, Y = mod(hash(c, i + 50) % PH - camY, PH) - 80 + camY; if (a > .7 || !onFloor(X, Y)) continue;
        const u = a / .7, R = 3 + u * 17; g.strokeStyle = `rgba(196,240,230,${(.6 * (1 - u)).toFixed(3)})`; g.beginPath(); g.ellipse(X, Y, R, R * .5, 0, 0, 7); g.stroke(); if (u > .3) { g.beginPath(); g.ellipse(X, Y, R * .5, R * .25, 0, 0, 7); g.stroke(); } } }
  }
  /* in the air, under the light: dust turning where a candle shows it */
  function under(m, g, LW, LH, camX, camY) {
    const k = m.k; if (shed() || calm() || !k.motes) return; const n = k.motes[0], PW = LW + 160, PH = LH + 160; g.fillStyle = `rgba(${k.motes[1]},${k.motes[2]},${k.motes[3]},${k.motes[4]})`;
    for (let i = 0; i < n; i++) { const X = mod(hash(i, 5) % PW - camX + Math.sin(GT * .31 + i) * 14, PW) - 80, Y = mod(hash(i, 9) % PH - camY + Math.sin(GT * .23 + i * 2.1) * 9 - GT * 2.5, PH) - 80; if (onFloor(X + camX, Y + camY + 30)) g.fillRect(X, Y, 2, 2); }
  }

  /* ---- the air over the light: what glows by itself. Embers rising from the Tithe's fires, pale lights over the graves, gold that
     catches a light out in the dark ---- */
  const DOT = new Map();
  function dot(rgb) { const key = rgb.join(','); let c = DOT.get(key); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'), gr = g.createRadialGradient(12, 12, 0, 12, 12, 12); gr.addColorStop(0, `rgba(255,255,255,1)`); gr.addColorStop(.25, `rgba(${key},.9)`); gr.addColorStop(1, `rgba(${key},0)`); g.fillStyle = gr; g.fillRect(0, 0, 24, 24); DOT.set(key, c); return c; }
  function over(m, g, LW, LH, camX, camY) {
    if (shed() || calm()) return; const k = m.k; g.save(); g.globalCompositeOperation = 'lighter';
    if (k.sparks) { const [n, r, gg, b, rise, life, size, al] = k.sparks, c = dot([r, gg, b]), PW = LW + 160, PH = LH + 160, cnt = Math.round(n * (.6 + .4 * m.d));
      for (let i = 0; i < cnt; i++) { const T0 = life * (.7 + .6 * h01(i, 1)), q = (GT + i * .731) / T0, cy = Math.floor(q), a = q - cy, X = mod(hash(i, cy) % PW - camX, PW) - 80, Y = mod(hash(cy, i + 90) % PH - camY, PH) - 80; if (!onFloor(X + camX, Y + camY)) continue;
        const s = size * (.6 + .8 * h01(i, 2)) * (1 - a * .4), up = rise * a * T0 * (1 + .5 * a); g.globalAlpha = al * Math.sin(Math.PI * Math.min(1, a * 1.15)) * (.7 + .3 * Math.sin(GT * 9 + i)); g.drawImage(c, X + Math.sin(GT * 1.3 + i * 1.9) * 5 * a - s, Y - 6 - up - s, s * 2, s * 2); } }
    if (m.glints.length) { const c = dot([255, 214, 110]);
      for (const f of m.glints) { const X = SX(f[1], f[2]) - camX, Y = SY(f[1], f[2]) - camY; if (X < -30 || Y < -30 || X > LW + 30 || Y > LH + 30) continue;
        for (let j = 0; j < 3; j++) { const ph = f[1] * 7.3 + f[2] * 3.1 + j * 2.4, v = Math.sin(GT * (.9 + .23 * j) + ph); if (v < .86) continue; const a = (v - .86) / .14, s = 2.5 + 4 * a; g.globalAlpha = a * .9; g.drawImage(c, X + Math.sin(ph * 5) * 15 - s, Y + Math.cos(ph * 3) * 7 - s, s * 2, s * 2); } } }
    g.restore();
  }
  return { K, TINT, here, kind, flick, pools, pulse, ground, under, over, off, calm };
})();
window.__DMOOD = DMOOD;
