#!/bin/sh
# Fetches the Michael narration voice for the marketing factory: the Kokoro v1.0 TTS model (open weights, Apache-2.0) as ONNX files from the
# kokoro-onnx project's GitHub release, and the Python package that runs it. Files go to KOKORO_DIR (default ~/.cache/kokoro), never into the repo.
set -e
D="${KOKORO_DIR:-$HOME/.cache/kokoro}"; mkdir -p "$D"
U=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
for f in kokoro-v1.0.int8.onnx voices-v1.0.bin; do [ -s "$D/$f" ] || curl -fsSL -o "$D/$f" "$U/$f"; done
python3 -m pip install -q kokoro-onnx soundfile fonttools brotli pillow numpy
echo "voice ready in $D"
