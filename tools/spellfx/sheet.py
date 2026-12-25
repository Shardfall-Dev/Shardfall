#!/usr/bin/env python3
"""Contact sheets from a spell gallery folder (tools/spellfx/gallery.js): one row per spell, the same six moments in each row.
   python3 tools/spellfx/sheet.py DIR [rows per sheet]   → DIR/sheet_01.jpg ...; with two folders, DIR_A DIR_B --pair OUT writes before/after rows."""
import json, os, sys
from PIL import Image, ImageDraw
CW, CH = 300, 250   # one picture, in sheet pixels
def row(d, s, dsf):
    ax, ay, bx, by = s['a']['x'], s['a']['y'], s['b']['x'], s['b']['y']; cx, cy = (ax + bx) / 2 * dsf, (ay + by) / 2 * dsf - 30 * dsf
    w, h = 320 * dsf, 320 * dsf * CH / CW; im = Image.new('RGB', (CW * 6, CH), (20, 20, 24))
    for i, f in enumerate(s['shots']):
        if not f or not os.path.exists(os.path.join(d, f)): continue
        fr = Image.open(os.path.join(d, f)).convert('RGB').crop((int(cx - w / 2), int(cy - h / 2), int(cx + w / 2), int(cy + h / 2))).resize((CW, CH), Image.LANCZOS); im.paste(fr, (i * CW, 0))
    return im
def label(im, text):
    g = ImageDraw.Draw(im); g.rectangle((0, 0, 8 + 7 * len(text), 16), fill=(0, 0, 0)); g.text((4, 2), text, fill=(255, 240, 200)); return im
if __name__ == '__main__':
    a = sys.argv[1:]
    if '--pair' in a:
        A, B, out = a[0], a[1], a[a.index('--pair') + 1]; os.makedirs(out, exist_ok=True); ma, mb = (json.load(open(os.path.join(x, 'meta.json'))) for x in (A, B)); kb = {s['key']: s for s in mb['spells']}
        for s in ma['spells']:
            if s['key'] not in kb: continue
            im = Image.new('RGB', (CW * 6, CH * 2 + 4), (0, 0, 0)); im.paste(label(row(A, s, ma['dsf']), f"{s['key']} {s['n']}  before"), (0, 0)); im.paste(label(row(B, kb[s['key']], mb['dsf']), f"{s['key']} {s['n']}  after"), (0, CH + 4)); im.save(os.path.join(out, f"{s['key']}_{s['n'].lower().replace(' ', '_')}.jpg"), quality=90)
    else:
        d, per = a[0], int(a[1]) if len(a) > 1 else 8; m = json.load(open(os.path.join(d, 'meta.json'))); S = m['spells']
        for k in range(0, len(S), per):
            part = S[k:k + per]; im = Image.new('RGB', (CW * 6, CH * len(part)), (0, 0, 0))
            for j, s in enumerate(part): im.paste(label(row(d, s, m['dsf']), f"{s['key']} {s['n']} (c{s['circle']}, {'cast' if s['real'] else 'look'} on {s['on']})"), (0, j * CH))
            im.save(os.path.join(d, f"sheet_{k // per + 1:02d}.jpg"), quality=88)
