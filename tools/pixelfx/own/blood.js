// Anniabreen's own: a wound's spray. Drops thrown on along the blow, falling and leaving specks on the ground, with a short
// torn sheet at the wound itself. Written against the pixelfx painter; the palette decides whether it is blood, dark water,
// bone chips or slime (dark to bright).
import { burst, fly, flyV, clamp, fit } from "../vendor/src/core/index.js";

export const meta = {
  name: "Wound spray", size: [120, 84], origin: [44, 70], duration: 1.1, loop: false, fps: 24,
  options: { palette: ["#2a0508", "#4e0a0e", "#7c1214", "#a81c1c", "#cc3a30"], height: 24, seed: 1, n: 34, power: 1, chips: false },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 5), D = meta.duration, Y = -o.height;
  // the sheet: a ragged crescent torn out of the wound for the first sixth of a second
  if (t < 0.17) {
    const k = t / 0.17;
    burst(13, o.seed + 50, (r) => {
      const a = r.range(-0.95, 0.5), L = r.range(7, 20) * (0.45 + k * 0.75) * o.power, w = 3.6 * (1 - k) + 0.8;
      p.beam(Math.cos(a) * L * k * 0.7, Y + Math.sin(a) * L * k * 0.7, Math.cos(a) * L, Y + Math.sin(a) * L, w, (u) => (u > 0.75 ? C[2] : k < 0.4 ? C[4] : C[3]));
    });
  }
  burst(o.n, o.seed, (r, i) => {
    const a = r.range(-1.25, 0.25), v = r.range(18, 88) * o.power, vx = Math.cos(a) * v * (r.chance(0.2) ? -0.5 : 1), vy = Math.sin(a) * v - 18;
    const g = 330, floor = r.range(-3, 7), big = i % 3 === 0, col = r.pick([C[1], C[2], C[3], C[3]]);
    let [x, y] = fly(0, Y, vx, vy, t, g, 1.2);
    if (y >= floor) {   // landed: a flat speck that dries and goes
      let lo = 0, hi = t;
      for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (fly(0, Y, vx, vy, m, g, 1.2)[1] >= floor) hi = m; else lo = m; }
      const sx = Math.round(fly(0, Y, vx, vy, hi, g, 1.2)[0]), al = clamp((D - t) / 0.35);
      for (let k = 0; k < (big ? 4 : 2); k++) p.dot(sx + k, floor, k ? C[1] : C[2], al);
      if (big && !o.chips) { p.dot(sx + 1, floor + 1, C[0], al); p.dot(sx + 2, floor + 1, C[1], al); }
      return;
    }
    const [ux, uy] = flyV(vx, vy, t, g, 1.2), l = Math.hypot(ux, uy) || 1;
    if (o.chips) { p.rect(x, y, big ? 2 : 1, i % 3 ? 1 : 2, i % 3 ? C[3] : C[4]); return; }
    const len = Math.min(5, l * 0.035) * (big ? 1.2 : 0.8);
    p.line(x - (ux / l) * len, y - (uy / l) * len, x, y, (u) => (u < 0.4 ? C[1] : col));
    if (big) { p.px(x, y, C[4]); p.px(x, y + 1, C[2]); p.px(x - 1, y, col); p.px(x + 1, y, C[3]); }
  });
}
