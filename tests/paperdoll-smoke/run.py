"""3D paper doll in Chrome (GM equipment Stage 4): the Character window draws the character's own world figure (front view),
so each worn piece layers on the body in its material colour; v-next: the painted paper doll (src/paperdoll.js) is the big figure,
the 3D figure stays beside it small, and a second click on a person opens their painted doll. Checks: a canvas is drawn, it changes with the gear, valorite
plate leans blue, a mixed set shows mail, leather and a coif together, the doll matches what the world draws, and both bodies work.
    python3 tests/paperdoll-smoke/run.py Shardfall_vX.html [chrome]   (screenshots in $PAPERDOLL_SHOTS, default /tmp/paperdoll-shots)"""
import http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(sys.argv[1]), ROOT).replace(os.sep, '/')
CHROME = os.environ.get('CHROME') or (sys.argv[2] if len(sys.argv) > 2 else None)
SHOTS = os.environ.get('PAPERDOLL_SHOTS', '/tmp/paperdoll-shots'); os.makedirs(SHOTS, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Quiet)
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD)
fails = []
def ok(c, m): print(('ok   ' if c else 'FAIL ') + m); c or fails.append(m)
mk = lambda i, m=None: {'id': i, 'material': m, 'qty': 1} if m else {'id': i, 'qty': 1}
PLAIN = {}
VAL = {'chest': mk('plate_chest', 'valorite'), 'legs': mk('plate_leggings', 'valorite'), 'arms': mk('plate_arms', 'valorite'), 'hands': mk('plate_gauntlets', 'valorite'),
       'head': mk('plate_helm', 'valorite'), 'neck': mk('plate_gorget', 'valorite'), 'belt': mk('belt'), 'weapon': mk('warmace', 'valorite'), 'shield': mk('heater_shield', 'valorite')}
MIX = {'chest': mk('chain_tunic', 'golden'), 'legs': mk('leather_leggings', 'spined'), 'head': mk('chain_coif', 'verite'), 'weapon': mk('sword', 'copper')}
ROBE = {'robe': mk('robe')}
PAINT = """() => { const c = document.querySelector('#eqpaint'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, r = 0, b = 0, key = 0;
  for (let i = 0; i < d.length; i += 16) { if (d[i + 3] < 128) continue; n++; r += d[i]; b += d[i + 2]; key = (key * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; } return { n, r: r / Math.max(1, n), b: b / Math.max(1, n), key }; }"""
STATS = """() => { const c = document.querySelector('#eqpd'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, r = 0, g = 0, b = 0, key = 0;
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; key = (key * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; } return { n, r: r / Math.max(1, n), g: g / Math.max(1, n), b: b / Math.max(1, n), key }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}), args=['--no-sandbox', '--mute-audio'])
    for body in ('male', 'female'):
        pg = b.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
        pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'look': {'body': body}}); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(1200)
        pg.keyboard.press('c'); pg.wait_for_timeout(400)
        if not pg.is_visible('#eqwin'): pg.keyboard.press('c'); pg.wait_for_timeout(400)
        res = {}; paint = {}
        for name, eq in [('plain', PLAIN), ('valorite', VAL), ('mixed', MIX), ('robe', ROBE)]:
            pg.evaluate("e => { __SF.P.equip = e; }", eq); st = None
            prev = None
            for _ in range(80):   # sample once the doll is stable (same pixels twice, 300 ms apart), not mid-load while sheets and tints arrive
                pg.wait_for_timeout(300); st = pg.evaluate(STATS)
                if st and st['n'] > 600 and prev is not None and st['key'] == prev: break
                prev = st and st['key']
            res[name] = st; ok(st is not None and st['n'] > 600, '%s %s: the doll canvas is drawn (%s px)' % (body, name, st and st['n']))
            pt = pg.evaluate(PAINT); paint[name] = pt; ok(pt is not None and pt['n'] > 2500, '%s %s: the painted paper doll is drawn (%s px)' % (body, name, pt and pt['n']))
            pg.query_selector('#eqwin').screenshot(path='%s/%s_%s.png' % (SHOTS, body, name))
        keys = {k: v['key'] for k, v in res.items() if v}
        ok(len(set(keys.values())) == 4, '%s: four gear sets give four different dolls' % body)
        pk = {k: v['key'] for k, v in paint.items() if v and k != 'robe'}   # robes are not painted yet: that doll shows the plain body
        ok(len(set(pk.values())) == 3, '%s: plain, valorite and mixed gear give three different painted dolls' % body)
        pv = paint.get('valorite'); ok(pv and pv['b'] > (paint['plain'] or {}).get('b', 999) and pv['b'] > pv['r'], '%s: valorite plate is blue on the painted doll (r %.0f b %.0f)' % (body, pv and pv['r'] or 0, pv and pv['b'] or 0))
        v = res['valorite']; ok(v and v['b'] > v['r'] * 1.15, '%s: valorite plate leans blue (r %.0f g %.0f b %.0f)' % (body, v['r'], v['g'], v['b']))
        # the doll is the world's figure: the same call the world makes
        same = pg.evaluate("""() => { const c = document.querySelector('#eqpd'), d = document.createElement('canvas'); d.width = c.width; d.height = c.height; __SF.paintPlayerDoll(d);
          return c.toDataURL() === d.toDataURL(); }"""); ok(same, '%s: the Character window shows exactly what paintPlayerDoll draws' % body)
        pg.evaluate("e => { __SF.P.equip = e; }", VAL); pg.wait_for_timeout(1500)
        pg.evaluate("() => { __SF.P.ghost = true; }"); pg.keyboard.press('c'); pg.wait_for_timeout(300); pg.keyboard.press('c'); pg.wait_for_timeout(1500)
        ok(pg.evaluate(STATS) is not None, '%s: a ghost still gets a doll' % body)
        gaps = pg.evaluate("() => { const S = __SF.SF, A = S.PAPERDOLL_ART; return S.WEAPON_ROWS.map(r => r[0]).filter(id => { const f = S.PD_WEAPON_FAMILY[id]; return !f || !A.held[f]; }); }")
        ok(not gaps, '%s: every weapon has a painted held weapon %s' % (body, gaps))
        fists = pg.evaluate("() => { const A = __SF.SF.PAPERDOLL_ART.layers, out = []; for (const b of ['m', 'f']) for (const s of ['base', 'plate', 'chain', 'ring', 'leather', 'studded', 'bone', 'dragon']) { const e = A[b]['fist_' + s]; if (!e || !e.grip || !e.hull) out.push(b + ' ' + s); } return out; }")
        ok(not fists, '%s: a closed fist for the bare hand and every glove set, both bodies %s' % (body, fists))
        # someone else's paper doll: the nearest townsperson, then the window closes with Escape
        who = pg.evaluate("""() => { const S = __SF, P = S.P; const c = S.ents.filter(e => e.kind === 'npc' && e.actorId).sort((a, b) => S.dist(a, P) - S.dist(b, P)); return c.length && openPaperdoll(c[0]) ? c[0].name : null; }""")
        ok(who is not None, '%s: a townsperson\'s paper doll opens (%s)' % (body, who))
        try:
            pg.wait_for_function("(() => { const c = document.querySelector('#pdwin canvas'); if (!c) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 128) n++; return n > 2500; })()", timeout=10000); ok(True, '%s: their painted doll is drawn' % body)
        except Exception as e: ok(False, '%s: their painted doll is drawn (%s)' % (body, str(e)[:60]))
        pg.query_selector('#pdwin').screenshot(path='%s/%s_npc.png' % (SHOTS, body))
        # their paper doll is moved by its title bar, like every other window, and opens where it was left
        r0 = pg.evaluate("() => { const r = document.querySelector('#pdwin').getBoundingClientRect(); return [r.left, r.top]; }")
        h = pg.query_selector('#pdwin .pdh b').bounding_box(); pg.mouse.move(h['x'] + 10, h['y'] + 8); pg.mouse.down()
        pg.mouse.move(h['x'] - 300, h['y'] + 120, steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
        r1 = pg.evaluate("() => { const r = document.querySelector('#pdwin').getBoundingClientRect(); return [r.left, r.top]; }")
        ok(abs(r1[0] - (r0[0] - 310)) < 25 and abs(r1[1] - (r0[1] + 120)) < 25, '%s: dragging the title bar moves their paper doll %s -> %s' % (body, r0, r1))
        pg.evaluate("() => { closePaperdoll(); const S = __SF, P = S.P; const c = S.ents.filter(e => e.kind === 'npc' && e.actorId).sort((a, b) => S.dist(a, P) - S.dist(b, P)); openPaperdoll(c[0]); }"); pg.wait_for_timeout(150)
        r2 = pg.evaluate("() => { const r = document.querySelector('#pdwin').getBoundingClientRect(); return [r.left, r.top]; }")
        ok(abs(r2[0] - r1[0]) < 2 and abs(r2[1] - r1[1]) < 2, '%s: it opens again where it was left %s' % (body, r2))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200); ok(not pg.is_visible('#pdwin'), '%s: Escape closes their paper doll' % body)
        ok(not errs, '%s: no page errors %s' % (body, errs[:2])); pg.close()
    b.close()
print('\n%d failed' % len(fails) if fails else '\nall paper doll checks passed'); sys.exit(1 if fails else 0)
