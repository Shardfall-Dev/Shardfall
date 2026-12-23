#!/usr/bin/env python3
"""Game-window skin textures (leather, parchment, wood, brass) from CC0 sources, and their CSS in src/head.html.

usage: python3 tools/art-pipeline/build_ui_skin.py <dir of ambientCG 1K-JPG maps>   # rebuild the textures, then the CSS
       python3 tools/art-pipeline/build_ui_skin.py                                 # only re-embed the CSS
Sources (CC0, https://ambientcg.com): Leather037, Leather026, Paper006, Wood066, Metal007. See assets/art/ui/skin-v2/README.md.
The CSS lives in tools/art-pipeline/ui_skin.css; TEX(name) there becomes the embedded texture. Look only: no sizes or positions."""
import base64, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/art/ui/skin-v2'
BEGIN, END = '/* >>> window skin v2 (tools/art-pipeline/build_ui_skin.py, edit ui_skin.css) */', '/* <<< window skin v2 */'


def textures(src):
    import numpy as np
    from PIL import Image

    def load(name, size, mode='RGB'):
        return np.asarray(Image.open(src / f'{name}.jpg').convert(mode).resize((size, size), Image.LANCZOS), np.float32) / 255

    def relief(asset, size, depth):
        """light from the top left on the normal map (GL: green is up)"""
        n = load(f'{asset}_1K-JPG_NormalGL', size) * 2 - 1
        light = np.array([-.45, .55, .70]); light /= np.linalg.norm(light)
        s = n @ light
        return (1 + (s - s.mean()) * depth)[..., None]

    def clouds(size, scale, seed):
        """periodic soft noise, so the tile still repeats without a seam"""
        f = np.fft.rfft2(np.random.default_rng(seed).standard_normal((size, size)))
        fy = np.fft.fftfreq(size)[:, None] * size; fx = np.fft.rfftfreq(size)[None, :] * size
        k = np.hypot(fx, fy); f *= np.exp(-(k / scale) ** 2) / np.maximum(k, 1); f[0, 0] = 0
        a = np.fft.irfft2(f, s=(size, size))
        return (a / np.abs(a).max())[..., None]

    def save(a, name, q):
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT / f'{name}.webp', quality=q, method=6)

    rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
    S = 384
    p = rgb('f4e6c2') * relief('Paper006', S, .9)
    p *= 1 + clouds(S, 7, 3) * .055 + clouds(S, 28, 5) * .035
    p += clouds(S, 4, 9) * np.array([.02, 0, -.03], np.float32)   # warmer and cooler patches
    save(p, 'parchment', 74)
    grain = load('Leather037_1K-JPG_Roughness', 256, 'L')[..., None]
    save(rgb('8e5630') * relief('Leather037', 256, 3.2) * (1 - (grain - grain.mean()) * 1.1) * (1 + clouds(256, 6, 11) * .16), 'leather', 72)
    save(rgb('66422a') * relief('Leather026', 192, 2.4) * (1 + clouds(192, 6, 13) * .12), 'hide', 72)
    w = load('Wood066_1K-JPG_Color', 256)
    save((w - w.mean((0, 1))) * .8 + rgb('65401f'), 'wood', 68)
    m = load('Metal007_1K-JPG_Color', 128, 'L')[..., None]
    save(rgb('d0a957') * (1 + (m - m.mean()) * 1.1), 'brass', 76)


def embed():
    css = (ROOT / 'tools/art-pipeline/ui_skin.css').read_text()
    # each texture is embedded once, as a custom property, however often it is used
    names = sorted(set(re.findall(r'TEX\((\w+)\)', css)))
    props = ''.join(f'--t-{n}:url(data:image/webp;base64,{base64.b64encode((OUT / f"{n}.webp").read_bytes()).decode()});' for n in names)
    css = re.sub(r'TEX\((\w+)\)', r'var(--t-\1)', css)
    block = f'{BEGIN}\n:root{{{props}}}\n{css.strip()}\n{END}\n'
    head = ROOT / 'src/head.html'
    text = head.read_text()
    if BEGIN in text:
        text = re.sub(re.escape(BEGIN) + r'.*?' + re.escape(END) + r'\n', lambda _: block, text, flags=re.S)
    else:
        assert text.count('</style></head>') == 1
        text = text.replace('</style></head>', block + '</style></head>')
    head.write_text(text)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 1:
        textures(pathlib.Path(sys.argv[1]).resolve())
    embed()
