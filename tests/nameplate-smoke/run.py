# Browser checks for v0.58 overhead names (SF.NAMEPLATE, src/nameplate.js + npOverlay in src/game.js). Python Playwright + Chrome.
# usage: python3 tests/nameplate-smoke/run.py Shardfall_vX.html [/path/to/chrome] [screenshot-dir]
# Every drawn actor has a name by default with nothing selected; names sit over the measured sprite top (a rat lower than a
# person, a troll higher), follow zoom and phone screens, step out of each other's way, use the law's notoriety and the
# creature's real hostility, tag criminals, murderers, pets, summons and the hireling, and never show hidden or invisible
# actors; a ghost sees only its own name; Menu → Names off returns to the old rule; save and reload keep working.
import sys, os, json, http.server, socketserver, threading
from playwright.sync_api import sync_playwright

f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.58.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else os.environ.get('NP_SHOTS', '/tmp/nameplate-shots')
os.makedirs(shots, exist_ok=True)
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)

LABELS = """() => { const S = __SF; S.render(); return S.NPM.pool.map(l => ({ t: l.text, c: l.color, k: l.e.kind, ty: l.e.type || l.e.role || '', id: String(l.e.actorId || l.e.aid || l.e.name), nh: Math.round(l.e._nh || 0),
  x: l.x, y: l.y, oy: l.oy, w: l.w, h: l.h, crowded: l.crowded })); }"""
STEP = "n => { const S = __SF; for (let i = 0; i < n; i++) { if (!S.P.ghost) S.P.hp = S.SF.maxHp(S.P); S.update(.05); } S.render(); }"   # you stay alive while creatures swing
# clear wild ground: nobody within 25 tiles, not protected, so creatures behave like creatures
CLEAR = """() => { const S = __SF, P = S.P; for (let r = 20; r < 400; r += 4) for (let a = 0; a < 24; a++) { const x = P.x + Math.cos(a / 12 * Math.PI) * r, y = P.y + Math.sin(a / 12 * Math.PI) * r;
    if (!S.canStand(P, x, y) || S.protAt(x, y) || [[2,0],[-2,0],[0,2],[3,1],[1,-3],[-3,1]].some(([dx, dy]) => !S.canStand({ kind: 'mon', type: 'troll' }, x + dx, y + dy))) continue;
    if (S.ents.some(e => e !== P && (e.kind === 'npc' || e.kind === 'mon') && !e.gone && Math.hypot(e.x - x, e.y - y) < 25)) continue;
    P.x = x; P.y = y; P.sel = null; P.hp = S.SF.maxHp(P); S.update(.05); return [Math.round(x), Math.round(y)]; } return null; }"""
CALM = "() => { for (const e of __SF.ents) if (e.kind === 'mon') { e.pacified = 0; e.state = 'idle'; e.target = null; e.speed = 0; e.nav = null; e.home = { x: e.x, y: e.y }; } }"
# served over http: the people are drawn from the 3D sheets, which a file: page never loads (it would draw only their shadows)
srv = socketserver.TCPServer(('127.0.0.1', 0), lambda *a, **k: http.server.SimpleHTTPRequestHandler(*a, directory=os.path.dirname(f), **k)); srv.RequestHandlerClass.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(f))
# nobody goes for the player from the crowd check on (the colour checks are done by then): on a slow machine six rats killed the 30-hit-point mage in real time,
# and a ghost is shown no living creature's name
QUIET = "() => { for (const e of __SF.ents) if (e.kind === 'mon') e.pacified = 1e12; }"

def start(pg, errs):
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text and 'fonts.g' not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(500)
    pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'advanced', 'stats': [45, 10, 25], 'skills': [['magery', 50], ['healing', 30], ['meditation', 20]]}); pg.wait_for_timeout(900)
    pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(4000)   # the 3D sheets load lazily

def by(ls, pred): return [l for l in ls if pred(l)]
def overlaps(a, b):
    ab, bb = a['y'] - a['oy'], b['y'] - b['oy']
    return abs(a['x'] - b['x']) * 2 < a['w'] + b['w'] and ab - a['h'] < bb and ab > bb - b['h']

with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    # ---------------- desktop
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []; start(pg, errs)
    ls = pg.evaluate(LABELS)
    check(pg.evaluate("() => __SF.P.sel") is None, 'nothing is selected at the start')
    drawn = pg.evaluate("() => __SF.ents.filter(e => !e.gone && e.kind !== 'corpse' && e._npF === __SF.NPM.frame && !(__SF.insideBuild(e.x, e.y) && __SF.insideBuild(e.x, e.y) !== __SF.insideBuild(__SF.P.x, __SF.P.y))).map(e => String(e.actorId || e.aid || e.name))")
    named = {l['id'] for l in ls if l['t']}
    check(len(drawn) >= 4 and all(d in named for d in drawn), 'every actor drawn at the quay has a name without selection or hover', [d for d in drawn if d not in named])
    me = by(ls, lambda l: l['k'] == 'player')
    check(len(me) == 1 and me[0]['t'] == 'Tess' and me[0]['c'] == '#5aa8ff', 'your own name, innocent blue', me)
    wren = by(ls, lambda l: l['k'] == 'ally')
    check(len(wren) == 1 and wren[0]['t'] == 'Wren (hireling)' and wren[0]['c'] == '#7ee08a', 'the hireling: green and tagged', wren)
    npc = by(ls, lambda l: l['k'] == 'npc')
    check(npc and all(l['c'] == '#5aa8ff' for l in npc) and any(', healer' in l['t'] for l in npc), 'townsfolk: blue, with their occupation', [l['t'] for l in npc])
    check(all(40 <= l['nh'] <= 110 for l in me + wren + npc), 'people: the measured sprite height is a person\'s', [l['nh'] for l in me + wren + npc])
    pg.screenshot(path=os.path.join(shots, 'desktop_quay.png'))

    # creatures in the wild: a rat, a deer (timid wildlife), a troll, a boss, a pet and a summon
    check(pg.evaluate(CLEAR) is not None, 'found clear wild ground')
    pg.evaluate("""() => { const S = __SF; window.__m = { rat: S.spawnMon('rat', 3, -1), troll: S.spawnMon('troll', -3, 1), orc: S.spawnMon('orc', 1, 3), deer: S.spawnMon('deer', 2, 2), boss: S.spawnMon('bellkeeper', -2, -4) };
      const pet = S.spawnMon('hound', 4, 2); pet.kind = 'pet'; pet.name = 'Biscuit'; pet.order = 'stay'; window.__m.pet = pet;
      const sm = S.spawnMon('rat', -4, 3); sm.kind = 'pet'; sm.summon = { id: 'test' }; sm.name = 'conjured dock rat'; sm.order = 'stay'; window.__m.sm = sm; }""")
    pg.evaluate(CALM); pg.evaluate(STEP, 2); pg.evaluate(CALM); pg.wait_for_timeout(600); pg.evaluate(STEP, 1)
    ls = pg.evaluate(LABELS); L = lambda ty, k='mon': (by(ls, lambda l: l['ty'] == ty and l['k'] == k) or [None])[0]
    rat, troll, orc, deer, boss, pet = L('rat'), L('troll'), L('orc'), L('deer'), L('bellkeeper'), L('hound', 'pet')
    sm = by(ls, lambda l: l['k'] == 'pet' and 'summoned' in l['t'])
    check(all(x is not None for x in (rat, troll, orc, deer, boss, pet)) and sm, 'rat, troll, orc, deer, boss, pet and summon all have names', [x and x['t'] for x in (rat, troll, orc, deer, boss, pet)])
    if all(x is not None for x in (rat, troll, orc, boss)):
        hum = me[0]['nh']
        check(rat['nh'] < 0.7 * hum, 'a rat\'s name sits low, over the rat (measured height well under a person\'s)', [rat['nh'], hum])
        check(troll['nh'] > hum and boss['nh'] > hum, 'a troll\'s and the Bellkeeper\'s names sit higher than a person\'s', [troll['nh'], boss['nh'], hum])
        check(rat['c'] == '#ff7a5a' and troll['c'] == '#ff7a5a', 'creatures that attack you on sight are red-orange', [rat['c'], troll['c']])
        check(boss['c'] == '#ffa040', 'a boss is orange', boss['c'])
    if deer: check(deer['c'] == '#c8c8c8' and deer['t'] == 'red deer', 'timid wildlife is grey and named by species', [deer['t'], deer['c']])
    if pet: check(pet['t'] == 'Biscuit (tame)' and pet['c'] == '#7ee08a', 'a pet shows its own name, green, tagged tame', [pet['t'], pet['c']])
    if sm: check(sm[0]['c'] == '#7ee08a', 'a summon is green and tagged summoned', sm[0]['t'])
    # the label hugs the measured top: bottom edge = screen feet − height / zoom factor
    # render first, in the same call: the page's own animation frames run between two evaluate calls, so a label read from the
    # last frame could sit 1-2 px off the troll's position and height of the next one (failed at 1.7 px on a runner)
    geo = pg.evaluate("() => { const S = __SF, m = __m.troll; S.render(); const l = S.NPM.pool.find(l => l.e === m), s = S.screenOf(m); return { y: l.y, oy: l.oy, feet: s.y, nh: m._nh, f: S.CAM.f }; }")
    check(abs(geo['y'] + geo['oy'] * 0 - (geo['feet'] - geo['nh'] / geo['f'] - 2)) <= 1.5, 'the name is placed from the real sprite top through the camera transform', geo)
    pg.screenshot(path=os.path.join(shots, 'desktop_creatures.png'))

    # zoom: the label follows the head at every zoom and keeps its size
    zs = []
    for i in range(4):
        z = pg.evaluate("""() => { const S = __SF; S.render(); const m = __m.troll, l = S.NPM.pool.find(l => l.e === m), s = S.screenOf(m); return { z: S.ZOOM, gap: s.y - l.y, nh: m._nh / S.CAM.f, fs: l.h - (l.bar ? 6 : 0) - (l.tele ? 18 : 0) }; }""")
        zs.append(z)
        pg.evaluate("() => { __SF.openPanel('menu'); document.querySelector('[data-a=zoom]').click(); __SF.closePanel(); }"); pg.wait_for_timeout(200); pg.evaluate(STEP, 1)
    check(len({round(z['z'], 2) for z in zs}) == 4, 'cycled through all four zoom levels', [z['z'] for z in zs])
    check(all(abs(z['gap'] - z['nh'] - 2) < 2.5 for z in zs), 'at every zoom the name is anchored on the troll\'s head (before any overlap step)', zs)
    check(len({z['fs'] for z in zs}) == 1, 'the label keeps one size at every zoom', [z['fs'] for z in zs])
    pg.evaluate("() => { while (__SF.ZOOM !== .7) { __SF.openPanel('menu'); document.querySelector('[data-a=zoom]').click(); __SF.closePanel(); } }")

    # overlap: six rats on one spot get six readable, non-overlapping names
    pg.evaluate("() => { const S = __SF; window.__crowd = []; for (let i = 0; i < 6; i++) { const m = S.spawnMon('rat', 0, -3); m.x = S.P.x + .05 * i; m.y = S.P.y - 3; m.home = { x: m.x, y: m.y }; __crowd.push(m); } }")
    pg.evaluate(CALM); pg.evaluate(QUIET); pg.evaluate(STEP, 1)
    cr = pg.evaluate("() => { __SF.render(); return __SF.NPM.pool.filter(l => __crowd.includes(l.e)).map(l => ({ x: l.x, y: l.y, oy: l.oy, w: l.w, h: l.h, crowded: l.crowded })); }")
    bad = [(i, j) for i in range(len(cr)) for j in range(i) if overlaps(cr[i], cr[j])]
    check(len(cr) == 6 and not bad, 'six overlapping rats: six names, none on top of another', bad)
    # heights settle over a few frames (rise fast, settle slowly), so let them settle before comparing two layouts
    # lay out the same frame's labels twice, in opposite storage orders (re-rendering would compare two animation frames:
    # the v0.62 creatures breathe, so their measured tops move a pixel or two between frames)
    a, b = pg.evaluate("""() => { for (let i = 0; i < 60; i++) __SF.render();
      const src = __SF.NPM.pool.map(l => ({ x: l.x, y: l.y, w: l.w, h: l.h, pri: l.pri, d: l.d, key: l.key, c: __crowd.includes(l.e) }));
      const run = arr => __SF.NPL.layout(arr.map(l => Object.assign({}, l)), { gap: 1 }).filter(l => l.c).sort((p, q) => p.key < q.key ? -1 : 1).map(l => Math.round(l.oy)).join(',');
      return [run(src), run(src.slice().reverse())]; }""")
    check(a == b and len(a.split(',')) == 6, 'the layout does not depend on the order actors are stored in', [a, b])
    pg.screenshot(path=os.path.join(shots, 'desktop_crowd.png'))

    # selection: the selected rat gets the first, unmoved place
    sel = pg.evaluate("() => { const S = __SF; S.P.sel = __crowd[5]; S.render(); const l = S.NPM.pool.find(l => l.e === __crowd[5]); return { oy: l.oy, pri: l.pri, bar: l.bar }; }")
    check(sel['oy'] == 0 and sel['pri'] == 0, 'the selected actor keeps its place at the top of the order', sel)
    pg.evaluate("() => { __SF.P.sel = null; for (const m of __crowd) __SF.rmEnt(m); }")

    # hidden and invisible: no label; your own name stays while you hide, dimmed and tagged
    hid = pg.evaluate("""() => { const S = __SF; __m.orc.hidden = true; __m.deer.invisUntil = S.GT + 60; S.P.hidden = true; S.render();
      const has = e => S.NPM.pool.some(l => l.e === e); const me = S.NPM.pool.find(l => l.e === S.P);
      const r = { orc: has(__m.orc), deer: has(__m.deer), me: me && me.text, dim: me && me.dim }; __m.orc.hidden = false; __m.deer.invisUntil = 0; S.P.hidden = false; return r; }""")
    check(hid['orc'] is False, 'a hidden creature shows no name')
    check(hid['deer'] is False, 'an invisible creature shows no name')
    check(hid['me'] == 'Tess (hidden)' and hid['dim'], 'while you hide your own name stays, dimmed and tagged', hid)
    # an actor the renderer did not draw (off level, culled) never gets a label
    nd = pg.evaluate("() => { const S = __SF, m = __m.rat; S.render(); m._npF = -1; const vis = S.NPL.visible({ drawn: m._npF === S.NPM.frame }); return vis; }")
    check(nd is False, 'an actor not drawn this frame gets no label')

    # another player online (v0.47 shared movement): named, cleaned, blue, measured like a person, still named with Names off
    rm = pg.evaluate("""() => { const S = __SF, P = S.P, e = { kind: 'remote', id: 'r9', nid: 9, characterId: 'c9', name: 'Bob\u202e the\u0007 Brave', title: '', look: P.look, equip: P.equip, x: P.x + 1.5, y: P.y - 1.5, sect: 0, speed: 0, hp: 1, max: 1, buf: [] };
      S.ents.push(e); for (let i = 0; i < 6; i++) S.render(); const l = S.NPM.pool.find(l => l.e === e); const r = l ? { t: l.text, c: l.color, nh: Math.round(e._nh || 0), bar: l.bar } : null;
      S.openPanel('menu'); document.querySelector('[data-a=names]').click(); S.closePanel(); S.render(); r.off = S.NPM.pool.some(l => l.e === e && l.text);
      S.openPanel('menu'); document.querySelector('[data-a=names]').click(); S.closePanel(); S.ents.splice(S.ents.indexOf(e), 1); S.render(); return r; }""")
    check(rm and rm['t'] == 'Bob the Brave' and rm['c'] == '#5aa8ff' and 40 <= rm['nh'] <= 110 and not rm['bar'] and rm['off'], 'another player online: cleaned name, blue, a person\'s height, shown even with Names off', rm)
    # law state: a criminal player is grey and tagged; an outlaw is red and tagged murderer
    law = pg.evaluate("""() => { const S = __SF; const r = {}; const ox = S.NPL.relation({ noto: 'murderer' }); r.out = [ox.color, ox.tag];
      const c = S.NPL.relation({ self: true, noto: 'criminal' }); r.crim = [c.color, c.tag]; r.me = S.npRel(S.P).color;
      const o = S.ents.find(e => e.kind === 'npc' && e.role === 'outlaw'); if (o) { const q = S.npRel(o); r.real = [o.name, q.color, q.tag]; } return r; }""")
    check(law['out'] == ['#ff5a48', '(murderer)'] and law['crim'] == ['#b8b8b8', '(criminal)'], 'murderers red and criminals grey, each with a word, not colour alone', law)
    if 'real' in law: check(law['real'][1] == '#ff5a48' and law['real'][2] == '(murderer)', 'the Ashfen outlaws are red murderers from the real law state', law['real'])
    check(law['me'] == '#5aa8ff', 'you are innocent blue by default')

    # names off: back to the old rule (selected actor and people nearby)
    off = pg.evaluate("""() => { const S = __SF; S.openPanel('menu'); const b = document.querySelector('[data-a=names]'); const t0 = b.textContent; b.click(); S.closePanel(); S.render();
      const r = { t0, mon: S.NPM.pool.filter(l => l.e.kind === 'mon' && l.text).length }; S.openPanel('menu'); document.querySelector('[data-a=names]').click(); S.closePanel(); S.render();
      r.monOn = S.NPM.pool.filter(l => l.e.kind === 'mon' && l.text).length; return r; }""")
    check(off['t0'] == 'Names: on' and off['mon'] == 0 and off['monOn'] > 0, 'Menu → Names toggles them (on by default)', off)

    # roofs (v0.58.1): someone inside a building is named only to a player inside the same building, as in UO
    rf = pg.evaluate("""() => { const S = __SF, P = S.P; const e = S.ents.find(e => e.kind === 'npc' && !e.gone && !e.hidden && S.insideBuild(e.x, e.y)); if (!e) return null; const b = S.insideBuild(e.x, e.y);
      const look = () => { for (let i = 0; i < 4; i++) S.render(); return S.NPM.pool.some(l => l.e === e && l.text); };
      const keep = e.life ? e.life.thinkAt : 0; if (e.life) e.life.thinkAt = S.GT + 1e9; e.nav = null;
      let ox = null; for (let r = 1; r < 8 && !ox; r++) for (let k = 0; k < 16 && !ox; k++) { const a = k / 16 * Math.PI * 2, x = b.x - r * Math.cos(a) - .5, y = b.y + b.h / 2 + r * Math.sin(a); if (!S.insideBuild(x, y) && S.canStand(P, x, y)) ox = [x, y]; }
      if (!ox) return { noOutside: true };
      P.x = ox[0]; P.y = ox[1]; const outside = look(); P.x = e.x + .3; P.y = e.y; const sameIn = S.insideBuild(P.x, P.y) === b && look();
      return { who: e.name, outside, sameIn }; }""")
    check(rf is None or (rf.get('outside') is False and rf.get('sameIn') is True), 'an NPC under a roof is not named from outside, and is named from inside the same building', rf)
    # a ghost sees only its own name
    gh = pg.evaluate("() => { const S = __SF; S.damagePlayer(9999, null); S.update(.05); S.render(); return S.NPM.pool.map(l => l.e === S.P ? 'me' : l.e.kind); }")
    check(gh == ['me'] or gh == [], 'a ghost sees no names but its own', gh)
    check(not errs, 'no page errors', errs[:3])
    pg.close()

    # ---------------- phone (iPhone-size portrait and landscape)
    for name, vp in (('phone_portrait', {'width': 390, 'height': 844}), ('phone_landscape', {'width': 844, 'height': 390})):
        ctx = br.new_context(viewport=vp, device_scale_factor=3, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []; start(pg, errs)
        pg.evaluate("() => { const b = document.querySelector('#rot:not([hidden]) [data-a=rotok]'); if (b) b.click(); }"); pg.wait_for_timeout(300)
        ls = pg.evaluate(LABELS)
        check(len([l for l in ls if l['t']]) >= 3 and pg.evaluate("() => __SF.NPM.pool.every(l => !l.text || l.h - (l.bar ? 6 : 0) - (l.tele ? 18 : 0) - (l.say ? l.sh + 1 : 0) === 14)"), name + ': names drawn at the 12 px phone size', [l['t'] for l in ls])
        pg.screenshot(path=os.path.join(shots, name + '_quay.png'))
        pg.evaluate(CLEAR)
        pg.evaluate("() => { const S = __SF; S.spawnMon('rat', 2, -1); S.spawnMon('troll', -2, 1); S.spawnMon('orc', 1, 2); const pet = S.spawnMon('hound', 2, 2); pet.kind = 'pet'; pet.name = 'Biscuit'; pet.order = 'stay'; }")
        pg.evaluate(CALM); pg.evaluate(STEP, 2); pg.evaluate(CALM); pg.wait_for_timeout(500); pg.evaluate(STEP, 1)
        ls = pg.evaluate(LABELS)
        check({'dock rat', 'troll', 'orc', 'Biscuit (tame)'} <= {l['t'] for l in ls}, name + ': creatures named on the phone', [l['t'] for l in ls])
        pg.screenshot(path=os.path.join(shots, name + '_creatures.png'))
        check(not errs, name + ': no page errors', errs[:3])
        ctx.close()

    # ---------------- save and reload keep working with names on
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []; start(pg, errs)
    pg.evaluate("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
    check(pg.evaluate("() => __SF.P.name") == 'Tess' and pg.evaluate("() => __SF.NPM.shown") > 0 and not errs, 'save and reload: names back, no errors', errs[:3])
    br.close()

print(('ALL PASS' if not fails else f'{len(fails)} FAILED'))
sys.exit(1 if fails else 0)
