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
        pv = paint.get('valorite'); pp = paint.get('plain') or {}   # the v2 doll keeps a wooden shield face, a gilt haft and bare feet, so compare against the bare doll
        ok(pv and pv['b'] > pp.get('b', 999) and (pv['b'] - pv['r']) > (pp.get('b', 0) - pp.get('r', 0)) + 40, '%s: valorite plate is blue on the painted doll (r %.0f b %.0f; bare r %.0f b %.0f)' % (body, pv and pv['r'] or 0, pv and pv['b'] or 0, pp.get('r', 0), pp.get('b', 0)))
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
        # pointing at what they wear (Asmax 2026-12-18): hover the weapon and a piece of armour on the painted figure, tap an icon under it
        PT = """([slot, sel]) => { const cv = document.querySelector(sel || '#pdwin canvas'), eq = cv._pdEquip || {}, it = eq[slot]; const h = it && (cv._pdHits || []).find(x => x.it === it); if (!h) return null;
          const A = __SF.SF.PAPERDOLL_ART, r = cv.getBoundingClientRect(); let c = h.cv; if (!c.getContext) { c = document.createElement('canvas'); c.width = h.cv.width; c.height = h.cv.height; c.getContext('2d').drawImage(h.cv, 0, 0); }
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, hs = cv._pdHits, top = hs.indexOf(h);
          for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) if (d[(y * c.width + x) * 4 + 3] > 200) { const cx = r.left + (x + h.x + .5) * r.width / (cv._pdFrame ? cv._pdFrame[0] : A.w), cy = r.top + (y + h.y + .5) * r.height / (cv._pdFrame ? cv._pdFrame[1] : A.h); if (pdHitAt(cv, cx, cy) === it) return [cx, cy, __SF.SF.itemName(it)]; }
          return null; }"""
        armed = pg.evaluate("""() => { closePaperdoll(); const S = __SF, P = S.P; const c = S.ents.filter(e => e.kind === 'npc' && e.actorId && (() => { try { const ch = pdCharOf(e); return ch && ch.equip && ch.equip.weapon && (ch.equip.chest || ch.equip.head); } catch (_) { return false; } })()).sort((a, b) => S.dist(a, P) - S.dist(b, P));
          return c.length && openPaperdoll(c[0]) ? c[0].name : null; }""")
        ok(bool(armed), '%s: an armed and armoured townsperson to look at (%s)' % (body, armed))
        if armed: pg.wait_for_function("(() => { const c = document.querySelector('#pdwin canvas'); return c && c._pdHits && c._pdHits.length > 0; })", timeout=20000)
        worn = pg.evaluate("() => Object.keys(document.querySelector('#pdwin canvas')._pdEquip || {}).filter(s => (document.querySelector('#pdwin canvas')._pdEquip || {})[s])")
        armour = next((s2 for s2 in ('chest', 'head', 'legs', 'arms', 'hands') if s2 in worn), None)
        for slot in [x for x in ('weapon', armour) if x]:
            pt = pg.evaluate(PT, [slot, None])
            if not pt: ok(False, '%s: their %s is drawn and can be pointed at' % (body, slot)); continue
            pg.mouse.move(pt[0] - 40, pt[1] - 60); pg.mouse.move(pt[0], pt[1], steps=3); pg.wait_for_timeout(150)
            tip = pg.evaluate("() => { const t = document.querySelector('#itip'); return t && !t.hidden ? t.textContent : ''; }")
            ok(pt[2] in tip, '%s: hovering their %s on the figure names it (%s)' % (body, slot, pt[2]), )
            pg.mouse.click(pt[0], pt[1]); pg.wait_for_timeout(150)
            ok(pg.evaluate("() => !document.querySelector('#itip').hidden && __SF.ITIP ? __SF.ITIP.pin : !document.querySelector('#itip').hidden"), '%s: a click on their %s pins its tooltip (touch)' % (body, slot))
            pg.mouse.click(5, 300); pg.wait_for_timeout(100)
        ic = pg.evaluate("() => { const s = document.querySelector('#pdwin .pdworn [data-tip]'); if (!s) return null; s.focus(); const t = document.querySelector('#itip'); return [s.getAttribute('aria-label'), !t.hidden ? t.textContent : '']; }")
        ok(ic and ic[0] and ic[0] in ic[1], '%s: focusing a gear icon under their doll (keyboard / controller) shows what it is %s' % (body, ic and ic[0]))
        pg.evaluate("() => { hideTip(); closePaperdoll(); }")
        # your own painted doll in the Character window too (its keys are the Character window's)
        pg.evaluate("e => { __SF.P.ghost = false; __SF.P.equip = e; __SF.eqChanged && __SF.eqChanged(); openCharacter(); }", VAL); pg.wait_for_timeout(2500)
        mine = pg.evaluate(PT, ['chest', '#eqpaint'])
        if mine:
            pg.mouse.move(mine[0] - 30, mine[1] - 30); pg.mouse.move(mine[0], mine[1], steps=3); pg.wait_for_timeout(150)
            tt = pg.evaluate("([x, y]) => { const t = document.querySelector('#itip'), el = document.elementFromPoint(x, y); return [t.hidden ? '' : t.textContent, el ? el.outerHTML.slice(0, 80) : '']; }", [mine[0], mine[1]]); ok(mine[2].lower() in tt[0].lower(), '%s: hovering your own chest piece names it (%s) %s' % (body, mine[2], tt))
        else: ok(False, '%s: your own painted doll can be pointed at' % body)
        pg.mouse.move(5, 300); pg.evaluate("() => { hideTip(); toggleEqWin(false); }")
        # three people's paper dolls at once (Asmax 2026-12-18): three windows, none on top of another, each moves on its own; Escape closes the newest
        n3 = pg.evaluate("""() => { const S = __SF, P = S.P; const c = S.ents.filter(e => e.kind === 'npc' && e.actorId && SF.WARDROBE && SF.WARDROBE.resolve(e, wdCtx(e))).sort((a, b) => S.dist(a, P) - S.dist(b, P)); let n = 0; for (const e of c.slice(0, 3)) if (openPaperdoll(e)) n++; return n; }"""); pg.wait_for_timeout(200)
        rs = pg.evaluate("() => [...document.querySelectorAll('.pdwin')].filter(e => !e.hidden).map(e => { const r = e.getBoundingClientRect(); return [e.id, Math.round(r.left), Math.round(r.top)]; })")
        ok(n3 == 3 and len(rs) == 3 and len({(x[1], x[2]) for x in rs}) == 3, '%s: three paper dolls open at once, each in its own place %s' % (body, rs))
        hb = pg.query_selector('#pdwin3 .pdh b').bounding_box(); pg.mouse.move(hb['x'] + 5, hb['y'] + 8); pg.mouse.down(); pg.mouse.move(hb['x'] - 200, hb['y'] + 200, steps=5); pg.mouse.up(); pg.wait_for_timeout(100)
        rs2 = pg.evaluate("() => [...document.querySelectorAll('.pdwin')].map(e => { const r = e.getBoundingClientRect(); return [e.id, Math.round(r.left), Math.round(r.top)]; })")
        ok(rs2[0] == rs[0] and rs2[1] == rs[1] and abs(rs2[2][1] - (rs[2][1] - 205)) < 25, '%s: dragging the third moves only the third %s' % (body, rs2))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
        ok(pg.evaluate("() => [...document.querySelectorAll('.pdwin')].map(e => e.id)") == ['pdwin', 'pdwin2'], '%s: Escape closes the newest paper doll first' % body)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
        # every person's doll is their world figure: one source (n3Figure) feeds both, so no clothing, armour, weapon or dye may differ
        au = pg.evaluate("""() => { const es = __SF.ents.filter(e => n3Figure(e)).slice(0, 400); let n = 0; const bad = [];
          for (const e of es) { const r = __PD.match(e); if (!r) continue; n++; if (r.diff.length) bad.push(r.name + ': ' + r.diff.join('; ')); } return { n, bad: bad.slice(0, 4), nb: bad.length }; }""")
        ok(au['n'] > 100 and au['nb'] == 0, '%s: every townsperson\'s doll matches their world figure (%d checked, %d differ %s)' % (body, au['n'], au['nb'], au['bad']))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200); ok(not pg.is_visible('#pdwin'), '%s: Escape closes their paper doll' % body)
        # every window moves (Asmax 2026-12-18): the game menu card too, and Reset layout puts it back beside its button
        pg.evaluate("() => openMenu()"); pg.wait_for_timeout(150)
        m0 = pg.evaluate("() => { const r = document.querySelector('#menuScr').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }")
        mb = pg.query_selector('#menuScr .mh b').bounding_box(); pg.mouse.move(mb['x'] + 5, mb['y'] + 8); pg.mouse.down(); pg.mouse.move(mb['x'] - 150, mb['y'] + 100, steps=5); pg.mouse.up(); pg.wait_for_timeout(100)
        pg.evaluate("() => { closeMenu(true); openMenu(); }"); pg.wait_for_timeout(150)
        m1 = pg.evaluate("() => { const r = document.querySelector('#menuScr').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }")
        ok(abs(m1[0] - (m0[0] - 155)) < 25 and abs(m1[1] - (m0[1] + 100)) < 25, '%s: the game menu moves by its title bar and opens where it was left %s -> %s' % (body, m0, m1))
        pg.evaluate("() => resetLayout()"); pg.wait_for_timeout(100)
        m2 = pg.evaluate("() => { const r = document.querySelector('#menuScr').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }")
        ok(m2 == m0, '%s: Reset layout puts the menu back %s' % (body, m2)); pg.evaluate("() => closeMenu(true)")
        ok(not errs, '%s: no page errors %s' % (body, errs[:2])); pg.close()
    b.close()
print('\n%d failed' % len(fails) if fails else '\nall paper doll checks passed'); sys.exit(1 if fails else 0)
