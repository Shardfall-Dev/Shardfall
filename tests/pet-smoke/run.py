# Pet travel and placement (QA-025 / QA-026): a pet ordered to Stay is left behind by Recall/Gate, and a saved pet is always
# put on legal ground, near where it belongs, never overlapping another pet and never lost.
# usage: python3 tests/pet-smoke/run.py Shardfall_vX.Y.html [/path/to/chrome]
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
SCRIPT = """() => { const S = __SF, P = S.P, out = {};
  const pet = (x, y, order) => { const e = { kind: 'pet', type: 'boar', name: 'boar', x, y, hp: 10, max: 10, state: '', home: { x, y }, order, slots: 1, target: null, id: 97000 + S.ents.length }; S.ents.push(e); return e; };
  const flat = (x, y) => { for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) if (S.BLK[S.tAt(x + dx, y + dy)] || S.tAt(x + dx, y + dy) === S.T.WA) return false; return true; };
  let ox = 0, oy = 0; for (let k = 0; k < 4000 && !ox; k++) { const x = 100 + (k % 60) * 3, y = 100 + Math.floor(k / 60) * 3; if (flat(x, y)) { ox = x; oy = y; } }
  P.x = ox + .5; P.y = oy + .5; for (const e of S.ents.slice()) if (e.kind === 'pet') S.ents.splice(S.ents.indexOf(e), 1);
  // 025: travel leaves Stay pets, takes Follow pets
  const st = pet(P.x + 1, P.y, 'stay'), fo = pet(P.x + 1, P.y + 1, 'follow'); const dest = { x: ox + 30.5, y: oy + 30.5 };
  moveWithFollowers(dest);
  out.stayLeft = st.x === ox + 1.5 && st.y === oy + .5; out.followCame = Math.hypot(fo.x - dest.x, fo.y - dest.y) < 2;
  for (const e of [st, fo]) S.ents.splice(S.ents.indexOf(e), 1);
  // 026: a loaded pet lands on legal ground. Real terrain: find a blocked tile with open ground to its west and stand just before it,
  // so a saved offset of +1 points into the wall.
  const ok = (x, y) => S.canStand({ kind: 'pet', type: 'boar' }, x, y); let wall = null;
  for (let x = 60; x < S.GW - 60 && !wall; x += 1) for (let y = 60; y < S.GH - 60 && !wall; y += 1) if (S.BLK[S.tAt(x, y)] && ok(x - .5, y + .5) && ok(x - 1.5, y + .5) && !ok(x + .5, y + .5)) wall = { x, y };
  out.foundWall = !!wall; if (!wall) return out;
  for (const e of S.ents.slice()) if (e.kind === 'pet') S.ents.splice(S.ents.indexOf(e), 1);
  P.x = wall.x - .5; P.y = wall.y + .5; const saved = { type: 'boar', order: 'follow', dx: 1, dy: 0 };
  const a = petLoadPos(saved, { x: P.x, y: P.y }); out.followLegal = ok(a.x, a.y) && Math.hypot(a.x - P.x, a.y - P.y) < 3;
  // a Stay pet saved inside the wall lands near its own spot (not beside the player 10 tiles off)
  P.x = wall.x - 9.5; P.y = wall.y + .5; const b = petLoadPos({ type: 'boar', order: 'stay', x: wall.x + .5, y: wall.y + .5, dx: 10, dy: 0 }, { x: P.x, y: P.y });
  out.stayNearOwn = ok(b.x, b.y) && Math.hypot(b.x - (wall.x + .5), b.y - (wall.y + .5)) < 3;
  // two following pets do not share a tile
  P.x = wall.x - .5; P.y = wall.y + .5; const p1 = pet(0, 0, 'follow'), q1 = petLoadPos(saved, { x: P.x, y: P.y }); p1.x = q1.x; p1.y = q1.y; const q2 = petLoadPos(saved, { x: P.x, y: P.y });
  out.noOverlap = ok(q2.x, q2.y) && Math.hypot(q1.x - q2.x, q1.y - q2.y) >= .45;
  return out; }"""
errs = []; fails = 0
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 720})
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(600); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'tamer'}); pg.wait_for_timeout(1200)
  out = pg.evaluate(SCRIPT)
  for k in ['stayLeft', 'followCame', 'foundWall', 'followLegal', 'stayNearOwn', 'noOverlap']:
    ok = out.get(k) is True; fails += not ok; print(('ok   ' if ok else 'FAIL ') + k)
  for e in errs: fails += 1; print('FAIL page error: ' + e)
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
