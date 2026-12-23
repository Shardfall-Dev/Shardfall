"""Shardfall tree kit (trees-v1): more tree shapes for every wild and town, beside the world kit's trees. The meshes come from
ez-tree (tools/envkit/eztree, MIT); bark and leaves are ours: a procedural bark and leaf cards drawn by leaf_cards() below. Rendered
with the game camera by tools/envkit/kit_blender.py (same scene, light, scale and pixel treatment as the other kits). No Ludo.

    cp tools/envkit/eztree/package.json work/eztree/ && npm install --prefix work/eztree --ignore-scripts
    node tools/envkit/eztree/gen.mjs work/eztree work/envkit/trees-v1/mesh
    python3 tools/envkit/trees_blender.py --cards work/envkit/trees-v1/mesh                              # needs Pillow, not Blender
    work/bpyenv/bin/python tools/envkit/trees_blender.py --out work/envkit/trees-v1/raw --samples 32     # meshes and cards are read from ../mesh
    python3 tools/envkit/kit_pack.py --kit trees-v1 --raw work/envkit/trees-v1/raw
"""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# leaf card -> (kind, seed, colours)
CARDS = {'oak': ('broad', 1, '#456f36 #5d9348 #7bb757 #8ac360'), 'ash': ('broad', 2, '#3c6a37 #549145 #70b852 #82c859'), 'gold': ('broad', 3, '#a8642a #c8862e #b87430 #d09438'),
         'aspen': ('broad', 6, '#64803c #82a04a #9ab456 #aebf62'), 'spruce': ('needle', 4, '#345b3f #467750 #5b9665 #6da870'), 'fir': ('needle', 7, '#3d6138 #54803f #6a9a4c #7cac58'),
         'bog': ('broad', 5, '#46543a #5a6a42 #6c7a48 #7c8650'), 'willow': ('narrow', 8, '#5c7440 #748e4c #8ca458 #9cb064')}
#   id: (height in metres, bark, leaf card or None, room left of the trunk in px)
TREES = {'tree_nspruce_a': (4.7, '#7a5c42', 'spruce', 80), 'tree_nspruce_b': (4.2, '#7a5c42', 'fir', 80), 'tree_nspruce_c': (5.0, '#7a5c42', 'spruce', 90),
         'tree_nspruce_d': (4.9, '#74583f', 'spruce', 70), 'tree_nspruce_e': (3.3, '#74583f', 'fir', 80),
         'tree_noak_a': (4.1, '#7d6b55', 'oak', 100), 'tree_noak_b': (3.7, '#7d6b55', 'oak', 100), 'tree_noak_c': (4.3, '#75644f', 'ash', 110),
         'tree_nash_a': (4.4, '#8a8177', 'ash', 100), 'tree_nash_b': (4.0, '#8a8177', 'oak', 100),
         'tree_naspen_a': (4.2, '#d0ccc0', 'gold', 70), 'tree_naspen_b': (4.4, '#d0ccc0', 'aspen', 70), 'tree_naspen_c': (3.7, '#d0ccc0', 'gold', 70),
         'tree_nbog_a': (4.0, '#5a5046', 'bog', 100), 'tree_nbog_b': (3.6, '#5a5046', 'bog', 100), 'tree_nwillow_a': (3.9, '#6e604c', 'willow', 120),
         'tree_ndead_a': (3.6, '#857c72', None, 90), 'tree_ndead_b': (3.6, '#786c60', None, 90)}

def leaf_cards(out):
    from PIL import Image, ImageDraw
    S = 512; os.makedirs(out, exist_ok=True)
    for name, (kind, seed, cols) in CARDS.items():
        r = random.Random(seed); cols = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,) for c in cols.split()]
        im = Image.new('RGBA', (S, S), cols[0][:3] + (0,)); d = ImageDraw.Draw(im)
        d.line([(S / 2, S), (S / 2, 20 if kind == 'needle' else 60)], fill=(104, 80, 58, 255), width=12 if kind == 'needle' else 8)
        if kind == 'needle':
            for y in range(S - 6, 20, -9):
                for s in (-1, 1):
                    n = r.uniform(120, 190) * min(1, .35 + y / S); d.line([(S / 2, y), (S / 2 + s * n, y - n * .55)], fill=r.choice(cols), width=11)
        else:
            for x, y in [(r.uniform(70, S - 70), r.uniform(50, S - 90)) for _ in range(34 if kind == 'broad' else 46)]:
                a = math.atan2(y - S, x - S / 2) + r.uniform(-.7, .7); n = r.uniform(50, 74) * (1 if kind == 'broad' else 1.35); w = n * (.42 if kind == 'broad' else .17); c = r.choice(cols)
                side = lambda k, ts: [(x + math.cos(a) * n * t + math.cos(a + 1.57) * w * k * math.sin(math.pi * (t + .5)), y + math.sin(a) * n * t + math.sin(a + 1.57) * w * k * math.sin(math.pi * (t + .5))) for t in ts]
                d.polygon(side(1, [-.5, -.25, 0, .25, .5]) + side(-1, [.5, .25, 0, -.25, -.5]), fill=c)
        im.save(os.path.join(out, f'leaf_{name}.png'))

def kit_trees_v1(src):
    import kit_blender as KB
    bpy = KB.bpy
    def mesh(name, v, i, uv, mat, col, k):   # ez-tree is y-up, Blender z-up
        me = bpy.data.meshes.new(name); me.from_pydata([(v[a] * k, -v[a + 2] * k, v[a + 1] * k) for a in range(0, len(v), 3)], [], [tuple(i[a:a + 3]) for a in range(0, len(i), 3)])
        if uv:
            L = me.uv_layers.new()
            for lp in me.loops: L.data[lp.index].uv = (uv[lp.vertex_index * 2], uv[lp.vertex_index * 2 + 1])
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.color = col; me.materials.append(mat)
        for p in me.polygons: p.use_smooth = True
    def leaf_mat(png):
        m = bpy.data.materials.new('leaf'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(png)
        nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .9; return m
    def tree(pid):
        h, bark, card, _ = TREES[pid]; d = json.load(open(os.path.join(src, pid + '.json'))); bpy.context.scene.cycles.transparent_max_bounces = 24
        k = h / max(d['bv'][1::3] + d['lv'][1::3]); mesh('bark', d['bv'], d['bi'], None, KB.mat_color('bark', noise=.7), KB.hexcol(bark), k)
        if card: mesh('leaves', d['lv'], d['li'], d['lu'], leaf_mat(os.path.join(src, f'leaf_{card}.png')), (1, 1, 1, 1), k)
    return {pid: ((lambda pid=pid: tree(pid)), left + 230, int(h * 39.19) + 116, left, int(h * 39.19) + 70, 'tree') for pid, (h, _, _, left) in TREES.items()}   # room on the right for the cast shadow, above for boughs that lean away

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if argv[:1] == ['--cards']: leaf_cards(argv[1]); sys.exit()
    import kit_blender as KB
    src = os.path.abspath(os.path.join(argv[argv.index('--out') + 1], '..', 'mesh')); KB.KITS['trees-v1'] = lambda: kit_trees_v1(src)
    KB.main(['--kit', 'trees-v1'] + argv)
