# Fleeing animals turn at a river instead of pressing into it (2026-12-17, owner: "animals running away get stuck on river"). A deer
# stands on a river bank and you walk up to it from inland, straight at the water or at an angle: it used to run straight away from
# you into the water and stand there (or creep to and fro in the crook of a bend) until you reached it, 32 of 62 such runs. Now it
# looks ahead on its line of flight and turns along the bank, or darts past you out of a corner (shared/movement.js fleeWay; the
# server's creatures.ts the same). Only a true dead end (water and a wall on every side but yours) still holds it.
# 2026-12-18 (owner: "pets still stuck", a red deer frozen on the sea shore of the Abeerdoom east road by a wolf idling nearby): the
# same at sea shores, cliffs and walls anywhere on the map, with a wolf as the fright as well as you, and a flight that gets nowhere
# (a cove, a dead-end gully) is given up (shared/movement.js fleeStuck): it walks home by route instead of shuffling on the spot.
# Map-wide on v0.321 (579 sampled edges each): pinned 41 times by a wolf and 89 times by you; now 0 and 0.
# usage: python3 tests/world-smoke/riverflee.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
RUN = """() => { const S = __SF, W = S.T.WA, P = S.P;
  for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e);
  // river banks in the wild: a water tile at least 5 tiles wide with 10 m of open land beside it
  const spots = [];
  for (let y = 20; y < S.GH - 20 && spots.length < 24; y += 7) for (let x = 20; x < S.GW - 20 && spots.length < 24; x += 7) {
    if (S.tAt(x, y) !== W || S.protAt(x, y)) continue;
    for (const [ax, ay] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) { let ok = true; for (let k = 1; k <= 10; k++) if (!S.canStand({ kind: 'mon' }, x + ax * k + .5, y + ay * k + .5) || S.protAt(x + ax * k, y + ay * k)) { ok = false; break; }
      let wide = 0; for (let k = 0; k < 6; k++) if (S.tAt(x - ax * k, y - ay * k) === W) wide++;
      if (ok && wide >= 5) { spots.push([x, y, ax, ay]); break; } } }
  const res = [];
  for (const [x, y, ax, ay] of spots) for (const ang of [0, 35, 65]) {
    const rad = ang * Math.PI / 180, mx = x + ax * 1.6 + .5, my = y + ay * 1.6 + .5;
    const px = mx + ax * 5 * Math.cos(rad) - ay * 5 * Math.sin(rad), py = my + ay * 5 * Math.cos(rad) + ax * 5 * Math.sin(rad);
    if (!S.canStand({ kind: 'player' }, px, py) || !S.canStand({ kind: 'mon' }, mx, my)) continue;
    P.x = px; P.y = py; P.hp = 9999; P.hidden = false; P.ghost = false;
    const d = S.MON.deer, m = S.addEnt({ kind: 'mon', type: 'deer', name: d.n, x: mx, y: my, hp: d.hp, max: d.hp, state: 'flee', home: { x: mx, y: my }, sect: 0, ward: 0, fedAt: -1e9 });
    m.threat = P; m.fleeUntil = S.GT + 8; m.fleeT0 = 0;
    let still = 0, worst = 0, lx = m.x, ly = m.y;
    for (let i = 0; i < 160; i++) { const dx = m.x - P.x, dy = m.y - P.y, l = Math.hypot(dx, dy);   // you walk after it
      if (l > 1.2) S.moveBy(P, dx / l * 4.1 * .05, dy / l * 4.1 * .05); P.hp = 9999; S.update(.05); if (m.state !== 'flee') break;
      if (i % 10 === 9) { const mv = Math.hypot(m.x - lx, m.y - ly); lx = m.x; ly = m.y; if (mv < .5) { still += .5; worst = Math.max(worst, still); } else still = 0; } }
    res.push({ at: [x, y, ax, ay], ang, worst }); S.rmEnt(m); }
  return res; }"""
SHORES = """() => { const S = __SF, P = S.P, mon = { kind: 'mon' }, st = (x, y) => S.canStand(mon, x, y);
  for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e);
  // a run: a deer at (mx, my); the fright 4 m inland: a wolf that stays where it is (a sated wolf lying near), or you walking after it
  const run = (mx, my, tx, ty, who) => {
    const d = S.MON.deer, m = S.addEnt({ kind: 'mon', type: 'deer', name: d.n, x: mx, y: my, hp: d.hp, max: d.hp, state: 'flee', home: { x: mx, y: my }, sect: 0, ward: 0, fedAt: -1e9 });
    let th; if (who === 'wolf') { const w = S.MON.grey_wolf; th = S.addEnt({ kind: 'mon', type: 'grey_wolf', name: w.n, x: tx, y: ty, hp: w.hp, max: w.hp, state: 'idle', home: { x: tx, y: ty }, sect: 0, ward: 0, fedAt: -1e9 }); P.x = mx + 40; P.y = my + 40; }
    else { th = P; P.x = tx; P.y = ty; }
    P.hidden = false; P.ghost = false; m.threat = th; m.fleeUntil = S.GT + 8; m.fleeT0 = 0;
    let still = 0, worst = 0, lx = m.x, ly = m.y, fled = false;
    for (let i = 0; i < 160; i++) { P.hp = 9999;
      if (who === 'wolf') { th.x = tx; th.y = ty; th.state = 'idle'; th.target = null; }
      else { const dx = m.x - P.x, dy = m.y - P.y, l = Math.hypot(dx, dy); if (l > 1.2) S.moveBy(P, dx / l * 4.1 * .05, dy / l * 4.1 * .05); }
      S.update(.05); if (m.state === 'flee') fled = true; if (who === 'you' && m.state !== 'flee') break;
      if (i % 10 === 9) { const mv = Math.hypot(m.x - lx, m.y - ly); lx = m.x; ly = m.y; if (mv < .3 && m.state === 'flee') { still += .5; worst = Math.max(worst, still); } else still = 0; } }
    const out = { worst, fled, end: [+m.x.toFixed(2), +m.y.toFixed(2)] }; S.rmEnt(m); if (th !== P) S.rmEnt(th); return out; };
  const abeer = run(706.73, 833.73, 702, 830, 'wolf');
  // edges anywhere: an open tile, blocked ground (sea, river, cliff, wall, fence) beside it and 6 m of open ground behind it
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const spots = [];
  for (let n = 0; spots.length < 36 && n < 400000; n++) { const x = 10 + Math.floor(rnd() * (S.GW - 20)), y = 10 + Math.floor(rnd() * (S.GH - 20));
    if (!st(x + .5, y + .5) || S.protAt(x, y)) continue;
    for (const [ax, ay] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { if (st(x + ax + .5, y + ay + .5)) continue;
      let ok = true; for (let k = 1; k <= 6 && ok; k++) ok = st(x - ax * k + .5, y - ay * k + .5);
      if (ok) { spots.push([x, y, ax, ay]); break; } } }
  const runs = [], c0 = S.ECOS.cornered || 0;
  for (const [x, y, ax, ay] of spots) for (const ang of [0, 40]) for (const who of ['wolf', 'you']) {
    const rad = ang * Math.PI / 180, mx = x + .5, my = y + .5, tx = mx - (ax * Math.cos(rad) - ay * Math.sin(rad)) * 4, ty = my - (ay * Math.cos(rad) + ax * Math.sin(rad)) * 4;
    if (!st(tx, ty)) continue; runs.push(Object.assign({ at: [x, y, ax, ay], ang, who }, run(mx, my, tx, ty, who))); }
  return { abeer, runs, cornered: (S.ECOS.cornered || 0) - c0 }; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off&adv=off&crim=off&roadlife=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  pg.evaluate("() => { __SF.P.greenhand = SF_GREENHAND.veteran(); }")
  r = pg.evaluate(RUN)
  stuck = [x for x in r if x['worst'] >= 1.5]
  check(len(r) >= 40, 'enough river-bank runs to judge (%d)' % len(r))
  check(len(stuck) <= len(r) // 10, 'a deer chased at a walk toward a river turns along the bank: pinned 1.5 s or more in %d of %d runs (was 32 of 62)' % (len(stuck), len(r)), stuck[:6])
  # the pure rule: open ground ahead, straight on; water ahead, a turn, and the side is held
  w = pg.evaluate("""() => { const F = SF_MOVEMENT.fleeWay, open = () => true, water = (dx, dy) => dx < .3;   // water east of x + .3
    const a = F(1, 0, open, 0), b = F(1, 0, water, 0), c = F(1, 0, water, -1), dd = F(1, 0, () => false, 0);
    return { a, b, c, dd }; }""")
  check(w['a'] == [1, 0, 0], 'open ground: it runs straight on, as before', w)
  check(w['b'] is not None and w['b'][0] < .3 and w['b'][2] != 0, 'water ahead: it turns along the bank', w)
  check(w['c'] is not None and w['c'][2] == -1, 'a side once taken is held', w)
  check(w['dd'] is None, 'nowhere open: no heading (the caller breaks for home, as before)', w)
  s = pg.evaluate(SHORES)
  check(s['abeer']['fled'] and s['abeer']['worst'] <= 2, 'Abeerdoom east shore: the red deer the owner saw frozen runs along the beach from the wolf', s['abeer'])
  for who in ['wolf', 'you']:
    rr = [x for x in s['runs'] if x['who'] == who]; stuck = [x for x in rr if x['worst'] > 2]
    check(len(rr) >= 60, 'enough shore, cliff and wall runs with %s as the fright (%d)' % (who, len(rr)))
    check(not stuck, 'shores, cliffs and walls map-wide, %s as the fright: never pinned more than 2 s (%d of %d)' % (who, len(stuck), len(rr)), stuck[:6])
  print('info cornered flights given up (walked out by route): %d' % s['cornered'])
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('riverflee smoke: ' + ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
