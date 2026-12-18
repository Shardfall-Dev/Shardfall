"""Original emblem designs for the action bar's 78 actions that had no picture (skills, targeting, pet orders, windows).

Each glyph is a stack of flat shapes on a -1..1 square (y up), drawn bottom to top; the Blender step (render_glyphs.py) extrudes and
bevels them into a small relief, build_action_icons.py sets it on the same dark pane and bronze frame as the spell signs.
Colour keys: g gold, s steel, w bone, r red, b blue, n green, p purple, k brown, o orange, t teal, y rose, d dark, l light, m mist (grey).
"""
import math

def disc(x, y, r, c, n=28): return {'pts': [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)], 'c': c}
def poly(pts, c): return {'pts': [tuple(p) for p in pts], 'c': c}
def rect(x0, y0, x1, y1, c): return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], c)
def ell(x, y, rx, ry, c, n=28, rot=0.0):
    ca, sa = math.cos(rot), math.sin(rot); out = []
    for i in range(n):
        a = 2 * math.pi * i / n; px, py = rx * math.cos(a), ry * math.sin(a); out.append((x + px * ca - py * sa, y + px * sa + py * ca))
    return {'pts': out, 'c': c}
def line(x0, y0, x1, y1, w, c):
    dx, dy = x1 - x0, y1 - y0; d = math.hypot(dx, dy) or 1; nx, ny = -dy / d * w / 2, dx / d * w / 2
    return [poly([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)], c), disc(x0, y0, w / 2, c, 12), disc(x1, y1, w / 2, c, 12)]
def arc(x, y, r, a0, a1, w, c, n=None):
    n = n or max(6, int(abs(a1 - a0) / 12)); out = []
    for i in range(n):
        t0 = math.radians(a0 + (a1 - a0) * i / n); t1 = math.radians(a0 + (a1 - a0) * (i + 1) / n)
        out += line(x + r * math.cos(t0), y + r * math.sin(t0), x + r * math.cos(t1), y + r * math.sin(t1), w, c)[:1]
        out.append(disc(x + r * math.cos(t1), y + r * math.sin(t1), w / 2, c, 10))
    return out
def ring(x, y, r, w, c): return arc(x, y, r, 0, 360, w, c, 28)
def star(x, y, r0, r1, n, c, rot=90):
    return poly([(x + (r1 if i % 2 == 0 else r0) * math.cos(math.radians(rot + 180 * i / n)), y + (r1 if i % 2 == 0 else r0) * math.sin(math.radians(rot + 180 * i / n))) for i in range(2 * n)], c)
def flat(*xs):
    out = []
    for s in xs:
        if isinstance(s, dict): out.append(s)
        else: out += flat(*s)
    return out

# ---- reusable motifs ----
def paw(x=0, y=0, s=1.0, c='k'):
    return [ell(x, y - .12 * s, .34 * s, .28 * s, c)] + [disc(x + dx * s, y + dy * s, .13 * s, c, 14) for dx, dy in ((-.38, .2), (-.14, .44), (.14, .44), (.38, .2))]
def reticle(x=0, y=0, s=1.0, c='r', w=.12):
    return flat(ring(x, y, .62 * s, w * s, c), [line(x + a * .35 * s, y + b * .35 * s, x + a * .9 * s, y + b * .9 * s, w * s, c) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))])
def chev(x, y, d, c, s=1.0, w=.16):   # d: +1 right, -1 left
    return flat(line(x - d * .18 * s, y + .3 * s, x + d * .18 * s, y, w * s, c), line(x + d * .18 * s, y, x - d * .18 * s, y - .3 * s, w * s, c))
def arrow(x0, y0, x1, y1, w, c):
    a = math.atan2(y1 - y0, x1 - x0); h = w * 2.3
    return flat(line(x0, y0, x1 - math.cos(a) * h * .6, y1 - math.sin(a) * h * .6, w, c),
                poly([(x1, y1), (x1 - math.cos(a) * h + math.sin(a) * h * .75, y1 - math.sin(a) * h - math.cos(a) * h * .75), (x1 - math.cos(a) * h - math.sin(a) * h * .75, y1 - math.sin(a) * h + math.cos(a) * h * .75)], c))
def person(x=0, y=0, s=1.0, c='w'): return [disc(x, y + .42 * s, .2 * s, c), poly([(x - .42 * s, y - .5 * s), (x - .3 * s, y + .08 * s), (x + .3 * s, y + .08 * s), (x + .42 * s, y - .5 * s)], c)]
def book(c='k', pages='w', x=0, y=0, s=1.0):
    return [poly([(x - .62 * s, y - .5 * s), (x + .62 * s, y - .5 * s), (x + .62 * s, y + .5 * s), (x - .62 * s, y + .5 * s)], c), poly([(x - .52 * s, y - .42 * s), (x + .52 * s, y - .42 * s), (x + .52 * s, y + .42 * s), (x - .52 * s, y + .42 * s)], pages), rect(x - .04 * s, y - .5 * s, x + .04 * s, y + .5 * s, c)]
def x_mark(x, y, s, c='r', w=.18): return flat(line(x - .4 * s, y - .4 * s, x + .4 * s, y + .4 * s, w * s, c), line(x - .4 * s, y + .4 * s, x + .4 * s, y - .4 * s, w * s, c))
def eye(x=0, y=0, s=1.0, c='w', iris='t'):
    return [poly([(x - .8 * s, y)] + [(x + t * .8 * s, y + math.sqrt(max(0, 1 - t * t)) * .42 * s) for t in (-.7, -.4, 0, .4, .7)] + [(x + .8 * s, y)] + [(x + t * .8 * s, y - math.sqrt(max(0, 1 - t * t)) * .42 * s) for t in (.7, .4, 0, -.4, -.7)], c), disc(x, y, .27 * s, iris), disc(x, y, .12 * s, 'd')]
def foot(x, y, s=1.0, c='k', rot=0.0):
    ca, sa = math.cos(rot), math.sin(rot); T = lambda px, py: (x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s)
    sole = poly([T(-.14, -.4), T(.14, -.4), T(.2, 0), T(.16, .2), T(-.16, .2), T(-.2, 0)], c)
    return [sole] + [disc(*T(dx, dy), .06 * s, c, 10) for dx, dy in ((-.13, .32), (-.04, .36), (.05, .36), (.13, .32), (.18, .24))]
def coin(x, y, r, c='g'): return [disc(x, y, r, c), disc(x, y, r * .72, 'l'), disc(x, y, r * .5, c)]
def drop(x, y, s, c):
    return [disc(x, y - .1 * s, .3 * s, c), poly([(x, y + .5 * s), (x - .27 * s, y + .08 * s), (x + .27 * s, y + .08 * s)], c)]
def lock(x=0, y=0, s=1.0, c='g'):
    return flat(arc(x, y + .15 * s, .28 * s, 0, 180, .13 * s, 's'), rect(x - .42 * s, y - .5 * s, x + .42 * s, y + .12 * s, c), disc(x, y - .2 * s, .09 * s, 'd'), rect(x - .035 * s, y - .42 * s, x + .035 * s, y - .2 * s, 'd'))
def mag(x, y, s=1.0): return flat(ring(x, y, .3 * s, .1 * s, 'g'), line(x + .22 * s, y - .22 * s, x + .55 * s, y - .55 * s, .14 * s, 'k'))
def skull(x=0, y=0, s=1.0, c='w'): return [disc(x, y + .1 * s, .45 * s, c), rect(x - .24 * s, y - .42 * s, x + .24 * s, y - .1 * s, c), disc(x - .17 * s, y + .08 * s, .12 * s, 'd'), disc(x + .17 * s, y + .08 * s, .12 * s, 'd'), poly([(x, y - .06 * s), (x - .06 * s, y - .2 * s), (x + .06 * s, y - .2 * s)], 'd')]
def sword(x=0, y=0, s=1.0, rot=0.0, blade='s', hilt='g'):
    ca, sa = math.cos(rot), math.sin(rot); T = lambda px, py: (x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s)
    return [poly([T(0, .85), T(.11, .55), T(.11, -.25), T(-.11, -.25), T(-.11, .55)], blade), poly([T(-.3, -.25), T(.3, -.25), T(.3, -.36), T(-.3, -.36)], hilt), poly([T(-.06, -.36), T(.06, -.36), T(.06, -.62), T(-.06, -.62)], 'k'), disc(*T(0, -.68), .09 * s, hilt, 10)]
def shield(x=0, y=0, s=1.0, c='b'): return [poly([(x - .42 * s, y + .45 * s), (x + .42 * s, y + .45 * s), (x + .42 * s, y - .05 * s), (x, y - .55 * s), (x - .42 * s, y - .05 * s)], 's'), poly([(x - .32 * s, y + .35 * s), (x + .32 * s, y + .35 * s), (x + .32 * s, y - .02 * s), (x, y - .43 * s), (x - .32 * s, y - .02 * s)], c)]
def note(x, y, s=1.0, c='y'): return [ell(x - .1 * s, y - .3 * s, .2 * s, .15 * s, c, rot=.4)] + line(x + .08 * s, y - .25 * s, x + .08 * s, y + .45 * s, .08 * s, c) + [poly([(x + .08 * s, y + .45 * s), (x + .4 * s, y + .3 * s), (x + .4 * s, y + .15 * s), (x + .08 * s, y + .28 * s)], c)]
def hand(x=0, y=0, s=1.0, c='w'):
    return [ell(x, y - .15 * s, .32 * s, .3 * s, c)] + [ell(x + dx * s, y + .22 * s + dy * s, .09 * s, .27 * s, c, rot=r) for dx, dy, r in ((-.28, -.02, .25), (-.1, .08, .05), (.09, .1, -.05), (.27, .02, -.2))] + [ell(x - .36 * s, y - .12 * s, .09 * s, .2 * s, c, rot=-.9)]
def crook(x=0, y=0, s=1.0): return flat(line(x, y - .7 * s, x, y + .35 * s, .13 * s, 'k'), arc(x + .22 * s, y + .35 * s, .22 * s, 0, 180, .13 * s, 'k'), line(x + .44 * s, y + .35 * s, x + .44 * s, y + .15 * s, .13 * s, 'k'))
def gear(x=0, y=0, s=1.0, c='g', n=8):
    pts = []
    for k in range(n):
        for a, r in ((-.46, .5), (-.28, .8), (.28, .8), (.46, .5)): pts.append((x + r * s * .62 * math.cos(2 * math.pi * (k + .5 + a) / n), y + r * s * .62 * math.sin(2 * math.pi * (k + .5 + a) / n)))
    return [poly(pts, c), disc(x, y, .3 * s * .62 + .02, 'd')]
def key(x=0, y=0, s=1.0, rot=0.0):
    ca, sa = math.cos(rot), math.sin(rot); T = lambda px, py: (x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s)
    return flat(ring(*T(-.4, 0), .22 * s, .13 * s, 'g'), line(*T(-.2, 0), *T(.6, 0), .12 * s, 'g'), line(*T(.35, 0), *T(.35, -.22), .1 * s, 'g'), line(*T(.52, 0), *T(.52, -.18), .1 * s, 'g'))
def trap(x=0, y=0, s=1.0, c='s'):
    return flat(ell(x, y - .15 * s, .6 * s, .1 * s, 'k'), arc(x, y - .1 * s, .5 * s, 10, 170, .12 * s, c), arc(x, y - .2 * s, .5 * s, 190, 350, .12 * s, c), [poly([(x - .5 * s + i * .2 * s, y - .12 * s), (x - .4 * s + i * .2 * s, y + .05 * s), (x - .3 * s + i * .2 * s, y - .12 * s)], c) for i in range(5)])
def tgt(c, extra, s=.78): return flat(reticle(0, 0, 1.0, c), extra)
def pet_cmd(extra): return flat(paw(-.3, -.05, .85, 'k'), extra)

def horn(c='w'):
    P0, P1, P2 = (-.7, .05), (-.15, -.85), (.55, -.2); L, R = [], []
    for k in range(13):
        t = k / 12; x = (1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0]; y = (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1]
        dx = 2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]); dy = 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1]); d = math.hypot(dx, dy); w = .06 + .24 * t ** 1.6
        L.append((x - dy / d * w, y + dx / d * w)); R.append((x + dy / d * w, y - dx / d * w))
    return [poly(L + R[::-1], c), ell(.55, -.2, .1, .34, 'g', rot=-.4)]
G = {}
# ---- skills ----
G['anatomy'] = flat(disc(-.28, .25, .38, 'r'), disc(.28, .25, .38, 'r'), poly([(-.62, .12), (0, -.7), (.62, .12)], 'r'), line(-.12, .15, .1, -.05, .1, 'w'), line(.1, -.05, -.05, -.25, .1, 'w'))
G['evalint'] = flat(person(-.05, -.05, 1.0, 'w'), star(.5, .5, .1, .3, 4, 'g'), star(-.52, .55, .06, .16, 4, 'l'))
G['hide'] = flat(poly([(-.62, -.7), (-.55, 0), (-.28, .55), (0, .75), (.28, .55), (.55, 0), (.62, -.7)], 'k'), poly([(-.32, -.3), (-.25, .2), (0, .42), (.25, .2), (.32, -.3), (0, -.1)], 'd'), disc(-.12, .02, .07, 'g'), disc(.12, .02, .07, 'g'))
G['stealth'] = flat(foot(-.28, .15, 1.0, 'm', .25), foot(.28, -.25, 1.0, 'k', -.1), [disc(-.62, .42 - i * .0, .04, 'm', 8) for i in range(1)], [disc(.02 + i * .12, .55 - i * .12, .05, 'm', 8) for i in range(3)])
G['detect'] = flat(eye(-.1, .12, .85, 'w', 't'), ring(.3, -.3, .3, .1, 'g'), line(.5, -.5, .72, -.72, .14, 'k'))
G['track'] = flat(foot(-.3, -.3, 1.0, 'k', .3), foot(.18, .18, 1.0, 'k', .3), paw(.5, -.4, .35, 'o'))
G['meditate'] = flat(disc(0, .55, .2, 'w'), poly([(-.22, .3), (.22, .3), (.3, -.15), (-.3, -.15)], 'w'), poly([(-.7, -.4), (-.3, -.1), (.3, -.1), (.7, -.4), (.35, -.55), (-.35, -.55)], 'w'), ring(0, .1, .86, .06, 't'))
G['tame'] = flat(ring(0, .05, .55, .13, 'k'), poly([(.2, -.5), (.34, -.9), (.55, -.85), (.45, -.45)], 'k'), paw(0, .05, .5, 'o'))
G['lore'] = flat(book('k', 'w', 0, -.1, 1.0), paw(0, 0, .55, 'k'), star(.55, .62, .05, .17, 4, 'g'))
G['vet'] = flat(paw(0, .0, 1.0, 'k'), rect(-.1, -.5, .1, .5, 'n') if False else rect(-.28, -.07, .28, .07, 'n'), rect(-.07, -.28, .07, .28, 'n'))
G['feed'] = flat(poly([(-.6, .05), (.6, .05), (.45, -.4), (-.45, -.4)], 'k'), ell(0, .05, .6, .13, 'o'), line(-.25, .3, .2, .3, .14, 'w'), disc(-.3, .3, .1, 'w'), disc(.25, .3, .1, 'w'), disc(0, .15, .2, 'r'))
G['herd'] = flat(line(-.1, -.8, -.1, .3, .17, 'k'), arc(.17, .3, .27, 0, 180, .17, 'k'), line(.44, .3, .44, .05, .17, 'k'), ell(.45, -.45, .3, .22, 'w'), disc(.7, -.35, .12, 'k', 12), disc(.2, -.62, .05, 'k', 8), disc(.55, -.7, .05, 'k', 8))
G['play'] = flat(note(-.2, -.05, 1.1, 'g'), note(.32, .12, .7, 'y'))
G['peace'] = flat(arc(0, -.35, .75, 25, 155, .12, 'n'), [ell(math.cos(math.radians(a)) * .75, -.35 + math.sin(math.radians(a)) * .75 + .14, .13, .22, 'n', rot=math.radians(a - 90)) for a in (45, 70, 95, 120, 145)], ring(0, .45, .2, .07, 'l'))
G['entice'] = flat(disc(-.22, .15, .36, 'y'), disc(.22, .15, .36, 'y'), poly([(-.56, 0), (0, -.65), (.56, 0)], 'y'), note(.0, .1, .7, 'w'))
G['discordance'] = flat(note(-.12, -.05, 1.2, 'p'), poly([(.3, .75), (.05, .25), (.22, .25), (-.02, -.3), (.42, .22), (.24, .22), (.5, .75)], 'o'))
G['provoke'] = flat(star(0, 0, .45, .85, 8, 'o', 22), rect(-.1, -.05, .1, .55, 'r'), disc(0, -.3, .12, 'r'))
G['callpet'] = flat(horn('w'), arc(.35, .5, .3, 10, 80, .07, 'g'), arc(.35, .5, .5, 10, 80, .07, 'g'))
G['freepet'] = flat(arc(-.3, .15, .3, 40, 330, .13, 's'), arc(.3, -.15, .3, 220, 510, .13, 's'), line(.02, .02, .12, .12, .09, 'o'), line(-.05, -.12, .05, -.02, .09, 'o'), star(0, 0, .06, .2, 4, 'l'))
G['snoop'] = flat(poly([(-.55, -.5), (.55, -.5), (.4, .05), (-.4, .05)], 'k'), ell(0, .05, .4, .1, 'k'), line(-.35, .15, .35, .15, .1, 'g'), eye(.15, -.15, .42, 'w', 'g'))
G['steal'] = flat(coin(.0, .2, .4), hand(-.05, -.42, .6, 'w'))
G['poison'] = flat(drop(0, .12, 1.3, 'n'), skull(0, .02, .4, 'w'), [disc(-.5 + i * .5, -.65, .07, 'n', 8) for i in range(3)])
G['picklock'] = flat(lock(-.1, 0, 1.0), line(.25, -.1, .75, -.1, .08, 's'), line(.72, -.1, .72, .08, .08, 's'), line(.5, -.1, .5, .05, .08, 's'))
G['untrap'] = flat(trap(0, -.1, 1.0), poly([(.2, .45), (.4, .15), (.8, .8), (.6, .8), (.4, .5), (.3, .6)], 'n'))
G['beg'] = flat(poly([(-.7, -.05), (.7, -.05), (.5, -.55), (-.5, -.55)], 'k'), [coin(-.3 + i * .3, .15 + (i % 2) * .15, .17) for i in range(3)], hand(0, -.1, .0001, 'w')[:0] if False else [])
G['camp'] = flat(poly([(-.8, -.6), (0, .7), (.8, -.6)], 'o'), poly([(-.25, -.6), (0, -.05), (.25, -.6)], 'd'), poly([(-.1, -.6), (0, -.3), (.1, -.6)], 'y'))
G['forensic'] = flat(skull(-.15, .12, .9, 'w'), ring(.35, -.35, .3, .11, 'g'), line(.55, -.55, .75, -.75, .14, 'k'))
G['spirit'] = flat(poly([(-.45, -.6), (-.45, .1), (-.3, .55), (0, .7), (.3, .55), (.45, .1), (.45, -.6), (.3, -.4), (.15, -.6), (0, -.4), (-.15, -.6), (-.3, -.4)], 'm'), disc(-.16, .15, .09, 'd'), disc(.16, .15, .09, 'd'), ell(0, -.08, .07, .1, 'd'))
G['armslore'] = flat(sword(0, .05, 1.0), ring(.5, .45, .2, .07, 'g'), star(-.55, .55, .06, .17, 4, 'l'))
G['itemid'] = flat(poly([(-.4, .15), (0, .55), (.4, .15), (0, -.45)], 'b'), poly([(-.4, .15), (0, .15), (0, -.45)], 'b'), poly([(0, .55), (0, .15), (.4, .15)], 't'), ring(.3, -.3, .28, .1, 'g'), line(.5, -.5, .72, -.72, .14, 'k'))
G['taste'] = flat(poly([(-.4, .5), (.4, .5), (.3, -.05), (-.3, -.05)], 'm'), line(0, -.05, 0, -.5, .12, 'm'), ell(0, -.55, .35, .09, 'm'), ell(0, .46, .4, .06, 'r'), drop(.55, .45, .3, 'r'))
G['trap'] = flat(trap(0, 0, 1.15), star(.0, .55, .06, .16, 4, 'o'))
G['arm'] = flat(sword(-.15, 0, .9, 0.0), shield(.3, -.1, .8, 'r'))
G['war'] = flat(sword(0, .02, 1.0, math.radians(40), 's', 'r'), sword(0, .02, 1.0, math.radians(-40), 's', 'r'))
G['cycle'] = flat(arrow(.55, .1, .1, .6, .13, 't') if False else arc(0, 0, .55, 20, 160, .15, 't'), poly([(-.78, .35), (-.38, .62), (-.45, .15)], 't'), arc(0, 0, .55, 200, 340, .15, 't'), poly([(.78, -.35), (.38, -.62), (.45, -.15)], 't'), disc(0, 0, .12, 'w'))
# ---- targeting ----
G['tgt_prevhostile'] = flat(reticle(.12, 0, .8, 'r'), chev(-.72, 0, -1, 'r', .8))
G['tgt_nearesthostile'] = flat(reticle(0, 0, 1.0, 'r'), disc(0, 0, .15, 'r'), disc(.5, .5, .09, 'o'))
G['tgt_nextfriend'] = flat(reticle(-.12, 0, .8, 'b'), chev(.72, 0, 1, 'b', .8))
G['tgt_prevfriend'] = flat(reticle(.12, 0, .8, 'b'), chev(-.72, 0, -1, 'b', .8))
G['tgt_nextcreature'] = flat(reticle(-.12, 0, .8, 'm'), chev(.72, 0, 1, 'w', .8))
G['tgt_party'] = flat(reticle(0, .0, 1.0, 'b'), person(-.28, -.05, .35, 'w'), person(.28, -.05, .35, 'w'), person(0, .1, .35, 'g'))
G['tgt_pet'] = flat(reticle(0, 0, 1.0, 'n'), paw(0, 0, .5, 'k'))
G['tgt_current'] = flat(reticle(0, 0, 1.0, 'o'), disc(0, 0, .22, 'o'), disc(0, 0, .1, 'w'))
G['tgt_last'] = flat(reticle(.1, -.05, .8, 'm'), arc(-.4, .55, .3, 90, 270, .1, 'w'), poly([(-.55, .88), (-.55, .62), (-.78, .75)], 'w'))
G['tgt_self'] = flat(reticle(0, 0, 1.0, 'g'), person(0, -.05, .55, 'w'))
G['tgt_setlast'] = flat(reticle(-.1, -.1, .8, 'm'), line(.5, .2, .5, .72, .1, 'r'), disc(.5, .75, .17, 'r'))
G['tgt_lasthostile'] = flat(reticle(.1, -.05, .8, 'r'), arc(-.4, .55, .3, 90, 270, .1, 'w'), poly([(-.55, .88), (-.55, .62), (-.78, .75)], 'w'))
G['tgt_lastfriend'] = flat(reticle(.1, -.05, .8, 'b'), arc(-.4, .55, .3, 90, 270, .1, 'w'), poly([(-.55, .88), (-.55, .62), (-.78, .75)], 'w'))
G['tgt_prevsel'] = flat(reticle(.12, 0, .8, 'g'), chev(-.72, 0, -1, 'w', .8))
G['tgt_attacklast'] = flat(reticle(0, 0, 1.0, 'r'), sword(0, 0, .55, math.radians(45), 's', 'g'))
G['tgt_cancel'] = flat(reticle(0, 0, 1.0, 'm'), x_mark(0, 0, .8, 'r'))
G['tgt_clear'] = flat(reticle(0, 0, 1.0, 'm'), line(-.55, -.55, .55, .55, .13, 'w'))
# ---- spell, craft, gather ----
G['ui_spells'] = flat(book('p', 'w', 0, 0, 1.0), star(0, 0, .12, .34, 4, 'g'))
G['spell_cancel'] = flat(book('p', 'w', -.05, .05, .85), x_mark(.35, -.4, .8, 'r'))
G['draw'] = flat(poly([(-.7, -.5), (-.2, -.6), (.2, -.5), (.7, -.6), (.7, .5), (.2, .6), (-.2, .5), (-.7, .6)], 'w'), line(-.2, -.6, -.2, .5, .05, 'k'), line(.2, -.5, .2, .6, .05, 'k'), line(-.5, 0, -.35, .25, .06, 'r'), line(.3, -.3, .55, .15, .06, 'b'), poly([(.7, -.7), (.35, -.1), (.45, -.02), (.78, -.62)], 'g'))
G['scribe'] = flat(poly([(-.05, .8), (.3, .1), (.1, -.5), (-.05, .0)], 'w'), poly([(-.05, .8), (-.45, .0), (-.1, -.5), (.1, -.5)], 'l'), line(-.15, -.4, -.5, -.75, .1, 'k'), line(-.55, -.8, .3, -.8, .09, 'k'))
G['gather_forage'] = flat([ell(-.3 + i * .3, .2 - abs(i - 1) * .1, .15, .38, 'n', rot=math.radians(-25 + i * 25)) for i in range(3)], line(0, -.7, 0, -.05, .1, 'k'), disc(-.4, -.5, .12, 'r'), disc(.35, -.55, .12, 'r'))
# ---- pets ----
G['ui_pets'] = flat(paw(0, 0, 1.15, 'k'), star(.62, .62, .06, .17, 4, 'g'))
G['pet_attack'] = flat(paw(-.2, -.1, .8, 'k'), sword(.4, .15, .65, math.radians(-30), 's', 'r'))
G['pet_guard'] = flat(paw(-.15, -.1, .8, 'k'), shield(.4, .1, .7, 'b'))
G['pet_follow'] = flat(paw(-.3, -.1, .75, 'k'), arrow(.0, -.6, .72, -.6, .12, 'g'), arrow(.0, .0, .72, .0, .12, 'g'))
G['pet_stay'] = flat(paw(-.3, -.05, .75, 'k'), poly([(.35, .0), (.35, -.6), (.75, -.6), (.75, .0), (.55, .25)], 'r'), rect(.3, .2, .8, .26, 'r'))
G['pet_stop'] = flat(paw(-.2, -.1, .75, 'k'), poly([(.18, .45), (.43, .6), (.62, .6), (.82, .45), (.82, .15), (.62, 0), (.43, 0), (.18, .15)], 'r') if False else poly([(.3, .55), (.5, .65), (.7, .55), (.8, .35), (.7, .15), (.5, .05), (.3, .15), (.2, .35)], 'r'), rect(.34, .31, .66, .39, 'w'))
G['pet_dismiss'] = flat(paw(-.2, -.1, .8, 'k'), x_mark(.5, .45, .7, 'r', .22))
G['pet_pack'] = flat(poly([(-.55, -.55), (.55, -.55), (.65, .2), (.4, .5), (-.4, .5), (-.65, .2)], 'k'), poly([(-.3, .2), (.3, .2), (.4, -.35), (-.4, -.35)], 'o'), rect(-.15, .05, .15, .12, 'g'), arc(0, .5, .25, 0, 180, .1, 'k'))
G['ride'] = flat(arc(0, -.05, .6, -25, 205, .26, 's'), [disc(math.cos(math.radians(a)) * .6, -.05 + math.sin(math.radians(a)) * .6, .05, 'd', 8) for a in (20, 65, 115, 160)], rect(-.74, -.72, -.46, -.5, 's'), rect(.46, -.72, .74, -.5, 's'))
G['interact'] = flat(hand(0, -.1, 1.0, 'w'), star(.5, .6, .06, .18, 4, 'g'), star(-.55, .55, .05, .13, 4, 'l'))
G['dig'] = flat(line(.35, -.75, .0, .25, .1, 'k'), poly([(-.35, .15), (.2, .3), (.1, .75), (-.1, .8), (-.45, .6)], 's'), ell(-.05, -.7, .5, .1, 'k') if False else rect(-.6, -.82, .6, -.7, 'k'), [disc(-.45 + i * .3, -.66, .07, 'k', 8) for i in range(4)])
# ---- windows ----
G['ui_character'] = flat(person(0, -.05, 1.3, 'w'), ring(0, 0, .85, .07, 'g'))
G['ui_bag'] = flat(poly([(-.55, -.65), (.55, -.65), (.6, .15), (.3, .5), (-.3, .5), (-.6, .15)], 'k'), arc(0, .45, .3, 0, 180, .1, 'k'), rect(-.38, -.35, .38, -.05, 'o'), rect(-.1, -.4, .1, -.1, 'g'), poly([(-.5, .1), (.5, .1), (.35, .4), (-.35, .4)], 'o'))
G['ui_journal'] = flat(book('k', 'w', 0, 0, 1.0), line(-.4, .2, -.1, .2, .06, 'k'), line(-.4, 0, -.1, 0, .06, 'k'), line(-.4, -.2, -.1, -.2, .06, 'k'), line(.1, .2, .4, .2, .06, 'k'), line(.1, 0, .4, 0, .06, 'k'), poly([(.45, .5), (.45, .1), (.55, .22), (.65, .1), (.65, .5)], 'r'))
G['ui_skills'] = flat(rect(-.6, -.65, -.3, -.05, 'g'), rect(-.15, -.65, .15, .25, 'o'), rect(.3, -.65, .6, .6, 'r'), rect(-.7, -.78, .7, -.68, 'k'))
G['ui_map'] = flat(poly([(-.75, -.5), (-.25, -.65), (.25, -.5), (.75, -.65), (.75, .5), (.25, .65), (-.25, .5), (-.75, .65)], 'w'), poly([(-.25, -.65), (.25, -.5), (.25, .65), (-.25, .5)], 'l'), line(-.55, .1, -.4, -.1, .06, 'r'), line(-.4, -.1, -.45, -.3, .06, 'r'), x_mark(.45, .1, .35, 'r', .1), line(.45, -.25, .0, .1, .05, 'k'))
G['ui_menu'] = flat(gear(0, 0, 1.5, 'g', 8))
G['ui_log'] = flat(poly([(-.5, -.7), (.5, -.7), (.5, .7), (-.5, .7)], 'w'), ell(-.5, .7, .1, .1, 'l'), ell(.5, -.7, .1, .1, 'l'), [rect(-.32, .4 - i * .22, .3 - (i % 2) * .15, .4 - i * .22 + .08, 'k') for i in range(6)])
G['ui_abilities'] = flat(star(0, 0, .26, .9, 6, 'g', 90), star(0, 0, .14, .5, 6, 'o', 90), disc(0, 0, .13, 'w'))
G['ui_help'] = flat(arc(0, .25, .38, 175, -75, .22, 'b'), line(.1, -.03, 0, -.2, .22, 'b'), disc(0, -.62, .15, 'b'))
G['ui_keys'] = flat(key(0, 0, 1.15, math.radians(-25)), rect(-.7, -.72, .7, -.6, 'k') if False else [])

IDS = ['anatomy evalint hide stealth detect track meditate tame lore vet feed herd play peace entice discordance provoke callpet freepet snoop steal poison picklock untrap beg camp forensic spirit armslore itemid taste trap arm war cycle tgt_prevhostile tgt_nearesthostile tgt_nextfriend tgt_prevfriend tgt_nextcreature tgt_party tgt_pet tgt_current tgt_last tgt_self tgt_setlast tgt_lasthostile tgt_lastfriend tgt_prevsel tgt_attacklast tgt_cancel tgt_clear ui_spells spell_cancel draw scribe gather_forage ui_pets pet_attack pet_guard pet_follow pet_stay pet_stop pet_dismiss pet_pack ride interact dig ui_character ui_bag ui_journal ui_skills ui_map ui_menu ui_log ui_abilities ui_help ui_keys'][0].split()
# category glow behind each emblem
def glow(i):
    return ('8a6a3a' if not i.startswith(('tgt_', 'ui_', 'pet_', 'spell_')) else '8a3a34' if i.startswith('tgt_') and any(k in i for k in ('hostile', 'attack')) else '3a5a86' if i.startswith('tgt_') else '4a6a3a' if i.startswith('pet_') else 'a8843a')
assert set(IDS) == set(G), (set(IDS) ^ set(G))
assert len(IDS) == 78, len(IDS)
