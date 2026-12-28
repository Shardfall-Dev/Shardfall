# Macros (Asmax 2026-12-26, "Do macros"; docs/design/MACROS.md, src/macros.js): one press runs one step, nothing runs by itself.
#   offline (real page): recording from keys, bar slots and clicks; one step per press in order, round again; a held key is one press; no
#            step without a press; a target step waits for a spell still being prepared; idle starts over; a step whose item is gone is
#            named; editing, naming, clearing; no macro inside a macro; saved with the character; a phone; a controller position.
#   online (simulated: the page's session is a stand-in, owSend is captured): one press sends that step's one command.
# usage: python3 tests/keys-smoke/macros.py Shardfall_vX.html [/path/to/chrome] [screenshot dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.349.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:400]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    def start(ctx, name):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(5000)
        pg.goto('file://' + f, timeout=30000); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(timeout=30000); pg.wait_for_timeout(600)
        pg.evaluate("o => __CC.quick(o)", {'name': name, 'template': 'mage'}); pg.wait_for_timeout(1200)
        pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); __SF.P.skills.magery.v = 1000; __SF.P.skills.hiding.v = 1000; }")
        return pg
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=2 if shots else 1)
    pg = start(ctx, 'Macroweaver'); ev = pg.evaluate
    def press(key): pg.keyboard.press(key); pg.wait_for_timeout(100)
    def click(sel): pg.click(sel); pg.wait_for_timeout(100)
    logs = lambda n=2: ev("n => __SF.LOG.slice(-n).map(l => l.t).join(' | ')", n)
    ran = lambda: ev("() => __SF.INPUT.trace.filter(t => t.src === 'macro').map(t => t.id)")
    clear = lambda: ev("() => { __SF.INPUT.trace.length = 0; }")
    setm = lambda i, m: ev("([i, m]) => { __SF.kitOf().macros[i] = m; __SF.MAC.t[i] = undefined; __SF.kitChanged(); }", [i, m])
    mac = lambda i: ev("i => __SF.kitOf().macros[i]", i)
    sp = ev("() => { const S = __SF; return S.kbDefs().map(d => d[0]).filter(i => i.startsWith('spell:')); }"); check(len(sp) >= 1, 'the mage knows some spells', sp)
    # ---------- the catalogue ----------
    acts = ev("() => __SF.actionList().filter(a => /^act:macro_|^ui:macros$/.test(a.id)).map(a => [a.id, a.cat])"); check(len(acts) == 9 and all(a[1] == 'Macros' for a in acts), 'eight macros and their window are actions', acts)
    ch = ev("() => (__SF.actBarChoices() || []).map(c => c.k + ':' + c.id)"); check('act:macro_1' in ch and 'act:ui_macros' in ch, 'the action bar picker offers them')
    pad = ev("() => { const S = __SF; S.plFresh(); S.plPut({ s: 0, l: 'lt', b: 'up' }, 'act:macro_1'); const r = S.plGet({ s: 0, l: 'lt', b: 'up' }); localStorage.removeItem('shardfall.pad.v1'); S.plFresh(); return r; }"); check(pad == 'act:macro_1', 'a controller position takes one', pad)
    # ---------- recording ----------
    ev("() => __SF.openPanel('kit')"); click('#panel [data-a=open][data-p=macros]'); check(ev("() => document.querySelector('#panel').dataset.kind") == 'macros', 'Macros opens from Gear sets')
    click('#panel [data-a=macrec]'); check(ev("() => { const e = document.querySelector('#macrec'); return !!e && !e.hidden; }") and ev("() => document.querySelector('#panel').hidden"), 'recording closes the window and shows a strip')
    ev("() => { const S = __SF; S.P.hotbar[7] = { k: 'act', id: 'hide' }; S.P.hotbar[8] = { k: 'act', id: 'macro_2' }; S.refreshHud(); }"); pg.wait_for_timeout(300)
    press('8'); press('Shift+q'); click('.abs[data-i="7"]'); press('b'); press('Escape'); press('9')
    r = ev("() => __SF.MAC.rec.s"); check(r == ['act:hide', 'tgt:prevhostile', 'act:hide'], 'a slot key, an action key and a bar click are one step each; windows and other macros are not steps', r)
    # the online bar stands at the top of the screen and lay over the strip: Stop could not be pressed
    ev("() => { const b = document.createElement('div'); b.id = 'owbar'; b.style.cssText = 'position:fixed;left:50%;top:8px;width:600px;height:46px;transform:translateX(-50%);z-index:40'; document.body.appendChild(b); }"); pg.wait_for_timeout(500)
    at = ev("() => { const b = document.querySelector('#macrec [data-a=macstop]'), r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [b.contains(t), r.y]; }"); check(at[0] and at[1] >= 54, 'Stop stands clear of the online bar', at)
    ev("() => document.querySelector('#owbar').remove()"); pg.wait_for_timeout(500)
    if shots: pg.screenshot(path=os.path.join(shots, 'macro-recording.png'))
    ev("() => { __SF.MAC.rec.s.length = 0; }"); [click(q) for q in ('#b-war', '#b-atk', '#b-war')]; b3 = ev("() => __SF.MAC.rec.s.slice()"); check(b3 == ['act:war', 'act:arm', 'act:war'], 'the War and Attack buttons are steps too, once each', b3); ev("r => { __SF.MAC.rec.s = r; }", r)
    click('#macrec [data-a=macstop]'); check(mac(0) == {'n': '', 's': r} and ev("() => document.querySelector('#panel').dataset.kind") == 'macros', 'Stop keeps the steps and shows them', mac(0))
    click('#panel [data-a=macrec]'); check(ev("() => !__SF.MAC.rec"), 'recording over a macro asks once more'); click('#panel [data-a=macrec]'); check(ev("() => !!__SF.MAC.rec"), 'the second press records'); click('#macrec [data-a=macdrop]'); check(mac(0)['s'] == r, 'Cancel keeps the old steps')
    # a controller moves only inside windows: the Macros window stops and cancels a recording too
    click('#panel [data-a=macrec]'); click('#panel [data-a=macrec]'); ev("() => __SF.openPanel('macros')"); pg.wait_for_timeout(150)
    check(ev("() => !!__SF.MAC.rec && !!document.querySelector('#panel [data-a=macstop]')"), 'while recording the Macros window has Stop'); click('#panel [data-a=macdrop]'); check(ev("() => !__SF.MAC.rec && !document.querySelector('#panel [data-a=macstop]')") and mac(0)['s'] == r, 'its Cancel ends the recording')
    # ---------- editing ----------
    pg.select_option('#macpick', 'tgt:self'); click('#panel [data-a=macadd]'); check(mac(0)['s'][-1] == 'tgt:self' and ev("() => document.querySelector('#macpick').value") == 'tgt:self', 'a step can be added from the list')
    click('#panel [data-a=macup][data-k="3"]'); click('#panel [data-a=macdel][data-k="0"]'); check(mac(0)['s'] == ['tgt:prevhostile', 'tgt:self', 'act:hide'], 'steps move and go', mac(0))
    pg.fill('#panel [data-macname="0"]', 'Vanish'); pg.keyboard.press('Tab'); pg.wait_for_timeout(600); check(mac(0)['n'] == 'Vanish' and ev("() => __SF.actionOf('act:macro_1').n") == 'Macro 1: Vanish', 'a macro has a name')
    opts = ev("() => [...document.querySelectorAll('#macpick option')].map(o => o.value)"); check(len(opts) > 60 and not [o for o in opts if o.startswith('act:macro_') or o.startswith('ui:') or o == 'act:pet_dismiss'], 'the list has every action but macros, windows and letting a pet go', len(opts))
    ev("() => __SF.closePanel()")
    # ---------- one press, one step ----------
    setm(0, {'n': 'Vanish', 's': ['tgt:self', 'tgt:clear', 'act:hide']}); ev("() => __SF.kbAssign('act:macro_1', 'ctrl+alt+m', true, 0)"); clear()
    press('Control+Alt+m'); check(ran() == ['tgt:self'], 'the first press runs the first step only', ran()); pg.wait_for_timeout(1500); check(ran() == ['tgt:self'], 'without a press nothing more happens', ran())
    press('Control+Alt+m'); press('Control+Alt+m'); check(ran() == ['tgt:self', 'tgt:clear', 'act:hide'], 'each press runs the next', ran()); press('Control+Alt+m'); check(ran()[-1] == 'tgt:self' and len(ran()) == 4, 'after the last comes the first')
    clear(); pg.keyboard.down('Control'); pg.keyboard.down('Alt'); [pg.keyboard.down('m') for _ in range(6)]; pg.keyboard.up('m'); pg.keyboard.up('Alt'); pg.keyboard.up('Control'); check(len(ran()) == 1, 'a key held down is one press', ran())
    ev("() => { __SF.MAC.t[0] = __SF.GT - 31; }"); clear(); press('Control+Alt+m'); check(ran() == ['tgt:self'], 'after half a minute it starts over', ran())
    ev("() => { __SF.P.hotbar[9] = { k: 'act', id: 'macro_1' }; __SF.refreshHud(); }"); pg.wait_for_timeout(300); lab = lambda: ev("() => document.querySelector('.abs[data-i=\"9\"]').getAttribute('aria-label')"); check('Vanish, step 2 of 3' in lab(), 'the bar slot shows the next step', lab()); clear(); click('.abs[data-i="9"]'); pg.wait_for_timeout(300); check(ran() == ['tgt:clear'] and 'step 3 of 3' in lab(), 'a click on it is one press', [ran(), lab()])
    # ---------- a spell and its target ----------
    ev("() => { __SF.SF.MAGERY.chance = () => 1; }")   # a real cast may fizzle by the dice, even for a master: this is about the steps
    heal = 'spell:magery.04' if 'spell:magery.04' in sp else None; check(bool(heal), 'a healing spell is known', sp)
    setm(1, {'n': 'Heal', 's': [heal, 'tgt:self']}); ev("() => { const P = __SF.P; P.hp = 20; P.mana = 100; for (const i of ['garlic','ginseng','spidersilk','mandrake']) if (__SF.SF.ITEMS[i]) __SF.SF.addItem(P.pack, __SF.SF.newItem(i, 20)); __SF.macRun(1); }"); clear()
    check(ev("() => !!__SF.P.prep"), 'the spell is being prepared', logs()); ev("() => __SF.macRun(1)"); check(ev("() => __SF.macAt(1)") == 1, 'pressed too early: it stays on the target step', logs())
    pg.wait_for_function("() => !!__SF.P.held", timeout=8000); hp = ev("() => __SF.P.hp"); pg.wait_for_timeout(500); check(ev("() => !!__SF.P.held"), 'and the spell waits for the press'); ev("() => __SF.macRun(1)"); pg.wait_for_timeout(300); check(ev("() => __SF.P.hp") > hp and ev("() => __SF.macAt(1)") == 0, 'the next press releases it on yourself', [hp, ev("() => __SF.P.hp"), logs()])
    # ---------- what is gone; saved ----------
    setm(2, {'n': '', 's': ['eq:999999', 'tgt:clear']}); clear(); ev("() => __SF.macRun(2)"); check(ran() == [] and 'no longer with you' in logs(1), 'a step whose item is gone is named', logs(1)); ev("() => __SF.macRun(2)"); check(ran() == ['tgt:clear'], 'and the next press goes on')
    kept = ev("() => { __SF.save(); return JSON.stringify(__SF.kitOf().macros); }"); pg.reload(timeout=30000); pg.wait_for_timeout(700)
    raw = ev("() => { for (let i = 0; i < localStorage.length; i++) { try { const o = JSON.parse(localStorage.getItem(localStorage.key(i))); if (o && o.char && o.char.kit) return JSON.stringify(o.char.kit.macros); } catch (_) { } } return null; }"); check(raw == kept, 'macros are in the save')
    c = ev("() => SF_LOADOUT.clean(__SF.SF, { sets: [], stock: [], macros: [{ n: '<b>', s: ['act:macro_1', 'slot:3', 'tgt:self', 'x'] }, 5, { s: [] }] }).macros"); check(c == [{'n': 'b', 's': ['tgt:self']}] + [None] * 7, 'a damaged or hand-made list is cleaned', c)
    ctx.close()
    # ---------- a phone, then online ----------
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=3 if shots else 1, is_mobile=True, has_touch=True); pg = start(ctx, 'Pocketweaver'); ev = pg.evaluate
    ev("h => { const S = __SF; S.kitOf().macros[0] = { n: 'Heal me', s: [h, 'tgt:self', 'act:firstaid'] }; S.kitChanged(); S.openPanel('macros'); }", heal); pg.wait_for_timeout(200)
    box = ev("() => { const r = document.querySelector('#panel').getBoundingClientRect(), b = [...document.querySelectorAll('#panel .kitrow .btn, #panel .ktb .btn')].map(e => e.getBoundingClientRect()); return { in: r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, h: Math.min(...b.map(x => x.height)), over: b.some(x => x.right > r.right + 1) }; }"); check(box['in'] and box['h'] >= 34 and not box['over'], 'phone: the window fits', box)
    if shots: pg.screenshot(path=os.path.join(shots, 'macros-phone.png'))
    pg.tap('#panel [data-a=assign]'); pg.wait_for_timeout(150); pg.tap('#tusheet [data-slot="2"]'); pg.wait_for_timeout(100); check(ev("() => (__SF.P.hotbar[2] || {}).id") == 'macro_1', 'phone: it goes on the bar')
    ev("""() => { const S = __SF, P = S.P; S.closePanel(); P.hp = 20; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, economy: true, magic: true, pets: true, stealth: true, kit: true, kitSent: '', remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      S.kitOf().macros[0] = { n: 'Go', s: ['act:hide', 'act:war', 'act:war'] }; S.kitChanged(); }"""); ev("() => { window.__sent.length = 0; }")
    n = lambda: ev("() => window.__sent.filter(m => !['kit', 'hotbar', 'move', 'ping'].includes(m.type)).map(m => m.type)")
    seq = []
    for _ in range(3): ev("() => __SF.macRun(0)"); seq.append(len(n()))
    check(seq == [1, 2, 3], 'online: one press sends one command', [seq, n()]); pg.wait_for_timeout(1500); check(len(n()) == 3, 'online: without a press nothing is sent', n())
    ev("() => __SF.kitSync()"); good = ev("() => window.__sent.filter(m => m.type === 'kit').map(m => __SF.ONP.parseClient(JSON.stringify(m)).ok)"); check(good and all(good), 'online: the list the server keeps is one the protocol takes', good)
    ev("() => __SF.owStdOnw(null)"); ctx.close()
    check(not errs, 'no page errors', errs[:5]); b.close()
print(('FAILED: ' + str(len(fails))) if fails else 'all macro checks passed'); sys.exit(1 if fails else 0)
