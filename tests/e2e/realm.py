# What tests/e2e/house_flow.py and war_flow.py share: a realm of their own (realm_server.ts on a new database), several real browsers in
# it, a way to set a scene on the server, and a crash and restart of the server under them.
# Waiting is always for a state (see `until`), never for a length of time, so a slow machine makes these slower and never red.
import asyncio, json, os, subprocess, sys, threading, time, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SHOTS = os.environ.get('E2E_SHOTS')

class Realm:
    def __init__(self, port): self.port, self.url, self.db, self.fails, self.errs, self.log = port, f'http://localhost:{port}', None, 0, [], open(f'/tmp/realm-{port}.log', 'w')
    def start(self):
        self.p = subprocess.Popen(['node', '--import', 'tsx', 'tests/e2e/realm_server.ts', str(self.port), str(self.port + 1)] + ([self.db] if self.db else []), cwd=ROOT, stdout=subprocess.PIPE, stderr=self.log, text=True)
        for l in self.p.stdout:
            if l.startswith('READY '): self.db = json.loads(l[6:])['db']; break
        else: raise SystemExit('the server did not start: ' + open(self.log.name).read()[-2000:])
        out = self.p.stdout; threading.Thread(target=lambda: [self.log.write(l) for l in out], daemon=True).start()
    def crash(self): self.p.kill(); self.p.wait()   # kill -9: nothing more is saved
    def close(self):
        if self.p.poll() is None: self.crash()
        js = "const {Client}=require('pg');(async()=>{const u=process.argv[1],c=new Client({connectionString:u.replace(/[^/]*$/,'postgres')});await c.connect();await c.query('drop database if exists '+u.replace(/.*[/]/,'')+' with (force)');await c.end()})()"
        subprocess.run(['node', '-e', js, self.db], cwd=ROOT)
    def do(self, js, **k):
        """run js on the server (realm_server.ts names what it may use); k are its constants"""
        body = ''.join(f'const {n} = {json.dumps(v)};' for n, v in k.items()) + js
        r = json.load(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{self.port + 1}/', body.encode()), timeout=60))
        if 'error' in r: raise RuntimeError(r['error'])
        return r.get('ok')
    async def sees(self, js, secs=20, **k):
        """wait until js is true on the server"""
        end = time.monotonic() + secs
        while True:
            v = await asyncio.to_thread(self.do, js, **k)
            if v or time.monotonic() > end: return v
            await asyncio.sleep(.1)
    def check(self, ok, what):
        print(('ok   ' if ok else 'FAIL ') + what, flush=True); self.fails += not ok; return ok
    def done(self):
        self.check(not self.errs, f'no page errors {self.errs[:3]}'); self.close()
        print('ALL PASS' if not self.fails else f'{self.fails} FAILED'); sys.exit(1 if self.fails else 0)

class Player:
    """one account, one character, one browser"""
    async def make(self, realm, browser, phone=False, **o):
        self.r = realm; self.__dict__.update(await asyncio.to_thread(realm.do, 'return player(o)', o=o))
        ctx = await browser.new_context(**(dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if phone else dict(viewport={'width': 1100, 'height': 760}, device_scale_factor=2 if SHOTS else 1)))
        await ctx.add_cookies([{'name': 'sf_session', 'value': self.token, 'url': realm.url}])
        self.page = await ctx.new_page(); self.page.on('pageerror', lambda e: realm.errs.append(f'{self.name}: {e}'))
        await self.enter(); return self
    async def enter(self):
        await self.page.goto(self.r.url + '/?online=roster'); await self.page.click('[data-c=on-play]', timeout=60000); await self.back()
    async def back(self):
        await self.page.wait_for_function("window.__ONLINE && __ONLINE.world && __ONLINE.state.lobby.status === 'connected' && __ONLINE.world.ps", timeout=90000)
        await self.r.sees('return !!(act(id) && act(id).viewing)', id=self.id)
    async def js(self, code, arg=None): return await self.page.evaluate('(arg) => { const S = __SF, O = __ONLINE, P = S.P; ' + code + ' }', arg)
    async def until(self, expr, secs=20):
        """wait until expr is true in the page"""
        try: await self.page.wait_for_function('() => { const S = __SF, O = __ONLINE, P = S.P; return !!(' + expr + '); }', timeout=secs * 1000); return True
        except Exception as e:
            if 'Timeout' not in str(e): raise
            return False
    async def press(self, sel, secs=15):
        """press a button of the game's own windows; they are drawn anew at any moment, so the press is the page's"""
        ok = await self.until(f"document.querySelector({json.dumps(sel)}) && !document.querySelector({json.dumps(sel)}).disabled", secs)
        if not ok: raise RuntimeError(f'{self.name}: no button {sel}; the window says: ' + str(await self.page.evaluate("(document.querySelector('#panel') || {}).innerText"))[:400] + ' | log: ' + json.dumps(await self.logs()))
        await self.page.evaluate('s => document.querySelector(s).click()', sel)
    async def logs(self, n=8): return await self.js(f'return S.LOG.slice(-{n}).map(l => l.t)')
    async def said(self, text, secs=15): return await self.until(f'S.LOG.some(l => String(l.t).includes({json.dumps(text)}))', secs)
    async def at(self, x, y):
        """stand somewhere else (the server's doing, as a journey is)"""
        await asyncio.to_thread(self.r.do, 'put(id, x, y)', id=self.id, x=x, y=y)
        return await self.until(f'Math.hypot(P.x - {x}, P.y - {y}) < .3')
    async def shot(self, name):
        if SHOTS: os.makedirs(SHOTS, exist_ok=True); await self.page.wait_for_timeout(700); await self.page.screenshot(path=os.path.join(SHOTS, name + '.png'))
