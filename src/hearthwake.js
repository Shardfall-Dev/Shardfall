/* ---------- Hearthwake: the winter launch event in the game (owner, 2026-12-11; docs/design/HEARTHWAKE.md) ----------
   The rules (the calendar window, the Game Master's modes, the restless dead) are shared/hearthwake.js (SF_HEARTHWAKE), also the
   server's. This file is what the player sees while the feast runs:
     · snow on the open ground in and around every town (guarded ground and HW_SNOW_REACH tiles round it), and falling snow
       outdoors; both follow Menu → Options → Winter snow, so a slow phone can turn them off. The flakes are a fixed handful of
       pixels in the low-resolution world buffer (about one per 9,000 px², at most HW_FLAKES_MAX): cheap on phones;
     · a decorated Hearthwake fir and four wreathed lanterns by every town shrine, and lanterns at the King's Rest door and on
       Crown Green in Abeerdoom. They and the snow on the ground are Ludo paintings (the winter kit, src/envkit-art-winter.js),
       stand on free open tiles found at run time, block nobody, and are added only while the feast runs: nothing in the world's generation or the save changes;
     · Maud Ashgrove's errands at the King's Rest (game.js GQD HW1–HW3, offered only while it runs) and the keepsake they pay,
       the Hearthwake star (SF.ITEMS.hearthstar), whose backpack icon is drawn here.
   Who decides: online the server (its welcome and combat { k: 'hearthwake' } carry the realm's mode; the date is the same UTC
   calendar on both sides); offline the calendar, unless a Game Master forced it in the GM menu (kept in this browser only,
   never in the save). ?dev&hearthwake=on|off forces it for testing. */
const HWK = { server: null, mode: null, applied: false, pieces: [], lights: [], mask: null, flakes: [], fallT: 0, cam: null };
const HW_SNOW_REACH = 14, HW_FLAKES_MAX = 220;
function hwMode() {
  if (typeof ONW !== 'undefined' && ONW && HWK.server) return SF_HEARTHWAKE.cleanMode(HWK.server.mode);
  try { const q = new URLSearchParams(location.search); if (q.has('dev') && q.get('hearthwake')) return SF_HEARTHWAKE.cleanMode(q.get('hearthwake')); } catch (e) { }
  if (HWK.mode === null) { try { HWK.mode = SF_HEARTHWAKE.cleanMode(localStorage.getItem('shardfall.hearthwake') || 'auto'); } catch (e) { HWK.mode = 'auto'; } }
  return HWK.mode;
}
function hwOn() { return SF_HEARTHWAKE.on(Date.now(), hwMode()); }
/* the GM menu (src/gm.js): offline only; online the realm's mode is the server's (Game Master in the online menu) */
function hwSetMode(m) { HWK.mode = SF_HEARTHWAKE.cleanMode(m); try { localStorage.setItem('shardfall.hearthwake', HWK.mode); } catch (e) { } hwSync(); if (typeof renderPanel === 'function' && PANEL) renderPanel(true); }
/* online: the server's answer (welcome.hearthwake, combat { k: 'hearthwake' }); null when it said nothing (an older server) */
function hwServer(h) { HWK.server = h && typeof h === 'object' ? { mode: SF_HEARTHWAKE.cleanMode(h.mode), on: !!h.on } : null; hwSync(); }
const hwSnowOn = () => SETTINGS.snow !== false;

/* ---- decorations: placed when the feast starts, taken away when it ends ---- */
function hwFree(x, y) {
  if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return false; const t = tAt(x, y), k = y * W + x;
  if (BLK[t] || TALL[t] || t === T.WA || t === T.SH || t === T.AK || PIECES.has(k) || DOORK.has(k) || levelAt(x, y) || insideBuild(x + .5, y + .5)) return false;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k2 = (y + dy) * W + x + dx; if (PIECES.has(k2) || DOORK.has(k2) || BLK[tAt(x + dx, y + dy)]) return false; }
  return canStand({ kind: 'player' }, x + .5, y + .5);
}
/* free tiles round a point, nearest first, at least gap apart from each other and from what is already taken */
function hwSpots(cx, cy, n, rMin, rMax, gap, taken) {
  const out = [], all = taken || [];
  for (let r = rMin; r <= rMax && out.length < n; r++) for (let i = 0; i < 8 * r && out.length < n; i++) {
    const a = i / (8 * r) * Math.PI * 2, x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r);
    if (!hwFree(x, y) || all.some(p => Math.hypot(p[0] - x, p[1] - y) < gap)) continue; out.push([x, y]); all.push([x, y]); }
  return out;
}
function hwPlace(kind, x, y) {
  const p = { id: 'hw_' + kind, x: x + .5, y: y + .5, h: 0, d: x + y + 1, hw: kind, draw: kind === 'tree' ? hwDrawTree : hwDrawLantern, seed: (x * 73 + y * 151) % 997 };
  const k = y * W + x; let a = PIECES.get(k); if (!a) PIECES.set(k, a = []); a.push(p); HWK.pieces.push([k, p]);
  const l = { x, y, r: kind === 'tree' ? 3.6 : 2.6, kind: 'lamp', hw: 1 }; LIGHTS.push(l); HWK.lights.push(l);
}
function hwDecorate() {
  const taken = [];
  for (const sh of SHRINES) { if (sh.id === 'camp') continue;   // Ashfen's outlaw camp keeps no feast
    const t = hwSpots(sh.x + .5, sh.y + .5, 1, 2, 7, 3, taken); if (t.length) hwPlace('tree', t[0][0], t[0][1]);
    for (const [x, y] of hwSpots(sh.x + .5, sh.y + .5, 4, 2, 8, 2.5, taken)) hwPlace('lantern', x, y); }
  if (typeof AB !== 'undefined' && AB.built && typeof AB_PLAN !== 'undefined') {   // Abeerdoom: the King's Rest door (Maud's errands) and Crown Green
    const B = AB.b.kingsrest; if (B) for (const [x, y] of hwSpots(B.x + B.w / 2, B.y - 1.5, 2, 1, 4, 2.5, taken)) hwPlace('lantern', x, y);
    const g = AB_PLAN.anchors.green; if (g) { const t = hwSpots(g[0], g[1], 1, 1, 6, 3, taken); if (t.length) hwPlace('tree', t[0][0], t[0][1]); for (const [x, y] of hwSpots(g[0], g[1], 2, 2, 7, 2.5, taken)) hwPlace('lantern', x, y); } }
}
function hwUndecorate() {
  for (const [k, p] of HWK.pieces) { const a = PIECES.get(k); if (!a) continue; const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); if (!a.length) PIECES.delete(k); }
  for (const l of HWK.lights) { const i = LIGHTS.indexOf(l); if (i >= 0) LIGHTS.splice(i, 1); }
  HWK.pieces = []; HWK.lights = [];
}
/* the feast's state reaches the world (called by the frame, the GM menu and the server) */
function hwSync() {
  if (typeof PIECES === 'undefined' || !P || !SHRINES.length) return; const on = hwOn();
  if (on === HWK.applied) return; HWK.applied = on;
  if (on) { hwDecorate(); if (P && P.created) { const say = () => log('Hearthwake: warm hearth till dawn! Maud Ashgrove at the King’s Rest in Abeerdoom has errands for the feast.', '#ffe08a'); if (gq('RM1').s === 'active' || (ONW && ONW.freshAt !== undefined)) at(120, () => { if (P) say(); }); else say(); } } else hwUndecorate();   // never a new character's first words
}

/* ---- drawing: the winter kit's Ludo paintings (src/envkit-art-winter.js, tools/envkit/winter_pack.py), with a few twinkling glints ---- */
const HW_LIGHTS = ['#ffe28a', '#ff6a52', '#fff4c8', '#ffd24a'];
function hwDrawTree(g, p) {
  const id = 'hw_tree_' + (1 + p.seed % 2); envDraw(g, id, p.x, p.y, 0, tallHides(p) ? .45 : 1); const s = ENV_SPR[id]; if (!s || !envIm(s[0])) return;
  const X = SX(p.x, p.y), Y = SY(p.x, p.y), hgt = s[6];   // the painting's height above its foot
  for (let i = 0; i < 9; i++) { const t = .12 + .72 * (((p.seed * 7 + i * 41) % 100) / 100), w = (1 - t) * s[3] * .36, x = ((((p.seed + i * 29) % 100) / 100) * 2 - 1) * w;
    const k = Math.sin(GT * 2.2 + i * 1.9 + p.seed); if (k < .35) continue;
    g.globalAlpha = (k - .35) * 1.4; g.fillStyle = HW_LIGHTS[i % HW_LIGHTS.length]; g.fillRect(Math.round(X + x) - 1, Math.round(Y - 8 - t * hgt * .85) - 1, 2, 2); }
  g.globalAlpha = 1;
}
function hwDrawLantern(g, p) { envDraw(g, 'hw_lantern_' + (1 + p.seed % 2), p.x, p.y, 0, tallHides(p) ? .45 : 1); }

/* ---- snow on the ground: guarded town ground and HW_SNOW_REACH tiles round it, patchy, and the streets kept readable ----
   UX-04 (player-experience QA, 2026-12-18): the first cut laid deep snow over grass and near-full trodden snow over roads and plazas,
   so the capital read as one wavy white blanket with stair-step diamond seams where road met grass. Now (hwCover, worked out once):
     · roads, plazas and dirt paths are trodden lanes: only scattered patches lie on them (the cobbles and the path show through),
       a little more on a lane's edge tiles, where the snow is pushed aside;
     · grass and sand keep the deep snow, but the tiles along a lane are partly covered, so the lane's edge is the snow's own ragged
       rim (the patch pattern runs on across tiles) and not the tile diamond;
     · a slow noise moves the falloff round town so the drift bands do not repeat the tile grid;
     · nothing under a roof: no snow inside a building's footprint, under a gazebo, bandstand or awning (HW_ROOFED). */
/* The first cut worked all of it out in the first drawn frame (half a second on a phone), and again for every house in the realm: now it is
   built in steps with the world (genWorldSteps, src/game.js), and a building that came later only does the tiles round itself again. */
function hwMask() {
  if (HWK.mask && HWK.maskKb === KBUILD.length) return HWK.mask;
  if (!HWK.mask) { for (const _ of hwMaskSteps()); return HWK.mask; }
  const now = new Set(KBUILD), old = HWK.built, moved = [...KBUILD.filter(b => !old.has(b)), ...[...old.keys()].filter(b => !now.has(b)).map(b => old.get(b))];
  for (const _ of hwCover(HWK.mask, HWK.cov, moved.map(b => [Math.floor(b.x) - 2, Math.floor(b.y) - 2, Math.ceil(b.x + b.w) + 2, Math.ceil(b.y + b.h) + 2])));
  hwBuilt(); return HWK.mask;
}
function hwBuilt() { HWK.maskKb = KBUILD.length; HWK.built = new Map(KBUILD.map(b => [b, { x: b.x, y: b.y, w: b.w, h: b.h }])); }
function* hwMaskSteps() {
  const N = W * H, D = new Uint8Array(N), R = HW_SNOW_REACH, BIG = 255;
  for (let i = 0; i < N; i++) D[i] = PROT[i] === 1 ? 0 : BIG;
  yield;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = D[i]; if (!v) continue; if (x) v = Math.min(v, D[i - 1] + 1); if (y) v = Math.min(v, D[i - W] + 1); D[i] = v; }
  yield;
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = D[i]; if (!v) continue; if (x < W - 1) v = Math.min(v, D[i + 1] + 1); if (y < H - 1) v = Math.min(v, D[i + W] + 1); D[i] = v; }
  yield;
  const M = new Uint8Array(N); for (let i = 0; i < N; i++) M[i] = D[i] > R ? 0 : Math.round(255 * (1 - D[i] / (R + 1)));
  const C = new Int8Array(N).fill(-1); yield* hwCover(M, C, [[0, 0, W, H]]); HWK.cov = C; HWK.mask = M; hwBuilt();
}
const HW_GROUND = new Map([[T.G, 1], [T.DI, 1], [T.SA, .9], [T.RD, 1], [T.TR, 1], [T.BS, 1], [T.BC, 1], [T.GV, 1], [T.RK, 1], [T.FN, 1], [T.LP, 1]]);   // how much snow each kind of open ground keeps (a tree, a bush, a grave, a rock, a fence or a lamp stands on grass: without them each stood on a green diamond)
const HW_LANE = t => t === T.RD || t === T.DI;   // trodden: roads, plazas and dirt paths
const HW_ROOFED = { ab_gazebo: 1.4, ab_bandstand: 1.3, awning: 1.2 };   // roofed landmarks (tile radius kept clear)
/* is there snow under this foot? (footsteps) */
function hwSnowAt(x, y) { return !!HWK.cov && hwOn() && x >= 0 && y >= 0 && x < W && y < H && HWK.cov[y * W + x] >= 0 && HWK.cov[y * W + x] < 4; }
/* one value per tile: -1 no snow, else c (0..3 = 25..100 % cover) + 4 for the trodden texture */
function* hwCover(M, C, boxes) {   // into C, for the tiles of these boxes, in steps
  const N = W * H, hs = (x, y) => ((x * 374761393 + y * 668265263) >>> 0) % 1000 / 1000;
  const vn = (x, y) => { const S = 7, gx = Math.floor(x / S), gy = Math.floor(y / S), fx = x / S - gx, fy = y / S - gy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);   // smooth value noise, 7-tile cells
    const a = hs(gx, gy), b = hs(gx + 1, gy), c = hs(gx, gy + 1), d = hs(gx + 1, gy + 1); return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy; };
  const roof = new Uint8Array(N);   // 2: under a roof, 1: right beside one
  for (const b of KBUILD) for (let y = Math.max(0, Math.floor(b.y)); y < Math.min(H, Math.ceil(b.y + b.h)); y++) for (let x = Math.max(0, Math.floor(b.x)); x < Math.min(W, Math.ceil(b.x + b.w)); x++) roof[y * W + x] = 2;
  for (const [k, a] of PIECES) for (const p of a) { const r = p && p.lm && HW_ROOFED[p.lm]; if (!r) continue;
    for (let y = Math.floor(p.y - r - 1.5); y <= p.y + r + 1.5; y++) for (let x = Math.floor(p.x - r - 1.5); x <= p.x + r + 1.5; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = Math.hypot(x + .5 - p.x, y + .5 - p.y), i = y * W + x; if (d <= r) roof[i] = 2; else if (d <= r + 1.2 && !roof[i]) roof[i] = 1; } }
  const snowy = i => { const f = HW_GROUND.get(map[i]); return !!f && !HW_LANE(map[i]) && !VOID[i] && roof[i] !== 2; };
  for (const [bx0, by0, bx1, by1] of boxes) for (let y = Math.max(1, by0); y < Math.min(H - 1, by1); y++) { if (y % 64 === 63) yield; for (let x = Math.max(1, bx0); x < Math.min(W - 1, bx1); x++) {
    const i = y * W + x, m = M[i]; C[i] = -1; if (!m || roof[i] === 2 || VOID[i]) continue; const t = map[i], f = HW_GROUND.get(t); if (!f) continue;
    const a = m / 255 * f * (.92 + .12 * hs(x, y)) + (vn(x, y) - .5) * .36;
    let c = a > .78 ? 3 : a > .55 ? 2 : a > .33 ? 1 : a > .12 ? 0 : -1; if (c < 0) continue;
    const n4 = [i - 1, i + 1, i - W, i + W];
    if (HW_LANE(t) || (t === T.LP && !n4.some(snowy))) {   // a lane (a lamp in the middle of one is the lane's): scattered patches, a few more on its edge (snow pushed aside); none far out of town
      const edge = n4.some(snowy); c = Math.min(c, edge ? 1 : 0); if (!edge && a < .3) continue; C[i] = c + 4; continue; }
    if (n4.some(j => HW_LANE(map[j]) && HW_GROUND.has(map[j]))) c = Math.min(c, 2);   // beside a lane: a ragged rim, not the tile's diamond
    if (roof[i] === 1) c = Math.min(c, 2);   // under the eaves of a gazebo or awning: a ragged rim
    C[i] = c;
  } }
}
/* Ludo snow tiles (hw_snow_<deep|trod>_q<i><j>_c<k>): k = how much of the tile the snow covers (hwCover); the texture runs on
   across 4 x 4 tiles and the patches across 8 x 8 (q), lanes take the trodden snow. hit (the ground cache, src/game.js gcPaint):
   only tiles that touch the strips being repainted; without it every snowy tile in the box was drawn on every scroll,
   ~2,000 clipped draws a scroll at 1080p, which turned walking outdoors into a slideshow on 18 December (the feast's first day) */
function hwGround(g, x0, x1, y0, y1, camX, camY, vw, vh, hit) {
  if (!HWK.applied || !hwSnowOn() || !ENV_SPR.hw_snow_deep_q00_c0) return; hwMask(); const C = HWK.cov;
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
    const v = C[y * W + x]; if (v < 0) continue;
    const X = SX(x, y), Y = SY(x, y); if (X < camX - TW || X > camX + vw + TW || Y < camY - TH || Y > camY + vh + TH || (hit && !hit(X, Y))) continue;
    const c = v & 3, s = ENV_SPR['hw_snow_' + (v & 4 ? 'trod' : 'deep') + '_q' + (c === 3 ? (x & 3) + '' + (y & 3) : (x & 7) + '' + (y & 7)) + '_c' + c], im = s && envIm(s[0]); if (!im) continue;
    g.drawImage(im, s[1], s[2], s[3], s[4], Math.round(X - s[5]), Math.round(Y - s[6]), s[3], s[4]); }
}

/* ---- falling snow: screen-space flakes in the world buffer that drift with the world as the camera moves ---- */
function hwFall(LW, LH, camX, camY, under) {
  if (!HWK.applied || !hwSnowOn() || under || (P && insideBuild(P.x, P.y))) { HWK.cam = null; return; }
  const now = performance.now() / 1000, dt = Math.min(.1, HWK.fallT ? now - HWK.fallT : 0); HWK.fallT = now;
  const want = Math.min(HW_FLAKES_MAX, Math.max(40, Math.round(LW * LH / 6500))), F = HWK.flakes;
  while (F.length < want) F.push({ x: Math.random() * LW, y: Math.random() * LH, v: 14 + Math.random() * 22, s: Math.random() < .25 ? 2 : 1, ph: Math.random() * 7 });
  if (F.length > want) F.length = want;
  const dx = HWK.cam ? camX - HWK.cam[0] : 0, dy = HWK.cam ? camY - HWK.cam[1] : 0; HWK.cam = [camX, camY];
  const L = typeof lightNow === 'function' ? lightNow() : { dark: 0 }, al = 1 - Math.min(.55, (L.dark || 0) * .7);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#f4f8ff'; ctx.globalAlpha = .85 * al;
  for (const f of F) {
    f.y += f.v * dt - dy; f.x += Math.sin(now * .9 + f.ph) * 9 * dt - dx;
    if (f.y > LH + 4) { f.y = -4; f.x = Math.random() * LW; } else if (f.y < -6) f.y = LH + 2;
    if (f.x < -4) f.x += LW + 8; else if (f.x > LW + 4) f.x -= LW + 8;
    ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
  }
  ctx.restore();
}

/* ---- the Hearthwake star's backpack icon: drawn once here (no new art), a gilded star on a red ribbon ---- */
let HW_ICON = null;
function hwStarIcon() {
  if (HW_ICON) return HW_ICON; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#b02a24'; g.fillRect(29, 2, 6, 14); g.beginPath(); g.moveTo(26, 16); g.lineTo(38, 16); g.lineTo(32, 22); g.closePath(); g.fill();
  const star = (r1, r2) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1; g.lineTo(32 + Math.cos(a) * r, 38 + Math.sin(a) * r); } g.closePath(); };
  star(25, 11); g.fillStyle = '#6a4416'; g.fill(); star(22, 9.5); const gr = g.createLinearGradient(12, 18, 52, 60); gr.addColorStop(0, '#ffe9a0'); gr.addColorStop(.5, '#e0a838'); gr.addColorStop(1, '#8a5a18'); g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(90,50,10,.8)'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; g.beginPath(); g.moveTo(32, 38); g.lineTo(32 + Math.cos(a) * 20, 38 + Math.sin(a) * 20); g.stroke(); }   // carved ridges
  g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(28, 32, 2, 0, 7); g.fill();
  try { HW_ICON = c.toDataURL('image/png'); } catch (e) { HW_ICON = ''; } return HW_ICON;
}
{ const base = bagIcon; bagIcon = function (it, size) { if (it && it.id === SF_HEARTHWAKE.KEEPSAKE) { const u = hwStarIcon(); if (u) return `<i class="bagico gearico" aria-hidden="true" data-icon="${esc(it.id)}" style="width:${size}px;height:${size}px;background-image:url(${u});background-size:contain;background-position:center"></i>`; } return base(it, size); }; }
bagSymbols.keepsake = '✦';

/* the frame keeps the decorations in step with the calendar (cheap: one date check every few seconds) */
{ let next = 0; const tick = () => { const t = performance.now(); if (t >= next) { next = t + 4000; try { hwSync(); } catch (e) { console.error(e); } } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
window.__HW = { probe: (x, y) => [tAt(x, y), String(kitGroundId(tAt(x, y), x, y) || worldGroundId(tAt(x, y), x, y) || "")], state: HWK, on: hwOn, mode: hwMode, setMode: hwSetMode, server: hwServer, sync: hwSync, mask: hwMask, cover: () => (hwMask(), HWK.cov), kit: () => ({ atlas: !!ENVI.winter, spr: ['hw_tree_1', 'hw_tree_2', 'hw_lantern_1', 'hw_lantern_2', 'hw_snow_deep_q00_c3', 'hw_snow_trod_q33_c0'].every(k => !!ENV_SPR[k]) }) };   // tests
if (window.__SF) { Object.assign(window.__SF, { guildJournal, PROT, SETTINGS, MAPW: W }); Object.defineProperty(window.__SF, 'bagIcon', { get: () => bagIcon, configurable: true }); }   // tests
