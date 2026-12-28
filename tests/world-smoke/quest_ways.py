# The way to work outside Abeerdoom (2026-12-26 bug hunt, src/leads.js) in the built game (Playwright + Chrome): boats and ferries are ways as
# the moongates are, a place over the water gets a way too, no step points back at a giver who cannot help, and Interact takes what the work asks for.
# usage: python3 tests/world-smoke/quest_ways.py Shardfall_v0.361.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1
# stand at (x, y) with quest id on step p and a pack; give the once-a-second helpers their second, then read the objective
AT = """([id, x, y, p, pack]) => { const S = __SF, P = S.P; S.closePanel(); P.sel = null; P.x = x; P.y = y; P.pack.items.length = 0; for (const [d, n] of pack || []) P.pack.items.push(S.SF.newItem(d, n));
  S.gqAll()[id] = { s: 'active', p: p || [] }; P.cx.track = id; for (let i = 0; i < 26; i++) S.update(.05); P.x = x; P.y = y; const o = S.questObjective();
  return o && { t: o.t, at: o.at && { n: o.at.name, role: o.at.role, x: Math.round(o.at.x), y: Math.round(o.at.y) }, way: o.way && { n: o.way.n, x: Math.round(o.way.x), y: Math.round(o.way.y) } }; }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1100, 'height': 700}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script("window.requestAnimationFrame = () => 0;")   # the test drives the clock
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate("__CC.quick({ name: 'Tess' })"); pg.wait_for_timeout(300)
  at = lambda *a: pg.evaluate(AT, list(a))
  who = lambda n: pg.evaluate("n => { const e = __SF.ents.find(e => e.kind === 'npc' && e.name.startsWith(n)); return [e.x, e.y + 1.2]; }", n)
  boat = lambda r: bool(r and r['way'] and 'boat to Moonglen' in r['way']['n'])

  r = at('VS1', *who('Adda'), [])
  check(boat(r) and r['at']['n'].startswith('Sela'), 'Word for Moonglen: from Vespar the arrow leads to the boat that sails to Moonglen', r)
  r = pg.evaluate("""() => { const S = __SF, q = S.gqAll().VS1; S.questEvent({ type: 'voyage', kind: 'boat', to: 'the Royal Docks' }); const wrong = q.p[0] || 0; S.questEvent({ type: 'voyage', kind: 'boat', to: 'Moonglen' }); return [wrong, q.p[0]]; }""")
  check(r == [0, 1], 'and only a passage to Moonglen counts', r)
  pg.evaluate("__SF.BDS.to = 'mynoc'"); r = at('VS4', *who('Adda'), [1, 1]); pg.evaluate("__SF.BDS.to = null")
  check(r and not r['way'] and 'Mynoc' in r['at']['n'], 'with a traveller in your care the arrow keeps to roads and water: no moongate carries them', r)
  # played with two characters and as a mage (2026-12-26): a hired vendor, and whose last blow counts
  r = at('VD1', *who('Hal Brightwater'), []); v = pg.evaluate("() => { const S = __SF, v = { kind: 'npc', counter: 'vendor', name: 'Wenna, vendor', x: S.P.x + 6, y: S.P.y, role: 'vendor' }; S.ents.push(v); const o = S.questObjective(); S.ents.splice(S.ents.indexOf(v), 1); return o.at && o.at.name; }")
  check(r and not r['at'] and v == 'Wenna, vendor', 'Another’s Stall: no arrow back to Hal, and to a hired vendor once one is in sight', [r, v])
  r = pg.evaluate("""() => { const S = __SF, G = S.gqAll(); G.WL1 = { s: 'active', p: [1] }; G.DB1 = { s: 'active', p: [] }; const kill = by => { S.questEvent({ type: 'kill', mon: 'sentinel', practice: null, wskill: '', ranged: true, by }); return [G.WL1.p[1] || 0, G.DB1.p[0] || 0]; }; return [kill('spell'), kill('wound'), kill('pet')]; }""")
  check(r == [[1, 0], [2, 1], [3, 1]], 'a kill by spell counts for the Winter Ledger, a bleed or venom also where your own weapon is asked for', r)
  r = pg.evaluate("""() => { const S = __SF, T = S.P.skills.tactics, v0 = T.v, w = (id, v) => { T.v = v * 10; return S.gqWarnText(id); }; const o = { low: w('WL2', 50), high: w('WL2', 80), band: w('WL6K', 100), five: w('WL5', 100), own: w('DB1', 50), none: w('FT1', 10), }; T.v = v0; return o; }""")
  check('Tactics 75' in r['low'] and 'smith' in r['low'] and 'Tactics' not in r['high'] and 'smith' in r['high'] and 'company of three' in r['band'] and 'company of three' in r['five'] and 'smith' in r['own'] and not r['none'], 'dungeon work says what it takes: the Tactics one alone needs, company, and a smith’s armour', r)
  r = at('BN1', 872, 866, [1])
  check(r and r['way'] and 'ferry to' in r['way']['n'], 'The Rope Across the Strait: Dorn, over the water, is a ferry ride away', r)
  r = [at('VS2', *who('Merrin'), []), at('BR1', *who('Ash,'), [])]
  check(all(x and x['at'] and x['at']['n'] == 'Workbench' and x['way'] for x in r), 'Vespar and Brackenwold have no bench: the arrow leads to one, by boat or gate', r)
  r = at('BN3', *who('Old Rowan'), [1], [['marshroot', 2], ['vial', 2]])
  check(r and r['at']['n'] == 'Still' and r['way'], 'Rowan’s draughts: with the roots in the pack, a still', r)
  r = at('MO2', *who('Nettle'), [3])
  check(r and r['at']['n'] == 'Marshroot' and not r['way'], 'Nettle’s roots: the arrow leads to where they grow, not back to Nettle', r)
  r2 = at('MO2', *who('Nettle'), [3], [['marshroot', 4]]); check(r2 and r2['at']['role'], 'and to Nettle with four in the pack', r2)
  r3 = pg.evaluate("""([x, y]) => { const S = __SF, P = S.P; P.pack.items.length = 0; P.sel = null; P.x = x + .5; P.y = y + .5; const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a + .5, y + b + .5]).find(([a, b]) => S.canStand(P, a, b));
    [P.x, P.y] = free; for (let i = 0; i < 26; i++) S.update(.05); S.interact(); const n = P.sel && P.sel.name; S.refreshHud(); return { n, task: P.task && P.task.label }; }""", [r['at']['x'], r['at']['y']])
  check(r3['task'] == 'Foraging' and 'marshroot' in (r3['n'] or ''), 'Interact beside it picks the marshroot, not the flax next to it, and its target card draws', r3)
  r = at('MO3', *who('Pell, innkeeper'), [4], [['fish', 4]]); check(r and not (r['at'] or {}).get('role'), 'Fish Night: with raw fish the arrow leads out to a place for a fire, not to Pell, also for one who may fell no tree there', r)
  r = at('WL5', *who('Old Rowan'), []); check(r and r['way'] and 'Abeerdoom' in r['way']['n'], 'a dungeon over the water has a way too (Sorrowstone from Brackenwold)', r)
  r = pg.evaluate("""() => { const S = __SF, m = S.ANN.mine, L = S.SPAWNS.filter(s => s.workings); return { n: L.length, kinds: L.map(s => s.type), far: L.map(s => Math.round(Math.hypot(s.x - (m.x0 + m.x1) / 2, s.y - m.front))), town: L.some(s => S.protAt(Math.floor(s.x), Math.floor(s.y))) }; }""")
  check(r['n'] == 2 and set(r['kinds']) == {'ratman'} and max(r['far']) <= 190 and not r['town'], 'ratmen live by the old workings outside Mynoc, off town ground', r)
  r = pg.evaluate("""() => { const S = __SF, s = S.SPAWNS.find(s => s.type === 'bellkeeper' || s.type === 'captain'), n = S.ents.find(e => e.name.startsWith('Sister Ilse')); const o = S.surfaceOf(s.x, s.y, n); return { d: Math.round(Math.hypot(o.x - n.x, o.y - n.y)), stair: !!o.stair }; }""")
  check(r['stair'] and r['d'] < 400, 'deep in the Sunken Bell the way back to Abeerdoom is the harbour stair, not the one by Saltmarsh Quay', r)
  r = pg.evaluate("""() => { const S = __SF, P = S.P, d = S.DOORS.find(d => d.col && !d.house && Math.abs(d.x - 1886) < 40 && Math.abs(d.y - 735) < 40); if (!d) return null; d.open = true; P.x = (d.col[0] + d.col[2]) / 2; P.y = (d.col[1] + d.col[3]) / 2;
    const at = S.doorYields(d, 0, P.x, P.y + 1); P.x += 1.2; P.y += 1.2; return { at, off: S.doorYields(d, .5, P.x, P.y) }; }""")
  check(r and r['at'] == 9 and r['off'] == .5, 'standing in an open doorway, Interact is for the person beside you, not the door', r)
  check(not errs, 'no page errors', errs[:4]); b.close()
print('PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
