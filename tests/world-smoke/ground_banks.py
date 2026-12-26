# Ground banks offline (owner, 2026-12-18, "we should make 8x8", docs/design/GROUND_BANKS.md), in the built game (Playwright + Chrome).
# Checks: the four Quay training faces share one 8 m square's bank; mining there takes from it and stops with the "worked out" line
# when it runs dry although the face has stock; the other faces of the square refuse, the hover note says so; the square comes back
# full after its time; fishing water has its own bank and bites take from it; survey says what the ground around still holds.
# (the last ten lines are read: mining set to 100 at once also earns three deeds, whose lines may come after the one looked for)
# usage: python3 tests/world-smoke/ground_banks.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600])); fails += 0 if ok else 1

HELP = """const S = __SF, P = S.P, SF = S.SF; const step = sec => { for (let i = 0; i < Math.round(sec / .05); i++) S.update(.05); };
  const tp = (x, y) => { P.x = x; P.y = y; S.JOY.on = false; S.update(.01); }; const lines = () => S.LOG.map(l => l.t || l.text || l.m || String(l));"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(600)
  pg.evaluate("() => { for (const m of __SF.ents) if (m.kind === 'mon') m.pacified = 1e12; }")

  r = pg.evaluate("() => {" + HELP + """
    const keys = S.QUAY_ROCKS.map(([x, y]) => SF.bankKey('mining', x, y)); const out = { oneSquare: new Set(keys).size === 1 };
    P.pack.items.push(SF.newItem('pickaxe', 1)); P.skills.mining.v = 1000; S.setRng(() => .3);
    const [x, y] = S.QUAY_ROCKS[0]; tp(x + .5, y + 1.5); const n = S.nodeAt(x, y); P.sel = n;
    const bk = S.bankOf('mining', x, y); out.size = bk.max; bk.n = bk.max = 2;
    const ore0 = SF.count(P.pack, 'ore'); S.startGather(n); step(12);
    out.ore = SF.count(P.pack, 'ore') - ore0; out.faceLeft = S.nodeStock(x, y).n; out.faceMax = S.nodeStock(x, y).max; out.bank = bk.n; out.t = Math.round(bk.t - S.GT);
    out.last = lines().slice(-10); out.task = !!P.task;
    const [x2, y2] = S.QUAY_ROCKS[1]; tp(x2 + .5, y2 + 1.5); const n2 = S.nodeAt(x2, y2); P.sel = n2; S.startGather(n2); out.task2 = !!P.task; out.other = lines().slice(-1)[0];
    S.skipGT(bk.t - S.GT + 1); S.startGather(n2); out.back = !!P.task; out.fresh = S.bankOf('mining', x2, y2).n; S.update(.01); P.task = null;
    return out; }""")
  check(r['oneSquare'], 'the four Quay training faces lie in one 8 m square', r)
  check(20 <= r['size'] <= 34, f"a starter square holds 2.5-4.25 times a face's stock ({r['size']})", r)
  check(r['ore'] == 2 * 3 and r['bank'] == 0 and r['faceLeft'] == r['faceMax'] - 2, 'two strokes drain a two-stroke square; the face keeps the rest of its stock', r)
  check(not r['task'] and any('worked out for now' in l for l in r['last']), 'the strokes stop with the "worked out" line', r)
  check(240 <= r['t'] <= 480, f"starter ground comes back in 4-8 min ({r['t']} s)", r)
  check(not r['task2'] and 'worked out for now' in (r['other'] or ''), 'another face of the same square refuses', r)
  check(r['back'] and r['fresh'] >= 20, 'after its time the square is back full, with a fresh roll', r)

  r = pg.evaluate("() => {" + HELP + """
    const W = S.T.WA !== undefined ? S.T.WA : null; let spot = null;
    for (let y = 262; y < 345 && !spot; y++) for (let x = 50; x < 140 && !spot; x++) { if (S.tAt(x, y) !== S.T.WA) continue; for (let r = 2; r <= 5 && !spot; r++) for (let a = 0; a < 8; a++) { const px = x + .5 + Math.cos(a / 4 * Math.PI) * r, py = y + .5 + Math.sin(a / 4 * Math.PI) * r; if (S.canStand(P, px, py)) { spot = { x, y, px, py }; break; } } }
    const out = { spot: !!spot }; if (!spot) return out;
    P.pack.items.push(SF.newItem('rod', 1)); P.skills.fishing.v = 1000; tp(spot.px, spot.py);
    const n = S.nodeAt(spot.x, spot.y) || { kind: 'node', x: spot.x, y: spot.y, skill: 'fishing', name: 'water' }; out.skill = n.skill; P.sel = n;
    const bk = S.bankOf('fishing', spot.x, spot.y); out.size = bk.max; bk.n = bk.max = 1; const f0 = SF.count(P.pack, 'fish');
    S.startGather(n); step(12); out.fish = SF.count(P.pack, 'fish') - f0; out.bank = bk.n; out.last = lines().slice(-10); out.task = !!P.task;
    return out; }""")
  check(r['spot'] and r['skill'] == 'fishing', 'fishing water by the Quay', r)
  check(8 <= r.get('size', 0) <= 16, 'a stretch of water holds 8-16 bites', r)
  check(r.get('fish') == 1 and r.get('bank') == 0 and not r.get('task') and any('moved off' in l for l in r.get('last', [])), 'a bite takes from the water\'s bank; a dry stretch says the fish have moved off', r)

  r = pg.evaluate("() => {" + HELP + """
    const [x, y] = S.QUAY_ROCKS[2]; tp(x + .5, y + 1.5); const n = S.nodeAt(x, y); S.startSurvey(n); step(3); return lines().slice(-1)[0]; }""")
  check('The ground around it has about' in (r or ''), 'survey says what the ground around still holds', r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
