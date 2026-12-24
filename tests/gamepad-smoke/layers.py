# Controls overhaul stage C10 (src/padlayers.js, docs/controls/GAMEPAD.md): the layered controller, with a fake standard gamepad
# standing in for navigator.getGamepads. Browser gameplay in the real page (offline) and a simulated online session (commands
# captured, no server). No real controller or Steam Deck is used here.
#   - all 84 positions (3 sets x 28: D-pad alone, LT, RT, LT + RT) each run their own action, once per press
#   - the four global face buttons and the two bumper taps; LB + RB chords change sets; RB / LB with the D-pad pick targets
#   - LT + RT in both orders, both release orders; a trigger alone or its release does nothing; hysteresis around the press point
#   - a held face button never fires again when the layer changes; an empty layered position never falls back to the plain button
#   - disconnect, reconnect with a button held, focus loss, two pads reporting the same press (Steam Input) act once
#   - precast with the pad: RT+A prepares, RB picks B, Y (Last target) releases at A while moving, A (Target current) at B
#   - controller Quick Bind from the spellbook and the paper doll (exact item), with Replace / Cancel; the layout panel by pad
#   - ground aim with the right stick; Legacy layout still selectable; stored layout survives a reload and junk is refused
#   - screenshots at 1280 x 800 (Steam Deck size) when a directory is given
# usage: python3 tests/gamepad-smoke/layers.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, os, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.321.html'); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  (got ' + json.dumps(got)[:500] + ')'))
  if not ok: fails.append(msg)
PAD = """(id) => { const mk = (index, id) => ({ id, index, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) });
  const pad = mk(0, id); window.__pad = pad; window.__pads = [pad, null, null, null];
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => window.__pads.map(p => p && p.connected ? p : null) });
  window.__frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  window.__b = (i, d, v) => { const b = window.__pad.buttons[i]; b.pressed = !!d; b.value = v === undefined ? (d ? 1 : 0) : v; };
  window.__tap = async i => { __b(i, 1); await __frames(3); __b(i, 0); await __frames(3); };
  window.__trig = async (lt, rt) => { __b(6, lt, lt ? 1 : 0); __b(7, rt, rt ? 1 : 0); await __frames(3); };
  const BI = { a: 0, b: 1, x: 2, y: 3, up: 12, down: 13, left: 14, right: 15 };
  window.__at = async (layer, btn) => { await __trig(layer === 'lt' || layer === 'ltrt', layer === 'rt' || layer === 'ltrt'); await __tap(BI[btn]); await __trig(false, false); };
  window.__BI = BI; }"""
LAYERS = ['base', 'lt', 'rt', 'ltrt']; DIRS = ['up', 'right', 'down', 'left']; ALL = DIRS + ['y', 'b', 'a', 'x']
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 800})
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.add_init_script("(" + PAD + ")('Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)')")
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('shardfall.settings', JSON.stringify({ uiScale: 1 })); }"); pg.reload(); pg.wait_for_timeout(600)
  ev = pg.evaluate
  ev("o => __CC.quick(o)", {'name': 'Padder', 'template': 'mage'}); pg.wait_for_timeout(1200)
  ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
  def shot(name):
    if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, name + '.png'))
  at = lambda layer, btn: ev(f"() => __at('{layer}', '{btn}')")
  tap = lambda i: ev(f"() => __tap({i})")
  trig = lambda lt, rt: ev(f"() => __trig({str(lt).lower()}, {str(rt).lower()})")
  frames = lambda n=3: ev(f"() => __frames({n})")
  ev("() => { const t = __SF.INPUT.trace, op = t.push; window.__n = 0; t.push = function () { window.__n += arguments.length; return op.apply(this, arguments); }; }")   # the trace keeps 60: count every run
  tr = lambda: ev("() => window.__n")
  lastid = lambda: ev("() => { const t = __SF.INPUT.trace; return t.length ? t[t.length - 1].id + '|' + t[t.length - 1].src : null; }")
  panel = lambda: ev("() => document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind")
  # a quiet test ground
  ev("""() => { const S = __SF, P = S.P;
    for (const e of [...S.ents]) if (e.kind === 'mon' || e.kind === 'npc' || e.kind === 'ally' || e.kind === 'pet') S.rmEnt(e);
    const mk = (dx, dy, name) => { const m = S.spawnMon('rat', dx, dy); m.name = name; m.hp = m.max = 500; m.aggro = 0; m.state = 'idle'; m.target = null; m.speed = 0; return m; };
    window.__A = mk(2, 0, 'rat A'); window.__B = mk(3.5, 0, 'rat B');
    window.__nm = e => e === __A ? 'A' : e === __B ? 'B' : e === P ? 'self' : e ? (e.name || '?') : null;
    setInterval(() => { for (const m of [__A, __B]) if (m && !m.gone) { m.target = null; m.state = 'idle'; } }, 50); }""")
  nm = lambda js: ev("() => __nm(" + js + ")")
  frames(4)
  check(ev("() => __SF.GP.on && __SF.gpLayered()"), 'the controller is seen and the layered layout is the default')
  check(ev("() => [...document.querySelectorAll('#log div')].some(d => /Hold LT, RT or both/.test(d.textContent))"), 'the log explains the layered controller')
  tap(0); frames(2)
  check(ev("() => !document.getElementById('padhud').hidden"), 'the two diamonds show once the pad is used')
  check(ev("() => document.querySelectorAll('#padhud .pdia.l .pc').length == 4 && document.querySelectorAll('#padhud .pdia.r .pc').length == 4"), 'left diamond D-pad, right diamond face buttons')
  check(ev("() => document.querySelector('#padhud .pset').textContent") == '1 · Combat', 'the set in play is shown', ev("() => document.querySelector('#padhud .pset').textContent"))
  shot('c10-hud-base')
  # ---------- defaults (the brief's table) ----------
  d = ev("() => { const c = __SF.plLoad(); return [c.sets[0].base, c.sets[0].lt, c.sets[0].rt, c.sets[0].ltrt, c.face, c.taps]; }")
  check(d[0] == {'up': 'tgt:nearesthostile', 'right': 'act:cycle', 'down': 'act:firstaid', 'left': 'tgt:prevhostile'}, 'Combat D-pad: nearest / next / bandage self / previous hostile', d[0])
  check(d[4] == {'a': 'tgt:current', 'b': 'tgt:cancel', 'x': 'act:interact', 'y': 'tgt:last'}, 'A target current, B cancel, X interact, Y last target', d[4])
  check(d[2]['x'] == 'act:arm' and d[2]['left'] == 'act:war' and d[2]['y'] == 'tgt:lasthostile' and d[2]['up'] is None, 'RT: arm, War / Peace, last hostile; weapon positions left for your own items', d[2])
  check(d[3]['up'] == 'act:ride' and d[3]['right'] == 'act:tame' and d[3]['down'] == 'act:craft_blacksmithy' and d[3]['left'] == 'act:gather_mining', 'LT + RT: mount, taming, blacksmithing, mining', d[3])
  bad = ev("() => { const out = []; const c = __SF.plLoad(); for (const s of c.sets) for (const L of ['base','lt','rt','ltrt']) for (const k of Object.keys(s[L])) { const id = s[L][k]; if (id && !/^slot:/.test(id) && !__SF.actionOf(id)) out.push(id); } return out; }")
  check(bad == [], 'every default is a real action of the catalogue', bad)
  # ---------- all 84 positions, each its own action, once per press ----------
  ids = ev("""() => { const S = __SF, known = S.knownSpells ? S.knownSpells() : new Set(); const out = [];
    for (const a of S.actionList()) { if (a.spell && !known.has(a.spell)) out.push(a.id); }
    for (const id of ['act:pet_follow','act:pet_stay','act:pet_attack','act:pet_dismiss','act:craft_tailoring','act:craft_carpentry','act:craft_tinkering','act:craft_alchemy','act:craft_cooking','act:craft_bowcraft','act:craft_blacksmithy','act:smelt','tgt:setlast','tgt:lasthostile','tgt:lastfriend','tgt:clear','tgt:party','tgt:pet','tgt:nextcreature','tgt:nextfriend','tgt:prevfriend','tgt:prevsel','tgt:nearesthostile','tgt:prevhostile','act:lore','act:anatomy']) out.push(id);
    return out; }""")
  check(len(set(ids)) >= 84, 'at least 84 different harmless test actions', len(set(ids)))
  ev("ids => { const c = __SF.plLoad(); let n = 0; for (let s = 0; s < 3; s++) for (const L of ['base','lt','rt','ltrt']) for (const k of (L === 'base' ? ['up','right','down','left'] : ['up','right','down','left','y','b','a','x'])) c.sets[s][L][k] = ids[n++]; __SF.plSave(); }", ids)
  wrong, n, i = [], 0, 0
  for s in range(3):
    ev(f"() => {{ __SF.plLoad().active = {s}; __SF.PL.hudSig = ''; }}")
    for L in LAYERS:
      for btn in (DIRS if L == 'base' else ALL):
        t0 = tr(); at(L, btn); t1 = tr(); got = lastid(); want = ids[i] + '|pad'; i += 1; n += 1
        if t1 - t0 != 1 or got != want: wrong.append([s, L, btn, t1 - t0, got, want])
  check(n == 84 and not wrong, f'all {n} positions run their own action, exactly once each', wrong[:6])
  check(ev("() => !document.getElementById('panel') || document.getElementById('panel').hidden"), 'no window opened during the 84 presses')
  ev("() => { localStorage.removeItem('shardfall.pad.v1'); __SF.plFresh(); }"); frames(2)
  # ---------- triggers: alone, orders, hysteresis, held face button across a layer change ----------
  t0 = tr(); trig(True, False); trig(False, False); trig(False, True); trig(True, True); trig(False, False); check(tr() == t0, 'LT, RT and both, pressed and let go alone, run nothing')
  t0 = tr(); ev("async () => { __b(6, 1); await __frames(3); __b(7, 1); await __frames(3); }"); check(ev("() => __SF.plLayer()") == 'ltrt', 'LT then RT: the LT + RT layer')
  shot('c10-hud-ltrt')
  ev("async () => { __b(6, 0); await __frames(3); }"); check(ev("() => __SF.plLayer()") == 'rt', 'letting LT go first leaves RT'); ev("async () => { __b(7, 0); await __frames(3); }")
  ev("async () => { __b(7, 1); await __frames(3); __b(6, 1); await __frames(3); }"); check(ev("() => __SF.plLayer()") == 'ltrt', 'RT then LT: the same LT + RT layer')
  ev("async () => { __b(7, 0); await __frames(3); }"); check(ev("() => __SF.plLayer()") == 'lt', 'letting RT go first leaves LT'); ev("async () => { __b(6, 0); await __frames(3); }")
  check(tr() == t0 and ev("() => __SF.plLayer()") == 'base', 'no action on any trigger order or release', tr() - t0)
  hy = ev("""async () => { const r = []; const v = async x => { __b(6, x > .5, x); await __frames(2); r.push(__SF.plLayer()); };
    await v(.45); await v(.52); await v(.45); await v(.49); await v(.33); await v(.29); await v(.48); await v(0); return r; }""")
  check(hy == ['base', 'lt', 'lt', 'lt', 'lt', 'base', 'base', 'base'], 'hysteresis: on at the press point (50%), off only below 30%, no flicker in between', hy)
  ev("() => { __SF.P.war = false; }"); t0 = tr()
  ev("async () => { __b(7, 1); await __frames(3); __b(0, 1); await __frames(3); __b(7, 0); await __frames(3); __b(6, 1); await __frames(3); __b(0, 0); await __frames(3); __b(6, 0); await __frames(3); }")
  got = ev("() => __SF.INPUT.trace.slice(-1)[0].id")
  check(tr() - t0 == 1 and got == 'spell:magery.05', 'RT+A held while the layer changes: one action (RT+A), nothing on the layer change or the release', [tr() - t0, got])
  ev("() => { __SF.P.prep = null; __SF.P.held = null; }")
  ev("() => { __SF.plLoad().sets[0].ltrt.a = null; }"); t0 = tr(); at('ltrt', 'a')
  check(tr() == t0 and ev("() => __SF.PL.last.how") == 'empty', 'an empty LT + RT position does nothing (never the plain A action)', ev("() => __SF.PL.last"))
  ev("() => { __SF.plFresh(); }")
  # ---------- bumpers ----------
  ev("() => { __SF.P.sel = null; __SF.TG.cyc = null; }"); t0 = tr(); tap(5)
  check(lastid() == 'act:cycle|pad' and tr() - t0 == 1 and nm('__SF.P.sel') == 'A', 'RB tap: next hostile (on release)', [lastid(), nm('__SF.P.sel')])
  t0 = tr(); ev("async () => { __b(5, 1); await __frames(3); await __tap(15); __b(5, 0); await __frames(3); }")
  check(tr() - t0 == 1 and nm('__SF.P.sel') == 'B', 'RB held + D-pad right: next hostile, and the RB tap is consumed', [tr() - t0, nm('__SF.P.sel')])
  t0 = tr(); ev("async () => { __b(4, 1); await __frames(3); __b(4, 0); await __frames(3); }")
  check(lastid() == 'tgt:nextfriend|pad' and tr() - t0 == 1, 'LB tap: next friend', lastid())
  t0 = tr(); ev("async () => { __b(4, 1); await __frames(2); __b(5, 1); await __frames(3); await __tap(15); __b(4, 0); await __frames(2); __b(5, 0); await __frames(3); }")
  check(ev("() => __SF.plLoad().active") == 1 and tr() == t0, 'LB + RB + D-pad right: the next set, and neither bumper tap fires', [ev("() => __SF.plLoad().active"), tr() - t0])
  check(ev("() => document.querySelector('#padhud .pset').textContent") == '2 · Healing and support', 'the HUD names set 2')
  ev("async () => { __b(4, 1); __b(5, 1); await __frames(3); await __tap(14); __b(4, 0); __b(5, 0); await __frames(3); }")
  check(ev("() => __SF.plLoad().active") == 0, 'LB + RB + D-pad left: back to set 1', ev("() => __SF.plLoad().active"))
  ev("async () => { __b(4, 1); __b(5, 1); await __frames(3); }"); shot('c10-hud-lbrb'); ev("async () => { await __tap(1); __b(4, 0); __b(5, 0); await __frames(3); }")
  check(panel() == 'bag', 'LB + RB + B opens the backpack', panel())
  # ---------- windows by controller: D-pad moves the highlight, A presses, B goes back ----------
  f0 = ev("() => __SF.GP.focus && __SF.GP.focus.outerHTML.slice(0, 60)"); tap(13); f1 = ev("() => __SF.GP.focus && __SF.GP.focus.outerHTML.slice(0, 60)")
  check(f1 is not None and f1 != f0, 'the D-pad moves the highlight in the backpack', [f0, f1])
  shot('c10-window-bag'); tap(1); check(panel() is None, 'B closes the backpack')
  # ---------- precast with the pad: RT+A prepares, RB picks B, Y releases at A while moving ----------
  ev("() => { const P = __SF.P; P.skills.magery.v = 1000; __SF.SF.MAGERY.bookChance = () => 1;   /* this is about the pad: a book spell keeps a 1 in 100 fizzle even at 100 Magery */ P.mana = 100; P.sel = __A; __SF.TG.cyc = null; __SF.TG.last = null; __SF.TG.asked.length = 0; P.spellReadyAt = 0; }")
  tap(11); check(nm('__SF.TG.last && __SF.TG.last.e') == 'A', 'R3 sets Last target to the selection (A)')
  at('rt', 'a')
  try: pg.wait_for_function("() => !!__SF.P.held && __SF.P.held.sp.id === 'magery.05'", timeout=10000)   # until it is held, not a fixed 2.5 s: a slow runner prepares it later
  except Exception: pass
  frames(2)
  check(ev("() => !!__SF.P.held && __SF.P.held.sp.id === 'magery.05'"), 'RT+A prepares Arcane Arrow and it is held', ev("() => [__SF.P.prep && __SF.P.prep.sp.id, __SF.P.held && __SF.P.held.sp.id, __SF.LOG.slice(-2).map(l => l.t)]"))
  shot('c10-precast-held')
  ev("() => { __SF.P.sel = __A; __SF.TG.cyc = null; }"); tap(5); check(nm('__SF.P.sel') == 'B' and ev("() => !!__SF.P.held"), 'RB selects B; the spell stays held', nm('__SF.P.sel'))
  a0 = ev("() => [__SF.P.x, __SF.P.y]"); ev("() => { __pad.axes = [0, 1, 0, 0]; }"); pg.wait_for_timeout(250); ev("() => { __pad.axes = [0, 0, 0, 0]; }"); frames(3)
  ev("() => { __SF.P.x = __A.x - 2; __SF.P.y = __A.y; __SF.TG.asked.length = 0; }")
  tap(3); rel = ev("() => __SF.TG.asked.map(a => __nm(a.e) + ':' + a.ok)")
  check(rel == ['A:true'] and nm('__SF.P.sel') == 'B', 'Y (Last target) releases once at A; B stays selected', [rel, nm('__SF.P.sel')])
  ev("() => { __SF.P.spellReadyAt = 0; __SF.P.mana = 100; __SF.TG.asked.length = 0; }"); at('rt', 'a')
  try: pg.wait_for_function("() => !!__SF.P.held && __SF.P.held.sp.id === 'magery.05'", timeout=10000)   # the second precast: wait until it is held (a slow runner took longer than a fixed 2.5 s and A then interacted instead)
  except Exception: pass
  frames(2); tap(0)
  rel = ev("() => __SF.TG.asked.map(a => __nm(a.e) + ':' + a.ok)"); check(rel == ['B:true'], 'A (Target current) releases at B instead', [rel, nm('__SF.P.sel'), ev("() => [__SF.P.prep && __SF.P.prep.sp.id, __SF.P.held && __SF.P.held.sp.id, __SF.LOG.slice(-4).map(l => l.t)]")])
  # ---------- controller Quick Bind: spellbook (with Replace), paper doll (exact item), Cancel ----------
  ev("async () => { __b(4, 1); __b(5, 1); await __frames(3); await __tap(2); __b(4, 0); __b(5, 0); await __frames(3); }")
  check(panel() == 'spells', 'LB + RB + X opens the spellbook', panel())
  ok = ev("() => { const el = document.querySelector('#panel [data-msp=\"magery.04\"], #panel [data-a=mdet][data-s=\"magery.04\"]'); if (!el) return false; __SF.gpSetFocus(el); return true; }")
  check(ok, 'the pad highlight reaches Lesser Mend in the spellbook')
  tap(2); check(ev("() => !!__SF.PL.cap && __SF.PL.cap.id") == 'spell:magery.04', 'X on it starts a controller bind', ev("() => __SF.PL.cap"))
  shot('c10-bind-capture')
  t0 = tr(); at('ltrt', 'up'); conf = ev("() => __SF.PL.conf && [__SF.PL.conf.old, __SF.PL.conf.id]")
  check(conf == ['act:ride', 'spell:magery.04'] and tr() == t0, 'LT+RT+Up is taken (Mount): it asks Replace or Cancel, nothing runs', conf)
  shot('c10-bind-conflict')
  tap(1); check(ev("() => !__SF.PL.conf && !!__SF.PL.cap") and ev("() => __SF.plGet({ s: 0, l: 'ltrt', b: 'up' })") == 'act:ride', 'B cancels the replacement and keeps Mount')
  at('ltrt', 'up'); tap(0)
  check(ev("() => __SF.plGet({ s: 0, l: 'ltrt', b: 'up' })") == 'spell:magery.04' and ev("() => !__SF.PL.cap"), 'A replaces: Lesser Mend is on LT+RT+Up')
  ev("() => __SF.closePanel()"); frames(2)
  ev("async () => { __b(4, 1); __b(5, 1); await __frames(3); await __tap(3); __b(4, 0); __b(5, 0); await __frames(3); }")
  eq = ev("() => { const P = __SF.P; const s = Object.keys(P.equip || {}).find(k => P.equip[k]); if (!s) return null; const el = document.querySelector('#eqwin [data-a=eqsel][data-s=\"' + s + '\"]'); if (!el) return 'noel'; __SF.gpSetFocus(el); return s; }")
  check(eq not in (None, 'noel'), 'LB + RB + Y opens the character window; the highlight reaches a worn item', eq)
  if eq not in (None, 'noel'):
    tap(2); cap = ev("() => __SF.PL.cap && __SF.PL.cap.id") or ''
    check(cap.startswith('eq:'), 'X on a worn item binds that exact item (eq:<ref>)', cap)
    at('rt', 'up'); check(ev("() => __SF.plGet({ s: 0, l: 'rt', b: 'up' })") == cap and ev("() => !__SF.PL.cap"), 'RT+Up (the empty Weapon 1 position) takes it at once', ev("() => __SF.plGet({ s: 0, l: 'rt', b: 'up' })"))
    ev("() => { const w = document.getElementById('eqwin'); if (w && !w.hidden) __SF.ACT.eqclose ? __SF.ACT.eqclose() : null; }"); tap(1); frames(3)
    t0 = tr(); at('rt', 'up'); check(lastid() == cap + '|pad' and tr() - t0 == 1, 'RT+Up runs the exact-item equip once', lastid())
  ev("() => __SF.closePanel()")
  # ---------- the layout panel, by controller ----------
  ev("() => __SF.openPanel('padlayout')"); frames(3)
  check(panel() == 'padlayout' and ev("() => document.querySelectorAll('#panel [data-a=padl][data-op=pick]').length") == 4 + 8 * 3 + 4 + 2, 'Options > Controls > Controller layout lists the 28 positions, 4 global buttons and 2 taps', ev("() => document.querySelectorAll('#panel [data-a=padl][data-op=pick]').length"))
  shot('c10-layout-panel')
  ev("() => __SF.gpSetFocus(document.querySelector('#panel [data-a=padl][data-op=pick][data-l=lt][data-b=y]'))"); tap(0)
  check(ev("() => !!__SF.PL.pick"), 'A on a position opens the action list')
  ev("() => __SF.gpSetFocus(document.querySelector('#panel [data-a=padl][data-op=set][data-id=\"tgt:clear\"]'))"); tap(0)
  check(ev("() => __SF.plGet({ s: 0, l: 'lt', b: 'y' })") == 'tgt:clear', 'A on Clear selection puts it on LT+Y', ev("() => __SF.plGet({ s: 0, l: 'lt', b: 'y' })"))
  ev("() => __SF.ACT.padl({ op: 'undo' })"); check(ev("() => __SF.plGet({ s: 0, l: 'lt', b: 'y' })") == 'tgt:lastfriend', 'Undo brings back Last friendly')
  tap(1); check(panel() is None, 'B closes the panel')
  # ---------- stored, reloaded, junk refused ----------
  saved = ev("() => JSON.parse(localStorage.getItem('shardfall.pad.v1')).sets[0].ltrt.up")
  check(saved == 'spell:magery.04', 'the layout is stored on this device', saved)
  junk = ev("""() => { const d = __SF.plSanitize({ layout: 'evil', active: 7, sets: [{ name: '<script>x</script>', lt: { a: 'javascript:alert(1)', b: 'spell:magery.04', q: 'act:arm' } }, 'x'], face: { a: 42, y: 'tgt:self' }, taps: { rb: 'eval(1)' } });
      return [d.layout, d.active, d.sets[0].name, d.sets[0].lt.a, d.sets[0].lt.b, 'q' in d.sets[0].lt, d.face.a, d.face.y, d.taps.rb]; }""")
  check(junk == ['layered', 0, 'scriptx/script', 'spell:magery.04', 'spell:magery.04', False, 'tgt:current', 'tgt:self', 'act:cycle'], 'a broken or hostile stored layout is cleaned: only known shapes stay', junk)
  # ---------- disconnect, reconnect with a button held, focus loss, two pads ----------
  ev("async () => { __b(6, 1); await __frames(3); __pad.connected = false; await __frames(3); }")
  check(not ev("() => __SF.GP.on") and ev("() => __SF.plLayer()") == 'base', 'unplugged with LT held: the controller is gone and no layer stays held')
  t0 = tr(); ev("async () => { __b(6, 0); __b(0, 1); __pad.connected = true; await __frames(4); }")
  check(ev("() => __SF.GP.on") and tr() == t0, 'plugged back in with A held: nothing runs')
  ev("async () => { __b(0, 0); await __frames(3); }"); t0 = tr(); tap(0); check(tr() - t0 == 1, 'let go and pressed again: A acts once')
  t0 = tr(); ev("async () => { __b(0, 1); await __frames(2); window.dispatchEvent(new Event('blur')); await __frames(3); __b(0, 0); await __frames(3); }")
  check(tr() - t0 == 1, 'a focus loss in the middle of a press acts no more than once', tr() - t0)
  ev("() => { const v = { id: 'Steam Virtual Gamepad (STANDARD GAMEPAD Vendor: 28de Product: 11ff)', index: 1, connected: true, mapping: 'standard', timestamp: 0, axes: __pad.axes, buttons: __pad.buttons }; __pads[1] = v; }")
  t0 = tr(); tap(15); check(tr() - t0 == 1, 'two pads reporting the same press (Steam Input): one action', tr() - t0)
  ev("() => { __pads[1] = null; }"); frames(3)
  # ---------- ground aim ----------
  ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('cinder', 2), 999); S.P.cd = {}; }")
  ev("() => __SF.inputRun('act:use_cinder', 'test')"); frames(2)
  check(ev("() => !!__SF.AIM"), 'a cinder flask asks where to throw it')
  p0 = ev("() => __SF.AIM.pt ? [__SF.AIM.pt.x, __SF.AIM.pt.y] : null"); ev("() => { __pad.axes = [0, 0, 1, 0]; }"); pg.wait_for_timeout(300); ev("() => { __pad.axes = [0, 0, 0, 0]; }"); frames(2)
  p1 = ev("() => __SF.AIM && __SF.AIM.pt ? [__SF.AIM.pt.x, __SF.AIM.pt.y] : null"); check(p1 is not None and p1 != p0, 'the right stick moves the aim circle', [p0, p1])
  shot('c10-ground-aim')
  n0 = ev("() => __SF.SF.count(__SF.P.pack, 'cinder')"); tap(0); frames(2)
  check(not ev("() => !!__SF.AIM") and ev("() => __SF.SF.count(__SF.P.pack, 'cinder')") == n0 - 1, 'A throws it there (one flask)', [ev("() => !!__SF.AIM"), n0, ev("() => __SF.SF.count(__SF.P.pack, 'cinder')")])
  # ---------- Legacy is still there ----------
  ev("() => __SF.plSetLayout('legacy')"); frames(3); w0 = ev("() => __SF.P.war"); tap(3)
  check(ev("() => __SF.P.war") != w0 and ev("() => document.getElementById('padhud').hidden"), 'Legacy: Y is War / Peace and the diamonds are hidden')
  ev("() => { if (__SF.P.war) __SF.toggleWar(); __SF.plSetLayout('layered'); }"); frames(3); w0 = ev("() => __SF.P.war"); tap(3)
  check(ev("() => __SF.P.war") == w0, 'back to Layered: Y is Last target again')
  # ---------- online (simulated session): one command per press, none for selecting or triggers ----------
  ev("""() => { const S = __SF, P = S.P; window.__sent = []; P.held = null; P.prep = null;
    const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
    for (const e of [...S.ents]) if (e.kind === 'mon' || e.kind === 'pet') S.rmEnt(e);
    S.owStdOnw({ L: { ws, status: 'connected' }, nid: 1, charId: 'me', combat: true, items: true, magic: true, pets: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
    const add = o => { const e = Object.assign({ online: true, id: 1e6 + o.nid, sect: 0, hp: 50, max: 50, state: 'idle', buf: [] }, o); S.tgtRemotes().set(e.nid, e); S.ents.push(e); return e; };
    window.__oA = add({ kind: 'mon', nid: 70, type: 'rat', name: 'rat oA', x: P.x + 2, y: P.y }); window.__oB = add({ kind: 'mon', nid: 71, type: 'rat', name: 'rat oB', x: P.x + 3, y: P.y });
    S.TG.last = S.TG.lastHostile = null; P.sel = null; S.TG.cyc = null; }""")
  sent = lambda: ev("() => window.__sent.filter(m => !['ping', 'move', 'pos', 'hotbar'].includes(m.type)).map(m => m.type + ':' + (m.p && (m.p.op || '') || '') + ':' + (m.p && m.p.nid !== undefined ? m.p.nid : ''))")
  ev("() => { window.__sent.length = 0; }"); tap(5); trig(True, True); trig(False, False)
  check(sent() == [] and ev("() => __SF.P.sel === __oA"), 'online: RB selects (nothing sent); triggers alone send nothing', sent())
  ev("() => { const P = __SF.P; P.held = { sp: __SF.SF.SPELL['magery.05'], t0: __SF.GT, until: __SF.GT + 30, rid: 1 }; window.__sent.length = 0; }"); tap(0)
  check(sent() == ['cast:release:70'], 'online: A releases the held spell at the selection, one command', sent())
  ev("() => { window.__sent.length = 0; }"); at('rt', 'x'); s1 = sent()
  check(len(s1) == 1, 'online: RT+X (arm) sends exactly one command', s1)
  ev("() => { __SF.owStdOnw(null); }")
  shot('c10-hud-rt') if False else None
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
