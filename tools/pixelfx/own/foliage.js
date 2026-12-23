// Anniabreen's own: leaves: a handful torn loose while somebody picks through a bush, or one leaf turning over as it falls (loop).
import { burst, clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Leaves", size: [80, 72], origin: [40, 58], duration: 1.1, loop: false, fps: 16,
  options: { palette: ["#14200e", "#25381a", "#3c5626", "#587736", "#7c9a4a", "#a6b968"], seed: 1, n: 16, height: 16 },
};
const SHAPE = [[".##.", "#oo#", ".##."], ["..#.", ".o#.", "#o.."], [".#..", ".o..", ".#.."], ["#...", ".oo.", "..##"]];
export function leaf(p, x, y, f, C, i, al) { p.sprite(SHAPE[f & 3], { "#": C[2 + (i % 2)], o: C[4 + (i % 2)] }, Math.round(x) - 2, Math.round(y) - 1, { a: al }); }

export function draw(p, t, o) {
  const C = fit(o.palette, 6);
  burst(o.n, o.seed, (r, i) => {
    const a = r.range(-2.9, -0.25), v = r.range(18, 60), life = r.range(0.7, 1.08), k = t / life; if (k >= 1) return;
    const e = 1 - Math.exp(-3.2 * t), x = Math.cos(a) * v * 0.42 * e * 1.6 + Math.sin(t * 7 + i) * 2.5 * k, y = -o.height + Math.sin(a) * v * 0.42 * e + 26 * t * t; if (y > 8) return;
    leaf(p, x, y, Math.floor(t * 11 + i), C, i, clamp((1 - k) * 5));
  });
}
export const falling = {
  meta: { name: "Falling leaf", size: [16, 14], origin: [8, 7], duration: 1, loop: true, fps: 8, options: { palette: meta.options.palette } },
  draw(p, t, o) { leaf(p, Math.sin(t * 6.283) * 3, Math.cos(t * 12.566), Math.floor(t * 8), fit(o.palette, 6), 1, 1); },
};
