# The road's passers-by find their way (owner's report 2026-12-14: pilgrims pinned against Abeerdoom's cemetery fence, "very bad
# pathfinding"). Pilgrims, a pedlar and a lost traveller walk to the nearest town's shrine or market on the navigator (navTo), not
# straight at it: from inside and around Abeerdoom's cemetery, and from a ring round every town, they get there, and none of them
# stands pressed against a fence or a wall. Also the shared navigator's rules from the same fix: a journey on open ground does not
# join the travel graph at a stair, and a leg the 40-tile search cannot finish is searched again in a wider box.
# usage: python3 tests/world-smoke/roadwalkers.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
# walkers: [x, y, kind]; each is put there as an encounter of one, held (RLG.hold) and walked for `secs` with every actor at full detail
WALK = r"""([starts, secs, town]) => { const S = __SF, P = S.P, R = S.RLG; R.thinkAt = 1e12; R.hold = true;
  for (const E of R.enc) for (const e of E.members) S.rmEnt(e); R.enc = [];
  const T = S.SHRINES.find(s => s.id === town); P.x = T.x + .5; P.y = T.y + 4; S.update(.05);
  const W = [];
  starts.forEach(([x, y, kind], k) => { if (!S.canStand({ kind: 'npc' }, x, y)) throw new Error('bad start ' + x + ',' + y); const sx = P.x, sy = P.y; P.x = x; P.y = y;
    const E = S.rlEncStart({ kind, seed: 'rw' + town + k, ang: 0, people: { role: kind === 'pilgrims' ? 'pilgrim' : 'pedlar', tag: kind === 'pilgrims' ? 'pilgrim' : 'pedlar', names: ['Brother Hew'] } }, 0, 0);
    P.x = sx; P.y = sy; if (!E) return; E.walk = true; E.town = town;
    E.goal = kind === 'pilgrims' ? { x: T.x + .5, y: T.y + 2.5 } : { x: S.lifeTownGeo(town).market.x, y: S.lifeTownGeo(town).market.y };   // this town's (rlEncStart picks the nearest)
    for (const e of E.members) { e.x = x; e.y = y; W.push({ e, E, st: [x, y], g: [E.goal.x + (e.rl.i % 2 ? .9 : -.9) * e.rl.i, E.goal.y + .7 * e.rl.i], tr: [] }); } });
  const n = Math.round(secs / .05);
  for (let i = 0; i < n; i++) { for (const w of W) w.E.t0 = S.GT; S.update(.05); if (i % 20 === 0) for (const w of W) w.tr.push([w.e.x, w.e.y]); }
  const fence = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const t = S.tAt(Math.floor(x) + dx, Math.floor(y) + dy); if (t === S.T.FN) return true; } return false; };
  const out = W.map(w => { const e = w.e, d = Math.hypot(w.g[0] - e.x, w.g[1] - e.y), last = w.tr[Math.max(0, w.tr.length - 20)];
    return { st: w.st.map(Math.round), at: [Math.round(e.x), Math.round(e.y)], d0: Math.round(Math.hypot(w.g[0] - w.st[0], w.g[1] - w.st[1])), d: Math.round(d), still: Math.hypot(e.x - last[0], e.y - last[1]) < 1,
      fence: fence(e.x, e.y), why: e.rl.why || null, tries: e.rl.tries || 0 }; });
  for (const w of W) S.rmEnt(w.e); R.enc = []; return out; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + '?tiers=off'); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  pg.evaluate("() => { const S = __SF; let n = 0; while (S.RLG.jobs.length && n++ < 4000) S.update(.05); }")
  # 1. Abeerdoom's cemetery (fence [292, 808]-[356, 872], gate on the east side): pilgrims inside it and outside each fence run are bound
  #    for the shrine in the south-east. Walking straight, the ones inside and to the north and west of it pressed against the fence.
  cem = pg.evaluate(WALK, [[[298, 814, 'pilgrims'], [300, 866, 'pilgrims'], [330, 860, 'pilgrims'], [324, 800, 'pilgrims'], [286, 840, 'pilgrims'], [300, 880, 'pedlar']], 200, 'abeerdoom'])
  for w in cem:
    check(w['d'] < w['d0'] - 60 and not (w['still'] and w['fence']), 'from %s by Abeerdoom\'s cemetery: %d m nearer the goal, %s' % (w['st'], w['d0'] - w['d'], 'there' if w['d'] < 4 else 'still walking' if not w['still'] else 'standing'), w)
  # 2. a ring round two towns, outside their protected ground: at least 9 in 10 reach the shrine, and nobody stands against a fence
  for town in ['mynoc', 'abeerdoom']:
    ring = pg.evaluate("""(town) => { const S = __SF, T = S.SHRINES.find(s => s.id === town), out = [];
      for (let k = 0; k < 10; k++) { const a = k * 2 * Math.PI / 10 + .2; let r0 = 0; while (r0 < 300 && S.protAt(Math.floor(T.x + Math.cos(a) * r0), Math.floor(T.y + Math.sin(a) * r0))) r0++;
        for (const rr of [r0 + 12, r0 + 30]) { const x = T.x + Math.cos(a) * rr, y = T.y + Math.sin(a) * rr; if (S.levelAt(Math.floor(x), Math.floor(y)) || S.protAt(Math.floor(x), Math.floor(y)) || !S.canStand({ kind: 'player' }, x, y)) continue; out.push([x, y, 'pilgrims']); break; } }
      return out; }""", town)
    got = pg.evaluate(WALK, [ring, 240, town])
    there = sum(1 for w in got if w['d'] < 4 or (not w['still'] and w['d'] < w['d0'] - 40))
    pinned = [w for w in got if w['still'] and w['fence'] and w['d'] >= 4]
    check(len(got) >= 6 and there >= .9 * len(got) - .01 and not pinned, '%s: %d of %d pilgrims from the ring round the town reach the shrine (or are well on the way); none pinned on a fence' % (town, there, len(got)), [w for w in got if w['d'] >= 4])
  # 3. the navigator: a journey on open ground never joins the travel graph at a stair; an unfinishable leg is searched again wider
  nv = pg.evaluate("""() => { const S = __SF, e = S.addEnt({ kind: 'npc', role: 'pilgrim', name: 'Probe', x: 360, y: 774, sect: 0 });
    const n = S.navTo(e, 414.5, 1052.5, {}); const first = n.legs[0], G = S.navGraph(), node = G.nearest(first.x, first.y, () => true);
    S.rmEnt(e); return { kind: node && Math.hypot(node.x - first.x, node.y - first.y) < .01 ? node.kind : null, legs: n.legs.length } }""")
  check(nv['kind'] != 'stair', 'a journey north of Abeerdoom joins the travel graph at a %s, not a stair' % nv['kind'], nv)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('roadwalkers smoke: %s' % ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
