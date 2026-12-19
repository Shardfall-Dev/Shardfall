"""Paper doll v2 (classic doll pose, src/paperdoll-v2.js) in Chrome, on a fixture art table so it runs before the real layers exist:
the bare base draws alone; a worn piece's layer appears where it was rendered, in its material (valorite leans blue); footwear
shows only while the feet slot is worn (UX-03: unequipping boots leaves bare feet); trousers and a shirt are layers, not baked in;
a piece with no layer is listed as missing; hovering a layer finds its item; and with no v2 layers for a body the v1 doll draws.
    python3 tests/paperdoll-smoke/v2.py Shardfall_vX.html [chrome]"""
import base64, http.server, io, os, socketserver, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(sys.argv[1]), ROOT).replace(os.sep, '/')
CHROME = os.environ.get('CHROME') or (sys.argv[2] if len(sys.argv) > 2 else None)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Quiet)
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD)
fails = []
def ok(c, m): print(('ok   ' if c else 'FAIL ') + m); c or fails.append(m)

def webp(w, h, col):
    b = io.BytesIO(); Image.new('RGBA', (w, h), col).save(b, 'WEBP', lossless=True); return base64.b64encode(b.getvalue()).decode()
# fixture boxes in the 600 x 840 frame: (x, y, w, h, colour)
BOX = {'piece_plate_chest': (220, 220, 160, 180, (150, 150, 150, 255)), 'piece_boots_feet': (230, 760, 140, 50, (90, 55, 30, 255)),
       'piece_common_legs': (230, 470, 140, 260, (70, 70, 90, 255)), 'piece_common_chest': (225, 230, 150, 160, (200, 190, 160, 255)),
       'piece_common_arms': (120, 240, 80, 120, (200, 190, 160, 255))}
FIX = {'version': 'test', 'frame': [600, 840], 'bodies': {'m': {'body': webp(600, 840, (0, 0, 0, 0)), 'layers': {}}}}
bodyim = Image.new('RGBA', (600, 840), (0, 0, 0, 0)); bodyim.paste((210, 160, 130, 255), (250, 100, 350, 820))
bb = io.BytesIO(); bodyim.save(bb, 'WEBP', lossless=True); FIX['bodies']['m']['body'] = base64.b64encode(bb.getvalue()).decode()
for k, (x, y, w, h, c) in BOX.items(): FIX['bodies']['m']['layers'][k] = {'x': x, 'y': y, 'w': w, 'h': h, 'img': webp(w, h, c)}
mk = lambda i, m=None: {'id': i, 'material': m, 'qty': 1} if m else {'id': i, 'qty': 1}
AT = """([x, y]) => { const c = document.querySelector('#eqpaint'); if (!c || !c._pdFrame) return null; const k = c.width / c._pdFrame[0];
  const d = c.getContext('2d').getImageData(Math.floor(x * k), Math.floor(y * k), 1, 1).data; return [d[0], d[1], d[2], d[3]]; }"""
with sync_playwright() as p:
    br = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}), args=['--no-sandbox', '--mute-audio'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate("f => { __SF.SF.PAPERDOLL_V2 = f; }", FIX)   # before creating: the creator's portrait is the v2 doll, which loads its art once
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'look': {'body': 'male'}}); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(1000)
    def show(eq):
        pg.evaluate("e => { __SF.P.equip = e; }", eq)
        if not pg.is_visible('#eqwin'): pg.keyboard.press('c')
        pg.wait_for_timeout(1500)
    show({})
    ok(pg.evaluate("() => !!(document.querySelector('#eqpaint') || {})._pdFrame"), 'the v2 doll draws for a body with v2 layers')
    px = pg.evaluate(AT, [300, 600]); ok(px and px[0] > 180 and px[3] > 200, 'bare: the painted base body shows (%s)' % px)
    px = pg.evaluate(AT, [300, 790]); ok(px and abs(px[0] - 210) < 25, 'bare: no footwear is drawn (%s)' % px)
    show({'feet': mk('boots'), 'trousers': mk('trousers'), 'shirt': mk('shirt')})
    px = pg.evaluate(AT, [300, 790]); ok(px and abs(px[0] - 90) < 25, 'boots worn: the boots layer shows (%s)' % px)
    px = pg.evaluate(AT, [300, 600]); ok(px and abs(px[2] - 90) < 25 and px[0] < 120, 'trousers worn: the trousers layer shows (%s)' % px)
    show({'trousers': mk('trousers'), 'shirt': mk('shirt')})
    px = pg.evaluate(AT, [300, 790]); ok(px and abs(px[0] - 210) < 25, 'boots taken off: bare feet again (UX-03) (%s)' % px)
    show({'chest': mk('plate_chest', 'valorite'), 'necklace': mk('necklace'), 'legs': mk('plate_leggings')})
    px = pg.evaluate(AT, [300, 300]); ok(px and px[2] > px[0] + 15, 'valorite plate chest leans blue (%s)' % px)
    miss = pg.evaluate("() => document.querySelector('#eqpaint').dataset.missing || ''")
    ok('eggings' in miss and 'ecklace' in miss, 'pieces with no layer are listed as missing, jewellery too when its layer is absent (%s)' % miss)
    hit = pg.evaluate("""() => { const c = document.querySelector('#eqpaint'), r = c.getBoundingClientRect(); const it = pdHitAt(c, r.left + r.width * 300 / 600, r.top + r.height * 300 / 840); return it && it.id; }""")
    ok(hit == 'plate_chest', 'hovering the chest layer finds the plate chest (%s)' % hit)
    plan = pg.evaluate("() => __SF.SF.__PD2.order"); ok(plan.index('feet') < plan.index('legs') < plan.index('chest') < plan.index('hands') < plan.index('weapon'), 'draw order: feet, legs, chest, hands, weapon')
    br.close()
    # no v2 layers for this body: the v1 painted doll draws, unchanged
    br = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}), args=['--no-sandbox', '--mute-audio'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate("f => { __SF.SF.PAPERDOLL_V2 = f; }", FIX)   # male layers only (set before creating, as above)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'look': {'body': 'female'}}); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(1000)
    pg.keyboard.press('c'); pg.wait_for_timeout(2000)
    if not pg.is_visible('#eqwin'): pg.keyboard.press('c'); pg.wait_for_timeout(1500)
    v1 = pg.evaluate("() => { const c = document.querySelector('#eqpaint'); return !!c && !c._pdFrame && (c.dataset.missing !== undefined); }")
    ok(v1, 'a body with no v2 layers keeps the v1 painted doll')
    br.close()
ok(not errs, 'no page errors %s' % errs[:3])
print('FAILED %d' % len(fails) if fails else 'all ok'); sys.exit(1 if fails else 0)
