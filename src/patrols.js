/* ================= CAMP PATROLS ON THE ROADS (Living World phase 7, step 2, v0.53; master spec §16, §22, §25, §29 G) =================
   Camps already sent short sorties (phase 3): an orc pair 45 m down its trail, wolves 30 to 60 m from the den, bandits to watch the
   road. This step makes them reach the roads and the hunting grounds, and settles fights between creatures far from the player:
     · Orc patrols (Kragmaw Camp) walk down their trail to the nearest road and follow it for a stretch, a waypoint every
       SIM.PATROL_CFG.spacing metres (SIM.patrolRoute), never into a town's jurisdiction or water, look around at the far end, and
       walk the same road back. Whatever hostile they meet on the way (an adventurer, a traveller, you, wildlife) they fight with
       their own decisions (src/ecology.js); the survivors go back to the camp.
     · The undead of the Ashen Barrows walk the road from their graves at night (§22 "graveyard disturbance") and turn back at dawn.
     · Wolf packs (Greywolf Den) travel to real hunting grounds: the prey spawners 60 to 160 m from the den, best stocked first
       (SIM.huntGrounds / SIM.pickGround). There they may hunt (a pack on any other trip does not), and they go home afterwards.
     · Distant fights (§25 tier C): a fight between creatures only, everyone in it beyond tier B of the player, is settled at once by
       SIM.resolveEncounter from the creatures' own profiles (accuracy, defence, damage, armour, speed, retreat rule) instead of being
       stepped blow by blow off screen. The dead die through killMon (one corpse, one loot roll, camp and spawner counts, a predator
       feeds), the rest keep the health they had left. Nothing involving you, a pet, the hireling, a townsperson, an adventurer, a
       raid or a quest creature is ever settled this way, and nothing within tier B (so nothing on screen).
   Not saved: a patrol in progress is called off by a reload, like a raid; members far from home walk back (src/ecology.js
   ecoRestore). ?patrol=off restores the phase 3 sorties and steps every fight. */

const PATROL = { on: !/[?&#]patrol=off\b/.test(location.search + location.hash), cfg: SIM.PATROL_CFG, roads: null, grounds: new Map(),
  stats: { patrols: 0, haunts: 0, hunts: 0, lurks: 0, trips: {}, completed: 0, fought: 0, fallen: 0, skipped: 0, noRoute: 0 },
  enc: { at: 0, settled: 0, dead: 0, fled: 0, secs: 0, aborted: 0, last: null } };
const PATROL_ALONG = { patrol: 120, haunt: 80 };   // metres along the road per kind of trip
/* the trips and the settled fights draw from their own seeded stream (SIM.stream), so adding them shifts no other system's dice */
const patR = () => (PATROL.rng || (PATROL.rng = SIM.stream(WS ? WS.seed : 1, 'patrols')))();
const patLive = m => !!m && !m.gone && !m.dead && m.hp > 0;

/* ---------- roads ---------- */
function patRoads() { if (!PATROL.roads) PATROL.roads = Object.entries(ANN.roads || {}).map(([k, v]) => ({ k, pts: SIM.densify(v, 4) })).filter(r => r.pts.length > 1); return PATROL.roads; }
function patBlocked(x, y) { const tx = Math.floor(x), ty = Math.floor(y), t = tAt(tx, ty); return protAt(tx, ty) || !!BLK[t] || t === T.WA; }
/* the route for one trip from camp c: the road nearest the trail end, a random direction; the waypoints snapped to walkable ground */
function patRoute(c, kind, along, dir) {   // dir: +1 / -1 down the road (the server's export asks for both, src/online.js); left out, a coin toss
  const s = c.site, j = s && s.join ? { x: s.join[0] + .5, y: s.join[1] + .5 } : null; if (!j) return null;
  let best = null, bd = Infinity; for (const r of patRoads()) for (const p of r.pts) { const d = Math.hypot(p[0] - j.x, p[1] - j.y); if (d < bd) { bd = d; best = r; } }
  if (!best) return null;
  const rt = SIM.patrolRoute(best.pts, j, along || PATROL_ALONG[kind] || 100, dir || (patR() < .5 ? -1 : 1), patBlocked, PATROL.cfg); if (!rt) return null;
  const pts = []; for (const p of rt.pts) { const sp = navSnap(Math.floor(p.x), Math.floor(p.y), 4), q = { x: sp[0] + .5, y: sp[1] + .5 }; if (!patBlocked(q.x, q.y) && canStand({ kind: 'mon' }, q.x, q.y)) pts.push(q); }
  return pts.length > 1 ? { road: best.k, pts, dir: rt.dir } : null;
}
/* a den's hunting grounds, worked out once per session from the prey spawners (their stock is read fresh at each pick) */
function patGround(c, m) {
  let g = PATROL.grounds.get(c.id); const prey = ecoP(m.type).prey || [];
  if (!g) { g = SIM.huntGrounds(c, SPAWNS.filter(s => !s.camp && prey.includes(s.type)).map(s => ({ x: s.x, y: s.y, n: s.n, type: s.type, ref: s })), prey, PATROL.cfg); PATROL.grounds.set(c.id, g); }
  if (!g.length) return null;
  const live = g.map(o => Object.assign({}, o, { n: (SPAWNS.find(s => s.x === o.x && s.y === o.y) || { n: 0 }).n })), pick = SIM.pickGround(live, patR());
  for (let k = 0; k < 6; k++) { const x = pick.x + (patR() - .5) * 12, y = pick.y + (patR() - .5) * 12; if (!patBlocked(x, y) && canStand({ kind: 'mon' }, x, y)) return { x, y, n: pick.n }; }
  return null;
}

/* ---------- planning (src/ecology.js ecoCampTick asks this when a camp sends a sortie): true when this file took the trip ---------- */
function patPlan(c, so, L, grp) {
  if (!PATROL.on) return false;
  if (so.night && !ecoNight()) return true;   // the dead walk only at night: no trip now, and no daytime stand-in either
  let s = null;
  const trip = SIM.ROADTRIP[L.type];   // v0.92: road trips by species (lizardmen patrol, bandits lurk by the road)
  if (so.kind === 'patrol' || so.kind === 'haunt' || (so.kind === 'scout' && trip && trip.kind === 'lurk')) {
    const kind = so.kind === 'scout' ? 'lurk' : so.kind;
    const rt = patRoute(c, kind, trip && trip.along); if (!rt) { PATROL.stats.noRoute++; return so.kind === 'haunt'; }   // no road: an orc camp keeps its old short patrol, bandits their old scouting
    s = { kind, route: rt.pts, road: rt.road, i: 0, legAt: GT, phase: 'out', wait: kind === 'lurk' ? trip.wait || 60 : so.wait || 12, camp: c, gx: rt.pts[rt.pts.length - 1].x, gy: rt.pts[rt.pts.length - 1].y };
    PATROL.stats[kind === 'haunt' ? 'haunts' : kind === 'lurk' ? 'lurks' : 'patrols']++; if (L.type !== 'orc' && kind === 'patrol') PATROL.stats.trips[L.type] = (PATROL.stats.trips[L.type] || 0) + 1;
  } else if (so.kind === 'hunt') {
    const g = patGround(c, L); if (!g) return false;
    s = { kind: 'hunt', ground: true, route: [{ x: g.x, y: g.y }], i: 0, legAt: GT, phase: 'out', wait: so.wait || 45, camp: c, gx: g.x, gy: g.y };
    PATROL.stats.hunts++;
  } else return false;
  L.sortie = s; c.sortie = L; ECOS.sorties++; for (const o of grp) if (o !== L) o.leader = L;
  simEmit('CombatStarted', { actor: aidOf(L), x: L.x, y: L.y, detail: { why: s.kind === 'hunt' ? 'hunting trip' : s.kind === 'haunt' ? 'the dead walk the road' : s.kind === 'lurk' ? 'lying in wait by the ' + s.road + ' road' : 'patrol on the ' + s.road + ' road', party: grp.map(aidOf), waypoints: s.route.length } });
  return true;
}
/* may a creature on a trip hunt prey? only a pack at its hunting ground (or within 30 m of it) */
function patMayHunt(m) { const L = m.sortie ? m : m.leader && m.leader.sortie ? m.leader : null; if (!L) return true; const s = L.sortie; return !!s.ground && (s.phase === 'wait' || (s.phase === 'out' && Math.hypot(L.x - s.gx, L.y - s.gy) < 30)); }

/* ---------- each step of a trip with a route (src/ecology.js ecoSortieStep hands over) ---------- */
function patSortieStep(m, dt) {
  const s = m.sortie, d = MON[m.type];
  if (s.kind === 'haunt' && !ecoNight() && s.phase !== 'back') patBack(m, s);   // dawn: the dead turn for their graves
  if (s.phase === 'out' || s.phase === 'back') {
    const list = s.phase === 'out' ? s.route : s.back, g = list[s.i];
    if (!g) { if (s.phase === 'out') { s.phase = 'wait'; s.until = GT + s.wait; m.nav = null; m.act = patWaitAct(s); if (s.kind === 'lurk') for (const o of ecoFollowers(m).concat([m])) o.hidden = true; return; } return patHome(m, dt); }   // v0.92: bandits hide beside the road
    if (Math.hypot(g.x - m.x, g.y - m.y) < 3) { s.i++; s.legAt = GT; m.nav = null; return; }
    if (GT - s.legAt > PATROL.cfg.legTime) { s.i++; s.legAt = GT; m.nav = null; PATROL.stats.skipped++; return; }   // a waypoint it cannot reach never strands the patrol
    if (!m.nav || m.nav.goal.name !== 'wp' + s.phase + s.i || m.nav.state === 'done' || (m.nav.state === 'failed' && GT > (m.navRetry || 0))) {
      if (m.nav && m.nav.state === 'failed') m.navRetry = GT + 3; ecoNav(m, g.x, g.y, { doors: false, avoidProt: true, speed: d.speed * .55, name: 'wp' + s.phase + s.i }); }
    if (m.nav && m.nav.state === 'moving') navStep(m, dt);
    m.act = s.kind + (s.phase === 'out' ? ' (out)' : ' (home)'); m.anchor = { x: m.x, y: m.y }; return;
  }
  if (s.phase === 'wait') { m.act = patWaitAct(s); if (GT > s.until) patBack(m, s); return; }
  if (s.phase === 'home') return patHome(m, dt);
}
const patWaitAct = s => s.kind === 'hunt' ? 'on the hunting ground' : s.kind === 'haunt' ? 'haunting the road' : s.kind === 'lurk' ? 'lying in wait by the road' : 'looking around';
function patBack(m, s) { const from = s.phase === 'wait' ? s.route.length - 1 : s.i; s.back = s.route.slice(0, Math.max(0, from)).reverse(); s.phase = 'back'; s.i = 0; s.legAt = GT; m.nav = null; for (const o of ecoFollowers(m).concat([m])) o.hidden = false; }
/* the last stretch: off the road and up the trail to its home spot, in legs */
function patHome(m, dt) {
  const s = m.sortie, d = MON[m.type]; s.phase = 'home'; const hd = Math.hypot(m.x - m.home.x, m.y - m.home.y);
  if (hd < 3 || GT - s.legAt > PATROL.cfg.legTime * 2) { PATROL.stats.completed++; s.done = true; return ecoSortieEnd(m); }
  if (!m.nav || m.nav.goal.name !== 'home' || m.nav.state === 'done' || (m.nav.state === 'failed' && GT > (m.navRetry || 0))) { if (m.nav && m.nav.state === 'failed') m.navRetry = GT + 3; ecoNav(m, m.home.x, m.home.y, { doors: false, avoidProt: true, speed: d.speed * .55, name: 'home' }); }
  if (m.nav && m.nav.state === 'moving') navStep(m, dt); m.act = s.kind + ' (home)'; m.anchor = { x: m.x, y: m.y };
}
/* a trip ends (src/ecology.js ecoSortieEnd tells us): counted as done, fought or fallen */
function patEnded(m, s) { if (!s.route || s.done) return; if (m.dead || m.hp <= 0) PATROL.stats.fallen++; else if (m.target) PATROL.stats.fought++; }

/* ---------- distant fights between creatures, settled without stepping them (§25 tier C) ---------- */
const PAT_FIGHT = { chase: 1, tele: 1, strike: 1, rec: 1 };
function patEncTick() {
  if (!PATROL.on || typeof TIER === 'undefined' || !TIER.on || !P || GT < PATROL.enc.at) return; PATROL.enc.at = GT + PATROL.cfg.encEvery;
  const far = TIER.radii.b + SIM.TIER.hyst, seen = new Set(); let n = 0;
  for (const m of ents) {
    if (n >= PATROL.cfg.encMax) break;
    if (m.kind !== 'mon' || seen.has(m) || !patLive(m) || GT - (m.patSettled ?? -99) < 15 /* just settled (a draw): not again at once, even if the one that broke away found nowhere to go */ || !PAT_FIGHT[m.state] || !m.target || m.target.kind !== 'mon' || !patLive(m.target)) continue;
    if (Math.hypot(m.x - P.x, m.y - P.y) <= far) continue;
    const g = patGather(m, far); for (const o of g ? g.list : [m]) seen.add(o);
    if (!g) { PATROL.enc.aborted++; continue; }
    patSettle(m, g); n++;
  }
  if (typeof ADV !== 'undefined' && ADV.on) for (const e of ADV.list) { if (n >= PATROL.cfg.encMax) break; if (seen.has(e)) continue; const g = patGatherAdv(e, far, seen); if (!g) continue; patSettleAdv(e, g); n++; }   // v0.92: an adventurer's fight far away
}
/* everyone in the fight: who strikes whom (and who runs from whom) within cfg.encGroup of the first. null if the fight is not
   ours to settle: a member near the player, or anyone not a free creature in it or around it */
function patGather(m, far) {
  const side = new Map([[m, 'a']]), q = [m], R2 = PATROL.cfg.encGroup, opp = s => s === 'a' ? 'b' : 'a';
  const near = ents.filter(o => o.kind === 'mon' && patLive(o) && Math.hypot(o.x - m.x, o.y - m.y) < R2 + 15);
  for (const e of ents) { if (e.kind === 'mon' || e.gone) continue; for (const t of [e.target, e.foe]) if (t && t.kind === 'mon' && Math.hypot(t.x - m.x, t.y - m.y) < R2 + 15) return null; }   // a pet, the hireling, a guard or an adventurer has a hand in it nearby   // a pet, the hireling, a guard or an adventurer has a hand in it nearby
  while (q.length) {
    const x = q.shift(), sx = side.get(x), link = [];
    if (x.target) link.push(x.target); if (x.threat && x.state === 'flee') link.push(x.threat);
    for (const o of near) if (o.target === x || (o.threat === x && o.state === 'flee')) link.push(o);
    for (const y of link) {
      if (y === P || y.kind !== 'mon' || !patLive(y)) return null;
      if (Math.hypot(y.x - m.x, y.y - m.y) > R2) continue;
      if (!side.has(y)) { side.set(y, opp(sx)); q.push(y); } else if (side.get(y) === sx && (x.target === y || y.target === x)) return null;   // a three-way brawl: leave it to the real thing
    }
  }
  const list = [...side.keys()];
  for (const o of list) if (o.raid || o.quest || o.dev || protAt(o.x, o.y) || o.pacified > GT || o.taming > GT || o.lured || Math.hypot(o.x - P.x, o.y - P.y) <= far || (o.target && o.target.kind !== 'mon')) return null;
  if (!list.some(o => side.get(o) === 'b')) return null;
  return { list, side };
}
function patSettle(seed, g) {
  const ids = new Map(), rows = g.list.map(o => { const d = MON[o.type], pr = ecoP(o.type), A = fighter(o), id = o.actorId || 'm' + o.id; ids.set(id, o);
    return { id, side: g.side.get(o), hp: o.hp, max: o.max, atk: A.atk, def: A.def, dmg: d.dmg, every: (d.tele || .6) + (d.rec || 1.2), speed: d.speed || 3, flee: pr.flee || 0,
      timid: pr.temper === 'timid' || o.state === 'flee', target: o.target ? o.target.actorId || 'm' + o.target.id : null, ent: o }; });
  const res = SIM.resolveEncounter(rows, { rng: patR, hit: SF.hitChance, mit: (v, f) => SF.mitigate(v, { parry: 0, braced: false, shieldAR: 0, armorAR: fighter(f.ent).armorAR, player: false, mace: false }, patR).final }, PATROL.cfg);
  const E = PATROL.enc; E.settled++; E.secs += res.secs; let dead = 0, fled = 0;
  for (const r of res.rows) if (r.out === 'dead') { const o = ids.get(r.id), k = ids.get(r.killer); if (!patLive(o)) continue; o.hp = 0; killMon(o, k && patLive(k) ? k : null); dead++; }
  // a draw (time ran out): the side worse off breaks away, so the two do not fall on each other again at once
  if (!res.winner) { const frac = sd => { const r = res.rows.filter(x => x.out === 'stood' && rows.find(y => y.id === x.id).side === sd); return r.length ? r.reduce((a, x) => a + x.hp / ids.get(x.id).max, 0) / r.length : 9; };
    const lose = frac('a') <= frac('b') ? 'a' : 'b'; for (const r of res.rows) if (r.out === 'stood' && rows.find(y => y.id === r.id).side === lose) r.out = 'fled'; }
  for (const r of res.rows) { const o = ids.get(r.id); if (r.out === 'dead' || !patLive(o)) continue; if (r.hp < o.hp) { o.hitT = GT; o.lastHurt = GT; } o.hp = Math.max(1, r.hp); o.patSettled = GT; o.target = null; o.threat = null; o.nav = null; if (o.mind) { o.mind.act = null; o.mind.at = GT; }
    if (r.out === 'fled') { fled++; patAway(o, g.list); } o.state = o.feed && r.out !== 'fled' ? 'idle' : 'return'; }
  E.dead += dead; E.fled += fled;
  E.last = { at: GT, n: rows.length, secs: res.secs, winner: res.winner, dead, fled, who: [...new Set(g.list.map(o => o.type))].join(' v ') };
  simEmit('CombatEnded', { actor: aidOf(seed), x: seed.x, y: seed.y, detail: { outcome: 'settled at a distance', secs: res.secs, fighters: rows.length, dead, fled, winner: res.winner } });
}

/* ---------- distant fights with adventurers in them (v0.92, §25 tier C) ----------
   An adventurer fighting creatures far from the player (everyone in the fight beyond tier B) is settled the same way: its accuracy,
   defence, weapon damage scaled by Tactics, Anatomy and Strength (or its attack spell for a mage), armour, the bandages and draughts
   it has (used between blows below its bandage threshold, and spent), and its courage (it runs at the health it would run at).
   The dead die through the real death: killMon for creatures (its own kill, so it may loot it), advDies for the adventurer (its
   body with everything it carried, its ghost to the healer). Never settled: an outlaw, an adventurer on an expedition with its
   partner out of the fight, a fight with you, a pet, the hireling, a townsperson, another person or a quest creature in it or near
   it, a creature also fighting another creature, protected ground, or anyone within tier B. */
function patGatherAdv(e, far, seen) {
  const A = e.adv; if (!A || A.crim || e.ghost || !npcUp(e) || A.mode !== 'fight' || !e.foe || e.foe.kind !== 'mon' || !patLive(e.foe) || A.prep) return null;
  if (GT - (e.patSettled ?? -99) < 15 || Math.hypot(e.x - P.x, e.y - P.y) <= far || protAt(e.x, e.y)) return null;
  const R2 = PATROL.cfg.encGroup, people = new Set([e]), mons = new Set();
  if (A.exp && A.exp.mate) { const o = advById(A.exp.mate); if (o && !o.ghost) { if (dist(o, e) > R2 || o.adv.mode !== 'fight') return null; people.add(o); } }
  for (const m of ents) { if (m.kind !== 'mon' || !patLive(m) || Math.hypot(m.x - e.x, m.y - e.y) > R2 + 15) continue;
    if (people.has(m.target) || [...people].some(p => p.foe === m)) mons.add(m); else if (m.target && m.target.kind !== 'mon' && Math.hypot(m.x - e.x, m.y - e.y) < R2) return null; }   // a creature after somebody else nearby: not ours
  for (const p of people) if (p.foe && p.foe.kind === 'mon') mons.add(p.foe);
  if (!mons.size) return null;
  for (const m of mons) if (m.raid || m.quest || m.dev || m.pacified > GT || m.taming > GT || m.lured || protAt(m.x, m.y) || Math.hypot(m.x - P.x, m.y - P.y) <= far || (m.target && m.target.kind === 'mon') || Math.hypot(m.x - e.x, m.y - e.y) > R2) return null;
  for (const o of ents) { if (o.gone || o.kind === 'mon' || people.has(o) || o === P) continue; if ((o.target && mons.has(o.target)) || (o.foe && mons.has(o.foe))) return null; }   // a pet, the hireling, a guard, another person has a hand in it
  for (const p of people) if (p.foe && p.foe.kind !== 'mon') return null;
  const list = [...people, ...mons]; for (const o of list) seen.add(o);
  return { list, people, mons };
}
function patAdvRow(e) {
  const A = e.adv, F = fighter(e), w = F.w, sc = SF.damageScale({ tactics: skOf(e, 'tactics'), anatomy: skOf(e, 'anatomy'), str: e.str }), M = skOf(e, 'magery'), caster = advCaster(e) && e.mana > 15;
  const dmg = caster ? [Math.round(5 + M * .08), Math.round(9 + M * .12)] : [Math.max(1, Math.round(w.dmg[0] * sc)), Math.max(1, Math.round(w.dmg[1] * sc))];
  const band = skOf(e, 'healing') > 0 ? Math.min(6, advCount(e, 'bandage')) : 0, pots = Math.min(2, advCount(e, 'draught')), hr = band ? SF.healRange(skOf(e, 'healing'), skOf(e, 'anatomy')) : [12, 20];
  return { id: e.actorId, side: 'a', hp: e.hp, max: e.max, atk: caster ? Math.max(F.atk, M) : F.atk, def: F.def, dmg, every: caster ? 3.2 : Math.max(1.2, (w.int || 2.5)), speed: SF.WALK || 4,
    flee: ADV.cfg.fleeAt * (1.6 - A.courage), heal: band + pots ? { amt: hr, every: band ? 12 : 10, uses: band + pots, at: ADV.cfg.bandageAt } : null, ent: e, band, pots };
}
function patSettleAdv(seed, g) {
  const ids = new Map(), rows = [];
  for (const e of g.people) { const r = patAdvRow(e); ids.set(r.id, e); rows.push(r); }
  for (const o of g.mons) { const d = MON[o.type], pr = ecoP(o.type), A = fighter(o), id = o.actorId || 'm' + o.id; ids.set(id, o);
    rows.push({ id, side: 'b', hp: o.hp, max: o.max, atk: A.atk, def: A.def, dmg: d.dmg, every: (d.tele || .6) + (d.rec || 1.2), speed: d.speed || 3, flee: pr.flee || 0, timid: pr.temper === 'timid', target: o.target ? o.target.actorId || null : null, ent: o }); }
  const res = SIM.resolveEncounter(rows, { rng: patR, hit: SF.hitChance, mit: (v, f) => SF.mitigate(v, { parry: 0, braced: false, shieldAR: 0, armorAR: fighter(f.ent).armorAR, player: false, mace: false }, patR).final }, PATROL.cfg);
  const E = PATROL.enc; E.settled++; E.adv = (E.adv || 0) + 1; E.secs += res.secs; let dead = 0, fled = 0;
  for (const r of res.rows) { const o = ids.get(r.id), row = rows.find(x => x.id === r.id); if (!o) continue;
    if (o.adv) {   // spend what it used: bandages first, then draughts
      let u = r.used || 0; const b = Math.min(u, row.band || 0); if (b) SF.removeQty(o.pack, 'bandage', b); u -= b; if (u > 0) SF.removeQty(o.pack, 'draught', Math.min(u, row.pots || 0));
      if (r.out === 'dead') { const k = ids.get(r.killer); o.hp = 0; advDies(o, k && patLive(k) ? k : null); E.advDead = (E.advDead || 0) + 1; dead++; continue; }
      o.hp = Math.max(1, Math.min(o.max, r.hp)); o.patSettled = GT; o.foe = null; o.nav = null; o.lastCombat = GT - 5; if (r.hp < row.hp) o.lastHit = GT;
      if (r.out === 'fled') { fled++; patAway(o, g.list); o.adv.thinkAt = 0; advSet(o, 'flee', ['got away from a fight']); o.adv.safeAt = GT; }
      else { o.adv.thinkAt = 0; advSet(o, o.adv.exp ? 'exp' : 'hunt', ['won a fight']); }
      continue; }
    if (r.out === 'dead') { if (!patLive(o)) continue; const k = ids.get(r.killer); o.hp = 0; killMon(o, k && (k.adv ? !k.ghost : patLive(k)) ? k : null); dead++; continue; }
    if (!patLive(o)) continue; o.hp = Math.max(1, r.hp); o.patSettled = GT; o.target = null; o.threat = null; o.nav = null; if (o.mind) { o.mind.act = null; o.mind.at = GT; }
    if (r.out === 'fled') { fled++; patAway(o, g.list); } o.state = 'return'; }
  E.dead += dead; E.fled += fled;
  E.last = { at: GT, n: rows.length, secs: res.secs, winner: res.winner, dead, fled, who: [...g.people].map(advFirst).join(' & ') + ' v ' + [...new Set([...g.mons].map(o => o.type))].join('/') };
  simEmit('CombatEnded', { actor: aidOf(seed), x: seed.x, y: seed.y, detail: { outcome: 'settled at a distance', secs: res.secs, fighters: rows.length, dead, fled, winner: res.winner, adventurers: g.people.size } });
}

/* a creature that got away is put down out of reach of the fight (off screen: everyone in it is beyond tier B), facing home */
function patAway(o, list) {
  const foes = list.filter(f => f !== o && patLive(f)); let cx = 0, cy = 0; for (const f of foes) { cx += f.x; cy += f.y; } if (foes.length) { cx /= foes.length; cy /= foes.length; } else { cx = o.x - 1; cy = o.y; }
  let ax = o.x - cx, ay = o.y - cy; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
  for (const r of [16, 12, 20, 8, 5]) for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const c = Math.cos(turn), s = Math.sin(turn), x = o.x + (ax * c - ay * s) * r, y = o.y + (ax * s + ay * c) * r;
    if (!patBlocked(x, y) && canStand(o, x, y) && levelAt(Math.floor(x), Math.floor(y)) === levelAt(Math.floor(o.x), Math.floor(o.y)) && Math.hypot(x - P.x, y - P.y) > TIER.radii.b) { o.x = x; o.y = y; o._px = x; o._py = y; return true; } }
  return false;
}

/* ---------- developer panel ---------- */
function patDev() {
  const S = PATROL.stats, E = PATROL.enc, trips = [...ECOS.camps.values()].filter(c => c.sortie && c.sortie.sortie && c.sortie.sortie.route).map(c => { const s = c.sortie.sortie; return c.name + ' ' + s.kind + ' ' + s.phase + (s.phase === 'out' || s.phase === 'back' ? ' ' + s.i + '/' + (s.phase === 'out' ? s.route : s.back).length : ''); });
  return `patrols: ${!PATROL.on ? 'off (?patrol=off)' : (trips.join(' · ') || 'none out')}<br>
  road patrols ${S.patrols}${Object.keys(S.trips).length ? ' (' + Object.entries(S.trips).map(([k, v]) => v + ' ' + k).join(', ') + ')' : ''}, bandits lying in wait ${S.lurks}, night walks ${S.haunts}, hunting trips ${S.hunts}, keep their ground: ${Object.entries(SIM.ROADTRIP_KEEP).map(([k, v]) => k + ' (' + v + ')').join(', ')}, back home ${S.completed}, broke off to fight ${S.fought}, leader fell ${S.fallen}, waypoints skipped ${S.skipped} · distant fights settled ${E.settled} (${E.dead} dead, ${E.fled} fled; with adventurers ${E.adv || 0}, adventurers fallen ${E.advDead || 0}${E.last ? '; last: ' + E.last.who + ', ' + E.last.secs + ' s, ' + E.last.dead + ' dead' : ''})`;
}
