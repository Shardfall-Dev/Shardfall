# QA #506 campaign 4 / QA-025: where the offline game's treasure maps point (src/game.js newTreasureMap), in the built game.
# Draws N maps per level through the game's own newTreasureMap (__SF.newTreasureMap) with the game's random stream seeded per
# level, and writes [{level, seed, x, y, fallback, stair, storey}] for tools/qa/treasure_sweep.ts --spots to classify against the
# exported world (reach on foot from the towns, the housing mask).
# usage: python3 tools/qa/treasure_sweep_offline.py Shardfall_vX.html [seedsPerLevel=100000] [streamSeed=506] [out.json]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); N = int(sys.argv[2]) if len(sys.argv) > 2 else 100000; STREAM = int(sys.argv[3]) if len(sys.argv) > 3 else 506
out = sys.argv[4] if len(sys.argv) > 4 else 'treasure_offline_spots.json'
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/opt/pw-browsers/chromium'), args=['--no-sandbox'])
  pg = b.new_context(viewport={'width': 844, 'height': 390}).new_page(); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script(HOLD); pg.goto('file://' + f); pg.wait_for_timeout(400)
  pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  r = pg.evaluate("""([N, STREAM]) => { const S = __SF, mk = S.newTreasureMap; if (!mk) return { err: 'this build has no __SF.newTreasureMap' };
    const stair = new Set(S.STAIRS.map(o => Math.floor(o.y) * S.GW + Math.floor(o.x))), out = [], t0 = performance.now();
    for (let lvl = 1; lvl <= 5; lvl++) { let a = (STREAM * 10 + lvl) >>> 0;
      S.setRng(() => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
      for (let i = 0; i < N; i++) { const it = mk(lvl); const none = it.tx === undefined;
        out.push([lvl, it.seed, none ? -1 : it.tx, none ? -1 : it.ty, it.nospot ? 1 : 0, !none && stair.has(it.ty * S.GW + it.tx) ? 1 : 0, !none && typeof storeyOf === 'function' && storeyOf(it.tx, it.ty) ? 1 : 0]); } }
    S.setRng(null); return { rows: out, ms: Math.round(performance.now() - t0), ua: navigator.userAgent }; }""", [N, STREAM])
  b.close()
if 'err' in r: sys.exit(r['err'])
json.dump({'build': os.path.basename(f), 'seedsPerLevel': N, 'streamSeed': STREAM, 'ms': r['ms'], 'browser': r['ua'], 'pageErrors': errs[:5],
           'spots': [dict(zip(['level', 'seed', 'x', 'y', 'fallback', 'stair', 'storey'], row)) for row in r['rows']]}, open(out, 'w'))
print(f"{len(r['rows'])} offline maps in {r['ms']} ms -> {out}; page errors: {len(errs)}")
