# A pack surrounds (2026-12-23, "make enemies fight smarter"). Four hounds with a leader used to run at you in one file and stand in
# a knot on the side they came from. Now the leader comes straight on and each follower takes its own side of you
# (shared/movement.js packFlank, src/game.js aiMon 'chase'; the server's creatures.ts 'stalk' the same, tests/server/unit/
# pack-surround.test.ts). A pack with no leader comes straight on as before, and a Greenhand is never surrounded.
# usage: python3 tests/world-smoke/packsurround.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.341.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
RUN = """() => { const S = __SF, P = S.P, out = {};
  for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e);
  // open ground: a 30 m square with nothing in it
  const st = (x, y) => S.canStand({ kind: 'mon' }, x, y); let OX = 0, OY = 0;
  outer: for (let y = 300; y < S.GH - 300; y += 11) for (let x = 300; x < S.GW - 300; x += 11) { let ok = true; for (let a = -15; a <= 15 && ok; a += 3) for (let c = -15; c <= 15 && ok; c += 3) ok = st(x + a, y + c) && !S.protAt(x + a, y + c); if (ok) { OX = x; OY = y; break outer; } }
  // four hounds 7 m west of you; led: the first is their leader; gh: you are a Greenhand they were made to go for
  const trial = (gh, led) => { P.greenhand = gh ? SF_GREENHAND.fresh() : SF_GREENHAND.veteran(); P.x = OX; P.y = OY; P.hidden = false; P.ghost = false; const f0 = S.ECOS.flanks || 0;
    const d = S.MON.hound, pk = []; for (let i = 0; i < 4; i++) pk.push(S.addEnt({ kind: 'mon', type: 'hound', name: d.n, x: OX - 7 - (i % 2), y: OY + (i - 1.5) * 1.2, hp: d.hp, max: d.hp, state: gh ? 'chase' : 'idle', target: gh ? P : null, home: { x: OX - 7, y: OY }, sect: 0, ward: 0, fedAt: -1e9 }));
    if (led) for (const m of pk) m.leader = pk[0];
    const first = pk.map(() => -1);
    for (let i = 0; i < 160; i++) { P.hp = 9999; if (gh) for (const m of pk) if (m.state === 'idle' || m.state === 'return') { m.state = 'chase'; m.target = P; } S.update(.05);
      pk.forEach((m, k) => { if (first[k] < 0 && m.state === 'tele') first[k] = +(i * .05).toFixed(2); }); }
    const be = pk.map(m => Math.atan2(m.y - P.y, m.x - P.x) * 180 / Math.PI).sort((a, c) => a - c); let gap = 360 - (be[3] - be[0]); for (let i = 1; i < 4; i++) gap = Math.max(gap, be[i] - be[i - 1]);
    const res = { gap: Math.round(gap), flanks: (S.ECOS.flanks || 0) - f0, first, dist: pk.map(m => +Math.hypot(m.x - P.x, m.y - P.y).toFixed(1)), reach: d.reach }; for (const m of pk) S.rmEnt(m); return res; };
  out.at = [OX, OY]; out.led = trial(false, true); out.noLeader = trial(false, false); out.greenhand = trial(true, true);
  const F = SF_MOVEMENT.packFlank; out.pure = { leader: F(0, 0, -5, 0, -5, 0, 0, 1.3), far: F(0, 0, -5, 0, -12, 1, 1, 1.3), reach: F(0, 0, -5, 0, -1.2, 0, 1, 1.3), round: F(0, 0, -5, 0, -4, .5, 1, 1.3) };
  return out; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off&adv=off&crim=off&roadlife=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  r = pg.evaluate(RUN)
  check(r['at'][0] > 0, 'open ground found', r['at'])
  L = r['led']
  check(L['flanks'] > 0, 'a led pack: its followers run round you', L)
  check(all(x <= L['reach'] + .6 for x in L['dist']), 'a led pack: every hound reaches you', L)
  check(L['gap'] <= 200, 'a led pack stands round you: the widest empty arc is %d degrees' % L['gap'], L)
  check(all(t >= 0 for t in L['first']) and all(t >= L['first'][0] for t in L['first'][1:]), 'a led pack: no follower bites before the leader', L)
  N = r['noLeader']
  check(N['flanks'] == 0 and N['gap'] > 200, 'no leader: they come straight on and stand on the side they came from, as before', N)
  G = r['greenhand']
  check(G['flanks'] == 0, 'a Greenhand is never surrounded', G)
  pu = r['pure']
  check(pu['leader'] is None and pu['far'] is None and pu['reach'] is None, 'the pure rule: the leader, a far follower and one in reach come straight', pu)
  check(pu['round'] is not None and pu['round'][1] != 0, 'the pure rule: a follower beside its leader runs round', pu)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('packsurround smoke: ' + ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
