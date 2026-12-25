# Browser checks for house looks (src/houselooks.js, docs/design/HOUSE_LOOKS.md). Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/looks.py Shardfall_vX.html [/path/to/chrome]
# Every choice on every plan and door side builds and comes down leaving the world as it was, with the plan's own colliders and nothing
# past the two open tiles; the doorway stays clear; the owner's page sits behind the sign online and offline; two quick taps add up;
# offline the choice is saved, read back, and what the house holds stays where it is.
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.338.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--headless=new'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Mason', 'template': 'warrior'}); pg.wait_for_timeout(1500)
    # in one call, so nothing else in the world moves between the counts
    r = pg.evaluate("""() => { const S = __SF, H = SF_HOUSING, x = Math.round(S.P.x) + 40, y = Math.round(S.P.y) + 40, bad = []; let n = 0;
      const ecol = r => JSON.stringify(r.ecol.map(e => [e[0], e[1].map(c => c.slice(0, 4))]));
      for (const plan of Object.keys(H.PLANS).filter(k => !H.PLANS[k].later)) for (const side of H.SIDES) {
        const s0 = JSON.stringify(S.hsCounts()), one = look => S.hsBuild({ id: 'x', plan, x, y, side, name: 'T', owner: 'T', look });
        const plain = one(); const col = ecol(plain), b = H.bounds(plain.rs), M = H.MARGIN, door = H.outside(H.doorOf(plan, x, y, side)); S.hsUnbuild(plain);
        for (const k of H.lookKeys(plan)) for (const c of Object.keys(H.LOOK[k].opts)) {
          const r = one(H.cleanLook(plan, { [k]: c })); n++; const put = r.pieces.flatMap(e => e[1]), extra = put.filter(p => p.look);
          const why = [];
          if (ecol(r) !== col) why.push('colliders');
          if (put.some(p => p.id !== '__roof' && p.id !== '__fx' && !__KIT.ENV_SPR[p.id])) why.push('art ' + put.filter(p => p.id[0] !== '_' && !__KIT.ENV_SPR[p.id]).map(p => p.id));
          if (r.kb.some(b => b.roof.some(t => !__KIT.ENV_SPR[t[0]]))) why.push('roof art');
          if (extra.some(p => p.x < b[0] - M || p.x > b[2] + M || p.y < b[1] - M || p.y > b[3] + M)) why.push('past the margin');
          if (extra.some(p => p.id[0] !== '_' && Math.hypot(p.x - door.x, p.y - door.y) < .6)) why.push('in the doorway');
          S.hsUnbuild(r); if (JSON.stringify(S.hsCounts()) !== s0) why.push('left something'); if (why.length) bad.push([plan, side, k, c, why.join()]); } }
      return { n, bad }; }""")
    check(r['n'] > 500 and not r['bad'], f"{r['n']} looks (every choice, plan and door side) build and come down: the plan's colliders, inside the margin, doorway clear", r['bad'][:6])
    r = pg.evaluate("""async () => { const S = __SF; for (let i = 0; i < 60 && Object.keys(S.HLK.made).some(k => !S.hlArt(k)); i++) await new Promise(r => setTimeout(r, 100));
      let px = 0; for (const [w, h] of Object.values(S.HLK.made)) px += w * h; return { n: Object.keys(S.HLK.made).length, late: Object.keys(S.HLK.made).filter(k => !S.hlArt(k)), mb: px * 4 / 1e6 }; }""")
    check(r['n'] == 14 and not r['late'] and r['mb'] < 7, 'every colour is painted from the kit, all fourteen sheets together under 7 MB', r)
    # online: a new look in the server's news rebuilds the house; the same news again does not; the door keeps its state
    r = pg.evaluate("""() => { const { hsSetAll, HSU, hsNews } = __SF, x = Math.round(__SF.P.x) + 8, y = Math.round(__SF.P.y) - 4, h = o => Object.assign({ id: 'a', plan: 'cottage_timber', x, y, side: 'S', name: 'A', owner: 'Ann', door: 1 }, o);
      hsSetAll([h()]); const a = HSU.houses.get('a'); hsNews({ k: 'house', op: 'add', h: h({ look: { roof: 'moss' } }) }); const b = HSU.houses.get('a'); hsNews({ k: 'house', op: 'add', h: h({ look: { roof: 'moss' }, name: 'B' }) }); const c = HSU.houses.get('a');
      const out = { anew: a !== b, kept: b === c, roof: b.kb[0].roof.some(t => /^hlroof_moss/.test(t[0])), open: b.door.leaf.id, n: HSU.houses.size }; hsSetAll([]); return out; }""")
    check(r['anew'] and r['kept'] and r['roof'] and 'open' in r['open'] and r['n'] == 1, "the server's news of a look builds the house anew once, its door as it was", r)
    r = pg.evaluate("""() => { const S = __SF, x = Math.round(S.P.x) + 8, y = Math.round(S.P.y) - 4, win = (w, h) => { const r = S.hsBuild({ id: 'w', plan: 'cottage_stone', x, y, side: 'S', name: 'A', owner: 'A', look: { windows: w } }), ps = r.pieces.flatMap(e => e[1]).filter(p => /window/.test(p.id)), l = ps.map(p => __DAYL.windowLit(p, h)); S.hsUnbuild(r); return [Math.min(...l), Math.max(...l)]; };
      return { late: win('late', 2), dark: win('dark', 20), noon: win('late', 12), smoke: [S.hlSmokes(null, 7), S.hlSmokes(null, 13), S.hlSmokes(null, 20), S.hlSmokes({ hearth: 'yes' }, 13), S.hlSmokes({ windows: 'dark' }, 20)] }; }""")
    check(r['late'] == [1, 1] and r['dark'] == [0, 0] and r['noon'] == [0, 0], 'windows lit all night are lit at two in the morning and not at noon; dark ones never', r)
    check(r['smoke'] == [True, False, True, True, False], 'chimneys smoke morning and evening, all day over a fireplace, never over a dark house', r)
    # the owner's button and page; nobody else sees it
    r = pg.evaluate("""() => { const base = { id: 'a', name: 'R', owner: 'Ann', plan: 'Timber cottage', cond: 'Well kept', doors: 'locked', door: 0, caps: {}, fee: 500 }, f = role => __SF.hsSignHtml(Object.assign({}, base, { role }), []).includes('data-a="hllookopen"');
      return { own: f('owner'), co: f('coowner'), any: f('anyone'), t: __SF.hlPanel('cottage_timber', null, 'hllookback').includes('Limewash'), w: __SF.hlPanel('cottage_whitewash', { wash: 'rose' }, 'hllookback').includes('Limewash') }; }""")
    check(r == {'own': True, 'co': False, 'any': False, 't': False, 'w': True}, 'only the owner has House looks; limewash is offered on a limewashed cottage only', r)
    # online: picks wait for Use the deeds, which sends the whole look once; a refusal keeps them, the server's news clears them
    r = pg.evaluate("""() => { const S = __SF, p = (l, d) => S.hlPanel('hall_granite', l, 'hllookback', d); return { none: p(null).includes('hluse'), two: p(null, { roof: 'moss', floor: 'earth' }).includes('You still need: Fine roofing deed, Plain floor deed.'), back: p({ roof: 'moss' }, null).includes('No deed needed.') }; }""")
    check(r == {'none': False, 'two': True, 'back': True}, 'the page names the deeds a change takes, and none for going back', r)
    # offline: a real house in the wilds, chosen by tapping
    spot = pg.evaluate("""() => { const S = __SF, HS = SF_HOUSING, m = S.hoMask(), P = S.P, w = { W: S.GW, H: S.GH, mask: m, houses: [] }, m0 = S.ents.find(e => e.kind === 'npc' && e.role === 'architect') || P, cx = Math.round(m0.x), cy = Math.round(P.y);
      for (let r = 20; r < 900; r += 3) for (let a = 0; a < 32; a++) { const x = Math.round(cx + Math.cos(a / 16 * Math.PI) * r), y = Math.round(cy + Math.sin(a / 16 * Math.PI) * r); if (HS.canPlace(w, 'cottage_whitewash', x, y, 'S').ok && S.canStand(P, x + 2.5, y + 2.5)) return { x, y }; } return null; }""")
    check(spot is not None, 'open land for a cottage', spot)
    r = pg.evaluate("""s => { const S = __SF, P = S.P, H = SF_HOUSING; S.hoLoad([{ id: 'hx', plan: 'cottage_whitewash', x: s.x, y: s.y, side: 'S', name: 'Old', door: 0, up: H.fresh('cottage_whitewash', S.GT), things: [{ x: s.x + 1.5, y: s.y + 2, it: S.SF.newItem('dagger', 1) }] }]);
      P.x = s.x + 2.5; P.y = s.y + 3; S.HO.signFor = 'hx'; const h = S.HO.list[0]; return { n: S.HO.list.length, look: h && h.look === undefined }; }""", spot)
    check(r == {'n': 1, 'look': True}, 'a house from a save made before looks loads, with no look', r)
    pg.wait_for_timeout(300); pg.click('#hosign'); pg.wait_for_timeout(200)
    pg.click('[data-a=hllookopen]'); pg.wait_for_timeout(150)
    for k, c in [('roof', 'moss'), ('wash', 'rose'), ('garden', 'cottage'), ('hearth', 'yes')]: pg.click(f'[data-a=hllook][data-k={k}][data-c={c}]')
    deeds = "() => __SF.P.pack.items.filter(i => i.id.startsWith('look_')).map(i => i.id).sort()"
    pg.evaluate("() => { const S = __SF; for (const d of ['look_roof_fine', 'look_roof_fine', 'look_wash_fine', 'look_garden']) S.SF.addItem(S.P.pack, S.SF.newItem(d, 1)); S.ACT.hluse(); }"); pg.wait_for_timeout(150)
    r = pg.evaluate("() => [__SF.HO.list[0].look === undefined, document.querySelector('#hluse').textContent, !!document.querySelector('[data-a=hluse]')]")
    check(r[0] and 'You still need: Fireplace deed' in r[1] and not r[2] and len(pg.evaluate(deeds)) == 4, 'picks are a draft that names the missing deed; until it is there nothing is used or changed', r)
    pg.evaluate("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('look_hearth', 1)); S.ACT.hllook({ k: 'hearth', c: 'yes' }); }"); pg.click('[data-a=hluse]'); pg.wait_for_timeout(200)
    check(pg.evaluate(deeds) == ['look_roof_fine'] and pg.query_selector('#hluse') is None, 'four choices use up their four deeds, once; the spare stays', pg.evaluate(deeds))
    pg.wait_for_timeout(200)
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0], row = S.hoSave()[0], b = document.querySelector('[data-a=hllook][data-c=moss]'); return { look: h.look, saved: row.look, things: h.things.length, doors: S.DOORS.filter(d => d.house === 'hx').length, shut: !S.DOORS.find(d => d.house === 'hx').open, on: b && b.classList.contains('ac'), stand: S.canStand(S.P, S.P.x, S.P.y) }; }""")
    want = {'roof': 'moss', 'wash': 'rose', 'garden': 'cottage', 'hearth': 'yes'}
    check(r['look'] == want and r['saved'] == want, 'the four choices are kept, and they are in the save', r)
    check(r['things'] == 1 and r['doors'] == 1 and r['shut'] and r['on'] and r['stand'], 'what it holds, its one door and where you stand are untouched; the choice is marked', r)
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    r = pg.evaluate("""() => { const e = [...document.querySelectorAll('[data-a=hllook]')].map(b => b.getBoundingClientRect()); return { n: e.length, out: e.filter(b => b.left < 0 || b.right > innerWidth).length, small: Math.min(...e.map(b => b.height)) }; }""")
    check(r['n'] >= 25 and r['out'] == 0 and r['small'] >= 28, 'on an upright phone every choice fits across the screen', r)
    pg.set_viewport_size({'width': 1280, 'height': 800})
    r = pg.evaluate("""() => { const S = __SF, rows = JSON.parse(JSON.stringify(S.hoSave())); rows[0].look.roof = 'lava'; S.hoLoad(rows); const a = S.HO.list[0].look; S.HO.signFor = 'hx'; S.hoLook(S.HO.list[0], null); return { a, none: 'look' in S.hoSave()[0], things: S.HO.list[0].things.length }; }""")
    check(r == {'a': {'wash': 'rose', 'garden': 'cottage', 'hearth': 'yes'}, 'none': False, 'things': 1}, 'a saved look is read back, an unknown choice dropped; as built again leaves nothing in the save', r)
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('FAILED: %d' % len(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
