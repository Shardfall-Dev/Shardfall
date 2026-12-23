"""Wild ground cover (kit wild-v1): small plants, stones and litter that lie on the ground outside, drawn into the ground cache.

    python3 tools/envkit/wild_decor.py --models work/wild-v1/models --out work/envkit/wild-v1/raw [--fetch]
    python3 tools/envkit/kit_pack.py --kit wild-v1 --raw work/envkit/wild-v1/raw

Needs bpy 5.3 (pip install bpy==5.3.0). --fetch downloads the Poly Haven models (CC0 1.0, only the ones listed in FAMILIES) into --models.
Every sprite is rendered in the game's camera (yaw 45, elevation 30, one metre = 45.25 px) at 4x, reduced, toned to its family's colour so it
stays quieter than creatures and items, and given a soft contact shadow. Flax, sticks and puddles are built here from code.
Which family goes where is in src/envkit-world.js (WD_SET). Sources and licences: docs/art/ENVKIT_WILDS_V1.md
"""
import argparse, json, math, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter

PPM = 45.254834; SS = 4; ELEV = math.radians(30)
# family: (source, objects, scale, mean colour or None, how much of the model's own colour differences stay, variants)
FAMILIES = {
    'tuft':   ('grass_medium_02', 'abc', 2.7, (98, 124, 58), .8),
    'tall':   ('grass_medium_02', 'de', 1.9, (94, 116, 58), .8),
    'weed':   ('celandine_01', 'abcde', 1.8, (80, 116, 52), .8),
    'yellow': ('flower_ursinia', 'bcde', 2.0, None, .9),
    'white':  ('flower_empodium', 'abcde', 1.7, None, .9),
    'dande':  ('dandelion_01', 'abcd', 2.0, None, .9),
    'fern':   ('fern_02', 'abcd', .8, (70, 112, 48), .8),
    'nettle': ('nettle_plant', ('medium_a', 'medium_b', 'small_a'), 2.4, (62, 90, 48), .8),
    'stone':  ('namaqualand_stones_01', 'abcd', 2.5, (132, 126, 112), .6),
    'shell':  ('lambis_shell', ('',), 1.1, (190, 168, 140), .7),
    'stick':  ('dry_branches_medium_01', 'bc', .42, (86, 68, 48), .7),
    'dry':    ('grass_medium_02', 'abc', 2.4, (150, 130, 82), .5),
    'reed':   ('grass_medium_02', 'cde', 2.0, (124, 118, 66), .6),
    'flax':   (None, 'abcd', .88, None, 1.0),
    'puddle': (None, 'abcd', 1.0, None, 1.0),
}

THIN = ('tuft', 'tall', 'dry', 'reed', 'weed', 'yellow', 'white', 'dande', 'nettle', 'flax')


def get(url):
    return subprocess.run(['curl', '-sSfL', '-A', 'generic-client', '-m', '300', url], capture_output=True, check=True).stdout


def fetch(root):
    for a in sorted({f[0] for f in FAMILIES.values() if f[0]}):
        d = os.path.join(root, a); os.makedirs(d, exist_ok=True)
        g = json.loads(get('https://api.polyhaven.com/files/' + a))['blend']['1k']['blend']
        open(os.path.join(d, a + '.blend'), 'wb').write(get(g['url']))
        for rel, v in g.get('include', {}).items():
            p = os.path.join(d, rel); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(get(v['url']))
        print('fetched', a)


def pick(objs, asset, key):
    for n in (f'{asset}_{key}_LOD1', f'{asset}_{key}_LOD0', f'{asset}_{key}', asset):
        if key and n == asset: continue
        if n in objs: return objs[n]
    raise SystemExit(f'no object {key} in {asset}: {sorted(objs)[:20]}')


def scene_setup(bpy, samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .6, .7, 1); bg.inputs[1].default_value = .9
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2; sun.data.color = (1, .95, .86); sun.data.angle = .3
    sun.rotation_euler = (math.radians(48), 0, math.radians(-20)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam
    # game axes map to Blender as (x, y, z) -> (x, -y, z): the camera looks from (+x, -y) down at 30 degrees
    cam.rotation_euler = (math.radians(90) - ELEV, 0, math.radians(45))
    return sc, cam


def frame(sc, cam, size_px, anchor_y):
    """a square canvas of size_px (1x); the world origin lands at (size/2, anchor_y)"""
    from mathutils import Vector
    sc.render.resolution_x = sc.render.resolution_y = size_px * SS; cam.data.ortho_scale = size_px / PPM
    fwd = cam.rotation_euler.to_matrix() @ Vector((0, 0, -1)); up = cam.rotation_euler.to_matrix() @ Vector((0, 1, 0))
    cam.location = -fwd * 10 + up * ((anchor_y - size_px / 2) / PPM)


def flax(bpy, rng):
    """a clump of flax: thin stems with blue flowers"""
    from mathutils import Vector
    def mat(name, rgb):
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*[(c / 255) ** 2.2 for c in rgb], 1); b.inputs['Roughness'].default_value = .8
        return m
    stem, leaf, bloom = mat('stem', (104, 140, 56)), mat('leaf', (148, 170, 78)), mat('bloom', (108, 136, 214))
    out = []
    for i in range(46):
        x, y = rng.gauss(0, .11), rng.gauss(0, .11); h = rng.uniform(.2, .34); lean = Vector((rng.gauss(0, .045), rng.gauss(0, .045), h))
        cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .008
        sp = cu.splines.new('POLY'); sp.points.add(2)
        base = Vector((x, y, 0))
        for k, t in enumerate((0, .55, 1)):
            p = base + Vector((lean.x * t * t, lean.y * t * t, lean.z * t)); sp.points[k].co = (*p, 1)
        o = bpy.data.objects.new('s', cu); o.data.materials.append(stem if i % 3 else leaf); bpy.context.scene.collection.objects.link(o); out.append(o)
        if i % 2 == 0:
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=.02, location=base + lean)
            b = bpy.context.object; b.scale.z = .6; b.data.materials.append(bloom); out.append(b)
    return out


def puddle(rng, size=34):
    """standing water in the marsh: a flat dark pool with a pale rim on its far side, painted directly (screen space)"""
    W, H = size * SS, size * SS // 2 + 4 * SS
    yy, xx = np.mgrid[0:H, 0:W].astype(float); cx, cy = W / 2, H / 2
    a = np.arctan2((yy - cy) * 2, xx - cx); wob = 1 + .18 * np.sin(a * 3 + rng.uniform(0, 6)) + .1 * np.sin(a * 5 + rng.uniform(0, 6))
    rx, ry = W * .36 * rng.uniform(.8, 1.05), H * .3 * rng.uniform(.8, 1.05)
    d = np.hypot((xx - cx) / rx, (yy - cy) / ry) / wob
    o = np.zeros((H, W, 4), float)
    mud = (d < 1.28) & (d >= 1); o[mud] = (40, 36, 26, 110)
    w = d < 1; t = np.clip((yy - cy) / ry * .5 + .5, 0, 1)
    o[w, :3] = (np.array((62, 82, 84)) * (1 - t[w, None]) + np.array((28, 42, 40)) * t[w, None]); o[w, 3] = 215
    glint = w & (np.abs((yy - cy) / ry + .34) < .06) & (np.abs((xx - cx) / rx - .12) < .3); o[glint] = (150, 172, 170, 220)
    return Image.fromarray(o.astype(np.uint8), 'RGBA').resize((W // SS, H // SS), Image.BOX), (size // 2, H // SS // 2)


def finish(im, ax, ay, tone, sat, shadow):
    """reduce 4x, tone to the family colour, hard-edged body plus a soft contact shadow; returns the trimmed sprite and its pivot"""
    a = np.asarray(im, float) / 255; h, w = a.shape[0] // SS, a.shape[1] // SS
    q = lambda x: x.reshape(h, SS, w, SS, -1).mean((1, 3))
    A = q(a[..., 3:4])[..., 0]; C = q(a[..., :3] * a[..., 3:4]) / np.maximum(A[..., None], 1e-6) * 255
    thin = shadow == 'thin'
    body = A > (.16 if thin else .34)   # blades and petals are thinner than a pixel: keep them, a little see-through
    if not body.any(): return None
    m = C[body].mean(0)
    if tone is not None:
        t = np.array(tone, float); C = t + (C - m) * sat * min(1.1, t.mean() / max(1, m.mean()))
    else:
        g = C.mean(-1, keepdims=True); C = g + (C - g) * sat
    out = np.zeros((h, w, 4), np.uint8)
    if shadow:
        s = Image.fromarray((body * 255).astype(np.uint8)).transform((w, h), Image.AFFINE, (1, .6, -.6 * ay - 1, 0, 2.2, -1.2 * ay - 1))
        s = np.asarray(s.filter(ImageFilter.GaussianBlur(1.0)), float) / 255
        out[..., :3] = (16, 18, 10); out[..., 3] = (s * 80).astype(np.uint8)
    out[body, :3] = np.clip(C[body], 0, 255).astype(np.uint8); out[body, 3] = np.clip(A[body] * (2.6 if thin else 3) * 255, 0, 255).astype(np.uint8)
    res = Image.fromarray(out, 'RGBA'); bb = res.getbbox()
    return res.crop(bb), (ax - bb[0], ay - bb[1])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--models', default='work/wild-v1/models'); ap.add_argument('--out', required=True)
    ap.add_argument('--fetch', action='store_true'); ap.add_argument('--samples', type=int, default=24); args = ap.parse_args()
    if args.fetch: fetch(args.models)
    import bpy
    os.makedirs(args.out, exist_ok=True); meta = {}; tmp = os.path.join(args.out, '_render.png'); size = 48; anchor = 34

    def save(pid, img, pivot):
        img.save(os.path.join(args.out, pid + '.png')); meta[pid] = {'w': img.width, 'h': img.height, 'ax': pivot[0], 'ay': pivot[1], 'kind': 'ground'}

    for fam, (asset, keys, scale, tone, sat) in FAMILIES.items():
        for i, key in enumerate(keys):
            rng = random.Random(f'{fam}{i}'); pid = f'wd_{fam}_{i + 1}'
            if fam == 'puddle': save(pid, *puddle(rng)); continue
            bpy.ops.wm.read_factory_settings(use_empty=True)
            sc, cam = scene_setup(bpy, args.samples); frame(sc, cam, size, anchor)
            if asset:
                path = os.path.abspath(os.path.join(args.models, asset, asset + '.blend'))
                with bpy.data.libraries.load(path) as (src, dst): dst.objects = src.objects
                o = pick({o.name: o for o in dst.objects if o and o.type == 'MESH'}, asset, key)
                sc.collection.objects.link(o); o.parent = None; o.location = (0, 0, 0); o.scale = (scale,) * 3
                o.rotation_mode = 'XYZ'; o.rotation_euler.z = rng.uniform(0, 6.28) if fam != 'stick' else rng.uniform(0, 3.14)
                bpy.context.view_layer.update()
                pts = [o.matrix_world @ v.co for v in o.data.vertices]
                lo = min(p.z for p in pts); cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2; cy = (min(p.y for p in pts) + max(p.y for p in pts)) / 2
                o.location = (-cx, -cy, -lo)
            else:
                for o in flax(bpy, rng): o.location = o.location * scale; o.scale = o.scale * scale
            sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
            r = finish(Image.open(tmp).convert('RGBA'), size // 2, anchor, tone, sat, False if fam in ('stick', 'shell') else 'thin' if fam in THIN else True)
            if r: save(pid, *r); print(pid, r[0].size)
    os.remove(tmp)
    json.dump(meta, open(os.path.join(args.out, 'raw.json'), 'w'), indent=1, sort_keys=True); print('pieces:', len(meta))


if __name__ == '__main__': main()
