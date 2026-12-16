#!/usr/bin/env python3
"""Website S4-2, round 2: the two online shots (a red name on the road, the banner war) with two REAL clients on the local server.
Needs the dev stack (tools/trailer/online/srv.sh up; docker). Usage:
  python3 tools/site/capture/online_shots.py OUTDIR [law|banner|both]
What is staged, honestly (written into the records): the accounts are real sign-ups; the accounts' Greenhand standing is ended in the
database (a new account is a Greenhand: no PvP, cannot swear); the red name is five long-term murder counts written to the character's
law row; positions are written to the character row before it enters the world. Everything drawn is the real client canvas, sent by the
real server (names, colours, banner tags). New characters wear the starter kit: online gear cannot be staged from here.
Takes are real time (the server clock), canvas grabs; PNG at 2x of an 800x450 window."""
import asyncio, os, sys, time, json, random, string, subprocess
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../../tests/e2e'))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/online-shots'; WHICH = sys.argv[2] if len(sys.argv) > 2 else 'both'
os.makedirs(OUT, exist_ok=True)
os.environ.setdefault('E2E_BASE', 'http://localhost:8787'); os.environ['E2E_SHOTS'] = OUT + '/flow'; os.makedirs(OUT + '/flow', exist_ok=True)
import online_flow as OF
from playwright.async_api import async_playwright
CHROME = os.environ.get('CHROME', '/opt/pw-browsers/chromium')
HIDE_UI = 'body > *:not(#c):not(script):not(style){visibility:hidden !important} #c{visibility:visible !important}'
def sql(q):
  return subprocess.run(['docker', 'exec', 'shardfall-dev-db-1', 'psql', '-U', 'postgres', '-At', '-c', q], capture_output=True, text=True).stdout.strip()
def nm(p): return p + ''.join(random.choice(string.ascii_lowercase) for _ in range(4))
async def make(b, stamp, tag, name):
  c0 = await b.new_context(viewport={'width': 1280, 'height': 800}); pg0 = await c0.new_page()
  await OF.register_and_create(pg0, f'site.{tag}.{stamp}@shardfall.test', name, tag); await OF.leave_world(pg0)
  st = await c0.storage_state(); await c0.close()
  await asyncio.sleep(20)   # let the server finish saving the character that just left, or it writes its old row over ours
  sql(f"update game.accounts set greenhand_end='veteran' where id=(select account_id from game.characters where name='{name}')")
  return st
def place(name, x, y, law=None):
  sql(f"update game.characters set position = position || jsonb_build_object('x', {x}, 'y', {y}, 'sect', 0, 'town', 'abeerdoom') where name='{name}'")
  if law: sql(f"update game.characters set law='{json.dumps(law)}'::jsonb where name='{name}'")
async def enter(b, st, w=800, h=450):
  c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=3.2, storage_state=st); pg = await c.new_page()
  await pg.goto(OF.BASE + '/'); await pg.wait_for_selector('[data-c=online]'); await pg.click('[data-c=online]')
  await pg.wait_for_selector('[data-c=on-play]', timeout=20000); await pg.click('[data-c=on-play]'); await pg.wait_for_selector('#owbar .ondot.connected', timeout=30000)
  return c, pg
async def grab(pg, path, hide=True):
  if hide: await pg.add_style_tag(content=HIDE_UI + ' #log,#gph{display:none !important}')
  await pg.wait_for_timeout(300)
  data = await pg.evaluate("document.getElementById('c').toDataURL('image/png')"); open(path, 'wb').write(__import__('base64').b64decode(data.split(',')[1]))
async def main():
  stamp = str(int(time.time())); rec = {}
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    if WHICH in ('law', 'both'):
      A, B = nm('Mordrek'), nm('Tamsin'); sa = await make(b, stamp, 'la', A); sb = await make(b, stamp, 'lb', B)
      place(A, 700.5, 830.5, {'flag': 0, 'counts': [3600 * i + 600 for i in range(5)]}); place(B, 704.5, 830.5)
      ca, pa = await enter(b, sa); cb, pb = await enter(b, sb)
      await asyncio.sleep(5)
      print('B sees', await pb.evaluate("[...__ONLINE.world.remotes.values()].map(e => [e.name, e.noto || e.n])"))
      print('A noto', await pa.evaluate("__SF.notoOf && __SF.notoOf(__SF.P)"))
      await pb.evaluate("__SF.setHour && 0"); await grab(pb, OUT + '/law-red-encounter.png'); await grab(pa, OUT + '/law-red-encounter-redview.png')
      rec['law'] = {'red': A, 'blue': B}; await ca.close(); await cb.close()
    if WHICH in ('banner', 'both'):
      A, B = nm('Aldwin'), nm('Vessa'); sa = await make(b, stamp, 'ba', A); sb = await make(b, stamp, 'bb', B)
      async def swear(pg, side, label):
        await pg.keyboard.press('e'); await pg.wait_for_selector('[data-a=bwswear]', timeout=15000); await pg.click('[data-a=bwswear]'); await asyncio.sleep(3)
        print(label, 'sworn:', await pg.evaluate("JSON.stringify((__ONLINE.banner || __ONLINE.world && __ONLINE.world.banner) || null).slice(0,160)"))
        await pg.keyboard.press('Escape'); await asyncio.sleep(1)
      # 1) the Pact's character swears at its stone and leaves; a sworn character lingers 5 minutes in the world, so we wait it out (docs/server/LOGOUT.md)
      place(B, 1584.5, 994.2); cb, pb = await enter(b, sb); await swear(pb, 'pact', 'pact'); await OF.leave_world(pb); await cb.close()
      print('waiting out the 5 minute linger'); await asyncio.sleep(325)
      # 2) the Oath's character swears at Oathwatch, the Pact's comes back beside the Oath's standard plinth
      place(A, 1144.5, 608.2); ca, pa = await enter(b, sa); await swear(pa, 'oath', 'oath')
      place(B, 1148.0, 612.0); cb, pb = await enter(b, sb)
      await asyncio.sleep(4)
      print('A sees', await pa.evaluate("[...__ONLINE.world.remotes.values()].filter(e => e.name && e.name.startsWith('Vessa')).map(e => [e.name, e.x, e.y, e.noto, e.tag])"))
      await grab(pa, OUT + '/banner-war-standard.png'); await grab(pb, OUT + '/banner-war-pactview.png')
      rec['banner'] = {'oath': A, 'pact': B}; await ca.close(); await cb.close()
    await b.close()
  json.dump(rec, open(OUT + '/online_rec.json', 'w'))
asyncio.run(main())
