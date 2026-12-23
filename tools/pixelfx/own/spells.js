// Anniabreen's own: what a spell looks like on its way and where the great fire spells land. Written against the pixelfx painter,
// like own/magic.js. The three missiles are painted in greys and tinted by the game (each spell its own shape, so a player tells
// them apart by outline and not only by colour); they point along +x with the nose on the origin. The fires use our flame colours.
import { burst, clamp, fit, noise as wave, TAU } from "../vendor/src/core/index.js";
import { flameTongue, BIG_LAYERS, BACK_LAYERS, hotFirst } from "../vendor/src/fx/fire/_lib.js";

const GREY = ["#303030", "#606060", "#949494", "#cccccc", "#ffffff"];
const FLAME = ["#2a0d0a", "#571710", "#8c2a14", "#bd4a18", "#dd7424", "#efa23c", "#f6c968", "#fbe8ae", "#fff6dc"];
const tone = (C, k) => C[clamp(Math.floor(k * C.length), 0, C.length - 1)];
const noise = (x, s) => 0.5 + 0.5 * wave(x, s);
const loop = (name, size, origin, duration, fps) => ({ name, size, origin, duration, loop: true, fps, options: { palette: GREY, seed: 1 } });

// Arcane Arrow: a thin dart of light, a hard arrowhead and a long straight wake
export const dart = {
  meta: loop("Dart of light", [96, 28], [78, 14], 0.4, 20),
  draw(p, t, o) {
    const C = fit(o.palette, 5), ph = t / 0.4;
    p.glow(-2, 0, 10, C[3], 0.75); p.glow(-20, 0, 7, C[2], 0.3);
    for (let i = 6; i < 66; i++) {   // the wake: bright and three wide behind the head, a single fading line at the end
      const q = (i - 6) / 60, w = q < 0.15 ? 1 : 0, gap = Math.sin(TAU * (ph * 2 + i / 11)) > 0.72 && q > 0.3; if (gap) continue;
      for (let v = -w; v <= w; v++) p.dot(-i, v, tone(C, 0.95 - q * 0.75 - Math.abs(v) * 0.25), 1 - q * 0.8);
    }
    for (let x = -9; x <= 6; x++) {   // the head
      const h = x > 0 ? (6 - x) * 0.75 : 4.5 * (1 + x / 9) + 0.6;
      for (let y = -Math.round(h); y <= Math.round(h); y++) p.px(x, y, Math.abs(y) < h * 0.5 ? C[4] : x < -4 ? C[2] : C[3]);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) p.px(-9 - i, s * (2 + i * 0.55), tone(C, 0.8 - i * 0.07));   // the barbs swept back
    for (let i = 0; i < 12; i++) { const k = (ph + i / 12) % 1, y0 = ((i * 37) % 11) - 5; p.px(-12 - k * 58, y0 * (0.3 + k * 0.9), tone(C, 0.95 - k * 0.75)); }
  },
};

// Aether Bolt: a hard ball of force, two sparks circling it, arcs jumping off it and a twisted tail
export const orbit = {
  meta: loop("Ball of force", [100, 48], [72, 24], 0.5, 20),
  draw(p, t, o) {
    const C = fit(o.palette, 5), ph = t / 0.5, fr = Math.floor(ph * 10 + 0.001);
    for (let i = 8; i < 62; i += 1) {   // the tail: two strands wound round each other
      const q = (i - 8) / 54, A = 6 * (1 - q * 0.6), a = i / 7 - TAU * ph;
      for (const s of [0, Math.PI]) { const y = Math.sin(a + s) * A, back = Math.cos(a + s) < 0; p.dot(-i, y, tone(C, (back ? 0.45 : 0.85) - q * 0.5), (1 - q) * (back ? 0.6 : 1)); if (!back && q < 0.5) p.dot(-i, y + 1, tone(C, 0.6 - q * 0.4), 1 - q); }
    }
    p.glow(0, 0, 19, C[2], 0.55); p.glow(0, 0, 11, C[3], 0.6);
    for (let k = 0; k < 2; k++) { const a = TAU * (ph + k / 2); if (Math.sin(a) < 0) { p.px(Math.cos(a) * 12, Math.sin(a) * 7, C[3]); p.px(Math.cos(a - 0.3) * 12, Math.sin(a - 0.3) * 7, C[1]); } }   // the far spark first
    p.disc(0, 0, 7.5, (d) => (d < 0.4 ? C[4] : d < 0.72 ? C[3] : d < 0.9 ? C[2] : C[1]), () => 1);
    for (let k = 0; k < 3; k++) {   // arcs: a new jagged path every frame
      const r = wave(fr * 3.1 + k * 7.7, 5) * Math.PI, a0 = k * TAU / 3 + r; let x = Math.cos(a0) * 6, y = Math.sin(a0) * 6;
      for (let s = 0; s < 4; s++) { const a = a0 + (noise(fr * 5.3 + k * 2.9 + s * 1.7, 9) - 0.5) * 2.4, nx = x + Math.cos(a) * 4.5, ny = y + Math.sin(a) * 3.5; p.line(x, y, nx, ny, s < 2 ? C[4] : C[3]); x = nx; y = ny; }
    }
    for (let k = 0; k < 2; k++) { const a = TAU * (ph + k / 2); if (Math.sin(a) >= 0) { p.rect(Math.cos(a) * 12 - 1, Math.sin(a) * 7 - 1, 2, 2, C[4]); p.px(Math.cos(a - 0.3) * 12, Math.sin(a - 0.3) * 7, C[2]); p.px(Math.cos(a - 0.55) * 12, Math.sin(a - 0.55) * 7, C[1]); } }
  },
};

// Mindburst: no body at all, only the thought itself: bowed waves one behind another, widening as they go
export const pulse = {
  meta: loop("Waves of thought", [92, 56], [70, 28], 0.5, 20),
  draw(p, t, o) {
    const C = fit(o.palette, 5), ph = t / 0.5;
    p.glow(-4, 0, 14, C[2], 0.4);
    for (let i = 0; i < 4; i++) {
      const k = (ph + i / 4) % 1, x0 = -54 + 56 * k, R = 20 - 13 * k, a = Math.sin(Math.PI * k), span = 1.05;
      for (let s = -24; s <= 24; s++) { const an = (s / 24) * span, x = x0 + Math.cos(an) * R - R, y = Math.sin(an) * R * 1.15, w = Math.abs(s) < 14 ? 2 : 1; for (let v = 0; v < w; v++) p.dot(x - v, y, tone(C, 0.35 + 0.65 * k - v * 0.25 - Math.abs(s) / 60), a); }
    }
    for (let x = -3; x <= 3; x++) for (let y = -3 + Math.abs(x); y <= 3 - Math.abs(x); y++) p.px(x, y, Math.abs(x) + Math.abs(y) < 2 ? C[4] : C[3]);   // the point of it
    for (let i = 0; i < 8; i++) { const k = (ph * 2 + i / 8) % 1, a = i * 2.4; p.px(-6 - k * 40, Math.sin(a) * (4 + 14 * k), tone(C, 0.9 - k * 0.7)); }
  },
};

// Flame Pillar: fire breaks out of the ground, stands as tall as a house and falls back
export const column = {
  meta: { name: "Pillar of flame", size: [110, 190], origin: [55, 168], duration: 1.35, loop: false, fps: 15, options: { palette: FLAME, seed: 4 } },
  draw(p, t, o) {
    const C = fit(o.palette, 9), H = hotFirst(C), up = clamp(t / 0.16), down = clamp((t - 0.95) / 0.4), env = (1 - Math.pow(1 - up, 3)) * (1 - down * down), top = 150 * env, N = (rate, seed, off = 0) => wave(t * rate + off, seed + o.seed);
    for (let y = -13; y <= 13; y++) for (let x = -34; x <= 34; x++) { const d = Math.hypot(x / 34, y / 13); if (d < 1) p.blend(x, y, d < 0.45 ? C[7] : d < 0.75 ? C[5] : C[3], (1 - d * 0.5) * 0.85 * Math.min(1, env * 1.6) * (1 - down)); }   // the ground it breaks through, lit
    p.glow(0, -top * 0.45, 56, C[4], 0.5 * env); p.glow(0, -8, 40, C[6], 0.5 * env);
    for (let i = 0; i < 6; i++) { const x = -20 + i * 8 + N(3, i) * 3, h = top * (0.45 + 0.3 * noise(i * 1.7 + t * 5, 3)); flameTongue(p, x, 2 - Math.abs(i - 2.5) * 1.5, h, 8, N(2, i + 20) * 9, N, 30 + i, H, BACK_LAYERS, 0.8, 2); }
    flameTongue(p, 0, 5, top, 17, N(1.5, 2) * 8, N, 1, H, BIG_LAYERS, 1.1, 3);
    for (const s of [-1, 1]) flameTongue(p, s * 12 + N(4, 5 + s) * 2, 6, top * (0.62 + 0.12 * N(6, 8 + s)), 10, s * 7 + N(3, 9 + s) * 6, N, 11 + s, H, BIG_LAYERS, 0.9, 2.4);
    burst(46, o.seed, (r) => {   // embers thrown up the whole height
      const at = r.range(0.02, 0.95), L = r.range(0.35, 0.7), k = (t - at) / L; if (k < 0 || k >= 1) return;
      const x = r.range(-22, 22) + Math.sin(k * 5 + at * 20) * 4 + r.range(-18, 18) * k, y = -r.range(10, 60) - r.range(70, 120) * k;
      p.px(x, y, tone(C, 1 - k * 0.75)); if (k < 0.5) p.px(x, y + 1, tone(C, 0.75 - k * 0.5));
    });
    if (down > 0) burst(12, o.seed + 7, (r, i) => {   // what is left of it: smoke
      const k = clamp((t - 0.95 - r.range(0, 0.12)) / 0.4); if (k <= 0 || k >= 1) return; const x = r.range(-16, 16), y = -r.range(10, 90) - 26 * k, rad = r.range(5, 9) * (0.6 + 0.6 * k);
      p.disc(x, y, rad, (d) => (d > 0.55 ? C[0] : C[1]), (d) => clamp((1 - d) * 2) * 0.5 * (1 - k));
    });
  },
};

// Delayed Explosion and falling stones: a ball of fire that opens, rolls outward and turns to smoke, with burning scraps thrown wide
export const blast = {
  meta: { name: "Fire blast", size: [190, 180], origin: [95, 132], duration: 0.95, loop: false, fps: 18, options: { palette: FLAME, seed: 6 } },
  draw(p, t, o) {
    const C = fit(o.palette, 9), k0 = clamp(t / 0.95), open = 1 - Math.pow(1 - clamp(t / 0.3), 2.6);
    for (let y = -20; y <= 20; y++) for (let x = -62; x <= 62; x++) { const d = Math.hypot(x / (62 * open + 1), y / (20 * open + 1)); if (d < 1) p.blend(x, y + 4, d < 0.5 ? C[7] : C[5], (1 - d) * 0.8 * Math.pow(1 - k0, 1.5)); }   // the ground lit under it
    p.glow(0, -16, 70, C[5], 0.7 * Math.pow(1 - k0, 1.4)); if (t < 0.12) p.disc(0, -30, 8 + t * 210, () => C[8], () => 1);
    const puffs = [];
    burst(26, o.seed, (r, i) => {
      const L = r.range(0.55, 0.95), k = t / L; if (k >= 1) return; const a = i / 26 * TAU + r.range(-0.15, 0.15), e = 1 - Math.pow(1 - k, 2.8), v = i % 3 ? r.range(22, 54) : r.range(0, 16);
      puffs.push([Math.cos(a) * v * e, Math.sin(a) * v * 0.8 * e - 30 - r.range(6, 26) * k, r.range(10, 17) * (0.55 + 0.7 * e) * (1 - k * 0.25), k, i]);
    });
    puffs.sort((a, b) => a[1] - b[1]);
    for (const [x, y, rad, k, sd] of puffs) {
      const heat = 1.08 - k * k * 1.3;   // white and yellow at first, then orange, red, and soot at the end
      p.disc(x, y, rad, (d, a) => tone(C, clamp(heat - d * 0.3 + (noise(a * 2 + sd, d * 3) - 0.5) * 0.25 + (Math.sin(a) < 0 ? 0.08 : -0.06), 0, 0.99)), (d) => clamp((1 - d) * 3) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4) * (heat < 0.15 ? 0.55 : 1));
    }
    burst(30, o.seed + 3, (r) => {   // scraps on fire, each with a short tail
      const a = r.range(0, TAU), v = r.range(60, 150), upv = r.range(40, 150), L = r.range(0.5, 0.9); if (t > L) return;
      for (let j = 0; j < 4; j++) { const tt = t - j * 0.018; if (tt < 0) break; const z = upv * tt - 240 * tt * tt; if (z < -2) break; p.px(Math.cos(a) * v * tt, Math.sin(a) * v * tt * 0.5 - 12 - z, tone(C, 0.99 - (t / L) * 0.6 - j * 0.12)); }
    });
  },
};
