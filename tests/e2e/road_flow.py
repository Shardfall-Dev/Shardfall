# What a robbery leaves on the cart road (docs/server/ROAD_AFTERMATH.md), in two real browsers against the real stack: one on a
# computer who knows Tracking, one on a phone who does not. The realm's saved scene (the row a real robbery writes: the shape is
# checked in tests/server/unit/aftermath.test.ts) is read back at a server start; both see it, both can examine it, only the tracker
# sees the prints run on; and it is taken down when it is over.
# usage: python3 tests/e2e/road_flow.py   (needs server/dev/docker-compose.yml up and migrated, as online_flow.py; E2E_SHOTS=dir)
import asyncio, json, os, secrets, subprocess, sys, time, types
from playwright.async_api import async_playwright
os.environ['ROAD_AFTERMATH'] = 'on'
import online_flow as F
F.secrets = types.SimpleNamespace(token_bytes=lambda n: b'r' * n, token_hex=secrets.token_hex)   # the same session key over the restarts: the players stay signed in
DB = os.environ.get('DATABASE_URL', 'postgres://postgres:postgres@localhost:54329/postgres')
SCENE = (1633.15, 595.15)   # where Tobin lost his cart in a simulated raid; the trail is the raiders' real way back to Brigand's Rest

def sql(q, *args):
    js = "const {Client}=require('pg');(async()=>{const c=new Client({connectionString:process.argv[1]});await c.connect();const r=await c.query(process.argv[2],JSON.parse(process.argv[3]));console.log(JSON.stringify(r.rows));await c.end();})().catch(e=>{console.error(e);process.exit(1)})"
    r = subprocess.run(['node', '-e', js, DB, q, json.dumps(args)], cwd=F.ROOT, capture_output=True, text=True)
    if r.returncode: raise SystemExit(r.stderr)
    return json.loads(r.stdout)
def stop(s):
    s.terminate()
    try: s.wait(40)
    except subprocess.TimeoutExpired: s.kill()
def scene(age_s):
    way = json.load(open(os.path.join(F.ROOT, 'server/data/townsfolk.json')))['trader']['raid']['path']
    sql("insert into game.world_state (realm_id, key, version, data) select id, 'road_scenes', 1, $1::jsonb from game.realms on conflict (realm_id, key) do update set data = excluded.data",
        json.dumps({'v': 1, 'n': 1, 'scenes': [{'id': 'r1', 'x': SCENE[0], 'y': SCENE[1], 'what': 'cart', 'at': int(time.time() * 1000) - age_s * 1000, 'dir': .79, 'trail': way[::-1]}]}))
async def enter(pg):
    await pg.goto(F.BASE + '/'); await pg.wait_for_selector('[data-c=online]', timeout=60000); await pg.click('[data-c=online]')
    await pg.wait_for_selector('[data-c=on-play]', timeout=30000); await pg.click('[data-c=on-play]'); await pg.wait_for_selector('#owbar .ondot.connected', timeout=30000)
SEEN = "(() => { const c = [...__SF.ROADS.by.values()][0]; return c ? { prints: c.prints, pieces: c.pieces.length, say: c.say } : null; })()"

NOON = "__SF.WS.clock.setHour(__SF.GT, 12)"   # daylight on the tester's own screen, for the picture
async def main():
    s = F.start_server()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=F.CHROME, args=['--no-sandbox'])
        A = await b.new_context(viewport={'width': 1280, 'height': 800})
        B = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        a, c = await A.new_page(), await B.new_page(); errs = []
        for pg in (a, c): pg.on('pageerror', lambda e: errs.append(str(e)))
        ids = []
        for pg, n in ((a, 'Alder'), (c, 'Briar')):
            name = n + secrets.token_hex(3).translate(str.maketrans('0123456789', 'abcdefghij'))
            await F.register_and_create(pg, f'{n.lower()}.{secrets.token_hex(4)}@shardfall.test', name, n); ids.append(await pg.evaluate('__ONLINE.player.charId'))
        stop(s)
        scene(60)
        for cid, dx, dy in ((ids[0], 1.5, 2.2), (ids[1], -1.8, 1.2)): sql("update game.characters set position = $1::jsonb where id = $2 returning id", json.dumps({'x': SCENE[0] + dx, 'y': SCENE[1] + dy, 'sect': 0}), cid)
        sql("update game.characters set skills = jsonb_set(skills, '{tracking}', '{\"v\": 1000, \"lock\": \"up\"}') where id = $1 returning id", ids[0])
        s = F.start_server()
        for pg in (a, c):
            await enter(pg); await pg.wait_for_function('__SF.ROADS.by.size > 0', timeout=15000)
        await a.wait_for_timeout(2500)
        sa, sc = await a.evaluate(SEEN), await c.evaluate(SEEN)
        F.check(sa == sc and sa['prints'] > 4 and sa['pieces'] > 15, f'after the restart both see the same scene: wreck, ruts and the first prints ({sa})')
        await F.shot(a, 'road_1_computer'); await F.shot(c, 'road_2_phone')
        logs = "document.body.innerText"
        F.check('Something happened here' in await a.evaluate(logs) or 'Something happened here' in json.dumps(await a.evaluate("(window.__SF.LOG || []).map(o => o.t || o.msg || String(o))")), 'the log points it out once, with no click')
        await a.keyboard.press('e'); await a.wait_for_timeout(500)
        F.check('boot prints lead off' in await a.evaluate(logs), 'E beside it says what can be seen there')
        at = await c.evaluate("(() => { const c = [...__SF.ROADS.by.values()][0], r = document.querySelector('canvas').getBoundingClientRect(); return __SF.roadTap({ x: c.x, y: c.y }); })()")
        await c.wait_for_timeout(400); F.check(at and 'boot prints lead off' in await c.evaluate(logs), 'on the phone a tap on the wreck says the same')
        for _ in range(4):
            await a.evaluate("__SF.openPanel('track')"); await a.click('[data-a=trackk][data-k=people]'); await a.wait_for_timeout(2500)
            if (await a.evaluate(SEEN))['prints'] > sa['prints']: break
            await a.wait_for_timeout(8500)
        ta, tc = await a.evaluate(SEEN), await c.evaluate(SEEN)
        F.check(ta['prints'] > sa['prints'] + 8, f'Tracking shows the tracker more of the trail ({sa["prints"]} prints, then {ta["prints"]})')
        F.check(tc['prints'] == sc['prints'], 'and shows the other player nothing more')
        await a.evaluate("__SF.closePanel()"); await a.evaluate(NOON); await a.wait_for_timeout(900); await F.shot(a, 'road_3_tracked')
        stop(s); scene(29 * 60 + 25); s = F.start_server()
        await enter(a); await a.wait_for_function('__SF.ROADS.by.size > 0', timeout=15000)
        F.check('Faint' in (await a.evaluate(SEEN))['say'], 'the time the server was down counts: the scene has weathered'); await F.shot(a, 'road_4_weathered')
        await a.wait_for_function('__SF.ROADS.by.size === 0', timeout=60000); F.check(True, 'and it is taken down when its time is up')
        F.check(not errs, f'no page errors {errs[:2]}'); await b.close()
    stop(s); print('ALL PASS' if not F.fails else f'{F.fails} FAILED'); sys.exit(1 if F.fails else 0)
asyncio.run(main())
