# Controls overhaul stage C6 (docs/design/CONTROLS_PROGRAMME.md, src/actions-catalog.js): complete action coverage.
#   coverage: every skill has an action or is passive; every spell, consumable, pet command and window is in the catalogue; every
#             id fits the key store and the server's hotbar; the new actions are bindable.
#   offline (browser gameplay in the real page): blacksmith (Blacksmithy and Smelt at a forge, away from it, Mine with and without a
#             pickaxe), tamer (Animal Taming asks for a creature, pet commands), mage (a spell key prepares, Cancel lets it go,
#             a potion key drinks one), hotbar entries for the new actions and windows.
#   online (simulated: the page's online session is a stand-in, owSend is captured, no server answers): the same keys send
#             exactly one server command each, or open only a window; nothing reaches an offline rule.
# usage: python3 tests/keys-smoke/catalog.py Shardfall_vX.html [/path/to/chrome]   (tests/keys-smoke/run.py runs it too)
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.321.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:400]})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
    ev = pg.evaluate
    ev("o => __CC.quick(o)", {'name': 'Catalog', 'template': 'mage'}); pg.wait_for_timeout(1200)
    ev("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
    st = lambda: ev("() => __SF.actState()")
    lastlog = lambda: ev("() => __SF.LOG.length ? __SF.LOG[__SF.LOG.length - 1].t : ''")
    k = pg.keyboard
    def press(key): k.press(key); pg.wait_for_timeout(120)
    def reset(): ev("() => { const P = __SF.P; __SF.closePanel(); P.task = null; P.sel = null; P.prep = null; P.held = null; if (P.cdA) P.cdA = {}; }")
    # ---------- coverage ----------
    cov = ev("() => __SF.actSkillCover()")
    bad = [k2 for k2, v in cov.items() if not v['ids'] and not v['passive']]
    check(not bad, 'every skill has an action or is listed as passive', bad)
    check(all(not v['ids'] for v in cov.values() if v['passive']), 'passive skills get no Use entry', [k2 for k2, v in cov.items() if v['passive'] and v['ids']])
    miss = ev("""() => { const S = __SF, ids = new Set(S.actionList().map(a => a.id)), m = [];
      for (const sp of S.MG.SPELLS) if (!sp.legacy && !ids.has('spell:' + sp.id)) m.push('spell:' + sp.id);
      for (const id of Object.keys(S.SF.ITEMS)) if ((S.SF.CONSUMABLES[id] || S.SF.ITEMS[id].use === 'eat') && !ids.has('act:use_' + id)) m.push('act:use_' + id);
      for (const c of ['follow', 'stay', 'attack', 'dismiss']) if (!ids.has('act:pet_' + c)) m.push('act:pet_' + c);
      for (const w of ['character', 'bag', 'journal', 'spells', 'skills', 'map', 'menu', 'log', 'abilities', 'help', 'keys']) if (!ids.has('ui:' + w)) m.push('ui:' + w);
      for (const id of ['act:arm', 'act:war', 'act:cycle', 'act:interact', 'act:firstaid', 'act:bandother', 'act:ride', 'act:tame', 'act:spell_cancel', 'act:smelt']) if (!ids.has(id)) m.push(id);
      return m; }""")
    check(not miss, 'every spell, consumable, food, pet command, window and core action is in the catalogue', miss)
    badid = ev("""() => __SF.actionList().filter(a => !/^(ui|act|tgt):[\\w-]{1,40}$|^spell:[\\w.-]{1,40}$/.test(a.id) || !a.bar || !['item', 'spell', 'act'].includes(a.bar.k) || !/^[a-z0-9_.]{1,40}$/.test(a.bar.id)).map(a => a.id)""")
    check(not badid, 'every id fits the key store, and every hotbar entry fits the server hotbar', badid)
    dup = ev("() => { const s = new Set(), d = []; for (const a of __SF.actionList()) { const k = a.bar.k + ':' + a.bar.id; if (s.has(k)) d.push(k); s.add(k); } return d; }")
    check(not dup, 'no two actions share a hotbar entry', dup)
    ev("() => __SF.openPanel('keys')"); pg.wait_for_timeout(150)
    rows = ev("() => [...document.querySelectorAll('#panel [data-a=kbset]')].map(b => b.dataset.id)")
    check(all(i in rows for i in ['act:craft_blacksmithy', 'act:gather_mining', 'act:pet_follow', 'act:use_draught', 'ui:help', 'act:spell_cancel']), 'the new actions are listed in the key panel', [i for i in ['act:craft_blacksmithy', 'act:gather_mining', 'act:pet_follow', 'act:use_draught', 'ui:help', 'act:spell_cancel'] if i not in rows])
    reset()
    # ---------- offline: blacksmith ----------
    for idk in [('act:craft_blacksmithy', 'ctrl+b'), ('act:smelt', 'ctrl+j'), ('act:gather_mining', 'ctrl+m'), ('act:tame', 't'), ('act:pet_follow', 'ctrl+f'), ('act:pet_stay', 'ctrl+k'), ('act:pet_attack', 'ctrl+y'), ('act:spell_cancel', 'ctrl+x'), ('act:use_draught', 'ctrl+u')]:
        r = ev("a => __SF.kbAssign(a[0], a[1], true)", list(idk)); check(r == '', 'bind ' + idk[0] + ' to ' + idk[1], r)
    stn = ev("() => { const s = __SF.STATIONS.find(s => s.k === 'anvil' && !s.town && !s.home) || __SF.STATIONS.find(s => s.k === 'anvil'); return s; }")
    home = ev("() => [__SF.P.x, __SF.P.y]")
    ev("s => { __SF.P.x = s.x + .5 + 1.2; __SF.P.y = s.y + .5; }", stn); reset()
    press('Control+b'); s1 = st()
    check(s1['panel'] == 'craft' and s1['cui'] and s1['cui']['st'] in ('forge', 'anvil'), 'Blacksmithy key beside an anvil opens the crafting window', s1)
    cat = ev("() => __SF.actState().cui && __SF.actState().cui.cat")
    smithcats = ev("() => [...new Set(__SF.SF.RECIPES.filter(r => r.skill === 'blacksmithy').map(r => r.cat || 'Blacksmithy'))]")
    check(cat in smithcats, 'it opens on a Blacksmithy recipe page', [cat, smithcats])
    reset(); ev("() => { const f = __SF.STATIONS.find(s => s.k === 'forge' && !s.home); __SF.P.x = f.x + .5 + 1.2; __SF.P.y = f.y + .5; }"); press('Control+j'); s2 = st()
    check(s2['panel'] == 'craft' and s2['cui']['st'] == 'forge' and s2['cui']['cat'] == 'Smelt', 'Smelt key beside a forge opens its smelting page', s2)
    reset(); ev("h => { __SF.P.x = h[0]; __SF.P.y = h[1]; }", home); press('Control+b')
    check(st()['panel'] is None and 'forge or an anvil' in lastlog(), 'Blacksmithy key away from a station explains what is needed and opens nothing', [st(), lastlog()])
    rock = ev("""() => { const S = __SF, P = S.P; for (let r = 2; r < 120; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = Math.floor(P.x) + dx, y = Math.floor(P.y) + dy, n = S.nodeAt(x, y); if (n && n.skill === 'mining') return [x, y]; } return null; }""")
    check(rock is not None, 'a rock face exists near the start for the mining probe', rock)
    if rock:
        ev("r => { __SF.P.x = r[0] + .5 + 1.4; __SF.P.y = r[1] + .5; __SF.P.skills.mining.v = 1000; }", rock); reset()
        ev("() => { const S = __SF; for (const it of [...S.P.pack.items]) if (it.id === 'pickaxe') S.SF.removeQty(S.P.pack, 'pickaxe', it.qty || 1); if (S.P.equip.weapon && S.P.equip.weapon.id === 'pickaxe') S.P.equip.weapon = null; }")
        press('Control+m'); check(st()['task'] is None and 'pickaxe' in lastlog().lower(), 'Mine without a pickaxe says so and starts nothing', [st(), lastlog()])
        ev("() => __SF.SF.addItem(__SF.P.pack, __SF.SF.newItem('pickaxe', 1))"); reset()
        press('Control+m'); s3 = st()
        check(s3['task'] == 'gather' and ev("() => __SF.P.sel && __SF.P.sel.skill") == 'mining', 'Mine with a pickaxe starts mining the rock beside you', [s3, lastlog()])
    # ---------- offline: tamer ----------
    reset(); ev("h => { __SF.P.x = h[0]; __SF.P.y = h[1]; }", home)
    press('t'); check(st()['pick'], 'Animal Taming asks you to pick a creature (never searches by itself)', [st(), lastlog()])
    ev("() => __SF.ACT.scrclose && 0"); press('Escape'); reset()
    press('Control+f'); check('no pets' in lastlog().lower() or ev("() => __SF.actionAvail('act:pet_follow')") != '', 'pet command with no pets does nothing', lastlog())
    pet = ev("""() => { const S = __SF, P = S.P; let m = null; for (const [dx, dy] of [[1.2, .3], [-1.2, .3], [.3, 1.2], [.3, -1.2], [1.6, 1.6], [-1.6, -1.6]]) { m = S.spawnMon('deer', P.x + dx, P.y + dy); if (m) { m.x = P.x + dx; m.y = P.y + dy; m.sect = P.sect; } if (m && S.los(P, m)) break; if (m) { m.gone = true; S.ents.splice(S.ents.indexOf(m), 1); } m = null; } if (!m) return false; m.kind = 'pet'; m.order = 'follow'; m.loyal = 100; m.owner = P.charId || null;
        P.skills.animaltaming.v = 1000; P.skills.animallore.v = 1000; window.__pet = m; return true; }""")
    check(pet, 'a test pet can be placed')
    if pet:
        press('Control+k'); check(ev("() => window.__pet.order") == 'stay', 'Pets: stay key orders the pet to stay', [ev("() => window.__pet.order"), lastlog(), ev("() => __SF.INPUT.trace.slice(-2)")])
        press('Control+f'); check(ev("() => window.__pet.order") == 'follow', 'Pets: follow key brings it back to follow', ev("() => window.__pet.order"))
        ev("() => { __SF.P.sel = null; window.__said = __SF.LOG[__SF.LOG.length - 1]; }"); press('Control+y'); said = ev("() => __SF.LOG.slice(__SF.LOG.lastIndexOf(window.__said) + 1).map(l => l.t)")   # every line since: a deed for the skills this test gave itself may come after it
        check(ev("() => window.__pet.order") == 'follow' and any('select' in t.lower() for t in said), 'Pets: attack with nothing selected attacks nothing', [ev("() => window.__pet.order"), said])
    # ---------- offline: mage ----------
    reset()
    spell = ev("() => { const S = __SF, k = S.MG.bookSpells(S.P.pack); const sp = S.MG.SPELLS.find(s => k.has(s.id) && s.circle === 1 && s.mp <= S.P.mana); return sp ? sp.id : null; }")
    check(spell is not None, 'the mage knows a first-circle spell', spell)
    if spell:
        ev("s => __SF.kbAssign('spell:' + s, 'g', true)", spell); ev("() => { __SF.P.spellReadyAt = 0; __SF.P.mana = __SF.P.maxMana || 50; }")
        press('g'); s4 = st(); check(s4['prep'] == spell or s4['held'] == spell, 'a spell key prepares that spell', s4)
        press('Control+x'); pg.wait_for_timeout(100); s5 = st(); check(s5['prep'] is None and s5['held'] is None, 'Cancel spell key lets it go', s5)
    ev("() => { const S = __SF; S.SF.addItem(S.P.pack, S.SF.newItem('draught', 2)); S.P.hp = Math.max(1, S.P.hp - 20); S.P.cd = {}; S.P.consumeGap = 0; }")
    n0 = ev("() => __SF.SF.count(__SF.P.pack, 'draught')"); press('Control+u'); pg.wait_for_timeout(200)
    n1 = ev("() => __SF.SF.count(__SF.P.pack, 'draught')")
    check(n1 == n0 - 1, 'a potion key drinks exactly one', [n0, n1, lastlog()])
    # ---------- offline: hotbar entries ----------
    reset(); ev("s => { __SF.P.x = s.x + .5 + 1.2; __SF.P.y = s.y + .5; __SF.P.hotbar[0] = { k: 'act', id: 'craft_blacksmithy' }; __SF.P.hotbar[1] = { k: 'act', id: 'ui_help' }; __SF.P.hbPage = 0; }", stn)
    press('1'); check(st()['panel'] == 'craft', 'a Blacksmithy hotbar slot opens the crafting window', st())
    reset(); press('2'); check(st()['panel'] == 'help', 'a window on the hotbar opens it', st())
    if ev("() => !!document.getElementById('abar')"):   # the bottom bar (stage C5) names the new entries and offers them in its picker
        pg.wait_for_timeout(400)
        lab = ev("() => document.querySelector('#abar .abs[data-i=\"0\"]').getAttribute('aria-label')")
        check('Blacksmithy' in lab, 'the action bar names a Blacksmithy slot', lab)
        ch = ev("() => (__SF.actBarChoices() || []).map(c => c.k + ':' + c.id)")
        if ev("() => !!__SF.actionOf('tgt:last')"):
            check(ev("() => __SF.actionOf('tgt:last').bar.id") == 'tgt_last' and 'act:tgt_last' in ch, 'targeting commands (stage C8) can go on the bar too', ev("() => __SF.actionOf('tgt:last')"))
        check(all(x in ch for x in ['act:craft_blacksmithy', 'act:gather_mining', 'act:pet_follow', 'item:draught', 'act:ui_map']), 'the action bar picker offers the new actions', [x for x in ['act:craft_blacksmithy', 'act:gather_mining', 'act:pet_follow', 'item:draught', 'act:ui_map'] if x not in ch])
    reset(); ev("h => { __SF.P.x = h[0]; __SF.P.y = h[1]; }", home)
    # ---------- online (simulated session) ----------
    ev("""() => { const S = __SF; window.__sent = [];
      const ws = { readyState: 1, send: m => { const o = JSON.parse(m); /* the line check (a ping after a command) is not the action */ if (o.type !== 'ping') window.__sent.push(o); } };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, magic: true, pets: true, gather: true, craft: true, chests: true, stealth: true, lore: true, track: true, bard: true, theft: true, remotes: new Map(), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      let n = 9000; for (const it of S.P.pack.items) it.sid = ++n;
      if (window.__pet) { window.__pet.online = true; window.__pet.nid = 55; }
      const m = { kind: 'mon', online: true, id: 1e6 + 77, nid: 77, type: 'deer', name: 'a deer', x: S.P.x + 1.5, y: S.P.y + .5, sect: 0, hp: 20, max: 20, state: 'idle', buf: [] };
      S.ents.push(m); window.__deer = m; }""")
    sent = lambda: ev("() => window.__sent.map(m => m.type + ':' + (m.p && (m.p.op || m.p.id || m.p.spell) || ''))")
    sclear = lambda: ev("() => { window.__sent.length = 0; }")
    def okey(key): sclear(); press(key); return sent()
    ev("s => { __SF.P.x = s.x + .5 + 1.2; __SF.P.y = s.y + .5; }", stn); reset()
    r = okey('Control+b'); check(r == [] and st()['panel'] == 'craft', 'online: Blacksmithy key opens the crafting window and sends nothing yet', [r, st()])
    sclear(); ev("() => { const S = __SF, r = S.SF.RECIPES.find(r => r.skill === 'blacksmithy'); S.CUI_set ? 0 : 0; }")
    reset(); ev("h => { __SF.P.x = h[0]; __SF.P.y = h[1]; }", home)
    r = okey('Control+b'); check(r == [] and st()['panel'] is None and 'forge or an anvil' in lastlog(), 'online: away from a station, nothing is sent and it says why', [r, st(), lastlog()])
    if rock:
        ev("r => { __SF.P.x = r[0] + .5 + 1.4; __SF.P.y = r[1] + .5; __SF.P.sel = null; }", rock)
        r = okey('Control+m'); check(r == ['gather:start'], 'online: Mine sends one gather start', [r, lastlog()])
        ev("h => { __SF.P.x = h[0]; __SF.P.y = h[1]; }", home); ev("() => { window.__deer.x = __SF.P.x + 1.5; window.__deer.y = __SF.P.y + .5; }")
    ev("() => { __SF.P.sel = null; }"); r = okey('t'); check(r == [], 'online: Animal Taming with nothing selected sends nothing', [r, lastlog()])
    ev("() => { __SF.P.sel = window.__deer; }"); r = okey('t'); check(r == ['pet:tame'], 'online: Animal Taming on the selected creature sends one tame', [r, lastlog()])
    if pet:
        ev("() => { __SF.P.sel = null; }")
        r = okey('Control+k'); check(r == ['pet:stay'], 'online: Pets: stay sends one stay', r)
        r = okey('Control+f'); check(r == ['pet:follow'], 'online: Pets: follow sends one follow', r)
        ev("() => { __SF.P.sel = window.__deer; }"); r = okey('Control+y'); check(r == ['pet:attack'], 'online: Pets: attack on the selection sends one attack', r)
    if spell:
        ev("() => { __SF.P.prep = null; __SF.P.held = null; __SF.P.sel = null; }")
        r = okey('g'); check(r == ['cast:prep'], 'online: the spell key asks the server to prepare it, once', r)
        ev("s => { __SF.P.prep = { sp: __SF.SF.SPELL[s], t1: 1e9 }; }", spell); r = okey('Control+x'); check(r == ['cast:cancel'], 'online: Cancel spell sends one cancel', r); ev("() => { __SF.P.prep = null; }")
    r = okey('Control+u'); check(r == ['item:use'] and ev("() => (__SF.P.pack.items.find(i => i.sid === window.__sent[0].p.item) || {}).id") == 'draught', 'online: the potion key sends one use of that potion', [r, ev("() => window.__sent")])
    sclear(); ev("() => { const o = { key: 'b', code: 'KeyB', ctrlKey: true, bubbles: true, cancelable: true }; __SF.closePanel(); document.body.dispatchEvent(new KeyboardEvent('keydown', o)); for (let i = 0; i < 3; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ repeat: true }, o))); document.body.dispatchEvent(new KeyboardEvent('keyup', o)); }")
    check(ev("() => __SF.INPUT.trace.filter(t => t.id === 'act:craft_blacksmithy').length") >= 1 and sent() == [], 'online: a held key with repeats is one intent and sends nothing extra', sent())
    # hotbar: entries the online bar used to refuse
    ev("s => { __SF.P.x = s.x + .5 + 1.2; __SF.P.y = s.y + .5; __SF.P.hotbar[2] = { k: 'act', id: 'draw' }; __SF.P.hotbar[0] = { k: 'act', id: 'craft_blacksmithy' }; }", stn); reset()
    r = okey('1'); check(r == [] and st()['panel'] == 'craft', 'online: a Blacksmithy hotbar slot opens the crafting window', [r, st()])
    reset(); r = okey('3'); check(r == [] and st()['panel'] == 'craft' and 'not available' not in lastlog().lower(), 'online: Cartography from the hotbar opens its window (it said "not available online" before)', [r, st(), lastlog()])
    # every catalogue action online: nothing throws, and none quietly runs an offline rule (each sends at most one command)
    many = ev("""() => { const S = __SF, out = []; for (const a of S.actionList()) { if (a.id === 'act:pet_dismiss' || a.id === 'act:war' || /^ui:/.test(a.id)) continue;
        window.__sent.length = 0; S.P.prep = null; S.P.held = null; S.P.task = null; try { S.inputRun(a.id, 'test'); } catch (e) { out.push(a.id + ' threw ' + e); } if (window.__sent.length > 1) out.push(a.id + ' sent ' + window.__sent.length); S.closePanel(); }
        return out; }""")
    check(not many, 'online: every catalogue action runs without errors and sends at most one command', many)
    ev("() => __SF.owStdOnw(null)")
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('FAIL: ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
