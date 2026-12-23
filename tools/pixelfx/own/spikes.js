// Anniabreen's own: a snare springs: two rows of iron teeth jump out of the ground, meet, shiver and sink. Pixelfx painter.
import { burst, clamp, fit, fly } from "../vendor/src/core/index.js";

export const meta = {
  name: "Snare teeth", size: [80, 60], origin: [40, 42], duration: 0.9, loop: false, fps: 20,
  options: { palette: ["#16181c", "#2e3238", "#525860", "#828a94", "#b6bec6", "#eef2f4"], earth: ["#33281c", "#4f3f2c", "#6e5a40", "#8a7556"], seed: 1 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), E = fit(o.earth, 4), up = t < 0.08 ? t / 0.08 : t > 0.6 ? clamp(1 - (t - 0.6) / 0.28) : 1, shake = t > 0.08 && t < 0.26 ? Math.sin(t * 150) * 1.2 * (1 - (t - 0.08) / 0.18) : 0;
  for (const back of [1, 0]) for (let i = 0; i < 5; i++) {
    const a = back ? Math.PI + ((i + 0.5) / 5) * Math.PI : ((i + 0.5) / 5) * Math.PI, bx = Math.cos(a) * 14, by = Math.sin(a) * 7, h = (i % 2 ? 8 : 11) * up, tx = bx * (1 - 0.45 * up) + shake, ty = by * (1 - 0.3 * up) - h;
    if (h < 1) continue; const n = Math.ceil(h);
    for (let k = 0; k <= n; k++) { const u = k / n, x = bx + (tx - bx) * u, y = by + (ty - by) * u, w = Math.round(1.6 * (1 - u)); for (let q = -w; q <= w; q++) p.px(x + q, y, q < 0 ? C[4] : q > 0 ? C[1] : u > 0.75 ? C[5] : C[3]); }
  }
  burst(16, o.seed, (r, i) => { const a = r.range(0, 6.28), v = r.range(14, 46), life = r.range(0.3, 0.6), k = t / life; if (k >= 1) return; const [x, y] = fly(Math.cos(a) * 17, Math.sin(a) * 8, Math.cos(a) * v, Math.sin(a) * v * 0.5 - r.range(30, 70), t, 300, 0.5); p.dot(x, y, E[1 + (i % 3)], 1); if (i % 3 === 0) p.dot(x + 1, y, E[1], 1); });
}
