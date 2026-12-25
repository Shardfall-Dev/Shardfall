/* ================= LIVING WORLD runtime (Phase 2): fixed step, world clock, light, navigation, developer panel =================
   Game-side half of the Living World work; the pure parts live in src/world.js (SIM). Progress: docs/WORLD_SIMULATION_PROGRESS.md.
   This file sits inside the game block before src/game.js: everything here runs at boot or later, never at load. */

/* ---------- fixed simulation step: the loop runs update() in 50 ms steps; the renderer interpolates between the last two ---------- */
const STEPPER = SIM.newStepper({ step: .05, maxSteps: 5 });
let SIMPAUSE = false, ALPHA = 0;
function simStep(dt) { const ep = TIER_DOZE.ep; for (const e of ents) if (e._dz !== ep) { e._px = e.x; e._py = e.y; } update(dt); }   // a dozing actor does not move (src/tiers.js)
/* draw the world as it was (1 − alpha) of a step ago: positions blend between the last two steps and the render clock
   trails the simulation by the same amount, so nothing on screen is ever ahead of the simulation */
function renderInterp() {
  const a = ALPHA, saved = []; const gt = GT, off = typeof owGlide === 'function' ? owGlide() : null, px = P && P.x, py = P && P.y;
  for (const e of ents) if (e._px !== undefined && !e.gone) { const dx = e.x - e._px, dy = e.y - e._py; if ((dx || dy) && dx * dx + dy * dy < 9) { saved.push(e, e.x, e.y); e.x = e._px + dx * a; e.y = e._py + dy * a; } }
  if (off) { P.x += off.x; P.y += off.y; }   // online: a correction is drawn as a short glide (src/online.js owShift)
  GT = gt - (1 - a) * STEPPER.step * (SIMPAUSE ? 0 : 1);
  try { render(); } finally { GT = gt; for (let i = 0; i < saved.length; i += 3) { saved[i].x = saved[i + 1]; saved[i].y = saved[i + 2]; } if (off) { P.x = px; P.y = py; } }
}

/* ---------- world clock (§5) ---------- */
const PERIOD_GLYPH = { deepnight: '☾', dawn: '◐', day: '☀', sunset: '◐', night: '☾' };
const PERIOD_NAME = { deepnight: 'Deep night', dawn: 'Dawn', day: 'Daylight', sunset: 'Sunset', night: 'Night' };
function clockText() { const h = hourOfDay(), p = SIM.periodOf(h); return PERIOD_GLYPH[p] + ' ' + SIM.fmtHour(h); }

/* ---------- light (§6): outdoor light by hour, dungeons on their own, Night Sight brightens without turning night to day ---------- */
function lightNow() {
  if (P && levelAt(Math.floor(P.x), Math.floor(P.y))) return { dark: nightSight() ? .3 : .8, col: [6, 8, 24], dungeon: true };
  const l = SIM.lightAt(hourOfDay()); if (nightSight()) l.dark *= .35; return l;
}
const GLOW = { bolt: '190,220,255', fire: '255,170,80', lamp: '255,205,120', magic: '170,140,255', wisp: '255,140,60', window: '255,190,110' };
/* every light in view this frame: placed lamps, forges and fires (LIGHTS), lit doorways after dusk, glowing creatures, fire in flight, blasts */
function frameLights(dark, inDun, moving) {   // moving: only what moves or passes (src/daylight.js draws the fixed ones itself)
  const out = []; if (!moving) for (const l of LIGHTS) out.push([l.x + .5, l.y + .5, l.r, l.kind || 'lamp']);
  if (!moving && !inDun && dark > .25) for (const d of DOORS) out.push(d.axis === 'z' ? [d.x + .3, d.y + .5, 2.4, 'window'] : [d.x + .5, d.y + .3, 2.4, 'window']);
  for (const e of ents) if (!e.gone && e.type === 'wisp') out.push([e.x, e.y, 3, 'wisp']);
  for (const f of EFX) if (f.k === 'proj' && f.col && GT >= f.t0) { const k = Math.min(1, (GT - f.t0) / Math.max(.01, f.t1 - f.t0)); out.push([f.x + (f.tx - f.x) * k, f.y + (f.ty - f.y) * k, 2.2, f.col === '#e8dcc0' ? null : /^#ff[89a-f]/.test(f.col) ? 'fire' : 'magic']); }
  for (const f of FX) if (f.k === 'boom') out.push([f.x, f.y, 3, 'fire']);
  if (!inDun && typeof HBR !== 'undefined') for (const l of HBR.lit) out.push(l);   // pier and stern lanterns (src/harbour.js)
  for (const l of VFX.lights()) out.push(l);   // spells in the air and where they land (src/spellfx.js)
  return out.filter(l => l[3]);
}
/* light shapes are drawn once per size and colour and reused every frame (a gradient per light per frame is slow on phones) */
const LSPR = new Map();
function lightSprite(kind, RR) {
  const k = kind + ':' + RR; let c = LSPR.get(k); if (c) return c; c = document.createElement('canvas'); c.width = c.height = RR * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(RR, RR, 0, RR, RR, RR);
  /* SBX-13: holes fall off smoothly (no flat disc with a hard rim). 'hole' is a lamp or fire: clear at its heart. 'eye' is the soft
     patch round your own character (and wider under Night Sight): it only thins the dark, so the ground under you never shows as a
     flat daylight disc while the night around it is dark */
  const hole = kind === 'hole' || kind === 'eye';
  if (hole) for (let i = 0; i <= 8; i++) { const t = i / 8, f = kind === 'eye' ? Math.pow(1 - t * t, 2) : 1 - t * t * (3 - 2 * t); gr.addColorStop(t, `rgba(0,0,0,${f.toFixed(3)})`); }
  else { gr.addColorStop(0, `rgba(${GLOW[kind]},1)`); gr.addColorStop(1, `rgba(${GLOW[kind]},0)`); }
  g.fillStyle = gr; g.fillRect(0, 0, RR * 2, RR * 2); LSPR.set(k, c); return c;
}
function drawLight(LW, LH, camX, camY) {
  if (DAYL.full()) return DAYL.draw(LW, LH, camX, camY);   // Options → Light: Full (src/daylight.js); below is Simple, the older flat overlay
  /* SBX-13: the night as drawn comes from Options → Nights (src/weather.js nightLook): Classic is the old overlay, Dark (the default)
     and Darkest deepen it. Only the picture changes: the light the world's rules use (SIM.lightAt, creatures' senses) is untouched */
  const L0 = lightNow(), L = typeof nightLook === 'function' ? nightLook(L0) : L0; if (L.dark <= .02) return; const inDun = !!L.dungeon, dk = L.dark, c = L.col;
  /* the darkness and its soft holes are drawn at 1/LIGHT_Q of the back buffer's resolution and scaled up smoothly (performance pass:
     the holes are radial gradients, so a quarter of the pixels looks the same and costs a quarter of the fill) */
  const LQ = LIGHT_Q, lw = lc.width, lh = lc.height;
  lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lw, lh); lctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${dk})`; lctx.fillRect(0, 0, lw, lh); lctx.globalCompositeOperation = 'destination-out';
  const lights = frameLights(L0.dark, inDun), vis = [];
  for (const s of STATIONS) if (s.camp) lights.push([s.x + .5, s.y + .5, 5.5, 'fire']);   // SBX-13: a campfire lights the camp round it (offline and online)
  const hole = (wx, wy, r, kind, a) => { const q = pxOf(wx, wy), X = q[0] - camX, Y = q[1] - 24 - camY, RR = Math.round(r * HW * 1.25); if (X < -RR || Y < -RR || X > LW + RR || Y > LH + RR) return false; const Rq = Math.max(1, Math.round(RR / LQ)); if (a !== undefined) lctx.globalAlpha = a; lctx.drawImage(lightSprite(kind || 'hole', Rq), Math.round(X / LQ - Rq), Math.round(Y / LQ - Rq)); lctx.globalAlpha = 1; return true; };
  const eye = typeof nightEye === 'function' ? nightEye(nightSight()) : { r: nightSight() ? 8 : 4.5, a: 1 };
  const lamp = typeof nightLamp === 'function' ? nightLamp() : { hole: 1, glow: 1 };
  hole(P.x, P.y, eye.r, 'eye', eye.a); for (const l of lights) if (hole(l[0], l[1], l[2], 'hole', lamp.hole < 1 ? lamp.hole : undefined)) vis.push(l);
  ctx.setTransform(1, 0, 0, 1, 0, 0); if (LQ === 1) ctx.drawImage(lc, 0, 0); else { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = true; ctx.drawImage(lc, 0, 0, lw * LQ, lh * LQ); ctx.imageSmoothingEnabled = sm; }
  const k = Math.min(.6, Math.min(1, dk / .62) * .32 * lamp.glow); if (k < .02) return;                     // a warm glow around fires and lamps, stronger the darker it is
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = k; for (const [wx, wy, r, kind] of vis) { const q = pxOf(wx, wy), X = q[0] - camX, Y = q[1] - 24 - camY, RR = Math.round(r * HW * .9); ctx.drawImage(lightSprite(kind, RR), Math.round(X - RR), Math.round(Y - RR)); }
  ctx.restore();
}

/* ---------- navigation (§14): walkable tiles, A* in budgeted slices, a travel graph for long journeys ---------- */
const NAV = { walk: null, graph: null, jobs: [], low: [], lowBudget: 800, cache: SIM.newLRU(256), epoch: 0, budget: 3000, until: Infinity, spent: 0, searches: 0, failed: 0, hits: 0 };
const NAV_R = .26;   // the same body radius canStand uses
const NAV_BIG = { pad: 130, maxNodes: 200000, low: true };   // a leg's second, wider search (navStep), in the background lane
function staticCol(x, y, r) { const a = ECOL.get(Math.floor(y) * W + Math.floor(x)); if (a) for (const c of a) if (x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]) return true; return false; }
/* can an actor stand at this tile's centre, ignoring doors (they change) — cached per tile */
function navStatic(x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return false; if (!NAV.walk) NAV.walk = new Uint8Array(W * H); const k = y * W + x, v = NAV.walk[k]; if (v) return v === 1;
  const t = tAt(x, y), cx = x + .5, cy = y + .5; let ok = !(t === T.WA || (BLK[t] && !SOFT[t])) && !(VOID[k] && levelAt(x, y)) && !staticCol(cx, cy, NAV_R);
  if (ok) for (const [ox, oy] of [[-NAV_R, -NAV_R], [NAV_R, -NAV_R], [-NAV_R, NAV_R], [NAV_R, NAV_R]]) { const tt = tAt(Math.floor(cx + ox), Math.floor(cy + oy)); if (BLK[tt] && !SOFT[tt]) { ok = false; break; } }
  NAV.walk[k] = ok ? 1 : 2; return ok;
}
/* can a body move straight from one point to another? Swept against the colliders, which lie on tile edges (walls are
   0.15 m strips), against hard tiles, and against closed doors unless this actor opens doors */
function closedDoorAt(x, y, r) { const ds = DOORK.get(Math.floor(y) * W + Math.floor(x)); if (ds) for (const d of ds) { const c = d.col; if (!d.open && x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]) return d; } return null; }
function segCorner(x, y) { const t = tAt(Math.floor(x), Math.floor(y)); return t === T.WA || !!(BLK[t] && !SOFT[t]); }
function segFree(ax, ay, bx, by, doors) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 6));
  for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; if (staticCol(x, y, NAV_R)) return false; if (!doors && closedDoorAt(x, y, NAV_R)) return false;
    if (segCorner(x - NAV_R, y - NAV_R) || segCorner(x + NAV_R, y - NAV_R) || segCorner(x - NAV_R, y + NAV_R) || segCorner(x + NAV_R, y + NAV_R)) return false; }   // unrolled (v0.97)
  return true;
}
const NDIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const NDIR_IX = (() => { const t = new Int8Array(9).fill(-1); NDIR.forEach(([dx, dy], i) => { t[(dy + 1) * 3 + dx + 1] = i; }); return t; })();
/* the static part of a tile-to-tile step, cached (two bits per direction: known, free); doors are checked live */
function navCanStep(o) { return (x, y, nx, ny) => {
  if (!NAV.edge) { NAV.edge = new Uint8Array(W * H); NAV.edgeOk = new Uint8Array(W * H); }
  const k = y * W + x, bit = 1 << NDIR_IX[(ny - y + 1) * 3 + nx - x + 1];   // v0.97: a table, not a search with a closure per step
  if (!(NAV.edge[k] & bit)) { NAV.edge[k] |= bit; if (segFree(x + .5, y + .5, nx + .5, ny + .5, true)) NAV.edgeOk[k] |= bit; }
  if (!(NAV.edgeOk[k] & bit)) return false;
  if (!o.doors && (DOORK.has(k) || DOORK.has(ny * W + nx)) && !segFree(x + .5, y + .5, nx + .5, ny + .5, false)) return false;
  return true; }; }
function doorOn(x, y) { const ds = DOORK.get(y * W + x); if (ds) for (const d of ds) { const c = d.col, cx = x + .5, cy = y + .5; if (cx + NAV_R > c[0] && cx - NAV_R < c[2] && cy + NAV_R > c[1] && cy - NAV_R < c[3]) return d; } return null; }
/* species and role rules: who may open doors, who keeps out of protected towns */
function navPass(o) { return (x, y) => { if (!navStatic(x, y)) return false; if (o.avoidProt && protAt(x, y)) return false; return true; }; }   // doors are judged per step (navCanStep)
const navCost = (x, y) => { const t = tAt(x, y); return t === T.RD || t === T.BR || t === T.SBR ? .7 : SOFT[t] ? 3 : 1; };   // v0.53: a tree's (or rock's) tile is passable round its trunk, but a path goes round it when it can
/* is (x, y) inside the trunk of a tree or rock (the soft tiles canStand slides a body round)? */
function navTrunk(x, y) { const fx = Math.floor(x), fy = Math.floor(y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const h = SOFT[tAt(fx + dx, fy + dy)]; if (h && Math.abs(x - fx - dx - .5) < h + NAV_R && Math.abs(y - fy - dy - .5) < h + NAV_R) return true; } return false; }
/* a smoothed leg must be free all the way (swept), must not pass over tiles the search would refuse (protected towns for creatures), and
   must not run through a tree trunk (canStand would stop the body there, and its sidestep could wedge it against a wall) */
function navClear(pass, o) { return (ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3); for (let i = 1; i < n; i++) { const x = ax + .5 + (bx - ax) * i / n, y = ay + .5 + (by - ay) * i / n; if (!pass(Math.floor(x), Math.floor(y)) || navTrunk(x, y)) return false; }   /* v0.53: never straight through a trunk */ return segFree(ax + .5, ay + .5, bx + .5, by + .5, o.doors); }; }
const navFlags = o => (o.doors ? 'd' : '') + (o.avoidProt ? 'p' : '');
/* ask for a path; the answer arrives in a later step (or at once from the cache) */
/* the nearest standable tile to (x, y) within r, or (x, y) itself: a path starts and ends on open ground */
function navSnap(x, y, r) { if (navStatic(x, y)) return [x, y]; for (let k = 1; k <= (r || 3); k++) for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === k && navStatic(x + dx, y + dy)) return [x + dx, y + dy]; return [x, y]; }
function navRequest(sx, sy, gx, gy, o, fresh) {
  [sx, sy] = navSnap(sx, sy); [gx, gy] = navSnap(gx, gy);
  const key = sx + ',' + sy + '>' + gx + ',' + gy + '|' + navFlags(o) + '|' + NAV.epoch, hit = !fresh && NAV.cache.get(key);
  const job = { key, status: 'running', path: null, reason: null };
  if (hit) { NAV.hits++; job.status = 'found'; job.path = hit; return job; }
  /* v0.97: a clear straight line needs no search. A* then smoothing would give the same two points (smoothPath keeps the start and
     the goal when the line between them is clear), so the walker's path is unchanged; the search it skips was most of the cost of
     the busier wilds (creatures walking home after a chase or a scare, ~500 nodes each). */
  if (o.straight !== false && (sx !== gx || sy !== gy)) { const pass = navPass(o); if (pass(sx, sy) && pass(gx, gy) && navClear(pass, o)(sx, sy, gx, gy)) { NAV.searches++; NAV.straight = (NAV.straight || 0) + 1; job.status = 'found'; job.path = [[sx, sy], [gx, gy]]; NAV.cache.set(key, job.path); return job; } }
  const pad = o.pad || 40, b = [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)];
  const pass = navPass(o); job.o = o; job.search = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: o.maxNodes || 30000, goalR: o.goalR || 1.5, bounds: b }); job.pass = pass;
  (o.low ? NAV.low : NAV.jobs).push(job); NAV.searches++; return job;   // low: a background lane (NPC adventurers' long walks, v0.36)
}
/* run queued searches within this step's budget, oldest first (§14: stagger and limit expensive searches). The background lane
   (o.low) runs after the main queue with whatever is left, at most NAV.lowBudget nodes a step, so a long walk never holds up
   townsfolk, guards or creatures */
const NAV_SLICE = 400, NAV_FRAME_MS = 12;   // nodes between two looks at the clock; ms of searching in one drawn frame
function navTick() {
  let left = NAV.budget; NAV.spent = 0;
  const run = (Q, cap) => { let room = cap; while (room > 0 && Q.length && !(cap - room >= NAV_SLICE && performance.now() > NAV.until)) {   // until: the frame loop's own limit (loop(), src/game.js), so a new town's first searches never hold a slow phone's picture; every step still does one slice
    /* v0.43.2: a search nobody waits for any more is dropped, not finished. Its walker gave up (timeout), was given a new path or
       goal, or is gone. These used to run on to their node limit (400,000 for an adventurer's long walk): one such search held the
       background lane for half a minute, every other search queued behind it timed out at 8 s, was asked again and left behind
       another orphan. Adventurers then stood still for hours and camp patrols never left camp (the flaky soak and patrol checks). */
    if (Q[0].e && (Q[0].e.gone || Q[0].e.nav !== Q[0].nav || Q[0].nav.job !== Q[0] || Q[0].nav.state !== 'moving')) { const z = Q.shift(); z.status = 'cancelled'; z.search = null; NAV.dropped = (NAV.dropped || 0) + 1; continue; }
    const j = Q[0], before = j.search.expanded, st = j.search.step(Math.min(room, NAV_SLICE)); const used = j.search.expanded - before; room -= Math.max(1, used); NAV.spent += used;
    if (st === 'running') continue;
    Q.shift(); j.status = st;
    if (st === 'found') { j.path = SIM.smoothPath(j.search.path, navClear(j.pass, j.o)); NAV.cache.set(j.key, j.path); } else { j.reason = j.search.reason; NAV.failed++; }
    j.search = null;
  } return cap - room; };
  left -= run(NAV.jobs, left); if (left > 0 && NAV.low.length) run(NAV.low, Math.min(left, NAV.lowBudget));
}

/* the travel graph: road points (merged where roads meet), towns, landmarks, piers, moongates and dungeon stairs */
/* The whole build costs a second or more of path searches (3.7 s on a slow machine), once per visit. It is written as a generator:
   navWarm runs it a few milliseconds per drawn frame soon after the world opens, and a journey asked for before that is ready
   finishes the rest at once (navGraph). The searches read only the fixed map, so both ways give the same graph. */
function* navGraphSteps() {
  const G = SIM.newNavGraph(); let n = 0; const pts = [];
  const snap = (x, y) => { if (navStatic(Math.floor(x), Math.floor(y))) return [x, y]; for (let r = 1; r <= 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && navStatic(Math.floor(x) + dx, Math.floor(y) + dy)) return [Math.floor(x) + dx + .5, Math.floor(y) + dy + .5]; return [x, y]; };
  const node = (x, y, o) => { [x, y] = snap(x, y);   // a named place in the water (a ford, a strand) is reached at its nearest dry tile
 for (const p of pts) if (Math.hypot(p.x - x, p.y - y) < 3.5 && !o.keep) { if (o.name && !G.node(p.id).name) Object.assign(G.node(p.id), { name: o.name, kind: o.kind }); return p.id; } const id = (o.kind || 'pt') + ':' + (n++); G.addNode(id, Object.assign({ x, y }, o)); pts.push({ id, x, y }); return id; };
  const road = (poly, name) => { let prev = null; for (let i = 0; i < poly.length; i++) { const [x, y] = poly[i]; if (prev) { const p = G.node(prev), d = Math.hypot(x - p.x, y - p.y), k = Math.ceil(d / 25); for (let s = 1; s < k; s++) { const id = node(p.x + (x - p.x) * s / k, p.y + (y - p.y) * s / k, { kind: 'road', road: name }); G.addEdge(prev, id); prev = id; } } const id = node(x, y, { kind: 'road', road: name }); if (prev) G.addEdge(prev, id); prev = id; } };
  for (const [k, poly] of Object.entries(ROUTE)) road(poly, k);
  for (const [k, poly] of Object.entries(ANN.roads || {})) road(poly, k);
  // join a place to the nearest point of each road within reach and to the nearest town, so a town where two roads begin joins both
  // a link is made only if a walker can really get there (A* over the same tiles the navigator uses), so no link crosses a channel
  const walkPass = navPass({ doors: true }), walkStep = navCanStep({ doors: true }); let checks = 0;
  const reach = function* (a, b) { checks++; const s0 = navSnap(Math.floor(a.x), Math.floor(a.y)), g0 = navSnap(Math.floor(b.x), Math.floor(b.y)); const pad = Math.max(40, Math.round(Math.hypot(a.x - b.x, a.y - b.y) * .4)), s = SIM.newSearch({ sx: s0[0], sy: s0[1], gx: g0[0], gy: g0[1], passable: walkPass, canStep: walkStep, cost: navCost, minCost: .7, maxNodes: b.maxNodes || 60000, goalR: 1.5,
    bounds: [Math.min(a.x, b.x) - pad, Math.min(a.y, b.y) - pad, Math.max(a.x, b.x) + pad, Math.max(a.y, b.y) + pad] }); while (s.step(200) === 'running') yield; return s.status === 'found' ? s.path : null; };
  const link = function* (id, maxD, any) { const a = G.node(id), cand = {};
    for (const r of G.ids()) { if (r === id) continue; const b = G.node(r); if (!any && b.kind !== 'road' && b.kind !== 'town') continue; if (b.kind === 'stair' || b.kind === 'gate' || b.kind === 'pier') continue; const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > maxD) continue; const k = any ? 'any:' + b.kind : b.kind === 'road' ? 'road:' + b.road : 'town'; (cand[k] = cand[k] || []).push({ r, d }); }
    let n = 0; for (const k in cand) for (const c of cand[k].sort((p, q) => p.d - q.d).slice(0, any ? 8 : 3)) { const path = yield* reach(a, G.node(c.r)); if (!path) continue; chain(id, c.r, path); n++; break; } return n; };
  // a long link is laid along its verified path as short legs (≤ 35 tiles), so every leg stays within one search budget
  const chain = (a, b, path) => { let prev = a; for (let i = 35; i < path.length - 12; i += 35) { const [x, y] = path[i]; const id = 'trail:' + (n++); G.addNode(id, { x: x + .5, y: y + .5, kind: 'trail' }); G.addEdge(prev, id); prev = id; } G.addEdge(prev, b); };
  for (const t of ANN.towns || []) yield* link(node(t.x, t.y, { kind: 'town', name: t.n, keep: 1 }), 70);
  const lms = []; for (const [k, l] of Object.entries(LM)) { const id = node(l.x + .5, l.y + .5, { kind: k === 'quay' ? 'town' : 'landmark', name: l.n, keep: 1 }); yield* link(id, 60); lms.push(id); }
  for (const id of lms) if (G.edges(id).length === 0 || G.node(id).kind === 'landmark') yield* link(id, 160, true);   // wilderness landmarks off the roads join the nearest place
  for (const r of ANN.routes || []) { const w = r.id === 'packet' ? 'packet' : r.kind; const a = node(r.a.x, r.a.y, { kind: 'pier', name: r.a.n + ' ' + w + ' pier', keep: 1 }), b = node(r.b.x, r.b.y, { kind: 'pier', name: r.b.n + ' ' + w + ' pier', keep: 1 }); yield* link(a, 200); yield* link(b, 200); G.addEdge(a, b, { kind: 'travel', cost: 25, via: w }); }
  // camps, dungeon mouths and Southwatch join the road where their trail meets it (known from the frontier build), else the nearest place
  for (const st of (typeof FRONT !== 'undefined' ? FRONT.sites : [])) { const id = node(st.x + .5, st.y + (st.k === 'dungeon' ? 2.5 : .5), { kind: st.k, name: st.n, keep: 1 });
    const j = st.join && G.nearest(st.join[0], st.join[1], q => q.kind === 'road' || q.kind === 'town'), path = j && (yield* reach(G.node(id), Object.assign({ maxNodes: 120000 }, j)));
    if (path) chain(id, j.id, path); else yield* link(id, 280, true); }
  const gates = []; for (const g of ANN.gates || []) { const id = node(g.x, g.y, { kind: 'gate', name: (g.n || '') + ' moongate', keep: 1 }); yield* link(id, 200); gates.push(id); }
  for (const a of gates) for (const b of gates) if (a < b) G.addEdge(a, b, { kind: 'travel', cost: 15, via: 'moongate' });
  const st = STAIRS.map(s => ({ s, a: node(s.x + .5, s.y + .5, { kind: 'stair', keep: 1 }), b: node(s.to.x, s.to.y, { kind: 'stair', keep: 1 }) }));
  for (const { a, b } of st) G.addEdge(a, b, { kind: 'travel', cost: 4, via: 'stairs', oneWay: true });
  const stairNodes = [...new Set(st.flatMap(o => [o.a, o.b]))];
  for (const a of stairNodes) for (const b of stairNodes) if (a < b) { const A = G.node(a), B = G.node(b); if (levelAt(Math.floor(A.x), Math.floor(A.y)) === levelAt(Math.floor(B.x), Math.floor(B.y)) && levelAt(Math.floor(A.x), Math.floor(A.y)) || storeyOf(A.x, A.y) && storeyOf(A.x, A.y) === storeyOf(B.x, B.y) || !levelAt(Math.floor(A.x), Math.floor(A.y)) && insideBuild(A.x, A.y) && insideBuild(A.x, A.y) === insideBuild(B.x, B.y)) G.addEdge(a, b); }   // ends on one dungeon level, one upper floor, or inside one building (a house stair's step and foot)
  for (const a of stairNodes) { const A = G.node(a); if (!levelAt(Math.floor(A.x), Math.floor(A.y)) && !storeyOf(A.x, A.y)) yield* link(a, 160, true); }   // an upper floor is reached only by its stair   // a dungeon mouth in the wilds joins the nearest place
  G.checks = checks; return G;
}
function navWarm(ms) { if (NAV.graph) return true; const b = NAV.build = NAV.build || navGraphSteps(), end = performance.now() + ms; let r; do r = b.next(); while (!r.done && performance.now() < end); if (r.done) { NAV.graph = r.value; NAV.build = null; } return r.done; }
const navGraph = () => { if (!NAV.graph) navWarm(Infinity); return NAV.graph; };
const navPlaces = () => navGraph().ids().map(id => navGraph().node(id)).filter(n => n.name && n.kind !== 'road' && n.kind !== 'stair');

/* ---------- the navigator: one actor following a journey leg by leg, opening doors, recovering when stuck ---------- */
/* the floor a point is on for journeys: a dungeon level, an upper floor (src/storeys.js) or 0 for the open world */
function navLevel(x, y) { const L = levelAt(Math.floor(x), Math.floor(y)); if (L) return L; const st = storeyOf(x, y); return st ? 's:' + st.id : 0; }
function navTo(e, gx, gy, o) {
  o = Object.assign({ doors: true, speed: SF.WALK, name: null }, o || {});
  const sameLevel = navLevel(e.x, e.y) === navLevel(gx, gy), near = sameLevel && (o.direct || Math.hypot(gx - e.x, gy - e.y) < 60);   // direct: one local search (sliced over steps), no travel graph
  let legs = [];
  if (near) legs = [{ kind: 'walk', x: gx, y: gy }];
  else {
    const G = navGraph();   // built on first long journey only: short trips (creatures going home, packs) never pay for it
    const lvl = n => navLevel(n.x, n.y), ls = navLevel(e.x, e.y), lg = navLevel(gx, gy);
    /* 2026-12-14: a journey on open ground joins the graph at the nearest place that is not a stair (a house stair's foot sent a
       pilgrim north of Abeerdoom indoors and up a floor first); on a dungeon level or an upper floor the stairs are the way */
    const entry = (l, n) => lvl(n) === l && (l !== 0 || n.kind !== 'stair');
    /* and, once the lands are known (src/roadlife.js RLG.lands), on the walker's own land: the nearest place by the crow's flight
       from the mainland north of Brackenwold was the island's moongate across the strait, a first leg no search can walk */
    const LD = typeof RLG !== 'undefined' && RLG.lands && RLG.lands.done ? RLG.lands : null, le = LD ? LD.of(e.x, e.y) : 0, lgd = LD ? LD.of(gx, gy) : 0, onLand = (L, n) => !L || LD.of(n.x, n.y) === L;
    const a = G.nearest(e.x, e.y, n => entry(ls, n) && onLand(le, n)) || G.nearest(e.x, e.y, n => entry(ls, n)) || G.nearest(e.x, e.y, n => lvl(n) === ls), b = G.nearest(gx, gy, n => entry(lg, n) && onLand(lgd, n)) || G.nearest(gx, gy, n => entry(lg, n)) || G.nearest(gx, gy, n => lvl(n) === lg), r = a && b && G.route(a.id, b.id);
    if (!r) { e.nav = { state: 'failed', reason: 'no route', goal: { x: gx, y: gy, name: o.name }, o }; return e.nav; }
    legs.push({ kind: 'walk', x: a.x, y: a.y }); for (const l of r.legs) { const t = G.node(l.to); legs.push(l.kind === 'travel' ? { kind: 'travel', x: t.x, y: t.y, via: l.via } : { kind: 'walk', x: t.x, y: t.y }); } legs.push({ kind: 'walk', x: gx, y: gy });
  }
  e.nav = { state: 'moving', goal: { x: gx, y: gy, name: o.name }, o, legs, li: 0, graph: !near, wp: null, wi: 0, job: null, prog: { t: GT, x: e.x, y: e.y, d: Infinity }, stuck: 0, retries: 0, opened: [], t0: GT };
  return e.nav;
}
function navFail(e, reason) { const n = e.nav; n.state = 'failed'; n.reason = reason; e.speed = 0; navCloseDoors(e, 1); }
/* close the doors this actor opened once it is past them and nobody stands in the doorway (§14: doors are used, not left open) */
function navCloseDoors(e, minD) { const n = e.nav; if (!n || !n.opened || !n.opened.length) return;
  for (const d of n.opened.slice()) if (Math.hypot(doorMid(d)[0] - e.x, doorMid(d)[1] - e.y) > minD) { const c = d.col, r = .3, blocked = ents.some(o => !o.gone && o.kind !== 'corpse' && o.x + r > c[0] && o.x - r < c[2] && o.y + r > c[1] && o.y - r < c[3]); if (blocked) continue;
    if (d.open) { setDoor(d, false); sndAt('door.' + d.mat + '.close', { x: d.x + .1, y: d.y }, { key: 'door' + d.key }); } n.opened.splice(n.opened.indexOf(d), 1); } }
function navStep(e, dt) {
  const n = e.nav; if (!n || n.state !== 'moving') { e.speed = 0; return; }
  navCloseDoors(e, 2.2);
  const leg = n.legs[n.li]; if (!leg) { n.state = 'done'; e.speed = 0; navCloseDoors(e, 1); return; }
  if (leg.kind === 'travel') { e.x = leg.x; e.y = leg.y; if (leg.via !== 'stairs') { for (const [ox, oy] of [[0, 2.7], [2.7, 0], [-2.7, 0], [0, -2.7]]) if (canStand(e, leg.x + ox, leg.y + oy)) { e.x = leg.x + ox; e.y = leg.y + oy; break; } } n.li++; n.wp = null; n.prog = { t: GT, x: e.x, y: e.y, d: Infinity }; return; }
  if (!n.wp) {
    if (!n.job) { n.job = navRequest(Math.floor(e.x), Math.floor(e.y), Math.floor(leg.x), Math.floor(leg.y), n.big ? Object.assign({}, n.o, NAV_BIG, { pad: Math.max(NAV_BIG.pad, n.o.pad || 0), maxNodes: Math.max(NAV_BIG.maxNodes, n.o.maxNodes || 0) }) : n.o, n.retries > 0); n.job.e = e; n.job.nav = n; }   // its owner: dropped from the queue once nobody waits for it (navTick)
    if (n.job.status === 'running') { e.speed = 0; if (GT - n.prog.t > (n.o.low || n.big ? 30 : 8)) return navFail(e, 'timeout'); return; }
    if (n.job.status === 'failed') {
      /* 2026-12-14 (owner: "pathfinding in general must be bugged"): a leg the local search cannot finish is not given up at once.
         The second try searches a wider box (NAV_BIG: round a river bend, a long fence or a town wall the 40-tile box cut off), and
         a journey on the travel graph whose way onto the graph is cut off (its nearest road point across a river or inside a
         fenced yard) walks to the goal on one wide search instead */
      if (n.job.reason === 'unreachable' && !n.big && !n.o.noWiden) { n.big = true; n.retries++; n.job = null; n.prog.t = GT; NAV.widened = (NAV.widened || 0) + 1; return; }
      if (n.graph && n.li === 0 && !n.direct) { n.direct = true; n.legs = [{ kind: 'walk', x: n.goal.x, y: n.goal.y }]; n.big = true; n.retries = 1; n.job = null; n.prog.t = GT; NAV.direct = (NAV.direct || 0) + 1; return; }
      if (n.retries++ < 1) { n.job = null; return; } return navFail(e, n.job.reason); }
    n.wp = n.job.path.map(([x, y]) => [x + .5, y + .5]); if (n.li === n.legs.length - 1 && canStand(e, leg.x, leg.y)) n.wp[n.wp.length - 1] = [leg.x, leg.y];   // the exact goal only if one can stand there
    n.wi = 1; n.job = null; n.prog = { t: GT, x: e.x, y: e.y, d: Infinity };
  }
  if (n.wi >= n.wp.length) { n.li++; n.wp = null; n.stuck = 0; n.retries = 0; n.big = false; n.replans = 0; n.replanD = undefined; if (n.li >= n.legs.length) { n.state = 'done'; e.speed = 0; navCloseDoors(e, 1); } return; }
  const [tx, ty] = n.wp[n.wi], dx = tx - e.x, dy = ty - e.y, l = Math.hypot(dx, dy);
  { const soft = SOFT[tAt(Math.floor(tx), Math.floor(ty))];
    if (l < (soft ? soft + NAV_R + .1 : .35)) {   // v0.53: a path may run through a tree's tile, but its trunk keeps a body .46 m from the centre: close enough counts
      /* a waypoint is a corner of the path, often the corner of a wall or the mouth of a gap. Close enough counts only if the body
         can go straight on from where it stands; else it takes the last few centimetres to the point itself. Turning early, it
         clipped the corner it was meant to round (the east wall of Mynoc's drill yard, a fence gap north of it, the outlaw camp's
         palisade), slid away along the wall, planned again, walked back and clipped it again, for game hours (the soak's
         "stands in the same spot"). */
      const nx = n.wp[n.wi + 1]; if (soft || l < .05 || !nx || segFree(e.x, e.y, nx[0], nx[1], n.o.doors)) { n.wi++; n.prog = { t: GT, x: e.x, y: e.y, d: Infinity }; n.stuck = 0; return; } } }   // 2026-12-14: progress to the next waypoint is measured afresh (against the last one's distance, every corner counted as a stuck check)
  const dr = nearDoorTo(e, 1.2); { const d = dr; if (d && (n.doorWait || 0) < 1.2 && doorTaken(e, d)) { n.doorWait = (n.doorWait || 0) + dt; e.speed = 0; return; } if (!d) n.doorWait = 0; }   // one at a time through a doorway (§14 crowding)
  if (n.o.doors) { const d = nearDoorTo(e, 1.4); if (d && !d.open && !d.house) {   /* MP-08h-08: never a player's house door */ setDoor(d, true); n.opened.push(d); sndAt('door.' + d.mat + '.open', { x: d.x + .1, y: d.y }, { key: 'door' + d.key }); } }
  const s = Math.min(l, n.o.speed * MOVE_SCALE * dt);
  /* 2026-12-14: round whoever is in the way (crowdDir); not in a doorway (one at a time, above) and not on the last stretch to the goal */
  let mv = 0; if (!dr && !n.o.noCrowd) { const [ux, uy] = crowdDir(e, dx / l, dy / l, dt, n.goal.x, n.goal.y, n.o.skip, n.o.speed * MOVE_SCALE, e.kind === 'mon' && e.state === 'chase'); if (ux !== dx / l || uy !== dy / l) { const x0 = e.x, y0 = e.y; mv = moveSplit(e, ux * s, uy * s); if (mv < s * SF_MOVEMENT.CROWD.free) { e.x = x0; e.y = y0; mv = -1; } } else mv = -1; } else mv = -1;   // walled that way round (a corridor, a stair head): straight on, as before
  if (mv < 0) mv = moveSplit(e, dx / l * s, dy / l * s);
  if (mv < s * .3) moveSplit(e, (n.stuck % 2 ? 1 : -1) * -dy / l * s, (n.stuck % 2 ? 1 : -1) * dx / l * s);
  e.speed = mv / Math.max(dt, 1e-6); updateFacing(e, dx, dy);
  /* stuck recovery (§14): progress is distance gained towards the waypoint, so sliding along a wall does not count.
     No gain for 1.5 s: sidestep the other way; twice: plan again from here; four times: give up and let the controller choose */
  const dw = Math.hypot(tx - e.x, ty - e.y);
  if (GT - n.prog.t >= 1.5) {
    if (!(dw < (n.prog.d === undefined ? Infinity : n.prog.d) - .3)) { n.stuck++; if (n.stuck === 2) { n.wp = null; n.retries = 1; if (navReplanLoop(e, n, leg)) return navFail(e, 'stuck'); } if (n.stuck >= 4) return navFail(e, 'stuck'); } else n.stuck = 0;
    n.prog = { t: GT, x: e.x, y: e.y, d: dw }; }
}
/* crowd steering (2026-12-14, shared/movement.js crowdSteer): the people and creatures within CROWD.look of a walker (through the
   spatial index, synced at the start of the step), into one reused buffer, and the way to step round them. `skip`: one body the
   walker means to reach (a creature's quarry), and whoever stands at the walker's goal (gx, gy; CROWD.atGoal), never stepped round; `beasts`: only creatures and pets (a creature on the hunt minds
   its packmates, not the people it might go for). A walker's crowd record (e.crowd) is never saved. */
const CROWD_BUF = new Float64Array(64);
function crowdDir(e, ux, uy, dt, gx, gy, skip, spd, beasts) {
  const st = e.crowd; if (st && st.quiet !== undefined && GT < st.quiet && !st.off) return [ux, uy];   // nobody was near a moment ago (CROWD.quiet): a lone walker looks a few times a second, not every step
  let n = 0; ECOS.grid.query(e.x, e.y, SF_MOVEMENT.crowdSeek(spd), o => { if (n >= 32 || o === e || o === skip || o.gone || Math.hypot(o.x - gx, o.y - gy) < SF_MOVEMENT.CROWD.atGoal || o.hidden || o.dead || o.ghost || (o.kind !== 'mon' && o.kind !== 'pet' && (beasts || (o.kind !== 'npc' && o.kind !== 'player')))) return; CROWD_BUF[2 * n] = o.x; CROWD_BUF[2 * n + 1] = o.y; n++; });
  if (!n && !(st && st.off)) { if (st) st.quiet = GT + SF_MOVEMENT.CROWD.quiet; else e.crowd = { quiet: GT + SF_MOVEMENT.CROWD.quiet }; return [ux, uy]; }
  return SF_MOVEMENT.crowdSteer(e.crowd || (e.crowd = {}), e.x, e.y, ux, uy, CROWD_BUF, n, GT, dt, Math.hypot(gx - e.x, gy - e.y) - .6, spd);
}
/* a re-plan that has not brought the walker a metre nearer the end of its leg than the last one did is a loop: the new path's
   first stretch counts as progress and clears the stuck count, so a walker that is turned back at the same place every time never
   reached four and never gave up (src/adventurers.js then never chose another way). The fourth such re-plan gives up. */
function navReplanLoop(e, n, leg) {
  const d = Math.hypot(leg.x - e.x, leg.y - e.y);
  if (n.replanD !== undefined && d > n.replanD - 1) n.replans = (n.replans || 0) + 1; else n.replans = 0;
  n.replanD = Math.min(n.replanD ?? Infinity, d); return n.replans >= 3;
}
/* is another townsperson (an earlier one) walking through this doorway? Through the spatial index, not every actor (weak-device pass);
   the index was synced at the start of the step, so the search reaches a metre further than the .7 m rule for anyone who has moved since */
function doorTaken(e, d) { const cx = d.x + .5, cy = d.y; let hit = false;
  ECOS.grid.query(cx, cy, 1.7, o => { if (!hit && o !== e && !o.gone && o.kind === 'npc' && o.nav && o.nav.state === 'moving' && Math.hypot(o.x - cx, o.y - cy) < .7 && o.id < e.id) hit = true; }); return hit; }
/* the nearest door within r: through the door tile index (DOORK) near the actor, not every door in the world (v0.97); the same
   door and distance rule as the full scan (ties go to the earlier door, as before) */
function nearDoorTo(e, r) { let best = null, bd = r, bi = 1e9; const R = Math.ceil(r) + 2, fx = Math.floor(e.x), fy = Math.floor(e.y);
  for (let ty = fy - R; ty <= fy + R; ty++) for (let tx = fx - R; tx <= fx + R; tx++) { const a = DOORK.get(ty * W + tx); if (a) for (const d of a) { const [mx, my] = doorMid(d), dd = Math.hypot(mx - e.x, my - e.y), i = d._i ?? (d._i = DOORS.indexOf(d)); if (dd < bd || (dd === bd && best && i < bi)) { bd = dd; best = d; bi = i; } } }
  return best; }

/* townsfolk controller: follow a travel goal if one is set (developer travellers in this phase; daily routines are phase 4). A traveller
   that cannot reach its goal heads home instead, once. */
function townTick(e, dt) {
  if (!e.nav) return; if (e.nav.state === 'moving') return navStep(e, dt);
  if (e.nav.state === 'failed' && e.dev && !e.nav.home && e.home) { const why = e.nav.reason; navTo(e, e.home.x, e.home.y, { name: 'home' }); e.nav.home = true; e.nav.why = why; say(e, 'No way through. Heading back.'); return; }
  if (e.nav.state === 'done' && !e.nav.said && e.dev) { e.nav.said = true; say(e, e.nav.goal.name ? 'Arrived at ' + e.nav.goal.name + '.' : 'Arrived.'); }
  e.speed = 0;
}
let DEVN = 0;
function devTraveller(placeId, from) {
  const G = navGraph(), t = G.node(placeId); if (!t) return null; from = from || P;
  let x = from.x + 1.5, y = from.y + 1; for (const [ox, oy] of [[1.5, 1], [-1.5, 1], [1, -1.5], [0, 2]]) if (canStand(P, from.x + ox, from.y + oy)) { x = from.x + ox; y = from.y + oy; break; }
  const e = addEnt({ kind: 'npc', role: 'traveller', dev: true, name: 'Traveller ' + (++DEVN), x, y, sect: 0, home: { x, y } });
  navTo(e, t.x, t.y, { name: t.name }); return e;
}

/* ---------- developer panel (§27): only with ?dev in the address; never reachable in normal play ---------- */
const DEV = { on: /[?&#]dev\b/.test(location.search + location.hash), open: false, show: { paths: true, perception: false, territory: false, collision: false, factions: false }, fps: 0, frames: 0, fpsT: 0, aiMs: 0, steps: 0, stepRate: 0, lastSave: null, advance: 0 };
function devInit() {
  if (!DEV.on || document.getElementById('devp')) return;
  const b = document.createElement('button'); b.id = 'devb'; b.textContent = 'DEV'; b.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:60;font:10px monospace;padding:3px 6px;background:#402020;color:#ffd0a0;border:1px solid #a06040;border-radius:4px;opacity:.8';
  const p = document.createElement('div'); p.id = 'devp'; p.hidden = true; p.style.cssText = 'position:fixed;left:4px;top:4px;bottom:30px;width:min(330px,62vw);overflow:auto;z-index:61;background:rgba(8,10,16,.9);color:#d8e0e8;font:10px/1.35 monospace;padding:6px;border:1px solid #445;border-radius:6px';
  document.body.append(b, p);
  b.addEventListener('click', () => { DEV.open = !DEV.open; p.hidden = !DEV.open; devRender(); });
  p.addEventListener('click', ev => { const t = ev.target.closest('[data-dev]'); if (!t) return; ev.stopPropagation(); devAct(t.dataset.dev, t.dataset); devRender(); });
  p.addEventListener('change', ev => { const t = ev.target; if (t.dataset.show) { DEV.show[t.dataset.show] = t.checked; } });
  p.addEventListener('pointerdown', ev => ev.stopPropagation());
}
function devAct(a, d) {
  const C = WS.clock;
  if (a === 'hour') C.setHour(GT, +d.h);
  if (a === 'shift') C.setHour(GT, C.hourAt(GT) + +d.h);
  if (a === 'daynight') { const p = C.periodAt(GT); C.setHour(GT, p === 'day' || p === 'dawn' ? 23 : 12); }
  if (a === 'pause') SIMPAUSE = !SIMPAUSE;
  if (a === 'step') { simStep(STEPPER.step); }
  if (a === 'adv') DEV.advance += +d.s;                                                // run that many simulation seconds, a slice per frame
  if (a === 'spawn') { const id = document.getElementById('devdest').value; const e = devTraveller(id); if (e) { P.sel = e; log('Spawned ' + e.name + ' → ' + e.nav.goal.name + '.', '#a0d0ff'); } }
  if (a === 'clearT') for (const e of ents.slice()) if (e.dev) rmEnt(e);
  if (a === 'save') DEV.lastSave = { ok: save(), at: GT };
}
function devFrame(dtReal) {
  DEV.frames++; DEV.fpsT += dtReal; if (DEV.fpsT >= 1) { DEV.fps = DEV.frames / DEV.fpsT; DEV.stepRate = DEV.steps / DEV.fpsT; DEV.frames = 0; DEV.steps = 0; DEV.fpsT = 0; }
  if (DEV.advance > 0) { const n = Math.min(200, Math.ceil(DEV.advance / STEPPER.step)); for (let i = 0; i < n; i++) simStep(STEPPER.step); DEV.advance = Math.max(0, DEV.advance - n * STEPPER.step); }
}
function devRender() {
  if (!DEV.on || !DEV.open || !P) return; const p = document.getElementById('devp'); if (!p) return;
  const acts = ents.filter(e => !e.gone && e.actorId), by = {}; for (const e of acts) by[e.archetype] = (by[e.archetype] || 0) + 1;
  const cam = (e) => { const X = SX(e.x, e.y) - CAM.x, Y = SY(e.x, e.y) - CAM.y; return X > -60 && Y > -60 && X < LB.width + 60 && Y < LB.height + 120; };
  const visible = acts.filter(cam).length, npcs = acts.filter(e => e.kind === 'npc').length, mons = acts.filter(e => e.kind === 'mon').length;
  let saveKB = '?'; try { saveKB = ((localStorage.getItem(SAVEKEY) || '').length / 1024).toFixed(1) + ' KB'; } catch (e) { }
  const C = WS.clock, h = C.hourAt(GT), ls = DEV.lastSave;
  const sel = P.sel && P.sel.actorId ? P.sel : null, ins = sel ? devInspect(sel) : null;
  const opts = navPlaces().map(n => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('');
  const prevSel = document.getElementById('devdest') ? document.getElementById('devdest').value : null;
  const B = (a, l, extra) => `<button data-dev="${a}" ${extra || ''} style="font:10px monospace;margin:1px;padding:2px 4px">${l}</button>`;
  p.innerHTML = `<b>${esc(document.title)}</b> · sim ${Math.round(1 / STEPPER.step)} Hz (${DEV.stepRate.toFixed(0)}/s) · ${DEV.fps.toFixed(0)} fps${SIMPAUSE ? ' · <b style="color:#f88">PAUSED</b>' : ''}<br>
  actors ${acts.length} · visible ${visible} · tiers ${TIER.on ? `local ${TIER.last.A} (busy ${TIER.last.busy}) · regional ${TIER.last.B} · distant ${TIER.last.C} · A ≤ ${TIER.radii.a.toFixed(0)} m, B ≤ ${TIER.radii.b.toFixed(0)} m · woke ${TIER.woke} (placed ${TIER.placed}, walked ${TIER.walked})` : 'off (?tiers=off)'}<br>
  NPCs ${npcs} · creatures ${mons} · ${Object.entries(by).map(([k, v]) => k + ' ' + v).join(', ')}<br>
  time ${SIM.fmtHour(h)} · day ${C.dayAt(GT)} · ${PERIOD_NAME[C.periodAt(GT)]} · ${C.dayMinutes} min/day · light ${lightNow().dark.toFixed(2)}<br>
  paths: queue ${NAV.jobs.length} (+${NAV.low.length} background) · cache ${NAV.cache.size} · searched ${NAV.searches} · failed ${NAV.failed} · cache hits ${NAV.hits}<br>
  AI ${DEV.aiMs.toFixed(3)} ms/step · audio voices ${SFXA.stats.voices} · save ${saveKB} · last save ${ls ? (ls.ok ? 'ok' : 'FAILED') + ' at ' + Math.round(ls.at) + ' s' : '—'}<br>
  ${devEco()}<br>
  ${lifeDev()}<br>${npcFightDev()}<br>${lawDev()}<br>${advDev()}<br>${npcdDev()}<br>${ambDev()}<br>${patDev()}<br>${recDev()}<br>${mktDev()}<br>${expDev()}
  <hr style="border-color:#334">
  ${B('hour', 'Dawn', 'data-h="5.5"')}${B('hour', 'Noon', 'data-h="12"')}${B('hour', 'Dusk', 'data-h="17.8"')}${B('hour', 'Midnight', 'data-h="0"')}${B('shift', '−1 h', 'data-h="-1"')}${B('shift', '+1 h', 'data-h="1"')}${B('daynight', 'Day/night')}<br>
  ${B('pause', SIMPAUSE ? 'Resume' : 'Pause')}${B('step', 'Step')}${B('adv', 'Run +1 min', 'data-s="60"')}${B('adv', 'Run +10 min', 'data-s="600"')}${DEV.advance ? ' running… ' + Math.ceil(DEV.advance) + ' s' : ''}${B('save', 'Save now')}<br>
  <select id="devdest" style="font:10px monospace;max-width:170px">${opts}</select>${B('spawn', 'Spawn traveller')}${B('clearT', 'Remove travellers')}<br>
  ${['paths', 'perception', 'territory', 'collision', 'factions'].map(k => `<label><input type="checkbox" data-show="${k}" ${DEV.show[k] ? 'checked' : ''}>${k}</label>`).join(' ')}
  <hr style="border-color:#334">${ins ? '<b>' + esc(ins.name || ins.actorId) + '</b><br>' + Object.entries(ins).map(([k, v]) => k + ': ' + esc(typeof v === 'object' ? JSON.stringify(v) : String(v))).join('<br>') : '<span style="color:#889">tap an actor to inspect it</span>'}
  <hr style="border-color:#334"><b>recent events</b><br>${WS.bus.recent(8).reverse().map(ev => `${ev.t.toFixed(1)} ${ev.type} ${esc(ev.actor || '')}${ev.amount ? ' −' + ev.amount : ''}`).join('<br>')}`;
  if (prevSel) document.getElementById('devdest').value = prevSel;
}
/* ecosystem lines (Living World phase 3): creatures by faction, camps, regions, what the ecosystem has been doing */
function devEco() {
  const by = {}; for (const e of ents) if (e.kind === 'mon' && !e.gone) { const f = factionOf(e); by[f] = (by[f] || 0) + 1; }
  const camps = [...ECOS.camps.values()].map(c => `${esc(c.name)} ${c.alive}/${c.cap}${c.cleared ? (c.recovering(GT) ? ' recovering' : ' <b style="color:#fc8">cleared</b> ' + Math.max(0, Math.ceil(c.clearedAt + c.recover - GT)) + ' s') : ''}${c.sortie ? ' · sortie' : ''}`).join(' · ');
  const rc = ecoRegionCounts(), rk = {}; for (const k in rc) { const r = rc[k]; const o = rk[r.kind] || (rk[r.kind] = { n: 0, cap: 0, k: 0 }); o.n += r.n; o.cap += r.cap; o.k++; }
  const fm = DEV.show.factions ? '<br>' + ECO_FACTIONS.names().map(a => `<b>${a}</b> ✕ ${ECO_FACTIONS.names().filter(b => b !== a && ECO_FACTIONS.hostile(a, b)).join(', ') || '—'}`).join('<br>') : '';
  return `factions: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ')}<br>
  regions: ${Object.entries(rk).map(([k, o]) => `${k} ${o.k} (${o.n}/${o.cap})`).join(', ')}<br>
  camps: ${camps}<br>
  ecosystem: hunts ${ECOS.hunts} · creature fights ${ECOS.mvm} · flights ${ECOS.flees} · deaths ${ECOS.kills} · sorties ${ECOS.sorties} · camps cleared ${ECOS.cleared} · risen dead sunk ${ECOS.sunk} · think ${(ECOS.thinkMs / Math.max(1, ECOS.stepN)).toFixed(3)} ms/step${fm}`;
}
function devInspect(e) {
  const n = e.nav, d = e.type && MON[e.type];
  return SIM.inspect(e, Object.assign({ goal: n ? (n.goal.name || Math.round(n.goal.x) + ',' + Math.round(n.goal.y)) + ' · ' + n.state + (n.reason ? ' (' + n.reason + ')' : '') : null,
    destination: n && n.legs && n.legs[n.li] ? Math.round(n.legs[n.li].x) + ',' + Math.round(n.legs[n.li].y) + ' leg ' + (n.li + 1) + '/' + n.legs.length : null,
    territory: d ? 'territory ' + ecoP(e.type).terr + ' m, pursuit ' + (ecoP(e.type).pur || d.leash) + ' m, aggro ' + d.aggro + ' m' : null, reason: e.state ? 'state ' + e.state + (e.target ? ' → ' + aidOf(e.target) : '') : null,
    notoriety: notoOf(e), murderCounts: lawHuman(e) ? LAW.counts(aidOf(e), GT) : null }, ecoInspect(e), lifeInspect(e), advInspect(e), recInspect(e), expInspect(e), e === P ? { hp: [Math.round(P.hp), SF.maxHp(P)] } : null));
}
/* world-space debug overlays, drawn after the light so they read at night */
function devDraw(camX, camY) {
  if (!DEV.on || !DEV.open) return; const g = ctx; g.save(); g.setTransform(1, 0, 0, 1, -camX, -camY);
  const ell = (x, y, r, col, fill) => { g.beginPath(); g.ellipse(SX(x, y), SY(x, y), r * HW * 1.414, r * HH * 1.414, 0, 0, 7); if (fill) { g.fillStyle = col; g.fill(); } else { g.strokeStyle = col; g.lineWidth = 1; g.stroke(); } };
  if (DEV.show.collision) { const cx = Math.floor(P.x), cy = Math.floor(P.y); g.fillStyle = 'rgba(255,40,40,.28)'; for (let y = cy - 14; y <= cy + 14; y++) for (let x = cx - 14; x <= cx + 14; x++) if (!navStatic(x, y) || (doorOn(x, y) && !doorOn(x, y).open)) { const X = SX(x, y), Y = SY(x, y); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + HW, Y + HH); g.lineTo(X, Y + TH); g.lineTo(X - HW, Y + HH); g.closePath(); g.fill(); } }
  for (const e of ents) { if (e.gone || Math.hypot(e.x - P.x, e.y - P.y) > 45) continue; const d = e.type && MON[e.type];
    if (DEV.show.perception && d && e.kind === 'mon') { const r = SIM.senseRange(ecoSenseOf(e), ecoSenseCtx(e)); ell(e.x, e.y, r.sight, 'rgba(255,220,80,.7)'); if (r.hear > .5) ell(e.x, e.y, r.hear, 'rgba(255,160,80,.35)'); }
    if (DEV.show.territory && d && e.kind === 'mon' && e.home) { ell(e.home.x, e.home.y, ecoP(e.type).terr, 'rgba(120,200,255,.6)'); ell(e.home.x, e.home.y, ecoP(e.type).pur || d.leash, 'rgba(120,200,255,.25)'); ell(e.home.x, e.home.y, .4, 'rgba(120,200,255,.8)', true); }
    if (DEV.show.paths && e.nav && e.nav.wp && e.nav.state === 'moving') { g.strokeStyle = 'rgba(120,255,160,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(SX(e.x, e.y), SY(e.x, e.y)); for (let i = e.nav.wi; i < e.nav.wp.length; i++) g.lineTo(SX(e.nav.wp[i][0], e.nav.wp[i][1]), SY(e.nav.wp[i][0], e.nav.wp[i][1])); g.stroke(); } }
  g.restore();
}
