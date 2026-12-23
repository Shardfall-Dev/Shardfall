// Anniabreen's own: water. A splash (a crown of drops with rings spreading under it), rings alone, or one raindrop's little crown.
// The rings lie on our isometric ground, twice as wide as deep, and are broken, never a clean circle. Pixelfx painter.
import { burst, fly, clamp, fit, TAU, rand } from "../vendor/src/core/index.js";

export const meta = {
  name: "Splash", size: [104, 84], origin: [52, 62], duration: 1, loop: false, fps: 18,
  options: { palette: ["#16303e", "#28505f", "#4a7c8c", "#7eabb6", "#b4d2d6", "#e6f2f2"], seed: 1, n: 22, power: 1, rings: 3, reach: 24, crown: 1, life: 1 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), D = o.life;
  for (let i = 0; i < o.rings; i++) {
    const k = (t - i * 0.16 * D) / (0.72 * D); if (k <= 0 || k >= 1) continue;
    const R = (2 + o.reach * (1 - i * 0.18) * Math.sqrt(k)), n = Math.ceil(R * 9), al = (1 - k) * 0.95, seen = new Set();
    for (let j = 0; j < n; j++) {
      const a = (j / n) * TAU, gap = rand(o.seed + i, Math.floor((a / TAU) * 13)); if (gap < 0.22 + k * 0.35) continue;
      const x = Math.cos(a) * R, y = Math.sin(a) * R * 0.5; const px = Math.floor(x), py = Math.floor(y); if (seen.has(px * 999 + py)) continue; seen.add(px * 999 + py); p.blend(px, py, y < 0 ? C[3] : C[5], al * (gap > 0.7 ? 0.95 : 0.6)); if (y > 0 && R > 5) p.blend(px, py - 1, C[2], al * 0.4);
    }
  }
  if (!o.crown) return;
  const cr = t / (0.22 * D);
  if (cr < 1) burst(11, o.seed + 77, (r, i) => {   // the crown: short sheets standing up from the rim
    const a = (i / 11) * TAU + r.range(-0.2, 0.2), b = 3 + 4 * cr, h = r.range(5, 12) * Math.sin(Math.PI * Math.min(1, cr * 0.9 + 0.1)) * o.power, x = Math.cos(a) * b * o.power, y = Math.sin(a) * b * 0.5 * o.power;
    p.line(x, y, x * 1.35, y - h, (u) => (u > 0.7 ? C[5] : u > 0.35 ? C[4] : C[3]), 0.95);
  });
  burst(o.n, o.seed, (r, i) => {
    const a = r.range(0, TAU), v = r.range(8, 34) * o.power, up = r.range(40, 125) * o.power, g = 330, x0 = Math.cos(a) * 3, y0 = Math.sin(a) * 1.5;
    const gx = x0 + Math.cos(a) * v * t, gy = y0 + Math.sin(a) * v * 0.5 * t, z = up * t - (g / 2) * t * t, land = (2 * up) / g;
    if (t < land) { p.px(gx, gy - z, i % 3 ? C[4] : C[5]); if (i % 2) p.dot(gx, gy - z + 1, C[3], 0.9); if (i % 5 === 0) { p.px(gx + 1, gy - z, C[5]); p.px(gx + 1, gy - z + 1, C[3]); } return; }
    const u = (t - land) / 0.2; if (u < 1) { const s = 1 + u * 2.5; p.dot(gx - s, gy, C[4], 1 - u); p.dot(gx + s, gy, C[4], 1 - u); p.dot(gx, gy + s * 0.5, C[5], 1 - u); }
  });
}
