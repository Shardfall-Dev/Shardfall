"""The 3D player in Chrome (v0.70): every outfit on both bodies and every game weapon loads its sheets and draws; the chest piece
picks the outfit, each armour slot picks its piece (per-piece stacking), the body comes from creation, a missing sheet falls back to the Scout sheets, ?hero3d=0 turns it off.
    python3 tests/hero3d-smoke/run.py Shardfall_v0.70.html [chrome]   (serves the repo folder; screenshots in $HERO3D_SHOTS, default /tmp/hero3d-shots)"""
import http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.70.html'), ROOT).replace(os.sep, '/')
CHROME = os.environ.get('CHROME') or (sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome')
SHOTS = os.environ.get('HERO3D_SHOTS', '/tmp/hero3d-shots'); os.makedirs(SHOTS, exist_ok=True)
H = lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=ROOT, **k)
H.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=ROOT, **k)); srv.RequestHandlerClass.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD)
fails = []
def ok(c, m): print(('ok   ' if c else 'FAIL ') + m); c or fails.append(m)

LOOKS = [('common', None), ('work', {'tunic': 'garment'}), ('leather', {'chest': 'leather_tunic'}), ('chain', {'chest': 'chain_tunic'}), ('plate', {'chest': 'plate_chest'}), ('chain', {'chest': 'ringmail_tunic'}), ('leather', {'chest': 'studded_tunic'})]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--mute-audio']); pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for body in ('male', 'female'):
        pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
        pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'look': {'body': body}}); pg.wait_for_function('window.__SF && __SF.P')
        ok(pg.evaluate('!!(__SF.HERO3D && __SF.HERO3D.have[%r])' % body), '%s: HERO3D table has the body' % body)
        ok(pg.evaluate('__SF.h3Body()') == body, '%s: the creation body picks the sheets' % body)
        for want, eq in LOOKS:
            pg.evaluate("""eq => { const P = __SF.P; P.equip = P.equip || {}; for (const k of ['chest', 'tunic']) delete P.equip[k];
                for (const k in (eq || {})) P.equip[k] = { id: eq[k], qty: 1 }; }""", eq)
            ok(pg.evaluate('__SF.h3Outfit()') == want, '%s: %s -> %s outfit' % (body, eq, want))
        for wid, model in pg.evaluate("Object.entries(__SF.HERO3D.weapons).map(([k, v]) => [k, v[0]])"):
            pg.evaluate("w => { __SF.P.equip.weapon = { id: w, qty: 1 }; }", wid)
            ok(pg.evaluate('__SF.h3Weapon()') == 'weapon_' + model, '%s: %s held -> weapon_%s' % (body, wid, model))
        # v0.91: every registry weapon without its own model draws a real weapon of its attack family, never a tool; the War Mace draws the war mace
        for wid, got, fam, mfam in pg.evaluate("""() => Object.keys(__SF.SF.WEAPONS).filter(id => id !== 'unarmed' && !__SF.HERO3D.weapons[id]).map(id => {
              __SF.P.equip.weapon = { id, qty: 1 }; const g = __SF.h3Weapon(), e = Object.values(__SF.HERO3D.weapons).find(v => 'weapon_' + v[0] === g);
              return [id, g, __SF.SF.WEAPONS[id].fam, e ? e[1] : null]; })"""):
            ok(got and got not in ('weapon_pickaxe', 'weapon_hatchet', 'weapon_knife') or wid in ('cleaver', 'butcherknife'), '%s: %s draws a weapon model, not a tool (%s)' % (body, wid, got))
            ok(mfam == fam, '%s: %s model shares its attack family %s (%s)' % (body, wid, fam, mfam))
        pg.evaluate("() => { __SF.P.equip.weapon = { id: 'warmace', qty: 1 }; }")
        ok(pg.evaluate('__SF.h3Weapon()') == 'weapon_war_mace', '%s: the War Mace draws the war mace model' % body)
        # draw every outfit with the war mace, after its sheets load; a shot of each
        for s in ('common', 'work', 'leather', 'chain', 'plate'):
            pg.evaluate("s => { const P = __SF.P; for (const k of ['chest', 'tunic']) delete P.equip[k]; if (s === 'work') P.equip.tunic = { id: 'garment', qty: 1 }; else if (s !== 'common') P.equip.chest = { id: { leather: 'leather_tunic', chain: 'chain_tunic', plate: 'plate_chest' }[s], qty: 1 }; P.equip.weapon = { id: 'mace', qty: 1 }; }", s)
            drew = False
            for _ in range(40):
                drew = pg.evaluate("() => { const c = document.createElement('canvas'); c.width = c.height = 200; return __SF.drawPlayer3D(c.getContext('2d'), __SF.P, 100, 150); }")
                if drew: break
                pg.wait_for_timeout(150)
            ok(drew, '%s %s: the 3D player draws (sheets loaded from %s)' % (body, s, pg.evaluate('__SF.HERO3D.base')))
            pg.wait_for_timeout(250); pg.screenshot(path=os.path.join(SHOTS, '%s_%s.png' % (body, s)))
        missing = pg.evaluate("() => Object.values(__SF.H3.img).filter(i => i.complete && !i.naturalWidth).map(i => i.src)")
        ok(not missing, '%s: no sheet failed to load %s' % (body, missing[:3]))
    # per-piece armour: each slot takes the set worn there, an empty slot the clothes under it, the head the common face
    PIECES = [({'chest': 'plate_chest'}, {'chest': 'plate', 'legs': 'common', 'feet': 'common', 'arms': 'common', 'hands': 'common'}),
              ({'chest': 'plate_chest', 'legs': 'leather_leggings'}, {'chest': 'plate', 'legs': 'leather', 'feet': 'leather', 'arms': 'common', 'hands': 'common'}),
              ({'legs': 'plate_leggings', 'arms': 'ringmail_sleeves', 'hands': 'leather_gloves'}, {'chest': 'common', 'legs': 'plate', 'feet': 'plate', 'arms': 'chain', 'hands': 'leather'}),
              ({'tunic': 'garment', 'hands': 'plate_gauntlets'}, {'chest': 'work', 'legs': 'work', 'feet': 'work', 'arms': 'work', 'hands': 'plate'}),
              ({'chest': 'chain_tunic', 'legs': 'chain_leggings', 'arms': 'plate_arms', 'hands': 'plate_gauntlets'}, {'chest': 'chain', 'legs': 'chain', 'feet': 'chain', 'arms': 'plate', 'hands': 'plate'}),
              ({'chest': 'bone_chest', 'legs': 'bone_legs', 'arms': 'bone_arms', 'hands': 'bone_gloves'}, {'chest': 'leather', 'legs': 'leather', 'feet': 'leather', 'arms': 'leather', 'hands': 'leather'})]
    pg.goto(URL); pg.wait_for_selector('[data-c=new], [data-c=cont]'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'look': {'body': 'male'}}); pg.wait_for_function('window.__SF && __SF.P')
    for eq, want in PIECES:
        got = pg.evaluate("eq => { const P = __SF.P; P.equip = {}; for (const k in eq) P.equip[k] = { id: eq[k], qty: 1 }; const r = {}; for (const j of __SF.h3Pieces()) { const m = j.match(/^piece_(\\w+?)_(\\w+)$/); r[m[2]] = m[1]; } return r; }", eq)
        ok(all(got.get(k) == v for k, v in want.items()) and got.get('hair') == 'common', 'pieces %s -> %s' % (eq, got))
    # v0.116: robe, tabard and cloak draw their whole-outfit sheets; mixed gear keeps the pieces; the buckler draws the wooden shield
    WHOLE = [({'robe': 'robe'}, 'outfit_robe'), ({'robe': 'robe', 'hands': 'plate_gauntlets'}, None), ({'chest': 'chain_tunic', 'tunic': 'tabard'}, 'outfit_tabard'),
             ({'chest': 'plate_chest', 'tunic': 'tabard'}, None), ({'cloak': 'cloak'}, 'outfit_cloak'), ({'chest': 'leather_tunic', 'cloak': 'cloak'}, 'outfit_cloak'),
             ({'chest': 'plate_chest', 'cloak': 'cloak'}, None), ({'robe': 'robe', 'cloak': 'cloak'}, 'outfit_robe')]
    for eq, want in WHOLE:
        got = pg.evaluate("eq => { const P = __SF.P; P.equip = {}; for (const k in eq) P.equip[k] = { id: eq[k], qty: 1 }; const w = __SF.h3Whole(); return w && w.job; }", eq)
        ok((got or None) == want, 'whole outfit %s -> %s (wanted %s)' % (eq, got, want))
    ok(pg.evaluate("() => { __SF.P.equip = { shield: { id: 'buckler', qty: 1 } }; return __SF.HERO3D.shields.buckler; }") == 'wooden_shield', 'the buckler draws the wooden shield')
    for body in ('male', 'female'):
        pg.evaluate("b => { __SF.P.look = Object.assign({}, __SF.P.look, { body: b }); __SF.P.equip = { robe: { id: 'robe', qty: 1 } }; }", body)
        drew = False
        for _ in range(60):
            drew = pg.evaluate("() => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); __SF.drawPlayer3D(g, __SF.P, 100, 150); const d = g.getImageData(0, 0, 200, 200).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return n > 800; }")
            if drew: break
            pg.wait_for_timeout(150)
        ok(drew, '%s: the robe draws from its own outfit sheet' % body)
    # every piece sheet a mixed look needs loads, and the look draws stacked from pieces (plate chest over leather leggings)
    for body in ('male', 'female'):
        have = pg.evaluate("b => Object.keys(__SF.HERO3D.have[b] || {}).filter(j => /^piece_/.test(j))", body)
        pg.evaluate("b => { __SF.P.look = Object.assign({}, __SF.P.look, { body: b }); __SF.P.equip = { chest: { id: 'plate_chest', qty: 1 }, legs: { id: 'leather_leggings', qty: 1 } }; }", body)
        need = pg.evaluate("() => __SF.h3Pieces()")
        if not all(j in have for j in need): print('note %s: pieces %s not all rendered yet, the whole outfit is drawn' % (body, need)); continue
        drew = False
        for _ in range(60):
            drew = pg.evaluate("() => { __SF.H3.cv = null; const c = document.createElement('canvas'); c.width = c.height = 200; return __SF.drawPlayer3D(c.getContext('2d'), __SF.P, 100, 150) && !!__SF.H3.cv; }")
            if drew: break
            pg.wait_for_timeout(150)
        ok(drew, '%s: plate chest + leather leggings draws stacked from piece sheets' % body)
        px = pg.evaluate("() => { const d = __SF.H3.ov.getContext('2d').getImageData(0, 0, __SF.H3.ov.width, __SF.H3.ov.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 0; return n; }")
        ok(px > 800, '%s: the stacked figure has %d opaque pixels' % (body, px))
        missing = pg.evaluate("() => Object.values(__SF.H3.img).filter(i => i.complete && !i.naturalWidth).map(i => i.src)")
        ok(not missing, '%s: no piece sheet failed to load %s' % (body, missing[:3]))
    pg.evaluate("() => { __SF.HERO3D.pieces = null; __SF.HERO3D.have.male.outfit_plate = []; __SF.HERO3D.have.female.outfit_plate = []; __SF.P.equip.chest = { id: 'plate_chest', qty: 1 }; }")
    ok(not pg.evaluate("() => { const c = document.createElement('canvas'); return __SF.drawPlayer3D(c.getContext('2d'), __SF.P, 100, 150); }"), 'a missing sheet falls back to the Scout sheets')
    pg.goto(URL + '?hero3d=0'); pg.wait_for_selector('[data-c=new], [data-c=cont]')
    ok(pg.evaluate('__SF.H3.off'), '?hero3d=0 turns the 3D player off')
    ok(not errs, 'no page errors %s' % errs[:3]); b.close()
srv.shutdown(); print('%d FAILED' % len(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
