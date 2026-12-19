# Ground items and rare spawns in the offline game (owner 2026-12-19, docs/design/GROUND_ITEMS.md; Playwright + Chrome).
# Every drop lies by itself as the thing it is (src/rules.js SF.GROUND), set down round your feet, drawn as its backpack picture, for an
# hour; a click beside it picks the whole thing up. A rare spot (src/furniture.js SF.RARES.SPOTS) puts its find down when its wait is
# over (src/furniture-ui.js rsTick), one at a time; picked up, the spot waits days. Piles, finds and the spots' waits survive a save.
# Saves /tmp/ground_items.png (drops and a fruit basket on an Abeerdoom kitchen floor) for a look.
# usage: python3 tests/world-smoke/ground_items.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os, re
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 800}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(800)

  # 1. three drops: three ground items side by side, each holding its one thing, an hour each
  r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF; const [x, y] = SF.RARES.SPOT_BY.ab_kitchens.slice(1, 3); P.x = x + 1.6; P.y = y + .5;
    const take = ['arrow', 'meatpie', 'lute'].map(id => { if (!SF.count(P.pack, id)) SF.addItem(P.pack, SF.newItem(id, id === 'lute' ? 1 : 20)); return P.pack.items.find(i => i.id === id); });
    const n0 = S.ents.filter(e => e.kind === 'corpse' && e.pile).length;
    S.ACT.drop({ u: take[0].uid, q: 12 }); S.ACT.drop({ u: take[1].uid, q: 1 }); S.ACT.drop({ u: take[2].uid, ok: 1 });   // ok: past the 'drop something valuable?' question
    const ps = S.ents.filter(e => e.kind === 'corpse' && e.pile && !e.gone).slice(-3);
    return { added: S.ents.filter(e => e.kind === 'corpse' && e.pile).length - n0, one: ps.map(e => e.cont.items.length), what: ps.map(e => e.cont.items[0].id + ':' + e.cont.items[0].qty),
      apart: new Set(ps.map(e => e.x.toFixed(2) + ',' + e.y.toFixed(2))).size, near: ps.every(e => Math.hypot(e.x - P.x, e.y - P.y) <= .91), life: ps.map(e => Math.round(e.expires - S.GT)) }; }""")
  check(r['added'] == 3 and r['one'] == [1, 1, 1] and r['what'] == ['arrow:12', 'meatpie:1', 'lute:1'], 'three drops are three ground items, one thing each (12 arrows split off)', r)
  check(r['apart'] == 3 and r['near'], 'set down side by side round the feet', r)
  check(all(abs(l - 3600) <= 1 for l in r['life']), 'each lies an hour (SF.GROUND.life)', r['life'])

  # 2. the rare spot: nothing before its wait is over, then its find; one at a time
  r = pg.evaluate("""() => { const S = __SF, SF = S.SF, s = SF.RARES.SPOT_BY.ab_kitchens; S.rsTick(); const wait = S.RS.at.ab_kitchens - Math.floor(Date.now() / 1000);
    const f0 = S.ents.filter(e => e.name === SF.RARES.SPAWN.name && !e.gone).length;
    S.RS.at.ab_kitchens = 0; S.RS.next = 0; S.rsTick(); S.RS.next = 0; S.rsTick();
    const fs = S.ents.filter(e => e.name === SF.RARES.SPAWN.name && !e.gone && e.x === s[1] && e.y === s[2]);
    return { wait, f0, n: fs.length, id: fs[0] && fs[0].cont.items[0].id, life: fs[0] && Math.round(fs[0].expires - S.GT), lying: S.RS.lying.ab_kitchens }; }""")
  check(r['f0'] == 0 and 300 <= r['wait'] <= 86400, 'a fresh game: every spot first waits (5 min to a day)', r)
  check(r['n'] == 1 and r['id'] == 'rare_fruit_basket' and r['life'] == 86400 and r['lying'] == 1, 'its wait over, the Abeerdoom kitchens have a fruit basket lying on the floor, for a day', r)

  # a look: the drops and the basket, drawn as their backpack pictures
  pg.evaluate("() => { const S = __SF; for (let i = 0; i < 6; i++) S.update(.05); S.render(); }"); pg.wait_for_timeout(300)
  pg.screenshot(path='/tmp/ground_items.png')
  r = pg.evaluate("""() => { const S = __SF, c = S.ents.filter(e => e.kind === 'corpse' && e.pile && !e.gone); return c.map(e => S.groundOne(e) ? S.groundOne(e).id : null); }""")
  rects = json.loads(re.search(r'const BAG_ICONS = (\{.*?\});\n', open(f, encoding='utf-8').read()).group(1))['rect']
  check(len(r) >= 4 and all(i and i in rects for i in r), 'every ground item has its backpack picture to be drawn with', r)

  # 3. a save and a reload keep the drops, the find and the spot's state
  r = pg.evaluate("""() => { const S = __SF; S.save(); const d = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /save/.test(k) && localStorage.getItem(k).includes('rareSpots')) || ''));
    return { piles: d.piles.length, rk: d.piles.filter(p => p.rk === 1).length, spot: d.rareSpots.ab_kitchens }; }""")
  check(r['piles'] >= 4 and r['rk'] == 1 and r['spot'] and r['spot'][1] == 1, 'saved: the ground items, the find (rk) and its spot (lying)', r)
  pg.reload(); pg.wait_for_timeout(600); pg.click('[data-c=cont]'); pg.wait_for_timeout(1200)
  r = pg.evaluate("""() => { const S = __SF, SF = S.SF; if (!S.P) return null; const fs = S.ents.filter(e => e.name === SF.RARES.SPAWN.name && !e.gone);
    return { finds: fs.length, piles: S.ents.filter(e => e.kind === 'corpse' && e.pile && !e.gone && e.name === 'dropped items').length, lying: S.RS.lying.ab_kitchens }; }""")
  check(r is not None and r['finds'] == 1 and r['piles'] >= 3 and r['lying'] == 1, 'after a reload: the basket and the drops lie where they were', r)

  # 4. a click beside a ground item picks it up whole; the spot then waits days
  r = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, s = SF.RARES.SPOT_BY.ab_kitchens; const f = S.ents.find(e => e.name === SF.RARES.SPAWN.name && !e.gone);
    P.x = s[1] + 1; P.y = s[2]; P.sel = f; S.interact(); for (let i = 0; i < 4; i++) S.update(.05);
    const has = SF.count(P.pack, 'rare_fruit_basket'); const gone = !S.ents.includes(f) || f.gone;
    const ar = S.ents.find(e => e.kind === 'corpse' && e.pile && !e.gone && e.cont.items[0] && e.cont.items[0].id === 'arrow'); const a0 = SF.count(P.pack, 'arrow');
    P.x = ar.x + .8; P.y = ar.y; P.sel = ar; S.interact(); for (let i = 0; i < 4; i++) S.update(.05);
    S.RS.next = 0; S.rsTick(); const wait = S.RS.at.ab_kitchens - Math.floor(Date.now() / 1000);
    return { has, gone, arrows: SF.count(P.pack, 'arrow') - a0, arGone: !S.ents.includes(ar) || ar.gone, wait, lying: S.RS.lying.ab_kitchens }; }""")
  check(r['has'] == 1 and r['gone'], 'a click beside the basket puts it in the pack; nothing is left on the floor', r)
  check(r['arrows'] == 12 and r['arGone'], 'the 12 arrows come back whole', r)
  check(86400 <= r['wait'] <= 259200 and not r['lying'], 'the spot now waits one to three days for the next', r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
sys.exit(1 if fails else 0)
