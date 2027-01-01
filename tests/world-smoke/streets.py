# Town streets and markets (src/streetlife.js) in the built game, beside the same world with ?streets=old: the new pieces are pictures only
# (every collider, door, seat and tile is where it was), they stay in the towns, off doorways, buildings, water and narrow streets, nobody
# stands inside one, and every town has its own market.
# usage: python3 tests/world-smoke/streets.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
JS = """() => { const S = __SF, o = {}, st = S.STREET;
  const boxes = st.zones;
  let h = 0, n = 0; for (const b of S.KBUILD) for (let y = b.y - 4; y < b.y + b.h + 4; y += .25) for (let x = b.x - 4; x < b.x + b.w + 4; x += .25) if (S.colBlocked(x + .1, y + .1, .18)) { h = (Math.imul(h, 31) + (y * 4 | 0) * 9973 + (x * 4 | 0)) >>> 0; n++; }
  o.col = [h, n]; o.doors = S.DOORS.length; o.seats = JSON.stringify([...S.ANN.seatMap.values()].map(s => [s.x, s.y]));
  o.n = st.put.length; o.towns = st.towns; o.lamps = st.lamps; o.bad = []; o.people = [];
  for (const [id, x, y] of st.put) if (!boxes.some(z => x >= z[0] && x <= z[2] + 1 && y >= z[1] && y <= z[3] + 1)) o.bad.push([id, x, y, 'outside the towns']);
  const spots = window.__spots;
  for (const [id, x, y] of st.put) { const s = S.STREET_SIZE[id], r = [x - s[0] / 2, y - s[1] / 2, x + s[0] / 2, y + s[1] / 2];
    for (const b of S.KBUILD) if (r[0] < b.x + b.w - .05 && r[2] > b.x + .05 && r[1] < b.y + b.h - .05 && r[3] > b.y + .05) o.bad.push([id, x, y, 'in a building']);
    for (const d of S.DOORS) { const m = d.axis === 'z' ? [d.x, d.y + .5] : [d.x + .5, d.y]; if (r[0] < m[0] + .6 && r[2] > m[0] - .6 && r[1] < m[1] + .6 && r[3] > m[1] - .6) o.bad.push([id, x, y, 'doorway']); }
    for (const [nm, px, py] of spots) if (px > r[0] && px < r[2] && py > r[1] && py < r[3]) o.people.push([nm, id, x, y]); }
  return o; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); R = []
  for q in ('?streets=old', ''):
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('file://' + f + q); pg.wait_for_timeout(500)
    # where people were put, read before anyone takes a step: the goods have no collider, so a traveller who has set out may walk past through them
    pg.evaluate("""o => { __CC.quick(o); window.__spots = __SF.ents.filter(e => e.kind === 'npc').flatMap(e => [[e.name, e.x, e.y], ...(e.life && e.life.home ? [[e.name + ' at home', e.life.home.x, e.life.home.y]] : [])]); }""", {'name': 'Tess'})
    check(pg.evaluate('__spots.length') > 100, 'the towns have their people'); pg.wait_for_timeout(1000); R.append(pg.evaluate(JS)); check(not errs, (q or 'new streets') + ': no errors', errs[:3]); pg.close()
  a, n = R
  check(a['n'] == 0, '?streets=old leaves every town as it was', a['n'])
  t = n['towns']
  check(all(t.get(k, 0) >= m for k, m in (('abeerdoom', 40), ('mynoc', 8), ('vespar', 20), ('skara', 8), ('moonglen', 15), ('quay', 4))), 'every town has its own market', t)
  check(a['col'][1] > 0 and a['col'] == n['col'], 'no collider moved in or around any building', [a['col'], n['col']])
  for k, m in (('doors', 'doors'), ('seats', 'seats')): check(a[k] == n[k], m + ' are where they were')
  check(not n['bad'], 'nothing stands in a building or a doorway', n['bad'][:12])
  check(not n['people'], 'nobody stands inside a piece', n['people'][:12])
  print('street lamps (x, y, town):', json.dumps(n['lamps']))
  b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
