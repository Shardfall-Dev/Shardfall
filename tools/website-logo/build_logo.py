#!/usr/bin/env python3
"""Build the Anniabreen Online logo SVGs: hand-drawn emblem + wordmark outlined from Cinzel (OFL).

usage: build_logo.py FONT.ttf OUTDIR     (FONT is Cinzel; a variable font is pinned to weight 600)
Writes logo-mark.svg, logo.svg (vertical lockup), logo-horizontal.svg. Text is converted to paths so no font loads.
"""
import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

GOLD, GOLD_D, GOLD_L, IRON, INK = '#ffbc2f', '#d9951a', '#ffd36b', '#4a4a52', '#0d0c10'

def load(path):
    f = TTFont(path)
    if 'fvar' in f:
        from fontTools.varLib.instancer import instantiateVariableFont
        f = instantiateVariableFont(f, {'wght': 600})
    return f

def text_path(font, text, size, track):
    gs, cmap, upm = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm
    s, x, parts = size / upm, 0, []
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x, 0)))
        parts.append(pen.getCommands())
        x += gs[g].width * s + track
    return ' '.join(parts), x - track

MARK = f'''<path d="M12 250V112Q12 58 128 6Q244 58 244 112V250Z" fill="{GOLD}"/>
<path d="M34 250V114Q34 70 128 28Q222 70 222 114V250Z" fill="{IRON}"/>
<path d="M50 250V116Q50 80 128 44Q206 80 206 116V250Z" fill="{INK}"/>
<path d="M128 78L160 142L128 216L96 142Z" fill="{GOLD}"/>
<path d="M128 78L128 216L96 142Z" fill="{GOLD_D}"/>
<path d="M128 78L160 142L128 142Z" fill="{GOLD_L}"/>'''

def svg(w, h, body, vb=None):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb or f"0 0 {w} {h}"}" width="{w}" height="{h}" role="img" '
            f'aria-label="Anniabreen Online">\n{body}\n</svg>\n')

def main(font_path, out):
    font = load(font_path)
    os.makedirs(out, exist_ok=True)
    open(f'{out}/logo-mark.svg', 'w').write(svg(256, 256, MARK, '0 0 256 256').replace('role="img" aria-label="Anniabreen Online"', 'role="img" aria-label="Anniabreen emblem"'))
    d1, w1 = text_path(font, 'ANNIABREEN', 120, 14)
    d2, w2 = text_path(font, 'ONLINE', 44, 40)
    W = int(max(w1, 600) + 80); cx = W / 2
    body = (f'<g transform="translate({cx-128*0.9:.1f},10) scale(0.9)">{MARK}</g>\n'
            f'<path transform="translate({cx-w1/2:.1f},340)" d="{d1}" fill="{GOLD}"/>\n'
            f'<path d="M{cx-w1/2:.1f} 372H{cx-w2/2-30:.1f}M{cx+w2/2+30:.1f} 372H{cx+w1/2:.1f}" stroke="{GOLD}" stroke-width="3"/>\n'
            f'<path transform="translate({cx-w2/2:.1f},388)" d="{d2}" fill="{GOLD}"/>')
    open(f'{out}/logo.svg', 'w').write(svg(W, 420, body))
    h = (f'<g transform="scale(0.9)">{MARK}</g>\n'
         f'<path transform="translate(260,150) scale(0.62)" d="{d1}" fill="{GOLD}"/>\n'
         f'<path transform="translate(262,205)" d="{d2}" fill="{GOLD}"/>')
    Wh = int(260 + w1 * 0.62 + 20)
    open(f'{out}/logo-horizontal.svg', 'w').write(svg(Wh, 240, h))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
