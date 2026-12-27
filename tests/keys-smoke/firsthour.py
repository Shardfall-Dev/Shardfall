# What a first beta tester's hour on a phone tripped over (playtest 2026-12-24), one check for each fix. Emulated touch in Chromium,
# never a real phone. The online parts use a stand-in session (no server; commands are captured).
#   - sign-up: a refused form keeps the ticked box and says why right above the field to mend, on the screen
#   - a second finger taps the world and the buttons while the first one walks, and lifting the first stops the walk
#   - the golden arrow and its words keep off the HUD and off your own name; a speech bubble is never mixed up with the message lines
#   - the quest step you are on and the Greenhand note can be read on parchment
#   - messages show over an open window; the slot chooser and the bar settings fit the screen; a ghost sees itself
#   - a target's name is readable upright beside Trade, and its opened card is not under the target strip
#   - Interact: a guard beside you answers, a bare body says so, and after dealing with a smith the anvil comes before his shop
#   - a keeper's last words stay up after a hand-in; a returning newcomer is pointed at the suggested giver again
# and the six follow-ups (2026-12-24): one row of slots on every sideways phone, "Bandage other" told from "Bandage self", the bank's own things
#   above work that is still locked, a quest's skill in words, a line for a purchase, and a second tap on a window button shuts the window
# usage: python3 tests/keys-smoke/firsthour.py Shardfall_vX.html [/path/to/chrome]
import sys, os, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:500]})'))
    if not ok: fails.append(msg)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.dirname(f))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/{os.path.basename(f)}'
SIDE, UP = (750, 342), (390, 664)   # an iPhone 13 in Safari, sideways and upright
ONLINE = """() => { const S = __SF; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
  window.__onw = { L: { ws, status: 'connected' }, nid: 1, combat: true, items: true, magic: true, gather: true, craft: true, economy: true, tradeOn: true, remotes: new Map(), ctx: SF_MOVEMENT.ctxFor(SF, S.P), ps: { x: S.P.x, y: S.P.y, stam: S.P.stam, sect: 0, t: 0, lastDrain: -99, sc: 0 }, world: SF_COLLISION.makeWorld(onWorldSource()), seq: 1, hbTick: 0, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }; S.owStdOnw(window.__onw);
  setInterval(() => { window.__onw.pending.length = 0; }, 20); }"""
RECT = "s => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return r.width ? [r.left, r.top, r.right, r.bottom] : null; }"
def hit(a, b): return bool(a and b and a[0] < b[2] - 1 and b[0] < a[2] - 1 and a[1] < b[3] - 1 and b[1] < a[3] - 1)
CONTRAST = """s => { const e = document.querySelector(s); if (!e) return null; const L = c => { const v = c.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const a = L(getComputedStyle(e).color.match(/[\\d.]+/g).slice(0, 3).map(Number)), b = L([240, 225, 188]); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }"""   # against the parchment page (#f0e1bc)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    def boot(size, o=None):
        ctx = b.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=True, is_mobile=True, device_scale_factor=1); pg = ctx.new_page(); pg.set_default_timeout(8000)
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(URL); pg.wait_for_timeout(500)
        if o: pg.evaluate("o => __CC.quick(o)", o); pg.wait_for_timeout(1300); pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur(); const r = document.querySelector('#rot:not([hidden]) [data-a=rotok]'); if (r) r.click(); }"); pg.wait_for_timeout(150); pg.evaluate("() => { document.querySelector('#log').textContent = ''; window.__row = (id, o) => { const g = __SF.P.quest.guild || (__SF.P.quest.guild = {}); return g[id] = o; }; }")
        return ctx, pg

    # ---------- signing up ----------
    ctx, pg = boot(UP)
    cfg = {'online': True, 'protocol': 8, 'providers': {'emailPassword': True, 'google': False, 'apple': False, 'discord': False, 'authReachable': True}, 'serverAuthoritative': False, 'onlineOnly': False, 'notice': 'Test', 'beta': {'open': True, 'code': False}, 'captcha': None}
    ctx.route('**/api/**', lambda r: r.fulfill(status=200 if r.request.url.endswith('/config') else 401, content_type='application/json', body=json.dumps(cfg if r.request.url.endswith('/config') else {'error': 'signed_out'})))
    pg.reload(); pg.wait_for_timeout(600); pg.locator('[data-c=online]').first.click(); pg.get_by_role('button', name='Create an account').click(); pg.wait_for_timeout(300)
    check(pg.locator('#ccin form input:not([type=checkbox]):visible').count() == 2, 'sign-up asks for an email and one password'); pg.locator('input[type=email]:visible').fill('tess@example.com'); pg.locator('input[type=password]:visible').fill('short')
    pg.locator('input[type=checkbox]:visible').first.check(); pg.locator('button[type=submit]:visible', has_text='Create').first.click(); pg.wait_for_timeout(500)
    r = pg.evaluate("() => { const e = document.querySelector('#ccin .onerr'), i = document.querySelector('#ccin input[type=password]'); if (!e || !i) return null; const a = e.getBoundingClientRect(), q = i.getBoundingClientRect(); return { t: e.textContent, top: a.top, bottom: a.bottom, field: q.top, h: innerHeight, box: document.querySelector('#ccin input[type=checkbox]').checked, focus: document.activeElement === i }; }")
    check(r and r['box'], 'sign-up refused: the ticked box stays ticked', r)
    check(r and 0 <= r['top'] and r['bottom'] <= r['h'] and 0 <= r['field'] - r['bottom'] < 60, 'sign-up refused: the reason stands right above the field to mend, on the screen', r)
    ctx.close()

    # ---------- the realm's own page (served in pieces): online first, a stranger to sign-up ----------
    ctx = b.new_context(viewport={'width': UP[0], 'height': UP[1]}, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.set_default_timeout(8000); pg.on('pageerror', lambda e: errs.append(str(e)))
    ctx.route('**/api/**', lambda r: r.fulfill(status=200 if r.request.url.endswith('/config') else 401, content_type='application/json', body=json.dumps(cfg if r.request.url.endswith('/config') else {'error': 'signed_out'})))
    pg.goto(URL); pg.wait_for_timeout(400); r = pg.evaluate("() => document.querySelector('.ccmenu .pri').dataset.c"); check(r == 'new', 'the offline page keeps offline first', r)
    pg.add_init_script("window.SF_PACK = { figures: {} }"); pg.reload(); pg.wait_for_selector('[data-c=online]')
    r = pg.evaluate("() => [...document.querySelectorAll('.ccmenu button')].map(e => [e.dataset.c, e.classList.contains('pri')])"); check(r[0] == ['online', True] and r[1] == ['new', False], 'the realm page puts Play first', r)
    check(pg.locator('.ccmodes button:visible').count() == 1 and not pg.locator('[data-c=new]').is_visible() and not pg.locator('[data-c=gm]').is_visible(), 'one Play button; offline play and the Game Master sign-in are out of sight')
    pg.tap('[data-c=online]'); pg.wait_for_selector('form[data-f]'); r = pg.evaluate("() => document.querySelector('form[data-f]').dataset.f"); check(r == 'register', 'a stranger lands on Create an account', r)
    pg.get_by_role('button', name='I already have an account').tap(); r = pg.evaluate("() => document.querySelector('form[data-f]').dataset.f"); check(r == 'signin', 'and one tap leads to Sign in', r); ctx.close()

    # ---------- the first minute: rats come at a newcomer on the square, and pay ----------
    ctx, pg = boot(UP, {'name': 'Tess', 'template': 'swordsman', 'town': 'abeerdoom', 'greenhand': True}); ev = pg.evaluate
    r = ev("() => [__SF.questObjective().t, __SF.P.hp]"); check('market rats' in r[0], 'a newcomer\'s first errand is the rats', r)
    pg.wait_for_function("() => { const S = __SF; return S.ents.some(e => e.quest === 'market' && e.target === S.P && Math.hypot(e.x - S.P.x, e.y - S.P.y) < 2.5); }", timeout=30000); check(True, 'they come by themselves')
    r = ev("""() => { const S = __SF, P = S.P, R = S.ents.filter(e => e.quest === 'market'); P.hp = 12; for (let i = 0; i < 20; i++) S.monStrike && S.monStrike(R[0], P); return [R.length, P.hp]; }"""); check(r[0] == 3 and r[1] >= 12, 'three of them, and they cannot kill', r)
    g0 = ev("() => __SF.SF.count(__SF.P.pack, 'gold')"); pg.tap('#b-atk'); pg.wait_for_timeout(300)
    for _ in range(110):
        r = ev("() => { const S = __SF, q = S.P.quest.guild.RM1; if (!S.P.armed && q.s === 'active') document.querySelector('#b-atk').click(); return q.s; }")
        if r == 'done': break
        pg.wait_for_timeout(500)
    r = ev("() => [__SF.P.quest.guild.RM1.s, __SF.SF.count(__SF.P.pack, 'gold'), __SF.P.pack.items.some(i => i.id === 'leather_cap' && i.starter), __SF.questObjective().t]")
    check(r[0] == 'done' and r[1] == g0 + 15 and r[2] and 'big rat' in r[3], 'three swings later: 15 gold, a leather cap, and one more, a big one', [r, g0])
    r = ev("() => { const S = __SF, m = S.ents.find(e => e.name === 'big grey rat'); return m ? [Math.hypot(m.x - S.P.x, m.y - S.P.y), S.questObjective().at === m] : null; }"); check(r is None or r[0] < 30, 'it waits up the lane, near by', r)
    for _ in range(110):
        r = ev("() => { const S = __SF, P = S.P, q = P.quest.guild.RM2, m = S.ents.find(e => e.name === 'big grey rat' && !e.dead && !e.gone); if (m && Math.hypot(m.x - P.x, m.y - P.y) > 2) { P.x = m.x + 1; P.y = m.y; } if (!P.armed && q.s === 'active') document.querySelector('#b-atk').click(); return q.s; }")
        if r == 'done': break
        pg.wait_for_timeout(500)
    r = ev("() => [__SF.P.quest.guild.RM2.s, __SF.P.pack.items.some(i => i.id === 'leather_gloves' && i.starter), __SF.questObjective().t]"); check(r[0] == 'done' and r[1] and 'Lord Scottish' in r[2], 'then gloves, and on to the king', r)
    # the golden arrow never goes out on the way there: over the goal once it is in view, on the edge of the view before
    r = ev("""async () => { const S = __SF, P = S.P, out = []; for (const [x, y] of [[414, 1048], [414, 1030], [406, 1007], [395.8, 992], [388, 996], [384.8, 995], [371, 988], [334, 973], [316.5, 968.5], [314, 964.4], [313.8, 957]]) { P.x = x; P.y = y; S.ARW.last = null; await new Promise(r => setTimeout(r, 900)); out.push([x, y, S.ARW.last && S.ARW.last.t]); } return out; }"""); check(all(e[2] for e in r), 'the arrow shows all the way to the king', r)
    check('drawbridge' in (r[5][2] or ''), 'beside the drawbridge it leads to the bridge, not into the moat', r[5])
    r = ev("""() => { const S = __SF, n = S.ents.find(e => e.kind === 'npc' && (e.name || '').startsWith('Sergeant-at-arms Roderic Hale')); S.P.x = n.x + 1; S.P.y = n.y; S.P.talkTo = n; S.openPanel('trainer', 'work'); const open = !document.querySelector('#panel').hidden;
      const b = document.querySelector('#panel [data-a=gqacc][data-q=BW1]'); if (b) b.click(); return [open, !!b, S.P.quest.guild.BW1 && S.P.quest.guild.BW1.s, document.querySelector('#panel').hidden]; }"""); check(r == [True, True, 'active', True], "Hale's window goes once his work is taken: the yard is outside", r); ctx.close()

    # ---------- a phone held sideways ----------
    ctx, pg = boot(SIDE, {'name': 'Tess', 'template': 'swordsman', 'town': 'abeerdoom'}); ev = pg.evaluate; cdp = ctx.new_cdp_session(pg)
    def touch(kind, *pts): cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for x, y, i in pts]})
    ev("() => { const S = __SF, P = S.P; for (const e of S.ents) if (e.kind === 'mon') e.gone = true; const m = S.spawnMon('troll', 2, -2); m.x = P.x + 2; m.y = P.y - 2; m.pacified = 1e12; m.speed = 0; window.__m = m; }"); pg.wait_for_timeout(250)
    a = ev("() => [__SF.P.x, __SF.P.y]"); touch('touchStart', (110, 185, 1)); touch('touchMove', (110, 215, 1)); pg.wait_for_timeout(250)
    q = ev("() => { const m = __m, P = __SF.P; m.gone = false; window.__out = new Set(); const by = () => { m.x = P.x - .5; m.y = P.y - 3; for (const e of __SF.ents) if (e !== P && e !== m && !e.hidden && Math.hypot(e.x - m.x, e.y - m.y) < 4) { e.hidden = true; __out.add(e); } }; by(); window.__by = setInterval(by, 4); addEventListener('pointerup', by, { capture: true, once: true });   /* it keeps pace, so the finger lands where it was aimed, and is put right as the finger lifts (on a busy machine a frame comes between two ticks and it lags 20 px); townsfolk walking by are out of the tap's way (beside one, the game rightly asks which of the two you meant) */ __SF.P.sel = null; const s = __SF.screenOf(m); return [s.x, s.y - 34]; }")
    touch('touchStart', (110, 215, 1), (q[0], q[1], 2)); touch('touchEnd', (q[0], q[1], 2)); pg.wait_for_timeout(120); mid = ev("() => [__SF.P.x, __SF.P.y, !!(__SF.P.sel && __SF.P.sel === __m), __SF.P.sel && __SF.P.sel.name, document.querySelector('#panel').hidden]"); ev("() => { clearInterval(__by); for (const e of __out) e.hidden = false; }")
    check(mid[2], 'a second finger on a creature selects it while the first walks', mid)
    r = ev(RECT, '#b-war'); w = ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, 2); touch('touchStart', (110, 215, 1), w); touch('touchEnd', w); pg.wait_for_timeout(250); c = ev("() => [__SF.P.x, __SF.P.y, __SF.P.war]")
    check(c[2] is True, 'a second finger on Peace goes to war while the first walks', c); check(abs(c[0] - mid[0]) + abs(c[1] - mid[1]) > .2, 'and the walk goes on', [a, mid, c])
    touch('touchEnd', (110, 215, 1)); pg.wait_for_timeout(200); d = ev("() => [__SF.P.x, __SF.P.y]"); pg.wait_for_timeout(300); e = ev("() => [__SF.P.x, __SF.P.y]")
    check(abs(d[0] - e[0]) + abs(d[1] - e[1]) < .05, 'lifting the first finger stops the walk', [d, e]); ev("() => { __SF.setWar && __SF.setWar(false); __SF.P.war = false; __SF.P.sel = null; __m.gone = true; }")

    ARROW = """([dx, dy]) => { const S = __SF, P = S.P, x = P.x, y = P.y, o = S.questObjective(); const g = o.way || o.at; P.x = g.x + dx; P.y = g.y + dy; S.ARW.at = -1e9; S.ARW.last = null; S.refreshHud && S.refreshHud(); S.render(); const L = S.ARW.last, z = S.playerKeepOut(); const hud = S.ARW.r.map(r => [r.left, r.top, r.right, r.bottom]); P.x = x; P.y = y;
        return L && { head: [L.head[0] - 14, L.head[1] - 14, L.head[0] + 14, L.head[1] + 14], text: L.text, hud, me: [z.left - 30, z.top - 16, z.right + 30, z.top + 2], w: innerWidth, h: innerHeight }; }"""
    def arrows(pg, tag):
        bad, own, n = [], [], 0
        for v in [(40, 0), (28, 28), (0, 40), (-28, 28), (-40, 0), (-28, -28), (0, -40), (28, -28), (36, 15), (15, 36), (-36, 15), (15, -36)]:
            r = pg.evaluate(ARROW, list(v))
            if not r: continue
            n += 1
            for k in ('head', 'text'):
                if any(hit(r[k], h) for h in r['hud']) or r[k][0] < 0 or r[k][1] < 0 or r[k][2] > r['w'] or r[k][3] > r['h']: bad.append([v, k, r[k]])
            if hit(r['text'], r['me']): own.append([v, r['text'], r['me']])
        check(n >= 10 and not bad, f'{tag}: the golden arrow and its words are clear of the HUD from every side', [n, bad]); check(not own, f'{tag}: and off your own name', own)
    arrows(pg, 'sideways')

    r = ev("""async () => { const S = __SF, P = S.P, out = []; const n = S.addEnt({ kind: 'npc', role: 'x', name: 'Osric Vane', x: P.x - 1, y: P.y - 3, sect: 0 }); for (let i = 0; i < 5; i++) S.log('The town crier has a good deal to say about the feast this evening ' + i);
        for (const dy of [-5, -4, -3, -2]) { n.x = P.x + dy * .5; n.y = P.y + dy; n.say = { t: 'Good evening to you, traveller. The road north is watched tonight, so keep to the lamps.', until: S.GT + 9 }; S.SPQ.box = null; for (let k = 0; k < 4; k++) { S.render(); await new Promise(r => setTimeout(r, 60)); }
          const b = S.SPQ.box, L = S.logRects(); out.push({ b, over: !!b && L.some(r => b[0] < r.right && b[2] > r.left && b[1] < r.bottom && b[3] > r.top), hush: S.SPQ.hush, op: +getComputedStyle(document.querySelector('#log')).opacity }); } n.gone = true; return out; }""")
    check(all(q['b'] for q in r) and all(not q['over'] or q['hush'] for q in r), 'a speech bubble stands clear of the message lines, or they fade while it speaks', r)

    ev("() => { __SF.log('Unseen'); }"); check(ev("() => ![...document.querySelectorAll('#wnote>div')].some(e => e.textContent === 'Unseen')"), 'with no window open a message is only in the log')
    ev("() => { __SF.P.greenhand = { s: 60 }; __SF.openPanel('skills'); __SF.log('You fail and lose 1 iron bar.', '#ffb070'); }"); pg.wait_for_timeout(100)
    r = ev("() => { const e = document.querySelector('#wnote>div:last-child'); if (!e) return null; const q = e.getBoundingClientRect(), t = document.elementFromPoint(q.left + 4, q.top + 4); return { t: e.textContent, in: q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth, z: +getComputedStyle(e.parentElement).zIndex > +getComputedStyle(document.querySelector('#panel')).zIndex, tap: !!(t && t.closest('#wnote')) }; }")
    check(r and r['t'].startswith('You fail') and r['in'] and r['z'] and not r['tap'], 'a message shows over an open window, on the screen, and takes no tap', r)
    pg.wait_for_timeout(150); r = ev(CONTRAST, '#panel .note.gh'); check(r and r >= 4.5, 'the Greenhand note can be read on parchment', r)
    ev("() => __SF.closePanel()")

    ev("() => { document.querySelectorAll('#abar .abs')[5].click(); }"); pg.wait_for_timeout(250); r = ev(RECT, '#abmenu'); check(r and r[1] >= 0 and r[3] <= SIDE[1], 'sideways: the slot chooser is on the screen, title and all', r)
    ev("() => { const c = [...document.querySelectorAll('#abmenu button')].find(b => b.textContent === 'Close'); c && c.click(); document.querySelector('#abar .cfg').click(); }"); pg.wait_for_timeout(250)
    r = ev("() => { const m = document.querySelector('#abmenu'); if (!m) return null; const q = m.getBoundingClientRect(), last = m.lastElementChild.getBoundingClientRect(); return { top: q.top, bottom: q.bottom, h: innerHeight, inside: last.bottom <= q.bottom + 1 || (m.scrollHeight > m.clientHeight && getComputedStyle(m).overflowY === 'auto') }; }")
    check(r and r['top'] >= 0 and r['bottom'] <= r['h'] and r['inside'], 'sideways: the bar settings stay inside their box', r); ev("() => { const c = [...document.querySelectorAll('#abmenu button')].find(b => b.textContent === 'Close'); c && c.click(); }")

    r = ev("() => ['bandage', 'bandother'].map((id, i) => { __SF.P.hotbar[i] = { k: i ? 'act' : 'item', id }; __SF.abRefresh(); return document.querySelectorAll('#abar .abs')[i].querySelectorAll('.abwho').length; })")
    check(r == [0, 1], 'Bandage other has a mark of its own, Bandage self has none', r)
    BAR = """() => { const R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, el = document.querySelector('#abar'), z = __SF.playerKeepOut(), b = [...el.querySelectorAll('.abs, .abtg button, .abtool button')].filter(e => e.offsetWidth);
        return { rows: new Set([...el.querySelectorAll('.abs')].filter(e => e.offsetWidth).map(e => Math.round(e.getBoundingClientRect().top))).size, small: b.map(e => { const r = R(e); return [e.textContent, r[2] - r[0], r[3] - r[1]]; }).filter(q => q[1] < 43.5 || q[2] < 43.5), out: b.map(R).filter(r => r[0] < 0 || r[2] > innerWidth || r[3] > innerHeight), over: b.map(R).filter(r => r[0] < z.right && r[2] > z.left && r[1] < z.bottom && r[3] > z.top), n: b.length, h: innerHeight - R(el)[1] }; }"""
    for size in (SIDE, (667, 375)):
        pg.set_viewport_size({'width': size[0], 'height': size[1]}); pg.wait_for_timeout(500); r = ev(BAR)
        check(r['rows'] == 1 and r['n'] == 10 and not r['small'] and not r['out'] and not r['over'] and r['h'] < 70, f'{size[0]}x{size[1]}: one row of slots, every button at least 44 px, on the screen and off the player', r)
    pg.set_viewport_size({'width': SIDE[0], 'height': SIDE[1]}); pg.wait_for_timeout(400)
    ev("() => document.querySelectorAll('#abar .abs')[5].click()"); pg.wait_for_timeout(200); ev("() => { const b = document.querySelector('#abmenu [data-x=cfg]'); if (b) b.click(); }"); pg.wait_for_timeout(200)
    r = ev("() => { const m = document.querySelector('#abmenu'); if (!m) return null; const q = m.getBoundingClientRect(); return [m.getAttribute('aria-label'), q.top >= 0 && q.bottom <= innerHeight]; }"); check(r and 'settings' in r[0] and r[1], 'the slot chooser leads to the bar settings where the row has no room for their button', r)
    ev("() => { const c = [...document.querySelectorAll('#abmenu button')].find(b => b.textContent === 'Close'); c && c.click(); }")

    # the bank, a purchase, a quest's skill
    r = ev("""() => { const S = __SF, P = S.P, n = S.ents.find(e => e.kind === 'npc' && /Penwright/.test(e.name)); if (!n) return null; P.x = n.x + 1; P.y = n.y; P.talkTo = n; S.openPanel('bank');
        const t = [...document.querySelectorAll('#panel .sec')].map(e => e.textContent), at = re => t.findIndex(x => re.test(x)); const text = document.querySelector('#panel').innerText; S.closePanel(); return { t, bank: at(/^Bank \\(/), pack: at(/^Pack/), n: t.length, locked: text.lastIndexOf('After '), dep: text.lastIndexOf('Deposit\\n') }; }""")
    check(r and r['bank'] == 0 and r['pack'] == 1 and r['n'] > 2 and r['locked'] > r['dep'], 'the bank shows your things first, the banker\'s offers under them and locked work last', r)
    r = ev("""() => { const S = __SF, P = S.P, n = S.ents.find(e => e.kind === 'npc' && /Wendel/.test(e.name)); P.x = n.x + 1; P.y = n.y; P.talkTo = n; S.openPanel('shop', 'buy'); const had = S.SF.count(P.pack, 'bandage'), g = S.SF.count(P.pack, 'gold'); const b = [...document.querySelectorAll('#panel [data-a=buy]')].find(b => b.dataset.id === 'bandage' && b.dataset.n === '10'); b.click(); const l = S.LOG[S.LOG.length - 1].t; S.closePanel(); return { l, got: S.SF.count(P.pack, 'bandage') - had, paid: g - S.SF.count(P.pack, 'gold') }; }""")
    check(r['got'] == 10 and r['l'] == f"Bought 10 × Bandage for {r['paid']} gold.", 'buying says what, how many and the price', r)
    r = ev("() => { const S = __SF, n = S.ents.find(e => e.kind === 'npc' && /Arrant/.test(e.name)); S.P.x = n.x + 1; S.P.y = n.y; S.P.talkTo = n; S.openPanel('shop', 'work'); const t = [...document.querySelectorAll('#panel .sec')].map(e => e.textContent); S.closePanel(); return t; }")
    check(any('Magery 1.1 or more' in t for t in r) and not any(t.endswith(' 0') for t in r), "a quest's skill is said in words", r)

    # a keeper's last words after a hand-in
    r = ev("""async () => { const S = __SF, P = S.P, id = Object.keys(S.GQD).find(k => S.GQD[k].n === 'A First Spell'), d = S.GQD[id], n = S.ents.find(e => e.kind === 'npc' && /Arrant/.test(e.name)); if (!id || !n) return { id, n: !!n }; P.x = n.x + 1; P.y = n.y; P.talkTo = n;
        __row(id, { s: 'active', p: d.steps.map(s => s.need || 1) }); S.openPanel('shop'); const tab = () => { const b = document.querySelector('#panel [data-a=tab].ac'); return b && b.dataset.t; }, before = tab(), c = document.querySelector('#panel [data-a=gqclaim]'); if (c) c.click(); await new Promise(r => setTimeout(r, 150)); return { before, claim: !!c, after: tab(), s: S.gq(id).s }; }""")
    check(r.get('claim') and r['before'] == 'work' and r['after'] == 'work' and r['s'] == 'done', "a shopkeeper's last words stay up after a hand-in", r); ev("() => __SF.closePanel()")
    r = ev("""() => { const S = __SF, n = S.P.talkTo, id = Object.keys(S.GQD).find(k => S.GQD[k].n === 'Roads of Light and Water'); __row(id, { s: 'active', p: [] }); S.openPanel('shop', 'work'); return !!document.querySelector('#panel ol.steps li.cur'); }"""); r2 = ev(CONTRAST, '#panel ol.steps li.cur')
    check(r and r2 and r2 >= 4.5, 'the quest step you are on can be read on parchment', [r, r2]); ev("() => __SF.closePanel()")

    # ---------- leads (src/leads.js): minutes 10 to 60 never run dry ----------
    r = ev('''() => { const S = __SF, P = S.P, keep = P.quest.guild; P.quest.guild = {}; S.closePanel(); P.cx.abAud = { n: 1 }; P.cx.recs = []; P.cx.recHide = false; P.cx.track = null; S.LEAD.off = false; for (const id of ['BW1', 'CG1']) __row(id, { s: 'done' }); P.skills.tactics.v = 300; S.gqLead('CG1'); const o = S.questObjective(), out = { lead: P.cx.track, s: S.gq('FT1').s, t: o && o.t, log: S.LOG.slice(-1)[0].t };
        __row('FT1', { s: 'active', p: [] }); const at = S.questObjective().at, hale = S.ents.find(e => /Roderic Hale/.test(e.name)); out.camp = Math.min(...S.SPAWNS.filter(s => s.type === 'footpad').map(s => Math.hypot(s.x - at.x - .5, s.y - at.y - .5))); out.hale = Math.hypot(at.x - hale.x, at.y - hale.y);
        out.wood = !!S.grounds('lumberjacking', 'Trees'); out.water = !!S.grounds('fishing', 'Water'); P.cx.track = null; S.LEAD.off = true; S.gqLead('CG1'); out.off = P.cx.track; S.LEAD.off = false; P.quest.guild = keep; return out; }''')
    check(r['lead'] == 'FT1' and r['s'] == 'none' and 'Hale' in r['t'] and 'Footpads' in r['log'], 'work handed in points at the next giver, and takes nothing for you', r)
    check(r['camp'] < 1 and r['hale'] > 100 and r['wood'] and r['water'], "a hunt's arrow goes to where the creatures live, a gatherer's to wood and water", r); check(r['off'] is None, 'Stop tracking ends the suggestions', r)
    r = ev('''() => { const S = __SF, P = S.P; const x0 = P.x, y0 = P.y; P.cx.track = null; P.skills.tinkering.v = 0; P.skills.tinkering.lock = 'raise'; S.openPanel('skills'); const b = document.querySelector('#panel [data-a=skteach][data-k=tinkering]'), t = b && b.textContent; if (b) b.click(); const o = S.questObjective(), n = S.ents.find(e => e.kind === 'npc' && o && e === o.at); if (n) { P.x = n.x + 1; P.y = n.y; P.sel = null; S.interact(); } const p = !document.querySelector('#panel').hidden; const after = S.questObjective(); S.closePanel(); P.x = x0; P.y = y0; return { t, o: o && o.t, p, over: !after || !/^Learn/.test(after.t) }; }''')
    check(r['t'] and 'Taught by' in r['t'] and (r['o'] or '').startswith('Learn Tinkering') and r['p'] and r['over'], 'the Skills window names a teacher, shows the way, and the errand ends when you talk to them', r)

    # ---------- the stand-in session ----------
    r = ev("() => { const P = __SF.P, s = {}; P.cx.track = null; P.cx.abAud = { n: 1 }; P.cx.recs = [{ q: 'HB1' }].filter(r => __SF.GQD[r.q]); if (!P.cx.recs.length) P.cx.recs = [{ q: Object.keys(__SF.GQD).find(k => !__SF.GQD[k].auto) }]; const want = P.cx.recs[0].q; P.quest.guild = {}; __SF.owRecAgain(); const a = P.cx.track; P.cx.track = null; __row(want, { s: 'done' }); __SF.owRecAgain(); const b = P.cx.track; P.cx.track = null; P.cx.recHide = true; __SF.owRecAgain(); const c = P.cx.track; P.cx.recHide = false; P.cx.track = null; return { a, want, b, c }; }")
    check(r['a'] == r['want'] and r['b'] and r['b'] != r['want'] and r['c'] is None, 'a returning newcomer with no work yet is pointed at the suggested giver again; one with nothing in hand at the next work, unless suggestions are hidden', r)
    ev(ONLINE)
    ev("() => { const S = __SF, P = S.P, s = S.STATIONS.find(s => s.k === 'anvil' && Math.hypot(s.x - 423, s.y - 948) < 3); for (const e of S.ents) if (e !== P) e.gone = true; S.ents.splice(0, S.ents.length, P); P.x = 700.5; P.y = 900.5; window.__anvil = s; }")
    r = ev("() => { const S = __SF, P = S.P, g = S.addEnt({ kind: 'npc', online: true, guard: true, name: 'Abeerdoom watch', x: P.x + 1, y: P.y, sect: 0 }); P.sel = null; const n = S.LOG.length; __ONLINE.interact(); g.gone = true; return { say: g.say && g.say.t, log: S.LOG.slice(n).map(l => l.t) }; }")
    check(r['say'] and not r['log'], 'Interact beside a guard gets a word from them, never "Step closer"', r)
    r = ev("() => { const S = __SF, P = S.P, c = S.addEnt({ kind: 'corpse', online: true, nid: 77, mon: 'rat', skinned: true, name: 'rat remains', x: P.x + 1, y: P.y, sect: 0, cont: { items: [] }, expires: S.GT + 99 }); P.sel = null; const n = S.LOG.length; __ONLINE.interact(); c.gone = true; return S.LOG.slice(n).map(l => l.t); }")
    check(r == ['Nothing is left on the rat remains.'], 'Interact beside a bare body says it is bare', r)
    r = ev("""() => { const S = __SF, P = S.P, s = __anvil; P.x = s.x + .5; P.y = s.y - .3; const k = S.addEnt({ kind: 'npc', online: true, keeper: true, counter: 'shop', role: 'ab_smith', name: 'Bertram Stoneharrow, royal smith', nid: 78, x: P.x + 1.6, y: P.y, sect: 0 }); P.sel = k; const sent = () => __sent.filter(m => m.type === 'counter').length, a = sent();
        __ONLINE.interact(); const b = sent(); S.closePanel(); __ONLINE.interact(); const c = sent(), p = document.querySelector('#panel'), craft = !p.hidden && p.dataset.kind; S.closePanel(); return { first: b - a, second: c - b, craft }; }""")
    check(r['first'] == 1 and r['second'] == 0 and r['craft'] == 'craft', 'Interact opens the chosen smith once, and then the anvil you stand at', r)
    r = ev('''() => { const S = __SF, P = S.P, mk = (name, role, dx, nid) => S.addEnt({ kind: 'npc', online: true, keeper: true, counter: 'shop', role, town: 'abeerdoom', name, nid, x: P.x + dx, y: P.y, sect: 0 }); P.x = 700.5; P.y = 900.5; const keep = P.quest.guild, near = mk('Bertram Stoneharrow, royal smith', 'ab_smith', .8, 81), hale = mk('Sergeant-at-arms Roderic Hale', 'trainer', 2, 82), far = mk('Greta Delve, mine foreman', 'miner', 9, 83);
        P.quest.guild = {}; P.cx.track = 'BW1'; P.sel = far; const n = __sent.length; __ONLINE.interact(); const to = __sent.slice(n).filter(m => m.type === 'counter').map(m => m.p.at); for (const e of [near, hale, far]) e.gone = true; P.cx.track = null; P.sel = null; P.quest.guild = keep; S.closePanel(); return { to }; }''')
    check(r['to'] == [82], "Interact talks to the errand's own person, not whoever stands nearer or is still selected far off", r)
    r = ev("""() => { const S = __SF, P = S.P, out = {}; document.body.classList.add('online', 'online-items'); S.owBar(); for (const [n, k] of [['Bag', 'bag'], ['Skills', 'skills'], ['Spells', 'spells'], ['Help', 'helppage'], ['Options', 'menu'], ['Gear', '']]) {
        const go = () => [...document.querySelectorAll('#owbar button')].find(b => b.textContent === n).click(), up = () => k ? !document.querySelector('#panel').hidden : !document.querySelector('#eqwin').hidden; go(); const a = up(); go(); out[n] = [a, up()]; S.closePanel(); } return out; }""")
    check(all(v == [True, False] for v in r.values()) and len(r) == 6, 'online: a second tap on a window button shuts its window', r)
    r = ev("""() => { const S = __SF, P = S.P, W = __onw; P.talkTo = { nid: 90, kind: 'npc' }; W.counter = { nid: 90, kind: 'shop' }; const mk = (g, b) => ({ pack: [{ id: 'g', itemDef: 'gold', qty: g }, ...(b ? [{ id: 'b', itemDef: 'bandage', qty: b }] : [])], equip: {} }); S.owInventory(mk(100, 0)); const n = S.LOG.length;
        S.owCounterAct('buy', { id: 'bandage', n: 10 }); S.owInventory(mk(100, 0)); const early = S.LOG.length - n; S.owInventory(mk(80, 10)); S.owInventory(mk(80, 10)); return { early, l: S.LOG.slice(n).map(l => l.t) }; }""")
    check(r['early'] == 0 and r['l'] == ['Bought 10 × Bandage for 20 gold.'], 'online: the line comes once, when the bought goods are in the pack', r)
    MATE = "() => { const S = __SF, P = S.P; const m = S.addEnt({ kind: 'remote', online: true, name: 'Annwen', characterId: 'c2', nid: 79, x: P.x + 1.2, y: P.y, sect: 0, hp: 1, speed: 0, look: P.look, equip: {} }); __onw.remotes.set(79, m); P.sel = m; S.refreshHud(); }"
    ev("() => { for (const e of __SF.ents) if (e !== __SF.P) e.gone = true; }"); ev(MATE); pg.wait_for_timeout(250); ev("() => { const m = document.querySelector('#tgt .tf-more'); m && m.click(); }"); pg.wait_for_timeout(250)
    r = ev("() => [...document.querySelectorAll('#tgt button')].map(b => { const q = b.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return [b.textContent, !!(t && t.closest('#tgt'))]; })")
    check(len(r) > 3 and all(q[1] for q in r), "sideways: every button of a player's opened card can be pressed", r)
    ev("() => { document.body.classList.add('online'); __SF.P.sel = null; __SF.P.ghost = true; __SF.refreshHud(); }"); pg.wait_for_timeout(250); r = ev(RECT, '#ghost'); k = ev("() => { const z = __SF.playerKeepOut(); return [z.left, z.top, z.right, z.bottom]; }")
    check(r and not hit(r, k) and r[3] <= SIDE[1], 'sideways: the ghost box leaves the ghost in sight', [r, k])
    ctx.close()

    # ---------- held upright ----------
    ctx, pg = boot(UP, {'name': 'Tess', 'template': 'swordsman', 'town': 'abeerdoom'}); ev = pg.evaluate
    arrows(pg, 'upright')
    ev(ONLINE); ev("() => document.body.classList.add('online')"); ev(MATE); pg.wait_for_timeout(300)
    r = ev("() => { const n = document.querySelector('#tgt .tf-n'), t = [...document.querySelectorAll('#tgt .tf-h .btn')].map(b => b.textContent); if (!n) return null; const g = document.createRange(); g.selectNodeContents(n); return { t, name: n.textContent, w: n.clientWidth, need: g.getBoundingClientRect().width, h: n.clientHeight, sh: n.scrollHeight }; }")
    check(r and 'Trade' in r['t'] and r['need'] <= r['w'] + 1 and r['sh'] <= r['h'] + 6 and r['w'] > 100, "upright: a player's name can be read beside Trade", r)
    ctx.close(); b.close()
check(not errs, 'no page errors', errs[:3])
print('FAILED: ' + str(len(fails)) if fails else 'all first-hour checks passed'); sys.exit(1 if fails else 0)
