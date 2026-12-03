"""Material tint in Chrome (GM equipment Stage 2, GM-003): every metal, hide and wood colours the gear art itself.
Backpack / paper-doll icons are the painted tile recoloured (no corner badge); the worn 3D pieces and overlays (helmet, shield,
weapon) are recoloured strips with exactly the same alpha as the plain sheet; default materials keep the art untouched.
    python3 tests/mattint-smoke/run.py Shardfall_vX.html [chrome]   (screenshots in $MATTINT_SHOTS, default /tmp/mattint-shots)"""
import http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(sys.argv[1]), ROOT).replace(os.sep, '/')
CHROME = os.environ.get('CHROME') or (sys.argv[2] if len(sys.argv) > 2 else None)
SHOTS = os.environ.get('MATTINT_SHOTS', '/tmp/mattint-shots'); os.makedirs(SHOTS, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Quiet)
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD)
fails = []
def ok(c, m): print(('ok   ' if c else 'FAIL ') + m); c or fails.append(m)

METALS = ['dull_copper', 'shadow_iron', 'copper', 'bronze', 'golden', 'agapite', 'verite', 'valorite', 'mithril']
HIDES = ['thick', 'wolf', 'spined', 'horned', 'troll', 'barbed', 'dragon']
# [js expression for the strip of one sheet, drawn with a material] — compare alpha and palette against the plain sheet row
STRIP = """([body, job, clip, item]) => { const im = __MATTINT.sheet(body, job, clip, false); if (!im) return null; const M = __MATTINT, C = __SF.HERO3D.cell[0];
  const spec = M.spec(item); if (!spec) return { spec: null }; const st = M.strip(body + '/' + job + '/' + clip + '/t', im, 0, spec, true); if (!st) return null;
  const a = document.createElement('canvas'); a.width = im.width; a.height = C; const g = a.getContext('2d'); g.drawImage(im, 0, 0, im.width, C, 0, 0, im.width, C);
  const p = g.getImageData(0, 0, im.width, C).data, q = st.getContext('2d').getImageData(0, 0, im.width, C).data; let sameA = true, diff = 0, n = 0, r = 0, gg = 0, b = 0;
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] !== q[i + 3]) sameA = false; if (!p[i + 3]) continue; n++; if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 30) { diff++; r += q[i]; gg += q[i + 1]; b += q[i + 2]; } }
  return { spec, sameA, frac: diff / Math.max(1, n), mean: diff ? [r / diff, gg / diff, b / diff] : null }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}), args=['--no-sandbox', '--mute-audio']); pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'look': {'body': 'male'}}); pg.wait_for_function('window.__SF && __SF.P && window.__MATTINT')
    # specs: defaults keep the art, every other material colours its channel
    sp = lambda it: pg.evaluate("it => __MATTINT.spec(it)", it)
    ok(sp({'id': 'plate_chest', 'material': 'iron'}) is None and sp({'id': 'leather_tunic', 'material': 'regular'}) is None and sp({'id': 'wooden_shield', 'material': 'pine'}) is None, 'iron, regular leather and pine keep the approved art')
    ok(all((sp({'id': 'plate_chest', 'material': m}) or {}).get('g') for m in METALS), 'every metal colours plate (%d metals)' % len(METALS))
    ok(all((sp({'id': 'leather_tunic', 'material': h}) or {}).get('w') for h in HIDES), 'every hide colours leather (%d hides)' % len(HIDES))
    ok((sp({'id': 'studded_tunic', 'material': 'regular', 'sec': 'valorite'}) or {}).get('g') == pg.evaluate("__SF.SF.METAL.valorite.col"), 'studded leather: the studs take their metal')
    ok(sp({'id': 'bone_chest'}) is None, 'fixed materials (bone) are left to their own art')
    wid = pg.evaluate("Object.keys(__SF.HERO3D.weapons).find(k => k === 'waraxe' || k === 'war_axe') || Object.keys(__SF.HERO3D.weapons)[0]")
    ok((sp({'id': wid, 'material': 'golden'}) or {}).get('g'), 'a weapon (%s) takes its metal' % wid)
    # icons: the painted tile, recoloured, no badge
    pg.wait_for_function('__MATTINT.MT.atlas', timeout=10000)
    icons = pg.evaluate("""() => { const out = {}; for (const [id, m] of [['plate_chest', 'valorite'], ['plate_chest', 'iron'], ['chain_tunic', 'golden'], ['leather_tunic', 'spined'], ['%s', 'verite']]) out[id + '/' + m] = __MATTINT.bagIcon({ id, material: m, qty: 1 }, 40); return out; }""" % wid)
    ok('data:image/png' in icons['plate_chest/valorite'] and 'matchip' not in icons['plate_chest/valorite'], 'valorite plate icon is the recoloured tile, no blue badge')
    ok('data:image/png' not in icons['plate_chest/iron'], 'iron plate icon is the plain painted tile')
    ok(all('data:image/png' in icons[k] for k in ('chain_tunic/golden', 'leather_tunic/spined', wid + '/verite')), 'gold mail, spined leather and a verite weapon icons are recoloured')
    hue = pg.evaluate("""() => { const R = __MATTINT.MT.rect; const out = {};
        for (const m of %r) { const u = __MATTINT.iconUrl(R, __MATTINT.spec({ id: 'plate_chest', material: m })); out[m] = u; } return out; }""" % METALS)
    ok(len(set(hue.values())) == len(METALS), 'nine metals give nine different plate icons')
    # world sprite: piece sheets and overlays, same alpha, a new palette that leans to the material colour
    pg.evaluate("() => { const P = __SF.P; P.equip = { chest: { id: 'plate_chest', material: 'valorite', qty: 1 }, legs: { id: 'plate_leggings', material: 'golden', qty: 1 }, arms: { id: 'plate_arms', material: 'verite', qty: 1 }, hands: { id: 'plate_gauntlets', material: 'copper', qty: 1 }, head: { id: 'plate_helm', material: 'valorite', qty: 1 }, weapon: { id: '%s', material: 'golden', qty: 1 } }; }" % wid)
    for _ in range(60):
        if pg.evaluate("() => { const c = document.createElement('canvas'); c.width = c.height = 200; return __SF.drawPlayer3D(c.getContext('2d'), __SF.P, 100, 150) && ['piece_plate_chest', 'piece_plate_legs', 'helm_plate_helm'].every(j => __MATTINT.sheet('male', j, 'Idle', false)); }"): break
        pg.wait_for_timeout(150)
    for body in ('male', 'female'):
        for job, item, want in [('piece_plate_chest', {'id': 'plate_chest', 'material': 'valorite'}, 'b'), ('piece_chain_chest', {'id': 'chain_tunic', 'material': 'verite'}, 'g'),
                                ('piece_leather_chest', {'id': 'leather_tunic', 'material': 'spined'}, 'g'), ('piece_plate_legs', {'id': 'plate_leggings', 'material': 'copper'}, 'r'),
                                ('helm_plate_helm', {'id': 'plate_helm', 'material': 'valorite'}, 'b')]:
            r = None
            for _ in range(40):
                r = pg.evaluate(STRIP, [body, job, 'Idle', item])
                if r: break
                pg.wait_for_timeout(150)
            ok(r and r['sameA'], '%s %s %s: identical alpha (silhouette unchanged)' % (body, job, item['material']))
            ch = {'r': 0, 'g': 1, 'b': 2}[want]
            ok(r and r['frac'] > .25 and r['mean'] and max(range(3), key=lambda i: r['mean'][i]) == ch, '%s %s %s: recoloured (%.0f%% of pixels, mean %s)' % (body, job, item['material'], 100 * (r or {}).get('frac', 0), [round(x) for x in ((r or {}).get('mean') or [])]))
    two = pg.evaluate("""() => { const M = __MATTINT, im = __MATTINT.sheet('male', 'piece_plate_chest', 'Idle', false), C = __SF.HERO3D.cell[0];
        const a = M.strip('x/a', im, 2, M.spec({ id: 'plate_chest', material: 'golden' }), true).getContext('2d').getImageData(0, 0, im.width, C).data, b = M.strip('x/b', im, 2, M.spec({ id: 'plate_chest', material: 'shadow_iron' }), true).getContext('2d').getImageData(0, 0, im.width, C).data;
        let sameA = true, d = 0; for (let i = 0; i < a.length; i += 4) { if (a[i + 3] !== b[i + 3]) sameA = false; d += Math.abs(a[i] - b[i]); } return [sameA, d]; }""")
    ok(two[0] and two[1] > 0, 'two materials of one piece: same alpha, different palette')
    ok(pg.evaluate("() => { const M = __MATTINT.MT; return M.strips.size > 0 && M.px <= M.MAXPX; }"), 'strip cache is bounded')
    # frame time on a full tinted suit (strips cached after the first draw)
    ms = pg.evaluate("() => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); for (let i = 0; i < 8; i++) { __SF.P.sect = i; __SF.drawPlayer3D(g, __SF.P, 100, 150); } const t = performance.now(); for (let i = 0; i < 200; i++) { __SF.P.sect = i % 8; __SF.drawPlayer3D(g, __SF.P, 100, 150); } return (performance.now() - t) / 200; }")
    ok(ms < 2, 'full tinted suit draws in %.3f ms per frame once cached' % ms)
    # a lineup screenshot of every metal on the plate chest and every hide on leather (for review)
    pg.evaluate("""() => { const M = __MATTINT, C = __SF.HERO3D.cell[0], cv = document.createElement('canvas'), list = [['plate_chest', 'piece_plate_chest', null]].concat(%r.map(m => ['plate_chest', 'piece_plate_chest', m])),
        hides = [['leather_tunic', 'piece_leather_chest', null]].concat(%r.map(m => ['leather_tunic', 'piece_leather_chest', m])); cv.width = C * 10; cv.height = C * 2; const g = cv.getContext('2d'); g.fillStyle = '#3d5a3d'; g.fillRect(0, 0, cv.width, cv.height);
        [list, hides].forEach((L, row) => L.forEach(([id, job, m], i) => { for (const j of [job, 'piece_common_hair']) { const im = __MATTINT.sheet('male', j, 'Idle', false); const st = j === job && m ? M.strip('shot/' + j, im, 0, M.spec({ id, material: m }), true) : null; if (st) g.drawImage(st, 0, 0, C, C, i * C, row * C, C, C); else g.drawImage(im, 0, 0, C, C, i * C, row * C, C, C); } }));
        const img = document.createElement('img'); img.id = 'mtshot'; img.src = cv.toDataURL(); img.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:' + cv.width * 2 + 'px;image-rendering:pixelated'; document.body.appendChild(img); }""" % (METALS, HIDES))
    pg.wait_for_timeout(300); pg.locator('#mtshot').screenshot(path=os.path.join(SHOTS, 'lineup.png')); pg.evaluate("document.getElementById('mtshot').remove()")
    pg.evaluate("() => { __SF.P.equip.shield = undefined; for (const [id, m] of [['plate_chest', 'valorite'], ['chain_tunic', 'golden'], ['leather_tunic', 'spined'], ['plate_helm', 'verite']]) __SF.P.bag && __SF.P.bag.push && __SF.P.bag.push({ id, material: m, qty: 1, uid: 'mt' + id }); __SF.toggleEqWin && __SF.toggleEqWin(true); __SF.openPanel && __SF.openPanel('bag'); }")
    pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(SHOTS, 'ingame.png'))
    pg.evaluate("() => { __SF.toggleEqWin && __SF.toggleEqWin(false); __SF.closePanel && __SF.closePanel(); __SF.P.equip.weapon = { id: 'warmace', material: 'golden', qty: 1 }; }"); pg.wait_for_timeout(1200)
    s = pg.evaluate("() => __SF.screenOf(__SF.P)"); pg.screenshot(path=os.path.join(SHOTS, 'world.png'), clip={'x': max(0, s['x'] - 90), 'y': max(0, s['y'] - 150), 'width': 180, 'height': 190})
    ok(not errs, 'no page errors %s' % errs[:2])
    b.close()
print('ALL PASS' if not fails else '%d FAILED' % len(fails)); sys.exit(1 if fails else 0)
