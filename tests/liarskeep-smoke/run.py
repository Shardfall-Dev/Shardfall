# Liar's Keep (src/liarskeep.js) in the built game (Playwright + Chrome): the tier-2 dungeon, a ruined tower of illusions.
# Checks: the keep's door is open (a stair, no "sealed" message) and its minimap badge lights up, stairs go door → level 1 → 2 → 3 and
# back up with no loading screen, every hall, stair and rock face can be walked to, the vaults are shut until a lever opens their false
# wall (and a lever inside means nobody is shut in), creatures get harder with depth and are only existing ones, the False King waits in
# the throne hall and splits into fading reflections at half his life, mimic chests bite (Detecting Hidden warns first) and come back,
# every rock face rolls from its level's table (better ore deeper, no valorite), and nothing throws.
# usage: python3 tests/liarskeep-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.142.html')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1

BFS = """(st) => { const S = __SF, seen = new Set([st + '']), q = [st];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (seen.has(k)) continue; seen.add(k); if (S.BLK[S.tAt(nx, ny)]) continue; q.push([nx, ny]); } }
  return seen; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  J("() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; }")
  J("() => { window.__lkBFS = " + BFS + "; }")

  # 1. layout: three levels in sealed pockets, halls, stairs, the throne hall, the vaults
  r = J("""() => { const S = __SF, K = S.LK, z = ['lk1', 'lk2', 'lk3'];
    const lv = z.map(k => { const o = K.rooms[k][0], L = S.levelOf(o.cx, o.cy); return L && [L.dg, L.zone, L.grade, S.zoneAt(o.cx, o.cy)]; });
    const sp = S.SPAWNS.filter(s => s.dg === 'liarskeep');
    return { lv, rooms: z.map(k => K.rooms[k].length), veins: z.map(k => K.veins[k].length), boss: K.rooms.lk3.filter(o => o.boss).length,
      king: sp.filter(s => s.type === 'false_king').map(s => [s.boss, S.levelOf(Math.floor(s.x), Math.floor(s.y)).zone]), vaults: z.map(k => !!K.vaults[k]),
      levers: K.levers.length, mouth: S.tAt(K.stairs.mouth[0], K.stairs.mouth[1]) === S.T.SD, stairs: S.STAIRS.filter(s => s.dg === 'liarskeep').length,
      regions: [...new Set(sp.map(s => s.region))].sort(), apart: S.LEVELS.filter(L => L.dg === 'liarskeep').every(L => S.LEVELS.every(M => M === L || Math.abs(M.x0 - L.x0) >= 90 || Math.abs(M.y0 - L.y0) >= 90)) }; }""")
  check([x and x[:3] for x in r['lv']] == [['liarskeep', 'lk1', 1], ['liarskeep', 'lk2', 2], ['liarskeep', 'lk3', 2]] and [x[3] for x in r['lv']] == ['lk1', 'lk2', 'lk3'], "three Liar's Keep levels with their zones and mining grades", r['lv'])
  check(r['apart'], 'the levels do not overlap any other dungeon pocket', r)
  check(all(n >= 7 for n in r['rooms']) and r['boss'] == 1 and r['king'] == [[True, 'lk3']], f"halls {r['rooms']}, one throne hall, the False King spawns there", r)
  check(r['veins'][0] < r['veins'][1] < r['veins'][2], f"more rock faces deeper: {r['veins']}", r['veins'])
  check(r['vaults'] == [False, True, True] and r['levers'] == 4, 'a vault behind a false wall on levels 2 and 3, two levers each', r)
  check(r['mouth'] and r['stairs'] == 6, "the keep's door is a stair, six stair links", r)
  check(r['regions'] == ['dungeon:lk1', 'dungeon:lk2', 'dungeon:lk3'], 'creatures belong to one ecosystem region per level', r['regions'])

  # 2. every hall (but the vault), the next stair and every rock face can be reached on foot; the vault cannot, until a lever is thrown
  r = J("""() => { const S = __SF, K = S.LK, out = {};
    for (const [z, st, goal] of [['lk1', K.stairs.e1, K.stairs.d1], ['lk2', K.stairs.u2, K.stairs.d2], ['lk3', K.stairs.u3, null]]) {
      const seen = __lkBFS(st), R = K.rooms[z], walk = (x, y) => seen.has(x + ',' + y) && !S.BLK[S.tAt(x, y)], v = K.vaults[z];
      out[z] = { rooms: R.filter(o => walk(o.cx, o.cy) || walk(o.cx + 1, o.cy + 1)).length + '/' + R.length, goal: goal ? walk(goal[0], goal[1] + 1) : true,
        veins: K.veins[z].filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walk(x + dx, y + dy))).length + '/' + K.veins[z].length,
        vault: v ? walk(v.cx, v.cy) : null, lever: K.levers.filter(l => l.zone === z).map(l => walk(Math.floor(l.x), Math.floor(l.y))) }; }
    return out; }""")
  ok = all(v['rooms'].split('/')[0] == v['rooms'].split('/')[1] and v['veins'].split('/')[0] == v['veins'].split('/')[1] and v['goal'] for v in r.values())
  check(ok, 'every hall, the next stair and every rock face can be reached', r)
  check(r['lk2']['vault'] is False and r['lk3']['vault'] is False and r['lk2']['lever'] == [True, False], 'the vaults are shut: the outer lever can be reached, the inner one cannot', r)
  r = J("""() => { const S = __SF, K = S.LK, P = S.P, out = {};
    for (const [z, st] of [['lk2', K.stairs.u2], ['lk3', K.stairs.u3]]) { const v = K.vaults[z], l = K.levers.find(q => q.zone === z); P.x = l.x; P.y = l.y + .9;
      const a = S.lkInteract(), again = S.lkInteract(), seen = __lkBFS(st); out[z] = { a, again, open: !!K.open[z], vault: seen.has(v.cx + ',' + v.cy), wall: S.tAt(v.wall[0], v.wall[1]) === S.T.CF }; }
    return out; }""")
  check(all(v['a'] and v['open'] and v['vault'] and v['wall'] for v in r.values()), 'throwing the lever opens the false wall: the vault can be walked into', r)

  # 3. the stairs: door → 1 → 2 → 3 and back up, instantly, with the fade and the zone name; the door no longer answers "sealed"
  r = J("""() => { const S = __SF, K = S.LK, P = S.P, at = () => S.zoneAt(Math.floor(P.x), Math.floor(P.y)), out = [];
    const go = s => { P.x = s[0] + .5; P.y = s[1] + .5; P.stairCd = 0; S.update(.05); out.push(at()); };
    go(K.stairs.mouth); const fade = P.stairT !== undefined; go(K.stairs.d1); go(K.stairs.d2); go(K.stairs.u3); go(K.stairs.u2); go(K.stairs.e1);
    return { out, fade, name: S.ZONE_NAME ? S.ZONE_NAME.lk3 : null }; }""")
  check(r['out'] == ['lk1', 'lk2', 'lk3', 'lk2', 'lk1', 'site_liarskeep'] and r['fade'], "stairs: the keep's door → gatehall → mirror stair → throne of lies, and back up to the door", r)
  r = J("""() => { const S = __SF, K = S.LK, P = S.P; P.x = K.stairs.mouth[0] + .5; P.y = K.stairs.mouth[1] + 2.2; P.stairCd = 1e9; const can = S.frontierCanInteract();
    const g = S.FRONT.sites.find(o => o.id === 'wyrmhold'); P.x = g.x + .5; P.y = g.y + .5; const other = S.frontierCanInteract();
    const badge = dungeonList().filter(d => /Liar/.test(d.n)).map(d => d.open); return { can, other, badge }; }""")
  check(r['can'] is False and r['other'] is False, 'the door no longer answers "sealed" (and no mouth does: Wyrmhold, the last, is open too)', r)
  check(r['badge'] == [True], "the map badge for Liar's Keep shows it open", r)

  # 4. difficulty rises with depth; only existing creatures (the mimic and the King's reflections are made from a chest and the mummy)
  r = J("""() => { const S = __SF, out = {}; for (const z of ['lk1', 'lk2', 'lk3']) { const sp = S.SPAWNS.filter(s => s.region === 'dungeon:' + z && !s.boss); const d = sp.map(s => S.MON[s.type].diff * s.max);
      out[z] = { mean: d.reduce((a, b) => a + b, 0) / sp.reduce((a, s) => a + s.max, 0), types: [...new Set(sp.map(s => s.type))].sort() }; } return out; }""")
  check(r['lk1']['mean'] < r['lk2']['mean'] < r['lk3']['mean'], 'creatures get harder with depth: ' + ', '.join(f"{z} {v['mean']:.1f}" for z, v in r.items()), r)
  allowed = ('skeleton', 'ratman', 'zombie', 'mummy', 'ghoul', 'skeletal_mage', 'wraith', 'skeletal_knight')
  check(all(t in allowed for v in r.values() for t in v['types']), 'only existing creatures (skeletons, zombies, ratmen, mummies, ghouls, skeletal mages and knights, wraiths)', r)

  # 5. the False King: a boss mummy in gold, between the Bellkeeper and the Hollow Mother; he splits at half his life, the reflections fade
  pg.wait_for_timeout(300)
  r = J("""() => { const S = __SF, K = S.LK, P = S.P, d = S.MON.false_king, b = K.rooms.lk3.find(o => o.boss); P.x = b.cx + .5; P.y = b.cy + 5.5; const m = S.spawnMon('false_king', 0, -4);
    const out = { boss: !!d.boss, hp: d.hp, bell: S.MON.bellkeeper.hp, mother: S.MON.hollow_mother.hp, big: d.h > S.MON.mummy.h, art: S.BALIAS.false_king, vari: d.bsVari, m: !!m };
    m.hp = m.max * .45; S.lkTick(); const refl = S.ents.filter(e => e.type === 'kings_reflection' && !e.gone); out.refl = refl.length; S.lkTick(); out.refl2 = S.ents.filter(e => e.type === 'kings_reflection' && !e.gone).length;
    for (const e of refl) e.lkFade = 1; S.lkTick(); out.left = S.ents.filter(e => e.type === 'kings_reflection' && !e.gone).length; out.loot = Object.keys(S.MON.kings_reflection.loot).length; S.rmEnt(m); return out; }""")
  check(r['boss'] and r['bell'] < r['hp'] < r['mother'] and r['big'] and r['m'], f"the False King is a big boss mummy ({r['hp']} hp, between {r['bell']} and {r['mother']})", r)
  check(r['art'] == 'mummy' and r['vari'] == 1, 'his art is the mummy sheet, painted gold', r)
  check(r['refl'] == 2 and r['refl2'] == 2 and r['left'] == 0 and r['loot'] == 0, 'at half his life two reflections step out (once), carry nothing and fade', r)

  # 6. mimic chests: Detecting Hidden warns, interacting wakes it, a slain mimic's chest comes back later
  r = J("""() => { const S = __SF, K = S.LK, P = S.P, M = K.mimics[0], c = M.c; P.x = c.x + .5; P.y = c.y + 1.5; const was = S.CHESTS.get(c.y * S.GW + c.x) === c;
    c.trapSeen = true; const warn = S.lkInteract(), still = S.CHESTS.get(c.y * S.GW + c.x) === c; const wake = S.lkInteract(), gone = !S.CHESTS.get(c.y * S.GW + c.x);
    const m = M.m, out = { was, warn, still, wake, gone, mon: m && m.type, hp: m && m.hp, target: m && m.target === P, art: S.MON.mimic.art };
    S.rmEnt(m); m.gone = true; M.back = 1; S.lkTick(); out.near = !!S.CHESTS.get(c.y * S.GW + c.x); P.x = c.x + 20.5; P.y = c.y + .5; S.lkTick(); out.back = S.CHESTS.get(c.y * S.GW + c.x) === c && S.tAt(c.x, c.y) === S.T.CH && c.mimic === 1;
    out.counts = ['lk1', 'lk2', 'lk3'].map(z => K.mimics.filter(q => q.zone === z).length); return out; }""")
  check(r['was'] and r['warn'] and r['still'], 'a mimic chest found by Detecting Hidden warns before it wakes', r)
  check(r['wake'] and r['gone'] and r['mon'] == 'mimic' and r['target'], 'opening a mimic chest wakes the mimic, which goes for you', r)
  check(not r['near'] and r['back'], 'a slain mimic\'s chest comes back, but not while you stand beside it', r)
  check(r['counts'] == [0, 2, 2], 'mimics only below the gatehall: two on the mirror stair, two on the throne level', r['counts'])

  # 7. screenshots (optional): the gatehall, the mirror stair's vault, the throne hall with the King, a mimic awake
  if shots:
    os.makedirs(shots, exist_ok=True)
    for dev, vp in [('desktop', {'width': 1280, 'height': 720}), ('phone', {'width': 844, 'height': 390})]:
      pg.set_viewport_size(vp)
      for name, js in [
        ('gatehall', "() => { const S = __SF, o = S.LK.rooms.lk1[2]; S.P.x = o.cx + .5; S.P.y = o.cy + .5; }"),
        ('mirror_stair_vault', "() => { const S = __SF, v = S.LK.vaults.lk2; S.P.x = v.wall[0] + .5; S.P.y = v.wall[1] + 1.5; }"),
        ('throne_of_lies', "() => { const S = __SF, b = S.LK.rooms.lk3.find(o => o.boss); S.P.x = b.cx + .5; S.P.y = b.y + 9.5; let m = S.ents.find(e => e.type === 'false_king' && !e.gone); if (!m) m = S.spawnMon('false_king', 0, -3); m.x = b.cx + .5; m.y = b.y + 6.5; m.pacified = 1e12; }"),
        ('mimic', "() => { const S = __SF, M = S.LK.mimics[1], c = M.c; if (S.CHESTS.get(c.y * S.GW + c.x) === c) { S.P.x = c.x + .5; S.P.y = c.y + 1.5; S.lkSpring(M); } const m = M.m; S.P.x = c.x + 3.5; S.P.y = c.y + .5; if (m) { m.x = c.x + 1.5; m.y = c.y + .5; m.pacified = 1e12; m.target = null; m.state = 'idle'; m.speed = 1; } }"),
        ('keep_door', "() => { const S = __SF, K = S.LK; S.P.x = K.stairs.mouth[0] + .5; S.P.y = K.stairs.mouth[1] + 3.5; S.P.stairCd = 1e9; }")]:
        J(js); J("() => { __SF.P.stairCd = 1e9; }"); pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(shots, f'{name}_{dev}.png'))

  # 8. ore: each level rolls from its own table; better ore deeper; no valorite; a real stroke at Mining 100 gives coloured ore
  r = J("""() => { const S = __SF, K = S.LK, R = S.SF.METALS.map(m => m[0]), out = {};
    for (const z of ['lk1', 'lk2', 'lk3']) { const [x, y] = K.veins[z][0]; let s = 0, n = 0, val = 0; for (let i = 0; i < 2000; i++) { S.RES.delete(y * S.GW + x); const o = S.nodeStock(x, y); s += R.indexOf(o.spec); n++; if (o.spec === 'valorite') val++; } out[z] = { rank: s / n, val, max: S.nodeStock(x, y).max }; }
    return out; }""")
  check(r['lk1']['rank'] < r['lk2']['rank'] < r['lk3']['rank'], 'better ore deeper (mean metal rank ' + ', '.join(f"{z} {v['rank']:.2f}" for z, v in r.items()) + ')', r)
  check(all(v['val'] == 0 for v in r.values()), "no valorite anywhere in Liar's Keep", r)
  r = J("""() => { const S = __SF, P = S.P, [x, y] = S.LK.veins.lk3[0]; P.skills.mining.v = 1000; S.SF.addItem(P.pack, S.SF.newItem('pickaxe', 1), { slots: 99, kg: 999 }); P.x = x + .5; P.y = y + 1.5;
    S.RES.delete(y * S.GW + x); const st = S.nodeStock(x, y); st.spec = 'bronze'; for (let i = 0; i < 30; i++) S.finishStroke({ kind: 'node', skill: 'mining', x, y, name: 'rock face' });
    return { ore: P.pack.items.filter(i => /^ore/.test(i.id)).map(i => [i.id, i.qty]) }; }""")
  check(any(i[0] == 'ore_bronze' for i in r['ore']), 'a bronze face at Mining 100 yields bronze ore', r)

  pg.wait_for_timeout(300)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
