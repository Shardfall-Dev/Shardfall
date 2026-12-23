// Anniabreen's own: a quiet light: motes that lift off a place in a soft shaft and go out. No star, no ring, no sparkle cross.
import { burst, clamp, fit, bump } from "../vendor/src/core/index.js";

export const meta = {
  name: "Quiet light", size: [72, 124], origin: [36, 108], duration: 1.8, loop: false, fps: 15,
  options: { palette: ["#3a2408", "#6e4812", "#a87820", "#d8ac44", "#f2d884", "#fff6d4"], seed: 1, n: 24, width: 13, height: 56, shaft: 0.35, glowK: 0.4 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), D = o.dur || meta.duration, k0 = bump(t, 0, D);
  for (let y = 0; y < o.height; y++) for (let x = -o.width; x <= o.width; x++) {   // the shaft: light only, thick at the foot, thinning upwards
    const q = Math.abs(x) / o.width, h = y / o.height, w = (1 - q * q) * (1 - h) * k0 * o.shaft * (0.75 + 0.25 * Math.sin(x * 1.3 + t * 5)); if (w > 0.02) p.light(x, -y + (1 - q) * 3, C[3], w);
  }
  p.glow(0, -3, o.width * 1.5, C[3], o.glowK * k0);
  burst(o.n, o.seed, (r, i) => {
    const t0 = r.range(0, D * 0.5), life = r.range(0.6, D * 0.5), k = (t - t0) / life; if (k <= 0 || k >= 1) return;
    const a = r.range(0, Math.PI * 2), b = r.range(0.2, 1), x = Math.cos(a) * o.width * b + Math.sin(t * 3 + i) * 1.5, y = Math.sin(a) * o.width * 0.5 * b - r.range(0.4, 1) * o.height * k * (1.2 - 0.2 * k);
    const al = Math.min(1, clamp(k * 6) * (1 - k) * 1.6), c = C[k < 0.25 ? 5 : k < 0.6 ? 4 : 3]; p.dot(x, y, c, al); if (i % 3 === 0) { p.dot(x, y + 1, C[3], al * 0.8); p.dot(x, y + 2, C[2], al * 0.5); }
  });
}
