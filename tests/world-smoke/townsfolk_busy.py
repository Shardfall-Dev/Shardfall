# Nobody stands frozen (owner report 2026-12-11: "a lot were standing"). In the built game, with the player at each town's shrine
# by day and in the evening, every townsperson with a daily routine who is awake and not behind a counter has to move, work a
# stroke or take a chair within 90 s of game time (about a third of a game hour). Before this fix (2026-12-11) the evening crowd at the hall,
# a muster or a dockhand's shift stood on one spot for the whole block: up to 10 real minutes (Vespar's evening 11 of 12 still).
# Keepers at their counters, bankers, healers, the night watch and sleepers are allowed to stand (the old way); they are not counted.
# usage: python3 tests/world-smoke/townsfolk_busy.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.253.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
SEED = "S => { let a = %d >>> 0; S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }); }"
MAX_IDLE = 0.2   # at most one in five counted townsfolk of a town may stay still for the whole stretch
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
PROBE = """([town, hour, sec]) => { const S = __SF, P = S.P; const sh = S.SHRINES.find(s => s.id === town); P.x = sh.x + .5; P.y = sh.y + 2.5; P.hidden = true; P.stepBudget = 1e9;
  for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12;
  S.WS.clock.setHour(S.GT, hour); for (const e of S.LIFE.npcs) if (!e.gone && e.life.prof !== 'trader' && !e.life.escort) S.lifeResume(e);
  for (let i = 0; i < 200; i++) S.update(.05);   // settle: walks to the hour's place begin
  const keeper = e => e.ctrl === 'MerchantAI' || !!S.SHOPS[e.role] || /^(shop|smith|innkeeper|scholar|astronomer)$/.test(e.life.prof) || ['tailor', 'tinker', 'provisioner', 'fishmonger', 'smith', 'miner', 'innkeeper', 'workshop', 'fletcher', 'mage', 'reagents'].includes(e.role);   // townlife.js lifeKeeper
  const counted = e => { const L = e.life; return L && L.sched && L.prof !== 'guard' && L.prof !== 'trader' && !L.fixed && !L.escort && L.doing !== 'sleep' && !(L.goal && L.goal.act === 'sleep') && !(keeper(e) && L.goal && L.goal.act === 'work'); };
  const near = S.LIFE.npcs.filter(e => !e.gone && !e.downed && Math.hypot(e.x - P.x, e.y - P.y) < 50);
  const st = new Map(near.map(e => [e, { x: e.x, y: e.y, path: 0, busy: 0, awake: counted(e) }]));
  for (let i = 0, n = Math.round(sec / .05); i < n; i++) { S.update(.05); if (i % 10) continue;
    for (const [e, s] of st) { s.path += Math.hypot(e.x - s.x, e.y - s.y); s.x = e.x; s.y = e.y; if (e.lunge || e.seated) s.busy++; if (!counted(e)) s.awake = false; } }
  const rows = [...st].filter(([e, s]) => s.awake).map(([e, s]) => ({ name: e.name, act: e.life.goal && e.life.goal.act, path: +s.path.toFixed(1), busy: s.busy }));
  return { n: rows.length, idle: rows.filter(r => r.path < .4 && !r.busy), potters: S.LIFE.events.potters || 0 }; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = b.new_context(viewport={'width': 844, 'height': 390}); pg = ctx.new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?adv=off'); pg.wait_for_timeout(400)   # adv=off: town life on its own (adventurers come and go)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400); pg.evaluate('(' + (SEED % 11) + ')(__SF)')
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  total = idle = 0
  for town in ['vespar', 'mynoc', 'skara', 'moonglen', 'abeerdoom']:
    for hour in [10.5, 18.5]:
      r = pg.evaluate(PROBE, [town, hour, 90]); total += r['n']; idle += len(r['idle'])
      check(r['n'] == 0 or len(r['idle']) <= MAX_IDLE * r['n'] + .5, f"{town} at {hour:g}h: {len(r['idle'])} of {r['n']} awake townsfolk stood still for 90 s", r['idle'])
  check(total >= 60, f'{total} townsfolk counted across the five towns (enough to mean something)')
  check(r['potters'] > 20, f"pottering happened ({r['potters']} short moves about a place)", r['potters'])
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('townsfolk-busy:', 'all passed' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
