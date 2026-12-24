# A coward fetches help (2026-12-24, "make enemies fight smarter"). A badly hurt bandit used to run off and come back. Now, with another
# bandit standing idle within reach, it cries out and runs there, and two come to where it was struck (shared/movement.js FETCH,
# src/ecology.js ecoFetch, ecoFetchStep, ecoRally; the server's creatures.ts the same, tests/server/unit/fetch-help.test.ts). Killed on
# the way it fetches nobody; hide and they go home; never against a Greenhand, never near Abeerdoom's gates.
# usage: python3 tests/world-smoke/fetchhelp.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.335.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
RUN = """() => { const S = __SF, P = S.P, out = {}, FT = SF_MOVEMENT.FETCH, G = FT.gates;
  for (const s of S.SPAWNS) s.next = 1e12; for (const e of S.ents.slice()) if (e.kind === 'mon' || e.kind === 'corpse' || e.adv) S.rmEnt(e);
  // open ground, 60 m by 24 m, away from the starter grounds (near: inside them)
  const st = (x, y) => S.canStand({ kind: 'mon' }, x, y) && !S.protAt(x, y);
  const open = near => { for (let y = 60; y < S.GH - 60; y += 5) for (let x = 60; x < S.GW - 60; x += 5) { const d = Math.min(...G.map(g => Math.hypot(x - g[0], y - g[1]))); if (near ? d > 300 : d < 420) continue;
    let ok = true; for (let a = -30; a <= 30 && ok; a += 2) for (let c = -12; c <= 12 && ok; c += 2) ok = st(x + a, y + c); if (ok) return [x, y]; } return null; };
  const far = open(false), near = open(true); out.at = [far, near]; out.gates = JSON.stringify(['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k])) === JSON.stringify(G) && S.WILDS.starter.soft === FT.soft;
  const put = (x, y) => { const d = S.MON.bandit; return S.addEnt({ kind: 'mon', type: 'bandit', name: d.n, x, y, hp: d.hp, max: d.hp, state: 'idle', target: null, home: { x, y }, wt: 1e12, wx: x, wy: y, sect: 0, ward: 0, fedAt: -1e9 }); };
  const E = S.ECOS, trial = (at, o) => { P.greenhand = o.gh ? SF_GREENHAND.fresh() : SF_GREENHAND.veteran(); P.x = at[0] - 12; P.y = at[1]; P.hidden = false; P.ghost = false; P.armed = false; const a0 = E.fetching || 0, b0 = E.fetched || 0;
    const c = put(at[0] - 10.5, at[1]), h = [put(at[0] + 13.5, at[1]), put(at[0] + 13.5, at[1] + 2)], n0 = S.ents.filter(e => e.kind === 'mon').length;
    c.state = 'chase'; c.target = P; c.hp = Math.ceil(c.max * .25); const res = { cry: null, came: false, looked: false, reached: false };
    for (let i = 0; i < (o.secs || 45) * 20; i++) { P.hp = 9999; S.update(.05); if (c.say && !res.cry) res.cry = c.say.t; if (o.kill && c.fetch) S.damageMon(c, 9999, 'phys', P); if (o.hide && (E.fetched || 0) > b0) P.hidden = true;
      if (h.every(m => m.target === P)) res.came = true; if (h.some(m => m.act === 'looking round')) res.looked = true; if (h.some(m => Math.hypot(m.x - P.x, m.y - P.y) < S.MON.bandit.reach + .5)) res.reached = true; }
    res.fetching = (E.fetching || 0) - a0; res.fetched = (E.fetched || 0) - b0; res.home = h.map(m => m.state + ' ' + Math.hypot(m.x - m.home.x, m.y - m.home.y).toFixed(1)); res.more = S.ents.filter(e => e.kind === 'mon').length - n0; res.rally = h.some(m => m.rally);
    for (const m of [c, ...h]) if (!m.gone) S.rmEnt(m); for (const e of S.ents.slice()) if (e.kind === 'corpse') S.rmEnt(e); return res; };
  out.fetch = trial(far, { secs: 30 }); out.kill = trial(far, { kill: true, secs: 20 }); out.hide = trial(far, { hide: true, secs: 70 }); out.gh = trial(far, { gh: true, secs: 12 }); out.near = trial(near, { secs: 12 });
  return out; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?tiers=off&adv=off&crim=off&roadlife=off'); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  r = pg.evaluate(RUN)
  check(r['at'][0] and r['at'][1], 'open ground found', r['at'])
  check(r['gates'], "the starter grounds are the game's own (AB_PLAN gates, WILDS_STARTER.soft)")
  F = r['fetch']
  check(F['fetching'] >= 1 and F['cry'] == 'Help! To me!', 'a badly hurt bandit cries out and runs for help', F)
  check(F['fetched'] >= 1 and F['came'] and F['reached'], 'the two it fetched come to where it was struck and go for you', F)
  check(F['more'] <= 0, 'nobody new comes into the world', F)
  K = r['kill']
  check(K['fetching'] == 1 and K['fetched'] == 0 and not K['came'], 'cut down on the way it fetches nobody', K)
  H = r['hide']
  check(H['fetched'] >= 1 and H['looked'] and not H['rally'] and all(x.startswith('idle') and float(x.split()[1]) < 2 for x in H['home']), 'hide, and they look round and go home', H)
  check(r['gh']['fetching'] == 0, 'never against a Greenhand', r['gh'])
  check(r['near']['fetching'] == 0, "never near Abeerdoom's gates", r['near'])
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('fetchhelp smoke: ' + ('ALL OK' if not fails else '%d FAILED' % fails)); sys.exit(1 if fails else 0)
