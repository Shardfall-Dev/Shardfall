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
    const hostileOut = S.SPAWNS.filter(s => s.movedFrom && (on(s) && nd(s) >= W.safe || s.bandMoved)).length;   // or moved on again to the outer fields (wildsBand)
    return { safe: W.safe, soft: W.soft, unfair, packs, posts, off, moved, hostileOut, types: [...new Set(S.SPAWNS.filter(s => s.starter).map(s => s.type))] } }""")
  check(not st['unfair'], 'within %d m of an Abeerdoom gate only starter-fair creatures have posts' % st['safe'], st['unfair'])
  check(not st['packs'], 'out to %d m the hostile packs come one at a time' % st['soft'], st['packs'])
  check(min(st['posts']) >= 4 and {'hare', 'rat', 'deer'} <= set(st['types']), 'critter posts by every gate: %s (%s)' % (st['posts'], ','.join(st['types'])), st)
  check(st['moved'] >= 10 and st['off'] >= st['moved'] and st['hostileOut'] == st['moved'], '%d hostile posts moved past the ring (some on to the outer fields); the old ones keep their keys at cap 0' % st['moved'], st)
  # the first footpads (2026-12-25): two posts by every gate, near, off the roads, one at a time; and a footpad stands and fights a newcomer
  ff = pg.evaluate("""() => { const S = __SF, P = S.P, F = S.WILDS.first, G = ['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k]), sp = S.SPAWNS.filter(s => s.first), nd = s => G.map(g => Math.hypot(s.x - g[0], s.y - g[1]));
    const road = s => { for (let b = -10; b <= 10; b++) for (let a = -10; a <= 10; a++) if (Math.hypot(a, b) <= 10 && S.tAt(Math.floor(s.x) + a, Math.floor(s.y) + b) === S.T.RD) return true; return false; };
    const o = { by: G.map((g, i) => sp.filter(s => { const d = nd(s); return d[i] === Math.min(...d) && d[i] >= F.min - 1 && d[i] <= F.max + 1; }).length), type: sp.every(s => s.type === 'footpad' && s.pack === 1 && s.max === 2), road: sp.filter(road).length };
    const s = sp[0], d = S.MON.footpad; P.x = s.x; P.y = s.y; for (const e of S.ents) if (e.kind === 'mon' && Math.hypot(e.x - s.x, e.y - s.y) < 40) S.rmEnt(e);
    const hp = P.hp, m = S.addEnt({ kind: 'mon', type: 'footpad', name: d.n, x: s.x + 1, y: s.y, hp: 8, max: d.hp, state: 'idle', home: { x: s.x + 1, y: s.y }, sect: 0 }); o.ran = 0; o.fought = 0;
    for (let i = 0; i < 100; i++) { P.hp = hp; S.update(.05); if (m.state === 'flee') o.ran++; if (m.target === P) o.fought++; } S.rmEnt(m); P.hp = hp; return o; }""")
  check(ff['by'] == [2, 2, 2] and ff['type'] and not ff['road'], 'two footpad posts by every gate of Abeerdoom, one man at a time, off the roads', ff)
  check(ff['ran'] == 0 and ff['fought'] > 50, 'a footpad stands and fights a newcomer, even badly hurt', ff)
  # spread and ramp (2026-12-12): nothing stronger than diff 65 at a town wall (cemeteries and named camps keep their places), no
  # empty stretch of wild land, a strong post in every deep wild cell; the moved posts keep their keys at cap 0
  sp = pg.evaluate("""() => { const S = __SF, X = S.WILDS.spread, td = X.td, on = s => s.max > 0 || (s.nightMax || 0) > 0, k = s => s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y);
    const hostile = t => { const p = S.ecoP(t); return p.temper !== 'timid' && p.temper !== 'passive'; }, diff = t => S.MON[t].diff || 0;
    const wall = S.SPAWNS.filter(s => on(s) && !s.camp && !s.cem && !s.boss && s.region && s.region.startsWith('wild:') && hostile(s.type) && diff(s.type) > X.gentleDiff && td(s.x, s.y) < X.gentle - 8).map(k);
    const posts = S.SPAWNS.filter(s => s.max > 0 && hostile(s.type) && diff(s.type) > X.critter && !S.levelAt(Math.floor(s.x), Math.floor(s.y)));
    const G = ['gate_east', 'gate_west', 'gate_north'].map(g => S.AB_PLAN.anchors[g]), safe = S.WILDS.starter.safe; let open = 0, far = 0; const worst = [];
    for (let y = 6; y < S.GH; y += 12) for (let x = 6; x < S.GW; x += 12) { if ((x < 600 && y < 600) || S.levelAt(x, y) || S.protAt(x, y)) continue; const t = S.tAt(x, y); if (t !== S.T.G && t !== S.T.DI) continue;
      if (Math.min(...G.map(g => Math.hypot(x - g[0], y - g[1]))) < safe || !S.canStand({ kind: 'mon' }, x + .5, y + .5)) continue; open++;
      let d = 1e9; for (const p of posts) d = Math.min(d, Math.hypot(p.x - x, p.y - y)); if (d > X.gap + 25) { far++; if (worst.length < 8) worst.push([x, y, Math.round(d)]); } }
    const strong = new Set(S.SPAWNS.filter(s => on(s) && hostile(s.type) && diff(s.type) > X.gentleDiff && s.region).map(s => s.region));
    const deep = [...S.ECOS.regions.values()].filter(r => r.id.startsWith('wild:') && !(r.x < 600 && r.y < 600) && td(r.x, r.y) >= X.deep + 20);
    const capped = S.SPAWNS.filter(s => s.ringMoved), keys = new Set(S.SPAWNS.map(s => s.key));
    return { X: { moved: X.moved, filled: X.filled, deep: X.deepAdded, ms: X.ms }, wall, open, far, worst, deepN: deep.length, deepBare: deep.filter(r => !strong.has(r.id)).map(r => r.id),
      capped: capped.length, cappedOn: capped.filter(on).length, cappedKeyed: capped.filter(s => keys.has(s.key)).length, from: S.SPAWNS.filter(s => s.ringFrom && on(s)).length } }""")
  check(not sp['wall'], 'nothing stronger than diff 65 within %d m of town ground (cemeteries and named camps aside)' % 130, sp['wall'])
  check(sp['capped'] >= 5 and sp['cappedOn'] == 0 and sp['cappedKeyed'] == sp['capped'] and sp['from'] >= sp['capped'] - 2, '%d strong posts moved off the town walls; the old ones keep their keys at cap 0' % sp['capped'], sp)
  check(sp['far'] <= sp['open'] * .005, 'no empty stretch: %d of %d open wild points lie more than %d m from a hostile post' % (sp['far'], sp['open'], 110), sp['worst'])
  check(sp['deepN'] >= 5 and not sp['deepBare'], 'every one of %d deep wild cells holds a strong post' % sp['deepN'], sp['deepBare'])
  check(sp['X']['ms'] < 120, 'the spread pass costs %d ms at boot (%s)' % (sp['X']['ms'], json.dumps(sp['X'])), sp['X'])
  # the outer fields (owner, 2026-12-13): between the starter grounds' safe ring and WILDS_BAND.bridge only bridge creatures (difficulty
  # 25-50) and footpads; the hounds and bandits that stood there moved out (old keys at cap 0); footpad camps round every gate; the
  # band has no stretch far from a bridge post; and a footpad leaves a worn piece of starter leather about one time in three
  bd = pg.evaluate("""() => { const S = __SF, B = S.WILDS.band, ST = S.WILDS.starter, G = ['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k]);
    const nd = (x, y) => Math.min(...G.map(g => Math.hypot(x - g[0], y - g[1]))), on = s => s.max > 0 || (s.nightMax || 0) > 0, k = s => s.type + '@' + Math.round(s.x) + ',' + Math.round(s.y);
    const hostile = t => { const p = S.ecoP(t); return p.temper !== 'timid' && p.temper !== 'passive'; }, diff = t => S.MON[t].diff || 0;
    const wild = S.SPAWNS.filter(s => on(s) && !s.cem && !s.camp && s.region && s.region.startsWith('wild:') && !S.levelAt(Math.floor(s.x), Math.floor(s.y)));
    const strongInner = wild.filter(s => hostile(s.type) && diff(s.type) > B.hi && nd(s.x, s.y) >= ST.safe && nd(s.x, s.y) < B.bridge - 20).map(k);
    const bridge = wild.filter(s => s.max > 0 && hostile(s.type) && diff(s.type) >= B.lo && diff(s.type) <= B.hi && nd(s.x, s.y) >= ST.safe - 30 && nd(s.x, s.y) <= ST.soft + 30);
    const types = [...new Set(bridge.filter(s => nd(s.x, s.y) >= ST.safe).map(s => s.type))];
    const capped = S.SPAWNS.filter(s => s.bandMoved), keys = new Set(S.SPAWNS.map(s => s.key));
    let open = 0, far = 0; const worst = [];
    for (let y = 3; y < S.GH; y += 9) for (let x = 3; x < S.GW; x += 9) { const d = nd(x, y); if (d < ST.safe + 10 || d > ST.soft - 10 || (x < 600 && y < 600) || S.levelAt(x, y) || S.protAt(x, y)) continue;
      const t = S.tAt(x, y); if (t !== S.T.G && t !== S.T.DI || !S.canStand({ kind: 'mon' }, x + .5, y + .5)) continue; open++;
      let m = 1e9; for (const p of bridge) m = Math.min(m, Math.hypot(p.x - x, p.y - y)); if (m > B.gap + 25) { far++; if (worst.length < 6) worst.push([x, y, Math.round(m)]); } }
    // the drop, offline: kill footpads where they stand and count the starter pieces on the bodies
    const P = S.P, d = S.MON.footpad, ids = new Set(S.SF.STARTER_KIT.pieces.map(p => p[0])); let kit = 0, worn = 0, n = 300;
    for (let i = 0; i < n; i++) { const m = S.addEnt({ kind: 'mon', type: 'footpad', name: d.n, x: P.x + 3, y: P.y, hp: d.hp, max: d.hp, state: 'idle', home: { x: P.x + 3, y: P.y }, sect: 0 });
      S.killMon(m, P); const c = S.ents.find(e => e.kind === 'corpse' && e.mon === 'footpad' && !e.gone && !e._seen); if (!c) continue; c._seen = 1;
      const g = c.cont.items.filter(it => ids.has(it.id)); if (g.length) { kit++; if (g.every(it => it.cond < it.omax)) worn++; } S.rmEnt(c); }
    return { B: { moved: B.moved, camped: B.camped, road: B.road, filled: B.filled, ms: B.ms }, camps: B.campList.map(c => c.gate), strongInner, types, nBridge: bridge.length,
      capped: capped.length, cappedOn: capped.filter(on).length, cappedKeyed: capped.filter(s => keys.has(s.key)).length, from: S.SPAWNS.filter(s => s.bandFrom && on(s)).length,
      open, far, worst, kit, worn, n, footpadDiff: d.diff, kitChance: d.kit } }""")
  check(not bd['strongInner'], 'the inner fields (%d-%d m from a gate) hold no creature stronger than diff 50' % (230, 265), bd['strongInner'])
  check(bd['capped'] >= 5 and bd['cappedOn'] == 0 and bd['cappedKeyed'] == bd['capped'] and bd['from'] >= bd['capped'] - 1, '%d stronger posts moved to the outer fields; the old ones keep their keys at cap 0' % bd['capped'], bd)
  check(sorted(set(bd['camps'])) == [0, 1, 2] and 'footpad' in bd['types'] and len(bd['types']) >= 3, 'bridge creatures in the band (%s), footpad camps by every gate (%s)' % (','.join(bd['types']), bd['camps']), bd)
  check(bd['far'] <= bd['open'] * .02, 'the band has no empty stretch: %d of %d open points lie more than %d m from a bridge post' % (bd['far'], bd['open'], 80), bd['worst'])
  check(25 < bd['footpadDiff'] < 50 and bd['kitChance'] == .35, 'the footpad is a bridge creature (diff %d) carrying the starter kit' % bd['footpadDiff'], bd)
  check(bd['n'] * .25 < bd['kit'] < bd['n'] * .45 and bd['worn'] == bd['kit'], 'a footpad leaves a worn starter piece %d times in %d' % (bd['kit'], bd['n']), bd)
  check(bd['B']['ms'] < 120, 'the outer fields pass costs %d ms at boot (%s)' % (bd['B']['ms'], json.dumps(bd['B'])), bd['B'])
  # the tamers' herds (2026-12-27): quiet animals that teach Animal Taming near every town; none strong, none on town ground, bears off the starter grounds
  hd = pg.evaluate("""() => { const S = __SF, X = S.WILDS.herds, h = S.SPAWNS.filter(s => s.herd), G = ['gate_east', 'gate_west', 'gate_north'].map(k => S.AB_PLAN.anchors[k]), nd = s => Math.min(...G.map(g => Math.hypot(s.x - g[0], s.y - g[1])));
    return { n: h.length, placed: X.placed, ms: X.ms, types: [...new Set(h.map(s => s.type))].sort(), loud: h.filter(s => !['passive', 'timid'].includes(S.ecoP(s.type).temper)).length, town: h.filter(s => S.protAt(Math.floor(s.x), Math.floor(s.y))).length,
      gates: G.map(g => h.filter(s => Math.hypot(s.x - g[0], s.y - g[1]) <= X.max + 1).length), bears: h.filter(s => s.type === 'black_bear' && nd(s) < S.WILDS.starter.safe).length } }""")
  check(hd['n'] >= 45 and hd['n'] == hd['placed'] and hd['types'] == ['black_bear', 'great_hart', 'grey_wolf', 'horse', 'timber_wolf'], '%d herds of quiet animals to tame near the towns' % hd['n'], hd)
  check(min(hd['gates']) >= 5 and not hd['loud'] and not hd['town'] and not hd['bears'], 'five or more by every gate of Abeerdoom; none that starts a fight, none on town ground, no bear on the starter grounds', hd)
  check(hd['ms'] < 250, 'the herds cost %d ms at boot' % hd['ms'], hd)
  # a beast that goes for you only on sight can be tamed while it does; one you struck cannot (docs/design/TAMING_PACE.md)
  tm = pg.evaluate("""() => { const S = __SF, P = S.P, g = S.AB_PLAN.anchors.gate_east; P.x = g[0] + 30.5; P.y = g[1] + .5; P.hp = 1e4; P.skills.animaltaming.v = 1000; P.pets = [];
    for (const e of S.ents) if (e.kind === 'mon' && Math.hypot(e.x - P.x, e.y - P.y) < 60) S.rmEnt(e);
    const wolf = () => S.addEnt({ kind: 'mon', type: 'dire_wolf', name: 'dire wolf', x: P.x + 2, y: P.y, hp: 70, max: 70, state: 'chase', target: P, home: { x: P.x + 2, y: P.y }, sect: 0 });
    const go = m => { P.cdA = {}; P.task = null; S.tameStart(m); const on = !!P.task && P.task.kind === 'tame'; for (let i = 0; i < 85; i++) { P.hp = 1e4; S.update(.05); } return on; };
    const a = wolf(); a.lastHurt = S.GT; const struck = go(a); S.rmEnt(a); let tamed = false, on = true; for (let k = 0; k < 12 && !tamed; k++) { const b = wolf(); on = go(b) && on; tamed = b.kind === 'pet'; S.rmEnt(b); }
    return { struck, on, tamed }; }""")
  check(not tm['struck'] and tm['on'] and tm['tamed'], 'a dire wolf coming at you can be tamed, one you just struck cannot', tm)
  # prey flight: a hare bolts from the player in a burst under a run, then tires below a walk, and does not bolt again at once
  pf = pg.evaluate("""() => { const S = __SF, P = S.P, g = S.AB_PLAN.anchors.gate_east, x = g[0] + 30.5, y = g[1] + .5; P.x = x; P.y = y; S.WS.clock.setHour(S.GT, 10);
    for (const e of S.ents) if (e.kind === 'mon' && Math.hypot(e.x - x, e.y - y) < 40) S.rmEnt(e);
    const d = S.MON.hare, h = S.addEnt({ kind: 'mon', type: 'hare', name: d.n, x: x + 4, y, hp: d.hp, max: d.hp, state: 'flee', threat: P, fleeUntil: S.GT + 30, home: { x: x + 4, y }, sect: 0 });
    const run = (sec, f) => { const out = []; for (let t = 0; t < sec; t += .05) { const x0 = h.x, y0 = h.y; h.fleeUntil = S.GT + 30; h.state = 'flee'; h.threat = P; S.update(.05); if (f) out.push(Math.hypot(h.x - x0, h.y - y0) / .05); } return out; };
    const burst = run(1.8, 1), tired = run(3, 1).slice(10), max = a => Math.max(...a);
    const fx = () => { P.x = h.x - 3; P.y = h.y; }; fx(); const tired2 = run(1, 1); fx(); h.fleeT0 = 0; const again = run(1.5, 1); const moved = again.some(v => v > .5);
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length;   // mean speed: a creature that sidesteps a tree takes two short steps in one frame
    return { burst: mean(burst.slice(0, 20)), peak: max(burst), tired: Math.max(mean(tired), mean(tired2)), again: mean(again), moved, walk: SF.WALK * SF.MOVE_SCALE, sprint: SF.SPRINT * SF.MOVE_SCALE, hare: d.speed } }""")
  # the burst is the mean pace over its first second: one frame of another layer's full-speed step (a hare re-aiming, a sidestep) is not the burst, and a hare that held 5.8 m/s for a second would still fail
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
