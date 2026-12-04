# Sorrowstone (src/sorrowstone.js) in the built game (Playwright + Chrome): the tier-5 dungeon, a crypt city of shame and grief.
# Checks: the crypt mouth is open (a stair, no "sealed" message) and its map badge lights up, stairs go mouth → level 1 → 2 → 3 → 4 and
# back up with no loading screen, every hall, stair, rock face, tomb and shrine can be walked to, the levels sit in their own sea pockets,
# creatures get harder with depth (above Gilt Maw) and are only existing ones or colour variants of them, the Lich of Sorrowstone waits in
# the throne hall, is a pale Lich Lord above the Gilded Wyrm and raises grave knights twice that crumble, every chest is trapped, tombs pay
# grave goods, can wake their dead and bring a mourning wraith on the shameless, shrines heal and forgive, the crypt-kit art is used, every
# rock face rolls from its level's table (better deeper, valorite rare), and nothing throws.
# usage: python3 tests/sorrowstone-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.148.html')
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1

BFS = """(st) => { const S = __SF, seen = new Set([st + '']), q = [st];
  while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (seen.has(k)) continue; seen.add(k); if (S.BLK[S.tAt(nx, ny)] || !S.canStand(nx + .5, ny + .5, { kind: 'mon' })) continue; q.push([nx, ny]); } }
  return seen; }"""
Z = ['sr1', 'sr2', 'sr3', 'sr4']

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)
  J("() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; }")
  J("() => { window.__srBFS = " + BFS + "; }")

  # 1. layout: four levels in their own sea pockets, halls, stairs, the throne hall
  r = J("""() => { const S = __SF, K = S.SRS, z = ['sr1', 'sr2', 'sr3', 'sr4'];
    const lv = z.map(k => { const o = K.rooms[k][0], L = S.levelOf(o.cx, o.cy); return L && [L.dg, L.zone, L.grade, S.zoneAt(o.cx, o.cy)]; });
    const sp = S.SPAWNS.filter(s => s.dg === 'sorrowstone'), Ls = S.LEVELS.filter(L => L.dg === 'sorrowstone');
    return { lv, rooms: z.map(k => K.rooms[k].length), veins: z.map(k => K.veins[k].length), boss: K.rooms.sr4.filter(o => o.boss).length,
      lich: sp.filter(s => s.type === 'sorrow_lich').map(s => [s.boss, S.levelOf(Math.floor(s.x), Math.floor(s.y)).zone]),
      mouth: S.tAt(K.stairs.mouth[0], K.stairs.mouth[1]) === S.T.SD, stairs: S.STAIRS.filter(s => s.dg === 'sorrowstone').length,
      tombs: z.map(k => K.tombs.filter(t => t.zone === k).length), shrines: z.map(k => K.shrines.filter(t => t.zone === k).length),
      regions: [...new Set(sp.map(s => s.region))].sort(), inMap: Ls.every(L => L.x0 >= 0 && L.y0 >= 0 && L.x0 + 90 <= 2620 && L.y0 + 90 <= 1520),
      sea: Ls.every(L => [[-3, -3], [92, -3], [-3, 92], [92, 92]].every(([dx, dy]) => S.tAt(L.x0 + dx, L.y0 + dy) === S.T.WA || S.levelOf(L.x0 + dx, L.y0 + dy))),
      apart: Ls.every(L => S.LEVELS.every(M => M === L || Math.abs(M.x0 - L.x0) >= 90 || Math.abs(M.y0 - L.y0) >= 90)) }; }""")
  check([x and x[:3] for x in r['lv']] == [['sorrowstone', z, 3] for z in Z] and [x[3] for x in r['lv']] == Z, 'four Sorrowstone levels with their zones and mining grades', r['lv'])
  check(r['apart'] and r['inMap'] and r['sea'], 'the levels sit inside the map, in open sea, and overlap no other dungeon pocket', r)
  check(all(n >= 6 for n in r['rooms']) and r['boss'] == 1 and r['lich'] == [[True, 'sr4']], f"halls {r['rooms']}, one throne hall, the Lich spawns there", r)
  check(r['veins'][0] < r['veins'][1] <= r['veins'][2] < r['veins'][3], f"more rock faces deeper: {r['veins']}", r['veins'])
  check(r['mouth'] and r['stairs'] == 8, 'the crypt mouth is a stair, eight stair links', r)
  check(all(n >= 2 for n in r['tombs']) and all(n >= 1 for n in r['shrines']), f"tombs {r['tombs']} and shrines {r['shrines']} on every level", r)
  check(r['regions'] == ['dungeon:' + z for z in Z], 'creatures belong to one ecosystem region per level', r['regions'])

  # 2. every hall, the next stair, every rock face, tomb and shrine can be reached on foot
  r = J("""() => { const S = __SF, K = S.SRS, out = {};
    for (const [z, st, goal] of [['sr1', K.stairs.e1, K.stairs.d1], ['sr2', K.stairs.u2, K.stairs.d2], ['sr3', K.stairs.u3, K.stairs.d3], ['sr4', K.stairs.u4, null]]) {
      const seen = __srBFS(st), R = K.rooms[z], walk = (x, y) => seen.has(x + ',' + y) && !S.BLK[S.tAt(x, y)] && S.canStand(x + .5, y + .5, { kind: 'mon' });
      const near = (q, d) => { for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (Math.hypot(dx, dy) <= d && walk(Math.floor(q.x + dx), Math.floor(q.y + dy))) return true; return false; };
      out[z] = { rooms: R.filter(o => walk(o.cx, o.cy) || walk(o.cx + 1, o.cy + 1)).length + '/' + R.length, goal: goal ? walk(goal[0], goal[1] + 1) : true,
        veins: K.veins[z].filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => walk(x + dx, y + dy))).length + '/' + K.veins[z].length,
        tombs: K.tombs.filter(t => t.zone === z && near(t, 1.8)).length + '/' + K.tombs.filter(t => t.zone === z).length,
        shrines: K.shrines.filter(t => t.zone === z && near(t, 1.7)).length + '/' + K.shrines.filter(t => t.zone === z).length,
        boss: z === 'sr4' ? (() => { const s = S.SPAWNS.find(s => s.type === 'sorrow_lich'); return walk(Math.floor(s.x), Math.floor(s.y)) || walk(Math.floor(s.x), Math.floor(s.y) - 1); })() : true }; }
    return out; }""")
  ok = all(v[k].split('/')[0] == v[k].split('/')[1] for v in r.values() for k in ('rooms', 'veins', 'tombs', 'shrines')) and all(v['goal'] and v['boss'] for v in r.values())
  check(ok, 'every hall, the next stair, every rock face, tomb and shrine, and the Lich, can be reached', r)

  # 3. the stairs: mouth → 1 → 2 → 3 → 4 and back up, instantly; the mouth no longer answers "sealed"; the badge is lit
  r = J("""() => { const S = __SF, K = S.SRS, P = S.P, at = () => S.zoneAt(Math.floor(P.x), Math.floor(P.y)), out = [];
    const go = s => { P.x = s[0] + .5; P.y = s[1] + .5; P.stairCd = 0; S.update(.05); out.push(at()); };
    go(K.stairs.mouth); const fade = P.stairT !== undefined; go(K.stairs.d1); go(K.stairs.d2); go(K.stairs.d3); go(K.stairs.u4); go(K.stairs.u3); go(K.stairs.u2); go(K.stairs.e1);
    return { out, fade }; }""")
  check(r['out'] == ['sr1', 'sr2', 'sr3', 'sr4', 'sr3', 'sr2', 'sr1', 'site_sorrowstone'] and r['fade'], 'stairs: the crypt mouth → mourning court → ossuary → bone cloisters → weeping throne, and back up', r)
  r = J("""() => { const S = __SF, K = S.SRS, P = S.P; P.x = K.stairs.mouth[0] + .5; P.y = K.stairs.mouth[1] + 2.2; P.stairCd = 1e9; const can = S.frontierCanInteract();
    const g = S.FRONT.sites.find(o => o.id === 'wyrmhold'); P.x = g.x + .5; P.y = g.y + .5; const other = S.frontierCanInteract();
    const badge = dungeonList().filter(d => /Sorrowstone/.test(d.n)).map(d => d.open); return { can, other, badge }; }""")
  check(r['can'] is False and r['other'] is False, 'the mouth no longer answers "sealed" (and no mouth does: Wyrmhold, the last, is open too)', r)
  check(r['badge'] == [True], 'the map badge for Sorrowstone shows it open', r)

  # 4. difficulty rises with depth and sits above Gilt Maw's; only existing undead and colour variants of them
  r = J("""() => { const S = __SF, out = {}; for (const z of ['sr1', 'sr2', 'sr3', 'sr4', 'gm1', 'gm3']) { const sp = S.SPAWNS.filter(s => s.region === 'dungeon:' + z && !s.boss); const d = sp.map(s => S.MON[s.type].diff * s.max);
      out[z] = { mean: d.reduce((a, b) => a + b, 0) / sp.reduce((a, s) => a + s.max, 0), types: [...new Set(sp.map(s => s.type))].sort() }; } return out; }""")
  m = {z: r[z]['mean'] for z in r}
  check(m['sr1'] < m['sr2'] < m['sr3'] < m['sr4'] and m['sr1'] > m['gm1'] and m['sr4'] > m['gm3'], 'creatures get harder with depth, above Gilt Maw: ' + ', '.join(f"{z} {v:.1f}" for z, v in m.items()), r)
  allowed = ('skeletal_knight', 'mummy', 'ghoul', 'lich', 'pale_wraith', 'grave_knight', 'elder_lich')
  check(all(t in allowed for z in Z for t in r[z]['types']), 'only undead: existing ones and colour variants (pale wraith, grave knight, elder lich)', r)
  r = J("""() => { const S = __SF; return ['pale_wraith', 'grave_knight', 'elder_lich', 'risen_knight', 'sorrow_lich'].map(k => [k, S.BALIAS[k], S.MON[k].bsVari, !!S.ECO[k], S.SF.SK.CREATURE_DIFF[k] === S.MON[k].diff]); }""")
  base = {'pale_wraith': 'wraith', 'grave_knight': 'skeleton', 'elder_lich': 'lich_lord', 'risen_knight': 'skeleton', 'sorrow_lich': 'lich_lord'}
  check(all(x[1] == base[x[0]] and x[2] == 1 and x[3] and x[4] for x in r), 'every variant paints an existing sheet through its colour mask and has an ecology and skill difficulty', r)

  # 5. the Lich: a pale boss Lich Lord above the Gilded Wyrm; raises two grave knights at 2/3 and two more at 1/3, once each; they crumble
  pg.wait_for_timeout(300)
  r = J("""() => { const S = __SF, K = S.SRS, P = S.P, d = S.MON.sorrow_lich, b = K.rooms.sr4.find(o => o.boss); P.x = b.cx + .5; P.y = b.cy + .5; const m = S.spawnMon('sorrow_lich', 0, 4);
    const out = { boss: !!d.boss, hp: d.hp, wyrm: S.MON.gilded_wyrm.hp, big: d.h > S.MON.lich_lord.h && d.artScale > S.MON.lich_lord.artScale, caster: d.ranged2 && d.ranged2.magic, m: !!m };
    const n = () => S.ents.filter(e => e.type === 'risen_knight' && !e.gone).length;
    m.hp = m.max * .6; S.srTick(); out.a = n(); S.srTick(); out.a2 = n(); m.hp = m.max * .3; S.srTick(); out.b = n(); S.srTick(); out.b2 = n();
    for (const e of S.SRS.risen) e.srFade = 1; S.srTick(); out.left = n(); out.loot = Object.keys(S.MON.risen_knight.loot).length; S.rmEnt(m); return out; }""")
  check(r['boss'] and r['hp'] > r['wyrm'] and r['big'] and r['m'] and r['caster'] >= 7, f"the Lich of Sorrowstone is a big casting boss ({r['hp']} hp, above the Gilded Wyrm's {r['wyrm']})", r)
  check(r['a'] == 2 and r['a2'] == 2 and r['b'] == 4 and r['b2'] == 4 and r['left'] == 0 and r['loot'] == 0, 'it raises two grave knights at two thirds and two more at one third (once each); they carry nothing and crumble', r)

  # 6. shame and grief: every chest trapped; a tomb pays grave goods once, can wake its dead; the third tomb on a level brings a mourner;
  #    a shrine heals, cures and forgives, then burns down; tombs close and shrines relight out of sight; the art swaps with them
  r = J("""() => { const S = __SF, K = S.SRS, P = S.P, cs = [...S.CHESTS.values()].filter(c => { const L = S.levelOf(c.x, c.y); return L && L.dg === 'sorrowstone'; });
    const ts = K.tombs.filter(t => t.zone === 'sr3'), g0 = S.SF.count(P.pack, 'gold'); K.shame.sr3 = 0; const out = { chests: cs.length, trapped: cs.every(c => c.trap >= 95) };
    const t = ts[0]; P.x = t.x; P.y = t.y + 1.3; const a = S.srInteract(), g1 = S.SF.count(P.pack, 'gold'), again = S.srInteract(), g2 = S.SF.count(P.pack, 'gold');
    out.paid = g1 - g0; out.twice = g2 - g1; out.open = t.open; out.a = a && again; out.art = t.p.id;
    const wr = () => S.ents.filter(e => e.type === 'pale_wraith' && !e.gone && e.target === P).length, w0 = wr();
    S.srRob(ts[1]); out.before = wr() - w0; S.srRob(ts[2]); out.after = wr() - w0; out.shame = K.shame.sr3;
    let woke = 0; for (let i = 0; i < 40; i++) { const q = ts[3]; q.open = 0; q.woke = null; q.mourner = null; S.srRob(q); if (q.woke) { woke++; S.rmEnt(q.woke); } if (q.mourner) S.rmEnt(q.mourner); } out.woke = woke;
    for (const e of S.ents) if (e.kind === 'mon' && e.target === P && !e.gone) S.rmEnt(e);
    const s = K.shrines.find(q => q.zone === 'sr3'); P.x = s.x; P.y = s.y + 1.2; P.hp = 5; P.mana = 0; P.poisonImmune = 0; S.srApplyPoison(P, 2);
    const pr = S.srInteract(); out.pray = [pr, P.hp >= S.SF.maxHp(P), P.mana >= S.SF.maxMana(P), !P.poison, K.shame.sr3, s.lit, s.p.id]; P.hp = 3; S.srInteract(); out.spent = P.hp;
    P.x = s.x + 40; for (const q of K.tombs) q.back = 1; s.back = 1; S.srTick(); out.closed = K.tombs.every(q => !q.open) && ts[0].p.id === 'sr_sarcophagus'; out.relit = [s.lit, s.p.id]; return out; }""")
  check(r['chests'] >= 8 and r['trapped'], f"every chest in Sorrowstone is trapped ({r['chests']} chests)", r)
  check(r['a'] and r['paid'] >= 90 and r['twice'] == 0 and r['open'] == 1 and r['art'] == 'sr_sarcophagus_open', f"a tomb pays grave goods once ({r['paid']} gold on level 3) and shows its lid off", r)
  check(r['before'] == 0 and r['after'] == 1, 'two tombs on a level are borne; the third brings a pale wraith mourning the dead', r)
  check(5 <= r['woke'] <= 35, f"a tomb sometimes wakes its dead ({r['woke']} of 40)", r)
  check(r['pray'][:5] == [True, True, True, True, 0] and r['pray'][5] == 0 and r['pray'][6] == 'sr_shrine_out' and r['spent'] == 3, 'a shrine heals, restores mana, cures and forgives the level\'s shame, then burns down', r)
  check(r['closed'] and r['relit'] == [1, 'sr_shrine_lit'], 'robbed tombs close and shrines relight out of sight', r)

  # 7. the crypt kit is used: props from crypt-v1 on every level, the Weeping Throne in the throne hall
  r = J("""() => { const S = __SF, out = {}; for (const z of ['sr1', 'sr2', 'sr3', 'sr4']) { const L = S.LEVELS.find(L => L.zone === z);
      let n = 0; for (const a of S.srPieces.values()) for (const p of a) if (p.id && /^sr_/.test(p.id) && p.x >= L.x0 && p.x < L.x0 + 90 && p.y >= L.y0 && p.y < L.y0 + 90) n++; out[z] = n; }
    out.throne = !!S.SRS.throne && S.SRS.throne.id === 'sr_throne'; out.atlas = !!S.ENV_SPR.sr_throne; return out; }""")
  check(r['throne'] and r['atlas'] and all(r[z] >= 15 for z in Z), f"crypt-kit props dress every level ({', '.join(str(r[z]) for z in Z)}) and the Weeping Throne stands in its hall", r)

  # 8. screenshots (optional)
  if shots:
    os.makedirs(shots, exist_ok=True)
    for dev, vp in [('desktop', {'width': 1280, 'height': 720}), ('phone', {'width': 844, 'height': 390})]:
      pg.set_viewport_size(vp)
      for name, js in [
        ('mourning_court', "() => { const S = __SF, t = S.SRS.tombs.find(t => t.zone === 'sr1'); S.P.x = t.x + .5; S.P.y = t.y + 2.5; }"),
        ('ossuary', "() => { const S = __SF, o = S.SRS.rooms.sr2[3]; S.P.x = o.cx + .5; S.P.y = o.cy + .5; }"),
        ('bone_cloisters', "() => { const S = __SF, s = S.SRS.shrines.find(t => t.zone === 'sr3'); S.P.x = s.x + .5; S.P.y = s.y + 2.5; }"),
        ('weeping_throne', "() => { const S = __SF, b = S.SRS.rooms.sr4.find(o => o.boss); for (const e of S.ents) if (e.kind === 'mon' && !e.gone && e.type !== 'sorrow_lich' && Math.abs(e.x - b.cx) < 18 && Math.abs(e.y - b.cy) < 18) S.rmEnt(e); S.P.x = b.cx + .5; S.P.y = b.cy + 3.5; let m = S.ents.find(e => e.type === 'sorrow_lich' && !e.gone); if (!m) m = S.spawnMon('sorrow_lich', 0, 3); m.x = b.cx + .5; m.y = b.y + b.h - 6.5; m.pacified = 1e12; m.target = null; m.state = 'idle'; }"),
        ('crypt_mouth', "() => { const S = __SF, K = S.SRS; S.P.x = K.stairs.mouth[0] + .5; S.P.y = K.stairs.mouth[1] + 3.5; S.P.stairCd = 1e9; }")]:
        J(js); J("() => { __SF.P.stairCd = 1e9; }"); pg.wait_for_timeout(1500)
        pg.screenshot(path=os.path.join(shots, f'{name}_{dev}.png'))

  # 9. ore: each level rolls from its own table; better ore deeper; valorite rare; Mining 100 gives coloured ore
  r = J("""() => { const S = __SF, K = S.SRS, R = S.SF.METALS.map(m => m[0]), out = {};
    for (const z of ['sr1', 'sr2', 'sr3', 'sr4']) { const [x, y] = K.veins[z][0]; let s = 0, n = 0, val = 0; for (let i = 0; i < 2000; i++) { S.RES.delete(y * S.GW + x); const o = S.nodeStock(x, y); s += R.indexOf(o.spec); n++; if (o.spec === 'valorite') val++; } out[z] = { rank: s / n, val: val / n }; }
    return out; }""")
  check(r['sr1']['rank'] < r['sr2']['rank'] < r['sr3']['rank'] < r['sr4']['rank'], 'better ore deeper (mean metal rank ' + ', '.join(f"{z} {v['rank']:.2f}" for z, v in r.items()) + ')', r)
  check(all(v['val'] <= .1 for v in r.values()), 'valorite stays rare', r)
  r = J("""() => { const S = __SF, P = S.P, [x, y] = S.SRS.veins.sr4[0]; P.skills.mining.v = 1000; S.SF.addItem(P.pack, S.SF.newItem('pickaxe', 1), { slots: 99, kg: 999 }); P.x = x + .5; P.y = y + 1.5;
    S.RES.delete(y * S.GW + x); const st = S.nodeStock(x, y); st.spec = 'verite'; for (let i = 0; i < 30; i++) S.finishStroke({ kind: 'node', skill: 'mining', x, y, name: 'rock face' });
    return { ore: P.pack.items.filter(i => /^ore/.test(i.id)).map(i => [i.id, i.qty]) }; }""")
  check(any(i[0] == 'ore_verite' for i in r['ore']), 'a verite face at Mining 100 yields verite ore', r)

  pg.wait_for_timeout(300)
  check(not errs, 'no page errors', errs[:5])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
