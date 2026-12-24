#!/usr/bin/env python3
"""The two shots that need real players: a red name facing another player, and the banner war at a town standard with its guards.
Two or more REAL clients on a LOCAL server (never the test server). Needs docker (dockerd running) and `npm ci`. Usage:
  python3 tools/site/capture/online_shots.py OUTDIR
  python3 tools/site/capture/finalize.py --src OUTDIR
OUTDIR gets shots/<id>.png and records.json, as shoot.js writes them. It wipes the local dev database (srv.sh down).
What is staged, honestly (the records say so): the accounts are real sign-ups; gear, places, the end of Greenhand standing, the five
murder counts, the two oaths, Vespar's standard being held by the Crown's Oath and its four hired guards are written to the database
while the server is stopped. For the take only, the server clock is set to late morning and the newcomer's arrow and markers are
hidden; both source files are put back afterwards. Everything drawn is the real client canvas, sent by the real server."""
import asyncio, base64, glob, json, os, re, subprocess, sys, time, datetime
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
sys.path.insert(0, os.path.join(ROOT, 'tests/e2e'))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/online-shots'
os.makedirs(OUT + '/shots', exist_ok=True); os.makedirs(OUT + '/state', exist_ok=True)
os.environ.setdefault('E2E_BASE', 'http://localhost:8787'); os.environ['E2E_SHOTS'] = OUT + '/flow'
import online_flow as OF
from playwright.async_api import async_playwright
from PIL import Image
CHROME = os.environ.get('CHROME', '/opt/pw-browsers/chromium')
SRV = os.path.join(ROOT, 'tools/trailer/online/srv.sh')
BUILD = sorted(glob.glob(ROOT + '/Shardfall_v*.html'), key=lambda f: [int(n) for n in re.findall(r'\d+', os.path.basename(f))])[-1]
CLOCK = os.path.join(ROOT, 'server/src/world/creatures.ts')
HIDE_UI = 'body > *:not(#c):not(script):not(style){visibility:hidden !important} #c{visibility:visible !important}'

def patch(path, old, new):
  s = open(path, encoding='utf-8').read(); assert s.count(old) == 1, (path, old); open(path, 'w', encoding='utf-8').write(s.replace(old, new))
def sql(q):
  r = subprocess.run(['docker', 'exec', '-i', 'shardfall-dev-db-1', 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], input=q, capture_output=True, text=True)
  if r.returncode: raise SystemExit(r.stderr)
  return r.stdout.strip()
def server(what):
  env = dict(os.environ, LOGOUT_LINGER_SECONDS='0', SHOT_EPOCH=str(int((time.time() - 600) * 1000)))   # hour 9 at the epoch, 300 s an hour: 11:00
  subprocess.run([SRV, what], check=True, env=env, stdout=subprocess.DEVNULL)

def dress(name, body, look, gear):
  cid = sql(f"select id from game.characters where name='{name}'")
  sql(f"delete from game.items where character_id='{cid}' and container='equip'")
  for slot, item, extra in gear:
    props = dict({'origin': 'npc', 'quality': 'normal', 'cond': 100, 'maxc': 100, 'omax': 100}, **extra)
    sql(f"insert into game.items(character_id,container,slot,position,item_def,qty,props) values('{cid}','equip','{slot}',0,'{item}',1,'{json.dumps(props)}')")
  sql(f"update game.characters set str=90, hp=95, body='{body}', appearance=appearance||'{json.dumps(dict(look, body=body))}'::jsonb where id='{cid}'")
def place(name, x, y, counts=()):
  sql(f"update game.characters set position=position||jsonb_build_object('x',{x},'y',{y},'sect',0,'town','abeerdoom'), ghost=false, law='{json.dumps({'flag': 0, 'counts': list(counts)})}'::jsonb where name='{name}'")

M = lambda m: {'material': m}
def stage_law():
  dress('Mordrek', 'male', {'hairStyle': 'short', 'hairColor': 'black'}, [('chest', 'chain_tunic', M('shadow_iron')), ('legs', 'chain_leggings', M('shadow_iron')),
    ('head', 'chain_coif', M('shadow_iron')), ('hands', 'leather_gloves', {}), ('feet', 'boots', {}), ('shirt', 'shirt', {'dye': '#2e2e34'}), ('cloak', 'cape', {'dye': '#5b1f24'}), ('weapon', 'broadsword', {})])
  dress('Tamsin', 'female', {'hairStyle': 'long', 'hairColor': 'auburn'}, [('chest', 'leather_tunic', {}), ('arms', 'leather_sleeves', {}), ('legs', 'leather_leggings', {}),
    ('feet', 'boots', {}), ('shirt', 'shirt', {'dye': '#2f6b4a'}), ('cloak', 'cape', {'dye': '#2b4a7b'}), ('weapon', 'sword', {})])
  place('Mordrek', 698.7, 830.5, [3600 * i + 600 for i in range(5)]); place('Tamsin', 702.3, 830.5)
def stage_banner():
  dress('Aldwin', 'male', {'hairStyle': 'short'}, [('chest', 'plate_chest', M('iron')), ('arms', 'plate_arms', M('iron')), ('hands', 'plate_gauntlets', M('iron')),
    ('legs', 'plate_leggings', M('iron')), ('neck', 'plate_gorget', M('iron')), ('head', 'plate_helm', M('iron')), ('feet', 'boots', {}), ('shirt', 'shirt', {'dye': '#2b3b6b'}),
    ('cloak', 'cape', {'dye': '#2b4a9b'}), ('shield', 'kite_shield', M('iron')), ('weapon', 'broadsword', {})])
  dress('Vessa', 'female', {'hairStyle': 'long', 'hairColor': 'black'}, [('chest', 'ringmail_tunic', M('bronze')), ('arms', 'ringmail_sleeves', M('bronze')),
    ('legs', 'ringmail_leggings', M('bronze')), ('hands', 'ringmail_gloves', M('bronze')), ('feet', 'boots', {}), ('shirt', 'shirt', {'dye': '#5b1f24'}),
    ('cloak', 'cape', {'dye': '#8b1e2a'}), ('weapon', 'broadsword', {})])
  place('Aldwin', 1880.3, 811.9); place('Vessa', 1884.1, 812.3)
  now = int(time.time() * 1000)
  def sworn(name, side):
    cid, acc, realm = sql(f"select id,account_id,realm_id from game.characters where name='{name}'").split('|')
    return realm, {'id': cid, 'acc': acc, 'name': name, 'side': side, 'at': now - 86400000, 'resignAt': None, 'guild': None, 'kp': 0, 'def': 0, 'giftAt': None, 'rec': [], 'atr': now, 'marks': 0, 'ad': []}
  realm, a = sworn('Aldwin', 'oath'); _, v = sworn('Vessa', 'pact')
  row = {'members': [a, v], 'guilds': [], 'left': [], 'standards': [{'town': 'vespar', 'holder': 'oath', 'heldUntil': now + 3600000, 'state': 'home'}], 'treasury': {'oath': 20000, 'pact': 20000},
         'offices': {}, 'towns': [{'town': 'vespar', 'sheriff': None, 'steward': None, 'tax': 0, 'taxAt': None, 'guards': 4, 'upkeepAt': now + 80000000}], 'trapSeq': 0, 'traps': []}
  sql(f"insert into game.world_state(realm_id,key,version,data) values('{realm}','banner',4,'{json.dumps(row)}') on conflict(realm_id,key) do update set version=4,data=excluded.data,saved_at=now()")

async def enter(b, name, h=450):
  state = f'{OUT}/state/{name}.json'
  c = await b.new_context(viewport={'width': 800, 'height': h}, device_scale_factor=3.2, storage_state=state); pg = await c.new_page()
  await pg.goto(OF.BASE + '/'); await pg.wait_for_selector('[data-c=online]'); await pg.click('[data-c=online]')
  await pg.wait_for_selector('[data-c=on-play]', timeout=20000); await pg.click('[data-c=on-play]'); await pg.wait_for_selector('#owbar .ondot.connected', timeout=30000)
  await c.storage_state(path=state)   # the sign-in token rotates: keep the newest for the next entry
  await pg.add_style_tag(content=HIDE_UI)
  for _ in range(4):
    if abs(await pg.evaluate('__SF.ZOOM') - 1.3) < .01: break
    await pg.evaluate('__SF.ACT.zoom()')
  return pg
async def walk(pg, x, y, secs):
  t = time.time()
  while time.time() - t < secs:
    d = await pg.evaluate("""([x,y])=>{const S=__SF,P=S.P,a=S.screenOf(P),b=S.screenOf({x,y}),dx=b.x-a.x,dy=b.y-a.y,m=Math.hypot(dx,dy)||1;
      S.JOY.on=true;S.JOY.x0=0;S.JOY.y0=0;S.JOY.x=dx/m*30;S.JOY.y=dy/m*30;return Math.hypot(x-P.x,y-P.y)}""", [x, y])
    if d < .35: break
    await pg.wait_for_timeout(60)
  await pg.evaluate('__SF.JOY.on=false')
async def grab(pg, name, box):
  data = await pg.evaluate("document.getElementById('c').toDataURL('image/png')")
  path = f'{OUT}/shots/{name}.png'; open(path, 'wb').write(base64.b64decode(data.split(',')[1]))
  Image.open(path).convert('RGB').crop(box).save(path)   # 16:9, still wider than the site's 1600

async def shoot_law(b):
  a = await enter(b, 'Mordrek'); t = await enter(b, 'Tamsin')
  await asyncio.sleep(3)
  await walk(a, 699.3, 830.5, 6); await walk(t, 701.7, 830.5, 6)
  await a.keyboard.press('Tab'); await asyncio.sleep(1.5); await walk(t, 701.2, 830.5, 1); await asyncio.sleep(1.2)
  await grab(t, 'law-red-encounter', (170, 30, 2090, 1110))   # canvas pixels: the game caps its pixel ratio at 3, so 2400 wide
async def shoot_banner(b):
  a = await enter(b, 'Aldwin', h=600)   # a taller window, so the frame can be cut around the standard and its guards
  await asyncio.sleep(2); await walk(a, 1880.7, 812.1, 2)
  t = await enter(b, 'Vessa')
  await a.keyboard.press('Tab'); await walk(t, 1883.0, 812.4, 2); await t.keyboard.press('Tab'); await asyncio.sleep(1.6)
  await grab(a, 'banner-war-standard', (575, 188, 2399, 1214))

NOTE = 'Two real characters on a local server. Their gear, places and standing{} were set in the database, the clock was set to late morning and the newcomer\'s pointer hidden; the server and the game drew the rest.'
RECS = [
  dict(id='law-red-encounter', title='A red name on the road', place='The crown road near Abeerdoom', chapter='combat',
       caption='A murderer, named in red, faces an innocent on the road outside Abeerdoom.', staging_note=NOTE.format(' (five murder counts)')),
  dict(id='banner-war-standard', title='Banner war', place='Vespar', chapter='combat',
       caption="A raider of the Scarlet Pact faces a knight of the Crown's Oath at Vespar's standard, held by the Oath and kept by its guards.", staging_note=NOTE.format(' (both oaths, the held standard and its guards)'))]

async def main():
  keep = {f: open(f, 'rb').read() for f in (BUILD, CLOCK)}
  try:
    patch(CLOCK, 'export const CLOCK_EPOCH_MS = Date.UTC(2026, 10, 28);', 'export const CLOCK_EPOCH_MS = Number(process.env.SHOT_EPOCH) || Date.UTC(2026, 10, 28);')
    for head in ('const arrow = (wx, wy, name) => {', 'const mk = (wx, wy, ch, h) => {'): patch(BUILD, head, head + ' return;')
    server('down'); server('up')
    async with async_playwright() as p:
      b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
      stamp = str(int(time.time()))
      for n in ('Mordrek', 'Tamsin', 'Aldwin', 'Vessa'):
        c = await b.new_context(viewport={'width': 1280, 'height': 800}); pg = await c.new_page()
        await OF.register_and_create(pg, f'site.{n.lower()}.{stamp}@shardfall.test', n, n); await OF.leave_world(pg)
        await c.storage_state(path=f'{OUT}/state/{n}.json'); await c.close()
      sql("update game.accounts set greenhand_end='veteran'")   # a new account is a Greenhand: no PvP, and cannot swear
      for stage, shoot in ((stage_law, shoot_law), (stage_banner, shoot_banner)):
        server('stop'); stage(); server('up'); await shoot(b)
      await b.close()
  finally:
    for f, data in keep.items(): open(f, 'wb').write(data)
    server('stop')
  commit = subprocess.run(['git', 'rev-parse', '--short=10', 'HEAD'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
  utc = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
  json.dump([dict(r, build=os.path.basename(BUILD), commit=commit, captured_utc=utc, method='playwright-online-2-clients', staged=True, hud=False, label='') for r in RECS],
            open(OUT + '/records.json', 'w'), indent=1)
asyncio.run(main())
