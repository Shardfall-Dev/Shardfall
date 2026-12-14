# Builds site/media/diagrams/ore-to-blade.svg from the game's own icons and hero3d sprite frames (no Ludo, no new art).
# usage: python3 tools/site/diagrams/ore_to_blade.py <repo root with trailing slash>
# builds site/media/diagrams/ore-to-blade.svg from the game's own icons and sprites
import base64, io, sys
from PIL import Image
R = sys.argv[1]
def b64(img):
    b = io.BytesIO(); img.save(b, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()
def icon(p): return b64(Image.open(R + p).convert('RGBA'))
H = R + 'assets/art/blender/hero3d/v1.1.0/male/'
def frame(n, row=4):
    s = Image.open(H + n + '/Idle.png').convert('RGBA'); return s.crop((0, row*128, 128, row*128+128))
def sprite(layers, row=4):
    im = frame(layers[0], row)
    for l in layers[1:]: im.alpha_composite(frame(l, row))
    return b64(im.crop((24, 0, 104, 120)))
ore = icon('assets/backpack-icons/v1.0.7/icons_64/ore_mithril.png')
ingot = icon('assets/backpack-icons/v1.0.7/icons_64/ingot_mithril.png')
import glob
bs = R + 'assets/backpack-icons/v1.0.4/icons_64/broadsword.png'
blade = b64(Image.open(bs).convert('RGBA').resize((64, 64)))
trader = sprite(['outfit_work'])
adv = sprite(['outfit_plate', 'weapon_broadsword'])
steps = [
 ('vein', None, 'Vein', 'Mining'),
 ('img', ore, 'Ore', 'Mining skill sets the metal'),
 ('img', ingot, 'Ingot', 'Smelt at a forge'),
 ('img', blade, 'Blade', 'Forge at an anvil'),
 ('spr', trader, 'Trader', 'Shop purse pays gold'),
 ('spr', adv, 'Adventurer', 'Gear wears; keepers mend'),
]
W, Hh, step = 960, 250, 160
o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" role="img" aria-labelledby="t d">' % (W, Hh),
 '<title id="t">From ore vein to adventurer</title>',
 '<desc id="d">Six steps in a row: a mountain vein, ore, an ingot, a blade, a trader and an adventurer, joined by arrows. Mining, smelting, forging, selling to a shop, then wear and repair.</desc>',
 '<defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#8a6a2a"/></marker></defs>',
 '<style>text{font-family:Georgia,"Times New Roman",serif;fill:#2a2014}.h{font-size:19px;font-weight:700;text-anchor:middle}.s{font-size:13px;text-anchor:middle}image{image-rendering:auto}</style>']
for i, (k, data, name, sub) in enumerate(steps):
    cx = step*i + step/2
    o.append('<rect x="%d" y="14" width="136" height="168" rx="8" fill="#efe3c6" stroke="#8a6a2a" stroke-width="2"/>' % (cx-68))
    if k == 'vein':
        o.append('<g transform="translate(%d,40)"><path d="M6 100 L24 36 L52 56 L78 18 L108 70 L120 100z" fill="#6b6b66" stroke="#3a3a36" stroke-width="2"/><path d="M40 100 L52 70 L70 84 L84 52" fill="none" stroke="#c4d6ee" stroke-width="5" stroke-linecap="round"/></g>' % (cx-60))
    elif k == 'img':
        o.append('<image href="%s" x="%d" y="52" width="96" height="96"/>' % (data, cx-48))
    else:
        o.append('<image href="%s" x="%d" y="40" width="100" height="125"/>' % (data, cx-50))
    o.append('<text class="h" x="%d" y="206">%s</text>' % (cx, name))
    o.append('<text class="s" x="%d" y="228">%s</text>' % (cx, sub))
    if i < len(steps)-1:
        o.append('<path d="M%d 98 H%d" stroke="#8a6a2a" stroke-width="3" marker-end="url(#a)"/>' % (cx+70, cx+step-72))
o.append('</svg>')
open(R + 'site/media/diagrams/ore-to-blade.svg', 'w').write('\n'.join(o))
