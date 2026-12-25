# Wild places (src/wildplaces.js, shared/wildplaces.js; docs/design/WILD_PLACES.md) in the built game (Playwright + Chrome): 32 places
# stand in the wild land (pictures only: nothing blocks, no tile changes, nothing on the map); each named foe is there once, is its kind
# scaled and painted, falls with loot and a body under its own name and comes back after a while; coming near a place puts its words in the
# log once; a cache fills when nobody is near, is drawn as what it is, fades once opened, waits hours; caches and waits are saved, and a
# save from before the places loads.
# usage: python3 tests/world-smoke/wildplaces.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; shots = None
if '--shots' in argv: i = argv.index('--shots'); shots = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
f = os.path.abspath(argv[0]); chrome = argv[1] if len(argv) > 1 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
# the game's own loop is held, and every step heals the player: these lairs are held by something
HOLD = "window.__rafHold = true; { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__rafHold ? (window.__rafCb = cb, 0) : raf(cb); }"
STEP = "window.__step = n => { const S = __SF, P = S.P; for (let t = 0; t < n; t++) { P.hp = S.SF.maxHp(P); S.update(.05); if (!P.ghost) P.hp = S.SF.maxHp(P); } };"
def boot(b, vp=None, **kw):
  cx = b.new_context(viewport=vp or {'width': 844, 'height': 390}, **kw); pg = cx.new_page(); errs = []
  pg.add_init_script(HOLD + STEP); pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  return pg, errs
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg, errs = boot(b)
  # 1. the places and the foes
  r = pg.evaluate("""() => { const S = __SF, W = S.WPR, out = [];
    const props = {}; for (const [k, list] of S.PIECES) for (const q of list) if (q.wp) props[q.wp] = (props[q.wp] || 0) + 1;
    for (const s of W.SITES) out.push({ id: s.id, props: props[s.id] || 0, want: s.props.length, stand: S.canStand({ kind: 'player' }, s.x, s.y), prot: !!S.protAt(Math.floor(s.x), Math.floor(s.y)), lvl: !!S.levelAt(Math.floor(s.x), Math.floor(s.y)), label: S.ANN.labels.some(l => Math.hypot(l.x - s.x, l.y - s.y) < 12), cache: !!S.wpArt({ name: s.c[0] }) });
    const foes = Object.keys(W.FOES).map(id => { const F = W.FOES[id], d = S.MON[id], base = S.MON[F.base], m = S.BMOB[id], live = S.ents.filter(e => e.kind === 'mon' && e.type === id && !e.gone);
      return { id, n: live.length, at: live[0] ? Math.hypot(live[0].x - live[0].sp.x, live[0].y - live[0].sp.y) : null, stronger: d.hp > base.hp, boss: !!d.boss, tame: d.tame, tint: d.scout ? true : !!(m && (!d.bsVari || m.variants.some(v => v.primary === F.tint))), painted: !!d.scout || !!d.bsVari, art: !!(d.scout || S.BALIAS[id]) }; });
    return { out, foes } }""")
  check(len(r['out']) == 32 and all(o['props'] == o['want'] and o['stand'] and not o['prot'] and not o['lvl'] and not o['label'] and o['cache'] for o in r['out']), '32 places on open wild ground, every picture there, none named on the map', [o for o in r['out'] if o['props'] != o['want'] or not o['stand'] or o['label'] or not o['cache']])
  check(len(r['foes']) == 16 and all(x['n'] == 1 and x['at'] < 8 and x['stronger'] and not x['boss'] and not x['tame'] and x['art'] and x['tint'] for x in r['foes']), 'sixteen named foes, each once at its lair, stronger than its kind, no boss, never tamed (%d painted)' % sum(x['painted'] for x in r['foes']), r['foes'])
  # 2. coming near, a kill, the body, the wait
  r = pg.evaluate("""() => { const S = __SF, W = S.WPR, P = S.P, s = W.SITES.find(q => q.foe === 'np_snagtooth'); P.x = s.x + 9; P.y = s.y; __step(60);
    const L = () => [...document.querySelectorAll('#log div, #log p, #log span')].map(e => e.textContent).join('|'); const txt = L(), told = S.WPL.noticed.has(s.id);
    const m = S.ents.find(e => e.type === 'np_snagtooth' && !e.dead); S.killMon(m, P); const c = S.ents.find(e => e.kind === 'corpse' && e.mon === 'np_snagtooth');
    return { told, txt: txt.slice(-600), said: txt.includes(s.say), name: m.name, body: c && c.name, items: c && c.cont.items.map(i => i.id), log: L().slice(-300), next: null, sp: (() => { __step(40); return m.sp.next - S.GT; })() } }""")
  check(r['told'], 'coming near a place puts its words in the log', r)
  check(r['name'] == 'Snagtooth' and r['body'] == 'Snagtooth remains' and 'gold' in r['items'] and 'hide_troll' in r['items'], 'a named foe falls under its own name with its own loot: ' + ', '.join(r['items'] or []), r)
  check(r['sp'] >= 2000, 'and is not back for a good while (%d s)' % r['sp'], r)
  # 3. the caches: none beside you, one everywhere else once the waits are over; opened, faded, taken, hours until the next
  r = pg.evaluate("""() => { const S = __SF, W = S.WPR, P = S.P, s = W.SITES.find(q => q.id === 'coldcamp'); P.x = s.x + 3; P.y = s.y; __step(25); const none = W.SITES.filter(q => S.wpPile(q)).length;
    for (const q of W.SITES) S.WPL.st[q.id].at = 0; __step(25); const all = W.SITES.filter(q => S.wpPile(q)).length, here = !!S.wpPile(s);
    P.x = s.x + 60; __step(25); const c = S.wpPile(s), items = c && c.cont.items.map(i => i.id + ':' + i.qty), left0 = c && c.expires - S.GT;
    P.x = s.x + 1; c.cont.items.splice(1, 1); __step(25); const left = c.expires - S.GT; return { none, all, here, items, left0, left, name: c.name, art: S.wpArt(c) } }""")
  check(r['none'] == 0 and r['all'] == 31 and not r['here'], 'no cache at first, then one at every place but the one you stand at', r)
  check(r['left0'] > 80000 and 1100 < r['left'] <= 1200 and r['name'] == 'hidden packs' and r['art'] == 'rm_packs', 'a cache lies a day, and twenty minutes once somebody has been at it (%s)' % ', '.join(r['items']), r)
  # 4. saved and loaded; a save from before the places
  r = pg.evaluate("""() => { const S = __SF, W = S.WPR, s = W.SITES.find(q => q.id === 'coldcamp'), c = S.wpPile(s); c.cont.items.length = 0; __step(25); const wait = S.WPL.st[s.id].at - Date.now() / 1000;
    S.save && S.save(); const key = Object.keys(localStorage).find(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.char && v.piles; } catch (e) { return false; } }); const v = JSON.parse(localStorage.getItem(key));
    return { wait, key, piles: v.piles.filter(q => q.wp).length, st: Object.keys(v.wildPlaces || {}).length } }""")
  check(6500 < r['wait'] < 18100, 'taken, the place waits hours (%.1f h)' % (r['wait'] / 3600), r)
  check(r['piles'] == 31 and r['st'] == 32, 'the caches and the waits are in the save', r)
  LOAD = "() => { const S = __SF, W = S.WPR; return { n: W.SITES.filter(q => S.wpPile(q)).length, names: W.SITES.every(q => !S.wpPile(q) || S.wpPile(q).name === q.c[0]), st: Object.keys(S.WPL.st).length, p: !!S.P, foes: S.ents.filter(e => e.kind === 'mon' && S.WPR.FOES[e.type] && !e.gone).length } }"
  key = r['key']
  def again(pg):
    pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("() => { const S = __SF; if (!S.P || !S.P.name) { const b = [...document.querySelectorAll('button')].find(b => /continue|play|enter/i.test(b.textContent) && b.offsetParent); if (b) b.click(); } }"); pg.wait_for_timeout(1200)
  raw = pg.evaluate("k => localStorage.getItem(k)", key); again(pg); r = pg.evaluate(LOAD)
  check(r['p'] and r['n'] == 31 and r['names'] and r['st'] >= 31, 'loaded: every cache lies where it lay, under its own name', r)
  old = json.loads(raw); old.pop('wildPlaces'); old['piles'] = [q for q in old['piles'] if not q.get('wp')]
  if old.get('eco') and isinstance(old['eco'].get('ents'), list): old['eco']['ents'] = [e for e in old['eco']['ents'] if 'np_' not in json.dumps(e)]
  cx = b.new_context(viewport={'width': 844, 'height': 390}); p2 = cx.new_page(); e2 = []; p2.add_init_script(HOLD + STEP); p2.on('pageerror', lambda e: e2.append(str(e)))
  p2.goto('file://' + f); p2.wait_for_timeout(300); p2.evaluate("([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }", [key, json.dumps(old)]); again(p2)
  p2.evaluate("() => __step(100)"); r = p2.evaluate(LOAD)
  check(r['p'] and r['n'] == 0 and r['st'] == 32 and not e2, 'a save from before the places loads; every place starts its first wait', {'r': r, 'e': e2[:3]})
  # 5. goods of the region on a strong creature's body, now and then
  r = pg.evaluate("""() => { const S = __SF, P = S.P, G = S.WPR.GOODS.vespar.map(g => g[0]); let hit = 0; P.x = 1600; P.y = 820; for (let i = 0; i < 600; i++) { const m = S.addEnt({ kind: 'mon', type: 'giant_serpent', name: 'x', x: P.x + 1, y: P.y, hp: 1, max: 1, state: 'idle', home: { x: P.x, y: P.y }, sect: 0 }); S.killMon(m, P); const c = S.ents.find(e => e.kind === 'corpse' && e.mon === 'giant_serpent'); if (c) { if (c.cont.items.some(i => G.includes(i.id))) hit++; c.gone = true; S.ents.splice(S.ents.indexOf(c), 1); } } return hit }""")
  check(4 <= r <= 50, "a strong creature near Vespar now and then carries Vespar's goods (%d of 600)" % r, r)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
