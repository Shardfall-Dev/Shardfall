# Browser checks for the crafting window (CRAFT-14a, src/craft-ui.js): desktop two panes, search across the whole catalogue,
# Ready / favourites filters, the Normal / Exceptional outcome from SF.craftOutputs, the tool's uses of its maximum, the maker's
# mark, the last recipe made, the HUD left uncovered and W A S D still walking; a landscape and an upright phone (one pane, Back);
# a Steam Deck with its controller (Handheld size, right stick, A, B).
# usage: python3 tests/craft-ui-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, os, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
if shots: os.makedirs(shots, exist_ok=True)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.321.html'); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  (got ' + json.dumps(got)[:500] + ')'))
  if not ok: fails.append(msg)
def shot(pg, name):
  if shots: pg.wait_for_timeout(250); pg.screenshot(path=os.path.join(shots, name))
PAD = """(id) => { const pad = { id, index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
# a smith at the town anvil with ingots, a hammer and tongs; returns nothing
SETUP = """() => { const S = __SF, SF = S.SF, P = S.P; P.skills.blacksmithy.v = 1000; P.skills.tailoring.v = 400;
  P.pack.items = P.pack.items.filter(i => i.id === 'gold' || i.id === 'bandage');
  SF.addItem(P.pack, SF.newItem('ironbar', 80), null); SF.addItem(P.pack, SF.newItem('cloth', 20), null); SF.addItem(P.pack, SF.newItem('strap', 20), null);
  for (const r of SF.RECIPES) if (r.station === 'anvil' && r.tool && !SF.count(P.pack, r.tool)) SF.addItem(P.pack, SF.newItem(r.tool, 1, { uses: 37, maxu: 150, material: 'iron' }), null);
  const b = S.STATIONS.find(s => s.k === 'anvil' && s.town === 'abeerdoom') || S.STATIONS.find(s => s.k === 'anvil'); P.x = b.x + .5; P.y = b.y + 1.5; P.sel = null; S.closePanel(); S.interact(); }"""
def boot(pg, name, pad=None):
  if pad: pg.add_init_script("(" + PAD + ")(" + json.dumps(pad) + ")")
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': name, 'town': 'abeerdoom', 'greenhand': True}); pg.wait_for_timeout(1200)
  pg.evaluate("() => { const b = document.querySelector('#rot:not([hidden]) [data-a=rotok]'); if (b) b.click(); }"); pg.wait_for_timeout(200)
  pg.evaluate(SETUP); pg.wait_for_timeout(250)
ST = "() => { const el = document.getElementById('panel'); return { kind: el.hidden ? null : el.dataset.kind, wide: el.classList.contains('cwide'), panes: !!el.querySelector('.cw2'), rows: el.querySelectorAll('.crow').length, det: !!el.querySelector('.cwout'), back: !!el.querySelector('[data-a=cback]') }; }"
RECT = "id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }"
meets = lambda a, b: a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]

def desktop(br):
  ctx = br.new_context(viewport={'width': 1440, 'height': 900}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  boot(pg, 'Smith'); ev = pg.evaluate
  s = ev(ST); check(s['kind'] == 'craft' and s['wide'] and s['panes'] and s['rows'] > 0 and not s['det'], 'desktop: the anvil opens one window with two panes, recipes on the left', s)
  shot(pg, '01-desktop-list.png')
  # choosing a recipe keeps the list and fills the right pane
  ev("() => __SF.ACT.ccat({ c: 'Armor' })"); ev("() => __SF.ACT.csub({ s: 'Platemail' })")
  pg.click('#panel .crow[data-r="plate_chest"]'); pg.wait_for_timeout(150)
  s = ev(ST); check(s['panes'] and s['rows'] > 0 and s['det'] and not s['back'], 'desktop: a recipe opens beside the list (no Back needed)', s)
  check(ev("() => !!document.querySelector('#panel .crow.sel[data-r=plate_chest]')"), 'the chosen recipe is marked in the list')
  # the outcome: both columns come from SF.craftOutputs (the same call the attempt makes); nothing invented
  o = ev("""() => { const S = __SF, SF = S.SF, r = SF.RECIPE.plate_chest, p = SF.craftPlan(S.P, S.P.pack, r, S.CUI.mat, null);
    const n = SF.craftOutputs(S.P, p, false, {}, true)[0], x = SF.craftOutputs(S.P, p, true, {}, true)[0];
    const cells = [...document.querySelectorAll('#panel .cwout > span')].map(e => e.textContent), at = l => { const i = cells.indexOf(l); return i < 0 ? null : [cells[i + 1], cells[i + 2]]; };
    return { want: [String(n.omax), String(x.omax)], got: at('Durability'), prot: at('Expected protection'), protWant: [S.EQ.protection(n), S.EQ.protection(x)].map(v => (Math.round(v * 10) / 10).toFixed(1)),
      make: at('You make'), name: [SF.itemName(n), SF.itemName(x)], head: [...document.querySelectorAll('#panel .cwout [role=columnheader]')].map(e => e.textContent), exc: S.pctText(p.perExc), succ: S.pctText(p.chance),
      note: document.querySelector('#panel .cwhd .note').textContent }; }""")
  check(o['got'] == o['want'] and o['prot'] == o['protWant'] and o['make'] == o['name'], 'outcome: Normal and Exceptional durability, protection and name are the rules\' own', o)
  check(o['head'][1] == 'Normal' and o['head'][2].startswith('Exceptional') and o['exc'] in o['head'][2] and o['note'].startswith(o['succ'] + ' success'), 'the odds shown are SF.craftPlan\'s (success and exceptional per attempt)', o)
  # the tool line: its material and uses of its maximum
  t = ev("""() => { const S = __SF, SF = S.SF, r = SF.RECIPE.plate_chest, it = S.findTool(r.tool); const row = [...document.querySelectorAll('#panel .cwd .row')].find(e => /^Tool:/.test(e.textContent));
    return { row: row && row.textContent, want: it ? SF.toolUses(it) + ' / ' + SF.toolMaxUses(it) + ' uses' : null }; }""")
  check(t['row'] and t['want'] and t['want'] in t['row'] and 'Iron' in t['row'], 'the tool shows its metal and uses left of its maximum', t)
  # maker's mark: GM skill, mark on: the Exceptional name carries it
  ev("() => { __SF.P.cx.mark = false; __SF.ACT.cmark(); }"); pg.wait_for_timeout(80)
  mk = ev("() => { const c = [...document.querySelectorAll('#panel .cwout > span')].map(e => e.textContent), i = c.indexOf('Maker’s mark'); return i < 0 ? null : [c[i + 1], c[i + 2]]; }")
  check(mk and mk[0] == '—' and mk[1] == '“by Smith”', 'with the mark on, only the Exceptional piece carries “by Smith”', mk)
  shot(pg, '02-desktop-plate-chest.png')
  # search: the whole catalogue, not only this station
  n_here = ev("() => document.querySelectorAll('#panel .crow').length")
  pg.click('#craftq'); pg.keyboard.type('bow', delay=20); pg.wait_for_timeout(150)
  q = ev("""() => { const rows = [...document.querySelectorAll('#panel .cwl .crow')].map(c => c.dataset.r), SF = __SF.SF; return { rows, stations: [...new Set(rows.map(r => SF.RECIPE[r].station))], want: SF.RECIPES.filter(r => /bow/i.test(r.name || SF.ITEMS[r.out].n) || /bow/i.test(SF.SKILL[r.skill].n)).length, count: document.querySelector('#panel .cwcount').textContent }; }""")
  check('bench' in q['stations'] and len(q['rows']) >= 3, 'search from the anvil finds workbench recipes too (the whole catalogue)', q)
  check(ev("() => document.activeElement && document.activeElement.id === 'craftq'"), 'the search box keeps the focus while results redraw')
  p0 = ev("() => [__SF.P.x, __SF.P.y]"); pg.keyboard.type('www'); pg.wait_for_timeout(300); p1 = ev("() => [__SF.P.x, __SF.P.y]")
  check(p0 == p1, 'typing W in the search box does not walk', [p0, p1])
  pg.fill('#craftq', ''); pg.keyboard.type('scroll'); pg.wait_for_timeout(150)
  ins = ev("() => [...document.querySelectorAll('#panel .cwl .crow')].map(c => __SF.SF.RECIPE[c.dataset.r].skill)")
  check('inscription' in ins, 'search reaches Inscription recipes (registered at run time)', ins[:5])
  shot(pg, '03-desktop-search.png')
  pg.fill('#craftq', ''); pg.wait_for_timeout(120)
  # favourites: from any station, kept on this device (interface settings, not the save)
  ev("() => __SF.ACT.crec({ r: 'plate_chest' })"); pg.click('#panel [data-a=cwfav]'); pg.wait_for_timeout(80)
  check(ev("() => __SF.SETTINGS.craftFav.includes('plate_chest') && JSON.parse(localStorage.getItem('shardfall.settings')).craftFav.includes('plate_chest')"), '☆ adds a favourite to the interface settings')
  pg.click('#panel [data-a=cwf][data-f=fav]'); pg.wait_for_timeout(80)
  check(ev("() => [...document.querySelectorAll('#panel .cwl .crow')].map(c => c.dataset.r)") == ['plate_chest'], 'the ★ filter lists the favourite')
  sv = ev("() => { __SF.save(); return JSON.stringify(__SF.saveData ? __SF.saveData() : {}).includes('craftFav'); }")
  check(not sv, 'favourites never go into the character save')
  pg.click('#panel [data-a=cwf][data-f=ready]'); pg.wait_for_timeout(80)
  rd = ev("() => [...document.querySelectorAll('#panel .cwl .crow')].map(c => c.className)")
  check(rd and all(' ok' in c for c in rd), 'Ready lists only what can be made here now', rd[:4])
  pg.click('#panel [data-a=cwf][data-f=all]'); pg.wait_for_timeout(80)
  # make: the game's own action; the recipe becomes this station's last
  ev("() => { __SF.ACT.ccat({ c: 'Weapons' }); }"); rid = ev("() => { const c = document.querySelector('#panel .crow.ok'); return c && c.dataset.r; }")
  if rid:
    ev("r => __SF.ACT.crec({ r })", rid); pg.click('#panel [data-a=cmake][data-n="1"]'); pg.wait_for_timeout(120)
    m = ev("() => ({ task: __SF.P.task && __SF.P.task.kind, last: __SF.SETTINGS.craftLast && __SF.SETTINGS.craftLast.anvil })")
    check(m['task'] == 'craft' and m['last'] == rid, 'Make 1 starts the game\'s own craft and remembers the recipe as the last made here', m)
    ev("() => { __SF.P.task = null; __SF.P.batch = null; __SF.ACT.cback(); }")
    check(ev("r => !!document.querySelector(`#panel .cwlast[data-r='${r}']`)", rid), 'the list offers the last recipe made')
  else: check(False, 'a weapon can be made at the anvil')
  # the HUD stays clear and W A S D walks (the window closes as you leave the station, as before)
  me, pn = ev(RECT, 'me'), ev(RECT, 'panel')
  check(not meets(me, pn), 'the window does not cover the player frame', [me, pn])
  pg.mouse.click(5, 450); pg.wait_for_timeout(50); ev("() => document.activeElement && document.activeElement.blur()")
  a = ev("() => [__SF.P.x, __SF.P.y]"); pg.keyboard.down('a'); pg.wait_for_timeout(500); pg.keyboard.up('a'); b = ev("() => [__SF.P.x, __SF.P.y]")
  check(abs(b[0] - a[0]) + abs(b[1] - a[1]) > .5, 'W A S D still walks with the crafting window open', [a, b])
  # reload: favourites stay
  pg.evaluate(SETUP); pg.wait_for_timeout(100); ev("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(600); pg.click('[data-c=cont]'); pg.wait_for_timeout(1000); pg.evaluate(SETUP); pg.wait_for_timeout(200)
  pg.click('#panel [data-a=cwf][data-f=fav]'); pg.wait_for_timeout(80)
  check(ev("() => [...document.querySelectorAll('#panel .cwl .crow')].map(c => c.dataset.r)") == ['plate_chest'], 'favourites survive a reload')
  ctx.close()

def phone(br, w, h, tag):
  ctx = br.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True, device_scale_factor=2); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  boot(pg, 'Tinker'); ev = pg.evaluate
  s = ev(ST); check(s['kind'] == 'craft' and not s['wide'] and not s['panes'] and s['rows'] > 0, f'{tag}: one pane, the recipe list', s)
  pn = ev(RECT, 'panel'); check(pn[0] >= 0 and pn[1] >= 0 and pn[2] <= w + 1 and pn[3] <= h + 1, f'{tag}: the window fits the screen', pn)
  me = ev(RECT, 'me'); check(not meets(me, pn), f'{tag}: the window does not cover the player frame', [me, pn])
  shot(pg, f'04-{tag}-list.png')
  rid = ev("() => { const c = document.querySelector('#panel .crow.ok') || document.querySelector('#panel .crow'); return c.dataset.r; }")
  pg.tap(f'#panel .crow[data-r="{rid}"]'); pg.wait_for_timeout(150)
  s = ev(ST); check(s['det'] and s['back'] and s['rows'] == 0, f'{tag}: a tap opens the recipe with a Back button', s)
  mk = ev("() => { const b = document.querySelector('#panel [data-a=cmake]').getBoundingClientRect(); return [b.width, b.height]; }")
  check(mk[0] >= 44 and mk[1] >= 40, f'{tag}: Make is a finger-sized button', mk)
  shot(pg, f'05-{tag}-detail.png')
  pg.tap('#panel [data-a=cback]'); pg.wait_for_timeout(120); s = ev(ST)
  check(s['rows'] > 0 and not s['det'], f'{tag}: Back returns to the list', s)
  pg.tap('#craftq'); pg.keyboard.type('shirt'); pg.wait_for_timeout(150)
  q = ev("() => [...document.querySelectorAll('#panel .crow')].map(c => __SF.SF.RECIPE[c.dataset.r].station)")
  check('bench' in q, f'{tag}: search finds recipes of other stations', q[:4])
  shot(pg, f'06-{tag}-search.png')
  ctx.close()

def deck(br):
  ctx = br.new_context(viewport={'width': 1280, 'height': 800}, screen={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  boot(pg, 'Deck', 'Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)'); ev = pg.evaluate
  def btn(i, down): ev("([i, d]) => { const b = window.__pad.buttons[i]; b.pressed = d; b.value = d ? 1 : 0; }", [i, down]); pg.wait_for_timeout(90)
  def press(i): btn(i, True); btn(i, False); pg.wait_for_timeout(80)
  def rs(x, y): ev("a => { window.__pad.axes = a; }", [0, 0, x, y]); pg.wait_for_timeout(60); ev("() => { window.__pad.axes = [0, 0, 0, 0]; }"); pg.wait_for_timeout(60)
  fo = lambda: ev("() => { const f = __SF.GP.focus; return f ? [f.dataset.a || f.id || '', f.dataset.r || f.dataset.f || ''] : null; }")
  check(ev("() => __SF.uiScale()") == 1.3, 'Steam Deck: Handheld interface size', ev("() => __SF.uiScale()"))
  ev("() => { __SF.closePanel(); __SF.GP.lastIn = performance.now(); }"); press(2); pg.wait_for_timeout(250)   # X at the anvil: interact (A in the Legacy layout; controls C10)
  s = ev(ST); check(s['kind'] == 'craft' and not s['wide'] and s['rows'] > 0, 'Deck: X at the anvil opens the crafting window (one pane: two would cover the HUD at Handheld size)', s)
  pn = ev(RECT, 'panel'); check(pn[2] <= 1281 and pn[3] <= 801, 'Deck: the window fits the 1280 × 800 screen', pn)
  me, tr = ev(RECT, 'me'), ev(RECT, 'topr'); check(not meets(me, pn) and not meets(tr, pn), 'Deck: the window covers neither the player frame nor the minimap', [me, tr, pn])
  hid = ev("p => [...document.querySelectorAll('#act button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.left < p[2] && r.right > p[0] && r.top < p[3] && r.bottom > p[1]; }).map(b => b.textContent.trim())", pn)
  check(not hid, 'Deck: no action button (Interact, Attack, hotbar) sits under the window', hid)
  f0 = fo(); check(f0 is not None and f0[0] != 'craftq', 'Deck: the highlight starts on a button, never in the search box', f0)
  got = None
  for _ in range(40):
    rs(0, 1); x = fo()
    if x and x[0] == 'crec': got = x; break
  check(got is not None, 'Deck: the right stick reaches the recipe rows', fo())
  press(0); pg.wait_for_timeout(200); s = ev(ST)
  check(s['det'] and s['back'], 'Deck: A opens the highlighted recipe', s)
  found = None
  for _ in range(30):
    x = fo()
    if x and x[0] == 'cmake': found = x; break
    rs(-1, 0) if x and x[0] == 'cn' else rs(0, 1)
  check(found is not None, 'Deck: the right stick reaches Make', fo())
  press(0); pg.wait_for_timeout(150)
  check(ev("() => __SF.P.task && __SF.P.task.kind") == 'craft', 'Deck: A on Make starts the craft')
  ev("() => { __SF.P.task = null; __SF.P.batch = null; }")
  shot(pg, '07-deck-handheld.png')
  ev("() => { const S = __SF; S.SETTINGS.uiScale = 1; S.ACT.optscale({ v: 1 }); S.openCraft('anvil'); }"); pg.wait_for_timeout(250)
  s = ev(ST); pn = ev(RECT, 'panel'); me, tr = ev(RECT, 'me'), ev(RECT, 'topr')
  check(s['wide'] and not meets(me, pn) and not meets(tr, pn), 'Deck at the Normal size: two panes, clear of the player frame and minimap', [s, me, tr, pn])
  shot(pg, '08-deck-normal-size.png')
  a = ev("() => [__SF.P.x, __SF.P.y]"); ev("() => { window.__pad.axes = [1, 0, 0, 0]; }"); pg.wait_for_timeout(500); ev("() => { window.__pad.axes = [0, 0, 0, 0]; }"); b = ev("() => [__SF.P.x, __SF.P.y]")
  check(abs(b[0] - a[0]) + abs(b[1] - a[1]) > .5, 'Deck: the left stick still walks with the window open', [a, b])
  pg.evaluate(SETUP); pg.wait_for_timeout(200); press(1); pg.wait_for_timeout(150)
  check(ev(ST)['kind'] is None, 'Deck: B closes the crafting window')
  ctx.close()

with sync_playwright() as p:
  br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  desktop(br); phone(br, 844, 390, 'phone-landscape'); phone(br, 390, 844, 'phone-upright'); deck(br)
  br.close()
check(not errs, 'no page errors', errs[:3])
print('ALL PASS' if not fails else '%d FAILED' % len(fails)); sys.exit(1 if fails else 0)
