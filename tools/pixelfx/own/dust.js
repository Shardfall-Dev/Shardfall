// Anniabreen's own: the dust a body knocks up when it goes down. Low puffs that roll outwards over the ground (an ellipse twice as
// wide as deep, like every ground circle in the game), thin out and settle; no ring, no stones. Written against the pixelfx painter.
import { burst, clamp, fit, ease } from "../vendor/src/core/index.js";

export const meta = {
  name: "Falling body dust", size: [96, 48], origin: [48, 34], duration: 0.9, loop: false, fps: 18,
  options: { palette: ["#33281c", "#4f3f2c", "#6e5a40", "#8a7556", "#a89272"], seed: 1, n: 17 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 5);
  burst(o.n, o.seed, (r, i) => {
    const a = (i / o.n) * Math.PI * 2 + r.range(-0.2, 0.2), life = r.range(0.5, 0.88), k = t / life;
    if (k >= 1) return;
    const d = 7 + r.range(12, 26) * ease.outCubic(k), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.5 - r.range(2, 7) * k - 1;
    const rad = r.range(2.2, 4.4) * (0.55 + 0.75 * k), al = 0.55 * (1 - k) * clamp(k * 8), hi = r.range(0, 1) < 0.5 ? 1 : 0;
    for (let v = -Math.ceil(rad); v <= rad; v++) for (let u = -Math.ceil(rad); u <= rad; u++) {
      const q = Math.hypot(u, v * 1.5) / rad;
      if (q < 1) p.dot(x + u, y + v, C[(v < -rad * 0.2 ? 3 : 2) + (v < 0 ? hi : 0)], al * (q > 0.7 ? 0.55 : 1));
    }
  });
}
