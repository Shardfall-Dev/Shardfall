# Shrinks the website art in assets/art/website/ (Ludo downloads, 0.5-2.8 MB each) into the web sizes the site loads from site/src/img/.
# Run after the art changes:  python3 tools/site/optimize_art.py   (needs Pillow). The outputs are committed so CI needs no Pillow.
import os, shutil
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = os.path.join(root, 'assets/art/website'); dst = os.path.join(root, 'site/src/img')
os.makedirs(dst, exist_ok=True)
def save(rel, out, w, q, h=None):
  im = Image.open(os.path.join(src, rel)); im = im.convert('RGBA' if 'A' in im.mode else 'RGB')
  r = w / im.width; im = im.resize((w, h or round(im.height * r)), Image.LANCZOS)
  im.save(os.path.join(dst, out), 'WEBP', quality=q, method=6)
save('masthead/v1/masthead-hero.webp', 'masthead.webp', 1600, 68)
save('masthead/v1/masthead-hero.webp', 'masthead-phone.webp', 800, 66)
save('textures/v1/stone-1.webp', 'tex-stone.webp', 512, 55)
save('textures/v1/parchment-1.webp', 'tex-parchment.webp', 512, 55)
for n in ('divider-1', 'divider-2', 'border-1'): save(f'ornaments/v1/{n}.webp', f'{n}.webp', 560, 80)
for n in ('seal-1', 'seal-2'): save(f'ornaments/v1/{n}.webp', f'{n}.webp', 160, 80)
for n in ('atlas', 'bestiary', 'community', 'crafting', 'guide', 'guilds', 'houses', 'law', 'news', 'sea', 'wiki', 'world'): save(f'icons/v1/{n}.webp', f'icon-{n}.webp', 72, 82)
for n in ('atlas', 'crafting', 'guide', 'guilds', 'law', 'news', 'notfound', 'world'): save(f'chapters/v1/{n}.webp', f'chapter-{n}.webp', 720, 66)
for n in ('oath-1', 'pact-1'): save(f'heraldry/v1/{n}.webp', f'heraldry-{n}.webp', 200, 80)
for f in ('logo.svg', 'logo-horizontal.svg', 'logo-mark.svg', 'favicon.ico', 'logo-mark-180.png'):
  shutil.copy(os.path.join(src, 'logo/v1', f), os.path.join(dst, f))
Image.open(os.path.join(src, 'logo/v1/og-card-1200x630.png')).convert('RGB').save(os.path.join(dst, 'og-card.jpg'), quality=82)
