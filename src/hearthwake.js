/* ---------- Hearthwake: the winter launch event in the game (owner, 2026-12-11; docs/design/HEARTHWAKE.md) ----------
   The rules (the calendar window, the Game Master's modes, the restless dead) are shared/hearthwake.js (SF_HEARTHWAKE), also the
   server's. This file is what the player sees while the feast runs:
     · snow on the open ground in and around every town (guarded ground and HW_SNOW_REACH tiles round it), and falling snow
       outdoors; both follow Menu → Options → Winter snow, so a slow phone can turn them off. The flakes are a fixed handful of
       pixels in the low-resolution world buffer (about one per 9,000 px², at most HW_FLAKES_MAX): cheap on phones;
     · a lit Hearthwake fir and four lanterns by every town shrine, and lanterns at the King's Rest door and on Crown Green in
       Abeerdoom. They are drawn in code (no art files, no Ludo), stand on free open tiles found at run time, block nobody, and
       are added only while the feast runs: nothing in the world's generation or the save changes;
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
  if (on) { hwDecorate(); if (P && P.created) log('Hearthwake: warm hearth till dawn! Maud Ashgrove at the King’s Rest in Abeerdoom has errands for the feast.', '#ffe08a'); } else hwUndecorate();
}

/* ---- drawing (world pixels; the piece stands at its tile's centre) ---- */
const HW_LIGHTS = ['#ff5a4a', '#ffd24a', '#7fd0ff', '#ff9ad6', '#a6ff8a'];
function hwDrawTree(g, p) {
  const k = 2;   // drawn at twice the base sketch: as tall as the town kit's lamp posts and more (about two storeys)
  g.save(); g.translate(SX(p.x, p.y), SY(p.x, p.y)); g.scale(k, k);
  g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 0, 18, 7, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(240,246,255,.95)'; g.beginPath(); g.ellipse(0, -1, 14, 5, 0, 0, 7); g.fill();   // snow round its foot
  g.fillStyle = '#5a3a22'; g.fillRect(-3, -12, 6, 12);
  for (const [ty, hw, hh] of [[-10, 22, 26], [-28, 17, 24], [-44, 12, 22]]) {
    g.fillStyle = '#1f4a2c'; g.beginPath(); g.moveTo(0, ty - hh); g.lineTo(hw, ty); g.lineTo(-hw, ty); g.closePath(); g.fill();
    g.fillStyle = '#2e6a3a'; g.beginPath(); g.moveTo(0, ty - hh); g.lineTo(-hw, ty); g.lineTo(-hw * .2, ty); g.closePath(); g.fill();   // the lit side
    g.fillStyle = 'rgba(240,246,255,.92)'; g.beginPath(); g.moveTo(-hw, ty); g.quadraticCurveTo(0, ty - 5, hw, ty); g.lineTo(hw * .8, ty + 1.5); g.quadraticCurveTo(0, ty - 2, -hw * .8, ty + 1.5); g.closePath(); g.fill();   // snow on each tier
  }
  g.strokeStyle = 'rgba(200,40,40,.85)'; g.lineWidth = 1; for (const [y0, w0] of [[-16, 18], [-33, 13], [-49, 9]]) { g.beginPath(); g.moveTo(-w0, y0); g.quadraticCurveTo(0, y0 + 5, w0, y0 - 2); g.stroke(); }   // ribbons
  for (let i = 0; i < 16; i++) { const r = ((p.seed + i * 37) % 100) / 100, t = 1 - ((p.seed * 3 + i * 53) % 100) / 100, ty = -12 - t * 54, w = (1 - t) * 18 + 3, x = (r * 2 - 1) * w * .85;
    g.globalAlpha = .55 + .45 * Math.sin(GT * 2.6 + i * 1.7 + p.seed); g.fillStyle = HW_LIGHTS[i % HW_LIGHTS.length]; g.fillRect(Math.round(x) - 1, Math.round(ty) - 1, 2.5, 2.5); }
  g.globalAlpha = 1;
  g.fillStyle = '#ffd860'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.6 : 6.5; g.lineTo(Math.cos(a) * r, -70 + Math.sin(a) * r); } g.closePath(); g.fill();
  g.strokeStyle = '#8a5a10'; g.lineWidth = .8; g.stroke();
  g.restore();
}
function hwDrawLantern(g, p) {
  const k = 1.8, fl = .8 + .2 * Math.sin(GT * 7 + p.seed);
  g.save(); g.translate(SX(p.x, p.y), SY(p.x, p.y)); g.scale(k, k);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 0, 7, 3, 0, 0, 7); g.fill();
  g.fillStyle = '#3a2614'; g.fillRect(-1.5, -40, 3, 40); g.fillRect(-1.5, -40, 10, 2.5);   // post and arm
  g.fillStyle = '#2f5a30'; g.beginPath(); g.arc(0, -40, 3.2, 0, 7); g.fill();   // a sprig of fir
  g.fillStyle = '#c03028'; g.beginPath(); g.moveTo(-1, -22); g.lineTo(4, -27); g.lineTo(4, -20); g.closePath(); g.fill(); g.beginPath(); g.moveTo(1, -22); g.lineTo(-4, -27); g.lineTo(-4, -20); g.closePath(); g.fill();   // a red bow
  g.fillStyle = '#2a1c10'; g.fillRect(4, -38, 8, 2); g.fillRect(4, -27, 8, 2);
  g.fillStyle = `rgba(255,${Math.round(190 + 30 * fl)},110,${(.85 * fl + .15).toFixed(2)})`; g.fillRect(5, -36, 6, 9);
  g.fillStyle = 'rgba(240,246,255,.9)'; g.fillRect(-2, -41.5, 14, 1.5); g.fillRect(4, -39.5, 8, 1.5);   // snow on the arm and the lantern
  g.restore();
}

/* ---- snow on the ground: guarded town ground and HW_SNOW_REACH tiles round it, patchy, thinner on roads ---- */
function hwMask() {
  if (HWK.mask) return HWK.mask; const N = W * H, D = new Uint8Array(N), R = HW_SNOW_REACH, BIG = 255;
  for (let i = 0; i < N; i++) D[i] = PROT[i] === 1 ? 0 : BIG;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = D[i]; if (!v) continue; if (x) v = Math.min(v, D[i - 1] + 1); if (y) v = Math.min(v, D[i - W] + 1); D[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = D[i]; if (!v) continue; if (x < W - 1) v = Math.min(v, D[i + 1] + 1); if (y < H - 1) v = Math.min(v, D[i + W] + 1); D[i] = v; }
  const M = new Uint8Array(N); for (let i = 0; i < N; i++) M[i] = D[i] > R ? 0 : Math.round(255 * (1 - D[i] / (R + 1)));
  return HWK.mask = M;
}
const HW_GROUND = new Map([[T.G, 1], [T.DI, 1], [T.SA, .9], [T.RD, .8]]);   // how much snow each kind of open ground keeps (roads are trodden)
const HW_ALPHA = [.26, .45, .64, .8];
function hwGround(g, x0, x1, y0, y1, camX, camY, vw, vh) {
  if (!HWK.applied || !hwSnowOn()) return; const M = hwMask(), paths = HW_ALPHA.map(() => new Path2D()); let any = false;
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
    const i = y * W + x, m = M[i]; if (!m) continue; const f = HW_GROUND.get(map[i]); if (!f || VOID[i]) continue;
    const X = SX(x, y), Y = SY(x, y); if (X < camX - TW || X > camX + vw + TW || Y < camY - TH || Y > camY + vh + TH) continue;
    const hs = (x * 374761393 + y * 668265263) >>> 0, h = hs % 1000 / 1000, h2 = (hs >>> 10) % 1000 / 1000, a = m / 255 * f * (.45 + .55 * h);
    const b = a > .72 ? 3 : a > .5 ? 2 : a > .3 ? 1 : a > .14 ? 0 : -1; if (b < 0) continue; any = true;
    const h3 = (hs >>> 20) % 1000 / 1000, sc = .6 + .4 * a + .25 * h3, ox = (h2 - .5) * 22, oy = (h3 - .5) * 10, P2 = paths[b];   // drifts: overlapping soft ovals of every size, bigger where the snow lies deeper
    let cx = X + ox, cy = Y + HH + oy; P2.moveTo(cx + HW * sc, cy); P2.ellipse(cx, cy, HW * sc, HH * sc * (.8 + .4 * h), 0, 0, Math.PI * 2);
    if (h > .35) { const s2 = sc * (.35 + .3 * h2); cx = X - ox * .9 + (h - .5) * 18; cy = Y + HH - oy + (h2 - .5) * 8; P2.moveTo(cx + HW * s2, cy); P2.ellipse(cx, cy, HW * s2, HH * s2, 0, 0, Math.PI * 2); } }
  if (!any) return; g.fillStyle = '#f2f6fc';
  for (let b = 0; b < paths.length; b++) { g.globalAlpha = HW_ALPHA[b]; g.fill(paths[b]); }
  g.globalAlpha = 1;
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
window.__HW = { probe: (x, y) => [tAt(x, y), String(kitGroundId(tAt(x, y), x, y) || worldGroundId(tAt(x, y), x, y) || "")], state: HWK, on: hwOn, mode: hwMode, setMode: hwSetMode, server: hwServer, sync: hwSync, mask: hwMask };   // tests
if (window.__SF) { Object.assign(window.__SF, { guildJournal, PROT, SETTINGS, MAPW: W }); Object.defineProperty(window.__SF, 'bagIcon', { get: () => bagIcon, configurable: true }); }   // tests
