#!/usr/bin/env python3
"""Marketing video factory, step 2: narration with the Michael voice (Kokoro TTS, voice am_michael, open weights, Apache-2.0).
usage: narrate.py <episode.json> <work dir>        writes WORK/voice/line_NN.wav (48 kHz mono) and WORK/voice/lines.json (start, duration, text)
The model files come from tools/marketing/get-voice.sh (KOKORO_DIR, default ~/.cache/kokoro). A line's "say" overrides its "text" for the voice
only (spelling a word the way it should be pronounced); subtitles always show "text". Each line starts at its "at" (seconds on the timeline)."""
import json, os, sys, subprocess
import numpy as np
if len(sys.argv) < 3: sys.exit(__doc__)
ep = json.load(open(sys.argv[1])); work = sys.argv[2]
out = os.path.join(work, 'voice'); os.makedirs(out, exist_ok=True)
kd = os.environ.get('KOKORO_DIR', os.path.expanduser('~/.cache/kokoro'))
from kokoro_onnx import Kokoro
import soundfile as sf
k = Kokoro(os.path.join(kd, 'kokoro-v1.0.int8.onnx'), os.path.join(kd, 'voices-v1.0.bin'))
v = ep.get('voice', {}); voice = v.get('name', 'am_michael'); speed = v.get('speed', 0.92)
res = []
for i, ln in enumerate(ep.get('lines', [])):
  s, sr = k.create(ln.get('say', ln['text']), voice=voice, speed=ln.get('speed', speed), lang='en-us')
  s = np.asarray(s, dtype=np.float32)
  nz = np.nonzero(np.abs(s) > 0.01)[0]                              # trim leading and trailing silence, keep 60 ms of air
  if len(nz): s = s[max(0, nz[0] - int(.06 * sr)): nz[-1] + int(.06 * sr)]
  raw = os.path.join(out, f'line_{i:02d}_raw.wav'); f = os.path.join(out, f'line_{i:02d}.wav')
  sf.write(raw, s, sr)
  subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-ar', '48000', '-ac', '1', f], check=True); os.remove(raw)
  res.append({'i': i, 'file': f, 'at': ln['at'], 'dur': round(len(s) / sr, 3), 'text': ln['text']})
  print(f"line {i}: {res[-1]['dur']:.2f} s at {ln['at']} s  {ln['text']}")
json.dump(res, open(os.path.join(out, 'lines.json'), 'w'), indent=1)
