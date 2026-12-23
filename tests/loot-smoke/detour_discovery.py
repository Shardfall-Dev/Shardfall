"""A staged Fruit Basket on the current client map. No automatic spawning.
Usage: python3 tests/loot-smoke/detour_discovery.py BUILD [CHROME] [SHOTS_DIR]
"""
import json
import os
import re
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

build = os.path.abspath(sys.argv[1])
chrome = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
atlas = re.search(r'const BAG_ICONS\s*=\s*(\{[^\n]+\});', Path(build).read_text())
assert atlas, 'build has no backpack atlas'
atlas = json.loads(atlas[1])
icon = {'rect': atlas['rect']['rare_fruit_basket'], 'width': atlas['w'], 'height': atlas['h']}
shots = Path(sys.argv[3]) if len(sys.argv) > 3 else None
if shots:
    shots.mkdir(parents=True, exist_ok=True)

# Candidate anchors and adjoining waypoints from the static survey in PR #801.
sites = [
    dict(name='western', site=[1575.5, 619.5], entry=[1555.5, 517.5], exit=[1677.5, 639.5]),
    dict(name='eastern', site=[1746.5, 659.5], entry=[1677.5, 639.5], exit=[1806.5, 743.5]),
]

# Count only actual canvas blits of the basket's own atlas rectangle within the scene buffer.
measure = """({at, site, stage, icon}) => {
  const S = __SF, P = S.P, def = 'rare_fruit_basket';
  if (window.detourBasket) S.rmEnt(window.detourBasket);
  window.detourBasket = null;
  let pos = { x: at[0], y: at[1] };
  const point = { x: site[0], y: site[1] };
  if (stage === 'near') {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const p = { x: point.x + 1.65 * Math.cos(a), y: point.y + 1.65 * Math.sin(a) };
      if (S.canStand(P, p.x, p.y) && S.los(p, point)) { pos = p; break; }
    }
  }
  P.x = pos.x; P.y = pos.y;
  if (stage !== 'empty') {
    const cont = S.SF.newContainer('pile');
    cont.items.push(S.SF.newItem(def, 1));
    window.detourBasket = S.addEnt({ kind: 'corpse', pile: true, name: 'Detour find',
      x: point.x, y: point.y, cont, expires: S.GT + 3600 });
  }
  const context = S.LB.getContext("2d");
  const draw = context.drawImage;
  let blits = 0;
  context.drawImage = function (img, ...args) {
    if (args.length === 8 && icon.rect.every((v, i) => v === args[i]) && img.naturalWidth === icon.width && img.naturalHeight === icon.height) {
      const matrix = this.getTransform();
      const p = matrix.transformPoint({ x: args[4], y: args[5] });
      if (p.x + args[6] > 0 && p.y + args[7] > 0 && p.x < this.canvas.width && p.y < this.canvas.height) blits++;
    }
    return draw.call(this, img, ...args);
  };
  try { S.render(); } finally { context.drawImage = draw; }
  return { blits, meters: Math.hypot(P.x - point.x, P.y - point.y), sight: S.los(P, point), stands: S.canStand(P, P.x, P.y) };
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    for size, w, h in [('desktop', 1280, 720), ('phone', 844, 390)]:
        page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=size == 'phone')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto('file://' + build)
        page.evaluate("o => __CC.quick(o)", {'name': 'Tess', 'template': 'warrior'})
        page.wait_for_function("() => !!__SF.P")
        for candidate in sites:
            a, b = candidate['entry'], candidate['exit']
            x, y = candidate['site']
            dx, dy = b[0] - a[0], b[1] - a[1]
            t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
            on_road = [a[0] + t * dx, a[1] + t * dy]
            args = {'at': on_road, 'site': candidate['site'], 'icon': icon}
            empty = page.evaluate(measure, {**args, 'stage': 'empty'})
            road = page.evaluate(measure, {**args, 'stage': 'road'})
            page.wait_for_timeout(200)
            near = page.evaluate(measure, {**args, 'stage': 'near'})
            if near['blits'] == 0:
                page.wait_for_timeout(350)
                near = page.evaluate(measure, {**args, 'stage': 'near'})
            assert empty['blits'] == 0 and road['stands'], (candidate, empty, road)
            assert near['stands'] and near['sight'] and near['meters'] < 2 and near['blits'] > 0, (candidate, near)
            if shots:
                page.screenshot(path=str(shots / f'{size}-{candidate["name"]}.png'))
            after = page.evaluate("""() => {
              const S = __SF, id = 'rare_fruit_basket';
              const before = S.SF.count(S.P.pack, id);
              S.openCorpse(window.detourBasket);
              return S.SF.count(S.P.pack, id) - before;
            }""")
            assert after == 1, (size, candidate['name'], after)
            print(f'PASS {size} {candidate["name"]} · road {road} · approach {near}')
        assert not errors, errors
        page.close()
    browser.close()
