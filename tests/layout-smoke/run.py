# Window layout at every screen size (UX-07, UX-08, UX-09): the Character window, the backpack and the journal never cover each other,
# the player's own figure, the minimap or the action buttons on a fresh open; on a landscape phone the gear windows take turns;
# every close button is on the screen; no title or caption ends in "…"; a window the player moved keeps its place and is clamped
# back on a smaller screen.  Real key presses (C, B, L), real mouse drag, Chromium at 1920x1080, 1440x900, 1280x800 (also Handheld 1.3) and 844x390.
# usage: python3 tests/layout-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, os, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0] if args else 'Shardfall_v0.321.html'); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME')
fails, errs = [], []
def check(ok, msg, got=None):
  print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  (got ' + json.dumps(got)[:500] + ')'))
  if not ok: fails.append(msg)
if shots: os.makedirs(shots, exist_ok=True)
SIZES = [(1920, 1080, 1), (1440, 900, 1), (1280, 800, 1), (1280, 800, 1.3), (844, 390, 1)]
STATE = """() => {
  const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const vis = id => { const e = document.getElementById(id); return e && !e.hidden && e.getBoundingClientRect().width ? e : null; };
  const out = { hh: +getComputedStyle(document.documentElement).getPropertyValue('--uis') || 1, vw: innerWidth, vh: innerHeight, wins: {}, clipped: [], closeOut: [] };
  for (const id of ['eqwin', 'panel']) { const e = vis(id); if (!e) continue; out.wins[id] = R(e);
    for (const x of e.querySelectorAll('.x')) { const r = R(x); if (r.r > innerWidth + 1 || r.b > innerHeight + 1 || r.l < -1 || r.t < -1) out.closeOut.push(id); }
    for (const t of e.querySelectorAll('b, .note, .cstat span, .ph *')) { if (t.children.length === 0 && t.textContent.trim() && getComputedStyle(t).textOverflow === 'ellipsis' && t.clientWidth > 1 && t.scrollWidth > t.clientWidth + 1) out.clipped.push(id + ':' + t.textContent.trim().slice(0, 30)); } }
  for (const id of ['topr', 'act']) { const e = vis(id); if (e) out[id] = R(e); }
  out.player = { l: innerWidth / 2 - 30, r: innerWidth / 2 + 30, t: innerHeight / 2 - 48, b: innerHeight / 2 + 38 };
  return out; }"""
def meets(a, b): return a['l'] < b['r'] and b['l'] < a['r'] and a['t'] < b['b'] and b['t'] < a['b']
def judge(pg, tag):
  s = pg.evaluate(STATE); w = s['wins']; names = list(w)
  for i, a in enumerate(names):
    if len(names) == 1 or (s['vh'] >= 520 and s['hh'] == 1): check(not meets(w[a], s['player']), f'{tag}: {a} is clear of the player', w[a])   # a landscape phone with both gear windows open keeps them side by side and may cover the player
    for k in ('topr', 'act'): check(k not in s or not meets(w[a], s[k]), f'{tag}: {a} is clear of {k}', [w[a], s.get(k)])
    check(w[a]['l'] >= -1 and w[a]['t'] >= -1 and w[a]['r'] <= s['vw'] + 1 and w[a]['b'] <= s['vh'] + 1, f'{tag}: {a} is on the screen', w[a])
    for b in names[i + 1:]: check(not meets(w[a], w[b]), f'{tag}: {a} and {b} do not overlap', [w[a], w[b]])
  check(not s['closeOut'], f'{tag}: every close button is on the screen', s['closeOut'])
  check(not s['clipped'], f'{tag}: no title or caption is cut with an ellipsis', s['clipped'])
  return s
with sync_playwright() as p:
  b = p.chromium.launch(**({'executable_path': chrome} if chrome else {}))
  for (w, h, k) in SIZES:
    tag = f'{w}x{h}' + (' handheld' if k != 1 else '')
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=h < 520); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500)
    if k != 1: pg.evaluate("k => { __SF.SETTINGS.uiScale = k; document.documentElement.style.setProperty('--uis', String(k)); document.body.classList.toggle('hh', k === 1.3); }", k)
    pg.keyboard.press('c'); pg.wait_for_timeout(250); s = judge(pg, tag + ' C'); check('eqwin' in s['wins'], f'{tag}: C opens the Character window')
    pg.keyboard.press('b'); pg.wait_for_timeout(400); s = judge(pg, tag + ' C+B'); check('panel' in s['wins'], f'{tag}: B opens the backpack', list(s['wins']))
    if shots: pg.screenshot(path=f'{shots}/{tag.replace(" ", "-")}-C+B.png')
    pg.keyboard.press('l'); pg.wait_for_timeout(400); s = judge(pg, tag + ' +L'); check('panel' in s['wins'], f'{tag}: L opens the journal', list(s['wins']))
    if shots: pg.screenshot(path=f'{shots}/{tag.replace(" ", "-")}-journal.png')
    # a window the player moved by its title bar keeps that place (saved) and is clamped back on screen when the screen shrinks
    if 'eqwin' not in s['wins']: pg.keyboard.press('c'); pg.wait_for_timeout(250)
    hd = pg.evaluate("() => { const r = document.querySelector('#eqwin .eqh').getBoundingClientRect(); return [r.left + 20, r.top + 18]; }")
    before = pg.evaluate("() => { const r = document.getElementById('eqwin').getBoundingClientRect(); return [r.left, r.top]; }")
    pg.mouse.move(*hd); pg.mouse.down(); dx = 60 if before[0] < w / 2 else -60; pg.mouse.move(hd[0] + dx, hd[1], steps=4); pg.mouse.up(); pg.wait_for_timeout(150)
    after = pg.evaluate("() => { const r = document.getElementById('eqwin').getBoundingClientRect(); return [r.left, r.top]; }")
    check(abs(after[0] - before[0] - dx) <= 40, f'{tag}: the Character window drags by its title bar', [before, after])
    check(pg.evaluate("() => !!__SF.SETTINGS.eqPos"), f'{tag}: its place is saved')
    pg.evaluate("() => { __SF.SETTINGS.eqPos = { x: 5000, y: 5000 }; }"); pg.set_viewport_size({'width': 844, 'height': 390}); pg.wait_for_timeout(500)
    r = pg.evaluate(STATE)['wins'].get('eqwin'); check(r and r['r'] <= 845 and r['b'] <= 391, f'{tag}: a saved place far off screen is clamped back on at 844x390', r)
    ctx.close()
  # a phone held upright (2026-12-23): the action bar is on the screen, Attack above it, and online the online bar below both
  ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.goto('file://' + f); pg.wait_for_timeout(500)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior', 'town': 'abeerdoom'}); pg.wait_for_timeout(1500)
  for online in (False, True):
    r = pg.evaluate("""on => { document.body.classList.toggle('online', on); document.body.classList.toggle('online-items', on); let o = document.getElementById('owbar');
      if (on && !o) { o = document.createElement('div'); o.id = 'owbar'; o.innerHTML = '<span class="ondot"></span><b>Online</b>' + ['Bag', 'Gear', 'Spells', 'Skills', 'Help', 'Options', 'Leave'].map(t => `<button class="ccb sm">${t}</button>`).join(''); document.body.appendChild(o); }
      dispatchEvent(new Event('resize')); const q = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { bar: q('#abar'), atk: q('#act'), ow: q('#owbar') }; }""", online)
    pg.wait_for_timeout(200); tag = 'upright phone' + (' online' if online else '')
    check(r['bar']['l'] >= 0 and r['bar']['r'] <= 390 and r['bar']['b'] <= 844, f'{tag}: the whole action bar is on the screen', r)
    check(r['atk']['b'] <= r['bar']['t'], f'{tag}: Attack stands above it', r)
    u = pg.evaluate("""() => { const S = window.__SF; S.log('A long line a newcomer is given: put on the leather cap, one more rat ran up the lane, follow the golden arrow to it.', '#ffe08a'); S.hudFit();
      for (const t of ['You dismount.', 'You mount your horse.', 'You dismount.', 'You mount your horse.']) S.log(t); S.__n = 0;
      const l = document.getElementById('log').getBoundingClientRect(), m = S.playerKeepOut(); return { log: { l: l.left, r: l.right, t: l.top, b: l.bottom }, me: m, lines: [...document.getElementById('log').children].map(e => e.textContent), ride: (() => { const S = window.__SF; S.P.mount = { type: 'horse' }; S.refreshHud(); const a = document.getElementById('b-run').getBoundingClientRect(), b = document.getElementById('b-ride').getBoundingClientRect(), o = { gap: a.top - b.bottom }; S.P.mount = null; S.refreshHud(); return o; })() }; }""")
    check(u['log']['b'] <= u['me']['top'], f'{tag}: the message log stands over the character, not on them', u)
    check(len(u['lines']) <= 3 and len(set(u['lines'])) == len(u['lines']), f'{tag}: the log shows three lines at most, each once', u['lines'])
    check(u['ride']['gap'] >= 30, f'{tag}: Dismount stands well clear of Sprint', u['ride'])
    if online: check(r['ow']['l'] >= 0 and r['ow']['r'] <= 390 and r['ow']['t'] >= r['bar']['b'], f'{tag}: the online bar lies below it', r)
  b.close()
# QA 2026-12-23: touch targets round the player and the left HUD column, at every listed size
import subprocess
check(subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hud.py'), f] + ([chrome] if chrome else [])).returncode == 0, 'tests/layout-smoke/hud.py passes')
# playtest 2026-12-29: the online bar against the Chat log button, and your own bandage online
check(subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'online_hud.py'), f] + ([chrome] if chrome else [])).returncode == 0, 'tests/layout-smoke/online_hud.py passes')
check(not errs, 'no page errors', errs[:3])
print('FAILED' if fails else 'PASS'); sys.exit(1 if fails else 0)
