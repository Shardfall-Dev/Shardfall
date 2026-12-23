"""Shot J, "You got into the beta": a disc with a handwritten label spins down on the desk; the camera lifts to the installer at 99 percent."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from oldroom import *
o = args(); s = setup(o); world(s, (0.002, 0.004, 0.009)); random.seed(47)
DONE = 104      # the frame the bar fills up
flick = lambda f: (1 + 0.07 * math.sin(f * 2.1) + 0.05 * math.sin(f * 0.83 + 1)) * (1.35 if f >= DONE else 1)
scr = room(s, flick, keyboard=(-.1, -1.9, 1)); back_wall(); poster(-2.4, 7.4, 2.6, 3.6, 5, False); poster(1.2, 7.7, 2.3, 3.2, 8, True); cds((-2.9, -1.0, 0)); mug((2.35, -1.0, 0))
ink = painted('marker', (0.006,0.006,0.012), (0.018,0.018,0.03), 0.45, 0, 6, 0); red = painted('redink', (0.30,0.012,0.012), (0.50,0.03,0.02), 0.45, 0, 6, 0)
# --- the padded envelope, torn open
kraft = painted('kraft', (0.24,0.125,0.05), (0.44,0.26,0.115), 0.8, 0, 1.3, 0.12); E = Matrix.Translation((0.05, -4.95, 0)) @ Matrix.Rotation(math.radians(-7), 4, 'Z')
n, nn = 22, 26; V, F = [], []
for j in range(nn+1):
    for i in range(n+1):
        u, w = i/n*2-1, j/nn*2-1; b = (1-u**4)*(1-w**4); y = w*1.72 + (.07*noise.noise(Vector((i*.9, 3.1, 0))) + .05*noise.noise(Vector((i*2.3, 7.7, 0))) if j == nn else 0)
        V.append((u*1.58, y, .03 + .13*b + .035*noise.noise(Vector((u*2.2, w*2.2, 1.7)))*b))
for j in range(nn):
    for i in range(n): a = j*(n+1)+i; F.append((a, a+1, a+n+2, a+n+1))
env = mesh('envelope', V, F, kraft, True); env.matrix_world = E
# --- the disc
R = 1.12; m, t = new_mat('disc'); fx = link(bpy.data.objects.new('light_frame', None)); fx.location = (0.05, -4.95, .3)
co = t.n('ShaderNodeTexCoord', object=fx).outputs['Object']; ang = t.n('ShaderNodeTexGradient', {'Vector': co}, gradient_type='RADIAL').outputs[1]
k2 = t.math('FRACT', t.math('MULTIPLY', ang, 2.0)); sil = (0.42,0.43,0.45)
col = t.ramp(k2, [(0.0, sil), (.16, sil), (.22, (0.55,0.12,0.42)), (.27, (0.14,0.24,0.75)), (.32, (0.08,0.60,0.52)), (.37, (0.55,0.62,0.10)), (.42, (0.75,0.28,0.07)), (.50, sil), (1, sil)])
b = t.n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Metallic': .75, 'Roughness': .24, 'Coat Weight': .6, 'Coat Roughness': .06}); t.n('ShaderNodeOutputMaterial', {0: b.outputs[0]})
clear = painted('hub', (0.10,0.11,0.12), (0.22,0.24,0.26), 0.12); D = []
D.append(lathe('disc', [(.36,.0),(R-.02,.0),(R,.012),(R,.028),(R-.02,.04),(.36,.04)], m, 128)); D.append(lathe('hub', [(.14,.0),(.36,.0),(.36,.041),(.14,.041),(.14,.0)], clear, 64)); D.append(lathe('ring', [(.37,.0405),(.40,.0405),(.40,.043),(.37,.043)], clear, 64))
D.append(text('BETA', 'ReenieBeanie.ttf', 1.02, ink, (-.77, .44, .046), (0, 0, 4))); D.append(text('do NOT copy!!', 'ReenieBeanie.ttf', .40, red, (-.72, -.70, .046), (0, 0, -3)))
root = link(bpy.data.objects.new('disc_root', None))
for x in D: x.parent = root
def dm(f):      # a coin settling: the tilt dies away while the leaning edge runs faster and faster
    q = max(0, 1 - (f - 1) / 28); tilt = math.radians(40) * q ** 1.25; ph = 2*math.pi * (2.2 * (1 - q ** .55)) * 1.9 + 1.0; spin = math.radians(8 - 95 * q ** 1.6)
    return Matrix.Translation((0.08 + .35*q*q, -4.95 - .2*q*q, .20 + R * math.sin(tilt))) @ Matrix.Rotation(ph, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(-ph + spin, 4, 'Z')
key_matrix(root, dm)
light('AREA', (-7.5,-8,8), (-0.1,-4,.6), 1250, (0.22,0.32,0.46), 1.4); light('AREA', (5.0,-3.4,5.6), (0.2,-4.8,.2), 520, (1,0.46,0.14), .9); light('POINT', (4.6,4.4,3.0), None, 60, (1,0.38,0.09), .4)
fog('air', (-13,-15,-1), (13,5.9,14), 0.009, (0.9,1,1), 0.3, 0.3, drift=(0.8,0,0.4)); dust(30, ((-3,-5,.6),(3,-1,6.5)))
go = lambda f: 0.06 * f / 120 + 0.94 * ease((f - 42) / 56)
def pos(f): return lerp(lerp((0.45,-9.3,4.7), (0.25,-9.0,4.5), f/45), (0.0,-11.4,3.7), go(f))
cam = camera(s, pos, lambda f: lerp((0.08,-4.75,0.45), (0.0,-0.4,2.95), go(f)), lambda f: lerp((0.1,-4.9,.2), (0,0,CZ), ease((f-46)/34)), 50, 0.42)
corners(s, o, cam, scr); render(s, o)
