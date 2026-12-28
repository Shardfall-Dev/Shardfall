# Weather (UOR-9a) and deep-sea fishing (UOR-6d) in the built game (Playwright + Chrome), docs/design/WEATHER_AND_DEEP_SEA.md.
# Checks: the page's weather is shared/weather.js's (the same numbers node computes), it is regional and changes with the front,
# ?weather= forces it and the scene draws without errors, Options → Weather Off clears it, dungeon levels have none; deep water is
# found and fished as Deep-sea fishing with its own catch; a bottled letter reads and pins its wreck; fishing near the wreck hauls a
# locked treasure chest ashore and spends the letter; the serpent comes ashore (never on town ground); the chest survives a save.
# usage: python3 tests/world-smoke/weather_sea.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os, subprocess
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

MS = 1765000000000
node = json.loads(subprocess.run(['node', '-e', f"const W=require('{root}/shared/weather.js'); console.log(JSON.stringify([[300,1100],[1500,700],[900,200],[200,300]].map(([x,y])=>W.at({MS},x,y))))"], capture_output=True, text=True).stdout)

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  def page(q=''):
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(400)
    pg.evaluate("() => { for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; }")
    return pg, errs
  pg, errs = page()
  J = pg.evaluate

  # 1. the page's weather is the shared rules' (node computes the same), and it varies by place and front
  got = J(f"() => [[300,1100],[1500,700],[900,200],[200,300]].map(([x,y]) => SF_WEATHER.at({MS}, x, y))")
  check(got == node, 'the page and node compute the same weather from the same time and place', {'page': got[:1], 'node': node[:1]})
  r = J(f"""() => {{ const W = SF_WEATHER, kinds = new Set(), cells = new Set(); for (let n = 0; n < 200; n++) {{ const w = W.at({MS} + n * W.FRONT_MS + 300000, 1500, 700); kinds.add(w.kind); }}
    for (let x = 0; x < 2600; x += 240) cells.add(W.at({MS}, x, 700).kind); const n = W.census('north', 3000), s = W.census('south', 3000);
    return {{ kinds: [...kinds], cellKinds: cells.size, northSnow: n.snow, southSnow: s.snow }}; }}""")
  check(len(r['kinds']) >= 5 and r['cellKinds'] >= 2, 'weather changes front to front and differs from region to region', r)
  check(r['northSnow'] > 0 and r['southSnow'] == 0, 'snow falls only in the cold north', r)

  # 2. dungeon levels have no weather; the weather at you is known
  r = J("() => { const L = __SF.LEVELS[0]; return { dun: __WX.wxAt(L.x0 + 40, L.y0 + 40), here: !!__WX.wxAt(__SF.P.x, __SF.P.y) }; }")
  check(r['dun'] is None and r['here'], 'no weather inside a dungeon level; weather everywhere outside', r)
  pg.close()

  # 3. forced storm draws for a while without errors; Options shows Weather; Off clears it; Light keeps it
  pg, errs = page('?weather=storm'); J = pg.evaluate; pg.wait_for_timeout(1500)
  r = J("() => ({ here: __WX.WX.here, drops: __WX.WX.drops.length })")
  check(r['here'] and r['here']['kind'] == 'storm' and r['drops'] > 20, 'a storm is drawn over the scene (rain streaks in the pool)', r)
  # 2026-12-27: no weather is drawn upstairs or in a dungeon, but it has not cleared: the journal said "The weather clears." on every stair
  said = [J("() => __WX.WX.said")]
  for where in ('S.STAIRS.find(o => S.storeyOf(o.to.x, o.to.y)).to', 'S.STAIRS.find(o => !S.storeyOf(o.to.x, o.to.y) && !S.storeyOf(o.x, o.y)).to'):
    J("() => { const S = __SF, q = " + where + "; S.P.hp = 60; S.P.x = q.x; S.P.y = q.y; }"); pg.wait_for_timeout(600); said.append(J("() => [__WX.WX.said, __WX.WX.here]"))
  check(said == ['storm', ['storm', None], ['storm', None]], 'a stair up or down does not clear the weather', said)
  J("() => __SF.openPanel ? __SF.openPanel('menu') : null"); pg.wait_for_timeout(200)
  has = J("() => document.body.innerText.includes('Weather')")
  check(has, 'Options lists Weather (Full / Light / Off)')
  J("() => { localStorage.setItem('shardfall.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('shardfall.settings') || '{}'), {}))); }")
  J("() => document.querySelector('[data-a=\"optwx\"][data-v=\"off\"]') ? document.querySelector('[data-a=\"optwx\"][data-v=\"off\"]').click() : null"); pg.wait_for_timeout(400)
  r = J("() => ({ mode: __WX.wxMode(), here: __WX.WX.here })")
  check(r['mode'] == 'off' and r['here'] is None, 'Weather Off: a clear, quiet sky', r)
  check(not errs, 'no page errors while drawing weather', errs[:5])
  pg.close()

  # 3b. 2026-12-28: snow does not settle on water. Each water tile lost only a box in its middle, and the sea was a chessboard while it snowed
  pg, errs = page('?weather=snow'); J = pg.evaluate; 
  J("""() => { const S = __SF, sea = (x, y) => S.tAt(x, y) === S.T.WA; for (let y = 600; y < 1100; y += 3) for (let x = 300; x < 2500; x += 3) { if (S.tAt(x, y) !== S.T.G || S.levelAt(x, y)) continue;   // grass by open sea
      let n = 0; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) if (sea(x + i, y + j)) n++; if (n > 70 && n < 110) { S.P.x = x + .5; S.P.y = y + .5; return; } } }"""); pg.wait_for_timeout(2500)
  r = J("""() => { const S = __SF, L = __WXFX.cover, wet = (x, y) => { const t = S.tAt(x, y); return t === S.T.WA || t === S.T.SH; }; let water = 0, left = 0, land = 0; if (!L) return null;
    const mod = (v, n) => ((v % n) + n) % n;   // the layer wraps round (src/game.js layPaint)
    const px = (x, y) => { const q = S.screenOf({ x, y }); if (q.x < 4 || q.y < 4 || q.x > 840 || q.y > 386) return null; return L.g.getImageData(mod(Math.round(q.x * S.CAM.f + S.CAM.x), L.c.width), mod(Math.round(q.y * S.CAM.f + S.CAM.y), L.c.height), 1, 1).data[3]; };
    const cx = Math.floor(S.P.x), cy = Math.floor(S.P.y);
    for (let y = cy - 9; y <= cy + 9; y++) for (let x = cx - 9; x <= cx + 9; x++) { let sea = true; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (!wet(x + i, y + j)) sea = false;
      for (const [u, v] of [[.5, .5], [.1, .1], [.9, .9], [.1, .9], [.9, .1]]) { const a = px(x + u, y + v); if (a === null) continue; if (sea) { water++; if (a > 3) left++; } else if (S.tAt(x, y) === S.T.G && a > 3) land++; } }
    return { water, left, land }; }""")
  check(r and r['water'] > 50 and r['left'] == 0 and r['land'] > 20, 'snow settles on the ground and none of it on open water', r)
  check(not errs, 'no page errors while it snows', errs[:5])
  pg.close()

  # 4. deep-sea fishing: a wreck's spot is deep water within reach of standable ground; a cast there is Deep-sea fishing
  pg, errs = page(); J = pg.evaluate
  r = J("""() => { const S = __SF, D = __DS, P = S.P; let spot = null;
    for (let k = 1; k < 60 && !spot; k++) { const s = D.dsSpot(7000 + k); if (s && s.x > 600) spot = s; }
    if (!spot) return null; let shore = null;
    for (let r = 5; r <= 7 && !shore; r++) for (let dy = -r; dy <= r && !shore; dy++) for (let dx = -r; dx <= r; dx++) { const x = spot.x + dx, y = spot.y + dy; if (S.tAt(x, y) !== S.T.WA && Math.hypot(dx, dy) <= 7.5 && !S.BLK[S.tAt(x, y)]) { shore = { x, y }; break; } }
    return { spot, shore, deep: D.dsDeep(spot.x, spot.y), shallow: shore ? D.dsDeep(shore.x + (spot.x > shore.x ? 1 : -1), shore.y) : null }; }""")
  check(r and r['deep'] and r['shore'] and r['shallow'] is False, 'a wreck lies in deep water with ground an angler can stand on within reach', r)
  spot, shore = r['spot'], r['shore']
  r = J("""([spot, shore]) => { const S = __SF, P = S.P; P.x = shore.x + .5; P.y = shore.y + .5; P.skills.fishing.v = 1000; P.pack.items.push(S.SF.newItem('rod', 1));
    const n = { kind: 'node', x: spot.x, y: spot.y, t: S.T.WA, skill: 'fishing', name: 'fishing water' }; P.sel = n; const DS = SF_DEEPSEA.SERPENT, was = DS.chance; DS.chance = 0;   // a serpent on the first bite (2 %) ends the fishing before any fish: it has its own checks below
    S.startGather(n); const label = P.task && P.task.label;
    for (let i = 0; i < 300; i++) S.update(.05); DS.chance = was; const ids = new Set(P.pack.items.map(i => i.id));
    return { label, deepFish: ['seacod', 'silverjack', 'blackeel', 'crownscale', 'sosnote'].filter(id => ids.has(id)), perch: ids.has('fish') }; }""", [spot, shore])
  check(r['label'] == 'Deep-sea fishing' and r['deepFish'] and not r['perch'], 'a cast into deep water is Deep-sea fishing and lands deep-sea fish, not brine perch', r)
  r = J("""([spot, shore]) => { const S = __SF, D = __DS, P = S.P, ids = ['seacod', 'silverjack', 'blackeel', 'crownscale', 'sosnote'], cnt = () => Object.fromEntries(ids.map(id => [id, P.pack.items.filter(i => i.id === id).reduce((a, i) => a + (i.qty || 1), 0)]));
    P.task = null; P.sel = null; P.pack.items = P.pack.items.filter(i => !ids.includes(i.id)); P.str = 100; const out = {};
    for (let i = 0; i < 400; i++) { const b = cnt(); D.dsCatch({ x: spot.x, y: spot.y }); const a = cnt(); for (const id of ids) if (a[id] > b[id]) out[id] = (out[id] || 0) + 1;
      if (i % 50 === 49) P.pack.items = P.pack.items.filter(i => !ids.includes(i.id) || i.id === 'sosnote'); }
    return out; }""", [spot, shore])
  check(r.get('seacod', 0) > 0 and r.get('blackeel', 0) > 0 and r.get('sosnote', 0) > 0, 'a master angler pulls up cod, eel and now and then a bottled letter', r)

  # 5. a bottled letter: Read pins the wreck; fishing near it hauls a locked treasure chest ashore and spends the letter
  r = J("""([spot, shore]) => { const S = __SF, D = __DS, P = S.P; P.pack.items = P.pack.items.filter(i => i.id !== 'sosnote');
    const before = new Set(S.CHESTS.values());   // the 400 casts above may have pulled up another letter's chest beside the angler: only a new chest is this letter's
    const L = S.SF.newItem('sosnote', 1, { level: 3, seed: 4242, tx: spot.x, ty: spot.y }); P.pack.items.push(L); D.dsRead(L);
    const pinned = (P.cx.pins || []).some(p => p.k === 'sos:4242' && p.x === spot.x); let chest = null, k = 0;
    for (; k < 60 && !chest; k++) { P.pack.items = P.pack.items.filter(i => i.id !== 'sosnote' || i === L); D.dsCatch({ x: spot.x, y: spot.y }); for (const c of S.CHESTS.values()) if (!before.has(c) && c.treasure && Math.hypot(c.x - P.x, c.y - P.y) < 4) chest = c; }
    const serp = S.ents.filter(e => e.kind === 'mon' && !e.gone && e.type === 'giant_serpent' && Math.hypot(e.x - P.x, e.y - P.y) < 8).length;
    return { pinned, tries: k, chest: chest && { lvl: chest.treasure, tier: chest.tier, trap: chest.trap, tile: S.tAt(chest.x, chest.y) === S.T.CH }, letterLeft: P.pack.items.some(i => i.id === 'sosnote' && i.seed === 4242),
      pinLeft: (P.cx.pins || []).some(p => p.k === 'sos:4242'), serp }; }""", [spot, shore])
  check(r['pinned'], 'reading a bottled letter pins its wreck on the map', r)
  check(r['chest'] and r['chest']['lvl'] == 3 and r['chest']['tier'] == 2 and r['chest']['trap'] > 0 and r['chest']['tile'], 'fishing near the wreck hauls a locked, trapped level-3 treasure chest ashore', r)
  check(not r['letterLeft'] and not r['pinLeft'], 'the letter is spent and its pin taken off the map', r)
  check(r['serp'] >= 1, 'a level-3 wreck brings a serpent ashore after the angler', r)

  # 6. on town ground the serpent never comes ashore
  r = J("""() => { const S = __SF, D = __DS, P = S.P; const keep = [P.x, P.y]; P.x = 92.5; P.y = 304.5; const n0 = S.ents.filter(e => e.type === 'giant_serpent' && !e.gone).length;
    D.dsSerpent(); const n1 = S.ents.filter(e => e.type === 'giant_serpent' && !e.gone).length; P.x = keep[0]; P.y = keep[1]; return { town: n1 - n0 }; }""")
  check(r['town'] == 0, 'no serpent comes ashore on town ground', r)
  check(not errs, 'no page errors while fishing the deep sea', errs[:5])
  pg.close()
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
