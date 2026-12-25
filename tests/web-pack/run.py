# The packed page (tools/web/pack.js, server/src/webgame.ts) looks exactly like the single file it was made from: the same places, held at the
# same instant, compared pixel by pixel; and it survives a bad line (pictures that fail to arrive are asked for again).
# usage: node tools/web/pack.js && python3 tests/web-pack/run.py Shardfall_v0.330.html [/path/to/chrome] [folder for pictures of a difference]
import sys, os, io, subprocess, socket, asyncio, warnings
from PIL import Image, ImageChops
from playwright.async_api import async_playwright
warnings.filterwarnings('ignore', category=DeprecationWarning)   # Pillow's getdata
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'; out = sys.argv[3] if len(sys.argv) > 3 else None
# The files hold the same colours (pack.js compares them), but a browser rounds colour times alpha its own way for WebP and for PNG, and the dyes
# work on the rounded values: a few steps of 255 in half see-through and dyed pixels, more in a handful of nearly invisible edge pixels.
STEP, STRAY = 4, .0005
fails = 0
def check(ok, msg, got=None):
  global fails; print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  got: ' + str(got)[:600]), flush=True); fails += 0 if ok else 1
# the page's clock, dice and frames are the test's: nothing moves unless it says so
HOLD = """(() => { let a = 7; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__seed = n => { a = n; }; window.__t = 1000; const D = Date, T0 = 1781524800000; performance.now = () => window.__t; window.Date = class extends D { constructor(...x) { if (x.length) super(...x); else super(T0 + window.__t); } static now() { return T0 + window.__t; } };
  let q = []; window.requestAnimationFrame = cb => q.push(cb); window.__frame = ms => { window.__t += ms; const now = q; q = []; for (const c of now) c(window.__t); }; })()"""
# a name rises at once with what is drawn under it but sinks slowly (e._nh, drawEnt in src/game.js: 8 % of the way a frame, about a second in play).
# Somebody dressed late was still a pixel or so high eight frames on, and in a crowd one name a pixel high pushes every name above it up a line:
# 0.9767 % of Mynoc (2026-12-25). So frames are drawn until every name lies still; true = something moved, so what else is awaited is looked at again
NAMES = """(() => { let i = 0; for (;; i++) { const h = __SF.ents.map(e => e._nh || 0); __frame(0); if (i > 299 || !__SF.ents.some((e, j) => Math.abs((e._nh || 0) - h[j]) > .0005)) return i > 0; } })()"""
# name, where: a town by its shrine, or a point
PLACES = [('Abeerdoom', 'abeerdoom'), ('Mynoc', 'mynoc'), ('Vespar', 'vespar'), ('Brackenwold', 'skara'), ('Moonglen', 'moonglen'), ('Saltmarsh Quay', 'quay')]
MONS = ['skeleton', 'spider', 'boar', 'wisp']
async def shots(pw, url, tag, fail_every=0):
  b = await pw.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--allow-file-access-from-files']); x = await b.new_context(viewport={'width': 1280, 'height': 720}); pg = await x.new_page(); errs = []; res = {}; dropped = []; restless = []
  pg.on('pageerror', lambda e: errs.append(str(e))); await pg.route('**://fonts.g*/**', lambda r: r.abort()); await pg.add_init_script(HOLD)
  if fail_every:
    n = {'n': 0}; seen = set()
    async def flaky(r):
      n['n'] += 1
      if r.request.resource_type == 'image' and r.request.url not in seen and n['n'] % fail_every == 0: seen.add(r.request.url); dropped.append(r.request.url); return await r.abort()
      if r.request.resource_type == 'fetch': await asyncio.sleep(1)   # clothes unpacked in the background come late, as on a busy machine: main went red on that by chance (2026-12-24)
      await r.continue_()
    await pg.route('**/assets/**', flaky)
  async def settle():   # until every picture asked for is in, everyone's clothes are unpacked (FIG, src/figcuts.js: in the background, and with the clock held nobody runs out of patience) and put together (two people a frame), painting asks for no more, and every name lies still over its head
    calm = 0
    for _ in range(400):
      await pg.evaluate('__frame(0)'); busy = await pg.evaluate("(() => { const F = __SF.FIG, v = window.__waits; window.__waits = __NPC3D.N3F.waits; const n = performance.getEntriesByType('resource').length, w = window.__was; window.__was = n; return n !== w || !!(SF_ART.st.want > SF_ART.st.got) || !SF_ART.st.quiet || window.__pend > 0 || F.q.length > 0 || F.busy > 0 || __NPC3D.N3F.waits !== v; })()")
      if not busy: busy = await pg.evaluate(NAMES)
      calm = 0 if busy else calm + 1
      if calm >= 8: return
      await asyncio.sleep(.1)
    restless.append(await pg.evaluate("JSON.stringify({ art: SF_ART.st, pend: __pend, unpacking: __SF.FIG.q.length + __SF.FIG.busy })"))
  await pg.add_init_script("""(() => { performance.setResourceTimingBufferSize(1e5); window.__pend = 0; const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, get: d.get, set(v) { if (!this.__p) { this.__p = 1; window.__pend++; const e = () => { if (this.__p) { this.__p = 0; window.__pend--; } }; this.addEventListener('load', e, { once: true }); this.addEventListener('error', e, { once: true }); } d.set.call(this, v); } }); })()""")
  await pg.goto(url); 
  for _ in range(300):   # (wait_for_function would read the page's own stopped clock)
    if await pg.evaluate('!!(window.__CC && window.__SF)'): break
    await asyncio.sleep(.1)
  else: raise SystemExit(f'{tag}: the game did not start: {errs}')
 
  await pg.evaluate("__seed(11); __CC.quick({ name: 'Tess' })"); await settle()
  for name, id in PLACES:
    await pg.evaluate("""([id, mons]) => { const S = __SF, P = S.P, s = S.SHRINES.find(o => o.id === id); for (const e of S.ents) if (e.testMon) e.gone = true; __seed(5); P.x = s.x + 3.5; P.y = s.y + 3.5; P.drawn = false; S.LOG.length = 0;
      S.WS.clock.setHour(S.GT, 12); mons.forEach((m, i) => { const e = S.spawnMon(m, -4 + 2 * i, 3); if (e) e.testMon = 1; }); }""", [id, MONS]); await settle()
    res[name] = await pg.evaluate("(() => { for (const c of document.querySelectorAll('#artcover')) c.remove(); __frame(0); return document.querySelector('canvas').toDataURL(); })()")
  await pg.evaluate("__SF.openPanel('gear')")   # the paper doll
  await settle(); check(not restless, f'{tag}: every place came to rest before its picture was taken', restless); st = await pg.evaluate('({ remote: SF_ART.remote, lost: SF_ART.st.lost, ...__SF.envArt() })')
  await b.close(); return res, errs, st, dropped
async def main():
  s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
  srv = subprocess.Popen(['node', '--import', 'tsx', 'tests/web-pack/serve.ts', root, os.path.basename(f), str(port)], cwd=root, stdout=subprocess.PIPE, text=True)
  try:
    if 'ready' not in (srv.stdout.readline() or ''): check(False, 'the pack is served'); return
    async with async_playwright() as pw:
      (one, e1, s1, _), (two, e2, s2, _), (three, e3, s3, dropped) = await asyncio.gather(shots(pw, f'http://127.0.0.1:{port + 1}/', 'file'), shots(pw, f'http://127.0.0.1:{port}/', 'pack'), shots(pw, f'http://127.0.0.1:{port}/', 'flaky', 9))
    check(not e1 and not e2, 'no page errors, single file or packed', [e1, e2]); check(not s1['remote'] and s2['remote'], 'the single file carries its pictures, the pack fetches them', [s1, s2])
    check(s2['lost'] == 0 and not s2['fail'] and s2['got'] == s2['all'], f"all {s2['all']} atlases arrive", s2)
    im = lambda u: Image.open(io.BytesIO(__import__('base64').b64decode(u.split(',')[1]))).convert('RGB')
    seen = {n: len(set(im(u).resize((320, 180), 0).getdata())) for n, u in one.items()}; check(min(seen.values()) > 500 and len(set(one.values())) == len(one), 'six different, drawn places to compare', seen)   # never pass on six black pictures
    for what, got in (('packed', two), ('packed on a line that drops one in nine', three)):
      for name in one:
        a, b = im(one[name]), im(got[name]); d = ImageChops.difference(a, b); n = sum(1 for p in d.getdata() if max(p) > STEP) / (a.size[0] * a.size[1])
        check(a.size == b.size and n <= STRAY, f'{name}, {what}: the same picture ({n:.4%} of the pixels off by more than {STEP} of 255)', d.getbbox())
        if n > STRAY and out: os.makedirs(out, exist_ok=True); k = name.replace(' ', '-') + '-' + str(len(what)); a.save(f'{out}/{k}-file.png'); b.save(f'{out}/{k}-pack.png')
    check(not e3 and len(dropped) > 5 and s3['lost'] == 0, f'{len(dropped)} pictures lost on the way were asked for again', [e3, s3])
  finally: srv.terminate(); srv.wait(10)
asyncio.run(main()); print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
