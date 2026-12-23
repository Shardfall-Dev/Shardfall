// Anniabreen's own: a brew at work: coloured bubbles swell over the still, wobble up and burst, with a thin breath of the same colour.
import { burst, clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Brew", size: [56, 72], origin: [28, 60], duration: 1.4, loop: false, fps: 15,
  options: { palette: ["#0c1c10", "#1a3c20", "#2f6a38", "#5c9a58", "#9cc68c", "#e4f2d8"], seed: 1, n: 12 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6);
  burst(6, o.seed + 5, (r, i) => { const t0 = r.range(0, 0.6), k = (t - t0) / 0.8; if (k <= 0 || k >= 1) return; const x = r.range(-5, 5) + Math.sin(t * 3 + i) * 3 * k, y = -4 - 34 * k, R = 2 + 3 * k; for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) if (Math.hypot(u, v) < R) p.blend(Math.floor(x) + u, Math.floor(y) + v, C[v < 0 ? 4 : 3], 0.2 * (1 - k)); });
  burst(o.n, o.seed, (r, i) => {
    const t0 = r.range(0, 0.7), life = r.range(0.4, 0.7), k = (t - t0) / life, rad = r.range(1, 3.1); if (k < 0 || k >= 1) return;
    const x = r.range(-8, 8) + Math.sin(t * 8 + i * 2) * 1.4 * k, y = -1 - r.range(10, 34) * k * k - 2 * k;
    if (k > 0.86) { for (let a = 0; a < 6; a++) p.dot(x + Math.cos(a * 1.05) * (rad + 1.6), y + Math.sin(a * 1.05) * (rad + 1.6), C[5], 0.9); return; }
    const R = rad * clamp(0.35 + k * 1.6);
    for (let v = -4; v <= 4; v++) for (let u = -4; u <= 4; u++) { const d = Math.hypot(u, v); if (d <= R) p.dot(x + u, y + v, d > R - 1 ? C[4] : C[2], d > R - 1 ? 1 : 0.6); }
    if (R > 1.4) p.px(x - 1, y - 1, C[5]);
  });
}
