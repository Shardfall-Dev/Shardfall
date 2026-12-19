/* ================= TWO-STOREY BUILDINGS (Building shapes Stage 4, docs/design/BUILDING_SHAPES.md) =================
   A building's upper floor is a sealed pocket of the one world map in the empty north-east sea ("linked storey"), like a dungeon level:
   the pocket holds the floor tiles, the upper walls' colliders, the stairwell and the upstairs furniture's colliders, so collision,
   line of sight, navigation, saves, the server export and every system that measures distance work on it unchanged and cost nothing per tick.
   The building itself carries the look: its upper walls are its own ground-floor wall pieces cloned one storey up (doorways become windows),
   its roof is lifted a storey, and the upstairs floor, furniture and railing are pieces in the host building drawn a storey up.
   What is drawn depends on where you stand (UO style):
     outside            the whole building: ground walls, upper walls, the lifted roof (fading tile by tile when you are behind it)
     ground floor       the ground floor only: the upper floor and the roof are hidden over you
     upper floor        the camera follows your place over the building, a storey up; the ground floor's inside is hidden under the
                        floor, the roof is gone, the street and the town around are drawn as usual, a storey below
   Stairs are links in STAIRS (dg 'storey'): step onto the stair and you are upstairs, with no fade. The travel graph already links stair
   ends, so townsfolk find their way up and down with navTo. Laid after every population on fixed data (no dice), so nothing else moves. */
var STOREYS = [];                                  // { id, host, foot: Set(tile keys), rects, dx, dy, px0, py0, px1, py1, stair, landing }
var STOREY_H = 2.35;                               // one storey in world height units (the kit's WALL_H): envDraw lifts by h * HPX px
var STOREY_SEA = { x0: 2100, y0: 12, x1: 2600, y1: 120 };   // the pockets' sea (north-east, clear of every dungeon pocket; keep it free)
var VIEW = null;                                   // set by render while the player is upstairs: the storey whose host is drawn
var STOREYK = new Map(), STOREY_STAIRK = new Map();   // pocket tile -> storey; stair tile -> its STAIRS link
var STOREY_PX = 92;                                 // the same storey in screen px (round(STOREY_H * HPX))
var STOREY_FURN_R = { int_bed: [.42, .32], int_chest: [.26, .2], int_table: [.36, .3], int_shelf: [.3, .2] };   // half sizes of the upstairs furniture's colliders (the art has none)                           // pocket tile key -> storey (fast storeyOf)
/* the owner's first slice (2026-12-04): the King's Rest with guest rooms upstairs, and a handful of Abeerdoom town houses */
var STOREY_PLAN = [
  { b: 'kingsrest', kind: 'inn' },
  { b: 'ab_home1', kind: 'home' }, { b: 'ab_home3', kind: 'home' }, { b: 'ab_home4', kind: 'home' },
  { b: 'ab_home13', kind: 'home' }, { b: 'ab_home22', kind: 'home' } ];
function storeyOf(x, y) { return STOREYK && STOREYK.size ? STOREYK.get(Math.floor(y) * W + Math.floor(x)) || null : null; }
/* where the player is seen from: upstairs, the place over the host building */
function viewPos() { const st = P && storeyOf(P.x, P.y); return st ? { x: P.x - st.dx, y: P.y - st.dy, st } : { x: P ? P.x : 0, y: P ? P.y : 0, st: null }; }
const storeyOfE = e => e ? storeyOf(e.x, e.y) : null;
/* the place over the host building that a pocket point stands for */
const storeyHostPt = (st, x, y) => ({ x: x - st.dx, y: y - st.dy });
/* world -> world px for anything drawn this frame: upstairs, a point outside the current pocket (the town around) is drawn a storey below */
function pxOf(wx, wy) {
  if (!VIEW || storeyOf(wx, wy) === VIEW) return [SX(wx, wy), SY(wx, wy)];
  return [SX(wx + VIEW.dx, wy + VIEW.dy), SY(wx + VIEW.dx, wy + VIEW.dy) + STOREY_PX];
}
/* the footprint test: main block and L wing */
const storeyFoot = (st, x, y) => st.foot.has(Math.floor(y) * W + Math.floor(x));
function storeyHostOfB(B) { const G = B && (B.main || B); return G && G.storey || null; }

function genStoreys() {
  if (typeof AB === 'undefined' || !AB.b) return;
  let cx = STOREY_SEA.x0, cy = STOREY_SEA.y0, rowH = 0;
  for (const pl of STOREY_PLAN) {
    const B = AB.b[pl.b]; if (!B || B.open || B.storey) continue;
    const parts = KBUILD.filter(k => k === B || k.main === B), rects = parts.map(k => [k.x, k.y, k.w, k.h]);
    const bx0 = Math.min(...rects.map(r => r[0])), by0 = Math.min(...rects.map(r => r[1])), bx1 = Math.max(...rects.map(r => r[0] + r[2])), by1 = Math.max(...rects.map(r => r[1] + r[3]));
    const pw = bx1 - bx0 + 6, ph = by1 - by0 + 6;
    if (cx + pw > STOREY_SEA.x1) { cx = STOREY_SEA.x0; cy += rowH + 4; rowH = 0; }
    if (cy + ph > STOREY_SEA.y1) { console.warn('storeys: the sea strip is full'); break; }
    let sea = true; for (let y = cy - 2; y < cy + ph + 2 && sea; y++) for (let x = cx - 2; x < cx + pw + 2; x++) if (tAt(x, y) !== T.WA || STOREYK.has(y * W + x)) { sea = false; break; }
    if (!sea) { console.warn('storeys: no open sea for', pl.b); continue; }
    const st = { id: pl.b, kind: pl.kind, host: B, rects, dx: cx + 3 - bx0, dy: cy + 3 - by0, px0: cx, py0: cy, px1: cx + pw, py1: cy + ph, foot: new Set(), up: [] };
    for (const [x, y, w, h] of rects) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) st.foot.add((y + j) * W + x + i);
    for (let y = cy; y < cy + ph; y++) for (let x = cx; x < cx + pw; x++) STOREYK.set(y * W + x, st);
    for (const k of st.foot) { const x = k % W, y = (k - x) / W, px = x + st.dx, py = y + st.dy; tSet(px, py, T.FL); PROT[py * W + px] = PROT[k]; }
    cx += pw + 4; rowH = Math.max(rowH, ph);
    B.storey = st; STOREYS.push(st);
    storeyWalls(st); storeyStair(st); storeyFurnish(st);
  }
}
/* the upper walls: every wall and corner piece of the ground floor (main block and wing), cloned a storey up; doorways become windows */
function storeyWalls(st) {
  const B = st.host, mine = p => p.grp && (p.grp === B || p.grp.main === B), list = [];
  for (const [x, y, w, h] of st.rects) for (let ty = y - 1; ty <= y + h + 1; ty++) for (let tx = x - 1; tx <= x + w + 1; tx++) { const a = PIECES.get(ty * W + tx); if (a) for (const p of a) if (mine(p) && !p.roof && !p.up && list.indexOf(p) < 0) list.push(p); }
  for (const p of list) {
    if (!/^(wall_|corner_)/.test(p.id)) continue;
    let id = p.id; if (/_doorframe_/.test(id)) { const wi = id.replace('_doorframe_', '_window_'); id = ENV_SPR[wi] ? wi : id.replace('_doorframe', ''); if (!ENV_SPR[id]) id = id.replace(/_b$/, ''); }
    const q = place(id, p.x, p.y, { h: STOREY_H, d: p.d + .001, grp: p.grp, near: p.near }); q.up = 1; st.up.push(q);
    addSprCol(id.replace(/_b$/, ''), p.x + st.dx, p.y + st.dy);
    // the floor-edge joist band (storey-v1 kit): the beam that carries the upper floor, at the foot of each upper wall piece, a little proud of it
    const jm = /^wall_.*_(x|z)(_b)?$/.exec(p.id), jid = jm ? 'st_joist_' + jm[1] + (jm[2] || '') : /^corner_/.test(p.id) ? 'st_joist_c' : null;
    if (jid && ENV_SPR[jid]) { const j = place(jid, p.x, p.y, { h: STOREY_H, d: p.d + .0015, grp: p.grp, near: p.near }); j.up = 1; st.up.push(j); }
  }
}
/* free ground-floor tile for the stair (no furniture, collider, station or door approach) */
function storeyTileFree(st, x, y) {
  if (!storeyFoot(st, x, y)) return false; const t = tAt(x, y); if (t !== T.FL) return false;
  const a = PIECES.get(y * W + x); if (a && a.some(p => !p.up && !p.roof && !/^(wall_|corner_|floor_)/.test(p.id))) return false;
  if (colBlocked(x + .5, y + .5, .3)) return false;
  for (const d of DOORS) { const [mx, my] = doorMid(d); if (Math.hypot(mx - x - .5, my - y - .5) < 2.2) return false; }
  return true;
}
/* the stair: three tiles against the north wall rising west (dir 'x'), else against the west wall rising north (dir 'y').
   s0 the top (solid below, the landing step above), s1 the step that takes you up, s2 the foot. Upstairs the floor is open over s1 and s2
   with a railing round it; stepping into the opening takes you down. */
function storeyStair(st) {
  const B = st.host, x0 = B.x, y0 = B.y, x1 = B.x + B.w, y1 = B.y + B.h; let s = null;
  for (let a = x0 + 1; a + 3 < x1 && !s; a++) { const c = [[a, y0], [a + 1, y0], [a + 2, y0], [a + 2, y0 + 1], [a + 3, y0], [a + 3, y0 + 1], [a, y0 + 1], [a + 1, y0 + 1]]; if (c.every(([x, y]) => storeyTileFree(st, x, y))) s = { dir: 'x', t: [[a, y0], [a + 1, y0], [a + 2, y0]] }; }
  for (let b = y0 + 1; b + 3 < y1 && !s; b++) { const c = [[x0, b], [x0, b + 1], [x0, b + 2], [x0 + 1, b + 2], [x0, b + 3], [x0 + 1, b + 3], [x0 + 1, b], [x0 + 1, b + 1]]; if (c.every(([x, y]) => storeyTileFree(st, x, y))) s = { dir: 'y', t: [[x0, b], [x0, b + 1], [x0, b + 2]] }; }
  // a full room (a lived-in inn): only the three stair tiles and the foot's front need be clear, against the north or west wall of the main block or a wing
  if (!s) for (const [rx, ry, rw, rh] of st.rects) {
    for (let a = rx + 1; a + 2 < rx + rw && !s; a++) { const c = [[a, ry], [a + 1, ry], [a + 2, ry], [a + 2, ry + 1]]; if (c.every(([x, y]) => storeyTileFree(st, x, y))) s = { dir: 'x', t: c.slice(0, 3) }; }
    for (let b = ry + 1; b + 2 < ry + rh && !s; b++) { const c = [[rx, b], [rx, b + 1], [rx, b + 2], [rx + 1, b + 2]]; if (c.every(([x, y]) => storeyTileFree(st, x, y))) s = { dir: 'y', t: c.slice(0, 3) }; }
    if (s) break; }
  if (!s) { console.warn('storeys: no room for a stair in', st.id); return; }
  st.stair = s; const [s0, s1, s2] = s.t, X = s.dir === 'x';
  st.hole = new Set([s1[1] * W + s1[0], s2[1] * W + s2[0]]);
  // ground floor: the stair (drawn as one piece), its solid top under the upper floor
  const p = place('__stair', s0[0], s0[1], { d: s2[0] + s2[1] + .2, grp: B, bx: s1[0], by: s1[1] }); p.draw = drawStoreyStair; p.stair = st;
  addCol(s0[0], s0[1], s0[0] + 1, s0[1] + 1);
  // upstairs: the railing round the opening (its colliders in the pocket)
  const rail = X ? [['fence_wood_x', s1[0], s1[1] + 1], ['fence_wood_x', s2[0], s2[1] + 1], ['fence_wood_z', s2[0] + 1, s2[1]], ['fence_wood_post', s2[0] + 1, s2[1] + 1], ['fence_wood_post', s1[0], s1[1] + 1]]
    : [['fence_wood_z', s1[0] + 1, s1[1]], ['fence_wood_z', s2[0] + 1, s2[1]], ['fence_wood_x', s2[0], s2[1] + 1], ['fence_wood_post', s2[0] + 1, s2[1] + 1], ['fence_wood_post', s1[0] + 1, s1[1]]];
  for (const [id, x, y] of rail) storeyPut(st, id, x, y, { d: x + y + (/post/.test(id) ? .02 : .5) });
  // the links: up from s1 to the top step; down from either open tile to the foot's front
  const up = { x: s0[0] + .5 + st.dx, y: s0[1] + .5 + st.dy }, down = X ? { x: s2[0] + .5, y: s2[1] + 1.5 } : { x: s2[0] + 1.5, y: s2[1] + .5 };
  const link = (x, y, to) => { const o = { x, y, to, dg: 'storey', storey: st.id }; STAIRS.push(o); STOREY_STAIRK.set(y * W + x, o); };
  link(s1[0], s1[1], up); for (const t of [s1, s2]) link(t[0] + st.dx, t[1] + st.dy, down);
  st.landing = up; st.foot0 = down;
}
/* a piece upstairs: drawn in the host building a storey up, its collider in the pocket */
function storeyPut(st, id, x, y, o) {
  if (!ENV_SPR[id]) return null; o = o || {};
  const q = place(id, x, y, { h: STOREY_H, d: o.d !== undefined ? o.d : x + y, grp: st.host }); q.up = 1; q.upIn = 1; st.up.push(q);
  if (o.col !== false) { if (ENV_COL[id]) addSprCol(id, x + st.dx, y + st.dy); else { const r = STOREY_FURN_R[id]; if (r) addCol(x + st.dx - r[0], y + st.dy - r[1], x + st.dx + r[0], y + st.dy + r[1]); } } return q;
}
/* the upper rooms. An inn gets guest rooms: a passage along the north side (where the stair comes up) and rooms off it to the south, each
   behind a doorway in a partition (the kit's own walls, a storey up). Then beds, chests, tables and stools go against the walls, never on
   the stair, the opening or the landing, and only where every open tile stays reachable from the landing (walls and furniture block). */
function storeyFurnish(st) {
  if (!st.stair) return; const B = st.host, s = st.stair.t, K = kitMat(B.mat), wall = K.wall, dx = st.dx, dy = st.dy;
  const lx = Math.floor(st.landing.x - dx), ly = Math.floor(st.landing.y - dy);
  st.rooms = 0;
  if (st.kind === 'inn' && B.h >= 7 && B.w >= 10 && (st.stair.dir === 'y' || st.stair.t[0][1] === B.y)) {   // the stair on the passage, or against the west wall in the end room   // partitions: a passage of two rows behind the stair row, rooms south of it
    const yc = B.y + 2, x0 = B.x, x1 = B.x + B.w, walls = [];
    const parts = []; for (let x = x0 + 4; x <= x1 - 3; x += 4) parts.push(x);   // rooms four wide, the last one at least three
    for (let x = x0; x < x1; x++) walls.push([(x - x0) % 4 === 1 ? `wall_${wall}_doorframe_x` : `wall_${wall}_x`, x, yc]);
    for (const x of parts) for (let y = yc; y < B.y + B.h; y++) walls.push([`wall_${wall}_z`, x, y]);
    for (const [id0, x, y] of walls) { const id = ENV_SPR[id0] ? id0 : `wall_${wall}_${id0.slice(-1)}`; const q = place(id, x, y, { h: STOREY_H, d: x + y + .5, grp: B }); q.up = 1; q.upIn = 1; q.part = 1; st.up.push(q); addSprCol(id, x + dx, y + dy); }
    for (const x of parts) { const q = place(K.corner, x, yc, { h: STOREY_H, d: x + yc + .02, grp: B }); q.up = 1; q.upIn = 1; q.part = 1; st.up.push(q); addSprCol(K.corner, x + dx, yc + dy); }
    st.rooms = parts.length + 1; }
  const keep = new Set(), solid = new Set(st.hole);   // keep: no furniture here (stair, landing, door approaches); solid: furniture
  for (const [x, y] of s) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) keep.add((y + oy) * W + x + ox);
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) keep.add((ly + oy) * W + lx + ox);
  const pass = (x, y, nx, ny) => !colBlocked((x + nx) / 2 + .5 + dx, (y + ny) / 2 + .5 + dy, .18);   // walls in the pocket between two tiles
  for (const k of st.foot) { const x = k % W, y = (k - x) / W; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (storeyFoot(st, x + ox, y + oy) && !pass(x, y, x + ox, y + oy)) { keep.add((y + oy) * W + x + ox); keep.add(k); } }   // doorways and the tiles either side of a doorway stay clear
  const reach = extra => { const seen = new Set([ly * W + lx]), q = [[lx, ly]]; while (q.length) { const [x, y] = q.pop(); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ox, ny = y + oy, k = ny * W + nx; if (seen.has(k) || !storeyFoot(st, nx, ny) || solid.has(k) || k === extra || !pass(x, y, nx, ny)) continue; seen.add(k); q.push([nx, ny]); } }
    for (const k of st.foot) if (!solid.has(k) && k !== extra && !seen.has(k)) return false; return true; };
  // inside walls of a tile (the footprint's edge or a partition beside it), north and west first: furniture backs onto them
  const backs = (x, y) => [[0, -1], [-1, 0], [0, 1], [1, 0]].filter(([ox, oy]) => !storeyFoot(st, x + ox, y + oy) || !pass(x, y, x + ox, y + oy)).length;
  const cells = [...st.foot].map(k => [k % W, (k - k % W) / W]).filter(([x, y]) => !keep.has(y * W + x) && backs(x, y) && !(st.rooms && y < B.y + 2))   // the passage stays clear.sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
  const want = st.kind === 'inn' ? ['int_bed', 'int_chest', 'int_stool'] : ['int_bed', 'int_chest', 'int_bed', 'int_table', 'int_stool', 'int_shelf'];
  const per = st.kind === 'inn' ? 24 : want.length; let wi = 0; st.furn = [];
  const near = new Set();   // a step between pieces
  for (const [x, y] of cells) { if (st.furn.length >= per) break; const k = y * W + x; if (near.has(k) || !reach(k)) continue;
    const id = st.kind === 'inn' ? want[st.furn.filter(f => storeyRoomOf(st, f[1], f[2]) === storeyRoomOf(st, x, y)).length % want.length] : want[wi++ % want.length];
    if (st.kind !== 'inn' && wi > want.length) break;
    solid.add(k); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) near.add((y + oy) * W + x + ox);
    storeyPut(st, id, x + .5, y + .5, { d: x + y + 1 }); st.furn.push([id, x, y]); }
  // hanging lanterns (inn-v1 kit): one in each guest room, one over a home's upper floor; no collider (they hang), a light at night
  const lamp = (x, y) => { if (storeyPut(st, 'ic_lantern', x, y, { d: x + y + 1.2, col: false })) LIGHTS.push({ x: x + dx, y: y + dy, r: 3.5 }); };
  if (st.rooms) for (let i = 0; i < st.rooms; i++) { const rx0 = B.x + i * 4, rx1 = i === st.rooms - 1 ? B.x + B.w : rx0 + 4; lamp((rx0 + rx1) / 2 + .5 * (i > 0), (B.y + 2 + B.y + B.h) / 2 + .5); }
  else lamp(B.x + B.w / 2, B.y + B.h / 2);
}
/* which guest room a tile is in (inns with partitions): its 4-tile column south of the passage, else the passage (-1) */
function storeyRoomOf(st, x, y) { const B = st.host; return st.rooms && y >= B.y + 2 && y < B.y + B.h ? Math.min(Math.floor((x - B.x) / 4), st.rooms - 1) : -1; }
/* ---------- townsfolk upstairs (owner's choice 2026-12-04: guests sleep upstairs at the inn, house owners in their bedrooms) ----------
   Each bed upstairs gets a sleeping place: a free tile beside it in the same room, in pocket coordinates, found once. Abeerdoom's schedules
   send the night's sleep to the place 'bed' (src/abeerdoom-life.js ablPlace): a citizen whose house has an upper floor sleeps up there and
   comes down in the morning; the King's Rest's lodgers sleep in their own guest rooms. Everyone else sleeps at home as before. The walk is an
   ordinary navTo over the stair link (the travel graph already joins both ends): nothing new runs per tick, and a sleeper out of earshot
   does nothing until the next think (townlife.js). */
const STOREY_LODGERS = [];   // the King's Rest's guests (storeyLodgers)
function storeyBeds(st) {
  if (st.beds) return st.beds; st.beds = []; const npcT = { kind: 'npc' };
  for (const [id, x, y] of st.furn || []) { if (id !== 'int_bed') continue; const room = storeyRoomOf(st, x, y);
    for (const [ox, oy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const tx = x + ox, ty = y + oy, px = tx + .5 + st.dx, py = ty + .5 + st.dy;
      if (!storeyFoot(st, tx, ty) || (st.hole && st.hole.has(ty * W + tx)) || storeyRoomOf(st, tx, ty) !== room || !canStand(npcT, px, py)) continue;
      if (Math.hypot(px - st.landing.x, py - st.landing.y) < 1.2) continue;   // never on the landing
      st.beds.push({ x: px, y: py, room, occ: null }); break; } }
  return st.beds;
}
/* the bed an NPC sleeps in: a lodger's in his own room, a citizen's in his house (first come, first served), else none */
function storeyBedFor(e) {
  const L = e.life; if (!L) return null; if (L.bedAt !== undefined) return L.bedAt; L.bedAt = null;
  const st = L.lodge || (L.home && L.home.b && L.home.b.storey) || null; if (!st || !st.stair) return null;
  const free = q => !q.occ || q.occ.gone || !LIFE.npcs.includes(q.occ);   // a sleeper from an earlier world (a new character, a load) frees his bed
  const beds = storeyBeds(st), b = (L.lodge ? beds.find(q => q.room === L.room && free(q)) : null) || beds.find(free);
  if (b) { b.occ = e; L.bedAt = b; } return L.bedAt;
}
/* a townsperson's walk between an upper floor and anywhere else (lifeGo): to the stair foot on the street, up the stair, then on through the
   pocket; or to the landing, down the stair, then on through the town. The stair itself is taken here the way the player's stair link takes
   it (no fade): a step from the foot to the landing or back. So every search stays on one floor: no long box over the sea between the town
   and the pockets, and no travel graph is built for it. Returns the waypoint to walk to first, or null to walk straight to the goal. */
function storeyVia(e, g) {
  if (!STOREYS.length) return null; const es = storeyOf(e.x, e.y), gs = storeyOf(g.x, g.y); if (es === gs) return null;
  const hop = (p, q) => { if (Math.hypot(p.x - e.x, p.y - e.y) >= 1.5) return { x: p.x, y: p.y }; e.x = e._px = q.x; e.y = e._py = q.y; e.nav = null; return storeyVia(e, g); };
  if (es) return es.landing && es.foot0 ? hop(es.landing, es.foot0) : null;   // down first (also on the way to another house's upper floor)
  return gs.foot0 && gs.landing ? hop(gs.foot0, gs.landing) : null;
}
/* the King's Rest's lodgers: one in each guest room. Made after every other actor (the last line of populate), so no older actor's id moves;
   an old save simply has no record for them. Online too since MP-04-02e (server/data/townsfolk.json); ?ablife=off leaves them out. */
const STOREY_LODGER_NAMES = ['Rosamund Thorne, pilgrim', 'Gideon Vale, wool merchant', 'Briony Larch, minstrel', 'Brisa Tamworth, courier'];   // first names clash with nobody in Abeerdoom
/* a lodger's day is shifted by up to ±27 game minutes, by the name (not the actor number, which other actors made before them move:
   MP-04-02e exports their day for the server, and it must be the same on every load) */
function storeyLodgerOff(name) { let h = 2166136261; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619); return ((h >>> 0) / 4294967296 - .5) * .9; }
function storeyLodgers(npc) {
  STOREY_LODGERS.length = 0; if (typeof ABL === 'undefined' || !ABL.on || !ABL.people.length) return;
  for (const st of STOREYS) { if (st.kind !== 'inn' || !st.rooms || !st.stair) continue; const B = st.host;
    for (let i = 0; i < Math.min(st.rooms, STOREY_LODGER_NAMES.length); i++) {
      const p = lifeSpot({ id: 31 + i }, { x: B.cx, y: B.cy }, Math.max(1, Math.min(B.w, B.h) / 2 - .9)), home = { x: p.x, y: p.y, b: B };
      const e = npc('resident', STOREY_LODGER_NAMES[i], p.x, p.y); e.town = 'abeerdoom'; lifeAdopt(e, 'lodger', 'abeerdoom', home, { x: p.x, y: p.y });
      const L = e.life, off = storeyLodgerOff(STOREY_LODGER_NAMES[i]); L.sched = ablShift(LIFE_SCHED.lodger, off);
      L.lodge = st; L.room = i; L.inns = [st.id]; L.workKey = 'sq'; L.sn = 0; L.leg = 0; L.var = { p0: i % 2 ? 'em' : 'sq', p1: i % 2 ? 'sq' : 'em', p2: 'sq' };   // the Exchange and the East market, near the inn (long cross-river searches are slow)
      STOREY_LODGERS.push(e); npcArm(e); lifeResume(e); }
    break; }   // the King's Rest only, for now (one inn with guest rooms)
}
/* the wooden stair: the Blender piece st_stair_x / st_stair_y of the storey-v1 kit, or stepped boxes when the kit is not loaded */
function drawStoreyStair(g, p) {
  const st = p.stair, s = st.stair; if (!s) return; const [s0, , s2] = s.t, n = 9, X = s.dir === 'x';
  const well = VIEW === st;   // upstairs: seen down the opening, clipped to it, out of the dark
  if (well) { g.save(); g.beginPath(); for (const k of st.hole) { const x = k % W, y = (k - x) / W, L = STOREY_PX; g.moveTo(SX(x, y), SY(x, y) - L); g.lineTo(SX(x + 1, y), SY(x + 1, y) - L); g.lineTo(SX(x + 1, y + 1), SY(x + 1, y + 1) - L); g.lineTo(SX(x, y + 1), SY(x, y + 1) - L); g.closePath(); } g.clip(); g.fillStyle = '#140d07'; g.fillRect(SX(s0[0], s2[1] + 2) - 64, SY(s0[0], s0[1]) - STOREY_PX - 40, 300, 200); }
  const art = 'st_stair_' + s.dir;   // the Blender stair (storey-v1 kit), anchored at the top corner s0; the boxes below are the fallback
  if (ENV_SPR[art]) { envDraw(g, art, s0[0], s0[1]); if (well) g.restore(); return; }
  const pt = (x, y, h) => [SX(x, y), SY(x, y) - h * HPX], poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([x, y, h], i) => { const [a, b] = pt(x, y, h); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); g.fill(); g.strokeStyle = 'rgba(30,18,8,.55)'; g.lineWidth = 1; g.stroke(); };
  for (let i = n - 1; i >= 0; i--) {   // the top step (furthest back) first
    const h = STOREY_H * (i + 1) / n;
    let x0, x1, y0, y1;
    if (X) { x1 = s2[0] + 1 - i * 3 / n; x0 = x1 - 3 / n; y0 = s0[1] + .06; y1 = s0[1] + .94; if (i === n - 1) x0 = s0[0]; }
    else { y1 = s2[1] + 1 - i * 3 / n; y0 = y1 - 3 / n; x0 = s0[0] + .06; x1 = s0[0] + .94; if (i === n - 1) y0 = s0[1]; }
    poly([[x0, y1, 0], [x1, y1, 0], [x1, y1, h], [x0, y1, h]], X ? '#5a3a1e' : '#7a4e2a');   // south face: the stringer (dir x) or the riser (dir y)
    poly([[x1, y0, 0], [x1, y1, 0], [x1, y1, h], [x1, y0, h]], X ? '#7a4e2a' : '#5a3a1e');   // east face: the riser (dir x) or the stringer (dir y)
    poly([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]], '#9a6a3c');
  }
  if (well) g.restore();
}
/* render hooks (game.js render / drawPiece) */
/* upstairs, a ground-storey piece hung on the outside of the host's far (north or west) walls is under the floor too (signs, lamps) */
function storeyUnder(st, p) { if (!(p.h > 0) || p.up) return false; for (const [x, y, w, h] of st.rects) if (p.x >= x - .35 && p.x < x + w && p.y >= y - .35 && p.y < y + h) return true; return false; }
/* hidden from the viewer: someone in another pocket, or on the ground floor under you while you are upstairs */
function storeyHiddenE(e) { const es = storeyOf(e.x, e.y); if (!VIEW) return !!es; return es !== VIEW && (!!es || VIEW.foot.has(Math.floor(e.y) * W + Math.floor(e.x))); }
function storeyView() {
  if (!P || P.ghost && !storeyOf(P.x, P.y)) return null; return storeyOf(P.x, P.y);
}
/* is this host piece hidden for the viewer? inB is the building the viewer is in (upstairs: the storey's host) */
function storeyHides(p, G, inB, ST) {
  if (p.up) { if (!ST && inB === G) return true; if (p.upIn && !(ST && ST.host === G)) return true; return false; }
  return false;
}
/* for tests: is this upper piece hidden from where the player stands now (after a render), is a host's roof drawn */
const storeyInB = () => P && (VIEW ? VIEW.host : insideBuild(P.x, P.y));
function storeyHidden(q) { const G = q.grp && (q.grp.main || q.grp); return storeyHides(q, G, storeyInB(), VIEW); }
function storeyRoofShown(B) { return storeyInB() !== B; }
Object.assign(window.__SF, { storeyBeds, storeyBedFor, STOREY_LODGERS, LIGHTS, colBlocked, storeyHidden, storeyRoofShown, viewPos, STOREYS, STOREY_PLAN, STOREY_SEA, storeyOf, genStoreys, pxOf });
Object.defineProperty(window.__SF, 'VIEW', { get: () => VIEW });
