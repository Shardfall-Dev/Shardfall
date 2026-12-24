"""Shardfall home kit (home-v1): wooden furniture for the homes and inns (src/homefurnish.js). The meshes are from the Fantasy Props
MegaKit by Quaternius (CC0 1.0, https://quaternius.com); the models used here are in assets/art/envkit/home-v1/models with their
textures at 512 px (LICENSE.txt beside them). Rendered with the game camera by tools/envkit/kit_blender.py, the same scene, light,
scale and pixel treatment as the other kits. No Ludo.

    python tools/envkit/home_blender.py --out work/envkit/home-v1/raw --samples 48          # a Python with bpy, or blender -b -P ... --
    python3 tools/envkit/kit_pack.py --kit home-v1 --raw work/envkit/home-v1/raw

A piece's id ends in the wall it backs onto: _n stands against the north wall and faces south, _w against the west wall and faces east.
A chair's id ends in the way it faces. Tables and benches end in the axis they lie along.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_blender as KB
from mathutils import Matrix, Vector
bpy = KB.bpy
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'art', 'envkit', 'home-v1', 'models')
BOOKS = [(5, 1.3, 1.0), (1.1, 2.2, 4.2), (1.5, 3.4, 1.6), (4.6, 3.2, 1.2), (3.2, 1.4, 3.4)]   # the kit's books are all one grey: red, blue, green, ochre, purple covers


def box(obs):   # over the meshes with a material: the importer's bone markers have none
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    q = [o.matrix_world @ v.co for o in obs if o.type == 'MESH' and o.material_slots for v in o.evaluated_get(dg).data.vertices]
    return Vector([min(p[i] for p in q) for i in range(3)]), Vector([max(p[i] for p in q) for i in range(3)])


def tint(obs, col, top=(1, 1, 1)):
    for o in obs:
        if o.type != 'MESH': continue
        for sl in o.material_slots:
            m = sl.material = sl.material.copy(); nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); ln = b.inputs['Base Color'].links
            if not ln: continue
            v = nt.nodes.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = col
            c = nt.nodes.new('ShaderNodeVectorMath'); c.operation = 'MINIMUM'; c.inputs[1].default_value = top
            nt.links.new(ln[0].from_socket, v.inputs[0]); nt.links.new(v.outputs[0], c.inputs[0]); nt.links.new(c.outputs[0], b.inputs['Base Color'])


class Piece:
    """models put down in the piece's own frame (metres, its foot at the origin, facing south), then turned as one"""
    def __init__(s): s.all = []; s.nb = 0

    def put(s, model, x=0, y=0, z=0, rz=0, k=1, rx=0):
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, model + '.gltf')); new = [o for o in bpy.data.objects if o not in old]
        if rx:   # laid down first, then set on its lowest point
            for o in new:
                if o.parent is None: o.matrix_world = Matrix.Rotation(math.radians(rx), 4, 'X') @ o.matrix_world
        a, b = box(new); M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Scale(k, 4) @ Matrix.Translation((-(a.x + b.x) / 2, -(a.y + b.y) / 2, -a.z))
        for o in new:
            if o.parent is None: o.matrix_world = M @ o.matrix_world
        s.all += new
        if model.startswith('Coin'): tint(new, (6, 5.2, 1.6), (.85, .68, .16))
        if model.startswith('Book') and model not in ('Bookcase_2', 'BookStand'): tint(new, BOOKS[s.nb % len(BOOKS)], (.75, .7, .6)); s.nb += 1
        a, b = box(new); s.new = new; return b - a

    def turn(s, rz):
        bpy.context.view_layer.update(); R = Matrix.Rotation(math.radians(rz), 4, 'Z')
        for o in s.all:
            if o.parent is None: o.matrix_world = R @ o.matrix_world


def case(p, G):   # the bookcase filled from a list of small things, shelf by shelf
    p.put('Bookcase_2', k=.8); sc = bpy.context.scene; dg = bpy.context.evaluated_depsgraph_get(); z = 1.95; shelves = []
    while z > .3:   # where the shelves are: look straight down through the case
        hit, loc, nor, *_ = sc.ray_cast(dg, Vector((0, -.05, z)), Vector((0, 0, -1)))
        if not hit or loc.z < .3: break
        if nor.z > .9 and loc.z < 1.75: shelves.append(loc.z)
        z = loc.z - .06
    c = 0
    for z in shelves:
        x = -.42
        for _ in range(5):
            m = G[c % len(G)]; w = p.put(m, 0, 30, 0, 0, SMALL.get(m, .72)).x; c += 1
            if x + w > .43:
                for o in p.new: p.all.remove(o); bpy.data.objects.remove(o)
                continue
            for o in p.new:
                if o.parent is None: o.matrix_world = Matrix.Translation((x + w / 2, -30.02, z)) @ o.matrix_world
            x += w + .03


SMALL = {'Vase_2': .3, 'Vase_4': .42, 'Pot_1': .42, 'Mug': 1, 'Potion_4': .8, 'SmallBottles_1': .8, 'Bottle_1': .9, 'Bag': .4, 'Pouch_Large': .6, 'Chalice': 1}
def bookcase(p): case(p, ['BookGroup_Medium_1', 'BookGroup_Medium_2', 'BookGroup_Small_1', 'Potion_1', 'BookGroup_Medium_3', 'BookGroup_Small_2', 'Potion_2', 'BookGroup_Small_3', 'Scroll_1', 'Book_Stack_2'])
def case_potions(p): case(p, ['Potion_1', 'Potion_2', 'Potion_4', 'SmallBottles_1', 'Potion_2', 'Potion_1', 'BookGroup_Small_1'])
def case_goods(p): case(p, ['Pot_1', 'Mug', 'Vase_4', 'Bag', 'Bottle_1', 'Mug', 'Vase_2', 'Pouch_Large'])
def case_scrolls(p): case(p, ['Scroll_1', 'Scroll_2', 'Scroll_1', 'BookGroup_Small_2', 'Scroll_2', 'Book_Stack_1'])
def workbench(p): h = p.put('Workbench_Drawers', k=.8).z; p.put('Rope_1', -.4, .02, h, 0, .7); p.put('Mug', .45, .1, h); p.put('Axe_Bronze', .05, 0, h, 70, .8, 90)
def smithbench(p): h = p.put('Workbench', k=.8).z; p.put('Sword_Bronze', .1, -.1, h, 75, 1, 90); p.put('Axe_Bronze', -.35, .1, h, 30, .8, 90)
def weapons(p): p.put('WeaponStand', k=.85); p.put('Sword_Bronze', -.3, 0, .12, 0, 1.1); p.put('Axe_Bronze', 0, 0, .12, 0, 1.1); p.put('Sword_Bronze', .3, 0, .12, 0, 1.1)
def crates(p): h = p.put('Crate_Wooden', -.3, 0, 0, 5, .55).z; p.put('Crate_Wooden', .32, .06, 0, -12, .45); p.put('Crate_Wooden', -.24, 0, h, 24, .38)
def lectern(p): p.put('BookStand', k=.85)
def hoard(p): p.put('Chest_Wood', k=.75); lid(p); p.put('Coin_Pile_2', .78, .2, k=1.7); p.put('Coin_Pile', -.75, .25, k=1.6); p.put('Bag', .6, -.25, k=.5)
def top(*things): return lambda p: [p.put(*t) for t in things]


def altar(p):
    d = p.put('Table_Large', k=.8); p.put('CandleStick_Triple', -.75, 0, d.z); p.put('CandleStick_Triple', .75, 0, d.z); p.put('Chalice', -.3, .05, d.z, 0, 1.2); p.put('Chalice', .32, .05, d.z, 0, 1.2); p.put('BookStand', 0, 0, d.z, 0, .4)


def cabinet(p): h = p.put('Cabinet', k=.95).z; p.put('Vase_2', -.32, 0, h, 0, .5); p.put('Potion_4', .1, 0, h, 0, .9); p.put('Mug', .38, .02, h)
def night(p): h = p.put('Nightstand_Shelf', k=.6).z; p.put('CandleStick', .1, 0, h); p.put('Book_Stack_1', -.12, 0, h, 15)
def table_bare(p): h = p.put('Table_Large', k=.72).z; p.put('Mug', -.3, .1, h, 40); p.put('Pot_1', .35, 0, h, 0, .55)


def table_set(p):
    d = p.put('Table_Large', k=.72)
    for i, (x, y) in enumerate([(-d.x * .3, -.22), (d.x * .3, -.22), (-d.x * .3, .22), (d.x * .3, .22)]): p.put('Table_Plate', x, y, d.z); p.put('Mug', x + .24, y, d.z, 30 * i)
    p.put('CandleStick_Triple', 0, 0, d.z, 20)


def table_books(p): h = p.put('Table_Large', k=.72).z; p.put('Book_Stack_2', -.55, .05, h, 20); p.put('Scroll_1', .1, -.1, h, 35); p.put('CandleStick_Triple', .5, .05, h, 20); p.put('Book_Stack_1', -.1, .15, h, -30)
def keg(p): p.put('Barrel_Holder', k=.85)


def one(model, k): return lambda p: p.put(model, k=k)


def chest(p): p.put('Chest_Wood', k=.75); lid(p)


def lid(p):
    for o in p.new:   # the lid down: the model's animation holds it open
        if o.type == 'ARMATURE':
            o.animation_data_clear()
            b = o.pose.bones.get('Chest_Top')
            if b: b.rotation_mode = 'XYZ'; b.rotation_euler = (0, 0, 0)


# id: (build, turn)
P = {}
for wall, rz in (('n', 0), ('w', 90)):
    P.update({'hk_bed_blue_' + wall: (one('Bed_Twin1', .8), rz), 'hk_bed_green_' + wall: (one('Bed_Twin2', .8), rz), 'hk_cot_' + wall: (one('Bed_Twin%d' % (1 if wall == 'n' else 2), .6), rz), 'hk_bookcase_' + wall: (bookcase, rz), 'hk_cabinet_' + wall: (cabinet, rz),
              'hk_night_' + wall: (night, rz), 'hk_keg_' + wall: (keg, rz), 'hk_chest_' + wall: (chest, rz)})
for ax, rz in (('x', 0), ('y', 90)):
    P.update({'hk_table_set_' + ax: (table_set, rz), 'hk_table_bare_' + ax: (table_bare, rz), 'hk_table_books_' + ax: (table_books, rz), 'hk_bench_' + ax: (one('Bench', .66), rz)})
P.update({'hk_chair_' + c: (one('Chair_1', .85), rz) for c, rz in (('s', 0), ('e', 90), ('n', 180), ('w', 270))})
P.update({'hk_stool': (one('Stool', .85), 0), 'hk_candles': (one('CandleStick_Stand', 1.05), 0), 'hk_barrel': (one('Barrel', .9), 0), 'hk_apples': (one('Barrel_Apples', .9), 0), 'hk_crate_carrot': (one('FarmCrate_Carrot', .7), 10),
          'hk_crate_apple': (one('FarmCrate_Apple', .7), 80), 'hk_cauldron': (one('Cauldron', .7), 0), 'hk_vase': (one('Vase_4', .8), 0), 'hk_bucket': (one('Bucket_Wooden_1', .8), 30)})
HANG = set()   # pieces that hang on a wall or stand on a counter: no shadow on the floor
for wall, rz in (('n', 0), ('w', 90)):
    P.update({'hk_case_potions_' + wall: (case_potions, rz), 'hk_case_goods_' + wall: (case_goods, rz), 'hk_case_scrolls_' + wall: (case_scrolls, rz), 'hk_workbench_' + wall: (workbench, rz), 'hk_smithbench_' + wall: (smithbench, rz),
              'hk_weapons_' + wall: (weapons, rz), 'hk_hoard_' + wall: (hoard, rz)})
    for pid, b in (('hk_banner_red_', top(('Banner_1', 0, 0, .55, 0, .8))), ('hk_banner_blue_', top(('Banner_2', 0, 0, .55, 0, .8))), ('hk_wallshelf_', top(('Shelf_Small_Bottles', 0, 0, 1.15, 0, .9))),
                   ('hk_shield_', top(('Shield_Wooden', 0, 0, 1.0, 0, .8))), ('hk_pegs_', top(('Peg_Rack', 0, 0, 1.3, 0, .9)))): P[pid + wall] = (b, rz); HANG.add(pid + wall)
P.update({'hk_altar_x': (altar, 0), 'hk_lectern': (lectern, 0), 'hk_crates': (crates, 0), 'hk_cage': (one('Cage_Small', .8), 20), 'hk_dummy': (one('Dummy', .85), 30),
          'hk_top_coins': (top(('Coin_Pile_2', 0, 0, 0, 0, 1.5), ('Pouch_Large', .42, .05, 0, 0, .9), ('Coin_Pile', -.42, 0, 0, 0, 1.5)), 0), 'hk_top_books': (top(('Book_Stack_2', 0, 0, 0, 10, .8), ('Scroll_1', .4, .05, 0, 40, .8), ('CandleStick', -.35, 0, 0)), 0),
          'hk_top_bottles': (top(('Potion_1', -.35, 0, 0, 0, 1.4), ('Potion_2', 0, .05, 0, 0, 1.4), ('Potion_4', .35, 0, 0, 0, 1.4)), 0), 'hk_top_goods': (top(('Pot_1', -.3, 0, 0, 0, .7), ('Bag', .3, 0, 0, 0, .55)), 0)})
HANG |= {k for k in P if k.startswith('hk_top_')}


def kit_home_v1():
    def make(pid):
        fn, rz = P[pid]; p = Piece(); fn(p); p.turn(rz); a, b = box([o for o in p.all if o.type == 'MESH']); print('SIZE', pid, [round(v, 2) for v in (b - a)])
    return {pid: ((lambda pid=pid: make(pid)), 220, 200, 110, 150, 'hang' if pid in HANG else 'prop') for pid in P}


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    KB.KITS['home-v1'] = kit_home_v1; KB.main(['--kit', 'home-v1'] + argv)
