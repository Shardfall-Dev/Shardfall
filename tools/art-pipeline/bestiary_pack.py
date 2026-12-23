#!/usr/bin/env python3
"""Pack a creature rendered by tools/sprites3d/sf_render.py into a bestiary sheet the game embeds (tools/embed_bestiary.py).

    python3 tools/art-pipeline/bestiary_pack.py work/render_out/orc --out assets/bestiary/v1.2.0 [--preview work/orc_preview.png] [--config tools/art-pipeline/configs/orc.json]

The render config (render.json, written by sf_render) must use the bestiary cell (160x160, feet at 80,137) and carry a
"bestiary" block saying which rendered frames become which animation:

  "bestiary": { "id": "orc", "name": "Orc", "replaces": "1.0.0",
    "animations": {
      "idle":   { "action": "Idle",   "pick": [0, 1, 2, 3], "durationMs": 250, "loop": true },
      "walk":   { "action": "Walk",   "pick": "all", "strideTiles": 1.6, "loop": true },
      "attack": { "action": "Attack", "pick": [1, 3, 4, 6], "durationMs": [150, 150, 110, 170], "contactIndex": 2, "loop": false },
      "hit":    { "action": "Hit",    "pick": "all", "durationMs": 70, "loop": false },
      "death":  { "action": "Death",  "pick": "all", "durationMs": 90, "loop": false } },
    "variants": [ { "id": "olive" }, { "id": "ash", "primary": "#8e9189" } ] }

Writes into --out: <id>.png (rows S SW W NW N NE E SE, one column per picked frame, in animation order; a 256-colour
palette PNG unless --colors 0), <id>.mask.png (R/G/B material weights, or greyscale R when only the primary is used;
only when the render has masks) and manifest.json in the bestiary
format, the creature carrying its own "layout" (columns + animations: frame indices into its columns). Frames are scaled
down with premultiplied alpha and get the painted style's 1 px outline (tools/sprites3d/sf_pack.py). walk.strideTiles is
the distance one full walk cycle covers in game tiles (blender/walk_check.py measures it): the game advances the walk by
the distance the creature really moves, so the feet do not slide at any speed.

Checks (exit 1 on a failure): every picked frame exists; no cell is empty or touches its border (room for the swing and
the fallen body); the lowest pixel of idle and walk frames lies from 3 px (idle; walk: foot_lift_px) above the pivot row
to the 30 deg foot reach below it (sf_pack's rule) plus "weapon_drop_px" from the bestiary block (a blade held low in
front of the feet, first orc run: 11-17 px), and idle stands near the pivot column; every opaque pixel of a masked
frame has a weight. The ground itself is checked by sf_render --ground-marker (the world origin lands on the pivot)."""
import argparse, json, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'sprites3d'))
import sf_pack  # noqa: E402  (downscale, outline, foot_reach_px)

DIRS = sf_pack.DIRS


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0]); ap.add_argument('render_dir'); ap.add_argument('--out', required=True)
    ap.add_argument('--preview'); ap.add_argument('--layer', default='body')
    ap.add_argument('--colors', type=int, default=256, help='palette size of the written sheet (0 = full RGBA)')
    ap.add_argument('--config', help='take the bestiary block from this config instead of the one saved at render time (re-pack after changing picks or timings)'); o = ap.parse_args()
    meta = json.load(open(os.path.join(o.render_dir, 'render.json'))); c = meta['config']; B = (json.load(open(o.config)).get('bestiary') if o.config else None) or c.get('bestiary')
    if not B: raise SystemExit('bestiary_pack: the render config has no "bestiary" block')
    cell = tuple(c['cell']); ax, ay = c['anchor']; oc = c.get('outline', '#1c140e'); k = c.get('supersample', 2)
    acts = {A['name']: A for A in c['actions']}; problems = []; cols = []; anims = {}; reach = sf_pack.foot_reach_px(c); drop = int(B.get('weapon_drop_px', 0))
    for an, spec in B['animations'].items():
        A = acts.get(spec['action'])
        if not A: problems.append(f'{an}: action {spec["action"]} was not rendered'); continue
        pick = list(range(A['frames'])) if spec.get('pick', 'all') == 'all' else spec['pick']
        idx = []
        for f in pick: idx.append(len(cols)); cols.append((an, spec['action'], f))
        d = spec.get('durationMs', 100); d = d if isinstance(d, list) else [d] * len(idx)
        if len(d) != len(idx): problems.append(f'{an}: {len(d)} durations for {len(idx)} frames')
        ent = {'frames': idx, 'durationMs': d, 'loop': spec.get('loop', an in ('idle', 'walk'))}
        for key in ('contactIndex', 'strideTiles'):
            if key in spec: ent[key] = spec[key]
        anims[an] = ent
    if problems: raise SystemExit('bestiary_pack:\n  ' + '\n  '.join(problems))
    W, H = cell[0] * len(cols), cell[1] * 8
    sheet = Image.new('RGBA', (W, H)); msheet = Image.new('RGBA', (W, H)); has_mask = False
    for r, d in enumerate(DIRS):
        for ci, (an, act, f) in enumerate(cols):
            p = os.path.join(o.render_dir, o.layer, act, d, '%02d.png' % f); tag = f'{an}/{d}/{act}{f:02d}'
            if not os.path.exists(p): problems.append(f'{tag}: missing {p}'); continue
            im = sf_pack.downscale(Image.open(p).convert('RGBA'), cell, 'color')
            if B.get('alpha_floor'): im.putalpha(im.getchannel('A').point(lambda v: 0 if v < B['alpha_floor'] else v))   # drop near-invisible haze (jelly bodies)
            if oc: im = sf_pack.outline(im, sf_pack.hexrgb(oc))
            sheet.alpha_composite(im, (ci * cell[0], r * cell[1])); bb = sf_pack.bbox_alpha(im, 8)
            if not bb: problems.append(f'{tag}: empty'); continue
            if bb[0] <= 0 or bb[1] <= 0 or bb[2] >= cell[0] or bb[3] >= cell[1]: problems.append(f'{tag}: touches the cell border {bb} (no room)')
            b2 = sf_pack.bbox_alpha(im); feet = b2[3] - 1 - (1 if oc else 0) if b2 else None
            if an == 'idle' and feet is not None:   # the nearer foot of a wide stance, or a weapon held low, reaches below the pivot
                if not (ay - 3 <= feet <= ay + reach + drop): problems.append(f'{tag}: lowest pixel on row {feet}, allowed {ay - 3}..{ay + reach + drop}')
                if abs((b2[0] + b2[2]) / 2 - ax) > cell[0] * .2: problems.append(f'{tag}: figure centre far from pivot column {ax}')
            if an == 'walk' and feet is not None and not (ay - int(c.get('foot_lift_px', 4)) <= feet <= ay + reach + drop):
                problems.append(f'{tag}: feet on row {feet}, allowed {ay - int(c.get("foot_lift_px", 4))}..{ay + reach + drop}')
            mp = p[:-4] + '.mask.png'
            if os.path.exists(mp):
                has_mask = True; m = sf_pack.downscale(Image.open(mp).convert('RGBA'), cell, 'mask'); a = im.getchannel('A'); m.putalpha(a)
                mpx, apx = m.load(), a.load()
                bad = sum(1 for y in range(cell[1]) for x in range(cell[0]) if apx[x, y] >= 128 and sum(mpx[x, y][:3]) == 0)
                if bad > cell[0] * cell[1] * .01: problems.append(f'{tag}: {bad} opaque pixels have no material weight')
                msheet.alpha_composite(m, (ci * cell[0], r * cell[1]))
    os.makedirs(o.out, exist_ok=True); bid = B['id']
    # the game embeds every sheet in the build as base64: a 33-column RGBA sheet is 2.5 MB, palette-quantised ~0.45 MB
    out_sheet = sheet.quantize(o.colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE) if o.colors else sheet
    out_sheet.save(os.path.join(o.out, bid + '.png'), optimize=True)
    mob = {'id': bid, 'name': B.get('name', bid.title()), 'atlas': bid + '.png', 'boss': bool(B.get('boss', False))}
    if has_mask:   # the game reads only R (primary) unless G is used: then a greyscale R mask is 4x smaller
        mo = msheet if msheet.getchannel('G').getextrema()[1] > 0 else Image.composite(msheet.getchannel('R'), Image.new('L', msheet.size), msheet.getchannel('A').point(lambda v: 255 if v else 0))
        mo.save(os.path.join(o.out, bid + '.mask.png'), optimize=True); mob['mask'] = bid + '.mask.png'
    if B.get('replaces'): mob['replaces'] = B['replaces']
    if B.get('variants'): mob['variants'] = B['variants']
    mob['layout'] = {'columns': ['%s:%s%02d' % (an, act, f) for an, act, f in cols], 'animations': anims}
    mob['source'] = {'render': c.get('pack_name'), 'render_version': c.get('version'), 'pipeline': meta.get('pipeline')}
    mp = os.path.join(o.out, 'manifest.json')
    man = json.load(open(mp)) if os.path.exists(mp) else {'version': B.get('pack_version', '1.2.0'),
        'frame': {'width': cell[0], 'height': cell[1], 'pivot': [ax, ay]}, 'rows': DIRS, 'mobs': []}
    if man['frame'] != {'width': cell[0], 'height': cell[1], 'pivot': [ax, ay]}: raise SystemExit('bestiary_pack: %s has a different frame' % mp)
    man['mobs'] = [m for m in man['mobs'] if m['id'] != bid] + [mob]
    json.dump(man, open(mp, 'w'), indent=1)
    if o.preview:   # every column of rows S, SW, E, NE on a dark ground, for a quick look
        pv = Image.new('RGBA', (W, cell[1] * 4), (48, 44, 40, 255))
        for j, r in enumerate((0, 1, 6, 5)): pv.alpha_composite(sheet.crop((0, r * cell[1], W, (r + 1) * cell[1])), (0, j * cell[1]))
        pv.save(o.preview)
    print('bestiary_pack: %s, %d columns x 8 rows (%dx%d)%s -> %s' % (bid, len(cols), W, H, ', with mask' if has_mask else '', o.out))
    for p in problems[:20]: print('  FAIL', p)
    print('bestiary_pack: %s' % ('all checks pass' if not problems else '%d problem(s)' % len(problems)))
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
