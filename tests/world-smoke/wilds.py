# The living wilds (v0.94, src/wilds.js) in the built game (Playwright + Chrome): every wild cell beyond the starter slice gets
# more wildlife and hostile groups by distance from town, the wandering dead only at night, highwaymen by the roads and wild camps;
# no older spawner moves (same keys with ?wilds=off), nothing spawns on town ground, and the world still runs. Since the starter
# grounds (2026-12-03): only starter-fair creatures near Abeerdoom's gates, singles further out, catchable prey.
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
  # starter grounds (owner, 2026-12-03): outside Abeerdoom's gates only starter-fair creatures within 230 m, singles to 350 m,
  # critter posts by every gate; the moved posts keep their old keys at cap 0
  st = pg.evaluate("""() => { const S = __SF, W = S.WILDS.starter, G = ['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k]);
    const nd = s => Math.min(...G.map(g => Math.hypot(s.x - g[0], s.y - g[1]))), fair = new Set(W.fair), on = s => s.max > 0 || (s.nightMax || 0) > 0;
    const wild = S.SPAWNS.filter(s => on(s) && s.region && s.region.startsWith('wild:'));
    const unfair = wild.filter(s => nd(s) < W.safe && !fair.has(s.type)).map(s => s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y));
    const packs = wild.filter(s => nd(s) < W.soft && !fair.has(s.type) && (s.pack || 1) > 1).map(s => s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y));
    const posts = G.map(g => S.SPAWNS.filter(s => s.starter && on(s) && Math.hypot(s.x - g[0], s.y - g[1]) < 130).length);
    const off = S.SPAWNS.filter(s => s.starterMoved && !on(s)).length, moved = S.SPAWNS.filter(s => s.movedFrom).length;
    const hostileOut = S.SPAWNS.filter(s => s.movedFrom && on(s) && nd(s) >= W.safe).length;
    return { safe: W.safe, soft: W.soft, unfair, packs, posts, off, moved, hostileOut, types: [...new Set(S.SPAWNS.filter(s => s.starter).map(s => s.type))] } }""")
  check(not st['unfair'], 'within %d m of an Abeerdoom gate only starter-fair creatures have posts' % st['safe'], st['unfair'])
  check(not st['packs'], 'out to %d m the hostile packs come one at a time' % st['soft'], st['packs'])
  check(min(st['posts']) >= 4 and {'hare', 'rat', 'deer'} <= set(st['types']), 'critter posts by every gate: %s (%s)' % (st['posts'], ','.join(st['types'])), st)
  check(st['moved'] >= 10 and st['off'] >= st['moved'] and st['hostileOut'] == st['moved'], '%d hostile posts moved past the ring; the old ones keep their keys at cap 0' % st['moved'], st)
  # prey flight: a hare bolts from the player in a burst under a run, then tires below a walk, and does not bolt again at once
  pf = pg.evaluate("""() => { const S = __SF, P = S.P, g = S.AB_PLAN.anchors.gate_east, x = g[0] + 30.5, y = g[1] + .5; P.x = x; P.y = y; S.WS.clock.setHour(S.GT, 10);
    for (const e of S.ents) if (e.kind === 'mon' && Math.hypot(e.x - x, e.y - y) < 40) S.rmEnt(e);
    const d = S.MON.hare, h = S.addEnt({ kind: 'mon', type: 'hare', name: d.n, x: x + 4, y, hp: d.hp, max: d.hp, state: 'flee', threat: P, fleeUntil: S.GT + 30, home: { x: x + 4, y }, sect: 0 });
    /* only frames in which the hare still flees from you count: the living world may hand it another threat mid-frame (an NPC or a
       traveller on the east road, ecology.js ecoThink / ecoCall), and prey bolting from those may run at full speed (game.js flee) */
    let other = 0; const run = (sec, f) => { const out = []; for (let t = 0; t < sec; t += .05) { const x0 = h.x, y0 = h.y; h.fleeUntil = S.GT + 30; h.state = 'flee'; h.threat = P; S.update(.05); if (h.threat !== P) { other++; continue; } if (f) out.push(Math.hypot(h.x - x0, h.y - y0) / .05); } return out; };
    const burst = run(1.8, 1), tired = run(3, 1).slice(10), max = a => Math.max(...a);
    const fx = () => { P.x = h.x - 3; P.y = h.y; }; fx(); const tired2 = run(1, 1); fx(); h.fleeT0 = 0; const again = run(1.5, 1); const moved = again.some(v => v > .5);
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length;   // mean speed: a creature that sidesteps a tree takes two short steps in one frame
    return { burst: max(burst), tired: Math.max(mean(tired), mean(tired2)), again: mean(again), moved, walk: SF.WALK * SF.MOVE_SCALE, sprint: SF.SPRINT * SF.MOVE_SCALE, hare: d.speed, other, frames: burst.length } }""")
  check(pf['frames'] >= 20, 'the hare flees from you for most of its burst (%d frames; %d frames it fled something else)' % (pf['frames'], pf['other']), pf)
  check(pf['burst'] > pf['walk'] * .95 and pf['burst'] < pf['sprint'], 'a startled hare bolts at %.1f m/s: faster than a walk, slower than a run (%.1f)' % (pf['burst'], pf['sprint']), pf)
  check(pf['tired'] < pf['walk'], 'then tires to %.1f m/s, under a walk (%.1f): a fleeing critter can be chased down' % (pf['tired'], pf['walk']), pf)
  check(pf['moved'] and pf['again'] < pf['walk'], 'scared again at once it has no second burst (%.1f m/s)' % pf['again'], pf)
  # save and reload keeps the creatures on their spawners
  s = pg.evaluate("() => { __SF.save(); return __SF.ents.filter(e => e.kind === 'mon' && !e.gone && e.sp && e.sp.wilds).length }")
  pg.reload(); pg.wait_for_timeout(400); pg.evaluate("() => { const b = [...document.querySelectorAll('button')].find(x => /continue/i.test(x.textContent)); if (b) b.click(); }"); pg.wait_for_timeout(800)
  s2 = pg.evaluate("() => __SF.P ? __SF.ents.filter(e => e.kind === 'mon' && !e.gone && e.sp && e.sp.wilds).length : -1")
  check(s2 >= s * .9, 'after save and reload the wilds keep their creatures (%d → %d)' % (s, s2))
  check(not errs and not eo, 'no page errors', errs + eo)
  b.close()
print('ALL PASS' if not fails else '%d FAILED' % fails); sys.exit(1 if fails else 0)
