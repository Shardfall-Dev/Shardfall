"""Hearthwake winter kit (winter-v1): Ludo paintings -> kit sprites and snow ground -> atlas, manifest and the game embed.

    python3 tools/envkit/winter_pack.py

Inputs (assets/art/envkit/winter-v1/ludo/, spend in LEDGER.tsv):
  xmas_tree_1/2.webp        decorated Hearthwake firs (generateWithStyle, style = the world kit's pine)
  lantern_wreath_1/3.webp   lantern posts with a holly wreath (generateWithStyle, style = the town kit's lantern)
  tile_snow.webp            deep snow, a Ludo createTile diamond (1472x736, seamless)
  tile_snow_trod.webp       greyer, trodden snow for roads (same)
Props go through town_pack.prepare + kit_pack.pixelate like the town kit (shadow, 2x reduction, palette, outline).
Snow ground: each texture is spread over Q x Q game tiles (as the world ground) and cut into 64x33 diamonds
hw_snow_<m>_q<i><j>_c<k>, k = 0..3 the share of the tile covered (25 / 50 / 75 / 100 %): the cover comes from one periodic
noise over R x R tiles (i, j = 0..7; full cover only 0..3), so a patch carries on into the next tile, and its rim gets a soft blue shade (drift depth).
src/hearthwake.js picks the cover per tile from its distance to guarded town ground.
Writes assets/art/envkit/winter-v1/{atlas_winter*.png, manifest.json, contact_sheet.png} and src/envkit-art-winter.js.
"""
import json, os, sys, base64, io
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from kit_pack import pixelate, pack, ROOT  # noqa: E402
import kit_ground as KG  # noqa: E402
import town_pack as TP  # noqa: E402

KIT = os.path.join(ROOT, 'assets', 'art', 'envkit', 'winter-v1')
PROPS = {
    'hw_tree_1': {'src': 'xmas_tree_1', 'w': 86, 'base': 0.1},
    'hw_tree_2': {'src': 'xmas_tree_2', 'w': 86, 'base': 0.1},
    'hw_lantern_1': {'src': 'lantern_wreath_1', 'w': 30, 'base': 0.16},
    'hw_lantern_2': {'src': 'lantern_wreath_3', 'w': 30, 'base': 0.16},
}
GROUND = {'deep': ('tile_snow', (228, 234, 242)), 'trod': ('tile_snow_trod', (204, 210, 218))}
COVER = (0.25, 0.5, 0.75, 1.0)
N, Q = KG.N, KG.Q

R = 8   # the cover pattern repeats every R x R tiles (the texture every Q x Q), so the patches do not read as a grid

def snow_tiles(out):
    n = N * Q; nr = N * R; lo = KG.pnoise(7, 2.6 * R, nr); hi = KG.pnoise(19, 10.0 * R, nr); field = lo * .78 + hi * .22   # where snow lies
    order = np.sort(field.ravel())
    S = 4; ii, jj = np.meshgrid(np.arange(64 * S) + 0.5, np.arange(33 * S) + 0.5); sx, sy = (ii - 32 * S) / (32 * S), (jj - S) / (16 * S)
    uu, vv = (sx + sy) / 2, (sy - sx) / 2; inside = (uu >= -0.015) & (uu < 1.015) & (vv >= -0.015) & (vv < 1.015)
    for m, (src, target) in GROUND.items():
        t = KG.ludo_square(os.path.join(KIT, 'ludo', src + '.webp'), n); t = t * (np.array(target) / t.reshape(-1, 3).mean(0))
        mm = t.mean(axis=(0, 1)); t = mm + (t - mm) * 1.25
        for ci, cov in enumerate(COVER):
            thr = order[int((1 - cov) * (len(order) - 1))] if cov < 1 else -1.0
            depth = np.clip((field - thr) / 0.05, 0, 1) if cov < 1 else np.ones_like(field)   # 0 at the rim, 1 a little inside
            rim = np.clip((field - thr) / 0.12, 0, 1) if cov < 1 else np.ones_like(field)
            reps = Q if cov == 1 else R
            for qi in range(reps):
                for qj in range(reps):
                    xi = (np.floor((uu + qi) * N).astype(int)); yi = (np.floor((vv + qj) * N).astype(int)); fx, fy = xi % nr, yi % nr; xi, yi = xi % n, yi % n
                    col = t[yi, xi] * (0.86 + 0.14 * rim[fy, fx])[..., None]   # a soft blue-grey rim: the drift's edge in shade
                    col = col * np.array([1.0, 1.0, 1.04]); a = depth[fy, fx] * inside
                    c = (col * a[..., None]).reshape(33, S, 64, S, 3).sum(axis=(1, 3)); A = a.reshape(33, S, 64, S).mean(axis=(1, 3))
                    c = c / np.maximum(A * S * S, 1e-6)[..., None]
                    o = np.zeros((33, 64, 4), np.uint8); o[..., :3] = np.clip(c, 0, 255)
                    o[..., 3] = np.clip(np.round(A * 4) / 4 * 255, 0, 255).astype(np.uint8)   # four alpha steps: soft but still pixel-art
                    out[f'hw_snow_{m}_q{qi}{qj}_c{ci}'] = Image.fromarray(o, 'RGBA')

def main():
    sprites, anchors = {}, {}
    for pid, spec in PROPS.items():
        TP.KIT = KIT; cv, ax, ay = TP.prepare(spec)
        img, _, _ = pixelate(pid, cv, 'prop'); bb = img.getbbox()
        sprites[pid] = img.crop(bb); anchors[pid] = (round(ax - bb[0]), round(ay - bb[1]))
    ground = {}; snow_tiles(ground)
    for k, im in ground.items(): sprites[k] = im; anchors[k] = (32, 1)
    pos, pages = pack(sprites); atlas, spr = {}, {}
    for p in range(pages):
        cat = f'winter{p + 1 if p else ""}'; sheet = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); used = 0
        for k, (pg, x, y) in pos.items():
            if pg != p: continue
            sheet.paste(sprites[k], (x, y)); used = max(used, y + sprites[k].height + 2)
            spr[k] = [cat, x, y, sprites[k].width, sprites[k].height, anchors[k][0], anchors[k][1]]
        sheet = sheet.crop((0, 0, 1024, max(64, ((used + 63) // 64) * 64))); sheet.save(os.path.join(KIT, f'atlas_{cat}.png'), optimize=True)
        buf = io.BytesIO(); sheet.save(buf, 'PNG', optimize=True); atlas[cat] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    man = {'kit': 'winter-v1', 'atlases': {c: f'assets/art/envkit/winter-v1/atlas_{c}.png' for c in atlas}, 'sprites': spr,
           'contract': 'ENV_SPR [atlas, sx, sy, w, h, pivotX, pivotY]; props: pivot = the foot; hw_snow_*: pivot = the top vertex of the tile'}
    json.dump(man, open(os.path.join(KIT, 'manifest.json'), 'w'), indent=1, sort_keys=True)
    js = ('/* GENERATED by tools/envkit/winter_pack.py from assets/art/envkit/winter-v1 (do not edit by hand). Hearthwake winter kit:\n'
          '   decorated firs, wreathed lanterns and snow ground painted with Ludo (src/hearthwake.js draws them while the feast runs). */\n'
          'Object.assign(ENV_ATLAS, %s);\nObject.assign(ENV_SPR, %s);\n') % (json.dumps(atlas), json.dumps(spr, separators=(',', ':')))
    open(os.path.join(ROOT, 'src', 'envkit-art-winter.js'), 'w').write(js)
    # contact sheet: the props, and the deep snow at each cover over a 4x4 patch of grass
    cs = Image.new('RGBA', (1000, 420), (74, 92, 62, 255)); x = 10
    for pid in PROPS: cs.alpha_composite(sprites[pid], (x, 200 - sprites[pid].height)); x += sprites[pid].width + 16
    for ci in range(4):
        ox = 10 + ci * 245
        for qi in range(Q):
            for qj in range(Q):
                cs.alpha_composite(sprites[f'hw_snow_deep_q{qi}{qj}_c{ci}'], (ox + 90 + (qi - qj) * 32, 230 + (qi + qj) * 16))
    cs.resize((2000, 840), Image.NEAREST).save(os.path.join(KIT, 'contact_sheet.png'))
    print(f'{len(spr)} sprites, {pages} atlas page(s), embed {sum(len(v) for v in atlas.values()) // 1024} KB')

if __name__ == '__main__': main()
