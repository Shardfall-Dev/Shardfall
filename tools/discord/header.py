"""Painted 1200x400 header banner for a Discord post (same look as marketing/discord/header-*.jpg).

python3 tools/discord/header.py SOURCE.webp OUT.jpg "TITLE" "SUBTITLE" [--font cinzel.ttf] [--x 0.5] [--y 0.45]
SOURCE is a game painting (e.g. the Instagram triptych painting); --x/--y pick the crop centre (0..1).
"""
import argparse
from PIL import Image, ImageDraw, ImageFilter, ImageFont

a = argparse.ArgumentParser()
a.add_argument('src'); a.add_argument('out'); a.add_argument('title'); a.add_argument('sub')
a.add_argument('--font', default='cinzel700.ttf'); a.add_argument('--x', type=float, default=0.5); a.add_argument('--y', type=float, default=0.45)
o = a.parse_args()
# header art carries no date (owner, 2026-12-23: a banner drafted on the 19th went out on the 23rd still saying the 19th);
# the announcement text says {date}, filled the day it is posted (tools/discord/announce.mjs)
import re
MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
if re.search(rf'\b({MONTHS})\b|\d{{4}}-\d\d-\d\d', o.title + ' ' + o.sub) or re.search(r'\d{4}-\d\d-\d\d', o.out.split('/')[-1]):
    raise SystemExit('header.py: no dates in header art or its file name; the announcement text carries {date}')
W, H = 1200, 400
im = Image.open(o.src).convert('RGB')
s = max(W / im.width, H / im.height) * 1.15
im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
cx, cy = int(o.x * im.width), int(o.y * im.height)
l = min(max(cx - W // 2, 0), im.width - W); t = min(max(cy - H // 2, 0), im.height - H)
im = im.crop((l, t, l + W, t + H))
dark = Image.new('RGB', (W, H), (12, 9, 6))
mask = Image.new('L', (W, H), 0); ImageDraw.Draw(mask).ellipse((-W * 0.1, H * 0.1, W * 1.1, H * 0.9), fill=120)
im = Image.composite(Image.blend(im, dark, 0.55), Image.blend(im, dark, 0.25), mask.filter(ImageFilter.GaussianBlur(80)))
d = ImageDraw.Draw(im)
gold, cream = (233, 190, 90), (246, 236, 214)
d.rectangle((8, 8, W - 9, H - 9), outline=gold, width=2)
def fit(text, size):
    while True:
        f = ImageFont.truetype(o.font, size)
        if d.textlength(text, font=f) < W - 140 or size < 20: return f
        size -= 2
ft, fs = fit(o.title.upper(), 76), fit(o.sub.upper(), 30)
for dx, dy in ((2, 3), (0, 0)):
    col = (0, 0, 0) if dx else cream
    d.text((W / 2 + dx, 178 + dy), o.title.upper(), font=ft, fill=col, anchor='ms')
d.line((W / 2 - 220, 232, W / 2 + 220, 232), fill=gold, width=2)
d.regular_polygon((W / 2, 232, 7), 4, fill=gold)
d.text((W / 2 + 1, 290 + 2), o.sub.upper(), font=fs, fill=(0, 0, 0), anchor='ms')
d.text((W / 2, 290), o.sub.upper(), font=fs, fill=gold, anchor='ms')
im.save(o.out, quality=86)
