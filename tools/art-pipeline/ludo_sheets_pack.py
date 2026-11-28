#!/usr/bin/env python3
"""Pack Ludo directional sprite sheets (one sheet per direction) into a Shardfall sheet: rows S SW W NW N NE E SE,
one fixed cell per frame, the feet on the anchor, ONE scale for every direction and frame (so sizes match).

This is the monster path (complete animated sprites, no modular equipment: Ludo createDirectionalSprites) and a quick way
to look at any Ludo render in the game's contract. Layered humans go through Blender instead (tools/sprites3d).

    python3 tools/art-pipeline/ludo_sheets_pack.py --sheets S=walk_S.webp SW=walk_SW.webp ... \
        --grid 3x3 --frames 9 --cell 160 160 --anchor 80 137 --figure-px 96 --out out/orc_walk.png

    --grid CxR / --frames N   the Ludo sheet layout (createDirectionalSprites returns num_cols, num_rows, num_frames)
    --cell W H --anchor X Y   the target contract: bestiary 160x160 (80,137); painted humans 128x128 (64,106);
                              classic-humans-v2 rig 112x100 (56,86)
    --figure-px N             the height of the tallest frame of the S row after scaling (default: fit the cell)
    --mirror-east             build NE, E, SE by mirroring NW, W, SW (the bestiary v1 convention) instead of using them

Writes the sheet, and a .json beside it with the layout, the scale, the source files and the checks: every direction
present, every frame non-empty, nothing cut off at the cell edge, feet within 2 px of the anchor row. Exit code 1 on a
failed check. Needs Pillow (pip install pillow)."""
import argparse, json, os, sys
from PIL import Image

DIRS = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']
MIRROR = {'NE': 'NW', 'E': 'W', 'SE': 'SW'}


def frames_of(path, cols, rows, n):
    im = Image.open(path).convert('RGBA'); fw, fh = im.width // cols, im.height // rows
    return [im.crop(((i % cols) * fw, (i // cols) * fh, (i % cols + 1) * fw, (i // cols + 1) * fh)) for i in range(n)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--sheets', nargs='+', required=True, metavar='DIR=FILE')
    ap.add_argument('--grid', required=True); ap.add_argument('--frames', type=int, required=True)
    ap.add_argument('--cell', nargs=2, type=int, default=[160, 160]); ap.add_argument('--anchor', nargs=2, type=int, default=[80, 137])
    ap.add_argument('--figure-px', type=int); ap.add_argument('--mirror-east', action='store_true')
    ap.add_argument('--alpha-min', type=int, default=16, help='alpha below this counts as empty when measuring')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    cols, rows = map(int, a.grid.lower().split('x')); src = dict(s.split('=', 1) for s in a.sheets)
    need = [d for d in DIRS if not (a.mirror_east and d in MIRROR)]
    missing = [d for d in need if d not in src]
    if missing: raise SystemExit('ludo_sheets_pack: no sheet for %s' % ', '.join(missing))
    fr = {d: frames_of(src[d], cols, rows, a.frames) for d in need}
    if a.mirror_east:
        for d, m in MIRROR.items(): fr[d] = [f.transpose(Image.FLIP_LEFT_RIGHT) for f in fr[m]]

    def bbox(f): return f.getchannel('A').point(lambda v: 255 if v >= a.alpha_min else 0).getbbox()
    boxes = {d: [bbox(f) for f in fr[d]] for d in DIRS}
    problems = ['%s frame %d is empty' % (d, i) for d in DIRS for i, b in enumerate(boxes[d]) if b is None]
    if problems: print('\n'.join(problems)); sys.exit(1)
    # one scale for the set: the tallest S frame becomes figure_px (or the whole set fits in the cell above the anchor)
    tallest_s = max(b[3] - b[1] for b in boxes['S']); tallest = max(b[3] - b[1] for d in DIRS for b in boxes[d])
    widest = max(b[2] - b[0] for d in DIRS for b in boxes[d])
    fit = min(a.anchor[1] / tallest, a.cell[0] / widest)
    scale = min(fit, a.figure_px / tallest_s) if a.figure_px else fit
    CW, CH = a.cell; sheet = Image.new('RGBA', (CW * a.frames, CH * len(DIRS))); checks = []
    for r, d in enumerate(DIRS):
        # feet: the lowest opaque row of the frame; horizontal centre: the centre of the direction's union box (steady, no jitter)
        ux0 = min(b[0] for b in boxes[d]); ux1 = max(b[2] for b in boxes[d])
        for i, f in enumerate(fr[d]):
            b = boxes[d][i]; fs = f.resize((max(1, round(f.width * scale)), max(1, round(f.height * scale))), Image.LANCZOS)
            feet_y = b[3] * scale; cx = (ux0 + ux1) / 2 * scale
            ox, oy = round(a.anchor[0] - cx), round(a.anchor[1] - feet_y)
            cell = Image.new('RGBA', (CW, CH)); cell.paste(fs, (ox, oy), fs)
            cb = cell.getchannel('A').point(lambda v: 255 if v >= a.alpha_min else 0).getbbox()
            if cb is None: checks.append('%s frame %d empty after placing' % (d, i)); continue
            if cb[0] == 0 or cb[1] == 0 or cb[2] == CW or (cb[3] == CH and a.anchor[1] < CH - 1): checks.append('%s frame %d touches the cell edge (cut off?)' % (d, i))
            if abs(cb[3] - a.anchor[1]) > 2: checks.append('%s frame %d: feet at row %d, anchor %d' % (d, i, cb[3], a.anchor[1]))
            sheet.paste(cell, (i * CW, r * CH))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)) or '.', exist_ok=True); sheet.save(a.out)
    meta = {'tool': 'tools/art-pipeline/ludo_sheets_pack.py', 'rows': DIRS, 'columns': a.frames, 'cell': a.cell, 'anchor': a.anchor,
            'scale': round(scale, 5), 'figure_px_S': round(tallest_s * scale, 1), 'mirror_east': a.mirror_east,
            'sources': {d: os.path.basename(src[d]) for d in src}, 'source_grid': [cols, rows], 'checks_failed': checks}
    json.dump(meta, open(os.path.splitext(a.out)[0] + '.json', 'w'), indent=1)
    print('ludo_sheets_pack: %s  scale %.4f  S figure %.1f px  %d problem(s)' % (a.out, scale, meta['figure_px_S'], len(checks)))
    for c in checks: print('  ', c)
    sys.exit(1 if checks else 0)


if __name__ == '__main__':
    main()
