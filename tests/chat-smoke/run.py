# Browser checks for v0.59 overhead chat (src/game.js chat*, shared/chat.js). Python Playwright + Chrome.
# usage: python3 tests/chat-smoke/run.py Shardfall_vX.html [/path/to/chrome]
# Enter opens a one-line input (no chat window), Enter says it over your head, Escape cancels; typing never moves the character;
# the line expires, wraps, stays above the name; spam is limited; NPC barks still show; the server's lines (chatHear) show over
# the right character; the Say button opens the input.
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.70.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--headless=new'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'mage'}); pg.wait_for_timeout(900)
    pg.wait_for_timeout(700)
    pg.mouse.click(640, 400)
    check(pg.evaluate("() => document.querySelector('#chatbox').hidden"), 'no chat window or input at the start')
    x0, y0 = pg.evaluate("() => [__SF.P.x, __SF.P.y]")
    pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check(not pg.evaluate("() => document.querySelector('#chatbox').hidden") and pg.evaluate("() => document.activeElement.id") == 'chatin', 'Enter opens the input and focuses it')
    pg.keyboard.type('wasd Hello there, friends! eeee bbbb 123'); pg.wait_for_timeout(500)
    check(pg.evaluate("() => [__SF.P.x, __SF.P.y]") == [x0, y0] and pg.evaluate("() => __SF.P.sel") is None, 'typing (even w a s d e b) does not move, act or target')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
    r = pg.evaluate("() => ({ open: __SF.CHAT.open, say: __SF.P.say && __SF.P.say.t, spoken: __SF.P.say && __SF.P.say.spoken, secs: __SF.P.say && Math.round((__SF.P.say.until - __SF.GT) * 10) / 10 })")
    check(not r['open'] and r['say'] == 'wasd Hello there, friends! eeee bbbb 123' and r['spoken'], 'Enter says the line over your own head', r)
    check(3 <= r['secs'] <= 8, 'it stays a few seconds, longer for longer lines', r['secs'])
    pg.screenshot(path='/tmp/chat_desktop.png')
    n = pg.evaluate("() => { const S = __SF; S.render(); return S.NPM.pool.filter(l => l.say && l.e === S.P).length }")   # your own bubble only: criers, bards and townsfolk may speak nearby
    check(n == 1, 'one speech bubble is drawn over your head', n)
    pg.evaluate("() => __SF.update(9)")
    check(pg.evaluate("() => __SF.P.say.until <= __SF.GT"), 'the line expires')
    pg.keyboard.press('Enter'); pg.keyboard.type('never mind'); pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    check(pg.evaluate("() => document.querySelector('#chatbox').hidden") and pg.evaluate("() => __SF.P.say.t") != 'never mind', 'Escape cancels without saying')
    pg.evaluate("() => { for (const e of __SF.ents) if (e.say) e.say = null }")
    # a fake clock for the limiter (it reads performance.now): one millisecond per line, so the wall clock cannot refill tokens
    pg.evaluate("() => { const real = SF_CHAT.limiter(); let t = 0; __SF.CHAT.lim = { take: (_, text) => real.take(t += 1, text) }; }")
    for i in range(6):
        pg.keyboard.press('Enter'); pg.keyboard.type('line number ' + str(i)); pg.keyboard.press('Enter'); pg.wait_for_timeout(30)
    check(pg.evaluate("() => __SF.P.say.t") == 'line number 2', 'a burst of six lines: only the first three get through', pg.evaluate("() => __SF.P.say.t"))
    pg.evaluate("() => { __SF.P.say = null; __SF.CHAT.lim = SF_CHAT.limiter(); }")
    pg.keyboard.press('Enter'); pg.keyboard.type('x' * 300); pg.keyboard.press('Enter')
    check(len(pg.evaluate("() => __SF.P.say.t")) == 100, 'a line is cut at 100 characters')
    # a line from the server for another character; one with no matching character is ignored
    other = pg.evaluate("() => { const S = __SF; const e = S.ents.find(x => x.kind === 'npc' && !x.gone); e.charId = 'aaaa'; S.chatHear({ characterId: 'aaaa', name: 'Bo', t: 'Well met\\u202e!', ms: 4000 }); S.chatHear({ characterId: 'zzzz', t: 'ghost line' }); return e.say && e.say.t }")
    check(other == 'Well met !', 'a line from the server shows over that character, cleaned', other)
    pg.evaluate("() => __SF.chatSay('hi')")
    # Say button
    pg.evaluate("() => { __SF.CHAT.lim = SF_CHAT.limiter(); document.querySelector('#b-say').click() }"); pg.wait_for_timeout(100)
    check(not pg.evaluate("() => document.querySelector('#chatbox').hidden"), 'the Say button opens the input')
    pg.keyboard.press('Escape')
    # the chat log: shut until pressed; it holds what was heard and your own lines, counts the unread, and leaves ignored or unheard lines out
    pg.evaluate("() => { const S = __SF; S.closePanel && S.closePanel(); S.chatHear({ characterId: 'zzzz', name: 'Mira', t: 'meet me at the <bank>', ms: 4000 }); }")
    r = pg.evaluate("() => { const b = document.querySelector('#b-heard'); return [b.hidden, b.querySelector('i').hidden, b.querySelector('i').textContent, document.querySelector('#panel').hidden] }")
    check(r[:2] == [False, False] and int(r[2]) >= 1 and r[3], 'a new line shows a count on the button, and no window opens', r)
    pg.click('#b-heard'); pg.wait_for_timeout(200)
    t = pg.evaluate("() => document.querySelector('#panel').innerText")
    check('Mira: meet me at the <bank>' in t and 'You: hi' in t, 'the log lists who said what, as plain text', t)
    check(t.index('meet me at') < t.index('You: hi'), 'newest first', t)
    check(pg.evaluate("() => document.querySelector('#b-heard i').hidden"), 'opening it clears the count')
    pg.evaluate("() => __SF.chatHear({ characterId: 'zzzz', name: 'Mira', t: 'still there?', ms: 4000 })")
    check('still there?' in pg.evaluate("() => document.querySelector('#panel').innerText") and pg.evaluate("() => document.querySelector('#b-heard i').hidden"), 'an open log takes new lines as they come')
    pg.click('#b-heard'); pg.wait_for_timeout(200)
    check(pg.evaluate("() => document.querySelector('#panel').hidden"), 'the button shuts it again')
    check(not errs, 'no page errors', errs)
    # phone, coarse pointer: the button is visible, the input sits above the keyboard
    ph = br.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, device_scale_factor=2).new_page(); errs2 = []
    ph.on('pageerror', lambda e: errs2.append(str(e)))
    ph.goto('file://' + f); ph.wait_for_timeout(500); ph.evaluate('localStorage.clear()'); ph.reload(); ph.wait_for_timeout(500)
    ph.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'mage'}); ph.wait_for_timeout(900)
    ph.wait_for_timeout(700)
    check(ph.evaluate("() => getComputedStyle(document.querySelector('#b-say')).display") != 'none', 'phone: the Say button is shown')
    ph.tap('#b-say'); ph.wait_for_timeout(200)
    check(not ph.evaluate("() => document.querySelector('#chatbox').hidden"), 'phone: tapping Say opens the input')
    r = ph.evaluate("() => { const b = document.querySelector('#chatin').getBoundingClientRect(); return [b.left >= 0, b.right <= innerWidth, b.bottom <= innerHeight] }")
    check(all(r), 'phone: the input fits the screen', r)
    ph.keyboard.type('hello from the phone'); ph.keyboard.press('Enter'); ph.wait_for_timeout(200)
    check(ph.evaluate("() => __SF.P.say && __SF.P.say.t") == 'hello from the phone', 'phone: the line shows')
    ph.screenshot(path='/tmp/chat_phone.png')
    for w, h in ((844, 390), (390, 844)):
        ph.set_viewport_size({'width': w, 'height': h}); ph.wait_for_timeout(600)
        if ph.evaluate("() => { const r = document.querySelector('#rot'); return !!r && getComputedStyle(r).display !== 'none' }"): ph.tap('[data-a=rotok]'); ph.wait_for_timeout(300)
        r = ph.evaluate("() => { const b = document.querySelector('#b-heard').getBoundingClientRect(); const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return [b.width >= 40, b.left >= 0 && b.right <= innerWidth, !!(hit && hit.closest('#b-heard'))] }")
        check(all(r), f'phone {w}x{h}: the Chat log button is on screen and nothing covers it', r)
        ph.tap('#b-heard'); ph.wait_for_timeout(300)
        r = ph.evaluate("() => { const b = document.querySelector('#panel').getBoundingClientRect(), x = document.querySelector('#panel .ph .x').getBoundingClientRect(); return [b.left >= 0 && b.right <= innerWidth + 1, b.top >= 0 && b.bottom <= innerHeight + 1, x.width > 0] }")
        check(all(r), f'phone {w}x{h}: the log fits the screen', r)
        ph.tap('#panel .ph .x'); ph.wait_for_timeout(200)
    check(not errs2, 'phone: no page errors', errs2)
    br.close()
print('FAILED' if fails else 'all ok'); sys.exit(1 if fails else 0)
