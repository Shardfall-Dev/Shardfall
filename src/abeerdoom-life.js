/* ================= ABEERDOOM LIFE (urban masterplan Stage 5: citizens, shifts, porters, dock workers, market day) =================
   Abeerdoom had 62 named service NPCs standing at fixed posts and nobody else. This file adds the people of the city on top of
   town life (src/townlife.js), the way src/mynoc-people.js does for Mynoc: same schedules, needs, navigator, tiers, death and
   save; nothing new in the save format (townsfolk are keyed by actor id, an old save simply has no record for the new ones).
     · Citizens live in the plan's homes (AB.homes) and keep an activity graph, not a script: home → Exchange Square → East market →
       garden or Lyre Garden → inn → home. Every boundary is shifted by a seeded offset, so nobody changes act on a bell.
     · Porters run the cargo walk: Royal Docks → Customs House → King's Warehouse → Exchange Square market drop, and back.
       Dock workers keep the two quays, a netmender the fish hall, a gardener Crown Green, a scullion the castle kitchen, a groom the mews.
     · Eight patrol guards in day/night pairs at four sites (castle gate, Crown Bridge, East Gate, Exchange Square). The relief walks
       from the barracks (or the Watch House) and reaches the post as the old shift is due to leave: the shift change.
     · The fixed guards and every named service NPC stay exactly where they were. Abeerdoom is not in LIFE_TOWNS (adventurers and
       the cart merchant do not route through it); its geometry is registered in LIFE.towns here so the town-life machinery works.
     · Client-side only, like all offline town life. The server does not simulate these people yet; online they are absent rather
       than faked (docs/server/LIVING_WORLD.md). ?ablife=off leaves them out (comparison and the performance check). */

const ABL = { on: typeof location === 'undefined' || !/[?&#]ablife=off\b/.test(location.search + location.hash),
  people: [], guards: [], fixed: [], events: { hauls: 0, drops: 0, handovers: 0, strolls: 0, tended: 0, docked: 0 }, stock: { ware: 0, market: 0 } };

/* [name, profession, base point for the home (anchor key or [x, y]), work place key] */
const ABL_ROSTER = [
  ['Odrun, porter', 'porter', 'dock_ship', 'cargo'], ['Dunmar Hobday, porter', 'porter', 'dock_ship', 'cargo'], ['Marn Tolliver, porter', 'porter', 'warehouse_door', 'cargo'], ['Ketil, porter', 'porter', 'customs_door', 'cargo'],
  ['Brannock, docker', 'docker', 'dock_ship', 'quay'], ['Berrit Quayle, docker', 'docker', 'dock_ship', 'quay'], ['Lowell Rigger, docker', 'docker', 'warehouse_door', 'quay'], ['Joss Fenner, docker', 'docker', 'gull_inn', 'quay'],
  ['Halvard, docker', 'docker', 'east_quay', 'equay'], ['Pike Alder, docker', 'docker', 'east_quay', 'equay'], ['Ines Netter, netmender', 'netmender', 'east_quay', 'fishhall'],
  ['Wilmot Greenhand, gardener', 'gardener', 'green', 'green'], ['Agnes Pail, scullion', 'scullion', 'kitchen_door', 'kitchen'], ['Barnaby Strawe, groom', 'groom', 'gate_west', 'mews'],
  ['Cecily Fairweather', 'citizen', 'square', 'sq'], ['Dorian Ashlock', 'citizen', 'square', 'sq'], ['Eglantine Vo', 'citizen', [560, 1040], 'em'], ['Garrow Sparrow', 'citizen', [560, 1040], 'em'],
  ['Gwendal Prosser', 'citizen', [398, 925], 'lyre'], ['Hettie Brook', 'citizen', [398, 925], 'lyre'], ['Ulmer Larkspur', 'citizen', [580, 920], 'garden'], ['Jessamy Cole', 'citizen', [580, 920], 'garden'],
  ['Kit Wetherby', 'citizen', 'lute_inn', 'lyre'], ['Thessaly Dray', 'citizen', 'drawbridge_inn', 'sq'], ['Nessa Orchard', 'citizen', [532, 893], 'garden'], ['Ozias Penn', 'citizen', [532, 964], 'em'],
  ['Philippa Rowe', 'citizen', 'green', 'sq'], ['Perdita Hargrave', 'citizen', [520, 1000], 'em'],
  // masterplan Stage 6: the West Gate yard's grooms and travellers, the King's Mine's haulers (data rows; the places are 'wg' and 'mineyard')
  ['Corwin Marsh, groom', 'groom', 'gate_west', 'mews'], ['Isaura Wayfarer, traveller', 'traveller', 'gate_west', 'wg'], ['Leofric Roame, traveller', 'traveller', 'gate_west', 'wg'],
  ['Orrin Slate, hauler', 'hauler', 'mine_forge', 'mineyard'], ['Sigrid Pitt, hauler', 'hauler', 'mine_forge', 'mineyard'], ['Tamsin Coalby, hauler', 'hauler', 'mine_forge', 'mineyard'],
  // acceptance follow-up: 'locals' keep to one quarter all day (the East Market, Crown Road, the castle court, the east streets), so those views are never empty at noon
  ['Bryony Faulkes', 'local', [560, 1040], 'em'], ['Caspar Tillow', 'local', [575, 1062], 'em'], ['Maudlin Reed', 'local', [330, 990], 'court'],
  ['Alaric Venn', 'local', [330, 960], 'court'], ['Pippa Gage', 'local', [330, 1020], 'court'], ['Fenwick Oake', 'local', [450, 960], 'crown'], ['Linnet Ashby', 'local', [450, 1020], 'crown'],
  ['Hobart Quill', 'local', [526, 891], 'eastres'], ['Sybil Marrow', 'local', [528, 893], 'eastres'], ['Tarquin Bell', 'local', [450, 990], 'crown'] ];
/* the gate and mine wardens and the old fixed posts: standing guards that fight (masterplan Stage 6) */
const ABL_WARDENS = [['Gatewarden Cadoc', 304.6, 1110.3], ['Gatewarden Hesper', 304.6, 1114.7], ['Mine-warden Torvald', 588.4, 856.6], ['Mine-warden Ysolde', 594.4, 856.6]];
/* patrol sites: the post where the shift changes, the route between existing guard posts, where the off-shift rests */
const ABL_SITES = [
  { id: 'castle', n: 'castle gate', post: 'post_gate_n', rest: 'barracks', route: ['post_gate_n', 'green', [416.5, 990.5], 'post_crown_br'] },
  { id: 'crown', n: 'Crown Bridge', post: 'post_crown_br', rest: 'barracks', route: ['post_crown_br', [470, 990.5], [416.5, 990.5], 'post_draw_s'] },
  { id: 'east', n: 'East Gate', post: 'post_east_n', rest: 'eastward', route: ['post_east_n', [606.5, 990.5], 'post_east_s', [548.5, 990.5]] },
  { id: 'exchange', n: 'Exchange Square', post: 'post_square', rest: 'barracks', route: ['post_square', 'market_drop', [416.5, 1055.5], 'post_exchange_br', 'post_dock'] } ];
const ABL_GUARD_NAMES = [['Watchman Ulric', 'Watchwoman Aldith'], ['Watchman Osgood', 'Watchwoman Tilda'], ['Watchman Cormac', 'Watchwoman Isolde'], ['Watchman Perrin', 'Watchwoman Sabra']];   // [day, night] per site
const ABL_DAY = [6, 18];   // the day shift takes the post at 06:00, the night shift at 18:00 (each guard's own seeded offset on top)
Object.assign(LIFE_LINES, {
  stroll: ['Just looking.', 'Lovely day for the Exchange.', 'Have you tried the East market? Good bread.', 'The river looks fine in this light.', 'Mind the carts.'],
  haul: ['Crate for the Exchange.', 'Customs has stamped it, thank the Crown.', 'Heavy, this one.', 'Mind your back!'],
  dock: ['The tide is making.', 'Hold that line!', 'Busy quay today.'], tend: ['The roses want rain.', 'Crown Green looks grand today.', 'Lord Scottish likes the border straight.'],
  serve: ['Kettle is on.', 'Scrubbing, always scrubbing.', 'Stables first, then supper.'], rest: ['Off shift. Mind the door.'], patrol: ['All quiet.', 'Move along, friends. Nothing to see.']
});
const ablTo = (a, b) => ((b - a) % 24 + 24) % 24;
/* base schedules (validated with the others); a person's own copy is shifted by a seeded offset */
Object.assign(LIFE_SCHED, {
  citizen:   [[22.5, 6.5, 'sleep', 'bed'], [6.5, 7.5, 'home', 'home'], [7.5, 10, 'stroll', 'p0'], [10, 12, 'stroll', 'em'], [12, 13, 'eat', 'hall'], [13, 16.5, 'stroll', 'p1'], [16.5, 19, 'stroll', 'p2'], [19, 22.5, 'social', 'hall']],
  porter:    [[21, 5.5, 'sleep', 'bed'], [5.5, 6.5, 'home', 'home'], [6.5, 11.5, 'haul', 'cargo'], [11.5, 12.5, 'eat', 'hall'], [12.5, 17, 'haul', 'cargo'], [17, 20.5, 'social', 'hall'], [20.5, 21, 'home', 'home']],
  docker:    [[22, 6, 'sleep', 'bed'], [6, 7, 'home', 'home'], [7, 12, 'dock', 'work'], [12, 13, 'eat', 'hall'], [13, 17.5, 'dock', 'work'], [17.5, 21.25, 'social', 'hall'], [21.25, 22, 'home', 'home']],
  gardener:  [[20, 5, 'sleep', 'bed'], [5, 6, 'home', 'home'], [6, 12, 'tend', 'work'], [12, 13, 'eat', 'hall'], [13, 17.5, 'tend', 'work'], [17.5, 20, 'social', 'hall']],
  scullion:  [[21, 4.5, 'sleep', 'bed'], [4.5, 5.5, 'home', 'home'], [5.5, 12, 'serve', 'work'], [12, 13, 'eat', 'hall'], [13, 18, 'serve', 'work'], [18, 20.5, 'social', 'hall'], [20.5, 21, 'home', 'home']] });
LIFE_SCHED.local = [[22.5, 6.5, 'sleep', 'bed'], [6.5, 7.5, 'home', 'home'], [7.5, 13, 'stroll', 'loc'], [13, 14, 'eat', 'hall'], [14, 19, 'stroll', 'loc'], [19, 22.5, 'social', 'hall']];
LIFE_SCHED.lodger = [[22.5, 7, 'sleep', 'bed'], [7, 8, 'eat', 'inn'], [8, 12, 'stroll', 'p0'], [12, 13, 'eat', 'hall'], [13, 17, 'stroll', 'p1'], [17, 19, 'stroll', 'p2'], [19, 22.5, 'social', 'inn']];   // the King's Rest's guests (src/storeys.js storeyLodgers): breakfast and the evening in the inn, the night upstairs
LIFE_SCHED.netmender = LIFE_SCHED.docker; LIFE_SCHED.groom = LIFE_SCHED.gardener; LIFE_SCHED.hauler = LIFE_SCHED.docker;
LIFE_SCHED.traveller = LIFE_SCHED.citizen.map(([a, b, act, pl]) => [a, b, act, pl === 'sq' || pl === 'em' || pl === 'p0' ? 'wg' : pl]);
const ablShift = (sched, off) => sched.map(([a, b, act, pl]) => [((a + off) % 24 + 24) % 24, ((b + off) % 24 + 24) % 24, act, pl]);

/* ---------- places ---------- */
const ablAnchor = k => { if (Array.isArray(k)) return { x: k[0], y: k[1] }; const a = AB.anchors[k]; return a ? { x: a.x, y: a.y } : { x: AB_PLAN.shrine[0], y: AB_PLAN.shrine[1] }; };
const ABL_INNS = ['lute', 'drawbridge', 'gull', 'kingsrest', 'lantern'];
const ablInB = (x, y) => { for (const k in AB.b) { const b = AB.b[k]; if (x > b.x + .2 && x < b.x + b.w - .2 && y > b.y + .2 && y < b.y + b.h - .2) return true; } return false; };
const ablBanks = () => [AB.anchors.westbank_door, AB.anchors.eastbank_door].filter(Boolean);
function ablPlace(e, place) {
  const L = e.life; let c, r = 2;
  if (place === 'p0' || place === 'p1' || place === 'p2') place = L.var[place];   // the morning, afternoon and early evening choice of a citizen: nobody shares the whole day with the crowd
  if (place === 'loc') place = L.workKey;   // a local's own quarter
  switch (place) {
    case 'sq': c = ablAnchor('square'); c = { x: c.x + 1, y: c.y + 4 }; r = 7; break;
    case 'em': c = { x: 576, y: 1063 }; r = 9; break;
    case 'quay': c = { x: 332 + (e.id * 41) % 136, y: 1117.6 }; r = 1.3; break;   // east of the West Bridge gap (x 312 to 319 is the bridge's water)
    case 'equay': c = { x: 505 + (e.id * 29) % 75, y: 1117.6 }; r = 1.3; break;
    case 'wg': c = { x: 280, y: 1117 }; r = 3.4; break;   // the travellers' camp south of the West Road
    case 'mineyard': c = { x: 577, y: 856 }; r = 5.2; break;   // the ore stacks and carts of the forge yard
    case 'court': c = { x: 320, y: 990 }; r = 10; break;   // the castle courtyard, off the guards' route
    case 'crown': c = { x: 450, y: 990.5 }; r = 14; break;   // Crown Road east of King's Way
    case 'eastres': c = { x: 526, y: 891 }; r = 9; break;   // the east residential streets (between the house rows: the turned houses are deep)
    case 'eastrow': c = { x: 526, y: 964 }; r = 9; break;   // Lamplighter Street and the temple approach
    case 'garden': c = ablAnchor('gazebo'); r = 9; break;
    case 'lyre': c = { x: 398, y: 925.5 }; r = 7; break;
    case 'green': c = ablAnchor('green'); r = 6; break;
    case 'kitchen': { const d = ablAnchor('kitchen_door'); c = { x: d.x + 1.5, y: d.y + 1.5 }; r = 2.2; break; }
    case 'mews': { const b = AB.b.mews; c = { x: b.cx, y: b.y + b.h + 2.5 }; r = 3.2; break; }
    case 'fishhall': { const b = AB.b.fishhall; c = lifeOutside(b); r = 2.2; break; }
    case 'cargo': return ablAnchor('dock_ship');
    case 'bed': { const b = storeyBedFor(e); return b ? { x: b.x, y: b.y } : { x: L.home.x, y: L.home.y, b: L.home.b }; }   // asleep upstairs where the house has a storey (src/storeys.js), else at home as before
    case 'inn': { const b = (L.lodge && L.lodge.host) || AB.b[L.inns[0]]; return lifeSpot(e, { x: b.cx, y: b.cy }, Math.max(1, Math.min(b.w, b.h) / 2 - .9)); }   // a lodger's own inn
    case 'hall': {   // lunch and supper spread over the five inns; after nine they are indoors
      const day = WS && WS.clock.dayAt ? WS.clock.dayAt(GT) : 1, h = hourOfDay(), b = AB.b[L.inns[((e.id * 7 + day * 3) >>> 0) % L.inns.length]];   // one of the three inns nearest home: no walks across the city for lunch
      if (h >= 21 || h < 5) return lifeSpot(e, { x: b.cx, y: b.cy }, Math.max(1, Math.min(b.w, b.h) / 2 - .9));
      c = lifeOutside(b); r = 2.4; break; }
    case 'work': return ablPlace(e, L.workKey);
    default: return null;
  }
  for (let k = 0; k < 10; k++) {   // a free standable spot, out of every building, never at a bank threshold (the masterplan keeps those doors clear)
    const p = lifeSpot(e, c, r + k * .3, (L.sn || 0) + k);
    if (canStand({ kind: 'npc' }, p.x, p.y) && !ablInB(p.x, p.y) && !ablBanks().some(d => Math.hypot(d.x - p.x, d.y - p.y) < 3.6)) return p; }
  return { x: L.home.x, y: L.home.y, b: L.home.b };   // nothing free here just now: stay home rather than walk at an unreachable point
}
/* jurisdiction: the whole walled city (the box of AB_PLAN, and a little beyond its gates), never the unguarded cemetery. The old 60 m circle round the square left the
   West Gate, the King's Mine and the East Gate outside the law. slack = metres beyond the edge before a guard lets a runaway go. */
function ablJur(x, y, slack) {
  const [x0, y0, x1, y1] = AB_PLAN.box, k = 6 + (slack || 0);
  if (x < x0 - k || y < y0 - k || x > x1 + k || y > y1 + k) return false;
  return zoneAt(Math.floor(x), Math.floor(y)) !== 'abgrave';   // the cemetery is the unguarded zone: the watch stops at its fence
}
/* a straight dry line between two points: guards steer straight, so a call is answered only by those who can walk to the caller */
function ablClearLine(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / .8), npcT = { kind: 'npc' };
  for (let i = 1; i < n; i++) { const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; if (!canStand(npcT, x, y)) return false; }
  return true;
}
/* ---------- the town's geometry for town life (the centre, the inns, a patrol ring, the buildings) ---------- */
function ablGeo() {
  const blds = Object.values(AB.b).filter(b => b.id !== 'ab_wall' && Number.isFinite(b.cx)), c = ablAnchor('square'), lute = AB.b.lute;
  const G = { id: 'abeerdoom', blds, homes: AB.homes.map(h => h.B), center: { x: c.x, y: c.y },
    hall: lute ? { x: lute.cx, y: lute.cy, b: lute, r: 2 } : { x: c.x, y: c.y + 3, r: 3 }, market: { x: c.x, y: c.y + 4, r: 8 }, guards: [], patrol: [], jur: ablJur };
  G.patrol = [G.center].concat(ABL_SITES[0].route.map(ablAnchor));
  return G;
}

/* ---------- population ---------- */
function ablPopulate(npc) {
  ABL.people.length = 0; ABL.guards.length = 0; ABL.stock.ware = 3; ABL.stock.market = 0; if (!ABL.on || !AB.built || !AB.homes.length) return;
  LIFE.towns.abeerdoom = ablGeo(); LIFE.stock.abeerdoom = LIFE.stock.abeerdoom || {};
  const used = new Set(), homeNear = base => {   // the nearest unused home to where the person's day is
    const p = ablAnchor(base); let best = null, bd = 1e9; for (const h of AB.homes) { if (used.has(h) || !Number.isFinite(h.B.cx)) continue; const d = Math.hypot(h.B.cx - p.x, h.B.cy - p.y); if (d < bd) { bd = d; best = h; } }
    if (!best) best = AB.homes[used.size % AB.homes.length]; used.add(best); return best.B; };
  let i = 0;
  for (const [name, prof, base, workKey] of ABL_ROSTER) {
    const hb = homeNear(base), p = { x: hb.cx - .6, y: hb.cy - .3, b: hb }; if (!canStand({ kind: 'npc' }, p.x, p.y)) { p.x = hb.cx; p.y = hb.cy; }
    const e = npc('resident', name, p.x, p.y); e.town = 'abeerdoom'; lifeAdopt(e, prof, 'abeerdoom', p, { x: p.x, y: p.y });
    const L = e.life, seed = (e.id * 2654435761 >>> 0) / 4294967296, off = (seed - .5) * .9;   // ±27 game minutes
    L.sched = ablShift(LIFE_SCHED[prof], off); L.workKey = workKey; L.sn = 0; L.leg = 0;
    const near = (x, y) => Math.hypot(x - hb.cx, y - hb.cy);   // afternoon stops and inns near home: long cross-city searches are slow and nobody strolls two blocks of river away for an hour
    L.inns = ABL_INNS.slice().sort((a, b) => near(AB.b[a].cx, AB.b[a].cy) - near(AB.b[b].cx, AB.b[b].cy)).slice(0, 3);
    const spots = [['garden', 570, 914], ['lyre', 398, 925], ['sq', 415, 1051], ['em', 576, 1063]].sort((a, b) => near(a[1], a[2]) - near(b[1], b[2])).map(a => a[0]).slice(0, 3);
    const p1 = spots[(i + (e.id % 3)) % spots.length], ok = spots.filter(x => !(x === 'lyre' && p1 === 'garden') && !(x === 'garden' && p1 === 'lyre'));   // no walk from the Lyre Garden to the Gazebo Garden: the navigator finds no way round the river between them
    L.var = { p1, p2: ok[(i + 1 + (e.id % 2)) % ok.length], p0: ['sq', p1, 'em'][(i + (e.id >> 1)) % 3] };   // p0: the morning stroll (7:30 to 10:00): a third each on the square, the East market and their afternoon spot, so a new character at 09:00 meets a few people, not all of them (only places the day already walks between: other spots exposed navigator dead ends)
    L.work = prof === 'citizen' || prof === 'porter' ? ablAnchor(workKey === 'cargo' ? 'dock_ship' : 'square') : null;
    ABL.people.push(e); i++; }
  // standing guards: the seventeen named posts keep their names and places but now fight; four wardens are new (West Gate, Mine Road)
  ABL.fixed.length = 0;
  const hold = e => { e.life = { prof: 'guard', town: 'abeerdoom', post: { x: e.x, y: e.y }, fixed: true, watch: true, wp: 0, needs: SIM.newNeeds(), mem: SIM.newMemory(8), mind: {}, goal: null, thinkAt: 0, doing: 'guard' }; e.home = { x: e.x, y: e.y }; LIFE.npcs.push(e); ABL.fixed.push(e); };
  for (const e of ents) if (e.kind === 'npc' && e.role === 'guard' && e.town === 'abeerdoom' && !e.life) hold(e);
  for (const [name, x, y] of ABL_WARDENS) hold(Object.assign(npc('guard', name, x, y), { town: 'abeerdoom' }));
  for (const e of ABL.people) { const L = e.life; if (!L.work) { const q = ablPlace(e, L.workKey); L.work = q || { x: e.x, y: e.y }; } }
  ABL_SITES.forEach((S, si) => ABL_GUARD_NAMES[si].forEach((name, k) => {
    const rb = AB.b[S.rest], p = ablAnchor(S.post), e = npc('guard', name, rb ? rb.cx : p.x, rb ? rb.cy : p.y); e.town = 'abeerdoom';
    const off = (((e.id * 2654435761 >>> 0) / 4294967296) - .5) * .5;
    e.life = { prof: 'guard', town: 'abeerdoom', post: p, site: S, shift: k, off, watch: false, wp: e.id % S.route.length, needs: SIM.newNeeds(), mem: SIM.newMemory(8), mind: {}, goal: null, thinkAt: 0, st: 'off', doing: 'rest' };
    e.home = { x: e.x, y: e.y }; LIFE.npcs.push(e); ABL.guards.push(e); }));
}
/* is this guard's shift due to be at the post now? the relief sets out a little early so it arrives as the old shift is due off */
function ablOnShift(L, h) { const start = ABL_DAY[L.shift] + L.off - .12; return ablTo(start, h) < 12; }
function ablRestSpot(e) { const b = AB.b[e.life.site.rest]; return b ? lifeSpot(e, { x: b.cx, y: b.cy }, Math.max(1, Math.min(b.w, b.h) / 2 - .9)) : ablAnchor(e.life.site.post); }
function ablResume(e) {
  const L = e.life, on = ablOnShift(L, hourOfDay()), S = L.site; L.goal = null; e.nav = null;
  if (on) { const rt = S.route, p = ablAnchor(rt[L.wp % rt.length]); L.st = 'on'; lifeTeleport(e, p); } else { L.st = 'off'; lifeTeleport(e, ablRestSpot(e)); }
}
function ablGuardThink(e) {
  if (recGuardSeek(e)) return true;   // a hurt guard sees the healer between fights (src/recovery.js)
  if (e.life.fixed) {   // a standing post: back to it after a fight, otherwise on watch (the shift guards patrol, these hold)
    const L = e.life; L.doing = 'guard'; if (Math.hypot(L.post.x - e.x, L.post.y - e.y) > 1.3) { if (!L.goal || L.goal.act !== 'post') { L.goal = { act: 'post', x: L.post.x, y: L.post.y }; L.mind.why = 'back to the post'; lifeGo(e, L.goal); } else if (!e.nav || e.nav.state !== 'moving') lifeGo(e, L.goal); } else L.goal = null;
    return true; }
  const L = e.life, S = L.site, h = hourOfDay(), on = ablOnShift(L, h), night = lifeNight(), rt = S.route;
  const go = (act, p, why) => { L.goal = { act, x: p.x, y: p.y, wait: 0 }; L.mind.why = why; lifeGo(e, L.goal); };
  if (L.st === 'off') {
    if (on) { L.st = 'out'; go('relieve', ablAnchor(S.post), 'relieving the watch at the ' + S.n); return true; }
    if (!L.goal || L.goal.act !== 'rest') go('rest', ablRestSpot(e), 'off shift'); else if (!e.nav || e.nav.state !== 'moving') L.doing = 'rest'; return true; }
  if (L.st === 'out') {
    const p = ablAnchor(S.post);
    if (Math.hypot(p.x - e.x, p.y - e.y) < 1.6) { L.st = 'on'; L.goal = null; L.arrived = GT; return true; }
    if (!e.nav || e.nav.state !== 'moving') lifeGo(e, L.goal); return true; }
  if (L.st === 'back') {
    const r = ablRestSpot(e); if (!L.goal || L.goal.act !== 'return') { go('return', r, 'off shift: back to the ' + (S.rest === 'eastward' ? 'Watch House' : 'barracks')); return true; }
    if (Math.hypot(L.goal.x - e.x, L.goal.y - e.y) < 1.6) { L.st = 'off'; L.goal = null; } else if (!e.nav || e.nav.state !== 'moving') lifeGo(e, L.goal); return true; }
  // the old shift waits at the post for the relief, hands over ("All quiet.") and goes; the relief stands a few seconds before it walks
  if (!on) {
    if (!L.offAt) L.offAt = GT; const p = ablAnchor(S.post), atPost = Math.hypot(p.x - e.x, p.y - e.y) < 2.6;
    const rel = ABL.guards.find(o => o !== e && o.life.site === S && o.life.st === 'on' && ablOnShift(o.life, h) && Math.hypot(o.x - e.x, o.y - e.y) < 5);
    if (rel && atPost) { ABL.events.handovers++; simEmit('ShiftChanged', { actor: aidOf(e), crew: 'guard', place: S.n, x: e.x, y: e.y }); if (P && dist(e, P) < 16) { say(rel, 'Post is mine. Go and rest.'); say(e, 'All quiet at the ' + S.n + '.'); } L.st = 'back'; L.goal = null; L.offAt = 0; e.nav = null; return true; }
    if (GT - L.offAt > 150) { L.st = 'back'; L.goal = null; L.offAt = 0; e.nav = null; return true; }
    if (!atPost) { if (!L.goal || L.goal.act !== 'hold') go('hold', p, 'waiting for the relief at the ' + S.n); else if (!e.nav || e.nav.state !== 'moving') lifeGo(e, L.goal); } else { L.doing = 'patrol'; L.goal = L.goal && L.goal.act === 'hold' ? L.goal : { act: 'hold', x: p.x, y: p.y }; }
    return true; }
  L.offAt = 0; if (L.arrived && GT - L.arrived < 8) { L.doing = 'patrol'; return true; }
  if (!L.goal || L.goal.act === 'return' || L.goal.act === 'relieve' || L.goal.act === 'rest' || L.goal.act === 'hold') { const p = ablAnchor(rt[L.wp % rt.length]); go('patrol', p, 'patrolling the ' + S.n + ' (' + (L.wp % rt.length + 1) + '/' + rt.length + ')'); return true; }
  const there = Math.hypot(L.goal.x - e.x, L.goal.y - e.y) < 1.5;
  if (there) { L.doing = 'patrol'; if (!L.goal.wait) L.goal.wait = GT + (night ? 11 : 6) + (e.id % 5) * 1.5; if (GT > L.goal.wait) { L.wp++; go('patrol', ablAnchor(rt[L.wp % rt.length]), 'patrolling the ' + S.n + ' (' + (L.wp % rt.length + 1) + '/' + rt.length + ')'); } }
  else if (!e.nav || e.nav.state !== 'moving') lifeGo(e, L.goal);
  const th = lifeDanger(e, 10); if (th && !L.mem.knows('saw', aidOf(th))) L.mem.note(GT, 'saw', aidOf(th), { x: Math.round(th.x), y: Math.round(th.y) });
  return true;
}

/* ---------- acts, once there (lifeDo calls this for Abeerdoom people; true = handled) ---------- */
const ABL_LEGS = ['dock_ship', 'customs_door', 'warehouse_door', 'market_drop'];
function ablDo(e, g, dt) {
  const L = e.life; if (!L.sched) return false; const near = P && dist(e, P) < 16;
  const move = () => { const p = ablPlace(e, g.place === 'work' ? L.workKey : g.place); if (p) { g.x = p.x; g.y = p.y; lifeGo(e, g); } };
  switch (g.act) {
    case 'stroll': case 'dock': case 'tend': case 'serve': {
      if (!g.at) { g.at = GT; g.dwell = (g.act === 'stroll' ? 14 : 22) + (e.id % 9) * 2; if (near && GT > (L.sayAt || 0) && (e.id + Math.floor(GT)) % 3 === 0) { L.sayAt = GT + 40; say(e, pick(LIFE_LINES[g.act])); } }
      if (g.act !== 'stroll' && GT > (L.strokeAt || 0)) { L.strokeAt = GT + 5 + (e.id % 4); e.lunge = .001; ABL.events[g.act === 'dock' ? 'docked' : 'tended']++; }
      if (GT - g.at > g.dwell) { g.at = 0; L.sn = (L.sn || 0) + 1; if (g.act === 'stroll') ABL.events.strolls++; move(); }
      return true; }
    case 'haul': {
      const leg = ABL_LEGS[L.leg % ABL_LEGS.length];
      if (L.legAt === undefined || L.legFor !== L.leg) { L.legFor = L.leg; L.legAt = GT; // arrived at this leg: do its work
        if (leg === 'dock_ship') { L.crate = 1; } else if (leg === 'warehouse_door') { ABL.stock.ware += L.crate ? 1 : 0; L.crate = ABL.stock.ware > 1 ? 1 : 0; if (L.crate) ABL.stock.ware--; LIFE.stock.abeerdoom.ware = ABL.stock.ware; ABL.events.hauls++; simEmit('ItemTransferred', { actor: aidOf(e), item: 'crate', qty: 1, detail: { to: 'King’s Warehouse' } }); }
        else if (leg === 'market_drop') { if (L.crate) { ABL.stock.market++; ABL.events.drops++; L.crate = 0; simEmit('ItemTransferred', { actor: aidOf(e), item: 'crate', qty: 1, detail: { to: 'Exchange Square market drop' } }); if (near && GT > (L.sayAt || 0)) { L.sayAt = GT + 30; say(e, pick(LIFE_LINES.haul)); } } } }
      if (GT - L.legAt > 4 + (e.id % 4)) { L.leg = (L.leg + 1) % ABL_LEGS.length; L.legAt = undefined; const p = lifeSpot(e, ablAnchor(ABL_LEGS[L.leg]), 1.2); g.x = p.x; g.y = p.y; lifeGo(e, g); }
      return true; }
  }
  return false;
}
function ablTalk(n) {   // citizens answer by what they are doing (lifeTalk's default does the rest); the porter and the guard have a word of their own
  const L = n.life; if (!L || L.town !== 'abeerdoom') return false;
  if (L.prof === 'guard' && L.site) { say(n, L.st === 'on' ? pick(['Keep to the road, friend. The ' + L.site.n + ' is quiet.', 'Court sits from nine bells to six.']) : 'Off shift. Ask the watch at the gate.'); return true; }
  return false;
}
function ablDev() {
  const by = {}; for (const e of ABL.people) { const k = e.life.doing || 'idle'; by[k] = (by[k] || 0) + 1; }
  const gs = {}; for (const e of ABL.guards) gs[e.life.st] = (gs[e.life.st] || 0) + 1;
  return ABL.on ? `abeerdoom life: ${ABL.people.length} citizens (${Object.entries(by).map(([k, v]) => k + ' ' + v).join(', ')}) · ${ABL.guards.length} patrol guards (${Object.entries(gs).map(([k, v]) => k + ' ' + v).join(', ')}) · hauls ${ABL.events.hauls}, drops ${ABL.events.drops}, shift changes ${ABL.events.handovers}` : 'abeerdoom life: off';
}
