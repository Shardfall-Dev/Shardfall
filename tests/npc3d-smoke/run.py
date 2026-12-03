"""NPCs on the 3D sprites in Chrome (v0.88): every townsperson, guard, adventurer and human enemy gets a 3D look from the wardrobe
(outfit from the chest piece, work clothes for apron trades and labourers, palette recolour on cloth, the guard's weapon), draws
from the HERO3D sheets once they load, and ?npc3d=0 turns it off.
    python3 tests/npc3d-smoke/run.py Shardfall_v0.92.html [chrome]   (serves the repo folder; screenshots in $NPC3D_SHOTS, default /tmp/npc3d-shots)"""
import http.server, os, socketserver, sys, threading, json
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); BUILD = os.path.relpath(os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.92.html'), ROOT).replace(os.sep, '/')
CHROME = os.environ.get('CHROME') or (sys.argv[2] if len(sys.argv) > 2 else ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None))
SHOTS = os.environ.get('NPC3D_SHOTS', '/tmp/npc3d-shots'); os.makedirs(SHOTS, exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Quiet)
threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = 'http://127.0.0.1:%d/%s' % (srv.server_address[1], BUILD)
fails = []
def ok(c, m): print(('ok   ' if c else 'FAIL ') + m); c or fails.append(m)

LOOKS = """() => __SF.ents.filter(e => !e.gone && (e.kind === 'npc' || e.kind === 'ally' || (e.kind === 'mon' && __SF.MON[e.type] && __SF.MON[e.type].scout)))
  .map(e => { const L = __NPC3D.look(e); return { id: e.actorId || e.name, kind: e.kind, role: e.role || '', adv: !!e.adv, L: L && { body: L.body, outfit: L.outfit, job: L.job, wj: L.wj, hj: L.hj, sj: L.sj, shirt: L.shirt, trous: L.trous, role: L.role, rank: L.rank } }; })"""
DRAW = """id => { const e = __SF.ents.find(x => (x.actorId || x.name) === id); const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d');
  const r = __SF.drawNpc3D(g, e, 100, 150); if (!r) return null; const d = g.getImageData(0, 0, 200, 200).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; }"""
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': CHROME} if CHROME else {}), args=['--no-sandbox', '--mute-audio']); pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman'}); pg.wait_for_function('window.__SF && __SF.P'); pg.wait_for_timeout(1500)
    rows = pg.evaluate(LOOKS)
    npcs = [r for r in rows if r['kind'] == 'npc']
    ok(len(npcs) > 40, '%d NPCs in the world' % len(npcs))
    missing = [r['id'] for r in rows if r['L'] is None]
    ok(not missing, 'every human NPC has a 3D look (%d without: %s)' % (len(missing), missing[:5]))
    looks = [r for r in rows if r['L']]
    by = {}
    for r in looks: by[r['L']['outfit']] = by.get(r['L']['outfit'], 0) + 1
    print('     outfits:', json.dumps(by, sort_keys=True))
    ok(all(by.get(k, 0) > 0 for k in ('common', 'work')) and (by.get('leather', 0) + by.get('cloak', 0)) > 0 and (by.get('chain', 0) + by.get('tabard', 0)) > 0, 'the crowd wears common, work, leather and chain (or their v1.1 robe, tabard and cloak looks)')
    ok(len({r['L']['body'] for r in looks}) == 2, 'both bodies appear')
    guards = [r for r in looks if r['L']['role'] == 'guard']
    ok(guards and all(r['L']['outfit'] in ('chain', 'leather', 'plate', 'tabard', 'cloak') for r in guards), '%d guards all in armour (chain, tabard, leather, cloak or plate)' % len(guards))
    ok(guards and all(r['L']['wj'] for r in guards), 'every guard holds a rendered weapon')
    if pg.evaluate('!!(__SF.HERO3D.helmets && __SF.HERO3D.shields)'):
        ok(sum(1 for r in guards if r['L']['hj']) >= len(guards) // 2, '%d of %d guards wear a rendered helmet' % (sum(1 for r in guards if r['L']['hj']), len(guards)))
        ok(any(r['L']['sj'] for r in guards), '%d guards carry a rendered shield' % sum(1 for r in guards if r['L']['sj']))
        hel = pg.evaluate("() => { const o = {}; for (const b of ['male', 'female']) o[b] = Object.keys(__SF.HERO3D.have[b] || {}).filter(j => /_helmed$/.test(j)); return o; }")
        helmed = [r for r in looks if r['L']['hj'] and 'outfit_%s_helmed' % r['L']['outfit'] in hel.get(r['L']['body'], [])]
        ok(all(r['L']['job'] == 'outfit_%s_helmed' % r['L']['outfit'] for r in helmed), '%d NPCs under a helmet wear the helmed outfit (no hair round the helmet)' % len(helmed))
        ok(not any(r['L']['job'].endswith('_helmed') for r in looks if not r['L']['hj']), 'NPCs without a helmet keep their hair')
        print('     helmeted outfits:', json.dumps({o: sum(1 for r in looks if r['L']['hj'] and r['L']['outfit'] == o) for o in sorted({r['L']['outfit'] for r in looks if r['L']['hj']})}))
        ok(not any(r['L']['sj'] and r['L']['wj'] in ('weapon_spear', 'weapon_glaive', 'weapon_shortbow') for r in looks), 'no shield beside a two-handed weapon')
    ok(all(r['L']['outfit'] == 'work' for r in looks if r['L']['role'] == 'blacksmith'), 'blacksmiths wear the work clothes (apron)')
    robed = [r for r in looks if r['L']['role'] in ('mage', 'priest', 'healer', 'scholar', 'banker', 'noble')]
    ok(all(r['L']['outfit'] in ('common', 'robe') and r['L']['shirt'] for r in robed), '%d robed roles: a robe (or common clothes) in their robe colour' % len(robed))
    civ = [r for r in looks if r['L']['outfit'] == 'common']
    ok(len({(r['L']['shirt'], r['L']['trous']) for r in civ}) >= 6, 'common clothes vary by palette (%d colourings)' % len({(r['L']['shirt'], r['L']['trous']) for r in civ}))
    # draw a sample of each outfit once its sheets load
    for outfit in ('common', 'work', 'leather', 'chain', 'plate', 'robe', 'tabard', 'cloak'):
        s = next((r for r in looks if r['L']['outfit'] == outfit), None)
        if not s: continue
        n = None
        for _ in range(60):
            n = pg.evaluate(DRAW, s['id'])
            if n: break
            pg.wait_for_timeout(150)
        ok(bool(n) and n > 300, '%s (%s) draws from the 3D sheets (%s opaque px)' % (s['id'], outfit, n))
    # the palette recolour changes the cloth and keeps the skin
    t = pg.evaluate("""() => { const a = new Uint8ClampedArray([230, 230, 215, 255,  200, 140, 110, 255]), t = new Uint8ClampedArray(128 * 4); t.set([40, 40, 40, 255], 100 * 4); __NPC3D.tint(t, null, '#6e3434', 1); __NPC3D.tint(a, '#5b4a73', '#6e3434', 0); return Array.from(a).concat(Array.from(t.slice(400, 404))); }""")
    ok(t[0:3] != [230, 230, 215] and t[4:7] == [200, 140, 110] and t[8:11] != [40, 40, 40], 'recolour: shirt and trousers take the palette, skin is kept')
    # screenshots: stand among the townsfolk of each town
    for tag, zone in (('vespar', 'vespar'), ('mynoc', 'mynoc'), ('quay', 'quay')):
        pos = pg.evaluate("""z => { const e = __SF.ents.find(x => x.kind === 'npc' && x.role === 'guard' && __SF.zoneAt(Math.floor(x.x), Math.floor(x.y)) === z) || __SF.ents.find(x => x.kind === 'npc' && __SF.zoneAt(Math.floor(x.x), Math.floor(x.y)) === z);
            if (!e) return null; __SF.P.x = e.x + 1.5; __SF.P.y = e.y + 1.5; return [e.x, e.y]; }""", zone)
        if not pos: print('     (no NPC found in %s)' % zone); continue
        pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(SHOTS, 'town_%s.png' % tag))
    ok(pg.evaluate('__NPC3D.N3.strips.size') > 0, 'recoloured strips were built (%d)' % pg.evaluate('__NPC3D.N3.strips.size'))
    pg.goto(URL + '?npc3d=0'); pg.wait_for_selector('[data-c=new], [data-c=cont]')
    ok(pg.evaluate('__NPC3D.N3.off'), '?npc3d=0 turns NPCs on the 3D sprites off')
    ok(not errs, 'no page errors %s' % errs[:3]); b.close()
srv.shutdown(); print('%d FAILED' % len(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
