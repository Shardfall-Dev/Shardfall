# Browser checks for SBX-9: rares (src/furniture.js SF.RARES), in the offline game. Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/rares.py Shardfall_vX.html [/path/to/chrome]
# Every rare has a backpack icon and art for each facing, no recipe and no keeper selling it; a boss's body holds one of its own
# dungeon's rares (game.js killMon), a deep chest and a dug treasure chest can hold one (chestLoot, treasureLoot); in the Hearthwake
# season (the old rolls, SF.RARES.CH, checked with the tiered roll off) a reed boar can carry a winter rare, out of it never; no merchant buys a rare; locked down in an offline cottage a rare stands in
# the world as its painting and turns like furniture. Saves /tmp/rares_room.png (a cottage of rares) for a look.
import sys, os, re, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.294.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
KILL = """type => { const S = __SF, P = S.P; const m = S.spawnMon(type, 2, 0); if (!m) return 'no ' + type; S.setRng(() => 0); S.killMon(m, P, null); S.setRng(null);
  const c = S.ents.filter(e => e.kind === 'corpse' && e.mon === type).pop(); return c ? c.cont.items.filter(i => S.SF.RARES.is(i)).map(i => i.rhue ? i.id + '~' + i.rhue : i.id) : null; }"""
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--headless=new'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f + '?dev&hearthwake=off'); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Magpie', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    # no wanderer may step onto a plot between the judging and the placing (smoke (2) flaked on "Someone or something is standing there"): clear the creatures and townsfolk near it in the same call
    CLR_JS = """window.__CLR = (x, y) => { const S = __SF; for (const e of S.ents.filter(e => !e.gone && e !== S.P && (e.kind === 'mon' || e.kind === 'npc') && e.role !== 'architect' && Math.abs(e.x - x) < 14 && Math.abs(e.y - y) < 14)) S.rmEnt(e); };"""
    pg.add_init_script(CLR_JS); pg.evaluate("() => { " + CLR_JS + " }")
    r = pg.evaluate("""() => { const S = __SF, SF = S.SF, RA = SF.RARES, F = SF.FURN, bad = [], sold = Object.values(S.SHOPS).flat();
      for (const [id] of RA.LIST.concat(RA.MORE)) { if (SF.RECIPE[id]) bad.push('recipe ' + id); if (sold.includes(id)) bad.push('shop ' + id); if (!SF.ITEMS[id].nosell || !SF.ITEMS[id].rare) bad.push('flags ' + id);
        for (let fr = 0; fr < F.BY[id].facings.length; fr++) if (!S.fnSprite(id, fr)) bad.push('art ' + id + ' ' + fr); }
      return { n: RA.LIST.length + RA.MORE.length, ids: RA.LIST.concat(RA.MORE).map(r => r[0]), bad }; }""")
    rects = json.loads(re.search(r'const BAG_ICONS = (\{.*?\});\n', open(f, encoding='utf-8').read()).group(1))['rect']
    r['bad'] += ['icon ' + i for i in r['ids'] if i not in rects]; del r['ids']
    check(r['n'] == 73 and not r['bad'], 'every rare has a backpack icon and art for each facing, no recipe, no keeper sells it', r)
    # the old rolls, which play again if the tiered roll is ever switched off
    shipped = pg.evaluate("() => { const D = __SF.SF.RARES.DROPS, on = D.ON; D.ON = false; return on; }")
    got = pg.evaluate(KILL, 'bellkeeper')
    check(got == ['rare_drowned_bell'], "the Bellkeeper's body can hold one of the Sunken Bell's rares", got)
    check(pg.evaluate(KILL, 'boar') == [], 'a reed boar carries no rare out of the Hearthwake season', None)
    r = pg.evaluate("""() => { const S = __SF, SF = S.SF; const c = SF.RARES.chest(2, () => 0), c1 = SF.RARES.chest(1, () => 0), t = SF.RARES.treasure(4, () => 0); return [c && c.id, c1, t && t.id]; }""")
    check(r[0] and r[1] is None and r[2], 'a deep chest and a dug treasure chest can hold a rare; a shallow chest never', r)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF; const it = SF.newItem('rare_gilt_idol', 1); SF.addItem(P.pack, it); const g0 = SF.count(P.pack, 'gold'); S.ACT.sell({ u: it.uid }); return { kept: !!P.pack.items.find(i => i.uid === it.uid), gold: SF.count(P.pack, 'gold') - g0 }; }""")
    check(r['kept'] and r['gold'] == 0, 'no merchant buys a rare (it prints no gold)', r)
    # the tiered roll (SF.RARES.DROPS) ships on: the same bodies and lids give their one find, and a kill nobody of yours had a hand in gives none
    pg.evaluate("() => { __SF.SF.RARES.DROPS.ON = true; }")
    yours, theirs, wolf = pg.evaluate(KILL, 'bellkeeper'), pg.evaluate(KILL.replace('S.killMon(m, P, null)', 'S.killMon(m, null, null)'), 'bellkeeper'), pg.evaluate(KILL, 'boar')
    check(shipped is True and yours in (['cape~deepbell'], ['cape~drowned']) and theirs == [] and wolf == ['cape~watchquay'], 'the tiered roll ships on: your kill can hold a find of its dungeon or its region, another\'s never', [shipped, yours, theirs, wolf])
    # what a find does as it drops: its line, its spawner dry for a while, and the tooltip's tier, colour and line (also with a name made of markup)
    r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, D = SF.RARES.DROPS, sp = { n: 9 }, was = P.name;
      const kill = () => { const m = S.spawnMon('bellkeeper', 2, 0); m.sp = sp; S.setRng(() => 0); S.killMon(m, P, null); S.setRng(null); return S.ents.filter(e => e.kind === 'corpse' && e.mon === 'bellkeeper').pop().cont.items.find(i => SF.RARES.is(i)); };
      P.name = '<i>Mag</i>'; const one = kill(), two = kill(); P.name = was;
      const look = it => { const el = document.createElement('div'); el.innerHTML = itemTip(it); const t = el.querySelector('.tiptitle'), f = el.querySelector('.foundby'); return [t.className.replace('tiptitle ', ''), el.querySelector('.tier') && el.querySelector('.tier').textContent, f && f.textContent, !!(f && f.querySelector('i'))]; };
      return { g: [D.grade(one), D.grade(two)], one: look(one), two: look(two), vr: look(D.take({ v: 1, id: 'cape~watchmynoc' }))[0], plain: look(SF.newItem('dagger', 1)).slice(0, 3) }; }""")
    check(r['g'] == [3, 1] and r['one'][:2] == ['q-urare', 'Ultra rare'] and r['one'][2].startswith('Found by <i>Mag</i> in ') and not r['one'][3] and r['two'][:3] == ['q-rare', 'Rare', None] and r['vr'] == 'q-vrare' and r['plain'] == ['', None, None],
          'an ultra names its finder and dries its spawner; the tooltip shows the tier in colour and words', r)
    # a cottage (as tests/housing-smoke/furniture.py) dressed with rares
    spot = pg.evaluate("""() => { const S = __SF, HS = SF_HOUSING, m = S.hoMask(), P = S.P, W = S.GW, H = S.GH, n = S.ents.find(e => e.kind === 'npc' && e.role === 'architect'); if (n) { P.x = n.x + 1; P.y = n.y; }
      const out = []; const w = { W, H, mask: m, houses: [] }; const cx = Math.round(P.x), cy = Math.round(P.y);
      for (let r = 20; r < 600; r += 3) for (let a = 0; a < 32; a++) { const x = Math.round(cx + Math.cos(a / 16 * Math.PI) * r), y = Math.round(cy + Math.sin(a / 16 * Math.PI) * r);
        if (!HS.canPlace(w, 'cottage_timber', x, y, 'S').ok) continue; const sx = x + 2.5, sy = y + 6 + 3; if (!S.canStand(P, sx, sy) || !S.canStand(P, x + 2.5, y + 2.5)) continue; out.push({ x, y, sx, sy }); if (out.length >= 6) return out; }
      return out.length ? out : null; }""")
    check(spot is not None, 'open land for a cottage', spot)
    cands = spot or []
    # the placing can be refused for a reason of the moment (a wanderer on the plot): try each open candidate, and report the refusal
    r = pg.evaluate("""cands => { const S = __SF, P = S.P, SF = S.SF; SF.addItem(P.pack, SF.newItem('deed_cottage_timber', 1)); const msgs = [];
      for (const s of cands) { P.x = s.sx; P.y = s.sy; __CLR(s.x + 2.5, s.y + 3);
        const it = P.pack.items.find(i => i.id === 'deed_cottage_timber'); S.ACT.hsuse({ u: it.uid }); S.HSU.pin = { x: s.x + 2.5, y: s.y + 3 }; S.HSU.side = 'S'; S.render(); S.render(); S.hoPlace();
        if (S.HO.list[0]) break; msgs.push(S.HSU.ans && S.HSU.ans.msg); }
      const h = S.HO.list[0]; if (!h) return { none: true, msgs }; S.HO.signFor = h.id;
      for (const [id, dx, dy] of [['rare_grave_angel', 0.9, 1.0], ['rare_drowned_bell', 4.2, 1.0], ['rare_chess_game', 2.5, 2.4], ['rare_deepglow', 0.9, 4.6], ['rare_gilt_idol', 4.2, 4.4], ['rare_ghostlight', 3.4, 1.2], ['rare_hw_fir', 1.6, 1.0]]) {
        P.x = h.x + dx; P.y = h.y + dy; const it = SF.newItem(id, 1); SF.addItem(P.pack, it); S.hoDown(it.uid); }
      const shown = (S.FN_SHOWN.get('off:' + h.id) || []).map(e => e[1]), i = h.things.findIndex(t => t.it.id === 'rare_drowned_bell'); P.x = h.things[i].x; P.y = h.things[i].y + .3; S.hoArrange(i, 'turn');
      const bell = (S.FN_SHOWN.get('off:' + h.id) || []).map(e => e[1]).find(pc => pc.furn === 'rare_drowned_bell');
      P.x = h.x + 2.6; P.y = h.y + 4.6; S.closePanel();
      return { things: h.things.length, shown: shown.length, ids: shown.map(pc => pc.furn).sort(), bell: bell && bell.id }; }""", cands)
    check(r.get('things') == 7 and r.get('shown') == 7, 'seven rares locked down stand in the cottage as their paintings', r)
    check(r.get('bell') == 'fn~sb_bell~m', 'a rare turns like furniture (the bell, mirrored)', r)
    pg.wait_for_timeout(300); pg.evaluate("() => { __SF.render(); __SF.render(); }"); pg.wait_for_timeout(100); pg.screenshot(path='/tmp/rares_room.png')
    # the Hearthwake season: a wolf now and then carries a winter rare
    pg.goto('file://' + f + '?dev&hearthwake=on'); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
    pg.evaluate("() => { __SF.SF.RARES.DROPS.REGION = [0, 0, 0]; }")   # these dice always hit, and a find of the region rolls before the season's
    got = pg.evaluate(KILL, 'boar')
    check(got == ['rare_hw_fir'], 'in the Hearthwake season a reed boar can carry a winter rare', got)
    check(not errs, 'no page errors', errs[:3])
    br.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
