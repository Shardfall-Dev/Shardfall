# Browser checks for SBX-1a: furniture in houses (src/furniture.js SF.FURN, src/furniture-ui.js), in the offline game. Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/furniture.py Shardfall_vX.html [/path/to/chrome]
# A carpenter makes a chair from pine; the pieces are items with their own backpack icons; locked down in an offline cottage a
# piece stands in the world as its painting (a placed piece, depth-sorted), not an icon; the storage window turns it (through
# its facings, a mirrored painting for the turned side) and nudges it a quarter pace, never into the wall; releasing it takes it
# out of the world; the facing and the spot survive a save and reload; an online house's things draw the same way.
# SBX-1b: a small forge and an anvil locked down side by side are a smithy for the house's people while they stand inside (an anvil
# recipe finds them; the craft window is "Your forge and anvil"), never through the wall, and not for someone else's house; keepers
# sell the stations; a smith makes an anvil at an anvil.
# Saves /tmp/furniture_room.png (a furnished cottage) for a look.
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.294.html')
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
    pg.evaluate("o => __CC.quick(o)", {'name': 'Joiner', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    # no wanderer may step onto a plot between the judging and the placing (smoke (2) flaked on "Someone or something is standing there"): clear the creatures and townsfolk near it in the same call
    CLR_JS = """window.__CLR = (x, y) => { const S = __SF; for (const e of S.ents.filter(e => !e.gone && e !== S.P && (e.kind === 'mon' || e.kind === 'npc') && e.role !== 'architect' && Math.abs(e.x - x) < 14 && Math.abs(e.y - y) < 14)) S.rmEnt(e); };"""
    pg.add_init_script(CLR_JS); pg.evaluate("() => { " + CLR_JS + " }")
    # the pieces: items, recipes, icons, and the art each facing draws
    r = pg.evaluate("""() => { const S = __SF, SF = S.SF, F = SF.FURN, bad = [];
      for (const [id] of F.LIST) { if (!SF.RECIPE[id]) bad.push('recipe ' + id);
        for (let fr = 0; fr < F.BY[id].facings.length; fr++) if (!S.fnSprite(id, fr)) bad.push('art ' + id + ' ' + fr); }
      const ch = { name: 'Joiner', skills: { carpentry: 900 }, pack: { items: [SF.newItem('pine', 10), SF.newItem('knife', 1)], ver: 0 } };
      const plan = SF.craftPlan(ch, ch.pack, SF.RECIPE.fn_chair, null, null), res = SF.craftAttempt(ch, ch.pack, plan, () => 0, null, {});
      return { n: F.LIST.length, ids: F.LIST.map(r => SF.ITEMS[r[0]].icon || r[0]), bad, made: SF.count(ch.pack, 'fn_chair'), nosell: SF.ITEMS.fn_bed.nosell }; }""")
    import re, json
    rects = json.loads(re.search(r'const BAG_ICONS = (\{.*?\});\n', open(f, encoding='utf-8').read()).group(1))['rect']
    r['bad'] += ['icon ' + i for i in r['ids'] if i not in rects]; del r['ids']
    check(r['n'] >= 20 and not r['bad'], 'every piece has a recipe, a backpack icon and art for each facing', r)
    check(r['made'] == 1 and r['nosell'], 'a carpenter makes a chair from pine; merchants do not buy furniture', r)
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
    # lock down a chair: it stands as itself
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, h = S.HO.list[0]; P.x = h.x + 2.5; P.y = h.y + 2.5; S.HO.signFor = h.id;
      const it = SF.newItem('fn_chair', 1); SF.addItem(P.pack, it); S.hoDown(it.uid);
      const shown = S.FN_SHOWN.get('off:' + h.id) || [], pc = shown[0] && shown[0][1], inPieces = !!pc && (S.PIECES.get(shown[0][0]) || []).includes(pc);
      S.ACT.hostore(); const html = document.querySelector('#panel').innerHTML;
      return { things: h.things.map(t => t.it.id), n: shown.length, id: pc && pc.id, x: pc && pc.x, inPieces, turn: html.includes('data-a="hoarrange"') && html.includes('data-k="turn"') && html.includes('data-k="xp"') }; }""")
    check(r['things'] == ['fn_chair'] and r['n'] == 1 and r['id'] == 'td_chair_se' and r['inPieces'], 'a locked-down chair stands in the world as the chair painting', r)
    check(r['turn'], 'the storage window offers Turn and the four nudges for it', r)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, h = S.HO.list[0], t = h.things[0], ids = [];
      for (let k = 0; k < 4; k++) { S.hoArrange(0, 'turn'); ids.push(S.FN_SHOWN.get('off:' + h.id)[0][1].id); }
      const x0 = t.x; S.hoArrange(0, 'xp'); const x1 = t.x, px = S.FN_SHOWN.get('off:' + h.id)[0][1].x;
      let n = 0; while (n < 40) { const before = t.x; S.hoArrange(0, 'xm'); if (t.x === before) break; n++; }
      const rs = SF_HOUSING.rects(h.plan, h.x, h.y, h.side), clear = SF_HOUSING.inside(rs, Math.floor(t.x - SF.FURN.WALL), Math.floor(t.y));
      return { ids, fr: t.it.fr, dx: Math.round((x1 - x0) * 100) / 100, px, x1, n, clear }; }""")
    check(r['ids'] == ['td_chair_sw', 'td_chair_nw', 'td_chair_ne', 'td_chair_se'] and r.get('fr') is None, 'turning steps the chair through its four facings and back', r)
    check(r['dx'] == 0.25 and r['px'] == r['x1'] and r['n'] < 40 and r['clear'], 'a nudge moves it a quarter pace; the wall stops it', r)
    # a two-facing piece turns to a mirrored painting; a rug lies under everything
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, h = S.HO.list[0]; P.x = h.x + 1.5; P.y = h.y + 4.5;
      const b = SF.newItem('fn_bed', 1); SF.addItem(P.pack, b); S.hoDown(b.uid); const i = h.things.findIndex(t => t.it === b); S.hoArrange(i, 'turn');
      const pc = S.FN_SHOWN.get('off:' + h.id).map(e => e[1]).find(p => p.furn === 'fn_bed'), spr = S.ENV_SPR[pc.id];
      const rug = SF.newItem('fn_rug_red', 1); P.x = h.x + 2.5; P.y = h.y + 3; SF.addItem(P.pack, rug); S.hoDown(rug.uid);
      const rp = S.FN_SHOWN.get('off:' + h.id).map(e => e[1]).find(p => p.furn === 'fn_rug_red');
      return { id: pc.id, mirrored: spr && spr[7] === 1, rugBelow: rp.d < rp.x + rp.y - 1 }; }""")
    check(r['mirrored'] and r['id'].startswith('fn~int_bed'), 'the bed turned is the bed painting mirrored', r)
    check(r['rugBelow'], 'a rug lies under whatever stands on it', r)
    # dress the room and take a picture
    pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, h = S.HO.list[0];
      for (const [id, dx, dy, turns] of [['fn_table', 2.6, 2.2, 0], ['fn_stool', 3.4, 2.4, 0], ['fn_bookcase', 4.4, 1.0, 1], ['fn_chest', 0.8, 1.0, 0], ['fn_candelabra', 4.3, 4.2, 0], ['fn_barrels', 0.8, 5.2, 0]]) {
        P.x = h.x + dx; P.y = h.y + dy; const it = SF.newItem(id, 1); SF.addItem(P.pack, it); S.hoDown(it.uid); for (let k = 0; k < turns; k++) S.hoArrange(h.things.length - 1, 'turn'); }
      P.x = h.x + 3.2; P.y = h.y + 4.6; S.closePanel(); }""")
    pg.wait_for_timeout(300); pg.evaluate("() => { __SF.render(); __SF.render(); }"); pg.wait_for_timeout(100); pg.screenshot(path='/tmp/furniture_room.png')
    # release takes a piece out of the world; the rest comes back after a reload with its facing and spot
    r = pg.evaluate("""() => { const S = __SF, P = S.P, h = S.HO.list[0]; S.HO.signFor = h.id; const t = h.things[0]; P.x = t.x; P.y = t.y; const n0 = S.FN_SHOWN.get('off:' + h.id).length;
      S.hoRelease(0); const n1 = S.FN_SHOWN.get('off:' + h.id).length; const bed = h.things.find(t => t.it.id === 'fn_bed'); S.save();
      return { n0, n1, back: S.SF.count(P.pack, 'fn_chair'), bed: { fr: bed.it.fr, x: bed.x, y: bed.y }, total: h.things.length }; }""")
    check(r['n1'] == r['n0'] - 1 and r['back'] >= 1, 'releasing the chair puts it in the backpack and out of the world', r)
    pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
    r2 = pg.evaluate("""() => { const S = __SF, h = S.HO.list[0]; if (!h) return { none: true }; const bed = h.things.find(t => t.it.id === 'fn_bed'), shown = S.FN_SHOWN.get('off:' + h.id) || [];
      return { bed: bed && { fr: bed.it.fr, x: bed.x, y: bed.y }, total: h.things.length, shown: shown.length }; }""")
    check(r2.get('bed') == r['bed'] and r2.get('total') == r['total'] and r2.get('shown') == r['total'], 'after a reload every piece stands again with its facing and spot', [r, r2])
    # SBX-1b: home crafting stations
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, F = SF.FURN, h = S.HO.list[0], out = {};
      out.shops = S.SHOPS.smith.includes('fn_forge') && S.SHOPS.smith.includes('fn_anvil') && S.SHOPS.apothecary.includes('fn_alchemy') && (S.SHOPS.workshop || []).includes('fn_workbench') && (S.SHOPS.tailor || []).includes('fn_spinwheel') && (S.SHOPS.tailor || []).includes('fn_loom');
      out.kinds = F.STATIONS.map(id => F.stationOf(id)).join(',');
      S.HO.signFor = h.id; P.x = h.x + 1.2; P.y = h.y + 2.6; const fo = SF.newItem('fn_forge', 1); SF.addItem(P.pack, fo); S.hoDown(fo.uid);
      P.x = h.x + 2.4; P.y = h.y + 2.6; const an = SF.newItem('fn_anvil', 1); SF.addItem(P.pack, an); S.hoDown(an.uid);
      out.st = S.STATIONS.filter(s => s.home === 'off:' + h.id).map(s => s.k).sort().join(',');
      P.x = h.x + 2.4; P.y = h.y + 3.4; const dg = SF.RECIPE.dagger, inn = S.STATIONS.filter(s => s.home);
      out.inside = !!S.nearestStation(['anvil']) && !!S.nearestStation(['forge']);
      S.interact(); out.title = (document.querySelector('#panel') || {}).innerText || ''; S.closePanel();
      const rs = SF_HOUSING.rects(h.plan, h.x, h.y, h.side); let o = null;   // just outside the north wall, within reach of the anvil
      for (const [dx, dy] of [[2.4, -0.6], [2.4, -0.9], [-0.6, 2.6], [-0.9, 2.6]]) if (!SF_HOUSING.inside(rs, Math.floor(h.x + dx), Math.floor(h.y + dy))) { o = [h.x + dx, h.y + dy]; break; }
      if (o) { P.x = o[0]; P.y = o[1]; out.outside = S.nearestStation(['anvil']); }
      P.x = h.x + 2.4; P.y = h.y + 3.4; S.fnShow('off:' + h.id, h.things, false); out.theirs = S.nearestStation(['anvil']); out.why = S.fnStationRefused(['anvil'], true); S.hoFurn(h); out.back = !!S.nearestStation(['anvil']);
      const ch = { name: 'Smith', skills: { blacksmithy: 1000 }, pack: { items: [SF.newItem('ironbar', 10), SF.newItem('tongs', 1)], ver: 0 } };
      const plan = SF.craftPlan(ch, ch.pack, SF.RECIPE.fn_anvil, null, null), res = SF.craftAttempt(ch, ch.pack, plan, () => 0, null, {}); out.made = SF.count(ch.pack, 'fn_anvil'); out.at = SF.RECIPE.fn_anvil.station;
      return out; }""")
    check(r['shops'] and r['kinds'] == 'forge,anvil,bench,still,fire,spin,loom', 'seven home stations (CRAFT-06: spinning wheel and loom); smiths, carpenters, apothecaries and tailors sell them', r)
    check(r['st'] == 'anvil,forge' and r['inside'] and 'Your forge and anvil' in r['title'], 'a locked-down forge and anvil are your smithy while you stand inside', r)
    check(r.get('outside') is None, 'a home station never works through the wall', r)
    check(r['theirs'] is None and r['why'] == 'Only the owner, co-owners and friends of this house may work there.' and r['back'], "someone else's house station is refused with the reason", r)
    check(r['made'] == 1 and r['at'] == 'anvil', 'a smith makes an anvil at an anvil', r)
    # online: the server's things draw the same way, and a house that goes away takes them with it
    r = pg.evaluate("""() => { const S = __SF, P = S.P; const n = S.fnShow('on:test', [{ d: 'fn_bed', x: P.x, y: P.y, r: 1 }, { d: 'dagger', x: P.x, y: P.y }]); const sh = S.FN_SHOWN.get('on:test');
      const id = sh && sh.map(e => e[1]).find(p => p.furn).id, icon = sh && sh.some(e => e[1].icon && e[1].item === 'dagger'); S.fnClear('on:test'); return { n, id, icon, gone: !S.FN_SHOWN.has('on:test') }; }""")
    check(r['n'] == 2 and r['id'] == 'fn~int_bed~m' and r['icon'] and r['gone'], "an online house's furniture (r: facing) draws as the pieces; other lock downs stand as their pictures (SBX-1c)", r)
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
