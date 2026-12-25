/* ================= CREATURE MOTION: the creatures on the first bestiary sheets stand and walk like living things =================
   Eight creatures still wear the first bestiary packs: five poses a facing (step, stand, step, wind-up, strike), so they stood frozen and
   walked three frames on a clock, feet sliding. New art for them is a later job; until then this file moves the art they have. Drawing
   only: nothing here is read by the rules, the save or the server, and a fight's own poses (wind-up, strike, recover) are left as they are.

     standing   the body rises and settles with its breath: the sprite is drawn in a few horizontal bands, the upper ones a pixel or two
                higher, so the feet stay planted. Each kind has its own depth and pace (a hound pants, an earth elemental heaves slowly).
                The slime wobbles as jelly does; the mire spider now and then drums its legs.
     walking    the steps follow the ground actually covered (as the newer creatures' do), a little slower at a stroll than at a charge,
                and stop when the creature is held. The body dips on each footfall and the heavy ones shift their weight from side to side.

   CMO is the whole tuning table. A kind that is not in it is drawn as before. */
const CMO = {   // br: share of its height the top rises with a breath · pw: 1 the whole body, 2 legs planted · hz: breaths a second · bob, sway: pixels while walking · lean: pixels of slow sway standing
  hound:           { br: .05,  pw: 1.4, hz: .62, bob: 1, sway: 0 },
  snapper:         { br: .05,  pw: 1,   hz: .26, bob: 1, sway: 0 },
  spider:          { br: .06,  pw: 1,   hz: .4,  bob: 0, sway: 0, drum: 1 },
  slime:           { br: .09,  pw: 1,   hz: .75, jelly: 1 },
  gargoyle:        { br: .032, pw: 2,   hz: .3,  bob: 1, sway: 1, lean: .6 },
  stone_gargoyle:  { br: .026, pw: 2,   hz: .22, bob: 1, sway: 1, lean: .5 },
  earth_elemental: { br: .03,  pw: 2,   hz: .2,  bob: 1, sway: 1, lean: .7 },
  hollow_mother:   { br: .03,  pw: 2,   hz: .15, bob: 2, sway: 2, lean: 1.2 } };
/* A boss painted in one colour over another creature's art read as a flat cut-out. Its material gives the paint depth: `shade` is the
   colour its shadows fall to (gold darkens to bronze, not to grey), `gloss` deepens the contrast as metal does, `a` makes it a little
   see-through. Only the painted (masked) pixels change; eyes, leather and metal keep their own colours. */
const CMAT = {
  false_king:       { shade: '#6a340c', gloss: 1.3 },            // gold wrappings
  gilded_wyrm:      { shade: '#7a3a08', gloss: 1.3 },
  wyrm_brood:       { shade: '#5a3c10', gloss: 1.15 },
  kings_reflection: { shade: '#4a5c9c', gloss: 1.1, a: .86 } };  // a reflection: glass-pale, blue in its shadows, not quite solid
function cmMat(id) { return (typeof id === 'string' && CMAT[id]) || null; }
const cmSeed = e => ((e.id || 0) * 2654435761 >>> 0) / 4294967296;   // each creature its own beat, so a pack never breathes in step
/* The newer creatures' walks are locked to the ground they cover, with the stride measured from the clip itself, so the feet never slide.
   Most of them have only a walk, and a walk's stride is short: at a charge the legs of a bear cycled 6.5 times a second, a boar's and a
   rat's over 9, which reads as a flicker, not a run. So the pace of the legs has a ceiling that falls with the size of the body (CMP); past
   it the stride lengthens instead, as a running animal's does. At a stroll, and for every creature whose charge is under its ceiling
   (the orc and the other two-legged ones), nothing changes. Returns the distance to count towards the walk cycle. */
const CMP = { base: 6.4, perSize: 1.7, min: 3.2, max: 5.6 };   // cycles a second: base − perSize × size, kept between min and max
function cmStride(e, L, d) {
  const A = L.animations, w = A.run && (e.run ?? e.speed > 3.5) ? A.run : A.walk, v = e.speed || 0; if (!w || !w.strideTiles || !(v > 0)) return d;
  const cap = cl(CMP.base - CMP.perSize * ((MON[e.type] || {}).size || 1), CMP.min, CMP.max), hz = v / w.strideTiles;
  return hz > cap ? d * cap / hz : d;
}
/* The newer creatures stand in four to eight frames held about a third of a second each: three pictures a second, a sway in jerks. Each
   frame now melts into the next over the second half of its time, so the sway is one movement. cmIdle picks the frame as before and says
   which comes next and how far along the melt is (0 for the first half). Not on low detail (it is a second draw), not for a see-through coat. */
function cmIdle(I, ms) {
  const n = I.frames.length; let f = 0; for (; f < n - 1; f++) { if (ms < I.durationMs[f]) break; ms -= I.durationMs[f]; }
  const k = cl(ms / (I.durationMs[f] || 1), 0, 1), u = cl((k - .5) / .5, 0, 1), nx = I.loop === false ? I.frames[Math.min(n - 1, f + 1)] : I.frames[(f + 1) % n];
  return { col: I.frames[f], nx, mix: nx === I.frames[f] ? 0 : u * u * (3 - 2 * u) };
}
const cmLow = () => typeof detlMode === 'function' && (detlMode() === 'low' || DETL.lv >= 2);
function cmMelt(g, e, p, x, y, s) {
  if (!(p.mix > .02) || p.nx == null || cmLow()) return false;
  const F = BESTIARY.frame, dw = Math.round(F.width * s), dh = Math.round(F.height * s), v = bsVariantOf(e), al = bsAlpha(bsVr(e.type, v)); if (al < 1) return false;
  const late = p.mix >= .5, A = bsSrc(e.type, v, p.row, late ? p.nx : p.col, dw, dh), B = bsSrc(e.type, v, p.row, late ? p.col : p.nx, dw, dh);
  const dx = Math.round(x - F.pivot[0] * s), dy = Math.round(y - F.pivot[1] * s), a0 = g.globalAlpha;
  g.drawImage(A[0], A[1], 0, A[4], A[5], dx + A[2], dy + A[3], A[4], A[5]);                                     // the nearer frame whole, the other over it as far as the melt has gone
  g.globalAlpha = a0 * (late ? 1 - p.mix : p.mix); npDraw.call(g, B[0], B[1], 0, B[4], B[5], dx + B[2], dy + B[3], B[4], B[5]); g.globalAlpha = a0;
  return true;
}
/* A creature that turned about did so in one frame: facing east, then facing west. Standing and walking, its drawn facing now steps
   through the facings between, the short way round, one every CMT seconds (half a turn in under a quarter of a second), and a facing
   that flickers back within one step is never shown. An attack, a hit and their recovery keep the facing the fight gave them, at once. */
const CMT = .055;
function cmTurn(e, p) {
  if (p.ph !== 'idle' && p.ph !== 'walk' && p.ph !== 'run' && p.ph !== 'stance') { e._tr = p.row; e._trT = GT; return p; }
  if (e._tr == null || !(GT >= e._trT) || GT - e._trT > .6) { e._tr = p.row; e._trT = GT; return p; }   // first seen, or not drawn for a while: as it faces
  if (e._tr === p.row) { e._trT = GT; return p; }
  const n = Math.floor((GT - e._trT) / CMT); if (n > 0) { const d = ((p.row - e._tr + 4) % 8 + 8) % 8 - 4; e._tr = ((e._tr + Math.sign(d) * Math.min(Math.abs(d), n)) % 8 + 8) % 8; e._trT += n * CMT; }
  p.row = e._tr; return p;
}
/* the pose of a creature on a first-pack sheet when it is neither winding up nor striking */
function cmPose(e, row) {
  const md = MON[e.type] || {}, W = BA.walk;
  if (e._wx != null) { const d = Math.min(1, Math.hypot(e.x - e._wx, e.y - e._wy)), v = Math.max(.4, e.speed || 0), top = md.speed || 3;
    if (d > 0) e._wph = ((e._wph || 0) + d / (v * BWALK / 1000 * (1 + .8 * (1 - Math.min(1, v / top))))) % 1; }   // at full speed the old pace of the legs; slower, a longer step
  e._wx = e.x; e._wy = e.y;
  if (e.speed > .3) { e._stood = null; const f = e._wph || 0, i = Math.floor(f * W.frames.length) % W.frames.length; return { row, col: W.frames[i], ph: 'walk', step: i, wph: f }; }
  if (e._stood == null) e._stood = GT;
  const M = CMO[e.type];
  if (M && M.drum && GT - e._stood > 2) { const t = (GT + cmSeed(e) * 9) % 5.5; if (t < .36) return { row, col: W.frames[Math.floor(t / .09) % W.frames.length], ph: 'idle', drum: 1 }; }   // a spider drums its legs where it stands
  return { row, col: BA.idle.frames[0], ph: 'idle' };
}
/* one cell drawn in horizontal bands: band by band the body is lifted (W.lift), stretched upwards from the feet (W.rise, a share of its
   height; negative squeezes it), leant (W.sway, pixels at the top) and wobbled (W.wob); W.wide widens it about its middle. Whole pixels
   only, so the art stays as crisp as it was. Rows that keep the same shift go down in one call: a breath costs three or four. */
function cmBands(g, img, sx, cw, ch, dx0, dy0, top, bot, foot, mid, W) {
  const H = Math.max(8, foot - top), wd = Math.max(2, Math.round(cw * (W.wide || 1))), xo = dx0 + mid - Math.round(mid * wd / cw), pw = W.pw || 1, wob = W.wob || 0;
  let tl = Infinity, rb = -1, rt = -1, rdy = 0, rdx = 0;
  const flush = () => { if (rb >= 0) npDraw.call(g, img, sx, rt, cw, rb - rt + 1, xo + rdx, dy0 + rt - rdy, wd, rb - rt + 1); rb = -1; };
  for (let r = bot; r >= top; r--) {
    const u = r >= foot ? 0 : Math.min(1, (foot - r) / H), dy = Math.round((W.lift || 0) + (W.rise || 0) * H * Math.pow(u, pw)),
      dx = Math.round((W.sway || 0) * u * Math.sqrt(u) + (wob ? wob * Math.sin(u * 5 + W.wt) * Math.min(1, u * 3) : 0)), t = r - dy;
    if (t >= tl) continue;                                                                   // squeezed: the row below already stands here
    if (tl !== Infinity && tl - t > 1) { flush(); npDraw.call(g, img, sx, r, cw, 1, xo + dx, dy0 + t + 1, wd, tl - t - 1); }   // stretched: this row fills the gap too
    if (rb >= 0 && dy === rdy && dx === rdx && r === rt - 1) rt = r; else { flush(); rb = rt = r; rdy = dy; rdx = dx; }
    tl = t; }
  flush();
}
/* A body in bands costs four to a dozen draws, and a crowd of them more than all the rest of the crowd. So each moved body is put together
   once and kept, and the same moment of the same breath is one draw from then on. For that the motion comes in fine steps (CMQ), smaller
   than the whole pixels it is drawn in. Cropped to the body, bounded by memory, oldest out first. */
const CMQ = { px: 4, sway: 2, walk: 16, jelly: 48, wob: 12 };   // steps to a pixel of rise and of lean, to a walk cycle (a slime's bounces more, so finer), to a wobble
const CMC = new Map(), CMCM = { bytes: 0, max: Math.min(innerWidth, innerHeight) < 600 ? 6e6 : 16e6 };
function cmKept(key, img, sx, dw, dh, top, bot, foot, mid, box, W) {
  let c = CMC.get(key); if (c) { CMC.delete(key); CMC.set(key, c); return c; }
  const H = Math.max(8, foot - top), up = Math.ceil((W.lift || 0) + Math.max(0, W.rise || 0) * H) + 2, side = Math.ceil(Math.abs(W.sway || 0) + (W.wob || 0) + Math.max(0, (W.wide || 1) - 1) * dw / 2) + 4;
  const ox = Math.floor(box[0]) - side, oy = top - up; c = document.createElement('canvas'); c.width = Math.ceil(box[2]) + side - ox; c.height = bot + 2 - oy; c.ox = ox; c.oy = oy;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; cmBands(g, img, sx, dw, dh, -ox, -oy, top, bot, foot, mid, W);
  CMC.set(key, c); CMCM.bytes += c.width * c.height * 4;
  while (CMCM.bytes > CMCM.max && CMC.size > 1) { const k0 = CMC.keys().next().value, c0 = CMC.get(k0); CMCM.bytes -= c0.width * c0.height * 4; CMC.delete(k0); }
  return c;
}
/* draws a creature standing or walking with its motion; false when there is nothing to add (the caller draws the plain cell) */
function cmDraw(g, e, p, x, y, s) {
  if (bsLayout(e.type)) return (p.ph === 'idle' || p.ph === 'stance') && cmMelt(g, e, p, x, y, s);   // a newer creature: its standing frames melt into each other
  const M = CMO[e.type]; if (!M || (p.ph !== 'idle' && p.ph !== 'walk')) return false;
  const F = BESTIARY.frame, dw = Math.round(F.width * s), dh = Math.round(F.height * s), v = bsVariantOf(e), vr = bsVr(e.type, v), src = bsSrc(e.type, v, p.row, p.col, dw, dh, true);
  const box = npBox(src[0], src[1], 0, dw, dh); if (!box) return false;
  const foot = Math.round(F.pivot[1] * s), top = Math.max(0, Math.floor(box[1]) - 2), bot = Math.min(dh - 1, Math.ceil(box[3]) + 1), H = Math.max(8, foot - top), W = { pw: M.pw };
  const st = (v, n) => Math.round(v * n) / n; let k;   // k: which moment this is
  if (p.ph === 'walk') { const nw = M.jelly ? CMQ.jelly : CMQ.walk, q = Math.floor((p.wph || 0) * nw), f = (q + .5) / nw; k = 'w' + q; const c = .5 - .5 * Math.cos(f * 4 * Math.PI);   // c: 0 on a footfall, 1 as the legs pass
    if (M.jelly) { W.rise = .1 * Math.sin(f * 4 * Math.PI); W.wide = 1 - W.rise * .7; W.wob = 1; W.wt = f * 4 * Math.PI; }
    else { W.lift = (M.bob || 0) * c * Math.max(1, s * .8); W.sway = (M.sway || 0) * Math.sin(f * 2 * Math.PI) * Math.max(1, s * .8); } }
  else if (p.drum) return false;
  else { const t = (GT * M.hz + cmSeed(e)) * 2 * Math.PI, n = H * CMQ.px;
    if (M.jelly) { const w = Math.round(t * 1.7 / (2 * Math.PI) * CMQ.wob) % CMQ.wob; W.rise = st(M.br * Math.sin(t), n); W.wide = 1 - W.rise * .6; W.wob = .8; W.wt = w / CMQ.wob * 2 * Math.PI; k = 'j' + Math.round(W.rise * n) + ',' + w; }
    else { const b = .5 - .5 * Math.cos(t); W.rise = st(Math.max(M.br, 1.6 / H) * b * b * (3 - 2 * b), n); W.sway = st((M.lean || 0) * Math.sin(t * .37) * Math.max(1, s * .8), CMQ.sway); k = 'b' + Math.round(W.rise * n) + ',' + W.sway; } }   // a small body still gets its pixel of breath
  const dx0 = Math.round(x - F.pivot[0] * s), dy0 = Math.round(y - F.pivot[1] * s), a0 = g.globalAlpha, al = bsAlpha(vr); if (al < 1) g.globalAlpha = a0 * al;
  const mid = Math.round(F.pivot[0] * s);
  if (bsPlain(e.type, vr)) cmBands(g, src[0], src[1], dw, dh, dx0, dy0, top, bot, foot, mid, W);   // not in its own colour yet: not kept
  else { const c = cmKept(e.type + '#' + v + '#' + p.row + '#' + p.col + '#' + dw + '#' + k, src[0], src[1], dw, dh, top, bot, foot, mid, box, W); npDraw.call(g, c, dx0 + c.ox, dy0 + c.oy); }
  g.globalAlpha = a0;
  if (NPM.on) npTrack(g, [src[0], src[1], 0, dw, dh, dx0, dy0, dw, dh]);   // its name keeps the height of the body at rest: it does not bob with the breath
  return true;
}
Object.assign(window.__SF, { CMO, CMAT, CMP, CMT, cmTurn, cmStride, cmIdle, BSS, BSSM, CMC, CMCM, CMQ, cmPose, cmDraw });   // tests/bestiary-smoke
