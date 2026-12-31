# Nobody is placed in water, in a wall or on a lamp post (QA-03, 2026-12-29: two Royal Guards of the drawbridge stood in the moat, the Exchange
# Bridge watchman in a lamp post). Every person of the realm where they are first put, by the game's own collision, exactly: no half-metre of
# grace, which is how they passed before. Then the server's lists, by the shared collision the server itself uses.
# usage: python3 tests/world-smoke/npc_stands.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); fails = 0
load = lambda n: json.load(open(os.path.join(ROOT, 'server', 'data', n)))
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900]), flush=True); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script("window.requestAnimationFrame = () => 0;")   # nobody has taken a step yet
  pg.goto('file://' + f); pg.wait_for_function("() => window.__CC && window.__SF"); pg.evaluate("__CC.quick({ name: 'Tess' })"); pg.wait_for_timeout(300)
  bad = "const T = (x, y) => Object.keys(S.T).find(k => S.T[k] === S.tAt(Math.floor(x), Math.floor(y))), bad = L => L.filter(q => !S.canStand({ kind: 'npc' }, q[1], q[2])).map(q => [...q, T(q[1], q[2])]);"
  r = pg.evaluate("() => { const S = __SF; " + bad + " const L = S.ents.filter(e => (e.kind === 'npc' || e.kind === 'ally') && !e.gone).map(e => [e.name, e.x, e.y]), N = S.ANN.npcs.map(n => [n.name || n.role, n.x, n.y]); return { n: L.length, bad: bad(L), plan: N.length, pbad: bad(N) }; }")
  check(r['n'] > 200 and not r['bad'], f"all {r['n']} people of the realm stand on ground a body can stand on", r['bad'])
  check(r['plan'] > 100 and not r['pbad'], f"and so do the {r['plan']} posts they are put at", r['pbad'])
  # a post nobody can walk to is as wrong as one in the water: each can reach open ground a few steps off
  r = pg.evaluate("""() => { const S = __SF, out = []; for (const e of S.ents) if (e.kind === 'npc' && !e.gone) { const ok = [0, 1, 2, 3, 4, 5, 6, 7].some(k => { const a = k * Math.PI / 4; return S.segFree(e.x, e.y, e.x + Math.cos(a) * .8, e.y + Math.sin(a) * .8, true); }); if (!ok) out.push([e.name, e.x, e.y]); } return out; }""")
  check(not r, 'and each of them can take a step', r)
  a = pg.evaluate("() => { const S = __SF, A = S.AB_PLAN.anchors; return Object.keys(A).filter(k => k.startsWith('post_')).filter(k => !S.canStand({ kind: 'npc' }, A[k][0], A[k][1])); }")
  check(not a, 'every guard post in the plan of Abeerdoom itself', a)
  d = pg.evaluate("() => { const S = __SF, [x0, y0, x1, y1] = S.AB_PLAN.bridges.find(b => b.id === 'draw').rect, L = S.ents.filter(e => e.role === 'guard' && Math.abs(e.x - 385.5) < 3 && Math.abs(e.y - 990.5) < 6); return { n: L.length, on: L.filter(e => e.x >= x0 && e.x < x1 + 1 && e.y >= y0 && e.y < y1 + 1).length, y: L.map(e => e.y) }; }")
  check(d['n'] == 2 and not d['on'] and min(d['y']) < 988 and max(d['y']) > 993, 'the drawbridge has its two guards, one each side of its foot, off the planks', d)
  # the server's word: the town watch and the counters (the townsfolk's days are checked by tools/export-world.py as it writes them)
  W, E = load('resources.json')['watch'], load('economy.json')['posts']
  L = [[q[3], q[0], q[1]] for q in W['posts']] + [[q.get('name') or q['key'], q['x'], q['y']] for q in E]
  r = pg.evaluate("L => { const S = __SF; " + bad + " return bad(L); }", L)
  check(len(L) > 60 and not r, f"the server's {len(W['posts'])} watch posts and {len(E)} counters stand too", r)
  check(not errs, 'no page errors', errs[:4]); b.close()
print('PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
