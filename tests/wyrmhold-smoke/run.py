# Wyrmhold (src/wyrmhold.js) in the built game (Playwright + Chrome): the tier-6 dungeon, the Crimson Tithe's slaughterhouse.
# Checks: the cave mouth is open (a stair, no "sealed" message) and its map badge lights up, stairs go mouth → level 1 → 2 → 3 → 4 and back
# up with no loading screen, every hall, stair, rock face, cage and bowl can be walked to, the levels sit in their own sea pockets,
# creatures get harder with depth (above Sorrowstone) and are only the Tithe's humans (dressed by the wardrobe) and existing creatures,
# the Archdaemon waits at the Red Altar, is a blood-dark boss daemon above the Lich of Sorrowstone, floods its hall at 2/3 (the flood
# burns) and calls two bound daemons at 1/3, priests call bound daemons (once per cooldown) and the bound are banished, flayers bleed you,
# captives pay once and raise the alarm, bowls pay and call a daemon, blood channels slow, every chest is trapped, the reduced-gore option
# swaps every gory piece for its twin and back, the tithe-kit art is used, every rock face rolls from its level's table, and nothing throws.
# usage: python3 tests/wyrmhold-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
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
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (seen.has(k)) continue; seen.add(k); if (S.BLK[S.tAt(nx, ny)] || !S.canStand({ kind: 'mon' }, nx + .5, ny + .5)) continue; q.push([nx, ny]); } }
  return seen; }"""
Z = ['wh1', 'wh2', 'wh3', 'wh4']

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  J("() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; }")
  J("() => { window.__whBFS = " + BFS + "; }")

  # 1. layout: four levels in their own sea pockets, halls, stairs, the altar hall, cages, bowls and channels
  r = J("""() => { const S = __SF, K = S.WHS, z = ['wh1', 'wh2', 'wh3', 'wh4'];
    const lv = z.map(k => { const o = K.rooms[k][0], L = S.levelOf(o.cx, o.cy); return L && [L.dg, L.zone, L.grade, S.zoneAt(o.cx, o.cy)]; });
    const sp = S.SPAWNS.filter(s => s.dg === 'wyrmhold'), Ls = S.LEVELS.filter(L => L.dg === 'wyrmhold');
    return { lv, rooms: z.map(k => K.rooms[k].length), veins: z.map(k => K.veins[k].length), boss: K.rooms.wh4.filter(o => o.boss).length,
      arch: sp.filter(s => s.type === 'archdaemon').map(s => [s.boss, S.levelOf(Math.floor(s.x), Math.floor(s.y)).zone]),
      mouth: S.tAt(K.stairs.mouth[0], K.stairs.mouth[1]) === S.T.SD, stairs: S.STAIRS.filter(s => s.dg === 'wyrmhold').length,
      cages: z.map(k => K.captives.filter(t => t.zone === k).length), bowls: z.map(k => K.bowls.filter(t => t.zone === k).length), ch: z.map(k => K.channels.filter(t => t.zone === k).length),
      regions: [...new Set(sp.map(s => s.region))].sort(), inMap: Ls.every(L => L.x0 >= 0 && L.y0 >= 0 && L.x0 + 90 <= 2620 && L.y0 + 90 <= 1520),
      sea: Ls.every(L => [[-3, -3], [92, -3], [-3, 92], [92, 92]].every(([dx, dy]) => S.tAt(L.x0 + dx, L.y0 + dy) === S.T.WA || S.levelOf(L.x0 + dx, L.y0 + dy))),
      apart: Ls.every(L => S.LEVELS.every(M => M === L || Math.abs(M.x0 - L.x0) >= 90 || Math.abs(M.y0 - L.y0) >= 90)) }; }""")
  check([x and x[:3] for x in r['lv']] == [['wyrmhold', z, 3] for z in Z] and [x[3] for x in r['lv']] == Z, 'four Wyrmhold levels with their zones and mining grades', r['lv'])
  check(r['apart'] and r['inMap'] and r['sea'], 'the levels sit inside the map, in open sea, and overlap no other dungeon pocket', r)
  check(all(n >= 6 for n in r['rooms']) and r['boss'] == 1 and r['arch'] == [[True, 'wh4']], f"halls {r['rooms']}, one altar hall, the Archdaemon spawns there", r)
  check(r['veins'][0] < r['veins'][1] <= r['veins'][2] < r['veins'][3], f"more rock faces deeper: {r['veins']}", r['veins'])
  check(r['mouth'] and r['stairs'] == 8, 'the cave mouth is a stair, eight stair links', r)
  check(all(n >= 1 for n in r['cages']) and all(n >= 1 for n in r['bowls'][1:]) and r['ch'][2] >= 2 and r['ch'][3] >= 2, f"cages {r['cages']} on every level, bowls {r['bowls']}, blood channels {r['ch']} in the pits and at the altar", r)
  check(r['regions'] == ['dungeon:' + z for z in Z], 'creatures belong to one ecosystem region per level', r['regions'])

  # 2. every hall, the next stair, every rock face, cage and bowl, and the Archdaemon, can be reached on foot
  r = J("""() => { const S = __SF, K = S.WHS, out = {};
    for (const [z, st, goal] of [['wh1', K.stairs.e1, K.stairs.d1], ['wh2', K.stairs.u2, K.stairs.d2], ['wh3', K.stairs.u3, K.stairs.d3], ['wh4', K.stairs.u4, null]]) {
      const seen = __whBFS(st), R = K.rooms[z], walk = (x, y) => seen.has(x + ',' + y) && !S.BLK[S.tAt(x, y)] && S.canStand({ kind: 'mon' }, x + .5, y + .5);
      const near = (q, d) => { for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.hypot(dx, dy) <= d && walk(Math.floor(q.x + dx), Math.floor(q.y + dy))) return true; return false; };
      out[z] = { rooms: R.filter(o => walk(o.cx, o.cy) || walk(o.cx + 1, o.cy + 1)).length + '/' + R.length, goal: goal ? walk(goal[0], goal[1] + 1) : true,
        veins: K.veins[z].filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walk(x + dx, y + dy))).length + '/' + K.veins[z].length,
        cages: K.captives.filter(t => t.zone === z && near(t, 1.8)).length + '/' + K.captives.filter(t => t.zone === z).length,
        bowls: K.bowls.filter(t => t.zone === z && near(t, 1.6)).length + '/' + K.bowls.filter(t => t.zone === z).length,
        boss: z === 'wh4' ? (() => { const s = S.SPAWNS.find(s => s.type === 'archdaemon'); return walk(Math.floor(s.x), Math.floor(s.y)) || walk(Math.floor(s.x), Math.floor(s.y) - 1); })() : true }; }
    return out; }""")
  ok = all(v[k].split('/')[0] == v[k].split('/')[1] for v in r.values() for k in ('rooms', 'veins', 'cages', 'bowls')) and all(v['goal'] and v['boss'] for v in r.values())
  check(ok, 'every hall, the next stair, every rock face, cage and bowl, and the Archdaemon, can be reached', r)

  # 3. the stairs: mouth → 1 → 2 → 3 → 4 and back up, instantly; the mouth no longer answers "sealed"; the badge is lit
  r = J("""() => { const S = __SF, K = S.WHS, P = S.P, at = () => S.zoneAt(Math.floor(P.x), Math.floor(P.y)), out = [];
    const go = s => { P.x = s[0] + .5; P.y = s[1] + .5; P.stairCd = 0; S.update(.05); out.push(at()); };
    go(K.stairs.mouth); const fade = P.stairT !== undefined; go(K.stairs.d1); go(K.stairs.d2); go(K.stairs.d3); go(K.stairs.u4); go(K.stairs.u3); go(K.stairs.u2); go(K.stairs.e1);
    return { out, fade }; }""")
  check(r['out'] == ['wh1', 'wh2', 'wh3', 'wh4', 'wh3', 'wh2', 'wh1', 'site_wyrmhold'] and r['fade'], 'stairs: the Greyspine cave → Tithe Gate → Trophy Halls → Slaughter Pits → the Red Altar, and back up', r)
  r = J("""() => { const S = __SF, K = S.WHS, P = S.P; P.x = K.stairs.mouth[0] + .5; P.y = K.stairs.mouth[1] + 2.2; P.stairCd = 1e9; const can = S.frontierCanInteract();
    const badge = dungeonList().filter(d => /Wyrmhold/.test(d.n)).map(d => d.open); return { can, badge, name: S.zoneAt(K.stairs.mouth[0], K.stairs.mouth[1] + 2) }; }""")
  check(r['can'] is False and r['badge'] == [True], 'the mouth no longer answers "sealed" and its map badge shows it open', r)

  # 4. difficulty rises with depth and sits above Sorrowstone's; only the Tithe's humans and existing creatures; the cult wears the wardrobe
  r = J("""() => { const S = __SF, out = {}; for (const z of ['wh1', 'wh2', 'wh3', 'wh4', 'sr1', 'sr4']) { const sp = S.SPAWNS.filter(s => s.region === 'dungeon:' + z && !s.boss); const d = sp.map(s => S.MON[s.type].diff * s.max);
      out[z] = { mean: d.reduce((a, b) => a + b, 0) / sp.reduce((a, s) => a + s.max, 0), types: [...new Set(sp.map(s => s.type))].sort() }; } return out; }""")
  m = {z: r[z]['mean'] for z in r}
  check(m['wh1'] < m['wh2'] < m['wh3'] < m['wh4'] and m['wh1'] > m['sr1'] and m['wh4'] > m['sr4'], 'creatures get harder with depth, above Sorrowstone: ' + ', '.join(f"{z} {v:.1f}" for z, v in m.items()), r)
  allowed = ('tithe_acolyte', 'tithe_flayer', 'tithe_priest', 'tithe_high_priest', 'gargoyle', 'stone_gargoyle', 'dread_spider', 'cyclops', 'giant_serpent', 'ogre', 'daemon')
  check(all(t in allowed for z in Z for t in r[z]['types']), 'only the Tithe\'s humans and existing creatures (gargoyles, giants, pit beasts, daemons)', r)
  r = J("""() => { const S = __SF, out = {}, P = S.P, o = S.WHS.rooms.wh1[1]; P.x = o.cx + .5; P.y = o.cy + .5;
    for (const t of ['tithe_acolyte', 'tithe_flayer', 'tithe_priest', 'tithe_high_priest']) { const e = S.spawnMon(t, 1, 1); const D = S.SF.WARDROBE.resolve(e, { zone: 'wh1' });
      out[t] = [D && D.role, D && D.kind, !!S.ECO[t], S.ECO[t].f, S.SF.SK.CREATURE_DIFF[t] === S.MON[t].diff, !!S.MON[t].b2]; S.rmEnt(e); }
    const F = S.ECO_FACTIONS; out.rel = [F.rel('tithe', 'adventurers'), F.rel('tithe', 'giants'), F.rel('tithe', 'constructs'), F.rel('tithe', 'daemons'), F.rel('daemons', 'adventurers'), F.rel('tithe', 'arachnids')];
    out.wd = S.SF.WARDROBE.validate(); out.daemon = [S.MON.daemon.hp, !!S.MON.daemon.b2, S.ECO.daemon.f, S.BMOB.daemon ? 1 : 0];
    out.alias = ['archdaemon', 'bound_daemon'].map(k => [S.BALIAS[k], S.MON[k].bsVari, !!S.ECO[k]]); out.bleed = S.MON.tithe_flayer.bleed; return out; }""")
  check(all(v[0] == k and v[1] == 'hostile' and v[2] and v[3] == 'tithe' and v[4] and not v[5] for k, v in r.items() if k.startswith('tithe')), 'the Crimson Tithe are humans dressed by the wardrobe (apron, leathers, red robes, masks), in their own faction, with skill difficulties', r)
  check(r['rel'] == ['hostile', 'allied', 'allied', 'allied', 'hostile', 'friendly'] and not r['wd'], 'the Tithe is hostile to you, allied with its giants, gargoyles and daemons; the wardrobe validates', r)
  check(r['daemon'][0] > 300 and r['daemon'][1] and r['daemon'][2] == 'daemons' and r['daemon'][3] == 1, 'the daemon is the pack\'s own sheet with a Bestiary 2.0 stat line', r['daemon'])
  check(all(a == ['daemon', 1, True] for a in r['alias']), 'the Archdaemon and the bound daemon paint the daemon\'s sheet through its colour mask', r['alias'])
  check(r['bleed'] and r['bleed'][0] > 0 and 0 < r['bleed'][1] < 1, 'flayers open wounds that bleed', r['bleed'])
  r = J("""() => { const S = __SF, P = S.P, o = S.WHS.rooms.wh1[2]; P.x = o.cx + .5; P.y = o.cy + .5; P.hidden = false; P.ghost = false; for (const x of S.ents.filter(x => x.kind === 'mon' && !x.gone && Math.hypot(x.x - P.x, x.y - P.y) < 30)) S.rmEnt(x);
    const e = S.spawnMon('tithe_flayer', 1, 0); e.target = P; e.state = 'chase';
    let bled = false; for (let i = 0; i < 1200 && !bled; i++) { P.hp = S.SF.maxHp(P); e.pacified = 0; if (!e.target) { e.target = P; e.state = 'chase'; } S.update(.05); if (P.wfx && P.wfx.bleed && P.wfx.bleed.length) bled = true; }
    S.rmEnt(e); P.hidden = true; P.hp = S.SF.maxHp(P); if (P.wfx) P.wfx.bleed = []; return { bled }; }""")
  check(r['bled'], 'a flayer\'s blows open a bleeding wound', r)

  # 5. the Archdaemon: the strongest boss; floods its hall at 2/3 (the flood burns), calls two bound daemons at 1/3, once each; the bound are banished
  r = J("""() => { const S = __SF, K = S.WHS, P = S.P, d = S.MON.archdaemon, b = K.rooms.wh4.find(o => o.boss); P.x = b.cx + .5; P.y = b.cy + .5; const m = S.spawnMon('archdaemon', 0, 4);
    const out = { boss: !!d.boss, hp: d.hp, lich: S.MON.sorrow_lich.hp, big: d.h > S.MON.daemon.h && d.artScale > S.MON.daemon.artScale, caster: d.ranged2 && d.ranged2.magic, m: !!m };
    const n = () => S.ents.filter(e => e.type === 'bound_daemon' && !e.gone).length, on = () => K.pools.filter(q => q.p.on).length;
    S.whTick(); out.on0 = on(); m.hp = m.max * .6; S.whTick(); out.on1 = on(); out.d1 = n();
    const q = K.pools[0]; P.x = q.x; P.y = q.y; P.hidden = false; P.hp = 500; S.whTick(); out.burn = 500 - P.hp; P.x = b.cx + .5; P.y = b.y + 2.5; P.hidden = true; P.hp = S.SF.maxHp(P);
    m.hp = m.max * .3; S.whTick(); out.d2 = n(); S.whTick(); out.d3 = n();
    for (const e of K.bound) e.whFade = 1; S.whTick(); out.left = n(); out.loot = Object.keys(S.MON.bound_daemon.loot).length;
    for (const x of K.pools) x.until = 1; S.whTick(); out.off = on(); S.rmEnt(m); return out; }""")
  check(r['boss'] and r['hp'] > r['lich'] and r['big'] and r['m'] and r['caster'] >= 7, f"the Archdaemon is the strongest boss, a big casting daemon ({r['hp']} hp, above the Lich of Sorrowstone's {r['lich']})", r)
  check(r['on0'] == 0 and r['on1'] == 6 and r['d1'] == 0 and r['burn'] > 0, 'at two thirds of its life the hall floods (six pools) and standing in the flood burns', r)
  check(r['d2'] == 2 and r['d3'] == 2 and r['left'] == 0 and r['loot'] == 0 and r['off'] == 0, 'at one third it calls two bound daemons (once); they carry nothing and are banished; the flood drains', r)

  # 6. priests call bound daemons, once per cooldown
  r = J("""() => { const S = __SF, K = S.WHS, P = S.P, o = S.WHS.rooms.wh2[3]; P.x = o.cx + .5; P.y = o.cy + .5; P.ghost = false;
    for (const e of S.ents) if (e.kind === 'mon' && !e.gone && Math.abs(e.x - P.x) < 25 && Math.abs(e.y - P.y) < 25) S.rmEnt(e);
    const e = S.spawnMon('tithe_priest', 2, 0); e.target = P; e.state = 'chase'; K.castT = -99; const n = () => S.ents.filter(x => x.type === 'bound_daemon' && !x.gone).length;
    S.whTick(); const a = n(); K.castT = -99; S.whTick(); const a2 = n(); for (const x of K.bound) S.rmEnt(x); S.rmEnt(e); return { a, a2 }; }""")
  check(r['a'] == 1 and r['a2'] == 1, 'a Tithe-priest in a fight calls one bound daemon, then waits', r)

  # 7. captives, bowls, channels and chests
  r = J("""() => { const S = __SF, K = S.WHS, P = S.P, cs = [...S.CHESTS.values()].filter(c => { const L = S.levelOf(c.x, c.y); return L && L.dg === 'wyrmhold'; }), out = { chests: cs.length, trapped: cs.every(c => c.trap >= 100) };
    const c = K.captives.find(t => t.zone === 'wh3'), g0 = S.SF.count(P.pack, 'gold'); P.x = c.x; P.y = c.y + 1.3;
    const a = S.whInteract(), g1 = S.SF.count(P.pack, 'gold'), again = S.whInteract(), g2 = S.SF.count(P.pack, 'gold');
    out.paid = g1 - g0; out.twice = g2 - g1; out.freed = c.freed; out.a = a && again; out.art = c.p.id; out.alarm = (c.alarm || []).filter(e => e && !e.gone && e.target === P).map(e => e.type);
    for (const e of c.alarm || []) S.rmEnt(e);
    const w = K.bowls.find(t => t.zone === 'wh4'); P.x = w.x; P.y = w.y + 1.2; const b0 = S.SF.count(P.pack, 'gold'); S.whInteract(); out.bowl = S.SF.count(P.pack, 'gold') - b0; out.bd = !!(w.daemon && !w.daemon.gone && w.daemon.type === 'bound_daemon'); out.taken = w.taken;
    if (w.daemon) S.rmEnt(w.daemon);
    const ch = K.channels.find(t => t.zone === 'wh3'); P.x = (ch.x0 + ch.x1) / 2; P.y = (ch.y0 + ch.y1) / 2; P.slowUntil = 0; S.whTick(); out.slow = P.slowUntil > S.GT; P.slowUntil = 0;
    P.x = c.x + 40; c.back = 1; w.back = 1; S.whTick(); out.back = [c.freed, c.p.id, w.taken]; return out; }""")
  check(r['chests'] >= 8 and r['trapped'], f"every chest in Wyrmhold is trapped ({r['chests']} chests)", r)
  check(r['a'] and r['paid'] >= 150 and r['twice'] == 0 and r['freed'] == 1 and r['art'] == 'wh_cage_open', f"a freed captive pays once ({r['paid']} gold on level 3) and the cage shows open", r)
  check(r['alarm'] == ['tithe_flayer', 'tithe_flayer'], 'the cage door raises the alarm: two flayers come for you', r)
  check(r['bowl'] >= 200 and r['bd'] and r['taken'] == 1, f"an offering bowl pays ({r['bowl']} gold) and calls a bound daemon down on you", r)
  check(r['slow'], 'wading through a blood channel slows you', r)
  check(r['back'] == [0, 'wh_cage_captive', 0], 'cages fill again and bowls are refilled out of sight', r)

  # 8. reduced gore: every gory piece swaps to its twin and back; the option is in Options
  r = J("""() => { const S = __SF, K = S.WHS, ids = () => K.gore.map(p => p.id); const base = ids(); S.SETTINGS.gore = 'reduced'; S.whGoreApply(); const red = ids();
    S.SETTINGS.gore = 'full'; S.whGoreApply(); const back = ids(); const [, h] = S.optionsPanel();
    return { n: base.length, full: base.every(i => !/_rg$/.test(i)), red: red.every(i => /_rg$/.test(i) && S.ENV_SPR[i]), back: back.join() === base.join(), opt: /Reduced gore/.test(h) && /optgore/.test(h),
      kinds: [...new Set(base)].sort() }; }""")
  check(r['n'] >= 40 and r['full'] and r['red'] and r['back'] and r['opt'], f"Reduced gore swaps all {r['n']} gory pieces (heads, blood, carcasses) for their twins and back; the switch is in Options", r)

  # 9. the Tithe kit is used: props from tithe-v1 on every level, the Red Altar in the altar hall
  r = J("""() => { const S = __SF, out = {}; for (const z of ['wh1', 'wh2', 'wh3', 'wh4']) { const L = S.LEVELS.find(L => L.zone === z);
      let n = 0; for (const a of S.whPieces.values()) for (const p of a) if (p.id && /^wh_/.test(p.id) && p.x >= L.x0 && p.x < L.x0 + 90 && p.y >= L.y0 && p.y < L.y0 + 90) n++; out[z] = n; }
    out.altar = !!S.WHS.altar && /^wh_altar/.test(S.WHS.altar.id); out.atlas = !!S.ENV_SPR.wh_altar && !!S.ENV_SPR.wh_altar_rg; return out; }""")
  check(r['altar'] and r['atlas'] and all(r[z] >= 15 for z in Z), f"tithe-kit props dress every level ({', '.join(str(r[z]) for z in Z)}) and the Red Altar stands in its hall", r)

  # 10. screenshots (optional)
  if shots:
    os.makedirs(shots, exist_ok=True)
    J("() => { const S = __SF; S.P.hidden = false; }")
    for gore in ('full', 'reduced'):
      J("g => { __SF.SETTINGS.gore = g; __SF.whGoreApply(); }", gore)
      for dev, vp in [('desktop', {'width': 1280, 'height': 720}), ('phone', {'width': 844, 'height': 390})]:
        if gore == 'reduced' and dev == 'phone': continue
        pg.set_viewport_size(vp)
        for name, js in [
          ('tithe_gate', "() => { const S = __SF, c = S.WHS.captives.find(t => t.zone === 'wh1'); S.P.x = c.x + .5; S.P.y = c.y + 2.5; const o = S.WHS.rooms.wh1[1]; for (const t of ['tithe_acolyte', 'tithe_flayer']) { const e = S.spawnMon(t, 1.5, 1.5); e.pacified = 1e12; e.target = null; e.state = 'idle'; e.x = S.P.x + (t === 'tithe_acolyte' ? -1.5 : 1.5); e.y = S.P.y + .5; } }"),
          ('trophy_halls', "() => { const S = __SF, p = S.WHS.gore.find(q => /heads_chain/.test(q.id) && S.levelOf(Math.floor(q.x), Math.floor(q.y)).zone === 'wh2'); S.P.x = p.x + .5; S.P.y = p.y + 2.5; const e = S.spawnMon('tithe_priest', 1.5, 1); e.pacified = 1e12; e.target = null; e.state = 'idle'; e.x = S.P.x + 1.5; e.y = S.P.y + .5; }"),
          ('slaughter_pits', "() => { const S = __SF, c = S.WHS.channels.find(t => t.zone === 'wh3'); S.P.x = c.x0 + 1; S.P.y = c.y0 + 2.5; }"),
          ('red_altar', "() => { const S = __SF, b = S.WHS.rooms.wh4.find(o => o.boss); for (const e of S.ents) if (e.kind === 'mon' && !e.gone && e.type !== 'archdaemon' && Math.abs(e.x - b.cx) < 18 && Math.abs(e.y - b.cy) < 18) S.rmEnt(e); S.P.x = b.cx + .5; S.P.y = b.cy + 3.5; let m = S.ents.find(e => e.type === 'archdaemon' && !e.gone); if (!m) m = S.spawnMon('archdaemon', 0, 3); m.x = b.cx + .5; m.y = b.y + b.h - 7.5; m.pacified = 1e12; m.target = null; m.state = 'idle'; const h = S.spawnMon('tithe_high_priest', 1, 1); h.x = b.cx - 2; h.y = b.y + b.h - 6.5; h.pacified = 1e12; h.target = null; h.state = 'idle'; for (const q of S.WHS.pools.slice(0, 3)) { q.p.on = 1; q.until = S.GT + 999; } }"),
          ('cave_mouth', "() => { const S = __SF, K = S.WHS; S.P.x = K.stairs.mouth[0] + .5; S.P.y = K.stairs.mouth[1] + 3.5; S.P.stairCd = 1e9; }")]:
          if gore == 'reduced' and name not in ('trophy_halls', 'slaughter_pits', 'red_altar'): continue
          J(js); J("() => { __SF.P.stairCd = 1e9; }"); pg.wait_for_timeout(1500)
          pg.screenshot(path=os.path.join(shots, f'{name}_{dev}{"_reduced_gore" if gore == "reduced" else ""}.png'))
    J("() => { __SF.SETTINGS.gore = 'full'; __SF.whGoreApply(); __SF.P.hidden = true; for (const q of __SF.WHS.pools) { q.p.on = 0; q.until = 0; } }")

  # 11. ore: each level rolls from its own table; better ore deeper; valorite rare; Mining 100 gives coloured ore
  r = J("""() => { const S = __SF, K = S.WHS, R = S.SF.METALS.map(m => m[0]), out = {};
    for (const z of ['wh1', 'wh2', 'wh3', 'wh4']) { const [x, y] = K.veins[z][0]; let s = 0, n = 0, val = 0; for (let i = 0; i < 2000; i++) { S.RES.delete(y * S.GW + x); const o = S.nodeStock(x, y); s += R.indexOf(o.spec); n++; if (o.spec === 'valorite') val++; } out[z] = { rank: s / n, val: val / n }; }
    return out; }""")
  check(r['wh1']['rank'] < r['wh2']['rank'] < r['wh3']['rank'] < r['wh4']['rank'], 'better ore deeper (mean metal rank ' + ', '.join(f"{z} {v['rank']:.2f}" for z, v in r.items()) + ')', r)
  check(all(v['val'] <= .27 for v in r.values()), 'valorite stays a rare roll, even at the Red Altar', r)
  r = J("""() => { const S = __SF, P = S.P, [x, y] = S.WHS.veins.wh4[0]; P.skills.mining.v = 1000; S.SF.addItem(P.pack, S.SF.newItem('pickaxe', 1), { slots: 99, kg: 999 }); P.x = x + .5; P.y = y + 1.5;
    S.RES.delete(y * S.GW + x); const st = S.nodeStock(x, y); st.spec = 'valorite'; for (let i = 0; i < 30; i++) S.finishStroke({ kind: 'node', skill: 'mining', x, y, name: 'rock face' });
    return { ore: P.pack.items.filter(i => /^ore/.test(i.id)).map(i => [i.id, i.qty]) }; }""")
  check(any(i[0] == 'ore_valorite' for i in r['ore']), 'a valorite face at Mining 100 yields valorite ore', r)

  pg.wait_for_timeout(300)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
