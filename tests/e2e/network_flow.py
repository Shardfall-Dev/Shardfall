# Mobile and bad-network browser flow (MP-03-04) against the real stack (server/dev/docker-compose.yml + the Shardfall server).
# Two accounts: A on desktop Chrome with a clean line, B on a phone (WebKit with Playwright's iPhone 13 profile when
# E2E_WEBKIT=1, else a phone-sized touch Chrome) behind a bad network. Both reach the server through a small TCP proxy in
# this script; only the phone's connections (told apart by their iPhone user agent) suffer what the proxy does to them:
#   - latency: 100, 200 and 400 ms round trips (half each way, order kept);
#   - a network switch (Wi-Fi to mobile data): every open phone connection goes silent at both ends without a close, the
#     way a socket on the old network dies; new connections work;
#   - offline then online: the browser's own offline mode (the page gets offline/online events) and the proxy refusing
#     the phone;
#   - page hidden then visible: a short one (the connection lives on) and a long one with the page's scripts paused (Chrome) while
#     its socket dies, longer than the server's heartbeat and reconnect grace, so the server lets the character go.
# Each case checks the page resumes correctly (connected, the server's position, walking acknowledged with no corrections,
# the other player seen exactly once by each side) and that nothing happens twice: a gold drop sent just before a switch
# is applied once, a drop sent into the dead connection is not applied at all, and the gold the two hold adds up.
# usage: python3 tests/e2e/network_flow.py   (env: E2E_SHOTS=dir, E2E_WEBKIT=1; needs the compose stack like online_flow.py)
import asyncio, os, secrets, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import online_flow as OF
from playwright.async_api import async_playwright

PROXY_PORT = 8788
OF.BASE = f'http://localhost:{PROXY_PORT}'   # the page, the API and the WebSocket all go through the proxy; PUBLIC_URL too
check, shot = OF.check, OF.shot
WEBKIT = bool(os.environ.get('E2E_WEBKIT'))

class Line:
    """One TCP connection through the proxy: two pumps, each delaying its chunks by the one-way latency, in order."""
    def __init__(self, phone, ws): self.phone, self.ws, self.dead, self.writers = phone, ws, False, []

class BadNet:
    def __init__(self, target_port):
        self.target, self.rtt, self.refuse, self.hold, self.held, self.lines = target_port, 0, False, False, [], []
    async def start(self): self.server = await asyncio.start_server(self.accept, '127.0.0.1', PROXY_PORT)
    def oneway(self, line): return self.rtt / 2000 if line.phone else 0
    def switch(self):
        """the phone's game socket dies silently (no FIN, no RST reaches either end): the case the page must find out by
        itself. Its plain HTTP connections (sound files, API calls) are reset at once, as the phone's network stack drops
        sockets on the lost network: kept silently they would sit in the browser's connection pool and fail a later sound
        load long after the cut. New connections work. Returns how many game sockets died."""
        n = 0
        for l in self.lines:
            if not l.phone or l.dead: continue
            l.dead = True
            if l.ws: n += 1
            else:
                for w in l.writers:
                    try: w.transport.abort()
                    except Exception: pass
        return n
    async def accept(self, cr, cw):
        try: first = await cr.read(65536)
        except Exception: cw.close(); return
        phone = b'iPhone' in first
        if phone and self.refuse and self.hold: self.held.append(cw); return   # an attempt that hangs until release()
        if phone and self.refuse: cw.transport.abort(); return
        try: sr, sw = await asyncio.open_connection('127.0.0.1', self.target)
        except Exception: cw.close(); return
        line = Line(phone, b'websocket' in first.lower()); line.writers = [cw, sw]; self.lines.append(line)
        asyncio.ensure_future(self.pump(line, cr, sw, first)); asyncio.ensure_future(self.pump(line, sr, cw, b''))
    def release(self):
        self.refuse = self.hold = False
        for w in self.held: w.transport.abort()
        self.held = []
    async def pump(self, line, r, w, first):
        q = asyncio.Queue()
        async def writer():
            while True:
                due, data = await q.get()
                d = due - time.monotonic()
                if d > 0: await asyncio.sleep(d)
                if line.dead: continue
                if data is None:
                    try: w.close()
                    except Exception: pass
                    return
                try: w.write(data); await w.drain()
                except Exception: return
        asyncio.ensure_future(writer())
        if first: q.put_nowait((time.monotonic() + self.oneway(line), first))
        while True:
            try: data = await r.read(65536)
            except Exception: data = b''
            if line.dead:   # a dead line passes nothing on, not even a close: the far end keeps a socket that hears nothing
                if not data: return
                continue
            q.put_nowait((time.monotonic() + self.oneway(line), data or None))
            if not data: return
    def close(self):
        self.server.close()
        for l in self.lines:
            for w in l.writers:
                try: w.transport.abort()
                except Exception: pass

STATE = """(() => { const L = __ONLINE.state.lobby, W = __ONLINE.world; return { status: L && L.status, open: !!(L && L.ws && L.ws.readyState === 1),
  welcomes: L && L.welcomes || 0, resumed: L && L.resumed, dead: L && L.dead || 0, resyncs: L && L.resyncs || 0, rtt: L && L.rtt,
  p: W && [W.ps.x, W.ps.y], pending: W && W.pending.length, corrections: W && W.corrections, nid: W && W.nid }; })()"""
def seen_js(name):   # how many times this page holds the other player: in its map of remotes and in the drawn entities
    return f"""(() => {{ const r = [...__ONLINE.world.remotes.values()].filter(e => e.kind === 'remote' && e.name === '{name}');
      const d = __SF.ents.filter(e => e.kind === 'remote' && e.name === '{name}'); const nids = [...__ONLINE.world.remotes.keys()];
      return {{ remotes: r.length, drawn: d.length, uniqueNids: new Set(nids).size === nids.length, at: r[0] ? [r[0].x, r[0].y] : null }}; }})()"""
GOLD = "__ONLINE.player.pack.items.filter(i => i.id === 'gold').reduce((s, i) => s + i.qty, 0)"
PILES = """(() => __SF.ents.filter(e => e.kind === 'corpse' && e.online && e.pile).map(e => ({ nid: e.nid, full: !!e.full, gold: e.cont.items.filter(i => i.id === 'gold').reduce((s, i) => s + i.qty, 0) })))()"""
# MP-03-03: a page learns what lies in a pile only by opening it from beside it (within 2.2 m, the loot reach)
OPEN_PILES = """__SF.ents.filter(e => e.kind === 'corpse' && e.online && e.pile && Math.hypot(e.x - __SF.P.x, e.y - __SF.P.y) <= 2.2).forEach(e => __ONLINE.openRemains(e))"""

async def wait_js(page, expr, timeout):
    try: await page.wait_for_function(expr, timeout=timeout); return True
    except Exception: return False

async def ready(page, timeout=15000):
    """the page is started and in the world: connected, welcomed, nothing pending, and the game loop has drawn frames since
    (a phone's first walk right after sign-in used to be lost to a page still starting up)"""
    ok = await wait_js(page, "__ONLINE.world && __ONLINE.world.ps && __ONLINE.state.lobby && __ONLINE.state.lobby.status === 'connected' && (__ONLINE.state.lobby.welcomes || 0) >= 1 && __ONLINE.world.pending.length === 0", timeout)
    await page.bring_to_front()
    await page.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))")
    return ok

async def walk(page, key, ms, far=0):
    """hold the key until the character has really started to move (the game loop took the key), then ms more, and on until it is
    `far` metres on: a slow machine draws few frames in a fixed time (WebKit on CI, 2026-12-26: 0.8 m in 800 ms)"""
    p0 = await page.evaluate("[__ONLINE.world.ps.x, __ONLINE.world.ps.y]")
    await page.keyboard.down(key)
    await wait_js(page, f"Math.hypot(__ONLINE.world.ps.x - {p0[0]}, __ONLINE.world.ps.y - {p0[1]}) > .05", 3000)
    await page.wait_for_timeout(ms)
    if far: await wait_js(page, f"Math.hypot(__ONLINE.world.ps.x - {p0[0]}, __ONLINE.world.ps.y - {p0[1]}) > {far}", 5000)
    await page.keyboard.up(key)

async def settled(page, timeout=8000):   # every intent acknowledged by the server
    return await wait_js(page, "__ONLINE.world && __ONLINE.world.pending.length === 0 && __ONLINE.state.lobby.status === 'connected'", timeout)

async def agree(pa, pb, na, nb, tag):
    """after a disturbance: B's position is the server's, each side holds the other exactly once, where the server put them"""
    sb = await pb.evaluate(STATE)
    await wait_js(pa, f"(() => {{ const e = [...__ONLINE.world.remotes.values()].find(e => e.name === '{nb}'); return e && Math.hypot(e.x - {sb['p'][0]}, e.y - {sb['p'][1]}) < .05; }})()", 8000)
    # and B has been told about A again (after a reconnect A's re-announcement can reach B a moment after A sees B)
    await wait_js(pb, f"[...__ONLINE.world.remotes.values()].some(e => e.name === '{na}')", 8000)
    va, vb = await pa.evaluate(seen_js(nb)), await pb.evaluate(seen_js(na))
    check(va['remotes'] == 1 and va['drawn'] == 1 and va['uniqueNids'], f'{tag}: A holds B exactly once ({va})')
    check(vb['remotes'] == 1 and vb['drawn'] == 1 and vb['uniqueNids'], f'{tag}: B holds A exactly once ({vb})')
    check(va['at'] is not None and abs(va['at'][0] - sb['p'][0]) < .05 and abs(va['at'][1] - sb['p'][1]) < .05, f'{tag}: A sees B where B is ({va["at"]} vs {sb["p"]})')

async def walk_clean(pb, key, tag, ms=800):
    """B walks; the server acknowledges every step and B's prediction needs no correction"""
    await ready(pb)
    s0 = await pb.evaluate(STATE)
    await walk(pb, key, ms, 1.2); ok = await settled(pb)
    s1 = await pb.evaluate(STATE)
    moved = ((s1['p'][0] - s0['p'][0]) ** 2 + (s1['p'][1] - s0['p'][1]) ** 2) ** .5
    check(ok and moved > 1 and s1['corrections'] == s0['corrections'], f'{tag}: B walks {moved:.1f} m, every step acknowledged, no corrections ({s0["corrections"]} -> {s1["corrections"]})')
    return s1

# the page's shown ping beside two references taken in the same page, for the same ping: the time between that ping leaving and
# its answer arriving on this script's own reading of the clock, and a plain request sent through the same proxy at that moment
WATCH_PINGS = """(() => { const L = __ONLINE.state.lobby, ws = L.ws, sent = new Map(), got = []; window.__pings = got; window.__unwatchPings = () => {};
  if (!ws) return;   // no connection: no answers, and the check says so
  L.rtt = null;
  const hear = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; }   // runs after the page's own handler, so L.rtt is this answer's
    if (m.type !== 'pong' || !sent.has(m.p.t)) return; const s = sent.get(m.p.t); sent.delete(m.p.t);
    const g = { page: L.rtt, own: Math.round(performance.now() - s.at), plain: null }; s.plain.then(v => { g.plain = v; got.push(g); }); };
  ws.send = data => { let m = {}; try { m = JSON.parse(data); } catch (e) { }
    if (m.type === 'ping') { const at = performance.now();
      sent.set(m.p.t, { at, plain: fetch('/api/health', { cache: 'no-store' }).then(r => r.text()).then(() => Math.round(performance.now() - at), () => null) }); }
    return WebSocket.prototype.send.call(ws, data); };
  ws.addEventListener('message', hear); window.__unwatchPings = () => { delete ws.send; ws.removeEventListener('message', hear); }; })()"""

async def measures_round_trip(pb, rtt, tries=4):
    """the ping the page shows is the real round trip. A busy machine answers late, and the page is right to show that, so the
    figure is held against the references above and not against a fixed limit: never under the delay the proxy adds, within
    50 ms of this script's own reading, and the quickest ping at most 400 ms over the quickest plain request. One ping can still
    meet a pause that its references miss, so up to `tries` pings (one every 5 s) are looked at; a page that measures wrongly is
    wrong on them all."""
    await wait_js(pb, "__ONLINE.state.lobby.ws && __ONLINE.state.lobby.ws.readyState === 1", 8000)
    await pb.evaluate(WATCH_PINGS); seen = []; ok = False
    for i in range(tries):
        if not await wait_js(pb, f"window.__pings.length > {i}", 12000): break
        seen.append(await pb.evaluate(f"window.__pings[{i}]"))
        if seen[-1]['page'] is None: break   # the page heard the answer and shows no figure
        true = any(g['page'] >= rtt * .9 and abs(g['page'] - g['own']) <= 50 for g in seen)
        plain = [g['plain'] for g in seen if g['plain'] is not None]
        ok = true and bool(plain) and min(g['page'] for g in seen) <= min(plain) + 400
        if ok: break
    await pb.evaluate("window.__unwatchPings()")
    check(ok, f'{rtt} ms: the page measures the round trip ({"; ".join(f"{g['page']} ms, own clock {g['own']}, plain request {g['plain']}" for g in seen) or "no answer"})')

async def reconnected(pb, welcomes, timeout):
    t0 = time.monotonic()
    ok = await wait_js(pb, f"__ONLINE.state.lobby && __ONLINE.state.lobby.status === 'connected' && (__ONLINE.state.lobby.welcomes || 0) > {welcomes} && __ONLINE.world && __ONLINE.world.pending.length === 0", timeout)
    return ok, time.monotonic() - t0

async def set_hidden(page, hidden):   # what a phone's page hears when it goes to the background and comes back
    await page.evaluate("""h => { if (!window.__visHook) { window.__visHook = true;
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis || 'visible' });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__vis === 'hidden' }); }
      window.__vis = h ? 'hidden' : 'visible'; document.dispatchEvent(new Event('visibilitychange')); }""", hidden)

async def main():
    for fd in (1, 2):
        try: os.set_blocking(fd, True)
        except Exception: pass
    net = BadNet(OF.PORT); await net.start()
    srv = None if os.environ.get("E2E_BASE") else await asyncio.to_thread(OF.start_server)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=OF.CHROME, args=['--no-sandbox'])
            A = await b.new_context(viewport={'width': 1280, 'height': 800})
            wk = None
            if WEBKIT:
                wk = await p.webkit.launch(); B = await wk.new_context(**p.devices['iPhone 13'])
            else:
                B = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True,
                                        user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
            pa, pb = await A.new_page(), await B.new_page(); errors = []
            # leaving a page (the sign-in link) no longer fails its sound downloads: audio.js downloads none before a world runs
            # (SFXA.inWorld; WebKit cuts a page's loads before pagehide, so the abort on pagehide alone raced) and aborts them on pagehide.
            # a sound file the phone was fetching when its network was cut fails to load (WebKit reports it as a page error,
            # "… due to access control checks"), sometimes a few seconds after the line is back: ignored only while a cut
            # (switch, offline, long background) is on and for CUT_GRACE seconds after it ends, never in the clean phases
            CUT_GRACE = 15
            off_window = {'on': False, 'until': 0.0}
            def cut(on):
                off_window['on'] = on
                if not on: off_window['until'] = time.monotonic() + CUT_GRACE
            in_cut = lambda: off_window['on'] or time.monotonic() < off_window['until']
            # each page error is kept with the phase it came in, so a failure says when it happened
            phase = {'now': 'sign-in'}
            pa.on('pageerror', lambda e: errors.append(f"A [{phase['now']}] {e}"))
            pb.on('pageerror', lambda e: None if in_cut() and '/assets/audio/' in str(e) else errors.append(f"B [{phase['now']}] {e}"))
            tok = lambda: secrets.token_hex(2).translate(str.maketrans('0123456789', 'abcdefghij'))
            na, nb = 'Ashe' + tok(), 'Bryn' + tok()
            await OF.register_and_create(pa, f'na.{secrets.token_hex(4)}@shardfall.test', na, 'A')
            await OF.register_and_create(pb, f'nb.{secrets.token_hex(4)}@shardfall.test', nb, 'B')
            names = "[...__ONLINE.world.remotes.values()].map(e => e.name)"
            await pa.wait_for_function(f"{names}.includes('{nb}')", timeout=10000); await pb.wait_for_function(f"{names}.includes('{na}')", timeout=10000)
            phase['now'] = 'in the world'
            check(True, f'both in the world and in sight ({na} desktop, {nb} phone{" in WebKit" if WEBKIT else ""})')
            check(sum(1 for l in net.lines if l.phone) > 0 and sum(1 for l in net.lines if not l.phone) > 0, 'the proxy tells the phone from the desktop')

            # 1. latency: the server still decides, prediction needs no correction, the ping shows the delay
            for rtt in (100, 200, 400):
                net.rtt = rtt; phase['now'] = f'latency {rtt} ms'
                await walk_clean(pb, 'd' if rtt != 200 else 'a', f'{rtt} ms')
                await measures_round_trip(pb, rtt)
                await agree(pa, pb, na, nb, f'{rtt} ms')
            s = await pb.evaluate(STATE)
            check(s['welcomes'] == 1 and s['dead'] == 0 and s['resyncs'] == 0, f'latency alone never drops or resyncs the connection ({s})')
            await shot(pb, 'B_net_01_latency_400')

            # 2. a network switch with a gold drop in flight: applied exactly once; one sent into the dead socket is not applied
            phase['now'] = 'switch'
            g0a, g0b = await pa.evaluate(GOLD), await pb.evaluate(GOLD)
            await pb.evaluate(OPEN_PILES); await asyncio.sleep(1)
            piles0 = await pb.evaluate(PILES)
            check(g0b >= 10, f'B carries gold to drop ({g0b})')
            uid = await pb.evaluate("__ONLINE.player.pack.items.find(i => i.id === 'gold').uid")
            s0 = await pb.evaluate(STATE)
            await pb.evaluate(f"__ONLINE.itemAct('drop', {{ u: {uid}, q: 5 }})")   # the backpack's own drop
            await asyncio.sleep(.35)   # past the 200 ms the request takes to arrive; the answer (another 200 ms) is lost
            cut(True)   # the phone's network is cut here until it has walked again after the switch
            check(net.switch() > 0, 'switch: the phone\'s connection dies silently')
            await pb.evaluate(f"__ONLINE.itemAct('drop', {{ u: {uid}, q: 3 }})")   # into the dead socket: never arrives
            ok, dt = await reconnected(pb, s0['welcomes'], 25000)
            s1 = await pb.evaluate(STATE)
            check(ok and s1['dead'] == s0['dead'] + 1, f'switch: the page notices the silent connection and reconnects ({dt:.1f} s, {s1})')
            check(s1['resumed'] is True and s1['nid'] == s0['nid'], 'switch: the server resumes the same character (taken over, not made anew)')
            await wait_js(pb, f"{GOLD} === {g0b - 5}", 8000)
            g1b = await pb.evaluate(GOLD)
            check(g1b == g0b - 5, f'switch: the drop in flight is applied once, the one sent into the dead socket not at all (gold {g0b} -> {g1b})')
            # ground persists across restarts, so the drop may join a pile already lying here: count the gold on the ground.
            # MP-03-03 (#289): B, beside the pile, opens it to see what lies there; A has not opened it
            ground0 = sum(x['gold'] for x in piles0)
            for _ in range(16):
                await pb.evaluate(OPEN_PILES); await asyncio.sleep(.5)
                if sum(x['gold'] for x in await pb.evaluate(PILES)) != ground0: break
            ga_piles, gb_piles = await pa.evaluate(PILES), await pb.evaluate(PILES)
            gb_ground = sum(x['gold'] for x in gb_piles)
            check(gb_ground == ground0 + 5, f'switch: B, opening the pile at its feet, finds 5 more gold on the ground, once ({ground0} -> {gb_ground})')
            check(sorted(x['nid'] for x in ga_piles) == sorted(x['nid'] for x in gb_piles) and len({x['nid'] for x in ga_piles}) == len(ga_piles),
                  f'switch: A sees the same piles as B, each once ({ga_piles} / {gb_piles})')
            # A has not opened them: A is sent either what lies in each (before MP-03-03) or only that something does (MP-03-03),
            # never more gold than B, who opened it, finds
            by_b = {x['nid']: x['gold'] for x in gb_piles}
            check(all(x['gold'] == by_b.get(x['nid']) or (x['gold'] == 0 and x['full']) for x in ga_piles),
                  f'switch: A\'s view of each pile matches B\'s, or shows only that something lies there; no gold twice ({ga_piles})')
            check(await pa.evaluate(GOLD) == g0a, 'switch: A\'s gold untouched')
            await agree(pa, pb, na, nb, 'switch')
            await walk_clean(pb, 'w', 'switch'); cut(False)

            # 3. offline, then online: the page waits, and goes back the moment the network returns
            phase['now'] = 'offline/online'
            net.refuse = True; net.switch(); cut(True); await B.set_offline(True)
            s0 = await pb.evaluate(STATE)
            await walk(pb, 'a', 600)   # walking while offline is not sent anywhere; the server's position wins on return
            await asyncio.sleep(10)
            s_off = await pb.evaluate(STATE)
            check(s_off['status'] != 'connected' or not s_off['open'] or s_off['dead'] > s0['dead'], f'offline: the page knows it is not connected ({s_off["status"]})')
            check((s_off['pending'] or 0) <= 40, f'offline: unsent steps stay bounded ({s_off["pending"]})')
            net.refuse = False; await B.set_offline(False)
            ok, dt = await reconnected(pb, s0['welcomes'], 8000)
            check(ok and dt < 6, f'online: back in {dt:.1f} s, without waiting out the back-off')
            await agree(pa, pb, na, nb, 'offline/online')
            await walk_clean(pb, 'd', 'offline/online'); cut(False)

            # 3b. the network returns while an attempt made without it is still hanging: that attempt is dropped and a new one goes now
            phase['now'] = 'online mid-attempt'
            s0 = await pb.evaluate(STATE); cut(True); net.refuse = net.hold = True; net.switch()
            hung = await wait_js(pb, "(L => L && L.status === 'reconnecting' && L.ws && L.ws.readyState === 0)(__ONLINE.state.lobby)", 20000)
            check(hung, 'online mid-attempt: an attempt hangs on the lost network')
            await pb.evaluate("__ONLINE.state.lobby.tries = 5")   # after a long loss: the back-off is at its longest
            net.refuse = net.hold = False; await pb.evaluate("window.dispatchEvent(new Event('online'))"); net.release()
            ok, dt = await reconnected(pb, s0['welcomes'], 25000)
            check(ok and dt < 6, f'online mid-attempt: back in {dt:.1f} s, without waiting out the back-off')
            await agree(pa, pb, na, nb, 'online mid-attempt'); cut(False)

            # 4. hidden briefly, then visible: nothing to repair, nothing repeated
            phase['now'] = 'short background'
            s0 = await pb.evaluate(STATE)
            await set_hidden(pb, True); await asyncio.sleep(5); await set_hidden(pb, False); await asyncio.sleep(1.5)
            s1 = await pb.evaluate(STATE)
            check(s1['welcomes'] == s0['welcomes'] and s1['dead'] == s0['dead'] and s1['status'] == 'connected', f'short background: the same connection carries on ({s1})')
            await agree(pa, pb, na, nb, 'short background')

            # 5. a long background: the page's scripts are paused (Chrome; WebKit only hears it is hidden) and its socket dies with it.
            #    The server's heartbeat and the reconnect grace run out, so the character leaves the world; on return the
            #    page reconnects at once and comes back as one character, seen once.
            phase['now'] = 'long background'
            s0 = await pb.evaluate(STATE)
            cut(True)   # the phone is suspended here until it has walked again after the long background
            await set_hidden(pb, True); net.switch()
            cdp = None
            if not WEBKIT:
                # the page's scripts stop (no timers, no events) like a phone app in the background; the debugger's pause
                # is what does that in headless Chrome (a lifecycle freeze needs a really hidden tab)
                cdp = await B.new_cdp_session(pb); await cdp.send('Debugger.enable'); await cdp.send('Debugger.pause')
            left = await wait_js(pa, f"!{names}.includes('{nb}')", 50000)
            if cdp: check(left, 'long background: the server lets the paused phone\'s character go (heartbeat, then grace)')
            if cdp: await cdp.send('Debugger.resume'); await cdp.send('Debugger.disable')
            await set_hidden(pb, False)
            ok, dt = await reconnected(pb, s0['welcomes'], 20000)
            s1 = await pb.evaluate(STATE)
            check(ok, f'long background: back in the world {dt:.1f} s after coming to the front ({s1})')
            if cdp: check(s1['resumed'] is False and s1['nid'] != s0['nid'], 'long background: the server made the character anew (new id), and the page took it')
            await pa.wait_for_function(f"{names}.includes('{nb}')", timeout=10000)
            await agree(pa, pb, na, nb, 'long background')
            await walk_clean(pb, 'a', 'long background'); cut(False)
            await shot(pa, 'A_net_02_after'); await shot(pb, 'B_net_02_after')

            # nothing doubled across all of it
            ga, gb = await pa.evaluate(GOLD), await pb.evaluate(GOLD)
            check(ga == g0a and gb == g0b - 5, f'gold at the end: A {ga} (was {g0a}), B {gb} (was {g0b}, dropped 5 once)')
            check(not errors, 'no page errors' + (f': {errors[:3]}' if errors else ''))
            await b.close()
            if wk: await wk.close()
    finally:
        net.close()
        if srv:
            srv.terminate()
            if OF.fails: print(open(os.path.join(OF.SHOTS, 'server.log')).read()[-4000:])
    print(('ALL PASS' if not OF.fails else f'{OF.fails} FAILED') + f' — screenshots in {OF.SHOTS}')
    sys.exit(1 if OF.fails else 0)

if __name__ == '__main__':
    asyncio.run(main())
