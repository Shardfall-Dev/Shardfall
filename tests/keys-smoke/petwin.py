# Controls stage C14 (Asmax 2026-12-18; docs/controls/PETS_WINDOW.md, src/petwin.js, shared/petorders.js): the Pets window.
#   offline (real page): the HUD paw button shows only with pets; Shift+P, the menu and the button open the window; All orders and
#            per-pet orders (with the control roll at full skill); Guard goes for a creature hunting you; Stop drops the target and
#            stands; Release asks once more; the window moves by its title bar and keeps its place; Escape closes it.
#   binds: act:pet_guard / act:pet_stop / ui:pets are in the key list (category Pets), the bar picker and the pad picker; a key
#          runs them; Quick Bind finds the action under a window button; the controller's focus walks the window's buttons.
#   online (simulated: the page's session is a stand-in, owSend is captured, no server answers): each button and key sends exactly
#          one pet command with the op and nid the server expects; nothing runs the offline rules.
# usage: python3 tests/keys-smoke/petwin.py Shardfall_vX.html [/path/to/chrome] [screenshot dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:400]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2 if shots else 1)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; k = pg.keyboard
    ev("o => __CC.quick(o)", {'name': 'Petwarden', 'template': 'mage'}); pg.wait_for_timeout(1200)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); const P = __SF.P; P.skills.animaltaming.v = 1000; P.skills.animallore.v = 1000; P.hp = P.max = 5000; }")
    def press(key): k.press(key); pg.wait_for_timeout(150)
    lastlog = lambda: ev("() => __SF.LOG.length ? __SF.LOG[__SF.LOG.length - 1].t : ''")
    vis = lambda sel: ev("s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }", sel)
    pg.wait_for_timeout(400)
    check(not vis('#b-pets') and ev("() => { const b = document.querySelector('#b-pets'); return !b || b.getClientRects().length === 0; }"), 'no pets: the HUD Pets button is hidden (not drawn at all)')
    check(not ev("() => !!document.querySelector('#menuScr [data-pw=open]')"), 'no pets: the game menu keeps its six entries')
    # ---------- binds: the catalogue, the key list, the bar picker, the pad picker ----------
    acts = ev("() => Object.fromEntries(__SF.actionList().filter(a => /^act:pet_|^ui:pets$/.test(a.id)).map(a => [a.id, a.cat]))")
    for i in ['act:pet_attack', 'act:pet_guard', 'act:pet_follow', 'act:pet_stay', 'act:pet_stop', 'act:pet_dismiss', 'ui:pets']:
        check(acts.get(i) == 'Pets', i + ' is an action in the Pets category', acts)
    defs = ev("() => __SF.kbDefs().filter(d => /^act:pet_|^ui:pets$/.test(d[0])).map(d => [d[0], d[2], d[3]])")
    check(any(d[0] == 'ui:pets' and d[1] == 'shift+p' for d in defs) and all(d[2] == 'Pets' for d in defs), 'the key list has the Pets window (Shift+P) and every pet order under Pets', defs)
    dup = ev("() => { const seen = {}, out = []; for (const d of __SF.kbDefs()) { for (const v of [d[2], d[5]]) { if (!v) continue; if (seen[v]) out.push([v, seen[v], d[0]]); else seen[v] = d[0]; } } return out; }")
    check(not dup, 'no two default keys clash (Shift+P is free)', dup)
    ch = ev("() => (__SF.actBarChoices() || []).map(c => c.k + ':' + c.id)")
    check(all(x in ch for x in ['act:pet_guard', 'act:pet_stop', 'act:pet_attack', 'act:ui_pets']), 'the action bar picker offers Guard, Stop, Kill and the Pets window', [x for x in ch if 'pet' in x])
    pad = ev("() => { const S = __SF, out = {}; for (const id of ['act:pet_guard', 'act:pet_stop', 'ui:pets']) { S.plFresh(); out[id] = S.plPut ? (S.plPut({ s: 0, l: 'lt', b: 'up' }, id), S.plGet({ s: 0, l: 'lt', b: 'up' })) : null; } localStorage.removeItem('shardfall.pad.v1'); S.plFresh(); return out; }")
    check(all(pad.get(i) == i for i in ['act:pet_guard', 'act:pet_stop', 'ui:pets']), 'a controller position takes the pet orders and the Pets window', pad)
    # ---------- the window with no pets ----------
    press('Shift+P'); check(vis('#petwin'), 'Shift+P opens the Pets window', lastlog())
    check('no pets' in ev("() => document.querySelector('#petwin .pwb').textContent").lower(), 'with no pets it says how to get one')
    press('Escape'); check(not vis('#petwin'), 'Escape closes it')
    # ---------- two pets ----------
    ok = ev("""() => { const S = __SF, P = S.P, out = []; for (const [dx, dy] of [[1.2, .3], [-1.2, .3], [.3, 1.2], [.3, -1.2], [1.6, 1.6], [-1.6, -1.6], [2, 0], [0, 2]]) { if (out.length >= 2) break;
        const m = S.spawnMon('hound', P.x + dx, P.y + dy); if (!m) continue; m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect; if (!S.los(P, m)) { m.gone = true; S.ents.splice(S.ents.indexOf(m), 1); continue; }
        m.kind = 'pet'; m.order = 'follow'; m.loyal = 10; m.owner = P.charId || null; m.name = out.length ? 'your hound Brack' : 'your hound Mira'; m.target = null; out.push(m); }
      window.__pets = out; return out.length; }""")
    check(ok == 2, 'two test pets placed', ok)
    pg.wait_for_timeout(400)
    check(vis('#b-pets'), 'with pets the HUD Pets button shows')
    check(ev("() => !!document.querySelector('#menuScr [data-pw=open]')"), 'with pets the game menu has a Pets entry')
    pg.click('#b-pets'); pg.wait_for_timeout(300)
    check(vis('#petwin') and ev("() => document.querySelectorAll('#petwin .pwrow').length") == 2, 'the button opens the window with one row per pet')
    order = lambda i: ev("i => window.__pets[i].order", i)
    def click(sel): pg.click(sel); pg.wait_for_timeout(150)
    click('#petwin .pwall [data-c=stay]'); check(order(0) == 'stay' and order(1) == 'stay', 'All Stay: both stay', [order(0), order(1)])
    click('#petwin .pwrow[data-i="0"] [data-pw=one][data-c=follow]'); check(order(0) == 'follow' and order(1) == 'stay', 'a row\'s Follow orders that pet only', [order(0), order(1)])
    tr = ev("() => __SF.INPUT.trace.filter(t => t.src === 'window').map(t => t.id)")
    check('act:pet_stay' in tr and 'act:pet_follow' in tr, 'window buttons run the same action ids (traced)', tr)
    # Guard: a hound hunting you
    foe = ev("""() => { const S = __SF, P = S.P; let m = null; for (const [dx, dy] of [[4, 1], [-4, 1], [1, 4], [1, -4], [3, 3]]) { m = S.spawnMon('rat', P.x + dx, P.y + dy); if (m) { m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect; if (S.los(P, m)) break; m.gone = true; S.ents.splice(S.ents.indexOf(m), 1); m = null; } }
      if (!m) return false; m.target = P; m.state = 'chase'; window.__foe = m; return true; }""")
    check(foe, 'a creature hunting you is placed')
    click('#petwin .pwall [data-c=guard]'); check(order(0) == 'guard' and order(1) == 'guard', 'All Guard me: both guard', [order(0), order(1)])
    ev("() => { window.__foe.target = __SF.P; }"); pg.wait_for_timeout(1500)
    g = ev("() => window.__pets.map(p => ({ o: p.order, t: p.tgt === window.__foe || (window.__foe.hp <= 0 || window.__foe.gone) }))")
    check(all(x['o'] == 'guard' and x['t'] for x in g), 'guarding pets go for the creature hunting you (and stay on guard)', g)
    # Stop: drop the target, stand
    ev("() => { const S = __SF, f = window.__foe; if (f.gone || f.hp <= 0 || f.kind !== 'mon') { const m = S.spawnMon('rat', S.P.x + 3, S.P.y + 1); if (m) { m.x = S.P.x + 3; m.y = S.P.y + 1; m.sect = S.P.sect; window.__foe = m; } } window.__foe.hp = window.__foe.max = 99999; for (const p of window.__pets) { p.order = 'attack'; p.tgt = window.__foe; } }")
    click('#petwin .pwall [data-c=halt]')
    st = ev("() => window.__pets.map(p => [p.order, !!p.tgt])"); check(all(x == ['halt', False] for x in st), 'All Stop: both stop and drop their target', st)
    pos0 = ev("() => window.__pets.map(p => [p.x, p.y])"); ev("() => { __SF.P.x += 3; }"); pg.wait_for_timeout(900)
    pos1 = ev("() => window.__pets.map(p => [p.x, p.y])"); ev("() => { __SF.P.x -= 3; }")
    check(all(abs(a[0] - b2[0]) + abs(a[1] - b2[1]) < .05 for a, b2 in zip(pos0, pos1)) and ev("() => window.__pets.every(p => p.order === 'halt' && !p.tgt)"), 'stopped pets stand passive while you walk off', [pos0, pos1])
    check('stopped' in ev("() => document.querySelector('#petwin .pwrow .pwst').textContent"), 'the row shows the order now', ev("() => document.querySelector('#petwin .pwrow .pwst').textContent"))
    # Kill on the selection
    ev("() => { __SF.P.sel = window.__foe; }"); click('#petwin .pwall [data-c=attack]')
    check(order(0) == 'attack' and ev("() => window.__pets[0].tgt === window.__foe"), 'All Kill: attack the selection', [order(0), lastlog(), ev("() => [window.__foe.kind, window.__foe.hp, !!window.__foe.gone]")])
    ev("() => { __SF.P.sel = null; for (const p of window.__pets) { p.order = 'follow'; p.tgt = null; } }")
    # a key bound to Guard
    ev("() => __SF.kbAssign('act:pet_guard', 'ctrl+alt+g', true, 0)"); press('Control+Alt+g')
    check(order(0) == 'guard' and order(1) == 'guard', 'a key bound to act:pet_guard orders Guard', [order(0), order(1), lastlog()])
    ev("() => __SF.kbAssign('act:pet_stop', 'ctrl+alt+h', true, 0)"); press('Control+Alt+h'); check(order(0) == 'halt', 'a key bound to act:pet_stop orders Stop', order(0))
    pg.wait_for_timeout(1100)
    check('Ctrl+Alt+G' in ev("() => document.querySelector('#petwin .pwall [data-c=guard] kbd').textContent").replace(' ', ''), 'the window shows the key on its button', ev("() => document.querySelector('#petwin .pwall [data-c=guard] kbd').textContent"))
    # Quick Bind finds the action under a window button
    qb = ev("() => [__SF.qbOf(document.querySelector('#petwin .pwall [data-c=guard]')), __SF.qbOf(document.querySelector('#petwin .pwrow [data-pw=one][data-c=halt]')), __SF.qbOf(document.querySelector('#b-pets'))].map(h => h && h.id)")
    check(qb == ['act:pet_guard', 'act:pet_stop', 'ui:pets'], 'Quick Bind: hovering a window button binds its action', qb)
    # the controller's highlight walks the window
    pad = ev("() => { const S = __SF; S.gpSetFocus(null); return [S.gpScope() && S.gpScope().id]; }")
    foc = lambda: ev("() => __SF.GP.focus && (__SF.GP.focus.dataset.id || __SF.GP.focus.dataset.pw)")
    ev("() => { __SF.gpNav(0, 1); }"); ev("() => { __SF.gpNav(0, 1); }"); f1 = foc()
    ev("() => { __SF.gpNav(1, 0); }"); f2 = foc()
    check(pad == ['petwin'] and f1 and f2 and f1 != f2, 'the controller highlight works inside the Pets window', [pad, f1, f2])
    ev("() => { const b = document.querySelector('#petwin .pwall [data-c=follow]'); __SF.gpSetFocus(b); __SF.GP.focus.click(); }"); pg.wait_for_timeout(150)
    check(order(0) == 'follow', 'A on a highlighted button presses it', order(0)); ev("() => __SF.gpSetFocus(null)")
    if shots: pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(shots, 'pets-window-desktop.png'))
    # moving: by the title bar, kept
    box = ev("() => { const r = document.querySelector('#petwin .pwh').getBoundingClientRect(); return [r.left + 30, r.top + 12]; }")
    pg.mouse.move(box[0], box[1]); pg.mouse.down(); pg.mouse.move(box[0] - 300, box[1] + 120, steps=6); pg.mouse.up(); pg.wait_for_timeout(100)
    at = ev("() => { const r = document.querySelector('#petwin').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }")
    press('Shift+P'); press('Shift+P'); at2 = ev("() => { const r = document.querySelector('#petwin').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }")
    check(at == at2 and abs(at[1] - (box[1] - 12 + 120)) < 30, 'it moves by its title bar and opens where it was left', [box, at, at2])
    # the control slots filled, each pet's own, and the followers that are not standing here (a ridden horse, a spirit)
    sl = ev("""() => { const S = __SF, P = S.P, txt = () => { S.pwRender(); return document.querySelector('#petwin').innerText; }, a = txt(), want = S.petCount(); P.petGhosts = [{ type: 'horse', name: 'your horse' }]; const b = txt(), w2 = S.petCount(); P.petGhosts = []; txt(); return { a, b, want, w2 }; }""")
    check(f"Control slots: {sl['want']} of 5 filled" in sl['a'] and ' slot' in sl['a'].split('filled')[1], 'the window counts the control slots', sl)
    check(sl['w2'] == sl['want'] + 1 and f"Control slots: {sl['w2']} of 5 filled" in sl['b'] and 'spirit is with you' in sl['b'], 'a pet spirit is shown with the slot it fills', sl)
    # Release asks once more
    n0 = ev("() => __SF.ents.filter(e => e.kind === 'pet' && !e.gone).length")
    click('#petwin .pwrow[data-i="1"] [data-pw=release]')
    check(ev("() => __SF.ents.filter(e => e.kind === 'pet' && !e.gone).length") == n0 and 'Sure' in ev("() => document.querySelector('#petwin .pwrow[data-i=\"1\"] [data-pw=release]').textContent"), 'Release asks once more first')
    click('#petwin .pwrow[data-i="1"] [data-pw=release]')
    check(ev("() => __SF.ents.filter(e => e.kind === 'pet' && !e.gone).length") == n0 - 1 , 'the second press releases that pet only', ev("() => window.__pets.map(p => !!p.gone)"))
    check(ev("() => window.__pets[0].gone !== true && window.__pets[1].gone === true || !__SF.ents.includes(window.__pets[1])"), 'the other pet stays')
    # ---------- online (simulated session) ----------
    ev("""() => { const S = __SF; window.__sent = [];
      const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      const p = window.__pets[0]; p.online = true; p.nid = 55; p.order = 'follow';
      const q = Object.assign({}, p, { id: 1e6 + 56, nid: 56, name: 'your hound Kell', gone: false }); S.ents.push(q); window.__pets[1] = q;
      const m = { kind: 'mon', online: true, id: 1e6 + 77, nid: 77, type: 'deer', name: 'a deer', x: S.P.x + 1.5, y: S.P.y + .5, sect: 0, hp: 20, max: 20, state: 'idle', buf: [] };
      S.ents.push(m); window.__deer = m; }""")
    pg.wait_for_timeout(400)
    on = ev("() => { const S = __SF; S.owPetNews({ k: 'pet', ph: 'slots', used: 4, off: [{ type: 'horse', why: 'spirit' }] }); S.pwRender(); return document.querySelector('#petwin').innerText; }")
    check('Control slots: 4 of 5 filled' in on and 'spirit is with you' in on, 'online: the window shows the count the server sent', on)
    sent = lambda: ev("() => window.__sent.filter(m => m.type === 'pet').map(m => m.p)")
    def oclick(sel): ev("() => { window.__sent.length = 0; }"); click(sel); return sent()
    r = oclick('#petwin .pwall [data-c=guard]'); check(r == [{'op': 'guard'}], 'online: All Guard me sends one pet guard (no nid: all)', r)
    r = oclick('#petwin .pwall [data-c=halt]'); check(r == [{'op': 'halt'}], 'online: All Stop sends one pet halt', r)
    r = oclick('#petwin .pwrow[data-i="1"] [data-pw=one][data-c=stay]'); check(r == [{'op': 'stay', 'nid': 56}], 'online: a row\'s Stay names that pet', r)
    r = oclick('#petwin .pwrow[data-i="0"] [data-pw=one][data-c=guard]'); check(r == [{'op': 'guard', 'nid': 55}], 'online: a row\'s Guard names that pet', r)
    ev("() => { __SF.P.sel = window.__deer; }")
    r = oclick('#petwin .pwall [data-c=attack]'); check(r == [{'op': 'attack', 'at': 77}], 'online: All Kill sends attack at the selection', r)
    r = oclick('#petwin .pwrow[data-i="0"] [data-pw=one][data-c=attack]'); check(r == [{'op': 'attack', 'nid': 55, 'at': 77}], 'online: a row\'s Kill sends that pet at the selection', r)
    ev("() => { __SF.P.sel = null; window.__sent.length = 0; }"); press('Control+Alt+g'); r = sent(); check(r == [{'op': 'guard'}], 'online: the Guard key sends one pet guard', r)
    ev("() => { window.__sent.length = 0; }"); press('Control+Alt+h'); r = sent(); check(r == [{'op': 'halt'}], 'online: the Stop key sends one pet halt', r)
    check(ev("() => window.__pets[0].order") == 'follow', 'online: the page never runs the offline order itself (the server answers with order news)', ev("() => window.__pets[0].order"))
    ev("() => { window.__sent.length = 0; }"); click('#petwin .pwrow[data-i="1"] [data-pw=release]'); r1 = sent(); click('#petwin .pwrow[data-i="1"] [data-pw=release]'); r2 = sent()
    check(r1 == [] and r2 == [{'op': 'release', 'nid': 56}], 'online: Release asks once more, then sends one release with the nid', [r1, r2])
    ev("() => __SF.owStdOnw(null)")
    check(not errs, 'no page errors', errs[:5])
    b.close()
print(('FAILED: ' + str(len(fails))) if fails else 'all petwin checks passed'); sys.exit(1 if fails else 0)
