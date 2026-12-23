// Anniabreen's own: bits struck off something: stone from a rock face, slivers from a trunk, clods of earth, hot scale off an anvil.
// They fly from the blow, bounce once on the ground (an ellipse, as our ground is isometric) and lie a moment. Pixelfx painter.
import { burst, fly, flyV, clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Chips", size: [96, 76], origin: [48, 60], duration: 0.8, loop: false, fps: 20,
  options: { palette: ["#1d1f22", "#363a3e", "#565b60", "#7c8186", "#a5a9ab", "#d0d2d0"], seed: 1, n: 18, height: 18, kind: "stone", dust: 7, power: 1, from: -2.5, to: -0.5, spark: 0, bulk: 4, puff: 1, streak: 3 },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 6), D = meta.duration, Y = -o.height;
  burst(o.dust, o.seed + 9, (r) => {   // the dust the blow raises, first small and thick, then wide and thin
    const life = r.range(0.4, 0.75), k = t / life, a = r.range(o.from, o.to), d = r.range(4, 13) * Math.sqrt(k);
    if (k >= 1) return;
    const x = Math.cos(a) * d, y = Y + Math.sin(a) * d * 0.7 + 5 * k * k, rad = r.range(1.8, 3.6) * o.puff * (0.6 + k), al = 0.5 * (1 - k) * clamp(k * 10);
    for (let v = -Math.ceil(rad); v <= rad; v++) for (let u = -Math.ceil(rad); u <= rad; u++) { const q = Math.hypot(u, v * 1.3) / rad; if (q < 1) p.blend(Math.floor(x) + u, Math.floor(y) + v, C[v < 0 ? 4 : 3], al * (q > 0.65 ? 0.4 : 0.8)); }
  });
  burst(o.spark, o.seed + 31, (r) => {   // steel on stone or iron: a few short lights
    const a = r.range(o.from, o.to), v = r.range(50, 130), life = r.range(0.1, 0.28), k = t / life; if (k >= 1) return;
    const [x, y] = fly(0, Y, Math.cos(a) * v, Math.sin(a) * v, t, 200, 2), [ux, uy] = flyV(Math.cos(a) * v, Math.sin(a) * v, t, 200, 2), l = Math.hypot(ux, uy) || 1, H = fit(["#c04c18", "#ec8a2c", "#fccc6c", "#fff2c8"], 4);
    p.line(x - (ux / l) * o.streak * (1 - k), y - (uy / l) * o.streak * (1 - k), x, y, H[k < 0.35 ? 3 : k < 0.7 ? 2 : 1]);
  });
  burst(o.n, o.seed, (r, i) => {
    const a = r.range(o.from, o.to), v = r.range(26, 86) * o.power, vx = Math.cos(a) * v, vy = Math.sin(a) * v, g = 300, floor = r.range(-5, 8), big = i % o.bulk === 0, spin = Math.floor(t * r.range(14, 24) + i) % 4;
    let lo = 0, hi = 3; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (fly(0, Y, vx, vy, m, g, 0.6)[1] >= floor) hi = m; else lo = m; }
    let x, y, rest = false;
    if (t < hi) [x, y] = fly(0, Y, vx, vy, t, g, 0.6);
    else { const u = t - hi, x0 = fly(0, Y, vx, vy, hi, g, 0.6)[0], up = r.range(18, 40), T = (2 * up) / g; x = x0 + vx * 0.3 * Math.min(u, T); y = floor - (u < T ? up * u - (g / 2) * u * u : 0); rest = u >= T; }
    const al = clamp((D - t) / 0.22), c = C[r.pick([2, 3, 3, 4])], s = rest ? 0 : spin;
    if (o.kind === "wood") {   // a sliver: long and thin, turning over
      const L = big ? 3 : 2, dx = [1, 0.7, 0, 0.7][s], dy = [0, 0.7, 1, -0.7][s];
      for (let k = -L; k <= L; k++) p.dot(x + dx * k, y + dy * k, k > 0 ? C[5] : C[4], al); if (big) for (let k = -L; k < L; k++) p.dot(x + dx * k, y + dy * k + 1, C[2], al);
      return;
    }
    if (big) { p.rect(x - 1, y - 1, 3, 2, c, al); p.dot(x - 1 + (s % 2), y - 1, C[5], al); p.rect(x - 1, y + 1, s % 2 ? 2 : 3, 1, C[1], al); }
    else { p.dot(x, y, c, al); p.dot(x + 1, y, C[s % 2 ? 4 : 2], al); if (i % 2) p.dot(x, y + 1, C[1], al); }
  });
}
