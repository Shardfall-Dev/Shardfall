// Anniabreen's own: steam, sooty smoke, poison gas, and a gush of fire: rolling puffs that rise, widen and tear apart. Pixelfx painter.
import { burst, clamp, fit, hex, noise2 } from "../vendor/src/core/index.js";

export const meta = {
  name: "Vapour", size: [88, 100], origin: [44, 86], duration: 1.6, loop: false, fps: 15,
  options: { palette: ["#4a4c50", "#6a6d72", "#8e9196", "#b2b5b8", "#d2d4d6"], seed: 1, n: 9, spread: 5, rise: 34, size: 4, alpha: 0.5, emit: 0.7, life: 0.9, drift: 0, burstOut: 0, embers: 0, hot: 0, light: "#ff9a3c" },
};

export function draw(p, t, o) {
  const C = fit(o.palette, 5), H = fit(["#5e554f", "#7c2410", "#c04c18", "#ec8a2c", "#fccc6c", "#fff2c8"], 6);
  if (o.hot && t < 0.45) p.glow(0, -12, 34, hex(o.light), 0.5 * (1 - t / 0.45));
  burst(o.n, o.seed, (r, i) => {
    const t0 = r.range(0, o.emit), life = o.life * r.range(0.7, 1), k = (t - t0) / life; if (k <= 0 || k >= 1) return;
    const a = r.range(0, Math.PI * 2), out = o.burstOut * r.range(0.4, 1) * Math.sqrt(k), e = 1 - (1 - k) * (1 - k);
    const x = r.range(-o.spread, o.spread) + Math.cos(a) * out + o.drift * k + Math.sin(t * 4 + i * 2) * 1.5 * k, y = Math.sin(a) * out * 0.5 - o.rise * r.range(0.6, 1) * e - 1;
    const rad = o.size * r.range(0.6, 1.1) * (0.5 + 0.9 * e), al = o.alpha * clamp(k * 6) * (1 - k * k), heat = o.hot ? 1 - k * 1.5 : 0;
    for (let v = -Math.ceil(rad); v <= rad; v++) for (let u = -Math.ceil(rad); u <= rad; u++) {
      const q = Math.hypot(u, v * 1.15) / rad + (noise2((x + u) * 0.35 + i * 7, (y + v) * 0.35 + t * 2, o.seed) - 0.5) * (heat > 0 ? 1.15 : 0.7); if (q >= 1) continue;
      const lit = v < -rad * 0.15 && u < rad * 0.4;
      const c = heat > 0.05 ? H[clamp(Math.floor((heat * 1.05 + (1 - q) * 0.4) * 5), 0, 5)] : C[clamp((lit ? 3 : 2) + (q < 0.35 ? 1 : 0) - (k > 0.7 ? 1 : 0), 0, 4)];
      if (heat > 0.3) p.dot(x + u, y + v, c, Math.min(1, al * 1.8)); else p.blend(Math.floor(x) + u, Math.floor(y) + v, c, al * (q > 0.6 ? 0.45 : 0.8));   // fire is solid, vapour is see-through
    }
  });
  burst(o.embers, o.seed + 40, (r, i) => {
    const t0 = r.range(0, o.emit), life = r.range(0.5, 1.1), k = (t - t0) / life; if (k <= 0 || k >= 1) return;
    const x = r.range(-o.spread, o.spread) * 1.2 + Math.sin(t * 7 + i * 3) * 2.5 * k + r.range(-14, 14) * k, y = -4 - r.range(24, 66) * k;
    p.dot(x, y, H[k < 0.3 ? 5 : k < 0.6 ? 4 : k < 0.85 ? 3 : 2], 1); if (i % 3 === 0 && k < 0.6) p.dot(x, y + 1, H[2], 1);
  });
}
