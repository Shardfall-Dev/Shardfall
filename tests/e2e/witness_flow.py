# The people on the road tell what they saw (docs/server/ROAD_WITNESS.md), in two real browsers against the real stack: one on a
# computer, one on a phone. Three orcs stand east of two resting pilgrims (staged by witness_server.ts); both players hear of them,
# rightly; the phone player walks up, taps the pilgrim and hears it again.
# usage: python3 tests/e2e/witness_flow.py   (needs server/dev/docker-compose.yml up and migrated, as online_flow.py; E2E_SHOTS=dir)
import asyncio, json, os, secrets, subprocess, sys, types
from playwright.async_api import async_playwright
os.environ['ROAD_WITNESS'] = 'on'
import online_flow as F
F.secrets = types.SimpleNamespace(token_bytes=lambda n: b'w' * n, token_hex=secrets.token_hex)   # the same session key over the restart: the players stay signed in
DB = os.environ.get('DATABASE_URL', 'postgres://postgres:postgres@localhost:54329/postgres')
SPOT = (168, 168)   # open wild ground
Popen = subprocess.Popen
def staged(cmd, **k): return Popen([c.replace('server/src/index.ts', 'tests/e2e/witness_server.ts') for c in cmd], **k)

def sql(q, *args):
    js = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.argv[1]});await c.connect();const r=await c.query(process.argv[2],JSON.parse(process.argv[3]));console.log(JSON.stringify(r.rows));await c.end();})().catch(e=>{console.error(e);process.exit(1)})"
    r = subprocess.run(['node', '-e', js, DB, q, json.dumps(args)], cwd=F.ROOT, capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stderr)
    return json.loads(r.stdout)
def stop(s):
    s.terminate()
    try: s.wait(40)
    except subprocess.TimeoutExpired: s.kill()
async def enter(pg):
    await pg.goto(F.BASE + '/'); await pg.wait_for_selector('[data-c=online]', timeout=60000); await pg.click('[data-c=online]')
    await pg.wait_for_selector('[data-c=on-play]', timeout=30000); await pg.click('[data-c=on-play]'); await pg.wait_for_selector('#owbar .ondot.connected', timeout=30000)
SAW = "[...__ONLINE.world.remotes.values()].find(e => /^road:/.test(e.actorId || '') && e.saw)"

async def heard(pg):   # the first account of the orcs this page is told (the wilds about them have beasts of their own)
    h = await pg.wait_for_function('(() => { const e = ' + SAW + '; return e && /orc/i.test(e.saw.say) && e.saw.say; })()', timeout=150000); return await h.json_value()
async def main():
    s = F.start_server()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=F.CHROME, args=['--no-sandbox'])
        A = await b.new_context(viewport={'width': 1280, 'height': 800})
        B = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        a, c = await A.new_page(), await B.new_page(); errs, ids, names = [], [], []
        for pg in (a, c): pg.on('pageerror', lambda e: errs.append(str(e)))
        for pg, n in ((a, 'Alder'), (c, 'Briar')):
            name = n + secrets.token_hex(3).translate(str.maketrans('0123456789', 'abcdefghij')); names.append(name)
            await F.register_and_create(pg, f'{n.lower()}.{secrets.token_hex(4)}@shardfall.test', name, n); ids.append(await pg.evaluate('__ONLINE.player.charId'))
        for pg in (a, c): await pg.goto('about:blank')   # no page signs itself back in before enter(): the scene waits for both to be there to stay
        stop(s)
        for i, cid in enumerate(ids): sql("update game.characters set position = $1::jsonb where id = $2 returning id", json.dumps({'x': SPOT[0] + i * 1.5, 'y': SPOT[1], 'sect': 0}), cid)
        F.subprocess.Popen = staged; s = F.start_server(); F.subprocess.Popen = Popen
        await enter(a); await enter(c)
        for pg in (a, c): await pg.evaluate("__SF.WS.clock.setHour(__SF.GT, 12)")   # daylight on the testers' own screens
        la, lc = await asyncio.gather(heard(a), heard(c))
        F.check(la == lc and 'orcs' in la.lower() and 'to the east' in la, f'both hear of the orcs, and where they really are: {la}'); await F.shot(a, 'witness_1_computer'); await F.shot(c, 'witness_2_phone')
        F.check(not any(ch.isdigit() for ch in la), 'in words, with no numbers')
        d, was, stuck = None, None, 0
        for _ in range(90):   # the way on the screen: right is x - y, down is x + y
            d = await c.evaluate("(() => { const e = " + SAW + ", P = __ONLINE.player; return e ? [e.x - P.x, e.y - P.y] : null; })()")
            if not d or (d[0] ** 2 + d[1] ** 2) ** .5 < 1.5: break
            stuck = stuck + 1 if was and abs(was[0] - d[0]) + abs(was[1] - d[1]) < .15 else 0; was = d
            sx, sy = d[0] - d[1], d[0] + d[1]; along = (abs(sx) >= abs(sy)) != (stuck % 4 in (2, 3))   # something in the way: a few steps along the other axis
            k = ('d' if sx > 0 else 'a') if along else ('s' if sy > 0 else 'w')
            await c.keyboard.down(k); await c.wait_for_timeout(200); await c.keyboard.up(k); await c.wait_for_timeout(120)
        F.check(d and (d[0] ** 2 + d[1] ** 2) ** .5 < 2, f'the phone player walked up to them {d}')
        await c.evaluate("(() => { const e = " + SAW + "; e.saw.t = __SF.GT; e.say = null; __ONLINE.player.sel = e; })()"); await c.wait_for_timeout(400)
        await c.locator('[data-a=tact]:visible').first.tap(); await c.wait_for_timeout(300)
        F.check(await c.evaluate("(() => { const e = " + SAW + "; return !!e.say && e.say.t === e.saw.say; })()"), 'tapped, they say it again'); await F.shot(c, 'witness_3_again')
        F.check(not errs, f'no page errors {errs[:2]}'); await b.close()
    stop(s); print('ALL PASS' if not F.fails else f'{F.fails} FAILED'); sys.exit(1 if F.fails else 0)
asyncio.run(main())
