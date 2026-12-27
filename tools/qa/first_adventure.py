# The first adventure as a newcomer plays it, from the character creator to the end of The Stolen Letter: rats at the market, the
# Big One, the king, Sergeant Hale, the thief outside the North Gate, his body, and one of the three endings. Every step is a key, a
# mouse, a finger or a controller button; the page is only READ (where the arrow points, what the help line says, where walls are).
# The fights are fought by doing what the help line says, word for word, so a line that names the wrong thing loses the fight here.
# usage: python3 tools/qa/first_adventure.py Shardfall_vX.html [trade:device:ending ...] [--shots DIR]      offline
#        python3 tools/qa/first_adventure.py --online [trade:device:ending ...]     all at once on one local realm (TEST_ADMIN_DATABASE_URL)
# trades: swordsman mage blacksmith archer tamer; devices: keys mouse touch legacy layered; endings: return sell keep
import asyncio, json, math, os, re, sys, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
argv = sys.argv[1:]; SHOTS = argv[argv.index('--shots') + 1] if '--shots' in argv else None; ONLINE = '--online' in argv
runs = [a for a in argv if re.match(r'^\w+:\w+:\w+$', a)] or ['swordsman:keys:return', 'mage:layered:sell', 'blacksmith:touch:keep', 'archer:mouse:return', 'tamer:legacy:sell']
html = next((os.path.abspath(a) for a in argv if a.endswith('.html')), None); LIMIT = int(os.environ.get('LIMIT', 900))
PAD = """() => { const pad = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] }); }"""
BTN = {'A': 0, 'B': 1, 'X': 2, 'Y': 3, 'LB': 4, 'RB': 5, 'LT': 6, 'RT': 7, 'View': 8, 'Menu': 9, 'R3': 11, 'D-pad up': 12, 'D-pad down': 13, 'D-pad left': 14, 'D-pad right': 15}
# reading the page: where I stand, what the line at the top says, the arrow's end, my practice foe, and the way there round the walls
SEE = """() => { const S = __SF, P = S.P, G = S.gqAll(), o = S.questObjective(), w = o && (o.way || o.at), g = id => (G[id] || {}).s || 'none';
  const scr = e => { const q = S.pxOf(e.x, e.y); return [(q[0] - S.CAM.x) / S.CAM.f, (q[1] - S.CAM.y) / S.CAM.f]; };
  const foe = S.ents.filter(e => e.kind === 'mon' && !e.gone && !e.dead && /market rat|big grey rat|letter thief/i.test(e.name || '') || e.kind === 'mon' && e.quest && !e.gone && !e.dead).sort((a, b) => S.dist(a, P) - S.dist(b, P))[0];
  const me = P, sel = P.sel && !P.sel.gone ? { name: P.sel.name, mon: P.sel.kind === 'mon', x: P.sel.x, y: P.sel.y, d: S.dist(P.sel, P) } : null, w2 = S.W;
  return { x: P.x, y: P.y, hp: P.hp, max: S.SF.maxHp(P), mana: P.mana, ghost: !!P.ghost, armed: !!P.armed, sel, held: !!P.held, prep: !!P.prep, ranged: !!w2.ranged || w2.skill === 'archery', reach: w2.reach || 1, panel: document.querySelector('#panel') && !document.querySelector('#panel').hidden ? document.querySelector('#panel').dataset.kind : null,
    q: { RM1: g('RM1'), RM2: g('RM2'), LT1: g('LT1') }, end: (G.LT1 || {}).end || null, king: (P.cx.abAud || {}).n || 0, track: P.cx.track, line: o ? o.t : '', way: !!(o && o.way), to: w && w.x !== undefined ? { x: w.x, y: w.y, name: w.name || w.n || '' } : null, tip: ((document.querySelector('#obj small:not([hidden])') || {}).textContent) || '',
    foe: foe && { name: foe.name, x: foe.x, y: foe.y, d: S.dist(foe, P), los: S.los(P, foe), scr: scr(foe) }, letter: S.SF.count(P.pack, 'royal_letter'), open: S.SF.count(P.pack, 'royal_letter_open'), gold: S.SF.count(P.pack, 'gold'), bandages: S.SF.count(P.pack, 'bandage'), scr: scr(P), log: S.LOG.slice(-4).map(l => l.t) }; }"""
WAY = """([tx, ty, stop]) => { const S = __SF, P0 = S.P, P = { x: Math.round(P0.x * 2) / 2, y: Math.round(P0.y * 2) / 2 }, st = .5, R = 520, N = 2 * R + 1, key = (i, j) => (i + R) * N + j + R, ok = new Uint8Array(N * N), cost = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1);
  const shut = S.DOORS.filter(d => !d.open && Math.hypot(d.x - P.x, d.y - P.y) < 270), door = (x, y) => shut.some(d => x > d.col[0] - .4 && x < d.col[2] + .4 && y > d.col[1] - .8 && y < d.col[3] + .8);   // a shut door is a way: it opens
  const can = (i, j) => { const k = key(i, j); if (!ok[k]) { const x = P.x + i * st, y = P.y + j * st; ok[k] = S.canStand(P0, x, y) || door(x, y) ? 1 : 2; } return ok[k] === 1; };
  { let b = null, bd = 9; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const x = P.x + a * .5, y = P.y + c * .5, d = Math.hypot(x - P0.x, y - P0.y); if (d < bd && S.canStand(P0, x, y)) { bd = d; b = [x, y]; } } if (b) [P.x, P.y] = b; }
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], h = (i, j) => Math.hypot(P.x + i * st - tx, P.y + j * st - ty) / st, B = Array.from({ length: 6000 }, () => []), f0 = h(0, 0);
  const push = (i, j, g) => B[Math.max(0, Math.min(5999, Math.floor((g + h(i, j) - f0) * 1.5)))].push([i, j, g]); let best = [0, 0], bd = f0 * st, seen = 0, hit = null; cost[key(0, 0)] = 0; push(0, 0, 0);
  for (let b = 0; b < 6000 && !hit; b++) while (B[b].length && !hit) { const n = B[b].pop(), g = cost[key(n[0], n[1])]; if (n[2] > g + 1e-3) continue; const d = h(n[0], n[1]) * st; if (d < bd) { bd = d; best = n; } if (d <= stop) { hit = n; break; }
    for (const [a, c] of D) { const i = n[0] + a, j = n[1] + c; if (Math.abs(i) >= R || Math.abs(j) >= R || !can(i, j) || a && c && !(can(n[0] + a, n[1]) && can(n[0], n[1] + c))) continue; let gg = g + (a && c ? 1.414 : 1); if (!(can(i + 1, j) && can(i - 1, j) && can(i, j + 1) && can(i, j - 1))) gg += .6; const k = key(i, j); if (cost[k] <= gg) continue; cost[k] = gg; from[k] = key(n[0], n[1]); push(i, j, gg); } }
  const n = hit || best, path = []; let k = key(n[0], n[1]); while (k >= 0) { path.push([P.x + (Math.floor(k / N) - R) * st, P.y + (k % N - R) * st]); k = from[k]; } path.reverse(); return { path, hit: !!hit, left: bd }; }"""
SHUT = "() => { const S = __SF, P = S.P, d = S.DOORS.find(d => !d.open && Math.hypot((d.col[0] + d.col[2]) / 2 - P.x, (d.col[1] + d.col[3]) / 2 - P.y) < 1.7); return !!d; }"
class Bot:
  def __init__(s, page, trade, dev, ending, size): s.p, s.trade, s.dev, s.ending, s.size = page, trade, dev, ending, size; s.down, s.last, s.tips, s.t0, s.marks, s.mouse, s.stick, s.deaths = set(), None, [], time.time(), {}, None, False, 0
  def say(s, *a): print(f'[{s.trade}/{s.dev} {time.time() - s.t0:5.0f}s]', *a, flush=True)
  async def see(s):
    for _ in range(3):
      try: v = await s.p.evaluate(SEE); break
      except Exception as e: err = e; await asyncio.sleep(1)
    else: raise err
    if v['tip'] and (not s.tips or s.tips[-1] != v['tip']): s.tips.append(v['tip'])
    return v
  # ---- hands ----
  async def walk(s, dx, dy):   # a direction in the world, or 0, 0 to stand
    r, d = dx - dy, dx + dy; n = math.hypot(r, d)
    if s.dev == 'keys' or s.dev == 'mouse' and n == 0 and s.down:
      want = set()
      if n:
        if abs(r) / n > .38: want.add('d' if r > 0 else 'a')
        if abs(d) / n > .38: want.add('s' if d > 0 else 'w')
      for k in s.down - want: await s.p.keyboard.up(k)
      for k in want - s.down: await s.p.keyboard.down(k)
      s.down = want
    if s.dev == 'mouse':
      if n:
        cx, cy = s.size[0] / 2, s.size[1] / 2; await s.p.mouse.move(cx + r / n * 200, cy + d / n * 130)
        if not s.mouse: await s.p.mouse.down(button='right'); s.mouse = True
      elif s.mouse: await s.p.mouse.up(button='right'); s.mouse = None
    if s.dev in ('legacy', 'layered'): await s.p.evaluate('a => { __pad.axes = a; }', [r / n, d / n, 0, 0] if n else [0, 0, 0, 0])
    if s.dev == 'touch':
      ox, oy = s.size[0] * .2, s.size[1] * .62
      if n:
        if not s.stick: await s.finger('touchStart', ox, oy); s.stick = True
        await s.finger('touchMove', ox + r / n * 50, oy + d / n * 50)
      elif s.stick: await s.finger('touchEnd'); s.stick = False
  async def finger(s, t, x=None, y=None): await s.cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [] if x is None else [{'x': x, 'y': y, 'id': 1}]})
  async def press(s, name):   # "Space", "E", "RT+A", "LB+RB+B"
    if s.dev in ('legacy', 'layered'):
      ps = re.findall(r'D-pad \w+|LB|RB|LT|RT|R3|View|Menu|[ABXY]', name); assert ps, name
      js = "([i, d]) => { const b = __pad.buttons[i]; b.pressed = !!d; b.value = d; }"
      for x in ps: await s.p.evaluate(js, [BTN[x], 1]); await asyncio.sleep(.09)
      for x in reversed(ps): await s.p.evaluate(js, [BTN[x], 0]); await asyncio.sleep(.06)
    else: await s.p.keyboard.press({'Space': ' '}.get(name, name.lower() if len(name) == 1 else name))
  async def click(s, sel):   # a button of a window, where it is on the screen
    el = s.p.locator(sel).first
    try:
      await el.scroll_into_view_if_needed(timeout=2500); b = await el.bounding_box(timeout=1500)
      if not b: return False
      x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2; await (s.p.touchscreen.tap(x, y) if s.dev == 'touch' else s.p.mouse.click(x, y)); return True
    except Exception as e: s.say('no press on', sel, str(e)[:90]); return False
  async def interact(s):
    if s.dev == 'touch': await s.click('#b-int')
    else: await s.press(await s.p.evaluate("() => __SF.plLoad().layout === 'legacy' ? 'A' : __SF.plGlyphOf('act:interact')") if s.dev in ('legacy', 'layered') else 'e')   # what the controls hint at the foot of the screen says
  # ---- journeys ----
  async def go(s, x, y, stop, secs=240, until=None):
    t, path, at, stuck, lastp = time.time(), [], 0, 0, None
    while time.time() - t < secs:
      v = await s.see()
      if v['ghost']: await s.walk(0, 0); return 'ghost'
      if until and until(v): await s.walk(0, 0); return 'until'
      if math.hypot(v['x'] - x, v['y'] - y) <= stop: await s.walk(0, 0); return 'there'
      if v['foe'] and v['foe']['d'] < 9 and v['tip'] and v['hp'] < v['max'] * .5: await s.walk(0, 0); return 'fight'
      if not path or time.time() - at > 9 or stuck > 8:
        await s.walk(0, 0); r = await s.p.evaluate(WAY, [x, y, max(.4, stop - .3)]); path, at, stuck = r['path'] if len(r['path']) > 1 else [], time.time(), 0
        if not path: s.say('no way on to', round(x), round(y), 'left', round(r['left'], 1), 'from', round(v['x'], 1), round(v['y'], 1), 'doors', await s.p.evaluate("() => __SF.DOORS.filter(d => Math.hypot(d.x - __SF.P.x, d.y - __SF.P.y) < 30).map(d => [d.x, d.y, d.open, __SF.canStand(__SF.P, d.x + .5, d.y - .6), __SF.canStand(__SF.P, d.x + .5, d.y), __SF.canStand(__SF.P, d.x + .5, d.y + .6)])")); return 'blocked'
      while path and math.hypot(path[0][0] - v['x'], path[0][1] - v['y']) < .45: path.pop(0)
      if not path: continue
      stuck = stuck + 1 if lastp and math.hypot(lastp[0] - v['x'], lastp[1] - v['y']) < .02 else 0; lastp = (v['x'], v['y'])
      n = path[min(len(path) - 1, 1)]; await s.walk(n[0] - v['x'], n[1] - v['y'])
      await asyncio.sleep(.06)
      if stuck in (3, 7) and await s.p.evaluate(SHUT): await s.walk(0, 0); s.say('a shut door; the line says:', v['tip']); await s.interact(); await asyncio.sleep(.6)
    await s.walk(0, 0); return 'late'
  async def revive(s):
    s.deaths += 1; s.say('died; the line says:', (await s.see())['tip']); t = time.time()
    while time.time() - t < 200:
      v = await s.see()
      if not v['ghost']: s.say('alive again'); return
      r = await s.p.evaluate("() => { const S = __SF, P = S.P, L = [...(S.HEALERS || []), ...S.ents.filter(e => e.kind === 'npc' && e.role === 'healer')]; return L.map(e => [e.x, e.y]).sort((a, b) => Math.hypot(a[0] - P.x, a[1] - P.y) - Math.hypot(b[0] - P.x, b[1] - P.y))[0]; }")
      if r: await s.goghost(*r)
      await s.interact(); await asyncio.sleep(1)
  async def goghost(s, x, y):
    t = time.time()
    while time.time() - t < 90:
      v = await s.see(); 
      if not v['ghost'] or math.hypot(v['x'] - x, v['y'] - y) < 2: break
      r = await s.p.evaluate(WAY, [x, y, 1.5]); 
      for n in r['path'][1:12:2]:
        for _ in range(12):
          v = await s.see()
          if math.hypot(n[0] - v['x'], n[1] - v['y']) < .5: break
          await s.walk(n[0] - v['x'], n[1] - v['y']); await asyncio.sleep(.06)
      if len(r['path']) < 2: break
    await s.walk(0, 0)
  # ---- the fight: the help line is the only teacher ----
  async def fight(s, name, done, secs=int(os.environ.get('FIGHT', 150))):
    t, low, hist, tapped = time.time(), 999, [], 0
    while time.time() - t < secs:
      v = await s.see(); tip, f = v['tip'], v['foe']; low = min(low, v['hp'])
      if tip and (not hist or hist[-1] != tip): hist.append(tip)
      if done(v): break
      if v['ghost']: await s.walk(0, 0); s.say(f'{name}: lost the fight', hist[-6:]); await s.revive(); return False
      if not f: await s.walk(0, 0); await asyncio.sleep(.2); continue
      if f['d'] > 13 or not tip and f['d'] > 3: await s.go(f['x'], f['y'], 7 if v['ranged'] or 'pick one' in tip else 1.3, 8); continue
      m = re.search(r'Hurt\? Press (.+?) to bandage', tip)
      if m: await s.walk(0, 0); await s.press(m[1]); await asyncio.sleep(.4); continue
      if 'Tap Bandage on your bar' in tip: await s.tapbar('andage'); await asyncio.sleep(.4); continue
      m = re.match(r'Tap one, then tap (.+?) on your bar', tip)
      if m or tip.startswith('Now tap the'):
        await s.walk(0, 0)
        if not (v['sel'] or {}).get('mon') or tip.startswith('Now tap'): await s.p.touchscreen.tap(f['scr'][0], f['scr'][1] - 14); await asyncio.sleep(.25)
        if m: await s.tapbar(m[1]); await asyncio.sleep(.3)
        continue
      if ' is coming' in tip: await s.walk(0, 0); await asyncio.sleep(.12); continue
      m = re.match(r'(.+?) throws .+? at the', tip) or re.match(r'(.+?) picks a target for', tip) or re.match(r'The .+? is picked\. Press (.+?) for ', tip) or re.match(r'You have picked .+?\. (.+?) moves on', tip) or re.match(r'Press (.+?) to pick one', tip)
      if m: await s.walk(0, 0); await s.press(re.sub(' again$', '', m[1])); await asyncio.sleep(.25); continue
      m = re.search(r'(?:Or p|P)ress (.+?) and (walk up|stand still)', tip)
      if m and not v['armed']: await s.walk(0, 0); await (s.click('#b-atk') if s.dev == 'touch' else s.press(m[1])); await asyncio.sleep(.3); v = await s.see()
      if v['ranged'] and v['armed']: 
        if f['d'] > 8 or not f['los']: await s.go(f['x'], f['y'], 6, 4)
        else: await s.walk(0, 0); await asyncio.sleep(.15)
        continue
      # the thief of another player may be nearer than mine: walk up to the one that is selected
      g = v['sel'] if (v['sel'] or {}).get('mon') else f
      if math.hypot(g['x'] - v['x'], g['y'] - v['y']) > v['reach'] + .15: 
        if f['los']: await s.walk(g['x'] - v['x'], g['y'] - v['y']); await asyncio.sleep(.07)
        else: await s.go(g['x'], g['y'], 1.2, 4)
      else: await s.walk(0, 0); await asyncio.sleep(.1)
    await s.walk(0, 0); v = await s.see(); ok = done(v); s.say(f"{name}: {'won' if ok else 'NOT WON'} in {time.time() - t:.0f}s, lowest {low:.0f} of {v['max']:.0f} hit points; lines: {hist[:4]}")
    if not ok: await s.shot('lost-' + name.replace(' ', '-')); s.say('  now:', json.dumps(await s.p.evaluate("() => ({ log: __SF.LOG.slice(-2).map(l => l.t), did: __SF.INPUT.trace.slice(-2).map(x => x.id + x.t), now: performance.now(), pad: [__SF.GP.on, __SF.GP.mode, __SF.GP.prev, (window.__pad || {}).buttons && __pad.buttons.map(b => +b.pressed).join('')], pl: [__SF.PL.lt, __SF.PL.rt, __SF.PL.lb, __SF.PL.rb, !!__SF.PL.cap, !!__SF.PL.conf, __SF.PL.last], scope: (__SF.gpScope() || {}).id, screen: __SF.SCREEN, panel: __SF.PANEL, bandage: !!__SF.P.bandage })"))[:1500])
    return ok
  async def tapbar(s, word):
    i = await s.p.evaluate("w => { const v = e => e.getClientRects().length > 0; const L = [...document.querySelectorAll('#act .slot, #abars button, .tusq, [data-a=slot]')].filter(v); const i = L.findIndex(e => (e.textContent + ' ' + (e.title || '') + ' ' + (e.getAttribute('aria-label') || '')).toLowerCase().includes(w.toLowerCase())); if (i < 0) return null; const r = L[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }", word)
    if not i:
      if word not in s.marks: s.marks[word] = 1; s.say('NOT ON THE BAR:', word)
      return
    await s.p.touchscreen.tap(*i)
  async def shot(s, n):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); await s.p.screenshot(path=f'{SHOTS}/{s.trade}-{s.dev}-{n}.png')
  async def talk(s, who, sel, until, stop=1.9):   # to a person by the arrow, then a button of their window
    for _ in range(30):
      v = await s.see()
      if until(v): return True
      if v['ghost']: await s.revive(); continue
      if not v['to']: await asyncio.sleep(1); continue
      if v['way']: a = v['to']; r = await s.go(a['x'], a['y'], 1.2, 120, lambda v: not v['way'] or not v['to'] or math.hypot(v['to']['x'] - a['x'], v['to']['y'] - a['y']) > 1); await asyncio.sleep(0 if r in ('there', 'until') else 1); continue   # the arrow's next corner first
      p = await s.p.evaluate("n => { const e = __SF.ents.find(e => e.kind === 'npc' && (e.name || '').startsWith(n)); return e && [e.x, e.y]; }", who) if who else None
      to = p or [v['to']['x'], v['to']['y']]; r = await s.go(to[0], to[1], stop); 
      if r not in ('there',): s.say('to', who, ':', r, 'line:', v['line']); await asyncio.sleep(1); continue
      await asyncio.sleep(.3); tip = (await s.see())['tip']; await s.interact(); await asyncio.sleep(1)
      if sel and await s.p.locator(sel).count(): await s.click(sel); await asyncio.sleep(1.2)
      elif sel: s.say('pressed Interact near', who, '(line:', tip + ') got window', (await s.see())['panel'])
      if until(await s.see()): return True
      await s.shut() if s.dev in ('keys', 'mouse') else await s.press('B') if s.dev != 'touch' else await s.click('#panel [data-a=close], #panel .x')
    return until(await s.see())
  async def shut(s):   # close a window the way this device does
    for _ in range(3):
      if not (await s.see())['panel']: return
      if s.dev == 'touch': await s.click('#panel [data-a=close], #panel .x')
      elif s.dev in ('legacy', 'layered'): await s.press('B')
      else: await s.p.keyboard.press('Escape')
      await asyncio.sleep(.3)
  async def adventure(s):
    if s.dev in ('legacy', 'layered'): 
      await s.press('D-pad up'); await asyncio.sleep(.3)
      if s.dev == 'legacy':   # Options, Controls, Gamepad: the layout by its own button
        await s.p.evaluate("() => __SF.plSetLayout('legacy')"); await asyncio.sleep(.3); await s.press('LT'); await asyncio.sleep(.3)
    ok = {}; v = await s.see(); await s.shot('0-start'); ok['Rats at the Market'] = await s.fight('Rats at the Market', lambda v: v['q']['RM1'] == 'done') or await s.fight('again', lambda v: v['q']['RM1'] == 'done')
    for _ in range(4):
      v = await s.see()
      if v['q']['RM2'] == 'done': break
      if v['ghost']: await s.revive(); continue
      if not v['to']: await asyncio.sleep(1); v = await s.see()   # online the next errand comes with the server's answer
      if v['to']: await s.go(v['to']['x'], v['to']['y'], 5, 60, lambda v: v['foe'] and v['foe']['d'] < 10)
      await s.fight('The Big One', lambda v: v['q']['RM2'] == 'done', 45)
    ok['The Big One'] = (await s.see())['q']['RM2'] == 'done'; v = await s.see(); s.say('then:', v['line'], '|', v['tip'])
    ok['the king'] = await s.talk('Lord Scottish', None, lambda v: v['king'] > 0); await asyncio.sleep(1); v = await s.see(); s.say('after the king:', v['line']); await s.shot('1-king')
    ok['Hale'] = await s.talk('Sergeant-at-arms Roderic Hale', '#panel [data-a=gqacc][data-q=LT1]', lambda v: v['q']['LT1'] == 'active'); await s.shot('2-hale')
    await s.shut()
    for _ in range(6):
      v = await s.see(); s.say(v['line'], '| hp', v['hp'], '| to', v['to'] and [round(v['to']['x']), round(v['to']['y'])])
      if v['letter'] or 'put him down' not in v['line'] and 'Put down' not in v['line']: break
      if v['ghost']: await s.revive(); continue
      await s.go(v['to']['x'], v['to']['y'], 7, 300, lambda v: v['foe'] and v['foe']['name'] == 'letter thief' and v['foe']['d'] < 11); await s.shot('3-thief')
      await s.fight('the thief', lambda v: 'Put down' not in v['line'], 150)
    v = await s.see(); ok['the thief'] = 'Put down' not in v['line']; s.say('then:', v['line'], '|', v['tip'])
    for _ in range(6):
      v = await s.see()
      if v['letter'] or not v['to'] or 'letter from' not in v['line']: break
      await s.go(v['to']['x'], v['to']['y'], 1.2, 30); await asyncio.sleep(.3); s.say('at the body:', (await s.see())['tip']); await s.interact(); await asyncio.sleep(1); await s.shot('4-body')
      if await s.p.locator('#panel [data-a=takeall]').count(): await s.click('#panel [data-a=takeall]') if s.dev not in ('legacy', 'layered') else await s.press('X'); await asyncio.sleep(1.2)
    v = await s.see(); ok['the letter in the pack'] = v['letter'] == 1; g0 = v['gold']; s.say('letter', v['letter'], '|', v['line'])
    await s.shut()
    over = lambda v: v['q']['LT1'] == 'done'
    if s.ending == 'return': ok['the ending'] = await s.talk('Sergeant-at-arms Roderic Hale', '#panel [data-a=gqclaim][data-q=LT1]', over)
    elif s.ending == 'sell': ok['the ending'] = await s.talk('Nell Cutter', '#panel [data-a=gqsell][data-q=LT1]', over) if await s.nell() else False
    else:
      for _ in range(3):
        if over(await s.see()): break
        if s.dev == 'touch' and ONLINE: await s.click('#owbar [data-a=bag]')
        elif s.dev == 'touch': await s.click('#b-menu') and await asyncio.sleep(.4); await s.click('#menuScr [data-p=bag]')
        else: await s.press('B' if s.dev in ('keys', 'mouse') else 'LB' if s.dev == 'legacy' else 'LB+RB+B')
        await asyncio.sleep(.7); u = await s.p.evaluate("() => (__SF.P.pack.items.find(i => i.id === 'royal_letter') || {}).uid"); await s.click(f'#panel [data-u="{u}"]'); await asyncio.sleep(.6); await s.shot('5-keep')
        for _ in range(2):   # asked once, then the seal breaks
          if await s.p.locator('[data-a=gqkeep]').count(): await s.click('[data-a=gqkeep]'); await asyncio.sleep(.8)
        await asyncio.sleep(1)
      ok['the ending'] = over(await s.see())
    v = await s.see(); ok['paid once'] = [v['gold'] - g0, v['letter'], v['open'], v['end']] == {'return': [35, 0, 0, None], 'sell': [50, 0, 0, 'sell'], 'keep': [0, 0, 1, 'keep']}[s.ending]; await s.shot('6-end')
    s.say('END', json.dumps(ok), 'gold', v['gold'] - g0, 'letter', v['letter'], 'opened', v['open'], 'end', v['end'], 'deaths', s.deaths, 'log', v['log'], 'next:', v['line']); s.ok = ok; return all(ok.values())
  async def nell(s):   # the errand names the quay; a player looks for the inn there. The page is read for where she stands
    r = await s.p.evaluate("() => { const g = __SF.gqNpc && __SF.ents.find(e => /^Nell Cutter/.test(e.name || '')); return g && [g.x, g.y]; }")
    if not r: s.say('Nell not in sight; walking to the quay'); r = await s.p.evaluate("() => { const w = __SF.giverWay && __SF.GQD && __SF.GQD.LT1.ends.sell; return null; }")
    if not r: r = [float(x) for x in os.environ.get('NELL', '0,0').split(',')]
    for _ in range(4):
      g = await s.go(r[0], r[1], 1.8, 300); s.say('to Nell:', g)
      if g == 'there': return True
      if g == 'ghost': await s.revive()
    return False
bad = []
async def creator(pg, trade, name):
  await pg.fill('#ccn', name); await pg.click('[data-c=next]'); await asyncio.sleep(.2); await pg.click(f'[data-c=tpl][data-t={trade}]'); await asyncio.sleep(.2)
  for _ in range(2): await pg.click('[data-c=next]'); await asyncio.sleep(.25)
  await pg.click('[data-c=go]')
async def one(b, spec, realm=None):
  trade, dev, ending = spec.split(':'); size = (844, 390) if dev == 'touch' else (1280, 800) if dev in ('legacy', 'layered') else (1100, 700)
  ctx = await b.new_context(viewport={'width': size[0], 'height': size[1]}, **({'is_mobile': True, 'has_touch': True} if dev == 'touch' else {})); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  if dev in ('legacy', 'layered'): await pg.add_init_script('(' + PAD + ')()')
  s = Bot(pg, trade, dev, ending, size); s.ok = {}
  if dev == 'touch': s.cdp = await ctx.new_cdp_session(pg)
  try:
    if realm:
      who = await asyncio.to_thread(realm.do, 'return account()'); await ctx.add_cookies([{'name': 'sf_session', 'value': who['token'], 'url': realm.url}]); await pg.goto(realm.url + '/?online=roster', timeout=120000); await pg.click('[data-c=on-new]', timeout=60000); await asyncio.sleep(.5)
      await creator(pg, trade, 'Q' + trade[:3] + ''.join(chr(97 + b % 26) for b in os.urandom(5))); await pg.click('[data-c=on-play]', timeout=60000); await pg.wait_for_function("window.__ONLINE && __ONLINE.world && __ONLINE.state.lobby.status === 'connected' && __ONLINE.world.ps && __SF.gqAll().RM1", timeout=120000)
    else:
      await pg.goto('file://' + html); await pg.wait_for_selector('[data-c=new]'); await pg.click('[data-c=new]'); await asyncio.sleep(.4); await creator(pg, trade, 'Wren'); await pg.wait_for_function('() => window.__SF && __SF.P && __SF.gqAll().RM1', timeout=60000)
    await asyncio.sleep(1); s.t0 = time.time(); good = await asyncio.wait_for(s.adventure(), LIMIT)
  except Exception as e: good = False; s.say('STOPPED', type(e).__name__, str(e)[:300]); 
  if errs: s.say('PAGE ERRORS', errs[:3])
  if not good or errs: bad.append(spec)
  try: await s.shot('last')
  except Exception: pass
  await ctx.close()
async def main():
  realm = None
  if ONLINE: sys.path.insert(0, os.path.join(ROOT, 'tests', 'e2e')); import realm as RL; os.environ['LIVE'] = '1'; realm = RL.Realm(int(os.environ.get('PORT', 8890))); await asyncio.to_thread(realm.start)
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--use-gl=swiftshader'])
    try: await asyncio.gather(*(one(b, r, realm) for r in runs))
    finally:
      if realm: realm.close()
    await b.close()
  print('ALL PLAYED THROUGH' if not bad else 'NOT THROUGH: ' + ' '.join(bad)); sys.exit(1 if bad else 0)
if __name__ == '__main__': asyncio.run(main())
