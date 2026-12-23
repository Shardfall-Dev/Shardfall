"""Shot G, "Your sister picked up the phone": the handset leaves the cradle, the cord goes tight, the modem's lights die."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.0015, 0.004, 0.009)); random.seed(11)
CUT = 52      # the frame the line drops
flick = lambda f: (1 + 0.08 * math.sin(f * 2.1) + 0.05 * math.sin(f * 0.83 + 1)) * (0.12 if CUT <= f < CUT + 4 else 1.35 if CUT + 4 <= f < CUT + 6 else 0.8 if f >= CUT + 6 else 1)
scr = room(s, flick, keyboard=(-.35, -1.75, 0)); back_wall(); poster(-2.5, 7.3, 2.7, 3.8, 3, True); poster(1.15, 7.7, 2.3, 3.2, 8, False)
cds((-2.9, -1.0, 0)); beige, dark = M['beige'], M['dark']
cream = painted('cream', (0.40,0.31,0.19), (0.66,0.54,0.36), 0.32, 0, 0.6, 0.05); key = painted('pkey', (0.42,0.38,0.29), (0.70,0.64,0.5), 0.35, 0, 1, 0.02)
P = Matrix.Translation((0.35, -4.35, 0)) @ Matrix.Rotation(math.radians(-9), 4, 'Z')
# --- the modem, under the phone: a row of red lights
md = [box('modem', (-1.25,-1.05,.05), (1.25,1.05,.50), dark, 0.07), box('mface', (-1.17,-1.07,.12), (1.17,-1.04,.43), painted('smoke', (0.010,0.004,0.004), (0.02,0.008,0.008), 0.12), 0.02)]
for i in range(7):
    m, t = new_mat('lamp%d' % i); v = t.n('ShaderNodeValue'); v.name = 'v'; rnd = random.Random(i); seq = [rnd.random() for _ in range(130)]
    def on(f, i=i, seq=seq): return (1 if i < 3 or seq[int(f) // 2] > (.35 if i < 5 else .55) else .04) if f < CUT else (1 if i == 0 else .015)
    bake(m.node_tree, 'nodes["v"].outputs[0].default_value', on)
    e = t.n('ShaderNodeEmission', {0: (1,0.03,0.015,1), 1: t.math('MULTIPLY', v.outputs[0], 16)}); t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]})
    md.append(box('lamp', (-.98+i*.27,-1.085,.23), (-.84+i*.27,-1.06,.32), m, 0.015))
G = light('POINT', P @ Vector((-.2,-1.45,.3)), None, 5, (1,0.05,0.02), .12); bake(G.data, 'energy', lambda f: 5 if f < CUT else .5)
# --- the phone
H0 = .50; W2, D2 = 1.02, 1.12; v = [(-W2,-D2,H0),(W2,-D2,H0),(W2,D2,H0),(-W2,D2,H0),(-W2,-D2,H0+.24),(W2,-D2,H0+.24),(W2,.25,H0+.62),(-W2,.25,H0+.62),(W2,D2,H0+.70),(-W2,D2,H0+.70)]
bd = mesh('phone', v, [(0,3,2,1),(0,1,5,4),(4,5,6,7),(7,6,8,9),(2,3,9,8),(1,2,8,6,5),(3,0,4,7,9)], cream); add_bevel(bd, .09, 4); md.append(bd)
sl = math.atan2(.38, D2 + .25)
for r in range(4):
    for c in range(3):
        k = box('pk', (-.13,-.1,0), (.13,.1,.07), key, .03); q = -.78 + r * .27; k.matrix_world = Matrix.Translation((-.36+c*.36, -q*-1 if 0 else -.92+r*.27, H0+.25+(D2-.92+r*.27)*math.tan(sl))) @ Matrix.Rotation(sl, 4, 'X'); md.append(k)
for x in (-.66, .66):
    for y in (.34, .92): md.append(box('prong', (x-.16,y-.07,H0+.6), (x+.16,y+.07,H0+.98), cream, .06))
md.append(box('hook', (-.5,.55,H0+.62), (-.38,.7,H0+.86), dark, .02)); md.append(box('hook', (.38,.55,H0+.62), (.5,.7,H0+.86), dark, .02))
for x in md: x.matrix_world = P @ x.matrix_world
# --- the handset, already on its way up on frame 1
hs = [tube('grip', [(-.92+i*.092, 0, .30 + .10*math.sin(math.pi*i/20)) for i in range(21)], [.19 - .03*math.sin(math.pi*i/20) for i in range(21)], cream, 20)]
for x in (-.88, .88): hs.append(lathe('cup', [(0,-.10),(.22,-.10),(.30,-.05),(.31,.08),(.24,.30),(.10,.42),(0,.44)], cream, 32, (x,0,0))); hs.append(lathe('cap', [(0,-.112),(.17,-.112),(.18,-.09)], dark, 24, (x,0,0)))
root = link(bpy.data.objects.new('handset', None))
for h in hs: h.parent = root
base = P @ Vector((0, .63, H0 + 1.0))
def hp(f):
    t = max(0, f + 4) / 30; z = 1.2 * t + 26 * t * t; z = min(z, 7.5 + .25 * math.sin(f * .16)); return base + Vector((-1.75 * min(1, z/6) + .10*math.sin(f*.12), .2 * min(1, z/6), z))
def hm(f):
    k = min(1, max(0, f + 4) / 16); return Matrix.Translation(hp(f)) @ Matrix.Rotation(math.radians(-9 - 25*k), 4, 'Z') @ Matrix.Rotation(math.radians(38*k), 4, 'Y') @ Matrix.Rotation(math.radians(-18*k), 4, 'X')
key_matrix(root, hm)
# --- the coiled cord: one helix that stretches between the phone and the handset
turns, n = 24, 24 * 16; L0, L1 = 1.0, 9.0      # built at two lengths, so the wire keeps its thickness
def coil(L): return [(.15*math.cos(2*math.pi*turns*i/n) - .30*math.sin(math.pi*i/n), .15*math.sin(2*math.pi*turns*i/n), L*i/n) for i in range(n+1)]
cord = tube('cord', coil(L0), .036, cream, 8); A = P @ Vector((-W2 - .02, -.35, H0 + .2))
cord.shape_key_add(name='Basis'); sk = cord.shape_key_add(name='long')
for q, c in zip(sk.data, coil(L1)): q.co = c
sk.slider_max = 2
def end(f): return hm(f) @ Vector((-.98, 0, -.02)) - A
def cm(f):
    jig = 1 + (.10 * math.exp(-max(0, f-12)/14) * math.sin(f*1.5) if f > 12 else 0)
    return Matrix.Translation(A) @ end(f).to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Diagonal((jig, jig, 1, 1))
key_matrix(cord, cm); bake(cord.data.shape_keys, 'key_blocks["long"].value', lambda f: (end(f).length - L0) / (L1 - L0))
mug((2.35, -.9, 0))
light('AREA', (-7.5,-8,8), (-0.3,-2,1.6), 1150, (0.20,0.27,0.36), 1.6); light('AREA', (5.6,-1.0,5.2), (0.9,-3.4,1.0), 420, (1,0.40,0.10), 1.0); light('POINT', (4.6,4.4,3.0), None, 60, (1,0.38,0.09), .4)
fog('air', (-13,-15,-1), (13,5.9,14), 0.010, (0.9,1,1), 0.3, 0.3, drift=(0.8,0,0.4)); dust(30, ((-3,-5,.6),(3,-1,6.5)))
go = lambda f: 0.35 * f / 120 + 0.65 * ease(f / 95)
cam = camera(s, lambda f: lerp((1.55,-13.7,4.1), (0.15,-13.9,3.8), go(f)), lambda f: lerp((0.30,-3.2,2.0), (0.0,-1.0,2.55), go(f)), lambda f: lerp((0.35,-4.6,1.0), (0,0,CZ), ease((f-26)/30)), 50, 0.42)
corners(s, o, cam, scr)
if o.get('mask'): matte(s, set(hs) | {cord})
render(s, o)
