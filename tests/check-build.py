# Build and asset checks (no browser): every <script> in the built game compiles, the committed build matches src/, and every
# asset the game asks for exists. usage: python3 tests/check-build.py Shardfall_vX.Y.Z.html [--no-rebuild]
import json, os, re, subprocess, sys, tempfile, shutil
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(root)
game = sys.argv[1] if len(sys.argv) > 1 else sorted([f for f in os.listdir('.') if re.match(r'Shardfall_v[\d.]+\.html$', f)], key=lambda f: [int(x) for x in re.findall(r'\d+', f)])[-1]
fails = 0
def check(cond, msg):
  global fails
  print(('ok   ' if cond else 'FAIL ') + msg); fails += 0 if cond else 1

# 1. every script block compiles (parse only, nothing runs)
html = open(game, encoding='utf8').read(); scripts = re.findall(r'<script>([\s\S]*?)</script>', html)
with tempfile.TemporaryDirectory() as d:
  js = os.path.join(d, 'parse.js'); src = os.path.join(d, 'scripts.json'); json.dump(scripts, open(src, 'w'))
  open(js, 'w').write("const vm = require('vm'); const s = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')); let bad = 0;"
                      "s.forEach((t, i) => { try { new vm.Script(t, { filename: 'script' + i }); } catch (e) { bad++; console.log('script ' + i + ': ' + e.message); } });"
                      "console.log(s.length + ' scripts, ' + bad + ' with syntax errors'); process.exit(bad ? 1 : 0);")
  r = subprocess.run(['node', js, src], capture_output=True, text=True); print(r.stdout.strip())
  check(r.returncode == 0 and len(scripts) >= 3, f'all {len(scripts)} script blocks of {game} compile')

# 1b. no merge-conflict markers in the page or its sources (v0.127 shipped "<<<<<<< HEAD" in src/head.html, which split the <head> and left stray text in <body>)
bad = [f for f in ['src/head.html'] + [os.path.join('src', n) for n in sorted(os.listdir('src')) if n.endswith(('.js', '.html', '.css')) and n not in ('assets.js',)]
       if re.search(r'^(<<<<<<< |=======$|>>>>>>> )', open(f, encoding='utf8', errors='ignore').read(), re.M)]
check(not bad and not re.search(r'^(<<<<<<< |>>>>>>> )', html, re.M), 'no merge-conflict markers in the build or src/' + (': ' + ', '.join(bad) if bad else ''))

# 1c. every button action of the game is known to the online click filter (src/online.js), or is listed here as offline-only. The
# filter holds every action it does not know with "Not available online yet", so a new online feature whose buttons were never
# added to it silently did nothing online (playtest 2026-12-11: house deeds; 2026-12-12: ships, vendors, books, dye tubs, the phone
# Say button, the lesson length). A new button: add it to a set in src/online.js (OW_PAGE_ACTS when its handler already knows ONW),
# or here if it must stay held online.
OFFLINE_ONLY = {'allycmd', 'bagtidy', 'gqpay', 'hudmenu', 'ipnodrop', 'journal', 'kbclear', 'kbreset', 'optreset', 'mcharm', 'mgcancel', 'mgo', 'mgto',
                'pool', 'hobuy', 'hosell', 'honame', 'hopay', 'hoprepay', 'hodemolish', 'hostore', 'hosignback', 'hodown', 'horelease',   # MP-08h-08: the offline house (src/housing-offline.js)
                'qaccept', 'qpay', 'qturn', 'qwick', 'saveexport', 'savenow', 'saveretry', 'statlock', 'wipe', 'wipe2'}
acts = set()
for n in sorted(os.listdir('src')):
  if (n.endswith('.js') and n != 'online.js') or n == 'head.html':
    t = open(os.path.join('src', n), encoding='utf8', errors='ignore').read()
    acts |= set(re.findall(r"btn\('([a-z0-9]+)'", t)) | set(re.findall(r'data-a=\\?"([a-z0-9]+)', t))
online = open('src/online.js', encoding='utf8').read()
unknown = sorted(a for a in acts if a not in OFFLINE_ONLY and "'" + a + "'" not in online)
check(not unknown, f'every button action ({len(acts)}) is routed by the online click filter or listed as offline-only' + (': ' + ' '.join(unknown) if unknown else ''))

# 2. the committed build is exactly what build.sh makes from src/ (no drift between source and the published file)
if '--no-rebuild' not in sys.argv:
  v = re.match(r'Shardfall_v([\d.]+)\.html$', os.path.basename(game)).group(1)
  keep = game + '.committed'; shutil.copyfile(game, keep)
  try:
    r = subprocess.run(['sh', 'build.sh', v], capture_output=True, text=True)
    same = r.returncode == 0 and open(game, 'rb').read() == open(keep, 'rb').read()
    check(same, f'{game} is up to date with src/ (./build.sh {v} reproduces it byte for byte)')
  finally: shutil.move(keep, game)

# 2b. the release manifest (server/data/release.json: build id, protocol, rules hash, world and content hashes, schema) is the one build.sh and the server use
r = subprocess.run(['node', 'tools/release-manifest.js', '--check'], capture_output=True, text=True)
check(r.returncode == 0, 'server/data/release.json matches the build' + ('' if r.returncode == 0 else ': ' + (r.stderr or r.stdout).strip()))

# 3. the version inside the build matches its file name
v = re.match(r'Shardfall_v([\d.]+)\.html$', os.path.basename(game)).group(1)
check(('<title>Anniabreen Online v%s</title>' % v) in html, f'the page title names the build version v{v}')

# 4. audio: every take in the manifest has its WAV master and its web AAC copy; every music track has both copies
m = json.load(open('assets/audio/manifest.json')); takes = sorted({f for e in m['events'].values() for f in e['files']})
miss_wav = [f for f in takes if not os.path.isfile(os.path.join('assets/audio', f))]
miss_web = [f for f in takes if not os.path.isfile(os.path.join('assets/audio/web', os.path.splitext(f)[0] + '.m4a'))]
check(not miss_wav, f"{len(m['events'])} sound events, {len(takes)} takes: every WAV master present" + (f' (missing {miss_wav[:3]})' if miss_wav else ''))
check(not miss_web, f'every take has its web AAC copy' + (f' (missing {miss_web[:3]})' if miss_web else ''))
st = json.load(open('assets/music/v2.0.0/soundtrack.json')); tracks = st['tracks'] if isinstance(st, dict) and 'tracks' in st else st
miss_m = [t['id'] for t in tracks if not os.path.isfile('assets/music/v2.0.0/' + t['mp3']) or not os.path.isfile('assets/audio/web/music/%s.m4a' % t['id'])]
check(not miss_m, f'{len(tracks)} music tracks: MP3 and web copies present' + (f' (missing {miss_m})' if miss_m else ''))

# 5. art manifests: the bestiary is embedded with all its sheets; the pending equipment icons are tracked
bm = re.search(r'"mobs"\s*:\s*\[', html) or re.search(r'BESTIARY', html)
check(bool(bm), 'the bestiary manifest is embedded in the build')
mi = json.load(open('assets/equipment-icons/missing-icons.json'))
check(mi.get('count') == len(mi.get('items', [])), f"missing equipment icons tracked: {mi.get('count')} listed, {len(mi.get('items', []))} entries")
# every browser suite CI runs uses the runner's Google Chrome. Playwright's own Chromium is not installed on the runners, so a
# suite that launches without a browser path fails only after minutes, with "Executable doesn't exist ... chrome-headless-shell".
# (Cloud sessions have Playwright's Chromium, which is why a new suite can pass there and fail here.) ci.yml also sets CHROME.
ci = open('.github/workflows/ci.yml', encoding='utf8').read()
wl = re.search(r"for extra in (\[[^\]]*\])", open('tests/world-smoke/run.py', encoding='utf8').read())
suites = sorted(set(re.findall(r'python3 (tests/[\w/.-]+\.py)', ci)) | {'tests/world-smoke/' + n for n in (json.loads(wl.group(1).replace("'", '"')) if wl else [])})
unpinned = [t for t in suites if os.path.exists(t) and 'chromium.launch(' in open(t, encoding='utf8').read()
            and not re.search(r"google-chrome|environ(?:\.get\(|\[)\s*'CHROME'", open(t, encoding='utf8').read())]
check(not unpinned, f'{len(suites)} browser suites in CI launch Chrome by path (default /usr/bin/google-chrome, or the CHROME variable)'
      + (f': {unpinned} launch Playwright\'s own Chromium, which the runners do not have' if unpinned else ''))

print(fails and f'{fails} FAILED' or 'ALL PASS'); sys.exit(1 if fails else 0)
