# Browser checks for controllers (src/gamepad.js, Steam Deck): a fake standard gamepad stands in for navigator.getGamepads.
# Left stick walks (also with a window open), LT runs, Y War / Peace, X arms, RT next target, LB / RB backpack and character,
# B closes, D-pad down bandages, View the map, the right stick moves a highlight through a window and A presses it (Handheld
# interface size), the Options key page lists the buttons, and a Steam Deck's own controller on a 1280 × 800 screen picks
# Handheld once.
# (controls C10: since the layered layout became the default, this file switches to Legacy first; tests/gamepad-smoke/layers.py checks layers)
# usage: python3 tests/gamepad-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, os, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.275.html'); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  (got ' + json.dumps(got)[:400] + ')'))
  if not ok: fails.append(msg)
PAD = """(id) => { const pad = { id, index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
def run(pg):
  ev = pg.evaluate
  def btn(i, down):
    ev("([i, d]) => { const b = window.__pad.buttons[i]; b.pressed = d; b.value = d ? 1 : 0; }", [i, down]); pg.wait_for_timeout(90)
  def press(i): btn(i, True); btn(i, False); pg.wait_for_timeout(60)
  def axes(a): ev("a => { window.__pad.axes = a; }", a); pg.wait_for_timeout(30)
  panel = lambda: ev("() => document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind")
  pos = lambda: ev("() => [__SF.P.x, __SF.P.y]")
  ev("o => __CC.quick(o)", {'name': 'Pad', 'town': 'abeerdoom', 'greenhand': True}); pg.wait_for_timeout(1200)
  ev("() => __SF.plSetLayout('legacy')"); pg.wait_for_timeout(100)   # controls C10: this file checks the Legacy layout; tests/gamepad-smoke/layers.py checks the layered one
  check(ev("() => __SF.GP.on"), 'the controller is seen')
  check(ev("() => [...document.querySelectorAll('#log div')].some(d => /Controller ready/.test(d.textContent))"), 'the log says how the controller plays')
  # walking
  a = pos(); axes([1, 0, 0, 0]); pg.wait_for_timeout(700); axes([0, 0, 0, 0]); b = pos()
  check(abs(b[0] - a[0]) + abs(b[1] - a[1]) > 1, 'the left stick walks', [a, b])
  pg.wait_for_timeout(200); c = pos(); pg.wait_for_timeout(300); d = pos()
  check(abs(d[0] - c[0]) + abs(d[1] - c[1]) < .05, 'letting go of the stick stops', [c, d])
  axes([.1, .1, 0, 0]); c = pos(); pg.wait_for_timeout(300); d = pos(); axes([0, 0, 0, 0])
  check(abs(d[0] - c[0]) + abs(d[1] - c[1]) < .05, 'a stick resting slightly off centre does not drift', [c, d])
  ev("() => { __SF.P.stam = 999; }")
  btn(6, True); a = pos(); axes([0, 1, 0, 0]); pg.wait_for_timeout(600); sp = ev("() => __SF.JOY.sprint"); axes([0, 0, 0, 0]); btn(6, False)
  check(sp, 'holding LT runs')
  # war / peace, arming, targets
  check(not ev("() => __SF.P.war"), 'peace to begin with')
  press(3); check(ev("() => __SF.P.war"), 'Y switches to War')
  ev("() => __SF.spawnMon('rat', 2.5, 0)"); pg.wait_for_timeout(100)
  # in town a guard can fell the rat at once, and a selection whose creature dies moves to its remains (seen on CI): keep them up
  ev("() => __SF.ents.forEach(e => { if (e.kind === 'mon') e.hp = e.max = 1e6; })")
  press(7); check(ev("() => !!__SF.P.sel && __SF.P.sel.kind === 'mon'"), 'RT picks the next target', ev("() => __SF.P.sel && __SF.P.sel.kind"))
  # the rat may strike first and the game then arms the fight by itself, which the first press keeps (NPE-02): start unarmed, with this rat not answered by itself
  ev("() => { const P = __SF.P; P.armed = false; P.armT = null; P.armAuto = null; P.calmOn = P.sel; }")
  ar0 = ev("() => JSON.stringify([__SF.P.armed, __SF.P.atk, __SF.P.sw && __SF.P.sw.armed])"); press(2); ar1 = ev("() => JSON.stringify([__SF.P.armed, __SF.P.atk, __SF.P.sw && __SF.P.sw.armed])")
  check(ar0 != ar1 and json.loads(ar1)[0] is True, 'X arms swings (Space)', [ar0, ar1])
  press(3); check(not ev("() => __SF.P.war"), 'Y again: Peace')
  press(1); press(1)
  # windows: LB, RB, B, and walking with a window open
  press(4); check(panel() == 'bag', 'LB opens the backpack', panel())
  a = pos(); axes([-1, 0, 0, 0]); pg.wait_for_timeout(500); axes([0, 0, 0, 0]); b = pos()
  check(abs(b[0] - a[0]) + abs(b[1] - a[1]) > .8, 'the stick still walks with the backpack open', [a, b])
  check(ev("() => !document.getElementById('me').hidden && getComputedStyle(document.getElementById('me')).display !== 'none'"), 'the HUD stays with a window open')
  press(1); check(panel() is None, 'B closes the backpack', panel())
  press(5); check(ev("() => !document.getElementById('eqwin').hidden"), 'RB opens the character window')
  press(5); check(ev("() => document.getElementById('eqwin').hidden"), 'RB again closes it')
  press(8); check(ev("() => __SF.SCREEN") == 'map', 'View opens the world map')
  press(1); check(not ev("() => __SF.SCREEN"), 'B closes the map')
  # D-pad down: bandage yourself
  ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 5)); S.P.hp = Math.max(1, S.P.hp - 8); }")
  press(13); check(ev("() => !!__SF.P.bandage"), 'D-pad down starts a bandage')
  # loot window: the pad can use it (v0.309 fix): auto highlight, A takes, X takes all, the highlight survives redraws, B closes
  ev("""() => { const S = __SF; S.P.lootOpen = { kind: 'corpse', mine: true, x: S.P.x, y: S.P.y, cont: { items: [S.SF.newItem('bandage', 3), S.SF.newItem('gold', 20), S.SF.newItem('bandage', 2)] }, name: 'remains', expires: S.GT + 600 }; S.openPanel('loot'); }"""); pg.wait_for_timeout(500)
  fo = lambda: ev("() => { const f = __SF.GP.focus; return f ? [f.dataset.a || '', f.dataset.u || ''] : null; }")
  check(fo() and fo()[0] == 'takeall', 'a loot window opens with Take all highlighted', fo())
  pg.wait_for_timeout(600); check(fo() and fo()[0] == 'takeall', 'the highlight survives the loot window redrawing', fo())
  ev("() => { window.__pad.axes = [0, 0, 0, 1]; }"); pg.wait_for_timeout(60); ev("() => { window.__pad.axes = [0, 0, 0, 0]; }"); pg.wait_for_timeout(300)
  f1 = fo(); check(f1 and f1[0] == 'take', 'the right stick moves to an item', f1)
  n0 = ev("() => __SF.P.lootOpen.cont.items.length"); press(0); pg.wait_for_timeout(250)
  check(ev("() => __SF.P.lootOpen ? __SF.P.lootOpen.cont.items.length : 0") == n0 - 1, 'A takes the highlighted item', n0)
  fa = fo(); check(fa is not None, 'the highlight stays on a button after a take', fa)
  press(2); pg.wait_for_timeout(250)
  check(ev("() => !__SF.P.lootOpen || __SF.P.lootOpen.cont.items.length === 0"), 'X takes all')
  ev("() => __SF.closePanel()"); pg.wait_for_timeout(100)
  # the controls hint
  hint = lambda: ev("() => { const h = document.getElementById('gph'); return h && !h.hidden ? h.textContent : null; }")
  ht = hint(); check(ht and 'Controller' in ht and 'Interact' in ht, 'the hint shows controller buttons in the world', ht)
  check(ev("() => getComputedStyle(document.getElementById('gph')).pointerEvents") == 'none', 'the hint never takes a click')
  ev("() => { const S = __SF; S.P.lootOpen = { kind: 'corpse', mine: true, x: S.P.x, y: S.P.y, cont: { items: [S.SF.newItem('bandage', 3)] }, name: 'remains', expires: S.GT + 600 }; S.openPanel('loot'); }"); pg.wait_for_timeout(300)
  ht = hint(); check(ht and 'Take all' in ht and 'Close' in ht, 'the hint follows the loot window', ht)
  ev("() => __SF.closePanel()")
  pg.mouse.move(600, 400); pg.mouse.down(); pg.mouse.up(); pg.wait_for_timeout(200)
  ht = hint(); check(ht and 'Controls' in ht and 'Walk' in ht and 'War / Peace' in ht, 'a mouse click switches the hint to keys', ht)
  ev("() => { __SF.SETTINGS.ctrlHint = false; }"); pg.wait_for_timeout(150); check(hint() is None, 'Options > Controls hint off hides it')
  ev("() => { __SF.SETTINGS.ctrlHint = true; }"); pg.wait_for_timeout(150); check(hint() is not None, 'and on shows it again')
  ev("() => __SF.openPanel('menu')"); pg.wait_for_timeout(200)
  check(ev("() => /Controls hint/.test(document.getElementById('panel').textContent)"), 'Options lists the Controls hint switch'); ev("() => __SF.closePanel()")
  if shots: pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(shots, 'hint-keys.png'))
  press(1)
  # right stick highlight + A in Options: Handheld size
  press(9); check(panel() == 'menu', 'Menu opens Options', panel())
  found = False
  for _ in range(40):
    ev("() => { window.__pad.axes = [0, 0, 0, 1]; }"); pg.wait_for_timeout(60); ev("() => { window.__pad.axes = [0, 0, 0, 0]; }"); pg.wait_for_timeout(40)
    fo = ev("() => { const f = __SF.GP.focus; return f ? [f.dataset.a || '', f.dataset.v || ''] : null; }")
    if fo and fo[0] == 'optscale': found = True; break
  check(found, 'the right stick moves the highlight down to Window size', fo)
  for _ in range(6):
    fo = ev("() => { const f = __SF.GP.focus; return f ? [f.dataset.a || '', f.dataset.v || ''] : null; }")
    if fo and fo[1] == '1.3': break
    ev("() => { window.__pad.axes = [0, 0, 1, 0]; }"); pg.wait_for_timeout(60); ev("() => { window.__pad.axes = [0, 0, 0, 0]; }"); pg.wait_for_timeout(40)
  check(ev("() => !!document.querySelector('#panel .gpf')"), 'the highlighted button is drawn')
  press(0); pg.wait_for_timeout(150)
  check(ev("() => __SF.uiScale() === 1.3 && document.body.classList.contains('hh')"), 'A presses it: Handheld interface size', ev("() => __SF.uiScale()"))
  if shots: press(1); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(shots, 'handheld-world.png'))
  ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(200)
  check(ev("() => /Controller/.test(document.getElementById('panel').textContent) && /Next target/.test(document.getElementById('panel').textContent)"), 'Key bindings lists the controller buttons')
  ev("() => __SF.closePanel()")
  # the guest's "Keep your character" window lies over the game: the highlight works inside it, not on the world under it
  scope = ev("() => { const d = document.createElement('div'); d.id = 'gkeepw'; d.style.cssText = 'position:fixed;inset:0;z-index:60'; d.innerHTML = '<button>Back to the game</button>'; document.body.appendChild(d); const id = (__SF.gpScope() || {}).id; d.remove(); return id; }")
  check(scope == 'gkeepw', 'the controller reaches the guest keep-your-character window', scope)
  # a pulled controller leaves nothing held
  btn(6, True); axes([1, 0, 0, 0]); ev("() => { window.__pad.connected = false; }"); pg.wait_for_timeout(150); a = pos(); pg.wait_for_timeout(300); b = pos()
  check(not ev("() => __SF.GP.on") and abs(b[0] - a[0]) + abs(b[1] - a[1]) < .05, 'unplugging stops the walk', [a, b])
with sync_playwright() as p:
  br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  ctx = br.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script("(" + PAD + ")('Xbox 360 Controller (XInput STANDARD GAMEPAD)')")
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  run(pg); ctx.close()
  # a Steam Deck's own controller on its 1280 × 800 screen: Handheld once, and never over a size the player chose
  ctx = br.new_context(viewport={'width': 1280, 'height': 800}, screen={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script("(" + PAD + ")('Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)')")
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Deck', 'town': 'abeerdoom', 'greenhand': True}); pg.wait_for_timeout(1000)
  check(pg.evaluate("() => __SF.uiScale() === 1.3 && document.body.classList.contains('hh')"), 'a Steam Deck controller picks the Handheld size', pg.evaluate("() => __SF.uiScale()"))
  if shots: pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(shots, 'deck-handheld-auto.png'))
  ctx.close()
  ctx = br.new_context(viewport={'width': 1280, 'height': 800}, screen={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script("(" + PAD + ")('Steam Deck Controller (28de)')")
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('shardfall.settings', JSON.stringify({ uiScale: 1 })); }"); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Deck2', 'town': 'abeerdoom', 'greenhand': True}); pg.wait_for_timeout(800)
  check(pg.evaluate("() => __SF.uiScale() === 1"), 'a size the player chose is kept')
  ctx.close(); br.close()
check(not errs, 'no page errors', errs[:3])
# controls C10: the layered layout (its own file, run from here so CI needs no new line)
import subprocess
r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'layers.py'), f, chrome] + (['--shots', shots] if shots else []))
check(r.returncode == 0, 'tests/gamepad-smoke/layers.py passes')
print('ALL PASS' if not fails else '%d FAILED' % len(fails)); sys.exit(1 if fails else 0)
