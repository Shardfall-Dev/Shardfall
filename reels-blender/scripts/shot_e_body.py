"""Shot E, "Your own body": a ghost stands over what is left of him; around frame 80 somebody comes for the rest. Metres. Needs --heroes DIR."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import *
from people import *
o = args(); s = setup(o); world(s, (0.0012, 0.0038, 0.0062)); random.seed(8); D = o['heroes'].rstrip('/') + '/'
s.cycles.volume_max_steps = 256
BLUE = (0.10, 0.30, 0.95)
# --- the body
r1, a1, m1 = hero(D + 'male_outfit_tabard.blend', 'Death', rng=(106.5, 107)); own(m1); tint(pick(m1, 'chest', 'legs', 'arms'), BLUE, .2, .42)
r1.location = (.80, .42, .03); r1.rotation_euler[2] = math.radians(112)
# --- the ghost
r2, a2, m2 = hero(D + 'male_outfit_tabard.blend', 'Idle', rng=(15, 45), scale=3.4); own(m2); ghostly(m2, strength=.85)
bake(r2, 'location', lambda f: Vector((.40 + .03 * math.sin(f / 21), 1.45, .07 + .035 * math.sin(f / 17 + 1)))); r2.rotation_euler[2] = math.radians(-14)
bend(a2, 'head', (26, 0, 0))
# --- the other one: his feet move at the pace of the clip
r3, a3, m3 = hooded(D)
S0 = Vector((-1.02, 6.15, 0)); hd = math.radians(9); fwd = Vector((math.sin(hd), -math.cos(hd), 0))
bake(r3, 'location', lambda f: S0 + fwd * WALK * (f - 120)); r3.rotation_euler[2] = hd

# --- the road, wet
def gz(x, y):
    e = abs(x - .25 * math.sin(y * .22)); return .30 * ease((e - 1.5) / 1.6) + .035 * noise.noise(Vector((x*1.1, y*1.1, 0))) + .02 * noise.noise(Vector((x*3.5, y*3.5, 3))) - .035 * math.exp(-((e - .72) / .16) ** 2) * (y > .9)
m, t = new_mat('road'); co = t.n('ShaderNodeTexCoord').outputs['Object']; z = t.n('ShaderNodeSeparateXYZ', {0: co}).outputs[2]
nz = t.n('ShaderNodeTexNoise', {'Vector': co, 'Scale': 1.5, 'Detail': 7, 'Roughness': .65}).outputs[0]; fine = t.n('ShaderNodeTexNoise', {'Vector': co, 'Scale': 14, 'Detail': 5}).outputs[0]
wet = t.n('ShaderNodeMapRange', {0: t.math('ADD', z, t.math('MULTIPLY', nz, .07)), 1: .012, 2: .045, 3: 1, 4: 0}).outputs[0]
bp = t.n('ShaderNodeBump', {'Height': t.math('ADD', nz, t.math('MULTIPLY', fine, .6)), 'Strength': t.n('ShaderNodeMapRange', {0: wet, 3: .9, 4: .04}).outputs[0], 'Distance': .06}).outputs[0]
b = t.n('ShaderNodeBsdfPrincipled', {'Base Color': t.ramp(nz, [(.32,(0.008,0.006,0.005)),(.68,(0.046,0.031,0.020))]), 'Roughness': t.n('ShaderNodeMapRange', {0: wet, 3: .85, 4: .07}).outputs[0], 'Normal': bp}); t.n('ShaderNodeOutputMaterial', {0: b.outputs[0]})
G = 200; V = [(-10 + 20*i/G, -5 + 34*(j/G)**1.6, 0) for j in range(G+1) for i in range(G+1)]; mesh('ground', [(x, y, gz(x, y)) for x, y, _ in V], [(j*(G+1)+i, j*(G+1)+i+1, (j+1)*(G+1)+i+1, (j+1)*(G+1)+i) for j in range(G) for i in range(G)], m, True)
blood = new_mat('pool')[0]; t = NT(blood); t.n('ShaderNodeOutputMaterial', {0: t.n('ShaderNodeBsdfPrincipled', {'Base Color': (0.018,0.002,0.002,1), 'Roughness': .07}).outputs[0]})
P = [(math.cos(a) * .40 * (1 + .22 * noise.noise(Vector((math.cos(a)*1.5, math.sin(a)*1.5, 2)))), math.sin(a) * .22 * (1 + .3 * noise.noise(Vector((math.cos(a)*2, math.sin(a)*2, 5)))), 0) for a in [i * math.pi / 32 for i in range(64)]]
mesh('pool', P, [tuple(range(64))], blood).location = (-.42, -.22, .034)

# --- what he carried
steel = painted('steel', (0.06,0.065,0.075), (0.36,0.38,0.42), .22, 1, 5, .12, edge=(.7,.72,.75)); brass = painted('brass', (0.10,0.055,0.012), (0.42,0.26,0.07), .35, .95, 12, .2); lea = painted('leather', (0.018,0.008,0.004), (0.13,0.058,0.026), .55, 0, 6, .5)
sw = link(bpy.data.objects.new('sword', None)); ys = [0,.05,.70,.80,.86]; ws = [.026,.026,.021,.016,.001]
bl = mesh('swblade', [(x*w, y, z_) for y, w in zip(ys, ws) for x, z_ in ((-1,0),(0,.006),(1,0),(0,-.006))], [(k*4+i, k*4+(i+1)%4, (k+1)*4+(i+1)%4, (k+1)*4+i) for k in range(4) for i in range(4)], steel)
parts = [bl, tube('guard', [(-.11,.01,0),(-.05,-.005,0),(.05,-.005,0),(.11,.01,0)], [.013,.010,.010,.013], brass), tube('grip', [(0,-.01,0),(0,-.07,0),(0,-.14,0)], [.012,.015,.012], lea), lathe('pommel', [(0,-.02),(.018,-.012),(.022,0),(.018,.012),(0,.02)], brass, 16, (0,-.16,0))]
for p in parts: p.parent = sw
yv = Vector((-.86, -.30, -.27)).normalized(); zv = Vector((.05, -.62, .78)); zv = (zv - yv * zv.dot(yv)).normalized()     # hilt propped on the pack, flat to the light
sw.matrix_world = Matrix.Translation((.47, -.72, .275)) @ Matrix((yv.cross(zv), yv, zv)).transposed().to_4x4() @ Matrix.Scale(1.05, 4)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1); pk = bpy.context.object; pk.data.materials.append(painted('canvas', (0.035,0.022,0.012), (0.30,0.205,0.115), .8, 0, 5, .7))
for v in pk.data.vertices:     # a slumped sack, its mouth fallen open to the left
    c = v.co.copy(); n_ = .10 * noise.noise(c * 1.6) + .05 * noise.noise(c * 4.5 + Vector((3,0,0))); q = Vector((c.x * .22, c.y * .165, c.z * .125 + (.03 if c.z > 0 else 0))) * (1 + n_)
    if c.x < -.62: d_ = math.hypot(c.y, c.z); q = Vector((-.62*.22 - .05 * ease((d_ - .30) / .4) + .10 * (1 - ease(d_ / .55)), q.y * 1.06, q.z * 1.1))
    if q.z < -.09: q.z = -.09
    v.co = q
pk.data.polygons.foreach_set('use_smooth', [True] * len(pk.data.polygons)); PK = Vector((.60, -.62, .125)); pk.location = PK; pk.rotation_euler[2] = math.radians(18)
for y in (-.07, .07): tube('packstrap', [PK + Vector((.02 + .02*math.cos(a*2), y + .02 * math.sin(a), .135 * math.sin(a) + .02)) + Vector((.19 * math.cos(a), 0, 0)) for a in [i * math.pi / 12 for i in range(13)]], .011, lea, 8)
fl = mesh('flap', [(x*.15 + .02*math.sin(y*9), y * .14, .012 + .02 * math.sin(x*4 + y*3) * abs(x)) for x in [i/8 for i in range(9)] for y in [-1 + j/4 for j in range(9)]], [(i*9+j, i*9+j+1, (i+1)*9+j+1, (i+1)*9+j) for i in range(8) for j in range(8)], lea, True); fl.location = PK + Vector((-.33, -.06, -.085)); fl.rotation_euler[2] = .3; fl.modifiers.new('s', 'SOLIDIFY').thickness = .008
gold = painted('gold', (0.30,0.13,0.015), (0.95,0.55,0.12), .25, 1, 30, .15)
for i in range(44):
    a = random.gauss(3.35, .5); q = .20 + abs(random.gauss(0, .16)); p = PK + Vector((q * math.cos(a), q * math.sin(a), 0)); c = lathe('coin', [(0,0),(.024,0),(.0255,.003),(.024,.006),(0,.006)], gold, 20, (p.x, p.y, gz(p.x, p.y) + .008 + .004 * (i % 3))); c.rotation_euler = (random.gauss(.15, .3), random.gauss(0, .3), 0)
LM = Matrix.Translation((-.74, -1.10, .085)) @ Matrix.Rotation(math.radians(-24), 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'Y'); lantern(LM, 13, 1.0)

# --- the forest and the grass verge
for a in ((-1.95,3.0,11,.21,4.4,1.8),(2.15,4.0,12,.25,4.2,1.9),(-3.0,5.6,12,.24,3.8,2.1),(2.9,7.6,13,.25,3.6,2.2),(-2.5,9.0,13,.23,3.8,2.2),(2.1,11.5,13,.24,3.8,2.3),(-3.6,12.5,14,.26,3.4,2.4),(3.9,14,14,.26,3,2.5),(-2.4,16.5,14,.27,3.4,2.5),(2.5,18,15,.27,3.2,2.6),(-4.8,18,15,.28,2.8,2.7),(5.2,20,15,.28,2.8,2.7)): tree(*a)
for i in range(12): tree(random.choice((-1, 1)) * random.uniform(2.2, 10), random.uniform(22, 28), random.uniform(12, 17), .3, 2.0, 2.8, .7)
gm = tuft()
for i in range(650):
    x, y = random.uniform(-4.5, 4.5), random.uniform(-2.6, 9); e = abs(x - .25 * math.sin(y * .22))
    if e < 1.25 + random.random() * .5: continue
    g = link(bpy.data.objects.new('g', gm)); g.location = (x, y, gz(x, y) - .02); g.rotation_euler[2] = random.uniform(0, 6.28); g.scale = [random.uniform(.6, 1.5)] * 3
stone = painted('stone', (0.012,0.013,0.015), (0.07,0.072,0.075), .4, 0, 7, .6)
for i in range(90):
    x, y = random.uniform(-1.8, 1.8), random.uniform(-2.4, 7); r = random.lognormvariate(-3.7, .5); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=(x, y, gz(x, y))); q = bpy.context.object; q.scale = (r, r * random.uniform(.6, 1), r * .55); q.rotation_euler[2] = random.uniform(0, 6); q.data.materials.append(stone); q.data.polygons.foreach_set('use_smooth', [True] * len(q.data.polygons))

# --- thin rain
rm = bpy.data.meshes.new('rain'); rm.materials.append(emit('rain', (0.35,0.62,0.75), .55)); ro = link(bpy.data.objects.new('rain', rm)); ro.cycles.use_motion_blur = False; ro.visible_shadow = False; ro.visible_diffuse = False
drops = [(random.uniform(-2.6, 2.6), random.uniform(-2.3, 5), random.uniform(0, 4.6), random.uniform(.8, 1.2)) for _ in range(520)]
def rain(f):
    V, F = [], []
    for x, y, z0, k in drops:
        z = (z0 - f * .235 * k) % 4.6; L = .15 * k; w = .0011 + .00022 * (y + 2.3); i = len(V); dx = .02 * L / .15; V += [(x - w, y, z), (x + w, y, z), (x + w + dx, y, z + L), (x - w + dx, y, z + L)]; F.append((i, i+1, i+2, i+3))
        if z < .10 and y > -1.5:      # a small crown where it lands
            for a in (0.5, 1.6, 2.7): i = len(V); g = gz(x, y) + .012; q = .035 * (1 - z / .10) + .01; V += [(x + q*math.cos(a), y, g + .8*q*math.sin(a)), (x + q*math.cos(a) + .004, y, g + .8*q*math.sin(a)), (x + 1.5*q*math.cos(a), y, g + 1.3*q*math.sin(a))]; F.append((i, i+1, i+2))
    rm.clear_geometry(); rm.from_pydata(V, [], F); rm.update()

# --- light
light('SPOT', (1.5, 27, 13), (0, 4, .6), 34000, (0.10, 0.42, 0.58), 1, 46)                  # the moon down the road
light('AREA', (-2.4, 2.6, 3.0), (0, .1, .1), 170, (0.18, 0.56, 0.76), .8)                     # rim along the body
light('AREA', (2.4, -2.4, 2.4), (.2, 0, .1), 95, (0.42, 0.62, 0.80), .8)
gh = light('POINT', (.35, .95, 1.0), None, 9, (0.30, 0.68, 1.0), .35); bake(gh.data, 'energy', lambda f: 9 + 1.5 * math.sin(f / 9))
light('AREA', (-1.0, -2.2, .9), (.1, -.1, .1), 7, (1, .56, .26), .5)                           # the lantern's warmth on him
light('SPOT', (.7, 2.8, 2.6), (-1.15, 6.6, 1.2), 420, (1, 0.45, 0.32), .3, 30); light('SPOT', (-3.2, 11, 4), (-1.1, 6.6, 1.2), 1500, (0.25, 0.70, 0.85), .3, 30)
fog('air', (-12,-3.9,-.3), (12,29,12), 0.014, (0.85,0.97,1), 0.5, 0.22, drift=(-.5,.1,0)); fog('ground mist', (-12,1.9,-.2), (12,28,1.5), 0.20, (0.85,0.96,1), 0.35, 0.7, contrast=(.42,.72), height=(.05,1.2), drift=(-.7,.1,.1))
fog('bank', (-12,7.3,-.2), (12,24,4.2), 1.6, (0.85,0.96,1), 0.35, 0.45, contrast=(.25,.58), height=(1.6,4.0), drift=(-.6,.2,.1))    # he is behind this until about frame 80
camera(s, lambda f: lerp((-.16,-5.3,1.80), (-.10,-4.45,1.62), f/120), lambda f: lerp((.0,.6,1.02), (.02,.6,1.0), f/120), lambda f: lerp((.1,.35,.6), (.15,.6,.8), f/120), 50, 1.1)
render(s, o, rain)
