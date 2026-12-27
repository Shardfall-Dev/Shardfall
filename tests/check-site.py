# Website checks (no browser): builds the official site (tools/site/build_site.js) into a temp folder and checks every page:
# the release gate is closed (no Play link, "Coming soon™"), no link to the game, no "Free" pricing claim, every local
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
  # Owner 2026-12-17: the website is the domain root and the offline test build is at /play/. The only allowed link into play/
  # is the labelled "offline" button from release.json (class "btn offline"); nothing links a game build file or says "Play now".
  hits = []
  for m in re.finditer(r'<a\b([^>]*)href="([^"#]*)"', h):
    attrs, u = m.group(1), m.group(2)
    if re.match(r'(https?:|mailto:)', u) or u == '': continue
    t = os.path.normpath(os.path.join(os.path.dirname(p), u)).replace(os.sep, '/')
    if re.search(r'Shardfall_v', u) or t.startswith('..'): hits.append(u)
    elif re.match(r'play(/|$)', t) and 'btn offline' not in attrs: hits.append(u)
  return hits
bad = {p: to_game(p, h) for p, h in pages.items()}
check(not any(bad.values()), 'no page links to the game (play/, Shardfall_v*.html) except the labelled offline test-build button ' + str({k: v for k, v in bad.items() if v}))
check(all(('Open beta' if gate.get('beta') else 'Coming soon™') in h for h in pages.values()), 'every page says the open beta is on (or "Coming soon™" without one)')
# Owner 2026-12-24: the open beta is playable by everyone: "Play now" (release.json "beta") is the clearest button, Discord second.
beta = gate.get('beta')
BETA = r'<a class="(?:btn beta|top-play)" href="%s">Play now</a>' % re.escape(beta['url']) if beta else r'(?!)'
if beta:
  mast = re.search(r'<div class="mast-actions">(.*?class="mast-discord">.*?</p>)</div>', pages['index.html'], re.S)
  check(bool(mast) and re.search(BETA, mast.group(1)) and 'class="discord-btn"' in mast.group(1) and mast.group(1).index('btn beta') < mast.group(1).index('discord-btn'), 'the home masthead has "Play now" first and Discord second')
  check(bool(mast) and all(w in mast.group(1) for w in ('Free open beta in your browser', '16+', '200 places', '50 online at once', 'wiped before launch', 'keep your character', 'beta cape and a title')), 'under the button: free open beta, 16+, the limits, that characters are wiped and what players keep')
  check(all(re.search(r'class="top-play"', h) for h in pages.values()), 'every page has "Play now" in its top bar')
check(all(not re.search(r'\bfree[- ]to[- ]play\b|\bfree forever\b|\bfree\b[^.<]{0,20}\bdownload', re.sub(r'<script.*?</script>', '', h, flags=re.S), re.I) for h in pages.values()), 'no promise about the launch price ("free to play", "free forever")')
check(not beta or not any(re.search(r'closed beta|no public (online )?realm|\(test\)', h, re.I) for h in pages.values() if 'class="since-beta"' not in h), 'no closed-beta or "no public realm" line is left while the beta is open')
check('href="wiki/index.html"' in pages['index.html'], 'the home page links the player wiki')
offb = re.findall(r'<a class="btn offline" href="([^"]+)">([^<]+)</a>', pages['index.html'])
check(gate.get('offline') is None or (offb and offb[0][0] == 'play/' and 'single-player' in offb[0][1].lower() and 'play now' not in offb[0][1].lower()), 'the offline test build has one labelled link (play/, says single-player, never "Play now") ' + str(offb[:1]))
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
  # what the browser fetches: stylesheets, scripts and fonts by href, pictures by src (a link to the full-size picture is not loaded)
  for u in re.findall(r'href="([^"#:]+\.(?:css|js|woff2))"', h) + re.findall(r'src="([^"#:]+\.(?:js|webp|svg|jpg|png))"', h):
    f = os.path.normpath(os.path.join(d, u))
    if f not in seen and os.path.exists(f): seen.add(f); total += os.path.getsize(f)
  return total
# first-load weight budget (STAGE1_PLAN §10.4): home 1.5 MB, an article 600 KB (images counted here are the ones in the HTML at load; lazy ones included, a safe upper bound)
check(weight(home, 'index.html') < 1_500_000, 'home page weight under 1.5 MB (%d KB)' % (weight(home, 'index.html') // 1000))
art = max((weight(h, p), p) for p, h in pages.items() if p not in ('index.html', 'screenshots/index.html'))
# the gallery: 45 lazy thumbnails (only those on screen load); its upper bound gets its own budget
check(weight(pages['screenshots/index.html'], 'screenshots/index.html') < 2_500_000, 'screenshot gallery under 2.5 MB with every thumbnail counted (%d KB)' % (weight(pages['screenshots/index.html'], 'screenshots/index.html') // 1000))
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
  check(wpages and not any(re.search(r'<a\b(?![^>]*btn offline)[^>]*href="[^"]*(?:play/|Shardfall_v)', h) for h in wpages.values()), 'no wiki page links to the game except the labelled offline button (release gate)')
  check(wpages and not any(re.search(r'closed beta|no public (online )?realm|Play the game|\bfree (to play|forever|download)|free-to-play|unofficial|fan-built', re.sub(r'<table.*?</table>', '', h, flags=re.S), re.I) for h in wpages.values()), 'no closed-beta, "Free to play" or "unofficial" wording in the wiki')
  check(wpages and not any(re.search(r'despise|destard|deceit', h, re.I) for h in wpages.values()), 'no classic dungeon names in the wiki')
  m = re.search(r'(\d+) creatures', wpages.get('index.html', ''))
  check(m and int(m.group(1)) >= 70, 'the bestiary lists the full creature set (' + (m.group(1) if m else '?') + ')')
  check(wpages and all('assets/css/site.css' in h and 'class="masthead' in h and 'id="contents"' in h for h in wpages.values()), "every wiki page wears the site's shell (stylesheet, masthead, contents)")
  check(wpages and all(('Open beta' if gate.get('beta') else 'Coming soon™') in h for h in wpages.values()), 'every wiki page says the open beta is on')
  c = subprocess.run(['node', os.path.join(root, 'tools', 'wiki', 'coverage.js'), wd], capture_output=True, text=True)
  check(c.returncode == 0, 'every FEATURE_STATUS row has a wiki entry and every wiki link and anchor resolves ' + (c.stderr or c.stdout).strip()[:400])
finally:
  pass
# The news panel (site/admin, Sveltia CMS) writes YAML the hand-made files never used: the front matter reader must take it.
js = r"""const md = require(process.argv[1]);
const t = '---\ntitle: "Gold: where it goes"\ndate: 2026-12-17\nstandfirst: >-\n  Smiths have orders,\n  and gold goes somewhere.\nrows:\n  - A4\n  - D1\nvoice: \'Clerk\'\'s hand\'\nlong: a plain value\n  folded onto two lines\nstatus: [playable-offline, online-verified]\n---\nBody';
console.log(JSON.stringify(md.parseFrontMatter(t).fm));"""
fmr = subprocess.run(['node', '-e', js, os.path.join(root, 'tools/site/markdown.js')], capture_output=True, text=True)
want = {'title': 'Gold: where it goes', 'date': '2026-12-17', 'standfirst': 'Smiths have orders, and gold goes somewhere.', 'rows': ['A4', 'D1'], 'voice': "Clerk's hand", 'long': 'a plain value folded onto two lines', 'status': ['playable-offline', 'online-verified']}
check(fmr.returncode == 0 and json.loads(fmr.stdout or '{}') == want, 'front matter reads the news panel\'s YAML (quotes, block lists, folded text) ' + (fmr.stderr or fmr.stdout).strip()[:300])
adm = open(os.path.join(root, 'site/admin/config.yml'), encoding='utf8').read()
check('folder: site/content/news' in adm and 'repo: Shardfall-Dev/Shardfall' in adm and "@sveltia/cms@" in open(os.path.join(root, 'site/admin/index.html'), encoding='utf8').read(), 'the news panel (site/admin) points at site/content/news in this repository')

# ---- Website remediation 2026-12-16 (docs/audits/LAUNCH_WEBSITE_QA_2026-12-16.md): these problems must not come back ----
cfg = json.load(open(os.path.join(root, 'site/content/site.json')))
SITE, WIKI = cfg['origin'] + cfg['launch'], cfg['origin'] + cfg['wiki']
def metas(h):
  return re.findall(r'<link rel="canonical" href="([^"]+)"', h) + re.findall(r'<meta property="og:(?:url|image)" content="([^"]+)"', h) + re.findall(r'<meta name="twitter:image" content="([^"]+)"', h)
bad = {p: [u for u in metas(h) if not u.startswith(SITE)] for p, h in pages.items()}
check(not any(bad.values()), f'every site canonical, og:url, og:image and twitter:image is on {SITE} ' + str({k: v for k, v in bad.items() if v})[:300])
badw = {p: [u for u in metas(h) if not (u.startswith(WIKI) or u.startswith(SITE))] for p, h in wpages.items()}
check(wpages and not any(badw.values()), f'every wiki canonical and og URL is on {cfg["origin"]} ' + str({k: v for k, v in badw.items() if v})[:300])
allhtml = list(pages.values()) + list(wpages.values())
check(not any('github.io' in ''.join(metas(h)) + ''.join(re.findall(r'<script type="application/ld\+json">(.*?)</script>', h)) for h in allhtml), 'no old development host in canonical, Open Graph or structured data')
sm = open(os.path.join(out, 'sitemap.xml'), encoding='utf8').read(); locs = re.findall(r'<loc>([^<]+)</loc>', sm)
check(locs and all(u.startswith(SITE) for u in locs) and SITE + 'news/' in locs and SITE + 'screenshots/' in locs, f'sitemap.xml: {len(locs)} URLs, all on {SITE}, incl. the news archive and the gallery')
wsm = os.path.join(wd, 'sitemap.xml')
check(os.path.exists(wsm) and all(u.startswith(WIKI) for u in re.findall(r'<loc>([^<]+)</loc>', open(wsm).read())), 'the wiki writes its own sitemap.xml on the same origin')
ld = [json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', pages['index.html'])]
check(any(o.get('@type') == 'VideoGame' and o.get('url') == SITE for o in ld), 'home structured data: a VideoGame on the public address')
def text(h): return re.sub(r'<[^>]+>', ' ', re.sub(r'<(script|style|head)\b.*?</\1>', ' ', h, flags=re.S))
INTERNAL = r'\(rows? [A-G]\d|\b[Rr]ows?:?\s+[A-Za-z]{1,3}\d{1,2}\b|\b[Rr]ows?\s+[A-Z]\d{1,2}(?:\s*(?:,|and|to|&)\s*[A-Z]\d{1,2})+|\b[A-G]\d{1,2}(?:, [A-G]\d{1,2}){2,}\b|\b[A-G]\d{1,2} to [A-G]\d{1,2}\b|\bFEATURE_STATUS\b|\bPR\s?#\d+|\(#\d{3}|\b(?:S[1-7]-\d|PL-\d+|CRAFT-\d+[a-z]?|SBX-\d+|UOR-\d+|MP-\d\d-\d\d|QA-\d{3})\b|\b(?:src|server|shared|tools|docs|tests)/[\w./-]+\.(?:js|ts|md|py|json)\b|\bthe owner (?:decided|said|chose)|none (?:is )?invented'
leaks = {p: m.group(0) for p, h in list(pages.items()) + [('wiki/' + k, v) for k, v in wpages.items()] for m in [re.search(INTERNAL, text(h))] if m}
rowcells = {p: m.group(0) for p, h in pages.items() for m in [re.search(r'<td[^>]*>\s*[A-G]\d+(?:,\s*[A-G]\d+)*\s*</td>|<th[^>]*>\s*Rows?\s*</th>', h)] if m}
check(not rowcells, 'no feature-row id columns in public tables ' + str(rowcells)[:300])
check(not leaks, 'no internal references (feature-row ids, PR numbers, task ids, repository paths) in player-facing text ' + str(leaks)[:400])
dispatches = sorted(f[:-3] for f in os.listdir(os.path.join(root, 'site/content/news')) if f.endswith('.md') and f != 'index.md')
arch = pages.get('news/index.html', '')
check(re.search(r'<p class="mast-discord"><a class="discord-btn" href="https://discord\.gg/\w+"', home), 'the home masthead carries the Discord invite button (seen on a phone without scrolling)')
check(dispatches and all(f'{d}.html"' in arch for d in dispatches), f'the news archive links every dispatch ({len(dispatches)})')
check('INDEX' not in text(home) and '>index<' not in arch.lower(), 'no "index" pseudo-dispatch on the home page or the archive')
shots = json.load(open(os.path.join(root, 'site/content/screenshots.json')))
gal = pages.get('screenshots/index.html', '')
check(gal.count('<figure class="shot"') == len(shots) and 'in preparation' not in gal, f'the gallery shows every screenshot record ({gal.count("<figure class=" + chr(34) + "shot")} of {len(shots)})')
ways = re.search(r'<h2>Four ways to live</h2>(.*?)</section>', home, re.S)
check(ways and len(re.findall(r'class="way-foot"><a href=', ways.group(1))) == 4 and 'class="pending"' not in ways.group(1), 'all four "ways to live" cards link to a real page')
check(all(len(re.findall(r'<h1[ >]', h)) == 1 for h in pages.values()), 'every site page has exactly one h1')
check(not any(re.search(r'<title>([^<]*) · \1</title>', h) or h.count('Anniabreen Online Wiki · Anniabreen Online Wiki') for h in allhtml), 'no doubled page titles')
check('class="side-close"' in home and 'aria-expanded="false"' in home, 'the contents drawer has a close control and an expanded state')
check('aspect-ratio:9/16' in open(os.path.join(root, 'site/src/css/site.css')).read(), 'the video box keeps its 9:16 shape while loading')
# Release gate fixtures: the open state is built from a throwaway file, never by changing site/content/release.json.
def build_fixture(rel):
  fx = tempfile.mkdtemp(); fp = os.path.join(fx, 'release.json'); json.dump(rel, open(fp, 'w'))
  r = subprocess.run(['node', os.path.join(root, 'tools/site/build_site.js'), os.path.join(fx, 'out'), '--release=' + fp], capture_output=True, text=True)
  return r, fx
r, fx = build_fixture({'gate': 'open', 'message': 'Now open', 'playUrl': 'https://play.example.test/'})
oh = open(os.path.join(fx, 'out', 'index.html'), encoding='utf8').read() if r.returncode == 0 else ''
check(r.returncode == 0 and 'href="https://play.example.test/"' in oh and 'Play now' in oh, 'open-gate fixture: the Play button links to the fixture realm')
r, fx = build_fixture({'gate': 'open', 'message': 'Now open', 'playUrl': None})
check(r.returncode != 0, 'open-gate fixture without a play URL fails the build')
r, fx = build_fixture({'gate': 'open', 'message': 'Now open', 'playUrl': 'http://play.example.test/'})
check(r.returncode != 0, 'open-gate fixture with a non-HTTPS play URL fails the build')
r, fx = build_fixture({'gate': 'ajar', 'message': 'x', 'playUrl': None})
check(r.returncode != 0, 'an unknown gate state fails the build')
shutil.rmtree(wd, ignore_errors=True)

# Owner 2026-12-17: site at the root, old /launch/ addresses and the old root game file redirect (tools/site/root_files.js).
rf = subprocess.run(['node', os.path.join(root, 'tools/site/root_files.js'), out], capture_output=True, text=True)
lr = os.path.join(out, 'launch')
stub = open(os.path.join(lr, 'faq.html'), encoding='utf8').read() if os.path.exists(os.path.join(lr, 'faq.html')) else ''
check(rf.returncode == 0 and f'url={SITE}faq.html' in stub and 'noindex' in stub and os.path.exists(os.path.join(lr, 'index.html')), 'old /launch/ pages redirect to the same page at the root (launch/faq.html -> /faq.html)')
gstubs = [f for f in os.listdir(out) if f.startswith('Shardfall_v')]
check(gstubs and all('/play/' in open(os.path.join(out, f)).read() for f in gstubs), 'the old root game file redirects to /play/ ' + str(gstubs))
rb = open(os.path.join(out, 'robots.txt')).read() if os.path.exists(os.path.join(out, 'robots.txt')) else ''
check(f'Sitemap: {SITE}sitemap.xml' in rb and 'Disallow: /play/' in rb, 'robots.txt lists the sitemaps and keeps search engines out of /play/')
nf = open(os.path.join(out, '404.html'), encoding='utf8').read()
check('<base href="/">' in nf and "location.replace('/play/'" in nf, 'the root 404 page resolves its assets from / and forwards old game and /launch/ addresses')
# Owner 2026-12-17 ("noone is able to play it"): Pages publishes the game only encrypted behind a password page; the password is
# the PLAY_PASSWORD secret, never in the repository; without it no game is published at all.
py = open(os.path.join(root, '.github/workflows/pages.yml'), encoding='utf8').read()
check('tools/site/lock_game.js' in py and 'secrets.PLAY_PASSWORD' in py and not re.search(r'cp "\$GAME"|cp \$GAME', py), 'pages.yml publishes the game only through the password lock (secret PLAY_PASSWORD)')
gfile = sorted(f for f in os.listdir(root) if f.startswith('Shardfall_v') and f.endswith('.html') and '_offline' not in f)[-1]
lk = tempfile.mkdtemp(prefix='lock-')
env0 = {k: v for k, v in os.environ.items() if k != 'PLAY_PASSWORD'}
subprocess.run(['node', os.path.join(root, 'tools/site/lock_game.js'), os.path.join(root, gfile), os.path.join(lk, 'closed')], env=env0, capture_output=True, check=True)
subprocess.run(['node', os.path.join(root, 'tools/site/lock_game.js'), os.path.join(root, gfile), os.path.join(lk, 'open')], env=dict(env0, PLAY_PASSWORD='check-site-test'), capture_output=True, check=True)
ci, oi = (open(os.path.join(lk, d, 'index.html'), encoding='utf8').read() for d in ('closed', 'open'))
bins = [f for f in os.listdir(os.path.join(lk, 'open')) if re.fullmatch(r'game\.[0-9a-f]{12}\.bin', f)]
check(len(bins) == 1 and bins[0] in oi, 'the locked page names its own game file (game.<salt>.bin), so a cached page never pairs with another publish')
gb = open(os.path.join(lk, 'open', bins[0] if bins else 'game.bin'), 'rb').read() if bins else b'Anniabreen'
check(not any(f.endswith('.bin') for f in os.listdir(os.path.join(lk, 'closed'))) and '.bin' not in ci, 'without a password the lock publishes a closed page and no game')
check(len(ci) < 20000 and len(oi) < 20000 and 'check-site-test' not in oi and b'Anniabreen' not in gb and 'noindex' in oi, 'the locked page holds no game and no password; game.bin is encrypted')
# ---- Search ranking (SEO, 2026-12-18): titles, descriptions and structured data that search engines read ----
# Trademarks are never keywords: the title, description, Open Graph and structured data of the home page use generic words.
def head_of(h): return re.search(r'<head>.*?</head>', h, re.S).group(0)
hh = head_of(home)
check(not re.search(r'ultima|\bUO\b', hh, re.I), 'home <head> (title, description, Open Graph, structured data) names no trademark')
check(re.search(r'<title>Anniabreen Online[^<]*MMORPG[^<]*</title>', home) is not None, 'the home title leads with the name and says MMORPG')
def desc_of(h): return re.search(r'<meta name="description" content="([^"]*)"', h).group(1)
weak = {p: len(desc_of(h)) for p, h in list(pages.items()) + [('wiki/' + k, v) for k, v in wpages.items()] if p != '404.html' and not 70 <= len(desc_of(h)) <= 175}
check(not weak, 'every description is 70 to 175 characters ' + str(weak)[:300])
junk = {p: desc_of(h)[:60] for p, h in list(pages.items()) + [('wiki/' + k, v) for k, v in wpages.items()] if re.search(r'Playable|Online · verified|In testing|On this page', desc_of(h))}
check(not junk, 'no description is made of badge or contents-list words ' + str(junk)[:300])
alld = [desc_of(h) for p, h in list(pages.items()) + [('wiki/' + k, v) for k, v in wpages.items()] if p != '404.html']
check(len(set(alld)) == len(alld), 'every page and wiki page has its own description')
long_t = {p: len(re.search(r'<title>(.*?)</title>', h).group(1)) for p, h in list(pages.items()) + [('wiki/' + k, v) for k, v in wpages.items()] if len(re.search(r'<title>(.*?)</title>', h).group(1)) > 80}
check(not long_t, 'no title over 80 characters ' + str(long_t))
def lds(h): return [json.loads(x.replace('\\u003c', '<')) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>', h)]
check(all(lds(h) is not None for h in allhtml), 'all structured data parses as JSON')
hl = lds(home); kinds = {o.get('@type') for o in hl}
check({'Organization', 'WebSite', 'VideoGame'} <= kinds, 'home structured data: Organization, WebSite and VideoGame ' + str(kinds))
vg = next(o for o in hl if o.get('@type') == 'VideoGame')
check(vg.get('applicationCategory') == 'Game' and vg.get('publisher') and vg.get('screenshot') and 'offers' not in vg and 'datePublished' not in vg, 'VideoGame names category, publisher and screenshots and states no price or date (FEATURE_TRUTH)')
inner = [p for p, h in pages.items() if p not in ('index.html', '404.html') and 'noindex' not in h]
nobc = [p for p in inner if not any(o.get('@type') == 'BreadcrumbList' for o in lds(pages[p]))]
check(not nobc, 'every indexable inner page has BreadcrumbList data ' + str(nobc[:5]))
nobw = [k for k, v in wpages.items() if not any(o.get('@type') == 'BreadcrumbList' for o in lds(v))]
check(not nobw, 'every wiki page has BreadcrumbList data ' + str(nobw[:5]))
check(all('name="robots" content="index,follow,max-image-preview:large"' in pages[p] for p in inner) and all('noindex' in h for p, h in pages.items() if 'in preparation' in h), 'indexable pages allow large image previews; chapters in preparation stay noindex')
check(all(f'<link rel="canonical" href="' in h and 'name="twitter:image:alt"' in h and 'property="og:locale"' in h for h in pages.values()), 'every page has canonical, og:locale and twitter:image:alt')
lm = re.findall(r'<lastmod>([^<]+)</lastmod>', sm)
check(lm and all(re.fullmatch(r'\d{4}-\d\d-\d\d', x) for x in lm), f'the sitemap gives each dispatch its date as lastmod ({len(lm)})')
check(not any('/play/' in u or '/admin/' in u or u.endswith('404.html') for u in locs), 'the sitemap lists neither /play/, /admin/ nor the 404 page')
# Visitor counting + search verification (owner 2026-12-19, tools/site/analytics.js): off while site.json is empty, exact tags when filled, bad values refused.
sj = json.load(open(os.path.join(root, 'site/content/site.json')))
on = bool((sj.get('analytics') or {}).get('cloudflareToken'))
check(all(('cloudflareinsights.com' in h) == on for h in pages.values()), 'the Cloudflare beacon is on every page when a token is set, and on none when not')
check(all('foot-legal">We count visits' in h for h in pages.values()) if on else all('We count visits' not in h for h in pages.values()), 'the footer says visits are counted (no cookies) exactly while the beacon is on')
nj = lambda c: subprocess.run(['node', '-e', "const a=require(process.argv[1]);process.stdout.write(a.headExtra(JSON.parse(process.argv[2])))", os.path.join(root, 'tools/site/analytics.js'), json.dumps(c)], capture_output=True, text=True)
t = 'ab12' * 8
x = nj({'analytics': {'cloudflareToken': t}, 'verification': {'google': 'G-abc_12345', 'bing': 'ABCDEF0123'}})
check(x.returncode == 0 and f'data-cf-beacon=\'{{"token":"{t}"}}\'' in x.stdout and 'google-site-verification' in x.stdout and 'msvalidate.01' in x.stdout, 'analytics.js writes the beacon and both verification tags')
check(nj({}).stdout == '' and nj({'analytics': {'cloudflareToken': 'nope'}}).returncode != 0, 'analytics.js writes nothing when empty and refuses a malformed token')
gfile = (sj.get('verification') or {}).get('googleFile')
check(not gfile or open(os.path.join(out, gfile)).read() == f'google-site-verification: {gfile}\n', 'the Search Console verification file is written at the site root')
sys.exit(1 if fails else 0)
