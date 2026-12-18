# Controls stage C7: weapon and item switching by exact item (src/equipslots.js), in the real built page.
# Offline: browser gameplay through the game's own equip path. Online: a stand-in session (the commands the page sends are captured;
# no server answers, so nothing here claims what a real server did). Nothing here is a hardware check.
# usage: python3 tests/keys-smoke/equipslots.py Shardfall_vX.html [/path/to/chrome]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:300]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Swapper', 'template': 'warrior'}); pg.wait_for_timeout(1000)
    ev = pg.evaluate
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    # an armoury: two longswords that differ only in metal, a third the same as the first, a mace, a two-handed bow, a buckler
    ev("""() => { const S = __SF, SF = S.SF, P = S.P; P.str = 100; P.hotbar = new Array(12).fill(null);
      const mk = (id, x) => { const it = Object.assign(SF.newItem(id, 1), x || {}); P.pack.items.push(it); return it.uid; };
      window.U = { a: mk('sword', { material: 'iron' }), b: mk('sword', { material: 'valorite' }), c: mk('sword', { material: 'iron' }), mace: mk('mace'), bow: mk('shortbow'), buck: mk('buckler'), start: P.equip.weapon.uid };
      P.pack.ver++; S.refreshHud(); }""")
    U = ev("() => window.U")
    trace = lambda: ev("() => __SF.INPUT.trace.map(t => t.id + '/' + t.src)")
    clear = lambda: ev("() => { __SF.INPUT.trace.length = 0; __SF.EQS.last = null; }")
    wpn = lambda: ev("() => __SF.P.equip.weapon && __SF.P.equip.weapon.uid")
    shd = lambda: ev("() => __SF.P.equip.shield && __SF.P.equip.shield.uid")
    last = lambda: ev("() => __SF.EQS.last && __SF.EQS.last.res")
    cls = lambda i: ev(f"() => {{ __SF.ABX.sig.fill(null); __SF.refreshHud(); return document.querySelector('#abar .abs[data-i=\"{i}\"]').className; }}")
    press = lambda k: (pg.keyboard.press(k), pg.wait_for_timeout(80))
    # --- dragging gear onto the bar makes a shortcut to that very item; nothing moves ---
    before = ev("() => __SF.P.pack.items.map(i => i.uid).join()")
    ev(f"() => {{ __SF.eqDrop('pack:{U['a']}', 0); __SF.eqDrop('pack:{U['b']}', 1); __SF.eqDrop('pack:{U['bow']}', 2); __SF.eqDrop('pack:{U['buck']}', 3); __SF.eqDrop('eq:weapon', 4); }}")
    hb = ev("() => __SF.P.hotbar.slice(0, 5)")
    check(hb[0] == {'k': 'eq', 'id': 'sword', 'ref': str(U['a'])} and hb[1] == {'k': 'eq', 'id': 'sword', 'ref': str(U['b'])}, 'two same-kind swords make two different shortcuts, each naming its own item', hb)
    check(hb[4] == {'k': 'eq', 'id': 'sword', 'ref': str(U['start'])}, 'a worn piece dragged from the paper doll makes a shortcut too', hb[4])
    check(ev("() => __SF.P.pack.items.map(i => i.uid).join()") == before and wpn() == U['start'], 'making a shortcut moved, used or equipped nothing')
    check('equipped' in cls(4) and 'equipped' not in cls(0), 'the slot of the piece in hand is marked equipped (corner mark), the others are not')
    # --- one press, one intent, exactly that item ---
    clear(); press('1')
    check(trace() == ['slot:1/key'] and wpn() == U['a'] and last() == 'equipped', 'key 1 equips sword A (one intent)', [trace(), wpn(), last()])
    check(any(i == U['start'] for i in ev("() => __SF.P.pack.items.map(i => i.uid)")), 'the sword it replaced went to the backpack')
    clear(); press('2'); check(wpn() == U['b'], 'key 2 equips sword B, the valorite one, not another longsword', wpn())
    clear(); press('2'); check(wpn() == U['b'] and last() == 'already', 'pressing it again does nothing (already in hand)', last())
    clear(); ev("() => __SF.P.hotbar[1]"); pg.keyboard.down('2'); pg.wait_for_timeout(300); pg.keyboard.up('2'); check(trace() == ['slot:2/key'], 'a held key is one intent', trace())
    # --- two hands and shields: the game's own displacement rules ---
    press('4'); check(shd() == U['buck'], 'key 4 equips the buckler', shd())
    press('3'); check(wpn() == U['bow'] and not shd(), 'the two-handed bow takes both hands: the buckler goes to the pack', [wpn(), shd()])
    press('4'); check(shd() == U['buck'] and wpn() != U['bow'], 'the buckler back: the bow goes to the pack', [wpn(), shd()])
    # --- a key bound straight to an item, independent of the slots ---
    msg = ev(f"() => __SF.kbAssign('eq:{U['mace']}', 'ctrl+m', false, 0)")
    check(msg == '', 'Ctrl+M can be bound straight to the mace', msg)
    check(ev(f"() => __SF.kbDefs().some(d => d[0] === 'eq:{U['mace']}' && d[3] === 'Equipment' && /Mace/i.test(d[1]))"), 'the Controls list has the mace under Equipment')
    names = ev("() => __SF.kbDefs().filter(d => d[3] === 'Equipment').map(d => d[1])")
    check(len(set(names)) == len(names), 'identical items get distinct names in the Controls list', names)
    clear(); pg.keyboard.press('Control+m'); pg.wait_for_timeout(80)
    check(trace() == [f"eq:{U['mace']}/key"] and wpn() == U['mace'], 'Ctrl+M equips the mace', [trace(), wpn()])
    ev(f"() => {{ __SF.P.hotbar[0] = {{ k: 'act', id: 'hide' }}; }}")
    check(ev(f"() => __SF.kbKeyOf('eq:{U['mace']}', null)") == 'ctrl+m', 'replacing slot 1 leaves the mace key where it was (direct, not positional)')
    ev(f"() => {{ __SF.eqDrop('pack:{U['a']}', 0); }}")
    # --- broken, banked, on your remains, gone: refused, and never another item of the kind ---
    ev(f"() => {{ const it = __SF.P.pack.items.find(i => i.uid === {U['a']}); it.cond = 0; it.maxc = 100; }}")
    w0 = wpn(); clear(); press('1'); check(wpn() == w0 and last() == 'refused', 'a broken sword is refused by the shortcut', [wpn(), last()])
    check('missing' in cls(0), 'and its slot shows it cannot be used')
    ev(f"() => {{ const S = __SF, P = S.P, i = P.pack.items.findIndex(x => x.uid === {U['b']}); P.bank.items.push(P.pack.items.splice(i, 1)[0]); }}")
    clear(); press('2'); check(wpn() == w0 and last() == 'refused', 'the sword in the bank is refused (it says so)', last())
    check(ev("() => /bank/.test(__SF.eqInfo(__SF.P.hotbar[1]).why)"), 'the tooltip says it is in the bank')
    ev(f"() => {{ const S = __SF, P = S.P, i = P.bank.items.findIndex(x => x.uid === {U['b']}); const it = P.bank.items.splice(i, 1)[0]; window.__body = S.addEnt({{ kind: 'corpse', mine: true, name: 'your body', x: P.x + 1, y: P.y, cont: {{ items: [it], ver: 1 }}, expires: S.GT + 999, t0: S.GT, sect: 0 }}); }}")
    clear(); press('2'); check(wpn() == w0 and last() == 'refused' and ev("() => /remains/.test(__SF.eqInfo(__SF.P.hotbar[1]).why)"), 'the sword left on your body is refused and says where it is', last())
    ev(f"() => {{ const S = __SF, P = S.P, c = S.ents.find(e => e.kind === 'corpse' && e.cont && e.cont.items.some(x => x.uid === {U['b']})); P.pack.items.push(c.cont.items.pop()); P.pack.ver++; }}")
    clear(); press('2'); check(wpn() == U['b'], 'taken back from the body, the same shortcut works again', wpn())
    # sword A sold: sword C (same metal, same kind) is still in the pack and must never stand in for it
    ev(f"() => {{ const P = __SF.P; P.pack.items = P.pack.items.filter(x => x.uid !== {U['a']}); P.pack.ver++; }}")
    clear(); press('1'); check(wpn() == U['b'] and last() == 'refused', 'sword A sold: key 1 does nothing, sword C (identical kind) is not used', [wpn(), last()])
    check('missing' in cls(0) and ev("() => /no longer with you/.test(__SF.eqInfo(__SF.P.hotbar[0]).why)"), 'the slot stays, marked, and says how to link it again')
    ev("() => { __SF.P.ghost = true; }"); clear(); press('5'); check(last() == 'refused', 'a ghost cannot switch gear'); ev("() => { __SF.P.ghost = false; }")
    # --- the picker offers every owned piece by itself ---
    ch = ev("() => __SF.abChoices().filter(c => c.g === 'Equipment').map(c => c.ref)")
    check(str(U['c']) in ch and str(U['b']) in ch and len(set(ch)) == len(ch), 'the slot picker lists each piece of gear by itself', ch)
    # --- exports never carry which item it was ---
    port = ev("() => __SF.eqPortable(__SF.P.hotbar[1])")
    check(port and port.get('id') == 'sword' and 'ref' not in port and 'uid' not in port and 'sid' not in port and port.get('mat') == 'valorite', 'eqPortable describes the item (kind, metal) and never names it', port)
    check(ev("p => __SF.eqCandidates(p).map(i => i.uid)", port)[:1] == [U['b']], 'relinking a portable entry offers the best match first, never links by itself', ev("p => __SF.eqCandidates(p).map(i => i.uid)", port))
    # --- consumables: kind shortcuts across clean stacks; a tainted stack is never eaten from a shortcut ---
    ev("() => { const S = __SF, P = S.P; P.pack.items = P.pack.items.filter(i => i.id !== 'cookedmeat'); P.pack.items.push(Object.assign(S.SF.newItem('cookedmeat', 2), { poison: 2, tasted: true })); P.hotbar[6] = { k: 'item', id: 'cookedmeat' }; P.pack.ver++; }")
    n0 = ev("() => __SF.SF.count(__SF.P.pack, 'cookedmeat')"); press('7')
    check(ev("() => __SF.SF.count(__SF.P.pack, 'cookedmeat')") == n0 and not ev("() => !!__SF.P.poison"), 'only meat you know is tainted (tasted) left: key 7 does not eat it', n0)
    c6 = cls(6); q6 = ev("() => [document.querySelector('#abar .abs[data-i=\"6\"] .abq').textContent, __SF.abInfo(__SF.P.hotbar[6])]"); check(q6[0] == '0' and 'missing' in c6, 'its slot counts clean meat only (0)', [c6, q6])
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('cookedmeat', 3)); S.P.pack.ver++; }")
    press('7'); check(ev("() => __SF.P.pack.items.filter(i => i.id === 'cookedmeat' && !i.poison).reduce((n, i) => n + i.qty, 0)") == 2 and ev("() => __SF.P.pack.items.filter(i => i.id === 'cookedmeat' && i.poison).reduce((n, i) => n + i.qty, 0)") == 2, 'with a clean stack it eats from the clean one')
    ev("() => { const P = __SF.P; P.pack.items.filter(i => i.id === 'cookedmeat' && i.poison).forEach(i => { i.tasted = false; }); __SF.ABX.sig.fill(null); __SF.refreshHud(); }")
    check(ev("() => __SF.eqCleanCount('cookedmeat')") == 4, 'an untasted coating is not revealed by the slot count (security review M1)', ev("() => __SF.eqCleanCount('cookedmeat')"))
    # --- save and load keep the shortcut and its item ---
    ev("() => __SF.save()"); pg.reload(); pg.wait_for_timeout(700)
    cont = pg.locator('[data-a=continue],#cc-continue,button:has-text("Continue")').first
    if cont.count(): cont.click(); pg.wait_for_timeout(900)
    hb2 = ev("() => __SF.P && __SF.P.hotbar.slice(0, 5)")
    check(hb2 and hb2[1] == {'k': 'eq', 'id': 'sword', 'ref': str(U['b'])}, 'after saving and loading the shortcut still names sword B', hb2)
    ev(f"() => {{ __SF.closePanel(); }}"); press('3'); press('2'); check(wpn() == U['b'], 'and still equips it after the reload', wpn())
    check(not errs, 'no page errors (offline)', errs[:3])
    # --- online stand-in: the page asks the server once, for that item's server id; it never moves anything itself ---
    ev("""() => { const S = __SF, P = S.P; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
      P.pack.items = P.pack.items.filter(i => S.SF.ITEMS[i.id] && !S.SF.ITEMS[i.id].slot);
      const mk = (it, n) => { const o = Object.assign(S.SF.newItem(it, 1), { sid: id(n) }); P.pack.items.push(o); return o; };
      window.O = { a: mk('sword', 1).sid, b: mk('sword', 2).sid, bk: id(3) }; P.bank.items.push(Object.assign(S.SF.newItem('mace', 1), { sid: id(3) }));
      Object.values(P.equip).forEach(it => { if (it) it.sid = it.sid || id(9); });
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      document.body.classList.add('online', 'online-items'); P.hotbar = new Array(12).fill(null); }""")
    O = ev("() => window.O")
    ev("() => { const S = __SF, P = S.P; const a = P.pack.items.find(i => i.sid === window.O.a), b = P.pack.items.find(i => i.sid === window.O.b); P.hotbar[0] = S.eqEntryFor(a); P.hotbar[1] = S.eqEntryFor(b); P.hotbar[2] = { k: 'eq', id: 'mace', ref: window.O.bk }; P.hotbar[3] = { k: 'eq', id: 'sword', ref: '00000000-0000-4000-8000-000000000077' }; }")
    check(ev("() => __SF.P.hotbar[0]") == {'k': 'eq', 'id': 'sword', 'ref': O['a']}, 'online: a shortcut names the item by its server id', ev("() => __SF.P.hotbar[0]"))
    sent = lambda: ev("() => window.__sent.filter(m => m.type === 'item').map(m => m.p)")
    w1 = ev("() => __SF.P.equip.weapon && __SF.P.equip.weapon.sid")
    ev("() => { window.__sent.length = 0; }"); press('2')
    check(sent() == [{'op': 'equip', 'item': O['b'], 'slot': 'weapon'}], 'online: key 2 sends one equip for sword B by its id', sent())
    check(ev("() => __SF.P.equip.weapon && __SF.P.equip.weapon.sid") == w1, 'online: the page changes nothing itself (the server decides)')
    ev("() => { window.__sent.length = 0; }"); press('3'); press('4')
    check(sent() == [], 'online: a banked or vanished item sends nothing (no other sword is chosen)', sent())
    ev("() => { window.__sent.length = 0; }"); ev(f"() => __SF.kbAssign('eq:{O['a']}', 'ctrl+m', true, 0)"); pg.keyboard.press('Control+m'); pg.wait_for_timeout(80)
    check(sent() == [{'op': 'equip', 'item': O['a'], 'slot': 'weapon'}], 'online: a key bound to the item sends one equip for it', sent())
    ev("() => { window.__sent.length = 0; __SF.P.hotbar[5] = { k: 'eq', id: 'sword', ref: '42' }; __SF.P.hotbar[6] = { k: 'eq', id: 'sword', ref: 'x', more: 1 }; owHotbarSync(); }"); pg.wait_for_timeout(200)
    hb = ev("() => (window.__sent.find(m => m.type === 'hotbar') || { p: { slots: [] } }).p.slots")
    check(len(hb) == 12 and hb[0] == {'k': 'eq', 'id': 'sword', 'ref': O['a']} and hb[5] is None and hb[6] is None, 'online: the hotbar sync carries eq slots with a server id only (an offline uid or junk is dropped)', hb)
    ev("() => { document.body.classList.remove('online', 'online-items'); __SF.owStdOnw(null); }")
    check(not errs, 'no page errors (online stand-in)', errs[:3])
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
