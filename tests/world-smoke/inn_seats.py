# Seated inn patrons (src/townlife.js lifeSit, chairs from annInnFurnish in src/mynoc.js) in the built game (Playwright + Chrome):
# every chair of the six inns is a seat; across an accelerated evening the townsfolk who visit the inns walk to free chairs, sit facing the table, then get up
# and leave; some chairs stay empty; nobody shares a chair or stays seated for ever; the world tick stays cheap.
# usage: python3 tests/world-smoke/inn_seats.py Shardfall_v0.147.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.147.html')
args = [a for a in sys.argv[2:] if not a.startswith('--')]; chrome = args[0] if args else '/usr/bin/google-chrome'
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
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
  r = pg.evaluate("""() => { const S = __SF, seats = [...S.ANN.seatMap.values()], bad = seats.filter(s => !S.canStand({ kind: 'npc' }, s.x, s.y));
    const clusters = []; for (const s of seats) { const c = clusters.find(c => Math.hypot(c.x - s.x, c.y - s.y) < 12); if (c) c.n++; else clusters.push({ x: s.x, y: s.y, n: 1 }); }
    return { n: seats.length, bad: bad.length, clusters: clusters.map(c => c.n), faces: seats.every(s => Math.hypot(s.tx - s.x, s.ty - s.y) > .5 && Math.hypot(s.tx - s.x, s.ty - s.y) < 2.6) }; }""")
  check(r['n'] >= 60 and len(r['clusters']) >= 6 and r['faces'], f"the six inns give {r['n']} seats in {len(r['clusters'])} rooms, each facing its table", r)
  print('     seats you cannot stand on:', r['bad'])
  r = pg.evaluate("""() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; S.P.stepBudget = 1e9;
    const sec = S.WS.clock.secondsPerHour(), seats = [...S.ANN.seatMap.values()], dt = .05; S.WS.clock.setHour(S.GT, 16.5); for (const e of S.LIFE.npcs) S.lifeResume(e);
    const since = new Map(), out = { peak: 0, ever: new Set(), longest: 0, shared: 0, off: 0, pose: 0, ms: 0, ticks: 0, byH: {}, timeouts: 0, stuck: 0 };
    for (let t = 0; t < 7 * sec; t += dt) { const t0 = performance.now(); S.update(dt); out.ms += performance.now() - t0; out.ticks++;
      if (out.ticks % Math.round(sec * .1 / dt)) continue; const h = Math.floor(S.hourOfDay()), sat = S.LIFE.npcs.filter(e => e.seated && !e.gone);
      out.peak = Math.max(out.peak, sat.length); out.byH[h] = Math.max(out.byH[h] || 0, sat.length); const used = new Set();
      for (const e of sat) { out.ever.add(e.actorId || e.id); const s = e.life.seat; if (!s) { out.off++; continue; } if (used.has(s)) out.shared++; used.add(s);
        if (Math.hypot(s.x - e.x, s.y - e.y) > .05) out.off++; const want = Math.atan2(s.ty - e.y, s.tx - e.x); if (e.sect !== undefined) out.pose++;
        const k = e.id; if (!since.has(k)) since.set(k, S.GT); out.longest = Math.max(out.longest, (S.GT - since.get(k)) / sec); }
      for (const k of [...since.keys()]) if (!sat.some(e => e.id === k)) since.delete(k); }
    out.ever = out.ever.size; out.after = S.LIFE.npcs.filter(e => e.seated).length; out.seats = seats.length; out.ms = out.ms / out.ticks; return out; }""")
  print('     ', json.dumps(r))
  check(r['peak'] >= 6 and r['ever'] >= 10, f"across the evening {r['ever']} townsfolk sat down, {r['peak']} at once", r)
  check(r['peak'] <= r['seats'] * .7, f"some chairs stay empty (at most {r['peak']} of {r['seats']} taken at once)", r)
  check(r['shared'] == 0 and r['off'] == 0, 'nobody shares a chair; everyone seated is on his chair', r)
  check(r['longest'] < 2.2 and r['after'] == 0, f"they get up again: the longest sitting was {r['longest']:.2f} game hours, {r['after']} still seated at 23:30", r)
  check(r['ms'] < 8, f"the world tick stays under 8 ms ({r['ms']:.2f} ms per update, whole evening, all towns)", r)
  if shots:
    os.makedirs(shots, exist_ok=True)
    pg.evaluate("() => { const S = __SF; S.P.hidden = false; window.__rafHold = false; if (window.__rafCb) requestAnimationFrame(window.__rafCb); }")
  check(not errs, 'no page errors', errs[:5])
  b.close()
sys.exit(1 if fails else 0)
