"""Shot I, "Five more minutes": light from an opened door, a parent's shadow on the wall; the door closes, and the clock runs to three in the morning."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.0015, 0.0035, 0.008)); random.seed(31)
flick = lambda f: 1 + 0.08 * math.sin(f * 2.1) + 0.05 * math.sin(f * 0.83 + 1)
scr = room(s, flick, keyboard=(-.35, -1.75, 0)); back_wall(fairy=False); poster(3.6, 8.4, 1.6, 2.2, 8, False); cds((-2.9, -1.0, 0)); mug((2.35, -1.0, 0))
# --- the clock radio
C = Matrix.Translation((0.30, -4.4, 0)) @ Matrix.Rotation(math.radians(-6), 4, 'Z'); wood2 = painted('cwood', (0.06,0.025,0.010), (0.20,0.095,0.04), 0.35, 0, 1.2, 0.1, stretch=(.3,2,2)); K = []
K.append(box('clock', (-1.55,-.62,.05), (1.55,.62,1.12), wood2, 0.07)); K.append(box('face', (-1.43,-.66,.17), (1.43,-.60,1.0), painted('glass', (0.006,0.003,0.003), (0.012,0.006,0.006), 0.08), 0.03))
for i in range(5): K.append(box('cb', (-1.1+i*.46,-.3,1.10), (-.78+i*.46,-.05,1.18), M['dark'], 0.03))
SEG = {'0':'abcdef','1':'bc','2':'abged','3':'abgcd','4':'fgbc','5':'afgcd','6':'afgedc','7':'abc','8':'abcdefg','9':'abcdfg',' ':''}
def time_at(f):     # minutes past 11:55 at night
    m = 0 if f < 40 else 1 if f < 66 else round(1 + 191 * ease((f - 66) / 34)); m += 23*60 + 55; h = (m // 60) % 24; h12 = (h % 12) or 12; return '%2d%02d' % (h12, m % 60)
def seg(name, pts, w=.032):
    m, t = new_mat(name); v = t.n('ShaderNodeValue'); v.name = 'v'; e = t.n('ShaderNodeEmission', {0: (1,0.035,0.012,1), 1: v.outputs[0]}); t.n('ShaderNodeOutputMaterial', {0: e.outputs[0]})
    x0, z0, x1, z1 = pts; b = box(name, (min(x0,x1)-w,-.675,min(z0,z1)-w), (max(x0,x1)+w,-.662,max(z0,z1)+w), m, .012); K.append(b); return m
hh, ww = .27, .30
for d, x in enumerate((-1.18, -.55, .28, .91)):
    q = .585; G_ = {'a':(x+.08,q+hh,x+ww,q+hh), 'g':(x+.08,q,x+ww,q), 'd':(x+.08,q-hh,x+ww,q-hh), 'f':(x,q+.07,x,q+hh-.05), 'e':(x,q-hh+.05,x,q-.07), 'b':(x+ww+.08,q+.07,x+ww+.08,q+hh-.05), 'c':(x+ww+.08,q-hh+.05,x+ww+.08,q-.07)}
    for k, p in G_.items(): bake(seg('s%d%s' % (d, k), p).node_tree, 'nodes["v"].outputs[0].default_value', lambda f, d=d, k=k: 15 if k in SEG[time_at(f)[d]] else .05)
for z in (-.11, .11): bake(seg('colon', (.075,.585+z,.075,.585+z)).node_tree, 'nodes["v"].outputs[0].default_value', lambda f: 15 if (f // 15) % 2 == 0 or f > 66 else 3)
for x in K: x.matrix_world = C @ x.matrix_world
light('POINT', C @ Vector((0,-1.25,.6)), None, 7, (1,0.05,0.02), .3)
# --- the door behind us: a small warm lamp, a doorway cut from a board, someone standing in it
blk = emit('blk', (0,0,0), 0); LP = Vector((-5.2, -30, 3.2)); aim = Vector((-.2, 6, 6.2)); ax = (aim - LP).normalized(); right = ax.cross(Vector((0,0,1))).normalized(); up = right.cross(ax); g = LP + ax * 6
k = 6 / (aim - LP).length        # wall units to board units
def card(name, pts, off=0): c = mesh(name, [g + ax*off + right*x*k + up*z*k for x, z in pts], [tuple(range(len(pts)))], blk); c.visible_camera = False; return c
dw, d0, d1 = 2.3, -6.4, 3.9
for a, b, c, d in ((-60,-60,-dw,60), (dw,-60,60,60), (-dw,d1,dw,60), (-dw,-60,dw,d0)): card('board', [(a,b),(c,b),(c,d),(a,d)])
hd = [(.52*math.cos(t)*(1.0), 1.55 + .66*math.sin(t)) for t in [math.pi*2*i/24 for i in range(24)]]
card('head', [(x*1.06+.15, z+.05) for x, z in hd], .02); card('bun', [(.15+.26*math.cos(t), 2.36+.22*math.sin(t)) for t in [math.pi*2*i/18 for i in range(18)]], .03)
card('body', [(-.03,1.15),(-.06,.75),(-.62,.52),(-.86,.1),(-1.02,-.8),(-1.45,-1.35),(-1.36,-1.62),(-.72,-1.42),(-.62,-1.0),(-.60,-1.9),(-.95,-6.5),(1.25,-6.5),(.92,-1.9),(.86,-1.0),(.95,-1.5),(1.02,-2.6),(1.26,-2.6),(1.22,-1.0),(1.12,.12),(.92,.52),(.38,.75),(.35,1.15)], .02)
door = card('door', [(-2*dw-.2,d0-1),(0,d0-1),(0,d1+1),(-2*dw-.2,d1+1)], -.03)
sh = lambda f: -dw - .1 + (2*dw + .3) * ease((f - 38) / 22) - 0.5*math.sin(min(1,f/20)*math.pi)*.0
bake(door, 'location', lambda f: right * k * sh(f))
hall = light('POINT', LP, None, 60000, (1,0.50,0.17), .035)
# --- the night turns blue at the window
nw = light('AREA', (-7.5,-8,8), (-0.3,-2,1.6), 700, (0.20,0.30,0.45), 1.6); bake(nw.data, 'energy', lambda f: 650 + 900 * ease((f - 70) / 50))
light('POINT', (4.6,4.4,3.0), None, 35, (1,0.38,0.09), .4); light('AREA', (5.6,-2.0,5.2), (0.9,-3.6,.8), 130, (1,0.42,0.12), 1.0)
fog('air', (-13,-15,-1), (13,5.9,14), 0.008, (0.95,1,1), 0.3, 0.3, drift=(0.8,0,0.4)); dust(30, ((-3,-5,.6),(3,-1,6.5)))
go = lambda f: 0.5 * f / 120 + 0.5 * ease(f / 120)
cam = camera(s, lambda f: lerp((0.9,-15.4,4.2), (0.12,-14.2,3.9), go(f)), lambda f: lerp((0.22,-1.4,3.25), (0.12,-1.0,2.65), go(f)), lambda f: lerp((0,0,CZ+.8), (0.2,-2.6,1.6), ease((f-55)/20)), 50, 0.5)
corners(s, o, cam, scr); render(s, o)
