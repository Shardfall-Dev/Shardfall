import sys
from PIL import Image, ImageFilter, ImageEnhance
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGBA'); im = im.crop(im.getbbox())
k = 58 / max(im.size); im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
im = ImageEnhance.Brightness(im).enhance(1.12); im = ImageEnhance.Contrast(im).enhance(1.08)
c = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); c.alpha_composite(im, ((64 - im.width) // 2, (64 - im.height) // 2))
a = c.split()[3].point(lambda v: 255 if v > 40 else 0).filter(ImageFilter.MaxFilter(3))
ol = Image.new('RGBA', (64, 64), (16, 10, 6, 0)); ol.putalpha(a.point(lambda v: int(v * .85)))
ol.alpha_composite(c); ol.save(out)
