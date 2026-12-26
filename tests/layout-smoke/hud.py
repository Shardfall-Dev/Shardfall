# Touch targets and the left HUD column (QA 2026-12-23): no control takes a tap meant for the player or the ground under it
# (document.elementFromPoint, at every listed size and between them); every button and all twelve hotbar slots still answer at
# their own centre; the welcome log, the objective and the controls panel never overlap, right after character creation, with long
# messages, with the game fonts and with the fallback fonts; and the same after a resize, a rotation and a reload.
# usage: python3 tests/layout-smoke/hud.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
import sys, os, re, json
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME')
if shots: os.makedirs(shots, exist_ok=True)
fails, errs = [], []
def check(ok, msg, got=None):
  if not ok: print('FAIL ' + msg + ('' if got is None else '  (got ' + json.dumps(got)[:400] + ')')); fails.append(msg)
# (width, height, touch). The nine sizes of the QA brief, then sizes between and beyond them.
LISTED = [(568, 320, True), (667, 375, True), (812, 375, True), (844, 390, True), (915, 412, True), (1024, 768, True), (1280, 720, False), (1366, 768, False), (1920, 1080, False)]
BETWEEN = [(600, 330, True), (640, 360, True), (720, 360, True), (740, 390, True), (780, 360, True), (896, 414, True), (932, 430, True), (1024, 768, False), (1100, 700, False), (1440, 900, False), (390, 844, True)]
PROBE = """() => {
  const vw = innerWidth, vh = innerHeight, cx = vw / 2, feet = vh / 2 + 34, portrait = vh > vw;
  const vis = e => { if (!e || e.closest('[hidden]')) return null; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; };
  const out = { taken: [], dead: [], overlaps: [], off: [] };
  // the player's figure (about 56 px tall, 40 wide) and the ground at its feet
  for (let x = cx - 20; x <= cx + 20; x += 4) for (let y = feet - 56; y <= feet + 8; y += 4) { const e = document.elementFromPoint(x, y); if (!e || e.tagName !== 'CANVAS') { const n = e ? (e.getAttribute('aria-label') || e.id || e.className) : 'nothing'; if (!out.taken.includes(n)) out.taken.push(n); } }
  for (const b of document.querySelectorAll('#abar button, #act button, #b-say, #topr button')) { const r = vis(b); if (!r || b.disabled) continue; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const n = b.getAttribute('aria-label') || b.id || b.className || b.textContent.trim().slice(0, 20); if (!h || !(h === b || b.contains(h))) out.dead.push(n + ' -> ' + (h ? (h.getAttribute('aria-label') || h.id || h.className) : 'nothing'));
    if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.off.push(n); }
  if (!portrait) {
    const parts = {}; for (const s of ['#me', '#obj', '#log', '#gph', '#b-say', '#topr', '#abar', '#abar .abtg', '#abar .qbtab', '#abar .pftab']) { const r = vis(document.querySelector(s)); if (r) parts[s] = r; }
    if (parts['#log'] && parts['#log'].height < 1) delete parts['#log'];
    for (const a of ['#log', '#obj', '#gph']) for (const b in parts) { if (a === b || !parts[a]) continue; const p = parts[a], q = parts[b];
      if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.overlaps.push(a + ' x ' + b); }
  }
  const log = document.getElementById('log'), last = log.lastElementChild; out.logH = Math.round(log.getBoundingClientRect().height); out.lines = log.children.length;
  if (last && !portrait) { const a = last.getBoundingClientRect(), c = log.getBoundingClientRect(); out.newest = a.bottom <= c.bottom + 1; }
  return out; }"""
LONG = """() => { const log = document.getElementById('log'); for (const t of ['Hearthwake: warm hearth till dawn! Maud Ashgrove at the King’s Rest in Abeerdoom has errands for the feast, and the lanterns burn at every shrine of Anniabreen until the old year turns.',
  'Townsfolk teach their trade’s skills for gold, up to 33.0. Tap them, choose how far to learn and see the price before you pay. '.repeat(2), 'The newest line.']) { const d = document.createElement('div'); d.textContent = t; log.appendChild(d); } }"""
def look(pg, tag, long=False):
  s = pg.evaluate(PROBE)
  check(not s['taken'], f'{tag}: a tap on the player or its ground reaches the world', s['taken'])
  check(not s['dead'], f'{tag}: every button answers at its own centre', s['dead'])
  check(not s['off'], f'{tag}: every button is on the screen', s['off'])
  check(not s['overlaps'], f'{tag}: log, objective and controls panel overlap nothing', s['overlaps'])
  check(s.get('newest', True), f'{tag}: the newest line of the log is in view', s)
  if s['lines']: check(s['logH'] >= 40, f'{tag}: the log has room for at least two lines', s['logH'])
def slots(pg, tag):
  seen = set()
  for turn in range(2):
    seen |= set(pg.evaluate("""() => [...document.querySelectorAll('#abar .abs')].filter(b => { const r = b.getBoundingClientRect(); if (!r.width) return false; const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h && (h === b || b.contains(h)); }).map(b => b.dataset.i)"""))
    flip = pg.locator('#abar.fold .abtool .flip')
    if not flip.count() or not flip.is_visible(): break
    flip.click(); pg.wait_for_timeout(200)
  check(len(seen) == 12, f'{tag}: all twelve hotbar slots answer (both pages)', sorted(seen))
def start(b, w, h, touch, fonts):
  ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
  if not fonts: ctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.abort())
  pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'swordsman', 'town': 'abeerdoom'}); pg.wait_for_timeout(1200)
  return ctx, pg
def upright(pg):   # a phone held upright shows "Turn your phone sideways" first; the player may choose to stay upright
  ok = pg.locator('#rot [data-a=rotok]')
  if ok.count() and ok.is_visible(): ok.click(); pg.wait_for_timeout(400)
with sync_playwright() as p:
  b = p.chromium.launch(**({'executable_path': chrome} if chrome else {}))
  for fonts in (True, False):
    for (w, h, touch) in (LISTED + BETWEEN if fonts else LISTED):
      tag = f'{w}x{h}' + (' touch' if touch else '') + ('' if fonts else ' fallback fonts')
      ctx, pg = start(b, w, h, touch, fonts); upright(pg)
      look(pg, tag)
      if shots and fonts: pg.screenshot(path=f'{shots}/{w}x{h}{"-touch" if touch else ""}.png')
      pg.evaluate(LONG); pg.wait_for_timeout(400); look(pg, tag + ' long messages')
      slots(pg, tag); ctx.close()
    print(('ok   ' if not fails else '     ') + ('game' if fonts else 'fallback') + ' fonts done')
  # resize, rotation and reload on one phone
  ctx, pg = start(b, 844, 390, True, True)
  for (w, h) in ((568, 320), (390, 844), (667, 375), (1280, 720), (568, 320)):
    pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(700); upright(pg); look(pg, f'resized to {w}x{h}')
  # five effects at once take two lines in the player frame: the errand line goes down with it (it lay over "poisoned")
  pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(700); upright(pg)
  fx = """on => { const S = __SF, P = S.P, u = S.GT + 60; P.mg = on ? { armor: { v: 9, until: u }, reactive: { pool: 40, until: u }, mirror: { n: 3, until: u }, night: u } : {}; P.poison = null; S.refreshHud(); S.hudFit();
    const m = document.getElementById('me').getBoundingClientRect(), o = document.getElementById('obj').getBoundingClientRect(); return [Math.round(m.bottom), Math.round(o.top), Math.round(m.height)]; }"""
  one, two = pg.evaluate(fx, False), pg.evaluate(fx, True); check(two[2] > one[2] and two[1] >= two[0], 'a second line of effects is never behind the errand line', [one, two]); pg.evaluate(fx, False)
  pg.set_viewport_size({'width': 568, 'height': 320}); pg.wait_for_timeout(700); upright(pg)
  pg.reload(); pg.wait_for_timeout(900); go = pg.locator('[data-c=cont]')
  if go.count(): go.first.click()
  pg.wait_for_timeout(1500); check(pg.evaluate("() => !!(window.__SF && __SF.P)"), 'the character is back after a reload'); look(pg, 'after a reload at 568x320'); slots(pg, 'after a reload')
  ctx.close(); b.close()
check(not errs, 'no page errors', errs[:3])
print('FAILED: %d checks' % len(fails) if fails else 'PASS'); sys.exit(1 if fails else 0)
