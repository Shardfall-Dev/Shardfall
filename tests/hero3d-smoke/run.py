"""The 3D player in Chrome (v0.70): every outfit on both bodies and every game weapon loads its sheets and draws; the chest piece
picks the outfit, each armour slot picks its piece (per-piece stacking), the body comes from creation, a missing sheet draws nothing (no old sprite), ?hero3d=0 turns it off.
    python3 tests/hero3d-smoke/run.py Shardfall_v0.70.html [chrome]   (serves the repo folder; screenshots in $HERO3D_SHOTS, default /tmp/hero3d-shots)"""
import http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.70.html'), ROOT).replace(os.sep, '/')
CHROME = os.environ.get('CHROME') or (sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome')
SHOTS = os.environ.get('HERO3D_SHOTS', '/tmp/hero3d-shots'); os.makedirs(SHOTS, exist_ok=True)
H = lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=ROOT, **k)
H.log_message = lambda *a: None
socketserver.ThreadingTCPServer.daemon_threads = True; socketserver.ThreadingTCPServer.request_queue_size = 128   # the page asks for hundreds of sheets at once: a one-thread server on Windows drops some
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=ROOT, **k)); srv.RequestHandlerClass.log_message = lambda *a: None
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
    # gait (v0.118): walk and run cycles follow the ground covered, not the clock
    g = pg.evaluate("""() => { const e = { id: 7, x: 10, y: 10 }, S = __SF, st = (S.HERO3D.clips.Walk.stride || 1.6), n = S.HERO3D.clips.Walk.n;
      const f0 = S.gaitFrame(e, 'Walk'), ph0 = e._gait.ph; S.skipGT(2); const still = S.gaitFrame(e, 'Walk');
      e.x += st / 2; S.skipGT(.2); S.gaitFrame(e, 'Walk'); const half = (e._gait.ph - ph0 + 1) % 1;
      e.x += 50; S.skipGT(.05); S.gaitFrame(e, 'Walk'); const jump = (e._gait.ph - ph0 + 1) % 1;
      return { f0, still, half, jump, n }; }""")
    ok(g['still'] == g['f0'], 'gait: standing still the walk frame does not advance with time (%s -> %s)' % (g['f0'], g['still']))
    ok(abs(g['half'] - .5) < 1e-6, 'gait: half a stride of ground is half a walk cycle (%.3f)' % g['half'])
    ok(abs(g['jump'] - g['half']) < 1e-6, 'gait: a teleport does not spin the cycle')
    # per-piece armour: each slot takes the set worn there, an empty slot the clothes under it, the head the common face
    PIECES = [({'chest': 'plate_chest'}, {'chest': 'plate', 'legs': 'common', 'feet': 'common', 'arms': 'common', 'hands': 'common'}),
              ({'chest': 'plate_chest', 'legs': 'leather_leggings'}, {'chest': 'plate', 'legs': 'leather', 'feet': 'leather', 'arms': 'common', 'hands': 'common'}),
              ({'legs': 'plate_leggings', 'arms': 'ringmail_sleeves', 'hands': 'leather_gloves'}, {'chest': 'common', 'legs': 'plate', 'feet': 'plate', 'arms': 'chain', 'hands': 'leather'}),
              ({'tunic': 'garment', 'hands': 'plate_gauntlets'}, {'chest': 'work', 'legs': 'work', 'feet': 'work', 'arms': 'work', 'hands': 'plate'}),
              ({'chest': 'chain_tunic', 'legs': 'chain_leggings', 'arms': 'plate_arms', 'hands': 'plate_gauntlets'}, {'chest': 'chain', 'legs': 'chain', 'feet': 'chain', 'arms': 'plate', 'hands': 'plate'}),
              ({'chest': 'bone_chest', 'legs': 'bone_legs', 'arms': 'bone_arms', 'hands': 'bone_gloves'}, {'chest': 'bone', 'legs': 'bone', 'feet': 'bone', 'arms': 'bone', 'hands': 'bone'}),
              ({'chest': 'dragon_chest', 'legs': 'dragon_legs', 'arms': 'dragon_arms', 'hands': 'dragon_gloves'}, {'chest': 'dragon', 'legs': 'dragon', 'feet': 'dragon', 'arms': 'dragon', 'hands': 'dragon'}),
              ({'chest': 'dragon_chest', 'legs': 'leather_leggings', 'arms': 'bone_arms'}, {'chest': 'dragon', 'legs': 'leather', 'feet': 'leather', 'arms': 'bone', 'hands': 'common'}),
              ({'feet': 'boots'}, {'chest': 'common', 'legs': 'common', 'feet': 'boots', 'arms': 'common', 'hands': 'common'}),
              ({'feet': 'shoes', 'hands': 'cloth_gloves'}, {'chest': 'common', 'legs': 'common', 'feet': 'shoes', 'arms': 'common', 'hands': 'cloth'}),
              ({'legs': 'plate_leggings', 'feet': 'boots', 'hands': 'cloth_gloves'}, {'chest': 'common', 'legs': 'plate', 'feet': 'boots', 'arms': 'common', 'hands': 'cloth'}),
              ({'legs': 'plate_leggings', 'hands': 'plate_gauntlets'}, {'chest': 'common', 'legs': 'plate', 'feet': 'plate', 'arms': 'common', 'hands': 'plate'})]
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
    # v0.117: gear pieces (gorget, coif, caps, belt) are overlay sheets; creator colours tint the worn linen
    pg.evaluate("() => { __SF.P.equip = {}; }")
    HELMS = [('open_helm', 'open'), ('norse_helm', 'open'), ('bascinet', 'open'), ('closed_helm', 'closed'), ('plate_helm', 'closed'), ('great_helm', 'closed'), ('bone_helm', 'closed'), ('dragon_helm', 'closed')]
    GEAR = [('head', 'chain_coif', 'helm_chain_coif'), ('head', 'leather_cap', 'helm_leather_cap'), ('head', 'cloth_cap', 'helm_cloth_cap'), ('neck', 'plate_gorget', 'neck_plate_gorget'),
            ('neck', 'leather_gorget', 'neck_leather_gorget'), ('neck', 'studded_gorget', 'neck_studded_gorget'), ('belt', 'belt', 'belt_belt')] + \
           [('head', h, 'helm_' + ('plate_helm' if h == 'great_helm' else h)) for h, _ in HELMS]
    for slot, iid, job in GEAR:
        got = pg.evaluate("([s, i]) => ({ head: __NPC3D.helmJob, neck: __NPC3D.neckJob, belt: __NPC3D.beltJob })[s](i)", [slot, iid])
        ok(got == job, 'gear %s %s -> %s (%s)' % (slot, iid, job, got))
    for body in ('male', 'female'):
        have = pg.evaluate("b => __SF.HERO3D.have[b] || {}", body)
        for slot, iid, job in GEAR:
            if job not in have: print('note %s: %s not rendered yet' % (body, job)); continue
            ok(all(c in have[job] for c in ('Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', 'Hit', 'Death')), '%s: %s has every clip' % (body, job))
            pg.evaluate("([b, s, i]) => { __SF.P.look = Object.assign({}, __SF.P.look, { body: b }); __SF.P.equip = {}; __SF.P.equip[s] = { id: i, qty: 1 }; }", [body, slot, iid])
            n = 0
            for _ in range(60):   # both draws in one call so the idle frame is the same; the piece must change at least one pixel
                n = pg.evaluate("""([s, i]) => { const draw = eq => { __SF.P.equip = eq; const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); __SF.drawPlayer3D(g, __SF.P, 100, 150); return g.getImageData(0, 0, 200, 200).data; };
                    const a = draw({}), b = draw({ [s]: { id: i, qty: 1 } }); let n = 0; for (let k = 0; k < a.length; k += 4) n += (a[k] !== b[k] || a[k + 1] !== b[k + 1] || a[k + 2] !== b[k + 2] || a[k + 3] !== b[k + 3]); return n; }""", [slot, iid])
                if n > 0: break
                pg.wait_for_timeout(150)
            ok(n > 0, '%s: wearing %s changes %d pixels of the figure' % (body, iid, n))
    # the coif leaves the face bare: its south-facing idle frame has an opening inside its outline
    if pg.evaluate("() => !!(__SF.HERO3D.have.male || {}).helm_chain_coif"):
        bare = pg.evaluate("""async () => { const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = __SF.HERO3D.base + 'male/helm_chain_coif/Idle.png'; });
            if (!im) return null; const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 128, 128, 0, 0, 128, 128);
            const d = g.getImageData(0, 0, 128, 128).data, A = (x, y) => d[(y * 128 + x) * 4 + 3] > 0; let top = -1;
            for (let y = 0; y < 128 && top < 0; y++) for (let x = 0; x < 128; x++) if (A(x, y)) { top = y; break; }
            let n = 0; for (let y = top; y < top + 16; y++) { let l = -1, r = -1; for (let x = 0; x < 128; x++) if (A(x, y)) { if (l < 0) l = x; r = x; } for (let x = l + 1; x < r; x++) n += !A(x, y); } return n; }""")
        # the face opening counted as see-through pixels inside the coif's outline over the head (the coif ~30, closed helms 10-13);
        # a fixed probe broke when the new idle bowed the head a few pixels
        ok(bare is not None and bare >= 20, 'the chain coif leaves an opening for the face in the south frame (%s see-through px inside its outline)' % bare)
    # v0.118 remodelled helmets: open helmets leave a hole for the face in the lower half of the head (the outfit's face shows through),
    # closed helmets cover it and show a dark eye slit or sockets; every frame of every direction has the helmet in it
    HEAD_JS = """async ([b, job]) => { const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = __SF.HERO3D.base + b + '/' + job + '/Idle.png'; });
        if (!im) return null; const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const n = im.width / 128, A = (x, y) => g.getImageData(x, y, 1, 1).data; let empty = 0;
        for (let r = 0; r < 8; r++) for (let f = 0; f < n; f++) { const d = g.getImageData(f * 128, r * 128, 128, 128).data; let o = 0; for (let i = 3; i < d.length; i += 4) o += d[i] > 0; empty += o < 40; }
        const d = g.getImageData(40, 16, 48, 40).data; let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
        for (let y = 0; y < 40; y++) for (let x = 0; x < 48; x++) if (d[(y * 48 + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const cx = Math.round((x0 + x1) / 2), ym = Math.round(y0 + (y1 - y0) * 0.45); let holes = 0, dark = 0;
        for (let y = ym; y <= Math.min(y1, y0 + 16); y++) for (let x = cx - 3; x <= cx + 3; x++) { const k = (y * 48 + x) * 4; if (!d[k + 3]) holes++; else if ((d[k] + d[k + 1] + d[k + 2]) / 3 < 50) dark++; }
        return { w: im.width, h: im.height, n, empty, holes, dark, tall: y1 - y0 }; }"""
    for body in ('male', 'female'):
        have = pg.evaluate("b => __SF.HERO3D.have[b] || {}", body)
        for h, kind in HELMS:
            job = 'helm_' + ('plate_helm' if h == 'great_helm' else h)
            if job not in have: print('note %s: %s not rendered yet' % (body, job)); continue
            r = pg.evaluate(HEAD_JS, [body, job])
            ok(r and r['h'] == 1024 and r['w'] == 128 * r['n'] and r['empty'] == 0, '%s %s: Idle sheet 8 rows of 128 px cells, no empty frame (%s)' % (body, h, r))
            if kind == 'open': ok(r and r['holes'] >= 4, '%s %s: the face shows through the helmet (%s see-through px under the brow)' % (body, h, r and r['holes']))
            else: ok(r and r['holes'] <= 2 and r['dark'] >= 2, '%s %s: the face is covered, the eye slit or sockets read dark (%s)' % (body, h, r))
    # bone and dragon: their own piece sheets, every slot, every clip, both bodies; the dragon is not the bone recoloured in the sheet only
    for body in ('male', 'female'):
        have = pg.evaluate("b => __SF.HERO3D.have[b] || {}", body)
        for st in ('bone', 'dragon'):
            for sl in ('legs', 'feet', 'chest', 'arms', 'hands'):
                j = 'piece_%s_%s' % (st, sl)
                ok(j in have and all(c in have[j] for c in ('Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', 'Hit', 'Death')), '%s: %s has every clip' % (body, j))
        col = pg.evaluate("""async b => { const out = {}; for (const st of ['bone', 'dragon']) { const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = __SF.HERO3D.base + b + '/piece_' + st + '_chest/Idle.png'; });
            if (!im) return null; const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 128, 128, 0, 0, 128, 128);
            const d = g.getImageData(0, 0, 128, 128).data; let r = 0, gg = 0, bb = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; } out[st] = [r / n, gg / n, bb / n]; } return out; }""", body)
        ok(col and col['bone'][1] > col['bone'][0] * 0.68 and col['dragon'][1] < col['dragon'][0] * 0.56, '%s: bone chest is pale, dragon chest is red (%s)' % (body, col))
    # creator shirt colour tints the worn linen; undyed trousers stay untinted
    pg.evaluate("() => { __SF.P.equip = {}; __SF.P.look = Object.assign({}, __SF.P.look, { clothHex: '#c02020' }); }")
    t = pg.evaluate("() => __SF.h3ClothTint()")
    ok(t and t['s'] == '#c02020' and t['t'] is None, 'creator clothing colour is the shirt tint (%s)' % t)
    pg.evaluate("() => { __SF.P.equip = { trousers: { id: 'trousers', qty: 1, dye: '#204080' } }; }")
    t = pg.evaluate("() => __SF.h3ClothTint()")
    ok(t and t['t'] == '#204080', 'a dyed pair of trousers tints the legs (%s)' % t)
    pg.evaluate("() => { __SF.P.equip = {}; delete __SF.P.look.clothHex; }")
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
    ok(not pg.evaluate("() => { const c = document.createElement('canvas'); return __SF.drawPlayer3D(c.getContext('2d'), __SF.P, 100, 150); }"), 'a missing sheet draws nothing (no old sprite)')
    pg.goto(URL + '?hero3d=0'); pg.wait_for_selector('[data-c=new], [data-c=cont]')
    ok(pg.evaluate('__SF.H3.off'), '?hero3d=0 turns the 3D player off')
    ok(not errs, 'no page errors %s' % errs[:3]); b.close()
srv.shutdown(); print('%d FAILED' % len(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
