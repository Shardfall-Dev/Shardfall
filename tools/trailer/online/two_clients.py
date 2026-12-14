#!/usr/bin/env python3
"""Online feasibility check and capture skeleton: two REAL clients on the local server (tools/trailer/online/srv.sh up).
Registers two accounts through the real sign-up path, puts both characters in the world, lets each see the other, saves one frame from each
client, and measures how fast a client can be filmed in real time (the server runs on real time, so online shots cannot use the virtual clock).
usage: python3 tools/trailer/online/two_clients.py [OUTDIR]        needs: pip install playwright, the stack from srv.sh up."""
import asyncio, os, sys, time, json, random, string
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../../tests/e2e'))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/trailer-online/shots'; os.makedirs(OUT, exist_ok=True)
os.environ.setdefault('E2E_BASE', 'http://localhost:8787'); os.environ['E2E_SHOTS'] = OUT
import online_flow as OF
from playwright.async_api import async_playwright
CHROME = os.environ.get('CHROME', '/opt/pw-browsers/chromium')
HIDE = 'body > *:not(#c):not(script):not(style){visibility:hidden !important} #c{visibility:visible !important}'
NAMES = [n + ''.join(random.choice(string.ascii_lowercase) for _ in range(4)) for n in ('Halden', 'Wrenna')]   # character names are unique per server
async def fps(pg, secs=4):   # how many 1920x1080 JPEG frames of the canvas can be taken in real time
  n = 0; t = time.time()
  while time.time() - t < secs: await pg.evaluate("document.getElementById('c').toDataURL('image/jpeg', .9).length"); n += 1
  return n / (time.time() - t)
async def main():
  stamp = str(int(time.time()))
  async with async_playwright() as p:
    b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    # sign-up needs a roomy window (the creator does not fit 800x450); the filming windows then reuse each session
    states = []
    for i, (em, nm) in enumerate(((f'trailer.a.{stamp}@shardfall.test', NAMES[0]), (f'trailer.b.{stamp}@shardfall.test', NAMES[1]))):
      c0 = await b.new_context(viewport={'width': 1280, 'height': 800}); pg0 = await c0.new_page()
      await OF.register_and_create(pg0, em, nm, 'AB'[i]); await OF.leave_world(pg0); states.append(await c0.storage_state()); await c0.close()
    errs = []; pgs = []
    for st in states:
      c = await b.new_context(viewport={'width': 800, 'height': 450}, device_scale_factor=2.4, storage_state=st); pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pgs.append(pg)
      await pg.goto(OF.BASE + '/'); await pg.wait_for_selector('[data-c=online]'); await pg.click('[data-c=online]')
      await pg.wait_for_selector('[data-c=on-play]', timeout=20000); await pg.click('[data-c=on-play]'); await pg.wait_for_selector('#owbar .ondot.connected', timeout=30000)
    await asyncio.sleep(3)
    seen = [await pg.evaluate("[...__ONLINE.world.remotes.values()].map(e => e.name)") for pg in pgs]
    print('each client sees:', json.dumps(seen))
    for i, pg in enumerate(pgs):
      await pg.add_style_tag(content=HIDE)
      await pg.evaluate("document.getElementById('c').toDataURL('image/jpeg', .93)")
      open(f'{OUT}/online_client{i}.jpg', 'wb').write(__import__('base64').b64decode((await pg.evaluate("document.getElementById('c').toDataURL('image/jpeg', .93)")).split(',')[1]))
    print('canvas grab rate (frames/s, one client at 1920x1080):', round(await fps(pgs[0]), 1))
    print('page errors:', errs[:3]); await b.close()
asyncio.run(main())
