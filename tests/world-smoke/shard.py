# One CI shard of the Living World checks: run.py's own checks ("run.py") plus every file in run.py's list, dealt out in turn.
# usage: python3 tests/world-smoke/shard.py /abs/Shardfall_vX.Y.html <shard 1..N> <N> [/path/to/chrome]
import ast, os, re, subprocess, sys, time
here = os.path.dirname(os.path.abspath(__file__))
game, shard, total, rest = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
found = re.search(r"for extra in (\[[^\]]*\])", open(os.path.join(here, 'run.py'), encoding='utf-8').read())
if not found or not 1 <= shard <= total: sys.exit('shard.py: cannot read the file list in run.py, or bad shard number')
parts = ['run.py'] + ast.literal_eval(found.group(1))
failed = []
for name in parts[shard - 1::total]:
  print(f'::group::{name}', flush=True); t = time.time()
  code = subprocess.run([sys.executable, os.path.join(here, name), game, *rest], env={**os.environ, 'WORLD_CORE_ONLY': '1'}).returncode
  print(f'::endgroup::\n{name}: {"ok" if code == 0 else "FAILED"} in {time.time() - t:.0f} s', flush=True)
  if code: failed.append(name); print(f'::error::tests/world-smoke/{name} failed', flush=True)
sys.exit(1 if failed else 0)
