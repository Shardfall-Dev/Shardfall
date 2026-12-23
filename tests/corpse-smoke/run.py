# Corpses lie down with a pool of blood (owner, 2026-12-19, src/corpses.js):  python3 tests/corpse-smoke/run.py Shardfall_vX.html [/path/to/chrome]
# The page is served over http (a page opened from disk draws no 3D figures). Checks: a person's body draws as their Death clip's last frame
# (drawHeroCorpse true, pixels on the canvas), a pool draws under any body in blood and, with Reduced gore, in dark water (different pixels),
# and an online body with no recorded look still lies down in a plain outfit. Loot data on the body is untouched. Also the hit effects
# (VFX.hit / VFX.fell, src/spellfx.js): sheets decode, a wound bleeds by kind, Reduced gore and Reduced effects hold, the count is capped.
import sys, os, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.dirname(f)); H.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:500]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 900, 'height': 600}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(f))); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(2500)
  JS = """(mode) => { const S = __SF, P = S.P, G = SF.GEAR, out = {};
    const px = (draw) => { const c = document.createElement('canvas'); c.width = 300; c.height = 240; const g = c.getContext('2d'); draw(g); const a = g.getImageData(0, 0, 300, 240).data; let n = 0, r = 0, bl = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 20) { n++; r += a[i]; bl += a[i + 2]; } return { n, r: n ? r / n : 0, b: n ? bl / n : 0 }; };
    const snap = G.snapshot({ equip: {}, look: Object.assign({}, P.look) });
    const body = { kind: 'corpse', npcBody: 'x', gear: snap, t0: S.GT - 5, sect: 3, x: P.x + 2, y: P.y, nid: 0, expires: S.GT + 500, cont: SF.newContainer('corpse') };
    if (mode === 'person') { out.person = px(g => out.ok = S.drawHeroCorpse(g, body, 150, 140)); out.isPerson = !!S.corpseIsPerson(body);
      const online = { kind: 'corpse', online: true, t0: S.GT - 5, sect: 0, x: 1, y: 1, expires: S.GT + 500 }; out.online = px(g => out.onlineOk = S.drawHeroCorpse(g, online, 150, 140)); out.onlineIsPerson = !!S.corpseIsPerson(online);
      out.foes = {}; for (const m of ['bandit', 'footpad', 'smuggler']) { const f = { kind: 'corpse', online: true, mon: m, fell: 'mon:' + m + ':7', t0: S.GT - 5, sect: 0, x: P.x, y: P.y, nid: 9, expires: S.GT + 500 }; const q = {}; q.px = px(g => q.ok = S.drawHeroCorpse(g, f, 150, 140)); q.person = !!S.corpseIsPerson(f); out.foes[m] = q; }
      out.orc = !!S.corpseIsPerson({ kind: 'corpse', mon: 'orc' }); }
    else { S.SETTINGS.gore = mode; out.pool = px(g => S.drawBlood(g, body, 150, 120)); }
    return out; }"""
  r = pg.evaluate(JS, 'person'); pg.wait_for_timeout(1500); r = pg.evaluate(JS, 'person')
  check(r['isPerson'] and r['ok'] and r['person']['n'] > 400, 'a person\'s body draws as their fallen figure', r)
  check(r['onlineIsPerson'] and r['onlineOk'] and r['online']['n'] > 400, 'an online body with no recorded look still lies down', r)
  for m, q in r['foes'].items(): check(q['person'] and q['ok'] and q['px']['n'] > 400, 'a dead ' + m + ' lies down as a person, never a skull marker', q)
  check(not r['orc'], 'a creature keeps its own Death sheet')
  pg.evaluate(JS, 'full'); pg.wait_for_timeout(800); a = pg.evaluate(JS, 'full'); bq = pg.evaluate(JS, 'reduced')
  check(a['pool']['n'] > 800 and a['pool']['r'] > a['pool']['b'] + 30, 'the pool under a body is blood red', a)
  check(bq['pool']['n'] > 800 and bq['pool']['b'] >= bq['pool']['r'], 'Reduced gore draws the same pool as dark water', bq)
  pg.evaluate("() => { __SF.SETTINGS.gore = 'full'; }"); pg.wait_for_function('() => __SF.VFX.pxReady', timeout=20000)
  v = pg.evaluate("""() => { const S = __SF, V = S.VFX, P = S.P, o = {}, w = { fam: 'Swordsmanship' }, n0 = () => V.pxCount, orc = { kind: 'mon', type: 'orc', x: P.x + 1, y: P.y, max: 9 };
    o.shed = ['orc', 'skeleton', 'spider'].map(t => V.shed({ kind: 'mon', type: t })); const hp = P.hp;
    let a = n0(); V.hit(orc, P, 'phys', { w }); o.blow = n0() - a; a = n0(); V.hit(orc, P, 'phys', { w, blocked: true }); o.blocked = n0() - a; a = n0(); V.hit(orc, P, 'spell'); V.hit(orc, P, 'poison'); o.quiet = n0() - a;
    const body = { kind: 'corpse', x: P.x, y: P.y }; a = n0(); V.fell(body, true); V.fell(body, true); o.fell = n0() - a;
    S.SETTINGS.fx = 'reduced'; a = n0(); V.fell({ kind: 'corpse', x: P.x, y: P.y }, true); o.reduced = n0() - a; S.SETTINGS.fx = 'full';
    for (let i = 0; i < 200; i++) V.hit(orc, { x: P.x, y: P.y + 1 }, 'phys', { w }); o.crowd = n0(); for (let i = 0; i < 200; i++) V.hit(orc, P, 'phys', { w }); o.most = n0(); o.hp = P.hp === hp; return o; }""")
  check(v['shed'] == ['blood', 'bone', 'ichor'], 'an orc bleeds, a skeleton sheds bone, a spider ichor', v)
  check(v['blow'] == 2 and v['blocked'] == 1 and v['quiet'] == 0, 'a blow sparks and bleeds, a blocked one only sparks, spells and poison leave it to their own effect', v)
  check(v['fell'] == 2 and v['reduced'] == 1, 'a fallen person raises dust and a soul once; Reduced effects keeps the dust only', v)
  check(v['crowd'] <= 14 and v['most'] <= 40, 'other people\'s blows stop at 14 effects and everything at 40', v)
  check(not errs, 'no page errors', errs[:3]); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % len(fails)); sys.exit(1 if fails else 0)
