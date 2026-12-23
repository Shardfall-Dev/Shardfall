"""Takes the magenta fringe (left over from the keyed backdrop) off older flat bestiary sheets that the game still draws.

    python tools/art-pipeline/defringe.py [--out assets/bestiary/v1.4.0]

Writes <id>.clean.png and the pack manifest's "overrides" list; tools/embed_bestiary.py embeds the cleaned sheet in place of the
original, whose pack stays as delivered. Only pixels within 2 px of the outline that are magenta are repainted, with the
darkened colour of their clean neighbours, so the shape does not change. The gargoyle is purple itself, so only its pure
magenta counts. Deterministic. Run death_strips.py after it: the bodies are made from these sheets.
"""
import argparse, io, json, os, zipfile
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FRINGE = {
    'slime': lambda r, g, b: r > g * 1.3 + 6 and b > g * 1.3 + 6,
    'earth_elemental': lambda r, g, b: r > g * 1.3 + 6 and b > g * 1.3 + 6,
    'gargoyle': lambda r, g, b: g < .34 * min(r, b) and min(r, b) > 40,
}


def clean(im, magenta):
    im = im.convert('RGBA'); px = im.load(); W, H = im.size
    inner = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).filter(ImageFilter.MinFilter(5)).load()
    bad = [(x, y) for y in range(H) for x in range(W) if px[x, y][3] > 8 and not inner[x, y] and magenta(*px[x, y][:3])]
    left = set(bad); fixed = 0
    while left:
        step = {}
        for x, y in sorted(left):
            near = [px[i, j] for i in range(max(0, x - 2), min(W, x + 3)) for j in range(max(0, y - 2), min(H, y + 3))
                    if px[i, j][3] > 8 and (i, j) not in left and not magenta(*px[i, j][:3])]
            if near:
                near.sort(key=lambda p: p[0] * 3 + p[1] * 6 + p[2]); m = near[len(near) // 3]
                step[x, y] = (int(m[0] * .8), int(m[1] * .8), int(m[2] * .8), px[x, y][3])
        if not step: break
        for p, c in step.items(): px[p] = c
        left -= set(step); fixed += len(step)
    for x, y in left: px[x, y] = (0, 0, 0, 0)          # a stray speck with nothing clean beside it
    return im, fixed, len(left)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=os.path.join(ROOT, 'assets/bestiary/v1.4.0'))
    o = ap.parse_args(); done = []
    with zipfile.ZipFile(os.path.join(ROOT, 'assets/bestiary/Shardfall_Bestiary_v1.0.0.zip')) as z:
        for cid, test in FRINGE.items():
            im, fixed, cut = clean(Image.open(io.BytesIO(z.read('assets/bestiary/v1/%s.png' % cid))), test)
            im.save(os.path.join(o.out, cid + '.clean.png'), optimize=True); done.append({'id': cid, 'atlas': cid + '.clean.png'})
            print(f'defringe: {cid}: {fixed} pixels repainted, {cut} specks removed')
    mp = os.path.join(o.out, 'manifest.json'); man = json.load(open(mp)); man['overrides'] = done
    json.dump(man, open(mp, 'w', newline='\n'), indent=1)


if __name__ == '__main__':
    main()
