#!/usr/bin/env python3
"""Render the engine's own sounds for one filmed shot, in step with its frames.
usage: audio_render.py <shot>.audio.json <out.wav> [--seconds N] [--loops]
Reads the log run-scene.js writes (every sound the game started: virtual time, source file, gain, pan, loop) and mixes those files with the
same gain and pan into a 48 kHz stereo WAV that starts at the shot's first frame. One-shots only unless --loops (music and looping beds are
left out by default: the trailer uses its own score, and procedural ambience beds (rel null) have no file). Needs ffmpeg and numpy."""
import json, math, subprocess, sys, os
import numpy as np
SR = 48000
a = sys.argv[1:]
if len(a) < 2: sys.exit(__doc__)
log = json.load(open(a[0])); out = a[1]; loops = '--loops' in a
secs = float(a[a.index('--seconds') + 1]) if '--seconds' in a else None
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
cache = {}
def decode(rel):
  if rel not in cache:
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(root, rel), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True)
    cache[rel] = np.frombuffer(r.stdout, dtype=np.float32).reshape(-1, 2) if r.returncode == 0 and r.stdout else None
  return cache[rel]
ev = [e for e in log['events'] if e.get('rel') and (loops or not e['loop']) and e['vt'] + e.get('in', 0) >= log['t0'] - 50]
end = secs if secs else max([(e['vt'] + max(e.get('in', 0), 0) - log['t0']) / 1000 + e['dur'] for e in ev] + [1])
mix = np.zeros((int(end * SR) + SR, 2), dtype=np.float32); n = 0
for e in ev:
  buf = decode(e['rel'])
  if buf is None: continue
  t = (e['vt'] + max(e.get('in', 0), 0) - log['t0']) / 1000; i = int(max(t, 0) * SR)
  p = max(-1, min(1, e.get('pan', 0))); l, r = math.cos((p + 1) * math.pi / 4), math.sin((p + 1) * math.pi / 4)
  seg = buf[:max(0, len(mix) - i)] * e.get('gain', 1) * np.array([l * 1.414, r * 1.414], dtype=np.float32)
  mix[i:i + len(seg)] += seg; n += 1
mix = np.clip(mix[:int(end * SR)], -1, 1)
pcm = (mix * 32767).astype('<i2')
import wave
with wave.open(out, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print(f'{out}: {n} sounds, {end:.1f} s')
