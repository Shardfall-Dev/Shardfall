"""Paint and grade the linear frames:  py post.py IN_DIR OUT_DIR [--exposure 1.0] [--paint 0.8] [--radius 6] [--top 0.55]"""
import os, sys, glob, argparse
import cv2, numpy as np
from concurrent.futures import ProcessPoolExecutor
def kuwahara(img, r):
    """eight soft sectors, each pixel takes the calmest ones: reads as brush dabs with clean edges"""
    y, x = np.mgrid[-r:r+1, -r:r+1].astype(np.float32); d = np.hypot(x, y); g = np.exp(-(d / (r * 0.6)) ** 2 / 2) * (d <= r + 0.3); an = np.arctan2(y, x)
    num = np.zeros_like(img); den = np.zeros(img.shape[:2], np.float32); sq = img * img
    for i in range(8):
        k = np.clip(np.cos(an - i * np.pi / 4), 0, 1) ** 3 * g; k[r, r] = 0.15; k /= k.sum()
        m = cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REFLECT); v = np.clip(cv2.filter2D(sq, -1, k, borderType=cv2.BORDER_REFLECT) - m * m, 0, None).sum(2)
        w = 1 / (1e-6 + v * 60) ** 2.2; w = np.minimum(w, 1e12); num += m * w[..., None]; den += w
    return num / den[..., None]
def tone(x):  # filmic curve
    return np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)
def one(a):
    f, out, o = a; cv2.setNumThreads(2)
    im = np.load(f).astype(np.float32); im = np.nan_to_num(im) * o.exposure
    if o.width and im.shape[1] < o.width: im = np.clip(cv2.resize(im, (o.width, o.width * 16 // 9), interpolation=cv2.INTER_CUBIC), 0, None)
    H, W = im.shape[:2]; S = W / 1080
    hot = np.clip(im - 1.0, 0, 12); bl = np.zeros_like(im)          # bloom
    for sg, w in ((5, .30), (18, .16), (60, .10), (150, .05)):
        sc = max(1, int(sg * S / 4)); q = cv2.resize(hot, (max(1, W // sc), max(1, H // sc)), interpolation=cv2.INTER_AREA)
        bl += w * cv2.resize(cv2.GaussianBlur(q, (0, 0), max(0.5, sg * S / sc)), (W, H), interpolation=cv2.INTER_CUBIC)
    im = im + np.clip(bl, 0, None) * o.bloom
    c = tone(im) ** (1 / 2.2)
    r = max(2, round(o.radius * S)); p = kuwahara(c, r); c = c * (1 - o.paint) + p * o.paint
    det = p - cv2.GaussianBlur(p, (0, 0), 3 * S + .5); c = c + det * 0.45      # crisp dab edges
    L = c.mean(2, keepdims=True); sh = np.clip(1 - L * 2.4, 0, 1)
    c = c + sh * np.array([0.022, 0.012, -0.006], np.float32)                 # BGR: teal in the shadows
    c = L + (c - L) * 1.12
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); xx = xx / W - .5; yy = yy / H - .52
    c *= (1 - np.clip((xx * xx * 2.0 + yy * yy * 1.5) - .16, 0, 1) * 1.05)[..., None]
    t = np.clip(1 - (yy + .52) / .34, 0, 1); c *= (1 - o.top * t * t * (3 - 2 * t))[..., None]   # quiet caption zone
    rng = np.random.default_rng(int(os.path.basename(f)[1:5])); c += cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), .8)[..., None] * .011
    cv2.imwrite(os.path.join(out, os.path.basename(f)[:-4] + '.png'), (np.clip(c, 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 2])
if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('src'); p.add_argument('out')
    for k, v in (('exposure', 1.), ('paint', .8), ('radius', 6.), ('top', .45), ('bloom', 1.)): p.add_argument('--' + k, type=float, default=v)
    p.add_argument('--width', type=int, default=0)      # paint at this width when the frames were rendered smaller
    o = p.parse_args(); os.makedirs(o.out, exist_ok=True)
    with ProcessPoolExecutor(8) as ex: n = len(list(ex.map(one, [(f, o.out, o) for f in sorted(glob.glob(o.src + '/f*.npy'))])))
    fs = sorted(glob.glob(o.out + '/f*.png'))
    if len(fs) <= 8: cv2.imwrite(o.out + '/sheet.jpg', np.hstack([cv2.resize(cv2.imread(f), (540, 960), interpolation=cv2.INTER_AREA) for f in fs]))
    print(n, 'frames')
