# Mynoc v2 screenshots in the real game: python3 tests/mynoc-smoke/shots.py Shardfall_v0.55.html OUTDIR [chrome]
import sys, os
from playwright.sync_api import sync_playwright
f = os.path.abspath(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
chrome = sys.argv[3] if len(sys.argv) > 3 else None
SHOTS = [  # name, local x, y, hour, inside-building?
  ('01_arrival_road', 536.5, 333.5, 10), ('02_charter_square', 546.5, 312.5, 11), ('03_working_forge', 565.5, 302.5, 9),
  ('04_mine_approach', 584.5, 290.5, 8), ('05_shop_roof_hidden', 575.5, 283.6, 12), ('06_tavern_evening', 543.5, 287.5, 20.5),
  ('07_bank_inside', 545.5, 298.6, 12), ('08_lamp_lane', 522.5, 287.5, 17), ('09_rivet_row', 576.5, 313.5, 14), ('10_tannery_stable', 610.5, 320.5, 15),
  ('11_fiddle_street', 512.5, 309.5, 13), ('12_caravan_camp', 524.5, 332.5, 18.5)]
with sync_playwright() as p:
  b = p.chromium.launch(**({'executable_path': chrome} if chrome else {}), args=['--no-sandbox'])
  for label, vp, kw in [('desktop', {'width': 1280, 'height': 720}, {}), ('phone', {'width': 844, 'height': 390}, {'has_touch': True, 'is_mobile': True, 'device_scale_factor': 3})]:
    ctx = b.new_context(viewport=vp, **kw); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file://' + f); pg.wait_for_timeout(400); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(400)
    pg.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'blacksmith'}); pg.wait_for_timeout(1500)
    pg.evaluate('() => { for (const sp of __SF.SPAWNS) sp.next = 1e12; }')
    for name, x, y, h in (SHOTS if label == 'desktop' else [s for s in SHOTS if s[0] in ('01_arrival_road', '02_charter_square', '03_working_forge', '04_mine_approach', '05_shop_roof_hidden', '06_tavern_evening')]):
      pg.evaluate(f'() => {{ const S = __SF; [S.P.x, S.P.y] = S.annWarp({x}, {y}); S.WS.clock.setHour(S.GT, {h}); for (let i = 0; i < 20; i++) S.update(.05); }}')
      pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(out, f'{label}_{name}.png'))
    print(label, 'errors:', errs[:3]); ctx.close()
  b.close()
