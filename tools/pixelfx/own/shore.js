// Anniabreen's own: the lip of a wave on the shore (loop): a broken line of foam that runs up one tile's edge, thins and draws back.
// It lies along the isometric tile edge (two across, one down); the game mirrors it for the other edge.
import { fit, clamp, rand, TAU } from "../vendor/src/core/index.js";

export const meta = {
  name: "Shore foam", size: [56, 36], origin: [28, 18], duration: 3, loop: true, fps: 8,
  options: { palette: ["#16303e", "#28505f", "#4a7c8c", "#7eabb6", "#b4d2d6", "#e6f2f2"], seed: 1 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), w = t / meta.duration;
  for (let s = -16; s <= 16; s++) {
    const n = rand(o.seed, s + 40), ph = w * TAU + n * 0.7 + s * 0.05, run = Math.sin(ph) * 4, x = s, y = s * 0.5 + 1 - run, al = clamp(0.55 + 0.45 * Math.sin(ph)) * clamp((16.5 - Math.abs(s)) / 5);
    if (rand(o.seed + 1, s + 40, Math.floor(w * 3)) > 0.18) { p.dot(x, y, C[5], al); p.dot(x, y + 1, C[4], al * 0.8); if (n > 0.35) p.dot(x, y + 2, C[4], al * 0.5); }
    if (n > 0.6) p.dot(x + 1, y + 3 + n * 2, C[3], al * 0.6);
  }
}
