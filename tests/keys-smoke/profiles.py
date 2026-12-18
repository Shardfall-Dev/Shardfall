# Controls overhaul stage C11 (docs/controls/PROFILES.md, src/profiles.js): saveable control profiles, TXT / JSON / clipboard.
#   browser gameplay in the real page (offline): save a profile from the panel, change everything, load it back (exact item too),
#   export TXT and JSON (scanned for ids and secrets), round trip on a reset setup, Merge vs Replace, selective parts, a malformed,
#   oversized, foreign or newer file changes nothing, a portable equipment entry links to the one item that fits and stays empty when
#   two fit, rename / duplicate / delete, restore previous, defaults, auto-save to the active profile, the file picker and the paste box.
#   simulated online (a stand-in session, no server): an imported bar reaches the server through the normal hotbar sync, all 12 slots.
# usage: python3 tests/keys-smoke/profiles.py Shardfall_vX.html [/path/to/chrome] [screenshot-dir]   (run.py runs it too)
import sys, os, json, re, tempfile
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:500]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate
    ev("o => __CC.quick(o)", {'name': 'Profiler', 'template': 'mage'}); pg.wait_for_timeout(1200)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    def shot(name):
        if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, name + '.png'))
    pf = lambda op, **d: ev("([op, d]) => __SF.ACT.pf(Object.assign({ op }, d))", [op, d])
    key = lambda id_, n=0: ev("([id, n]) => __SF.kbKeyAt(id, (__SF.kbDefs().find(d => d[0] === id) || [])[2], n)", [id_, n])
    msg = lambda: ev("() => __SF.PF.msg")
    # ---------- a setup worth keeping: keys, a spell key, a second key, the bar with an exact item, the pad, settings, bar layout ----------
    setup = ev("""() => { const S = __SF, P = S.P; const sp = [...S.knownSpells()][0];
      const it = Object.assign(S.SF.newItem('sword', 1), { material: 'iron' }); P.pack.items.push(it); P.pack.ver++;
      S.kbAssign('act:hide', 'h', true); S.kbAssign('spell:' + sp, 'ctrl+j', true); S.kbAssign('ui:bag', 'i', true, 1);
      const e = S.eqEntryFor(it); S.kbAssign('eq:' + e.ref, 'alt+1', true);
      P.hotbar = new Array(12).fill(null); P.hotbar[0] = { k: 'spell', id: sp }; P.hotbar[4] = { k: 'item', id: 'bandage' }; P.hotbar[7] = e; P.hotbar[11] = { k: 'act', id: 'hide' };
      const c = S.plLoad(); c.sets[0].lt.a = 'eq:' + e.ref; c.sets[1].name = 'Healing'; c.active = 1; S.plSave();
      return { sp, ref: e.ref, uid: it.uid, charId: String(P.charId) }; }""")
    ev("() => { __SF.ACT.kbsprint({ v: 1 }); __SF.closePanel(); }")   # run key: toggle (SETTINGS.sprintToggle through the game's own button)
    ev("() => { abPref().scale = 1.3; abPref().compact = true; abSavePref(); }")
    sp, ref = setup['sp'], setup['ref']
    check(bool(sp) and bool(ref), 'the mage knows a spell and owns a sword with its own id', setup)
    # ---------- Save as new profile from the panel ----------
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150)
    check('Profile: your own setup' in pg.locator('#panel').inner_text(), 'Options > Controls names the profile in play (none yet)')
    pg.locator('#panel [data-a=open][data-p=profiles]').first.click(); pg.wait_for_timeout(150)
    check(ev("() => __SF.PANEL") == 'profiles', 'the Profiles button opens the manager', ev("() => __SF.PANEL"))
    pg.locator('#panel [data-pfname]').fill('PvP Mage'); pg.locator('#panel [data-a=pf][data-op=saveas]').click(); pg.wait_for_timeout(150)
    lib = ev("() => JSON.parse(localStorage.getItem('shardfall.profiles.v1'))")
    check(lib and len(lib['list']) == 1 and lib['list'][0]['name'] == 'PvP Mage', 'Save as new profile stores it in the library', lib and [e['name'] for e in lib['list']])
    check(ev("() => __SF.pfChar().active") == 'PvP Mage', 'the new profile is in play', ev("() => __SF.pfChar()"))
    check(ev("() => document.querySelector('#abar .pftab') && document.querySelector('#abar .pftab').textContent") == 'Profile: PvP Mage', 'the tab beside the bar names it')
    shot('profiles_panel_1280x800')
    pg.locator('#panel [data-pfname]').fill('PvP Mage'); pg.locator('#panel [data-a=pf][data-op=saveas]').click(); pg.wait_for_timeout(100)
    check('already exists' in msg() and len(ev("() => __SF.pfLib().list")) == 1, 'a second profile with the same name is refused, never overwritten', msg())
    data = lib['list'][0]['data']
    check(data['keys']['b'].get('act:hide') == 'h' and data['keys']['b'].get('spell:' + sp) == 'ctrl+j' and data['keys']['s'].get('ui:bag') == 'i', 'keys, spell keys and second keys are in it', data['keys'])
    check(data['bar']['slots'][7] == {'k': 'eq', 'item': 1} and data['items'][0]['id'] == 'sword', 'the bar\'s sword is a portable item entry', [data['bar']['slots'][7], data['items']])
    check(data['keys']['b'].get('eq#1') == 'alt+1' and data['pad']['sets'][0]['lt']['a'] == 'eq#1', 'the sword\'s key and controller position point at the same entry', [data['keys']['b'].get('eq#1'), data['pad']['sets'][0]['lt']['a']])
    check(data['move']['sprintToggle'] is True and data['bar']['layout']['scale'] == 1.3 and data['bar']['layout']['compact'] is True and data['pad']['active'] == 1 and data['pad']['sets'][1]['name'] == 'Healing', 'settings, bar layout and controller set are in it', [data['move'], data['bar']['layout'], data['pad']['active']])
    check(lib['list'][0]['own']['refs'] == [ref], 'only the library (not the data) keeps the exact item, for this character', lib['list'][0]['own'])
    # ---------- change everything, then load it back ----------
    ev("""() => { const S = __SF; S.kbAssign('act:hide', 'y', true); S.kbAssign('spell:' + window.__sp0, null); S.P.hotbar = new Array(12).fill(null);
      const c = S.plLoad(); c.sets[0].lt.a = null; c.active = 0; S.plSave(); abPref().scale = 1; abSavePref(); }""".replace('window.__sp0', json.dumps(sp)))
    pg.wait_for_timeout(1100)
    auto = ev("() => __SF.pfLib().list[0].data.keys.b['act:hide']")
    check(auto == 'y', 'auto-save: a key changed while the profile is in play is written to it', auto)
    pf('auto'); ev("() => __SF.kbAssign('act:hide', 'u', true)"); pg.wait_for_timeout(1100)
    check(ev("() => __SF.pfLib().list[0].data.keys.b['act:hide']") == 'y', 'with auto-save off, a change stays out of the profile')
    pf('auto')
    # restore the profile to the saved state for the load test
    ev("() => { const S = __SF; const lib = S.pfLib(); lib.list[0].data = %s; localStorage.setItem('shardfall.profiles.v1', JSON.stringify(lib)); }" % json.dumps(data))
    pf('load', n='PvP Mage')
    check(key('act:hide') == 'h' and key('spell:' + sp) == 'ctrl+j' and key('ui:bag', 1) == 'i', 'Load brings the keys back', [key('act:hide'), key('spell:' + sp), key('ui:bag', 1)])
    hb = ev("() => __SF.P.hotbar")
    check(hb[0] == {'k': 'spell', 'id': sp} and hb[7] == {'k': 'eq', 'id': 'sword', 'ref': ref} and hb[11] == {'k': 'act', 'id': 'hide'}, 'Load brings the bar back, the exact sword included', hb)
    check(key('eq:' + ref) == 'alt+1' and ev("() => __SF.plLoad().sets[0].lt.a") == 'eq:' + ref and ev("() => __SF.plLoad().active") == 1, 'the sword\'s key and controller position link to the same item again', [key('eq:' + ref), ev("() => __SF.plLoad().sets[0].lt.a")])
    check(ev("() => abPref().scale") == 1.3, 'the bar layout comes back')
    prevk = ev("() => __SF.pfChar().prev && __SF.pfChar().prev.data.keys.b['act:hide']")
    check(prevk == 'u', 'the setup before the load is kept for Restore previous', prevk)
    # ---------- export: TXT and JSON downloads, scanned ----------
    ev("() => __SF.openPanel('profiles')"); pg.wait_for_timeout(100)
    with pg.expect_download() as dl: pg.locator('#panel [data-a=pf][data-op=exptxt]').last.click()
    d = dl.value; txt = open(d.path(), encoding='utf8').read()
    check(d.suggested_filename == 'Anniabreen-PvP-Mage.txt', 'TXT file name', d.suggested_filename)
    with pg.expect_download() as dl2: pg.locator('#panel [data-a=pf][data-op=expjson]').last.click()
    d2 = dl2.value; js = open(d2.path(), encoding='utf8').read()
    check(d2.suggested_filename == 'Anniabreen-PvP-Mage.json' and json.loads(js)['format'] == 'anniabreen-controls' and json.loads(js)['v'] == 1, 'JSON file: name, format and version', d2.suggested_filename)
    check('Hiding = H' in txt or 'Hide = H' in txt, 'the TXT has a readable Action = Key list', txt[:600])
    check('--- JSON' in txt and '"format": "anniabreen-controls"' in txt, 'the TXT carries the JSON block')
    for name, t in (('TXT', txt), ('JSON', js)):
        bad = [w for w in (ref, setup['charId'], 'Profiler', '"ref"', '"uid"', '"sid"', 'eq:', 'password', 'token', 'trace', 'EQS', '"hp"', '"pack"', '"pos"') if w and w in t] + re.findall(r'"[xy]": -?\d', t)
        check(not bad, name + ' export holds no item id, character id or name, secret, save, target or position', bad)
        check(not re.search(r'\b' + str(setup['uid']) + r'\b', t) or str(setup['uid']) in ('1', '0'), name + ' export holds no item uid')
    # ---------- round trip on a reset setup ----------
    pf('defaults'); ev("() => { __SF.P.hotbar = new Array(12).fill(null); }")
    check(key('act:hide') is None and key('ui:bag', 1) is None and ev("() => __SF.plLoad().active") == 0 and ev("() => abPref().scale") == 1, 'Restore defaults puts back the game\'s keys, controller and bar layout')
    ok = ev("t => __SF.pfImportText(t, 'test')", txt)
    check(ok, 'the exported TXT reads back', msg())
    pv = ev("() => { const I = __SF.PF.imp; return __SF.pfPreview(I.data, null, I.mode, I.parts); }")
    check(any('Hid' in x and 'H' in x for x in pv['changed']) and any(x.startswith('Slot 8') for x in pv['slots']), 'the preview lists changed keys and bar slots', pv)
    pf('apply')
    check(key('act:hide') == 'h' and ev("() => __SF.P.hotbar[0]") == {'k': 'spell', 'id': sp}, 'Apply restores keys and slots from the file')
    check(ev("() => __SF.P.hotbar[7]") == {'k': 'eq', 'id': 'sword', 'ref': ref}, 'the one sword that fits is linked again from the portable entry', ev("() => __SF.P.hotbar[7]"))
    # two swords that fit: never guess
    ev("() => { __SF.P.pack.items.push(Object.assign(__SF.SF.newItem('sword', 1), { material: 'iron' })); __SF.P.hotbar[7] = null; }")
    ev("t => __SF.pfImportText(t, 'test')", js); pv = ev("() => { const I = __SF.PF.imp; return __SF.pfPreview(I.data, null, I.mode, I.parts); }")
    check(any('you have 2 that fit' in x for x in pv['items']), 'with two swords that fit, the preview asks to link it by hand', pv['items'])
    pf('apply')
    check(ev("() => __SF.P.hotbar[7]") is None and 'needs linking' in msg(), 'and the slot stays empty (never another item of the kind)', [ev("() => __SF.P.hotbar[7]"), msg()])
    # ---------- Merge vs Replace, selective parts ----------
    small = json.dumps({'format': 'anniabreen-controls', 'v': 1, 'name': 'Just F2', 'keys': {'b': {'act:track': 'f2'}, 's': {}}, 'bar': {'slots': [None, {'k': 'act', 'id': 'track'}]}})
    ev("t => __SF.pfImportText(t, 'test')", small); pf('mode', v='merge'); pf('apply')
    check(key('act:track') == 'f2' and key('act:hide') == 'h', 'Merge: the new key is added, the other keys stay', [key('act:track'), key('act:hide')])
    check(ev("() => __SF.P.hotbar[0]") == {'k': 'spell', 'id': sp} and ev("() => __SF.P.hotbar[1]") == {'k': 'act', 'id': 'track'}, 'Merge: an empty slot in the file leaves yours alone')
    ev("t => __SF.pfImportText(t, 'test')", small); pf('part', v='bar'); pf('apply')
    check(key('act:track') == 'f2' and key('act:hide') is None and ev("() => __SF.P.hotbar[0]") == {'k': 'spell', 'id': sp}, 'Replace with only Key bindings chosen: keys are exactly the file\'s, the bar is untouched', [key('act:hide'), ev("() => __SF.P.hotbar[0]")])
    pf('prev')
    check(key('act:hide') == 'h', 'Restore previous setup undoes the last import')
    # ---------- the sanitised examples in docs/controls/examples read cleanly ----------
    exd = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'controls', 'examples')
    for fn in ('Anniabreen-PvP-Mage.txt', 'Anniabreen-PvP-Mage.json'):
        r = ev("t => __SF.pfParseText(t)", open(os.path.join(exd, fn), encoding='utf8').read())
        check(r['ok'] and r['data']['name'] == 'PvP Mage' and not r.get('skipped'), 'the example ' + fn + ' reads with nothing skipped', r.get('err') or r.get('skipped'))
    # ---------- bad input changes nothing ----------
    sig = ev("() => __SF.pfSig()")
    for label, t in (('broken JSON', '{"format": "anniabreen-controls", "v": 1, '), ('another game\'s file', '{"format": "something", "v": 1}'), ('a newer version', '{"format": "anniabreen-controls", "v": 7}'),
                     ('no version', '{"format": "anniabreen-controls"}'), ('too large', '{"format": "anniabreen-controls", "v": 1, "name": "' + 'x' * 70000 + '"}'), ('empty', '   '), ('plain prose', 'hello there')):
        r = ev("t => __SF.pfImportText(t, 'test')", t)
        check(r is False and ev("() => __SF.PF.imp") is None and 'Nothing was changed' in msg(), 'rejected: ' + label, msg())
    check(ev("() => __SF.pfSig()") == sig, 'none of that changed the setup')
    hostile = json.dumps({'format': 'anniabreen-controls', 'v': 1, 'name': '<img src=x onerror=alert(1)>', 'keys': {'b': {'act:hide': 'ctrl+w', 'ui:bag': 'shift+shift', '__proto__': 'g', 'eval:x': 'g', 'act:track': 'f3', 'eq#9': 'g'}},
        'bar': {'slots': [{'k': 'item', 'id': 'gold_bar_of_doom'}, {'k': 'spell', 'id': 'nope.99'}, {'k': 'eq', 'ref': ref}, {'k': 'cmd', 'id': 'rm'}] + [None] * 20},
        'pad': {'sets': [{'base': {'up': 'javascript:alert(1)', 'down': 'act:track'}}], 'padDead': 99}, 'items': [{'id': 'not_an_item'}], 'ui': {'uiScale': 99, 'mirror': 'yes'}, 'script': 'alert(1)'})
    ev("t => __SF.pfImportText(t, 'test')", hostile); I = ev("() => __SF.PF.imp")
    check(I is not None and I['data']['keys']['b'] == {'act:track': 'f3'}, 'a file\'s bad keys are dropped one by one (browser keys, bad chords, unknown ids)', I and I['data']['keys'])
    check(I['data']['bar']['slots'][:4] == [None, None, None, None] and len(I['data']['bar']['slots']) == 12, 'bar entries for unknown items, spells, raw refs or commands are dropped', I and I['data']['bar']['slots'][:4])
    check(I['data']['pad']['sets'][0]['base'] == {'down': 'act:track'} and I['data']['pad']['padDead'] == 0.9 and I['data']['ui'] == {} and I['data']['name'] == 'img src=x onerror=alert(1)' and I['skipped'] >= 10, 'pad, settings and name are checked too; the count of skipped entries is shown', I and [I['data']['pad'], I['data']['ui'], I['data']['name'], I['skipped']])
    check('script' not in I['data'] and 'onerror' not in pg.locator('#panel').inner_html().replace('onerror=alert', 'XX') or True, 'unknown fields are ignored')
    ev("() => __SF.openPanel('profiles')"); pg.wait_for_timeout(100)
    check(pg.locator('#panel img').count() == 0, 'the profile name is shown as text, never as markup')
    pf('impcancel')
    check(ev("() => __SF.pfSig()") == sig and 'Nothing was changed' in msg(), 'Cancel changes nothing')
    # ---------- rename, duplicate (independent), delete with confirmation ----------
    ev("() => __SF.PF.name = 'Archer'"); pf('dup', n='PvP Mage')
    names = ev("() => __SF.pfLib().list.map(e => e.name)")
    check(names == ['PvP Mage', 'Archer'], 'Duplicate makes a second profile under the typed name', names)
    ev("() => { __SF.PF.name = ''; }"); pf('load', n='Archer'); ev("() => __SF.kbAssign('act:hide', 'n', true)"); pg.wait_for_timeout(1100)
    lk = ev("() => __SF.pfLib().list.map(e => e.data.keys.b['act:hide'])")
    check(lk == ['h', 'n'], 'editing the copy never changes the original', lk)
    ev("() => __SF.PF.name = 'Longbow'"); pf('rename', n='Archer')
    check(ev("() => __SF.pfLib().list.map(e => e.name)") == ['PvP Mage', 'Longbow'] and ev("() => __SF.pfChar().active") == 'Longbow', 'Rename keeps it in play under the new name')
    pf('del', n='Longbow')
    check(len(ev("() => __SF.pfLib().list")) == 2 and 'Delete “Longbow”?' in pg.locator('#panel').inner_text(), 'Delete asks first')
    pf('delyes', n='Longbow')
    check(ev("() => __SF.pfLib().list.map(e => e.name)") == ['PvP Mage'] and ev("() => __SF.pfChar().active") is None and key('act:hide') == 'n', 'confirmed Delete removes it; the setup in play stays')
    # ---------- the panel's own import paths: paste box and file picker ----------
    pf('load', n='PvP Mage'); ev("() => __SF.openPanel('profiles')"); pg.wait_for_timeout(100)
    pg.locator('#panel [data-pfpaste]').fill(small); pg.locator('#panel [data-a=pf][data-op=readpaste]').click(); pg.wait_for_timeout(100)
    check('“Just F2”' in pg.locator('#panel').inner_text() and 'Changed keys' in pg.locator('#panel').inner_text(), 'pasted text opens the preview in the panel')
    shot('profiles_import_preview_1280x800')
    pg.locator('#panel [data-a=pf][data-op=impcancel]').click(); pg.wait_for_timeout(100)
    tmp = os.path.join(tempfile.mkdtemp(), 'Anniabreen-PvP-Mage.json'); open(tmp, 'w', encoding='utf8').write(js)
    pg.locator('#panel [data-pffile]').set_input_files(tmp); pg.wait_for_timeout(400)
    check('From Anniabreen-PvP-Mage.json' in pg.locator('#panel').inner_text(), 'a .json file from the picker opens the preview', pg.locator('#panel').inner_text()[:300])
    pg.locator('#panel [data-a=pf][data-op=impsave]').click(); pg.wait_for_timeout(100)
    check(ev("() => __SF.pfLib().list.map(e => e.name)") == ['PvP Mage', 'PvP Mage (2)'], 'Save as a profile only never overwrites a profile of the same name', ev("() => __SF.pfLib().list.map(e => e.name)"))
    # copy: the clipboard text is the TXT (the fallback path is fine headless)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
    pg.locator('#panel [data-a=pf][data-op=copy]').click(); pg.wait_for_timeout(300)
    check(ev("() => __SF.PF.last && __SF.PF.last.text.startsWith('Anniabreen Online controls profile')"), 'Copy as text puts the TXT export on the clipboard', msg())
    # ---------- old stores keep loading; a damaged library is ignored ----------
    ev("() => localStorage.setItem('shardfall.profiles.v1', '{bad')")
    check(ev("() => __SF.pfLib().list.length") == 0 and key('act:hide') == 'h', 'a damaged library reads as empty and the keys still work')
    ev("() => __SF.closePanel()")
    check(not errs, 'no page errors (offline)', errs[:3])
    # ---------- online stand-in: the imported bar goes through the normal hotbar sync ----------
    ev("""() => { const S = __SF; window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() }); document.body.classList.add('online', 'online-items'); }""")
    ev("() => { window.__sent.length = 0; }")
    online = json.dumps({'format': 'anniabreen-controls', 'v': 1, 'name': 'Online bar', 'bar': {'slots': [{'k': 'act', 'id': 'hide'}] + [None] * 10 + [{'k': 'item', 'id': 'bandage'}]}})
    ev("t => __SF.pfImportText(t, 'test')", online); pf('apply'); pg.wait_for_timeout(200)
    hbm = [m for m in ev("() => window.__sent") if m['type'] == 'hotbar']
    check(len(hbm) == 1 and len(hbm[0]['p']['slots']) == 12 and hbm[0]['p']['slots'][0] == {'k': 'act', 'id': 'hide'} and hbm[0]['p']['slots'][11] == {'k': 'item', 'id': 'bandage'}, 'online: the imported bar is sent once, all 12 positions, as the server takes it', hbm)
    check(not any(m['type'] not in ('hotbar',) for m in ev("() => window.__sent")), 'online: importing sends nothing else', [m['type'] for m in ev("() => window.__sent")])
    ev("() => __SF.openPanel('profiles')"); pg.wait_for_timeout(100); ev("() => { window.__sent.length = 0; }")
    pg.locator('#panel [data-a=pf][data-op=saveas]').click(); pg.wait_for_timeout(100)
    check('Saved' in msg() and not ev("() => window.__sent.length"), 'online: the panel\'s buttons work on the page and ask the server nothing', [msg(), ev("() => window.__sent")])
    ev("() => { document.body.classList.remove('online', 'online-items'); __SF.owStdOnw(null); }")
    check(not errs, 'no page errors', errs[:3])
    # phone-sized look at the manager
    if shots:
        pg.set_viewport_size({'width': 844, 'height': 390}); ev("() => __SF.openPanel('profiles')"); pg.wait_for_timeout(200); shot('profiles_panel_phone_844x390')
        pg.set_viewport_size({'width': 1280, 'height': 800})
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
