/* ================= LIVING WORLD PART 2: ENCOUNTERS, BARDS AND CRIERS (vNEXT; docs/design/LIVING_WORLD_2.md) =================
   The rules are shared with the server (shared/roadlife.js, SF_ROADLIFE); this file runs them in the offline game.
     · Travelling bards (RL.BARDS): each keeps a circuit of venues (a town's inn or its market). Where a bard is follows from the
       world clock alone: playing at a venue for a few game hours, then walking the road to the next venue in a fixed number of
       game hours. The roads are searched once with the game's own search (rlRoadSearch, a little each step at boot; the same
       search exports them for the server, src/online.js onRoadlifeSource), so the bard stands at the same venue, or the same point
       of the same road, offline and online. Playing, with you in earshot, a bard sings a line overhead every RL.BARD_EVERY s.
     · Town criers (RL.CRIERS): one at each town's market. Every RL.CRY.every s, with you in earshot, a call: the hour, the news of
       the realm (RLG.news: a raid on the merchant's cart, a camp cleared, a boss slain, a murder reported, an expedition back, wild
       beasts or brigands met on a road), a ship due in a port town, or a line of the town's own.
     · Random encounters (RL.encRoll): the wild land is cut into RL.ENC.cell-metre cells, each with a code (rlGrid: danger band by
       distance from the nearest town shrine as src/wilds.js, the land's kind, Abeerdoom's starter grounds). Once per RL.ENC.slot
       seconds of world time the cell you stand in rolls: pilgrims on their way to a shrine, a pedlar with a rumour, a lost
       traveller, a herd, a pack of beasts, brigands. They come in out of sight (20-30 m off), live RL.ENC.life seconds and leave
       once you can no longer see them. Beasts and brigands are ordinary creatures (no spawner: never saved), with the starter
       grounds' rule (owner 2026-12-03): only peaceful kinds and single starter-fair beasts within 350 m of Abeerdoom's gates.
   Nothing here is saved: the bards follow the clock, the criers' news is the session's, encounters are passing. ?roadlife=off leaves
   it all out. */
const RL = SF_ROADLIFE;
const RLG = { on: !/[?&#]roadlife=off\b/.test(location.search + location.hash), bards: [], criers: [], enc: [], rolled: new Map(), roads: {}, jobs: [], grid: null,
  news: [], bus: null, unsub: [], thinkAt: 0, hold: false /* tests: encounters never leave */, stats: { rolls: 0, encounters: 0, people: 0, beasts: 0, gone: 0, calls: 0, songs: 0, news: 0 } };
const RL_TOWNS = ['abeerdoom', 'mynoc', 'vespar', 'skara', 'moonglen', 'quay', 'southwatch'];
function rlTownName(id) { if (id === 'quay') return 'the Quay'; const s = SHRINES.find(o => o.id === id); return s ? s.n.replace(/ shrine$/, '') : id; }
const rlAbsH = () => RL.absHours(WS.clock.dayAt(GT), WS.clock.hourAt(GT));
/* a standable spot near a point, the same every time (a spiral, no randomness, no other actor considered) */
function rlSpotNear(x, y, rmax) {
  if (canStand({ kind: 'player' }, x, y) && !levelAt(Math.floor(x), Math.floor(y))) return { x, y };
  for (let k = 1; k <= 24; k++) { const r = rmax * k / 24, a = k * 2.39996; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (canStand({ kind: 'player' }, px, py) && !levelAt(Math.floor(px), Math.floor(py))) return { x: px, y: py }; }
  return null;
}
const rl2 = v => Math.round(v * 100) / 100;
/* a venue's spot: 'town:inn' (the town's inn or hall) or 'town:market' (beside the market's middle) */
function rlVenue(v) {
  const [town, kind] = v.split(':'); if (!SHRINES.some(s => s.id === town)) return null; const G = lifeTownGeo(town);
  const b = kind !== 'inn' && kind !== 'market' ? G.blds.find(o => o.role === kind) : null; if (kind !== 'inn' && kind !== 'market' && !b) return null;   // a named building of the town (its role)
  const c = b ? { x: b.cx, y: b.cy } : kind === 'inn' ? G.hall : { x: G.market.x + 3, y: G.market.y + 1.5 }; const p = c && rlSpotNear(c.x, c.y, b ? Math.max(1.5, Math.min(b.w, b.h) / 2 - .9) : kind === 'inn' ? Math.max(1.5, (G.hall.r || 2)) : 4);
  return p ? [rl2(p.x), rl2(p.y)] : null;
}
/* the crier's post: the other side of the market's middle */
function rlCrierSpot(town) { if (!SHRINES.some(s => s.id === town)) return null; const G = lifeTownGeo(town), p = rlSpotNear(G.market.x - 2.5, G.market.y + 1, 5); return p ? [rl2(p.x), rl2(p.y)] : null; }

/* ---------- the bards' roads: the game's own search (navTo's passable ground, doors open), string-pulled over standable ground ---------- */
function rlFree(o) {
  const pass = navPass(o), clear = navClear(pass, o);
  return (p, q) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 6)); for (let k = 0; k <= n; k++) if (!canStand({ kind: 'player' }, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
    return clear(Math.floor(p[0]), Math.floor(p[1]), Math.floor(q[0]), Math.floor(q[1])); };
}
function rlRoadSearch(A, B) {
  const o = { doors: true }, free = rlFree(o), pass = navPass(o), pad = 60;
  if (free(A, B)) return { done: true, road: [A, B] };
  const [sx, sy] = navSnap(Math.floor(A[0]), Math.floor(A[1])), [gx, gy] = navSnap(Math.floor(B[0]), Math.floor(B[1]));
  const S = SIM.newSearch({ sx, sy, gx, gy, passable: pass, canStep: navCanStep(o), cost: navCost, minCost: .7, maxNodes: 1500000, goalR: .5,
    bounds: [Math.max(0, Math.min(sx, gx) - pad), Math.max(0, Math.min(sy, gy) - pad), Math.min(W - 1, Math.max(sx, gx) + pad), Math.min(H - 1, Math.max(sy, gy) + pad)] });
  let pull = null;
  return { done: false, road: null, step(n, whole) {
    if (this.done) return;
    if (!pull) { const st = S.step(n); if (st === 'running') return; if (st !== 'found') { this.done = true; return; }
      const pts = [A].concat(S.path.slice(1, -1).map(([x, y]) => [x + .5, y + .5]), [B]); pull = { pts, road: [pts[0]], i: 0, j: pts.length - 1 }; if (!whole) return; }
    const p = pull, last = p.pts.length - 1;   // the string is pulled a few tries at a time: over a long road it is as much work as the search
    for (let k = whole ? Infinity : Math.max(1, n / 50); k > 0 && p.i < last; k--) { if (p.j > p.i + 1 && !free(p.pts[p.i], p.pts[p.j])) p.j--; else { p.road.push(p.pts[p.j]); p.i = p.j; p.j = last; } }
    if (p.i < last) return; this.done = true; this.road = p.road.map(([x, y]) => [rl2(x), rl2(y)]);
  } };
}
/* every bard's venues and roads; sync: search to the end now (the export), else a little each step (rlJobsTick) */
function rlPlan(sync) {
  const out = { venues: {}, roads: {} }, jobs = [];
  for (const b of RL.BARDS) for (const s of b.stops) if (!(s[0] in out.venues)) out.venues[s[0]] = rlVenue(s[0]);
  for (const b of RL.BARDS) {
    if (b.stops.some(s => !out.venues[s[0]])) continue;   // a town this world does not have
    b.stops.forEach((s, i) => { const A = out.venues[s[0]], B = out.venues[b.stops[(i + 1) % b.stops.length][0]], k = RL.roadKey(b, i), j = rlRoadSearch(A, B); j.key = k;
      if (j.done) out.roads[k] = j.road; else if (sync) { while (!j.done) j.step(1e6, true); if (j.road) out.roads[k] = j.road; } else jobs.push(j); });
  }
  return { plan: out, jobs };
}
const RL_SLICE = 3;   // ms a step: 20,000 tiles at once stopped a phone for seconds at a time in a new game's first half minute
function rlJobsTick() {
  if (!RLG.jobs.length) return; const j = RLG.jobs[0];
  if (NAV.until === Infinity) j.step(20000, true);   // stepped from outside the frame loop (tests, catching up): by count, so the same dice give the same day on any machine
  else { const end = performance.now() + RL_SLICE; do j.step(200); while (!j.done && performance.now() < end); }
  if (j.done) { RLG.jobs.shift(); if (j.road) RLG.roads[j.key] = j.road; }
}

/* ---------- the encounter grid ---------- */
function rlGrid() {
  const C = RL.ENC.cell, gw = Math.ceil(W / C), gh = Math.ceil(H / C), codes = new Array(gw * gh).fill(0);
  const towns = typeof wildsTowns === 'function' ? wildsTowns() : SHRINES.filter(s => s.id !== 'camp');
  const gates = typeof wildsStarterGates === 'function' ? wildsStarterGates() : [];
  const ok = (x, y) => { if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return false; if (levelAt(x, y) || VOID[y * W + x] || protAt(x, y)) return false;
    if (typeof STOREY_SEA !== 'undefined' && x >= STOREY_SEA.x0 && x <= STOREY_SEA.x1 && y >= STOREY_SEA.y0 && y <= STOREY_SEA.y1) return false;
    const z = zoneAt(x, y); if (z && (z.startsWith('site_') || z === 'camp' || z === 'abgrave')) return false; return canStand({ kind: 'player' }, x + .5, y + .5); };
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    let p = null; for (let k = 0; k < 25 && !p; k++) { const x = cx * C + Math.floor(C * ((k % 5) * 2 + 1) / 10), y = cy * C + Math.floor(C * (Math.floor(k / 5) * 2 + 1) / 10); if (ok(x, y)) p = [x + .5, y + .5]; }
    if (!p) continue;
    let d = 1e9; for (const t of towns) d = Math.min(d, Math.hypot(p[0] - t.x, p[1] - t.y));
    const rc = Math.floor(p[0] / ECO_CELL), rr = Math.floor(p[1] / ECO_CELL), reg = ECOS.regions.get('wild:crown' + rc + ',' + rr) || ECOS.regions.get('wild:' + rc + ',' + rr);
    const kind = reg && RL.KINDS.includes(reg.kind) ? reg.kind : 'plains';
    const starter = gates.some(g => Math.hypot(p[0] - g[0], p[1] - g[1]) < RL.ENC.starter);
    codes[cy * gw + cx] = RL.code(RL.bandOf(d), kind, starter);
  }
  return { w: gw, h: gh, cell: C, codes };
}

/* ---------- people of the road ---------- */
function rlPopulate(npc) {
  RLG.bards = []; RLG.criers = []; RLG.enc = []; RLG.rolled.clear(); RLG.news = []; if (!RLG.on) return;
  for (const t of RL_TOWNS) {
    const s = rlCrierSpot(t); if (!s) continue; const e = npc('crier', RL.CRIERS[t], s[0], s[1]); e.town = t; e.home = { x: s[0], y: s[1] }; e.rl = { crier: t, said: -1 }; npcArm(e); RLG.criers.push(e);
  }
  const { plan, jobs } = rlPlan(false); RLG.roads = plan.roads; RLG.jobs = jobs; RLG.venues = plan.venues;
  for (const b of RL.BARDS) {
    const v0 = plan.venues[b.stops[0][0]]; if (!v0 || b.stops.some(s => !plan.venues[s[0]])) continue;
    const e = npc('bard', b.name, v0[0], v0[1]); e.town = RL.townOfVenue(b.stops[0][0]); e.home = { x: v0[0], y: v0[1] }; e.rl = { bard: b, said: -1 }; npcArm(e); RLG.bards.push(e);
  }
  RLG.grid = rlGrid();
}
/* where a bard stands now (null: its road is still being searched; it stays where it is) */
function rlBardPos(b, h) {
  const at = RL.bardAt(b, h);
  if (at.phase === 'play') { const v = RLG.venues[at.venue]; return v ? { x: v[0], y: v[1], at } : null; }
  const road = RLG.roads[RL.roadKey(b, at.i)]; if (!road) return null; const p = RL.along(road, at.f); return p ? Object.assign(p, { at }) : null;
}
/* QA III #506: in earshot is distance alone (as the server's hears). sect is the 8-way facing, never a floor: an upper storey or a
   dungeon level is its own x, y, so it is already far away */
const rlHears = (e, r) => P && !P.ghost && !e.gone && Math.hypot(P.x - e.x, P.y - e.y) < r;
function rlBardTick(e, h, dt) {
  if (e.gone || e.npcDead || e.downed || e.hp <= 0) return; const b = e.rl.bard, p = rlBardPos(b, h); if (!p) return;
  const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
  if (d > 1e-3) { if (p.at.phase === 'road' && d < 6) updateFacing(e, dx, dy); else if (p.dx !== undefined && p.at.phase === 'road') updateFacing(e, p.dx, p.dy); e.x = p.x; e.y = p.y; }
  e.speed = p.at.phase === 'road' && d < 6 ? d / Math.max(dt, 1e-6) : 0; e.rl.phase = p.at.phase; e.rl.venue = p.at.venue; e.town = RL.townOfVenue(p.at.phase === 'road' ? p.at.next : p.at.venue);
  const k = Math.floor(GT / RL.BARD_EVERY);
  if (k !== e.rl.said && rlHears(e, 16)) { e.rl.said = k; say(e, RL.bardLine(b, p.at, GT, rlTownName), 4.5); RLG.stats.songs++; }
}
function rlCrierTick(e, h) {
  if (e.gone || e.npcDead || e.downed || e.hp <= 0) return; const k = Math.floor(GT / RL.CRY.every);
  if (k === e.rl.said || !rlHears(e, RL.CRY.hear)) return; e.rl.said = k;
  say(e, RL.crierLine(e.rl.crier, rlTownName, WS.clock.hourAt(GT), h, GT, RLG.news), 5.5); RLG.stats.calls++;
}
/* ---------- the news ---------- */
function rlNews(n) { n.t = rlAbsH(); if (!RL.newsOk(n)) return; RL.addNews(RLG.news, n); RLG.stats.news++; }
function rlNearTown(x, y) { let best = null, bd = 1e9; for (const s of SHRINES) if (RL_TOWNS.includes(s.id)) { const d = Math.hypot(x - s.x, y - s.y); if (d < bd) { bd = d; best = s.id; } } return best; }
/* the news comes off the world's event bus (src/world.js): a new bus (a new game or a load) is listened to afresh */
function rlListen() {
  if (!WS || RLG.bus === WS.bus) return; for (const u of RLG.unsub) try { u(); } catch (e) { } RLG.unsub = []; RLG.bus = WS.bus; const on = (k, f) => RLG.unsub.push(WS.bus.on(k, ev => { try { f(ev); } catch (err) { console.error(err); } }));
  on('CampCleared', ev => { const c = ECOS.camps.get(ev.camp); rlNews({ k: 'camp', camp: c && c.name ? c.name : 'A brigands\' camp' }); });
  on('ActorKilled', ev => { const d = ev.species && MON[ev.species]; if (!d || !d.boss) return; const L = levelOf(Math.floor(ev.x), Math.floor(ev.y)); rlNews({ k: 'boss', boss: d.n, place: L && L.name ? L.name.replace(/,? level \d+$/i, '').replace(/ \d+$/, '') : '' }); });
  on('CombatStarted', ev => { if (ev.detail && ev.detail.why === 'ambush') rlNews({ k: 'raid', road: 'Mynoc road' }); });
  /* a murder report: the actor is the victim who reports it (src/law.js) */
  on('MurderReported', ev => { const e = ev.actor && WS.reg.get(ev.actor); rlNews({ k: 'murder', victim: e && e === P ? P.name : e && e.name ? String(e.name).split(',')[0] : '', near: rlNearTown(ev.x || 0, ev.y || 0) }); });
  /* an expedition home from its dungeon (src/expeditions.js expEnd 'back from …') */
  on('ExpeditionEnded', ev => { const d = ev.detail || {}; if (!/^back from /.test(d.why || '')) return; const e = ev.actor && WS.reg.get(ev.actor);
    rlNews({ k: 'expedition', party: e && e.name ? String(e.name).split(',')[0] + ' and company' : 'A band of adventurers', place: d.why.slice(10) }); });
}

/* ---------- encounters ---------- */
function rlEncSpot(x, y, ang, r) {
  for (let k = 0; k < 12; k++) { const a = ang + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .45, rr = r[0] + (r[1] - r[0]) * ((k * 7) % 5) / 4, px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    const tx = Math.floor(px), ty = Math.floor(py); if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1 || levelAt(tx, ty) || protAt(tx, ty) || VOID[ty * W + tx]) continue;
    if (canStand({ kind: 'player' }, px, py)) return { x: px, y: py }; }
  return null;
}
/* the nearest town a passer-by can walk to (RL.nearestOnLand on RLG.lands, flooded a slice a step from rlTick): pilgrims who came in on
   the mainland north of Brackenwold were sent to its shrine across the strait (2026-12-14) */
const rlTownList = () => (typeof wildsTowns === 'function' ? wildsTowns() : SHRINES).map(s => [s.id, s.x, s.y, s]);
/* the game floods a quarter of the server's slice a step: a fresh tile costs a collision lookup here (navStatic), so 8,000 a step
   added ~1.5 ms to every step for the first twenty seconds (the v0.311 storeys smoke caught it); 2,000 is ~0.35 ms, done in about a minute */
const RL_LANDS_STEP_GAME = 2000;
function rlLandsTick() { if (!RLG.lands) RLG.lands = RL.lands(W, H, navStatic, rlTownList().map(t => [t[0], t[1] + .5, t[2] + 2.5])); if (!RLG.lands.done) RLG.lands.step(RL_LANDS_STEP_GAME); }
function rlNearestTown(x, y) { const T = RL.nearestOnLand(rlTownList(), x, y, RLG.lands); return T ? T[3] : null; }
function rlEncStart(r, cx, cy) {
  const isPeople = !!r.people, at = rlEncSpot(P.x, P.y, r.ang, isPeople ? RL.ENC.peopleR : RL.ENC.beastR); if (!at) return null;
  const town = rlNearestTown(at.x, at.y), E = { kind: r.kind, seed: r.seed, cell: [cx, cy], t0: GT, members: [], town: town ? town.id : null, shout: false };
  if (isPeople) {
    r.people.names.forEach((nm, i) => {
      const p = rlSpotNear(at.x + (i % 2 ? 1.2 : -1.2) * Math.ceil(i / 2), at.y + .9 * i, 3) || at;
      const e = addEnt({ roadId: 'road:' + r.seed + ':' + i, kind: 'npc', role: r.people.role, name: nm + ', ' + r.people.tag, x: p.x, y: p.y, sect: 0, home: { x: p.x, y: p.y } });
      e.rl = { enc: E, tag: r.people.tag, said: -1, i }; e.town = E.town; npcArm(e); E.members.push(e); RLG.stats.people++;   // npcArm: a townsperson's body, it can be hurt and dies as one (src/npcfight.js)
    });
    /* pilgrims and the pedlar head for the nearest town's shrine (pilgrims) or market; the lost traveller waits to be found */
    if (town) { const G = lifeTownGeo(town.id); E.goal = r.kind === 'pilgrims' ? { x: town.x + .5, y: town.y + 2.5 } : { x: G.market.x, y: G.market.y }; }
    E.walk = r.kind !== 'lost';
  } else {
    for (const [type, n] of r.beasts) { const d = MON[type]; if (!d) continue;
      for (let i = 0; i < n; i++) { const p = rlEncSpot(at.x, at.y, i * 1.3, [0, 2.6]) || at;
        const m = addEnt({ kind: 'mon', type, name: d.n, x: p.x, y: p.y, hp: d.hp, max: d.hp, state: 'idle', home: { x: at.x, y: at.y }, sect: 0, ward: 0 });
        m.rlEnc = E; E.members.push(m); RLG.stats.beasts++; } }
    const what = RL.encNews(r, Object.fromEntries(Object.keys(MON).map(k => [k, String(MON[k].n || k).toLowerCase()])));
    if (what) rlNews({ k: 'enc', what, near: rlNearTown(at.x, at.y) });
  }
  if (!E.members.length) return null;
  RLG.enc.push(E); RLG.stats.encounters++; return E;
}
function rlEncRoll() {
  if (!P || P.ghost || P.hp <= 0 || !RLG.grid) return; const tx = Math.floor(P.x), ty = Math.floor(P.y); if (levelAt(tx, ty) || protAt(tx, ty)) return;
  const [cx, cy] = RL.cellOf(P.x, P.y), code = RL.codeAt(RLG.grid, cx, cy); if (!code) return;
  const slot = Math.floor(GT / RL.ENC.slot), key = cx + ',' + cy; if (RLG.rolled.get(key) === slot) return; RLG.rolled.set(key, slot); RLG.stats.rolls++;
  if (RLG.rolled.size > 400) for (const [k, s] of RLG.rolled) if (s < slot) RLG.rolled.delete(k);
  if (RLG.enc.length >= 3) return;
  const r = RL.encRoll(code, cx, cy, slot); if (r) rlEncStart(r, cx, cy);
}
const rlSeen = e => P && Math.hypot(P.x - e.x, P.y - e.y) < 30;
function rlEncTick(E, dt) {
  const alive = E.members.filter(e => !e.gone && !e.dead && !e.npcDead && e.hp > 0); E.members = alive;
  const over = GT - E.t0 > RL.ENC.life, far = alive.every(e => !P || Math.hypot(P.x - e.x, P.y - e.y) > 90);
  if (!alive.length || (!RLG.hold && (over || far) && !alive.some(rlSeen) && !alive.some(e => e.target === P || e.state === 'stalk' || e.state === 'tele'))) {
    for (const e of alive) rmEnt(e); RLG.stats.gone++; return false;
  }
  const lead = alive[0];
  if (E.kind === 'bandits' && !E.shout && P && Math.hypot(P.x - lead.x, P.y - lead.y) < 12) { E.shout = true; say(lead, RL.pickOf(RL.BANDIT_LINES, E.seed), 3); }
  for (const e of alive) {
    if (e.kind !== 'npc') continue; if (e.downed) { if (e.nav) { e.nav = null; e.speed = 0; } continue; }   // knocked down: no walking on
    const near = P && !P.ghost && Math.hypot(P.x - e.x, P.y - e.y);
    if (E.kind === 'lost' && !E.walk && near < 6) { E.walk = true; if (E.town) { const G = lifeTownGeo(E.town); E.goal = { x: G.market.x, y: G.market.y }; } }
    const k = Math.floor(GT / RL.ENC.every) + e.rl.i * 3;
    if (near < RL.ENC.hear && k !== e.rl.said && (e.rl.i === 0 || k % 2)) { e.rl.said = k; const n = RLG.news[RLG.news.length - 1];
      say(e, RL.personLine(e.rl.tag, Math.floor(GT / RL.ENC.every), E.seed + e.rl.i, { town: rlTownName(E.town), rumour: n ? RL.newsLine(n, rlTownName).replace(/^Hear ye! /, '') : 'Wolves are thick this year, they say.' }), 4); }
    rlWalk(e, E);
  }
  return true;
}
/* a passer-by's walk to the shrine or market: on the navigator (navTo, its legs stepped by townTick through the civilian controller),
   not straight at the goal. 2026-12-14 (owner's report): walking straight with a 45° or 90° sidestep, pilgrims bound for Abeerdoom's
   shrine pressed against the cemetery's iron fence, and any wall, river or building between them and the goal held them for good.
   Struck, they stop for a moment (6 s); a walk that fails is tried again after RL_RETRY s, and after RL_TRIES failures they stand
   where they are (they leave once nobody sees them). */
const RL_RETRY = 8, RL_TRIES = 3, RL_DIRECT = 320;
function rlWalk(e, E) {
  const r = e.rl, hit = e.hitT && GT - e.hitT < 6;
  if (!E.walk || !E.goal || hit || r.tries >= RL_TRIES) { if (e.nav && e.nav.rl) { e.nav = null; e.speed = 0; } if (!e.nav) e.speed = 0; return; }
  const gx = E.goal.x + (r.i % 2 ? .9 : -.9) * r.i, gy = E.goal.y + .7 * r.i, n = e.nav;
  if (n && n.rl && n.state === 'moving' && n.goal.x === gx && n.goal.y === gy) return;   // under way (townTick steps it)
  if (n && n.rl && n.state === 'done' && n.goal.x === gx && n.goal.y === gy) { e.speed = 0; return; }   // there
  if (n && n.rl && n.state === 'failed') { r.tries = (r.tries || 0) + 1; r.why = n.reason; r.retryAt = GT + RL_RETRY; e.nav = null; RLG.stats.navFailed = (RLG.stats.navFailed || 0) + 1; }
  if (GT < (r.retryAt || 0)) { e.speed = 0; return; }
  /* within RL_DIRECT m one wide search in the background lane (the travel graph's moongates and ferries are no pilgrim's way into
     the town they can see); further, or if that fails, the travel graph */
  const LD = RLG.lands && RLG.lands.done ? RLG.lands : null, across = !!(LD && LD.of(e.x, e.y) && LD.of(gx, gy) && LD.of(e.x, e.y) !== LD.of(gx, gy));   // across water: no walk will do (2026-12-14)
  const far = Math.hypot(gx - e.x, gy - e.y) > RL_DIRECT || r.tries > 0 || across;
  navTo(e, gx, gy, far ? { speed: SF.WALK * .45, name: E.kind === 'pilgrims' ? 'shrine' : 'market' } : { direct: true, pad: 130, maxNodes: 300000, low: true, speed: SF.WALK * .45, name: E.kind === 'pilgrims' ? 'shrine' : 'market' }).rl = true;
}
/* one step of the whole: the roads' searches, the bards and criers, once a second the encounter roll and the news */
function rlTick(dt) {
  if (!RLG.on || !WS) return;
  rlJobsTick(); rlLandsTick(); const h = rlAbsH();
  for (const e of RLG.bards) rlBardTick(e, h, dt);
  for (const e of RLG.criers) rlCrierTick(e, h);
  RLG.enc = RLG.enc.filter(E => rlEncTick(E, dt));
  if (NPCD.dead.some(e => e.rl && e.rl.enc)) NPCD.dead = NPCD.dead.filter(e => !(e.rl && e.rl.enc));   // the road's passers-by do not come back
  if (GT >= RLG.thinkAt) { RLG.thinkAt = GT + 1; rlListen(); rlEncRoll(); }
}
/* talking to one of them (game.js talk) */
function rlTalk(n) {
  if (!n.rl || P.ghost) return false;
  if (n.rl.bard) { const p = rlBardPos(n.rl.bard, rlAbsH()); say(n, p && p.at.phase === 'road' ? `On my way to ${rlTownName(RL.townOfVenue(p.at.next))}. Find me there and I'll sing you something.` : RL.bardLine(n.rl.bard, p ? p.at : { phase: 'play', venue: n.rl.bard.stops[0][0] }, GT + RL.BARD_EVERY, rlTownName), 5); return true; }
  if (n.rl.crier) { const N = RLG.news[RLG.news.length - 1]; say(n, N ? RL.newsLine(N, rlTownName) : 'No news today, friend. All quiet in ' + rlTownName(n.rl.crier) + '.', 5); return true; }
  if (n.rl.enc) { const E = n.rl.enc, N = RLG.news[RLG.news.length - 1]; if (E.kind === 'lost' && !E.walk) E.walk = true;
    say(n, RL.personLine(n.rl.tag, Math.floor(GT / 3), E.seed + 'talk', { town: rlTownName(E.town), rumour: N ? RL.newsLine(N, rlTownName).replace(/^Hear ye! /, '') : 'Wolves are thick this year, they say.' }), 4.5); return true; }
  return false;
}
function rlDev() { return { bards: RLG.bards.map(e => ({ name: e.name, x: rl2(e.x), y: rl2(e.y), phase: e.rl.phase, venue: e.rl.venue })), criers: RLG.criers.length, roads: Object.keys(RLG.roads).length, jobs: RLG.jobs.length, enc: RLG.enc.map(E => ({ kind: E.kind, n: E.members.length, age: Math.round(GT - E.t0) })), news: RLG.news.slice(-5), stats: RLG.stats }; }
