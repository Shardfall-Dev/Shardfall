# How long a newcomer's errands take before they pay: the walk of every city errand (giver, each step's arrow, giver again) round the
# walls, at walking and running pace, against what it pays. Offline build. It MOVES the character and sets quest state to read the
# arrows, so it measures distance only and is no playthrough; tools/qa/first_adventure.py plays.
# usage: python3 tools/qa/quest_pace.py Shardfall_vX.html [QUEST ...]
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); f = os.path.abspath(sys.argv[1])
WANT = sys.argv[2:] or 'LT1 BW1 CG1 FT1 WM1 LW1 BK1 FP1 BD1 LS1 MG1 TM1 TJ1 FS1 CF1 HD1 FI1 ED1 RP1 VY1'.split()
os.environ.setdefault('CHROME', CHROME); sys.argv = [sys.argv[0]]
from first_adventure import WAY
LEN = "([tx, ty, stop]) => { const r = (" + WAY + ")([tx, ty, stop]); let m = 0; for (let i = 1; i < r.path.length; i++) m += Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1]); const e = r.path[r.path.length - 1]; return { m, hit: r.hit, left: r.left, end: e }; }"
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 760})
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Pace'}); pg.wait_for_timeout(500)
  sp = pg.evaluate("() => { const S = __SF; return { walk: S.SF.WALK * S.SF.MOVE_SCALE, run: S.SF.SPRINT * S.SF.MOVE_SCALE, start: [S.P.x, S.P.y] }; }"); print('metres a second', sp)
  print('| Errand | Legs (m) | Walk (m) | Walking | Running | Pays | Gold a minute, running |'); print('| --- | --- | --- | --- | --- | --- | --- |')
  for q in WANT:
    g = pg.evaluate("q => { const S = __SF, d = S.GQD[q], n = S.ents.find(e => e.kind === 'npc' && e.role === d.npc && e.town === d.town && (!d.giver || e.name.startsWith(d.giver))); window.__giver = n; const G = S.gqAll(); for (const k in G) delete G[k]; if (d.after) G[d.after] = { s: 'done', p: [] }; G[q] = { s: 'active', p: [], at: 1 }; S.P.cx.track = q; S.P.cx.abAud = { n: 1 }; S.P.x = n.x; S.P.y = n.y + 1.2; return { n: d.steps.length, at: [n.x, n.y], gold: d.reward.gold, name: d.n }; }", q)
    legs, bad = [], ''
    for i in range(g['n'] + 1):
      at = pg.evaluate("([q, i]) => { const S = __SF, d = S.GQD[q]; let a = i < d.steps.length ? d.steps[i].at() : window.__giver; return a && [a.x, a.y]; }", [q, i])
      if not at: continue
      r = pg.evaluate(LEN, [at[0], at[1], 2]); legs.append(r['m']); bad += '' if r['hit'] else f' (no way, {r["left"]:.0f} m short)'
      pg.evaluate("e => { __SF.P.x = e[0]; __SF.P.y = e[1]; }", r['end'])
    m = sum(legs); t = m / sp['run'] / 60
    print(f"| {q} {g['name']} | {' + '.join(f'{x:.0f}' for x in legs)}{bad} | {m:.0f} | {m / sp['walk']:.0f} s | {m / sp['run']:.0f} s | {g['gold']} | {g['gold'] / t:.0f} |" if m > 1 else f"| {q} {g['name']} | at the giver | 0 | 0 s | 0 s | {g['gold']} | |", flush=True)
  b.close()
