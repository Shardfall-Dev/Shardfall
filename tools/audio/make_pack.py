#!/usr/bin/env python3
"""Cut new sounds for the pack from their source files (docs/audio/SOURCES.md says where each source comes from).

  python3 tools/audio/make_pack.py tools/audio/pack-v1.1.0.json --src DIR [--only event,event] [--out assets/audio/sfx]

The recipe file lists the takes. Each take is one or more layers {f, at, gain, rate, from, to, lp, hp} mixed on one timeline:
f = source file (relative to --src), at = seconds, gain = level of the layer against the first (each layer is first brought to
the same loudness), rate = playback speed (pitch), from/to = the part of the source used, lp/hp = low-pass / high-pass in Hz.
A take's level is set so its loudest 0.3 s matches "like" (the old take it replaces) or "db" (dBFS RMS), and its peak stays
under -1 dBFS. "loop": seconds makes a file that repeats without a seam: its first 0.3 s are added again at the end.
Output: 32 kHz mono 16-bit WAV, like the rest of the pack. Then run tools/audio/encode_new.sh for the web copies.
"""
import argparse
import json
import os
import subprocess
import wave

import numpy as np

SR = 32000
PEAK = 10 ** (-1 / 20)


def read(path, af=''):
    cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-i', path] + (['-af', af] if af else []) + ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).astype(np.float64)


def loud(x):
    """RMS of the loudest 0.3 s: how loud a short sound seems."""
    n = int(.3 * SR)
    e = np.concatenate([[0], np.cumsum(np.concatenate([x * x, np.zeros(n)]))])
    return float(np.sqrt((e[n:] - e[:-n]).max() / n) + 1e-12)


def trim(x, floor=.004):
    """Drop silence at both ends: a cue must start at once and not hold a voice after it has died away."""
    on = np.nonzero(np.abs(x) > floor * np.abs(x).max())[0]
    return x[max(0, on[0] - int(.002 * SR)):on[-1] + int(.02 * SR)]


def layer(src, d):
    af = []
    if d.get('rate', 1) != 1:
        af += ['aresample=%d' % SR, 'asetrate=%d' % round(SR * d['rate']), 'aresample=%d' % SR]
    if d.get('hp'):
        af.append('highpass=f=%d' % d['hp'])
    if d.get('lp'):
        af.append('lowpass=f=%d' % d['lp'])
    x = read(os.path.join(src, d['f']), ','.join(af))
    x = x[int(d.get('from', 0) * SR):int(d['to'] * SR) if d.get('to') else None].copy()
    if d.get('trim', True):
        x = trim(x)
    fade(x, .002, d.get('fade', .03))
    return x / loud(x) * d.get('gain', 1)


def fade(x, a, b):
    n, m = min(len(x) // 2, int(a * SR)), min(len(x) // 2, int(b * SR))
    x[:n] *= np.linspace(0, 1, n)
    x[len(x) - m:] *= np.linspace(1, 0, m) ** 2


def make(src, t, pack):
    if t.get('loop'):
        n = int(t['loop'] * SR)
        x = read(os.path.join(src, t['layers'][0]['f']))
        x = np.concatenate([x[:n], x[:int(.3 * SR)]])
    else:
        parts = [(int(d.get('at', 0) * SR), layer(src, d)) for d in t['layers']]
        x = np.zeros(max(at + len(p) for at, p in parts))
        for at, p in parts:
            x[at:at + len(p)] += p
        if t.get('max'):
            x = x[:int(t['max'] * SR)]
            fade(x, .001, t.get('tail', .25))
    want = 10 ** (t['db'] / 20) if 'db' in t else loud(read(os.path.join(pack, t['like']))) * t.get('mul', 1)
    x *= want / loud(x)
    over = np.abs(x).max() / PEAK
    if over > 1:
        x /= over
    return x, want, over


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('recipe')
    ap.add_argument('--src', required=True)
    ap.add_argument('--out', default='assets/audio/sfx')
    ap.add_argument('--pack', default='assets/audio/sfx', help='where the old takes named by "like" are')
    ap.add_argument('--only', default='')
    a = ap.parse_args()
    rec = json.load(open(a.recipe, encoding='utf-8'))
    only = set(filter(None, a.only.split(',')))
    os.makedirs(a.out, exist_ok=True)
    for ev, takes in rec['events'].items():
        if only and ev not in only:
            continue
        for i, t in enumerate(takes, 1):
            x, want, over = make(a.src, t, a.pack)
            path = os.path.join(a.out, '%s_%02d_v%s.wav' % (ev, i, rec['version']))
            with wave.open(path, 'wb') as w:
                w.setnchannels(1), w.setsampwidth(2), w.setframerate(SR)
                w.writeframes((np.clip(x, -1, 1) * 32767).round().astype('<i2').tobytes())
            print('%-28s %5.2f s  loud %6.1f dB  peak %5.1f dB%s' % (os.path.basename(path)[:-11], len(x) / SR, 20 * np.log10(loud(x)), 20 * np.log10(np.abs(x).max()), '  (held down %.1f dB by its peak)' % (20 * np.log10(over)) if over > 1.06 else ''))


if __name__ == '__main__':
    main()
