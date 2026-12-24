#!/usr/bin/env python3
"""Embed the bestiary packs into the single-file build.

usage: python3 tools/embed_bestiary.py [PACK ...] [-o src/bestiary-art.js]

Each PACK is either a versioned ZIP (manifest at assets/bestiary/v1/ or assets/bestiary/v<version>/ inside it)
or a directory holding manifest.json and the atlases. With no PACK the default set is used:
  assets/bestiary/Shardfall_Bestiary_v1.0.0.zip   (the original eleven sheets, unchanged)
  assets/bestiary/v1.1.0                           (draft01: boar, hound, snapper, spider, deer, hare)
  assets/bestiary/v1.2.0                           (Ludo + Blender creatures: the orc, replacing v1.0.0's)
  assets/bestiary/v1.3.0                           (Bestiary 2.0: Ludo + Blender creatures, one pack per batch)
  assets/bestiary/v1.4.0                           (bodies for hound, snapper, spider, slime and the wreck crab; make_creature.py and blender/creature_code.py)

A creature may carry its own "layout" ({columns, animations}: more frames, hit and death); its sheet is then
len(layout.columns) cells wide, and a pack whose creatures all have layouts needs no pack-level columns or animations.
"replaces": "<pack version>" lets it take over an id from that earlier pack. "mask": "<file>" is an R/G/B material
mask of the same size (R = primary, recoloured by the creature's "variants"), embedded under BESTIARY.mask[id].
Where each cell of a wide sheet is painted is measured into BESTIARY.box[id] (cell_boxes; needs Pillow and numpy).
The mask's reference luminance (mean of the masked pixels) is measured here into BESTIARY.maskRef[id] (needs Pillow and numpy).

The packs are merged into one manifest. Every pack must share the frame, rows, columns and animations of the
first one; a creature id may appear in only one pack. Each PNG must be a 5x8 grid of manifest-sized cells with
an alpha channel; when Pillow is installed every one of the 40 cells must also hold visible pixels.
Writes src/bestiary-art.js:
  const BESTIARY = { version, packs, frame, rows, columns, animations, mobs, src: { id: dataURI }, death: { id: { src, durationMs } } };
mobs[i].pack names the pack version the sheet came from. The PNG bytes are embedded unchanged, so alpha,
the Lich Lord's rim and its glints stay as painted. Output is deterministic for the same inputs.
"""
import base64, io, json, os, struct, sys, zipfile

DEFAULT_PACKS = ['assets/bestiary/Shardfall_Bestiary_v1.0.0.zip', 'assets/bestiary/v1.1.0', 'assets/bestiary/v1.2.0', 'assets/bestiary/v1.3.0', 'assets/bestiary/v1.4.0']
SHARED = ('frame', 'rows', 'columns', 'animations')


def png_info(b):
    if b[:8] != b'\x89PNG\r\n\x1a\n' or b[12:16] != b'IHDR':
        return None
    w, h = struct.unpack('>II', b[16:24])
    return w, h, b[25]  # colour type


class Pack:
    def __init__(self, path):
        self.path, self.name = path, os.path.basename(path.rstrip('/'))
        if os.path.isdir(path):
            self.z, self.base = None, path
            self.man = json.load(open(os.path.join(path, 'manifest.json')))
        else:
            self.z = zipfile.ZipFile(path)
            names = [n for n in self.z.namelist() if n.startswith('assets/bestiary/') and n.endswith('/manifest.json')]
            if len(names) != 1:
                raise SystemExit(f'{path}: expected one assets/bestiary/*/manifest.json, found {names}')
            self.base = names[0][:-len('manifest.json')]
            self.man = json.loads(self.z.read(names[0]))

    def read(self, atlas):
        if '/' in atlas or '\\' in atlas or atlas.startswith('.'):
            raise SystemExit(f'{self.name}: atlas name {atlas!r} must be a plain file name')
        return self.z.read(self.base + atlas) if self.z else open(os.path.join(self.base, atlas), 'rb').read()


def cell_check(b, fw, fh, cols, rows):
    try:
        from PIL import Image
    except ImportError:
        return None
    a = Image.open(io.BytesIO(b)).convert('RGBA').getchannel('A')
    return [(r, c) for r in range(rows) for c in range(cols) if a.crop((c * fw, r * fh, c * fw + fw, r * fh + fh)).getbbox() is None]


def mask_ref(b, mb):
    """The mean luminance of the R-masked pixels, weighted by the mask: the reference the game's colour variants recolour against
    (bsRef in src/game.js). Measured here once, so the game never reads back a whole 28 MB sheet the first time a variant appears."""
    try:
        import numpy as np
        from PIL import Image
    except ImportError:
        return None
    A = np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'), dtype=np.float64)
    M = np.asarray(Image.open(io.BytesIO(mb)).convert('RGBA'), dtype=np.float64)[..., 0]
    sel = (A[..., 3] > 0) & (M > 0)
    wp = M[sel] / 255
    if not wp.sum(): return 128
    return round(float(((.299 * A[..., 0][sel] + .587 * A[..., 1][sel] + .114 * A[..., 2][sel]) * wp).sum() / wp.sum()), 3)


def cell_boxes(b, fw, fh):
    """Where the painted part of every cell is: 4 bytes a cell (left, top, width, height), facing by facing, as base64. The game keeps only
    those parts of a wide sheet in memory (bsPack in src/game.js): most of a cell is empty."""
    try:
        import numpy as np
        from PIL import Image
    except ImportError:
        return None
    A = np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'))[..., 3] > 0
    out = bytearray()
    for r in range(A.shape[0] // fh):
        for c in range(A.shape[1] // fw):
            m = A[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw]
            ys, xs = m.any(axis=1).nonzero()[0], m.any(axis=0).nonzero()[0]
            out += bytes([xs[0], ys[0], xs[-1] - xs[0] + 1, ys[-1] - ys[0] + 1] if len(ys) else [0, 0, 1, 1])
    return base64.b64encode(bytes(out)).decode()


def main(argv):
    out, packs = 'src/bestiary-art.js', []
    it = iter(argv)
    for a in it:
        if a in ('-o', '--out'):
            out = next(it)
        elif a.endswith('.js'):
            out = a   # old call form: embed_bestiary.py ZIP OUT
        else:
            packs.append(a)
    packs = [Pack(p) for p in (packs or DEFAULT_PACKS)]
    first = packs[0].man
    merged = {k: first[k] for k in SHARED}
    fw, fh = first['frame']['width'], first['frame']['height']
    cols, rows = len(first['columns']), len(first['rows'])
    mobs, src, mask, mref, bad, owner, cellcheck = [], {}, {}, {}, [], {}, True
    death = {}
    for pk in packs:
        m = pk.man
        for d in m.get('deaths', []):   # a death strip for a creature that keeps its older standing art: 8 frames x 8 facings
            try: b = pk.read(d['atlas'])
            except (KeyError, FileNotFoundError): bad.append(f'{pk.name}: {d["id"]}: death strip {d["atlas"]} missing'); continue
            n, info = len(d['durationMs']), png_info(b)
            if not info or info[:2] != (fw * n, fh * rows): bad.append(f'{pk.name}: {d["id"]}: death strip is not a PNG of {fw * n}x{fh * rows}'); continue
            death[d['id']] = {'src': 'data:image/png;base64,' + base64.b64encode(b).decode(), 'durationMs': d['durationMs']}
        all_layout = all('layout' in mob for mob in m['mobs'])
        for k in SHARED:
            if all_layout and k != 'frame' and k not in m: continue
            if m.get(k) != first[k]:
                bad.append(f'{pk.name}: "{k}" differs from {packs[0].name}')
        for mob in m['mobs']:
            id = mob['id']
            if id in owner:
                prev = next(x for x in mobs if x['id'] == id)
                if mob.get('replaces') and mob['replaces'] == prev['pack']:
                    mobs.remove(prev); src.pop(id, None); mask.pop(id, None); mref.pop(id, None)
                else:
                    bad.append(f'{pk.name}: duplicate creature id "{id}" (already in {owner[id]})'); continue
            owner[id] = pk.name
            ncols = len(mob['layout']['columns']) if 'layout' in mob else cols
            if 'layout' in mob:
                for an, a in mob['layout']['animations'].items():
                    if any(not 0 <= f < ncols for f in a['frames']) or len(a.get('durationMs', a['frames'])) != len(a['frames']):
                        bad.append(f'{pk.name}: {id}: layout animation "{an}" has frames outside its {ncols} columns or a duration per frame missing')
            try:
                b = pk.read(mob['atlas'])
            except (KeyError, FileNotFoundError):
                bad.append(f'{pk.name}: {id}: atlas {mob["atlas"]} missing'); continue
            info = png_info(b)
            if not info:
                bad.append(f'{pk.name}: {id}: not a PNG'); continue
            w, h, ct = info
            if (w, h) != (fw * ncols, fh * rows):
                bad.append(f'{pk.name}: {id}: {w}x{h}, expected {fw * ncols}x{fh * rows}')
            if ct not in (4, 6) and not (ct == 3 and b'tRNS' in b):
                bad.append(f'{pk.name}: {id}: no alpha channel')
            empty = cell_check(b, fw, fh, ncols, rows) if (w, h) == (fw * ncols, fh * rows) else []
            if empty is None:
                cellcheck = False
            elif empty:
                bad.append(f'{pk.name}: {id}: empty cells (row, col) {empty[:6]}')
            mobs.append(dict(mob, pack=m['version']))
            src[id] = 'data:image/png;base64,' + base64.b64encode(b).decode()
            if mob.get('mask'):
                try: mb = pk.read(mob['mask'])
                except (KeyError, FileNotFoundError): bad.append(f'{pk.name}: {id}: mask {mob["mask"]} missing'); continue
                mi = png_info(mb)
                if not mi or mi[:2] != (w, h): bad.append(f'{pk.name}: {id}: mask is not a PNG of the sheet size {w}x{h}')
                mask[id] = 'data:image/png;base64,' + base64.b64encode(mb).decode()
                r = mask_ref(b, mb)
                if r is not None: mref[id] = r
    for pk in packs:
        for o in pk.man.get('overrides', []):   # a cleaned copy of an earlier pack's sheet (tools/art-pipeline/defringe.py)
            if o['id'] not in src: bad.append(f'{pk.name}: override for unknown creature "{o["id"]}"'); continue
            try: b = pk.read(o['atlas'])
            except (KeyError, FileNotFoundError): bad.append(f'{pk.name}: {o["id"]}: atlas {o["atlas"]} missing'); continue
            if png_info(b)[:2] != png_info(base64.b64decode(src[o['id']].split(',')[1]))[:2]: bad.append(f'{pk.name}: {o["id"]}: cleaned sheet differs in size'); continue
            src[o['id']] = 'data:image/png;base64,' + base64.b64encode(b).decode()
    box = {}   # wide sheets only (their own layout, and the death strips): the first packs' small sheets are drawn as they are
    for id, uri in [(m['id'], src[m['id']]) for m in mobs if 'layout' in m] + [(id + '~dead', d['src']) for id, d in death.items()]:
        v = cell_boxes(base64.b64decode(uri.split(',')[1]), fw, fh)
        if v is not None: box[id] = v
    if bad:
        raise SystemExit('bestiary pack rejected:\n  ' + '\n  '.join(bad))
    versions = [p.man['version'] for p in packs]
    data = {'version': '+'.join(versions), 'packs': versions, **merged, 'mobs': mobs, 'src': src, 'mask': mask, 'maskRef': mref, 'box': box, 'death': death}
    with open(out, 'w') as f:
        f.write('/* Shardfall bestiary %s: generated by tools/embed_bestiary.py from %s. Do not edit by hand. */\n'
                % (' + '.join('v' + v for v in versions), ', '.join(p.name for p in packs)))
        f.write('const BESTIARY=' + json.dumps(data, separators=(',', ':')) + ';\n')
    print(f"wrote {out}: {len(src)} sheets from {len(packs)} packs ({', '.join(versions)})"
          + ('' if cellcheck else '; Pillow missing, per-cell check skipped'))


if __name__ == '__main__':
    main(sys.argv[1:])
