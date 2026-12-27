# Gear sets and restocking (Asmax 2026-12-23 / 12-26; docs/design/GEAR_SETS.md, src/loadout.js, shared/loadout.js).
#   offline (real page): saving what you wear, putting it on by button, key, bar slot and controller; a piece that is banked, gone or
#            broken is named and left out; not within 10 seconds of a fight; the ghost; replacing and clearing ask once more; names;
#            restocking beside a banker only, up to the amounts, within the weight limit; the lists survive a save and a reload; a save
#            from before the feature starts with empty lists.
#   phone: the window fits, its buttons are big enough, one tap puts a set on.
#   online (simulated: the page's session is a stand-in, owSend is captured, no server answers): one press is one command.
# usage: python3 tests/keys-smoke/loadout.py Shardfall_vX.html [/path/to/chrome] [screenshot dir]
import sys, os, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.349.html'); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
shots = sys.argv[3] if len(sys.argv) > 3 else None
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got)[:400]})'))
    if not ok: fails.append(msg)
GIVE = """() => { const S = __SF, P = S.P, SF = S.SF; P.str = 100; P.lastCombat = -99;
  for (const s in P.equip) P.equip[s] = null; P.pack.items.length = 0; P.bank.items.length = 0;
  const put = (id, q, where) => { const it = SF.newItem(id, q || 1); (where || P.pack).items.push(it); return it; };
  window.__it = { sword: put('sword'), mace: put('mace'), tunic: put('ringmail_tunic'), legs: put('ringmail_leggings'), shield: put('buckler') }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    def start(ctx, name):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(600)
        pg.evaluate("o => __CC.quick(o)", {'name': name, 'template': 'swordsman'}); pg.wait_for_timeout(1200)
        pg.evaluate("() => { __SF.closePanel(); document.activeElement && document.activeElement.blur && document.activeElement.blur(); }")
        return pg
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, device_scale_factor=2 if shots else 1)
    pg = start(ctx, 'Setwearer'); ev = pg.evaluate
    def press(key): pg.keyboard.press(key); pg.wait_for_timeout(120)
    def click(sel): pg.click(sel, timeout=4000); pg.wait_for_timeout(120)
    logs = lambda n=3: ev("n => __SF.LOG.slice(-n).map(l => l.t).join(' | ')", n)
    worn = lambda: ev("() => { const o = {}; for (const s in __SF.P.equip) if (__SF.P.equip[s]) o[s] = __SF.P.equip[s].uid; return o; }")
    uid = lambda k: ev("k => window.__it[k].uid", k)
    missing = ev("() => ['sword','mace','ringmail_tunic','ringmail_leggings','buckler','bandage','arrow','ginseng'].filter(i => !__SF.SF.ITEMS[i])")
    check(not missing, 'the test items exist', missing)
    # ---------- the catalogue ----------
    acts = ev("() => Object.fromEntries(__SF.actionList().filter(a => /^act:(set_|restock)|^ui:kit$/.test(a.id)).map(a => [a.id, a.cat]))")
    check(len(acts) == 7 and all(acts.get('act:set_%d' % i) == 'Equipment' for i in range(1, 6)), 'five gear sets, restock and the window are actions', acts)
    ids = ev("() => __SF.kbDefs().map(d => d[0])"); check(all(i in ids for i in acts), 'all of them can have a key', [i for i in acts if i not in ids])
    ch = ev("() => (__SF.actBarChoices() || []).map(c => c.k + ':' + c.id)"); check(all(x in ch for x in ['act:set_1', 'act:restock', 'act:ui_kit']), 'the action bar picker offers them')
    pad = ev("() => { const S = __SF, out = {}; for (const id of ['act:set_1', 'act:restock', 'ui:kit']) { S.plFresh(); out[id] = (S.plPut({ s: 0, l: 'lt', b: 'up' }, id), S.plGet({ s: 0, l: 'lt', b: 'up' })); } localStorage.removeItem('shardfall.pad.v1'); S.plFresh(); return out; }")
    check(all(pad[i] == i for i in pad), 'a controller position takes them', pad)
    # ---------- saving and wearing ----------
    ev(GIVE); ev("() => { const S = __SF, i = window.__it; for (const k of ['sword', 'tunic', 'shield']) S.equipUid ? S.equipUid(i[k].uid) : S.SF.EQ.equipItem(S.P, { uid: i[k].uid }); }")
    w1 = worn(); check(w1.get('weapon') == uid('sword') and w1.get('chest') == uid('tunic') and w1.get('shield') == uid('shield'), 'three pieces worn', w1)
    press('b'); check(ev("() => !!document.querySelector('#panel [data-a=kitopen]')"), 'the backpack has a way in'); click('#panel [data-a=kitopen]')
    check(ev("() => document.querySelector('#panel').dataset.kind") == 'kit' and ev("() => document.querySelectorAll('#panel .kitset').length") == 5, 'it opens Gear sets and restock, with five sets')
    click('#panel [data-a=kitstore][data-i="0"]'); check(ev("() => Object.keys(__SF.kitOf().sets[0].it).length") == 3, 'Save what I wear keeps the three pieces', logs())
    pg.fill('#panel [data-kitname="0"]', 'Guard <b>duty</b>'); click('#panel [data-a=kitstore][data-i="1"]'); pg.wait_for_timeout(600)
    check(ev("() => __SF.kitOf().sets[0].n") == 'Guard bdutyb', 'a name is kept, without markup', ev("() => __SF.kitOf().sets[0].n"))
    check(ev("() => !!__SF.kitOf().sets[1]"), 'the press that left the name field still lands')
    check('Guard bdutyb' in ev("() => __SF.actionOf('act:set_1').n"), 'the action carries the name')
    press('Escape')
    ev("() => { const S = __SF, i = window.__it, E = S.SF.EQ; E.equipItem(S.P, { uid: i.mace.uid }); E.unequipItem(S.P, { slot: 'chest' }); S.kitOf().sets[1] = null; S.kitChanged(); }")
    ev("() => __SF.kbAssign('act:set_1', 'ctrl+alt+j', true, 0)"); press('Control+Alt+j')
    w = worn(); check(w == w1, 'its key puts the set back on', [w, w1, logs()])
    check('3 pieces' in logs() or '2 pieces' in logs(), 'and says what went on', logs())
    press('Control+Alt+j'); check('already wear' in logs(1), 'pressing again: already worn', logs(1))
    ev("() => { const S = __SF, E = S.SF.EQ; E.unequipItem(S.P, { slot: 'chest' }); S.P.hotbar[5] = { k: 'act', id: 'set_1' }; S.refreshHud && S.refreshHud(); }"); pg.wait_for_timeout(500)
    bar = ev("() => { const s = document.querySelector('.abs[data-i=\"5\"]'); return [s.getAttribute('aria-label'), !!s.querySelector('.abbd')]; }")
    check('Guard bdutyb' in bar[0] and bar[1], 'a bar slot shows the set with its number', bar)
    click('.abs[data-i="5"]'); check(worn() == w1, 'the bar slot puts it on', logs())
    # ---------- what is left out ----------
    ev("() => { const S = __SF, P = S.P, i = window.__it, E = S.SF.EQ; for (const s of ['chest', 'shield', 'weapon']) E.unequipItem(P, { slot: s }); S.SF.transfer(P.pack, P.bank, i.tunic.uid, 1, {}); i.shield.cond = 0; }")
    press('Control+Alt+j'); w = worn(); l = logs(4)
    check(w.get('weapon') == uid('sword') and 'chest' not in w and 'shield' not in w, 'a banked and a broken piece stay off, the rest goes on', w)
    check('in your bank' in l and 'broken' in l, 'both are named with the reason', l)
    ev("() => { const P = __SF.P; P.pack.items = P.pack.items.filter(i => i !== window.__it.shield); const o = __SF.SF.newItem('buckler', 1); P.pack.items.push(o); }"); press('Control+Alt+j')
    check('shield' not in worn() and 'no longer with you' in logs(4), 'a piece that is gone is never swapped for another of its kind', [worn(), logs(4)])
    ev("() => { const S = __SF; S.SF.EQ.unequipItem(S.P, { slot: 'weapon' }); S.P.lastCombat = S.GT; }"); press('Control+Alt+j')
    check('weapon' not in worn() and '10 seconds' in logs(1), 'not in a fight', logs(1))
    ev("() => { __SF.P.lastCombat = -99; __SF.P.ghost = true; }"); press('Control+Alt+j'); check('weapon' not in worn(), 'a ghost dresses nothing', logs(1)); ev("() => { __SF.P.ghost = false; }")
    # ---------- replacing and clearing ask once more ----------
    ev("() => __SF.openPanel('kit')"); pg.wait_for_timeout(100); before = ev("() => JSON.stringify(__SF.kitOf().sets[0])"); ev("() => { const S = __SF; S.SF.EQ.equipItem(S.P, { uid: window.__it.mace.uid }); }")
    click('#panel [data-a=kitstore][data-i="0"]'); check(ev("() => JSON.stringify(__SF.kitOf().sets[0])") == before, 'replacing a set asks once more', logs(1))
    click('#panel [data-a=kitstore][data-i="0"]'); check(ev("() => __SF.kitOf().sets[0].it.weapon[0]") == 'mace' and ev("() => __SF.kitOf().sets[0].n") == 'Guard bdutyb', 'the second press replaces it, the name stays')
    click('#panel [data-a=kitclear][data-i="0"]'); check(ev("() => !!__SF.kitOf().sets[0]"), 'clearing asks once more'); click('#panel [data-a=kitclear][data-i="0"]'); check(not ev("() => !!__SF.kitOf().sets[0]"), 'the second press clears it')
    # ---------- the restock list ----------
    ev("""() => { const S = __SF, P = S.P, SF = S.SF; P.pack.items = P.pack.items.filter(i => i.id !== 'bandage'); SF.addItem(P.pack, SF.newItem('bandage', 12)); SF.addItem(P.pack, SF.newItem('ginseng', 7));
      SF.addItem(P.bank, SF.newItem('bandage', 60)); SF.addItem(P.bank, SF.newItem('ginseng', 200)); S.closePanel(); S.openPanel('kit'); }"""); pg.wait_for_timeout(150)
    click('#panel [data-a=kitcarry]'); st = ev("() => __SF.kitOf().stock"); check(sorted(st) == [['bandage', 12], ['ginseng', 7]], 'Add what I carry takes the kinds and amounts in the backpack', st)
    click('#panel [data-a=kitstep][data-id=ginseng][data-d="1"]'); check(dict(ev("() => __SF.kitOf().stock"))['ginseng'] == 8, 'plus raises an amount')
    pg.fill('#panel [data-kitamt=bandage]', '100'); pg.keyboard.press('Tab'); pg.wait_for_timeout(100); check(dict(ev("() => __SF.kitOf().stock"))['bandage'] == 100, 'an amount can be typed')
    pg.fill('#panel [data-kitamt=ginseng]', '50'); pg.keyboard.press('Tab'); pg.wait_for_timeout(100)
    pg.select_option('#kitpick', 'arrow'); pg.fill('#kitqty', '40'); click('#panel [data-a=kitadd]'); check(dict(ev("() => __SF.kitOf().stock")).get('arrow') == 40, 'a kind can be added with its amount', ev("() => __SF.kitOf().stock"))
    ev("() => { const S = __SF; for (const e of S.ents) if (e.kind === 'npc' && (e.role === 'banker' || e.role === 'campbank') && Math.hypot(e.x - S.P.x, e.y - S.P.y) <= 6) { S.P.x += 12; } }")
    count = lambda w2, i: ev("([w, i]) => __SF.P[w].items.reduce((n, x) => n + (x.id === i ? x.qty : 0), 0)", [w2, i])
    click('#panel [data-a=kitrestock]'); check('banker' in logs(1) and count('pack', 'bandage') == 12, 'away from a bank it says so and moves nothing', logs(1))
    ok = ev("() => { const S = __SF, n = S.ents.find(e => e.kind === 'npc' && e.role === 'banker' && S.npcAvail ? S.npcAvail(e) : e.kind === 'npc' && e.role === 'banker'); if (!n) return false; S.P.x = n.x + 1.2; S.P.y = n.y + .6; S.P.sect = n.sect || 0; return !!S.kitBanker(); }")
    check(ok, 'standing by a banker')
    click('#panel [data-a=kitrestock]')
    check([count('pack', 'bandage'), count('bank', 'bandage'), count('pack', 'ginseng'), count('bank', 'ginseng')] == [72, 0, 50, 157], 'the backpack is topped up from the bank, no unit made or lost', [count('pack', 'bandage'), count('bank', 'bandage'), count('pack', 'ginseng'), count('bank', 'ginseng'), logs()])
    check('Not in your bank' in logs(1) and '40 arrow' in logs(1).lower(), 'what the bank did not have is named', logs(1))
    if shots:
        ev("() => { const S = __SF, i = window.__it; for (const k of ['sword', 'legs']) S.SF.EQ.equipItem(S.P, { uid: i[k].uid }); S.renderPanel && S.renderPanel(); }"); click('#panel [data-a=kitstore][data-i="0"]'); pg.fill('#panel [data-kitname="0"]', 'Travelling'); pg.keyboard.press('Tab'); pg.wait_for_timeout(600)
        pg.screenshot(path=os.path.join(shots, 'gear-sets-desktop.png')); ev("() => { const b = document.querySelector('#panel .pb'); b.scrollTop = b.scrollHeight; }"); pg.wait_for_timeout(200); pg.screenshot(path=os.path.join(shots, 'restock-desktop.png'))
    ev("() => { const S = __SF; S.kitOf().stock = [['ginseng', 5000]]; S.P.str = 10; S.SF.addItem(S.P.bank, S.SF.newItem('ginseng', 5000)); }"); tot = count('pack', 'ginseng') + count('bank', 'ginseng')
    click('#panel [data-a=kitrestock]'); check(count('pack', 'ginseng') + count('bank', 'ginseng') == tot and 'heavy' in logs(1).lower() or count('pack', 'ginseng') == 5000, 'the carrying limit holds, no unit made or lost', [tot, count('pack', 'ginseng'), logs(1)])
    qb = ev("() => ['[data-a=kitwear]', '[data-a=kitrestock]'].map(s => { const e = document.querySelector('#panel ' + s); const h = e && __SF.qbOf(e); return h && h.id; })"); check(qb[1] == 'act:restock', 'Quick Bind finds the action under the button', qb)
    # ---------- saved with the character ----------
    ev("() => { const S = __SF; S.P.str = 100; S.kitOf().stock = [['bandage', 80]]; S.SF.EQ.equipItem(S.P, { uid: window.__it.sword.uid }); }"); click('#panel [data-a=kitstore][data-i="2"]')
    kept = ev("() => { __SF.save(); return JSON.stringify(__SF.kitOf()); }"); pg.reload(); pg.wait_for_timeout(900)
    raw = ev("() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i), v = localStorage.getItem(k); try { const o = JSON.parse(v); if (o && o.char && o.char.kit) return JSON.stringify(o.char.kit); } catch (_) { } } return null; }")
    check(raw == kept, 'the lists are in the save', [raw, kept])
    clean = ev("() => { const L = SF_LOADOUT, S = __SF.SF; return [undefined, null, 5, 'x', { sets: 3, stock: 'no' }, { sets: [{ it: { weapon: ['sword', 'evil<script>'], chest: ['sword', '4'] } }], stock: [['nosuch', 5], ['sword', 2], ['bandage', -4], ['bandage', 1e9]] }].map(v => JSON.stringify(L.clean(S, v))); }")
    check(all(json.loads(c)['sets'] == [None] * 5 for c in clean) and json.loads(clean[5])['stock'] == [['bandage', 5000]] and json.loads(clean[0])['stock'] == [], 'an older or damaged save starts clean', clean)
    ctx.close()
    # ---------- a phone ----------
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=3 if shots else 1, is_mobile=True, has_touch=True); pg = start(ctx, 'Pocketwarden'); ev = pg.evaluate
    ev(GIVE); ev("() => { const S = __SF, i = window.__it; for (const k of ['sword', 'tunic', 'legs']) S.SF.EQ.equipItem(S.P, { uid: i[k].uid }); S.openPanel('kit'); }"); pg.wait_for_timeout(200)
    pg.tap('#panel [data-a=kitstore][data-i="0"]'); pg.wait_for_timeout(150); ev("() => { __SF.SF.EQ.unequipItem(__SF.P, { slot: 'chest' }); }")
    box = ev("() => { const r = document.querySelector('#panel').getBoundingClientRect(), b = [...document.querySelectorAll('#panel .ktb .btn')].map(e => e.getBoundingClientRect()); return { in: r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, h: Math.min(...b.map(x => x.height)), over: b.some(x => x.right > r.right + 1) }; }")
    check(box['in'] and box['h'] >= 34 and not box['over'], 'phone: the window fits and its buttons can be tapped', box)
    if shots: pg.screenshot(path=os.path.join(shots, 'gear-sets-phone.png'))
    pg.tap('#panel [data-a=kitwear][data-i="0"]'); pg.wait_for_timeout(150); check(ev("() => !!__SF.P.equip.chest"), 'phone: one tap puts the set on')
    pg.tap('#panel [data-a=assign][data-id=set_1]'); pg.wait_for_timeout(150); t = ev("() => (document.querySelector('#tusheet') || {}).textContent || ''"); check('Gear set 1' in t and 'undefined' not in t, 'phone: Slot offers the action bar, by name', t[:160])
    pg.tap('#tusheet [data-slot="8"]'); pg.wait_for_timeout(100); check(ev("() => (__SF.P.hotbar[8] || {}).id") == 'set_1', 'phone: the slot takes it', ev("() => __SF.P.hotbar[8]"))
    ev("() => { const c = document.querySelector('#tusheet [data-x=close]'); if (c) c.click(); }")
    # ---------- online (simulated session) ----------
    U = ['11111111-1111-4111-8111-11111111111%d' % i for i in range(5)]
    ev(GIVE); ev("""U => { const S = __SF, P = S.P; S.closePanel(); window.__sent = []; const ws = { readyState: 1, send: m => window.__sent.push(JSON.parse(m)) };
      Object.values(window.__it).forEach((it, i) => { it.sid = U[i]; });
      const bank = { kind: 'npc', online: true, counter: 'bank', nid: 900, role: 'banker', name: 'Test, banker', x: P.x + 1, y: P.y, sect: P.sect };
      S.owStdOnw({ L: { ws, status: 'connected' }, combat: true, items: true, economy: true, kit: true, kitSent: '', remotes: new Map([[900, bank]]), ctx: {}, ps: {}, pending: [], batch: [], uidOf: new Map(), pstat: new Map() });
      P.lastCombat = S.GT; S.kitOf().sets = [{ n: 'Duel', it: { weapon: ['sword', U[0]], chest: ['ringmail_tunic', U[2]], shield: ['buckler', U[4].replace(/.$/, '9')] } }, null, null, null, null]; S.kitOf().stock = [['bandage', 100]]; S.kitChanged(); }""", U)
    sent = lambda t: ev("t => window.__sent.filter(m => m.type === t).map(m => m.p)", t)
    pg.wait_for_timeout(100); ev("() => { window.__sent.length = 0; __SF.kitWear(0); }")
    s = sent('item'); check(s == [{'op': 'dress', 'items': [U[0], U[2]]}], 'online: one press sends one dress with the pieces you have; the fight rule is the server\'s', s)
    check(ev("() => !__SF.P.equip.weapon"), 'online: nothing changes until the server says so')
    ev("U => __SF.kitNews({ k: 'kit', op: 'dress', on: [U[0]], worn: 0, gone: 0, refused: [[U[2], 'Too heavy.']] })", U); l = ev("() => __SF.LOG.slice(-3).map(x => x.t).join(' | ')"); check('Duel' in l and 'too heavy' in l.lower(), 'online: the answer is told', l)
    ev("() => { window.__sent.length = 0; __SF.kitRestock(); }"); s = sent('counter'); check(s == [{'op': 'restock', 'at': 900, 'stock': [['bandage', 100]]}], 'online: one press sends one restock', s)
    ev("() => { window.__sent.length = 0; __SF.kitSync(); __SF.kitSync(); }"); s = sent('kit'); check(len(s) == 1 and s[0]['stock'] == [['bandage', 100]] and s[0]['sets'][0]['n'] == 'Duel', 'online: the lists are sent once when they changed', s)
    good = ev("m => [...window.__sent.filter(x => x.type === 'kit'), { v: __SF.ONP.PROTOCOL_VERSION, type: 'item', p: { op: 'dress', items: m } }].map(x => __SF.ONP.parseClient(JSON.stringify(x))).map(r => r.ok || r)", [U[0], U[2]]); check(good == [True, True], 'online: the messages are ones the protocol takes', good)
    ev("() => __SF.owStdOnw(null)"); ctx.close()
    check(not errs, 'no page errors', errs[:5]); b.close()
print(('FAILED: ' + str(len(fails))) if fails else 'all loadout checks passed'); sys.exit(1 if fails else 0)
