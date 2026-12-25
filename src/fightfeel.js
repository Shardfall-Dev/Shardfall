/* ================= THE WEIGHT OF A FIGHT (FEEL): how bodies and the camera answer a blow =================
   Drawing only. Nothing here reads or moves the simulation's random stream, a position, a timer, a hit or a damage number, and the
   server knows nothing of it: an actor is drawn a few pixels away from where it stands for a fraction of a second, and that is all.
   Offline and online use the same hooks (VFX.hit, VFX.swing, VFX.shot and VFX.land in src/spellfx.js, missFx and drawCorpse in src/game.js):
     - the striker   : steps into the blow, holds a beat at the moment of contact, then recovers; a miss carries it too far and it is
                       slow to come back; a blow on a shield bounces it back
     - the struck    : is knocked the way the blow travelled (never more than FEEL.MAX px, so nobody leaves their shadow), holds a
                       beat, then settles; creatures give under the blow (a short squash), people do not (their Hit clip flinches)
     - a dodge       : the one missed sways out of the weapon's line
     - a creature    : gathers itself while it winds up (its telegraph), then throws its weight forward with the strike
     - an archer     : is pushed back by the release; the arrow knocks its mark along its flight
     - a death       : the body takes the last blow with it (the same knock and flash), and a big body shakes the ground as it lands
     - the camera    : kicks the way the blow went when you are struck, when your heavy weapon lands, when something big falls
                       beside you and when a great spell comes down. Reduced effects (Options) and the system's reduce-motion
                       setting turn the camera and the flash off; the small body moves stay.
   How heavy a blow is comes from the weapon's family and the striker's size, never from the damage rolled. Tune here, not per actor. */
const FEEL = (() => {
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const MAX = 9;                                   // the furthest any body is drawn from its feet, px
  const FAM = { Dagger: .6, Unarmed: .6, Shortbow: .8, Sword: 1, Crossbow: 1, Glaive: 1.2, Hammer: 1.3 };   // by family when that is all we know (online); offline the weapon's own mass says it (famW)
  const famW = w => !w ? 1 : w.ammo ? FAM[w.fam] || .8 : w.kg ? cl(.5 + w.kg * .16, .55, 1.5) : FAM[w.fam] || 1;
  const T = { hold: .05, recoil: .42, squash: .2, lunge: .34, miss: .55, block: .38, dodge: .34, flash: .09, kick: .3, cam: .38 };
  const calmMq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion:reduce)') : null;
  const calm = () => (typeof SETTINGS !== 'undefined' && SETTINGS.fx === 'reduced') || !!(calmMq && calmMq.matches);
  const S = { off: false, cam: { t0: -9, x: 0, y: 0, a: 0 }, late: [], dead: [], n: { blow: 0, swing: 0, miss: 0, shake: 0, fell: 0 } };
  const sizeOf = e => e && (e.kind === 'mon' || e.kind === 'pet') && e.type && typeof MON !== 'undefined' && MON[e.type] ? MON[e.type].size || 1 : 1;
  const person = e => !e || !(e.kind === 'mon' || e.kind === 'pet') || !e.type || !!(MON[e.type] && MON[e.type].scout);
  /* the way from a to b on screen, as a unit vector (the ground is drawn 2:1) */
  function way(a, b) { if (!a || !b || a.x === undefined || b.x === undefined) return null; const dx = ((b.x - a.x) - (b.y - a.y)) * 2, dy = (b.x - a.x) + (b.y - a.y), l = Math.hypot(dx, dy); return l > .01 ? [dx / l, dy / l] : null; }
  const st = e => e._fl || (e._fl = { rt: -9, rx: 0, ry: 0, rs: 0, lt: -9, lx: 0, ly: 0, lk: 0, ld: T.lunge, dt: -9, dx: 0, dy: 0, ft: -9, fa: 0, kt: -9, kx: 0, ky: 0 });
  const weight = (src, hx, lethal) => cl(famW(hx && hx.w) * cl(sizeOf(src), .7, 2.2) * (lethal ? 1.3 : 1), .45, 2.6);
  /* the camera: one kick at a time, the stronger one wins */
  function shake(amp, dir, at) {
    if (S.off || calm() || !(amp > .4)) return; if (at && typeof P !== 'undefined' && P) { const d = Math.hypot(at.x - P.x, at.y - P.y); if (d > 11) return; amp *= 1 - d / 14; }
    const c = S.cam, left = GT - c.t0 < T.cam ? c.a * Math.exp(-(GT - c.t0) * 12) : 0; if (amp <= left) return;
    const v = dir || [0, 1]; c.t0 = GT; c.a = Math.min(7, amp); c.x = v[0]; c.y = v[1]; S.n.shake++;
  }
  function cam() {
    if (S.late.length) for (let i = S.late.length - 1; i >= 0; i--) if (GT >= S.late[i].at) { const L = S.late[i]; S.late.splice(i, 1); shake(L.amp, [0, 1], L); }
    const c = S.cam, a = GT - c.t0; if (S.off || a < 0 || a >= T.cam) return null; const k = c.a * Math.exp(-a * 12) * Math.cos(a * 40);
    const x = Math.round(c.x * k), y = Math.round(c.y * k); return x || y ? [x, y] : null;
  }
  /* a blow lands on t (every wound passes here: VFX.hit). kind: 'phys' | 'spell' | 'poison' | 'bleed' */
  function blow(t, src, kind, hx, lethal) {
    if (S.off || !t || t.x === undefined || kind === 'poison' || kind === 'bleed') return; hx = hx || {}; if (hx.area && kind !== 'spell') hx = Object.assign({}, hx, { w: null });
    const me = typeof P !== 'undefined' && t === P, mine = typeof P !== 'undefined' && src === P, w = weight(src, hx, lethal) * (kind === 'spell' ? .8 : 1), v = way(src, t) || [0, -1], f = st(t), mass = cl(sizeOf(t), .6, 3);
    S.n.blow++;
    if (hx.blocked) {   // steel on a shield: the one behind it braces, the striker is thrown back off it
      f.rt = GT; f.rx = v[0] * 2; f.ry = v[1] * 2; f.rs = 0; if (src && src._fl && GT - src._fl.lt < .2) { src._fl.lk = 2; src._fl.ld = T.block; }
      if (me) shake(1.6, v); return;
    }
    const px = cl(4.2 * w / mass, 1.5, person(t) ? 5 : MAX); f.rt = GT; f.rx = v[0] * px; f.ry = v[1] * px; f.rs = person(t) ? 0 : cl(.055 * w / Math.sqrt(mass), .02, .1);
    if (!calm()) { f.ft = GT; f.fa = lethal ? .6 : kind === 'spell' ? .34 : .42; }
    if (lethal) { S.dead.push({ x: t.x, y: t.y, t: GT, rx: f.rx * 1.3, ry: f.ry * 1.3, fa: f.fa, big: mass }); if (S.dead.length > 24) S.dead.shift(); }
    if (me) shake(lethal ? 6 : 1.8 + 1.7 * w, v); else if (mine && (w >= 1.2 || lethal)) shake(.6 + 1.1 * w, v); else if (lethal && mass >= 1.4) shake(mass, v, t);
  }
  /* a swing starts from a at t (VFX.swing): the step into the blow; blow() or miss() right after it says how it ended */
  function swing(a, t, fam) {
    if (S.off || !a || !t) return; const v = way(a, t); if (!v) return; const f = st(a), d = cl(3 + 2 * (FAM[fam] || 1), 4, 6);
    f.lt = GT; f.lx = v[0] * d; f.ly = v[1] * d; f.lk = 0; f.ld = T.lunge; S.n.swing++;
  }
  /* a missed its mark: it over-reaches, the one it missed sways aside (across the weapon's line, the nearer way up the screen) */
  function miss(a, t) {
    if (S.off || !t || t.x === undefined) return; const v = way(a, t); S.n.miss++;
    if (a && a._fl && GT - a._fl.lt < .2) { a._fl.lk = 1; a._fl.ld = T.miss; }
    if (!v) return; const f = st(t), s = v[0] >= 0 ? 1 : -1; f.dt = GT; f.dx = -v[1] * 4 * s + v[0] * 2; f.dy = v[0] * 2 * s * .5 + v[1] * 1;
  }
  /* an archer looses at (tx, ty): the bow kicks them back */
  function release(e, tx, ty) { if (S.off || !e) return; const v = way(e, { x: tx, y: ty }); if (!v) return; const f = st(e); f.kt = GT; f.kx = -v[0] * 3; f.ky = -v[1] * 3; }
  /* a great spell comes down at a place: the ground answers. p: 1 small … 4 the largest */
  function boom(at, p) { if (S.off || !at || at.x === undefined) return; shake(1 + p * 1.1, [0, 1], at); }
  /* a body lies down (drawCorpse, its first frames): what the last blow still does to it */
  function fell(e, isPerson) {
    if (S.off || e._flFell) return; e._flFell = true; S.n.fell++; const big = e.mon && typeof MON !== 'undefined' && MON[e.mon] ? cl(MON[e.mon].size || 1, .6, 3) : 1;
    let b = null; for (const d of S.dead) if (GT - d.t < .5 && Math.abs(d.x - e.x) < .6 && Math.abs(d.y - e.y) < .6) b = d;
    e._flC = b ? { t: GT, rx: b.rx, ry: b.ry, fa: b.fa } : null;
    if (big >= 1.3 || isPerson) S.late.push({ at: GT + (isPerson ? .62 : .3), x: e.x, y: e.y, amp: isPerson ? 1.4 : 1.2 * big });   // the thud of a body reaching the ground
  }
  const spring = a => a < T.hold ? 1 : Math.exp(-(a - T.hold) * 13) * Math.cos((a - T.hold) * 20);
  function corpse(e) {
    const c = e._flC; if (S.off || !c) return null; const a = GT - c.t; if (a < 0 || a >= T.recoil) { e._flC = null; return null; }
    const k = spring(a); OUT.dx = Math.round(cl(c.rx * k, -MAX, MAX)); OUT.dy = Math.round(cl(c.ry * k, -MAX, MAX)); OUT.sx = OUT.sy = 1; OUT.flash = a < T.flash ? c.fa * (1 - a / T.flash) : 0; return OUT;
  }
  const OUT = { dx: 0, dy: 0, sx: 1, sy: 1, flash: 0 };
  /* where and how to draw e this frame, or null when nothing moves it. dx, dy in back-buffer px from its feet; sx, sy scale about the feet */
  function pose(e) {
    if (S.off) return null; const f = e._fl; let dx = 0, dy = 0, q = 0, fl = 0, any = false, a;
    if (f) {
      a = GT - f.rt; if (a >= 0 && a < T.recoil) { const k = spring(a); dx += f.rx * k; dy += f.ry * k; if (a < T.squash) q += f.rs * (a < T.hold ? 1 : 1 - (a - T.hold) / (T.squash - T.hold)); any = true; }
      a = GT - f.lt; if (a >= 0 && a < f.ld) { let k;
        if (f.lk === 1) k = a < .08 ? a / .08 * 1.5 : a < .24 ? 1.5 : 1.5 * (1 - (a - .24) / (f.ld - .24));                                  // a miss: too far, and slow to come back
        else if (f.lk === 2) k = a < .04 ? a / .04 : a < .07 ? 1 : a < .14 ? 1 - (a - .07) / .07 * 1.6 : -.6 * (1 - (a - .14) / (f.ld - .14));   // on a shield: thrown back off it
        else k = a < .04 ? a / .04 : a < .04 + T.hold + .03 ? 1 : 1 - (a - .12) / (f.ld - .12);                                           // a blow: in, a beat at contact, back
        k = cl(k, -.6, 1.5); dx += f.lx * k; dy += f.ly * k; any = true; }
      a = GT - f.dt; if (a >= 0 && a < T.dodge) { const k = a < .06 ? a / .06 : 1 - (a - .06) / (T.dodge - .06); dx += f.dx * k; dy += f.dy * k; any = true; }
      a = GT - f.kt; if (a >= 0 && a < T.kick) { const k = a < .03 ? 1 : Math.exp(-(a - .03) * 14); dx += f.kx * k; dy += f.ky * k; any = true; }
      a = GT - f.ft; if (a >= 0 && a < T.flash) { fl = f.fa * (1 - a / T.flash); any = true; }
    }
    if (e.kind === 'mon' || e.kind === 'pet') {   // a creature's own strike: it gathers while it winds up, then throws its weight forward
      const d = e.type && typeof MON !== 'undefined' ? MON[e.type] : null, tg = e.aim || e.target, v = d && tg ? way(e, tg) : null, big = cl(sizeOf(e), .7, 2.4);
      if (v && e.state === 'tele' && e.mode !== 'breath') { const tt = (e.mode === 'r2' && d.ranged2 ? d.ranged2.tele : d.tele) || .5, p = cl((GT - (e.st || GT)) / tt, 0, 1), k = p * p; dx -= v[0] * 3 * big * k; dy -= v[1] * 3 * big * k; q += .05 * k; any = true; }
      else if (v && e.impactT != null && e.mode !== 'shot' && e.mode !== 'r2' && e.mode !== 'breath') { a = GT - e.impactT; if (a >= 0 && a < .3) { const k = a < .04 ? a / .04 : a < .11 ? 1 : 1 - (a - .11) / .19; dx += v[0] * 5 * big * k; dy += v[1] * 5 * big * k; q -= .04 * k; any = true; } }
    }
    if (!any) return null;
    OUT.dx = Math.round(cl(dx, -MAX, MAX)); OUT.dy = Math.round(cl(dy, -MAX, MAX)); OUT.sy = 1 - cl(q, -.06, .12); OUT.sx = 1 + cl(q, -.06, .12) * .6; OUT.flash = fl;
    return OUT.dx || OUT.dy || OUT.sy !== 1 || fl > .02 ? OUT : null;
  }
  /* move the canvas for one actor at its feet (x, y); the caller saves and restores */
  function apply(g, o, x, y) { if (o.sx === 1 && o.sy === 1) { g.translate(o.dx, o.dy); return; } g.translate(x + o.dx, y + o.dy); g.scale(o.sx, o.sy); g.translate(-x, -y); }
  return { MAX, FAM, T, S, blow, swing, miss, release, boom, fell, corpse, pose, apply, cam, shake, way, get off() { return S.off; }, set off(v) { S.off = !!v; } };
})();
