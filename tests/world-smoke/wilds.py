# The living wilds (v0.94, src/wilds.js) in the built game (Playwright + Chrome): every wild cell beyond the starter slice gets
# more wildlife and hostile groups by distance from town, the wandering dead only at night, highwaymen by the roads and wild camps;
# no older spawner moves (same keys with ?wilds=off), nothing spawns on town ground, and the world still runs.
# usage: python3 tests/world-smoke/wilds.py Shardfall_v0.94.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
def boot(b, q=''):
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + q); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(500)
  return pg, errs
INFO = """() => { const S = __SF, C = 150, sp = S.SPAWNS; const key = s => s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y);
  const old = sp.filter(s => !s.wilds).map(key), w = sp.filter(s => s.wilds), cap = {};
  for (const s of sp) if (s.region && s.region.startsWith('wild:')) cap[s.region] = (cap[s.region] || 0) + Math.max(s.max, s.nightMax || 0);
  const outside = [...S.ECOS.regions.values()].filter(r => r.id.startsWith('wild:') && !(r.x < 600 && r.y < 600) && ['forest', 'plains', 'swamp', 'mountain'].includes(r.kind));
  const town = w.filter(s => S.protAt(Math.floor(s.x), Math.floor(s.y))).length;
  const bands = {}; for (const s of w) bands[s.wilds] = (bands[s.wilds] || 0) + 1;
  const far = new Set(w.filter(s => s.wilds === 'far').map(s => s.type));
  const dead = w.filter(s => s.nightMax && !s.max), road = w.filter(s => s.roadside).length;
  return { n: w.length, old, cells: S.WILDS.cells, camps: S.WILDS.camps.length, campTypes: [...new Set(S.WILDS.camps.flatMap(c => c.types))],
    thin: outside.filter(r => (cap[r.id] || 0) < 12).map(r => r.id + ':' + (cap[r.id] || 0)), outside: outside.length, town, bands, far: [...far],
    dead: dead.length, deadTypes: [...new Set(dead.map(s => s.type))], road, live: S.ents.filter(e => e.kind === 'mon' && !e.gone).length } }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  off, eo = boot(b, '?wilds=off'); r0 = off.evaluate(INFO)
  pg, errs = boot(b); r = pg.evaluate(INFO)
  check(r0['n'] == 0, '?wilds=off adds no spawners', r0['n'])
  check(r['old'] == r0['old'], 'no older spawner moves: the same %d spawner keys with and without the pass' % len(r0['old']))
  check(r['n'] > 500 and r['cells'] > 60, '%d new spawners over %d wild cells' % (r['n'], r['cells']), r)
  check(not r['thin'], 'every wild cell outside the starter slice holds at least 12 creatures (%d cells)' % r['outside'], r['thin'])
  check(r['town'] == 0, 'no new spawner on town ground', r['town'])
  check(set(r['bands']) == {'near', 'mid', 'far'} and len({'troll', 'ettin', 'ogre', 'orc'} & set(r['far'])) >= 3, 'danger grows with the distance from town: ' + json.dumps(r['bands']), r['far'])
  check(r['dead'] >= 20 and 'skeleton' in r['deadTypes'], '%d spawners of the wandering dead, out at night only (%s)' % (r['dead'], ','.join(r['deadTypes'])))
  check(r['road'] >= 12, '%d highwaymen posts by the roads' % r['road'])
  check(r['camps'] >= 8 and len(r['campTypes']) >= 4, '%d wild camps (%s)' % (r['camps'], ','.join(r['campTypes'])), r['campTypes'])
  check(r['live'] > r0['live'] * 1.8, 'the world fills: %d creatures at boot (was %d)' % (r['live'], r0['live']))
  # the dead keep to the night: by day their day cap is 0, at night they rise
  q = pg.evaluate("""() => { const S = __SF, d = S.SPAWNS.filter(s => s.wilds && s.nightMax && !s.max);
    const day = S.ents.filter(e => e.kind === 'mon' && !e.gone && d.includes(e.sp)).length; S.WS.clock.setHour(S.GT, 1);
    for (let i = 0; i < 40; i++) S.update(.05); for (const s of d) s.next = 0; S.spawnTick(true); for (let i = 0; i < 20; i++) S.update(.05);
    return { day, night: S.ents.filter(e => e.kind === 'mon' && !e.gone && d.includes(e.sp)).length, period: S.ECOS.period } }""")
  check(q['night'] > q['day'] and q['night'] >= 10, 'the wandering dead rise at night: %d by day, %d at night (%s)' % (q['day'], q['night'], q['period']), q)
  # save and reload keeps the creatures on their spawners
  s = pg.evaluate("() => { __SF.save(); return __SF.ents.filter(e => e.kind === 'mon' && !e.gone && e.sp && e.sp.wilds).length }")
  pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => { const b = [...document.querySelectorAll('button')].find(x => /continue/i.test(x.textContent)); if (b) b.click(); }"); pg.wait_for_timeout(800)
  s2 = pg.evaluate("() => __SF.P ? __SF.ents.filter(e => e.kind === 'mon' && !e.gone && e.sp && e.sp.wilds).length : -1")
  check(s2 >= s * .9, 'after save and reload the wilds keep their creatures (%d → %d)' % (s, s2))
  check(not errs and not eo, 'no page errors', errs + eo)
  b.close()
print('ALL PASS' if not fails else '%d FAILED' % fails); sys.exit(1 if fails else 0)
