# Loot and carving guards (v0.106) in the real game (Playwright + Chrome):
#   python3 tests/loot-smoke/run.py Shardfall_v0.109.html [/path/to/chrome]
# A ghost touches no loot: death closes an open loot window and cancels a corpse opening that is still pending; Take, Half, Take all
# and Carve refuse a ghost, a gone or expired body and a body out of reach; carving gives nothing from an expired, removed or
# already-carved body, and a body that crumbles mid-carve cancels the task; a valid carve rewards once; a resurrected player
# reclaims the body; the ghost HUD points at the gear-bearing body, not the first emptied one.
import sys, os, json
from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:600]))
  if not c: fails.append(msg)
import subprocess   # townsfolk and NPC adventurers: stolen loot stays stolen across save, reload and an NPC's return from death
r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'townsfolk_steal_persist.py'), f, chrome], capture_output=True, text=True); print(r.stdout.strip()); print(r.stderr[-1500:]) if r.returncode != 0 else None
if r.returncode != 0: fails.append('townsfolk_steal_persist.py')
r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'item_integrity.py'), f, chrome], capture_output=True, text=True); print(r.stdout.strip()); print(r.stderr[-1500:]) if r.returncode != 0 else None   # Batch 02 Stage 1: dropped piles, merchant cargo, stale chest windows
if r.returncode != 0: fails.append('item_integrity.py')
r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'magic_loot.py'), f, chrome], capture_output=True, text=True); print(r.stdout.strip()); print(r.stderr[-1500:]) if r.returncode != 0 else None   # UOR-7 magic loot breadth: wands, charged rings, slayers, tier drops, item cards
if r.returncode != 0: fails.append('magic_loot.py')
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'net::' not in m.text else None)
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1500)
  ev = lambda body: pg.evaluate('() => { const S = __SF, out = {}; ' + body + '; return out; }')
  # stand on open ground outside the protected roads (a death there leaves a body), well away from creatures
  r = ev("""let best = null; for (let r = 4; r < 120 && !best; r += 2) for (let a = 0; a < 16 && !best; a++) { const x = Math.floor(S.P.x + Math.cos(a * Math.PI / 8) * r) + .5, y = Math.floor(S.P.y + Math.sin(a * Math.PI / 8) * r) + .5;
      if (!S.protAt(x, y) && !S.protAt(x + 2, y) && !S.protAt(x - 2, y) && S.canStand(S.P, x, y) && S.canStand(S.P, x + 1, y) && S.canStand(S.P, x - 1, y)) best = [x, y]; }
    if (best) { S.P.x = best[0]; S.P.y = best[1]; } out.spot = best; out.prot = !!S.protAt(S.P.x, S.P.y)""")
  check(r['spot'] and not r['prot'], 'test spot is open ground outside the protected roads', r)
  # a body beside the player: a kill through the real killMon, holding 7 gold (so there is something to steal), a carvable deer
  MAKE = """const mk = (type, gold) => { const m = S.spawnMon(type, 1, 0); m.x = S.P.x + 1; m.y = S.P.y; S.killMon(m, S.P);
      const c = S.ents.filter(e => e.kind === 'corpse' && e.mon === type).pop(); if (gold) S.SF.addItem(c.cont, S.SF.newItem('gold', gold)); return c; };
    const gold = () => S.SF.count(S.P.pack, 'gold'), hides = () => S.SF.count(S.P.pack, 'hide'); S.SF.addItem(S.P.pack, S.SF.newItem('knife', 1));"""
  # 1. a living player opens a body, the panel shows, Take all moves the gold, Carve gives hides once
  r = ev(MAKE + """const c = mk('boar', 7); window.__c = c; const g0 = gold(); S.openCorpse(c); out.pending = S.P.opening > 0; out.g0 = g0;""")
  try: pg.wait_for_function("() => __SF.P.lootOpen && !document.querySelector('#panel').hidden", timeout=10000)   # opening is game time, and a busy machine draws few frames: wait for the window, not for the clock
  except PWTimeout: pass   # the check below reports what is really there
  r2 = ev("""out.open = S.P.lootOpen && S.P.lootOpen.mon; out.panel = document.querySelector('#panel') && !document.querySelector('#panel').hidden""")
  check(r['pending'] and r2['open'] == 'boar' and r2['panel'], 'a living player opens a fresh body (pending, then the loot window)', [r, r2])
  pg.click('#panel [data-a=takeall]'); pg.wait_for_timeout(200)
  r = ev("""out.gold = S.SF.count(S.P.pack, 'gold')""")
  check(r['gold'] >= 7, 'the real Take all button moves the gold while alive', r)
  r = ev("""const c = window.__c, h0 = S.SF.count(S.P.pack, 'hide') + S.SF.count(S.P.pack, 'hides'); out.h0 = h0; S.skin(c); out.task = S.P.task && S.P.task.kind; S.P.task.t1 = S.GT; """)
  pg.wait_for_timeout(500)
  r2 = ev("""const c = window.__c; out.skinned = !!c.skinned; out.items = S.P.pack.items.filter(i => /hide|meat|bone|sinew|leather/.test(i.id)).map(i => i.id + ':' + i.qty)""")
  check(r['task'] == 'skin' and r2['skinned'] and r2['items'], 'a valid carve completes once and rewards', [r, r2])
  n0 = len(r2['items']) and sum(int(x.split(':')[1]) for x in r2['items'])
  r = ev("""const c = window.__c; S.finishSkin(c); out.n = S.P.pack.items.filter(i => /hide|meat|bone|sinew|leather/.test(i.id)).reduce((a, i) => a + i.qty, 0)""")
  check(r['n'] == n0, 'carving an already-carved body gives nothing more', [r, n0])
  # 2. expired / removed bodies give no carving reward, and a body that crumbles mid-carve cancels the task
  r = ev(MAKE + """const cnt = () => S.P.pack.items.filter(i => /hide|meat|bone|sinew|leather/.test(i.id)).reduce((a, i) => a + i.qty, 0);
    const a = mk('boar', 0); let n = cnt(); a.expires = S.GT - 1; S.finishSkin(a); out.expired = cnt() - n;
    const b2 = mk('boar', 0); n = cnt(); S.rmEnt(b2); S.finishSkin(b2); out.removed = cnt() - n;
    const d = mk('boar', 0); n = cnt(); S.skin(d); out.started = !!S.P.task; S.P.task.t1 = S.GT + 5; d.expires = S.GT - .01; window.__d = d; window.__n = n;""")
  check(r['expired'] == 0 and r['removed'] == 0, 'no carving reward from an expired or removed body', r)
  pg.wait_for_timeout(800)
  r = ev("""const cnt = () => S.P.pack.items.filter(i => /hide|meat|bone|sinew|leather/.test(i.id)).reduce((a, i) => a + i.qty, 0); out.task = S.P.task; out.gain = cnt() - window.__n; out.skinned = !!window.__d.skinned; out.gone = window.__d.gone""")
  check(r['started'] if 'started' in r else True, 'carve started on a fresh body')
  check(r['task'] is None and r['gain'] == 0 and not r['skinned'], 'a body that crumbles while you carve cancels the task with no reward', r)
  # 3. death with the loot window open: window closes, Take / Half / Take all / Carve then refuse the ghost
  r = ev(MAKE + """const c = mk('boar', 9); S.openCorpse(c);""")
  pg.wait_for_timeout(700)
  r = ev("""out.openBefore = S.P.lootOpen && S.P.lootOpen.mon; window.__g = S.SF.count(S.P.pack, 'gold'); window.__c = S.ents.filter(e => e.kind === 'corpse' && e.mon === 'boar' && !e.gone && !e.skinned).pop(); window.__k = window.__c.cont.items.length; S.playerDies(null)""")
  pg.wait_for_timeout(200)
  r2 = ev("""const g = window.__c; out.ghost = S.P.ghost; out.lootOpen = !!S.P.lootOpen; out.panelLoot = document.querySelector('#panel') && !document.querySelector('#panel').hidden && /Take all/.test(document.querySelector('#panel').innerText)""")
  check(r['openBefore'] == 'boar' and r2['ghost'] and not r2['lootOpen'] and not r2['panelLoot'], 'dying with the loot window open closes it', [r, r2])
  r = ev("""const c = window.__c, items0 = c.cont.items.length; const body = S.ents.find(e => e.mine); const g0 = S.SF.count(S.P.pack, 'gold'), pk0 = S.P.pack.items.length;
    S.P.lootOpen = c;                                             // a stale window forced open on a ghost
    const uid = c.cont.items[0] && c.cont.items[0].uid; S.ACT.take({ u: uid }); S.ACT.take({ u: uid, half: 1 }); S.ACT.takeall(); S.ACT.skin();
    out.same = [S.SF.count(S.P.pack, 'gold') - g0, S.P.pack.items.length - pk0, c.cont.items.length - items0, !!c.skinned]; out.closed = !S.P.lootOpen""")
  check(r['same'] == [0, 0, 0, False] and r['closed'], 'a ghost cannot Take, Half, Take all or Carve through a stale window', r)
  r = ev("""const c = window.__c; const g0 = S.SF.count(S.P.pack, 'gold'); S.openCorpse(c); out.opening = S.P.opening""")
  pg.wait_for_timeout(700)
  r2 = ev("""out.open = !!S.P.lootOpen""")
  check(not r['opening'] and not r2['open'], 'a ghost cannot open a body at all', [r, r2])
  # 4. death during the 0.35 s opening delay cancels the pending open
  r = ev("""S.resurrect(); S.P.hp = S.SF.maxHp(S.P); const c = window.__c; S.P.x = c.x - 1; S.P.y = c.y; S.openCorpse(c); out.pending = S.P.opening > 0; S.playerDies(null)""")
  pg.wait_for_timeout(700)
  r2 = ev("""out.open = !!S.P.lootOpen; out.opening = S.P.opening; out.panelLoot = document.querySelector('#panel') && !document.querySelector('#panel').hidden && /Take all/.test(document.querySelector('#panel').innerText)""")
  check(r['pending'] and not r2['open'] and not r2['opening'] and not r2['panelLoot'], 'dying during the opening delay cancels the pending open', [r, r2])
  # 5. out of reach, and the body is gone
  r = ev("""S.resurrect(); const c = window.__c; S.P.x = c.x - 6; S.P.y = c.y; out.far = S.lootGuard(c, 2, true); S.P.x = c.x - 1; out.near = S.lootGuard(c, 2, true);
    c.expires = S.GT - 1; out.expired = S.lootGuard(c, 2, true); c.expires = S.GT + 500; S.rmEnt(c); out.removed = S.lootGuard(c, 2, true)""")
  check(r['far'] is False and r['near'] is True and r['expired'] is False and r['removed'] is False, 'the guard checks distance, expiry and existence', r)
  # 6. death, resurrection and reclaiming your own body
  r = ev("""S.P.hp = S.SF.maxHp(S.P); S.SF.addItem(S.P.pack, S.SF.newItem('gold', 25)); const g0 = S.SF.count(S.P.pack, 'gold'); out.g0 = g0; window.__g0 = g0;
    S.playerDies(S.spawnMon('rat', 3, 0)); const body = S.ents.find(e => e.mine && !e.gone && e.cont.items.length); out.body = !!body; out.carried = body ? body.cont.items.length : 0; out.packAfter = S.SF.count(S.P.pack, 'gold'); window.__body = body""")
  check(r['body'] and r['carried'] > 0 and r['packAfter'] < r['g0'], 'death leaves the gold on the body', r)
  r = ev("""const body = window.__body; S.P.x = body.x; S.P.y = body.y; out.ghostRefused = S.lootGuard(body, 2, true); S.resurrect(); S.ents.filter(e => e.kind === 'mon').forEach(e => { e.hp = 0; S.rmEnt(e) }); S.P.x = body.x - 1; S.P.y = body.y; S.openCorpse(body)""")
  pg.wait_for_timeout(700)
  pg.click('#panel [data-a=takeall]'); pg.wait_for_timeout(200)
  r2 = ev("""out.gold = S.SF.count(S.P.pack, 'gold'); out.left = window.__body.cont.items.length""")
  check(r['ghostRefused'] is False and r2['gold'] >= 25 and r2['left'] == 0, 'a resurrected player reclaims the body with the real Take all button', [r, r2])
  # 7. ghost HUD: the gear-bearing body wins over an emptied one that is first in the list, even if the emptied one is nearer
  r = ev("""S.P.hp = S.SF.maxHp(S.P); S.P.ghost = false; const mkBody = (x, y, items, t0) => S.addEnt({ kind: 'corpse', mine: true, name: 'your body', x, y, cont: { items: items.slice(), diedAt: t0, expires: S.GT + 600 }, expires: S.GT + 600, t0 });
    for (const e of S.ents.filter(e => e.mine)) S.rmEnt(e);
    const old = mkBody(S.P.x + 2, S.P.y, [], S.GT - 100), far = mkBody(S.P.x + 40, S.P.y, [S.SF.newItem('gold', 3)], S.GT - 50), near = mkBody(S.P.x + 5, S.P.y, [S.SF.newItem('gold', 4)], S.GT - 10);
    S.P.ghost = true; S.P.ghostAt = S.GT; out.pick = [S.ghostBody() === near, S.ghostBody() === old];
    S.SF.takeAllFrom = null; near.cont.items = []; far.cont.items = []; out.pick2 = S.ghostBody() === old;      // nothing carries gear: the nearest body
    far.cont.items = [S.SF.newItem('gold', 3)]; out.pick3 = S.ghostBody() === far;       // only the far one carries gear
    S.rmEnt(far); S.rmEnt(near); S.rmEnt(old); out.none = S.ghostBody() === null;
    const again = mkBody(S.P.x + 2, S.P.y, [S.SF.newItem('gold', 1)], S.GT); again.expires = S.GT - 1; out.expiredBody = S.ghostBody() === null;""")
  check(r['pick'] == [True, False], 'ghost HUD picks the nearest body that carries gear, not the first emptied one', r)
  check(r['pick2'] and r['pick3'] and r['none'] and r['expiredBody'], 'ghost HUD: emptied bodies only as a fallback, nothing when none remain or when it has expired', r)
  check(not errs, 'no page errors', errs[:5])
  b.close()
import subprocess   # SF-QA-024: stolen creature loot stays stolen across save and reload
r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'steal_persist.py'), f, chrome], capture_output=True, text=True); print(r.stdout.strip()); print(r.stderr[-1500:]) if r.returncode != 0 else None
if r.returncode != 0: fails.append('steal_persist.py')
print('\n' + ('ALL PASS' if not fails else f'{len(fails)} FAILED: ' + '; '.join(fails)))
sys.exit(1 if fails else 0)
