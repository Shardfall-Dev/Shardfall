# Launch page checks (no browser): site/launch/ has its page, every local file it points at exists, it links the game and
# the wiki, it stays under a size budget, and it never uses classic-UO names. usage: python3 tests/check-site.py
import os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); d = os.path.join(root, 'site', 'launch')
fails = 0
def check(c, m):
  global fails
  print(('ok   ' if c else 'FAIL ') + m); fails += 0 if c else 1
html = open(os.path.join(d, 'index.html'), encoding='utf8').read()
css = open(os.path.join(d, 'launch.css'), encoding='utf8').read()
refs = set(re.findall(r'(?:src|href|poster)="([^"#:]+)"', html)) | set(re.findall(r'url\(([^)]+)\)', css))
local = [r for r in refs if not r.startswith(('../', 'http')) and not r.endswith('/')]
missing = [r for r in local if not os.path.exists(os.path.join(d, r))]
check(not missing, f'all {len(local)} local files the launch page uses exist ' + str(missing))
check('href="../"' in html and 'Play now' in html, 'Play now points at the site front page (always the latest build)')
# pages.yml copies the newest Shardfall_v*.html (not _offline) to the site root as index.html: that is what '../' opens
import glob
builds = [f for f in glob.glob(os.path.join(root, 'Shardfall_v*.html')) if '_offline' not in f]
check(len(builds) >= 1 and all(os.path.getsize(f) > 1_000_000 for f in builds), 'Play now target exists: the site root will serve ' + (os.path.basename(sorted(builds)[-1]) if builds else 'NO BUILD'))
check('../wiki/' in html, 'the page links the player wiki')
check(not re.search(r'ultima|\bUO\b|britannia|\bT2A\b', html + css, re.I), 'no classic-UO names on the page')
big = [(f, os.path.getsize(os.path.join(d, 'img', f))) for f in os.listdir(os.path.join(d, 'img')) if os.path.getsize(os.path.join(d, 'img', f)) > 4_000_000]
check(not big, 'no image over 4 MB ' + str(big))
check(len(html) < 40_000, 'page HTML under 40 KB')
sys.exit(1 if fails else 0)
