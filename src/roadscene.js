/* ---------- what a robbery leaves on the cart road, online (server/src/world/aftermath.ts, docs/server/ROAD_AFTERMATH.md) ----------
   The server tells a character near a scene what lies there: combat { k: 'road', id, ph: 'fresh' | 'old' | 'gone', x, y, dir, ruts, say,
   p: [[sprite, x, y], …], m: [[x, y, sixteenth], …] }. The props are pictures (no collider: the server's collision never knew them), the
   ruts and boot prints are paint on the ground under everyone (cr_ruts_x, cr_bootprints_x of the camp kit, turned to any heading). A tap on the wreck, or E beside it, says what can be seen there;
   the words are the server's. The first time you come close, the log mentions it once, so nobody has to click to notice. */
const ROADS = { by: new Map(), noticed: new Set(), REACH: 3.2, NOTICE: 9,
  old: { cp_crate_broken: 'td_firewood', cr_cart_wreck_x: 'td_firewood', cr_cart_wreck_y: 'td_firewood', cr_wheel_flat: 'td_cart_wheel' } };   // what stands in while the camp kit's piece is not in the build
function roadKeep(c, x, y, p) { c.pieces.push([Math.floor(y) * W + Math.floor(x), p]); return p; }
function roadGone(id) {
  const c = ROADS.by.get(id); if (!c) return; ROADS.by.delete(id);
  for (const [k, p] of c.pieces) { const a = PIECES.get(k); if (!a) continue; const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); if (!a.length) PIECES.delete(k); }
}
function roadReset() { for (const id of [...ROADS.by.keys()]) roadGone(id); ROADS.noticed.clear(); }   // a new session: the server tells again what is near
const roadOk = (x, y) => Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < W && y < H;
const roadDry = (x, y) => { const t = tAt(Math.floor(x), Math.floor(y)); return t !== T.WA && t !== T.SH; };   // water keeps no prints: a trail breaks off at a ford and goes on beyond it
/* a 2 m stretch of painted ground: the picture runs toward +x, and a turn on the ground is a skew on the screen */
function roadPaint(g, p) {
  const s = ENV_SPR[p.paint], im = s && envIm(s[0]); if (!im) return; const c = Math.cos(p.a), n = Math.sin(p.a), e = HW / HH;
  g.save(); if (p.faint) g.globalAlpha = .5; g.transform(c, n / e, -n * e, c, SX(p.x, p.y), SY(p.x, p.y)); g.drawImage(im, s[1], s[2], s[3], s[4], -s[5], -s[6], s[3], s[4]); g.restore();
}
/* one boot print, drawn: sole and heel, turned the way it points on the turned map */
function roadPrint(g, p) {
  const X = SX(p.x, p.y), Y = SY(p.x, p.y), a = p.a, dx = SX(Math.cos(a), Math.sin(a)) - SX(0, 0), dy = SY(Math.cos(a), Math.sin(a)) - SY(0, 0), L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, t = Math.atan2(uy, ux);
  g.save(); g.globalAlpha = p.faint ? .3 : .55; g.fillStyle = '#2a1c10';
  g.beginPath(); g.ellipse(X + ux * 2, Y + uy * 2, 3.2, 1.7, t, 0, 7); g.fill(); g.beginPath(); g.ellipse(X - ux * 2.6, Y - uy * 2.6, 1.7, 1.3, t, 0, 7); g.fill(); g.restore();
}
/* a stretch of one wheel's rut, drawn */
function roadRut(g, p) {
  g.save(); g.globalAlpha = p.faint ? .2 : .36; g.strokeStyle = '#3a2916'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(SX(p.x, p.y), SY(p.x, p.y)); g.lineTo(SX(p.ex, p.ey), SY(p.ex, p.ey)); g.stroke(); g.restore();
}
function roadEvent(p) {
  if (p.ph === 'read') { if (typeof p.say === 'string') log(p.say, '#9fd0ff'); return; }
  if (typeof p.id !== 'string') return; roadGone(p.id);
  if ((p.ph !== 'fresh' && p.ph !== 'old') || !roadOk(p.x, p.y)) return;
  const faint = p.ph === 'old', c = { x: p.x, y: p.y, say: typeof p.say === 'string' ? p.say : '', pieces: [], prints: 0 }; ROADS.by.set(p.id, c);
  const flat = (x, y, draw, o) => { const q = roadKeep(c, x, y, place('__lm', x, y, { d: x + y - 3 })); q.draw = draw; q.faint = faint; Object.assign(q, o); };   // under the feet of whoever stands on it
  const n = Math.min(12, Number(p.ruts) || 0);
  if (Number.isFinite(p.dir) && ENV_SPR.cr_ruts_x) for (let k = 1; k < n; k += 2) {
    const x = p.x - Math.cos(p.dir) * k, y = p.y - Math.sin(p.dir) * k; if (roadOk(x, y) && roadDry(x, y)) flat(x, y, roadPaint, { paint: 'cr_ruts_x', a: p.dir }); }
  else if (Number.isFinite(p.dir)) for (const side of [-.55, .55]) for (let k = 0; k < n; k++) {
    const ux = Math.cos(p.dir), uy = Math.sin(p.dir), x = p.x - ux * k - uy * side, y = p.y - uy * k + ux * side; if (roadOk(x - ux, y - uy) && roadOk(x, y) && roadDry(x, y)) flat(x, y, roadRut, { ex: x - ux * .92, ey: y - uy * .92 }); }
  const marks = (Array.isArray(p.m) ? p.m.slice(0, 200) : []).filter(m => Array.isArray(m) && roadOk(m[0], m[1]) && Number.isFinite(m[2]) && roadDry(m[0], m[1])); c.prints = marks.length;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i], a = m[2] * Math.PI / 8; if (!ENV_SPR.cr_bootprints_x) { flat(m[0], m[1], roadPrint, { a }); continue; }
    const q = marks[i + 1], two = q && Math.hypot(q[0] - m[0], q[1] - m[1]) < 1.6; if (two) i++;   // two footfalls to a stretch of paint
    flat(two ? (m[0] + q[0]) / 2 : m[0], two ? (m[1] + q[1]) / 2 : m[1], roadPaint, { paint: 'cr_bootprints_x', a }); }
  for (const r of Array.isArray(p.p) ? p.p.slice(0, 12) : []) {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || !/^(cp|cr|td)_[a-z0-9_]+$/.test(r[0]) || !roadOk(r[1], r[2])) continue;
    const id = ENV_SPR[r[0]] ? r[0] : ROADS.old[r[0]]; if (id && ENV_SPR[id]) roadKeep(c, r[1], r[2], place(id, r[1], r[2]));
  }
  roadNotice();
}
/* the nearest scene within r */
function roadNear(x, y, r) { let best = null, bd = r; for (const c of ROADS.by.values()) { const d = Math.hypot(c.x - x, c.y - y); if (d <= bd) { bd = d; best = c; } } return best; }
function roadNotice() {
  if (!P || P.ghost) return;
  for (const [id, c] of ROADS.by) if (!ROADS.noticed.has(id) && Math.hypot(c.x - P.x, c.y - P.y) <= ROADS.NOTICE) { ROADS.noticed.add(id); log('Something happened here: the wreckage of a cart lies on the ground.', '#e8d8b0'); }
}
function roadExamine(c) { if (c.say) log(c.say, '#e8d8b0'); return true; }
function roadInteract() { const c = P && roadNear(P.x, P.y, ROADS.REACH); return !!c && roadExamine(c); }
/* a tap on the wreck: read it when beside it, else say to come closer */
function roadTap(w) { const c = roadNear(w.x, w.y, 1.7); if (!c) return false; if (Math.hypot(c.x - P.x, c.y - P.y) > ROADS.REACH) { log('Walk closer to look at the wreckage.'); return true; } return roadExamine(c); }
if (window.__SF) Object.assign(window.__SF, { ROADS, roadEvent, roadReset, roadInteract, roadTap, roadNotice });   // tests/e2e, tests/road-smoke
