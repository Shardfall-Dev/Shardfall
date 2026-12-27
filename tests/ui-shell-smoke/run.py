# Browser checks for the v0.64 menu, Character window, two-view backpack and shared window style (Python Playwright + Chrome).
# usage: python3 tests/ui-shell-smoke/run.py Shardfall_vX.html [/path/to/chrome] [--shots DIR]
# The full equipment interaction with a mouse (desktop) and by touch (landscape phone): open Character and Backpack, compare a
# chestplate with the one worn, equip it, paper doll and armor rating update, back to the world. Also: the menu (anchored, labels,
# icons, Escape / close / outside press without moving, targeting or attacking), reopening Character behind another window,
# stat lock / repair / remove refreshing the numbers, Grid and Classic over one inventory (item conservation, same-bag moves
# change nothing but the layout, overlap and bring to front, tidy, merge on drop, split), an old save without bag coordinates,
# reload, rotation, UI scale, Escape order, keyboard focus, window headers reachable on a small landscape phone.
import sys, os, json
from playwright.sync_api import sync_playwright

# v0.91: the backpack opens in the Classic (UO container) view by default; these checks drive the Grid view, so they choose it the way Options does, once the game has read its settings
# (touching localStorage from an init script at document start can read a stale copy during a reload and lose the save)
GRID_VIEW = "addEventListener('DOMContentLoaded', () => { try { const S = window.__SF && window.__SF.SETTINGS; if (S && S.bagStyle === undefined) { S.bagStyle = 'grid'; localStorage.setItem('shardfall.settings', JSON.stringify(S)); } } catch (e) { } })"
args = [a for a in sys.argv[1:]]
shots = os.environ.get('UI_SHELL_SHOTS', '/tmp/ui-shell-shots')
if '--shots' in args: i = args.index('--shots'); shots = args[i + 1]; del args[i:i + 2]
f = os.path.abspath(args[0] if args else 'Shardfall_v0.70.html')
chrome = args[1] if len(args) > 1 else '/usr/bin/google-chrome'
os.makedirs(shots, exist_ok=True)
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {json.dumps(got) if not isinstance(got, str) else got})'))
    if not ok: fails.append(msg)
J = lambda pg, js, a=None: pg.evaluate(js, a) if a is not None else pg.evaluate(js)

GIVE = """() => { const S = __SF, SF = S.SF, P = S.P; P.base.str = P.str = 100;
  const tunic = SF.EQ.make('chain_tunic', { origin: 'npc' }); SF.addItem(P.pack, tunic); S.equipUid(tunic.uid);
  const plate = SF.EQ.make('plate_chest', { origin: 'npc' }); SF.addItem(P.pack, plate);
  SF.addItem(P.pack, SF.newItem('reedash', 12)); SF.addItem(P.pack, SF.newItem('bandage', 10)); SF.addItem(P.pack, SF.newItem('gold', 75));
  S.save(); return { tunic: tunic.uid, plate: plate.uid }; }"""
# every unit the character owns, by item id (pack + worn): equal before and after means nothing was duplicated or lost
UNITS = """() => { const o = {}; const add = it => { if (it) o[it.id + '#' + it.uid] = it.qty; }; __SF.P.pack.items.forEach(add); Object.values(__SF.P.equip).forEach(add);
  const t = {}; for (const [k, q] of Object.entries(o)) { const id = k.split('#')[0]; t[id] = (t[id] || 0) + q; } return t; }"""
UIDS = "() => [...__SF.P.pack.items.map(i => i.uid), ...Object.values(__SF.P.equip).filter(Boolean).map(i => i.uid)].sort((a, b) => a - b)"
AR = "() => Math.round(__SF.EQ.effective(__SF.P).ar * 10) / 10"
AR_TILE = "() => { const e = document.querySelector('#eqwin .cstat-ar b'); return e ? parseFloat(e.textContent) : null; }"
STILL = """() => { const P = __SF.P; return { x: Math.round(P.x * 1000), y: Math.round(P.y * 1000), sel: P.sel ? (P.sel.name || P.sel.kind) : null, armed: !!P.armed, joy: !!__SF.JOY && !!__SF.JOY.on }; }"""
INSIDE = """() => { const a = document.querySelector('#panel .bagarea'); if (!a) return null; const r = a.getBoundingClientRect(); const items = [...a.querySelectorAll('.bagitem')];
  return { n: items.length, out: items.filter(b => { const q = b.getBoundingClientRect(); return q.left < r.left - 1 || q.top < r.top - 1 || q.right > r.right + 1 || q.bottom > r.bottom + 1; }).map(b => b.dataset.u) }; }"""
HEADS_OK = """() => { const vw = innerWidth, vh = innerHeight, out = []; for (const id of ['panel', 'eqwin', 'menuScr']) { const el = document.getElementById(id); if (!el || el.hidden) continue;
  const h = el.querySelector('.ph,.eqh,.mh'), x = el.querySelector('.ph .x,.eqh .x,.mh .x'); const r = h.getBoundingClientRect(), q = x.getBoundingClientRect();
  if (r.top < 0 || r.left < 0 || r.right > vw + 1 || q.right > vw + 1 || q.bottom > vh || q.width < 39 * __SF.uiScale()) out.push(id + ':' + [r.left, r.top, r.right, q.right, q.bottom, q.width].map(Math.round).join(',')); } return out; }"""

def start(pg, errs, name='Tess'):
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'Failed to load resource' not in m.text and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': name, 'template': 'swordsman'}); pg.wait_for_timeout(900)
    u = pg.evaluate(GIVE); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(900)
    return u

def mouse_drag(pg, src, dst=None, to=None):
    a = pg.locator(src).first.bounding_box(); ax, ay = a['x'] + a['width'] / 2, a['y'] + a['height'] / 2
    if to is None: z = pg.locator(dst).first.bounding_box(); to = (z['x'] + z['width'] / 2, z['y'] + z['height'] / 2)
    pg.mouse.move(ax, ay); pg.mouse.down(); pg.mouse.move(ax + 12, ay + 6, steps=3); pg.mouse.move(to[0], to[1], steps=8); pg.mouse.up(); pg.wait_for_timeout(250)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])

    # ======================= desktop, mouse =======================
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); ctx.add_init_script(GRID_VIEW); pg = ctx.new_page(); errs = []
    uid = start(pg, errs)
    units0 = J(pg, UNITS); uids0 = J(pg, UIDS)

    # ---- the menu ----
    pg.click('#b-menu'); pg.wait_for_timeout(200)
    m = J(pg, """() => { const m = document.querySelector('#menuScr'), r = m.getBoundingClientRect(), b = document.querySelector('#b-menu').getBoundingClientRect(), me = document.querySelector('#me').getBoundingClientRect(), mini = document.querySelector('#mini').getBoundingClientRect();
      const btns = [...m.querySelectorAll('.mgrid button')].map(x => x.textContent.replace(/C$/, '').trim()), foot = [...m.querySelectorAll('.mfoot button')].map(x => x.textContent.trim());
      return { vis: !m.hidden, w: r.width, h: r.height, near: Math.abs(r.top - b.bottom) < 16 && Math.abs(r.right - b.right) < 16, btns, foot, icons: m.querySelectorAll('.mico').length,
        coversHud: (r.left < me.right && r.top < me.bottom) || (r.left < mini.right && r.right > mini.left && r.top < mini.bottom && r.bottom > mini.top), focus: document.activeElement && document.activeElement.textContent.trim().replace(/C$/, '') }; }""")
    check(m['vis'] and m['near'], 'the menu opens as a compact card anchored beside the HUD menu button', m)
    check(m['btns'] == ['Character', 'Backpack', 'Skills', 'Spellbook', 'Journal', 'Map'] and m['foot'] == ['Options', 'Event log'], 'six primary destinations with visible labels; Options and Event log in the footer', m)
    check(m['icons'] == 8 and m['w'] < 340 and m['h'] < 320, 'painted icons on every entry; the card stays small', [m['icons'], m['w'], m['h']])
    check(not m['coversHud'], 'the world, the status frame and the minimap stay visible', m)
    check(m['focus'] == 'Character', 'opening the menu puts the keyboard on its first entry', m['focus'])
    pg.screenshot(path=f'{shots}/desktop-menu.png')
    pg.keyboard.press('ArrowRight'); check(J(pg, "document.activeElement.textContent.trim()") == 'Backpack', 'arrow keys move through the menu')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100)
    check(J(pg, "document.querySelector('#menuScr').hidden") and J(pg, "document.activeElement.id") == 'b-menu', 'Escape closes the menu and gives the focus back to the menu button')
    pg.click('#b-menu'); pg.click('#menuScr .x'); pg.wait_for_timeout(100); check(J(pg, "document.querySelector('#menuScr').hidden"), 'the close button closes the menu')
    # outside press on the world (on an NPC, so a stray press would target it) closes the menu and does nothing else
    J(pg, "() => { const S = __SF; S.P.sel = null; S.P.armed = false; }")
    npc = J(pg, """() => { const S = __SF, P = S.P; const n = S.ents.filter(e => e.kind === 'npc' && !e.gone).sort((a, b) => S.dist(a, P) - S.dist(b, P))[0]; if (!n) return null; const s = S.screenOf(n); return s ? { x: s.x, y: s.y - 20 } : null; }""")
    at = (npc['x'], npc['y']) if npc and 0 < npc['x'] < 1280 and 0 < npc['y'] < 800 else (640, 420)
    pg.click('#b-menu'); pg.wait_for_timeout(100); before = J(pg, STILL)
    pg.mouse.click(at[0], at[1]); J(pg, "() => { for (let i = 0; i < 10; i++) __SF.update(.05); __SF.refreshHud(); }")
    after = J(pg, STILL)
    check(J(pg, "document.querySelector('#menuScr').hidden"), 'a press outside the menu closes it')
    check(before == after and after['sel'] is None and not after['armed'], 'the dismissing press never moves, targets or attacks', [before, after, at])
    # a press on the world without a menu still targets as before (the guard is only for the dismissing press)
    if npc: pg.mouse.click(at[0], at[1]); pg.wait_for_timeout(100); check(J(pg, "!!__SF.P.sel"), 'with the menu closed the same press selects as before'); J(pg, "() => { __SF.P.sel = null; }")

    # ---- Character from the menu, Backpack beside it ----
    pg.click('#b-menu'); pg.click('#menuScr [data-p=eqwin]'); pg.wait_for_timeout(250)
    check(pg.is_visible('#eqwin') and J(pg, "document.activeElement.id") == 'eqwin', 'Menu → Character opens the Character window and focuses it')
    slots = J(pg, "() => [...document.querySelectorAll('#eqwin .eqs')].map(b => b.dataset.s)")
    check(len(slots) == 18 and set(slots) == set(J(pg, '__SF.EQ.SLOT_IDS')), 'all 18 slots around the paper doll', slots)
    groups = J(pg, "() => ['.eqcol-l', '.eqcol-r', '.eqrow'].map(q => [...document.querySelectorAll('#eqwin ' + q + ' .eqs')].map(b => b.dataset.s))")
    check(groups == [['head', 'neck', 'chest', 'arms', 'hands', 'legs', 'feet'], ['necklace', 'cloak', 'robe', 'tunic', 'shirt', 'belt', 'trousers'], ['weapon', 'ring', 'bracelet', 'shield']], 'slots in anatomical groups: armour head to feet, clothing neck to legs, hands and jewellery below', groups)
    main = J(pg, "() => [...document.querySelectorAll('#eqwin .cstat small')].map(s => s.textContent)")
    check(main == ['Armor', 'Damage', 'Carried'], 'armor rating, weapon damage and carried weight on the main view', main)
    check(J(pg, AR_TILE) == J(pg, AR), 'the armor tile shows the real armor rating', [J(pg, AR_TILE), J(pg, AR)])
    check(J(pg, "() => { const f = document.querySelector('#eqwin .eqfig').getBoundingClientRect(), s = document.querySelector('#eqwin .eqs').getBoundingClientRect(); return f.width * f.height > 12 * s.width * s.height; }"), 'the paper doll is the largest element of the window')
    pg.click('#b-menu'); pg.click('#menuScr [data-p=bag]'); pg.wait_for_timeout(300)
    side = J(pg, "() => { const a = document.querySelector('#eqwin').getBoundingClientRect(), b = document.querySelector('#panel').getBoundingClientRect(); return { gap: Math.round(b.left - a.right), overlap: a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, bw: Math.round(b.width) }; }")
    check(not side['overlap'] and side['bw'] <= 360, 'desktop: the Backpack opens clear of the Character window, compact', side)   # UX-09: placed where it covers least (src/ui-shell.js winSlot), not necessarily touching the doll
    check(J(pg, "document.querySelector('#panel').dataset.kind") == 'bag' and J(pg, "__SF.bagStyle()") == 'grid', 'the backpack opens in the Grid view once it is chosen')

    # ---- compare and equip (mouse): the slot popup ----
    ar0 = J(pg, AR)
    pg.click('#eqwin .eqs[data-s=chest]'); pg.wait_for_timeout(200)
    pop = J(pg, """() => { const e = document.querySelector('#ipop'); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(), w = document.querySelector('#eqwin').getBoundingClientRect(), s = document.querySelector('#eqwin .eqs[data-s=chest]').getBoundingClientRect();
      return { txt: e.innerText, cands: [...e.querySelectorAll('.ipcand')].map(c => c.innerText), beside: r.left >= w.right - 1 || r.right <= w.left + 1, near: Math.abs(r.top - s.top) < 60 }; }""")
    check(pop and 'Chain' in pop['txt'] and len(pop['cands']) == 1 and 'plate' in pop['cands'][0].lower(), 'clicking the chest slot shows the worn chain tunic and the plate chest that fits', pop)
    check(pop and 'protection +' in pop['cands'][0] and 'weight +' in pop['cands'][0], 'the plate chest is compared with the worn piece (protection up, weight up)', pop and pop['cands'])
    check(pop and pop['beside'] and pop['near'], 'the popup sits next to the slot, beside the window (the doll stays visible)', pop)
    pg.screenshot(path=f'{shots}/desktop-compare.png')
    pg.click('#ipop .ipcand [data-a=equip]'); pg.wait_for_timeout(250)
    ar1 = J(pg, AR)
    check(J(pg, "__SF.P.equip.chest && __SF.P.equip.chest.id") == 'plate_chest' and ar1 > ar0, 'Equip puts on the plate chest and the armor rating rises', [ar0, ar1])
    check(J(pg, AR_TILE) == ar1 and J(pg, "!!document.querySelector('#eqwin .eqs[data-s=chest] .bagico[data-icon=plate_chest]')"), 'the paper doll slot and the armor tile update at once', [J(pg, AR_TILE), ar1])
    check(J(pg, "() => document.querySelector('#ipop').innerText.includes('Swap with') && document.querySelector('#ipop').innerText.toLowerCase().includes('chain')"), 'the popup now offers the chain tunic back as the swap')
    check(J(pg, "!!document.querySelector('#panel .bagcell[data-u=\"" + str(uid['tunic']) + "\"]')"), 'the chain tunic is back in the backpack')
    pg.screenshot(path=f'{shots}/desktop-character-backpack.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(100); check(J(pg, "document.querySelector('#ipop').hidden") and pg.is_visible('#eqwin') and pg.is_visible('#panel'), 'Escape closes the popup first')
    # the bag path: tile → Compare → Equip
    pg.click(f"#panel .bagcell[data-u='{uid['tunic']}']"); pg.wait_for_timeout(150); pg.click('#ipop button:text-is("Compare")'); pg.wait_for_timeout(100)
    cmp = pg.inner_text('#ipop .cmp'); check('protection' in cmp and 'vs' in cmp, 'backpack: Compare shows the tunic against the worn plate', cmp)
    pg.click('#ipop [data-a=equip]'); pg.wait_for_timeout(200)
    check(J(pg, "__SF.P.equip.chest.id") == 'chain_tunic' and J(pg, AR_TILE) == J(pg, AR) == ar0, 'backpack: Equip from the popup swaps back and the numbers follow')
    # drag the plate from the bag onto the doll
    mouse_drag(pg, f"#panel .bagcell[data-u='{uid['plate']}']", "#eqwin .eqs[data-s=chest]")
    check(J(pg, "__SF.P.equip.chest.id") == 'plate_chest' and J(pg, AR_TILE) == ar1, 'dragging the plate onto the chest slot equips it')
    # a point of open world: the windows' first places move with the HUD (the bigger computer minimap), so look for one
    WP = J(pg, "(() => { for (let y = 640; y > 200; y -= 20) for (let x = 1240; x > 400; x -= 20) { const e = document.elementFromPoint(x, y); if (e && e.id === 'c') return [x, y]; } return null; })()")
    check(bool(WP), 'some open world to drop onto', WP)
    WP = tuple(WP or (1000, 600))
    mouse_drag(pg, f"#panel .bagcell[data-u='{uid['plate']}']", to=WP) if J(pg, f"!!document.querySelector('#panel .bagcell[data-u=\"{uid['plate']}\"]')") else None
    mouse_drag(pg, "#eqwin .eqs[data-s=chest]", to=WP)
    check(J(pg, "__SF.P.equip.chest.id") == 'plate_chest' and J(pg, UNITS) == units0, 'a drag released on the world does nothing: no world drop, nothing lost')
    check(J(pg, UNITS) == units0 and J(pg, UIDS) == uids0, 'item conservation: every unit and item id is still owned after the equipment changes')

    # ---- Details: stat lock, remove, repair refresh the values ----
    pg.click('#eqwin [data-a=chardetails]'); pg.wait_for_timeout(100)
    txt = pg.inner_text('#eqwin .eqdet'); check(all(k in txt for k in ['Title', 'Health', 'Attack speed', 'Encumbrance', 'Meditation', 'Bound shrine', 'Strength', 'Attribute total']), 'Details holds the remaining character information and the attribute locks', txt[:300])
    lk = J(pg, "__SF.P.statLocks.str"); pg.click('#eqwin [data-a=statlock][data-k=str]'); pg.wait_for_timeout(100)
    check(J(pg, "__SF.P.statLocks.str") != lk and J(pg, "document.querySelector('#eqwin [data-a=statlock][data-k=str]').title") == J(pg, "__SF.P.statLocks.str"), 'changing a stat lock refreshes it in Details', [lk, J(pg, "__SF.P.statLocks.str")])
    check(J(pg, "!(document.activeElement && document.activeElement.dataset.k)"), 'a mouse click gives the keys back to the game')
    pg.focus('#eqwin [data-a=statlock][data-k=str]'); lk = J(pg, "__SF.P.statLocks.str"); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check(J(pg, "__SF.P.statLocks.str") != lk and J(pg, "document.activeElement && document.activeElement.dataset.k") == 'str', 'pressed from the keyboard, the lock keeps the focus through the refresh')
    pg.click('#eqwin .eqs[data-s=chest]'); pg.wait_for_timeout(150); pg.click('#ipop [data-a=uneq]'); pg.wait_for_timeout(200)
    check(not J(pg, "!!__SF.P.equip.chest") and J(pg, AR_TILE) == J(pg, AR) < ar1, 'Unequip from the slot popup removes the piece and the armor tile drops', [J(pg, AR_TILE), J(pg, AR)])
    J(pg, f"() => {{ const S = __SF; S.equipUid({uid['plate']}); const it = S.P.equip.chest; it.cond = 0; S.refreshHud(); }}"); pg.wait_for_timeout(100)
    worn = J(pg, AR_TILE)
    J(pg, "() => { const S = __SF, it = S.P.equip.chest; const r = S.EQ.repairItem(S.P, { uid: it.uid, skill: 100, rng: () => 0.9999 }); window.__rep = r; S.refreshHud(); }"); pg.wait_for_timeout(100)
    check(J(pg, "window.__rep && window.__rep.ok") and J(pg, AR_TILE) == J(pg, AR) and J(pg, AR_TILE) > worn, 'broken armor lowers the tile; a repair (the validated command) raises it again', [worn, J(pg, AR_TILE), J(pg, "window.__rep")])
    pg.click('#eqwin [data-a=chardetails]')

    # ---- reopening Character while it is open behind another window ----
    J(pg, "() => { const S = __SF; S.SETTINGS.eqPos = { x: 300, y: 120 }; S.placePanel(); }"); J(pg, "__SF.renderEqWin(true)")
    J(pg, "() => { const p = document.querySelector('#panel'); p.style.left = '320px'; p.style.top = '130px'; }"); pg.click('#panel', position={'x': 330, 'y': 70}); pg.wait_for_timeout(50)
    check(J(pg, "__SF.WIN.order[__SF.WIN.order.length - 1]") == 'panel', 'touching the backpack brings it in front of Character')
    pg.click('#b-menu'); pg.click('#menuScr [data-p=eqwin]'); pg.wait_for_timeout(150)
    check(J(pg, "__SF.WIN.order[__SF.WIN.order.length - 1]") == 'eqwin' and J(pg, "+getComputedStyle(document.querySelector('#eqwin')).zIndex > +getComputedStyle(document.querySelector('#panel')).zIndex"), 'Menu → Character brings the open, covered window to the front')
    pg.click('#panel', position={'x': 330, 'y': 70}); pg.keyboard.press('c'); pg.wait_for_timeout(100)
    check(pg.is_visible('#eqwin') and J(pg, "__SF.WIN.order[__SF.WIN.order.length - 1]") == 'eqwin', 'C on a covered Character window brings it forward instead of closing it')
    pg.keyboard.press('c'); pg.wait_for_timeout(100); check(not pg.is_visible('#eqwin'), 'C on the front Character window closes it')
    pg.keyboard.press('c'); pg.wait_for_timeout(100); J(pg, "__SF.resetLayout()")

    # ---- Escape order: popup → top window → next window → world ----
    pg.click(f"#panel .bagcell[data-u='{uid['tunic']}']"); pg.wait_for_timeout(100)
    seq = []
    for _ in range(3): pg.keyboard.press('Escape'); pg.wait_for_timeout(80); seq.append([J(pg, "!document.querySelector('#ipop').hidden"), pg.is_visible('#panel'), pg.is_visible('#eqwin')])
    check(seq == [[False, True, True], [False, False, True], [False, False, False]], 'Escape closes the popup, then the window on top, then the other window', seq)

    # ---- Classic view: same inventory, free placement ----
    pg.keyboard.press('c'); J(pg, "__SF.ACT.bag()"); pg.wait_for_timeout(200)
    pack0 = J(pg, "JSON.stringify(__SF.P.pack.items)"); ver0 = J(pg, "__SF.P.pack.ver")
    pg.click('#panel [data-a=bagstyle][data-s=classic]'); pg.wait_for_timeout(200)
    ins = J(pg, INSIDE)
    check(ins and ins['n'] == J(pg, "__SF.P.pack.items.length") and not ins['out'], 'Classic: every backpack item is drawn inside the bag', ins)
    check(J(pg, "JSON.stringify(__SF.P.pack.items)") == pack0 and J(pg, "__SF.P.pack.ver") == ver0, 'switching to Classic changes nothing in the inventory')
    ov = J(pg, """() => { const r = [...document.querySelectorAll('#panel .bagitem')].map(b => b.getBoundingClientRect()); let n = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[i].left < r[j].right - 6 && r[j].left < r[i].right - 6 && r[i].top < r[j].bottom - 6 && r[j].top < r[i].bottom - 6) n++; return n; }""")
    check(ov == 0, 'first placement of a small pack: no item hides another', ov)
    pg.screenshot(path=f'{shots}/desktop-classic.png')
    area = J(pg, "() => { const r = document.querySelector('#panel .bagarea').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }")
    gold = J(pg, "__SF.P.pack.items.find(i => i.id === 'gold').uid"); band = J(pg, "__SF.P.pack.items.find(i => i.id === 'bandage').uid")
    tx, ty = area['x'] + area['w'] * .7, area['y'] + area['h'] * .7
    mouse_drag(pg, f"#panel .bagitem[data-u='{gold}']", to=(tx, ty))
    gp = J(pg, f"() => {{ const r = document.querySelector('#panel .bagitem[data-u=\"{gold}\"]').getBoundingClientRect(); return {{ cx: r.left + r.width / 2, cy: r.top + r.height / 2 }}; }}")
    check(abs(gp['cx'] - tx) < 4 and abs(gp['cy'] - ty) < 4, 'Classic: an item lands exactly where it is let go (no grid snapping)', [gp, tx, ty])
    check(J(pg, "JSON.stringify(__SF.P.pack.items)") == pack0 and J(pg, "__SF.P.pack.ver") == ver0, 'moving an item inside the bag changes only the layout: same items, quantities, ids and container version')
    # overlap: drop the bandages on the gold, the bandages lie on top; pressing the gold brings it to the front
    mouse_drag(pg, f"#panel .bagitem[data-u='{band}']", to=(tx + 10, ty + 8))
    zz = lambda: J(pg, f"() => [+document.querySelector('#panel .bagitem[data-u=\"{gold}\"]').style.zIndex, +document.querySelector('#panel .bagitem[data-u=\"{band}\"]').style.zIndex]")
    z1 = zz(); check(z1[1] > z1[0], 'items may overlap; the last one moved lies on top', z1)
    pg.mouse.click(tx - 14, ty - 14); pg.wait_for_timeout(150); z2 = zz()
    check(z2[0] > z2[1] and not J(pg, "document.querySelector('#ipop').hidden"), 'clicking the covered gold brings it to the front and opens its information next to it', z2)
    pg.keyboard.press('Escape')
    # merge on drop: a split bandage stack dropped on its parent merges back through the validated command
    J(pg, f"__SF.ACT.split({{ u: {band}, q: 3 }})"); pg.wait_for_timeout(100)
    new_u = J(pg, f"__SF.P.pack.items.filter(i => i.id === 'bandage' && i.uid !== {band}).map(i => i.uid)[0]")
    check(new_u and J(pg, f"!!document.querySelector('#panel .bagitem[data-u=\"{new_u}\"]')") and J(pg, INSIDE)['out'] == [], 'Split: the new stack gets its own place inside the bag', new_u)
    mouse_drag(pg, f"#panel .bagitem[data-u='{new_u}']", to=(tx + 26, ty + 24))   # the part of the bandages the gold does not cover
    check(J(pg, "__SF.P.pack.items.filter(i => i.id === 'bandage').length") == 1 and J(pg, UNITS) == units0, 'dropping a stack on a matching stack merges it (units conserved)', J(pg, UNITS))
    # positions survive switching views, equipping and reloading
    pos = J(pg, "JSON.stringify(__SF.BAGL.pos)")
    pg.click('#panel [data-a=bagstyle][data-s=grid]'); pg.wait_for_timeout(100); pg.click('#panel [data-a=bagstyle][data-s=classic]'); pg.wait_for_timeout(100)
    check(J(pg, "JSON.stringify(__SF.BAGL.pos)") == pos, 'Grid and back keeps the Classic arrangement')
    J(pg, f"() => {{ __SF.equipUid({uid['tunic']}); __SF.equipUid({uid['plate']}); }}"); pg.wait_for_timeout(100)
    check(J(pg, f"JSON.parse(JSON.stringify(__SF.BAGL.pos))[{uid['tunic']}] !== undefined"), 'an item that is worn for now keeps its place for when it comes back')
    J(pg, "__SF.bagLayoutWrite(); __SF.save()"); units1 = J(pg, UNITS); pos = J(pg, "JSON.stringify(__SF.BAGL.pos)")
    pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(800); J(pg, "__SF.ACT.bag()"); pg.wait_for_timeout(200)
    check(J(pg, "__SF.bagStyle()") == 'classic' and J(pg, "JSON.stringify(__SF.BAGL.pos)") == pos, 'reload: the Classic view and every item position come back')
    check(J(pg, UNITS) == units1 == units0, 'reload: nothing duplicated or lost', [units0, units1, J(pg, UNITS)])
    # Tidy is explicit (asks twice) and arranges by the current sort
    pg.click('#panel [data-a=bagtidy]'); pg.wait_for_timeout(50); check(J(pg, "JSON.stringify(__SF.BAGL.pos)") == pos and 'again' in pg.inner_text('#panel [data-a=bagtidy]'), 'Tidy asks once more before it rearranges')
    pg.click('#panel [data-a=bagtidy]'); pg.wait_for_timeout(100)
    check(J(pg, "JSON.stringify(__SF.BAGL.pos)") != pos and not J(pg, INSIDE)['out'] and J(pg, UNITS) == units0, 'Tidy rearranges every item inside the bag and changes nothing else')
    # search hides what does not match; positions stay
    pg.fill('#bagq', 'gold'); pg.wait_for_timeout(150); check(J(pg, "document.querySelectorAll('#panel .bagitem').length") == 1, 'search works in the Classic view')
    pg.fill('#bagq', ''); pg.wait_for_timeout(100)
    # many stacks: still all inside, all reachable through the keyboard order
    J(pg, "() => { const S = __SF; for (let i = 0; i < 60; i++) S.SF.addItem(S.P.pack, S.SF.newItem('knife', 1)); S.renderPanel(); }"); pg.wait_for_timeout(200)
    ins = J(pg, INSIDE); check(ins['n'] == J(pg, "__SF.P.pack.items.length") and not ins['out'], 'Classic with 60 more stacks: every item inside the bag', ins)
    check(J(pg, "() => [...document.querySelectorAll('#panel .bagitem')].every(b => b.tabIndex >= 0)"), 'every Classic item is a focusable button (reachable when covered)')
    J(pg, "() => { const S = __SF; S.P.pack.items = S.P.pack.items.filter(i => i.id !== 'knife' || i.uid < 0); S.renderPanel(); }")
    # an old layout store that is damaged is ignored item by item
    J(pg, "() => { localStorage.setItem(__SF.BAGL.key, JSON.stringify({ v: 1, p: { 999999: [0.5, 0.5, 3], abc: [1, 2, 3], 1: ['x', 0, 0] } })); __SF.BAGL.key = null; __SF.renderPanel(); }")
    check(not J(pg, INSIDE)['out'] and J(pg, "__SF.BAGL.pos[999999] === undefined"), 'damaged or orphaned positions are dropped; every item is placed again inside the bag')
    pg.click('#panel [data-a=bagstyle][data-s=grid]'); pg.wait_for_timeout(100)

    # ---- UI scale ----
    J(pg, "__SF.ACT.menu()"); pg.wait_for_timeout(100); pg.click('#panel [data-a=optscale][data-v="0.85"]'); pg.wait_for_timeout(150)
    sc = J(pg, "() => { const r = document.querySelector('#panel').getBoundingClientRect(); return { k: __SF.uiScale(), w: r.width, ow: document.querySelector('#panel').offsetWidth }; }")
    check(sc['k'] == .85 and abs(sc['w'] - sc['ow'] * .85) < 2, 'Options → Window size: Small draws the windows at 85 %', sc)
    check(J(pg, HEADS_OK) == [], 'scaled windows keep their headers inside the screen', J(pg, HEADS_OK))
    pg.click('#panel [data-a=optscale][data-v="1"]'); pg.wait_for_timeout(100)
    check(J(pg, "() => ['optbag', 'optscale', 'optmove', 'optremember', 'optreset', 'zoom', 'mirror', 'sprintt', 'mute', 'music', 'savenow', 'wipe'].every(a => document.querySelector('#panel [data-a=' + a + ']'))"), 'Options keeps every earlier setting and adds the interface settings')
    pg.screenshot(path=f'{shots}/desktop-options.png')
    J(pg, "__SF.closePanel()")
    check(not [e for e in errs], 'desktop: no page errors', errs[:5])
    ctx.close()

    # ======================= landscape phone, touch =======================
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2); ctx.add_init_script(GRID_VIEW); pg = ctx.new_page(); errs = []
    uid = start(pg, errs, 'Wren'); units0 = J(pg, UNITS)
    pg.tap('#b-menu'); pg.wait_for_timeout(200)
    check(J(pg, HEADS_OK) == [] and J(pg, "() => { const r = document.querySelector('#menuScr').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }"), 'phone: the menu fits the landscape screen with its close button reachable')
    pg.screenshot(path=f'{shots}/phone-menu.png')
    before = J(pg, STILL); pg.tap('#c', position={'x': 150, 'y': 330}); J(pg, "() => { for (let i = 0; i < 10; i++) __SF.update(.05); __SF.refreshHud(); }")   # a world spot clear of the menu and the phone action bar (controls C12)
    check(J(pg, "document.querySelector('#menuScr').hidden") and J(pg, STILL) == before, 'phone: tapping the world closes the menu without moving or targeting', [before, J(pg, STILL)])
    pg.tap('#b-menu'); pg.tap('#menuScr [data-p=eqwin]'); pg.wait_for_timeout(200); pg.tap('#b-menu'); pg.tap('#menuScr [data-p=bag]'); pg.wait_for_timeout(300)
    lay = J(pg, "() => { const a = document.querySelector('#eqwin').getBoundingClientRect(), b = document.querySelector('#panel').getBoundingClientRect(), m = document.querySelector('#b-menu').getBoundingClientRect(); return { overlap: a.left < b.right && b.left < a.right, fit: a.bottom <= innerHeight + 1 && b.bottom <= innerHeight + 1, menuFree: m.left >= b.right || m.bottom <= b.top, eh: Math.round(a.height), bw: Math.round(b.width) }; }")
    check(not lay['overlap'] and lay['fit'], 'phone: Character and Backpack open side by side and fit the screen', lay)
    check(lay['menuFree'] and lay['bw'] <= 330, 'phone: the bag stays compact and leaves the menu button and minimap free', lay)
    check(J(pg, HEADS_OK) == [], 'phone: both window headers and close buttons are reachable', J(pg, HEADS_OK))
    ar0 = J(pg, AR)
    pg.tap('#eqwin .eqs[data-s=chest]'); pg.wait_for_timeout(200)
    ip = J(pg, "() => { const e = document.querySelector('#ipop'), r = e.getBoundingClientRect(), b = e.querySelector('.ipcand [data-a=equip]').getBoundingClientRect(); return { fit: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1, bh: b.height, txt: e.innerText }; }")
    check(ip['fit'] and ip['bh'] >= 44 and 'plate' in ip['txt'].lower(), 'phone: tap the chest slot → the worn piece, the plate chest compared, a 44 px Equip button, all on screen', ip)
    st = J(pg, "() => document.querySelector('#panel .pb').scrollTop")
    pg.screenshot(path=f'{shots}/phone-compare.png')
    pg.tap('#ipop .ipcand [data-a=equip]'); pg.wait_for_timeout(250)
    check(J(pg, "__SF.P.equip.chest.id") == 'plate_chest' and J(pg, AR_TILE) == J(pg, AR) > ar0, 'phone: one tap equips it; paper doll and armor rating update', [ar0, J(pg, AR)])
    check(J(pg, "() => document.querySelector('#panel .pb').scrollTop") == st, 'phone: the backpack did not move or scroll', st)
    pg.screenshot(path=f'{shots}/phone-character-backpack.png')
    pg.tap('#ipop .ipx'); pg.wait_for_timeout(100)
    # bag path by touch: tap tile → Compare → Equip
    pg.tap(f"#panel .bagcell[data-u='{uid['tunic']}']"); pg.wait_for_timeout(150)
    r = J(pg, f"() => {{ const e = document.querySelector('#ipop').getBoundingClientRect(), c = document.querySelector('#panel .bagcell[data-u=\"{uid['tunic']}\"]').getBoundingClientRect(); return {{ next: Math.abs(e.top - c.top) < 80 || e.left >= c.right - 1 || e.right <= c.left + 1, fit: e.bottom <= innerHeight + 1 }}; }}")
    check(r['next'] and r['fit'], 'phone: the item popup opens next to the tapped tile, on screen', r)
    pg.tap('#ipop [data-a=ipcmp]'); pg.wait_for_timeout(100); check('vs' in pg.inner_text('#ipop .cmp'), 'phone: Compare shows the difference')
    pg.tap('#ipop [data-a=equip]'); pg.wait_for_timeout(200); check(J(pg, "__SF.P.equip.chest.id") == 'chain_tunic', 'phone: Equip from the backpack popup')
    # back to the world: closing both windows leaves nothing over the world
    pg.tap('#panel .ph .x'); pg.tap('#eqwin .eqh .x'); pg.wait_for_timeout(150)
    check(not pg.is_visible('#panel') and not pg.is_visible('#eqwin') and J(pg, "document.querySelector('#ipop').hidden"), 'phone: closing both windows returns to the world')
    check(J(pg, UNITS) == units0, 'phone: item conservation through the whole interaction')
    # Classic by touch: drag starts at once (no hold), lands where the finger lifts
    pg.tap('#b-menu'); pg.tap('#menuScr [data-p=bag]'); pg.wait_for_timeout(200); pg.tap('#panel [data-a=bagstyle][data-s=classic]'); pg.wait_for_timeout(200)
    gold = J(pg, "__SF.P.pack.items.find(i => i.id === 'gold').uid"); ver0 = J(pg, "__SF.P.pack.ver")
    a = pg.locator(f"#panel .bagitem[data-u='{gold}']").bounding_box(); area = pg.locator('#panel .bagarea').bounding_box()
    ax, ay = a['x'] + a['width'] / 2, a['y'] + a['height'] / 2; zx, zy = area['x'] + area['width'] * .75, area['y'] + area['height'] * .6
    J(pg, f"""(async () => {{ const ev = (t, x, y, tg) => (tg || document.elementFromPoint(x, y) || document.body).dispatchEvent(new PointerEvent(t, {{ pointerId: 9, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }}));
      const el = document.elementFromPoint({ax}, {ay}); ev('pointerdown', {ax}, {ay}, el); await new Promise(r => setTimeout(r, 60)); for (let i = 1; i <= 8; i++) ev('pointermove', {ax} + ({zx} - {ax}) * i / 8, {ay} + ({zy} - {ay}) * i / 8); ev('pointerup', {zx}, {zy}); }})()""")
    pg.wait_for_timeout(300)
    gp = J(pg, f"() => {{ const r = document.querySelector('#panel .bagitem[data-u=\"{gold}\"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }}")
    check(abs(gp[0] - zx) < 4 and abs(gp[1] - zy) < 4 and J(pg, "__SF.P.pack.ver") == ver0, 'phone Classic: a quick touch drag moves the item to the finger, inventory untouched', [gp, zx, zy])
    check(J(pg, STILL)['joy'] is False, 'phone Classic: dragging in the bag never starts the movement stick')
    pg.screenshot(path=f'{shots}/phone-classic.png')
    # rotation: portrait and back, every item and header reachable
    for vw, vh, tag in [(390, 844, 'portrait'), (844, 390, 'landscape')]:
        pg.set_viewport_size({'width': vw, 'height': vh}); pg.wait_for_timeout(400)
        ins = J(pg, INSIDE); check(ins and not ins['out'] and J(pg, HEADS_OK) == [], f'phone {tag}: every Classic item inside the bag, header and close reachable', [ins, J(pg, HEADS_OK)])
        if tag == 'portrait': pg.screenshot(path=f'{shots}/phone-portrait-classic.png')
    # small landscape phone (iPhone SE size)
    pg.set_viewport_size({'width': 667, 'height': 375}); pg.wait_for_timeout(300); pg.keyboard.press('c'); pg.wait_for_timeout(200)
    check(J(pg, HEADS_OK) == [], 'small landscape phone: headers and close buttons stay reachable', J(pg, HEADS_OK))
    pg.screenshot(path=f'{shots}/phone-se-character-backpack.png')
    check(not errs, 'phone: no page errors', errs[:5])
    ctx.close()

    # ======================= an old save: no bag coordinates, no new settings =======================
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}); pg = ctx.new_page(); errs = []
    start(pg, errs, 'Oldie')
    J(pg, "() => { const s = JSON.parse(localStorage.getItem('shardfall.settings') || '{}'); for (const k of ['bagStyle', 'uiScale', 'winMove', 'winRemember', 'winPos', 'charDetails']) delete s[k]; s.bagStyle = 'grid'; delete s.bagStyleV; localStorage.setItem('shardfall.settings', JSON.stringify(s)); for (const k of Object.keys(localStorage)) if (k.startsWith('shardfall.bagpos')) localStorage.removeItem(k); }")
    units0 = J(pg, UNITS); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-c=cont]'); pg.wait_for_timeout(800); J(pg, "__SF.ACT.bag()"); pg.wait_for_timeout(200)
    ins = J(pg, INSIDE); check(ins and ins['n'] == J(pg, "__SF.P.pack.items.length") and not ins['out'], 'a save without bag coordinates opens in Classic with every item inside the usable bag area', ins)
    check(J(pg, "__SF.bagStyle()") == 'classic' and J(pg, "JSON.parse(localStorage.getItem('shardfall.settings')).bagStyleV") == 2, 'v0.91: a Grid choice saved before v0.91 opens as the Classic UO container (reset once)')
    check(J(pg, "() => [...document.querySelectorAll('#panel .bagitem')].every(e => { const c = getComputedStyle(e); return c.borderTopWidth === '0px' && c.backgroundImage === 'none' && c.boxShadow === 'none' && (c.backgroundColor === 'rgba(0, 0, 0, 0)' || c.backgroundColor === 'transparent'); })"), 'v0.91: Classic items have no square, frame or tile around them')
    # a window that redraws under your hands (another player joins the guild) keeps what is being typed, in the box and its row; a sent value goes
    r = J(pg, """() => { const S = __SF; let n = 0, gold = 5; S.PANELS.typetest = () => ['Type', `<p>${n}</p><div class="row"><input id="tt1" type="text"><input id="tt2" type="number" value="${gold}"></div><input id="tt3" type="text"><button data-a="zz">Go</button>`];
      const $ = i => document.getElementById(i), draw = () => { n++; S.renderPanel(); }, all = () => [$('tt1').value, $('tt2').value, $('tt3').value]; S.openPanel('typetest');
      $('tt1').value = 'Iron'; $('tt3').value = 'old'; $('tt2').focus(); $('tt2').value = '77'; draw(); const kept = all(), focus = document.activeElement.id;
      gold = 9; draw(); const fresh = all(); $('tt1').focus(); $('tt1').value = 'Oak hall'; $('tt1').setSelectionRange(3, 3); draw(); const caret = $('tt1').selectionStart; document.querySelector('#panel [data-a=zz]').focus(); draw(); const sent = all();
      S.closePanel && S.closePanel(); delete S.PANELS.typetest; return { kept, focus, fresh, caret, sent }; }""")
    check(r['kept'] == ['Iron', '77', ''] and r['focus'] == 'tt2' and r['fresh'][1] == '9' and r['caret'] == 3 and r['sent'][0] == '', 'a redraw keeps what you are typing, takes a changed value, and clears once you press a button', r)
    check(J(pg, UNITS) == units0 and not errs, 'the old save loads unchanged, no errors', errs[:3])
    # an online trade window (stubbed): Escape means what × means, so a trade is never left open out of sight.
    # All in one task: no game step runs on the stub.
    r = J(pg, """() => { const S = __SF, side = () => ({ items: [], gold: 0, ok: false }), sent = [];
      const L = { status: 'connected', ws: { readyState: 1, send: m => sent.push((JSON.parse(m).p || {}).op) } };
      S.owStdOnw({ L, trading: true, trade: { id: 1, with: { name: 'Ann' }, mine: side(), theirs: side() } }); S.openPanel('trade');
      const opened = !document.querySelector('#panel').hidden;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      S.owStdOnw(null); S.closePanel(); return { opened, sent }; }""")
    check(r['opened'] and r['sent'].count('cancel') == 1, 'Escape on the trade window cancels the trade, like its ×', r)
    ctx.close()
    b.close()

print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
