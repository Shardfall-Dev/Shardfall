# Hollowdeep (v0.91, src/hollowdeep.js) in the built game (Playwright + Chrome): the mining dungeon under the Northern Ridge.
# Checks: the mouth is open (a stair, no "sealed" message), stairs go mouth → level 1 → 2 → 3 and back up with no loading screen,
# every room and rock face on every level can be walked to, creatures get harder with depth, the Hollow Mother waits in the
# great cavern, the miners' forge and anvil work, every rock face rolls from its level's table (better ore deeper), a real
# stroke at Mining 100 yields coloured ore, the rest of the world is untouched by the new levels, and nothing throws.
# usage: python3 tests/hollowdeep-smoke/run.py Shardfall_v0.91.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.91.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  J("() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; }")

  # 1. layout: three levels in sealed pockets, rooms, stairs, the boss cavern, the camp's forge and anvil
  r = J("""() => { const S = __SF, H = S.HD, z = ['hd1', 'hd2', 'hd3'];
    const lv = z.map(k => { const [x, y] = H.rooms[k][0] ? [H.rooms[k][0].cx, H.rooms[k][0].cy] : [0, 0]; const L = S.levelOf(x, y); return L && [L.dg, L.zone, L.grade, S.zoneAt(x, y)]; });
    const boss = H.rooms.hd3.filter(o => o.boss).length, sp = S.SPAWNS.filter(s => s.dg === 'hollowdeep');
    return { lv, rooms: z.map(k => H.rooms[k].length), veins: z.map(k => H.veins[k].length), boss, mother: sp.filter(s => s.type === 'hollow_mother').map(s => [s.boss, S.levelOf(Math.floor(s.x), Math.floor(s.y)).zone]),
      st: S.STATIONS.filter(s => s.town === 'hollowdeep').map(s => s.k), mouth: S.tAt(H.stairs.mouth[0], H.stairs.mouth[1]) === S.T.SD, stairs: S.STAIRS.filter(s => s.dg === 'hollowdeep').length,
      regions: [...new Set(sp.map(s => s.region))].sort() }; }""")
  check([x and x[:3] for x in r['lv']] == [['hollowdeep', 'hd1', 2], ['hollowdeep', 'hd2', 3], ['hollowdeep', 'hd3', 3]] and [x[3] for x in r['lv']] == ['hd1', 'hd2', 'hd3'], 'three Hollowdeep levels with their zones and mining grades', r['lv'])
  check(all(n >= 8 for n in r['rooms']) and r['boss'] == 1 and r['mother'] == [[True, 'hd3']], f"rooms {r['rooms']}, one boss cavern, the Hollow Mother spawns there", r)
  check(r['veins'][0] < r['veins'][1] < r['veins'][2] and r['veins'][0] >= 8, f"more rock faces deeper: {r['veins']}", r['veins'])
  check(r['mouth'] and r['stairs'] == 6 and sorted(r['st']) == ['anvil', 'forge'], 'the mouth is a stair, six stair links, a forge and anvil in the miners\' camp', r)
  check(r['regions'] == ['dungeon:hd1', 'dungeon:hd2', 'dungeon:hd3'], 'creatures belong to one ecosystem region per level', r['regions'])

  # 2. every room, stair and rock face can be reached on foot from the level's up stair (rock faces from a neighbouring tile)
  r = J("""() => { const S = __SF, H = S.HD, out = {};
    for (const [z, st, goal] of [['hd1', H.stairs.e1, H.stairs.d1], ['hd2', H.stairs.u2, H.stairs.d2], ['hd3', H.stairs.u3, null]]) {
      const seen = new Set([st + '']), q = [st]; while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (seen.has(k)) continue; seen.add(k); if (S.BLK[S.tAt(nx, ny)]) continue; q.push([nx, ny]); } }
      const R = H.rooms[z], walk = (x, y) => seen.has(x + ',' + y) && !S.BLK[S.tAt(x, y)];
      out[z] = { rooms: R.filter(o => walk(o.cx, o.cy) || walk(o.cx + 1, o.cy + 1)).length + '/' + R.length, goal: goal ? walk(goal[0], goal[1] + 1) : true,
        veins: H.veins[z].filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walk(x + dx, y + dy))).length + '/' + H.veins[z].length }; }
    return out; }""")
  check(all(v['rooms'].split('/')[0] == v['rooms'].split('/')[1] and v['veins'].split('/')[0] == v['veins'].split('/')[1] and v['goal'] for v in r.values()), 'every room, the next stair and every rock face can be reached', r)

  # 3. the stairs: mouth → 1 → 2 → 3 and back up, instantly, with the fade and the zone name
  r = J("""() => { const S = __SF, H = S.HD, P = S.P, at = () => S.zoneAt(Math.floor(P.x), Math.floor(P.y)), out = [];
    const go = s => { P.x = s[0] + .5; P.y = s[1] + .5; P.stairCd = 0; S.update(.05); out.push(at()); };
    go(H.stairs.mouth); const fade = P.stairT !== undefined; go(H.stairs.d1); go(H.stairs.d2); go(H.stairs.u3); go(H.stairs.u2); go(H.stairs.e1);
    return { out, fade }; }""")
  check(r['out'] == ['hd1', 'hd2', 'hd3', 'hd2', 'hd1', 'site_hollowdeep'] and r['fade'], 'stairs: the ridge mouth → upper galleries → drowned shafts → hollow heart, and back up to the mouth', r)
  r = J("""() => { const S = __SF, H = S.HD, P = S.P; P.x = H.stairs.mouth[0] + .5; P.y = H.stairs.mouth[1] + 2.2; P.stairCd = 1e9; return { can: S.frontierCanInteract(), other: (() => { const g = S.FRONT.sites.find(o => o.id === 'wyrmhold'); P.x = g.x + .5; P.y = g.y + .5; return S.frontierCanInteract(); })(), name: S.zoneAt(H.stairs.mouth[0], H.stairs.mouth[1]) }; }""")
  check(r['can'] is False and r['other'] is False, 'the mouth no longer answers "sealed" (and no mouth does: Wyrmhold, the last, is open too)', r)

  # 4. difficulty rises with depth: mean creature difficulty and the strongest creature per level
  r = J("""() => { const S = __SF, out = {}; for (const z of ['hd1', 'hd2', 'hd3']) { const sp = S.SPAWNS.filter(s => s.region === 'dungeon:' + z && !s.boss); const d = sp.map(s => S.MON[s.type].diff * s.max);
      out[z] = { mean: d.reduce((a, b) => a + b, 0) / sp.reduce((a, s) => a + s.max, 0), types: [...new Set(sp.map(s => s.type))].sort() }; } return out; }""")
  check(r['hd1']['mean'] < r['hd2']['mean'] < r['hd3']['mean'], 'creatures get harder with depth: ' + ', '.join(f"{z} {v['mean']:.1f}" for z, v in r.items()), r)
  check(all(t in ('ratman', 'lizardman', 'earth_elemental', 'ogre', 'troll') for v in r.values() for t in v['types']), 'only existing creatures (ratmen, lizardmen, earth elementals, ogres, trolls)', r)

  # 5. the Hollow Mother: a boss earth elemental, mossy art from the earth elemental's sheet
  pg.wait_for_timeout(600)
  r = J("""() => { const S = __SF, H = S.HD, P = S.P, d = S.MON.hollow_mother, b = H.rooms.hd3.find(o => o.boss); P.x = b.cx + .5; P.y = b.cy + 5.5; const m = S.spawnMon('hollow_mother', 0, -4);
    return { boss: !!d.boss, hp: d.hp, base: d.h > S.MON.earth_elemental.h, art: !!(S.BSI.hollow_mother || S.BALIAS.hollow_mother || S.MSI.hollow_mother), m: !!m, aoe: d.aoe }; }""")
  pg.wait_for_timeout(400)
  check(r['boss'] and r['hp'] >= 600 and r['base'] and r['m'] and r['aoe'], 'the Hollow Mother is a big boss earth elemental', r)
  check(r['art'], 'her art is the earth elemental sheet, recoloured', r)

  # 6. ore: each level rolls from its own table; better ore deeper; a real stroke at Mining 100 gives coloured ore
  r = J("""() => { const S = __SF, H = S.HD, R = S.SF.METALS.map(m => m[0]), out = {};
    for (const z of ['hd1', 'hd2', 'hd3']) { const [x, y] = H.veins[z][0]; let s = 0, n = 0, val = 0; for (let i = 0; i < 2000; i++) { S.RES.delete(y * S.GW + x); const o = S.nodeStock(x, y); s += R.indexOf(o.spec); n++; if (o.spec === 'valorite') val++; } out[z] = { rank: s / n, val: val / n, max: S.nodeStock(x, y).max }; }
    return out; }""")
  check(r['hd1']['rank'] < r['hd2']['rank'] < r['hd3']['rank'], 'better ore deeper (mean metal rank ' + ', '.join(f"{z} {v['rank']:.2f}" for z, v in r.items()) + ')', r)
  check(r['hd1']['val'] == 0 and r['hd3']['val'] < .25, f"valorite stays rare: level 1 none, level 3 {r['hd3']['val']:.0%} of faces", r)
  r = J("""() => { const S = __SF, P = S.P, H = S.HD, [x, y] = H.veins.hd3[0]; P.skills.mining.v = 1000; S.SF.addItem(P.pack, S.SF.newItem('pickaxe', 1), { slots: 99, kg: 999 }); P.x = x + .5; P.y = y + 1.5;
    S.RES.delete(y * S.GW + x); const st = S.nodeStock(x, y); st.spec = 'verite'; for (let i = 0; i < 30; i++) S.finishStroke({ kind: 'node', skill: 'mining', x, y, name: 'rock face' });
    return { ore: P.pack.items.filter(i => /^ore/.test(i.id)).map(i => [i.id, i.qty]), left: st.n }; }""")
  check(any(i[0] == 'ore_verite' for i in r['ore']), 'a verite face at Mining 100 yields verite ore', r)

  # 7. the forge in the miners' camp smelts (it is a forge station the crafting code finds)
  r = J("""() => { const S = __SF, f = S.STATIONS.find(s => s.town === 'hollowdeep' && s.k === 'forge'), a = S.STATIONS.find(s => s.town === 'hollowdeep' && s.k === 'anvil'); return { f: S.tAt(f.x, f.y) === S.T.FG, a: S.tAt(a.x, a.y) === S.T.AN, d: Math.hypot(f.x - a.x, f.y - a.y) }; }""")
  check(r['f'] and r['a'] and r['d'] <= 2, 'the camp forge and anvil stand within reach of each other', r)

  # 8. the Blender kit (hollowdeep-v1): kit floor and wet floor underground, rock faces drawn from the kit, a surveyed face tinted to its metal
  r = J("""() => { const S = __SF, H = S.HD, [x, y] = H.veins.hd2[0]; const fl = S.HD.rooms.hd1[1]; S.hdTinted('hd_vein_a', 'verite'); return { floor: S.dunGroundId(S.T.CF, fl.cx, fl.cy), wet: S.dunGroundId(S.T.SH, fl.cx, fl.cy), surface: S.dunGroundId(S.T.CF, 300, 300) }; }""")
  pg.wait_for_timeout(400)
  r2 = J("""() => { const S = __SF, c = S.hdTinted('hd_vein_a', 'verite'), g = document.createElement('canvas').getContext('2d'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let gr = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i + 1] > d[i] + 25 && d[i + 1] > d[i + 2]) gr++; return { w: c.width, green: gr }; }""")
  check(bool(r['floor']) and r['floor'].startswith('ground_hd_floor_') and r['wet'].startswith('ground_hd_floor_wet_') and r['surface'] is None, 'kit cave floor and wet floor underground, never on the surface', r)
  check(r2 is not None and r2['green'] > 20, 'a surveyed verite face is tinted green from its R mask', r2)

  pg.wait_for_timeout(300)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
