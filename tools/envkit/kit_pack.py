"""Shardfall environment kit packer: raw renders -> pixel-art sprites -> atlas, manifest and the game embed.

    python3 tools/envkit/kit_pack.py --kit mining-v1 --raw work/envkit/mining-v1/raw

Writes  assets/art/envkit/<kit>/atlas_<cat>.png, assets/art/envkit/<kit>/manifest.json, assets/art/envkit/<kit>/contact_sheet.png
and     src/envkit-art.js (merged into ENV_ATLAS / ENV_SPR / ENV_COL at load; the only file the build reads).
Pixel treatment: 2x renders are reduced with alpha-weighted box filtering, quantised to an adaptive palette per sprite,
lightly graded toward the Saltmarsh kit's muted values; props and trees get a 1 px dark outline and a single-level ground shadow.
"""
import json, os, argparse, base64, io
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

# colliders in tile units relative to the anchor (same convention as ENV_COL)
WX, WZ = [[0, -0.075, 1, 0.075]], [[-0.075, 0, 0.075, 1]]
DX, DZ = [[0, -0.095, 0.12, 0.095], [0.88, -0.095, 1, 0.095]], [[-0.095, 0, 0.095, 0.12], [-0.095, 0.88, 0.095, 1]]
def colliders(pid):
    if pid.startswith('wall_'):
        base = pid[:-2] if pid.endswith('_b') else pid          # _b texture variants collide like their base piece
        if '_doorframe_' in base: return DX if base.endswith('_x') else DZ
        return WX if base.endswith('_x') else WZ
    C = {'corner_granite': [[-0.105, -0.105, 0.105, 0.105]], 'corner_whitewash': [[-0.105, -0.105, 0.105, 0.105]], 'corner_darktimber': [[-0.105, -0.105, 0.105, 0.105]],
         'post_timber': [[-0.1, -0.1, 0.1, 0.1]], 'forge_hearth': [[-0.8, -0.45, 0.8, 0.45], [0.8, -0.3, 1.32, 0.25]],
         'anvil_stump': [[-0.26, -0.26, 0.26, 0.26]], 'slack_tub': [[-0.32, -0.32, 0.32, 0.32]], 'stock_rack': [[-0.5, -0.25, 0.5, 0.25]],
         'coal_heap': [[-0.42, -0.36, 0.42, 0.36]], 'bench_oak': [[-0.6, -0.15, 0.6, 0.15]], 'tree_ridge_larch': [[-0.16, -0.16, 0.16, 0.16]],
         'tree_rowan': [[-0.15, -0.15, 0.15, 0.15]], 'boulder_granite': [[-0.42, -0.32, 0.5, 0.42]],
         'crypt_stone': [[-1.35, -1.05, 1.35, 1.05]], 'tree_dead_oak': [[-0.2, -0.2, 0.2, 0.2]]}
    return C.get(pid)

# Hollowdeep kit colliders (tile units about the prop's foot); kept apart from colliders() so kits don't collide in merges
HD_COL = {'en_hollow': [[-3.1, -3.0, 3.1, 3.0]], 'hd_crusher': [[-0.5, -0.45, 0.5, 0.45]], 'hd_vein_a': [[-0.42, -0.42, 0.42, 0.42]], 'hd_vein_b': [[-0.45, -0.42, 0.45, 0.42]], 'hd_vein_c': [[-0.42, -0.42, 0.42, 0.42]],
          'hd_vein_spent': [[-0.42, -0.42, 0.42, 0.42]], 'hd_cart': [[-0.55, -0.36, 0.55, 0.36]], 'hd_cart_tipped': [[-0.5, -0.4, 0.5, 0.45]],
          'hd_timber_set': [[-0.54, -0.09, -0.34, 0.09], [0.34, -0.09, 0.54, 0.09]], 'hd_timber_set_y': [[-0.09, -0.54, 0.09, -0.34], [-0.09, 0.34, 0.09, 0.54]],
          'hd_beam_fallen': [[-0.6, -0.45, 0.55, 0.4]], 'hd_pick_rack': [[-0.5, -0.12, 0.5, 0.3]], 'hd_ore_pile': [[-0.4, -0.35, 0.4, 0.35]],
          'hd_spoil': [[-0.45, -0.4, 0.45, 0.4]], 'hd_lantern': [[-0.1, -0.1, 0.1, 0.1]], 'hd_cage': [[-0.45, -0.45, 0.45, 0.45]],
          'hd_forge': [[-0.48, -0.48, 0.48, 0.48], [0.4, -0.45, 0.8, -0.1]], 'hd_crates': [[-0.45, -0.38, 0.48, 0.32]],
          'hd_stalagmites': [[-0.4, -0.35, 0.4, 0.35]], 'hd_crystals': [[-0.35, -0.3, 0.35, 0.3]], 'hd_winch': [[-0.7, -0.35, 0.7, 0.35]],
          'hd_support': [[-0.3, -0.3, 0.3, 0.3]]}

# Keep kit (keep-v1: Liar's Keep and Gilt Maw props) colliders, same convention
KP_COL = {'en_gilt': [[-2.9, -2.9, 2.9, 2.9]], 'en_keep': [[-2.8, -2.6, 2.8, 2.6]], 'gm_serpent_throne': [[-0.55, -0.55, 0.55, 0.55]], 'kp_gilt_mirror': [[-0.4, -0.15, 0.4, 0.15]], 'kp_mirror': [[-0.4, -0.15, 0.4, 0.15]], 'kp_masks': [[-0.42, -0.1, 0.42, 0.1]], 'kp_banner': [[-0.08, -0.08, 0.08, 0.08]],
          'kp_candelabra': [[-0.12, -0.12, 0.12, 0.12]], 'kp_throne': [[-0.8, -0.65, 0.8, 0.65]], 'kp_lever_off': [[-0.3, -0.2, 0.3, 0.2]],
          'kp_lever_on': [[-0.3, -0.2, 0.3, 0.2]], 'kp_statue': [[-0.38, -0.38, 0.38, 0.38]], 'kp_armour': [[-0.25, -0.25, 0.25, 0.25]],
          'kp_banquet': [[-0.8, -0.4, 0.8, 0.4]], 'kp_bookcase': [[-0.55, -0.12, 0.55, 0.16]], 'kp_pillar': [[-0.3, -0.3, 0.3, 0.3]],
          'kp_pillar_broken': [[-0.3, -0.3, 0.3, 0.3]], 'gm_hoard': [[-0.5, -0.45, 0.5, 0.45]], 'gm_counting': [[-0.82, -0.42, 0.82, 0.42]],
          'gm_vaultdoor': [[-0.95, -0.14, 0.95, 0.14]], 'gm_urn': [[-0.2, -0.2, 0.2, 0.2]], 'gm_brazier': [[-0.25, -0.25, 0.25, 0.25]],
          'gm_idol': [[-0.5, -0.5, 0.5, 0.5]], 'gm_pillar': [[-0.3, -0.3, 0.3, 0.3]], 'gm_chest_broken': [[-0.4, -0.3, 0.4, 0.3]],
          'kp_chess': [[-0.42, -0.42, 0.42, 0.42]], 'kp_chandelier_fallen': [[-0.45, -0.35, 0.45, 0.35]], 'kp_screen': [[-0.9, -0.22, 0.9, 0.22]],
          'gm_balance': [[-0.32, -0.32, 0.32, 0.32]], 'gm_serpent_statue': [[-0.4, -0.4, 0.4, 0.4]], 'gm_ingots': [[-0.5, -0.36, 0.5, 0.36]]}
# Crypt kit (crypt-v1: Sorrowstone props) colliders, same convention
SR_COL = {'en_sorrow': [[-3.0, -2.0, 3.0, 2.0]], 'sr_sarcophagus': [[-1.0, -0.5, 1.0, 0.5]], 'sr_sarcophagus_open': [[-1.0, -0.5, 1.0, 0.5]], 'sr_shrine_lit': [[-0.6, -0.36, 0.6, 0.36]],
          'sr_shrine_out': [[-0.6, -0.36, 0.6, 0.36]], 'sr_mourner': [[-0.4, -0.4, 0.4, 0.4]], 'sr_angel': [[-0.5, -0.4, 0.5, 0.4]],
          'sr_ossuary': [[-0.95, -0.36, 0.95, 0.06]], 'sr_skull_pyramid': [[-0.4, -0.4, 0.4, 0.4]], 'sr_pillar': [[-0.3, -0.3, 0.3, 0.3]],
          'sr_pillar_broken': [[-0.3, -0.3, 0.3, 0.3]], 'sr_bone_arch': [[-1.1, -0.2, -0.7, 0.2], [0.7, -0.2, 1.1, 0.2]], 'sr_throne': [[-0.9, -0.75, 0.9, 0.75]],
          'sr_brazier': [[-0.25, -0.25, 0.25, 0.25]], 'sr_coffin': [[-0.85, -0.3, 0.85, 0.3]], 'sr_urn': [[-0.2, -0.2, 0.2, 0.2]],
          'sr_tombstones': [[-0.6, -0.2, 0.6, 0.2]], 'sr_bier': [[-0.85, -0.4, 0.85, 0.4]], 'sr_ghostlamp': [[-0.12, -0.12, 0.12, 0.12]],
          'sr_funeral_bell': [[-0.65, -0.18, 0.65, 0.18]]}
# Tithe kit (tithe-v1: Wyrmhold props) colliders, same convention; a reduced-gore twin (_rg) collides like its gory piece
WH_COL = {'en_wyrm': [[-3.4, -2.7, 3.4, 2.7]], 'wh_heads_chain': [[-1.1, -0.12, -0.9, 0.12], [0.9, -0.12, 1.1, 0.12]], 'wh_head_spikes': [[-0.5, -0.22, 0.5, 0.22]],
          'wh_butcher': [[-0.8, -0.42, 0.8, 0.42]], 'wh_hooks': [[-1.1, -0.1, -0.9, 0.1], [0.9, -0.1, 1.1, 0.1]], 'wh_gibbet': [[-0.65, -0.25, -0.15, 0.25]],
          'wh_altar': [[-1.2, -0.85, 1.2, 0.85]], 'wh_cage_captive': [[-0.56, -0.56, 0.56, 0.56]], 'wh_cage_open': [[-0.56, -0.56, 0.56, 0.56]],
          'wh_chandelier': [[-0.3, -0.3, 0.3, 0.3]], 'wh_bell': [[-0.95, -0.25, 0.95, 0.25]], 'wh_banner': [[-0.2, -0.2, 0.2, 0.2]],
          'wh_brazier': [[-0.3, -0.3, 0.3, 0.3]], 'wh_pillar': [[-0.34, -0.34, 0.34, 0.34]], 'wh_pillar_broken': [[-0.34, -0.34, 0.34, 0.34]],
          'wh_tithe_bowl': [[-0.25, -0.25, 0.25, 0.25]], 'wh_rack': [[-0.6, -0.08, 0.6, 0.1]],
          'wh_obelisk': [[-0.36, -0.36, 0.36, 0.36]], 'wh_brand_forge': [[-0.52, -0.42, 0.52, 0.42]], 'wh_idol': [[-0.4, -0.4, 0.4, 0.4]], 'wh_cauldron': [[-0.42, -0.42, 0.42, 0.42]]}
WH_COL.update({k + '_rg': v for k, v in list(WH_COL.items())})
# Bell kit (bell-v1: Sunken Bell props) colliders, same convention
SB_COL = {'en_bell': [[-2.5, -2.7, 2.5, 2.7]], 'sb_pillar': [[-0.3, -0.3, 0.3, 0.3]], 'sb_pillar_broken': [[-0.3, -0.3, 0.3, 0.3]], 'sb_net': [[-0.9, -0.1, 0.9, 0.1]],
          'sb_barrel': [[-0.45, -0.35, 0.45, 0.45]], 'sb_barrel_tipped': [[-0.45, -0.4, 0.8, 0.3]], 'sb_anchor': [[-0.55, -0.4, 0.55, 0.4]],
          'sb_lantern': [[-0.14, -0.14, 0.14, 0.14]], 'sb_ribs': [[-0.8, -0.5, 0.8, 0.5]], 'sb_pew': [[-0.78, -0.25, 0.78, 0.2]],
          'sb_pew_broken': [[-0.78, -0.25, 0.78, 0.2]], 'sb_bell': [[-0.9, -0.5, 0.5, 0.5]], 'sb_altar': [[-0.75, -0.5, 0.75, 0.5]]}
# Camp kit (camp-v1: the camps in the wilds), same convention; bedrolls, the cold ring and the fallen tent are walked over
CP_COL = {'cp_tent_x': [[-1.2, -0.9, 1.2, 0.9]], 'cp_tent_y': [[-0.9, -1.2, 0.9, 1.2]], 'cp_leanto_x': [[-0.8, -1.1, 0.1, 1.1]], 'cp_leanto_y': [[-1.1, -0.8, 1.1, 0.1]],
          'cp_fire': [[-0.45, -0.45, 0.45, 0.45]], 'cp_cookpot': [[-0.3, -0.3, 0.3, 0.3]], 'cp_lookout': [[-0.65, -0.65, 0.65, 0.65]], 'cp_tent_hide': [[-0.95, -0.95, 0.95, 0.95]],
          'cp_hut_reed': [[-0.85, -0.85, 0.85, 0.85]], 'cp_totem': [[-0.2, -0.2, 0.2, 0.2]], 'cp_stakes_x': [[-1.0, -0.1, 1.0, 0.25]], 'cp_stakes_y': [[-0.1, -1.0, 0.25, 1.0]],
          'cp_dryrack': [[-1.05, -0.25, 1.05, 0.25]], 'cp_logseat': [[-0.75, -0.2, 0.75, 0.2]], 'cp_crate_broken': [[-0.36, -0.36, 0.36, 0.36]]}
CP_COL.update({'cr_cart_wreck_x': [[-0.9, -0.65, 0.9, 0.65]], 'cr_cart_wreck_y': [[-0.65, -0.9, 0.65, 0.9]]})
# Tree kit (trees-v1): only the trees that stand as props; each collides like the tree it is mixed with, so the map does not change
TR_COL = {'tree_ndead_a': [[-0.2, -0.2, 0.2, 0.2]], 'tree_ndead_b': [[-0.2, -0.2, 0.2, 0.2]], 'tree_noak_b': [[-0.16, -0.16, 0.16, 0.16]], 'tree_naspen_a': [[-0.12, -0.12, 0.12, 0.12]]}
KEEP_PREFIX = ('hd_', 'kp_', 'gm_', 'sr_', 'wh_', 'sb_', 'cp_', 'cr_', 'rk_')

def keep_connected(body, shadow):
    """drop shadow pixels that do not touch the object (stray shadow-catcher specks at canvas corners)"""
    keep = body.copy(); allow = body | shadow
    while True:
        p = np.pad(keep, 1); g = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | keep) & allow
        if (g == keep).all(): return shadow & keep
        keep = g

def reduce2x(im):
    a = np.asarray(im.convert('RGBA'), float) / 255.0; H, W = a.shape[0] // 2, a.shape[1] // 2; a = a[:H * 2, :W * 2]
    al = a[..., 3:4]; pre = a[..., :3] * al
    q = lambda x: x.reshape(H, 2, W, 2, -1).mean(axis=(1, 3))
    body = (a[..., 3] > 0.92).astype(float)[..., None]
    A = q(al); C = q(pre) / np.maximum(A, 1e-6); B = q(body)[..., 0]
    # body colour = average of the opaque sub-pixels only, so shadow never tints an object's edge
    Cb = q(a[..., :3] * body) / np.maximum(q(body), 1e-6)
    return np.where(B[..., None] >= 0.5, Cb, C), A[..., 0], B

def grade(rgb, kind):
    """toward the Saltmarsh kit: slightly lower contrast and saturation, a touch warmer in the lights"""
    m = rgb.mean(axis=-1, keepdims=True); rgb = m + (rgb - m) * 0.86
    rgb = 0.06 + rgb * 0.9; rgb[..., 0] *= 1.02; rgb[..., 2] *= 0.98
    return np.clip(rgb, 0, 1)

def pixelate(pid, im, kind):
    if kind in ('ground', 'mask'): return im, 0, 0
    rgb, A, B = reduce2x(im)
    if pid.startswith(('hk_', 'sk_')): rgb = np.clip(rgb * 1.25, 0, 1)   # home-v1 and street-v1: the models' dark wood, lifted to stand out on the ground
    elif not pid.startswith(('fw_', 'rk_')): rgb = grade(rgb, kind)   # furniture and the royal kit keep their true shades
    H, W = A.shape; out = np.zeros((H, W, 4), np.uint8)
    body = B >= 0.5
    # palette: adaptive per sprite (props 30 colours, walls 36, trees-v1 64: with fewer the trunk took the leaves' green), dither off for clean clusters
    src = Image.fromarray((rgb * 255).astype(np.uint8), 'RGB')
    pal = src.quantize(colors=36 if kind == 'wall' else 64 if pid.startswith('tree_n') else 30, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    q = np.asarray(pal)
    out[body, :3] = q[body]; out[body, 3] = 255
    if kind == 'decal': out[body, 3] = 185   # paint on the ground: see-through, so grass, road and snow show under it
    if kind in ('prop', 'tree', 'hang'):
        shadow = (~body) & (A > 0.12) & (kind != 'hang')   # hang: a light hung from the ceiling casts no ground shadow
        if pid.startswith(KEEP_PREFIX): shadow = keep_connected(body, shadow)
        out[shadow] = (22, 20, 28, 92)
        # 1 px outline outside the silhouette, darker than the neighbouring fill
        pad = np.pad(body, 1); nb = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        ring = nb & ~body
        if ring.any():
            qq = np.pad(q.astype(float) * body[..., None], ((1, 1), (1, 1), (0, 0))); cnt = np.pad(body.astype(float), 1)
            s = qq[:-2, 1:-1] + qq[2:, 1:-1] + qq[1:-1, :-2] + qq[1:-1, 2:]; c = cnt[:-2, 1:-1] + cnt[2:, 1:-1] + cnt[1:-1, :-2] + cnt[1:-1, 2:]
            avg = s / np.maximum(c, 1)[..., None]; dark = (avg * 0.38 + np.array([10, 8, 12])).clip(0, 255)
            out[ring, :3] = dark[ring]; out[ring, 3] = 235
    return Image.fromarray(out, 'RGBA'), 0, 0

def pack(sprites, page=1024, pad=2):
    """shelf packer: tallest first; returns {id: (page, x, y)}"""
    order = sorted(sprites, key=lambda k: (-sprites[k].height, k)); pos = {}; pg = 0; x = pad; y = pad; sh = 0
    for k in order:
        w, h = sprites[k].size
        if x + w + pad > page: x = pad; y += sh + pad; sh = 0
        if y + h + pad > page: pg += 1; x = pad; y = pad; sh = 0
        pos[k] = (pg, x, y); x += w + pad; sh = max(sh, h)
    return pos, pg + 1

# Ludo paint-overs that replace a Blender render. The Ludo image was made from that render (same canvas, possibly resized),
# so it is scaled back to the render's size and keeps its anchor.
_WB = os.path.join(ROOT, 'assets', 'art', 'envkit', 'world-v1', 'ludo', 'inputs', 'boxes.json')
OVERRIDES_WORLD = {pid: (f'world-v1/ludo/{pid}.webp', tuple(b)) for pid, b in (json.load(open(_WB)).items() if os.path.exists(_WB) else [])}
OVERRIDES = {'mining-v1': {'tree_ridge_larch': 'mining-v1/ludo/tree_ridge_larch.webp',
                          'tree_rowan': 'mining-v1/ludo/tree_rowan.webp'}, 'world-v1': OVERRIDES_WORLD}

def paint_over(render, path, box):
    """a Ludo paint-over of a crop of the render (box = x0, y0, x1, y1 in render px): the render's body is replaced by the
    painting scaled back into the box; the render's soft ground shadow is kept"""
    fp = os.path.join(ROOT, 'assets', 'art', 'envkit', path)
    if not os.path.exists(fp): return render
    a = np.asarray(render.convert('RGBA')).copy(); a[a[..., 3] > 235] = 0; base = Image.fromarray(a, 'RGBA')
    x0, y0, x1, y1 = box; lu = Image.open(fp).convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)
    base.alpha_composite(lu, (x0, y0)); return base

def r_mask(path, sprite, bb):
    """the R recolour mask of a sprite, same size and pivot: (255,0,0) on ore, (0,0,0) on the rest of the object, clear elsewhere
    (shadow and outline pixels are never masked). Antialiased edges go to the larger share (ARMOR_BIBLE.md: pure masks)."""
    a = np.asarray(Image.open(path).convert('RGBA'), float) / 255.0; H, W = a.shape[0] // 2, a.shape[1] // 2
    r = (a[:H * 2, :W * 2, 0] * a[:H * 2, :W * 2, 3]).reshape(H, 2, W, 2).mean(axis=(1, 3))[bb[1]:bb[3], bb[0]:bb[2]]
    s = np.asarray(sprite); body = s[..., 3] == 255; out = np.zeros(s.shape, np.uint8)
    out[body, 3] = 255; out[body & (r >= 0.5), 0] = 255
    return Image.fromarray(out, 'RGBA')

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--kit', default='mining-v1'); ap.add_argument('--raw', required=True)
    ap.add_argument('--merge', action='store_true', help='keep every shipped sprite of the kit exactly as it is and add (or replace) only the pieces found in --raw')
    ap.add_argument('--calibrate', default='', help='with --merge: a shipped piece also rendered into --raw; the new sprites get the per-channel gain that matches '
                    'its new render to the shipped one (another machine or Blender build), and the shipped piece is kept')
    a = ap.parse_args()
    meta = json.load(open(os.path.join(a.raw, 'raw.json'))); sprites, anchors, kinds, masks = {}, {}, {}, {}
    if a.merge:   # the shipped sprites, cut back out of the current atlas pixel for pixel (no second reduction)
        old = json.load(open(os.path.join(ROOT, 'assets', 'art', 'envkit', a.kit, 'manifest.json'))); pages = {}
        for pid, (cat, sx, sy, w, h, px, py) in old['sprites'].items():
            if pid in meta and pid != a.calibrate: continue
            if cat not in pages: pages[cat] = Image.open(os.path.join(ROOT, old['atlases'][cat])).convert('RGBA')
            sprites[pid] = pages[cat].crop((sx, sy, sx + w, sy + h)); anchors[pid] = (px, py); kinds[pid] = old['kinds'][pid]
        if old.get('masks'):
            for pid, mp in old['masks'].items():
                if pid not in meta: masks[pid] = Image.open(os.path.join(ROOT, mp)).convert('RGBA')
    for pid in sorted(meta):
        m = meta[pid]; im = Image.open(os.path.join(a.raw, pid + '.png'))
        ov = OVERRIDES.get(a.kit, {}).get(pid)
        if isinstance(ov, tuple): im = paint_over(im, *ov)
        elif ov and os.path.exists(os.path.join(ROOT, 'assets', 'art', 'envkit', ov)): im = Image.open(os.path.join(ROOT, 'assets', 'art', 'envkit', ov)).convert('RGBA').resize(im.size, Image.LANCZOS)
        img, _, _ = pixelate(pid, im, m['kind'])
        bb = img.getbbox()
        if not bb: print('empty', pid); continue
        if a.calibrate == pid: cal_new = img.crop(bb); continue
        sprites[pid] = img.crop(bb); anchors[pid] = (m['ax'] - bb[0], m['ay'] - bb[1]); kinds[pid] = m['kind']
        if m.get('mask'): masks[pid] = r_mask(os.path.join(a.raw, m['mask']), sprites[pid], bb)
    if a.calibrate:   # gain = shipped / new render of the same piece, over its opaque pixels; applied to every new sprite
        old_ref = sprites[a.calibrate]; ra, rb = np.asarray(old_ref, float), np.asarray(cal_new, float); ma, mb = ra[..., 3] > 200, rb[..., 3] > 200
        gain = ra[ma][:, :3].mean(0) / np.maximum(rb[mb][:, :3].mean(0), 1); print('calibration gain (R, G, B):', gain.round(3))
        for pid in meta:
            if pid in sprites and pid != a.calibrate:
                q = np.asarray(sprites[pid]).astype(float); q[..., :3] = (q[..., :3] * gain).clip(0, 255); sprites[pid] = Image.fromarray(q.round().astype(np.uint8), 'RGBA')
    cat0 = a.kit.split('-')[0]
    pos, pages = pack(sprites)
    out_dir = os.path.join(ROOT, 'assets', 'art', 'envkit', a.kit); os.makedirs(out_dir, exist_ok=True)
    atlases, spr, col = {}, {}, {}
    for p in range(pages):
        cat = f'{cat0}{p + 1 if p else ""}'; sheet = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
        used_h = 0
        for k, (pg, x, y) in pos.items():
            if pg == p: sheet.paste(sprites[k], (x, y)); used_h = max(used_h, y + sprites[k].height + 2)
        sheet = sheet.crop((0, 0, 1024, max(64, ((used_h + 63) // 64) * 64)))
        fn = os.path.join(out_dir, f'atlas_{cat}.png'); sheet.save(fn, optimize=True)
        buf = io.BytesIO(); sheet.save(buf, 'PNG', optimize=True); atlases[cat] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
        for k, (pg, x, y) in pos.items():
            if pg == p: spr[k] = [cat, x, y, sprites[k].width, sprites[k].height, anchors[k][0], anchors[k][1]]
    for k in spr:
        c = colliders(k) or HD_COL.get(k) or KP_COL.get(k) or SR_COL.get(k) or WH_COL.get(k) or SB_COL.get(k) or CP_COL.get(k) or TR_COL.get(k)
        if c: col[k] = c
    mask_uri = {}
    if masks:   # R recolour masks: one PNG per piece, same size and pivot as its sprite
        md = os.path.join(out_dir, 'masks'); os.makedirs(md, exist_ok=True)
        for k, im in sorted(masks.items()):
            im.save(os.path.join(md, f'{k}_r.png'), optimize=True); buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
            mask_uri[k] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    man = {'kit': a.kit, 'atlases': {c: f'assets/art/envkit/{a.kit}/atlas_{c}.png' for c in atlases}, 'sprites': spr, 'colliders': col,
           'kinds': kinds, **({'masks': {k: f'assets/art/envkit/{a.kit}/masks/{k}_r.png' for k in sorted(masks)}} if masks else {}), 'contract': 'ENV_SPR [atlas, sx, sy, w, h, pivotX, pivotY]; pivot = the game point (tile corner or prop foot) in sprite pixels'}
    json.dump(man, open(os.path.join(out_dir, 'manifest.json'), 'w', newline='\n'), indent=1, sort_keys=True)
    js = ('/* GENERATED by tools/envkit/kit_pack.py from assets/art/envkit/%s (do not edit by hand). Environment kit "%s":\n'
          '   %d sprites merged into the Saltmarsh kit tables (ENV_ATLAS / ENV_SPR / ENV_COL) before the atlas loader runs. */\n'
          'Object.assign(ENV_ATLAS, %s);\nObject.assign(ENV_SPR, %s);\nObject.assign(ENV_COL, %s);\n') % (
        a.kit, a.kit, len(spr), json.dumps(atlases), json.dumps(spr, separators=(',', ':')), json.dumps(col, separators=(',', ':')))
    if mask_uri:   # R recolour masks (same size and pivot as the ENV_SPR entry); red = recolourable ore
        js += ('/* ENV_MASK[id] = R recolour mask of the sprite (red = ore, tinted to a metal colour at runtime) */\n'
               'globalThis.ENV_MASK = Object.assign(globalThis.ENV_MASK || {}, %s);\n') % json.dumps(mask_uri)
    open(os.path.join(ROOT, 'src', 'envkit-art.js' if a.kit == 'mining-v1' else f'envkit-art-{cat0}.js'), 'w', newline='\n').write(js)   # one embed per kit
    # contact sheet for review (3x, labelled order = manifest order)
    ks = sorted(spr, key=lambda k: (kinds[k], k)); cw = 0; rows = []; row = []; x = 0
    for k in ks:
        w = sprites[k].width + 6
        if x + w > 900: rows.append(row); row = []; x = 0
        row.append(k); x += w
    rows.append(row); Hs = [max(sprites[k].height for k in r) + 6 for r in rows]
    cs = Image.new('RGBA', (900, sum(Hs)), (74, 92, 62, 255)); y = 0
    for r, h in zip(rows, Hs):
        x = 0
        for k in r: cs.alpha_composite(sprites[k], (x + 3, y + h - sprites[k].height - 3)); x += sprites[k].width + 6
        y += h
    cs.resize((cs.width * 2, cs.height * 2), Image.NEAREST).save(os.path.join(out_dir, 'contact_sheet.png'))
    print(f'{len(spr)} sprites, {pages} atlas page(s), embed {sum(len(v) for v in atlases.values()) // 1024} KB')

if __name__ == '__main__': main()
