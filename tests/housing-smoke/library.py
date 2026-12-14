# Browser checks for SBX-2: rune libraries in the offline game (src/magic.js libTomes, src/housing-offline.js). Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/library.py Shardfall_vX.html [/path/to/chrome]
# A rune tome locked down in your offline cottage is a rune library: the storage window lists it with Open; standing by it the
# tome window is "Rune library" (Recall on a charge, Bind Recall scrolls, no Take out); casting Rune Recall offers its places beside
# the tomes in the pack; a charge recalls you out with no Magery and is spent from the library (saved); binding scrolls fills it;
# away from it (outside the house) it is not offered. Online the same windows are fed by the house's storage view.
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
    pg.evaluate("o => __CC.quick(o)", {'name': 'Scribe', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    # no wanderer may step onto a plot between the judging and the placing (smoke (2) flaked on "Someone or something is standing there"): clear the creatures and townsfolk near it in the same call
    CLR_JS = """window.__CLR = (x, y) => { const S = __SF; for (const e of S.ents.filter(e => !e.gone && e !== S.P && (e.kind === 'mon' || e.kind === 'npc') && e.role !== 'architect' && Math.abs(e.x - x) < 14 && Math.abs(e.y - y) < 14)) S.rmEnt(e); };"""
    pg.add_init_script(CLR_JS); pg.evaluate("() => { " + CLR_JS + " }")
    spot = pg.evaluate("""() => { const S = __SF, HS = SF_HOUSING, m = S.hoMask(), P = S.P, W = S.GW, H = S.GH, n = S.ents.find(e => e.kind === 'npc' && e.role === 'architect'); if (n) { P.x = n.x + 1; P.y = n.y; }
      const w = { W, H, mask: m, houses: [] }; const cx = Math.round(P.x), cy = Math.round(P.y);
      for (let r = 20; r < 600; r += 3) for (let a = 0; a < 32; a++) { const x = Math.round(cx + Math.cos(a / 16 * Math.PI) * r), y = Math.round(cy + Math.sin(a / 16 * Math.PI) * r);
        if (!HS.canPlace(w, 'cottage_timber', x, y, 'S').ok) continue; const sx = x + 2.5, sy = y + 6 + 3; if (!S.canStand(P, sx, sy) || !S.canStand(P, x + 2.5, y + 2.5)) continue; return { x, y, sx, sy }; }
      return null; }""")
    check(spot is not None, 'open land for a cottage', spot)
    r = pg.evaluate("""s => { const S = __SF, P = S.P, SF = S.SF; SF.addItem(P.pack, SF.newItem('deed_cottage_timber', 1)); P.x = s.sx; P.y = s.sy;
      const it = P.pack.items.find(i => i.id === 'deed_cottage_timber'); S.ACT.hsuse({ u: it.uid }); S.HSU.pin = { x: s.x + 2.5, y: s.y + 3 }; S.HSU.side = 'S'; S.render(); S.render(); __CLR(s.x + 2.5, s.y + 3); S.hoPlace();
      return { n: S.HO.list.length }; }""", spot)
    check(r['n'] == 1, 'a cottage stands', r)
    # a tome with one place (the cottage's doorstep, outside) and one charge, locked down inside
    r = pg.evaluate("""s => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY, h = S.HO.list[0]; P.x = h.x + 2.5; P.y = h.y + 2.5; S.HO.signFor = h.id;
      const t = SF.newItem('rune_tome', 1, { runes: [{ x: s.sx, y: s.sy, name: 'The doorstep' }], charges: 1 }); SF.addItem(P.pack, t); S.hoDown(t.uid);
      const libs = S.libTomes(); S.ACT.hostore(); const html = document.querySelector('#panel').innerHTML;
      return { down: h.things.some(x => x.it.id === 'rune_tome'), inPack: P.pack.items.includes(t), libs: libs.length, isLib: libs.length && S.isLib(libs[0]), row: html.includes('Rune library') && html.includes('data-a="mtome"') }; }""", spot)
    check(r['down'] and not r['inPack'], 'the tome is locked down in the house', r)
    check(r['libs'] == 1 and r['isLib'], 'standing by it, it is a rune library', r)
    check(r['row'], 'the storage window lists the rune library with Open', r)
    r = pg.evaluate("""() => { const S = __SF, t = S.libTomes()[0]; S.ACT.mtome({ u: t.uid }); const el = document.querySelector('#panel'), html = el.innerHTML;
      return { title: el.textContent.includes('Rune library'), go: html.includes('data-a="mtomego"'), out: html.includes('data-a="mtomeout"'), place: html.includes('The doorstep') }; }""")
    check(r['title'] and r['go'] and r['place'] and not r['out'], 'Open shows the Rune library: its place, Recall (charge), no Take out', r)
    # Rune Recall's rune choice offers the library
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY; P.held = { sp: MG.SPELL['magery.32'], t0: S.GT, until: S.GT + 30, scroll: true, rid: 99 }; S.openPanel('mrunes');
      const html = document.querySelector('#panel').innerHTML; P.held = null; S.closePanel(); return { lib: html.includes('Rune library'), place: html.includes('The doorstep') }; }""")
    check(r['lib'] and r['place'], "casting Rune Recall offers the library's places", r)
    # a charge: recalled out with Magery 0; the library's charge spent and saved
    r = pg.evaluate("""s => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY, h = S.HO.list[0], t = S.libTomes()[0]; P.skills.magery.v = 0; P.mana = 0; P.spellReadyAt = 0;
      S.ACT.mtomego({ u: t.uid, e: 0 }); const prep = !!P.prep; for (let i = 0; i < 200 && P.prep; i++) S.update(1 / 20);
      const lt = h.things.find(x => x.it.id === 'rune_tome').it, row = S.hoSave()[0].things.find(x => x.it.id === 'rune_tome');
      return { prep, at: Math.hypot(P.x - s.sx, P.y - s.sy) < .8, charges: MG.tomeCharges(lt), saved: MG.tomeCharges(row.it), libsOutside: S.libTomes().length }; }""", spot)
    check(r['prep'] and r['at'], 'a library charge recalls you out (Magery 0, no mana)', r)
    check(r['charges'] == 0 and r['saved'] == 0, 'the charge is spent from the library and saved with the house', r)
    check(r['libsOutside'] == 0, 'outside the house the library is not offered', r)
    # bind scrolls back into it
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY, h = S.HO.list[0]; P.x = h.x + 2.5; P.y = h.y + 2.6; const sc = MG.SPELL['magery.32'].scroll; SF.addItem(P.pack, SF.newItem(sc, 3));
      const t = S.libTomes()[0]; S.ACT.mtomecharge({ u: t.uid }); return { charges: MG.tomeCharges(t), left: SF.count(P.pack, sc) }; }""")
    check(r['charges'] == 3 and r['left'] == 0, 'Recall scrolls bind into the library as charges', r)
    # online: the storage view's lib becomes library items (stable per tome), listed with Open; the sign says public
    r = pg.evaluate("""() => { const S = __SF, P = S.P, sid = '22222222-2222-4222-8222-222222222222';
      const s = { id: 'h-online', role: 'anyone', inside: 1, down: 1, downCap: 40, secure: 0, secureCap: 1, box: 125, reach: 2.5, items: [], boxes: [], lib: [{ id: sid, itemDef: 'rune_tome', qty: 1, props: { runes: [{ x: 1, y: 1, name: 'Vespar bridge' }], charges: 2 }, x: P.x, y: P.y }] };
      S.hsLibSet(s); const a = S.HS_LIB.items.get(sid); S.hsLibSet(s); const b = S.HS_LIB.items.get(sid); const html = S.hsStoreHtml(s);
      const sign = S.hsSignHtml({ id: 'h-online', name: 'The Quill', plan: 'Cottage', owner: 'Ada', cond: 'Like new', role: 'owner', doors: 'open', door: 0, fee: 500 }, []);
      S.hsLibSet(Object.assign({}, s, { lib: [] }));
      return { same: a === b, lib: S.isLib(a), sid: a.sid, html: html.includes('Rune library') && html.includes('data-a="mtome"') && html.includes('2 charges'), pub: sign.includes('A public house') && sign.includes('Make it private'), gone: S.HS_LIB.items.size }; }""")
    check(r['same'] and r['lib'] and r['sid'] == '22222222-2222-4222-8222-222222222222', 'online: the storage view\'s library is kept as one item per tome', r)
    check(r['html'], 'online: the storage window lists it with its charges and Open', r)
    check(r['pub'], 'online: the sign says a public house and offers to make it private', r)
    check(r['gone'] == 0, 'online: a library no longer in the view is dropped', r)
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('FAILED: ' + '; '.join(fails) if fails else 'all library checks passed')
sys.exit(1 if fails else 0)
