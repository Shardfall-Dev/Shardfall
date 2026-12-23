# The tree kit mixed into every region (trees-v1, src/envkit-art-trees.js, docs/art/ENVKIT_TREES_V1.md): every tree of every region's pool has a
# picture, forests have enough shapes, both kits really stand in the world, and the props collide like the trees they are mixed with.
# usage: python3 tests/world-smoke/trees.py Shardfall_v0.328.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_function("() => __WT.art('trees') && __WT.art('trees2')", timeout=20000)
  r = pg.evaluate("""() => { const W = __WT, miss = [], thin = [], pools = {};
    for (const z in W.pools) { const s = new Set(W.pools[z]); pools[z] = s.size; for (const id of s) if (!W.sprite(id)) miss.push(z + ':' + id);
      if (![...s].some(id => id.startsWith('tree_n')) || ![...s].some(id => !id.startsWith('tree_n'))) thin.push(z); }
    const seen = {}; let n = 0, fresh = 0, side = 0, same = 0;
    for (let y = 10; y < 1600; y += 1) for (let x = 10; x < 2400; x += 1) if (W.tree(x, y)) { const id = W.species(x, y); if (!id) continue; n++; seen[id] = (seen[id] || 0) + 1; if (id.startsWith('tree_n')) fresh++;
      if (W.tree(x + 3, y)) { side++; if (W.species(x + 3, y) === id) same++; } }
    return { miss, thin, pools, seen, n, fresh, side, same, pairs: [['tree_ndead_a', 'tree_dead_oak'], ['tree_ndead_b', 'tree_dead_oak'], ['tree_noak_b', 'tree_marsh_oak'], ['tree_naspen_a', 'tree_autumn_birch']].filter(([a, b]) => JSON.stringify(W.cols(a)) !== JSON.stringify(W.cols(b))) } }""")
  check(not r['miss'], 'every tree of every pool has a picture', r['miss'])
  check(not r['thin'], 'every region mixes the older trees and the new ones', r['thin'])
  check(min(r['pools'].values()) >= 5, 'every region has at least 5 kinds of tree', r['pools'])
  check(len([k for k in r['seen'] if k.startswith('tree_n')]) == 18, 'all 18 new trees stand somewhere in the world', r['seen'])
  check(.3 < r['fresh'] / r['n'] < .7, 'new and old are mixed: %d of %d trees are new' % (r['fresh'], r['n']))
  check(r['same'] / max(1, r['side']) < .25, 'neighbours seldom match: %d of %d pairs three tiles apart are the same tree' % (r['same'], r['side']))
  check(not r['pairs'], 'a tree that stands as a prop blocks exactly like the one it is mixed with', r['pairs'])
  check(not errs, 'no page errors', errs)
  b.close()
sys.exit(1 if fails else 0)
