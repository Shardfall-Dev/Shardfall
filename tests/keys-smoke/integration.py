# Controls overhaul C13 final QA (docs/qa/CONTROLS_FINAL_QA.md): checks across stages on the integrated build. Each stage's own
# suite tested its stage on its own branch; this file checks what only shows once they are together.
#   default keys: no two actions share a default key or second key, across C1-C14.
#   audit probes in the mode the stage suites did not cover: offline G / T / F / Q, online two keys for one direction, online
#            Shift+G vs G, online held-key repeats, the controller online (one command, no pretend keys), offline Bandage other.
#   online sweep (simulated session: no server, commands captured): every action in the catalogue runs through the online adapter
#            and none changes the character offline (pack, gold, health, mana, skills, pets): the server is always asked.
#   no weapon abilities: no catalogue action, bar choice or controller choice is a pressed weapon ability or a rotation.
#   C14 pets through C4 / C10 / C11: a Pets window button takes a key by Quick Bind; pet keys and pad positions survive a profile
#            export and import; the export carries no ids.
#   QA UX-05 with the new windows: you can walk with the Pets window or Controls panel open; typing in the Controls search never
#            walks or runs a binding.
# usage: python3 tests/keys-smoke/integration.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json, re
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:500]})'))
    if not ok: fails.append(msg)
PAD = """() => { const pad = { id: 'Xbox test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__pad = pad; Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => [pad.connected ? pad : null, null, null, null] }); }"""
ONLINE = """() => { const S = __SF; window.__sent = [];
  const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
  window.__onw = { L: { ws, status: 'connected' }, nid: 1, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: SF_MOVEMENT.ctxFor(SF, S.P), ps: { x: S.P.x, y: S.P.y, stam: S.P.stam, sect: S.P.sect || 0, t: 0, lastDrain: -99, sc: 0 }, world: SF_COLLISION.makeWorld(onWorldSource()), seq: 1, hbTick: 0, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }; S.owStdOnw(window.__onw);   // a walkable stand-in: the game's own movement state and collision world
  setInterval(() => { if (window.__onw) window.__onw.pending.length = 0; }, 20);   // no server acks the stand-in's steps; keep its queue open
  let n = 9000; for (const it of S.P.pack.items) it.sid = ++n; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("(" + PAD + ")()")
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate; k = pg.keyboard
    ev("o => __CC.quick(o)", {'name': 'Integrator', 'template': 'mage'}); pg.wait_for_timeout(1200)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); const P = __SF.P; P.skills.animaltaming.v = 1000; P.skills.healing.v = 800; P.hp = P.max = 5000; }")
    pos = lambda: ev("() => [__SF.P.x, __SF.P.y]")
    moved = lambda a, c: abs(c[0] - a[0]) + abs(c[1] - a[1])
    trace = lambda: ev("() => __SF.INPUT.trace.map(t => t.id + '/' + t.src)")
    clear = lambda: ev("() => { __SF.INPUT.trace.length = 0; }")
    def press(key): k.press(key); pg.wait_for_timeout(120)
    # ---------- default keys: one action per key across every stage ----------
    dup = ev("() => { const seen = {}, out = []; for (const d of __SF.kbDefs()) for (const v of [d[2], d[5]]) { if (!v) continue; if (seen[v] && seen[v] !== d[0]) out.push([v, seen[v], d[0]]); else seen[v] = d[0]; } return out; }")
    check(not dup, 'no two actions share a default key (C1-C14 together)', dup)
    n_defs = ev("() => __SF.kbDefs().length"); n_acts = ev("() => __SF.actionList().length")
    check(n_defs > 100 and n_acts > 150, f'the key list ({n_defs}) and the action catalogue ({n_acts}) are both loaded')
    missing = ev("() => ['act:pet_guard', 'act:pet_stop', 'ui:pets', 'tgt:last', 'tgt:self', 'tgt:current', 'mv:sprint', 'slot:12'].filter(id => !__SF.kbDefs().some(d => d[0] === id))")
    check(not missing, 'targeting, movement, slot, pet and Pets window actions are all in the key list', missing)
    # ---------- no pressed weapon abilities, no rotations; the player's own macros (owner, 2026-12-26, one press = one step) are the only exception ----------
    bad = ev("""() => { const S = __SF, ids = new Set();
      for (const a of S.actionList()) ids.add(a.id); for (const c of (S.actBarChoices() || [])) ids.add(c.k + ':' + c.id);
      const procs = (S.SF.WEAPON_ROWS || []).map(r => String(r.proc || r.p || '').toLowerCase()).filter(Boolean);
      return [...ids].filter(id => !/^(ui:macros|act:ui_macros|act:macro_[1-8])$/.test(id)).filter(id => /rotation|macro|combo|weapon_?abil|special_?move|proc/i.test(id) || procs.some(p => p.length > 3 && id.toLowerCase().endsWith(':' + p))); }""")
    check(not bad, 'no catalogue or bar action is a pressed weapon ability, ready-made macro or rotation', bad)
    # ---------- slot art: Bandage other shows the bandage, catalogue actions with an item picture show it ----------
    ev("() => { const P = __SF.P; P.hotbar[9] = { k: 'act', id: 'bandother' }; P.hotbar[10] = { k: 'act', id: 'smelt' }; __SF.abRefresh(); }"); pg.wait_for_timeout(150)
    art = ev("() => [9, 10].map(i => { const b = document.querySelectorAll('#abar .abs')[i]; return b && !b.querySelector('.abi .abg') && b.querySelector('.abi').innerHTML.length > 0; })")
    check(art == [True, True], 'Bandage other and Smelt ore show item icons on the bar, not letters', art)
    mono = ev("""() => { const S = __SF, out = []; for (const c of (S.actBarChoices() || [])) { if (c.k !== 'act') continue; const i = S.abInfo({ k: 'act', id: c.id }); if (i && !i.url && !i.iconItem) out.push(c.id); } return out; }""")
    print('info lettered (monogram) bar actions:', len(mono), ' '.join(mono))
    ev("() => { const P = __SF.P; P.hotbar[9] = null; P.hotbar[10] = null; __SF.abRefresh(); }")
    # ---------- audit probes offline: G (Last target with nothing held selects), T, F, Q all reach an action ----------
    ev("() => { const S = __SF, P = S.P; window.__mons = []; for (const [dx, dy] of [[1.5, .2], [2.5, .4]]) { const m = S.spawnMon('rat', P.x + dx, P.y + dy); if (m) { m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect; window.__mons.push(m); } } }")
    if not ev("() => __SF.SF.addItem && __SF.P.pack.items.some(i => i.id === 'bandage')"): ev("() => __SF.SF.addItem(__SF.P.pack, __SF.SF.newItem('bandage', 5))")
    for key, want in (('q', 'act:cycle/key'), ('t', 'tgt:current/key'), ('g', 'tgt:last/key'), ('f', 'act:firstaid/key')):
        clear(); press(key); check(trace() == [want], f'offline: {key.upper()} reaches its action once', trace())
    ev("() => { const P = __SF.P; P.bandage = null; P.task = null; P.sel = null; }")
    # offline Bandage other with nothing selected: never the nearest stranger
    ev("() => { const S = __SF, P = S.P; const n = S.mkNpc ? null : null; window.__str = S.ents.find(e => e.kind === 'npc' && Math.hypot(e.x - P.x, e.y - P.y) < 30) || null; if (window.__str) { window.__str.__x = [window.__str.x, window.__str.y]; window.__str.x = P.x + .6; window.__str.y = P.y; } }")
    ev("() => { const P = __SF.P; P.hotbar[4] = { k: 'act', id: 'bandother' }; __SF.kbAssign('slot:5', 'v'); P.bandage = null; P.sel = null; }")
    clear(); press('v')
    check(ev("() => !__SF.P.bandage || __SF.P.bandage.t === __SF.P || !window.__str || __SF.P.bandage.t !== window.__str"), 'offline: Bandage other with nobody selected bandages no stranger', ev("() => [__SF.P.bandage && __SF.P.bandage.t && __SF.P.bandage.t.name, __SF.LOG.slice(-1)[0].t]"))
    ev("() => { const s = window.__str; if (s && s.__x) { s.x = s.__x[0]; s.y = s.__x[1]; } __SF.P.bandage = null; __SF.P.task = null; }")
    # ---------- QA UX-05 with the new windows: walk with the Pets window open ----------
    press('Shift+P'); check(ev("() => { const e = document.querySelector('#petwin'); return !!e && !e.hidden; }"), 'Shift+P opens the Pets window')
    k.down('d'); pg.wait_for_timeout(120); a = pos(); pg.wait_for_timeout(400); c = pos(); k.up('d'); pg.wait_for_timeout(150)
    check(moved(a, c) > .3, 'you can walk with the Pets window open', [a, c])
    press('Escape'); check(ev("() => { const e = document.querySelector('#petwin'); return !e || e.hidden; }"), 'Escape closes the Pets window')
    # typing in the Controls search: no walking, no bindings
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(200)
    srch = pg.locator('#panel input[type=search], #panel input[data-kbsearch], #panel .kbsearch input, #panel input').first
    srch.click(); clear(); a = pos()
    k.type('wasd qtgf 1 2'); pg.wait_for_timeout(300); c = pos()
    check(trace() == [] and moved(a, c) < .05, 'typing in the Controls search runs no binding and never walks', [trace(), a, c])
    ev("() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); __SF.closePanel(); }")
    # ---------- C14 pets through C4 Quick Bind ----------
    ev("""() => { const S = __SF, P = S.P, out = []; for (const [dx, dy] of [[1.2, .3], [-1.2, .3], [.3, 1.2], [.3, -1.2], [2, 0]]) { if (out.length >= 1) break;
        const m = S.spawnMon('hound', P.x + dx, P.y + dy); if (!m) continue; m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect;
        m.kind = 'pet'; m.order = 'follow'; m.loyal = 10; m.owner = P.charId || null; m.name = 'your hound Mira'; m.target = null; out.push(m); } window.__pets = out; }""")
    press('Shift+P'); pg.wait_for_timeout(200)
    qb = ev("() => { const S = __SF, btn = document.querySelector('#petwin .pwall [data-c=guard]'); if (!btn || !S.qbOf) return 'no button or qbOf'; const o = S.qbOf(btn); return o && (o.id || o); }")
    check(qb == 'act:pet_guard', 'Quick Bind finds Guard under the Pets window\'s All Guard button', qb)
    r = ev("() => __SF.kbAssign('act:pet_guard', 'ctrl+alt+g', true)"); check(r == '', 'Guard takes a chord key', r)
    press('Escape')
    clear(); press('Control+Alt+g'); check(trace() == ['act:pet_guard/key'] and ev("() => window.__pets[0].order") == 'guard', 'the chord orders the pet to guard', [trace(), ev("() => window.__pets[0].order")])
    # ---------- C14 + C10 + C11: pet key and controller position through a profile export / import ----------
    ev("() => { const S = __SF, c = S.plLoad(); c.sets[0].rt.up = 'act:pet_stop'; S.plSave(); }")
    txt = ev("() => __SF.pfTxt(__SF.pfExportData())")
    check('act:pet_guard' in txt and 'act:pet_stop' in txt, 'a profile export carries the pet key and the pet controller position')
    leak = [w for w in ('Integrator', '"ref"', '"uid"', '"sid"', 'password', 'token', '"charId"') if w in txt]
    check(not leak, 'the export carries no character name, ids or secrets', leak)
    ev("() => { __SF.kbAssign('act:pet_guard', '', true); const c = __SF.plLoad(); c.sets[0].rt.up = null; __SF.plSave(); }")
    imp = ev("t => __SF.pfImportText(t, 'paste') ? 'preview' : __SF.PF.msg", txt)
    check(imp == 'preview', 'the pasted text opens an import preview first', imp)
    applied = ev("() => { const S = __SF, i = S.PF.imp; if (!i) return 'no preview'; S.pfApply(i.data, null, 'replace', i.parts, true); S.PF.imp = null; return 'ok'; }")
    got = ev("() => [__SF.kbKeyAt('act:pet_guard', (__SF.kbDefs().find(d => d[0] === 'act:pet_guard') || [])[2], 0), __SF.plLoad().sets[0].rt.up]")
    check(got == ['ctrl+alt+g', 'act:pet_stop'], 'importing it puts the pet key and controller position back', [imp, applied, got])
    # ---------- online: the audit probes the stage suites ran offline only ----------
    ev(ONLINE)
    sent = lambda: ev("() => window.__sent.filter(m => m.type !== 'ping' && m.type !== 'move' && m.type !== 'face').map(m => m.type + ':' + (m.p && (m.p.op || m.p.id || m.p.spell) || ''))")
    moves = lambda: ev("() => window.__sent.filter(m => m.type === 'move').length")
    sclear = lambda: ev("() => { window.__sent.length = 0; }")
    sclear(); k.down('w'); k.down('ArrowUp'); pg.wait_for_timeout(250); k.up('ArrowUp'); pg.wait_for_timeout(100); sclear(); pg.wait_for_timeout(500); m1 = moves()
    k.up('w'); pg.wait_for_timeout(300); sclear(); pg.wait_for_timeout(500); m2 = moves()
    check(m1 > 0, 'online: W and Up held, Up let go: still walking (move commands keep going)', m1)
    check(m2 == 0 or ev("() => window.__sent.filter(m => m.type === 'move').every(m => !m.p || (!m.p.dx && !m.p.dy) || m.p.stop)"), 'online: both let go: no more walking', [m2, ev("() => window.__sent.slice(-2)")])
    r1 = ev("() => __SF.kbAssign('act:hide', 'ctrl+alt+h', true)"); r2 = ev("() => __SF.kbAssign('act:track', 'ctrl+alt+shift+h', true)")
    sclear(); clear(); press('Control+Alt+h'); a1 = trace()
    clear(); press('Shift+Control+Alt+h'); a2 = trace()
    check(a1 == ['act:hide/key'] and a2 == ['act:track/key'], 'online: a chord and the same chord with Shift run their own actions', [r1, r2, a1, a2])
    clear(); press('Shift+g'); check(trace() == ['tgt:self/key'], 'online: Shift+G is Target self, not G', trace())
    ev("() => { __SF.P.hotbar[0] = { k: 'act', id: 'meditate' }; }"); sclear(); clear()
    ev("() => { const o = { key: '1', code: 'Digit1', bubbles: true, cancelable: true }; document.body.dispatchEvent(new KeyboardEvent('keydown', o)); for (let i = 0; i < 4; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ repeat: true }, o))); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); }")
    did = [m for m in sent() if not m.startswith('hotbar:')]   # the slot set above is saved by the page's own once-a-second sync (owHotbarSync), which may fall in here
    check(trace() == ['slot:1/key'] and len(did) <= 1, 'online: key 1 held with four repeats: one intent, at most one command', [trace(), sent()])
    sclear(); clear()
    ev("() => { const o = { key: ' ', code: 'Space', bubbles: true, cancelable: true }; document.body.dispatchEvent(new KeyboardEvent('keydown', o)); for (let i = 0; i < 3; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ repeat: true }, o))); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); }")
    check(trace() == ['act:arm/key'] and len(sent()) <= 1, 'online: Space held with repeats: one arm intent, at most one command', [trace(), sent()])
    ev("() => { __SF.P.armed = false; }")
    # controller online: one command per press, no pretend keys
    ev("() => { window.__synth = 0; addEventListener('keydown', e => { if (!e.isTrusted) window.__synth++; }, true); }")
    ev("() => { __SF.plSetLayout('legacy'); owHotbarSync(); }"); pg.wait_for_timeout(100); sclear(); clear()   # the bar changed above: send it now, so the once-a-second hotbar sync cannot land inside the window below
    ev("() => { const b = window.__pad.buttons[13]; b.pressed = true; b.value = 1; }"); pg.wait_for_timeout(400); ev("() => { const b = window.__pad.buttons[13]; b.pressed = false; b.value = 0; }"); pg.wait_for_timeout(150)
    check(trace() == ['act:firstaid/pad'] and sent() == ['item:use'] and ev("() => window.__synth") == 0, 'online: D-pad down held: one bandage use, no pretend key presses', [trace(), sent(), ev("() => window.__synth")])
    ev("() => __SF.plSetLayout('layered')"); pg.wait_for_timeout(100)
    # ---------- QA 2026-12-18 (#692) online: two keys walk along the tile grid; a harmful held spell never takes a tap at your feet ----------
    def oput(x, y): ev("([x, y]) => { const P = __SF.P, W = window.__onw; P.x = W.ps.x = x; P.y = W.ps.y = y; W.ps.sect = P.sect = 0; W.ps.stam = P.stam = 100; }", [x, y]); pg.wait_for_timeout(150)
    import math
    WALKED = """([x, y]) => new Promise(done => { const P = __SF.P, W = window.__onw; P.x = W.ps.x = x; P.y = W.ps.y = y; const end = performance.now() + 20000;
        const look = () => { if (Math.hypot(P.x - x, P.y - y) >= 1 || performance.now() > end) done([P.x - x, P.y - y]); else requestAnimationFrame(look); }; look(); })"""
    for ks, (ux, uy) in {'w+d': (0, -1), 's+a': (0, 1), 'w+a': (-1, 0), 's+d': (1, 0)}.items():
        oput(400.5, 1035.5)
        for kk in ks.split('+'): k.down(kk)
        # With both keys held, back to the start, and the first tile walked from there is read in the page itself. Read from out here, a busy machine
        # walked on for seconds: as far as the bank, 4 m north, whose doorway rightly nudges a walker sideways round its post.
        dx, dy = ev(WALKED, [400.5, 1035.5])
        for kk in ks.split('+'): k.up(kk)
        pg.wait_for_timeout(150); m = math.hypot(dx, dy) or 1
        check((dx * ux + dy * uy) / m > .995 and m > .5, f'online: {ks.upper()} walks along the grid ({ux:+d}, {uy:+d})', [round(dx, 2), round(dy, 2)])
    feet = "() => { const S = __SF, P = S.P, SX = (P.x - P.y) * 32, SY = (P.x + P.y) * 16; S.tapWorld((SX - S.CAM.x) / S.CAM.f, (SY - S.CAM.y) / S.CAM.f); }"   # the ground under your feet (as tests/magery-smoke/targeting.js)
    ev("() => { const S = __SF; for (const e of S.ents.slice()) if ((e.kind === 'mon' || e.kind === 'npc' || e.kind === 'pet') && Math.hypot(e.x - S.P.x, e.y - S.P.y) < 3) S.rmEnt(e); S.P.sel = null; }")
    ev("() => { __SF.P.held = { sp: __SF.SF.SPELL['magery.05'], t: 0, until: 1e9 }; }"); sclear(); ev(feet); pg.wait_for_timeout(100)
    check(sent() == [] and ev("() => !!__SF.P.held"), 'online: a held harmful spell (Arcane Arrow) tapped at your own feet sends nothing and stays held', [sent(), ev("() => __SF.LOG.slice(-1)[0].t")])
    check('needs a living target' in ev("() => __SF.LOG.slice(-1)[0].t"), 'online: and says it needs a living target', ev("() => __SF.LOG.slice(-1)[0].t"))
    ev("() => { __SF.P.held = { sp: __SF.SF.SPELL['magery.04'], t: 0, until: 1e9 }; }"); sclear(); ev(feet); pg.wait_for_timeout(100)
    check(sent() == ['cast:release'] or sent() == ['cast:'], 'online: a held mend tapped at your own feet is released on you', [sent(), ev("() => window.__sent.slice(-1)")])
    ev("() => { __SF.P.held = null; }")
    # ---------- online sweep: every catalogue action asks the server, none runs the offline rule ----------
    snap = """() => { const P = __SF.P, sk = {}; for (const k in P.skills) sk[k] = P.skills[k].v;
      return JSON.stringify({ pack: P.pack.items.map(i => i.id + 'x' + (i.q || i.n || 1)).sort(), gold: P.gold, hp: P.hp, mana: P.mana, stam: P.stam, sk,
        pets: __SF.ents.filter(e => e.kind === 'pet' && !e.gone).map(e => e.order), eq: Object.values(P.eq || {}).filter(Boolean).map(i => i.id).sort(), hidden: !!P.hidden }); }"""
    ids = ev("() => __SF.actionList().map(a => a.id).filter(id => !/^(ui:|mv:|slot:|vis:)/.test(id) && !/^act:(war|arm|peace)$/.test(id))")
    changed, ran = [], 0
    for id_ in ids:
        ev("() => { window.__sent.length = 0; const P = __SF.P; P.prep = null; P.held = null; P.task = null; P.bandage = null; }")
        s0 = ev(snap)
        try:
            ev("id => { try { __SF.inputRun(id, 'test'); } catch (e) { window.__err = String(e); } }", id_)
        except Exception as e:
            changed.append([id_, 'threw ' + str(e)[:80]]); continue
        pg.wait_for_timeout(30); ran += 1
        s1 = ev(snap)
        if s0 != s1:
            d0, d1 = json.loads(s0), json.loads(s1)
            changed.append([id_, {k_: [d0[k_], d1[k_]] for k_ in d0 if d0[k_] != d1[k_]}])
        ev("() => { if (__SF.PANEL) __SF.closePanel(); if (__SF.QB && __SF.QB.on && __SF.qbStop) __SF.qbStop(false); const P = __SF.P; if (P.armed) P.armed = false; }")
    check(ran == len(ids) and ran > 120, f'online: all {len(ids)} catalogue actions run through the online adapter', ran)
    check(not changed, 'online: no action changes pack, gold, health, mana, skills, pets or gear without the server', changed[:12])
    ev("() => __SF.owStdOnw(null)")
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
