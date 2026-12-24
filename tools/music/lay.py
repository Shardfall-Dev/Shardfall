"""Layout for the Anniabreen soundtrack scripts: a tune is written as text, note by note; the accompaniment as figures over the chords.
tune: bars split by |, tokens note[octave]:eighths ('-' is a rest, the octave stays until changed, '!' leans on the note).
figure: one character per grid step, a digit picks a note of the chord (0 bass, 1 fifth, 2 octave, 3 third, 4 fifth, 5 octave, 6 third), '.' waits."""
import sys, re, os
sys.path.insert(0, os.environ['MUSIC_SKILL'])
from pathlib import Path
from musiclib import blocks, expression
from musiclib.builder import Song
CFG = os.environ['MUSIC_CFG']
PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
INS = {  # name: (bank and program, keys, level, pan, highpass, lowpass, reverb, legato)
 'srec': ('vcsl_winds 0:74', (70, 98), -21, .08, 300, 8000, -13, 0), 'arec': ('vcsl_winds 3:74', (63, 90), -22, .12, 260, 8000, -12, 0), 'trec': ('vcsl_winds 6:74', (58, 86), -23, -.2, 220, 6500, -11, 0), 'brec': ('vcsl_winds 9:74', (52, 78), -24, -.25, 150, 6000, -11, 0),
 'aflute': ('iowa_winds 0:73', (55, 91), -21, -.14, 170, 7500, -11, 90), 'bflute': ('iowa_winds 0:74', (48, 85), -20, -.08, 120, 6500, -9, 130), 'oboe': ('vsco 0:68', (58, 93), -23, .15, 220, 8500, -12, 0), 'clar': ('vsco 0:71', (50, 88), -23, -.2, 140, 8000, -12, 0), 'bsn': ('vsco 0:70', (34, 75), -25, .2, 60, 6500, -13, 0), 'bclar': ('iowa_winds 0:70', (37, 82), -24, .2, 60, 5500, -11, 110),
 'horn': ('vsco 0:60', (33, 79), -21, -.15, 80, 6500, -10, 0), 'horn2': ('vsco 0:60', (33, 79), -26, .25, 80, 5000, -9, 0), 'trum': ('vsco 0:56', (54, 84), -24, .2, 200, 9000, -10, 0), 'brass': ('vsco 0:61', (33, 88), -26, 0, 60, 7000, -11, 0), 'stab': ('vsco 0:62', (33, 88), -26, 0, 60, 7500, -12, 0),
 'violin': ('vsco 0:40', (55, 100), -22, -.12, 190, 9000, -11, 0), 'strings': ('vsco 0:48', (36, 96), -27, 0, 60, 6000, -11, 0), 'low': ('vsco 0:48', (36, 67), -22, .1, 34, 3500, -13, 0), 'trem': ('vsco 0:44', (36, 98), -30, 0, 80, 6000, -10, 0), 'spic': ('vsco 0:45', (36, 100), -24, .05, 50, 8000, -13, 0), 'pizz': ('vsco 1:45', (36, 98), -25, .1, 50, 8000, -12, 0),
 'lute': ('vcsl_world 0:25', (48, 83), -26, -.3, 130, 7000, -15, 0), 'fharp': ('vcsl_world 0:46', (34, 94), -25, .28, 50, 9000, -13, 0), 'harp': ('vcsl 0:46', (24, 103), -23, .22, 38, 9500, -11, 0), 'psal': ('vcsl_world 0:15', (68, 92), -31, .45, 400, 8000, -11, 0), 'bow': ('vcsl_world 1:15', (68, 92), -33, .5, 400, 5500, -6, 0),
 'organ': ('vcsl_winds 1:20', (34, 90), -28, 0, 50, 5500, -8, 0), 'glass': ('vcsl_world 0:92', (73, 88), -33, -.4, 400, 8000, -7, 0), 'chime': ('vcsl_world 0:14', (58, 98), -32, .35, 300, 8000, -8, 0), 'bells': ('vcsl 0:14', (60, 77), -30, -.3, 200, 8000, -7, 0), 'glock': ('vsco 0:9', (67, 108), -34, .3, 500, 10000, -9, 0),
 'timp': ('vcsl 0:47', (38, 59), -21, .05, 34, 5000, -12, 0), 'drum': ('vcsl_world 128:25', None, -26, -.05, 40, 5500, -13, 0), 'kit': ('vcsl 128:48', None, -23, .05, 34, 9500, -12, 0)}
class Piece:
    def __init__(s, id, title, tempo, meter, secs, tail=5):
        s.id, s.title, s.secs = id, title, secs; s.q = meter[0] * 4 / meter[1]; s.e = round(s.q * 2); s.bars = []; s.at = {}; s.dyn = {}; s.parts = {}; s.n = 0; s.mel = []
        for nm, dyn, intent, ch in secs:
            b = [x.split() for x in ch.split('|')]; s.at[nm] = (len(s.bars), len(b)); s.dyn[nm] = dyn; s.bars += b
        s.song = Song(title, bars=len(s.bars), tempo=float(tempo), meter=meter, tail_seconds=tail, performance={'version': 2}, config=CFG)
        for nm, dyn, intent, ch in secs: s.song.section(nm, s.at[nm][1], intent=intent)
        for i, b in enumerate(s.bars):
            for k, c in enumerate(b): s.song.harmony(i + 1, 1 + k * s.q / len(b), c)
    def part(s, name, role, **mix):
        ins, keys, lv, pan, hp, lp, rv, leg = INS[name]
        if name not in s.parts:
            m = {'level_dbfs': lv, 'pan': pan, 'highpass': hp, 'lowpass': lp, 'reverb_db': rv}; m.update(mix); kw = {}
            if keys: kw['keys'] = keys
            if leg: kw['performance'] = {'legato': {'mode': 'crossfade', 'crossfade_ms': leg, 'max_interval': 9}}
            s.parts[name] = s.song.part(name, role, ins, mix=m, **kw)
        return s.parts[name]
    def chord(s, bar, e): b = s.bars[bar]; return b[min(len(b) - 1, int(e / s.e * len(b)))]
    @staticmethod
    def pcs(c):
        m = re.fullmatch(r'([A-G])([#b]?)(m?)(5|sus4|sus2|7|6)?(?:/([A-G])([#b]?))?', c); assert m, c
        f = lambda l, a: (PC[l.lower()] + (a == '#') - (a == 'b')) % 12
        r = f(m[1], m[2]); t = {'5': 7, 'sus4': 5, 'sus2': 2}.get(m[4], 3 if m[3] else 4)
        return r, t, f(m[5], m[6]) if m[5] else r, m[4]
    def voice(s, c, lo):
        r, t, b, x = s.pcs(c); up = lambda p, q: q + (p - q) % 12
        b0 = up(b, lo); r1 = up(r, b0 + 1) if b == r else up(r, b0 + 3); th = up((r + t) % 12, r1 + 1); f0 = up((r + 7) % 12, b0 + 1)
        return [b0, f0 if f0 < r1 else r1, r1, th, up((r + 7) % 12, th + (0 if t == 7 else 1)) if t != 7 else r1 + 12, r1 + 12, th + 12 if t != 7 else r1 + 19, r1 + 19]
    def tune(s, name, sec, text, tr=0, v=66, role='melody', off=0, gate=1.0):
        p = s.part(name, role); o = 4; b0, n = s.at[sec]; b0 += off; s.n += 1; ph = f'{name}{s.n}'; bars = [b.split() for b in text.split('|')]; assert len(bars) + off <= n, (s.id, sec, len(bars), n)
        for i, bar in enumerate(bars):
            e = 0
            if i and i % 4 == 0: ph = f'{name}{s.n}_{i}'
            for tok in bar:
                m = re.fullmatch(r"(-|[a-g])([#b]?)(\d?):([\d.]+)(!?)", tok); assert m, (s.id, sec, tok); d = float(m[4])
                if m[1] != '-':
                    o = int(m[3]) if m[3] else o; k = 12 * (o + 1) + PC[m[1]] + (m[2] == '#') - (m[2] == 'b') + tr
                    top = (k - 72) * .35; ve = v + s.dyn[sec] + (5 if e == 0 else 2 if e == s.e / 2 else -3 if d < 1 else 0) + min(6, max(-4, top)) + min(4, d) + (8 if m[5] else 0) + (-3 if i == len(bars) - 1 and e > 3 else 0)
                    p.note(b0 + i + 1, 1 + e / 2, k, max(.2, d / 2 * gate), velocity=int(max(30, min(118, ve))), phrase=ph); s.mel.append((name, sec, i + 1, e, k, d, s.chord(b0 + i, e)))
                e += d
            assert abs(e - s.e) < .01, (s.id, name, sec, 'bar', i + 1, 'has', e, 'eighths')
    def fig(s, name, secs, pats, lo=43, v=52, ring=1.5, role='harmony', bars=None):
        p = s.part(name, role); pats = pats if isinstance(pats, list) else [pats]
        for sec in secs.split():
            b0, n = s.at[sec]
            for i in range(n):
                if bars and not bars(i): continue
                pt = pats[(i + (i // 4)) % len(pats)] if len(pats) > 2 else pats[i % len(pats)]; g = s.e / len(pt)
                for k, c in enumerate(pt):
                    if c in '. ': continue
                    e = k * g; v0 = s.voice(s.chord(b0 + i, e), lo)[int(c)]; keys = INS[name][1]
                    while v0 > keys[1]: v0 -= 12
                    while v0 < keys[0]: v0 += 12
                    p.note(b0 + i + 1, 1 + e / 2, v0, min(ring, s.q - e / 2), velocity=int(max(26, min(115, v + s.dyn[sec] + (9 if k == 0 else 3 if e == s.e / 2 else (k * 5 + i * 3) % 7 - 3)))))
    def pad(s, name, secs, n=3, lo=52, hi=72, v=50, role='texture', gate=1.0):
        p = s.part(name, role); prev = None
        for sec in secs.split():
            b0, nb = s.at[sec]
            for i in range(nb):
                b = s.bars[b0 + i]; d = s.q / len(b)
                for k, c in enumerate(b):
                    r, t, bs, x = s.pcs(c); pcs = [r, (r + t) % 12, (r + 7) % 12] if t != 7 else [r, (r + 7) % 12]; best = None
                    cand = [q for q in range(lo, hi + 1) if q % 12 in pcs]
                    import itertools
                    for cb in itertools.combinations(cand, min(n, 5)):
                        if len({q % 12 for q in cb}) < min(n, len(pcs)) or cb[-1] - cb[0] > 19 or any(y - x < 3 for x, y in zip(cb, cb[1:])): continue
                        cost = sum(abs(x - y) for x, y in zip(cb, prev)) if prev and len(prev) == len(cb) else abs(sum(cb) / len(cb) - (lo + hi) / 2)
                        if best is None or cost < best[0]: best = (cost, cb)
                    prev = best[1]
                    for q in prev: p.note(b0 + i + 1, 1 + k * d, q, d * gate, velocity=int(v + s.dyn[sec] + (2 if i % 4 == 0 else 0)))
    def bass(s, name, secs, pat='0', lo=36, v=58, role='bass', ring=9): s.fig(name, secs, pat, lo, v, ring, role)
    def hit(s, name, secs, rows, v=56, bars=None):
        p = s.part(name, 'drums')
        for sec in secs.split():
            b0, n = s.at[sec]
            for i in range(n):
                if bars and not bars(i, n): continue
                for key, pt in rows.items():
                    pt = pt[i % len(pt)] if isinstance(pt, (list, tuple)) else pt; g = s.q / len(pt)
                    for k, c in enumerate(pt):
                        if c == '.': continue
                        p.note(b0 + i + 1, 1 + k * g, key, min(.5, s.q - k * g), velocity=int(max(20, min(118, v + s.dyn[sec] + {'X': 18, 'x': 4, 'o': -12, ',': -20}[c] + (k * 7 + i * 5) % 5 - 2))))
    def done(s):
        out = Path(os.environ.get('MUSIC_OUT', 'work/music')) / s.id; out.mkdir(parents=True, exist_ok=True); so = s.song; expression.apply(so.project, {}, blocks.seed(s.title), drift='time'); so.project['loop'] = {'start_bar': 0}
        for t in so.project['tracks']:
            for n in t['notes']:
                if n.get('timing_ms', 0) < 0 and n.get('on', 99) < .6: n['timing_ms'] = 0
        so.project['association'] = {'none': 'the brief fixed the scene, the mood and the instruments'}
        for nm, sec, bar, e, k, d, c in s.mel:   # a long note on a strong beat that is outside the chord is worth a second look
            r, t, b, x = s.pcs(c); 
            if d >= 2 and e in (0, s.e / 2) and k % 12 not in {r, (r + t) % 12, (r + 7) % 12, b}: print(f'  {s.id} {nm} {sec} bar {bar} e{e:g}: {k} on {c}')
        for a, b in zip(s.mel, s.mel[1:]):
            if a[:2] == b[:2] and abs(a[4] - b[4]) > 9 and (a[2], a[3]) < (b[2], b[3]) and b[3] + (b[2] - a[2]) * s.e - a[3] <= a[5] + .1: print(f'  leap {s.id} {a[0]} {a[1]} bar {a[2]} e{a[3]:g}: {a[4]} to {b[4]}')
        so.save(out / 'song.json'); sec = sum(len(s.at[n]) and s.at[n][1] for n in s.at) * s.q * 60 / so.project['clock']['tempo'][0][1]; print(s.id, s.title, f'{sec:.1f} s')
