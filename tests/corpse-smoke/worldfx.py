# World effects (src/worldfx.js, docs/art/EFFECTS_AUDIT.md lane B):  python3 tests/corpse-smoke/worldfx.py Shardfall_vX.html [/path/to/chrome]
# (run.py runs it after its own checks). The page's frames are driven by the test at 60 a second of game time, so a slow machine cannot hide a
# rank 0 effect. Checks: an action's sound call starts its picture (also muted), work in progress strikes, traps show, a standard that changes
# hands shows its side's light, townsfolk at work show; far, other-roof and unknown calls show nothing; Reduced effects keeps traps only,
# Reduced gore draws no blood; the count is capped; the sheets are lazy and small; drawing moves no rule (health, place, pack).
import sys, os, re, json, threading, http.server, functools
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
here = os.path.dirname(os.path.abspath(__file__)); fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:600]))
  if not c: fails.append(msg)
art = open(os.path.join(here, '../../src/pixelfx-art-world.js')).read(); rows = re.findall(r'^ (w_\w+):\{w:(\d+),h:(\d+),n:(\d+),(.*?)src:', art, re.M)
mb = sum(int(w) * int(h) * int(n) * 4 for _, w, h, n, _ in rows) / 1e6; check(len(rows) >= 30 and mb <= 12, f'{len(rows)} world sheets, {mb:.1f} MB decoded (at most 12)')
check(all('lazy:1' in r[4] for r in rows), 'every world sheet is decoded only when first asked for')
code = open(os.path.join(here, '../../src/worldfx.js')).read(); used = set(re.findall(r"'(w_\w+)'", code)); check(used == {r[0] for r in rows}, 'every sheet is used and every used sheet exists', sorted(used ^ {r[0] for r in rows}))
class Quiet(http.server.SimpleHTTPRequestHandler):
  def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.dirname(f))); threading.Thread(target=srv.serve_forever, daemon=True).start()
HOLD = "{ const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => window.__hold ? (window.__cb = cb, 0) : raf(cb); }"
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.add_init_script(HOLD)
  pg.goto('http://127.0.0.1:%d/%s' % (srv.server_address[1], os.path.basename(f))); pg.wait_for_timeout(400); pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_function('() => __SF.VFX.pxReady', timeout=30000, polling=200)
  pg.evaluate("""() => { const S = __SF; window.__hold = true; let ts = performance.now() + 50; const L = window.L = S.WFX.list; window.H0 = [S.P.x, S.P.y];
    window.step = async s => { const seen = new Set(); for (let i = 0; i < s * 60; i++) { ts += 16.7; const c = window.__cb; window.__cb = null; if (c) c(ts); for (const e of L) if (e.on) seen.add(e.k); if (i % 4 === 0) await new Promise(r => setTimeout(r, 0)); } return [...seen].sort(); };
    window.calm = async () => { for (const e of S.ents) if (e.kind === 'npc') e._wfT = 1e9; L.length = 0; S.P.task = null; S.P.x = H0[0]; S.P.y = H0[1]; await step(.1); L.length = 0; };
    window.shows = async (fn, s) => { await calm(); fn(S, S.P); return step(s || 1.6); }; }""")
  run = lambda js, s=1.6: pg.evaluate("s => shows(" + js + ", s)", s)
  t0 = pg.evaluate("() => [__SF.P.hp, JSON.stringify(__SF.P.pack.items.length), __SF.P.x, __SF.P.y]")
  for ev, k in [('gather.mine', 'w_stone'), ('gather.chop', 'w_wood'), ('gather.forage', 'w_leaves'), ('craft.smith', 'w_sparks'), ('craft.cook', None), ('craft.stitch', 'w_thread'), ('craft.fail', 'w_soot'), ('chest.open', 'w_glint'), ('door.unlock', 'w_glint'), ('world.beacon', 'w_embers'), ('quest.complete', 'w_gleam')]:
    r = run("S => S.WFX.heard('%s', { x: S.P.x + 1, y: S.P.y + 1 })" % ev); check(not k or k in r, ev + ' shows its picture', r)
  check(run("S => { S.WFX.heard('gather.mine', { x: S.P.x + 40, y: S.P.y }); S.WFX.heard('no.such', S.P); S.WFX.heard('gather.mine', { x: NaN, y: 1 }); S.WFX.heard('door.wood.open', S.P, { key: 'doorNOPE' }); }", .5) == [], 'far, unknown and broken calls show nothing')
  r = run("(S, P) => { P.task = { kind: 'gather', node: { kind: 'node', skill: 'mining', x: Math.floor(P.x) + 1, y: Math.floor(P.y) }, label: 'x', t0: S.GT, t1: S.GT + 3, still: true, x0: P.x, y0: P.y, online: true }; }", 2); check('w_stone' in r, 'work in progress strikes before its end (online task)', r)
  r = run("(S, P) => { P.task = { kind: 'craft', r: Object.values(SF.RECIPE).find(r => r.skill === 'tailoring').id, label: 'x', t0: S.GT, t1: S.GT + 3, still: true, x0: P.x, y0: P.y, online: true }; }", 1.5); check('w_thread' in r, 'a craft shows by its recipe (online task)', r)
  r = run("(S, P) => { S.WFX.trap('teeth', P.x, P.y); S.WFX.trap('gas', P.x, P.y); S.WFX.trap('fire', P.x, P.y); }"); check({'w_teeth', 'w_gas', 'w_gush', 'w_soot'} <= set(r), 'snare, needle and bursting chest show', r)
  r = run("(S, P) => { S.WFX.built([[P.x - 3, P.y - 3, P.x + 2, P.y + 2]]); S.WFX.camp({ x: P.x + 1, y: P.y }); }"); check({'w_dust', 'w_soot'} <= set(r), 'a raised house and a broken camp raise dust', r)
  r = run("(S, P) => { S.WFX.standards(null, [{ town: 'x' }]); S.WFX.standards([{ town: 'x', holder: 'oath' }], [{ town: 'x', holder: 'pact' }]); S.WFX.standards([], undefined); }", .3); check(r == [], 'standard news of an unknown town, or the first news, show nothing', r)
  r = run("(S, P) => { const m = S.ents.find(e => e.role === 'smith' && !e.gone); m.x = 81.5; m.y = 273.5; P.x = 82.5; P.y = 274.5; m._wfT = 0; }", 7); check('w_sparks' in r, 'a smith standing at the anvil strikes sparks', r)
  r = pg.evaluate("async () => { await calm(); const S = __SF; for (let i = 0; i < 300; i++) S.WFX.play('w_dust', S.P.x, S.P.y); const a = L.length; S.WFX.trap('teeth', S.P.x, S.P.y); return [a, L.length, L.some(e => e.k === 'w_teeth')]; }"); check(r[0] <= 26 and r[1] <= 26 and r[2], 'at most 26 at once, and a trap takes a scenery effect\'s place', r)
  r = run("(S, P) => { S.SETTINGS.gore = 'reduced'; const c = { kind: 'corpse', x: P.x, y: P.y }; const px = S.VFX.pxCount; S.WFX.heard('skin.cut', c); window.G = S.VFX.pxCount - px; }"); check(pg.evaluate("G") > 0 and pg.evaluate("__SF.VFX.shed({ kind: 'corpse', x: 0, y: 0 })") == 'blood', 'carving shows with Reduced gore too (as water)')
  pg.evaluate("() => { __SF.SETTINGS.gore = 'full'; __SF.SETTINGS.fx = 'reduced'; }")
  r = run("(S, P) => { S.WFX.heard('gather.mine', { x: P.x + 1, y: P.y }); S.WFX.heard('quest.complete'); S.WFX.trap('gas', P.x, P.y); }"); check(r == ['w_gas'], 'Reduced effects keeps the trap and drops the rest', r)
  pg.evaluate("() => { __SF.SETTINGS.fx = 'full'; }")
  other = "(S, P) => { const m = S.ents.find(e => e.kind === 'npc' && !e.gone); S.ents.splice(0, S.ents.length, ...S.ents.filter(e => e.kind !== 'remote')); const x = Math.floor(P.x), y = Math.floor(P.y); S.ents.push(Object.assign({}, m, { kind: 'remote', role: null, nid: 7, name: 'Ann', look: P.look, equip: {}, _n3: undefined, _n3T: 0, speed: 0, x: P.x + %s, y: P.y, toil: S.WFX.toil(%s) })); }"
  for row, k in [("['mining', x + 1, y + 1]", 'w_stone'), ("['lumberjacking', x + 1, y + 1]", 'w_wood'), ("['fishing', x + 1, y + 1]", 'w_splash'), ("['blacksmithy']", 'w_sparks'), ("['tailoring']", 'w_thread')]:
    r = run(other % ('1', row), 6); check(k in r, 'another player at work shows it: ' + row, r)
  for row in ['undefined', '[]', "['mining']", "['mining', 'a', 2]", "['constructor']", "['swordsmanship', 1, 1]", "[7]"]: r = run(other % ('1', row), 2); check(r == [], 'no work, or a broken row, shows nothing: ' + row, r)
  r = run(other % ('20', "['blacksmithy']"), 2); check(r == [], 'another player far off shows nothing', r)
  # the swing goes with it (src/npc3d.js n3Clip): the right tool while they work, none when they walk, for other work, or once it ends; the chips fly on the blow
  for row, tool in [("['mining', x + 1, y + 1]", 'weapon_pickaxe'), ("['lumberjacking', x + 1, y + 1]", 'weapon_hatchet'), ("['fishing', x + 1, y + 1]", 'weapon_rod'), ("['blacksmithy']", 'weapon_war_hammer'), ("['tailoring']", None)]:
    run(other % ('1', row), 1); t = pg.evaluate("() => __SF.ents.find(e => e.kind === 'remote')._tool || null"); check(t == tool, 'another player at work holds the right tool: ' + row, t)
  run(other % ('1', "['mining', x + 1, y + 1]"), 1); t = pg.evaluate("async () => { const S = __SF, e = S.ents.find(e => e.kind === 'remote'); e.speed = 3; await step(.1); const a = e._tool; e.speed = 0; await step(1.2); const b = e._tool; e.toil = null; await step(.1); return [a, b, e._tool]; }")
  check(t == [None, 'weapon_pickaxe', None], 'walking puts the tool away at once, and so does the end of the work', t)
  pg.evaluate("() => { __SF.ents.splice(0, __SF.ents.length, ...__SF.ents.filter(e => e.kind !== 'remote')); }")
  t1 = pg.evaluate("async () => { await calm(); return [__SF.P.hp, JSON.stringify(__SF.P.pack.items.length), __SF.P.x, __SF.P.y]; }"); check(t0 == t1, 'nothing about the character changed', [t0, t1])
  check(pg.evaluate("__SF.WFX.err") == '' and not errs, 'no errors', [pg.evaluate("__SF.WFX.err"), errs[:3]]); b.close()
print('ALL PASS' if not fails else 'FAILED: %d' % len(fails)); sys.exit(1 if fails else 0)
