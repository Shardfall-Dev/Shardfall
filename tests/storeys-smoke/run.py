# Two-storey buildings (src/storeys.js, Building shapes Stage 4) in the built game (Playwright + Chrome).
# Checks: the King's Rest and the chosen Abeerdoom houses have an upper floor in a sealed pocket of the north-east sea (no pocket overlaps another,
# a dungeon level or land), the upper walls are the ground walls cloned a storey up, the roof is lifted; the stair takes you up with no fade and
# the opening takes you down; upstairs you cannot walk through the upper walls, the railing or out of the building; every open upstairs tile can be
# reached from the landing; upstairs is the town's zone and protected ground; what is drawn follows where you stand (outside / ground floor /
# upstairs); a townsperson finds the way up and back down with navTo; a save made upstairs loads upstairs; the tick stays cheap; nothing throws.
# usage: python3 tests/storeys-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.147.html')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1

def boot(pg, keep=False):
  pg.goto('file://' + f); pg.wait_for_timeout(400)
  if keep: pg.wait_for_selector('[data-c=cont]', timeout=10000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P')
  else: pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'})
  pg.wait_for_timeout(500)
  pg.evaluate("() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; }")

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  boot(pg)
  J = lambda js: pg.evaluate(js)

  # 1. layout
  r = J("""() => { const S = __SF, W = S.GW, out = [];
    for (const st of S.STOREYS) { let land = 0, lvl = 0; for (let y = st.py0; y < st.py1; y++) for (let x = st.px0; x < st.px1; x++) { if (S.levelAt(x, y)) lvl++; const t = S.tAt(x, y); if (t !== S.T.WA && t !== S.T.FL) land++; }
      const fl = [...st.foot].every(k => S.tAt(k % W + st.dx, Math.floor(k / W) + st.dy) === S.T.FL);
      const ring = (() => { for (let y = st.py0; y < st.py1; y++) for (let x = st.px0; x < st.px1; x++) { const k = (y - st.dy) * W + (x - st.dx); if (!st.foot.has(k) && S.tAt(x, y) !== S.T.WA) return false; } return true; })();
      out.push({ id: st.id, land, lvl, fl, ring, inSea: st.px0 >= S.STOREY_SEA.x0 && st.px1 <= S.STOREY_SEA.x1 && st.py0 >= S.STOREY_SEA.y0 && st.py1 <= S.STOREY_SEA.y1, stair: !!st.stair, up: st.up.length, furn: (st.furn || []).length, rooms: st.rooms,
        roofLift: S.KBUILD.includes(st.host) && !!st.host.storey, walls: st.up.filter(q => /^wall_|^corner_/.test(q.id) && !q.part).length }); }
    const apart = S.STOREYS.every(a => S.STOREYS.every(c => a === c || a.px1 + 2 <= c.px0 || c.px1 + 2 <= a.px0 || a.py1 + 2 <= c.py0 || c.py1 + 2 <= a.py0));
    return { out, apart, plan: S.STOREY_PLAN.length }; }""")
  ids = [o['id'] for o in r['out']]
  check(len(ids) == r['plan'] and 'kingsrest' in ids, f"every planned building has an upper floor: {ids}", r)
  check(r['apart'] and all(o['inSea'] and o['land'] == 0 and o['lvl'] == 0 and o['fl'] and o['ring'] for o in r['out']), 'the pockets lie apart in open sea: floor tiles only where the building stands, water all round', r['out'])
  check(all(o['stair'] and o['walls'] >= 20 and o['furn'] >= 3 for o in r['out']), 'each has a stair, upper walls and furniture', r['out'])
  kr = next(o for o in r['out'] if o['id'] == 'kingsrest')
  check(kr['rooms'] >= 3 and kr['furn'] >= 9, f"the King's Rest has guest rooms upstairs ({kr['rooms']} rooms, {kr['furn']} pieces)", kr)

  # 2. stairs: up with no fade, down through the opening, back where you started; pets come along
  r = J("""() => { const S = __SF, P = S.P, out = {};
    for (const st of S.STOREYS) { const s = st.stair.t, o = {};
      P.x = st.foot0.x; P.y = st.foot0.y; P.stairCd = 0; const t0 = P.stairT; o.start = S.storeyOf(P.x, P.y) === null && S.insideBuild(P.x, P.y) === st.host;
      P.x = s[1][0] + .5; P.y = s[1][1] + .5; S.update(.05); o.up = S.storeyOf(P.x, P.y) === st; o.fade = P.stairT !== t0; o.landing = Math.hypot(P.x - st.landing.x, P.y - st.landing.y) < .01;
      S.skipGT(1); S.update(.05); o.stays = S.storeyOf(P.x, P.y) === st;
      P.x = s[1][0] + st.dx + .5; P.y = s[1][1] + st.dy + .5; S.update(.05); o.down = S.storeyOf(P.x, P.y) === null && Math.hypot(P.x - st.foot0.x, P.y - st.foot0.y) < .01;
      out[st.id] = o; }
    return out; }""")
  check(all(v['start'] and v['up'] and v['landing'] and not v['fade'] and v['stays'] and v['down'] for v in r.values()), 'every stair goes up to the landing (no fade, no bounce) and the opening comes back down to the foot', r)

  # 3. upstairs collision: the walls, the railing round the opening and the building's edge hold; every open tile can be reached
  r = J("""() => { const S = __SF, P = S.P, W = S.GW, out = {};
    for (const st of S.STOREYS) { const B = st.host, o = {}, sx = st.dx, sy = st.dy;
      // walk from the landing in each direction for 40 m: never leave the floor
      let left = 0; for (const [vx, vy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7]]) { P.x = st.landing.x; P.y = st.landing.y; for (let i = 0; i < 400; i++) S.moveBy(P, vx * .1, vy * .1); if (!st.foot.has(Math.floor(P.y - sy) * W + Math.floor(P.x - sx))) left++; }
      o.left = left;
      // flood fill with canStand steps from the landing: reachable tiles vs open tiles
      const seen = new Set(), q = [[Math.floor(st.landing.x), Math.floor(st.landing.y)]], ok = (x, y) => S.canStand(P, x + .5, y + .5);
      seen.add(q[0][1] * W + q[0][0]);
      const step = (ax, ay, bx, by) => { for (let i = 1; i <= 8; i++) if (!S.canStand(P, ax + .5 + (bx - ax) * i / 8, ay + .5 + (by - ay) * i / 8)) return false; return true; };
      while (q.length) { const [x, y] = q.pop(); for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ox, ny = y + oy, k = ny * W + nx; if (seen.has(k) || !step(x, y, nx, ny)) continue; seen.add(k); q.push([nx, ny]); } }
      let open = 0, reached = 0, outside = 0; for (const k of st.foot) { const x = k % W + sx, y = Math.floor(k / W) + sy; if (st.hole.has(k)) continue; if (ok(x, y)) { open++; if (seen.has(y * W + x)) reached++; } }
      for (const k of seen) { const x = k % W - sx, y = Math.floor(k / W) - sy; if (!st.foot.has(y * W + x)) outside++; }
      Object.assign(o, { open, reached, outside }); out[st.id] = o; }
    return out; }""")
  check(all(v['left'] == 0 and v['outside'] == 0 for v in r.values()), 'upstairs nobody walks through a wall or off the floor', r)
  check(all(v['open'] >= 10 and v['reached'] == v['open'] for v in r.values()), 'every open upstairs tile can be reached from the landing', r)

  # 4. upstairs is the town: the zone and the guards' protection follow the host building
  r = J("""() => { const S = __SF, out = []; for (const st of S.STOREYS) { const h = st.host, x = h.x + 1.5, y = h.y + 1.5; out.push([S.zoneAt(x + st.dx, y + st.dy) === S.zoneAt(x, y), S.protAt(x + st.dx, y + st.dy) === S.protAt(x, y)]); } return out; }""")
  check(all(a and c for a, c in r), 'upstairs keeps the zone and protection of the building below', r)

  # 5. what is drawn: outside both storeys and the lifted roof; on the ground floor no upper floor and no roof; upstairs the upper floor, no roof,
  #    no ground-floor inside, and the camera a storey up over the host building
  r = J("""() => { const S = __SF, P = S.P, st = S.STOREYS.find(o => o.id === 'kingsrest'), B = st.host, out = {};
    const probe = where => { S.render(); const v = S.VIEW; const up = st.up.filter(q => !S.storeyHidden(q)).length, inner = st.up.filter(q => q.upIn && !S.storeyHidden(q)).length;
      return { view: v ? v.id : null, up, inner, roof: S.storeyRoofShown(B) }; };
    P.x = B.x + B.w / 2; P.y = B.y + B.h + 4; out.outside = probe();
    P.x = st.foot0.x; P.y = st.foot0.y; out.ground = probe();
    P.x = st.landing.x; P.y = st.landing.y; out.upstairs = probe();
    out.walls = st.up.filter(q => !q.upIn).length; out.inner = st.up.filter(q => q.upIn).length;
    return out; }""")
  o, g, u = r['outside'], r['ground'], r['upstairs']
  check(o['view'] is None and o['up'] == r['walls'] and o['inner'] == 0 and o['roof'], 'outside: both storeys and the lifted roof, nothing inside upstairs', r)
  check(g['view'] is None and g['up'] == 0 and not g['roof'], 'on the ground floor: no upper floor and no roof over you', r)
  check(u['view'] == 'kingsrest' and u['up'] == r['walls'] + r['inner'] and not u['roof'], 'upstairs: the upper floor and its rooms, no roof', r)

  # 6. a townsperson walks up to a guest room and back down to the street with navTo (the travel graph links the stair ends)
  r = J("""() => { const S = __SF, P = S.P, st = S.STOREYS.find(o => o.id === 'kingsrest'), f = st.furn.find(q => q[0] === 'int_stool') || st.furn[0];
    P.x = st.foot0.x + 30; P.y = st.foot0.y + 30;
    const e = S.addEnt({ kind: 'npc', role: 'traveller', dev: true, name: 'Guest', x: st.host.x + st.host.w / 2 + .5, y: st.host.y + st.host.h + 1.5, sect: 0 });
    e.home = { x: e.x, y: e.y };
    const run = (gx, gy) => { S.navTo(e, gx, gy, { name: 'room' }); let i = 0; for (; i < 4000 && e.nav.state === 'moving'; i++) { S.navTick(); S.navStep(e, .05); } return { state: e.nav.state, reason: e.nav.reason || null, steps: i, at: [+e.x.toFixed(2), +e.y.toFixed(2)], up: S.storeyOf(e.x, e.y) ? S.storeyOf(e.x, e.y).id : null }; };
    const gx = f[1] + .5 + st.dx + (S.canStand(e, f[1] + 1.5 + st.dx, f[2] + .5 + st.dy) ? 1 : -1), gy = f[2] + .5 + st.dy;
    const up = run(gx, gy), down = run(st.host.x + st.host.w / 2 + .5, st.host.y + st.host.h + 2.5);
    S.rmEnt(e); e.gone = true; return { up, down }; }""")
  check(r['up']['state'] == 'done' and r['up']['up'] == 'kingsrest', 'a townsperson finds the way upstairs to a guest room', r)
  check(r['down']['state'] == 'done' and r['down']['up'] is None, 'and back down to the street', r)

  # 7. tick cost: a second of world steps with the player upstairs costs no more than on the ground floor
  r = J("""() => { const S = __SF, P = S.P, st = S.STOREYS.find(o => o.id === 'kingsrest');
    const time = (x, y) => { P.x = x; P.y = y; P.stairCd = 1e9; const t0 = performance.now(); for (let i = 0; i < 60; i++) S.simStep(1 / 60); return (performance.now() - t0) / 60; };
    time(st.foot0.x, st.foot0.y); const g = time(st.foot0.x, st.foot0.y), u = time(st.landing.x, st.landing.y), g2 = time(st.foot0.x, st.foot0.y);
    const rt = (x, y) => { P.x = x; P.y = y; const t0 = performance.now(); for (let i = 0; i < 20; i++) S.render(); return (performance.now() - t0) / 20; };
    rt(st.foot0.x, st.foot0.y); return { g: Math.min(g, g2), u, rg: rt(st.foot0.x, st.foot0.y), ru: rt(st.landing.x, st.landing.y) }; }""")
  check(r['u'] < 8 and r['u'] < r['g'] * 1.5 + .5, f"world tick upstairs {r['u']:.2f} ms vs ground {r['g']:.2f} ms (under 8 ms)", r)
  check(r['ru'] < r['rg'] * 1.6 + 4, f"a frame upstairs {r['ru']:.1f} ms vs ground floor {r['rg']:.1f} ms", r)

  # 8. a save made upstairs loads upstairs
  J("""() => { const S = __SF, P = S.P, st = S.STOREYS.find(o => o.id === 'kingsrest'); P.x = st.landing.x + 1; P.y = st.landing.y + 1; P.stairCd = 0; S.save(); }""")
  boot(pg, keep=True)
  r = J("""() => { const S = __SF, P = S.P, st = S.storeyOf(P.x, P.y); return { st: st && st.id, can: S.canStand(P, P.x, P.y) }; }""")
  check(r['st'] == 'kingsrest' and r['can'], 'a save made upstairs loads upstairs, standing', r)

  # 9. the storey-v1 kit art: the stair is the Blender piece for its direction, and every upper wall piece carries a joist band
  r = J("""() => { const S = __SF, E = S.ENV_SPR, out = { kit: ['st_stair_x', 'st_stair_y', 'st_joist_x', 'st_joist_z', 'st_joist_x_b', 'st_joist_z_b', 'st_joist_c'].filter(k => !E[k]).length, dirs: [], bands: [] };
    for (const st of S.STOREYS) { const d = st.stair && st.stair.dir; out.dirs.push([st.id, d, !!E['st_stair_' + d]]);
      const walls = st.up.filter(q => /^(wall_|corner_)/.test(q.id)).length, joists = st.up.filter(q => /^st_joist_/.test(q.id)).length; out.bands.push([st.id, walls, joists]); }
    return out; }""")
  check(r['kit'] == 0, 'the storey-v1 kit is loaded (stair in both directions, joist bands, corner block)', r)
  check(r['dirs'] and all(d[2] for d in r['dirs']), 'every stair has its Blender piece for its direction', r['dirs'])
  check(r['bands'] and all(b[2] > 0 and b[2] <= b[1] for b in r['bands']) and all(b[2] == b[1] for b in r['bands'] if b[0] != 'kingsrest'), 'every outer upper wall and corner piece has a joist band under it (the inn\'s partition walls stand on the floor and have none)', r['bands'])

  if shots:
    os.makedirs(shots, exist_ok=True)
    for name, js in [('kingsrest_outside', "() => { const S = __SF, B = S.STOREYS.find(o => o.id === 'kingsrest').host; S.P.x = B.x + B.w / 2 + 2; S.P.y = B.y + B.h + 5; }"),
                     ('kingsrest_ground_floor', "() => { const S = __SF, st = S.STOREYS.find(o => o.id === 'kingsrest'); S.P.x = st.foot0.x - 1; S.P.y = st.foot0.y + 1; }"),
                     ('kingsrest_upstairs', "() => { const S = __SF, st = S.STOREYS.find(o => o.id === 'kingsrest'); S.P.x = st.landing.x - 2; S.P.y = st.landing.y + 1; }"),
                     ('house_outside', "() => { const S = __SF, B = S.STOREYS[1].host; S.P.x = B.x + B.w + 3; S.P.y = B.y + B.h + 4; }"),
                     ('house_upstairs', "() => { const S = __SF, st = S.STOREYS[1]; S.P.x = st.landing.x + 1.5; S.P.y = st.landing.y + 1; }")]:
      J(js); pg.wait_for_timeout(700); pg.screenshot(path=os.path.join(shots, name + '.png'))

  check(not errs, 'no page errors', errs[:5])
  b.close()
# townsfolk upstairs and the inns' hanging lights: its own page (an accelerated night), run from here so CI's storeys job covers it
import subprocess
sub = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'upstairs_life.py'), f, chrome]); fails += 1 if sub.returncode else 0
print('storeys smoke:', 'FAILED %d' % fails if fails else 'all passed'); sys.exit(1 if fails else 0)
