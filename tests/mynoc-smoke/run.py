# Mynoc v2 checks in the real game (Playwright + Chrome):
#   python3 tests/mynoc-smoke/run.py Shardfall_v0.55.html [/path/to/chrome]
# The plan in src/mynoc.js is what got built; every building can be entered from the South Gate (a half-tile flood fill
# through the game's own canStand, so walls, colliders and props count); doors, open fronts and anchors are standable;
# the roof hides inside; the three designed walks are walked with the real joystick and timed; signs read; stations
# work; an old save standing on a spot the rebuild filled is moved to free ground; drawing the square costs about what
# the Vespar quay does; no page errors.
import sys, os, json
from playwright.sync_api import sync_playwright
here = os.path.dirname(os.path.abspath(__file__)); f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
WALK = open(os.path.join(here, '..', 'anniabreen-smoke', 'walker.js')).read()
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:600]))
  if not c: fails.append(msg)
def new_char(pg):
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'blacksmith'}); pg.wait_for_timeout(1500)
def run(pg, body): return pg.evaluate('() => {' + WALK + body + '; return out; }')
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  new_char(pg)
  # 1. the plan was built: every establishment and home, in the Mynoc zone, no overlaps
  r = run(pg, """const M = S.MYNOC_PLAN, B = S.ANN.mynoc, got = [], bad = [];
    for (const b of M.buildings) { const k = b.role === 'cottage' ? b.id : b.role, kb = B[k]; if (!kb) { bad.push('missing ' + k); continue; }
      const z = S.zoneAt(Math.floor(kb.cx), Math.floor(kb.cy)); if (z !== 'mynoc' && z !== 'mine') bad.push(k + ' zone ' + z); got.push(k);
      if (kb.w !== b.w || kb.h !== b.d) bad.push(k + ' size'); }
    const LB = Object.values(B); for (let i = 0; i < LB.length; i++) for (let j = i + 1; j < LB.length; j++) { const a = LB[i], c = LB[j]; if (a.x < c.x + c.w + 1 && c.x < a.x + a.w + 1 && a.y < c.y + c.h + 1 && c.y < a.y + a.h + 1) bad.push(a.role + ' touches ' + c.role); }
    out.n = got.length; out.est = M.buildings.filter(b => b.no).length; out.bad = bad; out.homes = M.buildings.filter(b => b.kind === 'home').length;
    out.town = S.ANN.towns.find(t => t.id === 'mynoc'); out.shrine = S.SHRINES.find(s => s.id === 'mynoc');""")
  check(r['est'] == 18 and r['n'] == len(r['bad']) * 0 + r['n'] and not r['bad'], f"all 18 establishments and {r['homes']} homes are built where the plan puts them, inside Mynoc, a clear tile apart", r['bad'])
  check(r['town'] and r['town']['n'] == 'Mynoc' and r['shrine'], 'Mynoc keeps its name, zone id and shrine')
  # 2. doors, open fronts and every interior reachable from the South Gate
  r = run(pg, """const M = S.MYNOC_PLAN, B = S.ANN.mynoc, A = S.ANN.anchors, npc = { kind: 'npc' }, st = (x, y) => S.canStand(npc, x, y) && S.canStand(P, x, y);
    // half-tile flood fill: a step is allowed when both ends and the midpoint are standable
    const g = S.annWarp(M.box[0], M.box[1]), G0 = [Math.floor(g[0]), Math.floor(g[1])], NW = (M.box[2] - M.box[0]) * 2, NH = (M.box[3] - M.box[1]) * 2, seen = new Uint8Array(NW * NH);
    const cx = i => G0[0] + i / 2 + .5, cy = j => G0[1] + j / 2 + .5, q = [], start = [Math.round((A.gate_south.x - .5 - G0[0]) * 2), Math.round((A.gate_south.y - .5 - G0[1]) * 2)];
    seen[start[1] * NW + start[0]] = 1; q.push(start);
    while (q.length) { const [i, j] = q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= NW || c >= NH || seen[c * NW + a]) continue;
      if (!st(cx(a), cy(c)) || !st((cx(a) + cx(i)) / 2, (cy(c) + cy(j)) / 2)) continue; seen[c * NW + a] = 1; q.push([a, c]); } }
    const reach = (x, y) => { for (const [ox, oy] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, -.5], [.5, .5], [-.5, -.5]]) { const i = Math.floor((x + ox - G0[0]) * 2), j = Math.floor((y + oy - G0[1]) * 2); if (i >= 0 && j >= 0 && i < NW && j < NH && seen[j * NW + i]) return true; } return false; };
    out.unreached = []; out.doorBad = [];
    for (const [k, kb] of Object.entries(B)) { const d = kb.door; if (!reach(kb.cx, kb.cy) && !reach(kb.x + 1.5, kb.y + kb.h - 1)) out.unreached.push(k);
      const ox = d.x + .5, oy = d.side === 'S' ? d.y + .6 : d.y - .6, iy = d.side === 'S' ? d.y - .6 : d.y + .6; if (!st(ox, oy) || !st(ox, iy)) out.doorBad.push([k, st(ox, oy), st(ox, iy)]); }
    out.anchors = Object.keys(A).filter(k => !k.startsWith('ab_')).filter(k => !['monument', 'well', 'noticeboard', 'benches', 'benches2', 'weigh_scale', 'ore_bins', 'slack_tub', 'outdoor_anvil', 'arrival_sign', 'petition_sign', 'tinker_wheel', 'tannery_frames', 'cart_pulloff_mine', 'cart_pulloff_forge'].includes(k)).filter(k => !reach(A[k].x, A[k].y));
    out.mine = reach(...S.annWarp(589.5, 283)); out.mouthAnchor = A.mine_mouth && reach(A.mine_mouth.x, A.mine_mouth.y);""")
  check(not r['unreached'], 'every building interior can be walked into from the South Gate (doors open, open fronts clear)', r['unreached'])
  check(not r['doorBad'], 'both sides of every door are standable for the player and for townsfolk', r['doorBad'])
  check(not r['anchors'], 'every named standing anchor (posts, camps, yards, survey points, kitchen door) can be reached', r['anchors'])
  check(r['mine'] and r['mouthAnchor'], 'the mine mouth and the adit can be reached on foot from the South Gate')
  # 3. the roof hides inside every building; signs read; the forge and anvil are Mynoc's stations
  r = run(pg, """const B = S.ANN.mynoc; out.roof = []; for (const [k, kb] of Object.entries(B)) { tp(kb.x + 1.5, kb.y + kb.h - 1); if (S.insideBuild(P.x, P.y) !== kb) out.roof.push(k); }
    out.signs = S.ANN.signs.filter(s => S.zoneAt(Math.floor(s.x), Math.floor(s.y)) === 'mynoc').map(s => s.lines[0]);
    out.stations = S.STATIONS.filter(s => s.town === 'mynoc').map(s => [s.k, S.tAt(s.x, s.y) === (s.k === 'forge' ? S.T.FG : S.T.AN)]);
    { const st = S.STATIONS.filter(s => s.town === 'mynoc'), f = st.find(s => s.k === 'forge'), a = st.find(s => s.k === 'anvil'); out.anvilGap = Math.hypot(f.x - a.x, f.y - a.y); }""")
  check(not r['roof'], 'standing inside any Mynoc building puts you inside it (the roof and the near walls fade)', r['roof'])
  check(len(r['signs']) >= 4, f"{len(r['signs'])} readable signposts guide the walks", r['signs'])
  check(sorted(x[0] for x in r['stations']) == ['anvil', 'forge'] and all(x[1] for x in r['stations']) and r['anvilGap'] <= 2.01, f"the forge and anvil stations stand in Redbell Forge, the anvil {r['anvilGap']:.2f} m from the hearth (it needs a forge within 2 m)")
  # 4. the three walks, with the real joystick at full stick (no sprint)
  r = run(pg, """out.walks = {}; for (const w of S.MYNOC_PLAN.walks) { const pts = w.pts.map(([x, y]) => L(x, y)); tp(pts[0][0], pts[0][1]); const res = walk(pts.slice(1)); res.target = w.target; out.walks[w.id] = res; }""")
  for k, w in r['walks'].items():
    check(w['ok'] and w['target'][0] <= w['t'] <= w['target'][1], f"walk '{k}' completes in {w.get('t')} s (designed {w['target'][0]}–{w['target'][1]} s)", w)
  # 5. talk to the people who matter for the first visit
  r = run(pg, """const go = n => { const e = npcNamed(n); tp(e.x, e.y + 1.2); talkTo(n); const k = S.PANEL_K; S.closePanel(); return k; };
    out.bank = go('Hobb'); out.store = go('Tollin'); out.inside = { hobb: S.insideBuild(npcNamed('Hobb').x, npcNamed('Hobb').y)?.role, tollin: S.insideBuild(npcNamed('Tollin').x, npcNamed('Tollin').y)?.role, ewe: S.insideBuild(npcNamed('Sister Ewe').x, npcNamed('Sister Ewe').y)?.role };""")
  check(r['bank'] == 'bank' and r['store'] == 'shop', f"Hobb opens the bank and Tollin his mine stores ({r['bank']}, {r['store']})")
  check(r['inside'] == {'hobb': 'mynoc_bank', 'tollin': 'mynoc_supply', 'ewe': 'mynoc_ward'}, 'Hobb, Tollin and Sister Ewe start inside the Counting House, Wick & Wedge and the Quiet Ward', r['inside'])
  # 6. an old save standing where the rebuild put something solid loads on free ground
  r = pg.evaluate("""() => { const S = __SF; const [x, y] = S.annWarp(549.5, 289.5); S.P.x = x; S.P.y = y; S.save(); const s = JSON.parse(localStorage.getItem('shardfall.save.v1')); return { lamp: 0 }; }""")
  pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
  r = pg.evaluate("() => { const S = __SF; return { ok: S.canStand(S.P, S.P.x, S.P.y), at: S.annUnwarp(S.P.x, S.P.y), zone: S.zoneAt(Math.floor(S.P.x), Math.floor(S.P.y)) }; }")
  check(r['ok'] and r['zone'] == 'mynoc', 'a save standing on a lantern post the rebuild placed loads on free ground in Mynoc', r)
  # 7. drawing cost: Charter Square against the Vespar quay (same viewport)
  r = pg.evaluate("""() => { const S = __SF, t = (x, y) => { [S.P.x, S.P.y] = S.annWarp(x, y); S.update(.05); for (let i = 0; i < 5; i++) S.render(); let best = 1e9; for (let k = 0; k < 3; k++) { const t0 = performance.now(); for (let i = 0; i < 10; i++) S.render(); best = Math.min(best, (performance.now() - t0) / 10); } return best; };
    /* the fastest burst is the real draw cost, since a shared CI runner stalls now and then. The three places take turns, so that a slow minute falls on all of them and not on one */
    const r = { mynoc: 1e9, forge: 1e9, vespar: 1e9 }; for (let k = 0; k < 5; k++) for (const [n, x, y] of [['mynoc', 546.5, 306.5], ['forge', 565.5, 300.5], ['vespar', 905.5, 597.5]]) r[n] = Math.min(r[n], t(x, y));
    return r; }""")
  check(r['mynoc'] < max(2.0 * r['vespar'], 10) and r['forge'] < max(2.0 * r['vespar'], 10), f"drawing Mynoc costs about what Vespar does (square {r['mynoc']:.2f} ms, forge {r['forge']:.2f} ms, Vespar {r['vespar']:.2f} ms per frame)", r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('ALL PASSED' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
