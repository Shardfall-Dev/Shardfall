# Furnished homes, inns, shops and halls (src/homefurnish.js) in the built game, beside the same world with ?homes=old: the furniture is pictures only
# (every collider, stair, door, inn seat and upstairs bed is where it was), it stays inside its room, off the doorways and the stairs, nobody's
# place in the world is inside a piece, and houses differ from each other.
# usage: python3 tests/world-smoke/homes.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
JS = """() => { const S = __SF, o = {}, js = JSON.stringify, B = S.KBUILD.filter(b => !b.main);
  let h = 0, n = 0; for (const b of B) for (let y = b.y; y < b.y + b.h; y += .25) for (let x = b.x; x < b.x + b.w; x += .25) if (S.colBlocked(x + .1, y + .1, .18)) { h = (Math.imul(h, 31) + (y * 4 | 0) * 9973 + (x * 4 | 0)) >>> 0; n++; }
  o.col = [h, n]; o.up = js(S.STOREYS.map(s => [s.id, s.landing, s.foot0, S.storeyBeds(s).map(q => [q.x, q.y])])); o.doors = S.DOORS.length;
  o.seats = js([...S.ANN.seatMap.values()].map(s => [s.x, s.y, s.tx, s.ty]));
  const rooms = [...S.HOMEF.homes, ...S.HOMEF.inns, ...S.HOMEF.works], size = id => S.HOMEF_SIZE[id] || (/table/.test(id) ? /_x$/.test(id) ? [2, .8] : [.8, 2] : null);
  o.homes = S.HOMEF.homes.length; o.inns = S.HOMEF.inns.length; o.tiers = [0, 1, 2].map(t => S.HOMEF.homes.filter(q => q.tier === t).length);
  o.few = S.HOMEF.homes.filter(q => q.put.length < 2).map(q => q.B.id || q.B.x + ',' + q.B.y); o.kinds = new Set(S.HOMEF.homes.map(q => q.put.map(p => p[0]).join())).size;
  o.works = S.HOMEF.works.length; o.thin = S.HOMEF.works.filter(q => q.trade !== 'stable' && q.put.length < 3).map(q => [q.B.id || q.B.role, q.trade, q.put.length]); o.trades = new Set(S.HOMEF.works.map(q => q.trade)).size;
  o.bad = []; o.people = [];
  const spots = S.ents.filter(e => e.kind === 'npc').flatMap(e => [[e.name, e.x, e.y], ...(e.life && e.life.home ? [[e.name + ' at home', e.life.home.x, e.life.home.y]] : [])]);
  for (const q of rooms) { const b = q.B, id = b.id || b.x + ',' + b.y; for (const [k, x, y] of q.put) { const s = size(k); if (!s) continue; const r = [x - s[0] / 2, y - s[1] / 2, x + s[0] / 2, y + s[1] / 2];
      if (S.HOMEF_SIZE[k] && !(b.wings || []).length && (r[0] < b.x - .05 || r[1] < b.y - .05 || r[2] > b.x + b.w + .05 || r[3] > b.y + b.h + .05)) o.bad.push([id, k, 'outside']);
      for (const d of S.DOORS) { const m = d.axis === 'z' ? [d.x, d.y + .5] : [d.x + .5, d.y]; if (q.tier !== undefined && r[0] < m[0] + .6 && r[2] > m[0] - .6 && r[1] < m[1] + .6 && r[3] > m[1] - .6) o.bad.push([id, k, 'doorway']); }
      if (b.storey && b.storey.stair) for (const [tx, ty] of b.storey.stair.t) if (r[0] < tx + .95 && r[2] > tx + .05 && r[1] < ty + .95 && r[3] > ty + .05) o.bad.push([id, k, 'stair']);
      for (const [n, px, py] of spots) if (!/bench/.test(k) && px > r[0] && px < r[2] && py > r[1] && py < r[3]) o.people.push([n, id, k]); } }
  return o; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); R = []
  for q in ('?homes=old', ''):
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('file://' + f + q); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(1000); R.append(pg.evaluate(JS)); check(not errs, (q or 'new rooms') + ': no errors', errs[:3]); pg.close()
  a, n = R
  check(a['homes'] == 0 and a['inns'] == 0 and a['works'] == 0, '?homes=old leaves every room as it was', [a['homes'], a['inns'], a['works']])
  check(n['homes'] >= 60 and n['inns'] >= 8 and not n['few'], 'every home and inn is furnished', [n['homes'], n['inns'], n['few']])
  check(min(n['tiers']) >= 10 and n['kinds'] >= 30, 'poor, plain and rich houses, and they differ', [n['tiers'], n['kinds']])
  check(n['works'] >= 60 and n['trades'] >= 14 and not n['thin'], 'every shop, workshop, temple and castle room is furnished by its trade', [n['works'], n['trades'], n['thin']])
  check(a['col'][1] > 0 and a['col'] == n['col'], 'no collider moved inside any building', [a['col'], n['col']])
  for k, m in (('up', 'stairs and the beds upstairs'), ('doors', 'doors'), ('seats', 'the inn seats')): check(a[k] == n[k], m + ' are where they were')
  check(not n['bad'], 'the furniture stays in its room, off the doorways and the stairs', n['bad'][:12])
  check(not n['people'], 'nobody stands inside a piece', n['people'][:12])
  b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
