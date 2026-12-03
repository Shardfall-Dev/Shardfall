"""Do the single-slot gear sheets (shoes, boots, cloth gloves) move in step with the body?  Exit 1 if not.

The gear pieces are rendered apart from the dressed outfits, so a stale master .blend (old clips) leaves them a part of a cycle
out of phase: the shoes then swing the other way from the legs ("shoes detached while walking"). For every looping clip this
shifts the gear sheet's frames against piece_common_feet / piece_common_hands (same body, same clip, same camera) and requires
that no shift fits clearly better than no shift.

    python3 tools/art-pipeline/check_gear_phase.py [--dir assets/art/blender/hero3d/v1.1.0]     (needs Pillow and numpy)
"""
import os, sys
import numpy as np
from PIL import Image

C = 128
LOOPS = ('Idle', 'Walk', 'Run', 'WarIdle', 'WarWalk', 'WarRun')
PAIRS = (('piece_shoes_feet', 'piece_common_feet'), ('piece_boots_feet', 'piece_common_feet'), ('piece_cloth_hands', 'piece_common_hands'))
SLACK = 0.04   # how much better a shifted fit may be before the sheet counts as out of phase


def mask(path): return np.array(Image.open(path).convert('RGBA'))[:, :, 3] > 40


def grow(m, it=5):
    for _ in range(it):
        n = m.copy(); n[1:] |= m[:-1]; n[:-1] |= m[1:]; n[:, 1:] |= m[:, :-1]; n[:, :-1] |= m[:, 1:]; m = n
    return m


def scores(a, r):
    n = a.shape[1] // C; out = np.zeros(n)
    for row in range(8):
        for sh in range(n):
            for f in range(n):
                x = a[row * C:(row + 1) * C, ((f + sh) % n) * C:((f + sh) % n + 1) * C]; y = r[row * C:(row + 1) * C, f * C:(f + 1) * C]
                out[sh] += ((x & grow(y)).sum() / max(1, x.sum()) + (y & grow(x)).sum() / max(1, y.sum())) / 2
    return out / (8 * n)


def main():
    d = sys.argv[sys.argv.index('--dir') + 1] if '--dir' in sys.argv else 'assets/art/blender/hero3d/v1.1.0'; bad = 0
    for body in ('male', 'female'):
        for clip in LOOPS:
            for gear, ref in PAIRS:
                pg, pr = (os.path.join(d, body, j, clip + '.png') for j in (gear, ref))
                if not (os.path.exists(pg) and os.path.exists(pr)): continue
                s = scores(mask(pg), mask(pr)); k = int(np.argmax(s))
                if s[k] - s[0] > SLACK: bad += 1; print('OUT OF PHASE %s %s %s: frame shift %d fits %.2f against %.2f unshifted' % (body, clip, gear, k, s[k], s[0]))
    print('check_gear_phase: %s' % ('%d sheet(s) out of phase' % bad if bad else 'ok'))
    return 1 if bad else 0


if __name__ == '__main__': sys.exit(main())
