# Walkers step round each other, and passers-by go to a town they can walk to (NPC pathfinding part 3, 2026-12-14; owner: "can we
# work on better AI for NPC"). Before: townsfolk, the road's passers-by and creatures walked straight through each other (only a
# gentle push apart once they stood inside one another), and pilgrims who came in on the mainland north of Brackenwold were sent to
# its shrine, the nearest by the crow's flight, on an island across the strait; offline the travel graph even took them in at the
# island's moongate, so they stood where they were, three tries and no route.
#  1. two parties of pilgrims meet head on (each bound for where the other came from): nobody walks through anyone, nobody jitters
#     (turning per metre walked), all of them get there;
#  2. two files of creatures walking home through each other: the same;
#  3. a crowd costs little: a step with forty walkers about one another stays within a small budget;
#  4. Brackenwold: the lands are known; pilgrims on the mainland north of the strait head for a mainland town, never the island's
#     shrine; and a party told to go to Brackenwold from there takes the ferry (the travel graph joined on their own land) and gets there.
# usage: python3 tests/world-smoke/crowdwalk.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.309.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
J = lambda pg, js, a=None: pg.evaluate(js, a)
HELP = r"""() => { const S = __SF; window.__T = {
  clear() { for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e); const R = S.RLG; R.thinkAt = 1e12; R.hold = true; for (const E of R.enc) for (const e of E.members) S.rmEnt(e); R.enc = []; },
  /* open wild ground at least w x h around (x, y): standable for people and creatures, no town ground, no fence, a clear line across */
  open(w, h) { for (let y = 420; y < 1400; y += 9) for (let x = 640; x < 2500; x += 11) { let ok = true;
      for (let dy = -h; dy <= h && ok; dy += .5) for (let dx = -w; dx <= w && ok; dx += .5) { const px = x + dx, py = y + dy; ok = S.canStand({ kind: 'mon' }, px, py) && !S.protAt(Math.floor(px), Math.floor(py)) && !S.levelAt(Math.floor(px), Math.floor(py)) && S.tAt(Math.floor(px), Math.floor(py)) !== S.T.SH; }
      if (ok) return { x: x + .5, y: y + .5 }; }
    return null; },
  /* follow walkers for sec seconds: the closest two of different parties came, time spent inside one another, the most turning per metre */
  watch(groups, sec, done) { const all = groups.flat(), tr = new Map(all.map(e => [e, { x: e.x, y: e.y, a: null, turn: 0, len: 0 }])); let closest = 99, inside = 0;
    for (let i = 0; i < Math.round(sec / .05); i++) { S.update(.05); let near = 99;
      for (let g = 0; g < groups.length; g++) for (let h = g + 1; h < groups.length; h++) for (const a of groups[g]) for (const b of groups[h]) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y));
      closest = Math.min(closest, near); if (near < .4) inside += .05;
      for (const e of all) { const t = tr.get(e), mx = e.x - t.x, my = e.y - t.y, l = Math.hypot(mx, my); if (done(e)) e.__got = true; if (l < 1e-4 || e.__got) { t.x = e.x; t.y = e.y; continue; }   // turning counted on the way (not once there)
        const a = Math.atan2(my, mx); if (t.a !== null) { let d = Math.abs(a - t.a); if (d > Math.PI) d = 2 * Math.PI - d; t.turn += d; } t.a = a; t.len += l; t.x = e.x; t.y = e.y; } }
    return { closest: Math.round(closest * 100) / 100, inside: Math.round(inside * 100) / 100, got: all.filter(e => e.__got).length, of: all.length,
      jitter: Math.round(Math.max(...all.map(e => tr.get(e).turn / Math.max(1, tr.get(e).len))) * 100) / 100 }; },
  party(x, y, goal, k) { const S = __SF, P = S.P, sx = P.x, sy = P.y; P.x = x; P.y = y;
    const E = S.rlEncStart({ kind: 'pilgrims', seed: 'cw' + k, ang: 0, people: { role: 'pilgrim', tag: 'pilgrim', names: ['Brother Hew', 'Sister Ama', 'Old Tam'] } }, 0, 0);
    P.x = sx; P.y = sy; if (!E) return null; E.walk = true; E.goal = { x: goal[0], y: goal[1] };
    E.members.forEach((e, i) => { e.x = x; e.y = y + (i - 1) * .9; e.home = { x: e.x, y: e.y }; }); return E; } }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  # the game's own loop is held: every step below is the test's, .05 s each. With it running, how far the clock had got when a crowd set off
  # decided which creature thought first, and the files met a little differently in every run.
  pg.add_init_script("window.requestAnimationFrame = () => 0;")
  pg.goto('file://' + f + '?tiers=off&adv=off&crim=off'); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  pg.evaluate("() => { __SF.P.greenhand = SF_GREENHAND.veteran(); }")
  J(pg, HELP)
  # 0. the lands are flooded a slice a step (RL.lands); let them finish, as the first minutes of play do
  lands = J(pg, "() => { const S = __SF; let n = 0; while (!(S.RLG.lands && S.RLG.lands.done) && n++ < 3000) S.update(.05); while (S.RLG.jobs.length && n++ < 6000) S.update(.05); const L = S.RLG.lands; return { done: !!(L && L.done), steps: n, ids: L && L.ids } }")
  check(lands['done'] and lands['ids'].get('skara') and lands['ids'].get('skara') != lands['ids'].get('abeerdoom') and lands['ids'].get('mynoc') == lands['ids'].get('abeerdoom'),
        'the lands are known after %d steps: Brackenwold is an island of its own, Mynoc and Abeerdoom share the mainland' % lands['steps'], lands)
  o = J(pg, "() => __T.open(9, 3)")
  check(o is not None, 'open wild ground for the crowds', o)
  # 1. two parties of three pilgrims, 14 m apart on one line, each bound for where the other started
  r = J(pg, """(o) => { const S = __SF, T = __T; T.clear(); S.P.x = o.x; S.P.y = o.y - 22;
    const A = T.party(o.x - 7, o.y, [o.x + 7, o.y], 1), B = T.party(o.x + 7, o.y + .3, [o.x - 7, o.y + .3], 2); if (!A || !B) return null;
    const goal = e => { const E = e.rl.enc, i = e.rl.i; return [E.goal.x + (i % 2 ? .9 : -.9) * i, E.goal.y + .7 * i]; };
    const r = T.watch([A.members, B.members], 20, e => Math.hypot(goal(e)[0] - e.x, goal(e)[1] - e.y) < 1.3);
    T.clear(); return r; }""", o)
  check(r and r['closest'] > .42 and r['inside'] < .3 and r['got'] == r['of'] and r['jitter'] < .6,
        'two parties of pilgrims meeting head on step round each other (%.2f m at closest, %.2f s inside one another, %d of %d there, %.2f rad turned a metre)' % (r['closest'], r['inside'], r['got'], r['of'], r['jitter']) if r else 'two parties of pilgrims', r)
  # 2. two files of three sheep walking home through each other
  r = J(pg, """(o) => { const S = __SF, T = __T; T.clear(); S.P.x = o.x; S.P.y = o.y - 40; const d = S.MON.sheep, A = [], B = [];
    for (let i = 0; i < 3; i++) for (const [xs, G, k] of [[-7, A, 0], [7, B, .2]]) { const y = o.y + (i - 1) * .9 + k;
      G.push(S.addEnt({ kind: 'mon', type: 'sheep', name: d.n, x: o.x + xs, y, hp: d.hp, max: d.hp, state: 'return', home: { x: o.x - xs, y }, sect: 0, ward: 0, fedAt: 1e9, thinkAt: 1e12 })); }
    const r = T.watch([A, B], 14, m => m.state === 'idle' || Math.hypot(m.home.x - m.x, m.home.y - m.y) < 1.5); T.clear(); return r; }""", o)
  check(r['closest'] > .42 and r['inside'] < .3 and r['got'] == r['of'] and r['jitter'] < .6,
        'two files of creatures walking home through each other step round each other (%.2f m at closest, %.2f s inside, %d of %d home, %.2f rad a metre)' % (r['closest'], r['inside'], r['got'], r['of'], r['jitter']), r)
  # 3. cost: forty pilgrims in four parties crossing one square; a step stays cheap (the navigator's searches done first)
  r = J(pg, """(o) => { const S = __SF, T = __T; T.clear(); S.P.x = o.x; S.P.y = o.y - 22; const G = [];
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, sx = o.x + Math.cos(a) * 8, sy = o.y + Math.sin(a) * 2.5; for (let j = 0; j < 3; j++) { const E = T.party(sx, sy + (j - 1) * 1.1, [o.x - Math.cos(a) * 8, o.y - Math.sin(a) * 2.5 + (j - 1) * 1.1], 10 + k * 3 + j); if (E) G.push(E.members); } }
    for (let i = 0; i < 40; i++) S.update(.05);
    const s0 = S.NAV.searches, t0 = performance.now(); for (let i = 0; i < 100; i++) S.update(.05); const ms = (performance.now() - t0) / 100, searches = S.NAV.searches - s0;
    const n = G.flat().length; T.clear(); return { n, ms: Math.round(ms * 100) / 100, searches }; }""", o)
  check(r["n"] >= 30 and r['ms'] < 25, 'a crowd of %d walkers costs %.2f ms a step (whole game step)' % (r['n'], r['ms']), r)
  # 4. Brackenwold: pilgrims coming in on the mainland north of the strait
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const out = [];
    for (const [x, y] of [[765, 800], [821, 796], [870, 798]]) { const t = S.RLG && S.rlNearestTown ? S.rlNearestTown(x, y) : null; out.push({ at: [x, y], town: t && t.id }); }
    return out; }""")
  check(all(w['town'] and w['town'] != 'skara' for w in r), 'pilgrims on the mainland north of Brackenwold head for a town on their own land: %s' % ', '.join(str(w['town']) for w in r), r)
  r = J(pg, """() => { const S = __SF, T = __T; T.clear(); const sh = S.SHRINES.find(s => s.id === 'skara'); S.P.x = sh.x + .5; S.P.y = sh.y + 4;
    const E = T.party(821.5, 796.5, [sh.x + .5, sh.y + 2.5], 40); E.town = 'skara'; const e = E.members[0];
    let got = null; for (let i = 0; i < 4800 && got === null; i++) { E.t0 = S.GT; S.update(.05); if (Math.hypot(sh.x + .5 + .9 * 0 - e.x, sh.y + 2.5 - e.y) < 4) got = Math.round(i * .05); }
    const r = { got, at: [Math.round(e.x), Math.round(e.y)], why: e.rl.why || null, tries: e.rl.tries || 0, legs: e.nav && e.nav.legs ? e.nav.legs.map(l => l.kind + (l.via ? ':' + l.via : '')) : null }; T.clear(); return r; }""")
  check(r['got'] is not None, 'pilgrims told to go to Brackenwold from north of the strait take the ferry and get there (after %s s)' % r['got'], r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('crowdwalk smoke: %s' % ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
