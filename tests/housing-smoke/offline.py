# Browser checks for MP-08h-08: player houses in the offline game (src/housing-offline.js). Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/offline.py Shardfall_vX.html [/path/to/chrome]
# Oswin Marl sells a deed offline; the plans judge the ground here (the exported mask, other houses, anyone standing there);
# placing builds the house from the kit with its door one of the world's doors; things are locked down; the house, its lock
# downs and its upkeep survive a reload (save format 11); a format-10 save migrates with a backup; upkeep is paid from the bank
# on play time; four unpaid weeks bring it down into a ruin pile; taking it down gives the deed back; one house per save.
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.281.html')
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
    pg.evaluate("o => __CC.quick(o)", {'name': 'Mason', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    # no wanderer may step onto a plot between the judging and the placing (smoke (2) flaked on "Someone or something is standing there"): clear the creatures and townsfolk near it in the same call
    CLR_JS = """window.__CLR = (x, y) => { const S = __SF; for (const e of S.ents.filter(e => !e.gone && e !== S.P && (e.kind === 'mon' || e.kind === 'npc') && e.role !== 'architect' && Math.abs(e.x - x) < 14 && Math.abs(e.y - y) < 14)) S.rmEnt(e); };"""
    pg.add_init_script(CLR_JS); pg.evaluate("() => { " + CLR_JS + " }")
    # the architect's window offline: buy a timber cottage deed and a rod from pack and bank
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, n = S.ents.find(e => e.kind === 'npc' && e.role === 'architect');
      if (!n) return { none: true }; const g0 = SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold'); P.x = n.x + 1; P.y = n.y; S.SF.addItem(P.pack, SF.newItem('gold', 20000)); SF.addItem(P.bank, SF.newItem('gold', 40000));
      S.talk(n); const panel = S.PANEL_K, html = document.querySelector('#panel') ? document.querySelector('#panel').innerHTML : '';
      S.ACT.hobuy({ k: 'cottage_timber' }); S.ACT.hobuy({ k: 'rod' }); S.ACT.hobuy({ k: 'castle_stone' });
      return { panel, html: html.includes('Timber cottage deed') && !html.includes('Castle deed'), deed: SF.count(P.pack, 'deed_cottage_timber'), rod: SF.count(P.pack, 'survey_rod'),
        gold: SF.count(P.pack, 'gold') + SF.count(P.bank, 'gold') - g0, name: n.name }; }""")
    check(r.get('panel') == 'hoarch' and r.get('html'), "Oswin Marl opens Beam & Measure offline with every placeable plan's deed and no later ones", r)
    check(r.get('deed') == 1 and r.get('rod') == 1 and r.get('gold') == 60000 - 30000 - 60, 'a deed and the rod are bought from pack then bank; a later plan cannot be', r)
    # the deed's bag button and the survey: the mask is made once, then the ghost is judged here
    r = pg.evaluate("""() => { const S = __SF, P = S.P, it = P.pack.items.find(i => i.id === 'deed_cottage_timber'); return { btn: S.hsBagBtn(it).includes('Place house') }; }""")
    check(r['btn'], 'the deed shows "Place house" in the backpack offline')
    spot = pg.evaluate("""() => { const S = __SF, HS = SF_HOUSING, m = S.hoMask(), P = S.P, W = S.GW, H = S.GH;
      const w = { W, H, mask: m, houses: [] }, out = []; const cx = Math.round(P.x), cy = Math.round(P.y);
      for (let r = 20; r < 600; r += 3) for (let a = 0; a < 32; a++) { const x = Math.round(cx + Math.cos(a / 16 * Math.PI) * r), y = Math.round(cy + Math.sin(a / 16 * Math.PI) * r);
        if (!HS.canPlace(w, 'cottage_timber', x, y, 'S').ok) continue; const sx = x + 2.5, sy = y + 6 + 3; if (!S.canStand(P, sx, sy) || !S.canStand(P, x + 2.5, y + 2.5)) continue; out.push({ x, y, sx, sy }); if (out.length >= 6) return out; }
      return out.length ? out : null; }""")
    check(spot is not None, 'open land for a cottage is found near Mynoc', spot)
    # the land is judged with everyone standing on it (the world moves on between calls: a wanderer can step onto the plot), so try
    # each open candidate in turn, as tests/housing-smoke/rares.py does, and report the last refusal
    cands = spot or []
    r = None
    for spot in cands:
        r = pg.evaluate("""s => { const S = __SF, P = S.P, HSU = S.HSU; P.x = s.sx; P.y = s.sy; const it = P.pack.items.find(i => i.id === 'deed_cottage_timber');
          __CLR(s.x + 2.5, s.y + 3); S.ACT.hsuse({ u: it.uid }); HSU.pin = { x: s.x + 2.5, y: s.y + 3 }; HSU.side = 'S'; S.render(); S.render();
          const sp = S.hsSpot(), bar = document.querySelector('#hsbar'); return { on: HSU.on, ans: HSU.ans, sp, bar: bar && !bar.hidden ? bar.textContent : '' }; }""", spot)
        if r['on'] and r['ans'] and r['ans']['ok']: break
    check(r['on'] and r['ans'] and r['ans']['ok'] and r['sp'] == {'x': spot['x'], 'y': spot['y']}, 'the plans judge the spot here and the bar says the land is good', r)
    # a refusal: the same deed on the road / in town is red with the reason
    r = pg.evaluate("""() => { const S = __SF; const n = S.ents.find(e => e.kind === 'npc' && e.role === 'architect'); const a = S.hoCheck('cottage_timber', Math.round(n.x), Math.round(n.y), 'S', false); return a; }""")
    check(not r['ok'] and r['msg'], 'a deed in the middle of Mynoc is refused with the reason', r)
    r = pg.evaluate("""s => { const S = __SF, P = S.P, d0 = S.DOORS.length; __CLR(s.x + 2.5, s.y + 3); S.hoPlace(); const h = S.HO.list[0]; if (!h) return { none: true };
      const rs = SF_HOUSING.rects(h.plan, h.x, h.y, h.side); let fl = 0, n = 0; for (const q of rs) for (let y = q[1]; y < q[3]; y++) for (let x = q[0]; x < q[2]; x++) { n++; if (S.hsFloorAt(x, y)) fl++; }
      const d = S.DOORS.find(o => o.house === h.id);
      return { n: S.HO.list.length, deed: S.SF.count(P.pack, 'deed_cottage_timber'), floor: fl === n, door: !!d, shut: d && !d.open, doors: S.DOORS.length - d0, on: S.HSU.on, outside: !SF_HOUSING.inside(rs, Math.floor(P.x), Math.floor(P.y)) }; }""", spot)
    check(r.get('n') == 1 and r.get('deed') == 0 and r.get('floor') and not r.get('on'), 'Place builds the cottage from the kit and takes the deed', r)
    check(r.get('door') and r.get('shut') and r.get('doors') == 1 and r.get('outside'), "its door is one of the world's doors, shut, and you stand outside it", r)
    pg.wait_for_timeout(200); pg.screenshot(path='/tmp/housing_offline_built.png')
    # the door opens for the owner; a townsperson never opens it; a second house is refused
    r = pg.evaluate("""() => { const S = __SF, P = S.P, h = S.HO.list[0], d = S.DOORS.find(o => o.house === h.id), q = SF_HOUSING.outside(SF_HOUSING.doorOf(h.plan, h.x, h.y, h.side));
      P.x = q.x; P.y = q.y; d.cd = 0; S.useDoor(d); const open = d.open; const second = S.hoCheck('cottage_timber', h.x + 40, h.y, 'S', false);
      return { open, second: second.msg }; }""")
    check(r['open'], 'the owner opens the house door', r)
    check('already owns a house' in r['second'], 'one house per save: a second deed is refused', r)
    # lock downs: inside, a dagger is locked down; gold is refused; the sign and storage windows draw
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, h = S.HO.list[0]; P.x = h.x + 2.5; P.y = h.y + 2.5; S.HO.signFor = h.id;
      const it = SF.newItem('dagger', 1); SF.addItem(P.pack, it); SF.addItem(P.pack, SF.newItem('gold', 3000)); const g = P.pack.items.find(i => i.id === 'gold');
      S.render(); const btn = document.querySelector('#hosign'), shown = !!btn && !btn.hidden && btn.textContent.includes(h.name);
      S.ACT.hostore(); const html = document.querySelector('#panel').innerHTML; S.hoDown(it.uid); S.hoDown(g.uid);
      S.ACT.hosignback(); const sign = document.querySelector('#panel').innerHTML;
      return { shown, store: html.includes('Lock down'), things: h.things.map(t => t.it.id), packDagger: P.pack.items.includes(it), sign: sign.includes('Weekly fee') && sign.includes('Upkeep purse') }; }""")
    check(r['shown'], 'standing in the house shows the House sign button')
    check(r['things'] == ['dagger'] and not r['packDagger'] and r['store'], 'a dagger is locked down from the storage window; gold is refused', r)
    check(r['sign'], 'the sign shows the weekly fee and the purse', r)
    # prepay and the save, then a reload: the house, its lock down and its purse come back
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0]; S.hoPrepay(); const purse = h.up.purse; S.save(); const s = JSON.parse(localStorage.getItem('shardfall.save.v1'));
      return { purse, v: s.v, houses: s.houses.length, things: s.houses[0].things.length }; }""")
    check(r['purse'] > 0 and r['v'] == 11 and r['houses'] == 1 and r['things'] == 1, 'the purse takes gold from the pack; the save (format 11) holds the house and its lock down', r)
    pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
    r = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0]; if (!h) return { none: true }; const d = S.DOORS.find(o => o.house === h.id);
      return { n: S.HO.list.length, things: h.things.map(t => t.it.id), purse: h.up.purse, door: !!d, floor: S.hsFloorAt(h.x + 1, h.y + 1) }; }""")
    check(r.get('n') == 1 and r.get('things') == ['dagger'] and r.get('purse', 0) > 0 and r.get('door') and r.get('floor'), 'after a reload the house stands again with its lock down, purse and door', r)
    # release, then upkeep on play time: a week paid from the purse; then nothing left anywhere and four weeks unpaid: it falls
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, h = S.HO.list[0], wk = SF_HOUSING.plan(h.plan).upkeep;
      P.x = h.x + 2.5; P.y = h.y + 2.5; S.HO.signFor = h.id; S.hoRelease(0); const back = SF.count(P.pack, 'dagger'); const it = P.pack.items.find(i => i.id === 'dagger'); S.hoDown(it.uid);
      const p0 = h.up.purse; S.skipGT(SF_HOUSING.WEEK + 60); S.HO.tickAt = 0; S.hoTick(); const paid = p0 - h.up.purse;
      h.up.purse = 0; SF.removeQty(P.bank, 'gold', SF.count(P.bank, 'gold')); P.x = h.x + 60; P.y = h.y + 60;
      for (let i = 0; i < 4; i++) { S.skipGT(SF_HOUSING.WEEK); S.HO.tickAt = 0; S.hoTick(); }
      const pile = S.ents.find(e => e.kind === 'corpse' && e.pile && /^ruins of /.test(e.name));
      return { back, wk, paid, n: S.HO.list.length, pile: pile ? pile.cont.items.map(i => i.id) : null, doors: S.DOORS.filter(o => o.house).length, floor: S.hsFloorAt(h.x + 1, h.y + 1) }; }""")
    check(r['back'] == 1 and r['paid'] == r['wk'], "release takes the lock down back; a week of play costs one week's upkeep from the purse", r)
    check(r['n'] == 0 and r['pile'] == ['dagger'] and r['doors'] == 0 and not r['floor'], 'four unpaid weeks bring the house down: its lock downs lie in the ruins, the land is as before', r)
    # taking it down: the deed, the purse and the lock downs come back
    r = pg.evaluate("""s => { const S = __SF, P = S.P, SF = S.SF; for (const e of S.ents.filter(e => e.kind === 'corpse' && e.pile)) S.rmEnt(e);   // the ruins stood in the way (occupied)
      SF.addItem(P.pack, SF.newItem('deed_cottage_timber', 1)); SF.addItem(P.pack, SF.newItem('gold', 5000));
      P.x = s.sx; P.y = s.sy; const it = P.pack.items.find(i => i.id === 'deed_cottage_timber'); S.ACT.hsuse({ u: it.uid }); S.HSU.pin = { x: s.x + 2.5, y: s.y + 3 }; S.HSU.side = 'S'; S.render();
      __CLR(s.x + 2.5, s.y + 3); S.hoPlace(); const h = S.HO.list[0]; if (!h) return { none: true }; P.x = h.x + 2.5; P.y = h.y + 2.5; S.HO.signFor = h.id; S.hoPrepay(); const g0 = SF.count(P.pack, 'gold');
      const k = SF.newItem('dagger', 1); SF.addItem(P.pack, k); S.hoDown(k.uid); const up = S.hoArrange(S.HO.list[0].things.length - 1, 'up'), high = SF.FURN.height(k); S.hoDemolish(); S.hoDemolish();
      return { n: S.HO.list.length, deed: SF.count(P.pack, 'deed_cottage_timber'), gold: SF.count(P.pack, 'gold') - g0, dagger: SF.count(P.pack, 'dagger'), up, high, flat: SF.FURN.height(k) }; }""", spot)
    check(r.get('n') == 0 and r.get('deed') == 1 and r.get('gold', 0) > 0 and r.get('dagger', 0) >= 1, 'taking the house down (asked twice) gives back the deed, the purse and the lock downs', r)
    check(r.get('up') is None and r.get('high', 0) > 0 and r.get('flat') == 0, 'a piece that was raised lies flat again in the pack', r)
    # a format-10 save loads: houses added, the old save kept as .prev10
    r = pg.evaluate("""() => { const S = __SF; S.save(); const s = JSON.parse(localStorage.getItem('shardfall.save.v1')); s.v = 10; delete s.houses; localStorage.setItem('shardfall.save.v1', JSON.stringify(s)); localStorage.removeItem('shardfall.save.v1.prev10'); return s.v; }""")
    pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
    r = pg.evaluate("""() => { const S = __SF; const b = localStorage.getItem('shardfall.save.v1.prev10'); S.save(); const s = JSON.parse(localStorage.getItem('shardfall.save.v1'));
      return { running: !!S.P, backup: !!b && JSON.parse(b).v === 10, v: s.v, houses: Array.isArray(s.houses) ? s.houses.length : null, mig: S.migrateSave({ v: 10, char: {} }, null).houses }; }""")
    check(r['running'] and r['backup'] and r['v'] == 11 and r['houses'] == 0 and r['mig'] == [], 'a format-10 save loads, gains an empty house list and is backed up once as .prev10', r)
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
