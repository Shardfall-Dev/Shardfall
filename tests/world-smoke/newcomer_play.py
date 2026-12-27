# The first errand played as a newcomer plays it: a character made in the creator, then keys only (new-player QA 2026-12-27, NPE-12).
# The page is read to see where things are; nothing in it is set, called or moved. Three trades fight as the help line tells them to:
# a swordsman, a mage with the spell on the bar, and a smith with a dagger and no fighting skill. Then what the opening left behind:
# the journal agrees with the errand line, no empty loot window, no rat too many, a full pack keeps the reward and hands it over.
# usage: python3 tests/world-smoke/newcomer_play.py Shardfall_vX.html [/path/to/chrome]   (also run by world-smoke/run.py)
import sys, json, os, time, math
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = 0
def check(ok, msg, got=None):
  global fails
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + json.dumps(got)[:600]), flush=True); fails += 0 if ok else 1
SEE = """() => { const S = __SF, P = S.P, g = S.gqAll(), m = S.ents.filter(e => e.kind === 'mon' && e.quest && !e.gone && !e.dead).map(e => ({ x: e.x, y: e.y, d: Math.hypot(e.x - P.x, e.y - P.y) })).sort((a, b) => a.d - b.d)[0];
  return { x: P.x, y: P.y, hp: P.hp, armed: !!P.armed, sel: !!P.sel && P.sel.kind === 'mon', q: g.RM1 && g.RM1.s, m, tip: (document.querySelector('#obj small:not([hidden])') || {}).textContent || '' }; }"""
def make(b, trade):
  c = b.new_context(viewport={'width': 1280, 'height': 720}); pg = c.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_selector('[data-c=new]'); pg.click('[data-c=new]'); pg.wait_for_timeout(300); pg.fill('#ccn', 'Wren')
  pg.click('[data-c=next]'); pg.wait_for_timeout(150); pg.click(f'[data-c=tpl][data-t={trade}]'); pg.wait_for_timeout(100)
  for _ in range(2): pg.click('[data-c=next]'); pg.wait_for_timeout(150)
  pg.click('[data-c=go]'); pg.wait_for_function('() => window.__SF && __SF.P && __SF.gqAll().RM1'); pg.wait_for_timeout(500); return pg
def play(pg, trade, limit):
  t, down, tips = time.time(), set(), []
  def hold(want):
    for k in down - want: pg.keyboard.up(k)
    for k in want - down: pg.keyboard.down(k)
    down.clear(); down.update(want)
  while time.time() - t < limit:
    s = pg.evaluate(SEE)
    if s['q'] == 'done': break
    if s['tip'] not in tips: tips.append(s['tip'])
    if trade == 'mage':   # "Press Q to pick one, then 3 for Arcane Arrow, and 3 again to throw it."
      if not s['sel']: pg.keyboard.press('q')
      pg.keyboard.press('3'); pg.wait_for_timeout(350); continue
    if not s['armed']: hold(set()); pg.keyboard.press('Space'); pg.wait_for_timeout(200); continue
    m = s['m']; want = set()
    if m and m['d'] > 1.4:
      r, d = (m['x'] - s['x']) - (m['y'] - s['y']), (m['x'] - s['x']) + (m['y'] - s['y']); n = math.hypot(r, d) or 1
      if abs(r) / n > .38: want.add('d' if r > 0 else 'a')
      if abs(d) / n > .38: want.add('s' if d > 0 else 'w')
    hold(want); pg.wait_for_timeout(70)
  hold(set()); return pg.evaluate(SEE), time.time() - t, tips
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--use-gl=swiftshader']); pages = {}
  for trade, says in [('swordsman', 'Press Space and walk up to one'), ('mage', '3 for Arcane Arrow'), ('blacksmith', 'Press Space and walk up to one')]:
    pg = pages[trade] = make(b, trade); s, secs, tips = play(pg, trade, 60)
    check(any(says in t for t in tips), f'{trade}: the errand line says how this character fights', tips)
    check(s['q'] == 'done' and s['hp'] > 24, f"{trade}: the first errand is won with keys alone ({secs:.0f} s, {s['hp']:.0f} hit points left)", [s, secs])
    check(not pg.errs, f'{trade}: no page errors', pg.errs)
  pg = pages['swordsman']; J = lambda js, a=None: pg.evaluate(js, a)
  pg.wait_for_timeout(1800); pg.keyboard.press('Escape'); check(J('() => __SF.PANEL') is None, 'no window opened over the empty bodies')
  pg.keyboard.press('l'); pg.wait_for_timeout(300)
  r = J("() => ({ sum: document.querySelector('.jsum').innerText.replace(/\\s+/g, ' '), jq: [...document.querySelectorAll('#panel .jq.active')].map(e => e.innerText.replace(/\\s+/g, ' ')), track: __SF.P.cx.track })")
  check('1 in hand' in r['sum'] and '1 done' in r['sum'] and r['track'] == 'RM2' and any('The Big One' in t for t in r['jq']), 'the journal counts the opening errands: one done, one in hand, the tracked one', r)
  pg.keyboard.press('l'); b.close()

  # from here the state is set by hand: what a play would need many minutes for
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('o => __CC.quick(o)', {'name': 'Tess', 'town': 'abeerdoom'}); pg.wait_for_timeout(300); J = lambda js, a=None: pg.evaluate(js, a)
  r = J("""() => { const S = __SF, P = S.P, SF = S.SF, out = {}; const cnt = id => P.pack.items.filter(i => i.id === id).length;
    P.hidden = true; S.gqAll().RM1 = { s: 'active', p: [3], at: 1 }; const fill = []; for (let i = 0; i < 400; i++) { const it = SF.newItem('knife', 1); if (!SF.addItem(P.pack, it, SF.EQ.capFor(P)).ok) break; fill.push(it); }
    const g0 = SF.count(P.pack, 'gold') ; S.tutTick(); const q = S.gqAll().RM1; out.held = [q.s, (q.pendingItems || []).length, cnt('leather_cap'), S.gqOwed ? S.gqOwed('RM1') : null];
    S.openPanel('journal'); out.btn = !!document.querySelector('#panel [data-a=gqauto][data-q=RM1]'); S.closePanel(); for (let i = 0; i < 5; i++) S.tutTick(); out.still = cnt('leather_cap');
    for (let i = 0; i < 2; i++) P.pack.items.splice(P.pack.items.indexOf(fill[i]), 1); P.pack.ver++; for (let i = 0; i < 5; i++) S.tutTick(); out.paid = [cnt('leather_cap'), SF.count(P.pack, 'gold') - g0, (q.pendingItems || []).length, q.pending];
    for (let i = 0; i < 5; i++) { P.pack.ver++; S.tutTick(); } out.once = [cnt('leather_cap'), SF.count(P.pack, 'gold') - g0]; return out; }""")
  check(r['held'][:3] == ['done', 1, 0] and r['btn'] and r['still'] == 0, 'a full pack keeps the reward waiting, with a Claim button in the journal', r)
  check(r['paid'] == [1, 15, 0, 0] and r['once'] == [1, 15], 'with room in the pack it comes by itself, once', r)
  r = J("""() => { const S = __SF, P = S.P, Y = S.TUT_PRACTICE.yard, at = S.TUT_SPOT.yard(), yard = () => S.ents.filter(e => e.quest === 'yard' && !e.gone && !e.dead), out = []; P.x = at.x; P.y = at.y + 3; S.gqAll().BW1 = { s: 'active', p: [1, 0], at: 1 };
    const go = () => { for (let i = 0; i < 12; i++) { Y.next = 0; S.tutTick(); } out.push(yard().length); }; go(); S.rmEnt(yard()[0]); S.gqAll().BW1.p[1] = 1; go(); yard()[0].target = P; S.gqAll().BW1.p[1] = 2; go(); return out; }""")
  check(r == [2, 1, 0], 'the yard sends only the rats still asked for, and none after the last', r)
  r = J("""() => { const S = __SF, P = S.P, q = S.gqAll(); for (const id of ['RM1', 'BW1', 'CG1', 'FT1']) q[id] = { s: 'done', p: [], at: 1 }; P.cx.abAud = { n: 1 }; P.created.town = 'abeerdoom'; P.greenhand = { s: 0, end: null }; P.cx.track = 'BK1'; S.LEAD.last = null; S.openPanel('journal'); const t = document.querySelector('#panel').innerText; return [t.includes('Or go another way'), [...document.querySelectorAll('#panel [data-a=gqgo]')].map(b => b.dataset.q)]; }""")
  check(r[0] and len(r[1]) and 'BK1' not in r[1], 'after the third errand the journal shows other ways to go while one is tracked, also after a reload', r)
  r = J("""async () => { const S = __SF, P = S.P, tip = async () => { await new Promise(r => setTimeout(r, 400)); return (document.querySelector('#obj small:not([hidden])') || {}).textContent || ''; }, out = [];
    P.ghost = true; P.ghostAt = 1e9; out.push(await tip()); P.ghost = false;
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), pad = { id: 'pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad, null, null, null] }); await tip(); buttons[14].pressed = true; await tip(); buttons[14].pressed = false; P.ghost = true; out.push(await tip()); P.ghost = false;
    S.gqAll().RM1 = { s: 'active', p: [0], at: 1 }; const at = S.TUT_SPOT.market(); P.x = at.x; P.y = at.y; P.hidden = true; S.TUT_PRACTICE.market.next = 0; for (let i = 0; i < 6; i++) S.tutTick(); out.push(await tip()); return out; }""")
  check(r[0].endswith('press E there to live again.') or r[0] == 'Press E to live again.', 'a ghost is told which key brings them back', r)
  check(' X ' in r[1] and 'RT+X' in r[2], 'with a controller in hand the line names its buttons', r)
  pg.click('#panel [data-a=jtab][data-t=capital]', timeout=5000); check('We are Lord Scottish' in pg.inner_text('#panel'), 'the journal keeps what the king said'); check(not errs, 'no page errors', errs); b.close()
print('newcomer play:', 'all passed' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
