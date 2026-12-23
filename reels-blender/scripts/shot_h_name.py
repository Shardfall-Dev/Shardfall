"""Shot H, "You never knew his real name": a note about a friend from the game, before dawn; the camera lifts from the paper to the screen."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.006, 0.008, 0.014)); random.seed(23)
flick = lambda f: 1 + 0.06 * math.sin(f * 2.1) + 0.04 * math.sin(f * 0.83 + 1)
scr = room(s, flick, keyboard=(-.1, -2.0, 1)); back_wall(((0.06,0.06,0.075),(0.13,0.125,0.14)), fairy=False); poster(-2.3, 7.4, 2.6, 3.6, 5, False); poster(1.2, 7.6, 2.4, 3.3, 12, True)
paper = painted('paper', (0.50,0.46,0.37), (0.68,0.64,0.53), 0.85, 0, .8, 0.03); ink = painted('ink', (0.012,0.02,0.07), (0.03,0.05,0.16), 0.5, 0, 6, 0); red = painted('redink', (0.25,0.02,0.02), (0.45,0.04,0.03), 0.5, 0, 6, 0)
line = painted('rule', (0.20,0.28,0.36), (0.28,0.36,0.44), 0.9, 0, 2, 0); N = Matrix.Translation((0.15, -4.95, 0)) @ Matrix.Rotation(math.radians(5), 4, 'Z'); L = []
for i in range(5): L.append(box('sheet', (-1.42+random.uniform(-.02,.02),-1.5,.02+i*.02), (1.42+random.uniform(-.02,.02),1.5,.036+i*.02), paper, 0.004))
top = .118
for i in range(11): L.append(box('rule', (-1.38,1.05-i*.24,top), (1.38,1.058-i*.24,top+.001), line, 0))
wire = painted('wire', (0.2,0.2,0.21), (0.5,0.5,0.52), 0.3, 1, 3, 0)
for i in range(17): x = -1.28 + i * .16; L.append(tube('ring', [(x + .02*a/6, 1.46 + .085*math.cos(a), .08 + .085*math.sin(a)) for a in [2*math.pi*j/14 for j in range(15)]], .012, wire, 8))
for t, z, y, x, m, r in (('Edric', .92, .52, -.98, ink, 3), ('north gate, 8 o\u2019clock', .355, .07, -1.24, ink, 1.5), ('bring bandages!!', .40, -.41, -1.2, ink, 2), ('don\u2019t be late', .42, -.90, -.95, red, 3.5)): L.append(text(t, 'ReenieBeanie.ttf', z, m, (x, y, top + .004), (0, 0, r)))
L.append(tube('under', [(-1.0+i*.09, .42+.012*math.sin(i*1.7)+i*.0045, top+.006) for i in range(19)], .013, ink, 6))
for x in L: x.matrix_basis = N @ x.matrix_basis
tube('pen', [(1.0,-6.05,.20),(1.75,-4.95,.22)], .055, painted('pen', (0.01,0.03,0.10), (0.03,0.07,0.22), 0.25)); tube('nib', [(1.0,-6.05,.20),(.93,-6.15,.17)], [.05,.01], wire)
mug((2.3, -1.2, 0), col=((0.03,0.06,0.09),(0.09,0.17,0.22))); cds((-2.9, -1.1, 0), 5)
bl = light('AREA', (-7,-7.5,7), (0.2,-3.8,0), 1500, (0.36,0.46,0.72), 2.2)                 # the window before dawn
bake(bl.data, 'energy', lambda f: 1450 + 350 * f / 120)
light('AREA', (4.6,-2.6,6.0), (0.4,-4.7,0), 260, (1,0.55,0.22), .7); light('POINT', (4.8,4.2,3.2), None, 45, (1,0.42,0.12), .4)
light('AREA', (-9,-3,9), (1,6,7.5), 700, (0.75,0.40,0.42), 1.2)                              # first pink on the wall
fog('air', (-13,-15,-1), (13,5.9,14), 0.009, (0.95,0.97,1), 0.3, 0.3, drift=(0.8,0,0.4)); dust(26, ((-3,-5,.6),(3,-1,6.5)), (0.7,0.8,1), .9)
go = lambda f: 0.10 * f / 120 + 0.90 * ease((f - 30) / 78)
def pos(f): return lerp(lerp((0.55,-9.3,4.9), (0.30,-9.1,4.7), f/45), (0.0,-11.6,3.7), go(f))
cam = camera(s, pos, lambda f: lerp((0.12,-4.72,0.35), (0.0,-0.4,2.95), go(f)), lambda f: lerp((0.1,-4.8,.1), (0,0,CZ), ease((f-34)/40)), 50, 0.45)
corners(s, o, cam, scr); render(s, o)
