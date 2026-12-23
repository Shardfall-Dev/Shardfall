"""Ground, floor, wall and roof textures v2 (owner's pick, 2026-12-23): photo-scanned CC0 textures and one generated floor.

    python3 tools/envkit/textures_v2.py --src work/textures-v2 [--fetch]

--fetch downloads the source maps (Poly Haven and ambientCG, both CC0 1.0) into --src; without it the maps must be there.
Writes assets/art/envkit/textures-v2/<name>.webp: seamless 512 px squares, already lit, evened out and in the game's colours.
  tile_*  ground, 4 m across: tools/envkit/world_ground.py cuts them into ground_w<name>_q<i><j>
  tex_*   walls and roofs, 2 m across: kit_blender.py (granite, slate) and tools/abeerdoom/buildings_v1.py (abgrey)
  dun_*   the six dungeons (floor 4 m, wall 2 m, and the wall's height as dun_<d>_wall_h): tools/envkit/dungeon_kit.py
Sources, licences and the rebuild commands: docs/art/ENVKIT_TEXTURES_V2.md
"""
import argparse, hashlib, io, json, os, subprocess, zipfile
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'art', 'envkit', 'textures-v2')
N = 512
# name: (site, asset, copies across the square, mean colour, contrast)
# ground contrast = the largest spread of brightness allowed; wall and roof contrast = the least (joints must survive the shrink to game size)
SRC = {
    'tile_meadow': ('polyhaven', 'leafy_grass', 2, (66, 86, 48), 15),
    'tile_dirt': ('polyhaven', 'brown_mud_rocks_01', 2, (98, 79, 60), 17),
    'tile_road': ('polyhaven', 'cobblestone_01', 2, (112, 107, 97), 22),
    'tile_flag': ('materialmaker', 'flagstone', 1, (108, 103, 94), 19),
    'tex_granite': ('ambientcg', 'Bricks109A', 1, (128, 127, 122), 27),
    'tex_slate': ('polyhaven', 'grey_roof_tiles_02', 1, (84, 92, 98), 21),
}
# the wilds: quiet ground, low in contrast, so creatures and things on the ground stand out on it
SRC.update({
    'tile_forest': ('polyhaven', 'forest_leaves_02', 2, (76, 72, 46), 13, .75), 'tile_marsh': ('polyhaven', 'brown_mud_leaves_01', 2, (68, 70, 48), 13, .8),
    'tile_sand': ('polyhaven', 'coast_sand_01', 1, (170, 148, 108), 10), 'tile_rock': ('polyhaven', 'rock_ground', 2, (104, 99, 89), 15),
    'tile_cave': ('polyhaven', 'rock_ground', 2, (70, 64, 57), 13), 'tile_heath': ('polyhaven', 'leafy_grass', 2, (90, 94, 50), 16),
    'tile_field': ('polyhaven', 'farm_soil', 2, (100, 76, 54), 13),
})
# dungeons: dark, and low in contrast on the floor so creatures, traps, levers and loot stand out on it
SRC.update({
    'dun_bell_floor': ('polyhaven', 'large_grey_tiles', 1, (56, 66, 60), 11), 'dun_bell_wall': ('polyhaven', 'mossy_stone_wall', 1, (90, 100, 88), 19, .85),
    'dun_keep_floor': ('polyhaven', 'floor_tiles_06', 1, (58, 53, 58), 9), 'dun_keep_wall': ('polyhaven', 'medieval_blocks_03', 1, (108, 100, 106), 24),
    'dun_hollow_floor': ('polyhaven', 'rock_ground_02', 1, (60, 57, 53), 11), 'dun_hollow_wall': ('polyhaven', 'rock_wall_10', 1, (100, 92, 82), 27),
    'dun_gilt_floor': ('polyhaven', 'floor_tiles_02', 1, (76, 63, 44), 11), 'dun_gilt_wall': ('polyhaven', 'old_sandstone_02', 1, (132, 104, 64), 24),
    'dun_sorrow_floor': ('polyhaven', 'large_floor_tiles_02', 1, (64, 70, 80), 11), 'dun_sorrow_wall': ('polyhaven', 'white_sandstone_blocks_02', 1, (118, 124, 134), 24),
    'dun_wyrm_floor': ('polyhaven', 'slab_tiles', 2, (58, 48, 48), 11, .35), 'dun_wyrm_wall': ('polyhaven', 'medieval_blocks_02', 1, (94, 74, 71), 22, .3),
})

def get(url):
    return subprocess.run(['curl', '-sSfL', '-m', '90', url], capture_output=True, check=True).stdout

def fetch(src):
    os.makedirs(src, exist_ok=True)
    for site, asset, *_ in SRC.values():
        if site == 'polyhaven':
            files = json.loads(get('https://api.polyhaven.com/files/' + asset))
            for k, key in (('c', 'Diffuse'), ('h', 'Displacement'), ('ao', 'AO')):
                if key in files: open(os.path.join(src, f'{asset}_{k}.jpg'), 'wb').write(get(files[key]['1k']['jpg']['url']))
        elif site == 'ambientcg':
            z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip')))
            for n in z.namelist():
                for k, end in (('c', '_Color.jpg'), ('h', '_Displacement.jpg'), ('ao', '_AmbientOcclusion.jpg')):
                    if n.endswith(end): open(os.path.join(src, f'{asset}_{k}.jpg'), 'wb').write(z.read(n))

def shade(c, h, ao, slope):
    """light from the texture's top left, plus the scan's own occlusion"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * slope; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * slope
    k = (1 + .5 * (dx + dy)) / np.sqrt(1 + .5 * (dx * dx + dy * dy))
    return np.clip(c * np.clip(k, .5, 1.4)[..., None] * ao[..., None], 0, 255)

def load(src, site, asset, copies, slope):
    if site == 'materialmaker':
        im = lambda k: Image.open(os.path.join(OUT, 'inputs', f'{asset}_{k}.png'))
        h = np.asarray(im('height')).astype(np.float32); h = (h if h.ndim == 2 else h[..., 0]); h = h / (65535 if h.max() > 300 else 255)
        return shade(np.asarray(im('albedo').convert('RGB')).astype(np.float32), h, .62 + .38 * np.clip(h * 1.6, 0, 1), 4 * slope)
    s = N // copies
    im = lambda k, mode: np.asarray(Image.open(os.path.join(src, f'{asset}_{k}.jpg')).convert(mode).resize((s, s), Image.LANCZOS)).astype(np.float32)
    h = im('h', 'L') / 255; h = (h - h.min()) / max(1e-3, np.ptp(h))
    ao = im('ao', 'L') / 255 if os.path.exists(os.path.join(src, f'{asset}_ao.jpg')) else np.ones_like(h)
    return np.tile(shade(im('c', 'RGB'), h, .4 + .6 * ao, 3 * slope), (copies, copies, 1))

def even(t):
    """take out the broad light and dark patches, so the repeat does not show"""
    k = np.fft.fftfreq(N) * N; r = np.hypot(k[:, None], k[None])
    low = np.real(np.fft.ifft2(np.fft.fft2(t.mean(-1)) * np.exp(-(r / 3.) ** 2)))
    return t * (t.mean() / np.maximum(low, 1) * .75 + .25)[..., None]

def make(src, name):
    site, asset, copies, tone, contrast, *sat = SRC[name]; ground = name.startswith('tile_') or name.endswith('_floor'); tone = np.array(tone, float)
    t = load(src, site, asset, copies, 1. if ground else .6)
    if not ground: m = t.mean((0, 1)); t = np.clip(m + (t - m) * max(1, contrast / (t.mean(-1).std() * 110 / m.mean())), 0, 255)
    if sat: g = t.mean(-1, keepdims=True); t = g + (t - g) * sat[0]   # keep only this share of the colour differences
    t = even(t); t = t * (tone / t.mean((0, 1)))
    if name == 'tile_field': v = np.arange(N) / N * 8 * 2 * np.pi; t = t * (1 + .17 * np.sin(v) + .07 * np.cos(2 * v))[:, None, None]   # furrows, two a tile, along the game's x
    if ground: m = t.mean((0, 1)); t = m + (t - m) * min(1.15, contrast / t.mean(-1).std())
    return Image.fromarray(np.clip(t, 0, 255).astype(np.uint8))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--src', required=True); ap.add_argument('--fetch', action='store_true'); ap.add_argument('--only', default='', help='name prefix, e.g. dun_bell'); a = ap.parse_args()
    if a.fetch: fetch(a.src)
    for name in SRC:
        if a.only and not name.startswith(a.only): continue
        if name.endswith('_wall'):   # its height, for the joints and the broken top edge
            h = np.asarray(Image.open(os.path.join(a.src, SRC[name][1] + '_h.jpg')).convert('L').resize((256, 256), Image.LANCZOS)).astype(float)
            lo, hi = np.percentile(h, (2, 98)); Image.fromarray((np.clip((h - lo) / max(1, hi - lo), 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, name + '_h.webp'), quality=85)
        p = os.path.join(OUT, name + '.webp'); make(a.src, name).save(p, quality=95, method=6)
        print(name, os.path.getsize(p) // 1024, 'KB', hashlib.sha256(open(p, 'rb').read()).hexdigest()[:12])
