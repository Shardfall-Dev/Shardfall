/* ================= SPELL AND ARROW VISUALS (VFX): particles, per-spell looks, fields, arrow flight =================
   Everything here is drawn in code, in the game's pixel style: small hard-edged squares, stepped (not smooth) glows, a few
   chunky shapes. No art files, no Ludo credits. It is presentation only: nothing here reads or moves the simulation's random
   stream (VFX has its own), and nothing changes a hit, a damage number or a timer.
   Shared by the offline game and the online client: both push the same FX / EFX records and call spellSnd() when a spell lands,
   so one hook (VFX.land, from spellSnd in src/game.js) gives every spell its own impact in both. What draws:
     - casting      : VFX.cast   (rune circle under the caster, motes drawn in; called from drawMagicFx for the 'msign' record)
     - a held spell : VFX.held   (a charged orb at the caster's hand)
     - travel       : VFX.mproj / VFX.efx 'proj' (fireball, arrow of light, aether bolt, mind pulse, lightning ball, arrows and bolts)
     - impact       : VFX.land   (per spell: 'magery.NN' → palette + recipe table below) and VFX.fx (ring, boom, puff, heal, bolt)
     - fields/walls : VFX.field  (stone, flame, venom, paralysis, aether), gates: VFX.gate
     - archery      : VFX.shot (a flash and dust at the bow on release), VFX.track and the 'proj' arrow: an arcing arrow with a shadow, a thud on a hit, stuck in the ground on a miss
   Cost: at most MAXP particles and MAXL timed effects at once; density drops on its own when frames run long (phones, Steam Deck),
   and the glow sprites are cached tiny canvases blown up without smoothing. Runs inside the game block, after src/magic.js. */
const VFX = (() => {
  const MAXP = 520, MAXL = 56;
  const PA = [], LV = [];
  let seed = 0x9e3779b9, lastGT = 0, dt = 0, dens = 1, frMs = 16, lastNow = 0, drawn = 0;
  const rn = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), rr = (a, b) => a + (b - a) * rn(), ri = (a, b) => Math.floor(rr(a, b + 1));
  const TAU = Math.PI * 2;
  /* palettes: [highlight, main, mid, dark] */
  const PAL = {
    gold: ['#fff8d0', '#ffd870', '#e0a030', '#8a5a18'], fire: ['#fff4b8', '#ffb040', '#ff6020', '#a02a10'], bolt: ['#ffffff', '#cfe8ff', '#7ab4ff', '#3a5aa8'],
    aether: ['#e8fffb', '#6ff0dc', '#26b8b0', '#106870'], mind: ['#f3e0ff', '#c58aff', '#8a4ad8', '#46228a'], hex: ['#e8c8ff', '#b070e8', '#6a2fa8', '#2a1048'],
    heal: ['#f4fff0', '#9ff0a0', '#46c060', '#1a6a34'], venom: ['#e8ffb0', '#8fe050', '#4a9a2a', '#1e4a14'], blood: ['#ffd8d0', '#f06050', '#b02020', '#501010'],
    earth: ['#e8d8b8', '#b09060', '#7a5a38', '#3e2c1a'], water: ['#e0f4ff', '#7ac8ff', '#3a86d8', '#1a3e84'], air: ['#ffffff', '#dcecff', '#a8c4e8', '#6a82b0'],
    holy: ['#ffffff', '#fff4c0', '#ffd890', '#c8a060'], grey: ['#f0f0f0', '#b8b8c0', '#80808c', '#484850'], void: ['#d8c8ff', '#7a58c8', '#3a2478', '#120a30'],
    arcane: ['#f4f8ff', '#a8c8ff', '#6a90e8', '#2a408a'],
  };
  /* spell id → [palette, recipe, scale]. Recipes are the R.* functions below. */
  const SP = {
    '01': ['hex', 'hex'], '02': ['gold', 'conjure'], '03': ['mind', 'hex'], '04': ['heal', 'none'], '05': ['gold', 'arrow'], '06': ['arcane', 'sight'], '07': ['fire', 'ward'],
    '08': ['blood', 'hex'], '09': ['air', 'boon'], '10': ['mind', 'boon'], '11': ['heal', 'cure'], '12': ['blood', 'harm'], '13': ['fire', 'trap'], '14': ['grey', 'disarm'],
    '15': ['gold', 'ward'], '16': ['fire', 'boon'], '17': ['holy', 'boon'], '18': ['fire', 'fire'], '19': ['arcane', 'lock'], '20': ['venom', 'poison'], '21': ['arcane', 'farhand'],
    '22': ['arcane', 'blink'], '23': ['gold', 'unlock'], '24': ['earth', 'wallcast'], '25': ['heal', 'circle'], '26': ['gold', 'circle'], '27': ['void', 'hex'], '28': ['fire', 'wallcast'],
    '29': ['heal', 'mend2'], '30': ['bolt', 'storm'], '31': ['water', 'drain'], '32': ['arcane', 'recall'], '33': ['aether', 'summon'], '34': ['white', 'dispel'], '35': ['grey', 'veil'],
    '36': ['arcane', 'mirror'], '37': ['mind', 'mind'], '38': ['aether', 'bind'], '39': ['venom', 'wallcast'], '40': ['earth', 'summon'], '41': ['holy', 'banish'], '42': ['aether', 'aether'],
    '43': ['fire', 'blast'], '44': ['grey', 'veil'], '45': ['arcane', 'markrune'], '46': ['void', 'circlehex'], '47': ['aether', 'wallcast'], '48': ['gold', 'unveil'], '49': ['bolt', 'chain'],
    '50': ['mind', 'wallcast'], '51': ['fire', 'pillar'], '52': ['arcane', 'recall'], '53': ['water', 'drain'], '54': ['holy', 'banish'], '55': ['fire', 'meteor'], '56': ['earth', 'shape'],
    '57': ['earth', 'quake'], '58': ['void', 'summon'], '59': ['holy', 'raise'], '60': ['air', 'summon'], '61': ['void', 'summon'], '62': ['earth', 'summon'], '63': ['fire', 'summon'],
    '64': ['water', 'summon'],
  };
  PAL.white = PAL.holy;
  const palOf = id => PAL[(SP[String(id).slice(-2)] || [])[0]] || PAL.arcane;
  /* ----- helpers: world → screen ----- */
  const wx = (x, y) => (x - y) * 32, wy = (x, y) => (x + y) * 16;
  const ctrZ = e => e && e._nh ? Math.max(12, Math.min(110, e._nh * .5 / ((typeof CAM !== 'undefined' && CAM.f) || 1))) : 30;
  const at = o => o ? (o.x !== undefined ? { x: o.x, y: o.y, e: o.kind ? o : o.anchor || null } : null) : null;
  /* ----- glow sprites: a small stepped radial blob per colour, cached, drawn scaled up without smoothing (chunky, not blurry) ----- */
  const GS = new Map();
  function glow(c) {
    let s = GS.get(c); if (s) return s; s = document.createElement('canvas'); s.width = s.height = 48; const g = s.getContext('2d'), gd = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gd.addColorStop(0, c); gd.addColorStop(.35, c); gd.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 1; g.fillStyle = gd; g.fillRect(0, 0, 48, 48);
    GS.set(c, s); return s;
  }
  const dot = (g, X, Y, s, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.fillRect(Math.round(X - s / 2), Math.round(Y - s / 2), s, s); };
  const blob = (g, X, Y, r, c, a) => { g.globalAlpha = a; g.imageSmoothingEnabled = true; g.drawImage(glow(c), Math.round(X - r), Math.round(Y - r), r * 2, r * 2); g.imageSmoothingEnabled = false; };
  const ell = (g, X, Y, rx, ry, stroke, fill, w, a) => { g.globalAlpha = a; g.beginPath(); g.ellipse(Math.round(X), Math.round(Y), Math.max(.5, rx), Math.max(.5, ry), 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w || 1; g.stroke(); } };
  const gr = (r) => [r * 45.25, r * 22.63];   // a ground circle of r metres on the isometric ground: half width, half height in px

  /* ----- painted flipbooks (src/vfx-art.js, tools/art-pipeline/make_vfx.py): tones recoloured with the spell's palette, drawn over the code effects ----- */
  const ART = typeof VFXART !== 'undefined' ? VFXART : {}, IMG = {}, TINT = new Map();
  SF_ART.whenQuiet(() => { for (const k in ART) IMG[k] = SF_ART.img(ART[k].src, { low: true }); });
  function sheet(name, pal) {
    const im = IMG[name]; if (!im || !im.complete || !im.naturalWidth) return null; const k = name + pal[1]; let c = TINT.get(k); if (c) return c;
    c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data, T = [pal[3], pal[2], pal[1], pal[0]].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const t = T[a[i] < 90 ? 0 : a[i] < 150 ? 1 : a[i] < 215 ? 2 : 3]; a[i] = t[0]; a[i + 1] = t[1]; a[i + 2] = t[2]; }
    g.putImageData(d, 0, 0); TINT.set(k, c); return c;
  }
  const FOOT = { strike: 6, rise: 9 };   // sheets that stand on their spot (px above the bottom edge); the others are centred on it
  function frame(g, name, f, X, Y, pal, sc, alpha) {
    const c = sheet(name, pal); if (!c) return; const A = ART[name], w = A.w * sc, h = A.h * sc;
    g.globalAlpha = alpha; g.imageSmoothingEnabled = false; g.drawImage(c, f * A.w, 0, A.w, A.h, Math.round(X - w / 2), Math.round(Y - (FOOT[name] ? h - FOOT[name] * sc : h / 2)), w, h); g.globalAlpha = 1;
  }
  function anim(name, x, y, z, pal, sc, o) { const A = ART[name]; return A && live(Object.assign({ t: 'anim', name, x, y, z, pal, sc, dur: A.n / A.fps }, o || {})); }

  /* ----- pixelfx flipbooks (src/pixelfx-art.js, baked by tools/pixelfx/bake.mjs from github.com/patch-gg/pixelfx, MIT): hits, blood, fire,
     lightning, campfires, moongates and deaths. Pictures only: nothing is simulated here. Each sheet is decoded in the background,
     and until it is ready (or with ?fx=old) the older code effect draws instead, so nothing is ever missing. At most PXMAX play at once;
     other people's blows stop at PXCROWD, so a crowded fight stays readable; both are halved when frames run long. Options > Reduced effects keeps blood and sparks small,
     and leaves out the bursts of light, the rising souls and half of the particles. ----- */
  const PXS = typeof PXART !== 'undefined' ? PXART : {}, PXI = {}, PXL = [], PXMAX = 40, PXCROWD = 14, PXSC = 2;
  let pxOff = /[?&]fx=old\b/.test(typeof location !== 'undefined' ? location.search : ''), pxQ = Object.keys(PXS).filter(k => !PXS[k].lazy), pxTick = 0;
  const less = () => typeof SETTINGS !== 'undefined' && SETTINGS.fx === 'reduced';
  function pxLoad() {   // one sheet every few frames, decoded off the main thread
    if (pxOff || !pxQ.length || pxTick++ % 6 || !SF_ART.st.quiet) return; const k = pxQ.shift(), im = SF_ART.img(PXS[k].src, { low: true });
    const ok = () => { PXI[k] = im; }; if (im.decode) im.decode().then(ok, () => { im.onload = ok; if (im.complete && im.naturalWidth) ok(); }); else im.onload = ok;
  }
  const pxWant = {};
  const pxHas = k => { if (pxOff) return false; if (PXI[k]) return true; if (PXS[k] && PXS[k].lazy && !pxWant[k]) { pxWant[k] = 1; pxQ.unshift(k); } return false; };   // a lazy sheet starts to decode the first time it is asked for
  /* the spell parts are painted once in greys; this gives them a spell's four colours (light to dark), the last PXTN kept */
  const PXT = new Map(), PXTN = 32;
  function tint(k, pal) {
    const key = k + pal.join(''); let c = PXT.get(key); if (c) { PXT.delete(key); PXT.set(key, c); return c; }
    const im = PXI[k], T = [pal[3], pal[2], pal[1], pal[0]].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); T.unshift(T[0].map(v => v * .55));
    c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const q = Math.max(0, Math.min(3.999, (a[i] - 48) / 207 * 4)), j = q | 0, u = q - j; for (let n = 0; n < 3; n++) a[i + n] = T[j][n] + (T[j + 1][n] - T[j][n]) * u; }
    g.putImageData(d, 0, 0); PXT.set(key, c); if (PXT.size > PXTN) PXT.delete(PXT.keys().next().value); return c;
  }
  const ramps = new Map(), rampOf = c => { let q = ramps.get(c); if (!q) { const h = [1, 3, 5].map(i => parseInt(String(c).slice(i, i + 2), 16) || 0), m = (t, k) => '#' + h.map(v => Math.round(v + (t - v) * k).toString(16).padStart(2, '0')).join(''); ramps.set(c, q = [m(255, .6), c, m(20, .4), m(12, .75)]); } return q; };   // four tones from one colour
  function pxFrame(g, k, f, X, Y, sc, flip, rot, a, pal) {   // frame f of sheet k with its own origin at (X, Y)
    const A = PXS[k], im = PXI[k] && pal && A.tint ? tint(k, pal) : PXI[k]; if (!im) return; f = Math.max(0, Math.min(A.n - 1, f)); const sx_ = (f % A.cols) * A.w, sy_ = Math.floor(f / A.cols) * A.h;
    g.globalAlpha = a === undefined ? 1 : a; g.imageSmoothingEnabled = false;
    if (!flip && !rot) g.drawImage(im, sx_, sy_, A.w, A.h, Math.round(X - A.ox * sc), Math.round(Y - A.oy * sc), A.w * sc, A.h * sc);
    else { g.save(); g.translate(Math.round(X), Math.round(Y)); if (rot) g.rotate(rot); if (flip) g.scale(-1, 1); g.drawImage(im, sx_, sy_, A.w, A.h, -A.ox * sc, -A.oy * sc, A.w * sc, A.h * sc); g.restore(); }
    g.globalAlpha = 1;
  }
  function pxLoop(g, k, X, Y, sc, seed, a) { if (!pxHas(k)) return false; const A = PXS[k]; pxFrame(g, k, Math.floor(GT * A.fps + (seed || 0)) % A.n, X, Y, sc || PXSC, 0, 0, a); return true; }
  /* play sheet k once at a place in the world; o: z (px above the ground), sc, flip, rot, lt (its light: 'fire' | 'bolt' | 'magic'), kind,
     hold (seconds: a looping sheet keeps going that long), pri: what survives when too much happens at once (docs/art/EFFECTS_AUDIT.md):
     0 decoration and crafts, 1 other people's blows (crowd), 2 other people's spells, 3 your own blows and those on you, 4 danger */
  function px(k, x, y, o) {
    if (!pxHas(k)) return null; o = o || {}; const slow = frMs > 30 ? .5 : 1, pri = o.pri !== undefined ? o.pri : o.crowd ? 1 : 3;
    if (pri < 1 && slow < 1) return null;                                        // decoration goes first
    if (pri < 2 && PXL.length >= PXCROWD * slow) return null;                    // then other people's blows
    if (PXL.length >= PXMAX * slow) { let j = -1; for (let i = 0; i < PXL.length; i++) if (PXL[i].pri < pri && (j < 0 || PXL[i].pri < PXL[j].pri)) j = i; if (j < 0) return null; PXL.splice(j, 1); }   // full: the least important one makes room
    const A = PXS[k], L = Object.assign({ k, x, y, z: 0, sc: PXSC, flip: false, rot: 0, t0: GT, dur: A.n / A.fps, pri }, o); PXL.push(L); return L;
  }
  function drawPx(g, gnd) { for (const L of PXL) { if (GT < L.t0 || !!L.gnd !== !!gnd) continue;   // gnd: it lies on the ground, under everybody's feet
     pxFrame(g, L.k, PXS[L.k].loop ? Math.floor((GT - L.t0) * PXS[L.k].fps) % PXS[L.k].n : Math.floor((GT - L.t0) * PXS[L.k].fps), sx(L.x, L.y), sy(L.x, L.y, L.z), L.sc, L.flip, L.rot, 1, L.pal); } }
  const pxNear = (kind, x, y, s) => PXL.some(L => L.kind === kind && GT - L.t0 < s && Math.hypot(L.x - x, L.y - y) < 1.2);
  /* what a creature sheds when it is wounded: blood, bone, ichor or nothing (spirits, stone, water) */
  function shed(e) {
    const t = e && (e.kind === 'corpse' ? e.mon : e.kind === 'mon' || e.kind === 'pet' ? e.type : null); if (!t) return 'blood';
    const f = typeof ecoP === 'function' ? ecoP(t).f : '', art = (typeof MON !== 'undefined' && MON[t] && MON[t].art) || t;
    if (f === 'undead') return /wraith|spectre|ghost|shade/.test(t + art) ? '' : /skele|bone|lich|knight/.test(t + art) ? 'bone' : 'ichor';
    if (f === 'elementals' || f === 'constructs' || f === 'spirits') return ''; if (f === 'oozes' || f === 'arachnids') return 'ichor'; return 'blood';
  }
  const shedSheet = (e, big) => { const s = shed(e), dark = typeof SETTINGS !== 'undefined' && SETTINGS.gore === 'reduced'; return s === 'blood' ? (dark ? 'water_a' : big ? 'blood_c' : rn() < .5 ? 'blood_a' : 'blood_b') : s ? s + '_a' : ''; };
  /* a blow lands on t (called beside every impact sound offline, and from the server's hit events online) */
  function hit(t, src, kind, hx, lethal) {
    try { FEEL.blow(t, src, kind, hx, lethal); } catch (e) { }   // the knock, the flash and the camera's kick (src/fightfeel.js)
    if (pxOff || !t || t.x === undefined || kind === 'spell') return; hx = hx || {};
    if (kind === 'poison') { if (!pxNear('venom', t.x, t.y, .8)) px('venom', t.x, t.y, { sc: 1.5, crowd: t !== P, kind: 'venom' }); return; }
    const mine = t === P || src === P, crowd = !mine, z = ctrZ(t), from = src && src.x !== undefined && src !== t ? src : null, dx = from ? (t.x - from.x) - (t.y - from.y) : 1, flip = dx < 0;
    const fam = hx.w && hx.w.fam || '', at_ = h => z - h * PXSC;
    if (kind !== 'bleed' && !hx.area) {
      if (hx.blocked) { px('spark_a', t.x, t.y, { z: at_(20), flip: !flip, crowd, kind: 'hit' }); return; }   // steel on a shield: sparks fly back at the striker, no wound
      if (beast(src)) { if (!less()) px('claw', t.x, t.y, { z: z - 26 * 1.2, sc: 1.2, flip, crowd, kind: 'hit' }); }   // teeth and claws strike no sparks
      else if (hx.ranged) px('spark_b', t.x, t.y, { z: z - 20 * 1.3, sc: 1.3, flip, crowd, kind: 'hit' });
      else if (/Hammer|Mace|Unarmed|Staff/.test(fam)) px('thud', t.x, t.y, { z: z - 22 * 1.3, sc: 1.3, flip, crowd, kind: 'hit' });
      else px(rn() < .5 ? 'spark_a' : 'spark_b', t.x, t.y, { z: z - 20 * 1.3, sc: 1.3, flip, crowd, kind: 'hit' });
    }
    const s = shedSheet(t, lethal && !less()); if (s) px(s, t.x, t.y, { z: at_(24), flip, crowd, kind: 'blood' });
  }
  /* a creature that fights with its own body, not with a weapon */
  const beast = e => { if (!e || (e.kind !== 'mon' && e.kind !== 'pet') || !e.type || !MON[e.type] || MON[e.type].scout) return false; const f = typeof ecoP === 'function' ? ecoP(e.type).f : ''; return !/orcs|criminals|undead|giants|constructs|elementals|lizardfolk|oozes/.test(f); };
  /* the weapon's path through the air: an edge cuts an arc, a point thrusts, blunt weapons and claws have only their impact */
  function swing(a, t, fam) {
    try { FEEL.swing(a, t, fam); } catch (e) { }   // the step into the blow (src/fightfeel.js)
    if (pxOff || !a || !t || a.x === undefined || t.x === undefined) return; const k = /Dagger/.test(fam) ? 'thrust' : /Sword|Glaive|Polearm|Axe/.test(fam) ? 'slash' : ''; if (!k || beast(a)) return;
    const dx = sx(t.x, t.y) - sx(a.x, a.y), dy = sy(t.x, t.y) - sy(a.x, a.y), flip = dx < 0, q = k === 'slash' ? .3 : .45, ang = Math.atan2(dy, Math.abs(dx) + .01);
    px(k, a.x + (t.x - a.x) * q, a.y + (t.y - a.y) * q, { z: k === 'slash' ? 6 : -26, sc: k === 'slash' ? .95 : .7, flip, rot: (flip ? -1 : 1) * ang * (k === 'slash' ? .5 : 1), crowd: a !== P && t !== P, kind: 'swing' });
  }
  /* a weapon's special blow went off (procFeedback, offline and online): its own mark beside the word overhead */
  function proc(id, a, t, dur) {
    if (pxOff || !t || t.x === undefined) return; const crowd = a !== P && t !== P, z = ctrZ(t), flip = a && a.x !== undefined ? (t.x - a.x) - (t.y - a.y) < 0 : false, S = shedSheet(t, !less());
    if (/crushing|concussion|stagger|staminadrain/.test(id)) { px('thud', t.x, t.y, { z: z - 22 * 1.3, sc: 1.3, flip, crowd, kind: 'hit' }); px('dust', t.x, t.y, { pal: PAL.earth, sc: .6, crowd }); }
    else if (id === 'paralyzing') px('snare', t.x, t.y, { sc: 1.3, crowd, kind: 'snare' });
    else if (/armour|shield/.test(id)) { px('spark_a', t.x, t.y, { z: z - 30, sc: 1.6, flip, crowd }); px('spark_b', t.x, t.y, { z: z - 30, sc: 1.6, flip: !flip, crowd }); }
    else if (/bleeding|deepwound|hamstring|precision/.test(id)) { if (S) px(S, t.x, t.y, { z: id === 'hamstring' ? -14 : z - 48, flip, crowd, kind: 'blood' }); }
    else if (/doublestrike|cleave|riposte/.test(id)) px('slash', t.x, t.y, { z: 0, sc: id === 'cleave' ? 1.5 : 1.15, flip: !flip, crowd, kind: 'swing', t0: GT + .08 });
  }
  /* a creature's slam: the ground jumps over the whole circle it strikes */
  function slam(e, r) {
    if (pxOff || !pxHas('dust')) return false; r = r || 2; px('dust', e.x, e.y, { pal: PAL.earth, sc: Math.max(.9, Math.min(2.6, r * .72)), pri: 4 });
    burst(e.x, e.y, 4, 10 + r * 4, PAL.earth, { sp: 1.2 + r * .7, up0: 40, up1: 130, g: 240, c0: 1, c1: 3, sz: 3, life: .8 }); live({ t: 'cracks', x: e.x, y: e.y, dur: 1.1, r: r * .35 }); return true;
  }
  /* breath from a mouth towards a place: 'fire' | 'frost' | 'venom', for as long as sec; size 1 reaches about 4 m */
  function breath(kind, from, to, sec, size, mouth) {
    const k = 'breath_' + kind; if (!PXS[k]) return false; const z = mouth || 44, X0 = sx(from.x, from.y), Y0 = sy(from.x, from.y, z), X1 = sx(to.x, to.y), Y1 = sy(to.x, to.y, 12);
    return !!px(k, from.x, from.y, { z, sc: 1.4 * (size || 1), rot: Math.atan2(Y1 - Y0, X1 - X0), dur: sec || 1.2, pri: 4, lt: kind === 'fire' ? 'fire' : 'magic' });
  }
  /* something is called into the world: a dark gate opens on the ground (summons, altars, raiders) */
  const arrive = (x, y, sc) => !!px('gatein', x, y, { gnd: 1, sc: sc || .85, pri: 2, lt: 'magic', kind: 'gate' });
  /* painted fire props whose flame moves: [the picture without its flame, sheet, x, y (px from the prop's foot), scale] */
  const FIRES = { cp_fire: ['cp_fire_cold', 'campfire', 0, 0, .9], td_brazier: [0, 'flame', 0, -10, .9], td_torch_post: [0, 'flame', 0, -87, .55], gm_brazier: [0, 'flame', 0, -33, 1], wh_brazier: [0, 'flame', 0, -33, 1], sr_brazier: [0, 'flame_pale', 0, -40, .9], td_inn_fireplace: [0, 'flame', 5, -10, .7], forge_hearth: [0, 'flame', -1, -24, .7] };
  const fireCold = id => { const F = FIRES[id]; return F && F[0] && pxHas(F[1]) ? F[0] : id; };
  function fireOver(g, id, X, Y) { const F = FIRES[id]; if (F) pxLoop(g, F[1], X + F[2], Y + F[3], F[4], (X + Y) % 97); }
  /* somebody or something falls: dust off the ground, and a person's soul leaves the body */
  function fell(e, person) {
    if (pxOff || !e || e._pxFell) return; e._pxFell = true; const mine = e.mine || e === P, d = e.mon || e.type ? MON[e.mon || e.type] : null, size = d ? Math.max(.6, Math.min(1.6, d.size || 1)) : 1;
    px('fall', e.x, e.y, { sc: PXSC * size, crowd: !mine, t0: GT + .25 });
    if (person && !less()) px('soul', e.x, e.y, { crowd: !mine, t0: GT + .7, lt: 'magic' });
  }

  /* ----- particles ----- */
  function part(x, y, z, vx, vy, vz, life, sz, c, o) {
    if (PA.length >= MAXP) return; if (dens < 1 && rn() > dens) return;
    const p = { x, y, z, vx, vy, vz, age: 0, life, sz, c, g: 0, d: 0, k: 0, grow: 0, a: 1 }; if (o) Object.assign(p, o); PA.push(p);
  }
  const N = n => Math.max(1, Math.round(n * dens));
  const ev = r => dt > 0 && rn() < r * dt, em = r => dt > 0 ? Math.floor(r * dt + rn()) : 0;   // ev: true about r times a second; em: how many of r a second to emit this frame   // true about r times a second (frame-rate independent)
  function burst(x, y, z, n, pal, o) {   // radial spray on the ground plane with an upward bias
    o = o || {};
    for (let i = 0; i < N(n * 1.4); i++) { const a = rn() * TAU, s = rr(.4, 1) * (o.sp || 2.2); part(x, y, z, Math.cos(a) * s, Math.sin(a) * s, rr(o.up0 === undefined ? 20 : o.up0, o.up1 === undefined ? 80 : o.up1), rr(.35, 1) * (o.life || .7), o.sz || (rn() < .4 ? 3 : 2), pal[ri(o.c0 === undefined ? 0 : o.c0, o.c1 === undefined ? 2 : o.c1)], { g: o.g === undefined ? 160 : o.g, d: o.d === undefined ? 1.4 : o.d, k: o.k || 0 }); }
  }
  function live(o) { if (LV.length >= MAXL) return null; o.t0 = GT; LV.push(o); return o; }
  function ring(x, y, r0, r1, dur, c, o) { return live(Object.assign({ t: 'ring', x, y, r0, r1: r1 * 1.2, dur: dur * 1.15, c, w: 2.5, z: 0 }, o || {})); }
  function flash(x, y, z, r, dur, c, o) { return live(Object.assign({ t: 'flash', x, y, z, r: r * 1.45, dur: dur * 1.25, c }, o || {})); }
  function helix(x, y, z0, z1, rad, dur, c, o) { return live(Object.assign({ t: 'helix', x, y, z0, z1, rad, dur, c, turns: 2, dir: 1, n: 2 }, o || {})); }
  function pillar(x, y, h, w, dur, pal, o) { return live(Object.assign({ t: 'pillar', x, y, h, w, dur, pal }, o || {})); }
  function flames(x, y, w, h, dur, pal, o) { return live(Object.assign({ t: 'flames', x, y, w, h, dur, pal }, o || {})); }
  function rune(x, y, r, dur, pal, o) { return live(Object.assign({ t: 'rune', x, y, r, dur, pal, spin: 1 }, o || {})); }
  function dome(x, y, r, h, dur, c, o) { return live(Object.assign({ t: 'dome', x, y, r, h, dur, c }, o || {})); }
  function bolt(x0, y0, z0, x1, y1, z1, dur, c, o) { return live(Object.assign({ t: 'bolt', x0, y0, z0, x1, y1, z1, dur, c, seedT: -1 }, o || {})); }
  function cross(x, y, z, s, c, a) { return { x, y, z, s, c, a }; }

  function pxBolt(a) {   // one strike from the sky; the spell and its 'bolt' record both ask for it, so the second one is answered by the first
    if (pxNear('bolt', a.x, a.y, .3)) return true; if (!px('bolt', a.x, a.y, { sc: 1.15, flip: rn() < .5, lt: 'bolt', kind: 'bolt' })) return false;
    if (!less()) flash(a.x, a.y, 14, 34, .25, PAL.bolt[1]); live({ t: 'scorch', x: a.x, y: a.y, dur: 1.8, r: .55 }); return true;
  }

  /* ================= recipes: what a spell does where it lands (at = {x, y, e}) ================= */
  const R = {
    none() { },
    heal(a, P_) { anim('rise', a.x, a.y, 0, P_, 1.3); const z = ctrZ(a.e); for (let i = 0; i < N(7); i++) part(a.x + rr(-.35, .35), a.y + rr(-.35, .35), rr(0, z), 0, 0, rr(28, 56), rr(.7, 1.2), 3, i % 3 ? P_[1] : P_[0], { k: 5, d: .4 }); flash(a.x, a.y, z, 22, .5, P_[1]); ring(a.x, a.y, .2, .9, .7, P_[1]); },
    mend2(a, P_) { R.heal(a, P_); helix(a.x, a.y, 0, ctrZ(a.e) * 1.8, 16, 1, P_[0], { turns: 3 }); ring(a.x, a.y, .3, 1.5, .9, P_[0], { w: 3 }); flash(a.x, a.y, 8, 34, .6, P_[0]); },
    cure(a, P_) { helix(a.x, a.y, 0, 46, 13, .9, P_[1], { turns: 2.5 }); for (let i = 0; i < N(6); i++) part(a.x + rr(-.3, .3), a.y + rr(-.3, .3), rr(30, 56), 0, 0, rr(-40, -20), .8, 2, P_[0], { g: 0 }); ring(a.x, a.y, .2, 1, .7, P_[2]); },
    circle(a, P_, sp) { const r = sp && sp.radius || 3; rune(a.x, a.y, Math.min(r, 3.4), 1.3, P_, { spin: .6 }); helix(a.x, a.y, 0, 50, r * 14, 1.1, P_[1], { turns: 1.5 }); flash(a.x, a.y, 10, 40, .6, P_[1]); },
    boon(a, P_) { const z = ctrZ(a.e); helix(a.x, a.y, 0, z * 2, 14, 1, P_[1], { turns: 2.5 }); ring(a.x, a.y, .2, .8, .6, P_[0]); for (let i = 0; i < N(8); i++) part(a.x + rr(-.35, .35), a.y + rr(-.35, .35), rr(0, 20), 0, 0, rr(40, 80), rr(.6, 1), 2, P_[i % 2], { k: 4, d: .3 }); flash(a.x, a.y, z, 20, .5, P_[1]); },
    hex(a, P_) { const z = ctrZ(a.e); helix(a.x, a.y, z * 2, 0, 15, 1, P_[2], { turns: 2, dir: -1 }); ring(a.x, a.y, .8, .15, .8, P_[2], { w: 2 }); for (let i = 0; i < N(8); i++) part(a.x + rr(-.4, .4), a.y + rr(-.4, .4), z * 1.8 + rr(0, 12), 0, 0, rr(-70, -30), rr(.5, .9), 2, P_[i % 3 + 1], { g: 0 }); flash(a.x, a.y, 4, 26, .8, P_[3]); },
    circlehex(a, P_, sp) { const r = sp && sp.radius || 4; rune(a.x, a.y, Math.min(3.6, r), 1.4, P_, { spin: -.7 }); R.hex(a, P_); },
    ward(a, P_) { const z = ctrZ(a.e); dome(a.x, a.y, .75, z * 1.9, 1.4, P_[1]); ring(a.x, a.y, .3, .95, .8, P_[0]); for (let i = 0; i < N(6); i++) { const t = rn() * TAU; part(a.x + Math.cos(t) * .6, a.y + Math.sin(t) * .6, rr(4, z * 1.6), 0, 0, rr(6, 22), .9, 2, P_[i % 2], { k: 4, d: .2 }); } },
    mirror(a, P_) { const z = ctrZ(a.e); dome(a.x, a.y, .8, z * 2, 1.6, '#e8f4ff'); for (let i = 0; i < 3; i++) flash(a.x, a.y, z * (.5 + i * .5), 14 + i * 4, .5 + i * .15, P_[0]); },
    sight(a, P_) { const z = ctrZ(a.e) * 1.7; flash(a.x, a.y, z, 24, .7, P_[1]); ring(a.x, a.y, .1, .6, .7, P_[1]); for (let i = 0; i < N(5); i++) part(a.x, a.y, z, rr(-.8, .8), rr(-.8, .8), rr(0, 20), .6, 2, P_[0], { d: 2, k: 4 }); },
    veil(a, P_) { const z = ctrZ(a.e); for (let i = 0; i < N(18); i++) part(a.x + rr(-.28, .28), a.y + rr(-.28, .28), rr(2, z * 2), rr(-.2, .2), rr(-.2, .2), rr(8, 36), rr(.6, 1.1), 2, P_[i % 3], { k: 4, d: .5 }); ring(a.x, a.y, .2, .8, .8, P_[2]); },
    unveil(a, P_, sp) { const r = sp && sp.radius || 4; ring(a.x, a.y, .2, Math.min(r, 5), 1.1, P_[1], { w: 3 }); ring(a.x, a.y, .1, Math.min(r, 5) * .7, 1.1, P_[0]); flash(a.x, a.y, 16, 40, .7, P_[0]); for (let i = 0; i < N(14); i++) { const t = rn() * TAU, d = rr(.5, Math.min(r, 5)); part(a.x + Math.cos(t) * d, a.y + Math.sin(t) * d, rr(0, 10), 0, 0, rr(10, 40), rr(.5, 1), 2, P_[i % 2], { k: 4 }); } },
    harm(a, P_) { anim('spark', a.x, a.y, ctrZ(a.e), P_, 1.4); const z = ctrZ(a.e); flash(a.x, a.y, z, 28, .35, P_[0]); live({ t: 'slash', x: a.x, y: a.y, z, dur: .42, c: P_[1], c2: P_[0] }); burst(a.x, a.y, z, 12, P_, { sp: 1.6, up0: 0, up1: 50, g: 120, c0: 1, c1: 3 }); ring(a.x, a.y, .1, .8, .5, P_[2]); },
    arrow(a, P_) { anim('spark', a.x, a.y, ctrZ(a.e), P_, 1.3); const z = ctrZ(a.e); flash(a.x, a.y, z, 26, .35, P_[0]); live({ t: 'star', x: a.x, y: a.y, z, dur: .35, c: P_[0], c2: P_[1], r: 16 }); burst(a.x, a.y, z, 10, P_, { sp: 1.8, up0: -10, up1: 50, g: 130, c0: 0, c1: 2 }); },
    fire(a, P_) { anim('boom', a.x, a.y, ctrZ(a.e), P_, 1.6); const z = ctrZ(a.e); flash(a.x, a.y, z, 90, .45, P_[1]); flash(a.x, a.y, z, 50, .3, P_[0]); flames(a.x, a.y, 38, 60, 1, P_); live({ t: 'shock', x: a.x, y: a.y, dur: .55, r: 1.7, c: P_[1], c2: P_[0] }); ring(a.x, a.y, .1, 1.8, .6, P_[2], { w: 3 }); live({ t: 'scorch', x: a.x, y: a.y, dur: 2, r: .9 }); burst(a.x, a.y, z, 34, P_, { sp: 3.2, up0: 30, up1: 150, g: 200, c0: 0, c1: 2, life: 1.1, sz: 3 }); for (let i = 0; i < N(6); i++) part(a.x + rr(-.3, .3), a.y + rr(-.3, .3), z * .6, rr(-.3, .3), rr(-.3, .3), rr(20, 50), rr(.7, 1.2), 7, '#3a2a24', { k: 2, grow: 10, g: -10, a: .55 }); },
    blast(a, P_) { anim('boom', a.x, a.y, ctrZ(a.e), P_, 2.8); const z = ctrZ(a.e); flash(a.x, a.y, z, 130, .6, P_[1]); flash(a.x, a.y, z, 70, .4, P_[0]); flames(a.x, a.y, 66, 96, 1.2, P_); live({ t: 'scorch', x: a.x, y: a.y, dur: 2.5, r: 1.4 }); live({ t: 'shock', x: a.x, y: a.y, dur: .7, r: 3.4, c: P_[0], c2: P_[2] }); ring(a.x, a.y, .2, 3.4, .8, P_[1], { w: 4 }); burst(a.x, a.y, z, 36, P_, { sp: 3.6, up0: 30, up1: 140, g: 200, life: 1 }); for (let i = 0; i < N(9); i++) part(a.x + rr(-.5, .5), a.y + rr(-.5, .5), z * .5, rr(-.6, .6), rr(-.6, .6), rr(15, 45), rr(.8, 1.4), 8, '#34281f', { k: 2, grow: 12, g: -8, a: .6 }); },
    pillar(a, P_) { anim('boom', a.x, a.y, 12, P_, 1.4); flames(a.x, a.y, 46, 150, 1.4, P_); flames(a.x, a.y, 24, 190, 1.4, P_); ring(a.x, a.y, .2, 1.6, .9, P_[1], { w: 3 }); live({ t: 'scorch', x: a.x, y: a.y, dur: 2.5, r: .9 }); flash(a.x, a.y, 30, 70, .9, P_[1]); burst(a.x, a.y, 6, 20, P_, { sp: 1.6, up0: 90, up1: 220, g: -30, life: 1.3 }); },
    storm(a, P_) { if (pxBolt(a)) return; anim('strike', a.x, a.y, 0, P_, 1.6); anim('spark', a.x, a.y, ctrZ(a.e), P_, 1.2); const z = ctrZ(a.e); flash(a.x, a.y, z, 48, .3, P_[0]); ring(a.x, a.y, .1, 1.2, .45, P_[1], { w: 2 }); burst(a.x, a.y, 4, 14, P_, { sp: 3, up0: 0, up1: 60, g: 100, c0: 0, c1: 1, life: .5, k: 3 }); live({ t: 'scorch', x: a.x, y: a.y, dur: 1.4, r: .6 }); },
    chain(a, P_) { anim('strike', a.x, a.y, 0, P_, 2); flash(a.x, a.y, 10, 50, .35, P_[0]); ring(a.x, a.y, .2, 2.2, .6, P_[1], { w: 2 }); for (let i = 0; i < N(6); i++) { const t = rn() * TAU; bolt(a.x, a.y, 4, a.x + Math.cos(t) * rr(1.5, 3), a.y + Math.sin(t) * rr(1.5, 3), 4, .35, P_[1], { arcs: 1 }); } },
    mind(a, P_) { const z = ctrZ(a.e) * 1.9; for (let i = 0; i < 4; i++) ring(a.x, a.y, .15, .7 + i * .12, .6 + i * .12, P_[i % 2 + 1], { z: z + i * 4, w: 2, delay: i * .07 }); flash(a.x, a.y, z, 24, .5, P_[0]); for (let i = 0; i < N(8); i++) { const t = rn() * TAU; part(a.x + Math.cos(t) * .4, a.y + Math.sin(t) * .4, z + rr(-8, 8), -Math.sin(t) * 1.2, Math.cos(t) * 1.2, rr(-10, 40), .7, 2, P_[i % 3], { k: 4, d: 1.5 }); } },
    aether(a, P_) { anim('spark', a.x, a.y, ctrZ(a.e), P_, 1.7); const z = ctrZ(a.e); flash(a.x, a.y, z, 40, .4, P_[1]); ring(a.x, a.y, .1, 1.2, .5, P_[1], { w: 3 }); burst(a.x, a.y, z, 14, P_, { sp: 2.4, up0: -10, up1: 70, g: 80, c0: 0, c1: 1, k: 3, life: .6 }); live({ t: 'star', x: a.x, y: a.y, z, dur: .4, c: P_[0], c2: P_[1], r: 22 }); },
    poison(a, P_) { const z = ctrZ(a.e); for (let i = 0; i < N(10); i++) part(a.x + rr(-.3, .3), a.y + rr(-.3, .3), rr(0, z), 0, 0, rr(18, 50), rr(.6, 1.1), ri(3, 5), P_[i % 3], { k: 6, d: .3 }); ring(a.x, a.y, .1, .8, .7, P_[2]); flash(a.x, a.y, z, 26, .6, P_[2]); },
    blink(a, P_) { const z = ctrZ(a.e); flash(a.x, a.y, z, 40, .35, P_[0]); ring(a.x, a.y, 1, .1, .35, P_[1]); burst(a.x, a.y, z, 18, P_, { sp: 1.8, up0: -30, up1: 60, g: 0, d: 2.2, c0: 0, c1: 1, k: 4, life: .6 }); },
    recall(a, P_) { const z = ctrZ(a.e); pillar(a.x, a.y, 120, 24, 1.1, P_, { soft: 1 }); ring(a.x, a.y, .2, 1.3, .9, P_[1], { w: 3 }); rune(a.x, a.y, 1.1, 1.2, P_); helix(a.x, a.y, 0, 90, 14, .9, P_[0], { turns: 3 }); },
    markrune(a, P_) { rune(a.x, a.y, .9, 1.4, P_, { spin: 1.4 }); flash(a.x, a.y, 6, 30, .6, P_[1]); for (let i = 0; i < N(8); i++) part(a.x + rr(-.5, .5), a.y + rr(-.5, .5), 0, 0, 0, rr(20, 60), .8, 2, P_[i % 2], { k: 4, d: .3 }); },
    lock(a, P_) { flash(a.x, a.y, 14, 24, .5, P_[1]); ring(a.x, a.y, .1, .6, .5, P_[2]); live({ t: 'glyph', x: a.x, y: a.y, z: 26, dur: .9, c: P_[0], kind: 'lock' }); },
    unlock(a, P_) { flash(a.x, a.y, 14, 24, .5, P_[1]); ring(a.x, a.y, .1, .6, .5, P_[1]); live({ t: 'glyph', x: a.x, y: a.y, z: 26, dur: .9, c: P_[0], kind: 'open' }); burst(a.x, a.y, 14, 8, P_, { sp: 1.2, up0: 10, up1: 50, g: 80 }); },
    trap(a, P_) { ring(a.x, a.y, .1, .7, .6, P_[2], { w: 2 }); live({ t: 'glyph', x: a.x, y: a.y, z: 26, dur: 1, c: P_[1], kind: 'rune' }); burst(a.x, a.y, 14, 8, P_, { sp: 1, up0: 10, up1: 40, g: 60 }); },
    disarm(a, P_) { ring(a.x, a.y, .1, .7, .6, P_[1]); burst(a.x, a.y, 14, 10, P_, { sp: 1.6, up0: 10, up1: 50, g: 100, c0: 0, c1: 1 }); },
    farhand(a, P_) { flash(a.x, a.y, 24, 30, .5, P_[1]); live({ t: 'glyph', x: a.x, y: a.y, z: 28, dur: .9, c: P_[0], kind: 'hand' }); ring(a.x, a.y, .1, .7, .6, P_[1]); },
    conjure(a, P_) { const z = ctrZ(a.e); for (let i = 0; i < N(12); i++) part(a.x + rr(-.4, .4), a.y + rr(-.4, .4), z + rr(20, 40), 0, 0, rr(-60, -30), rr(.5, .8), 3, P_[i % 3], { g: 60 }); flash(a.x, a.y, z, 30, .5, P_[1]); ring(a.x, a.y, .1, .6, .5, P_[1]); },
    drain(a, P_, sp, src) { const z = ctrZ(a.e); const s = src || P, up = (sp && sp.id === 'magery.53'); live({ t: 'stream', x: a.x, y: a.y, z, e0: a.e, e1: s, dur: .9, c: P_[1], c2: P_[0] }); flash(a.x, a.y, z, 24, .6, P_[1]); ring(a.x, a.y, .8, .1, .6, P_[1]); if (up) flash(s.x, s.y, ctrZ(s), 30, .9, P_[0]); },
    bind(a, P_) { for (let i = 0; i < 3; i++) ring(a.x, a.y, .7 + i * .05, .22, .7 + i * .12, P_[i % 2 + 1], { z: 6 + i * 9, w: 2, delay: i * .08 }); burst(a.x, a.y, 10, 10, P_, { sp: 1, up0: 10, up1: 50, g: 60, k: 3 }); flash(a.x, a.y, 14, 28, .6, P_[1]); },
    dispel(a, P_) { flash(a.x, a.y, 20, 50, .35, P_[0]); live({ t: 'star', x: a.x, y: a.y, z: 22, dur: .5, c: P_[0], c2: P_[1], r: 28 }); ring(a.x, a.y, .2, 1.8, .6, P_[1], { w: 2 }); burst(a.x, a.y, 14, 18, P_, { sp: 3, up0: 0, up1: 60, g: 20, c0: 0, c1: 1, k: 4, life: .6 }); },
    banish(a, P_, sp) { const r = sp && sp.radius; if (r) ring(a.x, a.y, .2, Math.min(r, 5), .9, P_[1], { w: 3 }); R.dispel(a, P_); },
    summon(a, P_) { rune(a.x, a.y, 1.15, 1.6, P_, { spin: 1.1 }); pillar(a.x, a.y, 90, 30, 1.3, P_, { soft: 1 }); flash(a.x, a.y, 24, 56, 1, P_[1]); burst(a.x, a.y, 4, 16, P_, { sp: 1.4, up0: 40, up1: 140, g: -20, k: 4, life: 1.1 }); },
    raise(a, P_) { pillar(a.x, a.y, 160, 30, 1.8, P_, { soft: 1 }); rune(a.x, a.y, 1.2, 1.8, P_, { spin: .5 }); helix(a.x, a.y, 0, 100, 12, 1.5, P_[0], { turns: 3 }); flash(a.x, a.y, 40, 70, 1.4, P_[0]); },
    shape(a, P_) { const z = ctrZ(a.e); for (let i = 0; i < N(18); i++) part(a.x + rr(-.35, .35), a.y + rr(-.35, .35), rr(0, z * 2), 0, 0, rr(10, 40), rr(.5, 1), 3, P_[i % 3], { k: 2, grow: 6, a: .7 }); flash(a.x, a.y, z, 40, .6, P_[1]); ring(a.x, a.y, .2, 1, .6, P_[2]); },
    quake(a, P_, sp) { const r = sp && sp.radius || 4; for (let i = 0; i < 3; i++) ring(a.x, a.y, .2, Math.min(r, 5) * (.5 + i * .25), .6 + i * .15, P_[i === 0 ? 0 : 1], { w: 3 - i * .6, delay: i * .1 }); live({ t: 'shock', x: a.x, y: a.y, dur: .8, r: Math.min(r, 5), c: P_[1], c2: P_[2] }); burst(a.x, a.y, 4, 26, P_, { sp: 4, up0: 40, up1: 150, g: 240, c0: 1, c1: 3, sz: 3, life: .9 }); live({ t: 'cracks', x: a.x, y: a.y, dur: 2.2, r: Math.min(r, 5) }); },
    meteor(a, P_) { anim('boom', a.x, a.y, 8, PAL.fire, 2); flash(a.x, a.y, 12, 60, .5, P_[1]); ring(a.x, a.y, .2, 2, .7, P_[1], { w: 3 }); },
    wallcast(a, P_) { flash(a.x, a.y, 14, 34, .5, P_[1]); ring(a.x, a.y, .2, 1, .6, P_[1]); burst(a.x, a.y, 4, 10, P_, { sp: 1.4, up0: 20, up1: 80, g: 60 }); },
  };

  /* the same moments from the painted parts, in the spell's colours; whatever has no line here keeps its recipe above */
  const own = a => a.e === P, sp1 = (k, a, P_, o) => px(k, a.x, a.y, Object.assign({ pal: P_, sc: 1.4, pri: !a.e || own(a) ? 4 : 2, lt: 'magic', kind: 'magic' }, o || {}));
  const spark = (a, P_, o) => sp1('glint', a, P_, Object.assign({ z: ctrZ(a.e), sc: 1.5 }, o || {})), mark = (a, P_, r_) => sp1('seal', a, P_, { gnd: 1, sc: Math.max(.6, Math.min(2.2, (r_ || 1.2) * .8)) });
  /* per-spell accents: where on the body a spell works says what it does (feet = quickness, head = wits, chest = strength) */
  const K = sp => String(sp && sp.id || '').slice(-2), head = a => ctrZ(a.e) * 1.75, own_ = a => !a.e || own(a);
  const fall = (a, n, pal, z0, o) => { for (let i = 0; i < N(n); i++) { const t = rn() * TAU, s = rr(.3, 1.1); part(a.x + Math.cos(t) * .25, a.y + Math.sin(t) * .25, z0 + rr(-8, 8), Math.cos(t) * s, Math.sin(t) * s, rr(10, 60), rr(.5, .9), rn() < .4 ? 3 : 2, pal[ri(1, 3)], Object.assign({ g: 220, d: .6 }, o || {})); } };   // drops shaken off a body
  const streaks = (a, n, pal, z, sp_) => { for (let i = 0; i < N(n); i++) { const t = rn() * TAU, r_ = rr(.25, .6); part(a.x + Math.cos(t) * r_, a.y + Math.sin(t) * r_, z + rr(-4, 6), -Math.sin(t) * sp_, Math.cos(t) * sp_, rr(-5, 25), rr(.25, .5), 3, pal[ri(0, 1)], { k: 3, d: 1.5 }); } };   // quick lines whirling round
  const arcs = (a, n, pal, z, len) => { for (let i = 0; i < N(n); i++) { const t = rn() * TAU, l = rr(.5, 1) * len; bolt(a.x, a.y, z, a.x + Math.cos(t) * l, a.y + Math.sin(t) * l, z + rr(-20, 14), rr(.16, .3), pal[1], { arcs: 1 }); } };
  const RP = {
    heal(a, P_) { R.heal(a, P_); sp1('rise', a, P_, { sc: 1.6 }); },
    mend2(a, P_) { R.heal(a, P_); sp1('rise', a, P_, { sc: 2.2 }); sp1('shaft', a, P_, { sc: 1.05 }); mark(a, P_, .9); },
    cure(a, P_) { sp1('rise', a, P_, { sc: 1.9 }); fall(a, 12, PAL.venom, ctrZ(a.e)); flash(a.x, a.y, ctrZ(a.e), 26, .5, P_[1]); },   // the venom is shaken out of the body
    boon(a, P_, sp) { const k = K(sp), z = ctrZ(a.e);
      if (k === '09') { sp1('rise', a, P_, { sc: 1.8 }); streaks(a, 16, P_, 6, 3.2); sp1('smoke', a, P_, { sc: .7, z: -34, lt: '' }); }                      // quick feet: wind round the ankles
      else if (k === '10') { sp1('rise', a, P_, { sc: 1.6 }); spark(a, P_, { z: head(a), sc: 1.5 }); flash(a.x, a.y, head(a), 22, .6, P_[1]); }               // quick wits: light at the brow
      else if (k === '16') { sp1('rise', a, P_, { sc: 1.9 }); px('dust', a.x, a.y, { pal: PAL.earth, sc: .5, pri: own_(a) ? 3 : 1 }); flash(a.x, a.y, z, 34, .5, P_[1]); burst(a.x, a.y, 2, 8, PAL.earth, { sp: 1.6, up0: 30, up1: 90, g: 240, c0: 1, c1: 3, sz: 3 }); }   // strength: the ground feels it
      else if (k === '17') { sp1('shaft', a, P_, { sc: 1.15 }); sp1('rise', a, P_, { sc: 2.2 }); mark(a, P_, 1); }                                             // all three: light from above
      else { sp1('rise', a, P_, { sc: 1.8 }); flash(a.x, a.y, z, 22, .5, P_[1]); } },
    sight(a, P_) { spark(a, P_, { z: head(a), sc: 1.6 }); sp1('rise', a, P_, { sc: 1.4 }); flash(a.x, a.y, head(a), 30, .8, P_[0]); },
    circle(a, P_, sp) { const r = sp && sp.radius || 3; mark(a, P_, r); sp1(K(sp) === '26' ? 'shell' : 'rise', a, P_, { sc: 2.2 }); if (K(sp) === '25') fall(a, 16, PAL.venom, 30); flash(a.x, a.y, 14, 46, .6, P_[1]); },
    hex(a, P_, sp) { const k = K(sp), z = ctrZ(a.e);
      if (k === '01') { sp1('sink', a, P_, { sc: 1.6 }); px('snare', a.x, a.y, { sc: .85, dur: 1.1, pri: own_(a) ? 3 : 2, kind: 'trip' }); fall(a, 8, P_, 8, { g: 120 }); }   // the feet are caught
      else if (k === '03') { sp1('sink', a, P_, { sc: 1.5 }); sp1('smoke', a, P_, { sc: .8, z: head(a) - 34, lt: '' }); sp1('smoke', a, PAL.grey, { sc: .6, z: head(a) - 26, lt: '', t0: GT + .15 }); }   // fog settles on the head
      else if (k === '08') { sp1('sink', a, P_, { sc: 1.8 }); fall(a, 18, P_, z + 6, { g: 300 }); for (let i = 0; i < N(8); i++) part(a.x + rr(-.2, .2), a.y + rr(-.2, .2), z + rr(-6, 10), 0, 0, rr(-90, -50), rr(.4, .7), 3, P_[ri(1, 2)], { k: 3 }); }   // the strength runs out of the body
      else { mark(a, P_, 1.1); sp1('sink', a, P_, { sc: 2.2 }); sp1('smoke', a, P_, { sc: .85, z: head(a) - 34, lt: '', t0: GT + .1 }); fall(a, 12, P_, z, { g: 260 }); } },
    circlehex(a, P_, sp) { mark(a, P_, sp && sp.radius || 3); sp1('sink', a, P_, { sc: 2.2 }); sp1('smoke', a, P_, { sc: 1.5, lt: '' }); },
    mind(a, P_) { const z = head(a); spark(a, P_, { z, sc: 2.2 }); sp1('sink', a, P_, { sc: 1.4 }); flash(a.x, a.y, z, 30, .4, P_[0]); for (let i = 0; i < N(14); i++) { const t = rn() * TAU; part(a.x, a.y, z, Math.cos(t) * 2.2, Math.sin(t) * 2.2, rr(-20, 50), rr(.3, .5), 3, P_[ri(0, 1)], { k: 3, d: 2 }); } },
    ward(a, P_, sp) { if (K(sp) === '07') { sp1('shell', a, P_, { sc: 1.5 }); burst(a.x, a.y, ctrZ(a.e), 16, P_, { sp: 2, up0: 0, up1: 70, g: 120, k: 3, c0: 0, c1: 1, life: .5 }); if (!less()) px('spark_a', a.x, a.y, { z: ctrZ(a.e) - 26, sc: 1.2, pri: own_(a) ? 3 : 1, t0: GT + .35 }); }   // the shell that strikes back spits sparks
      else { sp1('shell', a, P_, { sc: 1.55 }); mark(a, P_, .8); } },
    mirror(a, P_) { sp1('shell', a, P_, { sc: 1.55 }); sp1('shell', a, PAL.air, { sc: 1.3, flip: true, t0: GT + .14 }); spark(a, P_, { t0: GT + .3, sc: 1.8 }); },
    veil(a, P_, sp) { sp1('smoke', a, P_, { sc: 1.4, lt: '' }); if (K(sp) === '35') spark(a, PAL.hex, { z: head(a), sc: 1.2, t0: GT + .2 }); else for (let i = 0; i < N(14); i++) part(a.x + rr(-.3, .3), a.y + rr(-.3, .3), rr(0, ctrZ(a.e) * 2), 0, 0, rr(40, 110), rr(.4, .8), 2, PAL.air[ri(0, 1)], { k: 4 }); },
    shape(a, P_) { sp1('smoke', a, P_, { sc: 2, lt: '' }); spark(a, P_, { sc: 1.8 }); px('dust', a.x, a.y, { pal: P_, sc: .5, pri: own_(a) ? 3 : 1 }); },
    blink(a, P_) { sp1('smoke', a, P_, { sc: 1.5 }); spark(a, P_, { sc: 1.8 }); streaks(a, 12, P_, ctrZ(a.e), 2.4); flash(a.x, a.y, ctrZ(a.e), 36, .3, P_[0]); },
    unveil(a, P_, sp) { mark(a, P_, sp && sp.radius || 3); spark(a, P_, { sc: 2 }); }, conjure(a, P_) { spark(a, P_, { sc: 1.6 }); fall(a, 10, P_, ctrZ(a.e) + 20, { g: 160 }); },
    harm(a, P_) { spark(a, P_, { sc: 2 }); flash(a.x, a.y, ctrZ(a.e), 26, .3, P_[1]); const s_ = a.e && shedSheet(a.e); if (s_) px(s_, a.x, a.y, { z: ctrZ(a.e) - 48, kind: 'blood' }); fall(a, 10, P_, ctrZ(a.e)); },
    arrow(a, P_, sp, src) { const z = ctrZ(a.e), s_ = src || P, dx = a.x - s_.x, dy = a.y - s_.y, l = Math.hypot(dx, dy) || 1; spark(a, P_, { sc: 2 }); flash(a.x, a.y, z, 24, .25, P_[0]);
      for (let i = 0; i < N(9); i++) part(a.x, a.y, z + rr(-5, 5), dx / l * rr(2, 5) + rr(-.5, .5), dy / l * rr(2, 5) + rr(-.5, .5), rr(-10, 30), rr(.25, .45), 3, P_[ri(0, 1)], { k: 3, d: 2 }); },   // it goes clean through
    aether(a, P_) { const z = ctrZ(a.e); spark(a, P_, { sc: 2.6 }); flash(a.x, a.y, z, 52, .35, P_[1]); arcs(a, 6, P_, z, 1.3); burst(a.x, a.y, z, 12, P_, { sp: 2.6, up0: -10, up1: 70, g: 60, c0: 0, c1: 1, k: 3, life: .5 }); },
    poison(a, P_) { const z = ctrZ(a.e); px('venom', a.x, a.y, { sc: 2, pri: 3, kind: 'venom' }); sp1('smoke', a, P_, { sc: 1.25, lt: '' }); flash(a.x, a.y, z, 26, .5, P_[1]); for (let i = 0; i < N(10); i++) part(a.x + rr(-.3, .3), a.y + rr(-.3, .3), rr(0, z), 0, 0, rr(18, 50), rr(.6, 1.1), ri(3, 5), P_[i % 3], { k: 6, d: .3 }); },
    blast(a, P_) { if (!pxHas('blast')) return R.blast(a, P_); const z = ctrZ(a.e); px('blast', a.x, a.y, { sc: 2.1, z: z - 30, pri: 4, lt: 'fire', kind: 'magic' }); if (!less()) flash(a.x, a.y, z, 120, .4, P_[1]); live({ t: 'scorch', x: a.x, y: a.y, dur: 2.5, r: 1.4 }); live({ t: 'shock', x: a.x, y: a.y, dur: .6, r: 3, c: P_[2], c2: P_[0] }); burst(a.x, a.y, z, 22, P_, { sp: 4, up0: 40, up1: 170, g: 220, life: 1, sz: 3 }); },
    pillar(a, P_) { if (!pxHas('column')) return R.pillar(a, P_); px('column', a.x, a.y, { sc: 1.7, pri: 4, lt: 'fire', kind: 'magic' }); if (!less()) flash(a.x, a.y, 40, 90, .7, P_[1]); live({ t: 'scorch', x: a.x, y: a.y, dur: 2.6, r: 1 }); burst(a.x, a.y, 6, 14, P_, { sp: 2.2, up0: 80, up1: 200, g: 120, life: 1.1 }); },
    meteor(a, P_) { if (!pxHas('blast')) return R.meteor(a, P_); px('blast', a.x, a.y, { sc: 1.5, z: -20, pri: 4, lt: 'fire', kind: 'magic' }); flash(a.x, a.y, 12, 70, .4, P_[1]); live({ t: 'scorch', x: a.x, y: a.y, dur: 2.4, r: 1.2 }); },
    recall(a, P_) { sp1('shaft', a, P_, { sc: 1.6 }); mark(a, P_, 1.1); sp1('smoke', a, P_, { sc: 1.1, t0: GT + .25 }); },
    raise(a, P_) { sp1('shaft', a, P_, { sc: 1.7 }); mark(a, P_, 1.6); sp1('rise', a, P_, { sc: 2, t0: GT + .4 }); },
    markrune(a, P_) { mark(a, P_, 1.2); sp1('shaft', a, P_, { sc: .8 }); spark(a, P_, { z: 6, sc: 1.3, t0: GT + .3 }); }, wallcast(a, P_) { mark(a, P_, 1); spark(a, P_, { sc: 1.5 }); },
    lock(a, P_) { spark(a, P_, { sc: 1.5 }); live({ t: 'glyph', x: a.x, y: a.y, z: 26, dur: .9, c: P_[0], kind: 'lock' }); }, unlock(a, P_) { spark(a, P_, { sc: 1.8 }); live({ t: 'glyph', x: a.x, y: a.y, z: 26, dur: .9, c: P_[0], kind: 'open' }); },
    trap(a, P_) { mark(a, P_, .9); spark(a, P_, { z: 8, sc: 1.2, t0: GT + .4 }); }, disarm(a, P_) { spark(a, P_, { sc: 1.6 }); sp1('smoke', a, P_, { sc: .7, lt: '' }); }, farhand(a, P_) { spark(a, P_, { sc: 1.5 }); live({ t: 'glyph', x: a.x, y: a.y, z: 28, dur: .9, c: P_[0], kind: 'hand' }); },
    drain(a, P_, sp, src) { const s_ = src || P, z = ctrZ(a.e); live({ t: 'stream', x: a.x, y: a.y, z, e0: a.e, e1: s_, dur: 1, c: P_[1], c2: P_[0], n: 260 }); sp1('sink', a, P_, { sc: 1.6 }); spark(a, P_, { sc: 1.4 });
      if (K(sp) === '53' && s_ && s_.x !== undefined) sp1('rise', at(s_), P_, { sc: 1.7, t0: GT + .55 }); },   // the siphon: what is taken arrives
    bind(a, P_) { px('snare', a.x, a.y, { sc: 1.7, pri: 3, kind: 'snare' }); mark(a, P_, 1); arcs(a, 3, P_, 14, .8); },
    dispel(a, P_) { spark(a, P_, { sc: 2.2 }); sp1('smoke', a, P_, { sc: 1.3 }); }, banish(a, P_, sp) { if (sp && sp.radius) mark(a, P_, sp.radius); RP.dispel(a, P_); },
    summon(a, P_, sp) { const k = K(sp); mark(a, P_, k === '61' ? 1.8 : 1.3); if (!pxNear('gate', a.x, a.y, .5)) arrive(a.x, a.y, k === '61' ? 1.15 : .85);
      if (k === '33') { for (const fl of [false, true]) px('slash', a.x, a.y, { z: 8, sc: 1.2, flip: fl, t0: GT + (fl ? .5 : .3), pri: 2, kind: 'swing' }); }                         // blades out of the air
      else if (k === '58') { sp1('smoke', a, P_, { sc: 1.8, lt: '' }); arcs(a, 5, PAL.aether, 30, 1.2); }
      else if (k === '60') { sp1('smoke', a, P_, { sc: 2, lt: '' }); streaks(a, 22, P_, 30, 3.4); }
      else if (k === '61') { sp1('shaft', a, PAL.blood, { sc: 1.3 }); sp1('sink', a, P_, { sc: 2 }); }
      else if (k === '62') { px('dust', a.x, a.y, { pal: PAL.earth, sc: 1, pri: 2 }); live({ t: 'cracks', x: a.x, y: a.y, dur: 1.6, r: .6 }); burst(a.x, a.y, 2, 12, PAL.earth, { sp: 2, up0: 50, up1: 140, g: 260, c0: 1, c1: 3, sz: 3 }); }
      else if (k === '63') { if (pxHas('column')) px('column', a.x, a.y, { sc: .8, pri: 2, lt: 'fire' }); live({ t: 'scorch', x: a.x, y: a.y, dur: 2, r: .7 }); }
      else if (k === '64') { sp1('rise', a, P_, { sc: 2 }); fall(a, 22, P_, 34, { g: 280 }); }
      else px('dust', a.x, a.y, { pal: PAL.earth, sc: .6, pri: 2 }); },
    quake(a, P_, sp) { slam(a, sp && sp.radius || 4); },
  };
  const recipe = n => n !== 'none' && pxHas('seal') && pxHas('rise') && pxHas('glint') && RP[n] || R[n];
  /* a drink, a bandage that took, a cure: a little light in the draught's colour */
  function drink(e, c) { if (pxOff || !e) return; sp1('rise', at(e), rampOf(c), { sc: 1.1, pri: e === P ? 3 : 1 }); }
  /* somebody slips out of sight */
  function hide(e) { if (!pxOff && e) sp1('smoke', at(e), PAL.grey, { pri: 3, lt: '' }); }
  /* a standing ward and roots that hold, drawn with the body for as long as the state lasts */
  function state(g, e, X, Y, big) {
    if (e.ward > 0 && pxHas('shell')) pxFrame(g, 'shell', 6 + Math.round(2.5 + 2.5 * Math.sin(GT * 3)), X, Y, 1.3 * big, false, 0, .5, PAL.gold);
    if (e.rooted > GT && pxHas('snare') && !pxNear('snare', e.x, e.y, 1.6)) pxFrame(g, 'snare', 14, X, Y, 1.3 * big);
  }
  const stateReady = e => e.ward > 0 ? pxHas('shell') : pxHas('snare');

  /* what spellSnd tells us: a spell has landed at `where` (an actor or {x, y}); `src` = the caster when known */
  function land(sp, where, src) {
    if (!sp || !where || where.x === undefined) return;
    const id = String(sp.id || ''), key = id.slice(-2), look = SP[key];
    let P_, name;
    if (look && /^magery\./.test(id)) { P_ = PAL[look[0]] || PAL.arcane; name = look[1]; }
    else { const e = sp.effect || ''; P_ = /fire|burn|ember/.test(id + e) ? PAL.fire : /heal|mend|cure/.test(id + e) ? PAL.heal : /hex|curse/.test(id + e) ? PAL.hex : /venom|poison/.test(id + e) ? PAL.venom : PAL.arcane; name = /heal|mend/.test(id + e) ? 'none' : /hex/.test(id + e) ? 'hex' : /fire|burn|ember/.test(id + e) ? 'fire' : /venom|poison/.test(id + e) ? 'poison' : 'wallcast'; }
    const f = recipe(name); if (f) f(at(where), P_, sp, src);
    try { const pw = { fire: 1, blast: 2, pillar: 2, chain: 2, storm: 2.5, meteor: 4, quake: 4 }[name]; if (pw) FEEL.boom(where, pw); } catch (e) { }   // a great spell shakes the ground it lands on (src/fightfeel.js)
  }

  /* ================= update + draw ================= */
  function begin() {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (lastNow) { const m = now - lastNow; if (m > 0 && m < 250) frMs += (m - frMs) * .08; }   // a smoothed frame time: when it runs long, VFX thins out
    lastNow = now; dens = (frMs > 30 ? .5 : frMs > 24 ? .75 : 1) * (less() ? .5 : 1); pxLoad();
    dt = GT - lastGT; lastGT = GT; if (dt < 0 || dt > .25) dt = 0;
    for (let i = PA.length - 1; i >= 0; i--) {
      const p = PA[i]; if (dt) { p.age += dt; if (p.age >= p.life) { PA[i] = PA[PA.length - 1]; PA.pop(); continue; }
        if (p.d) { const k = Math.max(0, 1 - p.d * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.vz -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.z < 0 && p.g > 0) { p.z = 0; p.vz *= -.3; p.vx *= .6; p.vy *= .6; } }
    }
    for (let i = FL.length - 1; i >= 0; i--) if (GT >= FL[i].t1 || GT < FL[i].t0 - 1) { if (GT >= FL[i].t1) arrowEnd(FL[i]); FL.splice(i, 1); }
    for (let i = PXL.length - 1; i >= 0; i--) if (GT - PXL[i].t0 > PXL[i].dur || GT < PXL[i].t0 - 2) PXL.splice(i, 1);
    for (let i = LV.length - 1; i >= 0; i--) if (GT - LV[i].t0 > LV[i].dur + (LV[i].delay || 0) + .05) { LV[i] = LV[LV.length - 1]; LV.pop(); }
  }
  const sx = (x, y) => Math.round(wx(x, y)), sy = (x, y, z) => Math.round(wy(x, y) - (z || 0));

  /* the timed effects */
  function drawLive(g, L) {
    const p = (GT - L.t0 - (L.delay || 0)) / L.dur; if (p < 0 || p > 1) return; const X = sx(L.x, L.y), Y = sy(L.x, L.y, L.z || 0), fade = 1 - p;
    switch (L.t) {
      case 'ring': { const r = L.r0 + (L.r1 - L.r0) * (1 - Math.pow(1 - p, 2)), [rx, ry] = gr(r); ell(g, X, Y, rx, ry, L.c, null, L.w + 3, fade * .22); ell(g, X, Y, rx, ry, L.c, null, L.w, fade * .95); break; }
      case 'anim': { const A = ART[L.name]; frame(g, L.name, Math.min(A.n - 1, Math.floor(p * A.n)), X, Y, L.pal, L.sc, 1); break; }
      case 'flash': { const s = L.r * (.55 + p * .7); g.globalCompositeOperation = 'screen'; blob(g, X, Y, s, L.c, fade * .9); g.globalCompositeOperation = 'source-over'; break; }
      case 'helix': { const pr = p, n = L.n; for (let s = 0; s < n; s++) for (let k = 0; k < 14; k++) { const q = k / 13, tt = pr * 1.15 - q * .5; if (tt < 0 || tt > 1) continue; const ang = (tt * L.turns + s / n) * TAU * L.dir, z = L.z0 + (L.z1 - L.z0) * tt; dot(g, X + Math.cos(ang) * L.rad, Y - z + Math.sin(ang) * L.rad * .5, k < 4 ? 4 : 3, L.c, fade * (1 - q * .55)); } break; }
      case 'flames': { const a = p < .15 ? p / .15 : Math.pow(1 - p, .7), hh = L.h * (p < .25 ? .4 + p * 2.4 : 1 - (p - .25) * .5); flameTongues(g, X, Y, L.w, hh, L.pal, a, GT, 5, L.x * 7 + L.y); g.globalCompositeOperation = 'screen'; blob(g, X, Y - hh * .35, L.w * .9, L.pal[2], a * .45); g.globalCompositeOperation = 'source-over'; if (ev(40)) part(L.x + rr(-.3, .3), L.y + rr(-.3, .3), rr(0, hh * .8), 0, 0, rr(30, 80), rr(.5, 1), 2, L.pal[ri(0, 2)], { k: 4, g: -20 }); if (ev(14)) part(L.x + rr(-.25, .25), L.y + rr(-.25, .25), hh * .8, 0, 0, rr(15, 30), 1, 6, '#34281f', { k: 2, grow: 9, a: .5, g: -6 }); break; }
      case 'pillar': { const wgt = L.w, h = L.h * Math.min(1, p * 5), a = p < .15 ? p / .15 : fade; g.globalCompositeOperation = 'screen'; for (let i = 0; i < 20; i++) { const q = i / 19, y = Y - q * h, w = wgt * (1 - q * .5) * (1 + Math.sin(GT * 22 + i * 1.7) * .16) * (L.soft ? .7 : 1); g.globalAlpha = a * (.5 - q * .3); g.fillStyle = q < .35 ? L.pal[1] : q < .7 ? L.pal[2] : L.pal[3]; g.fillRect(Math.round(X - w / 2 - 2), Math.round(y), Math.round(w + 4), Math.ceil(h / 20) + 1); g.globalAlpha = a * (.9 - q * .6); g.fillStyle = q < .5 ? L.pal[0] : L.pal[1]; g.fillRect(Math.round(X - w * .25), Math.round(y), Math.max(2, Math.round(w * .5)), Math.ceil(h / 20) + 1); } g.globalCompositeOperation = 'source-over'; if (ev(48.0)) part(L.x + rr(-.2, .2), L.y + rr(-.2, .2), rr(0, h * .8), 0, 0, rr(40, 90), rr(.4, .8), 2, L.pal[ri(0, 2)], { g: -20, k: 4 }); break; }
      case 'rune': { const r = L.r * (p < .2 ? .6 + p * 2 : 1), a = (p < .2 ? p / .2 : fade), [rx, ry] = gr(r), rot = GT * L.spin * 2; ell(g, X, Y, rx, ry, L.pal[1], null, 3, a * .2); ell(g, X, Y, rx, ry, L.pal[1], null, 1.5, a); ell(g, X, Y, rx * .72, ry * .72, L.pal[0], null, 1, a * .8); for (let i = 0; i < 8; i++) { const t = rot + i * TAU / 8, ex = Math.cos(t), ey = Math.sin(t); g.globalAlpha = a; g.strokeStyle = L.pal[0]; g.lineWidth = 1; g.beginPath(); g.moveTo(X + ex * rx * .72, Y + ey * ry * .72); g.lineTo(X + ex * rx, Y + ey * ry); g.stroke(); } for (let i = 0; i < 3; i++) { const t = -rot * 1.3 + i * TAU / 3; dot(g, X + Math.cos(t) * rx * .5, Y + Math.sin(t) * ry * .5, 3, L.pal[0], a); } g.globalAlpha = 1; if (ev(36.0)) { const t = rn() * TAU; part(L.x + Math.cos(t) * L.r * .8, L.y + Math.sin(t) * L.r * .8, 0, 0, 0, rr(20, 50), .6, 2, L.pal[ri(0, 1)], { k: 4, d: .5 }); } break; }
      case 'dome': { const r = L.r, h = L.h, a = (p < .2 ? p / .2 : fade); for (let i = 0; i < 4; i++) { const q = i / 3, rad = r * Math.sqrt(1 - q * q * .85), [rx, ry] = gr(rad); ell(g, X, Y - q * h * .8, rx, ry, L.c, null, 1.5, a * (.85 - q * .4) * (.75 + .25 * Math.sin(GT * 8 + i))); } g.globalCompositeOperation = 'screen'; blob(g, X, Y - h * .45, h * .55, L.c, a * .35); g.globalCompositeOperation = 'source-over'; break; }
      case 'shock': { const r = L.r * (1 - Math.pow(1 - p, 3)), [rx, ry] = gr(r); ell(g, X, Y, rx, ry, L.c, null, 5, fade * .5); ell(g, X, Y, rx, ry, L.c2, null, 2, fade); if (p < .6) for (let i = em(70); i > 0; i--) { const t = rn() * TAU; part(L.x + Math.cos(t) * r, L.y + Math.sin(t) * r, 0, Math.cos(t) * .8, Math.sin(t) * .8, rr(10, 40), .6, 6, '#8a7a60', { k: 2, grow: 8, a: .4 }); } break; }
      case 'bolt': { const sp = L.arcs ? 2 : 1; if (GT - L.seedT > .05) { L.seedT = GT; L.pts = zig(L, 9); } drawZig(g, L.pts, L.c, fade); if (L.arcs) { g.globalCompositeOperation = 'screen'; blob(g, sx(L.x1, L.y1), sy(L.x1, L.y1, L.z1), 12, L.c, fade * .6); g.globalCompositeOperation = 'source-over'; } break; }
      case 'slash': { const a = fade, s = 26; g.globalAlpha = a; g.lineCap = 'round'; for (const [c, w] of [[L.c, 5], [L.c2, 2]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(X - s * p * 0 - s, Y - s * .9 + p * 8); g.lineTo(X + s, Y + s * .9 + p * 8); g.stroke(); g.beginPath(); g.moveTo(X + s, Y - s * .9 + p * 8); g.lineTo(X - s, Y + s * .9 + p * 8); g.stroke(); } g.lineCap = 'butt'; g.globalAlpha = 1; break; }
      case 'star': { const r = L.r * 1.4 * (.4 + p * .9); g.globalAlpha = fade; g.strokeStyle = L.c2; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 8; i++) { const t = i * TAU / 8 + .2, a0 = i % 2 ? r * .5 : r; g.moveTo(X + Math.cos(t) * r * .25, Y + Math.sin(t) * r * .25 * .8); g.lineTo(X + Math.cos(t) * a0, Y + Math.sin(t) * a0 * .8); } g.stroke(); g.strokeStyle = L.c; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1; break; }
      case 'scorch': { const [rx, ry] = gr(L.r); ell(g, X, Y, rx, ry, null, '#1a1410', 0, fade * .4); break; }
      case 'cracks': { g.globalAlpha = fade * .8; g.strokeStyle = '#2a1e12'; g.lineWidth = 2; g.beginPath(); const k = L.x * 13.7 + L.y * 7.3; for (let i = 0; i < 9; i++) { const t = i * TAU / 9 + Math.sin(k + i) * .3; let cx = X, cy = Y; g.moveTo(cx, cy); for (let j = 1; j <= 4; j++) { const rr_ = L.r * 45 * (j / 4) * Math.min(1, p * 5); cx = X + Math.cos(t + Math.sin(k + i * j) * .25) * rr_; cy = Y + Math.sin(t + Math.sin(k + i * j) * .25) * rr_ * .5; g.lineTo(cx, cy); } } g.stroke(); g.globalAlpha = 1; break; }
      case 'glyph': { const a = p < .2 ? p / .2 : fade, z = -p * 10; g.globalAlpha = a; g.strokeStyle = L.c; g.fillStyle = L.c; g.lineWidth = 2; const y = Y + z; if (L.kind === 'lock') { g.fillRect(X - 5, y - 2, 10, 8); g.beginPath(); g.arc(X, y - 3, 4, Math.PI, 0); g.stroke(); } else if (L.kind === 'open') { g.fillRect(X - 5, y - 2, 10, 8); g.beginPath(); g.arc(X + 4, y - 6 + p * 4, 4, Math.PI * 1.1, Math.PI * .1 + Math.PI * 2 * 0 + Math.PI); g.stroke(); } else if (L.kind === 'hand') { g.fillRect(X - 3, y - 2, 6, 6); for (let i = -2; i <= 2; i++) g.fillRect(X + i * 2 - 1, y - 7 - Math.abs(i), 2, 5); } else { g.beginPath(); g.moveTo(X, y - 8); g.lineTo(X + 7, y + 4); g.lineTo(X - 7, y + 4); g.closePath(); g.stroke(); g.fillRect(X - 1, y - 3, 2, 4); } g.globalAlpha = 1; break; }
      case 'meteor': { const dx = -130 * (1 - p), dy = -300 * (1 - p), cx = X + dx, cy = Y + dy; if (pxHas('fireball')) { if (p < .97) pxFrame(g, 'fireball', Math.floor(GT * PXS.fireball.fps) % PXS.fireball.n, cx, cy, 1.15, false, Math.atan2(300, 130)); if (p > .93 && !L._b) { L._b = 1; if (!(pxHas('blast') && px('blast', L.x, L.y, { sc: .95, z: -16, pri: 3, lt: 'fire' }))) { flash(L.x, L.y, 8, 40, .4, L.pal[1]); burst(L.x, L.y, 6, 10, L.pal, { sp: 2.2, up0: 30, up1: 100, g: 200, life: .8 }); } live({ t: 'scorch', x: L.x, y: L.y, dur: 1.6, r: .45 }); } break; } g.globalCompositeOperation = 'screen'; blob(g, cx, cy, 14, L.pal[2], .7); blob(g, cx, cy, 8, L.pal[1], .9); blob(g, cx, cy, 4, L.pal[0], 1); g.globalCompositeOperation = 'source-over'; g.strokeStyle = L.pal[2]; g.lineWidth = 3; g.globalAlpha = .55; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - dx * .22, cy - dy * .22); g.stroke(); g.globalAlpha = 1; if (dt) part(L.x - dx / 64, L.y + dx / 64, -dy * .95 > 0 ? -dy * .95 : 0, 0, 0, 0, .3, 3, L.pal[ri(1, 3)], { k: 4 }); if (p > .93 && !L._b) { L._b = 1; flash(L.x, L.y, 8, 40, .4, L.pal[1]); burst(L.x, L.y, 6, 10, L.pal, { sp: 2.2, up0: 30, up1: 100, g: 200, life: .8 }); ring(L.x, L.y, .1, 1.1, .5, L.pal[1], { w: 2 }); } break; }
      case 'stream': { const a = L.e0 && !L.e0.gone ? L.e0 : L, b = L.e1 || P; for (let i = em(L.n || 150); i > 0; i--) { const q = rn(), zz = L.z, z1 = ctrZ(b), t0 = rr(0, .3); part(a.x + rr(-.15, .15), a.y + rr(-.15, .15), zz, (b.x - a.x) * 1.4 + rr(-.3, .3), (b.y - a.y) * 1.4 + rr(-.3, .3), (z1 - zz) * 1.4 + rr(-8, 30), .7, rn() < .4 ? 3 : 2, rn() < .4 ? L.c2 : L.c, { k: 4 }); } break; }
    }
  }
  function zig(L, n) {   // a jagged line between two world points (z in px); each point jittered across the line
    const X0 = wx(L.x0, L.y0), Y0 = wy(L.x0, L.y0) - L.z0, X1 = wx(L.x1, L.y1), Y1 = wy(L.x1, L.y1) - L.z1, dx = X1 - X0, dy = Y1 - Y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, pts = [[X0, Y0]];
    const amp = Math.min(14, len * .12 + 3); for (let i = 1; i < n; i++) { const q = i / n, j = rr(-amp, amp); pts.push([X0 + dx * q + nx * j, Y0 + dy * q + ny * j]); } pts.push([X1, Y1]);
    return pts;
  }
  function drawZig(g, pts, c, a) {
    g.lineJoin = 'round'; for (const [col, w, al] of [[c, 7, .22], [c, 3, .6], ['#ffffff', 1.5, 1]]) { g.globalAlpha = a * al; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); } g.globalAlpha = 1; g.lineJoin = 'miter';
  }
  function flameTongues(g, X, Y, w, h, pal, a, t, n, ph) {   // n layered, flickering flame tongues across width w, rising h
    for (let i = 0; i < n; i++) { const q = n > 1 ? i / (n - 1) - .5 : 0, ox = q * w + Math.sin(t * 6 + ph + i) * 2, ww = w / n * 1.5 + Math.sin(t * 9 + i * 2 + ph) * 2, hh = h * (.6 + .24 * Math.sin(t * 8 + i * 1.9 + ph) + .34 * (1 - Math.abs(q) * 1.7)), by = Y + Math.abs(q) * 5, sw = Math.sin(t * 7 + i + ph) * 3;
      for (const [col, sc] of [[pal[3], 1.12], [pal[2], 1], [pal[1], .7], [pal[0], .38]]) { g.globalAlpha = a * (sc > .5 ? .88 : .95); g.fillStyle = col; g.beginPath(); g.moveTo(X + ox - ww * sc / 2, by); g.bezierCurveTo(X + ox - ww * sc * .6 + sw, by - hh * sc * .4, X + ox - ww * sc * .15 + sw * 1.5, by - hh * sc * .72, X + ox + sw * 2 + Math.sin(t * 11 + i + ph) * 2, by - hh * sc); g.bezierCurveTo(X + ox + ww * sc * .15 + sw * 1.5, by - hh * sc * .72, X + ox + ww * sc * .6 + sw, by - hh * sc * .4, X + ox + ww * sc / 2, by); g.closePath(); g.fill(); } }
    g.globalAlpha = 1;
  }
  function drawParts(g) {
    for (const p of PA) { if (p.k === 1 || p.k === 4 || p.k === 5) continue; const q = p.age / p.life, X = sx(p.x, p.y), Y = sy(p.x, p.y, p.z);
      if (p.k === 0) dot(g, X, Y, p.sz, p.c, 1 - q * q); else if (p.k === 2) { g.globalAlpha = p.a * (1 - q) * (q < .15 ? q / .15 : 1); g.fillStyle = p.c; g.beginPath(); g.arc(X, Y, p.sz + p.grow * q, 0, TAU); g.fill(); }
      else if (p.k === 3) { const l = Math.hypot(p.vx * 32, p.vy * 16 - p.vz) * .06; g.globalAlpha = 1 - q; g.strokeStyle = p.c; g.lineWidth = Math.max(1, p.sz - 1); g.beginPath(); g.moveTo(X, Y); g.lineTo(X - (p.vx - p.vy) * 32 * .05, Y - ((p.vx + p.vy) * 16 - p.vz) * .05); g.stroke(); }
      else if (p.k === 6) { g.globalAlpha = (1 - q) * .8; g.strokeStyle = p.c; g.lineWidth = 1; g.beginPath(); g.arc(X, Y, p.sz, 0, TAU); g.stroke(); dot(g, X - p.sz * .3, Y - p.sz * .3, 1, '#ffffff', (1 - q) * .8); } }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'screen';
    for (const p of PA) { if (p.k !== 1 && p.k !== 4 && p.k !== 5) continue; const q = p.age / p.life, X = sx(p.x, p.y), Y = sy(p.x, p.y, p.z);
      if (p.k === 1) blob(g, X, Y, p.sz * (1 - q * .4), p.c, (1 - q) * .85); else if (p.k === 4) dot(g, X, Y, p.sz, p.c, (1 - q) * (q < .1 ? q * 10 : 1));
      else { g.globalAlpha = (1 - q) * (q < .1 ? q * 10 : 1); g.fillStyle = p.c; const s = p.sz; g.fillRect(X - 1, Y - s, 2, s * 2 + 1); g.fillRect(X - s, Y - 1, s * 2 + 1, 2); } }   // k 5: a plus sign
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  function draw(g) { drawn = PA.length + LV.length; for (const L of LV) drawLive(g, L); if (PXL.length) drawPx(g); if (PA.length) drawParts(g); }

  /* ================= casting and holding ================= */
  /* Casting is drawn in two layers. On the ground, under the caster's feet (castGround, from drawGround): the spell's seal draws itself
     round while the words are spoken, larger for a higher circle, so the size of the seal says how heavy the spell is and how far along.
     Over the body (cast): what the school gathers (embers rise for fire, sparks jump for lightning, dark motes sink for curses, stones lift
     for earth, light turns round the caster for the rest) and a charge that grows at the hands and flares when the spell is ready. */
  const WAY = { fire: 'up', heal: 'up', holy: 'up', gold: 'up', venom: 'up', hex: 'down', void: 'down', mind: 'down', blood: 'down', earth: 'stone', bolt: 'arc' };
  const WARM = { '43': ['blast'], '55': ['blast'], '51': ['column'], '63': ['column', 'gatein'], '38': ['snare'], '01': ['snare'] };   // rare sheets a spell will want: decoded while it is being cast
  const castP = f => Math.max(0, Math.min(1, (GT - f.t0) / Math.max(.2, f.dur - .2))), castA = p => p > .9 ? (1 - p) * 10 : Math.min(1, p * 6);
  function castGround(g, f) {
    const e = f.e; if (!e || e.gone || !pxHas('seal')) return; const sp = (typeof SF !== 'undefined' && SF.SPELL) ? SF.SPELL[f.id] : null, p = castP(f), circ = sp && sp.circle || 1;
    pxFrame(g, 'seal', p < .8 ? Math.floor(p / .8 * 5) : 5 + Math.floor(GT * 10) % 5, sx(e.x, e.y), sy(e.x, e.y, 0), .66 + circ * .075, false, 0, castA(p), palOf(f.id));
  }
  function cast(g, f) {   // f: the 'msign' record { e, id, t0, dur }
    const e = f.e; if (!e || e.gone) return; const sp = (typeof SF !== 'undefined' && SF.SPELL) ? SF.SPELL[f.id] : null, key = String(f.id || '').slice(-2), look = SP[key], P_ = palOf(f.id), p = castP(f);
    const circ = sp && sp.circle || 1, r = .55 + circ * .075, X = sx(e.x, e.y), Y = sy(e.x, e.y, 0), [rx, ry] = gr(r), a = castA(p), spin = GT * (1.2 + circ * .15), way = WAY[look && look[0]] || 'turn', hz = 38;
    if (!f._w) { f._w = 1; for (const k of WARM[key] || (look && look[1] === 'summon' ? ['gatein'] : [])) pxHas(k); }
    if (!pxHas('seal')) {   // the plain rune circle, until the painted seal is ready
      ell(g, X, Y, rx, ry, P_[1], null, 3, a * .18); ell(g, X, Y, rx, ry, P_[1], null, 1.5, a * .9); ell(g, X, Y, rx * .74, ry * .74, P_[0], null, 1, a * .7);
      g.strokeStyle = P_[0]; g.lineWidth = 1; g.globalAlpha = a * .8; g.beginPath(); for (let i = 0; i < 4 + circ; i++) { const t = spin + i * TAU / (4 + circ); g.moveTo(X + Math.cos(t) * rx * .74, Y + Math.sin(t) * ry * .74); g.lineTo(X + Math.cos(t) * rx, Y + Math.sin(t) * ry); } g.stroke();
      for (let i = 0; i < 3; i++) { const t = -spin * 1.5 + i * TAU / 3; dot(g, X + Math.cos(t) * rx * .45, Y + Math.sin(t) * ry * .45, 3, P_[0], a); } g.globalAlpha = 1;
    }
    for (let i = em((3 + circ) * 7 * (.5 + p)); i > 0; i--) { const t = rn() * TAU, d = rr(.6, 1.1) * r, cx = Math.cos(t), cy = Math.sin(t);
      if (way === 'up') part(e.x + cx * d, e.y + cy * d, 0, -cx * d * 1.4, -cy * d * 1.4, rr(40, 95), rr(.4, .7), rn() < .3 ? 3 : 2, P_[ri(0, 2)], { k: 4, d: .4 });
      else if (way === 'down') part(e.x + cx * d * .8, e.y + cy * d * .8, hz + rr(40, 70), -cx * d * 1.2, -cy * d * 1.2, rr(-110, -60), rr(.4, .6), rn() < .4 ? 3 : 2, P_[ri(1, 3)], { k: 0 });
      else if (way === 'stone') part(e.x + cx * d, e.y + cy * d, 0, -cx * .3, -cy * .3, rr(40, 90), rr(.5, .8), rn() < .5 ? 3 : 2, P_[ri(1, 3)], { k: 0, g: 60 });
      else if (way === 'arc') part(e.x + cx * d * .5, e.y + cy * d * .5, rr(0, hz), cx * 1.5, cy * 1.5, rr(-30, 60), .22, 2, P_[ri(0, 1)], { k: 3 });
      else part(e.x + cx * d, e.y + cy * d, rr(0, 14), -cy * d * 2.2 - cx * d * .9, cx * d * 2.2 - cy * d * .9, rr(25, 70), rr(.4, .7), 2, P_[ri(0, 2)], { k: 4, d: .3 }); }
    if (way === 'arc' && p > .2 && ev(6 + circ)) { const t = rn() * TAU; bolt(e.x, e.y, hz, e.x + Math.cos(t) * r, e.y + Math.sin(t) * r, 0, .1, P_[1]); }   // sparks jump from the hands to the ground
    if (p > .12) { const q = (p - .12) / .88, R_ = (5 + circ * 1.1) * (.35 + .65 * q) + Math.sin(GT * 16) * 1.2; g.globalCompositeOperation = 'screen'; blob(g, X, Y - hz, R_ * 2.1, P_[2], q * .5 * a); blob(g, X, Y - hz, R_ * 1.25, P_[1], q * .85 * a); blob(g, X, Y - hz, R_ * .55, P_[0], q * a); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    if (p >= .9 && !f._rdy) { f._rdy = 1; px('glint', e.x, e.y, { z: hz, sc: .9 + circ * .1, pal: P_, pri: e === P ? 4 : 2, lt: 'magic', kind: 'cast' }); }   // ready: the charge flares
  }
  function held(g, e, sp) {   // a prepared spell: an orb at the hand, waiting
    if (!e || e.gone) return; const P_ = palOf(sp.id), X = sx(e.x, e.y), Y = sy(e.x, e.y, 38), t = GT * 5;
    g.globalCompositeOperation = 'screen'; const hc = (sp.circle || 1) * .9; blob(g, X + 10, Y, 16 + hc * 1.6, P_[2], .35); blob(g, X + 10, Y, 9 + hc + Math.sin(t) * 1.5, P_[1], .8); blob(g, X + 10, Y, 4 + hc * .35, P_[0], .95); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (let i = 0; i < 3; i++) { const a = t * 1.6 + i * TAU / 3; dot(g, X + 10 + Math.cos(a) * 8, Y + Math.sin(a) * 4, 2, P_[i % 2], .9); }
    if (ev(21.0)) part(e.x + .3, e.y - .1, 38 + rr(-3, 3), rr(-.2, .2), rr(-.2, .2), rr(8, 24), .5, 2, P_[ri(0, 1)], { k: 4 });
  }

  /* ================= travel: the missiles ================= */
  /* the painted missile in a spell's or a creature's colours, nose along (dx, dy) on the screen */
  const flyer = (g, X, Y, dx, dy, t, sc, pal) => pxFrame(g, 'missile', Math.floor(t * PXS.missile.fps) % PXS.missile.n, X, Y, sc, false, Math.atan2(dy, dx), 1, pal);
  function mproj(g, f) {   // a spell in flight toward an actor f.e, from f.from (or P)
    const src = f.from || P, p = Math.max(0, Math.min(1, (GT - f.t0) / Math.max(.05, f.t1 - f.t0))), tgt = f.e; if (!tgt) return;
    const id = String(f.id || ''), key = id.slice(-2), P_ = f.id ? palOf(id) : PAL.arcane, tz = ctrZ(tgt);
    const ex = f.sx !== undefined ? f.sx : src.x, ey = f.sy !== undefined ? f.sy : src.y, x = ex + (tgt.x - ex) * p, y = ey + (tgt.y - ey) * p, dist = Math.hypot(tgt.x - ex, tgt.y - ey);
    const z = 40 + (tz - 40) * p + Math.sin(p * Math.PI) * Math.min(18, dist * 2.4) * (key === '18' ? 1 : .4), X = sx(x, y), Y = sy(x, y, z);
    const kind = key === '18' ? 'fire' : key === '05' ? 'arrow' : key === '42' ? 'aether' : key === '37' ? 'mind' : key === '30' ? 'spark' : (!f.id && /^#ff[89a-f]/.test(f.col || '')) ? 'fire' : 'orb';
    const base = P_; const col = f.col || base[1];
    if (kind === 'fire' && base === PAL.fire && pxHas('fireball')) {   // the painted fireball, nose along its flight
      const q = Math.max(0, p - .05), bx = ex + (tgt.x - ex) * (q + .1), by = ey + (tgt.y - ey) * (q + .1), bz = 40 + (tz - 40) * (q + .1) + Math.sin((q + .1) * Math.PI) * Math.min(18, dist * 2.4);
      const ax = ex + (tgt.x - ex) * q, ay = ey + (tgt.y - ey) * q, az = 40 + (tz - 40) * q + Math.sin(q * Math.PI) * Math.min(18, dist * 2.4), A = PXS.fireball;
      pxFrame(g, 'fireball', Math.floor((GT - f.t0) * A.fps) % A.n, X, Y, 1.25, false, Math.atan2(sy(bx, by, bz) - sy(ax, ay, az), sx(bx, by) - sx(ax, ay)));
      for (let i = em(24); i > 0; i--) part(x, y, z, rr(-.2, .2), rr(-.2, .2), rr(5, 30), rr(.3, .6), 2, base[ri(1, 2)], { g: 40 }); return;
    }
    if (!f._rel) { f._rel = 1; if (kind !== 'spark' && pxHas('glint')) { px('glint', ex, ey, { z: 40, sc: 1.2, pal: base, pri: src === P ? 4 : 2, lt: 'magic', kind: 'cast' }); const ux = (tgt.x - ex) / (dist || 1), uy = (tgt.y - ey) / (dist || 1); for (let i = 0; i < N(8); i++) part(ex, ey, 40, ux * rr(2, 5) + rr(-.6, .6), uy * rr(2, 5) + rr(-.6, .6), rr(-10, 30), rr(.2, .4), 3, base[ri(0, 1)], { k: 3, d: 2 }); } }   // the spell leaves the hand
    const own_ = { arrow: ['dart', 1.7], aether: ['orbit', 1.6], mind: ['pulse', 1.7] }[kind];
    if (own_ && pxHas(own_[0])) { const A = PXS[own_[0]]; pxFrame(g, own_[0], Math.floor((GT - f.t0) * A.fps) % A.n, X, Y, own_[1], false, Math.atan2(sy(tgt.x, tgt.y, tz) - sy(ex, ey, 40), sx(tgt.x, tgt.y) - sx(ex, ey)), 1, base);
      for (let i = em(kind === 'arrow' ? 14 : 26); i > 0; i--) { if (kind === 'aether') part(x + rr(-.1, .1), y + rr(-.1, .1), z + rr(-6, 6), rr(-.6, .6), rr(-.6, .6), rr(-20, 20), .28, 2, base[ri(0, 1)], { k: 3 }); else part(x + rr(-.08, .08), y + rr(-.08, .08), z + rr(-5, 5), 0, 0, rr(-8, 12), rr(.3, .5), 2, base[ri(0, 2)], { k: 4 }); } return; }
    if (kind !== 'spark' && pxHas('missile')) { flyer(g, X, Y, sx(tgt.x, tgt.y) - sx(ex, ey), sy(tgt.x, tgt.y, tz) - sy(ex, ey, 40), GT - f.t0, 1, base); for (let i = em(20); i > 0; i--) part(x, y, z, rr(-.2, .2), rr(-.2, .2), rr(-5, 20), rr(.3, .5), 2, base[ri(0, 2)], { k: 4 }); return; }
    g.globalCompositeOperation = 'screen';
    if (kind === 'fire') { blob(g, X, Y, 30 + Math.sin(GT * 30) * 3, base[3], .55); blob(g, X, Y, 20, base[2], .8); blob(g, X, Y, 12, base[1], .95); blob(g, X, Y, 6, base[0], 1); for (let i = 0; i < 3; i++) { const a = GT * 18 + i * 2.1; blob(g, X + Math.cos(a) * 9, Y + Math.sin(a) * 6 - 4, 6, base[1], .8); } }
    else if (kind === 'aether') { blob(g, X, Y, 24, base[3], .5); blob(g, X, Y, 17, base[2], .75); blob(g, X, Y, 9, base[1], .95); blob(g, X, Y, 4, base[0], 1); for (let i = 0; i < 3; i++) { const a = GT * 14 + i * TAU / 3; blob(g, X + Math.cos(a) * 11, Y + Math.sin(a) * 6, 4, base[0], 1); } }
    else if (kind === 'mind') { for (let i = 0; i < 4; i++) { const q = (GT * 3 + i / 4) % 1; ell(g, X, Y, 6 + q * 20, 4 + q * 13, base[i % 2 + 1], null, 2, (1 - q) * .9); } blob(g, X, Y, 18, base[2], .6); blob(g, X, Y, 11, base[1], .9); blob(g, X, Y, 5, base[0], 1); }
    else if (kind === 'spark') { blob(g, X, Y, 22, base[2], .55); blob(g, X, Y, 12, base[1], .8); blob(g, X, Y, 6, base[0], 1); g.globalCompositeOperation = 'source-over'; g.strokeStyle = base[0]; g.lineWidth = 1; g.globalAlpha = .95; g.beginPath(); for (let i = 0; i < 6; i++) { const a = rn() * TAU, l = rr(12, 26); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l * .6 + rr(-3, 3), Y + Math.sin(a) * l * .4 + rr(-3, 3)); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l * .6); } g.stroke(); g.globalAlpha = 1; }
    else if (kind === 'arrow') { const a = Math.atan2(sy(tgt.x, tgt.y, tz) - sy(ex, ey, 40), sx(tgt.x, tgt.y) - sx(ex, ey)); blob(g, X, Y, 18, base[2], .55); blob(g, X, Y, 10, base[1], .8); g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; g.strokeStyle = base[1]; g.lineWidth = 5; g.globalAlpha = .45; g.beginPath(); g.moveTo(X - Math.cos(a) * 40, Y - Math.sin(a) * 40); g.lineTo(X, Y); g.stroke(); g.strokeStyle = base[0]; g.lineWidth = 3; g.globalAlpha = 1; g.beginPath(); g.moveTo(X - Math.cos(a) * 20, Y - Math.sin(a) * 20); g.lineTo(X + Math.cos(a) * 8, Y + Math.sin(a) * 8); g.stroke(); g.lineCap = 'butt'; dot(g, X + Math.cos(a) * 9, Y + Math.sin(a) * 9, 5, '#ffffff', 1); }
    else { blob(g, X, Y, 18, col, .7); blob(g, X, Y, 9, col, .9); blob(g, X, Y, 4, '#ffffff', 1); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (kind === 'fire' || kind === 'aether' || kind === 'mind') frame(g, 'orb', Math.floor(GT * 14) % 6, X, Y, kind === 'fire' ? PAL.fire : base, key === '18' ? 1.25 : 1, .95);
    if (dt) {   // the trail
      const tr = em(kind === 'fire' ? 150 : 100);
      for (let i = 0; i < tr; i++) { if (rn() > dens) continue; if (kind === 'fire') { part(x + rr(-.08, .08), y + rr(-.08, .08), z + rr(-3, 3), rr(-.2, .2), rr(-.2, .2), rr(5, 30), rr(.3, .6), ri(2, 4), base[ri(1, 3)], { k: 0, g: -40 }); if (rn() < .3) part(x, y, z, 0, 0, rr(10, 25), .7, 5, '#3a2a24', { k: 2, grow: 7, a: .45 }); }
        else if (kind === 'aether') part(x + rr(-.06, .06), y + rr(-.06, .06), z + rr(-4, 4), 0, 0, rr(-10, 10), .45, 2, base[ri(0, 1)], { k: 4 });
        else if (kind === 'arrow') part(x + rr(-.05, .05), y + rr(-.05, .05), z + rr(-2, 2), 0, 0, rr(-6, 8), .5, rn() < .5 ? 3 : 2, base[ri(0, 1)], { k: 4 });
        else if (kind === 'mind') part(x, y, z + rr(-6, 6), rr(-.3, .3), rr(-.3, .3), rr(0, 10), .5, 2, base[ri(0, 2)], { k: 4 });
        else if (kind === 'spark') part(x, y, z + rr(-4, 4), rr(-.5, .5), rr(-.5, .5), rr(-10, 10), .25, 2, base[ri(0, 1)], { k: 4 });
        else part(x, y, z, rr(-.1, .1), rr(-.1, .1), rr(-5, 10), .4, 2, col, { k: 4 }); }
    }
  }

  /* ================= arrows and bolts ================= */
  const stuck = [], FL = [];
  function track(f) { if (FL.length < 40) FL.push(f); return f; }   // an arrow in flight: its landing is looked at every frame, even when the record is gone first
  function arrowSprite(g, X, Y, ang, len, bolt) {   // shaft, head, fletching, drawn along `ang` from the tail (X, Y)
    const c = Math.cos(ang), s = Math.sin(ang), hx = X + c * len, hy = Y + s * len;
    g.lineWidth = 2; g.strokeStyle = '#2a1a0c'; g.beginPath(); g.moveTo(X - c, Y - s); g.lineTo(hx, hy); g.stroke();
    g.lineWidth = 1; g.strokeStyle = bolt ? '#8a6a44' : '#d8c08a'; g.beginPath(); g.moveTo(X, Y); g.lineTo(hx, hy); g.stroke();
    dot(g, hx + c, hy + s, 3, '#2a2a30', 1); dot(g, hx + c, hy + s, 2, '#e8ecf2', 1);   // the head
    const fx = X + c * 2, fy = Y + s * 2, px = -s, py = c; g.strokeStyle = bolt ? '#6a4a2a' : '#f2ece0'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx + px * 2, fy + py * 2); g.lineTo(fx + c * 3, fy + s * 3); g.moveTo(fx - px * 2, fy - py * 2); g.lineTo(fx + c * 3, fy + s * 3); g.stroke();   // fletching
  }
  function proj(g, f) {   // an arrow, bolt or other missile: f.arrow = 'arrow' | 'bolt' for archery; else a coloured orb
    const dur = Math.max(.05, f.t1 - f.t0), p = Math.max(0, Math.min(1, (GT - f.t0) / dur));
    if (f.arrow) {
      const hz = f.z0 || 52, tz = f.tz !== undefined ? f.tz : 30, miss = f.hit === false, ex = f.tx + (miss ? (f.tx - f.x) * .12 : 0), ey = f.ty + (miss ? (f.ty - f.y) * .12 : 0), ez = miss ? 0 : tz;
      const dist = Math.hypot(ex - f.x, ey - f.y), arc = Math.min(30, dist * 2.6);
      const at_ = q => ({ x: f.x + (ex - f.x) * q, y: f.y + (ey - f.y) * q, z: hz + (ez - hz) * q + Math.sin(q * Math.PI) * arc }), a = at_(p), b = at_(Math.max(0, p - .04)), X = sx(a.x, a.y), Y = sy(a.x, a.y, a.z), X0 = sx(b.x, b.y), Y0 = sy(b.x, b.y, b.z);
      let ang = Math.atan2(Y - Y0, X - X0); if (p < .02) ang = Math.atan2(sy(ex, ey, ez) - sy(f.x, f.y, hz), sx(ex, ey) - sx(f.x, f.y));
      const speed = Math.hypot(X - X0, Y - Y0);
      ell(g, sx(a.x, a.y), sy(a.x, a.y, 0), 4, 2, null, '#000', 0, .25 * (1 - Math.abs(p - .5) * .6));   // its shadow on the ground
      for (let i = 4; i >= 1; i--) { const q = Math.max(0, p - i * .018), t = at_(q); dot(g, sx(t.x, t.y), sy(t.x, t.y, t.z), 1, '#f4efe4', .22 * (1 - i / 5)); }   // the air it cut
      g.globalAlpha = p < .03 ? p / .03 : 1; arrowSprite(g, X - Math.cos(ang) * 11, Y - Math.sin(ang) * 11, ang, 15, f.arrow === 'bolt'); g.globalAlpha = 1;
      f.vx = ex; f.vy = ey; f.vz = ez; f.vang = ang;
      return true;
    }
    return false;
  }
  function arrowEnd(f) {   // when an arrow's flight is over: a thud at the target, or an arrow stuck in the ground when it missed
    if (f._end) return; f._end = 1; const miss = f.hit === false, x = f.tx + (miss ? (f.tx - f.x) * .12 : 0), y = f.ty + (miss ? (f.ty - f.y) * .12 : 0), z = miss ? 0 : (f.tz !== undefined ? f.tz : 30);
    if (f.vang === undefined) f.vang = Math.atan2(sy(f.tx, f.ty, z) - sy(f.x, f.y, f.z0 || 52), sx(f.tx, f.ty) - sx(f.x, f.y));
    if (f.hit === false) { stuck.push({ x, y, ang: f.vang || .4, t0: GT, dur: 1.6, bolt: f.arrow === 'bolt' }); for (let i = 0; i < N(5); i++) part(x, y, 2, rr(-.5, .5), rr(-.5, .5), rr(20, 50), .4, 2, '#8a7a50', { g: 220, d: 1 }); return; }
    if (!pxNear('hit', x, y, .3)) flash(x, y, z, 14, .22, '#fff4d0'); for (let i = 0; i < N(7); i++) part(x, y, z, rr(-1.2, 1.2), rr(-1.2, 1.2), rr(10, 60), rr(.25, .5), rn() < .5 ? 2 : 1, i % 3 ? '#c8a878' : '#f4e8d0', { g: 260, d: .8 });
    live({ t: 'star', x, y, z, dur: .18, c: '#ffffff', c2: '#ffe8b0', r: 9 });
  }
  function drawStuck(g) {
    for (let i = stuck.length - 1; i >= 0; i--) { const s = stuck[i], p = (GT - s.t0) / s.dur; if (p > 1) { stuck.splice(i, 1); continue; } const X = sx(s.x, s.y), Y = sy(s.x, s.y, 0), wob = p < .15 ? Math.sin(p * 90) * (1 - p / .15) * .35 : 0; g.globalAlpha = p > .7 ? (1 - p) / .3 : 1; arrowSprite(g, X - Math.cos(s.ang + wob) * 9, Y - Math.sin(s.ang + wob) * 9 - 5, s.ang + wob + .5, 11, s.bolt); }
    g.globalAlpha = 1;
  }

  /* ================= a shot's release =================
     The body is drawn from its own Bow clip; this only remembers the release (for the arrow's start point and where the arrow lands)
     and puffs a little flash and dust at the bow. */
  function shot(e, tx, ty, bolt) {   // a shooter's release (called where an arrow is loosed): the arrow's start, a flash at the bow
    if (!e) return; const dx = tx - e.x, dy = ty - e.y, l = Math.hypot(dx, dy) || 1, ax = dx / l, ay = dy / l;
    try { FEEL.release(e, tx, ty); } catch (e2) { }   // the bow's kick (src/fightfeel.js)
    if (dt) { flash(e.x + ax * .5, e.y + ay * .5, 52, bolt ? 7 : 9, .22, '#fff4d0'); for (let i = 0; i < N(4); i++) part(e.x + ax * .5, e.y + ay * .5, 52, ax * rr(.5, 1.6) + rr(-.2, .2), ay * rr(.5, 1.6) + rr(-.2, .2), rr(-10, 20), .3, 1, '#f4efe4', { k: 4, d: 3 }); }
    return { x: e.x + ax * .45, y: e.y + ay * .45 };
  }

  /* ================= fields (walls) ================= */
  function field(g, f) {
    const kind = f.kind, X = sx(f.x + .5, f.y + .5), Y = sy(f.x + .5, f.y + .5, 0); if (!f._v) f._v = GT; const born = Math.min(1, (GT - f._v) / .45), left = f.until - GT, fadeOut = left < 1 ? Math.max(0, left) : 1, a = born * fadeOut, t = GT, ph = f.i * 1.7 + (f.x * 3.1 + f.y * 1.3);
    const dm = (cx, cy, rx, ry) => { g.beginPath(); g.moveTo(cx, cy - ry); g.lineTo(cx + rx, cy); g.lineTo(cx, cy + ry); g.lineTo(cx - rx, cy); g.closePath(); };
    g.globalAlpha = a;
    if (kind === 'stone') {
      const h = 28 * born, W = 30, H = 15, cx = X, cy = Y;
      g.fillStyle = '#6e685e'; g.beginPath(); g.moveTo(cx - W, cy); g.lineTo(cx, cy + H); g.lineTo(cx, cy + H - h); g.lineTo(cx - W, cy - h); g.closePath(); g.fill();   // west face
      g.fillStyle = '#58534a'; g.beginPath(); g.moveTo(cx + W, cy); g.lineTo(cx, cy + H); g.lineTo(cx, cy + H - h); g.lineTo(cx + W, cy - h); g.closePath(); g.fill();   // east face
      g.fillStyle = '#9a9387'; dm(cx, cy - h, W, H); g.fill();
      g.strokeStyle = '#3e3a33'; g.lineWidth = 1; g.beginPath(); for (let r = 1; r < 4; r++) { const yy = cy + H - h * r / 4; g.moveTo(cx - W, yy - H); g.lineTo(cx, yy); g.lineTo(cx + W, yy - H); } for (let c = 0; c < 3; c++) { const xo = (c + .5) * W / 3 * ((c + f.i) % 2 ? .6 : 1) ; g.moveTo(cx - xo, cy + H - xo * .5 - h * .75 * 0); g.lineTo(cx - xo, cy + H - xo * .5 - h); g.moveTo(cx + xo, cy + H - xo * .5); g.lineTo(cx + xo, cy + H - xo * .5 - h); } g.stroke();
      g.strokeStyle = '#c8c0b0'; g.globalAlpha = a * .5; dm(cx, cy - h, W, H); g.stroke();
      if (born < 1 && ev(24.0)) part(f.x + rr(.1, .9), f.y + rr(.1, .9), 2, 0, 0, rr(10, 30), .5, 5, '#8a7a60', { k: 2, grow: 6, a: .4 });
    } else {
      const c = kind === 'fire' ? PAL.fire : kind === 'venom' ? PAL.venom : kind === 'bind' ? PAL.aether : PAL.mind, hgt = (kind === 'fire' ? 34 : kind === 'venom' ? 24 : kind === 'bind' ? 30 : 40) * born;
      g.globalAlpha = a * .35; g.fillStyle = c[2]; dm(X, Y, 29, 14.5); g.fill(); g.globalAlpha = a * .55; g.strokeStyle = c[1]; g.lineWidth = 1; dm(X, Y, 29, 14.5); g.stroke();
      if (kind === 'fire') {   // flame tongues: layered, flickering, rising
        if (pxHas('flame')) { const A = PXS.flame, fr = Math.floor(GT * A.fps + ph * 3); g.globalAlpha = 1; pxFrame(g, 'flame', fr % A.n, X - 13, Y - 3, 1.55 * born, false, 0, a); pxFrame(g, 'flame', (fr + 11) % A.n, X + 12, Y + 5, 1.85 * born, true, 0, a); } else flameTongues(g, X, Y, 34, hgt, c, a, t, 5, ph); g.globalCompositeOperation = 'screen'; blob(g, X, Y - 10, 30, c[2], a * .35); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
        if (ev(33)) part(f.x + rr(.1, .9), f.y + rr(.1, .9), rr(6, 22), 0, 0, rr(30, 70), rr(.5, 1), 2, c[ri(0, 2)], { k: 4, g: -20 }); if (ev(7)) part(f.x + .5, f.y + .5, 34, 0, 0, rr(10, 20), .9, 5, '#3a2a24', { k: 2, grow: 9, a: .35 });
      } else if (kind === 'venom') {   // a green, bubbling sheet with drips
        const g2 = g.createLinearGradient(0, Y - hgt, 0, Y); g2.addColorStop(0, 'rgba(120,230,80,0)'); g2.addColorStop(1, 'rgba(70,170,50,.62)'); g.globalAlpha = a; g.fillStyle = g2; g.fillRect(X - 25, Y - hgt, 50, hgt + 2);
        for (let i = 0; i < 4; i++) { const q = (t * .6 + i * .27 + ph) % 1; g.globalAlpha = a * (1 - q); g.strokeStyle = c[0]; g.lineWidth = 1; g.beginPath(); g.arc(X - 18 + i * 12 + Math.sin(t * 2 + i) * 2, Y - q * hgt, 2 + (i % 2) * 1.5, 0, TAU); g.stroke(); }
        g.globalAlpha = a * .8; g.fillStyle = c[1]; g.fillRect(X - 26, Y - hgt - 1, 52, 2); if (ev(13.2)) part(f.x + rr(.1, .9), f.y + rr(.1, .9), rr(8, hgt), 0, 0, rr(10, 30), .8, ri(3, 4), c[ri(0, 2)], { k: 6, d: .2 });
      } else if (kind === 'bind') {   // a humming sheet of teal light with arcs and sparks
        g.globalCompositeOperation = 'screen'; const g2 = g.createLinearGradient(0, Y - hgt, 0, Y); g2.addColorStop(0, 'rgba(110,240,220,0)'); g2.addColorStop(1, 'rgba(60,200,200,.5)'); g.globalAlpha = a; g.fillStyle = g2; g.fillRect(X - 26, Y - hgt, 52, hgt + 2);
        g.strokeStyle = c[0]; g.lineWidth = 1; g.globalAlpha = a * .9; g.beginPath(); for (let i = 0; i < 3; i++) { const yy = Y - 4 - ((t * 24 + i * 11 + ph * 7) % hgt); g.moveTo(X - 26, yy); for (let s = 1; s <= 6; s++) g.lineTo(X - 26 + s * 52 / 6, yy + Math.sin(t * 18 + s * 2 + i + ph) * 3); } g.stroke(); blob(g, X, Y - hgt * .4, 22, c[2], a * .3); g.globalCompositeOperation = 'source-over';
        if (ev(12.0)) part(f.x + rr(.1, .9), f.y + rr(.1, .9), rr(4, hgt), rr(-.3, .3), rr(-.3, .3), rr(-10, 10), .3, 2, c[0], { k: 4 });
      } else {   // aether: a tall, shimmering violet-white pane with runes scrolling up it
        g.globalCompositeOperation = 'screen'; const g2 = g.createLinearGradient(0, Y - hgt, 0, Y); g2.addColorStop(0, 'rgba(200,170,255,.05)'); g2.addColorStop(.5, 'rgba(170,130,255,.32)'); g2.addColorStop(1, 'rgba(130,90,230,.55)'); g.globalAlpha = a; g.fillStyle = g2; g.fillRect(X - 25, Y - hgt, 50, hgt + 2);
        g.strokeStyle = c[0]; g.lineWidth = 1; for (let i = 0; i < 3; i++) { const q = (t * .5 + i / 3 + ph) % 1, yy = Y - q * hgt; g.globalAlpha = a * Math.sin(q * Math.PI) * .9; g.beginPath(); g.moveTo(X - 14 + Math.sin(i + ph) * 4, yy); g.lineTo(X - 6, yy - 3); g.lineTo(X, yy + 2); g.lineTo(X + 6, yy - 3); g.lineTo(X + 14 + Math.sin(i * 2 + ph) * 4, yy); g.stroke(); }
        g.globalAlpha = a * .8; g.fillStyle = c[0]; for (let i = 0; i < 4; i++) { const xx = X - 20 + i * 13 + Math.sin(t * 3 + i + ph) * 2; g.fillRect(Math.round(xx), Math.round(Y - hgt + 1 + (i % 2) * 4), 1, Math.round(hgt * .85)); } blob(g, X, Y - hgt * .5, 24, c[1], a * .22); g.globalCompositeOperation = 'source-over';
        if (ev(9.6)) part(f.x + rr(.1, .9), f.y + rr(.1, .9), rr(0, hgt), 0, 0, rr(14, 40), .8, 2, c[ri(0, 1)], { k: 4 });
      }
    }
    g.globalAlpha = 1;
  }
  function gate(g, m, closed) {   // a Rune Gate mouth: a swirling oval portal with a lit rim
    const X = sx(m.x, m.y), Y = sy(m.x, m.y, 0), P_ = PAL.arcane, t = GT;
    if (closed) { ell(g, X, Y - 26, 14, 26, 'rgba(140,140,160,.6)', null, 3, 1); return; }
    if (pxLoop(g, 'moongate', X, Y, 1, m.x * 3)) return;
    g.globalAlpha = 1; ell(g, X, Y - 26, 14, 26, null, '#0a1230', 0, .7); g.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) { const a = t * (2 + i * .4) + i * 1.6, rx = 3 + i * 3, ry = 5 + i * 6; ell(g, X + Math.cos(a) * 2, Y - 26 + Math.sin(a) * 3, rx, ry, P_[i % 2 + 1], null, 2, .8 - i * .15); }
    ell(g, X, Y - 26, 14, 26, P_[0], null, 2, .9); ell(g, X, Y - 26, 17, 29, P_[2], null, 3, .3); blob(g, X, Y - 26, 30, P_[2], .28); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (ev(27.0)) { const a = rn() * TAU; part(m.x + .0, m.y + .0, 26 + Math.sin(a) * 24, 0, 0, rr(-6, 6), rr(.4, .8), 2, P_[ri(0, 2)], { k: 4, d: .2 }); }
  }

  /* ================= the generic records, upgraded (FX: ring, boom, puff, heal, bolt; EFX: groundwarn, cloud, root, mark, mring, flask) ================= */
  function fx(g, f, X, Y) {   // → true when drawn here
    const p = (GT - f.t0) / f.dur, k = f.k;
    if (k === 'slash') return pxNear('hit', f.x, f.y, .25) || pxNear('swing', f.x, f.y, .3);   // the blow's own sparks say it; a miss keeps the thin arc
    if (k === 'ring' && f._px === undefined) { const C = /^#[0-9a-f]{6}$/i.test(f.c || '') ? rampOf(f.c) : PAL.arcane;   // the old plain ring: nothing if the spell itself is already showing, else a seal or a glint in its colour
      f._px = pxHas('seal') && pxHas('glint') ? (pxNear('magic', f.x, f.y, .4) || pxNear('gate', f.x, f.y, .4) ? 1 : f.c === '#fff2b0' ? (RP.raise({ x: f.x, y: f.y, e: null }, PAL.holy), 1) : (f.r || f.dur > .7 ? sp1('seal', f, C, { gnd: 1, sc: Math.min(2.2, (f.r || 1) * .8), pri: 2 }) : sp1('glint', f, C, { z: 30, pri: 2 }), 1)) : 0; }
    if (k === 'ring' && f._px) return true;
    if (k === 'puff' && f._px === undefined) f._px = pxHas('smoke') ? (pxNear('magic', f.x, f.y, .3) ? 1 : (sp1('smoke', f, PAL.grey, { sc: 1, pri: 2, lt: '' }), 1)) : 0;
    if (k === 'puff' && f._px) return true;
    if (k === 'ring') { if (!f._v) { f._v = 1; const C = f.c || '#e0e0ff'; for (let i = 0; i < N(6); i++) { const t = rn() * TAU; part(f.x, f.y, 0, Math.cos(t) * .9, Math.sin(t) * .9, rr(5, 30), .55, 2, C, { k: 4, d: 1.4 }); } }
      const C = f.c || '#e0e0ff', r = (f.r ? f.r * .35 : .22) + p * (f.r || 1.15), [rx, ry] = gr(r * .55); ell(g, X, Y, rx, ry, C, null, 4, (1 - p) * .25); ell(g, X, Y, rx, ry, C, null, 2, (1 - p) * .95); ell(g, X, Y, rx * .85, ry * .85, '#ffffff', null, 1, (1 - p) * .5); return true; }
    if (k === 'boom') { if (!f._v) { f._v = 1; const rr_ = f.r || 1.5; const P_ = PAL.fire, z = 8; flash(f.x, f.y, z, 30 + rr_ * 22, .45, P_[1]); live({ t: 'shock', x: f.x, y: f.y, dur: .55, r: rr_ * .9, c: P_[1], c2: P_[0] }); burst(f.x, f.y, z, 10 + rr_ * 6, P_, { sp: 1.6 + rr_ * .8, up0: 20, up1: 100, g: 180, life: .8 }); for (let i = 0; i < N(3 + rr_ * 2); i++) part(f.x + rr(-.4, .4) * rr_, f.y + rr(-.4, .4) * rr_, 8, rr(-.3, .3), rr(-.3, .3), rr(15, 40), rr(.6, 1), 7, '#34281f', { k: 2, grow: 10, g: -8, a: .55 }); }
      return true; }
    if (k === 'puff') { if (!f._v) { f._v = 1; for (let i = 0; i < N(7); i++) part(f.x + rr(-.25, .25), f.y + rr(-.25, .25), rr(14, 34), rr(-.3, .3), rr(-.3, .3), rr(10, 30), rr(.5, .9), rr(4, 6), '#d8d8e6', { k: 2, grow: 8, a: .55, g: -10 }); for (let i = 0; i < N(4); i++) part(f.x, f.y, rr(14, 30), rr(-.5, .5), rr(-.5, .5), rr(10, 40), .5, 2, '#ffffff', { k: 4 }); } return true; }
    if (k === 'heal') { if (!f._v) { f._v = 1; (recipe('heal') || R.heal)({ x: f.x, y: f.y, e: null }, PAL.heal); } return true; }
    if (k === 'bolt') { if (!f._v) { f._v = 1; if (pxBolt(f)) return true; const P_ = PAL.bolt; bolt(f.x + rr(-.5, .5), f.y - rr(.5, 1.2), 150, f.x, f.y, 8, f.dur + .15, P_[1]); live({ t: 'scorch', x: f.x, y: f.y, dur: 1.4, r: .5 }); flash(f.x, f.y, 10, 44, .3, P_[0]); flash(f.x, f.y, 90, 40, .12, P_[1]); burst(f.x, f.y, 4, 10, P_, { sp: 2.2, up0: 0, up1: 50, g: 100, c0: 0, c1: 1, k: 3, life: .45 }); } return true; }
    return false;
  }
  function efx(g, f, X, Y) {
    const k = f.k;
    if (k === 'proj') { if (f.arrow) return proj(g, f); if (GT > f.t1 + .02) return true; if (f.col && f.col !== '#e8dcc0') { mprojLike(g, f); return true; } return false; }
    if (k === 'groundwarn') {
      const p = Math.max(0, Math.min(1, (GT - f.t0) / (f.at - f.t0))), P_ = f.id ? palOf(f.id) : PAL.gold, [rx, ry] = gr(f.r), key = String(f.id || '').slice(-2);
      ell(g, X, Y, rx, ry, null, P_[2], 0, .08 + p * .16); ell(g, X, Y, rx, ry, P_[1], null, 3, .22); ell(g, X, Y, rx, ry, P_[0], null, 1.5, .55 + p * .4); ell(g, X, Y, rx * p, ry * p, P_[1], null, 1.5, .5);
      for (let i = 0; i < 12; i++) { const t = GT * .8 + i * TAU / 12; dot(g, X + Math.cos(t) * rx, Y + Math.sin(t) * ry, 2, P_[0], .5 + .4 * Math.sin(GT * 6 + i)); }
      if (key === '55' && dt) { if (!f._m) f._m = 0; const want = Math.floor(p * 9); while (f._m < want) { f._m++; const a = rn() * TAU, d = Math.sqrt(rn()) * f.r, mx = f.x + Math.cos(a) * d, my = f.y + Math.sin(a) * d; live({ t: 'meteor', x: mx, y: my, dur: .45 + rn() * .15, pal: P_ }); } }
      if (key === '49' && ev(30.0)) { const a = rn() * TAU, d = rn() * f.r; part(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, rr(60, 110), 0, 0, 0, .3, 2, PAL.bolt[0], { k: 4 }); }
      if (key === '57') for (let i = 0; i < 6; i++) { const t = i * TAU / 6 + GT * .3; g.globalAlpha = p * .6; g.strokeStyle = '#2a1e12'; g.lineWidth = 2; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(t) * rx * p, Y + Math.sin(t) * ry * p); g.stroke(); } g.globalAlpha = 1;
      return true; }
    if (k === 'mproj') { if (f.e) mproj(g, f); return true; }
    if (k === 'mring') { const e = f.e; if (!e || e.gone) return true; const p = Math.max(0, Math.min(1, (GT - f.t0) / Math.max(.1, f.until - f.t0))), P_ = f.id ? palOf(f.id) : PAL.fire, X_ = sx(e.x, e.y), Y_ = sy(e.x, e.y, 0), [rx, ry] = gr(1.3 * (1 - p * .55)); ell(g, X_, Y_, rx, ry, P_[2], null, 4, p * .3); ell(g, X_, Y_, rx, ry, P_[1], null, 2, .4 + p * .5); ell(g, X_, Y_, rx * .6, ry * .6, P_[0], null, 1, p * .8); g.globalCompositeOperation = 'screen'; blob(g, X_, Y_ - 6, 10 + p * 24, P_[1], p * .5); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; if (ev(21 + p * 30)) { const t = rn() * TAU, d = rr(.3, 1.2); part(e.x + Math.cos(t) * d, e.y + Math.sin(t) * d, 0, 0, 0, rr(20, 70) * (.5 + p), rr(.4, .8), 2, P_[ri(0, 2)], { k: 4, g: -20 }); } return true; }
    if (k === 'cloud') { if (ev(30.0)) part(f.x + rr(-f.r, f.r), f.y + rr(-f.r, f.r), rr(8, 24), rr(-.2, .2), rr(-.2, .2), rr(4, 12), 1.2, rr(8, 12), '#1c1428', { k: 2, grow: 10, a: .5 }); return true; }
    if (k === 'root') { const [rx, ry] = gr(f.r); ell(g, X, Y, rx, ry, '#8a6a3a', null, 2, .8); for (let i = 0; i < 7; i++) { const t = i * TAU / 7 + f.x; const cx = X + Math.cos(t) * rx * .8, cy = Y + Math.sin(t) * ry * .8; g.strokeStyle = '#5a3a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(t * 3) * 4, cy - 10 - (i % 3) * 3); g.stroke(); } return true; }
    if (k === 'mark' && f.e && !f.e.gone) { const e = f.e, X_ = sx(e.x, e.y), Y_ = sy(e.x, e.y, ctrZ(e) * 1.9), P_ = palOf(f.id || 'magery.43'), pp = Math.min(1, (GT - (f.until - 2)) / 2); g.globalCompositeOperation = 'screen'; blob(g, X_, Y_, 12 + Math.sin(GT * 14 + pp * 10) * 3 + pp * 6, P_[2], .6); g.globalCompositeOperation = 'source-over'; g.save(); g.translate(X_, Y_); g.rotate(GT * 2.4); g.strokeStyle = P_[1]; g.lineWidth = 2; g.globalAlpha = 1; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(Math.cos(a) * 3, Math.sin(a) * 3); g.lineTo(Math.cos(a) * 8, Math.sin(a) * 8); } g.stroke(); g.strokeRect(-4, -4, 8, 8); g.restore(); if (ev(30.0)) part(e.x, e.y, ctrZ(e) * 1.9, rr(-.3, .3), rr(-.3, .3), rr(-10, 10), .5, 2, P_[ri(0, 2)], { k: 4 }); return true; }
    return false;
  }
  function mprojLike(g, f) {   // a creature's or unknown missile: a glowing coloured orb with a trail, moving from (x, y) to (tx, ty)
    const p = Math.max(0, Math.min(1, (GT - f.t0) / Math.max(.05, f.t1 - f.t0))), x = f.x + (f.tx - f.x) * p, y = f.y + (f.ty - f.y) * p, z = 30 + Math.sin(p * Math.PI) * (f.arc || 6), X = sx(x, y), Y = sy(x, y, z), fire = /^#ff[89a-f]/.test(f.col || ''), pal = fire ? PAL.fire : PAL.arcane, big = f.big ? 1.4 : 1;
    if (pxHas('missile') && /^#[0-9a-f]{6}$/i.test(f.col || '')) flyer(g, X, Y, sx(f.tx, f.ty) - sx(f.x, f.y), sy(f.tx, f.ty) - sy(f.x, f.y), GT - f.t0, .9 * big, fire ? PAL.fire : rampOf(f.col));
    else { g.globalCompositeOperation = 'screen'; blob(g, X, Y, 12 * big, fire ? pal[2] : f.col, .65); blob(g, X, Y, 6 * big, pal[1], .95); blob(g, X, Y, 3 * big, '#ffffff', 1); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    for (let i = em(110); i > 0; i--) part(x + rr(-.06, .06), y + rr(-.06, .06), z + rr(-3, 3), 0, 0, rr(-8, 12), .4, 2, fire ? pal[ri(1, 3)] : f.col, { k: 4 });
    if (GT >= f.t1 - .03 && !f._end) { f._end = 1; if (!f.noImpact) { flash(f.tx, f.ty, 24, 30, .25, fire ? pal[1] : f.col); if (/^#[0-9a-f]{6}$/i.test(f.col || '')) px('glint', f.tx, f.ty, { z: 24, sc: 1.4, pal: fire ? PAL.fire : rampOf(f.col), pri: 2 }); burst(f.tx, f.ty, 24, 7, fire ? pal : PAL.arcane, { sp: 1.4, up0: 0, up1: 40, g: 80, c0: 0, c1: 1, k: 4 }); } }
  }
  function lights() { const out = []; for (const L of PXL) { const p = (GT - L.t0) / L.dur; if (L.lt && p >= 0 && p < .7) out.push([L.x, L.y, (L.lt === 'magic' ? 1.8 : 3.2) * (1 - p) + .4, L.lt]); } for (const L of LV) { const p = (GT - L.t0 - (L.delay || 0)) / L.dur; if (p < 0 || p > 1) continue; if (L.t === 'flash' || L.t === 'pillar' || L.t === 'bolt') out.push([L.x !== undefined ? L.x : L.x1, L.y !== undefined ? L.y : L.y1, 2.6 * (1 - p) + .4, (L.t === 'bolt' || (L.c && /^#(cf|ff|e8)/.test(String(L.c)))) ? 'bolt' : (L.t === 'pillar' || (L.c && /^#ff[89a-f]/.test(String(L.c))) ? 'fire' : 'magic')]); } return out.slice(0, 8); }
  return { hit, fell, swing, proc, slam, breath, arrive, drink, hide, state, stateReady, recipes: { R, RP }, FIRES, fireCold, fireOver, px, pxLoop, pxHas, shed, get pxReady() { return pxOff || Object.keys(PXS).every(k => PXS[k].lazy || PXI[k]); }, get pxCount() { return PXL.length; }, land, begin, draw, drawGround: g => { if (typeof FX !== 'undefined') for (const f of FX) if (f.k === 'msign') castGround(g, f); if (PXL.length) drawPx(g, 1); }, cast, held, mproj, fx, efx, field, gate, shot, track, drawStuck, lights, PAL, palOf, live, flash, burst, part, ring, N, get dens() { return dens; }, get count() { return PA.length + LV.length + PXL.length; }, get drawn() { return drawn; }, ctrZ };
})();
