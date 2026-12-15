#!/usr/bin/env python3
"""Turn shoot.js output into the site's files (task S4-2).
python3 tools/site/capture/finalize.py [--src /tmp/site-shots] [--originals /mnt/project-files/website/shots]
Reads SRC/records.json and SRC/shots/*.png. Writes WebP sizes to site/media/shots/ (1600/800/400 for scenes, native + half for the
sprite figures), merges the records into site/content/screenshots.json (existing records are kept; an alias record reuses another
shot's files), copies the full-size originals to the project files (never deployed) and writes tools/site/capture/STATUS.json
(shots not captured, with the reason). PNGs are saved without optimisation; WebP uses method 4."""
import json, os, shutil, sys
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
a = sys.argv[1:]; arg = lambda k, d: a[a.index('--' + k) + 1] if '--' + k in a else d
SRC = arg('src', '/tmp/site-shots'); ORIG = arg('originals', '/mnt/project-files/website/shots')
MEDIA = os.path.join(ROOT, 'site/media/shots'); CONTENT = os.path.join(ROOT, 'site/content/screenshots.json')
os.makedirs(MEDIA, exist_ok=True); os.makedirs(ORIG, exist_ok=True)
recs = json.load(open(os.path.join(SRC, 'records.json')))
site = json.load(open(CONTENT)) if os.path.exists(CONTENT) else []
byid = {r['id']: r for r in site}
status = []
def webp(im, path, w=None):
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(path, 'WEBP', quality=80, method=4); return im.size
for r in recs:
    if r.get('alias') or r.get('status'): continue
    f = os.path.join(SRC, 'shots', r['id'] + '.png')
    if not os.path.exists(f): continue
    im = Image.open(f).convert('RGB'); shutil.copy(f, os.path.join(ORIG, r['id'] + '.png'))
    if r.get('crop'):   # sprite figure: a tall crop around the hero (the camera always centres on them)
        cw, ch = r['crop']; cx, cy = im.width // 2, round(im.height * .5); im = im.crop((cx - cw // 2, cy - ch // 2, cx + cw // 2, cy + ch // 2))
        webp(im, f"{MEDIA}/{r['id']}-480.webp"); w, h = webp(im, f"{MEDIA}/{r['id']}-240.webp", 240); sizes = [480, 240]; main = 480; fw, fh = im.size
    else:
        if im.width == 2562: im = im.crop((1, 0, 2561, 1440))
        for w in (1600, 800, 400): webp(im, f"{MEDIA}/{r['id']}-{w}.webp", w)
        sizes = [1600, 800, 400]; main = 1600; fw, fh = 1600, round(im.height * 1600 / im.width)
    byid[r['id']] = {'id': r['id'], 'file': f"shots/{r['id']}-{main}.webp", 'title': r['title'], 'place': r.get('place', ''), 'caption': r['caption'], 'chapter': r['chapter'],
        'build': r['build'], 'commit': r['commit'], 'captured_utc': r['captured_utc'], 'method': r['method'], 'staged': r['staged'], 'staging_note': r.get('staging_note', ''),
        'hud': r['hud'], 'label': r.get('label', ''), 'sizes': sizes, 'w': fw, 'h': fh}
for r in recs:
    if r.get('alias') and r['alias'] in byid:
        s = dict(byid[r['alias']]); s.update(id=r['id'], title=r.get('title', s['title']), caption=r.get('caption', s['caption']), alias_of=r['alias']); byid[r['id']] = s
    elif r.get('status'): status.append({'id': r['id'], 'status': r['status'], 'title': r['title'], 'note': r.get('note', '')})
json.dump(list(byid.values()), open(CONTENT, 'w'), indent=1)
json.dump(status, open(os.path.join(ROOT, 'tools/site/capture/STATUS.json'), 'w'), indent=1)
tot = sum(os.path.getsize(os.path.join(MEDIA, f)) for f in os.listdir(MEDIA))
big = [(f, os.path.getsize(os.path.join(MEDIA, f))) for f in os.listdir(MEDIA) if f.endswith('-1600.webp') and os.path.getsize(os.path.join(MEDIA, f)) > 350000]
print(len(byid), 'records,', len(status), 'not captured;', round(tot / 1e6, 1), 'MB of WebP; over 350 KB at 1600:', big)
