// Anniabreen's own: a fountain's falling water (loop), made to lie over the painted town fountain: drops run down its three painted
// streams and the basin shivers in broken rings where they land. Pixelfx painter.
import { fit, TAU, rand } from "../vendor/src/core/index.js";

export const meta = {
  name: "Fountain", size: [110, 100], origin: [55, 90], duration: 1.2, loop: true, fps: 15,
  options: { palette: ["#16303e", "#28505f", "#4a7c8c", "#7eabb6", "#b4d2d6", "#e6f2f2"], seed: 1, n: 9, streams: [[-10, -66, -26, -17], [12, -66, 25, -17], [-5, -61, -12, -14]] },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), w = t / meta.duration;
  o.streams.forEach(([x0, y0, x1, y1], s) => {
    for (let r = 0; r < 2; r++) {
      const k = (w * 1 + r * 0.5 + s * 0.17) % 1, R = 1.5 + 8 * k; for (let j = 0; j < 60; j++) { const a = (j / 60) * TAU; if (rand(s, r, Math.floor(j / 6)) < 0.3) continue; p.blend(Math.floor(x1 + Math.cos(a) * R), Math.floor(y1 + Math.sin(a) * R * 0.5), Math.sin(a) < 0 ? C[3] : C[5], 0.55 * (1 - k)); }
    }
    for (let i = 0; i < o.n; i++) {
      const k = (w * 2 + i / o.n + s * 0.13) % 1, x = x0 + (x1 - x0) * (1 - (1 - k) * (1 - k)), y = y0 + (y1 - y0) * k * k;
      p.dot(x, y, C[5], 0.95); p.dot(x, y + 1, C[4], 0.8); if (i % 3 === 0) p.dot(x + (x1 > x0 ? 1 : -1), y + 1, C[4], 0.6);
    }
    for (let i = 0; i < 6; i++) { const k = (w * 3 + rand(s + 9, i)) % 1, a = rand(s + 5, i) * TAU, v = 3 + 5 * rand(s + 6, i); p.dot(x1 + Math.cos(a) * v * k, y1 + Math.sin(a) * v * k * 0.5 - 9 * k * (1 - k) * 2.4, C[5], 1 - k * 0.6); }
  });
}
