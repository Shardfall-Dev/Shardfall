# The first hour as a newcomer (played in one sitting, 2026-12-25) in the built game (Playwright + Chrome). Checks: quest arrows go where the
# work is (the moongate or ferry for travel, the forge for smelting, the deer for sinew) and not back to the giver; inside a dungeon the arrow
# leads to the work and not out again; the Winter Ledger warns a beginner and no lead points back at it; an open door waits for the
# shopkeeper beside you; water nobody chose does not come before a person; a Greenhand wakes whole, a veteran at a quarter.
# usage: python3 tests/world-smoke/first_hour.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 760}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(300)
  J = lambda js, a=None: pg.evaluate(js, a)
  J("""() => { const S = __SF; for (const m of S.ents) if (m.kind === 'mon') m.pacified = 1e12; S.P.hidden = true; S.P.cx.quests = S.P.cx.quests || {};
    window.__at = (id, p, x, y) => { const P = S.P; P.x = x; P.y = y; P.cx.track = id; S.gqAll()[id] = { s: 'active', p, at: 1 }; for (let i = 0; i < 30; i++) S.update(.05); const o = S.questObjective(); return { t: o.t, n: o.at && o.at.name, x: o.at && o.at.x, y: o.at && o.at.y, kind: o.at && o.at.kind }; }; }""")

  r = J("() => __at('VY1', [0], 640.5, 1000.5)")
  check(r['n'] == 'Moongate' and abs(r['x'] - 654) < 1 and abs(r['y'] - 1008) < 1, 'travel by gate or boat: the arrow goes to the moongate by the East Gate, not back to the magister', r)
  r = J("() => __at('BN1', [0, 0, 0], 847.5, 852.5)")
  check(r['n'] == 'The ferry' and 860 < r['x'] < 892, 'cross on the ferry: the arrow goes to the ferry', r)
  r = J("() => __at('BN1', [1, 1, 0], 950.5, 905.5)")
  check(r['kind'] != 'npc' and 'Maeve' not in (r['n'] or ''), 'bring 4 sinew with none in the pack: the arrow goes to the deer', r)
  r = J("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('sinew', 4), 9999); return __at('BN1', [1, 1, 0], 950.5, 905.5); }")
  check('Maeve' in (r['n'] or ''), 'with the sinew in the pack it goes back to Maeve', r)
  r = J("() => { const g = __SF.workplace(['forge'], { id: 'MY1', npc: 'smith', town: 'mynoc', giver: 'Brega' }, 'Forge'); return g && [g.name, g.x, g.y]; }")
  check(r and r[0] == 'Forge', 'a forge is found for the smelting', r)

  d = J("""() => { const S = __SF, lv = (x, y) => S.levelAt(Math.floor(x), Math.floor(y)), site = S.STAIRS.find(s => !s.dg && !lv(s.x, s.y) && s.y > 600), out = __at('WL1', [1, 0], site.x + 8.5, site.y + .5);
    const one = __at('WL1', [1, 0], site.to.x, site.to.y), s1 = S.STAIRS.find(s => lv(s.x, s.y) === 1 && lv(s.to.x, s.to.y) === 2), two = __at('WL1', [1, 0], s1.to.x, s1.to.y);
    return { site: [site.x, site.y], out, one, s1: [s1.x, s1.y], two, lvl: lv(two.x + .5, two.y + .5) }; }""")
  check([d['out']['x'], d['out']['y']] == d['site'], 'outside the Sunken Bell the arrow marks the stair itself', d)
  check([d['one']['x'], d['one']['y']] == d['s1'], 'on its first floor the arrow goes to the stair down, not the way out', d)
  check(d['lvl'] == 2, 'on its second floor it goes to the sentinels there', d)

  r = J("""() => { const S = __SF, P = S.P, q = S.gqAll(); for (const k in q) delete q[k]; P.x = 426.5; P.y = 1066.5; P.cx.track = null; P.cx.recHide = false; P.cx.abAud = { n: 1 }; const gh0 = P.greenhand; P.greenhand = { s: 0, end: null }; P.skills.tactics.v = 300;
    q.WL1 = { s: 'active', p: [1, 0], at: 9 }; const hard = S.gqTooHard('WL1'); q.BK1 = { s: 'done' }; S.gqLead('BK1'); const low = P.cx.track; P.cx.track = null; P.skills.tactics.v = 450; const fit = !S.gqTooHard('WL1'); S.gqLead('BK1'); P.greenhand = gh0; return { hard, low, fit, high: P.cx.track }; }""")
  check(r['hard'] and r['low'] != 'WL1' and r['fit'] and r['high'] == 'WL1', 'a lead points back at the Winter Ledger only from Tactics 40', r)

  r = J("""() => { const S = __SF, P = S.P; let best = null; for (const n of S.ents) { if (n.kind !== 'npc' || n.gone) continue; for (const d of S.DOORS) { const m = d.axis === 'z' ? [d.x, d.y + .5] : [d.x + .5, d.y], k = Math.hypot(n.x - m[0], n.y - m[1]); if (k > 2.8 && k < 3.7 && (!best || k < best.k)) best = { n, d, k, m }; } }
    if (!best) return null; const { n, d, m, k } = best, t = 1.3 / k; if (!d.open) S.setDoor(d, true); d.cd = 0; P.x = m[0] + (n.x - m[0]) * t; P.y = m[1] + (n.y - m[1]) * t; P.sel = null; P.ghost = false; S.interact(); return { who: n.name, open: d.open, sel: P.sel && P.sel.name }; }""")   # 1.3 m inside the door, the keeper further off than the door
  check(r and r['open'] and r['sel'], 'an open door waits: Interact talks to the person in reach on your side of it', r)

  r = J("""() => { const S = __SF, P = S.P, max = S.SF.maxHp(P), go = () => { P.ghost = true; P.hp = 0; S.resurrect({ x: 426.5, y: 1067.5 }); return Math.round(100 * P.hp / max); }; const g = P.greenhand; P.greenhand = { s: 0, end: null }; const green = go(); P.greenhand = { s: 0, end: 'veteran' }; const vet = go(); P.greenhand = g; return { green, vet }; }""")
  check(r['green'] == 100 and 24 <= r['vet'] <= 27, 'a Greenhand wakes whole, a veteran at a quarter', r)
  check(not errs, 'no page errors', errs[:5]); b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
