# Browser checks for SBX-1c: the house decorator (src/decorate-ui.js), in the offline game. Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/decorate.py Shardfall_vX.html [/path/to/chrome] [shots dir]
# In your own cottage a Decorate button shows; it opens the carved-wood bar (the controller's window while it is open). Every lock down
# stands in the world (a dagger as its picture, a table as itself); a click on one chooses it; Raise lifts it onto the table (drawn
# after the table, at its height), Fine nudges move it a twentieth, Turn mirrors it; the bar shows the lock down count; W A S D still
# walk while it is open; Lock down… locks something from the backpack and chooses it; the height survives a save and reload; Release
# puts it in the backpack with no height; Escape closes the bar. Saves decorate_*.png in the shots dir (default /tmp).
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
shots = sys.argv[3] if len(sys.argv) > 3 else '/tmp'
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--headless=new'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Decorator', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    # no wanderer may step onto a plot between the judging and the placing (smoke (2) flaked on "Someone or something is standing there"): clear the creatures and townsfolk near it in the same call
    CLR_JS = """window.__CLR = (x, y) => { const S = __SF; for (const e of S.ents.filter(e => !e.gone && e !== S.P && (e.kind === 'mon' || e.kind === 'npc') && e.role !== 'architect' && Math.abs(e.x - x) < 14 && Math.abs(e.y - y) < 14)) S.rmEnt(e); };"""
    pg.add_init_script(CLR_JS); pg.evaluate("() => { " + CLR_JS + " }")
    # an offline cottage (the same way tests/housing-smoke/offline.py builds one)
    spot = pg.evaluate("""() => { const S = __SF, HS = SF_HOUSING, m = S.hoMask(), P = S.P, W = S.GW, H = S.GH, n = S.ents.find(e => e.kind === 'npc' && e.role === 'architect'); if (n) { P.x = n.x + 1; P.y = n.y; }   // out of Mynoc, as offline.py
      const w = { W, H, mask: m, houses: [] }; const cx = Math.round(P.x), cy = Math.round(P.y);
      for (let r = 20; r < 600; r += 3) for (let a = 0; a < 32; a++) { const x = Math.round(cx + Math.cos(a / 16 * Math.PI) * r), y = Math.round(cy + Math.sin(a / 16 * Math.PI) * r);
        if (!HS.canPlace(w, 'cottage_timber', x, y, 'S').ok) continue; const sx = x + 2.5, sy = y + 6 + 3; if (!S.canStand(P, sx, sy) || !S.canStand(P, x + 2.5, y + 2.5)) continue; return { x, y, sx, sy }; }
      return null; }""")
    check(spot is not None, 'open land for a cottage', spot)
    r = pg.evaluate("""s => { const S = __SF, P = S.P, SF = S.SF; SF.addItem(P.pack, SF.newItem('deed_cottage_timber', 1)); P.x = s.sx; P.y = s.sy;
      const it = P.pack.items.find(i => i.id === 'deed_cottage_timber'); S.ACT.hsuse({ u: it.uid }); S.HSU.pin = { x: s.x + 2.5, y: s.y + 3 }; S.HSU.side = 'S'; S.render(); S.render(); __CLR(s.x + 2.5, s.y + 3); S.hoPlace();
      const h = S.HO.list[0]; return { n: S.HO.list.length, id: h && h.id }; }""", spot)
    check(r['n'] == 1, 'a cottage stands', r)
    # a table, a stool, a bookcase, and three small things on the floor
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, h = S.HO.list[0]; S.HO.signFor = h.id;
      for (const [id, dx, dy] of [['fn_table', 2.5, 2.4], ['fn_stool', 3.4, 2.6], ['fn_bookcase', 4.3, 1.0], ['dagger', 2.0, 3.4], ['rare_fruit_basket', 2.6, 3.6], ['candle', 3.0, 3.4]]) {
        if (!SF.ITEMS[id]) continue; P.x = h.x + dx; P.y = h.y + dy; const it = SF.newItem(id, 1); SF.addItem(P.pack, it); S.hoDown(it.uid); }
      P.x = h.x + 2.6; P.y = h.y + 4.2; S.closePanel(); S.decTick();
      const shown = (S.FN_SHOWN.get('off:' + h.id) || []).map(e => e[1]), btn = document.querySelector('#hdopen');
      return { things: h.things.map(t => t.it.id), shown: shown.length, icons: shown.filter(p => p.icon).map(p => p.item), open: !!btn && !btn.hidden, ids: Object.keys(SF.ITEMS).filter(k => /fruit|candle/.test(k)).slice(0, 8) }; }""")
    check(r['shown'] == len(r['things']) and 'dagger' in r['icons'], 'every lock down stands in the world; a dagger as its picture', r)
    check(r['open'], 'a Decorate button shows in your own house', r)
    pg.wait_for_timeout(200); pg.evaluate("() => { __SF.render(); }"); pg.screenshot(path=os.path.join(shots, 'decorate_0_closed.png'))
    pg.click('#hdopen'); pg.wait_for_timeout(300)
    r = pg.evaluate("""() => { const S = __SF, b = document.querySelector('#hdbar'); return { on: S.DEC.on, bar: !!b && !b.hidden, scope: S.gpScope() && S.gpScope().id, count: b && b.textContent.includes('Locked down'), active: document.activeElement && document.activeElement.id }; }""")
    check(r['on'] and r['bar'] and r['count'], 'Decorate opens the bar, with the lock down count', r)
    check(r['scope'] == 'hdbar', "with a controller the bar is the window the highlight lives in", r)
    check(r['active'] != 'hdopen', 'the click hands the keys back to the game', r)
    # a click on the dagger in the world chooses it
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], i = h.things.findIndex(t => t.it.id === 'dagger'), t = h.things[i], so = S.screenOf({ x: t.x, y: t.y });
      S.tapWorld(so.x, so.y - 12 / S.CAM.f); return { sel: S.DEC.sel, i, mark: S.FN_SEL && S.FN_SEL.d }; }""")
    check(r['sel'] == r['i'] and r['mark'] == 'dagger', 'a click on a lock down in the world chooses it', r)
    # raise it onto the table: drawn at its height, after the table
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], i = S.DEC.sel, t = h.things[i], tb = h.things.find(o => o.it.id === 'fn_table');
      S.DEC.fine = false; for (let k = 0; k < 4; k++) S.decDo('xp'); for (let k = 0; k < 4; k++) S.decDo('ym');   // over to the table
      const ups = []; for (let k = 0; k < 8; k++) { S.decDo('up'); ups.push(t.it.fz); } S.DEC.fine = true; S.decDo('down'); S.decDo('xp');
      const sh = S.FN_SHOWN.get('off:' + h.id).map(e => e[1]), pc = sh.find(p => p.item === 'dagger'), tp = sh.find(p => p.item === 'fn_table');
      return { fz: t.it.fz, h: pc.h, x: t.x, tx: tb.x, ty: tb.y, y: t.y, after: pc.d > tp.d, ups, msg: S.DEC.msg }; }""")
    check(abs(r['fz'] - 0.78) < 1e-9 and r['h'] == r['fz'], 'Raise lifts it a tenth a press, Fine lowers it a fiftieth; it is drawn at that height', r)
    check(r['after'], 'raised onto the table it is drawn after the table (it stands on it)', r)
    pg.evaluate("() => { __SF.DEC.fine = false; __SF.decRender(); }")
    # turning mirrors a thing that is not furniture
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], t = h.things[S.DEC.sel]; S.decDo('turn'); const pc = S.FN_SHOWN.get('off:' + h.id).map(e => e[1]).find(p => p.item === 'dagger'); return { fr: t.it.fr, flip: pc.flip }; }""")
    check(r['fr'] == 1 and r['flip'], 'Turn mirrors a dagger', r)
    # the basket onto the table too, for the picture
    pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], i = h.things.findIndex(t => /fruit/.test(t.it.id)); if (i < 0) return; S.DEC.sel = i; for (let k = 0; k < 4; k++) S.decDo('ym'); for (let k = 0; k < 2; k++) S.decDo('xm'); for (let k = 0; k < 8; k++) S.decDo('up'); S.decTick(); }""")
    pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], i = h.things.findIndex(t => t.it.id === 'dagger'); S.DEC.sel = i; S.decTick(); S.render(); }"""); pg.wait_for_timeout(250)
    pg.screenshot(path=os.path.join(shots, 'decorate_1_bar.png'))
    # W A S D still walk with the bar open
    y0 = pg.evaluate("() => [__SF.P.x, __SF.P.y]"); pg.keyboard.down('s'); pg.wait_for_timeout(500); pg.keyboard.up('s'); y1 = pg.evaluate("() => [__SF.P.x, __SF.P.y]")
    check(abs(y1[0] - y0[0]) + abs(y1[1] - y0[1]) > 0.2 and pg.evaluate("() => __SF.DEC.on"), 'W A S D still walk while the bar is open', [y0, y1])
    pg.evaluate("() => { const S = __SF, h = S.HO.list[0]; S.P.x = h.x + 2.6; S.P.y = h.y + 3.4; }")
    # Lock down…: from the backpack, chosen at once
    r = pg.evaluate("""() => { const S = __SF, SF = S.SF, P = S.P, h = S.HO.list[0], it = SF.newItem('dagger', 1); SF.addItem(P.pack, it); const n = h.things.length;
      document.querySelector('#hdbar [data-dec="pick"]').click(); const b = document.querySelector('#hdbar [data-dec="down:' + it.uid + '"]'); if (b) b.click();
      return { had: !!b, n0: n, n: h.things.length, sel: S.DEC.sel, last: h.things.length - 1, count: document.querySelector('#hdbar').textContent.includes('Locked down ' + h.things.length + '/') }; }""")
    check(r['had'] and r['n'] == r['n0'] + 1 and r['sel'] == r['last'] and r['count'], 'Lock down… locks something from the backpack where you stand and chooses it; the count follows', r)
    # the height and mirroring survive a save and reload
    pg.evaluate("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], t = h && h.things.find(o => o.it.id === 'dagger'), pc = h && (S.FN_SHOWN.get('off:' + h.id) || []).map(e => e[1]).find(p => p.item === 'dagger'); return { fz: t && t.it.fz, fr: t && t.it.fr, h: pc && pc.h }; }""")
    check(r['fz'] == 0.78 and r['fr'] == 1 and r['h'] == 0.78, 'after a reload it stands at its height, turned', r)
    # Release: into the backpack, with no height and no mirroring; Escape closes the bar
    r = pg.evaluate("""() => { const S = __SF, P = S.P, h = S.HO.list[0], i = h.things.findIndex(o => o.it.id === 'dagger'), t = h.things[i]; P.x = t.x; P.y = t.y + .5; S.decOpen(); S.DEC.sel = i; S.decRelease();
      const it = P.pack.items.find(x => x.uid === t.it.uid); return { back: !!it, fz: it && it.fz, fr: it && it.fr, left: h.things.includes(t) }; }""")
    check(r['back'] and r.get('fz') is None and r.get('fr') is None and not r['left'], 'Release puts it in the backpack with no height and no mirroring', r)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    r = pg.evaluate("() => { const b = document.querySelector('#hdbar'); return { on: __SF.DEC.on, hidden: !b || b.hidden, sel: __SF.FN_SEL }; }")
    check(not r['on'] and r['hidden'] and r['sel'] is None, 'Escape closes the bar', r)
    # a spell held at home: its box stands above the Decorate button and the House sign, never under them
    r = pg.evaluate("""() => { const S = __SF, P = S.P, h = S.HO.list[0]; P.x = h.x + 2.6; P.y = h.y + 4.2; S.decTick(); P.held = { sp: S.SF.SPELL['magery.62'], until: S.GT + 30 }; return S.GT; }"""); pg.wait_for_timeout(500)
    r = pg.evaluate("""() => { const q = s => { const e = document.querySelector(s), r = e && !e.hidden && e.getBoundingClientRect(); return r && r.width ? [r.top, r.bottom] : null; }; const o = { box: q('#tgtcast'), btn: q('#hdopen'), sign: q('#hosign') || q('#hssign') }; __SF.P.held = null; return o; }""")
    check(r['box'] and r['btn'] and r['box'][1] <= r['btn'][0] and (not r['sign'] or r['box'][1] <= r['sign'][0]), "a held spell's box is above the Decorate button and the House sign", r)
    # a phone held sideways: the bar fits on the screen
    pg.set_viewport_size({'width': 844, 'height': 390}); pg.evaluate("() => { const S = __SF, h = S.HO.list[0]; S.P.x = h.x + 2.6; S.P.y = h.y + 4.2; S.decOpen(); S.render(); }"); pg.wait_for_timeout(300)
    r = pg.evaluate("() => { const r = document.querySelector('#hdbar').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, W: innerWidth, H: innerHeight }; }")
    check(r['l'] >= 0 and r['r'] <= r['W'] and r['t'] >= 0 and r['b'] <= r['H'], 'on a phone held sideways the bar fits on the screen', r)
    pg.screenshot(path=os.path.join(shots, 'decorate_2_phone.png'))
    # and upright: inside the screen and off the house
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.evaluate("() => { const S = __SF; if (!S.DEC.on) S.decOpen(); S.render(); }"); pg.wait_for_timeout(500)
    r = pg.evaluate("() => { const r = document.querySelector('#hdbar').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, W: innerWidth, H: innerHeight }; }")
    check(r['l'] >= 0 and r['r'] <= r['W'] and r['t'] > r['H'] / 2 and r['b'] <= r['H'], 'on a phone held upright the bar fits in the lower half of the screen', r)
    pg.screenshot(path=os.path.join(shots, 'decorate_3_upright.png'))
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
