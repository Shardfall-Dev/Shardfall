# The classic double-click on the world and in the backpack (owner, 2026-12-19: "double click to attack must work, double click to loot,
# double click to talk"): src/dblclick.js and src/equipment-ui.js, in the real built page, with real mouse double-clicks, offline and with a
# stand-in online session. Automated browser play only; nothing here is claimed about real devices.
# usage: python3 tests/keys-smoke/dblclick.py Shardfall_vX.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
PLACE = """([kind, type, dx, dy]) => { const S = __SF, P = S.P; let m = null;
  if (kind === 'npc') { m = S.addEnt({ kind: 'npc', role: type, name: 'Tamsin, ' + type, x: P.x + dx, y: P.y + dy, sect: P.sect }); }
  else { m = S.spawnMon(type, P.x + dx, P.y + dy); if (m) { m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect; } }
  if (!m) return null; for (const e of S.ents) if (e !== m && e !== P && !e.gone && Math.hypot(e.x - m.x, e.y - m.y) < 1.6) { e.x += 40; e.y += 40; }
  window.__e = m; const s = S.screenOf(m); return { x: s.x, y: s.y - (kind === 'corpse' ? 0 : 20) }; }"""
STATE = "() => { const S = __SF, P = S.P; return { sel: P.sel === window.__e, armed: !!P.armed, war: !!P.war, last: S.DC.last, dolls: document.querySelectorAll('.pdwin').length, mount: !!P.mount }; }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); ev = pg.evaluate
    pg.goto('file://' + f); pg.wait_for_timeout(500); ev('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev("o => __CC.quick(o)", {'name': 'Clicker', 'template': 'warrior'}); pg.wait_for_timeout(1000)
    ev("() => { __SF.closePanel(); const S = __SF; S.P.x += 0; for (let i = 0; i < 3; i++) S.update(.05); S.render && S.render(); }")
    def settle(): ev("() => { for (let i = 0; i < 4; i++) __SF.update(.02); __SF.render && __SF.render(); __SF.refreshHud(); }")
    def fresh(): ev("() => { const S = __SF, P = S.P; S.closePanel(); P.sel = null; P.armed = false; P.armT = null; S.setWar(false); S.DC.e = null; S.DC.last = ''; if (window.__e) { window.__e.gone = true; S.rmEnt && S.rmEnt(window.__e); } window.__e = null; }"); settle()
    # ---------- a single click still only selects ----------
    fresh(); at = ev(PLACE, ['mon', 'rat', 1.6, -1.6]); settle()
    check(at is not None, 'a rat is placed in view', at)
    pg.mouse.click(at['x'], at['y']); pg.wait_for_timeout(600); s = ev(STATE)
    check(s['sel'] and not s['armed'] and not s['war'], 'a single click on a creature selects it and nothing more', s)
    # ---------- double-click a hostile creature: Attack, from peace ----------
    fresh(); at = ev(PLACE, ['mon', 'rat', 1.6, -1.6]); settle()
    pg.mouse.dblclick(at['x'], at['y']); pg.wait_for_timeout(100); s = ev(STATE)
    check(s['sel'] and s['armed'] and s['war'] and s['last'] == 'attack', 'double-click on a rat in peace takes the combat stance and attacks it', s)
    pg.mouse.dblclick(at['x'], at['y']); pg.wait_for_timeout(100); s = ev(STATE)
    check(s['armed'], 'a second double-click on the creature you attack keeps the attack (never toggles it off)', s)
    # ---------- double-click a person in reach: talk ----------
    fresh(); at = ev(PLACE, ['npc', 'provisioner', 1.4, -1.4]); settle()
    n0 = ev("() => __SF.LOG ? __SF.LOG.length : 0")
    pg.mouse.dblclick(at['x'], at['y']); pg.wait_for_timeout(150); s = ev(STATE)
    check(s['sel'] and s['last'] == 'talk' and not s['armed'], 'double-click on a keeper beside you talks to them', s)
    # ---------- a person out of reach, in peace: the paper doll, as before ----------
    fresh(); at = ev(PLACE, ['npc', 'provisioner', 3.5, -3.5]); settle()
    pg.mouse.dblclick(at['x'], at['y']); pg.wait_for_timeout(150); s = ev(STATE)
    check(s['last'] == 'doll' and s['dolls'] >= 1 and not s['armed'], 'double-click on a person further away opens their paper doll', s)
    ev("() => document.querySelectorAll('.pdwin .x, .pdwin [data-x=close]').forEach(b => b.click())")
    # ---------- in war mode a person is attacked (an innocent asks first) ----------
    fresh(); at = ev(PLACE, ['npc', 'provisioner', 1.4, -1.4]); settle(); ev("() => __SF.setWar(true)")
    pg.mouse.dblclick(at['x'], at['y']); pg.wait_for_timeout(150); s = ev(STATE)
    check(s['last'] == 'attack' and (s['armed'] or ev("() => !!__SF.P.armConfirm || __SF.LOG.slice(-4).some(l => /Attack armed on Tamsin|is a crime/.test(l.t || l))")), 'in war mode double-click on a person goes through Attack (which asks first where the law says so)', s)
    # ---------- remains: loot ----------
    fresh(); at = ev(PLACE, ['mon', 'rat', 1.2, -1.2]); settle()
    ev("() => { const S = __SF, m = window.__e; S.killMon(m, S.P); }"); settle()
    c = ev("() => { const S = __SF, P = S.P; const c = S.ents.filter(e => e.kind === 'corpse' && !e.gone).sort((a, b) => S.dist(a, P) - S.dist(b, P))[0]; if (!c) return null; window.__e = c; const s = S.screenOf(c); return { x: s.x, y: s.y }; }")
    check(c is not None, 'the rat left remains', c)
    if c:
        ev("() => { __SF.closePanel(); __SF.DC.e = null; }"); pg.mouse.dblclick(c['x'], c['y']); pg.wait_for_timeout(150)
        ev("() => { for (let i = 0; i < 8; i++) __SF.update(.1); }")
        check(ev("() => __SF.DC.last") == 'loot' and ev("() => __SF.PANEL === 'loot'"), 'double-click on remains beside you opens them', [ev("() => __SF.DC.last"), ev("() => __SF.PANEL")])
        ev("() => __SF.closePanel()")
    # ---------- your own horse: ride ----------
    fresh(); at = ev(PLACE, ['mon', 'horse', 1.3, -1.3]); settle()
    ok = ev("() => { const S = __SF, P = S.P, m = window.__e; if (!m) return false; m.kind = 'pet'; m.order = 'follow'; m.loyal = 100; m.owner = P.charId || null; return true; }")
    check(ok, 'a horse of your own is placed')
    if ok:
        pg.mouse.dblclick(at['x'], at['y']); pg.wait_for_timeout(150); s = ev(STATE)
        check(s['last'] == '' and not s['armed'], 'a horse of your own is left to the mount double-click (one handler), never attacked', s)
        if ev("() => typeof __SF.rideDbl === 'function'"): check(s['mount'], 'double-click on your own horse mounts it (src/mounts.js rideDbl)', s)
        else: print('note the mount double-click arrives with the pets PR (rideDbl); not on this base yet')
        ev("() => __SF.rideDismount()"); settle()
    check(ev("() => __SF.dcWhat({ kind: 'pet', type: 'horse', foreign: true })") == '', 'someone else\'s horse in peace: nothing new on double-click')
    # ---------- the backpack: double-click uses food, potions and bandages ----------
    fresh(); ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('cookedmeat', 3)); }"); ev("() => __SF.openPanel('bag')"); pg.wait_for_timeout(300)
    uid = ev("() => { const it = __SF.P.pack.items.find(i => i.id === 'cookedmeat'); return it && it.uid; }")
    cell = pg.locator(f'#panel [data-drag="pack:{uid}"]')
    if uid and cell.count():
        before = ev("() => __SF.SF.count(__SF.P.pack, 'cookedmeat')")
        bb = cell.first.bounding_box(); pg.mouse.dblclick(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.wait_for_timeout(200)
        after = ev("() => __SF.SF.count(__SF.P.pack, 'cookedmeat')")
        check(after == before - 1 or 'full' in (ev("() => (__SF.LOG[__SF.LOG.length - 1] || {}).t || ''") or ''), 'double-click on food in the backpack eats one', [before, after])
    else: print('DBG3', ev("() => [__SF.PANEL, document.querySelectorAll('[data-drag]').length, [...document.querySelectorAll('[data-drag]')].slice(0,3).map(e => e.dataset.drag + ' ' + e.closest('[id]').id)]")); check(False, 'an cookedmeat is in the backpack view', uid)
    ev("() => __SF.closePanel()")
    check(not errs, 'no page errors (offline)', errs[:3])
    # ---------- online stand-in: the server's own commands ----------
    ev("""() => { const S = __SF; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      const o = { L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map(), nid: 1 }; window.__onw = o; S.owStdOnw(o); document.body.classList.add('online', 'online-items'); }""")
    ev("""() => { const S = __SF, P = S.P; const m = { kind: 'mon', type: 'rat', name: 'a rat', nid: 77, online: true, hp: 5, hpMax: 5, x: P.x + 1.6, y: P.y - 1.6, sect: P.sect }; S.ents.push(m); window.__e = m; window.__onw.remotes.set(77, m); }""")
    ev("() => { window.__sent.length = 0; __SF.P.sel = null; __SF.P.armed = false; __SF.P.war = false; __SF.DC.e = null; }")
    on_what = ev("() => { const S = __SF, e = window.__e; return S.dcWhat(e); }")
    check(on_what == 'attack', 'online: a creature is attacked on double-click', on_what)
    ev("() => { const S = __SF, e = window.__e; S.P.sel = e; }")
    ev("() => { window.__SF.dcRun(window.__e); }")
    sent = [m['type'] for m in ev("() => window.__sent")]
    check(ev("() => __SF.P.war") and 'target' in sent and ev("() => __SF.P.armed"), 'online: the double-click asks the server through the ordinary attack (war mode on)', sent)
    check(ev("() => __SF.dcWhat({ kind: 'remote', name: 'Ann' })") == 'attack', 'online: in war mode another player is attacked (the PvP law asks first)')
    ev("() => { __SF.P.war = false; }")
    check(ev("() => __SF.dcWhat({ kind: 'remote', name: 'Ann' })") == 'doll', 'online: in peace another player\'s paper doll opens')
    # ---------- another player's horse: says whose it is, by double-click and by the Ride key; in war mode it stays an attack ----------
    r = ev("""() => { const S = __SF, P = S.P, said = f => { const n = S.LOG.length, v = f(); return [v === undefined ? null : v, S.LOG.slice(n).map(l => l.t).join(' | ')]; };
      const h = { kind: 'mon', type: 'horse', name: "Dorna's horse", nid: 78, ownedBy: 'char-dorna', online: true, hp: 30, max: 30, x: P.x + 1, y: P.y, sect: P.sect }, d = { kind: 'remote', name: 'Dorna', characterId: 'char-dorna', nid: 79, online: true, x: P.x + 2, y: P.y };
      window.__onw.remotes.set(79, d); window.__sent.length = 0; P.mount = null; P.war = false;
      const dbl = said(() => S.rideDbl(h)); P.sel = h; const key = said(() => S.rideToggle()); P.war = true; const war = said(() => S.rideDbl(h));
      window.__onw.remotes.delete(79); P.war = false; const gone = said(() => S.rideDbl(h)); P.sel = null; return { dbl, key, war, gone, sent: window.__sent.length }; }""")
    check(r['dbl'][0] is True and 'belongs to Dorna' in r['dbl'][1] and 'Trade' in r['dbl'][1] and r['sent'] == 0, "double-click on another player's horse says whose it is", r)
    check('belongs to Dorna' in r['key'][1] and 'You have no horse' not in r['key'][1], "the Ride key on another player's horse says the same", r)
    check(r['war'] == [False, ''] and 'belongs to someone else' in r['gone'][1], 'war mode leaves it to the attack; an owner out of sight is not named', r)
    ev("() => { document.body.classList.remove('online', 'online-items'); __SF.owStdOnw(null); const S = __SF; S.ents.splice(S.ents.indexOf(window.__e), 1); }")
    check(not errs, 'no page errors', errs[:3])
    ctx.close(); b.close()
print('\n' + ('ALL PASS' if not fails else f'{len(fails)} FAIL'))
sys.exit(1 if fails else 0)
