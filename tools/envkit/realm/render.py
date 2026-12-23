"""Renders work/realm/glb with the environment kit's game camera into work/realm/raw for tools/envkit/kit_pack.py."""
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(HERE, '..'))
import kit_blender as K, bpy  # noqa: E402

# id: canvas width, height, and the pixel of the prop's foot on it (1x)
CANVAS = {'rm_shrine': (140, 170, 70, 130), 'rm_monument': (170, 210, 85, 160), 'rm_boundary': (60, 80, 30, 62), 'rm_ore_bin': (100, 100, 50, 68),
          'rm_mugs': (60, 60, 30, 48), 'rm_scales': (70, 80, 35, 66), 'rm_map': (80, 100, 40, 80), 'rm_tally': (80, 100, 40, 80),
          'rm_rope': (60, 50, 28, 30), 'rm_hooks': (110, 120, 55, 90), 'rm_packs': (70, 70, 35, 48),
          'rm_coal': (70, 60, 35, 40), 'rm_bellows': (100, 80, 52, 56), 'rm_vat': (70, 80, 35, 60), 'rm_drafting': (80, 90, 40, 66),
          'rm_timber': (100, 80, 50, 52), 'rm_spoil': (90, 90, 45, 62), 'rm_gears': (70, 80, 35, 64), 'rm_truss': (110, 90, 55, 62),
          'rm_stonework': (80, 70, 40, 46), 'rm_wall_a': (70, 90, 35, 66), 'rm_wall_b': (70, 90, 35, 66), 'rm_beacon': (90, 120, 45, 96),
          'rm_counter': (90, 90, 45, 60), 'rm_snare': (60, 50, 28, 32),
          'rm_lantern': (50, 80, 25, 62), 'rm_tower': (130, 210, 65, 168), 'rm_dome': (110, 170, 55, 140), 'rm_adit': (210, 190, 105, 120), 'rm_crypt': (140, 150, 70, 100),
          'rm_ferry': (140, 100, 70, 55), 'rm_bones': (60, 50, 30, 30), 'rm_beam': (80, 70, 40, 48), 'rm_stage': (90, 70, 45, 38), 'rm_heap': (50, 46, 25, 30)}
WALL = ('rm_wall_a', 'rm_wall_b')   # a full tile of ruin wall: no ground shadow or outline
SCALE = {'rm_ore_bin': 0.75, 'rm_scales': 1.35}   # sized against the props beside them in the game
out = os.path.join(ROOT, 'work', 'realm', 'raw'); os.makedirs(out, exist_ok=True)
only = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
raw = os.path.join(out, 'raw.json'); meta = json.load(open(raw)) if only and os.path.exists(raw) else {}
for pid, (W, H, ax, ay) in CANVAS.items():
    if only and pid not in only: continue
    K.MATS.clear(); K.HD_MASK.clear(); sc = K.reset_scene(48)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'work', 'realm', 'glb', pid + '.glb'))
    for o in bpy.context.selected_objects:
        if o.parent is None: k = SCALE.get(pid, 1.0); o.scale = (o.scale[0] * k, o.scale[1] * k, o.scale[2] * k); o.location *= k
    if pid not in WALL + ('rm_dome', 'rm_stage'): K.shadow_catcher(8)
    K.aim_camera(sc, W, H, ax, ay)
    sc.render.filepath = os.path.join(out, pid + '.png'); bpy.ops.render.render(write_still=True)
    meta[pid] = {'w': W, 'h': H, 'ax': ax, 'ay': ay, 'kind': 'wall' if pid in WALL else 'prop'}
json.dump(meta, open(os.path.join(out, 'raw.json'), 'w'), indent=1, sort_keys=True)
