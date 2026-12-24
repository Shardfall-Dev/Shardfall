# Controls overhaul stage 1 (docs/design/CONTROLS_PROGRAMME.md): regression probes from the controls audit
# (docs/audits/CONTROLS-ACTION-BAR-2026-12-17.md) in the real built page.
#   offline: two keys for one direction, Shift going up mid-walk, held keys repeating, Shift / Ctrl chords, 12 hotbar positions,
#            the controller sending no pretend key presses.
#   online (simulated): the page's online session is a stand-in (no server; owSend is captured), so this proves which command a
#            key sends, not what the server does with it. Custom spell and skill keys, F (bandage yourself), Q (next target),
#            one command per press, all 12 hotbar slots synced, Bandage other never picks a stranger.
# usage: python3 tests/keys-smoke/input.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.320.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
PAD = """() => { const pad = { id: 'Xbox test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("(" + PAD + ")()")
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate
    ev("o => __CC.quick(o)", {'name': 'Input', 'template': 'mage'}); pg.wait_for_timeout(1000)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    pos = lambda: ev("() => [__SF.P.x, __SF.P.y]")
    moved = lambda a, c: abs(c[0] - a[0]) + abs(c[1] - a[1])
    trace = lambda: ev("() => (__SF.INPUT ? __SF.INPUT.trace : []).map(t => t.id + '/' + t.src)")
    clear = lambda: ev("() => { if (__SF.INPUT) __SF.INPUT.trace.length = 0; }")
    # --- 5. two keys for one direction: letting go of one keeps walking ---
    k = pg.keyboard
    k.down('w'); k.down('ArrowUp'); pg.wait_for_timeout(250); k.up('ArrowUp'); a = pos(); pg.wait_for_timeout(400); c = pos()
    check(moved(a, c) > .4, 'W and Up held, Up let go: still walking', [a, c]); k.up('w'); pg.wait_for_timeout(150)
    a = pos(); pg.wait_for_timeout(300); check(moved(a, pos()) < .05, 'both let go: stopped')
    # Shift pressed mid-walk, then W let go (the key comes up as capital W): no stuck walk
    k.down('w'); pg.wait_for_timeout(100); k.down('Shift'); pg.wait_for_timeout(150); k.up('w'); k.up('Shift'); pg.wait_for_timeout(150)
    a = pos(); pg.wait_for_timeout(300); check(moved(a, pos()) < .05, 'W up while Shift is held: stopped (no stuck walk)')
    # losing the window stops a held walk
    k.down('d'); pg.wait_for_timeout(150); ev("() => dispatchEvent(new Event('blur'))"); pg.wait_for_timeout(100)
    a = pos(); pg.wait_for_timeout(300); check(moved(a, pos()) < .05, 'blur while walking: stopped'); k.up('d')
    # --- 6. a held hotbar key runs once ---
    ev("() => { const S = __SF; S.P.hotbar[0] = { k: 'act', id: 'meditate' }; S.P.hbPage = 0; }"); clear()
    ev("() => { const o = { key: '1', code: 'Digit1', bubbles: true, cancelable: true }; document.body.dispatchEvent(new KeyboardEvent('keydown', o)); for (let i = 0; i < 4; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ repeat: true }, o))); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); }")
    check(trace() == ['slot:1/key'], 'key 1 held with four repeats: one intent', trace())
    armed0 = ev("() => !!__SF.P.armed"); clear()
    ev("() => { const o = { key: ' ', code: 'Space', bubbles: true, cancelable: true }; document.body.dispatchEvent(new KeyboardEvent('keydown', o)); for (let i = 0; i < 3; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ repeat: true }, o))); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); }")
    check(trace() == ['act:arm/key'], 'Space held: one arm intent, repeats do nothing', trace())
    if ev("() => !!__SF.P.armed"): ev("() => __SF.toggleArm()")
    ev("() => __SF.plSetLayout && __SF.plSetLayout('layered')")
    # --- 7. chords: Shift+G and G are different keys; Ctrl chords bind; Shift with an unbound chord runs the plain key ---
    spell = ev("() => [...__SF.SF.MAGERY.SPELLS].find(s => s.circle === 1) ? [...__SF.SF.MAGERY.SPELLS].find(s => s.circle === 1).id : null") if ev("() => !!(__SF.SF.MAGERY && __SF.SF.MAGERY.SPELLS)") else None
    ev("() => { __SF.KB.cache = null; }")
    # G and Shift+G are Last target / Target self by default since controls C8: the test takes them over on purpose (force)
    r1 = ev("() => __SF.kbAssign('act:hide', 'g', true)"); r2 = ev("() => __SF.kbAssign('act:track', 'shift+g', true)"); r3 = ev("() => __SF.kbAssign('act:meditate', 'ctrl+alt+m')")
    check(r1 == '' and r2 == '' and r3 == '', 'G, Shift+G and Ctrl+Alt+M can all be bound', [r1, r2, r3])
    clear(); k.press('Shift+G'); pg.wait_for_timeout(100); check(trace() == ['act:track/key'], 'Shift+G runs only its own action', trace())
    clear(); k.press('g'); pg.wait_for_timeout(100); check(trace() == ['act:hide/key'], 'G runs only the plain action', trace())
    clear(); k.press('Control+Alt+m'); pg.wait_for_timeout(100); check(trace() == ['act:meditate/key'], 'Ctrl+Alt+M runs its action', trace())
    clear(); k.press('Control+g'); pg.wait_for_timeout(100); check(trace() == [], 'Ctrl+G (unbound) runs nothing, not G', trace())
    clear(); k.press('Shift+F'); pg.wait_for_timeout(100); check(trace() == ['act:firstaid/key'], 'Shift+F while running (no Shift+F binding) still bandages', trace())
    check(ev("() => __SF.kbAssign('ui:log', 'ctrl+w')") != '', 'Ctrl+W (the browser closes the tab) cannot be bound')
    check(ev("() => __SF.kbAssign('ui:log', 'shift+w')") != '', 'Shift+W (running north) cannot be bound')
    check(ev("() => __SF.kbLabel('ctrl+shift+num4')") == 'Ctrl+Shift+Num 4', 'labels read as keys', ev("() => __SF.kbLabel('ctrl+shift+num4')"))
    # --- 8. twelve hotbar positions ---
    check(ev("() => __SF.P.hotbar.length") == 48, 'the hotbar has 48 positions (the main bar and bars 2-4)', ev("() => __SF.P.hotbar.length"))
    ev("() => { __SF.P.hotbar[11] = { k: 'act', id: 'meditate' }; __SF.kbAssign('slot:12', '='); }"); clear(); k.press('='); pg.wait_for_timeout(100)
    check(trace() == ['slot:12/key'], 'a key bound to slot 12 runs slot 12', trace())
    # --- 9. the controller sends no pretend key presses ---
    ev("() => __SF.plSetLayout && __SF.plSetLayout('legacy')"); pg.wait_for_timeout(100)   # these are the Legacy controller's buttons (controls C10 made the layered layout the default; tests/gamepad-smoke/layers.py)
    synth = ev("() => { window.__synth = 0; addEventListener('keydown', e => { if (!e.isTrusted) window.__synth++; }, true); return 0; }")
    pg.wait_for_timeout(300); clear()
    for i in (3, 3, 7, 13):
        ev("i => { const b = window.__pad.buttons[i]; b.pressed = true; b.value = 1; }", i); pg.wait_for_timeout(80)
        ev("i => { const b = window.__pad.buttons[i]; b.pressed = false; b.value = 0; }", i); pg.wait_for_timeout(80)
    check(trace() == ['act:war/pad', 'act:war/pad', 'act:cycle/pad', 'act:firstaid/pad'], 'Y, Y, RT, D-pad down: one intent each through the same actions', trace())
    check(ev("() => window.__synth") == 0, 'no synthetic keyboard events for gameplay buttons', ev("() => window.__synth"))
    ev("() => { const b = window.__pad.buttons[2]; b.pressed = true; b.value = 1; }"); pg.wait_for_timeout(400); clear(); pg.wait_for_timeout(300)
    check(trace() == [], 'X held down: nothing more after the first press', trace()); ev("() => { const b = window.__pad.buttons[2]; b.pressed = false; b.value = 0; }"); pg.wait_for_timeout(100)
    if ev("() => !!__SF.P.armed"): ev("() => __SF.toggleArm()")
    # --- 1-4: online (simulated session: no server, commands captured) ---
    ev("""() => { const S = __SF; window.__sent = [];
      const ws = { readyState: 1, send: m => { const o = JSON.parse(m); /* the line check (a ping after a command) is not the action */ if (o.type !== 'ping') window.__sent.push(o); } };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      const m = { kind: 'mon', online: true, id: 1e6 + 77, nid: 77, type: 'deer', name: 'a deer', x: S.P.x + 1.5, y: S.P.y + .5, sect: 0, hp: 20, max: 20, state: 'idle', buf: [] };
      S.ents.push(m); window.__SF.tgtRemotes && __SF.tgtRemotes().set(77, m); window.__deer = m; }""")   # a server creature is in the session's remotes
    sent = lambda: ev("() => window.__sent.map(m => m.type + ':' + (m.p && (m.p.op || m.p.id || m.p.spell) || ''))")
    sclear = lambda: ev("() => { window.__sent.length = 0; }")
    ev("() => { __SF.KB.cache = null; __SF.P.sel = null; __SF.P.bandage = null; __SF.P.task = null; __SF.P.hidden = false; let n = 9000; for (const it of __SF.P.pack.items) it.sid = ++n; if (!__SF.P.pack.items.some(i => i.id === 'bandage')) __SF.SF.addItem(__SF.P.pack, Object.assign(__SF.SF.newItem('bandage', 5), { sid: 8999 })); }")
    if spell:
        ev("s => __SF.kbAssign('spell:' + s, 'g', true)", spell)
    ev("() => { __SF.kbAssign('act:tame', 't', true); }")
    sclear(); clear(); k.press('q'); pg.wait_for_timeout(100)
    check(ev("() => __SF.P.sel === window.__deer"), 'online: Q selects the next target', trace())
    sclear(); clear(); k.press('t'); pg.wait_for_timeout(100)
    check(sent() == ['pet:tame'] and trace() == ['act:tame/key'], 'online: a custom skill key (T, Animal Taming) sends one tame command', [sent(), trace()])
    if spell:
        ev("() => { __SF.P.prep = null; __SF.P.held = null; }")
        sclear(); k.press('g'); pg.wait_for_timeout(100)
        check(sent() == ['cast:prep'], 'online: a custom spell key (G) asks the server to prepare it, once', [spell, sent(), trace()])
    else:
        check(False, 'a first-circle spell exists for the spell-key probe')
    sclear(); k.press('f'); pg.wait_for_timeout(100)
    check(sent() == ['item:use'], 'online: F (bandage yourself) sends one bandage use', [sent(), ev("() => __SF.LOG.slice(-3).map(l => l.t)")])
    sclear(); ev("() => { __SF.P.hotbar[11] = { k: 'item', id: 'bandage' }; }")
    ev("() => { const o = { key: '=', code: 'Equal', bubbles: true, cancelable: true }; document.body.dispatchEvent(new KeyboardEvent('keydown', o)); document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ repeat: true }, o))); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); }")
    check(sent() == ['item:use'], 'online: slot 12 held with a repeat: one use command', sent())
    sclear(); ev("() => { __SF.P.sel = null; __SF.ACT.slot && 0; }")
    ev("() => { __SF.P.hotbar[4] = { k: 'act', id: 'bandother' }; __SF.kbAssign('slot:5', 'v'); }")
    stranger = ev("() => { const r = { kind: 'remote', nid: 88, name: 'Stranger', x: __SF.P.x + .6, y: __SF.P.y, hp: 50, max: 50 }; __SF.ents.push(r); return true; }")
    k.press('v'); pg.wait_for_timeout(100)
    check(sent() == [], 'online: Bandage other with nobody selected picks no stranger', sent())
    sclear(); clear(); ev("() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', bubbles: true, cancelable: true })); }")
    check(sent() == [] and trace() == [], 'online: an unbound key sends nothing', [sent(), trace()])
    # hotbar sync: all twelve positions go to the server
    sclear(); ev("() => { if (typeof owHotbarSync === 'function') owHotbarSync(); }")
    hb = ev("() => (window.__sent.find(m => m.type === 'hotbar') || { p: { slots: [] } }).p.slots")
    check(len(hb) == 12 and hb[11] == {'k': 'item', 'id': 'bandage'}, 'online: the hotbar sync carries all 12 slots', hb)
    ev("() => __SF.owStdOnw(null)")
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
