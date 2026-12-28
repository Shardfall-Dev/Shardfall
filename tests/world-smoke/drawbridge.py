# The royal drawbridge (src/abeerdoom.js ab_drawbridge, ab_drawchain) in the built game: whoever stands on it is seen, wherever they stand
# (Discord, 2026-12-28: "Your character can get hidden by some of the tiles if you walk right in the center"). Beside it, offline: no spell
# is prepared on the move, and a finished one goes with you (owner, the same day).
# usage: python3 tests/world-smoke/drawbridge.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, json, os
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]; shots = None
if '--shots' in sys.argv: shots = sys.argv[sys.argv.index('--shots') + 1]; args.remove(shots)
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:900])); fails += 0 if ok else 1
# the drawing order at every spot of the deck: nothing flat after the person, the far chain before those who stand clear of it, the near one after
ORDER = """() => { const S = __SF, P = S.P, L = S.PIECES ? [...S.PIECES.values()].flat() : [], of = k => L.filter(p => p.lm === k), deck = of('ab_drawbridge')[0], ch = of('ab_drawchain'), bad = []; let n = 0;
  if (!deck) return { none: true };
  for (let x = 377.6; x <= 384.6; x += .25) for (let y = 988.2; y <= 992.9; y += .25) { if (!S.canStand(P, x, y)) continue; n++; if (deck.d >= x + y) bad.push([x, y]); }
  return { n, bad, chains: ch.map(c => [c.dy, c.d]).sort((a, b) => a[0] - b[0]) }; }"""
PUT = """async ([x, y]) => { const S = __SF, P = S.P; P.x = x; P.y = y; S.WS.clock.setHour(S.GT, 12); await new Promise(r => { let n = 12; const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); }); }"""
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=2 if shots else 1); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(1000)
  r = pg.evaluate(ORDER); check(not r.get('none') and r['n'] > 200 and not r['bad'], 'the deck is drawn under a person at every spot of it', r)
  check(len(r.get('chains', [])) == 2 and r['chains'][0][1] < 1370 and r['chains'][1][1] > 384.6 + 992.9, 'the far chain hangs behind people, the near one in front', r.get('chains'))
  for i, (x, y) in enumerate(((378.4, 990.5), (380, 990.5), (381.5, 990.5), (383.5, 990.5), (379, 992.5), (379, 988.8))):
    pg.evaluate(PUT, [x, y])
    if shots: pg.screenshot(path=os.path.join(shots, f'bridge{i}.png'))
  # offline: every spell in the book, on the move; then one stood still for
  s = pg.evaluate("""() => { const S = __SF, P = S.P, SF = S.SF, MG = SF.MAGERY, bad = []; let n = 0; const clear = () => { for (const e of [...S.ents]) if (e.kind === 'mon') S.rmEnt(e); };
    P.x = 390.5; P.y = 990.5; P.skills.magery.v = 1000; P.base.int = P.int = 100; const book = P.pack.items.find(i => i.id === 'spellbook') || SF.newItem('spellbook', 1); if (!P.pack.items.includes(book)) P.pack.items.push(book); book.spells = MG.SPELLS.map(s => s.id);
    for (const r of new Set(MG.SPELLS.flatMap(s => s.regs))) if (SF.count(P.pack, r) < 5) P.pack.items.push(SF.newItem(r, 5));
    const J = S.JOY, go = n => { J.on = true; J.x0 = 400; J.y0 = 300; J.x = 460; J.y = 330; for (let i = 0; i < n; i++) S.update(.05); J.on = false; }; clear(); S.setRng(() => 0);
    for (const sp of MG.SPELLS) { P.prep = P.held = null; P.spellReadyAt = 0; P.mana = 100; P.x = 390.5; S.castSlot(sp.id); if (!P.prep) { bad.push([sp.n, 'not prepared']); continue; } n++; const x = P.x; go(40); if (P.prep || P.held) bad.push([sp.n, 'still coming']); if (P.x - x < 1) bad.push([sp.n, 'did not move']); }
    P.prep = P.held = null; P.spellReadyAt = 0; P.mana = 100; P.x = 390.5; S.castSlot('magery.05'); for (let i = 0; i < 40 && !P.held; i++) S.update(.05); const ready = !!P.held; go(20);
    return { n, bad, ready, kept: !!P.held }; }""")
  check(s['n'] == 64 and not s['bad'], 'offline: a step breaks the preparation of every one of the 64 spells', s)
  check(s['ready'] and s['kept'], 'a finished spell stays ready while you move', s)
  check(not errs, 'no page errors', errs[:3]); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % fails); sys.exit(1 if fails else 0)
