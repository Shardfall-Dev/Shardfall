# How the online game feels on a bad line (2026-12-23, before the beta: testers play over mobile data). One phone-sized page plays the
# real server through a proxy that behaves like a mobile connection, and the page's own drawing is measured:
#   delay       150, 300 and 600 ms there and back, with or without an uneven part on top;
#   lost        a lost packet does not vanish under TCP: it holds up itself and everything behind it for one more round trip and a bit;
#   gap         nothing passes for some seconds and the connection lives: it comes back at TCP's next retry, which doubles (0.3, 0.9,
#               2.1, 4.5, 9.3, 18.9, 38 s after the loss), and a connection begun meanwhile hangs till its own retry (1, 3, 7, 15, 31 s);
#   switch      Wi-Fi to mobile data: the old connection is dead at both ends and nobody is told; new ones work;
#   lock        the screen goes dark: the page's scripts stop, the connection dies, the page comes back to the front.
# Measured, at every frame drawn, from the camera (it follows the character exactly):
#   pull        the character leaves the way it was walking: a frame's step more than JUMP m over what a run covers in that time;
#   stuck       a key is held and the character stands;
#   tap         from the tap to the first thing the page shows for it, and to the server's answer;
#   mate        the same jumps and stops for another player, who walks steadily on a clean line;
#   back        from the line's return (or the switch) to the character walking again on the server, a key held all the while;
#   told        from the line going quiet to the page saying so in words the player can see.
# usage: python3 tests/e2e/badline.py [--only name,name] [--json out.json] [--no-taps]   (needs the compose stack, as online_flow.py)
#   BADLINE_ROOT=dir measures another checkout (before / after; badline_server.ts must be there too), BADLINE_PORT runs two side by side.
import argparse, asyncio, json, os, random, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROOT = os.path.abspath(os.environ.get('BADLINE_ROOT', HERE))
from playwright.async_api import async_playwright

BASE_PORT = int(os.environ.get('BADLINE_PORT', '8798'))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
RETRY = [.3, .9, 2.1, 4.5, 9.3, 18.9, 38.1]   # when TCP tries again after a loss, on a line that answers nothing
SYN = [1, 3, 7, 15, 31]                       # and when a new connection does

class Line:
    def __init__(self, ws): self.ws, self.dead, self.writers, self.stall = ws, False, [], []
class MobileNet:
    """a TCP proxy: every chunk waits half the round trip, plus an uneven part, plus the hold-up of a lost packet, in order"""
    def __init__(self, port, target): self.port, self.target, self.lines, self.rng = port, target, [], random.Random(7); self.set()
    def set(self, rtt=0, uneven=0, loss=0): self.rtt, self.uneven, self.loss = rtt / 1000, uneven / 1000, loss
    async def start(self): self.gap_from = self.gap_to = 0; self.server = await asyncio.start_server(self.accept, '127.0.0.1', self.port)
    def gap(self, secs): self.gap_from = time.monotonic(); self.gap_to = self.gap_from + secs
    def switch(self):
        for l in self.lines:
            if l.dead: continue
            l.dead = True
            if not l.ws:
                for w in l.writers: w.transport.abort()
    async def accept(self, cr, cw):
        t0 = time.monotonic()
        if t0 < self.gap_to: await asyncio.sleep(next((r for r in SYN if t0 + r >= self.gap_to), SYN[-1]))
        try: first = await cr.read(65536); sr, sw = await asyncio.open_connection('127.0.0.1', self.target)
        except Exception: cw.close(); return
        if not first: cw.close(); sw.close(); return
        l = Line(b'websocket' in first.lower()); l.writers = [cw, sw]; self.lines.append(l)
        asyncio.ensure_future(self.pump(l, cr, sw, first)); asyncio.ensure_future(self.pump(l, sr, cw, b''))
    def due(self, ws):
        now = time.monotonic(); d = self.rtt / 2
        if ws:
            if self.uneven: d += self.uneven * self.rng.random() ** 2
            if self.loss and self.rng.random() < self.loss: d += self.rtt + .1
        if now < self.gap_to: d += next(r for r in RETRY if self.gap_from + r >= self.gap_to) - (now - self.gap_from)
        return now + d
    async def pump(self, l, r, w, first):
        q = asyncio.Queue()
        async def writer():
            while True:
                due, data = await q.get(); d = due - time.monotonic()
                if d > 0: await asyncio.sleep(d)
                if l.dead: continue
                try:
                    if data is None: w.close(); return
                    w.write(data); await w.drain()
                except Exception: return
        asyncio.ensure_future(writer())
        if first: q.put_nowait((self.due(l.ws), first))
        while True:
            try: data = await r.read(65536)
            except Exception: data = b''
            if not l.dead: q.put_nowait((self.due(l.ws), data or None))
            if not data: return

# The probe: once a frame, where the character is drawn (from the camera, whole pixels) and where the mate is. HW, HH: half a tile on screen.
PROBE = """(HW, HH) => { const S = window.__SF, B = window.__BL = { on: false, rows: [], start() { this.rows = []; this.on = true; }, stop() { this.on = false; return this.rows; } };
  let last = 0; const f = t => { if (B.on && t !== last) { last = t; const P = S.P, C = S.CAM, a = S.ALPHA, m = S.ents.find(e => e.kind === 'remote'); const z = window.innerWidth;
    B.rows.push([performance.now(), C.x, C.y, m ? m._px === undefined ? m.x : m._px + (m.x - m._px) * a : null, m ? m._py === undefined ? m.y : m._py + (m.y - m._py) * a : null, P.x, P.y]); }
    if (B.cutAt && !B.toldAt) for (const q of ['#ownet.on', '#owbar b']) { const el = document.querySelector(q); if (el && el.offsetParent !== null | getComputedStyle(el).position === 'fixed' && getComputedStyle(el).display !== 'none' && /connect|weak/i.test(el.textContent)) B.toldAt = performance.now(); } requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
JUMP = .25; RUN = 5.6

def feel(rows, cols, k=None, moving=None):
    """jumps and stops in a drawn path. cols: the two columns; k: camera pixels to metres"""
    jumps, far, stood, still_since = 0, 0., 0., None; px = None
    for r in rows:
        x, y = r[cols[0]], r[cols[1]]
        if x is None: px = None; continue
        if k: x, y = (x / k[0] + y / k[1]) / 2, (y / k[1] - x / k[0]) / 2
        if px:
            dt = min(.5, (r[0] - px[0]) / 1000); d = ((x - px[1]) ** 2 + (y - px[2]) ** 2) ** .5; over = d - RUN * dt
            if over > JUMP: jumps += 1; far = max(far, d)
            if d < .02 and dt < .4:
                still_since = still_since if still_since is not None else px[0]
            else:
                if still_since is not None and r[0] - still_since > 250: stood += (r[0] - still_since) / 1000
                still_since = None
        px = (r[0], x, y)
    if still_since is not None and rows and rows[-1][0] - still_since > 250: stood += (rows[-1][0] - still_since) / 1000
    return {'jumps': jumps, 'far': round(far, 2), 'stood': round(stood, 2)}

class Play:
    def __init__(self, page, net, ctl): self.page, self.net, self.ctl = page, net, ctl
    async def op(self, name): return await asyncio.to_thread(lambda: json.load(urllib.request.urlopen(f'http://127.0.0.1:{self.ctl}/{name}', timeout=10)))
    async def field(self):
        await self.op('calm'); await self.op('field'); await self.page.wait_for_timeout(int(self.net.rtt * 1000) + 700)
    async def walk(self, secs, during=None):
        """hold a key, turn every 0.8 s round a square; what happens meanwhile is `during`"""
        p = self.page; await p.evaluate('__BL.start()'); t0 = time.monotonic(); i = 0; task = asyncio.ensure_future(during()) if during else None
        await p.keyboard.down('d'); held = 'd'
        while time.monotonic() - t0 < secs or task and not task.done():
            await p.wait_for_timeout(800); i += 1; k = 'dsaw'[i % 4]; await p.keyboard.down(k); await p.keyboard.up(held); held = k
        await p.keyboard.up(held); rows = await p.evaluate('__BL.stop()')
        if task: await task
        return rows
    async def tap(self, js, done, wait=4000, settle=350):
        """run what a tap runs; ms to the first thing shown for it, and to the server's answer"""
        r = await self.page.evaluate("""async ([js, done, wait]) => { const S = __SF, O = __ONLINE; const sig = () => JSON.stringify([S.LOG.length && S.LOG[S.LOG.length - 1].t, S.PANEL, !!S.P.prep, !!S.P.held, !!S.P.armed, S.P.task && S.P.task.label, !!document.querySelector('.owask.on'), O.player.pack.ver]);
          const D = new Function('S', 'O', 'P', 'return ' + done), s0 = sig(), t0 = performance.now(); let shown = null; new Function('S', 'O', 'P', js)(S, O, S.P);
          for (;;) { const t = performance.now() - t0; if (shown === null && sig() !== s0) shown = Math.round(t); let ok = false; try { ok = D(S, O, S.P); } catch (e) { } if (ok) return { shown: shown === null ? Math.round(t) : shown, done: Math.round(t) }; if (t > wait) return { shown, done: null, said: S.LOG.slice(-2).map(l => l.t) }; await new Promise(r => requestAnimationFrame(r)); } }""", [js, done, wait])
        await self.page.wait_for_timeout(settle); return r

async def feel_line(pl, secs=9, during=None):
    s0 = await pl.op('info'); c0 = await pl.page.evaluate('__ONLINE.world.corrections')
    rows = await pl.walk(secs, during); s1 = await pl.op('info')
    if os.environ.get('BADLINE_ROWS'): json.dump(rows, open(os.environ['BADLINE_ROWS'], 'w'))
    k = await pl.page.evaluate('[__BL.HW, __BL.HH]')
    a, m = feel(rows, (1, 2), k), feel(rows, (3, 4)); fps = len(rows) / max(.1, (rows[-1][0] - rows[0][0]) / 1000)
    return {'pulls': a['jumps'], 'pulled_m': a['far'], 'stuck_s': a['stood'], 'mate_jumps': m['jumps'], 'mate_stood_s': m['stood'], 'corrections': await pl.page.evaluate('__ONLINE.world.corrections') - c0,
            'steps_dropped': (s1 or s0)['dropped'] - s0['dropped'], 'fps': round(fps)}

async def taps(pl):
    """attack, a spell, drop, loot, shop, buy, trade, dress: each as its button does it"""
    p, o = pl.page, {}
    await pl.op('shop'); await p.wait_for_timeout(int(pl.net.rtt * 1000) + 900)
    o['equip'] = await pl.tap("O.itemAct('equip', { u: P.pack.items.find(i => i.id === 'dagger').uid })", "O.player.equip.weapon && O.player.equip.weapon.id === 'dagger'")
    o['undress'] = await pl.tap("O.itemAct('uneq', { s: 'weapon' })", "!O.player.equip.weapon")
    n = "O.player.pack.items.reduce((s, i) => s + (i.id === 'bandage' ? i.qty : 0), 0)"; pile = "S.ents.filter(e => e.kind === 'corpse' && e.online && e.pile).sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0]"
    have = lambda: p.evaluate(f"(() => {{ const O = __ONLINE; return {n}; }})()")
    c = await have(); u = "P.pack.items.filter(i => i.id === 'bandage')"
    o['drop'] = await pl.tap(f"O.itemAct('drop', {{ u: {u}[0].uid, q: 2 }})", f"{n} === {c - 2}")
    await p.wait_for_timeout(500)
    o['loot open'] = await pl.tap(f"O.openRemains({pile})", "S.PANEL === 'loot'")
    o['loot take'] = await pl.tap("O.itemAct('takeall', {})", f"{n} === {c}")
    o['shop open'] = await pl.tap("O.openCounter(S.ents.find(e => e.keeper && /^Gus/.test(e.name)))", "S.PANEL === 'shop'")
    o['buy'] = await pl.tap("O.counterAct('buy', { id: 'bandage' })", f"{n} === {c + 1}")
    o['trade'] = await pl.tap("P.sel = S.ents.find(e => e.kind === 'remote'); document.body.appendChild(Object.assign(document.createElement('button'), { id: 'bltr' })).dataset.a = 'tropen'; document.getElementById('bltr').click(); document.getElementById('bltr').remove()", "S.PANEL === 'trade'")
    await p.evaluate("(() => { const b = document.createElement('button'); b.dataset.a = 'trcan'; document.body.appendChild(b); b.click(); b.remove(); })()"); await p.wait_for_timeout(int(pl.net.rtt * 1000) + 300)
    b = await pl.op('beast'); await p.wait_for_timeout(int(pl.net.rtt * 1000) + 500)
    o['attack'] = await pl.tap(f"P.sel = O.world.remotes.get({b.get('nid', 0)}); O.arm()", "O.player.armed", settle=0)
    o['attack blinks'] = await p.evaluate("async ms => { let n = 0, was = __SF.P.armed; const t = performance.now(); while (performance.now() - t < ms) { await new Promise(r => requestAnimationFrame(r)); if (__SF.P.armed !== was) { was = !was; n++; } } return n; }", int(pl.net.rtt * 1000) + 600)
    o['stand easy'] = await pl.tap("O.arm()", "!O.player.armed")
    o['spell'] = await pl.tap("P.hotbar[0] = { k: 'spell', id: S.SF.MAGERY.STARTER[0] }; O.itemAct('slot', { i: 0 })", "O.player.prep || O.player.held")
    return o

SCENES = {   # name: (line, what happens)
    'clean': {}, '150': dict(rtt=150), '300': dict(rtt=300), '600': dict(rtt=600),
    '150 uneven': dict(rtt=150, uneven=250), '300 uneven': dict(rtt=300, uneven=400), '150 lost 3%': dict(rtt=150, loss=.03), '300 lost 5%': dict(rtt=300, loss=.05),
}
GAPS = {'gap 1': 1, 'gap 2': 2, 'gap 5': 5, 'gap 12': 12, 'gap 30': 30}

async def told(pl): return await pl.page.evaluate("__BL.toldAt ? Math.round((__BL.toldAt - __BL.cutAt) / 100) / 10 : null")
async def walks(pl, t0, limit=70):
    """seconds from t0 until the server moves the character again (the caller holds a key)"""
    a0 = await pl.op('info')
    while time.monotonic() - t0 < limit:
        await asyncio.sleep(.05); a = await pl.op('info')
        if a and a.get('viewing') and (not a0 or abs(a['x'] - a0['x']) + abs(a['y'] - a0['y']) > .3): return round(time.monotonic() - t0, 1)
    return None
async def cut_line(pl, marks, secs):
    """1.5 s into the walk the line goes: for secs (gap), or for good with new connections working (switch)"""
    await asyncio.sleep(1.5); await pl.page.evaluate("__BL.cutAt = performance.now(), __BL.toldAt = 0"); t0 = time.monotonic()
    if secs: pl.net.gap(secs); await asyncio.sleep(secs); t0 = time.monotonic()
    else: pl.net.switch(); await asyncio.sleep(.7)
    marks['back_s'] = await walks(pl, t0); await asyncio.sleep(2.5)

async def run(names, want_taps=True):
    out = {}; srv = subprocess.Popen(['node', '--import', 'tsx', 'tests/e2e/badline_server.ts', str(BASE_PORT), str(BASE_PORT + 1)], cwd=ROOT, stdout=subprocess.PIPE, stderr=open(f'/tmp/badline-{BASE_PORT}.log', 'w'), text=True)
    try:
        info = None
        while info is None:
            l = await asyncio.wait_for(asyncio.to_thread(srv.stdout.readline), 90)
            if not l: raise SystemExit('the server did not start: ' + open(f'/tmp/badline-{BASE_PORT}.log').read()[-2000:])
            if l.startswith('READY '): info = json.loads(l[6:])
        threading_drain(srv); net = MobileNet(BASE_PORT, info['port']); await net.start()
        async with async_playwright() as pw:
            b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 700}, is_mobile=True, has_touch=True); url = f'http://localhost:{BASE_PORT}'
            await ctx.add_cookies([{'name': 'sf_session', 'value': info['token'], 'url': url}]); page = await ctx.new_page(); errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            await page.goto(url + '/?online=roster'); await page.click('[data-c=on-play]', timeout=30000)
            await page.wait_for_function("window.__ONLINE && __ONLINE.world && __ONLINE.state.lobby.status === 'connected'", timeout=60000)
            await page.evaluate(PROBE.replace('(HW, HH) =>', '() =>'))
            # half a tile on screen, from the game itself: how the camera moves for a step of the character
            hw, hh = await page.evaluate("(() => { const s = __SF; return [s.HW || 0, s.HH || 0]; })()")
            await page.evaluate(f'__BL.HW = {hw or 32}; __BL.HH = {hh or 16}')
            pl = Play(page, net, BASE_PORT + 1); await page.wait_for_timeout(2500)
            for n in names:
                t0 = time.monotonic()
                try: out[n] = await scene(pl, n, want_taps)
                except Exception as e: out[n] = {'failed': str(e)[:300]}
                print(f'{n:12s} {json.dumps(out[n])}  [{time.monotonic() - t0:.0f} s]', flush=True)
            if errs: out['page errors'] = errs[:5]; print('page errors', errs[:5])
            await b.close()
        net.server.close()
        for t in asyncio.all_tasks():
            if t is not asyncio.current_task(): t.cancel()
    finally:
        try: urllib.request.urlopen(f'http://127.0.0.1:{BASE_PORT + 1}/quit', timeout=3).read(); srv.wait(15)
        except Exception: srv.kill()
    return out

def threading_drain(p):
    import threading; threading.Thread(target=lambda: [None for _ in p.stdout], daemon=True).start()

async def scene(pl, n, want_taps):
    net, page = pl.net, pl.page; net.set()
    if n in SCENES:
        await pl.field(); net.set(**SCENES[n]); await page.wait_for_timeout(900); r = await feel_line(pl); await page.wait_for_timeout(int(net.rtt * 1000) + 600)
        if want_taps: r['taps'] = await taps(pl); net.set(); await page.wait_for_timeout(300)
        return r
    if n in GAPS or n == 'switch':
        await pl.field(); net.set(rtt=150); w0 = await page.evaluate('__ONLINE.state.lobby.welcomes || 0'); marks = {}
        r = await feel_line(pl, 6, lambda: cut_line(pl, marks, GAPS.get(n, 0))); r.update(marks); r['told_s'] = await told(pl)
        await page.evaluate('__BL.cutAt = 0'); r['reconnected'] = await page.evaluate('__ONLINE.state.lobby.welcomes || 0') - w0; return r
    if n.startswith('lock'):
        await pl.field(); net.set(rtt=150); secs = float(n.split()[1]); await page.wait_for_timeout(500)
        cdp = await page.context.new_cdp_session(page)
        await page.evaluate("""() => { if (!window.__vh) { window.__vh = 1; for (const [k, f] of [['visibilityState', () => window.__v || 'visible'], ['hidden', () => window.__v === 'hidden']]) Object.defineProperty(document, k, { configurable: true, get: f }); } window.__v = 'hidden'; document.dispatchEvent(new Event('visibilitychange')); }""")
        await cdp.send('Debugger.enable'); await cdp.send('Debugger.pause'); net.switch(); await asyncio.sleep(secs)
        await cdp.send('Debugger.resume'); await cdp.send('Debugger.disable'); await page.evaluate("() => { window.__v = 'visible'; document.dispatchEvent(new Event('visibilitychange')); }")
        t0 = time.monotonic(); await page.keyboard.down('a')
        try: return {'back_s': await walks(pl, t0)}
        finally: await page.keyboard.up('a')
    raise ValueError('no such scene: ' + n)

ALL = list(SCENES) + list(GAPS) + ['switch', 'lock 20']
def main():
    a = argparse.ArgumentParser(); a.add_argument('--only'); a.add_argument('--json'); a.add_argument('--no-taps', action='store_true'); o = a.parse_args()
    r = asyncio.run(run(o.only.split(',') if o.only else ALL, not o.no_taps))
    if o.json: json.dump(r, open(o.json, 'w'), indent=1)
if __name__ == '__main__': main()
