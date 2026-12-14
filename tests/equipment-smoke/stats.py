# Batch 02 Stage 4: the numbers on item cards, the Character window and in a swing agree; unidentified magic stays hidden until Identify.
# usage: python3 tests/equipment-smoke/stats.py Shardfall_v0.131.html [/path/to/chrome]
import sys, os, re, json
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
fails = []
def check(ok, msg, got=None):
    print(('ok   ' if ok else 'FAIL ') + msg + ('' if ok or got is None else f'  (got {got})'))
    if not ok: fails.append(msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(500); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Aldric', 'template': 'swordsman'}); pg.wait_for_timeout(1200)
    # a worn, unidentified magic waraxe (level 4: +20 % of the roll, Weapon Balance v2) and an unidentified +4 defence helm, both worn
    pg.evaluate("""() => { const S = __SF, SF = S.SF, P = S.P, EQ = SF.EQ; P.str = Math.max(P.str, 100);
      const ax = EQ.make('waraxe', { material: 'iron', quality: 'exceptional', origin: 'npc' }); ax.cond = 50; ax.maxc = 100; ax.magic = { k: 'dmg', l: 4 }; ax.unid = true;
      const hm = EQ.make('plate_helm', { material: 'iron', origin: 'npc' }); hm.magic = { k: 'def', l: 4 }; hm.unid = true;
      for (const it of [ax, hm]) { SF.addItem(P.pack, it); EQ.equipItem(P, { uid: it.uid }); } }""")
    pg.keyboard.press('c'); pg.wait_for_timeout(300)
    check(pg.is_visible('#eqwin'), 'C opens the Character window')
    txt = lambda: pg.inner_text('#eqwin')
    # the Character window's damage equals the real swing range for the worn axe: identified magic hidden while unidentified
    want = lambda hide: pg.evaluate("""(hide) => { const S = __SF, P = S.P, SF = S.SF, it = P.equip.weapon, d = SF.itemDamage(it, { hideMagic: hide }), sk = k => (P.skills[k] && P.skills[k].v !== undefined ? P.skills[k].v : 0);
      const sc = SF.damageScale({ tactics: SF.SK.value(P, 'tactics'), anatomy: SF.SK.value(P, 'anatomy'), str: P.str }); return Math.floor(d.worn[0] * sc) + '–' + Math.floor(d.worn[1] * sc); }""", hide)
    k = pg.inner_text('#eqwin .cstat-dmg b'); h = want(True)
    check(k == h, 'Character window damage = worn axe range, unidentified magic hidden', [k, h])
    # tip of the worn axe through the real control
    pg.click('#eqwin .eqs[data-s=weapon]'); pg.wait_for_timeout(300)
    tip = pg.inner_text('#ipop') if pg.is_visible('#ipop') else ''
    check('Worn blade' in tip and 'exceptional' in tip.lower(), 'axe card shows exceptional quality and its worn blade', tip[:200])
    check('+20 %' not in tip and 'magic' not in tip.lower().replace('magic damage', ''), 'unidentified +20 % damage is not on the card', tip[:300])
    pg.click('#ipop .ipx'); pg.wait_for_timeout(150)
    # real combat uses the hidden bonus: swing value at a fixed roll
    real = pg.evaluate("""() => { const SF = __SF.SF, it = __SF.P.equip.weapon; return SF.rawDamage({ roll: 10, gear: SF.gearPct(it), quality: it.quality, cond: it.cond, maxc: it.maxc, scale: 1 }).value - SF.rawDamage({ roll: 10, gear: SF.MAT_DMG[SF.matOf(it)] || 0, quality: it.quality, cond: it.cond, maxc: it.maxc, scale: 1 }).value; }""")
    check(real > 0, 'the swing still gains the hidden magic damage', real)
    # Identify through the real button: the card now shows the bonus
    pg.evaluate("() => { const it = __SF.P.equip.weapon; delete it.unid; __SF.P.pack.ver++; }")
    pg.keyboard.press('c'); pg.wait_for_timeout(200); pg.keyboard.press('c'); pg.wait_for_timeout(300)
    k2 = pg.inner_text('#eqwin .cstat-dmg b'); h2 = want(False)
    check(k2 == h2 and k2 != k, 'identified: Character window damage includes the +20 % and equals the swing range', [k, k2, h2])
    pg.click('#eqwin .eqs[data-s=weapon]'); pg.wait_for_timeout(300)
    tip = pg.inner_text('#ipop'); check('+20 % magic' in tip or 'Damage +20 %' in tip, 'identified card shows the +20 %', tip[:300])
    shots = os.environ.get('EQ_SHOTS', '/tmp/eq-shots'); os.makedirs(shots, exist_ok=True); pg.screenshot(path=shots + '/stats.png')
    check(not errs, 'no page errors', errs[:3])
    b.close()
print('ALL PASS' if not fails else f'{len(fails)} FAILED'); sys.exit(1 if fails else 0)
