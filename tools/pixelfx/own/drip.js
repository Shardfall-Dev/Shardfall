// Anniabreen's own: poison at work in a body. Sick bubbles rise off it and burst, thin drips run down. Drawn over whoever stands
// there, so no figure of its own. Written against the pixelfx painter.
import { burst, clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Poison drip", size: [48, 72], origin: [24, 62], duration: 1.2, loop: false, fps: 15,
  options: { palette: ["#141c0c", "#263a14", "#3f5c20", "#5f822e", "#8aa84a"], seed: 1, n: 11 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 5);
  burst(o.n, o.seed, (r, i) => {
    const at = r.range(0, 0.55), life = r.range(0.45, 0.65), k = (t - at) / life, x0 = r.range(-11, 11), y0 = -r.range(8, 34);
    if (k < 0 || k >= 1) return;
    if (i % 3 === 0) {   // a drip: slow, then falls
      const y = y0 + 24 * k * k;
      p.px(x0, y, C[3]); p.px(x0, y - 1, C[2]); p.dot(x0, y - 2, C[1], 0.7);
      return;
    }
    const x = x0 + Math.sin(t * 7 + i) * 1.6, y = y0 - 20 * k, rad = r.range(1.3, 2.6);
    if (k > 0.82) { for (let a = 0; a < 5; a++) p.dot(x + Math.cos(a * 1.26) * (rad + 1.5), y + Math.sin(a * 1.26) * (rad + 1.5), C[4], 1 - k); return; }
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
      const d = Math.hypot(u, v);
      if (d <= rad) p.dot(x + u, y + v, d > rad - 1 ? C[4] : C[2], clamp(k * 6) * (d > rad - 1 ? 0.95 : 0.45));
    }
    p.px(x - 1, y - 1, C[4]);
  });
}
