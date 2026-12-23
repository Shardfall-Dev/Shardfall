// Anniabreen's own: a Hearthwake rocket: a thin climbing light, a soft burst, and embers that hang and drift down. Muted on purpose:
// uneven, warm and smoky, not a ring and not confetti. Pixelfx painter.
import { burst, clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Feast rocket", size: [164, 190], origin: [82, 180], duration: 2.6, loop: false, fps: 14,
  options: { palette: ["#3a2408", "#6e4812", "#a87820", "#d8ac44", "#f2d884", "#fff6d4"], seed: 1, n: 84, top: 116, up: 0.6 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), Y = -o.top;
  if (t < o.up) { const k = t / o.up, y = Y * (1 - (1 - k) * (1 - k)), n = 14; for (let i = 0; i < n; i++) p.dot(Math.sin((y + i * 2) * 0.13) * 1.6, y + i * 2, C[i < 2 ? 5 : i < 6 ? 3 : 2], 1 - i / n); for (let i = 0; i < 6; i++) p.dot(Math.sin((y + i * 2) * 0.13) * 1.6 + 1, y + i * 2, C[4], 1 - i / 6); return; }
  const u = t - o.up; if (u < 0.35) p.glow(0, Y, 46, C[3], 0.55 * (1 - u / 0.35));
  burst(o.n, o.seed, (r, i) => {
    const a = r.range(0, 6.283), v = r.range(26, 84) * (i % 5 === 0 ? 1.15 : 1), life = r.range(0.9, 1.95), e = (1 - Math.exp(-3 * u)) / 3 * 2.4; if (u > life) return; const k = u / life;
    const at = (q) => { const f = ((1 - Math.exp(-3 * q)) / 3) * 2.4; return [Math.cos(a) * v * f, Y + Math.sin(a) * v * f * 0.92 + 13 * q * q]; };
    const n = k < 0.3 ? 8 : 5, fat = k < 0.55 || i % 3 === 0; for (let j = 0; j < n; j++) { const q = u - j * 0.035; if (q < 0) break; const [x, y] = at(q); p.dot(x, y, C[clamp((k < 0.18 ? 5 : k < 0.45 ? 4 : k < 0.75 ? 3 : 2) - Math.floor(j / 2), 1, 5)], (1 - j / n) * (k > 0.6 ? (Math.floor(t * 14 + i) % 3 ? 0.9 : 0.3) : 1) * clamp((1 - k) * 3)); if (fat && j < 3) { p.dot(x + 1, y, C[k < 0.2 ? 5 : 4], clamp((1 - k) * 2)); p.dot(x, y + 1, C[3], clamp((1 - k) * 2)); } }
  });
}
