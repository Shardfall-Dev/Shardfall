# Browser flow for Server Foundation v1 against the real stack (server/dev/docker-compose.yml + the Shardfall server):
# two separate accounts — one on desktop Chrome, one on a phone (WebKit with the iPhone 13 profile when E2E_WEBKIT=1, else a
# phone-sized touch Chrome) —
# register, confirm their email from the Mailpit inbox, create a character with the existing creator, enter the world and
# see each other; one signs out and the other sees the leave. The offline save made before is byte-identical afterwards.
# usage: python3 tests/e2e/online_flow.py   (env: E2E_SHOTS=dir for screenshots, E2E_BASE to use an already running server)
import asyncio, base64, glob, json, os, re, secrets, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOTS = os.environ.get('E2E_SHOTS', '/tmp/e2e-shots'); os.makedirs(SHOTS, exist_ok=True)
MAILPIT = os.environ.get('TEST_MAILPIT_URL', 'http://localhost:8025')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PORT = 8787; BASE = os.environ.get('E2E_BASE', f'http://localhost:{PORT}')
fails = 0
def check(cond, msg):
    global fails
    print(('ok   ' if cond else 'FAIL ') + msg, flush=True); fails += 0 if cond else 1

def start_server():
    keys = subprocess.run(['node', '--import', 'tsx', 'server/dev/keys.ts'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    env = dict(os.environ); env.update(dict(l.split('=', 1) for l in keys.strip().splitlines()))
    env.update({'NODE_ENV': 'development', 'PUBLIC_URL': BASE, 'PORT': str(PORT), 'DATABASE_URL': os.environ.get('DATABASE_URL', 'postgres://postgres:postgres@localhost:54329/postgres'),
                'DATABASE_SSL': 'off', 'SUPABASE_AUTH_URL': os.environ.get('TEST_SUPABASE_AUTH_URL', 'http://localhost:9999'), 'SESSION_ENCRYPTION_KEY': base64.b64encode(secrets.token_bytes(32)).decode(),
                'GUEST_PLAY': 'true', 'OAUTH_GOOGLE_ENABLED': 'true', 'AUTH_RATE_LIMIT_PER_MINUTE': '200', 'LOG_LEVEL': 'warn',
                'LOGOUT_LINGER_SECONDS': '0'})   # D-05 off: this flow leaves and re-enters at once (tests/server/logout.test.ts covers the rule)
    log = open(os.path.join(SHOTS, 'server.log'), 'w')   # its own file: a shared pipe can be left non-blocking by node
    p = subprocess.Popen(['node', '--import', 'tsx', 'server/src/index.ts'], cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
    for _ in range(120):
        try:
            if urllib.request.urlopen(BASE + '/api/ready', timeout=2).status == 200: return p
        except Exception: time.sleep(0.5)
    p.kill(); raise SystemExit('server did not become ready')

def email_link(to, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = json.load(urllib.request.urlopen(f'{MAILPIT}/api/v1/search?query=' + urllib.parse.quote(f'to:"{to}"')))
        if j.get('messages'):
            m = json.load(urllib.request.urlopen(f"{MAILPIT}/api/v1/message/{j['messages'][0]['ID']}"))
            href = re.search(r'href="([^"]+)"', m.get('HTML') or '')
            if href: return href.group(1).replace('&amp;', '&')
        time.sleep(0.3)
    raise RuntimeError('no email to ' + to)

import urllib.parse
async def leave_world(page):
    """Tap Leave world. The online bar is live (players nearby, latency), so its text can shift the button between
    Playwright finding it and the tap landing; if the page is still in the world after a few seconds, tap again."""
    for attempt in range(3):
        await page.click('[data-ow=leave]')
        try: await page.wait_for_selector('.oncard', timeout=6000); return
        except Exception:
            try:
                if not await page.evaluate("!!(window.__ONLINE && __ONLINE.world)"): return   # left; the roster is still loading
            except Exception: return   # mid-navigation: it left

async def shot(page, name):
    await page.screenshot(path=os.path.join(SHOTS, name + '.png'))
    if os.environ.get('E2E_PRINT_SHOTS'):   # CI: also print a small JPEG into the log (the review copy of the screenshots)
        jpg = await page.screenshot(type='jpeg', quality=60)
        b64 = base64.b64encode(jpg).decode()
        print(f'@@SHOT {name} {len(b64)}', flush=True)
        for i in range(0, len(b64), 4000): print('@@B64 ' + b64[i:i + 4000], flush=True)
        print(f'@@END {name}', flush=True)

async def mend_address(page):
    """A mistyped address: the screen shows it, and everything typed is there to be mended (nothing is retyped)."""
    await page.goto(BASE + '/'); await page.click('[data-c=online]'); await page.click('[data-c=on-view][data-v=register]')
    pw = 'correct-horse-battery-7'; wrong = f'mend{time.time_ns()}@gmial.com'; right = wrong.replace('gmial', 'example')
    await page.fill('#on-email', wrong); await page.fill('#on-pw', pw)
    await page.click('[data-c=on-showpw]'); check(await page.get_attribute('#on-pw', 'type') == 'text' and await page.input_value('#on-pw') == pw, 'the password can be looked at, and pressing Show keeps it')
    await page.click('form[data-f=register] button[type=submit]'); await page.wait_for_selector('text=Did you mean')
    await page.click('form[data-f=register] button[type=submit]'); await page.wait_for_selector('text=Check your email')
    check(await page.inner_text('.onsentto') == wrong, 'the screen shows the address the link went to')
    check(await page.locator('[data-c=on-resend]').is_disabled(), 'send again waits a minute')
    await page.click('[data-c=on-fixmail]'); await page.wait_for_selector('form[data-f=register]')
    kept = [await page.input_value(i) for i in ('#on-email', '#on-pw')]
    check(kept == [wrong, pw], 'going back keeps what was typed')
    await page.fill('#on-email', right); await page.click('form[data-f=register] button[type=submit]'); await page.wait_for_selector('text=Check your email')
    check(await page.inner_text('.onsentto') == right, 'the mended address is the one shown')
    email_link(right)


async def register_and_create(page, email, char_name, tag):
    await page.goto(BASE + '/'); await page.wait_for_selector('[data-c=online]')
    await page.click('[data-c=online]'); await page.wait_for_selector('form[data-f=signin]')
    await shot(page, f'{tag}_01_signin')
    check(await page.locator('a[href="/api/auth/oauth/google"]').count() == 1, f'{tag}: Google button shown (enabled in Supabase Auth fixture)')
    check(await page.locator('a[href="/api/auth/oauth/apple"]').count() == 0, f'{tag}: Apple button hidden (not configured)')
    await page.click('[data-c=on-view][data-v=register]'); await page.wait_for_selector('form[data-f=register]')
    check(await page.locator('form[data-f=register] input[type=email], form[data-f=register] input[type=password], form[data-f=register] input[type=text]').count() == 2, f'{tag}: sign-up asks for an email and one password')
    await page.fill('#on-email', email); await page.fill('#on-pw', 'correct-horse-battery-7')
    await shot(page, f'{tag}_02_register')
    await page.click('form[data-f=register] button[type=submit]'); await page.wait_for_selector('text=Check your email')
    link = email_link(email)
    await page.goto(link)
    try: await page.wait_for_selector('text=Your characters', timeout=15000)
    except Exception:
        print('DEBUG url', page.url, 'cookies', [c['name'] for c in await page.context.cookies()], flush=True)
        print('DEBUG screen', (await page.inner_text('#ccin'))[:600], flush=True); await shot(page, f'{tag}_fail'); raise
    check(await page.locator('text=Your email address is confirmed').count() == 1, f'{tag}: email confirmed, signed in, roster shown')
    check('online=' not in page.url, f'{tag}: address bar cleaned after the callback')
    await shot(page, f'{tag}_03_roster_empty')
    await page.click('[data-c=on-new]'); await page.wait_for_selector('#ccn')
    check(await page.locator('.cctop .ccbadge', has_text='Online').count() == 1, f'{tag}: the existing creator, marked Online')
    await page.fill('#ccn', char_name)
    for _ in range(3): await page.click('[data-c=next]')
    check(await page.locator('text=Replace').count() == 0, f'{tag}: no offline-save replace warning in online creation')
    await shot(page, f'{tag}_04_creator_review')
    await page.click('[data-c=go]'); await page.wait_for_selector(f'.oncard b:has-text("{char_name}")', timeout=10000)
    check(await page.locator(f'text={char_name} has been created').count() == 1, f'{tag}: server created {char_name}')
    await shot(page, f'{tag}_05_roster')
    await page.click('[data-c=on-play]'); await page.wait_for_selector('#owbar .ondot.connected', timeout=20000)
    check(await page.locator('text=/\\balpha\\b/i').count() == 0, f'{tag}: nothing on the page calls the game an alpha')
    check('nearby' not in await page.locator('#owbar').inner_text(), f'{tag}: the online bar shows no player count')
    check(await page.evaluate("document.querySelector('#cc').hidden && document.body.classList.contains('online')"), f'{tag}: the game world is shown, online')

async def mining(pa):
    """MP-05-04: A is put beside a Quay rock face through the database with a pickaxe in its pack, enters, presses E (Interact):
    the server starts the stroke, resolves it, and the iron ore lands in A's backpack; the pick wears; the page draws the task."""
    cid = await pa.evaluate("__ONLINE.player.charId")
    spot = await pa.evaluate("""() => { const W = __ONLINE.world.world, C = SF_COLLISION; for (const [dx, dy] of [[0, 1.3], [1.3, 0], [0, -1.3], [-1.3, 0], [1, 1], [-1, 1]]) { const x = 74.5 + dx, y = 281.5 + dy; if (C.canStand(W, x, y)) return { x, y }; } return null; }""")
    check(spot is not None, 'a place to stand beside the Quay rock face (74, 281)')
    if not spot: return
    await leave_world(pa); await pa.wait_for_selector('.oncard', timeout=45000)
    await pa.wait_for_timeout(13000)   # the reconnect grace ends and A's place is written; set the new one after
    js = ("const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.env.DATABASE_URL||'postgres://postgres:postgres@localhost:54329/postgres'});await c.connect();"
          "const r=await c.query('update game.characters set position=$1::jsonb where id=$2',[process.argv[1],process.argv[2]]);"
          "const i=await c.query(\"insert into game.items (character_id, container, position, item_def, qty) values ($1, 'pack', 90, 'pickaxe', 1)\",[process.argv[2]]);"
          "console.log(r.rowCount + i.rowCount);await c.end();})().catch(e=>{console.error(e);process.exit(1)})")
    out = subprocess.run(['node', '-e', js, json.dumps({'x': spot['x'], 'y': spot['y'], 'sect': 0}), cid], cwd=ROOT, capture_output=True, text=True)
    check(out.stdout.strip() == '2', f'A placed beside the face with a pickaxe{" " + out.stderr[-300:] if out.returncode else ""}')
    await pa.click('[data-c=on-play]'); await pa.wait_for_selector('#owbar .ondot.connected', timeout=20000)
    check(await pa.evaluate("__ONLINE.world.gather === true"), 'the server says gathering is its own (authoritative.gathering)')
    # PL-09-01: a shopkeeper in view is a person with an id the figure is drawn from (they were a name and a shadow), and the quest givers' places are known
    try: await pa.wait_for_function("__SF.ents.some(e => e.kind === 'npc' && e.keeper)", timeout=15000)
    except Exception: pass
    k = await pa.evaluate("__SF.ents.filter(e => e.kind === 'npc' && e.keeper).map(e => [e.name, e.actorId || null])")
    check(len(k) > 0 and all(i for _, i in k), f'every keeper in view has the id its figure is drawn from: {k[:4]}')
    check(await pa.evaluate("__ONLINE.world.givers.length > 20"), 'the welcome names the quest givers and their places')
    ore0 = await pa.evaluate("__SF.SF.count(__ONLINE.player.pack, 'ore')")
    await pa.keyboard.press('e')
    await pa.wait_for_function("!!(__ONLINE.player.task && __ONLINE.player.task.online && __ONLINE.player.task.label === 'Mining')", timeout=8000)
    check(True, 'E starts mining the face beside A: the server answered and the page shows the task')
    await shot(pa, 'A_08_mining')
    await pa.wait_for_function(f"__SF.SF.count(__ONLINE.player.pack, 'ore') > {ore0}", timeout=30000)
    r = await pa.evaluate("({ ore: __SF.SF.count(__ONLINE.player.pack, 'ore'), pick: (__ONLINE.player.pack.items.find(i => i.id === 'pickaxe') || {}).uses, node: (__SF.RES.get(281 * __SF.GW + 74) || {}).max })")
    check(r['ore'] >= ore0 + 3 and r['pick'] is not None and r['pick'] < 100 and r['node'] == 8, f'iron ore from the server, the pick worn, the face\'s stock known ({r})')
    await pa.keyboard.down('a'); await pa.wait_for_timeout(500); await pa.keyboard.up('a'); await pa.wait_for_timeout(2600)
    t = await pa.evaluate("({ task: !!__ONLINE.player.task, ore: __SF.SF.count(__ONLINE.player.pack, 'ore') })")
    check(not t['task'], f'walking away ends the mining ({t})')

async def stairs(pa, a0, a1):
    """The 'd' key's direction is the one A walked earlier (a0 -> a1). Find a dungeon stair that walking that way from a standable
    spot reaches (the page's own world and shared movement, which the server shares), put A there through the database while it
    is out of the world, enter, hold 'd': A must land at the stair's other end with no correction, and the page fades in."""
    cid = await pa.evaluate("__ONLINE.player.charId")
    spot = await pa.evaluate("""([dx, dy]) => { const W = __ONLINE.world.world, C = SF_COLLISION, M = SF_MOVEMENT, ctx = __ONLINE.world.ctx, l = Math.hypot(dx, dy); dx /= l; dy /= l;
      for (const st of W.stairs) { if (st[4]) continue; for (const k of [1.2, 1.8, 2.5]) { const x = st[0] + .5 - dx * k, y = st[1] + .5 - dy * k; if (!C.canStand(W, x, y) || C.stairAt(W, x, y)) continue;
        const s = { x, y, stam: 10, sect: 0, t: 0, lastDrain: -99 }; let r = null; for (let i = 0; i < 30 && !r; i++) r = M.step(W, s, { x: dx, y: dy, want: 1 }, ctx, C).stair;
        if (r && r[2] === st[2] && r[3] === st[3]) return { x, y, to: [st[2], st[3]], n: W.stairs.length }; } } return null; }""", [a1['p'][0] - a0[0], a1['p'][1] - a0[1]])
    check(spot is not None and spot['n'] > 30, f'the page knows the stairs ({spot and spot["n"]}) and one can be walked onto with the key A used (d)')
    if not spot: return
    await leave_world(pa); await pa.wait_for_selector('.oncard', timeout=45000)
    await pa.wait_for_timeout(13000)   # a closed connection keeps A in the world for the reconnect grace (10 s), then its place is written; set the new one after
    pos = json.dumps({'x': spot['x'], 'y': spot['y'], 'sect': 0})
    js = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.env.DATABASE_URL||'postgres://postgres:postgres@localhost:54329/postgres'});await c.connect();const r=await c.query('update game.characters set position=$1::jsonb where id=$2',[process.argv[1],process.argv[2]]);console.log(r.rowCount);await c.end();})().catch(e=>{console.error(e);process.exit(1)})"
    out = subprocess.run(['node', '-e', js, pos, cid], cwd=ROOT, capture_output=True, text=True)
    check(out.stdout.strip() == '1', f'A placed beside a stair ({spot["x"]:.2f}, {spot["y"]:.2f}){" " + out.stderr[-300:] if out.returncode else ""}')
    await pa.click('[data-c=on-play]'); await pa.wait_for_selector('#owbar .ondot.connected', timeout=20000)
    p0 = await pa.evaluate("[__ONLINE.world.ps.x, __ONLINE.world.ps.y]")
    check(abs(p0[0] - spot['x']) < .01 and abs(p0[1] - spot['y']) < .01, f'A entered where it was put ({p0})')
    await pa.keyboard.down('d'); await pa.wait_for_timeout(900); await pa.keyboard.up('d'); await pa.wait_for_timeout(900)
    r = await pa.evaluate("({ p: [__ONLINE.world.ps.x, __ONLINE.world.ps.y], pending: __ONLINE.world.pending.length, corrections: __ONLINE.world.corrections, stairT: __ONLINE.player.stairT ?? null })")
    d = ((r['p'][0] - spot['to'][0]) ** 2 + (r['p'][1] - spot['to'][1]) ** 2) ** .5
    check(d < 4 and r['pending'] == 0 and r['corrections'] == 0 and r['stairT'] is not None, f'A went down the stair: the server agreed with the prediction, no correction, the page faded in ({r}, {d:.2f} from the landing)')
    await shot(pa, 'A_08_down_the_stair')

async def main():
    for fd in (1, 2):
        try: os.set_blocking(fd, True)
        except Exception: pass
    if os.environ.get('E2E_WEBKIT'):   # what only Safari's engine gets wrong, on the offline page, while WebKit is installed here anyway
        game = sorted(glob.glob(os.path.join(ROOT, 'Shardfall_v*[0-9].html')), key=os.path.getmtime)[-1]
        check(subprocess.run([sys.executable, os.path.join(ROOT, 'tests/webkit-smoke/run.py'), game]).returncode == 0, 'the game in WebKit (tests/webkit-smoke/run.py)')
    srv = None if os.environ.get('E2E_BASE') else start_server()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            A = await b.new_context(viewport={'width': 1280, 'height': 800})
            wk = None
            if os.environ.get('E2E_WEBKIT'):   # the phone player in WebKit (Safari's engine) with Playwright's iPhone 13 profile
                wk = await p.webkit.launch(); B = await wk.new_context(**p.devices['iPhone 13'])
            else:
                B = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True,
                                        user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
            pa, pb = await A.new_page(), await B.new_page(); errors = []
            for pg in (pa, pb): pg.on('pageerror', lambda e: errors.append(str(e)))
            # an offline character first: its save must survive everything online untouched
            await pa.goto(BASE + '/'); await pa.wait_for_selector('[data-c=new]')
            check(await pa.evaluate("__CC.quick({name:'Offlina', template:'archer', town:'quay'})"), 'offline character starts as before')
            await pa.wait_for_timeout(500)
            await pa.goto(BASE + '/'); await pa.wait_for_selector('[data-c=cont]')   # leaving the game saves it one last time
            offline = await pa.evaluate("localStorage.getItem('shardfall.save.v1')")
            check(bool(offline) and '"Offlina"' in offline, 'offline save written to localStorage')
            await shot(pa, 'A_00_title_with_offline_save')
            na, nb = 'Alder' + secrets.token_hex(2).translate(str.maketrans('0123456789', 'abcdefghij')), 'Briar' + secrets.token_hex(2).translate(str.maketrans('0123456789', 'abcdefghij'))
            ea, eb = f'a.{secrets.token_hex(4)}@shardfall.test', f'b.{secrets.token_hex(4)}@shardfall.test'
            M = await b.new_context(viewport={'width': 1280, 'height': 800}); pm = await M.new_page(); await mend_address(pm); await M.close()
            await register_and_create(pa, ea, na, 'A')
            await register_and_create(pb, eb, nb, 'B')
            names = "[...__ONLINE.world.remotes.values()].map(e => e.name)"
            await pa.wait_for_function(f"{names}.includes('{nb}')", timeout=10000); await pb.wait_for_function(f"{names}.includes('{na}')", timeout=10000)
            check(True, f'two accounts see each other in the world ({na} on desktop, {nb} on phone)')
            # A walks with the keyboard; the server moves A and B sees A arrive somewhere else
            before = await pb.evaluate(f"(() => {{ const e = [...__ONLINE.world.remotes.values()].find(e => e.name === '{na}'); return [e.x, e.y]; }})()")
            a0 = await pa.evaluate("[__ONLINE.world.ps.x, __ONLINE.world.ps.y]")
            await pa.keyboard.down('d'); await pa.wait_for_timeout(1000); await pa.keyboard.up('d'); await pa.wait_for_timeout(800)
            a1 = await pa.evaluate("({ p: [__ONLINE.world.ps.x, __ONLINE.world.ps.y], pending: __ONLINE.world.pending.length, corrections: __ONLINE.world.corrections })")
            check(((a1['p'][0] - a0[0]) ** 2 + (a1['p'][1] - a0[1]) ** 2) ** .5 > 3, f"A walked ({a0} -> {a1['p']})")
            check(a1['pending'] == 0, 'every intent acknowledged by the server')
            check(a1['corrections'] == 0, 'client prediction matched the server exactly (no corrections)')
            try:   # B draws A 120 ms in the past, on B's own frames: wait for it rather than a fixed delay (a background WebKit page can lag)
                await pb.wait_for_function(f"(() => {{ const e = [...__ONLINE.world.remotes.values()].find(e => e.name === '{na}'); return e && Math.abs(e.x - {a1['p'][0]}) < .05 && Math.abs(e.y - {a1['p'][1]}) < .05; }})()", timeout=8000)
            except Exception: pass
            after = await pb.evaluate(f"(() => {{ const e = [...__ONLINE.world.remotes.values()].find(e => e.name === '{na}'); return [e.x, e.y]; }})()")
            check(abs(after[0] - a1['p'][0]) < .05 and abs(after[1] - a1['p'][1]) < .05, f'B sees A where the server put A ({after} vs {a1["p"]})')
            check(before != after, 'B saw A move')
            # SF-QA-015/022: a gap in the numbering asks for one resync; the live snapshot rebuilds the view (B again, our place) and
            # walking goes on without corrections. In normal play no gap ever appears (the wire is in order).
            check(await pa.evaluate("__ONLINE.state.lobby.resyncs || 0") == 0, 'no resync in normal play (messages arrive in order)')
            await pa.evaluate("__ONLINE.state.lobby.seq -= 3")   # pretend three messages were lost
            await pa.wait_for_function("__ONLINE.state.lobby.resyncs === 1 && !__ONLINE.state.lobby.resyncing", timeout=8000)
            await pa.wait_for_function(f"{names}.includes('{nb}')", timeout=8000)
            r = await pa.evaluate("({ resyncs: __ONLINE.state.lobby.resyncs, p: [__ONLINE.world.ps.x, __ONLINE.world.ps.y], hp: __ONLINE.player.hp, items: __ONLINE.player.pack.items.length })")
            check(r['resyncs'] == 1 and abs(r['p'][0] - a1['p'][0]) < .05 and abs(r['p'][1] - a1['p'][1]) < .05 and r['items'] > 0, f'a forced gap: one resync, B shown again, same place, inventory kept ({r})')
            await pa.keyboard.down('a'); await pa.wait_for_timeout(600); await pa.keyboard.up('a'); await pa.wait_for_timeout(800)
            a2 = await pa.evaluate("({ p: [__ONLINE.world.ps.x, __ONLINE.world.ps.y], pending: __ONLINE.world.pending.length, corrections: __ONLINE.world.corrections, resyncs: __ONLINE.state.lobby.resyncs })")
            check(a2['pending'] == 0 and a2['corrections'] == 0 and a2['resyncs'] == 1 and abs(a2['p'][0] - r['p'][0]) > 1, f'walking after the resync: acknowledged, no corrections, no further resync ({a2})')
            # MP-05-06: magic is the server's: the welcome says so, the bar offers Spells, mana comes in the self state, and a cast
            # goes to the server and comes back (prepared, or refused when the character has no book or reagents for it)
            m = await pa.evaluate("({ magic: __ONLINE.world.magic, bar: !!document.querySelector('#owbar [data-ow=spells]'), mana: __SF.P.mana, max: __SF.SF.maxMana(__SF.P), n: __SF.LOG.length })")
            check(m['magic'] and m['bar'] and isinstance(m['mana'], (int, float)) and 0 <= m['mana'] <= m['max'], f'magic online: Spells on the bar, mana from the server ({m})')
            await pa.click('#owbar [data-ow=spells]'); await pa.wait_for_function("__SF.PANEL === 'spells'", timeout=5000)
            check(await pa.locator('#panel', has_text='Spellbook').count() == 1, 'Spells opens the spellbook panel online')
            await pa.evaluate("__SF.closePanel()")
            await pa.evaluate("__SF.castSlot('magery.05')")
            await pa.wait_for_function(f"!!__SF.P.prep || !!__SF.P.held || __SF.LOG.slice({m['n']}).some(l => /spellbook|reagents|mana|Magery/.test(l.t))", timeout=8000)
            c = await pa.evaluate(f"({{ prep: !!__SF.P.prep, held: !!__SF.P.held, said: __SF.LOG.slice({m['n']}).map(l => l.t).slice(-2) }})")
            if c['prep'] or c['held']:
                await pa.wait_for_function("!__SF.P.prep", timeout=8000); await pa.keyboard.press('Escape')
                await pa.wait_for_function("!__SF.P.prep && !__SF.P.held", timeout=8000)
            check(True, f'a cast went to the server and its answer came back ({c})')
            # the page shows what the server says of a spell (the same handlers a mage's real cast drives): prepared, held with the
            # Cancel button showing, released, a missile and its impact on B, a mend on A
            v = await pa.evaluate("""(() => { const P = __SF.P, me = __ONLINE.world.nid, b = [...__ONLINE.world.remotes.values()].find(e => e.kind === 'remote');
              owCombat({ k: 'spell', ph: 'prep', id: 'magery.05', dur: .5 }); const prep = !!P.prep && P.prep.sp.id === 'magery.05';
              owCombat({ k: 'cast', a: me, id: 'magery.05', dur: .5 });
              owCombat({ k: 'spell', ph: 'held', id: 'magery.05', hold: 30 }); refreshHud(); const held = !!P.held && !P.prep && Math.abs(P.held.until - __SF.GT - 30) < .1;
              const btn = !document.querySelector('#b-mcancel').hidden;
              owCombat({ k: 'spell', ph: 'released', id: 'magery.05', t: b.nid }); const gone = !P.held;
              owCombat({ k: 'missile', a: me, t: b.nid, id: 'magery.05', flight: 1 }); owCombat({ k: 'spell', a: me, t: b.nid, id: 'magery.05', dmg: 3 });
              const hp = P.hp; owCombat({ k: 'mend', a: me, t: me, id: 'magery.04', amt: 0, hp });
              return { prep, held, btn, gone, said: __SF.LOG.slice(-3).map(l => l.t) }; })()""")
            check(v['prep'] and v['held'] and v['btn'] and v['gone'] and any('B' in t or '3' in t for t in v['said']), f'the page shows a spell prepared, held (Cancel shown), released and landing ({v})')
            # MP-03-03: A drops a coin; B sees a pile with something in it, but not what; A opens it beside it and sees the coin
            PILE = "[...__ONLINE.world.remotes.values()].find(e => e.kind === 'corpse' && e.pile && Math.hypot(e.x - __SF.P.x, e.y - __SF.P.y) < 1.5)"
            gold_uid = await pa.evaluate("(__ONLINE.player.pack.items.find(i => i.id === 'gold') || {}).uid")
            check(gold_uid is not None, 'A carries gold to drop')
            await pa.evaluate(f"__ONLINE.itemAct('drop', {{ u: {gold_uid}, q: 1 }})")
            await pa.wait_for_function(f"!!{PILE}", timeout=8000)
            nid = await pa.evaluate(f"{PILE}.nid")
            await pb.wait_for_function(f"__ONLINE.world.remotes.has({nid})", timeout=8000)
            seen_b = await pb.evaluate(f"(() => {{ const e = __ONLINE.world.remotes.get({nid}); return {{ full: e.full, n: e.cont.items.length }}; }})()")
            check(seen_b == {'full': True, 'n': 0}, f'B sees the pile glint but is not sent what lies in it ({seen_b})')
            check(await pa.evaluate(f"{PILE}.cont.items.length") == 0, 'A too, until A opens it')
            # ground items (owner 2026-12-19): one thing lying alone shows what it is to everyone (drawn as its icon)
            one_b = await pb.evaluate(f"__ONLINE.world.remotes.get({nid}).one")
            check(one_b == ['gold', 1], f'B sees what lies alone on the ground: one coin ({one_b})')
            await pa.wait_for_timeout(700); await pa.evaluate(f"__ONLINE.openRemains({PILE})")
            await pa.wait_for_function(f"__SF.P.lootOpen === {PILE} && __SF.P.lootOpen.cont.items.some(i => i.id === 'gold' && i.qty === 1)", timeout=8000)
            check(True, 'A opens the pile beside it: the loot window shows the coin')
            await pa.evaluate("__ONLINE.itemAct('takeall', {})")
            await pa.wait_for_function(f"!__ONLINE.world.remotes.has({nid})", timeout=8000)
            await pb.wait_for_function(f"!__ONLINE.world.remotes.has({nid})", timeout=8000)
            check(True, 'A takes the coin back; the emptied pile goes for both')
            # and a tap on one thing lying alone picks it up at once, once
            GOLD = "__ONLINE.player.pack.items.filter(i => i.id === 'gold').reduce((n, i) => n + i.qty, 0)"
            await pa.wait_for_timeout(1200)   # item actions are paced ("You are doing that too quickly")
            g0 = await pa.evaluate(GOLD); gold_uid = await pa.evaluate("(__ONLINE.player.pack.items.find(i => i.id === 'gold') || {}).uid")
            await pa.evaluate(f"__ONLINE.itemAct('drop', {{ u: {gold_uid}, q: 1 }})")
            await pa.wait_for_function(f"!!{PILE} && {GOLD} === {g0 - 1}", timeout=8000)
            nid = await pa.evaluate(f"{PILE}.nid")
            await pa.wait_for_timeout(700); await pa.evaluate(f"__ONLINE.touchRemains({PILE})")
            await pa.wait_for_function(f"!__ONLINE.world.remotes.has({nid}) && {GOLD} === {g0}", timeout=8000)
            await pa.wait_for_timeout(500)
            check(await pa.evaluate(GOLD) == g0, 'A taps a coin lying alone and picks it up at once: the same gold as before, no more')
            # MP-05-03: A eats a piece of the starter food from the backpack; the server spends it and A is fed
            MEAT = "__ONLINE.player.pack.items.filter(i => i.id === 'cookedmeat').reduce((n, i) => n + i.qty, 0)"
            m0 = await pa.evaluate(MEAT); meat_uid = await pa.evaluate("(__ONLINE.player.pack.items.find(i => i.id === 'cookedmeat') || {}).uid")
            check(m0 > 0 and meat_uid is not None, f'A carries food ({m0})')
            await pa.evaluate(f"__ONLINE.itemAct('useitem', {{ id: 'cookedmeat', u: {meat_uid} }})")
            await pa.wait_for_function(f"{MEAT} === {m0 - 1} && __SF.P.fed > __SF.GT", timeout=8000)
            check(True, 'A eats online: one bite gone from the server inventory, fed for 5 minutes')
            await pa.wait_for_timeout(5200)   # a ping round trip for the latency readout
            await shot(pa, 'A_06_world_desktop'); await shot(pb, 'B_06_world_phone')
            # MP-08a: A ignores B from the target frame's ⋯; B's next line never reaches A; Options lists B; Hear again undoes it
            RB = f"[...__ONLINE.world.remotes.values()].find(e => e.kind === 'remote' && e.name === '{nb}')"
            await pb.evaluate("chatSay('Hail there')")
            await pa.wait_for_function(f"({RB}.say || {{}}).t === 'Hail there'", timeout=8000)
            await pa.evaluate(f"__SF.P.sel = {RB}; refreshHud()"); await pa.click('#tgt [data-a=tfmore]'); await pa.click('#tgt [data-a=ignore]')
            await pa.wait_for_function(f"__ONLINE.world.ignores.length === 1 && __ONLINE.world.ignores[0].name === '{nb}'", timeout=8000)
            await pa.wait_for_function("refreshHud(), !!document.querySelector('#tgt .tf-chip') && /Ignored/.test(document.querySelector('#tgt').textContent)", timeout=5000)
            await shot(pa, 'A_06b_ignored_target')
            await pb.evaluate("chatSay('Can you still hear me')"); await pa.wait_for_timeout(1500)
            check(await pa.evaluate(f"({RB}.say || {{}}).t") == 'Hail there', 'A ignores B: B\'s next line never reaches A')
            await pa.evaluate("__SF.P.sel = null; uiOpen('menu')"); await pa.wait_for_function(f"/Ignored players/.test(document.querySelector('#panel').textContent) && document.querySelector('#panel').textContent.includes('{nb}')", timeout=5000)
            await shot(pa, 'A_06c_options_ignored'); await pa.click('#panel [data-a=ignore]')
            await pa.wait_for_function("__ONLINE.world.ignores.length === 0", timeout=8000); await pa.evaluate("__SF.closePanel()")
            await pb.evaluate("chatSay('And now')"); await pa.wait_for_function(f"({RB}.say || {{}}).t === 'And now'", timeout=8000)
            check(True, 'Options lists B; Hear again: A hears B again')
            # MP-08d: B reports A from the target frame's ⋯ Report: the Help window opens on "Report a player" with A chosen; the page goes
            # to the server and comes back as waiting; B withdraws it
            RA = f"[...__ONLINE.world.remotes.values()].find(e => e.kind === 'remote' && e.name === '{na}')"
            await pb.evaluate(f"__SF.P.sel = {RA}; refreshHud()"); await pb.click('#tgt [data-a=tfmore]'); await pb.click('#tgt [data-a=hpreport]')
            await pb.wait_for_function("document.querySelector('#panel') && /Page a Game Master/.test(document.querySelector('#panel').textContent) && !!document.querySelector('#hptext')", timeout=8000)
            check(await pb.evaluate(f"owHelp().cat === 'harass' && owHelp().about === {RA}.characterId"), 'Report opens the Help window on "Report a player" with A chosen')
            await pb.fill('#hptext', 'Testing the help desk from the browser flow')
            await shot(pb, 'B_06d_help_report_phone')
            await pb.click('#panel [data-a=hpsend]')
            await pb.wait_for_function("__ONLINE.world.help.page && __ONLINE.world.help.page.status === 'open'", timeout=8000)
            check(await pb.evaluate(f"__ONLINE.world.help.page.cat === 'harass' && __ONLINE.world.help.page.about === '{na}'"), 'the page is with the server, waiting for a Game Master')
            await shot(pb, 'B_06e_help_waiting_phone')
            await pb.click('#panel [data-a=hpcancel]'); await pb.wait_for_function("__ONLINE.world.help.page === null", timeout=8000); await pb.evaluate("__SF.closePanel(); __SF.P.sel = null; refreshHud()")
            check(True, 'B withdraws the page')
            # a phone has no L or K key: the errand line opens the journal and the bar the skills, and the bar fits the screen
            await pb.tap('#obj'); await pb.wait_for_function("(() => { const p = document.querySelector('#panel'); return p && !p.hidden && /Tracked:/.test(p.textContent); })()", timeout=8000)
            await shot(pb, 'B_06f_journal_phone'); await pb.evaluate("__SF.closePanel()")
            await pb.tap('#owbar [data-a=skills]'); await pb.wait_for_function("(() => { const p = document.querySelector('#panel'); return p && !p.hidden && /Real total/.test(p.textContent); })()", timeout=8000)
            await pb.evaluate("__SF.closePanel()"); check(await pb.evaluate("(() => { const o = document.querySelector('#owbar'); return o.scrollWidth <= o.clientWidth; })()"), 'on the phone the journal and the skills open by a tap, and the whole online bar is on the screen')
            # B leaves the world: A sees B go
            await leave_world(pb)
            try: await pb.wait_for_selector('.oncard', timeout=45000)
            except Exception:   # say what B is looking at instead of the roster, so a rare failure here can be explained
                print('B after Leave:', pb.url, json.dumps(await pb.evaluate("({ text: document.body.innerText.slice(0, 600), onw: !!window.__ONLINE && !!__ONLINE.world, bar: (document.querySelector('#owbar') || {}).outerHTML })")), 'page errors:', errors[-5:])
                await shot(pb, 'B_07_after_leave_failed'); raise
            await pa.wait_for_function(f"!{names}.includes('{nb}')", timeout=15000)
            check(True, 'leaving the world removes the character for the other player')
            await pb.click('[data-c=on-account]'); await pb.wait_for_selector('text=Delete account')
            check(await pb.locator(f'text={eb}').count() == 1, 'account page shows the email from Supabase Auth')
            await shot(pb, 'B_07_account_phone')
            await pb.click('[data-c=on-logout]'); await pb.wait_for_selector('form[data-f=signin]')
            check(await pb.locator('text=Signed out.').count() == 1, 'sign out')
            # MP-05-01: A takes a dungeon stair online. A leaves, its saved place is set just off the Sunken Bell's way down (as if it
            # had walked there), it comes back and walks onto the stair: the server and the page's prediction both take it down
            await mining(pa)
            await stairs(pa, a0, a1)
            # back to the title on desktop: the offline save is exactly as it was
            await leave_world(pa); await pa.wait_for_selector('.oncard', timeout=45000); await pa.click('[data-c=on-home]'); await pa.wait_for_selector('[data-c=cont]')
            check(await pa.evaluate("localStorage.getItem('shardfall.save.v1')") == offline, 'offline save byte-identical after online play')
            check(not any('shardfall' in k and k != 'shardfall.save.v1' and 'online' in k for k in await pa.evaluate('Object.keys(localStorage)')), 'online play stores nothing in localStorage')
            check(not errors, 'no page errors' + (f': {errors[:3]}' if errors else ''))
            import guest_flow   # guest_flow.py: playing before signing up, on the realm's own title
            await guest_flow.run(b, BASE, check, shot, email_link)
            await b.close()
            if wk: await wk.close()
    finally:
        if srv:
            srv.terminate()
            if fails: print(open(os.path.join(SHOTS, 'server.log')).read()[-4000:])
    print(('ALL PASS' if not fails else f'{fails} FAILED') + f' — screenshots in {SHOTS}')
    sys.exit(1 if fails else 0)

if __name__ == '__main__':   # tests/e2e/network_flow.py imports the helpers above
    asyncio.run(main())
