# The people on the road can be hurt and helped (docs/server/ROAD_RESCUE.md), in two real browsers against the real stack: one on a
# computer, one on a phone. A hound beats down a pilgrim near both (staged by rescue_server.ts, fought by the server); both see them
# lying there; the phone player taps them and presses Bandage in the target frame; both see them get up and thank that player.
# usage: python3 tests/e2e/rescue_flow.py   (needs server/dev/docker-compose.yml up and migrated, as online_flow.py; E2E_SHOTS=dir)
import asyncio, json, os, secrets, subprocess, sys, types
from playwright.async_api import async_playwright
os.environ['ROAD_RESCUE'] = 'on'
import online_flow as F
F.secrets = types.SimpleNamespace(token_bytes=lambda n: b'r' * n, token_hex=secrets.token_hex)   # the same session key over the restart: the players stay signed in
DB = os.environ.get('DATABASE_URL', 'postgres://postgres:postgres@localhost:54329/postgres')
SPOT = (168, 168)   # open wild ground
Popen = subprocess.Popen
def staged(cmd, **k): return Popen([c.replace('server/src/index.ts', 'tests/e2e/rescue_server.ts') for c in cmd], **k)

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
ROAD = "[...__ONLINE.world.remotes.values()].filter(e => e.road)"
DOWN = ROAD + ".find(e => e.downed)"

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
        for i, cid in enumerate(ids):
            sql("update game.characters set position = $1::jsonb, skills = jsonb_set(skills, '{healing}', '{\"v\": 1000, \"lock\": \"up\"}') where id = $2 returning id", json.dumps({'x': SPOT[0] + i * 1.5, 'y': SPOT[1], 'sect': 0}), cid)
        sql("insert into game.items (character_id, container, position, item_def, qty) values ($1, 'pack', 90, 'bandage', 9) returning id", ids[1])
        F.subprocess.Popen = staged; s = F.start_server(); F.subprocess.Popen = Popen
        await enter(a); await enter(c)
        for pg in (a, c): await pg.evaluate("__SF.WS.clock.setHour(__SF.GT, 12)")   # daylight on the testers' own screens
        for pg in (a, c): await pg.wait_for_function('!!(' + DOWN + ')', timeout=90000)
        await a.wait_for_timeout(1500); da, dc = await a.evaluate(DOWN + '.nid'), await c.evaluate(DOWN + '.nid')
        F.check(da == dc, 'both see the same pilgrim lying wounded'); await F.shot(a, 'rescue_1_computer')
        F.check(await a.evaluate("!" + DOWN + ".fights"), 'they are nobody to attack')
        have = await c.evaluate("__SF.SF.count(__ONLINE.player.pack, 'bandage')")
        # the phone player walks up, taps the pilgrim and presses Bandage
        d, was, stuck = None, None, 0
        for _ in range(90):   # the way on the screen: right is x - y, down is x + y
            d = await c.evaluate("(() => { const e = " + DOWN + ", P = __ONLINE.player; return e ? [e.x - P.x, e.y - P.y] : null; })()")
            if not d or (d[0] ** 2 + d[1] ** 2) ** .5 < 1.5: break
            stuck = stuck + 1 if was and abs(was[0] - d[0]) + abs(was[1] - d[1]) < .15 else 0; was = d
            sx, sy = d[0] - d[1], d[0] + d[1]; along = (abs(sx) >= abs(sy)) != (stuck % 4 in (2, 3))   # something in the way: a few steps along the other axis
            k = ('d' if sx > 0 else 'a') if along else ('s' if sy > 0 else 'w')
            await c.keyboard.down(k); await c.wait_for_timeout(200); await c.keyboard.up(k); await c.wait_for_timeout(120)
        F.check(d and (d[0] ** 2 + d[1] ** 2) ** .5 < 2, f'the phone player walked up to them {d}')
        await c.evaluate("__ONLINE.player.sel = " + DOWN); await c.wait_for_timeout(400)
        F.check(await c.locator('[data-a=bandother]:visible').count() > 0, 'the target frame offers Bandage'); await F.shot(c, 'rescue_2_phone')
        await c.locator('[data-a=bandother]:visible').first.tap()
        try: await c.wait_for_function('!(' + DOWN + ')', timeout=9000); up = True
        except Exception: up = False
        F.check(up, 'one bandage and they are up'); await c.wait_for_timeout(600); await F.shot(c, 'rescue_3_thanks')
        F.check(await c.evaluate("__SF.SF.count(__ONLINE.player.pack, 'bandage')") == have - 1, 'it cost one bandage')
        said = await a.evaluate(f"JSON.stringify([...__ONLINE.world.remotes.values()].find(e => e.nid === {da}), (k, v) => typeof v === 'object' && v && k && !Array.isArray(v) && k !== 'say' && k !== 'bark' ? undefined : v)")
        F.check(('Bless you, ' + names[1]) in said, f'the other player hears the thanks too {"" if "Bless you" in said else said[:400]}'); await F.shot(a, 'rescue_4_up')
        at = await a.evaluate(f"(() => {{ const e = __ONLINE.world.remotes.get({da}); return [e.x, e.y]; }})()"); await a.wait_for_timeout(6000)
        now = await a.evaluate(f"(() => {{ const e = __ONLINE.world.remotes.get({da}); return e ? [e.x, e.y] : [0, 0]; }})()")
        F.check(abs(at[0] - now[0]) + abs(at[1] - now[1]) > 1, 'and they walk on')
        F.check(not errs, f'no page errors {errs[:2]}'); await b.close()
    stop(s); print('ALL PASS' if not F.fails else f'{F.fails} FAILED'); sys.exit(1 if F.fails else 0)
asyncio.run(main())
