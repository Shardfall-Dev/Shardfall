"""Dungeon furnishing (src/dungeonfurnish.js): pictures only. Loads the world with the halls as they were (?dungeons=old) and furnished, and checks
that floors, blocking, spawners, chests, stairs, levers and props are the same; that every wall piece stands against solid rock and nothing stands
on a stair, chest, lamp, ore, false wall or blood channel; that whoever stands before a wall piece is drawn over it; and that it draws.

    python tests/world-smoke/dungeonfurnish.py Shardfall_vX.html [chrome]"""
import os, sys
from playwright.sync_api import sync_playwright
html = os.path.abspath(sys.argv[1]); exe = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome'); fails = []
def check(ok, what): print(('ok   ' if ok else 'FAIL ') + what); ok or fails.append(what)
WORLD = """() => { const S = __SF, D = S.DUNF_T, o = {}; let t = 0, c = 0; const A = D.LEVELS;
  for (const L of A) for (let y = L.y0; y < L.y0 + D.LV; y++) for (let x = L.x0; x < L.x0 + D.LV; x++) { t = (t * 31 + S.tAt(x, y)) >>> 0; if (S.colBlocked(x + .5, y + .5, .3)) c = (c * 31 + y * 7919 + x) >>> 0; }
  return { tiles: t, blocking: c, spawners: JSON.stringify(S.SPAWNS.map(s => [s.type, s.x, s.y, s.r, s.max])), chests: JSON.stringify([...D.CHESTS.entries()].map(([k, c]) => [k, c.tier])), stairs: JSON.stringify(D.STAIRS), levers: JSON.stringify(D.LK.levers.map(l => [l.x, l.y, l.zone])), props: [...D.PIECES.values()].reduce((a, p) => a + p.length, 0) }; }"""
PLACED = """() => { const S = __SF, D = S.DUNF_T, T = S.T, bad = [], lv = {};
  for (const L of D.LEVELS) { const F = D.DUNF.lv[L.id]; if (!F) { lv[L.zone] = 0; continue; } lv[L.zone] = F.wall.length + F.floor.length; const K = D.KIT[L.dg];
    for (const q of F.wall) { const [, w, , dep] = K.wall.find(k => k[0] === q.name) || [K.land, K.down].find(k => k && k[0] === q.name); if (!D.ENV_SPR[q.id]) bad.push('no art ' + q.id);
      for (let s = -w / 2 + .05; s < w / 2; s += .3) { const x = q.n ? q.x + s : q.x, y = q.n ? q.y : q.y + s; if (S.tAt(Math.floor(q.n ? x : x - 1), Math.floor(q.n ? y - 1 : y)) !== T.WL) bad.push(q.id + ' not against rock ' + [x, y]); const t = S.tAt(Math.floor(x + (q.n ? 0 : dep / 2)), Math.floor(y + (q.n ? dep / 2 : 0))); if (t !== T.CF) bad.push(q.id + ' on tile ' + t); }
      for (const f of Object.values(D.LK.falseWalls)) for (const [x, y] of f) if (Math.hypot(x + .5 - q.x, y + .5 - q.y) < w / 2 + 1) bad.push(q.id + ' at a false wall'); }
    for (const [id, x, y] of F.floor) { if (!D.ENV_SPR[id]) bad.push('no art ' + id); if (!/seal|mosaic/.test(id) && S.tAt(Math.floor(x), Math.floor(y)) !== T.CF) bad.push(id + ' on tile ' + S.tAt(Math.floor(x), Math.floor(y))); }
    for (const q of [...F.wall.map(q => [q.id, q.x, q.y]), ...F.floor.filter(f => !/mosaic|seal/.test(f[0]))]) for (const st of D.STAIRS) if (Math.hypot(st.x + .5 - q[1], st.y + .5 - q[2]) < 1) bad.push(q[0] + ' on a stair'); }
  // whoever stands before a piece (his feet as near the wall as walking allows) sorts over the strip he stands in
  for (const id in D.DUNF.lv) for (const q of D.DUNF.lv[id].wall) { const vis = []; D.vis(vis, +id, D.SX(q.x, q.y) - 300, D.SY(q.x, q.y) - 300, 600, 600);
    for (const v of vis) { if (!q.strips.includes(v)) continue; const c = v.p.X + v.p.o + v.p.w / 2; for (let s = -1.2; s <= 1.2; s += .2) { const ex = q.n ? q.x + s : q.x + .27, ey = q.n ? q.y + .27 : q.y + s; if (Math.abs(D.SX(ex, ey) - c) <= 8 && ex + ey < v.d) bad.push(q.id + ' hides whoever stands before it'); } } }
  return { bad: [...new Set(bad)].slice(0, 12), lv }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=exe, args=['--no-sandbox']); err = []; r = {}
    for q in ('?dungeons=old', ''):
        pg = b.new_page(viewport={'width': 900, 'height': 620}); pg.on('pageerror', lambda e: err.append(str(e))); pg.goto('file://' + html + q); pg.wait_for_timeout(900)
        pg.evaluate("o => __CC.quick(o)", {'name': 'Tess'}); pg.wait_for_timeout(1500); r[q] = pg.evaluate(WORLD)
    for k in r['']: check(r[''][k] == r['?dungeons=old'][k], k + ' are the same with and without the furnishing')
    o = pg.evaluate(PLACED); check(not o['bad'], 'pieces stand where they may %s' % o['bad']); print('     pieces a level:', o['lv'])
    check(all(n >= 25 for n in o['lv'].values()), 'every level of every dungeon is furnished')
    land = pg.evaluate("() => { const D = __SF.DUNF_T, o = {}; for (const L of D.LEVELS) { const q = D.DUNF.lv[L.id]; if (q && q.land) (o[L.dg] = o[L.dg] || []).push([L.zone, q.land.id]); } return o; }")
    check(sorted(land) == ['bell', 'giltmaw', 'liarskeep', 'sorrowstone', 'wyrmhold'] and all(len(v) == 1 for v in land.values()), "each dungeon but Hollowdeep has its one great piece, in the boss's hall %s" % land)
    down = pg.evaluate("() => { const S = __SF, D = S.DUNF_T, miss = [], got = {}; for (const L of D.LEVELS) { if (!D.KIT[L.dg].down) continue; for (const t of D.STAIRS) { if (t.x < L.x0 || t.x >= L.x0 + D.LV || t.y < L.y0 || t.y >= L.y0 + D.LV || S.tAt(t.x, t.y) !== S.T.SD) continue; const q = D.DUNF.lv[L.id] && D.DUNF.lv[L.id].down; if (!q) miss.push(L.zone); else got[L.zone] = +Math.hypot(q.x - t.x - .5, q.y - t.y - .5).toFixed(1); } } return { miss, got }; }")
    check(not down['miss'] and len(down['got']) >= 5, 'a piece stands by every stair down %s' % down)
    ms = pg.evaluate("""async () => { const S = __SF, D = S.DUNF_T, out = {}; for (const L of D.LEVELS) { const F = D.DUNF.lv[L.id]; if (!F) continue; const q = F.wall[0]; S.P.x = q.x + 1.5; S.P.y = q.y + 1.5; S.P.hp = 999; await new Promise(r => setTimeout(r, 60)); S.render(); const t = performance.now(); for (let i = 0; i < 6; i++) S.render(); out[L.zone] = +((performance.now() - t) / 6).toFixed(1); } return out; }"""); print('     ms a frame:', ms)
    check(not err, 'no page errors %s' % err[:3]); b.close()
print('ALL PASS' if not fails else '%d FAILED' % len(fails)); sys.exit(bool(fails))
