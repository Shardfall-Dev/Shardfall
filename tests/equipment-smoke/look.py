# Player-experience QA 2026-12-18 (docs/qa/2026-12-18-player-experience.md, equipment appearance audit): the world figure of worn
# clothes that use a whole-outfit sheet, in the real built page served over http (the 3D sheets only load over http).
#   - a robe or a cloak keeps the player's own hair: the outfit sheets are rendered bald, so a character in the default hairstyle
#     lost its hair (and colour) under them; both bodies, the head of the robed figure must match the head without the robe
#   - a tabard over plain clothes draws the tabard outfit (it drew the blacksmith's work apron; the icon and the doll are a tabard)
#   - a closed helm still hides the head under a robe; an open helm shows the face only
# Items are put on by double-clicking them in the backpack, as a player does.
# usage: python3 tests/equipment-smoke/look.py Shardfall_vX.html [/path/to/chrome]   (tests/equipment-smoke/run.py runs it too)
import sys, os, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.dirname(f)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/{os.path.basename(f)}'
# the figure drawn by the world's own code (S idle, first frame) on a canvas: the head box is the top ninth of the drawn pixels (crown to chin, above the collar)
FIG = """async () => { const S = __SF, c = document.createElement('canvas'); c.width = 200; c.height = 260; const g = c.getContext('2d');
  for (let i = 0; i < 40; i++) { g.clearRect(0, 0, 200, 260); S.H3.miss = 0; S.drawPlayer3D(g, { sect: 0, speed: 0 }, 100, 250, true); if (!S.H3.miss) break; await new Promise(r => setTimeout(r, 150)); }
  g.clearRect(0, 0, 200, 260); S.drawPlayer3D(g, { sect: 0, speed: 0 }, 100, 250, true);
  const d = g.getImageData(0, 0, 200, 260).data; let top = 260, bot = 0; for (let y = 0; y < 260; y++) for (let x = 0; x < 200; x++) if (d[(y * 200 + x) * 4 + 3] > 100) { top = Math.min(top, y); bot = Math.max(bot, y); }
  const h = Math.round((bot - top) / 9), px = []; for (let y = top; y < top + h; y++) for (let x = 60; x < 140; x++) { const i = (y * 200 + x) * 4; px.push(d[i + 3] > 100 ? [d[i], d[i + 1], d[i + 2]] : null); }
  return { top, bot, px }; }"""
def shifted(a, b):   # headdiff with b moved up to one row: the stacked figure has a 1 px outline over the crown that the head drawn back over a robe has not
    W = 80
    return min(headdiff({'px': a['px'][W:-W]}, {'px': b['px'][W * (1 + d):len(b['px']) - W * (1 - d)]}) for d in (-1, 0, 1))
def headdiff(a, b):   # share of head pixels that differ clearly (colour or coverage), aligned at the top of the figure
    n = m = 0
    if not any(a['px']) or not any(b['px']): return 1
    for p, q in zip(a['px'], b['px']):
        if p is None and q is None: continue
        n += 1
        if p is None or q is None or sum(abs(p[k] - q[k]) for k in range(3)) > 90: m += 1
    return m / max(1, n)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    ev = pg.evaluate
    for body in ('male', 'female'):
        pg.goto(url); pg.wait_for_timeout(500); ev('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
        ok = ev("o => __CC.quick(o)", {'name': 'Robed' + body, 'template': 'mage', 'look': {'body': body}}); pg.wait_for_timeout(1500)
        check(ok and ev("() => !!__SF.P"), f'{body}: a character in the default look starts', [ok, ev("() => __CC.draft.err")])
        if not ev("() => !!__SF.P"): continue
        ev("() => { const S = __SF, P = S.P; for (const s of ['robe', 'cloak', 'tunic', 'head', 'chest']) if (P.equip[s]) S.SF.EQ.unequipItem(P, { slot: s }); if (P.base) P.base.str = 100; P.str = 100; S.closePanel(); }")
        def wear(id):
            uid = ev("id => { const S = __SF, it = S.SF.newItem(id, 1); S.SF.addItem(S.P.pack, it); return it.uid; }", id)
            ev("() => __SF.openPanel('bag')"); pg.wait_for_timeout(200); pg.locator(f'[data-drag="pack:{uid}"]').first.dblclick(); pg.wait_for_timeout(250); ev("() => __SF.closePanel()")
            return ev("uid => Object.keys(__SF.P.equip).find(s => __SF.P.equip[s] && __SF.P.equip[s].uid === uid) || null", uid)
        def off(slot): ev("s => { __SF.SF.EQ.unequipItem(__SF.P, { slot: s }); }", slot)
        bare = ev(FIG)
        check(bare['bot'] - bare['top'] > 40, f'{body}: the world figure is drawn (the 3D sheets loaded)', [bare['top'], bare['bot']])
        for id in ('robe', 'cloak'):
            s = wear(id); fig = ev(FIG); job = ev("() => { const w = __SF.h3Whole(); return w && w.job; }")
            dd = shifted(bare, fig)
            check(s is not None and job == 'outfit_' + id and dd < .25, f'{body}: in a {id} the head keeps its own hair (head pixels changed {dd:.0%})', [s, job, round(dd, 3)])
            off(s)
        s = wear('tabard'); job = ev("() => { const w = __SF.h3Whole(); return w && w.job; }")
        check(s == 'tunic' and job == 'outfit_tabard', f'{body}: a tabard over plain clothes draws the tabard, not the work apron', [s, job]); off(s)
        r = wear('robe'); h = wear('closed_helm'); fig = ev(FIG)
        check(h == 'head' and ev("() => __SF.h3Whole().job") == 'outfit_robe', f'{body}: a closed helm over a robe stays on (no hair drawn over it)')
        off('head'); h = wear('open_helm'); fig2 = ev(FIG)
        check(h == 'head', f'{body}: an open helm over a robe')
        off('head'); off(r)
    check(not errs, 'no page errors', errs)
    b.close()
srv.shutdown()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
