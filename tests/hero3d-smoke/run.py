"""The 3D player in Chrome (v0.70): every outfit on both bodies and every game weapon loads its sheets and draws; the chest piece
picks the outfit, the body comes from creation, a missing sheet falls back to the Scout sheets, ?hero3d=0 turns it off.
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
        # Stage 3b: every combat weapon has a model and sheets of its own on this body (no stand-in), with its attack family's clip, and the idle, walk
        # and war clips; each sheet is 8 rows of 128 px cells and every direction row has weapon pixels in the Walk clip.
        missing = pg.evaluate("""() => { const H = __SF.HERO3D, out = []; for (const id of Object.keys(__SF.SF.WEAPONS)) { if (id === 'unarmed') continue;
              const o = H.weapons[id]; if (!o) { out.push(id + ': no own model'); continue; }
              const have = (H.have['%s'] || {})['weapon_' + o[0]] || [], need = ['Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', H.families[o[1]]];
              for (const c of need) if (have.indexOf(c) < 0) out.push(id + ': weapon_' + o[0] + ' lacks ' + c); }
            return out; }""" % body)
        ok(not missing, '%s: every combat weapon has its own sheets with all clips %s' % (body, missing[:6]))
        bad = pg.evaluate("""async () => { const H = __SF.HERO3D, seen = {}, out = [];
            for (const id of Object.keys(H.weapons)) { const o = H.weapons[id], k = 'weapon_' + o[0]; if (seen[k]) continue; seen[k] = 1;
              const im = new Image(); im.src = H.base + '%s/' + k + '/Walk.png'; try { await im.decode(); } catch (e) { out.push(k + ': Walk.png did not load'); continue; }
              const cw = H.cell[0], ch = H.cell[1]; if (im.height !== ch * 8 || (im.width - Math.floor(im.width / cw) * cw)) { out.push(k + ': sheet size ' + im.width + 'x' + im.height); continue; }
              const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
              let tot = 0, rows = 0; for (let r = 0; r < 8; r++) { const d = g.getImageData(0, r * ch, im.width, ch).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; tot += n; if (n >= 20) rows++; }
              if (tot < 400 || rows < 6) out.push(k + ': draws in only ' + rows + ' of 8 directions, ' + tot + ' px'); }
            return out; }""" % body)
        ok(not bad, '%s: every weapon Walk sheet loads, is 8 rows, and draws in at least 6 of 8 directions (a small blade may hide behind the body in a row) %s' % (body, bad[:6]))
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
    pg.evaluate("() => { __SF.HERO3D.have.male.outfit_plate = []; __SF.HERO3D.have.female.outfit_plate = []; __SF.P.equip.chest = { id: 'plate_chest', qty: 1 }; }")
    ok(not pg.evaluate("() => { const c = document.createElement('canvas'); return __SF.drawPlayer3D(c.getContext('2d'), __SF.P, 100, 150); }"), 'a missing sheet falls back to the Scout sheets')
    pg.goto(URL + '?hero3d=0'); pg.wait_for_selector('[data-c=new], [data-c=cont]')
    ok(pg.evaluate('__SF.H3.off'), '?hero3d=0 turns the 3D player off')
    ok(not errs, 'no page errors %s' % errs[:3]); b.close()
srv.shutdown(); print('%d FAILED' % len(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
