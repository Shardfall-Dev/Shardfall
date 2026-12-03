# GM item inspector (GM equipment programme, Stage 5) in the built game (Playwright + Chrome), through real clicks in the GM
# window on desktop and phone: the Inspect tab lists worn and backpack items; a chosen item shows id, material, studs, quality,
# durability, weight, effective armour or damage, owner and which bag icon / paper doll / world sprite it resolves to (own,
# stand-in or missing); Equip full suit wears a whole suit in the Spawn material and quality; Material and Quality cycle on the
# chosen item and its durability follows; Wear / Take off; Remove all; the changes save, GM state stays out of the save, and
# there are no page errors.
# usage: python3 tests/gm-smoke/inspector.py Shardfall_v0.120.html [chrome] [--shots DIR]
import base64, hashlib, json, os, sys
from playwright.sync_api import sync_playwright
argv = sys.argv[1:]; args = [a for i, a in enumerate(argv) if not a.startswith('--') and not (i and argv[i - 1] == '--shots')]
f = os.path.abspath(args[0]); chrome = args[1] if len(args) > 1 else os.environ.get('CHROME', '/usr/bin/google-chrome')
shots = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else None
URL = 'file://' + f; fails = 0
def check(cond, msg, info=None):
  global fails
  if cond: print('ok  ', msg)
  else: fails += 1; print('FAIL', msg, json.dumps(info)[:700] if info is not None else '')
TEST_PW = 'test-gm-pass-42'; salt = b'0123456789abcdef'
TEST_HASH = 'pbkdf2-sha256$1000$%s$%s' % (base64.b64encode(salt).decode(), base64.b64encode(hashlib.pbkdf2_hmac('sha256', TEST_PW.encode(), salt, 1000, 32)).decode())
ROWS = "() => Object.fromEntries([...document.querySelectorAll('#gmi-rows tr')].map(r => [r.querySelector('th').textContent, r.querySelector('td').textContent]))"
ART = "() => Object.fromEntries([...document.querySelectorAll('#gmi-rows tr[data-art]')].map(r => [r.dataset.art, r.dataset.kind]))"

with sync_playwright() as p:
  b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
  for mobile in (False, True):
    tag = 'phone' if mobile else 'desktop'
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2) if mobile else b.new_context(viewport={'width': 1280, 'height': 800})
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(300); pg.evaluate('localStorage.clear(); sessionStorage.clear()'); pg.reload(); pg.wait_for_selector('[data-c=new]')
    pg.evaluate('h => { GM_OFFLINE_HASH = h; }', TEST_HASH)
    pg.click('[data-c=gm]'); pg.fill('#gmpw', TEST_PW); pg.click('#gmlgo'); pg.wait_for_function('__GM.state.on', timeout=10000)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Inspector', 'template': 'advanced', 'stats': [35, 10, 35], 'skills': [['swordsmanship', 50], ['magery', 30], ['tactics', 20]]}); pg.wait_for_function('window.__SF && __SF.P')
    pg.wait_for_selector('#gmb', timeout=5000); pg.click('#gmb'); pg.wait_for_selector('#gmw')

    pg.click('[data-gm=tab][data-v=stats]'); pg.click('[data-gm=statpre][data-v="100,100,25"]')   # strong enough for plate
    pg.click('[data-gm=tab][data-v=spawn]')
    # Spawn settings the suit uses: valorite, exceptional
    pg.click('[data-gm=cat][data-v=armor]'); pg.select_option('[data-gm=mat]', 'valorite'); pg.select_option('[data-gm=quality]', 'exceptional')
    pg.click('[data-gm=tab][data-v=inspect]'); pg.wait_for_selector('#gmidet')
    n = pg.evaluate("() => ({ rows: document.querySelectorAll('[data-gm=ins]').length, items: __GM.items().length })")
    check(n['rows'] == n['items'] and n['items'] > 0, f'[{tag}] the Inspect tab lists every worn and backpack item', n)

    # Equip full suit (plate)
    pg.select_option('[data-gmi=insfam]', 'plate'); pg.click('[data-gm=inssuit]')
    worn = pg.evaluate("() => Object.entries(__SF.P.equip).filter(([s, i]) => i && /^plate/.test(i.id)).map(([s, i]) => [s, i.id, i.material, i.quality])")
    check(len(worn) >= 5 and all(x[2] == 'valorite' and x[3] == 'exceptional' for x in worn) and any(x[0] == 'head' for x in worn), f'[{tag}] Equip full suit wears a valorite exceptional plate suit with a helmet', worn)
    check(pg.is_visible('.gmmsg') and 'full platemail suit' in pg.inner_text('.gmmsg'), f'[{tag}] the suit message says what was put on')

    # inspect the chest piece
    uid = pg.evaluate('__SF.P.equip.chest.uid'); pg.click(f'[data-gm=ins][data-v="{uid}"]')
    r = pg.evaluate(ROWS); art = pg.evaluate(ART)
    exp = pg.evaluate("() => { const it = __SF.P.equip.chest, E = __SF.SF.EQ; return { ar: (Math.round(E.regionAR(it) * 10) / 10).toFixed(1), maxc: it.maxc, kg: __SF.SF.itemKg(it).toFixed(2) }; }")
    check(r.get('Item id', '').startswith('plate_') and 'Valorite' in r.get('Material', '') and r.get('Quality', '').startswith('Exceptional'), f'[{tag}] the chest shows id, material and quality', r)
    check(exp['ar'] in r.get('Armour', '') and str(exp['maxc']) in r.get('Durability', '') and exp['kg'] in r.get('Weight', '') and 'Inspector' in r.get('Owner', '') and 'origin gm' in r.get('Owner', ''), f'[{tag}] armour, durability, weight and owner come from the game rules', [r, exp])
    check(art.get('world') == 'own' and 'piece_plate_chest' in r.get('World sprite', '') and art.get('bag') in ('own', 'alias', 'missing') and art.get('doll'), f'[{tag}] the chest resolves to its own plate piece sheet; bag and doll art are classified', [art, r.get('World sprite'), r.get('Bag icon')])
    if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=f'{shots}/gm_inspect_{tag}.png')

    # cycle material forward and quality down; durability follows the rules
    pg.click('[data-gm=inscyc][data-k=mat][data-v="1"]')
    m = pg.evaluate("() => { const it = __SF.P.equip.chest; return [it.material, it.quality, it.maxc, __SF.SF.EQ.maxDur(it.id, it.material, it.quality), it.uid]; }")
    check(m[0] != 'valorite' and m[1] == 'exceptional' and m[2] == m[3] and m[4] == uid, f'[{tag}] Material ▶ re-makes the chest in the next metal, same item, durability recomputed', m)
    pg.click('[data-gm=inscyc][data-k=mat][data-v="-1"]'); pg.click('[data-gm=inscyc][data-k=q][data-v="-1"]')
    q = pg.evaluate("() => { const it = __SF.P.equip.chest; return [it.material, it.quality, it.maxc, __SF.SF.EQ.maxDur(it.id, it.material, it.quality)]; }")
    check(q[0] == 'valorite' and q[1] == 'normal' and q[2] == q[3], f'[{tag}] Material ◀ and Quality ◀ give a normal valorite chest', q)
    check('Normal' in pg.evaluate(ROWS).get('Quality', ''), f'[{tag}] the panel shows the new quality at once')

    # a weapon with a stand-in model: spawn a katana through the Spawn tab, inspect it, wear it
    pg.click('[data-gm=tab][data-v=spawn]'); pg.fill('#gmq', 'katana'); pg.wait_for_selector('[data-gm=spawn][data-v=katana]'); pg.click('[data-gm=qty][data-v="1"]'); pg.click('[data-gm=spawn][data-v=katana]')
    pg.fill('#gmq', ''); pg.click('[data-gm=tab][data-v=inspect]')
    kuid = pg.evaluate("__SF.P.pack.items.filter(i => i.id === 'katana').pop().uid"); pg.click(f'[data-gm=ins][data-v="{kuid}"]')
    r = pg.evaluate(ROWS); art = pg.evaluate(ART)
    check('Damage' in r and 'base 11–17' in r['Damage'] and 'you ' in r['Damage'], f'[{tag}] the katana shows base, item and your damage', r.get('Damage'))
    check(art.get('world') in ('alias', 'own') and 'weapon_' in r.get('World sprite', ''), f'[{tag}] the katana resolves to a weapon sheet (own or stand-in)', [art, r.get('World sprite')])
    pg.click(f'[data-gm=inswear][data-v="{kuid}"]')
    check(pg.evaluate(f'__SF.P.equip.weapon && __SF.P.equip.weapon.uid === {kuid}'), f'[{tag}] Wear puts the katana in the main hand')

    # jewellery is reported as not drawn; a ring spawned and inspected
    ring = pg.evaluate("() => Object.keys(__SF.SF.ITEMS).find(k => __SF.SF.ITEMS[k].slot === 'ring')")
    if ring:
      pg.evaluate("id => { const it = __SF.SF.EQ.make(id, { origin: 'gm' }); __SF.P.pack.items.push(it); }", ring)
      pg.click('[data-gm=tab][data-v=inspect]'); ruid = pg.evaluate(f"__SF.P.pack.items.filter(i => i.id === '{ring}').pop().uid"); pg.click(f'[data-gm=ins][data-v="{ruid}"]')
      check(pg.evaluate(ART).get('world') == 'none', f'[{tag}] a ring is reported as not drawn in the world', pg.evaluate(ROWS).get('World sprite'))

    # Remove all
    pg.click('[data-gm=insoff]')
    check(pg.evaluate('Object.values(__SF.P.equip).every(i => !i)'), f'[{tag}] Remove all takes everything off')
    inpack = pg.evaluate("__SF.P.pack.items.filter(i => i.origin === 'gm' && (/^plate/.test(i.id) || i.id === 'katana')).length")
    check(inpack >= 6, f'[{tag}] what was worn is in the backpack', inpack)
    if shots: pg.screenshot(path=f'{shots}/gm_inspect_removed_{tag}.png')

    # save and reload: the item changes stay, GM inspector state does not go into the save
    pg.click('[data-gm=tab][data-v=player]'); pg.click('[data-gm=save]'); raw = pg.evaluate("localStorage.getItem('shardfall.save.v1')")
    check('insUid' not in raw and 'insFam' not in raw and '"god"' not in raw, f'[{tag}] the save holds no GM inspector state')
    pg.goto(URL); pg.wait_for_selector('[data-c=cont]', timeout=8000); pg.click('[data-c=cont]'); pg.wait_for_function('window.__SF && __SF.P')
    after = pg.evaluate(f"() => {{ const c = __SF.P.pack.items.find(i => i.uid === {uid}); return c ? [c.material, c.quality] : null; }}")
    check(after == ['valorite', 'normal'], f'[{tag}] after a reload the chest is still normal valorite', after)
    check(not errs, f'[{tag}] no page errors', errs)
    ctx.close()
  b.close()
print('ALL PASS' if not fails else f'{fails} FAILED'); sys.exit(1 if fails else 0)
