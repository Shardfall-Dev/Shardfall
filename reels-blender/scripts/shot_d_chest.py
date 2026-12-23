"""Shot D, "Dead man's chest": a spade finds a chest (contacts on frames 8 and 48), then something else finds the chest. 1 unit = 10 cm."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from props import *
o = args(); s = setup(o); world(s, (0.0012, 0.0036, 0.0056)); random.seed(33)
HITS = (8, 48); since = lambda f: min([f - h for h in HITS if f >= h] or [99])
nz3 = lambda x, y, z=0: noise.noise(Vector((x, y, z)))

# --- the pit
def gz(x, y):
    e = (abs((x - .4) / 4.0) ** 2.6 + abs((y - .9) / 3.7) ** 2.6) ** (1 / 2.6) + .10 * nz3(x * .6, y * .6, 7)
    top = 1.9 if y > 0 else 1.9 - 1.5 * ease(-y / 3.5); w = ease((e - .70) / .42)
    return -.95 * (1 - w) + top * w + .16 * nz3(x * .9, y * .9) + .10 * nz3(x * 2.4, y * 2.4, 3) + .05 * nz3(x * 6, y * 6, 5)
earth = painted('earth', (0.010,0.005,0.003), (0.080,0.040,0.019), 0.95, 0, 1.7, 1.6)
G = 230; V = [(-11 + 22*i/G, -8 + 50*(j/G)**1.6, 0) for j in range(G+1) for i in range(G+1)]; V = [(x, y, gz(x, y)) for x, y, _ in V]
mesh('ground', V, [(j*(G+1)+i, j*(G+1)+i+1, (j+1)*(G+1)+i+1, (j+1)*(G+1)+i) for j in range(G) for i in range(G)], earth, True)
def lump(name, r, seed, mat, flat=.7):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=r); ob = bpy.context.object; ob.name = name
    for v in ob.data.vertices: k = 1 + .30 * nz3(*(v.co / r * 1.3 + Vector((seed, 0, 0)))) + .16 * nz3(*(v.co / r * 3.6 + Vector((0, seed, 0)))); v.co = Vector((v.co.x * k, v.co.y * k, v.co.z * k * flat))
    ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons)); ob.data.materials.append(mat); return ob
CX0, CX1, CY0, CY1 = -1.75, 2.45, 0.0, 2.9
cl = [lump('clod', 1, i, earth) for i in range(5)]
for c in cl: c.hide_render = True
for i in range(330):
    x, y = random.uniform(-5, 5), random.uniform(-4.5, 6.5); r = random.lognormvariate(-2.5, .55)
    in_ = CX0 < x < CX1 and CY0 < y < CY1
    if in_ and (random.random() < .55 or x < 0): continue
    c = link(bpy.data.objects.new('c', cl[i % 5].data)); c.location = (x, y, (0.0 if in_ else gz(x, y)) + r * .3); c.scale = [r] * 3; c.rotation_euler = [random.uniform(0, 6) for _ in range(3)]
for i in range(9):    # roots out of the pit wall
    x = random.uniform(-3.5, 3.8); y0 = 4.9 + random.uniform(-.2, .3); z = random.uniform(.1, 1.3)
    tube('root', [(x + .25*k*random.uniform(-1,1), y0 - .22*k, z - .12*k*k*.5) for k in range(5)], [.09,.07,.05,.03,.01], bark(), 8)

# --- the chest: flat lid with an iron rim
wood = painted('wood', (0.016,0.007,0.003), (0.10,0.038,0.014), 0.85, 0, 0.9, 0.5, stretch=(.35,3,3)); iron = painted('band', (0.012,0.010,0.009), (0.050,0.040,0.031), 0.55, 0.7, 1.6, 0.6, edge=(0.34,0.27,0.19))
rust = painted('rust', (0.03,0.016,0.010), (0.16,0.10,0.065), 0.55, 0.7, 2.2, 0.4)
for i in range(4): y = CY0 + .04 + i * .715; box('plank', (CX0+.03, y, -.36), (CX1-.03, y + .69, -.05), wood, .035)
for i in range(3): box('front', (CX0+.06, .10, -1.35 + i * .33 - .33), (CX1-.06, .4, -1.05 + i * .33 - .33), wood, .03)
box('body', (CX0+.08, .2, -3), (CX1-.08, CY1-.1, -.4), wood, .03)
for y in (CY0, CY1 - .3): box('rim', (CX0, y - .02, -.42), (CX1, y + .30, .03), iron, .045)
for x in (CX0, CX1 - .3): box('rim', (x - .02, CY0, -.42), (x + .30, CY1, .032), iron, .045)
for x in (-.72, 1.12): box('strap', (x, -.045, -2.4), (x + .36, .3, .05), rust, .04); box('strap', (x, 0, -.1), (x + .36, CY1, .055), rust, .03)
rv = [(x + dx, y, .055) for x in (-.72, 1.12) for dx in (.09, .27) for y in (.5, 1.05, 1.6, 2.15, 2.7)] + [(CX0 + .14, y, .035) for y in (.15,.7,1.3,1.9,2.5)] + [(x, .13, .035) for x in (-1.2,-.95,-.1,.25,.6,.9,1.8,2.1)]
for p in rv: lathe('rivet', [(.062,0),(.05,.03),(.025,.05),(0,.055)], iron, 12, p)
box('hasp', (.16,-.09,-.95), (.62,.1,.0), iron, .05); lathe('ring', [(.17,-.05),(.21,0),(.17,.05),(.13,0),(.17,-.05)], iron, 24, (.39,-.13,-.72)).rotation_euler = (math.pi/2 - .15, 0, 0)

# --- the spade: tip at its origin, shaft up +Z, face to -Y
P, N, M = [], 14, 16
for j in range(M+1):
    v = j / M; z = 2.5 * v; w = .82 * min(1, (v / .34) ** .62 if v > 0 else .02) * (1 - .10 * v)
    for i in range(N+1): u = -1 + 2 * i / N; P.append((u * w, .17 * u * u - .10 * math.sin(v * 3) - .05, z + .0))
blade = mesh('blade', P, [(j*(N+1)+i, j*(N+1)+i+1, (j+1)*(N+1)+i+1, (j+1)*(N+1)+i) for j in range(M) for i in range(N)], painted('blade', (0.03,0.028,0.027), (0.20,0.19,0.18), 0.33, 0.95, 1.5, 0.3, stretch=(1,1,.4), edge=(0.6,0.58,0.55)), True)
so = blade.modifiers.new('s', 'SOLIDIFY'); so.thickness = .055; so.offset = 0
sock = tube('socket', [(0,-.12,1.35),(0,-.10,2.0),(0,-.02,2.7),(0,0,3.6)], [.05,.13,.19,.18], iron); shaft = tube('shaft', [(0,0,3.3),(0,.02,7),(0,0,14)], .15, wood)
load = lump('load', 1.0, 9, earth, .50)       # the soil the first cut takes away
for v in load.data.vertices: v.co *= 1 + .13 * nz3(*(v.co * 5)) + .07 * nz3(*(v.co * 11))
crumbs = []
for i in range(90):
    a = random.uniform(0, 6.28); q = random.uniform(.1, 1.12) ** .7; r = random.lognormvariate(-2.3, .45); c = link(bpy.data.objects.new('c', cl[i % 5].data)); crumbs.append(c); c.parent = load
    c.location = (q * math.cos(a), q * math.sin(a), .46 * math.sqrt(max(0, 1 - min(1, q) ** 2)) - (.08 if q > 1 else 0)); c.scale = [r] * 3; c.rotation_euler = [random.uniform(0, 6) for _ in range(3)]
#        frame, tip x y z, shaft lean to the right, lean to the camera (degrees)
K = [(0,(2.0,.75,3.9,30,12)),(2,(1.75,.85,3.0,29,11),'L'),(5,(1.25,1.05,1.35,27,9),'L'),(8,(.92,1.2,.16,25,8),'L'),(10,(.90,1.2,.12,25,8)),(17,(.88,1.2,.20,47,12)),(23,(1.5,1.0,1.1,56,14)),(33,(6.6,.2,4.4,52,16)),
     (36,(5.4,.4,5.4,34,12)),(42,(1.9,1.0,3.7,22,9)),(45,(1.45,1.12,2.1,21,8),'L'),(48,(1.02,1.25,.075,20,8),'L'),(49,(1.04,1.24,.20,21,8),'L'),(51,(1.10,1.2,.34,23,8)),(55,(1.18,1.2,.10,27,9)),(60,(1.6,1.1,.5,30,10)),(70,(5.6,.3,5.6,34,12)),(122,(7.5,.3,8,34,12))]
def spade(f):
    x, y, z, r, c = track(K, f)
    return Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(r), 4, 'Y') @ Matrix.Rotation(math.radians(c), 4, 'X')
for ob in (blade, sock, shaft): key_matrix(ob, spade)
L0 = Matrix.Translation((.95, 1.35, .22)); rel = spade(14).inverted() @ L0
key_matrix(load, lambda f: (L0 if f <= 14 else spade(min(f, 33)) @ rel) @ Matrix.Diagonal((1.45, 1.15, 1 - .10 * ease((f - 7) / 3), 1)))

# --- the hand. Local: wrist at 0, fingers +Z, palm to +Y (the chest)
bone = painted('bone', (0.10,0.070,0.038), (0.58,0.49,0.34), 0.55, 0, 2.4, 0.35)
def bone_mesh(name, waist):
    pr = [(0,0),(.55,.015),(.98,.06),(1,.11),(.74,.2),(waist,.35),(waist*.96,.55),(.70,.78),(.95,.88),(.92,.95),(.5,.995),(0,1)]
    ob = lathe(name, pr, bone, 14); return ob
S = 1.55
FING = [(-.30,.62,(.40,.24,.19),-7),(-.105,.68,(.45,.29,.20),-2),(.09,.64,(.42,.27,.20),3),(.27,.57,(.33,.20,.18),9)]     # x, metacarpal, phalanges, splay
WR = [(72,(-.62,-.80,-4.1,2,0)),(76,(-.62,-.80,-3.3,4,-5)),(80,(-.60,-.80,-2.45,6,5)),(83,(-.60,-.80,-2.5,3,6)),(89,(-.64,-.86,-1.15,-4,-4)),(92,(-.63,-.86,-1.2,-5,-3)),(99,(-.62,-.84,-.35,-10,3)),(103,(-.62,-.66,-.42,6,2)),(108,(-.62,-.44,-1.18,3,0)),(113,(-.62,-.41,-1.22,2,0)),(119,(-.62,-.46,-1.26,-2,0)),(122,(-.62,-.47,-1.27,-2,0))]
def curl(f, i):
    d = i * 1.5
    a = track([(72,(8,42,30)),(88,(4,46,34)),(94,(-6,20,14)),(100,(-12,8,6)),(103+d,(8,10,8)),(108.5+d,(60,46,26)),(113+d,(62,62,36)),(122,(65,66,40))], f)
    tr = 3.0 * math.sin(f * 1.9 + i * 2) * (1 if f < 108 else .25); return a[0] + tr, a[1] + tr, a[2]
def hand(f):
    x, y, z, rx, rz = track(WR, f); jit = .025 * math.sin(f * 2.4) * (f < 106)
    W = Matrix.Translation((x + jit, y, z)) @ Matrix.Rotation(math.radians(-8 - 30 * ease((f - 96) / 11)), 4, 'Z') @ Matrix.Rotation(math.radians(rz), 4, 'Y') @ Matrix.Rotation(math.radians(-rx), 4, 'X') @ Matrix.Scale(S, 4); out = []
    def seg(M, L, r): out.append(M @ Matrix.Diagonal((r, r, L, 1)))
    down = W @ Matrix.Rotation(math.pi, 4, 'X')
    seg(down @ Matrix.Translation((-.13,0,.02)), 2.4, .115); seg(down @ Matrix.Translation((.14,.02,.05)), 2.4, .085)
    for i, (fx, mc, ph, sp) in enumerate(FING):
        M = W @ Matrix.Translation((fx * .72, 0, .26)) @ Matrix.Rotation(math.radians(sp), 4, 'Y'); seg(M, mc, .072)
        M = M @ Matrix.Translation((0, 0, mc)); c = curl(f, i)
        for L, r, a in zip(ph, (.064,.054,.044), c): M = M @ Matrix.Rotation(math.radians(-a), 4, 'X'); seg(M, L, r); M = M @ Matrix.Translation((0, 0, L))
    g = ease((f - 103) / 8); M = W @ Matrix.Translation((-.20, .02, .16)) @ Matrix.Rotation(math.radians(-48 + 14 * g), 4, 'Y') @ Matrix.Rotation(math.radians(-12 - 16 * g), 4, 'X')
    for L, r, a in ((.44,.075,0),(.33,.064,14 + 14*g),(.26,.05,16 + 20*g)): M = M @ Matrix.Rotation(math.radians(a), 4, 'Y'); seg(M, L, r); M = M @ Matrix.Translation((0, 0, L))
    for cx, cy, cz, r in ((-.17,.0,.07,.095),(-.04,.01,.05,.10),(.10,0,.07,.095),(.21,.01,.12,.075),(-.21,.0,.20,.085),(-.07,-.01,.19,.09),(.07,0,.20,.095),(.20,0,.23,.08)): out.append(W @ Matrix.Translation((cx, cy, cz - r)) @ Matrix.Diagonal((r, r*.9, r * 2, 1)))
    return out
allm = {f: hand(f) for f in range(70, 122)}; nb = len(allm[70])
for i in range(nb):
    b = bone_mesh('bone', .52) if i < nb - 8 else lathe('carpal', [(0,0),(.7,.08),(1,.35),(.95,.65),(.6,.93),(0,1)], bone, 12)
    key_matrix(b, lambda f: allm[max(70, f)][i], range(69, 122))
heave = lump('heave', 1.0, 4, earth, .55)     # the ground lifts before it breaks
key_matrix(heave, lambda f: Matrix.Translation((-.62, -.80, -1.42 + .42 * ease((f - 64) / 14))) @ Matrix.Diagonal((.95, .62, .8, 1)))

# --- dirt and sparks
floor = lambda x, y: .02 if CX0 < x < CX1 and CY0 < y < CY1 else gz(x, y)
dirt = Burst(painted('dirt', (0.02,0.013,0.008), (0.10,0.062,0.036), 0.9, 0, 3, 0), 42, 1.0, False, floor)
def cone(f, p, n, v, r, spread=.8, up=1.0, spd=(3, 11)):
    for _ in range(n):
        a = random.uniform(0, 6.28); e = random.uniform(.0, spread); d = Vector((math.cos(a) * math.sin(e), math.sin(a) * math.sin(e), math.cos(e) * up)); dirt.add(f + random.uniform(-.3, .8), Vector(p) + Vector((random.uniform(-.35,.35), random.uniform(-.25,.25), 0)), d * random.uniform(*spd) + Vector(v), random.lognormvariate(-3.0, .5) * r, 140)
cone(7.6, (.92,1.0,.55), 150, (-1, -1.5, 0), 1.0, 1.1); cone(47.6, (1.0,1.1,.1), 60, (0, -1, 0), .7, 1.2)
for f in range(18, 34):    # crumbs off the loaded spade
    p = spade(f) @ rel @ Vector((0, 0, 0)); cone(f, p, 7, (random.uniform(-1, 2), 0, 0), .9, 1.5, .2, (.2, 1.6))
cone(74.6, (-.62,-.8,-.85), 70, (0,0,0), .9, .8, 1, (1.5, 6.5)); cone(81, (-.62,-.8,-.7), 25, (0,0,0), .8, .9, 1, (1, 4)); cone(86, (-.62,-.8,-.5), 45, (0,0,0), .9, 1, 1, (1, 5))
for f in range(84, 112, 2): cone(f, (-.62, -.85, track(WR, f)[2] + random.uniform(.6, 2.6)), 5, (0,0,0), .6, 1.5, .1, (.1, .9))
sp = Burst(spark_mat(30), 26, 2.0, True, lambda x, y: .03 if CX0 < x < CX1 and CY0 < y < CY1 else -9)
for i in range(70):
    a = random.uniform(0, 6.28); e = abs(random.gauss(0, .45)) + .08; sp.add(47.6 + random.random() * .5, (1.02, 1.2, .1), Vector((math.cos(a)*math.cos(e), math.sin(a)*math.cos(e), math.sin(e))) * min(26, random.lognormvariate(2.1, .5)), random.uniform(.007, .015), random.uniform(5, 19))

# --- up on the edge: lantern, grass, the forest
LX, LY = -1.85, 5.35; lantern(Matrix.Translation((LX, LY, gz(LX, LY) + .02)) @ Matrix.Rotation(.06, 4, 'X'), 1300, 4.6)
gm = tuft()
for i in range(420):
    x, y = random.uniform(-9, 9), random.uniform(4.9, 20); e = (abs((x - .4) / 4.0) ** 2.6 + abs((y - .9) / 3.7) ** 2.6) ** (1 / 2.6)
    if e < 1.12 or math.hypot(x - LX, y - LY) < .8: continue
    g = link(bpy.data.objects.new('g', gm)); g.location = (x, y, gz(x, y) - .05); g.rotation_euler[2] = random.uniform(0, 6.28); g.scale = [random.uniform(3, 6.5)] * 3
for x, y, r in ((3.6,11,1.0),(-5.2,14,1.2),(.6,19,1.1),(6.8,20,1.3),(-2.6,25,1.2),(-9,22,1.4),(3.9,28,1.3),(10,29,1.4),(-6.6,33,1.4),(.2,37,1.5)): tube('trunk', [(x, y, .5), (x + .1, y, 4), (x + random.uniform(-.8,.8), y, 26)], [r * 1.5, r, r * .85], bark(), 20)

# --- light
light('SPOT', (12, 38, 34), (0, 3, 1), 360000, (0.10, 0.48, 0.62), 8, 44)
light('AREA', (5.5, 3.5, 7.5), (0, .2, 0), 360, (0.14, 0.50, 0.72), 1.6)              # cool rim from the right
light('AREA', (-5.5, -4.5, 5.5), (-.1, .5, 0), 620, (1, 0.43, 0.14), 1.2)              # the lantern's warmth brought round to the front
hf = light('AREA', (1.2, -6, 1.2), (-.6, -.4, .3), 90, (0.25, 0.60, 0.78), 1.5); bake(hf.data, 'energy', lambda f: 20 + 130 * ease((f - 72) / 14))
fl = light('POINT', (1.0, .7, .5), None, 0, (1, .5, .16), .15); bake(fl.data, 'energy', lambda f: 260 * math.exp(-(f - 48) / 1.6) if f >= 48 else 0)
fog('air', (-14,-6,-2), (14,44,20), 0.0055, (0.85,0.97,1), 0.5, 0.05, drift=(-2,.5,0)); fog('low mist', (-14,6.5,1.2), (14,42,7), 0.05, (0.85,0.96,1), 0.35, 0.16, contrast=(.40,.70), height=(2,6.5), drift=(-3,.5,.4))
def shake(f, k): n_ = since(f); a = .05 if f < 48 else .07; return a * math.exp(-n_ / 3.0) * math.sin(n_ * 2.3 + k) if n_ < 20 else 0
camera(s, lambda f: lerp((-1.0,-11.0,5.6), (-1.05,-8.3,4.0), f / 120) + Vector((shake(f, .6), 0, shake(f, 2))), lambda f: lerp((.30,.9,1.85), (-.25,.5,1.72), ease(f / 120)) + Vector((0, 0, shake(f, 2) * .5)),
       lambda f: lerp((.5,.3,.2), (-.5,-.4,.2), ease((f - 60) / 25)), 50, .32)
render(s, o, lambda f: (dirt.update(f), sp.update(f)))
