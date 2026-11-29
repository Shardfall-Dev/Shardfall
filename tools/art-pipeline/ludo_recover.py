#!/usr/bin/env python3
"""Recover Ludo generations into the repository: download every file they point to, record checksums and metadata.

Ludo's links are Google Cloud Storage URLs. Generations made through the API/MCP/CLI expire after 7 days; web-studio
ones are kept, but a link is still not a permanent reference. Run this as soon as something worth keeping is made.

    # 1. save the generation records (free lookups): from the MCP tool listGenerations, or the Ludo CLI, as JSON
    # 2. recover them
    python3 tools/art-pipeline/ludo_recover.py records.json --out assets/art/ludo/hero-male/v1.0.0
    # later: check every file still matches its recorded checksum
    python3 tools/art-pipeline/ludo_recover.py --verify assets/art/ludo/hero-male/v1.0.0/manifest.json

records.json is either a listGenerations response ({"items": [...]}), a list of such responses, or a plain list of items.
An optional  "labels": {"<generation id>": {"group": "walk", "name": "walk_S", ...}}  object beside "items" names files;
without it files are named <type>_<first 8 chars of the id>. Existing files with the right checksum are not fetched again,
and nothing is ever deleted or overwritten with different content (a changed file is written beside it as .new).
No credits are spent: this only reads history and downloads files. Standard library only."""
import argparse, hashlib, json, os, sys, time, urllib.request

URL_FIELDS = ('model_url', 'source_image_url', 'spritesheet_url', 'video_url', 'image_url', 'url', 'audio_url', 'glb_url')
LIST_FIELDS = ('snapshots', 'frame_urls', 'urls', 'images')


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
    return h.hexdigest()


def load_items(path):
    d = json.load(open(path, encoding='utf-8')); labels = {}
    docs = d if isinstance(d, list) and d and isinstance(d[0], dict) and 'items' in d[0] else [d]
    items = []
    for doc in docs:
        if isinstance(doc, dict):
            labels.update(doc.get('labels', {})); items += doc.get('items', [])
        elif isinstance(doc, list): items += doc
    return items, labels


def ext_of(url):
    e = os.path.splitext(url.split('?')[0])[1].lower()
    return e if e in ('.glb', '.gltf', '.png', '.webp', '.jpg', '.jpeg', '.mp4', '.gif', '.wav', '.mp3', '.zip', '.fbx', '.json') else '.bin'


def fetch(url, dest, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'shardfall-art-pipeline/1.0'})
            with urllib.request.urlopen(req, timeout=120) as r, open(dest + '.part', 'wb') as f:
                while True:
                    b = r.read(1 << 20)
                    if not b: break
                    f.write(b)
            os.replace(dest + '.part', dest); return
        except Exception as e:  # network hiccup: back off and retry
            if i == tries - 1: raise SystemExit('ludo_recover: could not download %s: %s' % (url, e))
            time.sleep(2 ** i)


def plan(item, label):
    """(field, url, relative path) for every file an item points to"""
    gid, typ = item['id'], item.get('type', 'gen')
    group = label.get('group', typ); name = label.get('name', '%s_%s' % (typ, gid[:8]))
    out = []
    for f in URL_FIELDS:
        u = item.get(f)
        if isinstance(u, str) and u.startswith('http'):
            suffix = {'source_image_url': '_source', 'video_url': '_video'}.get(f, '')
            sub = {'source_image_url': 'concept'}.get(f, group)
            out.append((f, u, '%s/%s%s%s' % (sub, name, suffix, ext_of(u))))
    for f in LIST_FIELDS:
        for i, u in enumerate(item.get(f) or []):
            if isinstance(u, str) and u.startswith('http'):
                out.append(('%s[%d]' % (f, i), u, '%s/%s_%s%d%s' % ('snapshots' if f == 'snapshots' else group, name, f.rstrip('s')[:5], i, ext_of(u))))
    return out


def recover(records, out_dir, manifest_extra=None):
    items, labels = load_items(records); os.makedirs(out_dir, exist_ok=True)
    mpath = os.path.join(out_dir, 'manifest.json')
    man = json.load(open(mpath, encoding='utf-8')) if os.path.exists(mpath) else {}
    man.setdefault('pipeline', 'tools/art-pipeline 1.0.0'); man.setdefault('generations', {})
    if manifest_extra: man.update(manifest_extra)
    n_new = n_same = 0
    for it in items:
        lab = labels.get(it['id'], {})
        rec = {k: v for k, v in it.items() if k not in URL_FIELDS and k not in LIST_FIELDS}
        rec.update({k: v for k, v in lab.items() if k not in ('group', 'name')}); rec['files'] = []
        for field, url, rel in plan(it, lab):
            dest = os.path.join(out_dir, rel); os.makedirs(os.path.dirname(dest), exist_ok=True)
            tmp = dest + '.download'; fetch(url, tmp); h = sha256(tmp)
            if os.path.exists(dest) and sha256(dest) == h: os.remove(tmp); n_same += 1
            elif os.path.exists(dest):
                os.replace(tmp, dest + '.new'); print('ludo_recover: %s differs from the copy on disk; new one kept as %s.new' % (rel, rel)); rel += '.new'; n_new += 1
            else: os.replace(tmp, dest); n_new += 1
            rec['files'].append({'field': field, 'path': rel.replace(os.sep, '/'), 'sha256': h, 'bytes': os.path.getsize(os.path.join(out_dir, rel)),
                                 'source_url': url, 'source_url_note': 'Ludo storage link; may expire. The file in this folder is the reference.'})
        man['generations'][it['id']] = rec
    man['recovered_at'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    json.dump(man, open(mpath, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print('ludo_recover: %d generation(s), %d file(s) written, %d already present -> %s' % (len(items), n_new, n_same, mpath))


def verify(mpath):
    man = json.load(open(mpath, encoding='utf-8')); base = os.path.dirname(os.path.abspath(mpath)); bad = 0; n = 0
    for gid, rec in man.get('generations', {}).items():
        for f in rec.get('files', []):
            p = os.path.join(base, f['path']); n += 1
            if not os.path.exists(p): print('MISSING', f['path']); bad += 1
            elif sha256(p) != f['sha256']: print('CHANGED', f['path']); bad += 1
    print('ludo_recover: %d file(s) checked, %d problem(s)' % (n, bad)); return bad


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('records', nargs='?'); ap.add_argument('--out'); ap.add_argument('--verify', metavar='MANIFEST')
    a = ap.parse_args()
    if a.verify: sys.exit(1 if verify(a.verify) else 0)
    if not a.records or not a.out: ap.error('records.json and --out are required (or --verify MANIFEST)')
    recover(a.records, a.out)


if __name__ == '__main__':
    main()
