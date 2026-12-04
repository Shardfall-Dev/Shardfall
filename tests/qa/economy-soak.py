# Seeded economy soak: runs the real simulation for N game days and logs, per game day, the total gold in the world and the gold
# the open-market fallback created from outside (MKT.stats.extGold) separately from gold moved between purses.
# usage: python3 tests/qa/economy-soak.py Shardfall_vX.html [--days 30] [--seed 7] [--report /tmp/economy-soak.json]
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright
a = sys.argv[1:]; path = os.path.abspath(a[0]); arg = lambda k, d: a[a.index(k) + 1] if k in a else d
days = int(arg('--days', 30)); seed = int(arg('--seed', 7)); report = arg('--report', '/tmp/economy-soak.json')
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.dirname(path))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(path))
GOLD = """() => { const S = __SF, P = S.P, g = c => c ? SF.count(c, 'gold') : 0; let gold = g(P.pack) + g(P.bank);
  for (const x of S.ADV.list) gold += g(x.pack) + (x.adv.bank || 0);
  for (const e of S.LIFE.npcs) if (!e.gone && Number.isFinite(e.life.gold)) gold += e.life.gold;
  for (const c of S.ents) if (c.kind === 'corpse' && !c.gone && c.cont) gold += g(c.cont);
  const m = S.MKT.stats; return { gt: S.GT, gold, ext: m.extGold || 0, advSold: m.advSold, advBought: m.advBought, made: Math.round(m.made) }; }"""
RUN = """async ([secs, seed]) => { const S = __SF; let s = seed >>> 0; S.setRng(() => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const steps = Math.round(secs / .05); for (let i = 0; i < steps; i += 2000) { const n = Math.min(2000, steps - i); for (let k = 0; k < n; k++) S.simStep(.05); await new Promise(r => setTimeout(r, 0)); } }"""
rows = []
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox']); pg = b.new_page()
  errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto(URL); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
  pg.evaluate("o => __CC.quick(o)", {'name': 'Soak', 'template': 'swordsman', 'town': 'quay'})
  rows.append(pg.evaluate(GOLD))
  for d in range(1, days + 1):
    pg.evaluate(RUN, [7200, seed + d]); r = pg.evaluate(GOLD); rows.append(r)
    print('day %2d gold=%8d (%+d)  external created so far=%8d (+%d today)  advSold=%d advBought=%d' % (d, r['gold'], r['gold'] - rows[-2]['gold'], r['ext'], r['ext'] - rows[-2]['ext'], r['advSold'], r['advBought']), flush=True)
    json.dump({'seed': seed, 'days': rows, 'errors': errs}, open(report, 'w'), indent=1)
  b.close()
print('page errors:', errs[:3]); sys.exit(1 if errs else 0)
