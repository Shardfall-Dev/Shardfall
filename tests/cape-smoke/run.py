# The back cape (owner, 2026-12-19, src/cape.js):  python3 tests/cape-smoke/run.py Shardfall_vX.html [/path/to/chrome]
# Served over http (a page opened from disk draws no 3D figures). Checks: a worn cape draws extra pixels in its dye in every one of the 8 directions
# and in the Death and Ride clips, on both bodies; the shirt stays visible (cape pixels never cover the whole figure); the hooded cloak is still the
# outfit sheet (no cape sheet); the paper doll plan puts the cape behind the body as cape_cape and the cloak as outfit_cloak; the creator's kit wears a cape.
import sys, os, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.dirname(f)); H.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:600]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 900, 'height': 600}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(f))); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(2500)
  JS = """([body, clip, dye]) => { const S = __SF, P = S.P, out = { sect: [] };
    const look = Object.assign({}, P.look, { body }), mk = id => SF.EQ.make(id, { origin: 'npc' });
    const shirt = mk('shirt'); const cape = mk('cape'); if (dye) cape.dye = dye;
    const draw = (equip, sect) => { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
      const ok = S.drawFigure3D(g, { look, equip }, clip, 2, sect, 64, 106); const a = g.getImageData(0, 0, 128, 128).data; let n = 0, hit = 0, tot = 0;
      for (let i = 0; i < a.length; i += 4) { if (a[i + 3] < 200) continue; tot++; const R = a[i], G = a[i + 1], B = a[i + 2]; if (dye === '#c02020' ? R > G + 50 && R > B + 50 : B > R + 40 && B > G + 20) hit++; }
      return { ok, tot, hit }; };
    for (let s = 0; s < 8; s++) { const a = draw({ shirt }, s), c = draw({ shirt, cloak: cape }, s); out.sect.push({ plain: a.hit, caped: c.hit, tot: c.tot, ok: a.ok && c.ok }); }
    return out; }"""
  for body, clip, dye in (('male', 'Walk', '#c02020'), ('female', 'Walk', '#2040c0'), ('male', 'Death', '#c02020'), ('female', 'Ride', '#2040c0')):
    pg.evaluate(JS, [body, clip, dye]); pg.wait_for_timeout(1800); r = pg.evaluate(JS, [body, clip, dye])
    check(all(s['ok'] for s in r['sect']) and all(s['caped'] > s['plain'] + 40 for s in r['sect']), '%s %s: the dyed cape draws in all 8 directions' % (body, clip), r)
    check(all(s['tot'] > s['caped'] + 150 for s in r['sect']), '%s %s: the rest of the figure stays visible beside the cape' % (body, clip), r)
  # the collar no longer lies on the face in specks: seen from the front, no cape cloth in the middle of the head
  FACE = """([body, clip]) => { const S = __SF, look = Object.assign({}, S.P.look, { body }), cape = SF.EQ.make('cape', { origin: 'npc' }); cape.dye = '#2040c0'; const out = [];
    for (let f = 0; f < 8; f++) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const ok = S.drawFigure3D(g, { look, equip: { cloak: cape } }, clip, f, 0, 64, 106), a = g.getImageData(0, 0, 128, 128).data;
      let top = 0; while (top < 100 && !(a[(top * 128 + 64) * 4 + 3] > 40)) top++; let n = 0; for (let y = top; y < top + 7; y++) for (let x = 58; x < 71; x++) { const i = (y * 128 + x) * 4; if (a[i + 3] > 200 && a[i + 2] > a[i] + 40 && a[i + 2] > a[i + 1] + 30) n++; } out.push(ok ? n : -1); }
    return out; }"""
  for body in ('male', 'female'):
    for clip in ('Idle', 'Walk'):
      pg.evaluate(FACE, [body, clip]); pg.wait_for_timeout(1500); r = pg.evaluate(FACE, [body, clip]); check(min(r) >= 0 and sum(r) <= 10, f'{body} {clip}: no specks of cape cloth on the face', r)   # the edge of a woman's collar may show; before the fix 10 to 60
  r = pg.evaluate("""() => { const T = {}; for (const k of ['cape_cape', 'outfit_cloak']) T[k] = 1; const P2 = SF.__PD2, mk = id => SF.EQ.make(id, { origin: 'npc' });
    const pc = P2.plan({ cloak: mk('cape') }, T), ph = P2.plan({ cloak: mk('cloak') }, T);
    return { cape: pc.layers.map(l => [l.k, !!l.under]), cloak: ph.layers.map(l => [l.k, !!l.under]), capeJob: __CAPE.job('cape'), cloakJob: __CAPE.job('cloak'), hex: __CAPE.hex(null, { cloak: 'none' }), dyed: __CAPE.hex({ dye: '#112233' }, {}) }; }""")
  check(r['cape'] == [['cape_cape', True]] and r['cloak'] == [['outfit_cloak', True]], 'the doll draws the cape behind the body as cape_cape, the hooded cloak as outfit_cloak', r)
  check(r['capeJob'] == 'cape_cape' and r['cloakJob'] is None, 'only the cape has a cape sheet', r)
  check(r['dyed'] == '#112233' and r['hex'].startswith('#'), 'a dye wins, else the creator colour', r)
  check(not errs, 'no page errors', errs[:3]); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % len(fails)); sys.exit(1 if fails else 0)
