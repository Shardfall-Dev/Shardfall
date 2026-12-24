# Each dungeon's own dark, flame and air (src/dungeonmood.js, docs/art/DUNGEON_MOOD.md) in the built game (Playwright + Chrome).
# Checks: the six dungeons are six colours of dark (each leans the way its notes say, and no two alike); the old look comes back with
# __DMOOD.set(false) (what ?mood=old does); the rules' light is the same either way; the black rock between halls stays black (the mist
# is light, not a veil); the ground round the player is not much darker than before, so a fight can still be read; Hollowdeep has no air
# (it is the heaviest dungeon to draw); the boss's hall and the stairs down have their light; nothing is added to the world (lights,
# pieces); under Light: Simple nothing of this is drawn.
# usage: python3 tests/world-smoke/dungeonmood.py Shardfall_vX.html [/path/to/chrome]
import sys, json, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:700])); fails += 0 if ok else 1

# for every dungeon, in the middle of the first hall of its first level and in its boss's hall: the mean colour of the lit part of the
# frame, how much of the frame is black, and the lightness of the middle of the view; with the mood and without
LOOK = """async () => { const S = __SF, P = S.P, g = S.LB.getContext('2d'), W = S.LB.width, H = S.LB.height, out = {};
  const grab = () => { const d = g.getImageData(0, 0, W, H).data; let r = 0, gg = 0, b = 0, n = 0, black = 0, mid = 0, mn = 0; const bl = new Uint8Array(W * H);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const s = d[i] + d[i + 1] + d[i + 2]; if (s < 9) { black++; bl[j] = 1; } else { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
      const x = j % W, y = (j - x) / W; if (Math.abs(x - W / 2) < W * .2 && Math.abs(y - H / 2) < H * .2) { mid += s; mn++; } }
    return { rgb: [r / n, gg / n, b / n], black: black / (W * H), mid: mid / mn / 3, bl }; };
  for (const L of S.LEVELS) { const all = S.LEVELS.filter(l => l.dg === L.dg), first = all[0] === L, last = all[all.length - 1] === L; if (!first && !last) continue;
    const D = S.DUNF.lv[L.id], seal = D.floor.find(q => q[0].endsWith('_f_' + S.DUNF_T.KIT[L.dg].seal)), at = last && seal ? [seal[1] + 1, seal[2] + 1] : [D.wall[0].x + 2.5, D.wall[0].y + 2.5]; P.x = at[0]; P.y = at[1];
    const row = { }; for (const on of [false, true]) { __DMOOD.set(on); for (let k = 0; k < 3; k++) { S.render(); await new Promise(r => setTimeout(r, 40)); } const a = grab(); row[on ? 'new' : 'old'] = a; row['dark_' + (on ? 'new' : 'old')] = S.lightNow().dark; }
    let lost = 0, was = 0; for (let j = 0; j < row.old.bl.length; j++) if (row.old.bl[j]) { was++; if (!row.new.bl[j]) lost++; } row.lost = lost / Math.max(1, was); delete row.old.bl; delete row.new.bl;
    const m = __DMOOD.here(); row.hearts = m.hearts.length; row.down = m.down.length; row.fog = !!m.k.fog; row.air = !!(m.k.sparks || m.k.drips || m.k.motes || m.k.glints);
    (out[L.dg] = out[L.dg] || {})[last ? 'last' : 'first'] = row; }
  return out; }"""

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f + '?nights=dark'); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500); J = pg.evaluate
  J("() => { window.requestAnimationFrame = () => 0; for (const m of __SF.ents) if (m.kind === 'mon') { m.pacified = 1e12; m.hidden = true; } }")   # only this test draws, and only the place
  n0 = J("() => [__SF.DUNF.n, [...__SF.PIECES.values()].reduce((a, v) => a + v.length, 0)]")
  R = J(LOOK); n1 = J("() => [__SF.DUNF.n, [...__SF.PIECES.values()].reduce((a, v) => a + v.length, 0)]")
  check(len(R) == 6, 'all six dungeons have a mood', list(R))
  lean = {   # what the lit part of each dungeon leans to: (r, g, b) -> bool
    'bell': lambda c: c[1] > c[0] * 1.12 and c[1] > c[2], 'liarskeep': lambda c: c[2] > c[1] * 1.08 and c[0] > c[1],
    'hollowdeep': lambda c: c[0] >= c[2] and max(c) < min(c) * 1.9, 'giltmaw': lambda c: c[0] > c[2] * 1.7 and c[1] > c[2] * 1.3,
    'sorrowstone': lambda c: c[2] > c[0] * 1.25 and c[2] > c[1], 'wyrmhold': lambda c: c[0] > c[1] * 1.7 and c[0] > c[2] * 1.7 }
  for dg, rows in R.items():
    for where, r in rows.items():
      c = r['new']['rgb']
      check(lean[dg](c), f'{dg} {where}: its dark is its own colour', [round(v) for v in c])
      check(r['dark_new'] == r['dark_old'], f'{dg} {where}: the light the rules use is unchanged', [r['dark_old'], r['dark_new']])
      check(r['lost'] < .02, f'{dg} {where}: the black rock between halls stays black', round(r['lost'], 4))
      check(r['new']['mid'] > r['old']['mid'] * .7, f'{dg} {where}: the ground round the player is not much darker than before', [round(r['old']['mid'], 1), round(r['new']['mid'], 1)])
    check(rows['last']['hearts'] == 1, f'{dg}: the boss hall has its light', rows['last']['hearts'])
    check(rows['first']['down'] >= 1, f'{dg}: the way down glows on the first level', rows['first']['down'])
  hues = {dg: [v / max(1, sum(rows['last']['new']['rgb'])) for v in rows['last']['new']['rgb']] for dg, rows in R.items()}
  print('     hues', {k: [round(x, 3) for x in v] for k, v in hues.items()})
  near = [(a, b) for a in hues for b in hues if a < b and sum(abs(x - y) for x, y in zip(hues[a], hues[b])) < .05]
  check(not near, 'no two dungeons share a colour of dark', near)
  old = {dg: [v / max(1, sum(rows['last']['old']['rgb'])) for v in rows['last']['old']['rgb']] for dg, rows in R.items()}
  spread = lambda H: sum(sum(abs(x - y) for x, y in zip(H[a], H[b])) for a in H for b in H if a < b)
  check(spread(hues) > spread(old) * 1.3, 'the six differ more than they did', [round(spread(old), 3), round(spread(hues), 3)])
  h = R['hollowdeep']['first']; check(not h['fog'] and not h['air'], 'Hollowdeep has no air: no drawing added there', h)
  check(n0 == n1, 'nothing is added to the world', [n0, n1])
  # Light: Simple draws none of it
  r = J("""async () => { const S = __SF, g = S.LB.getContext('2d'); __DAYL.force('simple'); const snap = () => { S.render(); S.render(); const d = g.getImageData(0, 0, S.LB.width, S.LB.height).data; let s = 0; for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) >>> 0; return s; };
      __DMOOD.set(false); const a = snap(); __DMOOD.set(true); const b = snap(); __DAYL.force(null); return [a, b]; }""")
  check(r[0] == r[1], 'under Light: Simple the dungeons are drawn as before', r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('dungeon mood:', 'FAILED' if fails else 'all passed'); sys.exit(1 if fails else 0)
