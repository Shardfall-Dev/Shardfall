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
# Release gate (owner 2026-12-14): no public Play link until launch; the button says "Coming December 2026"; no "Free" wording.
# The game itself stays at the Pages root for dev/QA and the owner's playtest link, it just is not linked from this page.
check('Coming December 2026' in html, 'public Play is closed and labelled "Coming December 2026"')
check(not re.search(r'<a\b[^>]*href="\.\./?(index\.html)?"', html), 'no link from the page to the game (Pages root)')
check(not re.search(r'Play now|\bfree\b', html, re.I), 'no "Play now" and no "Free" wording')
check('../wiki/' in html, 'the page links the player wiki')
# Owner decision 2026-12-14: the page may name "Ultima Online" / "UO" descriptively (nominative reference) and must say it is independent.
# Everything else from the classic game stays banned: places, factions, creatures, logos.
txt = re.sub(r'Ultima Online|\bUO\b', '', html + css)
check(not re.search(r'ultima|britannia|britain|trammel|felucca|brit\b|lord british|minoc\b|yew\b|skara|moonglow|vesper|magincia|ilshenar|malas|tokuno|t2a|origin systems|garriott|starr long|ophidian|mondain|\bOSI\b', txt, re.I), 'no classic-UO place or IP names on the page')
check('Ultima Online' in html, 'the page names Ultima Online as the inspiration')
check(re.search(r'independent game.{0,120}not affiliated with', html, re.I | re.S) and 'Electronic Arts' in html and 'Broadside' in html, 'disclaimer: independent, not affiliated with EA / Broadside')
check(not re.search(r'<img[^>]*(ultima|uo[_-]|britannia)', html, re.I), 'no classic-UO images')
big = [(f, os.path.getsize(os.path.join(d, 'img', f))) for f in os.listdir(os.path.join(d, 'img')) if os.path.getsize(os.path.join(d, 'img', f)) > 4_000_000]
check(not big, 'no image over 4 MB ' + str(big))
check(len(html) < 40_000, 'page HTML under 40 KB')
sys.exit(1 if fails else 0)
