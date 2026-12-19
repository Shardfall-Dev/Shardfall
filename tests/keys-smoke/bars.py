# The extra action bars (owner, 2026-12-19: "like in WoW, you can choose one, two, three, horizontal or vertical"; "in bar settings you choose
# which one, what spacing and what size"; "then move around"): src/actionbar.js, in the real built page, offline and with a stand-in online
# session. Everything here is automated browser play; nothing is claimed about real devices.
# usage: python3 tests/keys-smoke/bars.py Shardfall_vX.html [/path/to/chrome] [shot_dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.328.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
def boot(b, w, h, touch=False, keep=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Barsmith', 'template': 'mage'}); pg.wait_for_timeout(1000)
    pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    return ctx, pg
def rect(pg, sel): return pg.evaluate("s => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }", sel)
def shot(pg, name):
    if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, name + '.png'))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    ctx, pg = boot(b, 1280, 800); ev = pg.evaluate
    trace = lambda: ev("() => __SF.INPUT.trace.map(t => t.id + '/' + t.src)")
    menu = lambda x, n=0: pg.locator(f'#abmenu [data-x="{x}"]').nth(n).click()
    check(ev("() => [document.querySelectorAll('.abx').length, document.querySelectorAll('.abx .abs').length, __SF.P.hotbar.length]") == [3, 36, 48], 'three more bars of twelve, 48 positions in the hotbar')
    check(ev("() => [...document.querySelectorAll('.abx')].every(x => x.hidden)"), 'the extra bars start hidden')
    # ---------- settings: which bar, shown, horizontal or vertical, size and spacing ----------
    pg.locator('#abar .cfg').click(); pg.wait_for_timeout(150)
    check(ev("() => [...document.querySelectorAll('#abmenu [data-x=bar]')].map(b => b.textContent)") == ['Bar 1', 'Bar 2', 'Bar 3', 'Bar 4'], 'the settings name the four bars')
    menu('bar', 1); menu('on'); pg.wait_for_timeout(150)
    r1 = rect(pg, '#abar'); r2 = rect(pg, '#abar2')
    check(r2 is not None and r2[2] > r2[3] and r2[1] + r2[3] <= r1[1] and abs((r2[0] + r2[2] / 2) - (r1[0] + r1[2] / 2)) < 10, 'bar 2 shows, horizontal, above the main bar and centred on it', [r1, r2])
    check(ev("() => document.getElementById('abar2').classList.contains('abhl')"), 'the bar being set up is outlined')
    menu('bar', 2); menu('on'); menu('bar', 3); menu('on'); pg.wait_for_timeout(150)
    r3 = rect(pg, '#abar3'); r4 = rect(pg, '#abar4')
    check(r3 and r4 and r3[3] > r3[2] and r4[3] > r4[2] and r4[0] + r4[2] <= r3[0] + 1 and r3[0] > 640, 'bars 3 and 4 are vertical, side by side on the right', [r3, r4])
    def meet(a, c): return bool(a and c) and a[0] < c[0] + c[2] and c[0] < a[0] + a[2] and a[1] < c[1] + c[3] and c[1] < a[1] + a[3]
    others = [rect(pg, s) for s in ('#topr', '#act', '#abar', '#abar2')]
    check(not any(meet(r, o) for r in (r3, r4) for o in others), 'the vertical bars keep clear of the minimap, the Attack buttons and the other bars', [r3, r4, others])
    menu('bar', 0); menu('gap+'); menu('gap+'); check(ev("() => __SF.abPref().gap") == 6 and ev("() => getComputedStyle(document.querySelector('#abar .abrow')).columnGap") == '6px', 'the main bar\'s spacing grows', ev("() => __SF.abPref().gap"))
    menu('gap-'); menu('gap-'); menu('bar', 3)
    menu('oh'); pg.wait_for_timeout(100); r4h = rect(pg, '#abar4'); check(r4h[2] > r4h[3], 'bar 4 switched to horizontal', r4h)
    menu('ov'); w0 = rect(pg, '#abar4'); menu('bigger'); menu('bigger'); pg.wait_for_timeout(100); w1 = rect(pg, '#abar4')
    check(abs(w1[3] / w0[3] - 1.3 / 1.0) < .03, 'Bigger makes bar 4 30 % larger', [w0, w1])
    menu('gap-'); menu('gap-'); menu('gap-'); check(ev("() => __SF.abXPref()[2].gap") == 0, 'spacing goes down to nothing', ev("() => __SF.abXPref()[2]"))
    check(ev("() => document.querySelector('#abmenu [data-x=bar][data-b=\"3\"]').textContent") == 'Bar 4 ✓', 'the bar tab shows which bars are on')
    shot(pg, 'bars_settings_1280x800')
    menu('close')
    # ---------- slots on the extra bars: picker, drag, tooltip, keys ----------
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 12)); S.P.hotbar[12] = { k: 'item', id: 'bandage' }; S.P.hotbar[25] = { k: 'act', id: 'hide' }; S.ABX.sig.fill(null); S.abRefresh(); }")
    pg.wait_for_timeout(150)
    check(ev("() => document.querySelector('#abar2 .abs[data-i=\"12\"]').getAttribute('aria-label')").startswith('Bar 2 slot 1: Bandage self'), 'bar 2 slot 1 shows its shortcut and says which bar it is', ev("() => document.querySelector('#abar2 .abs[data-i=\"12\"]').getAttribute('aria-label')"))
    ev("() => { __SF.INPUT.trace.length = 0; }"); pg.locator('#abar3 .abs[data-i="25"]').click(); pg.wait_for_timeout(100)
    check(trace() == ['slot:26/bar'], 'a click on bar 3 slot 2 runs slot:26 through the one resolver', trace())
    pg.locator('#abar2 .abs[data-i="15"]').click(); pg.wait_for_timeout(150)
    check(ev("() => !!document.getElementById('abmenu') && /Bar 2 slot 4/.test(document.querySelector('#abmenu h4').textContent)"), 'an empty extra slot opens the picker for that slot')
    pg.locator('#abmenu .abl button[data-k=act]').first.click(); pg.wait_for_timeout(100)
    check(ev("() => !!__SF.P.hotbar[15] && __SF.P.hotbar[15].k === 'act'"), 'the picker fills bar 2 slot 4', ev("() => __SF.P.hotbar[15]"))
    a = pg.locator('#abar2 .abs[data-i="12"]').bounding_box(); t = pg.locator('#abar .abs[data-i="11"]').bounding_box()
    ev("() => { __SF.P.hotbar[11] = null; __SF.ABX.sig.fill(null); __SF.abRefresh(); }"); pg.wait_for_timeout(100)
    pg.mouse.move(a['x'] + 20, a['y'] + 20); pg.mouse.down(); pg.mouse.move(a['x'] + 40, a['y'] + 40, steps=4); pg.mouse.move(t['x'] + 20, t['y'] + 20, steps=8); pg.mouse.up(); pg.wait_for_timeout(200)
    check(ev("() => [__SF.P.hotbar[11], __SF.P.hotbar[12]]") == [{'k': 'item', 'id': 'bandage'}, None], 'dragging from bar 2 to the main bar moves the shortcut', ev("() => [__SF.P.hotbar[11], __SF.P.hotbar[12]]"))
    ev("() => { __SF.P.hotbar[12] = { k: 'item', id: 'bandage' }; __SF.ABX.sig.fill(null); __SF.abRefresh(); }")
    check(ev("() => document.querySelector('#abar2 .abs[data-i=\"12\"] .abk').textContent") == '', 'extra bars start with no keys')
    ev("() => __SF.kbAssign('slot:13', 'shift+1')"); ev("() => { __SF.ABX.sig.fill(null); __SF.abRefresh(); }")
    check(ev("() => document.querySelector('#abar2 .abs[data-i=\"12\"] .abk').textContent") == 'Shift+1', 'a chord bound to bar 2 slot 1 shows on the slot', ev("() => document.querySelector('#abar2 .abs[data-i=\"12\"] .abk').textContent"))
    ev("() => { __SF.INPUT.trace.length = 0; }"); pg.keyboard.press('Shift+1'); pg.wait_for_timeout(120)
    check('slot:13/key' in trace(), 'Shift+1 runs bar 2 slot 1', trace())
    check(ev("() => __SF.kbDefs().filter(d => /^slot:/.test(d[0])).length") == 48 and ev("() => __SF.kbDefs().find(d => d[0] === 'slot:40')[1]") == 'Bar 4 slot 4', 'Options, Keys lists all 48 positions by bar', ev("() => __SF.kbDefs().find(d => d[0] === 'slot:40')"))
    # Quick Bind on an extra bar
    pg.locator('#abar .qbtab').click(); pg.wait_for_timeout(150); pg.locator('#qb [data-qb=mpos]').click()
    bb = pg.locator('#abar3 .abs[data-i="30"]').bounding_box(); pg.mouse.move(bb['x'] + 20, bb['y'] + 20); pg.wait_for_timeout(80); pg.mouse.move(bb['x'] + 21, bb['y'] + 21); pg.wait_for_timeout(120)
    check(ev("() => __SF.QB.tgt && __SF.QB.tgt.id") == 'slot:31' and 'Bar 3 slot 7' in ev("() => __SF.QB.tgt.name"), 'Quick Bind targets bar 3 slot 7 by name', ev("() => __SF.QB.tgt"))
    pg.keyboard.press('Control+4'); pg.wait_for_timeout(100)
    check(ev("() => __SF.kbKeyAt('slot:31', null, 0)") == 'ctrl+4', 'Ctrl+4 bound to bar 3 slot 7 with Quick Bind', ev("() => __SF.kbKeyAt('slot:31', null, 0)"))
    shot(pg, 'bars_quickbind_1280x800')
    ev("() => __SF.qbEnd(true)"); pg.wait_for_timeout(100)
    # ---------- Move bars ----------
    ev("() => __SF.abMove(true)"); pg.wait_for_timeout(120)
    check(ev("() => document.body.classList.contains('abmove') && getComputedStyle(document.querySelector('#abar3 .abmv')).display === 'flex' && !!document.getElementById('abmovebar')"), 'Move bars covers every bar with a handle and shows Done')
    r = rect(pg, '#abar3'); pg.mouse.move(r[0] + r[2] / 2, r[1] + 60); pg.mouse.down(); pg.mouse.move(r[0] - 300, r[1] - 40, steps=10); pg.mouse.up(); pg.wait_for_timeout(120)
    r_ = rect(pg, '#abar3'); check(abs(r_[0] - (r[0] - 300 - r[2] / 2)) < 4 and abs(r_[1] - max(0, r[1] - 100)) < 4, 'dragging bar 3 moves it with the pointer', [r, r_])
    rm = rect(pg, '#abar'); pg.mouse.move(rm[0] + 60, rm[1] + rm[3] / 2); pg.mouse.down(); pg.mouse.move(rm[0] - 140, rm[1] - 100, steps=10); pg.mouse.up(); pg.wait_for_timeout(120)
    rm_ = rect(pg, '#abar'); check(rm_[0] < rm[0] - 150 and rm_[1] < rm[1] - 80, 'the main bar moves the same way', [rm, rm_])
    ev("() => { __SF.INPUT.trace.length = 0; }"); pg.locator('#abar2 .abmv').click(); pg.wait_for_timeout(80)
    check(trace() == [], 'a click while moving runs nothing', trace())
    shot(pg, 'bars_move_1280x800')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    check(ev("() => !document.body.classList.contains('abmove') && !document.getElementById('abmovebar')"), 'Escape ends Move bars')
    # ---------- kept: layout on this device, slots in the save ----------
    lay = ev("() => JSON.stringify(__SF.abXPref())"); ev("() => __SF.save()")
    stored = ev("() => Object.keys(localStorage).filter(k => k.startsWith('shardfall.abars.v1.'))")
    check(len(stored) == 1, 'the extra bars\' layout is stored per character', stored)
    ev("() => { __SF.ABX.bpref = null; __SF.ABX.bkey = null; }")
    check(ev("() => JSON.stringify(__SF.abXPref())") == lay, 'the stored layout reads back the same', [lay, ev("() => JSON.stringify(__SF.abXPref())")])
    ev("() => localStorage.setItem([...Object.keys(localStorage)].find(k => k.startsWith('shardfall.abars.v1.')), '{\"v\":1,\"bars\":[{\"on\":true,\"o\":\"x\",\"scale\":9,\"gap\":-3,\"x\":\"a\"},5]}')")
    ev("() => { __SF.ABX.bpref = null; __SF.ABX.bkey = null; }")
    q = ev("() => __SF.abXPref()"); check(q[0] == {'on': True, 'o': 'h', 'scale': 1, 'gap': 3, 'x': None, 'y': None} and q[1]['on'] is False, 'a damaged layout falls back to the defaults field by field', q)
    ev("() => { __SF.abXPref().forEach(q => { q.on = true; }); __SF.abXSave(); __SF.ABX.sig.fill(null); __SF.abRefresh(); }")
    sv = ev("() => { const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /^shardfall\\.save/.test(k) && !/bak/.test(k))) || 'null'); return s && s.char && s.char.hotbar ? [s.char.hotbar.length, s.char.hotbar[25]] : null; }")
    check(sv and sv[0] == 48 and sv[1] == {'k': 'act', 'id': 'hide'}, 'the save keeps the extra bars\' slots', sv)
    # profile export carries the extra bars as far as they are used
    ex = ev("() => { const d = __SF.pfCapture('t').data; return d && d.bar ? d.bar.slots.length : null; }")
    check(ex == 26, 'a controls profile carries the extra bars up to the last slot used', ex)
    check(not errs, 'no page errors (offline)', errs[:3])
    # ---------- online stand-in: the server keeps all 48 ----------
    ev("""() => { const S = __SF; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }); document.body.classList.add('online', 'online-items'); }""")
    ev("() => { window.__sent.length = 0; __SF.P.hotbar[40] = { k: 'act', id: 'track' }; __SF.owHotbarSync(); }")
    hb = [m for m in ev("() => window.__sent") if m['type'] == 'hotbar']
    check(len(hb) == 1 and len(hb[0]['p']['slots']) == 41 and hb[0]['p']['slots'][40] == {'k': 'act', 'id': 'track'} and hb[0]['p']['slots'][25] == {'k': 'act', 'id': 'hide'}, 'online: the hotbar sent to the server carries bar 4 slot 5 (41 positions, nothing after the last used)', hb and len(hb[0]['p']['slots']))
    check(ev("() => __SF.ONP.HOTBAR_SLOTS") == 48, 'the protocol takes 48 positions')
    check(ev("() => !document.getElementById('abar2').hidden && getComputedStyle(document.getElementById('abar2')).display !== 'none'"), 'online: the extra bars show')
    ev("() => { __SF.INPUT.trace.length = 0; }"); pg.locator('#abar3 .abs[data-i="25"]').click(); pg.wait_for_timeout(100)
    check(trace() == ['slot:26/bar'], 'online: a click on an extra bar goes through the same resolver', trace())
    ev("() => { document.body.classList.remove('online', 'online-items'); __SF.owStdOnw(null); }")
    check(not errs, 'no page errors (online stand-in)', errs[:3])
    ctx.close()
    # ---------- a phone held sideways: the main bar only ----------
    ctx, pg = boot(b, 844, 390, touch=True); ev = pg.evaluate
    ev("() => { const q = __SF.abXPref(); q.forEach(x => { x.on = true; }); __SF.abXSave(); __SF.abRefresh(); }"); pg.wait_for_timeout(150)
    check(ev("() => [...document.querySelectorAll('.abx')].every(x => x.hidden)") and not ev("() => document.getElementById('abar').hidden"), 'a phone held sideways shows only the main bar')
    pg.locator('#abar .cfg').click(); pg.wait_for_timeout(100); pg.locator('#abmenu [data-x="bar"]').nth(1).click(); pg.wait_for_timeout(100)
    check(ev("() => /phone held sideways/.test(document.getElementById('abmenu').textContent)"), 'its settings say why')
    ctx.close()
    # ---------- a Steam Deck sized screen: all bars fit ----------
    ctx, pg = boot(b, 1280, 800); ev = pg.evaluate
    ev("() => { const q = __SF.abXPref(); q.forEach(x => { x.on = true; }); __SF.abXSave(); __SF.ABX.sig.fill(null); __SF.abRefresh(); }"); pg.wait_for_timeout(150)
    rs = [rect(pg, s) for s in ('#abar', '#abar2', '#abar3', '#abar4')]; hud = [rect(pg, s) for s in ('#topr', '#act')]
    check(all(r and r[0] >= 0 and r[1] >= 0 and r[0] + r[2] <= 1280.5 and r[1] + r[3] <= 800.5 for r in rs) and not any(meet(rs[i], rs[j]) for i in range(4) for j in range(i + 1, 4)) and not any(meet(r, h) for r in rs for h in hud), 'all four bars on screen at once, none over another or over the minimap and Attack buttons', [rs, hud])
    shot(pg, 'bars_all_1280x800')
    check(not errs, 'no page errors', errs[:3])
    ctx.close(); b.close()
print('\n' + ('ALL PASS' if not fails else f'{len(fails)} FAIL'))
sys.exit(1 if fails else 0)
