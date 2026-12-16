# Website checks (no browser): builds the official site (tools/site/build_site.js) into a temp folder and checks every page:
# the release gate is closed (no Play link, "Coming December 2026"), no link to the game, no "Free" pricing claim, every local
# file exists, no classic-UO place or IP names, the independent/not-affiliated line, size budgets, unique titles, alt text.
# usage: python3 tests/check-site.py
import os, re, subprocess, sys, tempfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fails = 0
def check(c, m):
  global fails
  print(('ok   ' if c else 'FAIL ') + m); fails += 0 if c else 1
out = os.path.join(tempfile.mkdtemp(), 'launch')
r = subprocess.run(['node', os.path.join(root, 'tools/site/build_site.js'), out], capture_output=True, text=True)
print(r.stdout.strip()); print(r.stderr.strip()) if r.stderr.strip() else None
check(r.returncode == 0, 'the site builds (unknown FEATURE_STATUS rows, missing files and game links fail the build)')
if r.returncode:
  sys.exit(1)
pages = {}
for d, _, fs in os.walk(out):
  for f in fs:
    if f.endswith('.html'): pages[os.path.relpath(os.path.join(d, f), out)] = open(os.path.join(d, f), encoding='utf8').read()
check('index.html' in pages and '404.html' in pages and os.path.exists(os.path.join(out, 'sitemap.xml')), f'{len(pages)} pages incl. home, 404 and sitemap.xml')
# Release gate (owner 2026-12-14, site/content/release.json): no public Play link until launch.
import json
gate = json.load(open(os.path.join(root, 'site/content/release.json')))
check(gate['gate'] == 'closed' and not gate.get('playUrl'), 'release gate is closed in site/content/release.json')
def to_game(p, h):
  hits = []
  for u in re.findall(r'<a\b[^>]*href="([^"#]*)"', h):
    if re.match(r'(https?:|mailto:)', u) or u == '': continue
    t = os.path.normpath(os.path.join(os.path.dirname(p), u))
    if t.startswith('..') and re.fullmatch(r'(\.\./)+(index\.html)?', u + ('' if u.endswith('/') or u.endswith('.html') else '/')) and not u.rstrip('/').endswith('wiki'): hits.append(u)
    if re.search(r'Shardfall_v|(^|/)play/', u): hits.append(u)
  return hits
bad = {p: to_game(p, h) for p, h in pages.items()}
check(not any(bad.values()), 'no page links to the game (Pages root, /play/, Shardfall_v*.html) ' + str({k: v for k, v in bad.items() if v}))
check(all('Coming December 2026' in h for h in pages.values()), 'every page carries "Coming December 2026"')
check(all(not re.search(r'Play now|\bfree[- ]to[- ]play\b|\bfor free\b|\bfree (game|in your browser|to play)\b|\bfree\b[^.<]{0,20}\b(download|account)', re.sub(r'<script.*?</script>', '', h, flags=re.S), re.I) for h in pages.values()), 'no "Play now" and no "Free" pricing wording')
check('../wiki/' in pages['index.html'], 'the home page links the player wiki')
home = pages['index.html']
# Owner decision 2026-12-14: pages may name "Ultima Online" / "UO" descriptively and must say the game is independent.
check('Ultima Online' in home, 'the home page names Ultima Online as the inspiration')
check(all(re.search(r'independent game.{0,120}not affiliated with', h, re.I | re.S) and 'Electronic Arts' in h and 'Broadside' in h for h in pages.values()), 'every page: independent, not affiliated with EA / Broadside')
ban = r'ultima|britannia|britain|trammel|felucca|brit\b|lord british|minoc\b|yew\b|skara|moonglow|vesper|magincia|ilshenar|malas|tokuno|t2a|origin systems|garriott|starr long|ophidian|mondain|\bOSI\b|despise|destard|deceit'
for p, h in pages.items():
  txt = re.sub(r'<script.*?</script>|<style.*?</style>', '', h, flags=re.S); txt = re.sub(r'Ultima Online|\bUO\b', '', re.sub(r'<[^>]+>', ' ', txt))
  m = re.search(ban, txt, re.I)
  check(not m, f'{p}: no classic-UO place or IP names' + (f' (found "{m.group(0)}")' if m else ''))
titles = [re.search(r'<title>(.*?)</title>', h).group(1) for h in pages.values()]
check(len(set(titles)) == len(titles), 'every page has its own title')
check(all(re.search(r'<meta name="description" content="[^"]{20,}"', h) and 'rel="canonical"' in h and 'property="og:image" content="https://' in h for h in pages.values()), 'description, canonical and absolute Open Graph image on every page')
noalt = [p for p, h in pages.items() if re.search(r'<img\b(?![^>]*\balt=)', h)]
check(not noalt, 'every image has an alt attribute ' + str(noalt))
check(all(len(re.findall(r'<h1[ >]', h)) == 1 for h in pages.values()), 'exactly one h1 per page')
check(all(len(h) < 60_000 for h in pages.values()), 'each page HTML under 60 KB')
def weight(h, rel):
  total = len(h); seen = set(); d = os.path.dirname(os.path.join(out, rel))
  for u in re.findall(r'(?:src|href)="([^"#:]+\.(?:css|js|woff2|webp|svg|jpg|png))"', h):
    if 'media/launch/trailer' in u: continue
    f = os.path.normpath(os.path.join(d, u))
    if f not in seen and os.path.exists(f): seen.add(f); total += os.path.getsize(f)
  return total
# first-load weight budget (STAGE1_PLAN §10.4): home 1.5 MB, an article 600 KB (images counted here are the ones in the HTML at load; lazy ones included, a safe upper bound)
check(weight(home, 'index.html') < 1_500_000, 'home page weight under 1.5 MB (%d KB)' % (weight(home, 'index.html') // 1000))
art = max((weight(h, p), p) for p, h in pages.items() if p not in ('index.html',))
check(art[0] < 900_000, f'heaviest inner page under 900 KB ({art[1]} {art[0] // 1000} KB)')
big = [f for d, _, fs in os.walk(out) for f in fs if os.path.getsize(os.path.join(d, f)) > 4_000_000]
check(not big, 'no file over 4 MB ' + str(big))
# Wiki (S5-2/S5-3): built from the game's own data; release gate and branding rules apply to it too.
import shutil
wd = tempfile.mkdtemp()
try:
  r = subprocess.run(['node', os.path.join(root, 'tools', 'wiki', 'build_wiki.js'), wd], capture_output=True, text=True)
  check(r.returncode == 0, 'the wiki builds ' + (r.stderr or '')[:200])
  wpages = {f: open(os.path.join(wd, f), encoding='utf8').read() for f in os.listdir(wd) if f.endswith('.html')} if r.returncode == 0 else {}
  check(wpages and not any(re.search(r'<a\b[^>]*href="\.\./?(index\.html)?"', h) for h in wpages.values()), 'no wiki page links to the game (release gate)')
  check(wpages and not any(re.search(r'\bPlay now\b|Play the game|\bfree (to play|in your|forever|download)|free-to-play|unofficial|fan-built', re.sub(r'<table.*?</table>', '', h, flags=re.S), re.I) for h in wpages.values()), 'no "Play now", "Free to play" or "unofficial" wording in the wiki')
  check(wpages and not any(re.search(r'despise|destard|deceit', h, re.I) for h in wpages.values()), 'no classic dungeon names in the wiki')
  m = re.search(r'(\d+) creatures', wpages.get('index.html', ''))
  check(m and int(m.group(1)) >= 70, 'the bestiary lists the full creature set (' + (m.group(1) if m else '?') + ')')
  check(wpages and all('assets/css/site.css' in h and 'class="masthead' in h and 'id="contents"' in h for h in wpages.values()), "every wiki page wears the site's shell (stylesheet, masthead, contents)")
  check(wpages and all('Coming December 2026' in h for h in wpages.values()), 'every wiki page carries "Coming December 2026"')
  c = subprocess.run(['node', os.path.join(root, 'tools', 'wiki', 'coverage.js'), wd], capture_output=True, text=True)
  check(c.returncode == 0, 'every FEATURE_STATUS row has a wiki entry and every wiki link and anchor resolves ' + (c.stderr or c.stdout).strip()[:400])
finally:
  shutil.rmtree(wd, ignore_errors=True)
# The news panel (site/admin, Sveltia CMS) writes YAML the hand-made files never used: the front matter reader must take it.
js = r"""const md = require(process.argv[1]);
const t = '---\ntitle: "Gold: where it goes"\ndate: 2026-12-17\nstandfirst: >-\n  Smiths have orders,\n  and gold goes somewhere.\nrows:\n  - A4\n  - D1\nvoice: \'Clerk\'\'s hand\'\nlong: a plain value\n  folded onto two lines\nstatus: [playable-offline, online-verified]\n---\nBody';
console.log(JSON.stringify(md.parseFrontMatter(t).fm));"""
fmr = subprocess.run(['node', '-e', js, os.path.join(root, 'tools/site/markdown.js')], capture_output=True, text=True)
want = {'title': 'Gold: where it goes', 'date': '2026-12-17', 'standfirst': 'Smiths have orders, and gold goes somewhere.', 'rows': ['A4', 'D1'], 'voice': "Clerk's hand", 'long': 'a plain value folded onto two lines', 'status': ['playable-offline', 'online-verified']}
check(fmr.returncode == 0 and json.loads(fmr.stdout or '{}') == want, 'front matter reads the news panel\'s YAML (quotes, block lists, folded text) ' + (fmr.stderr or fmr.stdout).strip()[:300])
adm = open(os.path.join(root, 'site/admin/config.yml'), encoding='utf8').read()
check('folder: site/content/news' in adm and 'repo: Shardfall-Dev/Shardfall' in adm and "@sveltia/cms@" in open(os.path.join(root, 'site/admin/index.html'), encoding='utf8').read(), 'the news panel (site/admin) points at site/content/news in this repository')
sys.exit(1 if fails else 0)
