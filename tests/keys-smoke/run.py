# Browser checks for desktop key bindings (v0.64): C, B, L, P, K, M, O defaults, E and F, user bindings for spells and abilities,
# conflict handling, per-character storage, no firing while typing or on a full screen, the Options panel, reserved keys.
# usage: python3 tests/keys-smoke/run.py Shardfall_vX.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.70.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Keys', 'template': 'swordsman'}); pg.wait_for_timeout(900)
    ev = pg.evaluate
    st = lambda: ev("() => ({ panel: __SF.PANEL === undefined ? (document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind) : null, eq: !document.getElementById('eqwin').hidden, scr: !!__SF.SCREEN })")
    def key(k): pg.keyboard.press(k); pg.wait_for_timeout(150)
    panel = lambda: ev("() => document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind")
    eq = lambda: ev("() => !document.getElementById('eqwin').hidden")
    # defaults
    key('b'); check(panel() == 'bag', 'B opens the backpack', panel()); key('b'); check(panel() is None, 'B again closes it', panel())
    key('l'); check(panel() == 'journal', 'L opens the journal', panel()); key('l'); check(panel() is None, 'L again closes it')
    key('p'); check(panel() == 'spells', 'P opens the spellbook', panel()); key('Escape'); check(panel() is None, 'Escape closes it')
    key('k'); check(panel() == 'skills', 'K opens skills', panel()); key('k')
    key('c'); check(eq(), 'C opens Character'); key('c'); check(not eq(), 'C again closes it')
    key('o'); check(panel() == 'menu', 'O opens Options', panel()); key('o')
    key('m'); check(ev('() => __SF.SCREEN') == 'map', 'M opens the map'); key('m'); check(not ev('() => __SF.SCREEN'), 'M closes the map')
    key('B'); check(panel() == 'bag', 'a capital letter works too (Caps Lock, Shift)'); key('Escape')
    # a key with a window open switches straight to the other window
    key('b'); key('l'); check(panel() == 'journal', 'L with the backpack open shows the journal', panel()); key('Escape')
    # first aid moved from B to F: bandage use is attempted
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('bandage', 5)); S.P.hp = 20; }")
    key('f'); check(ev('() => !!__SF.P.bandage'), 'F starts a bandage (first aid moved from B)')
    # typing in a field never fires
    key('b'); pg.evaluate("() => { const i = document.createElement('input'); i.id = 'tt'; document.body.appendChild(i); i.focus(); }")
    pg.keyboard.type('lpc'); check(panel() == 'bag' and not eq(), 'typing l p c in a text field opens nothing', [panel(), eq()]); ev("() => document.getElementById('tt').remove()"); key('Escape')
    # modifier combos never fire
    pg.keyboard.press('Control+l'); pg.wait_for_timeout(100); check(panel() is None, 'Ctrl+L does not open the journal')
    # Options panel
    ev("() => __SF.SF.addItem(__SF.P.pack, __SF.SF.newItem('spellbook', 1))")
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(200)
    check(ev("() => document.querySelector('#panel .kbkey') !== null"), 'the key panel lists keys')
    names = ev("() => [...document.querySelectorAll('#panel .optrow .nm')].map(e => e.textContent.trim())")
    check(any('Backpack' in n for n in names) and any('Bandage' in n for n in names) and any('Hiding' in n or 'Hide' in n for n in names), 'windows, actions and abilities are listed', names[:20])
    # bind Hiding to H
    pg.locator('#panel [data-a=kbset][data-id="act:hide"][data-n="0"]').click(); pg.wait_for_timeout(100)
    check('Press a key' in pg.locator('#panel [data-a=kbset][data-id="act:hide"][data-n="0"]').inner_text(), 'clicking a key box waits for a key')
    key('h'); check(pg.locator('#panel [data-a=kbset][data-id="act:hide"][data-n="0"]').inner_text().strip() == 'H', 'H is now assigned to Hiding')
    key('Escape'); check(panel() is None, 'Escape closes the panel when not choosing a key')
    ev("() => { __SF.P.hidden = false; }"); key('h'); pg.wait_for_timeout(300)
    check(ev("() => !!(__SF.P.task && __SF.P.task.kind === 'hide') || !!__SF.P.hidden || __SF.LOG.some(l => /hide/i.test(l.t))"), 'the bound key uses the ability')
    # conflict: give the Backpack the H key -> warned, nothing changes until the second press
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150)
    pg.locator('#panel [data-a=kbset][data-id="ui:bag"][data-n="0"]').click(); key('h')
    check('already opens' in pg.locator('#panel [role=alert]').inner_text(), 'a conflict is explained', pg.locator('#panel').inner_text()[:200])
    check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'the first press changes nothing')
    key('h'); check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'pressing the key again does not take it over (only Replace does)')
    pg.locator('#panel [data-a=kbcancel]').click(); check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b' and ev("() => __SF.kbKeyOf('act:hide', null)") == 'h', 'Cancel changes nothing')
    pg.locator('#panel [data-a=kbset][data-id="ui:bag"][data-n="0"]').click(); key('h'); pg.locator('#panel [data-a=kbreplace]').click()
    check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'h' and ev("() => __SF.kbKeyOf('act:hide', null)") is None, 'Replace takes the key over and unbinds the other')
    # reserved keys refused
    pg.locator('#panel [data-a=kbset][data-id="ui:skills"][data-n="0"]').click(); key('w')
    check(ev("() => __SF.kbKeyOf('ui:skills', 'k')") == 'k', 'W (it walks) cannot be given to another action')
    pg.locator('#panel [data-a=kbcancel]').click(); pg.locator('#panel [data-a=kbset][data-id="ui:skills"][data-n="0"]').click(); key('Escape'); check('Press a key' not in pg.locator('#panel [data-a=kbset][data-id="ui:skills"][data-n="0"]').inner_text(), 'Escape cancels choosing'); 
    # clear a key with Backspace
    pg.locator('#panel [data-a=kbset][data-id="ui:skills"][data-n="0"]').click(); key('Backspace')
    check(ev("() => __SF.kbKeyOf('ui:skills', 'k')") is None, 'Backspace clears a key'); key('k'); check(panel() == 'keys', 'a cleared key opens nothing')
    # persistence per character
    stored = ev("() => Object.keys(localStorage).filter(k => k.startsWith('shardfall.keys.v1.'))")
    check(len(stored) == 1, 'stored per character under one key', stored)
    pg.reload(); pg.wait_for_timeout(700)
    # reload back into the game (continue)
    cont = pg.locator('[data-a=continue],#cc-continue,button:has-text("Continue")').first
    if cont.count(): cont.click(); pg.wait_for_timeout(900)
    check(ev("() => __SF.P && __SF.kbKeyOf('ui:bag', 'b')") == 'h', 'bindings survive a reload')
    # war mode / chat keys stay theirs: Tab is war/peace, Q is next target, Enter is chat; none can be taken over silently
    check(ev("() => __SF.kbKeyOf('act:cycle', 'q')") == 'q', 'Q is the default key for next target')
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150)
    row = '#panel [data-a=kbset][data-id="ui:spells"][data-n="0"]'
    pg.locator(row).click(); key('Tab')
    check(ev("() => __SF.kbKeyOf('ui:spells', 'p')") == 'p', 'Tab (war / peace) cannot be assigned')
    key('Enter'); check(ev("() => __SF.kbKeyOf('ui:spells', 'p')") == 'p', 'Enter (chat) cannot be assigned')
    key('q'); check('already opens' in pg.locator('#panel [role=alert]').inner_text() and ev("() => __SF.kbKeyOf('ui:spells', 'p')") == 'p', 'taking Q from next target asks Replace or Cancel')
    pg.locator('#panel [data-a=kbcancel]').click(); key('Escape')
    # reset
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150); pg.locator('#panel [data-a=kbreset]').click(); pg.wait_for_timeout(100)
    check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'reset restores the default keys')
    # a corrupted store is ignored
    ev("() => { localStorage.setItem(Object.keys(localStorage).find(k => k.startsWith('shardfall.keys.v1.')) || 'shardfall.keys.v1.Keys', '{bad'); __SF.KB.cache = null; }")
    check(ev("() => __SF.kbKeyOf('ui:bag', 'b')") == 'b', 'a damaged store falls back to the defaults')
    # a spell's key survives a reload (spell ids hold a dot: magery.01)
    ev("() => { __SF.KB.cache = null; __SF.kbAssign('spell:magery.04', 'ctrl+j', true); __SF.KB.cache = null; __SF.KB.s = null; }")
    check(ev("() => __SF.kbKeyOf('spell:magery.04', null)") == 'ctrl+j', 'a spell key is still there after the store is read again', ev("() => __SF.kbKeyOf('spell:magery.04', null)"))
    check(not errs, 'no page errors', errs)
    b.close()
# controls overhaul stage 1: the audit's regression probes (offline, controller, simulated online)
import subprocess
for name in ('input.py', 'targeting.py', 'actionbar.py', 'controls.py', 'catalog.py', 'quickbind.py', 'equipslots.py', 'profiles.py', 'mobile.py', 'petwin.py', 'loadout.py', 'macros.py', 'windows.py', 'grid.py', 'integration.py', 'icons.py', 'qa690.py', 'qa708.py', 'bars.py', 'dblclick.py', 'dragbar.py', 'firsthour.py'):   # loadout.py: gear sets and restocking; macros.py: macros; bars.py: the extra bars 2-4; dblclick.py: the classic double-click;   # qa690.py, qa708.py: QA PRs #690 and #708 findings; stage 1, C8 + C9 targeting and precast, C5 action bar, C2 + C3 controls, C6 action catalogue, C4 quick bind, C7 exact-item switching, C11 profiles, C12 mobile, C14 the Pets window, QA 2026-12-18 walking and chat with windows open, two keys along the tile grid, C13 checks across stages, action icons (no lettered discs)
    r = subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), name), f, chrome])
    check(r.returncode == 0, 'tests/keys-smoke/' + name + ' passes')
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
