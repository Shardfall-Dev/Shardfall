# Gilt Maw (src/giltmaw.js) in the built game (Playwright + Chrome): the tier-4 dungeon, a treasury swallowed by a serpent nest.
# Checks: the cave mouth is open (a stair, no "sealed" message) and its minimap badge lights up, stairs go mouth → level 1 → 2 → 3 and
# back up with no loading screen, every hall, stair, rock face and hoard pile can be walked to, the levels sit in their own sea pockets,
# creatures get harder with depth (above Hollowdeep) and are only existing ones, the Gilded Wyrm waits in the hoard hall, is a gold-painted
# giant serpent above the Hollow Mother and calls a brood that slithers away, every chest is trapped, hoard piles pay gold, can wake a
# serpent and curse the greedy, every rock face rolls from its level's table (golden and agapite, better deeper), and nothing throws.
# usage: python3 tests/giltmaw-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.144.html')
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
  J("() => { window.__gmBFS = " + BFS + "; }")

  # 1. layout: three levels in their own sea pockets, halls, stairs, the hoard hall
  r = J("""() => { const S = __SF, K = S.GMW, z = ['gm1', 'gm2', 'gm3'];
    const lv = z.map(k => { const o = K.rooms[k][0], L = S.levelOf(o.cx, o.cy); return L && [L.dg, L.zone, L.grade, S.zoneAt(o.cx, o.cy)]; });
    const sp = S.SPAWNS.filter(s => s.dg === 'giltmaw'), Ls = S.LEVELS.filter(L => L.dg === 'giltmaw');
    return { lv, rooms: z.map(k => K.rooms[k].length), veins: z.map(k => K.veins[k].length), boss: K.rooms.gm3.filter(o => o.boss).length,
      wyrm: sp.filter(s => s.type === 'gilded_wyrm').map(s => [s.boss, S.levelOf(Math.floor(s.x), Math.floor(s.y)).zone]),
      mouth: S.tAt(K.stairs.mouth[0], K.stairs.mouth[1]) === S.T.SD, stairs: S.STAIRS.filter(s => s.dg === 'giltmaw').length,
      regions: [...new Set(sp.map(s => s.region))].sort(), inMap: Ls.every(L => L.x0 >= 0 && L.y0 >= 0 && L.x0 + 90 <= 2620 && L.y0 + 90 <= 1520),
      apart: Ls.every(L => S.LEVELS.every(M => M === L || Math.abs(M.x0 - L.x0) >= 90 || Math.abs(M.y0 - L.y0) >= 90)) }; }""")
  check([x and x[:3] for x in r['lv']] == [['giltmaw', 'gm1', 2], ['giltmaw', 'gm2', 3], ['giltmaw', 'gm3', 3]] and [x[3] for x in r['lv']] == ['gm1', 'gm2', 'gm3'], 'three Gilt Maw levels with their zones and mining grades', r['lv'])
  check(r['apart'] and r['inMap'], 'the levels sit inside the map and overlap no other dungeon pocket', r)
  check(all(n >= 7 for n in r['rooms']) and r['boss'] == 1 and r['wyrm'] == [[True, 'gm3']], f"halls {r['rooms']}, one hoard hall, the Gilded Wyrm spawns there", r)
  check(r['veins'][0] < r['veins'][1] < r['veins'][2], f"more rock faces deeper: {r['veins']}", r['veins'])
  check(r['mouth'] and r['stairs'] == 6, 'the cave mouth is a stair, six stair links', r)
  check(r['regions'] == ['dungeon:gm1', 'dungeon:gm2', 'dungeon:gm3'], 'creatures belong to one ecosystem region per level', r['regions'])

  # 2. every hall, the next stair, every rock face and every hoard pile can be reached on foot
  r = J("""() => { const S = __SF, K = S.GMW, out = {};
    for (const [z, st, goal] of [['gm1', K.stairs.e1, K.stairs.d1], ['gm2', K.stairs.u2, K.stairs.d2], ['gm3', K.stairs.u3, null]]) {
      const seen = __gmBFS(st), R = K.rooms[z], walk = (x, y) => seen.has(x + ',' + y) && !S.BLK[S.tAt(x, y)], near = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].some(([dx, dy]) => walk(x + dx, y + dy));
      out[z] = { rooms: R.filter(o => walk(o.cx, o.cy) || walk(o.cx + 1, o.cy + 1)).length + '/' + R.length, goal: goal ? walk(goal[0], goal[1] + 1) : true,
        veins: K.veins[z].filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walk(x + dx, y + dy))).length + '/' + K.veins[z].length,
        hoards: K.hoards.filter(h => h.zone === z && near(Math.floor(h.x), Math.floor(h.y) + 1)).length + '/' + K.hoards.filter(h => h.zone === z).length }; }
    return out; }""")
  ok = all(v[k].split('/')[0] == v[k].split('/')[1] for v in r.values() for k in ('rooms', 'veins', 'hoards')) and all(v['goal'] for v in r.values())
  check(ok, 'every hall, the next stair, every rock face and every hoard pile can be reached', r)

  # 3. the stairs: mouth → 1 → 2 → 3 and back up, instantly, with the fade and the zone name; the mouth no longer answers "sealed"
  r = J("""() => { const S = __SF, K = S.GMW, P = S.P, at = () => S.zoneAt(Math.floor(P.x), Math.floor(P.y)), out = [];
    const go = s => { P.x = s[0] + .5; P.y = s[1] + .5; P.stairCd = 0; S.update(.05); out.push(at()); };
    go(K.stairs.mouth); const fade = P.stairT !== undefined; go(K.stairs.d1); go(K.stairs.d2); go(K.stairs.u3); go(K.stairs.u2); go(K.stairs.e1);
    return { out, fade, name: S.ZONE_NAME ? S.ZONE_NAME.gm3 : null }; }""")
  check(r['out'] == ['gm1', 'gm2', 'gm3', 'gm2', 'gm1', 'site_giltmaw'] and r['fade'], 'stairs: the cave mouth → counting rooms → vault coils → the hoard, and back up to the mouth', r)
  r = J("""() => { const S = __SF, K = S.GMW, P = S.P; P.x = K.stairs.mouth[0] + .5; P.y = K.stairs.mouth[1] + 2.2; P.stairCd = 1e9; const can = S.frontierCanInteract();
    const g = S.FRONT.sites.find(o => o.id === 'wyrmhold'); P.x = g.x + .5; P.y = g.y + .5; const other = S.frontierCanInteract();
    const badge = dungeonList().filter(d => /Gilt Maw/.test(d.n)).map(d => d.open); return { can, other, badge }; }""")
  check(r['can'] is False and r['other'] is False, 'the mouth no longer answers "sealed" (and no mouth does: Wyrmhold, the last, is open too)', r)
  check(r['badge'] == [True], 'the map badge for Gilt Maw shows it open', r)

  # 4. difficulty rises with depth and sits above Hollowdeep's; only existing creatures (serpents, alligators, lizardmen, ogres)
  r = J("""() => { const S = __SF, out = {}; for (const z of ['gm1', 'gm2', 'gm3', 'hd3']) { const sp = S.SPAWNS.filter(s => s.region === 'dungeon:' + z && !s.boss); const d = sp.map(s => S.MON[s.type].diff * s.max);
      out[z] = { mean: d.reduce((a, b) => a + b, 0) / sp.reduce((a, s) => a + s.max, 0), types: [...new Set(sp.map(s => s.type))].sort() }; } return out; }""")
  check(r['gm1']['mean'] < r['gm2']['mean'] < r['gm3']['mean'] and r['gm3']['mean'] > r['hd3']['mean'], 'creatures get harder with depth, the hoard harder than the hollow heart: ' + ', '.join(f"{z} {v['mean']:.1f}" for z, v in r.items()), r)
  allowed = ('alligator', 'lizardman', 'giant_serpent', 'ogre')
  check(all(t in allowed for z in ('gm1', 'gm2', 'gm3') for t in r[z]['types']), 'only existing creatures (alligators, lizardmen, giant serpents, ogres)', r)
  r = J("""() => { const S = __SF, M = S.MON; return ['alligator', 'giant_serpent'].map(k => [M[k].art, !!M[k].b2, S.BESTIARY.src[k] ? 1 : 0]); }""")
  check(all(x[0] == k and x[1] and x[2] for x, k in zip(r, ('alligator', 'giant_serpent'))), 'the alligator and giant serpent play on their own pack v1.3.0 sheets, with Bestiary 2.0 stat lines', r)

  # 5. the Gilded Wyrm: a boss giant serpent in gold, above the Hollow Mother; its brood comes once at half its life and slithers away
  pg.wait_for_timeout(300)
  r = J("""() => { const S = __SF, K = S.GMW, P = S.P, d = S.MON.gilded_wyrm, b = K.rooms.gm3.find(o => o.boss); P.x = b.cx + .5; P.y = b.cy + 5.5; const m = S.spawnMon('gilded_wyrm', 0, -4);
    const out = { boss: !!d.boss, hp: d.hp, mother: S.MON.hollow_mother.hp, king: S.MON.false_king.hp, big: d.h > S.MON.giant_serpent.h, art: S.BALIAS.gilded_wyrm, vari: d.bsVari, poison: d.poison, m: !!m };
    m.hp = m.max * .45; S.gmTick(); const br = S.ents.filter(e => e.type === 'wyrm_brood' && !e.gone); out.brood = br.length; S.gmTick(); out.brood2 = S.ents.filter(e => e.type === 'wyrm_brood' && !e.gone).length;
    for (const e of br) e.gmFade = 1; S.gmTick(); out.left = S.ents.filter(e => e.type === 'wyrm_brood' && !e.gone).length; out.loot = Object.keys(S.MON.wyrm_brood.loot).length; S.rmEnt(m); return out; }""")
  check(r['boss'] and r['hp'] > r['mother'] > r['king'] and r['big'] and r['m'] and r['poison'], f"the Gilded Wyrm is a big venomous boss serpent ({r['hp']} hp, above the Hollow Mother's {r['mother']})", r)
  check(r['art'] == 'giant_serpent' and r['vari'] == 1, 'its art is the giant serpent sheet, painted gold', r)
  check(r['brood'] == 3 and r['brood2'] == 3 and r['left'] == 0 and r['loot'] == 0, 'at half its life three brood come out (once), carry nothing and slither away', r)

  # 6. greed: every chest is trapped; a hoard pile pays gold once, can wake a serpent, and the fourth pile on a level curses you
  r = J("""() => { const S = __SF, K = S.GMW, P = S.P, gm = [...S.CHESTS.values()].filter(c => { const L = S.levelOf(c.x, c.y); return L && L.dg === 'giltmaw'; });
    const hs = K.hoards.filter(h => h.zone === 'gm3'), g0 = S.SF.count(P.pack, 'gold'); P.poison = null; K.greed.gm3 = 0; const out = { chests: gm.length, trapped: gm.every(c => c.trap >= 55) };
    const h = hs[0]; P.x = h.x; P.y = h.y + 1; const a = S.gmInteract(), g1 = S.SF.count(P.pack, 'gold'), again = S.gmInteract(), g2 = S.SF.count(P.pack, 'gold');
    out.paid = g1 - g0; out.twice = g2 - g1; out.taken = h.taken; out.a = a && again;
    for (const q of hs.slice(1, 3)) S.gmTake(q); out.before = !!P.poison; S.gmTake(hs[3]); out.cursed = !!P.poison; out.greed = K.greed.gm3;
    let woke = 0; for (let i = 0; i < 40; i++) { const q = hs[4]; q.taken = 0; q.woke = null; S.gmTake(q); if (q.woke) { woke++; S.rmEnt(q.woke); } } out.woke = woke;
    for (const e of S.ents) if (e.kind === 'mon' && (e.type === 'giant_serpent' || e.type === 'alligator') && S.levelOf(Math.floor(e.x), Math.floor(e.y)) && S.levelOf(Math.floor(e.x), Math.floor(e.y)).zone === 'gm3' && e.target === P) S.rmEnt(e);
    P.poison = null; P.x = h.x + 30; for (const q of hs) q.back = 1; S.gmTick(); out.refilled = hs.every(q => !q.taken); out.forgiven = K.greed.gm3; return out; }""")
  check(r['chests'] >= 6 and r['trapped'], f"every chest in Gilt Maw is trapped ({r['chests']} chests)", r)
  check(r['a'] and r['paid'] >= 90 and r['twice'] == 0 and r['taken'] == 1, f"a hoard pile pays gold once ({r['paid']} on the hoard level)", r)
  check(not r['before'] and r['cursed'], 'three piles on a level are safe, the fourth brings the Maw\'s curse (poison)', r)
  check(5 <= r['woke'] <= 35, f"a pile sometimes wakes a serpent ({r['woke']} of 40)", r)
  check(r['refilled'] and r['forgiven'] == 0, 'taken piles refill out of sight, and the level forgives you when they have', r)

  # 7. screenshots (optional): the cave mouth, the counting rooms, the vault coils, the hoard with the Wyrm
  if shots:
    os.makedirs(shots, exist_ok=True)
    for dev, vp in [('desktop', {'width': 1280, 'height': 720}), ('phone', {'width': 844, 'height': 390})]:
      pg.set_viewport_size(vp)
      for name, js in [
        ('counting_rooms', "() => { const S = __SF, o = S.GMW.rooms.gm1[2]; S.P.x = o.cx + .5; S.P.y = o.cy + .5; }"),
        ('vault_coils', "() => { const S = __SF, o = S.GMW.rooms.gm2[3]; S.P.x = o.cx + .5; S.P.y = o.cy + .5; }"),
        ('the_hoard', "() => { const S = __SF, b = S.GMW.rooms.gm3.find(o => o.boss); for (const h of S.GMW.hoards) { h.taken = 0; h.p.taken = 0; } for (const e of S.ents) if (e.kind === 'mon' && !e.gone && e.type !== 'gilded_wyrm' && Math.abs(e.x - b.cx) < 16 && Math.abs(e.y - b.cy) < 16) S.rmEnt(e); S.P.x = b.cx + .5; S.P.y = b.cy + 6.5; let m = S.ents.find(e => e.type === 'gilded_wyrm' && !e.gone); if (!m) m = S.spawnMon('gilded_wyrm', 0, -4); m.x = b.cx + .5; m.y = b.cy + 1.5; m.pacified = 1e12; m.target = null; m.state = 'idle'; }"),
        ('cave_mouth', "() => { const S = __SF, K = S.GMW; S.P.x = K.stairs.mouth[0] + .5; S.P.y = K.stairs.mouth[1] + 3.5; S.P.stairCd = 1e9; }")]:
        J(js); J("() => { __SF.P.stairCd = 1e9; }"); pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(shots, f'{name}_{dev}.png'))

  # 8. ore: each level rolls from its own table; better ore deeper; golden and agapite common; valorite rare; Mining 100 gives coloured ore
  r = J("""() => { const S = __SF, K = S.GMW, R = S.SF.METALS.map(m => m[0]), out = {};
    for (const z of ['gm1', 'gm2', 'gm3']) { const [x, y] = K.veins[z][0]; let s = 0, n = 0, val = 0, gold = 0; for (let i = 0; i < 2000; i++) { S.RES.delete(y * S.GW + x); const o = S.nodeStock(x, y); s += R.indexOf(o.spec); n++; if (o.spec === 'valorite') val++; if (o.spec === 'golden' || o.spec === 'agapite') gold++; } out[z] = { rank: s / n, val: val / n, gold: gold / n }; }
    return out; }""")
  check(r['gm1']['rank'] < r['gm2']['rank'] < r['gm3']['rank'], 'better ore deeper (mean metal rank ' + ', '.join(f"{z} {v['rank']:.2f}" for z, v in r.items()) + ')', r)
  check(all(v['gold'] >= .2 for v in r.values()) and all(v['val'] <= .08 for v in r.values()), 'golden and agapite are common, valorite stays rare', r)
  r = J("""() => { const S = __SF, P = S.P, [x, y] = S.GMW.veins.gm3[0]; P.skills.mining.v = 1000; S.SF.addItem(P.pack, S.SF.newItem('pickaxe', 1), { slots: 99, kg: 999 }); P.x = x + .5; P.y = y + 1.5;
    S.RES.delete(y * S.GW + x); const st = S.nodeStock(x, y); st.spec = 'golden'; for (let i = 0; i < 30; i++) S.finishStroke({ kind: 'node', skill: 'mining', x, y, name: 'rock face' });
    return { ore: P.pack.items.filter(i => /^ore/.test(i.id)).map(i => [i.id, i.qty]) }; }""")
  check(any(i[0] == 'ore_golden' for i in r['ore']), 'a golden face at Mining 100 yields golden ore', r)

  pg.wait_for_timeout(300)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
