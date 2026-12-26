"""Shot M, "You still know the password": a yellow note floats down onto the desk in front of the old modem; its red lights hunt for a line
while the camera lifts to the login screen, and turn green when the world answers (frame 104)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.002, 0.004, 0.009)); random.seed(63)
DONE = 104
flick = lambda f: (1 + 0.07 * math.sin(f * 2.1) + 0.05 * math.sin(f * 0.83 + 1)) * (1.45 if f >= DONE else .9)
scr = room(s, flick, keyboard=(-.1, -1.72, 1)); back_wall(); poster(-2.4, 7.4, 2.6, 3.6, 5, False); poster(1.2, 7.7, 2.3, 3.2, 8, True); cds((-2.9, -1.0, 0)); mug((2.35, -1.0, 0)); beige, dark = M['beige'], M['dark']
ink = painted('marker', (0.006,0.006,0.012), (0.018,0.018,0.03), 0.45, 0, 6, 0); red = painted('redink', (0.30,0.012,0.012), (0.50,0.03,0.02), 0.45, 0, 6, 0)
# --- the modem: seven lamps, red while it hunts, green when it is through
P = Matrix.Translation((.05, -3.42, 0)) @ Matrix.Rotation(math.radians(-4), 4, 'Z')
md = [box('modem', (-1.45,-.52,.05), (1.45,.52,.56), beige, .08), box('mface', (-1.34,-.545,.13), (1.34,-.50,.47), painted('smoke', (0.010,0.004,0.004), (0.02,0.008,0.008), .12), .02)]
for i in range(7):
    m, t = new_mat('lamp%d' % i); v = t.n('ShaderNodeValue'); v.name = 'v'; g = t.n('ShaderNodeValue'); g.name = 'g'; rnd = random.Random(i + 3); seq = [rnd.random() for _ in range(130)]
    bake(m.node_tree, 'nodes["v"].outputs[0].default_value', lambda f, i=i, seq=seq: 1 if i == 0 or f >= DONE + i * 1.0 else (1 if seq[int(f) // 3] > .5 else .04))
    bake(m.node_tree, 'nodes["g"].outputs[0].default_value', lambda f, i=i: 1 if f >= DONE + i * 1.0 else 0)
    c = t.n('ShaderNodeMix', {0: g.outputs[0], 6: (1,0.03,0.015,1), 7: (0.03,1,0.16,1)}, data_type='RGBA').outputs[2]
    e = t.n('ShaderNodeEmission', {0: c, 1: t.math('MULTIPLY', v.outputs[0], 16)}); t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]}); md.append(box('lamp', (-1.14+i*.35,-.565,.25), (-.96+i*.35,-.535,.36), m, .015))
for x in md: x.matrix_world = P @ x.matrix_world
G = light('POINT', P @ Vector((0,-1.0,.32)), None, 6, (1,0.05,0.02), .12); bake(G.data, 'energy', lambda f: (3.5 + 2.5 * math.sin(f * 1.1)) if f < DONE else 9)
for c, fn in ((0, lambda f: 1 if f < DONE else .05), (1, lambda f: .05 if f < DONE else 1)): bake(G.data, 'color', fn, index=c)
tube('mcable', [(1.2,-3.2,.3),(2.0,-2.7,.08),(2.9,-2.2,.05),(3.3,-.6,.05),(3.0,1.0,.05)], .045, dark)
# --- the note: flat where the writing is, the glued edge clean, the free edge curled
S2 = 1.18; paper = painted('note', (0.50,0.36,0.045), (0.80,0.62,0.11), .8, 0, .9, .06); n = 30; V, F = [], []
for j in range(n+1):
    for i in range(n+1):
        u, w = i/n*2-1, j/n*2-1; c = max(0, (-w - .55) / .45) ** 2 * (.34 + .16 * u) + .02 * noise.noise(Vector((u*1.6, w*1.6, 4.2)))*max(0, abs(u) + abs(w) - 1.2); V.append((u*S2, w*S2 + .10*max(0, (-w-.55)/.45)**2, c))
for j in range(n):
    for i in range(n): a = j*(n+1)+i; F.append((a, a+1, a+n+2, a+n+1))
nt = mesh('note', V, F, paper, True); so = nt.modifiers.new('s', 'SOLIDIFY'); so.thickness = .012; D = [nt]
for tx, sz, mt, x, y, r in (('PASSWORD', .60, ink, -1.03, .56, 2), ('dragon12', .74, ink, -.92, -.02, 3), ('don’t tell ANYONE', .37, red, -1.0, -.50, 2)): D.append(text(tx, 'ReenieBeanie.ttf', sz, mt, (x, y, .012), (0, 0, r)))
root = link(bpy.data.objects.new('note_root', None))
for x in D: x.parent = root
def nm(f):      # a leaf of paper: it slides from side to side as it falls, then lies flat
    q = max(0, 1 - (f - 1) / 25); a = math.sin((1 - q) * 7.4 + .4) * q
    return Matrix.Translation((.06 + 1.0*a*q, -5.12 + .3*q*q, .035 + 1.75*q**1.35)) @ Matrix.Rotation(math.radians(-6 + 26*a), 4, 'Z') @ Matrix.Rotation(math.radians(-24*a), 4, 'Y') @ Matrix.Rotation(math.radians(20*q), 4, 'X')
key_matrix(root, nm)
light('AREA', (-7.5,-8,8), (-0.1,-4,.6), 1150, (0.22,0.32,0.46), 1.4); light('AREA', (5.0,-3.8,5.6), (0.2,-4.9,.2), 520, (1,0.46,0.14), .9); light('POINT', (4.6,4.4,3.0), None, 60, (1,0.38,0.09), .4)
fog('air', (-13,-15,-1), (13,5.9,14), 0.009, (0.9,1,1), 0.3, 0.3, drift=(0.8,0,0.4)); dust(30, ((-3,-5,.6),(3,-1,6.5)))
go = lambda f: 0.06 * f / 120 + 0.94 * ease((f - 42) / 56)
def pos(f): return lerp(lerp((0.40,-9.7,4.9), (0.22,-9.4,4.7), f/45), (0.0,-12.6,3.8), go(f))
cam = camera(s, pos, lambda f: lerp((0.08,-4.55,0.45), (0.0,-0.4,2.55), go(f)), lambda f: lerp((0.1,-5.0,.2), (0,0,CZ), ease((f-46)/34)), 50, 0.42)
corners(s, o, cam, scr); render(s, o)
