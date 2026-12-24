# Browser checks for MP-08h-02 player houses on the client (src/housing-ui.js). Python Playwright + Chrome.
# usage: python3 tests/housing-smoke/run.py Shardfall_vX.html [/path/to/chrome]
# Every placeable plan, every door side, is built from the town kit and taken down again leaving the world exactly as it was
# (pieces, colliders, lights, floors, the realm's door list); the survey ghost draws; deeds and the rod are in the item list.
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html')
chrome = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got!r})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=chrome, args=['--no-sandbox', '--headless=new'])
    pg = br.new_page(viewport={'width': 1280, 'height': 800}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Mason', 'template': 'warrior'}); pg.wait_for_timeout(1200)
    items = pg.evaluate("() => Object.keys(SF_HOUSING.PLANS).map(k => [k, !!SF.ITEMS['deed_' + k], SF.PRICES['deed_' + k] === SF_HOUSING.PLANS[k].price, !!SF_HOUSING.PLANS[k].later])")
    check(all((has and price) != later for (k, has, price, later) in items), 'a deed item at the plan price for every placeable plan, none for later ones', items)
    check(pg.evaluate("() => !!SF.ITEMS.survey_rod && SF.ITEMS.survey_rod.survey === true"), "the surveyor's rod is an item")
    snap = "() => __SF.hsCounts()"
    # the world finishes dressing itself a moment after the character appears (about 40 lit pieces placed late: ~0.3 s here, longer
    # on a slow CI runner), so the baseline is taken once the counts hold still for a second, not at a fixed time
    s0 = pg.evaluate(snap)
    for _ in range(30):
        pg.wait_for_timeout(1000); s1 = pg.evaluate(snap)
        if s1 == s0: break
        s0 = s1
    # an open stretch of grass well away from the start: every plan and side, one at a time
    res = pg.evaluate("""() => { const out = [], x0 = Math.round(__SF.P.x) + 40, y0 = Math.round(__SF.P.y) + 40;
      const S = __SF, DOORS = S.DOORS, KBUILD = S.KBUILD;
      for (const plan of Object.keys(SF_HOUSING.PLANS).filter(k => !SF_HOUSING.PLANS[k].later)) for (const side of SF_HOUSING.SIDES) {
        const d0 = DOORS.length, k0 = KBUILD.length, r = S.hsBuild({ id: plan + side, plan, x: x0, y: y0, side, name: 'T', owner: 'T' });
        const rs = SF_HOUSING.rects(plan, x0, y0, side); let fl = 0, n = 0; for (const q of rs) for (let y = q[1]; y < q[3]; y++) for (let x = q[0]; x < q[2]; x++) { n++; if (S.hsFloorAt(x, y)) fl++; }
        const kb = KBUILD.length - k0, pcs = r ? r.pieces.reduce((s, e) => s + e[1].length, 0) : 0, door = r && r.pieces.some(e => e[1].some(p => /door_(open|closed)/.test(p.id)));
        out.push({ plan, side, ok: !!r, doors: DOORS.length - d0, kb, pcs, floor: fl === n, door, house: r && r.kb.every(b => b.house === plan + side) });
        if (r) S.hsUnbuild(r); }
      return out; }""")
    bad = [r for r in res if not (r['ok'] and r['doors'] == 0 and r['kb'] >= 1 and r['pcs'] > 20 and r['floor'] and r['door'] and r['house'])]
    check(not bad and len(res) == 24, 'all 6 plans x 4 door sides build from the kit: floor, walls, roof, a doorway, no door in the realm list', bad or len(res))
    check(pg.evaluate(snap) == s0, 'each one taken down leaves pieces, colliders, lights, buildings, doors and tiles exactly as before', [s0, pg.evaluate(snap)])
    # the realm's houses as a list (welcome / resync), then a smaller list, then none
    r = pg.evaluate("""() => { const { hsSetAll, HSU } = __SF; const x0 = Math.round(__SF.P.x) + 8, y0 = Math.round(__SF.P.y) - 4;
      hsSetAll([{ id: 'a', plan: 'cottage_timber', x: x0, y: y0, side: 'S', name: 'A', owner: 'A' }, { id: 'b', plan: 'longhouse_l', x: x0 + 14, y: y0, side: 'E', name: 'B', owner: 'B' }]);
      const two = HSU.houses.size; __SF.render(); hsSetAll([{ id: 'b', plan: 'longhouse_l', x: x0 + 14, y: y0, side: 'E', name: 'B', owner: 'B' }]); const one = HSU.houses.size;
      return [two, one]; }""")
    check(r == [2, 1], 'the realm list builds the houses and drops the ones no longer standing', r)
    pg.wait_for_timeout(200); pg.screenshot(path='/tmp/housing_built.png')
    pg.evaluate("() => __SF.hsSetAll([])")
    check(pg.evaluate(snap) == s0, 'an empty list takes every house down again', [s0, pg.evaluate(snap)])
    # the survey ghost draws (offline nothing is sent; the tiles stay neutral without an answer), then a red answer, then green
    r = pg.evaluate("""() => { const { HSU, hsSpot, hsKey, hsBarRender, hsTurn, hsPlan, hsStop } = __SF; Object.assign(HSU, { on: true, plan: 'hall_granite', side: 'S', rod: true, pin: null, ans: null }); __SF.render();
      const s = hsSpot(); HSU.key = hsKey(HSU.plan, s.x, s.y, HSU.side); HSU.ans = { key: HSU.key, ok: false, msg: 'Too near a road.', tiles: [[s.x, s.y], [s.x - 1, s.y]] }; __SF.render(); hsBarRender();
      const bar = document.querySelector('#hsbar'), txt = bar && !bar.hidden ? bar.textContent : ''; HSU.ans = { key: HSU.key, ok: true, msg: 'The land is good.', tiles: [] }; __SF.render(); hsTurn(); const side = HSU.side; hsPlan(1); const plan = HSU.plan; hsStop();
      return { txt, side, plan, hidden: document.querySelector('#hsbar').hidden }; }""")
    check('Too near a road.' in r['txt'] and 'Granite hall' in r['txt'], 'the bar names the plan and the reason the ground refused', r)
    check(r['side'] == 'E' and r['plan'] != 'hall_granite' and r['hidden'], 'Turn moves the door, the rod cycles the plans, Cancel hides the bar', r)
    check(pg.evaluate("() => getComputedStyle(document.querySelector('#hsbar')).display") == 'none', 'the hidden bar is really gone from the screen (not kept up by its own display rule)')
    # a phone held sideways: the bar sits low, between the Say button and the action buttons (QA-434 W3: at the top it covered the online bar), clear of the preview ahead of the player in the middle of the screen
    pg.set_viewport_size({'width': 844, 'height': 390}); pg.wait_for_timeout(200)
    r = pg.evaluate("""() => { const { HSU, hsBarRender } = __SF; Object.assign(HSU, { on: true, plan: 'cottage_timber', side: 'S', rod: false, pin: null, ans: null }); hsBarRender();
      const b = document.querySelector('#hsbar').getBoundingClientRect(); __SF.hsStop(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: innerHeight, w: innerWidth }; }""")
    check(r['top'] > r['h'] * 0.6 and r['left'] >= 64 and r['right'] <= r['w'] - 200, 'on a phone held sideways the survey bar sits low, between the Say button and the action buttons', r)
    pg.set_viewport_size({'width': 1280, 'height': 800}); pg.wait_for_timeout(200)
    # PL-05-06: another's vendor in your house can be sent away from its window, and only there
    r = pg.evaluate("""() => { const S = __SF, P = S.P, view = o => { P.talkTo = { nid: 5, name: 'Jory', x: P.x, y: P.y }; S.VND.view = Object.assign({ nid: 5, name: 'Jory, hired vendor', owner: 'Ann <b>', mine: false, quit: false, goods: [], purse: 10 }, o); const b = S.vnPanel()[1]; P.talkTo = null; S.VND.view = null; return b; };
      return { mine: view({ away: true }), other: view({}) }; }""")
    check('Send away' in r['mine'] and 'Ann &lt;b&gt;' in r['mine'] and '<b>' not in r['mine'].split('Your house')[1] and 'Send away' not in r['other'], "the owner of a house may send another's vendor away; a visitor sees no such button", r)
    # MP-08h-03: the kit door's leaf follows the server's door state; the sign window's body for an owner, a co-owner and a stranger
    r = pg.evaluate("""() => { const { hsSetAll, HSU, hsNews, DOORS } = __SF; const x0 = Math.round(__SF.P.x) + 8, y0 = Math.round(__SF.P.y) - 4, d0 = DOORS.length;
      hsSetAll([{ id: 'a', plan: 'cottage_timber', x: x0, y: y0, side: 'S', name: 'A', owner: 'A', door: 0 }]); const rec = HSU.houses.get('a');
      const shut = rec.door && rec.door.leaf.id; hsNews({ k: 'house', op: 'door', id: 'a', open: true }); const open = rec.door.leaf.id;
      hsSetAll([{ id: 'a', plan: 'cottage_timber', x: x0, y: y0, side: 'S', name: 'A', owner: 'A', door: 0 }]); const again = rec.door.leaf.id; const nd = DOORS.length - d0; hsSetAll([]);
      return { shut, open, again, nd, kept: !!rec.door }; }""")
    check(r['kept'] and r['shut'] == 'door_closed_x' and 'open' in r['open'] and r['again'] == 'door_closed_x' and r['nd'] == 0, 'the house door is kept off the realm list and its leaf shows shut, open, shut as the server says', r)
    r = pg.evaluate("""() => { const L = (n, you) => ({ ref: '0123456789abcdef', name: n, you: you ? 1 : 0 }), near = [{ name: 'Wren', nid: 7, x: __SF.P.x + 2, y: __SF.P.y }];
      const base = { id: 'a', name: 'Hearth <Rest>', owner: 'Ann', plan: 'Timber cottage', cond: 'Well kept', doors: 'locked', door: 0, pending: 0, key: 1, caps: { coowners: 10, friends: 50, bans: 50 }, fee: 500 };
      const own = __SF.hsSignHtml(Object.assign({}, base, { role: 'owner', lists: { coowners: [L('Cy')], friends: [L('Fay')], bans: [] } }), near);
      const co = __SF.hsSignHtml(Object.assign({}, base, { role: 'coowner', lists: { coowners: [L('Cy', 1)], friends: [], bans: [L('Bo')] } }), near);
      const any = __SF.hsSignHtml(Object.assign({}, base, { role: 'anyone' }), near);
      return { own, co, any }; }""")
    o, c, a = r['own'], r['co'], r['any']
    check('Hearth &lt;Rest&gt;' in o and 'data-a="hsrekey"' in o and 'data-a="hsname"' in o and 'Co-owner' in o and 'data-a="hseject"' in o, 'the owner sees rename, doors, change the locks, the lists and people near (names escaped)', o[:300])
    check('data-a="hsrekey"' not in c and 'Leave' in c and 'data-l="coowners"' not in c.split('People near you')[1] and 'data-a="hsunlist"' in c, 'a co-owner keeps friends and bans, leaves the co-owners, cannot add co-owners or change the locks', c[:300])
    check('data-a="hsdemolish"' in o and 'data-a="hsgive"' in o and 'data-a="hsdemolish"' not in c and 'data-a="hsgive"' not in c, 'only the owner sees turn back into a deed and give house (MP-08h-06)', o[-300:])
    check('data-a="hslist"' not in a and 'data-a="hsdoor"' in a and 'Ann' in a and 'you carry a key' in a, 'a stranger reads the sign and may use the door, nothing else', a[:300])
    # a house that changes hands, or a place on its lists: what you could do there before is asked again (the new owner had no Decorate)
    r = pg.evaluate("""() => { const { hsSetAll, HSU, hsNews } = __SF, x0 = Math.round(__SF.P.x) + 8, y0 = Math.round(__SF.P.y) - 4, h = o => ({ id: 'a', plan: 'cottage_timber', x: x0, y: y0, side: 'S', name: 'A', owner: o, door: 0 });
      hsSetAll([h('Ann')]); const st = () => { HSU.store = { id: 'a', role: 'anyone' }; }; st(); hsNews({ k: 'house', op: 'add', h: h('Ann') }); const same = !!HSU.store; hsNews({ k: 'house', op: 'add', h: h('Bob') }); const sold = HSU.store;
      st(); hsNews({ k: 'house', op: 'listed', id: 'b', list: 'friends', msg: 'x' }); const other = !!HSU.store; hsNews({ k: 'house', op: 'listed', id: 'a', list: 'coowners', msg: 'You are now a co-owner of A.' }); const listed = HSU.store; hsSetAll([]); return { same, sold, other, listed }; }""")
    check(r['same'] and r['sold'] is None and r['other'] and r['listed'] is None, 'a new owner or co-owner is asked about again, so Decorate and Storage open for them at once', r)
    # MP-08h-04: the storage window's body for the owner (lock down from the backpack, release, a secure lockbox and its contents),
    # a friend at a box set for friends (put and take, no access buttons) and a stranger (locked)
    r = pg.evaluate("""() => { const { hsSetAll, HSU, hsStoreHtml, P } = __SF; const x0 = Math.round(P.x) + 8, y0 = Math.round(P.y) - 4;
      hsSetAll([{ id: 'a', plan: 'cottage_timber', x: x0, y: y0, side: 'S', name: 'A', owner: 'A', door: 0 }]); __SF.hsNews({ k: 'house', op: 'things', id: 'a', t: [{ d: 'dagger', x: P.x, y: P.y }] });
      const box = SF.newItem('lockbox', 1); box.sid = '22222222-2222-4222-8222-222222222222'; P.pack.items.push(box);
      for (const i of P.pack.items) if (!i.sid) i.sid = '33333333-3333-4333-8333-' + String(i.uid).padStart(12, '0');
      const it = (id, sid, x) => Object.assign({ id: sid, itemDef: id, qty: 1, props: {} }, x || {});
      const base = { id: 'a', inside: 1, down: 1, downCap: 40, secure: 1, secureCap: 1, box: 125, reach: 2.5, neglected: 0,
        items: [it('dagger', '44444444-4444-4444-8444-444444444444', { x: P.x, y: P.y })], boxes: [it('lockbox', '55555555-5555-4555-8555-555555555555', { x: P.x, y: P.y, acc: 'friend', open: 1, n: 1, in: [it('bandage', '66666666-6666-4666-8666-666666666666')] })] };
      const own = hsStoreHtml(Object.assign({}, base, { role: 'owner', secure: 0 }));
      const fr = hsStoreHtml(Object.assign({}, base, { role: 'friend', items: [] }));
      const st = hsStoreHtml(Object.assign({}, base, { role: 'anyone', items: [], boxes: [Object.assign({}, base.boxes[0], { open: 0, in: undefined })] }));
      P.pack.items.splice(P.pack.items.indexOf(box), 1); hsSetAll([]);
      return { own, fr, st }; }""")
    o, f, s_ = r['own'], r['fr'], r['st']
    check('data-a="hsrelease"' in o and 'data-a="hsdown"' in o and 'data-a="hssecure"' in o and 'data-a="hsacc"' in o and 'data-a="hstake"' in o and 'data-a="hsput"' in o and 'Lock downs 1/40' in o,
      'the owner sees the counts, release, lock down and secure from the backpack, who opens the box, put and take', o[:400])
    check('data-a="hstake"' in f and 'data-a="hsput"' in f and 'data-a="hsacc"' not in f and 'data-a="hsdown"' not in f and 'data-a="hsrelease"' not in f, 'a friend at a box for friends puts and takes, nothing else', f[:400])
    check('Locked to you' in s_ and 'data-a="hstake"' not in s_ and 'data-a="hsput"' not in s_, 'a stranger finds the box locked', s_[:400])
    check(not errs, 'no page errors', errs[:3])
    br.close()
# MP-08h-08: the offline game's houses run in the same CI job (tests/housing-smoke/offline.py); the page path is read again (f is reused above)
import subprocess
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'offline.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('offline houses (offline.py)')
# SBX-1a: furniture in houses runs in the same job (tests/housing-smoke/furniture.py)
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'furniture.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('furniture (furniture.py)')
# SBX-1c: the house decorator (tests/housing-smoke/decorate.py)
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'decorate.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('furniture (decorate.py)')
# house looks: every choice on every plan, the sign's page online and offline (tests/housing-smoke/looks.py)
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'looks.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('furniture (looks.py)')
# SBX-2: rune libraries in houses run in the same job (tests/housing-smoke/library.py)
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'library.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('rune libraries (library.py)')
# SBX-9: rares run in the same job (tests/housing-smoke/rares.py)
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rares.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('rares (rares.py)')
# bug 2026-12-14: house deeds sold back offline for 1 gold; the buy-back runs in the same job (tests/housing-smoke/deed-buyback.py)
if subprocess.call([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'deed-buyback.py'), os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'Shardfall_v0.242.html'), sys.argv[2] if len(sys.argv) > 2 else os.environ.get('CHROME', '/usr/bin/google-chrome')]): fails.append('deed buy-back (deed-buyback.py)')
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
