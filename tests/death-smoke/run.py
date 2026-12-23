# Death and resurrection (QA Batch 02 stage 3, B02-004 and B02-013) in the real game (Playwright + Chrome):
#   python3 tests/death-smoke/run.py Shardfall_v0.131.html [/path/to/chrome]
# Every shrine, every way back: the real "Return to shrine" button, the interact key beside a shrine, a healer or a guard.
# The landing spot must be open ground, off the shrine stone, within the shrine's reach and free of creatures and townsfolk
# (a creature or NPC standing on the preferred spot moves the landing, never overlaps it). The wake-up message tells the truth:
# body with belongings, body already emptied, body crumbled, or a protected road where nothing was left on a body.
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
if not os.path.exists(chrome) and os.path.exists('/opt/pw-browsers/chromium'): chrome = '/opt/pw-browsers/chromium'
fails = []
def check(c, msg, extra=None):
  print(('PASS ' if c else 'FAIL ') + msg + ('' if c or extra is None else '  ' + json.dumps(extra)[:700]))
  if not c: fails.append(msg)
with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
  pg.on('pageerror', lambda e: errs.append(str(e)))
  pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
  pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'}); pg.wait_for_timeout(1500)
  ev = lambda body: pg.evaluate('() => { const S = __SF, out = {}; ' + body + '; return out; }')
  HELP = """const P = S.P, last = () => S.LOG[S.LOG.length - 1].t, spot = () => ({ stand: S.canStand(P, P.x, P.y),
      occ: S.ents.some(e => e !== P && !e.gone && !e.dead && ['mon', 'pet', 'npc', 'ally'].includes(e.kind) && Math.hypot(e.x - P.x, e.y - P.y) < .55) });
    const die = (s, dx, dy) => { P.ghost = false; P.hp = 50; P.bound = s.id; P.x = s.x + .5 + dx; P.y = s.y + .5 + dy; S.playerDies(null); };"""
  shr = ev("out.n = S.SHRINES.map(s => s.id)")['n']
  check(len(shr) >= 8, 'the realm has shrines to test', shr)
  # 1. every shrine, the real Return button, quiet ground
  for sid in shr:
    r = ev(HELP + """const s = S.SHRINES.find(z => z.id === '%s'); die(s, 0, 3); P.ghostAt = S.GT - 20; S.refreshHud && S.refreshHud(); out.shown = !!document.querySelector('[data-a=ghostret]')""" % sid)
    r = ev(HELP + """document.querySelector('[data-a=ghostret]').click(); const s = S.SHRINES.find(z => z.id === '%s'); const d = Math.hypot(P.x - s.x - .5, P.y - s.y - .5); Object.assign(out, spot(), { alive: !P.ghost, d });""" % sid)
    check(r['alive'] and r['stand'] and not r['occ'] and 1 <= r['d'] <= 2.5, f'{sid}: Return to shrine lands on a free standable spot in reach', r)
  # 2. a creature on the preferred landing spot: the player lands beside it, never on it
  for sid in shr:
    r = ev(HELP + """const s = S.SHRINES.find(z => z.id === '%s'); die(s, 0, 3); P.ghostAt = S.GT - 20;
      const m = S.spawnMon('rat', 1, 0); m.x = s.x + .5; m.y = s.y + 1.7; m.hp = 99; S.refreshHud && S.refreshHud();""" % sid)
    r = ev(HELP + """document.querySelector('[data-a=ghostret]').click(); const s = S.SHRINES.find(z => z.id === '%s'); const d = Math.hypot(P.x - s.x - .5, P.y - s.y - .5); Object.assign(out, spot(), { alive: !P.ghost, d, x: P.x, y: P.y }); S.ents.filter(e => e.kind === 'mon' && Math.hypot(e.x - s.x - .5, e.y - s.y - 1.7) < .1).forEach(e => S.rmEnt(e));""" % sid)
    check(r['alive'] and r['stand'] and not r['occ'] and 1 <= r['d'] <= 2.5, f'{sid}: a creature on the landing spot moves the landing', r)
  # 3. interact key beside the shrine, and beside a healer standing right on the ghost
  r = ev(HELP + """const s = S.SHRINES.find(z => z.id === 'abeerdoom'); die(s, 0, 1.5); S.interact(); Object.assign(out, spot(), { alive: !P.ghost, msg: last() })""")
  check(r['alive'] and r['stand'] and not r['occ'], 'interact beside a shrine restores to a free spot', r)
  r = ev(HELP + """const h = S.ents.find(e => e.kind === 'npc' && e.role === 'healer'); out.has = !!h; if (h) { const s = S.SHRINES.find(z => z.id === 'abeerdoom'); die(s, 0, 3); P.x = h.x; P.y = h.y; S.interact(); Object.assign(out, spot(), { alive: !P.ghost }); }""")
  check(not r['has'] or (r['alive'] and r['stand'] and not r['occ']), 'a healer standing on the ghost: restored beside, not inside, the healer', r)
  r = ev(HELP + """const g = S.ents.find(e => e.kind === 'npc' && e.role === 'guard'); out.has = !!g; if (g) { const s = S.SHRINES.find(z => z.id === 'abeerdoom'); die(s, 0, 3); P.x = g.x; P.y = g.y; S.talk(g); Object.assign(out, spot(), { alive: !P.ghost }); }""")
  check(not r['has'] or (r['alive'] and r['stand'] and not r['occ']), 'a guard standing on the ghost: restored beside the guard', r)
  # 4. messages (earlier bodies cleared so each case sees only its own)
  ev("S.ents.filter(e => e.mine && e.kind === 'corpse').forEach(e => S.rmEnt(e))")
  r = ev(HELP + """const s = S.SHRINES.find(z => z.id === 'abeerdoom'); let pr = null; for (let dy = -40; dy <= 40 && !pr; dy++) for (let dx = -40; dx <= 40 && !pr; dx++) { const x = s.x + .5 + dx, y = s.y + .5 + dy; if (S.protAt(x, y) && S.canStand(P, x, y)) pr = [dx, dy]; } out.pr = pr; const c0 = S.ents.filter(e => e.kind === 'corpse').length; die(s, pr[0], pr[1]); out.corpses = S.ents.filter(e => e.kind === 'corpse').length - c0; out.safeDeath = !!P.deathSafe; P.ghostAt = S.GT - 20; S.resurrect({ x: s.x + .5, y: s.y + .5 }); out.msg = last();""")
  check(r['safeDeath'] and r['corpses'] == 0 and 'kept your belongings' in r['msg'] and 'still holds' not in r['msg'], 'protected road death: the message says nothing was left on a body', r)
  r = ev(HELP + """let best = null; for (let rr = 4; rr < 160 && !best; rr += 2) for (let a = 0; a < 16 && !best; a++) { const x = Math.floor(P.x + Math.cos(a * Math.PI / 8) * rr) + .5, y = Math.floor(P.y + Math.sin(a * Math.PI / 8) * rr) + .5; if (!S.protAt(x, y) && S.canStand(P, x, y)) best = [x, y]; }
    out.spot = best; P.ghost = false; P.hp = 50; P.x = best[0]; P.y = best[1]; S.SF.addItem(P.pack, S.SF.newItem('gold', 30)); S.playerDies(null);
    out.corpse = S.ents.filter(e => e.mine && e.kind === 'corpse').length; out.safe = !!P.deathSafe; window.__body = S.ents.filter(e => e.mine && e.kind === 'corpse').pop(); out.items = window.__body.cont.items.length;
    P.ghostAt = S.GT - 20; const s = S.SHRINES.find(z => z.id === P.bound); S.resurrect({ x: s.x + .5, y: s.y + .5 }); out.msg = last();""")
  check(r['corpse'] == 1 and not r['safe'] and r['items'] > 0 and 'body still holds your belongings' in r['msg'], 'open ground death with a loaded body: the message says the body holds your belongings', r)
  # the body emptied before the wake-up: say so
  r = ev(HELP + """const body = window.__body; P.x = body.x; P.y = body.y; P.ghost = false; P.hp = 50;
    body.cont.items.length = 0; P.ghost = true; P.ghostAt = S.GT - 20; S.resurrect(); out.msg = last();""")
  check('already empty' in r['msg'] and 'still holds' not in r['msg'], 'an emptied body: the message says the body is already empty', r)
  # the body crumbled before the wake-up
  r = ev(HELP + """const body = window.__body; body.cont.items.push(S.SF.newItem('gold', 5)); body.expires = S.GT - 1; P.ghost = true; P.ghostAt = S.GT - 20; S.resurrect(); out.msg = last();""")
  check('crumbled' in r['msg'] and 'still holds' not in r['msg'], 'a crumbled body: the message says whatever it held is gone', r)
  # gear back on after death: the real Take and Take all buttons on your own body, through a save and a reload
  r = ev(HELP + """S.ents.filter(e => e.mine && e.kind === 'corpse').forEach(e => S.rmEnt(e)); const at = [P.x, P.y]; P.ghost = false; P.hp = 50; P.str = 60;
    for (const id of ['chain_tunic', 'leather_cap', 'metal_shield', 'sword']) { const it = S.SF.newItem(id, 1); P.pack.items.push(it); S.SF.EQ.equipItem(P, { uid: it.uid }); }
    window.__wore = Object.fromEntries(Object.entries(P.equip).filter(([s, i]) => i && S.SF.ITEMS[i.id].trade).map(([s, i]) => [s, i.uid])); out.n = Object.keys(window.__wore).length;
    S.playerDies(null); out.naked = Object.keys(window.__wore).filter(s => P.equip[s] && P.equip[s].uid === window.__wore[s]).length; out.worn = !!(S.ents.find(e => e.mine).cont.worn);
    P.ghostAt = S.GT - 20; S.resurrect(); S.save();""")
  check(r['n'] >= 4 and r['naked'] == 0 and r['worn'], 'death strips the worn gear and the body remembers it', r)
  NOW = """const on = Object.fromEntries(Object.entries(P.equip).filter(([s, i]) => i).map(([s, i]) => [s, i.uid])); out.back = Object.keys(window.__wore).filter(s => on[s] === window.__wore[s]).length; out.head = on.head === window.__wore.head; out.msg = last(); out.audit = S.SF.EQ.audit(P, S.ents.filter(e => e.mine).map(e => e.cont)).ok;"""
  wore = pg.evaluate('window.__wore'); pg.reload(); pg.wait_for_timeout(700)
  pg.click('[data-c=cont]')
  pg.wait_for_timeout(1200); pg.evaluate('w => { window.__wore = w; }', wore)
  r = ev(HELP + """const b = S.ents.find(e => e.mine && e.kind === 'corpse'); out.body = !!b; out.worn = b && b.cont.worn; if (b) { P.x = b.x; P.y = b.y; P.hp = 50; P.lootOpen = b; S.openPanel('loot'); }""")
  check(r['body'] and r['worn'] == wore, 'the body still remembers it after a reload', r)
  r = ev(HELP + "document.querySelector('[data-a=take][data-u=\"' + window.__wore.head + '\"]').click(); " + NOW)
  check(r['head'] and r['back'] == 1 and 'back on' in r['msg'], 'Take on one worn piece puts it straight back on', r)
  r = ev(HELP + "document.querySelector('[data-a=takeall]').click(); " + NOW)
  check(r['back'] == len(wore) and 'back on' in r['msg'] and r['audit'], 'Take all puts the rest back on; nothing is doubled', r)
  # the flag survives a save while a ghost
  r = ev(HELP + """const s = S.SHRINES.find(z => z.id === 'abeerdoom'); die(s, 0, 3); S.save(); out.saved = JSON.parse(localStorage.getItem('shardfall.save.v1')).char.deathSafe""")
  check(r['saved'] is True, 'the protected-death flag is saved while a ghost', r)
  # 5. a ghost can take a dungeon stair (QA #506 section H): the server's movement (shared/movement.js) lets a ghost walk any stair, so the
  #    offline game must too. worldTick (stairs, snares) used to be skipped for ghosts, so a ghost stood on a Hollowdeep stair and never left.
  r = ev(HELP + """const K = S.HD.stairs, zoneOf = () => { const L = S.levelOf(Math.floor(P.x), Math.floor(P.y)); return L ? L.zone : 'surface'; }, out0 = [];
    P.ghost = false; P.hp = 50; P.x = K.u3[0] + .5; P.y = K.u3[1] + 2.5; S.playerDies(null); out.ghost = P.ghost;
    for (const [name, st, want] of [['u3', K.u3, 'hd2'], ['u2', K.u2, 'hd1'], ['e1', K.e1, 'surface']]) { P.x = st[0] + .5; P.y = st[1] + .5; P.stairCd = 0; S.update(.05); out[name] = [zoneOf(), want, P.ghost]; }""")
  check(r['ghost'] and all(r[k][0] == r[k][1] and r[k][2] for k in ('u3', 'u2', 'e1')), 'a ghost takes the stairs out of Hollowdeep (level 3 to 2 to 1 to the surface) and is still a ghost', r)
  check(not errs, 'no page errors', errs[:3])
  b.close()
print('FAILED: ' + ', '.join(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
