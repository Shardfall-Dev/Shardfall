# Living World phase 7, step 2 in the built game (Playwright + Chrome): camp patrols on the roads (master spec §16, §22, §25, §29 G).
# Kragmaw's orcs follow a route along the nearest road (on the road, never into a town's jurisdiction or water), look around at
# the far end and walk it back home; a patrol that meets you breaks off to fight and the survivors go home; the Ashen Barrows dead
# walk the road only at night and turn back at dawn; Greywolf's pack travels to a real hunting ground and hunts there; a fight
# between creatures far from the player is settled at once (corpse, killer, events, counts), one near the player or with an
# adventurer in it is not; a reload mid-patrol sends the members home; the developer panel; ?patrol=off.
# usage: python3 tests/world-smoke/phase7b.py Shardfall_v0.53.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.53.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
SEED = "S => { let a = %d >>> 0; S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:1500])); fails += 0 if ok else 1
def page(b, q='?tiers=off'):
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + q); pg.wait_for_timeout(400)
  return ctx, pg, errs
def new_char(pg, seed=5):
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate('(' + (SEED % seed) + ')(__SF)'); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_timeout(300)
def cont(pg, seed=5):
  pg.reload(); pg.wait_for_timeout(400); pg.evaluate('(' + (SEED % seed) + ')(__SF)'); pg.click('[data-c=cont]'); pg.wait_for_timeout(400)
J = lambda pg, js, arg=None: pg.evaluate(js, arg)
HELP = """() => { const S = __SF; window.__T = {
  run(sec, until) { const n = Math.round(sec / .05); for (let i = 0; i < n; i++) { S.update(.05); if (until && i % 2 === 0 && until()) return Math.round(i * .05 * 10) / 10; } return -1; },
  camp: k => S.ECOS.camps.get(k),
  band: k => S.ents.filter(m => m.kind === 'mon' && m.sp && m.sp.camp === S.ECOS.camps.get(k) && !m.gone && m.hp > 0),
  /* hold every camp's sorties, then send one camp's now */
  hold() { for (const c of S.ECOS.camps.values()) c.sortieAt = 1e12; },
  send(k) { const c = this.camp(k); c.sortieAt = S.GT - 1; for (let i = 0; i < 22; i++) { this.clear(k, [c]); S.update(.05); }   /* a creature that respawns by the camp meanwhile is not the band's business here */
    return c.sortie && c.sortie.sortie ? c.sortie : null; },
  rest(k) { const c = this.camp(k); if (c.sortie) S.ecoSortieEnd ? S.ecoSortieEnd(c.sortie) : null; for (const m of this.band(k)) { m.target = null; m.state = 'idle'; m.hp = m.max; m.nav = null; m.sortie = null; m.leader = m.ownLeader || null; m.x = m.home.x; m.y = m.home.y; m._px = m.x; m._py = m.y; } c.sortie = null; },
  clear(k, pts) { const c = S.ECOS.camps.get(k); for (const m of S.ents.slice()) if (((m.kind === 'mon' && !(m.sp && m.sp.camp === c)) || (m.rl && m.rl.enc)) && !m.gone && pts.some(p => Math.hypot(m.x - p.x, m.y - p.y) < 110)) S.rmEnt(m); },   /* wildlife, other camps' creatures and passers-by on the road (src/roadlife.js) out of the way: this checks the trip, not a chance meeting */
  put(e, x, y) { e.x = x; e.y = y; e._px = x; e._py = y; },
  roadDist(k, x, y) { const r = S.PATROL.roads.find(r => r.k === k); return Math.min(...r.pts.map(p => Math.hypot(p[0] - x, p[1] - y))); },
  seq() { const r = S.WS.bus.recent(); return r.length ? r[r.length - 1].seq : 0; },
  ev(type, since, pred) { return S.WS.bus.recent().filter(r => r.type === type && r.seq > (since || 0) && (!pred || pred(r))); },
  mon(type, x, y) { const d = S.MON[type]; return S.addEnt({ kind: 'mon', type, name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', home: { x, y }, sect: 0, ward: 0 }); } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx, pg, errs = page(b); new_char(pg); J(pg, HELP)

  # 1. a Kragmaw patrol: its route along the road
  r = J(pg, """() => { const S = __SF, T = __T; S.WS.clock.setHour(S.GT, 10); T.hold(); T.clear('kragmaw', [T.camp('kragmaw')]); const L = T.send('kragmaw'); if (!L) return { none: true }; const s = L.sortie, c = T.camp('kragmaw'); T.clear('kragmaw', s.route);
    return { kind: s.kind, road: s.road, n: s.route.length, party: T.band('kragmaw').filter(o => o === L || o.leader === L).length, onRoad: Math.max(...s.route.map(p => T.roadDist(s.road, p.x, p.y))),
      bad: s.route.filter(p => S.protAt(Math.floor(p.x), Math.floor(p.y)) || S.BLK[S.tAt(Math.floor(p.x), Math.floor(p.y))] || S.tAt(Math.floor(p.x), Math.floor(p.y)) === S.T.WA).length,
      far: Math.round(Math.hypot(s.route[s.route.length - 1].x - c.x, s.route[s.route.length - 1].y - c.y)), along: Math.round(s.route.slice(1).reduce((a, p, i) => a + Math.hypot(p.x - s.route[i].x, p.y - s.route[i].y), 0)),
      ev: T.ev('CombatStarted', 0, e => e.detail && /patrol on the/.test(e.detail.why)).length } }""")
  check(r.get('kind') == 'patrol' and r['road'] in ('reachE', 'spine') and r['n'] >= 4 and r['party'] >= 2, f"Kragmaw sends a patrol of {r.get('party')} along the {r.get('road')} road, {r.get('n')} waypoints", r)
  check(r.get('onRoad', 99) < 5 and r.get('bad') == 0 and r.get('along', 0) >= 80 and r.get('far', 0) >= 60, f"every waypoint on the road ({r.get('onRoad')} m at most), none in a jurisdiction or water; {r.get('along')} m along it, the far end {r.get('far')} m from the camp", r)
  check(r.get('ev') == 1, 'the patrol setting out is an event with its road and party', r)

  # 2. it walks the route, looks around, and walks it back home; never on protected ground; the party keeps together
  r = J(pg, """() => { const S = __SF, T = __T, c = T.camp('kragmaw'), L = c.sortie, s = L.sortie, fol = T.band('kragmaw').filter(o => o.leader === L); let prot = 0, gap = 0, maxRoad = 0;
    const t1 = T.run(400, () => { T.clear('kragmaw', s.route); if (S.protAt(Math.floor(L.x), Math.floor(L.y))) prot++; return !L.sortie || L.sortie.phase === 'wait'; });
    const end = s.route[s.route.length - 1], atEnd = Math.round(Math.hypot(L.x - end.x, L.y - end.y)); gap = Math.max(0, ...fol.map(o => Math.round(S.dist(o, L))));
    const wait = L.sortie && L.sortie.phase, act = L.act;
    const t2 = T.run(500, () => { T.clear('kragmaw', s.route); if (S.protAt(Math.floor(L.x), Math.floor(L.y))) prot++; return !L.sortie; });
    return { t1, atEnd, gap, wait, act, t2, home: Math.round(Math.hypot(L.x - L.home.x, L.y - L.home.y)), prot, stats: S.PATROL.stats, campSortie: !!c.sortie, skipped: S.PATROL.stats.skipped } }""")
  check(r['t1'] > 0 and r['atEnd'] < 5 and r['wait'] == 'wait' and r['act'] == 'looking around', f"the patrol reaches the far end of its route in {r['t1']} s and looks around", r)
  check(r['gap'] < 12, f"the rest of the patrol keeps up ({r['gap']} m behind the leader at the far end)", r)
  check(r['t2'] > 0 and r['home'] < 5 and r['stats']['completed'] >= 1 and not r['campSortie'], f"and walks the road back to the camp ({r['t2']} s): the trip is over, the camp may send another", r)
  check(r['prot'] == 0 and r['skipped'] == 0, 'never a step on protected ground; no waypoint skipped', r)

  # 3. a patrol that meets you breaks off to fight; once you are gone the survivors go home
  r = J(pg, """() => { const S = __SF, T = __T; T.rest('kragmaw'); T.clear('kragmaw', [T.camp('kragmaw')]); const L = T.send('kragmaw'); T.hold(); const s = L.sortie, wp = s.route[Math.min(3, s.route.length - 1)]; T.clear('kragmaw', s.route);
    T.put(S.P, wp.x + .5, wp.y); S.P.hp = 9999; const fought0 = S.PATROL.stats.fought;
    const t = T.run(200, () => L.target === S.P); const fought = S.PATROL.stats.fought - fought0, onTrip = !!L.sortie;
    const G = S.LIFE.towns.mynoc.market; T.put(S.P, G.x, G.y); S.P.hp = S.P.max || 100;
    const cmp = T.camp('kragmaw'), away = () => { T.clear('kragmaw', [cmp].concat(T.band('kragmaw'))); for (const e of S.ents.slice()) if (e.adv && !e.gone && Math.hypot(e.x - cmp.x, e.y - cmp.y) < 110) S.rmEnt(e); };   /* a wanderer (an ettin, an adventurer) that walks into the camp meanwhile is a fight of its own, not the patrol's way home */
    const back = T.run(400, () => { away(); return T.band('kragmaw').every(o => o.state === 'idle' && !o.target && !o.sortie && Math.hypot(o.x - o.home.x, o.y - o.home.y) < 25); });
    return { t, fought, onTrip, back, band: T.band('kragmaw').map(o => [o.state, o.act, Math.round(Math.hypot(o.x - o.home.x, o.y - o.home.y)), o.target ? (o.target.type || o.target.name || 'P') : null, !!o.sortie, o.hp]) } }""")
  check(r['t'] > 0 and r['fought'] == 1 and not r['onTrip'], f"you stand on its road: the patrol sees you and attacks ({r['t']} s), breaking off the patrol", r)
  check(r['back'] > 0, f"with you gone, the survivors go back to the camp ({r['back']} s)", r)

  # 4. the dead of the Ashen Barrows walk the road at night, never by day, and turn back at dawn
  r = J(pg, """() => { const S = __SF, T = __T; T.put(S.P, 93, 305); S.WS.clock.setHour(S.GT, 13); T.run(1); const h0 = S.PATROL.stats.haunts; const day = T.send('barrows');
    S.WS.clock.setHour(S.GT, 23); T.run(1); T.clear('barrows', [T.camp('barrows')]); const L = T.send('barrows'); if (!L) return { day: !!day, none: true }; const s = L.sortie; T.hold(); T.clear('barrows', s.route.concat([{ x: L.home.x, y: L.home.y }]));
    const res = { day: !!day, count: S.PATROL.stats.haunts - h0, kind: s.kind, road: s.road, n: s.route.length, onRoad: Math.max(...s.route.map(p => T.roadDist(s.road, p.x, p.y))), prot: s.route.filter(p => S.protAt(Math.floor(p.x), Math.floor(p.y))).length };
    T.run(40, () => { T.clear('barrows', s.route.concat([{ x: L.home.x, y: L.home.y }])); return false; }); res.out = Math.round(Math.hypot(L.x - L.home.x, L.y - L.home.y)); S.WS.clock.setHour(S.GT, 7); T.run(1.2, () => { T.clear('barrows', s.route); return false; }); res.dawn = L.sortie && L.sortie.phase;
    res.home = T.run(400, () => { T.clear('barrows', s.route.concat([{ x: L.home.x, y: L.home.y }])); return !L.sortie; });   /* wildlife the road meets is not what this checks (clear() as in the other scenes) */ return res; }""")
  check(not r['day'] and r.get('count') == 1 and r.get('kind') == 'haunt' and r.get('road') == 'reachS' and r.get('prot') == 0 and r.get('onRoad', 99) < 5, f"by day the Barrows send nobody; at night the dead walk the {r.get('road')} road ({r.get('n')} waypoints, none in Southwatch's jurisdiction)", r)
  check(r.get('out', 0) > 15 and r.get('dawn') in ('back', 'home') and r.get('home', -1) > 0, f"{r.get('out')} m out on the road at night, they turn for their graves at dawn and get there", r)

  # 5. Greywolf's pack travels to a hunting ground and hunts there (grounds are 60–160 m out; the meeting point is up to 6 m off a ground on each axis, so 52 m and up)
  r = J(pg, """() => { const S = __SF, T = __T, c = T.camp('greywolf'); S.WS.clock.setHour(S.GT, 18.5); T.run(1); T.clear('greywolf', [c]); T.rest('greywolf'); const L = T.send('greywolf');   /* rest: with the busier wilds a wolf can be mid-hunt here, and only a pack at rest sets out */ if (!L) return { none: true, act: S.ecoActivity(T.band('greywolf')[0]) }; T.hold(); const way = [{ x: L.sortie.gx, y: L.sortie.gy }, { x: (L.x + L.sortie.gx) / 2, y: (L.y + L.sortie.gy) / 2 }]; T.clear('greywolf', way);
    for (const e of S.ents.slice()) if (e.adv && !e.gone && way.some(p => Math.hypot(e.x - p.x, e.y - p.y) < 60)) S.rmEnt(e);   // a passing adventurer is fair game for the pack, but this checks the trip (and one can wander up mid-trip: cleared below too)
    const s = L.sortie, gr = S.PATROL.grounds.get('greywolf'), d = Math.round(Math.hypot(s.gx - c.x, s.gy - c.y)), nearG = Math.min(...gr.map(g => Math.hypot(g.x - s.gx, g.y - s.gy)));
    const seq0 = T.seq();   /* hunts count from the start of the trip: a wolf can find the ground's own prey before the test's deer is put down (which prey is there depends on the seeded world) */
    const t = T.run(300, () => { const w = [{ x: s.gx, y: s.gy }, { x: (L.x + s.gx) / 2, y: (L.y + s.gy) / 2 }]; T.clear('greywolf', w); for (const e of S.ents.slice()) if (e.adv && !e.gone && w.concat([L]).some(p => Math.hypot(e.x - p.x, e.y - p.y) < 60)) S.rmEnt(e); return !L.sortie || L.sortie.phase === 'wait'; }); const at = L.sortie && L.sortie.phase;
    for (const o of T.band('greywolf')) o.fedAt = S.GT - 5000; let dx = 7, dy = 2; for (let k = 0; k < 48; k++) { const a = Math.atan2(2, 7) + k * .785, r = 7 + (k >> 3) * .5, x = L.x + Math.cos(a) * r, y = L.y + Math.sin(a) * r; if (S.canStand({ kind: 'mon' }, x, y) && S.los(L, { x, y })) { dx = x - L.x; dy = y - L.y; break; } }   /* prey on dry ground in the pack's sight (a ground can sit by water) */ const deer = T.mon('deer', L.x + dx, L.y + dy); deer.fedAt = S.GT; const seq = T.seq();
    const ids = T.band('greywolf').map(o => o.actorId), h = T.run(30, () => T.band('greywolf').some(o => o.state === 'chase' && o.chaseKind === 'hunt'));
    const hunt = T.ev('CombatStarted', seq0, e => ids.includes(e.actor) && e.reason === 'hunt').length; const keep = T.run(3, () => !T.band('greywolf').some(o => o.chaseKind === 'hunt' && o.target));
    return { kind: s.kind, d, nearG: Math.round(nearG), grounds: gr.length, t, at, h, hunt, keep } }""")
  check(r.get('kind') == 'hunt' and 52 <= r.get('d', 0) <= 170 and r.get('nearG', 99) < 12 and r.get('grounds', 0) >= 1, f"the pack sets out for a hunting ground {r.get('d')} m from the den, beside a prey spawner", r)
  check(r.get('t', -1) > 0 and r.get('at') == 'wait' and r.get('h', -1) >= 0 and r.get('hunt', 0) >= 1 and r.get('keep') == -1, f"it gets there ({r.get('t')} s) and hunts the prey it finds there ({r.get('h')} s), and keeps after it (no turning back for the far-off den)", r)
  check(not errs, 'no page errors through the patrols', errs[:5])

  # 6. a reload mid-patrol: the trip is over, members far from home walk back
  r = J(pg, """() => { const S = __SF, T = __T; T.rest('kragmaw'); S.WS.clock.setHour(S.GT, 10); T.clear('kragmaw', [T.camp('kragmaw')]); const L = T.send('kragmaw'); T.hold(); T.clear('kragmaw', L.sortie.route); const band0 = new Set(T.band('kragmaw')); T.run(200, () => { for (const e of S.ents.slice()) if (e.kind === 'mon' && !band0.has(e) && Math.hypot(e.x - L.x, e.y - L.y) < 40) S.rmEnt(e); return Math.hypot(L.x - L.home.x, L.y - L.home.y) > 60; });   /* wildlife wandering onto the road would turn this into a fight */ const ids = T.band('kragmaw').map(o => o.actorId).sort();
    const away = T.band('kragmaw').filter(o => Math.hypot(o.x - o.home.x, o.y - o.home.y) > 40).map(o => o.actorId), far = Math.round(Math.max(...T.band('kragmaw').map(o => Math.hypot(o.x - o.home.x, o.y - o.home.y)))); S.save(); return { ids, away, far } }""")
  cont(pg); J(pg, HELP)
  r2 = J(pg, """() => { const S = __SF, T = __T, band = T.band('kragmaw'); const ids = band.map(o => o.actorId).sort(), st = band.filter(o => Math.hypot(o.x - o.home.x, o.y - o.home.y) > 25).map(o => [o.actorId, o.state]);
    const dup = new Set(S.ents.filter(e => e.actorId).map(e => e.actorId)).size !== S.ents.filter(e => e.actorId).length; const back = T.run(300, () => { T.clear('kragmaw', T.band('kragmaw')); return T.band('kragmaw').every(o => Math.hypot(o.x - o.home.x, o.y - o.home.y) < 25); });   /* the walk home, not a chance meeting on the way */
    return { ids, st, dup, sortie: band.filter(o => Math.hypot(o.x - o.home.x, o.y - o.home.y) > 25).some(o => o.sortie), back } }""")
  check(len(r['away']) >= 1 and r2['ids'] == r['ids'] and not r2['dup'] and all(s[1] == 'return' for s in r2['st']) and not r2['sortie'], f"{len(r['away'])} patrol members saved out on the road (up to {r['far']} m from home) come back as the same creatures, no duplicates, walking home", {'before': r, 'after': r2})
  check(r2['back'] > 0, f"and they get home ({r2['back']} s)", r2)
  r = J(pg, "() => { __SF.DEV.on = true; return __SF.patDev(); }")
  check('patrols:' in r and 'distant fights settled' in r, 'the developer panel shows the patrols and the distant fights', r[:300])
  check(not errs, 'no page errors through the reload', errs[:5])
  ctx.close()

  # 7. tiers on: a fight between creatures far from the player is settled; near the player, or with an adventurer in it, it is not
  ctx, pg, errs = page(b, ''); new_char(pg, 9); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T; T.hold(); T.run(1); const g = T.camp('greywolf'), out = [];
    const spots = []; for (let i = 0; i < 400 && spots.length < 6; i++) { const x = g.x - 150 + (i % 20) * 15, y = g.y - 150 + Math.floor(i / 20) * 15; if (S.canStand({ kind: 'mon' }, x, y) && S.canStand({ kind: 'mon' }, x + 1.5, y) && !S.protAt(Math.floor(x), Math.floor(y)) && spots.every(p => Math.hypot(p[0] - x, p[1] - y) > 60)) spots.push([x, y]); }
    for (const [x, y] of spots) for (const m of S.ents.slice()) if (m.kind === 'mon' && !m.gone && Math.hypot(m.x - x, m.y - y) < 40) S.rmEnt(m);   /* the busier wilds leave no empty ground, so clear it: only these two fight here */
    for (const [x, y] of spots) { const a = T.mon('orc', x, y), w = T.mon('dire_wolf', x + 1.5, y); a.target = w; a.state = 'chase'; w.target = a; w.state = 'chase';
      const seq = T.seq(), ids = [a.actorId, w.actorId], mine = e => e.detail && e.detail.outcome === 'settled at a distance' && ids.includes(e.actor); T.run(1.3);
      const dead = [a, w].filter(m => m.dead).map(m => m.actorId), body = S.ents.filter(c => c.kind === 'corpse' && c.mon && !c.gone && Math.hypot(c.x - x, c.y - y) < 4).map(c => c.killer);
      const kills = T.ev('ActorKilled', seq).filter(e => ids.includes(e.actor)), ended = T.ev('CombatEnded', seq, mine).length;   /* this fight's own event: other far fights in the busier wilds settle meanwhile too */
      const reg = dead.filter(id => S.WS.reg && S.WS.reg.get ? !!S.WS.reg.get(id) : false).length;
      out.push({ settled: T.ev('CombatEnded', seq, mine).length, dead: dead.length, bodies: body.length, killers: body.filter(Boolean).length, kills: kills.length, killerOk: kills.every(e => ids.includes(e.killer)), ended, reg, far: Math.round(Math.hypot(x - S.P.x, y - S.P.y)) });
      for (const m of [a, w]) if (!m.dead) S.rmEnt(m); }
    return out }""")
  check(len(r) == 6 and all(x['settled'] == 1 and x['ended'] == 1 for x in r), f"{len(r)} orc-and-wolf fights {r[0]['far']} m from the player are each settled at once (one 'settled at a distance' event each)", r)
  check(sum(x['dead'] for x in r) >= 3 and all(x['dead'] == x['bodies'] == x['kills'] and x['killers'] == x['dead'] and x['killerOk'] and x['reg'] == 0 for x in r), f"the {sum(x['dead'] for x in r)} that died: one body each with its killer, one ActorKilled naming the other fighter, gone from the registry", r)
  r = J(pg, """() => { const S = __SF, T = __T; const g = T.camp('greywolf'); let sx = 0, sy = 0; for (let i = 0; i < 400; i++) { const x = g.x - 150 + (i % 20) * 15, y = g.y - 150 + Math.floor(i / 20) * 15; if (S.canStand(S.P, x, y) && S.canStand({ kind: 'mon' }, x + 4, y) && S.canStand({ kind: 'mon' }, x + 6, y) && !S.protAt(Math.floor(x), Math.floor(y))) { sx = x; sy = y; break; } }
    T.put(S.P, sx, sy); S.P.hidden = true; T.run(.2); const a = T.mon('orc', sx + 4, sy), w = T.mon('dire_wolf', sx + 6, sy); a.target = w; a.state = 'chase'; w.target = a; w.state = 'chase'; const seq = T.seq(), ids = [a.actorId, w.actorId];
    const hitN = () => T.ev('ActorDamaged', seq, e => e.actor === a.actorId || e.actor === w.actorId).length; const secs = T.run(8, () => hitN() > 0);   /* a few blows can all miss: fight until one lands */ const hits = hitN(); const res = { settled: T.ev('CombatEnded', seq, e => e.detail && e.detail.outcome === 'settled at a distance' && ids.includes(e.actor)).length, hits, secs };   /* this fight only (v0.97: far fights elsewhere settle meanwhile) */ S.P.hidden = false; for (const m of [a, w]) if (!m.dead) S.rmEnt(m); return res }""")
  check(r['settled'] == 0 and r['hits'] >= 1, f"the same fight beside the player is fought blow by blow (a blow lands within {r.get('secs')} s), never settled", r)
  r = J(pg, """() => { const S = __SF, T = __T, g = T.camp('greywolf'), x = g.x + 90, y = g.y + 60, a = S.ADV.list.find(e => !e.ghost && !e.adv.crim); const w = T.mon('dire_wolf', x, y), o = T.mon('orc', x + 1.5, y);
    a.adv.thinkAt = 1e12; T.put(a, x - 2, y); a.foe = w; w.target = o; w.state = 'chase'; o.target = w; o.state = 'chase'; const n0 = S.PATROL.enc.settled; T.run(1.3); const res = { settled: S.PATROL.enc.settled - n0, aborted: S.PATROL.enc.aborted };
    a.foe = null; for (const m of [w, o]) if (!m.dead) S.rmEnt(m); return res }""")
  check(r['settled'] == 0 and r['aborted'] >= 1, 'with an adventurer in the fight, it is never settled at a distance', r)
  check(not errs, 'no page errors with tiers on', errs[:5])
  ctx.close()

  # 8. ?patrol=off: the phase 3 sorties, no night walks, every fight stepped
  ctx, pg, errs = page(b, '?patrol=off'); new_char(pg); J(pg, HELP)
  r = J(pg, """() => { const S = __SF, T = __T; S.WS.clock.setHour(S.GT, 10); T.hold(); T.run(1); const L = T.send('kragmaw'); S.WS.clock.setHour(S.GT, 23); T.run(1); const B = T.send('barrows');
    const g = T.camp('greywolf'), x = g.x + 80, y = g.y + 30, a = T.mon('orc', x, y), w = T.mon('dire_wolf', x + 1.5, y); a.target = w; a.state = 'chase'; w.target = a; w.state = 'chase'; T.run(1.3);
    return { patrol: !!L, route: !!(L && L.sortie.route), barrows: !!B, settled: S.PATROL.enc.settled, dev: S.patDev() } }""")
  check(r['patrol'] and not r['route'] and not r['barrows'] and r['settled'] == 0 and 'off' in r['dev'], '?patrol=off: the old short patrol, no night walks, no fight settled at a distance', r)
  check(not errs, 'no page errors with ?patrol=off', errs[:5])
  ctx.close(); b.close()

print('\nphase 7 step 2 (camp patrols on the roads): ' + ('all checks pass' if not fails else f'{fails} FAILED')); sys.exit(1 if fails else 0)
