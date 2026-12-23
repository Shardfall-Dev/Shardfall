# QA PR #708 (docs/qa/2026-12-18-player-experience-iii.md), QA-19 to QA-22, played in the real built page with the player's own
# mouse and keys. Page state is read to check what happened; the only state set is where a character stands for the shop check
# (QA-20), holding one townsman still so the click lands on him, and keeping other walkers out of reach of that spot.
#   QA-19 the target card's own button (Talk / Trade / Mine …) acts on the selected target only: out of reach it says so and never
#         binds the shrine, opens a door or gathers something else; in reach it talks; E keeps its contextual meaning.
#   QA-20 the Sell tab never offers starter gear (it says why), sells what it offers, and the sale and the list read one rule.
#   QA-21 How to play gives the real spell hold (SF.MAGERY.HOLD) and the player's own keys; a held spell outlasts 3 s.
#   QA-22 a fresh Blacksmith is told their skills rise by work (Greta Delve, Tobias Ironhand), the arms teacher only as optional;
#         a Mage and a Swordsman keep their teacher hints.
# usage: python3 tests/keys-smoke/qa708.py [Shardfall_vX.html [/path/to/chrome]] [--shots DIR]
import sys, os, json, re
from pathlib import Path
from playwright.sync_api import sync_playwright
args = [a for a in sys.argv[1:] if not a.startswith('--')]
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
if shots and shots in args: args.remove(shots)
if args:
    f = os.path.abspath(args[0])
else:
    # Match check-build.py's numeric version order, even when run outside the repo root.
    root = Path(__file__).resolve().parents[2]
    builds = [p for p in root.glob('Shardfall_v*.html') if re.fullmatch(r'Shardfall_v\d+(?:\.\d+)+\.html', p.name)]
    if not builds:
        sys.exit('No Shardfall build found. Pass the game HTML path explicitly.')
    f = str(max(builds, key=lambda p: tuple(map(int, re.findall(r'\d+', p.name)))))
chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
fails, errs = [], []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else '  (got ' + json.dumps(got, default=str)[:400] + ')'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    def start(tpl, name):
        pg = b.new_page(viewport={'width': 1440, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
        pg.evaluate("o => __CC.quick(o)", {'name': name, 'template': tpl, 'town': 'abeerdoom'}); pg.wait_for_timeout(1500)
        pg.evaluate("() => { __SF.closePanel(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")
        return pg
    def shot(pg, n):
        if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=os.path.join(shots, n + '.png'))
    logs = lambda pg, n=6: pg.evaluate("n => __SF.LOG.slice(-n).map(l => l.t)", n)
    panel = lambda pg: pg.evaluate("() => document.getElementById('panel').hidden ? null : document.getElementById('panel').dataset.kind")
    mark = lambda pg: pg.evaluate("() => __SF.LOG.length")
    since = lambda pg, m: pg.evaluate("m => __SF.LOG.slice(m).map(l => l.t)", m)
    def hold(pg, rx):   # keep one townsman where he is, so the mouse can find him (his schedule would walk him off)
        return pg.evaluate("""rx => { const e = __SF.ents.find(e => e.kind === 'npc' && !e.gone && new RegExp(rx).test(e.name || '')); if (!e) return null;
          const x = e.x, y = e.y; e.speed = 0; clearInterval(window.__qh); window.__qh = setInterval(() => { e.x = x; e.y = y; e.path = null; e.dest = null; e.speed = 0; }, 20); window.__qe = e; return e.name; }""", rx)
    def clear_walkers(pg):   # keep other townsfolk out of reach of the QA spot: one passing by made E and Talk pick her (CI, 2026-12-19)
        pg.evaluate("""() => { clearInterval(window.__qc); window.__qc = setInterval(() => { const S = __SF, P = S.P;
          for (const e of S.ents) { if (e === __qe || e.kind !== 'npc' || e.gone) continue; const dx = e.x - P.x, dy = e.y - P.y, d = Math.hypot(dx, dy);
            if (d < 6) { const k = 6.5 / (d || 1); e.x = P.x + (d ? dx : 1) * k; e.y = P.y + (d ? dy : 0) * k; e.path = null; e.dest = null; } } }, 20); }""")
    def click_ent(pg):
        s = pg.evaluate("() => { const s = __SF.screenOf(__qe); return [s.x, s.y - 26]; }"); pg.mouse.click(s[0], s[1]); pg.wait_for_timeout(250)
    sel = lambda pg: pg.evaluate("() => __SF.P.sel && __SF.P.sel.name")
    dist = lambda pg: pg.evaluate("() => __SF.dist(__qe, __SF.P)")
    def walk_to(pg, reach):   # hold the right mouse button on him until in reach, as a player walks
        for _ in range(60):
            if dist(pg) <= reach: break
            s = pg.evaluate("() => { const s = __SF.screenOf(__qe); return [s.x, s.y]; }")
            pg.mouse.move(s[0], s[1]); pg.mouse.down(button='right'); pg.wait_for_timeout(120); pg.mouse.up(button='right')
        pg.wait_for_timeout(150); return dist(pg)

    # ---------- QA-19: Talk on a guard out of reach beside the shrine ----------
    pg = start('tamer', 'Tam')
    nm = hold(pg, 'Perrin'); clear_walkers(pg); click_ent(pg)
    card = pg.evaluate("() => { const t = document.getElementById('tgt'); return t && !t.hidden ? [t.querySelector('.tf-n').textContent, (t.querySelector('[data-a=tact]') || {}).textContent] : null; }")
    check(sel(pg) == nm and card and card[1] == 'Talk', 'a click selects ' + str(nm) + '; the card offers Talk', [sel(pg), card])
    d0, near = dist(pg), pg.evaluate("() => { const P = __SF.P; return Math.min(...__SF.SHRINES.map(s => Math.hypot(s.x + .5 - P.x, s.y + .5 - P.y))); }")
    check(d0 > 2.5 and near <= 2.2, 'he stands out of talking reach and the shrine is in reach (the QA spot)', [d0, near])
    m = mark(pg); pg.click('#tgt [data-a=tact]'); pg.wait_for_timeout(400); got = since(pg, m)
    check(not any('soul is bound' in l for l in got) and any('Walk up to Watchman Perrin' in l for l in got) and panel(pg) is None and sel(pg) == nm,
          'Talk out of reach says to walk up to him and does nothing else (no shrine bind, no window, target kept)', got)
    shot(pg, 'qa19-talk-far')
    m = mark(pg); pg.keyboard.press('e'); pg.wait_for_timeout(300); got = since(pg, m)
    check(any('soul is bound' in l for l in got), 'E stays contextual: with nobody in reach it binds the shrine beside you', got)
    d1 = walk_to(pg, 2.2)
    m = mark(pg); pg.click('#tgt [data-a=tact]'); pg.wait_for_timeout(400); got = since(pg, m)
    said, pn = pg.evaluate("() => __qe.say && __qe.say.t"), panel(pg)
    check(d1 <= 2.5 and (said or pn == 'trainer') and pg.evaluate("() => __SF.P.talkTo === __qe") and not any('soul is bound' in l for l in got),
          'walked up with the right mouse button, Talk talks to him (a watchman teaches: his lessons open), nothing else', [d1, said, pn, got])
    shot(pg, 'qa19-talk-near'); pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    # a resource node far away: Mine says to move closer and starts nothing
    nd = pg.evaluate("""() => { const S = __SF, P = S.P; for (let r = 4; r < 40; r++) for (let a = 0; a < 32; a++) { const x = Math.floor(P.x + Math.cos(a / 16 * Math.PI) * r), y = Math.floor(P.y + Math.sin(a / 16 * Math.PI) * r); const n = S.nodeAt(x, y); if (n && n.skill !== 'fishing') return { x, y }; } return null; }""")
    if nd:
        pg.evaluate("n => { const S = __SF; S.P.sel = S.nodeAt(n.x, n.y); S.refreshHud(); }", nd); pg.wait_for_timeout(200)
        m = mark(pg); pg.click('#tgt [data-a=tact]'); pg.wait_for_timeout(300); got = since(pg, m)
        check(pg.evaluate("() => !__SF.P.task") and any('Move closer' in l for l in got), 'Mine / Chop / Gather on a far node says move closer and starts nothing', got)
    pg.close()

    # ---------- QA-20: the Sell tab at Wendel Crane, a fresh Blacksmith ----------
    pg = start('blacksmith', 'Smith')
    nm = hold(pg, 'Wendel Crane')
    check(nm is not None, 'Wendel Crane keeps the Exchange Hall counter', nm)
    if nm:
        pg.evaluate("""() => { const S = __SF, P = S.P, e = __qe; for (let r = 1; r <= 2.2; r += .2) for (let a = 0; a < 16; a++) { const x = e.x + Math.cos(a / 8 * Math.PI) * r, y = e.y + Math.sin(a / 8 * Math.PI) * r; if (S.canStand(P, x, y) && S.los(P, e) !== undefined) { const ox = P.x, oy = P.y; P.x = x; P.y = y; if (S.los(P, e)) return; P.x = ox; P.y = oy; } } }"""); pg.wait_for_timeout(300)
        click_ent(pg); pg.click('#tgt [data-a=tact]'); pg.wait_for_timeout(400)
        check(panel(pg) == 'shop', 'clicking Trade on his card beside the counter opens his shop', panel(pg))
        pg.locator('#panel [data-a=buy][data-id=bandage][data-n="10"]').click(); pg.wait_for_timeout(200)
        pg.locator('#panel [data-a=tab][data-t=sell]').click(); pg.wait_for_timeout(200)
        rows = pg.evaluate("() => [...document.querySelectorAll('#panel .row')].map(r => [r.querySelector('.nm') && r.querySelector('.nm').textContent, [...r.querySelectorAll('[data-a=sell]')].map(b => +b.dataset.u)])")
        starters = pg.evaluate("() => __SF.P.pack.items.filter(i => i.starter).map(i => [i.uid, i.id])")
        offered = {u for r in rows for u in r[1]}
        note = pg.evaluate("() => (document.querySelector('#panel [data-sellnote=starter]') || {}).textContent || ''")
        check(starters and not any(u in offered for u, _ in starters), 'no starter item has a Sell button', [starters, rows])
        check('never bought back' in note and 'Pickaxe' in note, 'the Sell tab says starter gear is never bought back, naming it', note)
        ok_all = pg.evaluate("() => __SF.P.pack.items.every(i => !!__SF.SF.npcSellRefusal(i) === !!i.starter || i.id === 'gold' || !__SF.SF.ITEMS[i.id].trade || !__SF.SF.npcBuys(i.id) || __SF.SF.ITEMS[i.id].nosell || __SF.SF.ITEMS[i.id].deed)")
        check(ok_all, 'one rule: SF.npcSellRefusal refuses exactly the starter copies among sellable goods')
        bu = pg.evaluate("() => (__SF.P.pack.items.find(i => i.id === 'bandage' && !i.starter) || {}).uid")
        g0 = pg.evaluate("() => __SF.SF.count(__SF.P.pack, 'gold')")
        btn = pg.locator(f'#panel [data-a=sell][data-u="{bu}"]').first
        btn.click(); pg.wait_for_timeout(250)
        g1 = pg.evaluate("() => __SF.SF.count(__SF.P.pack, 'gold')")
        check(g1 > g0, 'a bought (non-starter) good still sells: gold ' + str(g0) + ' -> ' + str(g1))
        shot(pg, 'qa20-sell')
    pg.close()

    # ---------- QA-21: How to play and the held spell ----------
    pg = start('mage', 'Magi')
    pg.keyboard.press('o'); pg.wait_for_timeout(200); pg.locator('#panel [data-a=open][data-p=help]').click(); pg.wait_for_timeout(200)
    txt = pg.evaluate("() => document.getElementById('panel').innerText"); hold_s = pg.evaluate("() => __SF.SF.MAGERY.HOLD")
    check(f'held for {hold_s} s' in txt and 'held for 3 s' not in txt, f'How to play says a prepared spell is held for {hold_s} s', [t for t in txt.split('.') if 'held for' in t])
    check('Shift+E' in txt and '1 to =' in txt and 'pages of three' not in txt, 'How to play lists the current keys (Shift+E, slots 1 to =) and the twelve-slot bar', None)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    slot = pg.evaluate("() => __SF.P.hotbar.findIndex(s => s && s.k === 'spell')")
    key = '1234567890-='[slot] if slot >= 0 else None
    t_held = None
    for _ in range(8):
        if not key: break
        pg.keyboard.press(key)
        for _ in range(25):
            pg.wait_for_timeout(120)
            if pg.evaluate("() => !!__SF.P.held"): break
        if pg.evaluate("() => !!__SF.P.held"): t_held = pg.evaluate("() => __SF.GT"); break
        pg.wait_for_timeout(800)
    if t_held is not None:
        pg.wait_for_timeout(3500)
        left = pg.evaluate("() => __SF.P.held ? __SF.P.held.until - __SF.GT : null")
        check(left is not None and left > hold_s - 6, f'the spell from key {key} is still held after 3.5 s ({left and round(left, 1)} s left of {hold_s})', left)
    else: check(False, 'a spell slot key prepares and holds a spell', slot)
    pg.close()

    # ---------- QA-22: who a fresh character is sent to ----------
    def first_hint(tpl):
        pg = start(tpl, tpl[:6].capitalize()); h = pg.evaluate("() => (__SF.LOG.find(l => /teach|past what/.test(l.t)) || {}).t || ''"); hp = pg.evaluate("() => __SF.trainerHint(true)")
        if tpl == 'blacksmith': shot(pg, 'qa22-blacksmith')
        pg.close(); return h, hp
    h, hp = first_hint('blacksmith')
    check('Blacksmithy' in h and 'Mining' in h and 'past what townsfolk teach' in h and 'Greta Delve' in h and 'Tobias Ironhand' in h and h.index('Optional') > h.index('Greta'),
          'a fresh Blacksmith hears their skills rise by work with Greta Delve and Tobias Ironhand first; any teacher only as optional', h)
    check('past what teachers offer' in hp and 'Optional' in hp, 'How to play says the same in short', hp)
    h, _ = first_hint('mage')
    check('past what' not in h and 'Magery' in h, 'a fresh Mage is still sent to a teacher of their own skills (QA-032)', h)
    h, _ = first_hint('swordsman')
    check('past what' not in h and ('Swordsmanship' in h or 'Tactics' in h), 'a fresh Swordsman keeps the arms teacher hint', h)
    b.close()
check(not errs, 'no page errors', errs[:3])
print('FAILED: ' + str(len(fails)) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
