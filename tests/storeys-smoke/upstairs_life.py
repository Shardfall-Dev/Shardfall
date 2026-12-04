# Townsfolk upstairs and the inns' hanging lights (src/storeys.js storeyBeds / storeyLodgers, src/abeerdoom-life.js 'bed' and 'inn',
# src/mynoc.js annInnFurnish) in the built game (Playwright + Chrome):
# every inn has hanging lights over its tables and a lantern over the bar, each a light at night, none a collider; the King's Rest has a lodger in
# each guest room; across an accelerated night the lodgers and the owners of the two-storey houses walk up the stairs to their own beds
# (by 01:00 they are upstairs, beside the bed), and in the morning they come down again; nobody shares a bed; the world tick stays under 8 ms.
# usage: python3 tests/storeys-smoke/upstairs_life.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
f = os.path.abspath(args[0] if args else 'Shardfall_v0.154.html')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_context(viewport={'width': 1280, 'height': 720}).new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.add_init_script(HOLD); pg.goto('file://' + f + '?adv=off&tiers=off'); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("() => __CC.quick({ name: 'Tess', template: 'swordsman', town: 'abeerdoom' })"); pg.wait_for_timeout(900)
  # 1. the inns' hanging lights
  r = pg.evaluate("""() => { const S = __SF, hang = []; for (const a of S.PIECES.values()) for (const p of a) if (p.lm === 'hanging') hang.push(p);
    const seats = [...S.ANN.seatMap.values()], inns = S.KBUILD.filter(b => /_inn$/.test(b.role || '') && !b.main && seats.some(c => c.x >= b.x && c.x < b.x + b.w && c.y >= b.y && c.y < b.y + b.h)),   // the common rooms (annInnFurnish)
    per = inns.map(b => hang.filter(p => p.x >= b.x && p.x < b.x + b.w + 6 && p.y >= b.y - 6 && p.y < b.y + b.h + 6).length);
    const lit = hang.filter(p => S.LIGHTS.some(l => Math.hypot(l.x - p.x, l.y - p.y) < .01)).length, solid = hang.filter(p => !S.canStand({ kind: 'npc' }, p.x, p.y) && S.colBlocked(p.x, p.y, .05)).length;
    const up = []; for (const st of S.STOREYS) for (const q of st.up) if (q.id === 'ic_lantern') up.push(q);
    return { inns: inns.length, per, n: hang.length, lit, solid, kit: !!S.ENV_SPR && ['ic_wheel', 'ic_crown', 'ic_lantern'].filter(k => S.ENV_SPR[k]).length, styles: [...new Set(hang.map(p => p.spr))], up: up.length }; }""")
  print('     ', json.dumps(r))
  check(r['inns'] >= 5 and min(r['per']) >= 2, f"every inn common room ({r['inns']}) has hanging lights over its tables and a lantern over the bar ({r['per']})", r)
  check(r['lit'] == r['n'] and r['solid'] == 0, f"each of the {r['n']} hanging lights lights the room at night and blocks nobody", r)
  check(set(r['styles']) <= {'ic_wheel', 'ic_crown', 'ic_lantern'} and 'ic_lantern' in r['styles'], 'the lights are the inn-v1 kit pieces (cartwheel, iron crown, lantern)', r)
  print('      inn-v1 kit sprites loaded:', r['kit'], ' lanterns upstairs:', r['up'])
  # 2. who sleeps upstairs
  r = pg.evaluate("""() => { const S = __SF, L = S.STOREY_LODGERS, inn = S.STOREYS.find(st => st.kind === 'inn');
    const owners = S.LIFE.npcs.filter(e => e.life && !e.life.lodge && e.life.home && e.life.home.b && e.life.home.b.storey);
    const beds = L.map(e => S.storeyBedFor(e)), rooms = beds.map(b => b && b.room);
    return { lodgers: L.length, rooms: inn ? inn.rooms : 0, own: rooms.every((r, i) => r === L[i].life.room), owners: owners.length, ownerBeds: owners.filter(e => S.storeyBedFor(e)).length }; }""")
  print('     ', json.dumps(r))
  check(r['lodgers'] >= 3 and r['lodgers'] == r['rooms'] and r['own'], f"the King's Rest has a lodger in each of its {r['rooms']} guest rooms, each with the bed in his own room", r)
  check(r['owners'] >= 4 and r['ownerBeds'] == r['owners'], f"{r['owners']} townsfolk live in two-storey houses and each has a bed upstairs", r)
  # 3. an accelerated night: up to bed, down in the morning
  r = pg.evaluate("""() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; S.P.stepBudget = 1e9;
    const sec = S.WS.clock.secondsPerHour(), dt = .05; S.WS.clock.setHour(S.GT, 19.5); for (const e of S.LIFE.npcs) S.lifeResume(e);
    const who = S.LIFE.npcs.filter(e => e.life && S.storeyBedFor(e)), out = { who: who.length, night: null, morning: null, ms: 0, ticks: 0, worst: 0 };
    const snap = () => { const at = who.map(e => { const b = S.storeyBedFor(e), st = S.storeyOf(e.x, e.y); return { up: !!st, d: Math.hypot(b.x - e.x, b.y - e.y), act: e.life.doing, gone: !!e.gone }; });
      const beds = new Set(who.filter(e => S.storeyOf(e.x, e.y)).map(e => S.storeyBedFor(e))); return { up: at.filter(a => a.up).length, abed: at.filter(a => a.up && a.d < 1.3).length, gone: at.filter(a => a.gone).length, shared: who.filter(e => S.storeyOf(e.x, e.y)).length - beds.size, far: at.filter(a => !a.up).map(a => a.act).slice(0, 8) }; };
    const run = (hours, until) => { for (let t = 0; t < hours * sec; t += dt) { const t0 = performance.now(); S.update(dt); out.ms += performance.now() - t0; out.ticks++; } return until(); };
    out.night = run(5.5, snap);   // 19:30 to 01:00: the evening, then up to bed
    S.WS.clock.setHour(S.GT, 4.5); out.morning = run(4.25, snap);   // 04:30 to 08:45: up and down the stairs (the night between is skipped: they only sleep)
    out.ms /= out.ticks; return out; }""")
  print('     ', json.dumps(r))
  n = r['who']; nt = r['night'] or {}; mo = r['morning'] or {}
  check(nt.get('up', 0) >= n - 1 and nt.get('abed', 0) >= n - 1 and nt.get('shared', 1) == 0, f"by 01:00 {nt.get('abed')} of the {n} are upstairs beside their beds (nobody shares a bed)", r)
  check(mo.get('up', n) <= 1, f"by 08:45 they have come down again ({mo.get('up')} still upstairs)", r)
  check(r['ms'] < 8, f"the world tick stays under 8 ms ({r['ms']:.2f} ms per update over the night)", r)
  check(not errs, 'no page errors', errs[:5])
  b.close()
sys.exit(1 if fails else 0)
