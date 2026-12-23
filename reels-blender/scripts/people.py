"""Our hero models dressed for the reels: recolouring, the hooded stranger, the ghost."""
from common import *
from hero import hero
WALK = 0.0405        # metres per frame the planted foot travels in the Walk clip (32 frames a cycle): move the root exactly this fast
def tint(objs, rgb, lo=0.12, hi=0.3, all_=False, rough=0.7):
    """recolour the painted texture by its brightness; darker parts (leather, mail) keep their own colour unless all_"""
    done = set()
    for ob in objs:
        for m in ob.data.materials:
            if m.name in done: continue
            done.add(m.name); b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); t = NT(m); i = b.inputs['Base Color']
            src = i.links[0].from_socket if i.links else None
            if src is None: i.default_value = (*rgb, 1); continue
            lum = t.n('ShaderNodeRGBToBW', {0: src}).outputs[0]
            k = 1.0 if all_ else t.n('ShaderNodeMapRange', {0: lum, 1: lo, 2: hi}).outputs[0]
            col = t.n('ShaderNodeVectorMath', {0: t.n('ShaderNodeCombineXYZ', {0: lum, 1: lum, 2: lum}).outputs[0], 1: rgb}, operation='MULTIPLY').outputs[0]
            m.node_tree.links.new(t.n('ShaderNodeMix', {0: k, 6: src, 7: col}, data_type='RGBA').outputs[2], i)
            if rough: b.inputs['Roughness'].default_value = rough
def own(objs):
    for ob in objs:
        for i, m in enumerate(ob.data.materials): ob.data.materials[i] = m.copy()
def pick(ms, *names): return [m for m in ms if any(n in m.name for n in names)]
def to_bone(arm, root, obs, part='head'):
    """hang objects, modelled in the rest pose round the figure's own origin, on a bone"""
    bone = next(b.name for b in arm.data.bones if part in b.name.lower()); arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
    for ob in obs:
        want = root.matrix_world @ ob.matrix_basis; ob.parent = arm; ob.parent_type = 'BONE'; ob.parent_bone = bone; bpy.context.view_layer.update(); ob.matrix_world = want
    arm.data.pose_position = 'POSE'
def hooded(D, action='Walk', rng=(0, 32), cloth=(2.0, 0.07, 0.05), hood_cols=((0.05,0.004,0.004), (0.13,0.006,0.005))):
    root, arm, ms = hero(D + 'male_outfit_cloak.blend', action, hide=('geometry_0', 'cloak_hair'), rng=rng); own(ms)
    tint([m for m in ms if not any(n in m.name for n in ('hands', 'feet', 'cuffs'))], cloth, all_=True); tint(pick(ms, 'hands', 'cuffs'), (0.10, 0.07, 0.06), all_=True)
    red = painted('hood', *hood_cols, 0.85, 0, 5, 0.3); black = emit('void', (0,0,0), 0); P, n = [], 28
    for y, r, z, h in ((-.150,.120,1.625,1.42),(-.165,.150,1.63,1.36),(-.11,.172,1.64,1.32),(-.02,.186,1.645,1.26),(.07,.176,1.64,1.2),(.14,.140,1.625,1.12),(.20,.085,1.60,1),(.25,.03,1.565,1)):
        P += [(r*math.sin(2*math.pi*i/n), y, z + r*h*math.cos(2*math.pi*i/n)) for i in range(n)]
    hood = mesh('hood', P, [(k*n+i, k*n+(i+1)%n, (k+1)*n+(i+1)%n, (k+1)*n+i) for k in range(7) for i in range(n)], red, True)
    cape = lathe('cape', [(.36,1.30),(.33,1.42),(.24,1.50),(.15,1.56),(.12,1.62)], red, 40); cape.scale = (1, .78, 1)
    void = lathe('void', [(0,1.42),(.11,1.48),(.135,1.62),(.10,1.76),(0,1.80)], black, 20)
    to_bone(arm, root, (hood, cape, void)); return root, arm, ms
def ghostly(objs, col=(0.30, 0.68, 1.0), strength=1.0, fade=(0.02, 0.55)):
    """pale see-through copy: bright rim, some of the painted detail, fading out towards the feet; only the first layer shows"""
    done = {}
    for ob in objs:
        for i, m in enumerate(ob.data.materials):
            if m.name in done: ob.data.materials[i] = done[m.name]; continue
            g = m.copy(); key = m.name; t = NT(g); b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in g.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
            bi = b.inputs['Base Color']; lum = t.n('ShaderNodeRGBToBW', {0: bi.links[0].from_socket}).outputs[0] if bi.links and 'geometry_0' not in ob.name else 0.22     # a plain face: painted eyes read as holes
            fr = t.n('ShaderNodeLayerWeight', {0: 0.35}).outputs['Facing']; rim = t.math('POWER', fr, 2.2)
            z = t.n('ShaderNodeSeparateXYZ', {0: t.n('ShaderNodeNewGeometry').outputs['Position']}).outputs[2]
            fd = t.n('ShaderNodeMapRange', {0: z, 1: fade[0], 2: fade[1]}, interpolation_type='SMOOTHSTEP').outputs[0]
            first = t.math('LESS_THAN', t.n('ShaderNodeLightPath').outputs['Transparent Depth'], 0.5)
            a = t.math('MULTIPLY', t.math('MULTIPLY', t.math('ADD', 0.38, t.math('MULTIPLY', rim, 0.6)), fd), first)
            e = t.n('ShaderNodeEmission', {0: (*col, 1), 1: t.math('MULTIPLY', t.math('ADD', t.math('MULTIPLY', t.math('POWER', lum, 0.6), 0.9), t.math('MULTIPLY', rim, 3.2)), strength)})
            g.node_tree.links.new(t.n('ShaderNodeMixShader', {0: a, 1: t.n('ShaderNodeBsdfTransparent').outputs[0], 2: e.outputs[0]}).outputs[0], out.inputs[0])
            done[key] = done[g.name] = g; ob.data.materials[i] = g
def bend(arm, part, deg):
    """turn one bone a little on top of its clip"""
    e = link(bpy.data.objects.new('bend', None)); e.rotation_euler = [math.radians(d) for d in deg]; pb = next(b for b in arm.pose.bones if part in b.name.lower())
    c = pb.constraints.new('COPY_ROTATION'); c.target = e; c.mix_mode = 'AFTER'; c.owner_space = 'LOCAL'; c.target_space = 'WORLD'      # LOCAL on a parentless target reads as no turn
