// Anniabreen's own spell parts, drawn once in greys and tinted by the game with each spell's four colours (VFX.tint in
// src/spellfx.js), so every school of magic shares one set of pictures. Written against the pixelfx painter. Each export is one
// sheet ("./own/magic.js#seal" in sheets/combat.mjs). Everything on the ground is a true 2:1 ellipse, the way the world lies.
import { burst, clamp, fit, noise as wave, TAU } from "../vendor/src/core/index.js";

const GREY = ["#303030", "#606060", "#949494", "#cccccc", "#ffffff"];
const meta = (name, size, origin, duration, more) => ({ name, size, origin, duration, loop: false, fps: 15, options: { palette: GREY, seed: 1, ...more } });
const noise = (x, s) => 0.5 + 0.5 * wave(x, s);   // 0..1
const tone = (C, k) => C[clamp(Math.floor(k * 5), 0, 4)];

// a mark burnt into the ground: it draws itself round, glows, breaks up and lifts away as embers
export const seal = {
  meta: meta("Ground seal", [112, 84], [56, 58], 1.4),
  draw(p, t, o) {
    const C = fit(o.palette, 5), D = 1.4, on = clamp(t / 0.32), off = clamp((t - 0.72) / 0.6);
    const arc = (R, w, from, speed, k) => {
      const steps = Math.ceil(R * 7);
      for (let i = 0; i < steps; i++) {
        const u = i / steps, a = from + u * TAU * speed, n = noise(u * 26, R + o.seed);
        if (u > on || n < off * 1.15) continue;
        const head = clamp(1 - (on - u) * 7) * (on < 1 ? 1 : 0), hot = clamp(0.5 + head + 0.35 * Math.sin(t * 9 + u * 30) * 0.5 + k - off * 0.5);
        for (let v = 0; v < w; v++) p.dot(Math.cos(a) * (R - v), Math.sin(a) * (R - v) / 2, tone(C, hot - v * 0.22), 1 - off * 0.4);
        if (head > 0.5) p.glow(Math.cos(a) * R, Math.sin(a) * R / 2, 5, C[3], 0.05);
      }
    };
    for (let y = -23; y <= 23; y++) for (let x = -46; x <= 46; x++) { const d = Math.hypot(x / 46, y / 23); if (d < 1) p.blend(x, y, C[1], 0.3 * on * (1 - off) * (0.35 + 0.65 * d * d)); }   // the ground inside takes the light
    arc(46, 3, -0.6, 1, 0.35); arc(37, 1, 2.2, -1, 0.1); arc(17, 2, 0.8, 1, 0.2);
    for (let i = 0; i < 8; i++) {   // eight strokes between the rings, no two alike
      const u = i / 8, a = -0.3 + u * TAU; if (u > on * 1.1 - 0.05 || noise(i * 3.1, 7) < off) continue;
      const q = 19 + (i % 3) * 4, x0 = Math.cos(a) * q, y0 = Math.sin(a) * q / 2, x1 = Math.cos(a + (i % 2 ? 0.16 : -0.1)) * 35, y1 = Math.sin(a + (i % 2 ? 0.16 : -0.1)) * 17.5;
      p.line(x0, y0, x1, y1, (w) => tone(C, 0.45 + 0.4 * w + 0.2 * Math.sin(t * 8 + i)), 1 - off);
    }
    p.glow(0, 0, 40, C[2], 0.16 * on * (1 - off));
    burst(30, o.seed + 5, (r) => {   // embers lifting off the line
      const at = r.range(0.15, 0.95), L = r.range(0.35, 0.6), k = (t - at) / L; if (k < 0 || k >= 1) return;
      const a = r.range(0, TAU), R = r.range(0, 1) < 0.7 ? 46 : 30, x = Math.cos(a) * R * (1 - k * 0.15) + Math.sin(k * 5 + a) * 2, y = Math.sin(a) * R / 2 - 26 * k * r.range(0.6, 1);
      p.px(x, y, tone(C, 1 - k * 0.8)); if (k < 0.4) p.px(x, y + 1, tone(C, 0.5));
    });
  },
};

// light climbing round a body: three tapering ribbons and loose motes (blessings, cures, strength)
const ribbon = (p, C, t, o, up) => {
  const D = 1.15, W = 13, H = 46;
  for (let s = 0; s < 3; s++) {
    for (let i = 0; i < 80; i++) {
      const q = i / 80, k = (t - s * 0.09) / 0.8 - q * 0.46; if (k < 0 || k > 1) continue;
      const a = (up ? 1 : -1) * k * TAU * 1.15 + s * TAU / 3, h = up ? k : 1 - k, R = W * (up ? 1 - 0.35 * k : 0.55 + 0.6 * k), x = Math.cos(a) * R, y = Math.sin(a) * R * 0.45 - h * H;
      const back = Math.sin(a) < -0.15, life = (1 - q) * Math.min(1, (1 - k) * 4), w = back ? 1 : q < 0.25 ? 4 : q < 0.55 ? 3 : 2;
      for (let v = 0; v < w; v++) p.dot(x, y + v, tone(C, (back ? 0.25 : 0.55) + 0.45 * (1 - q * 2)), Math.min(1, life * 1.6) * (back ? 0.5 : 1));
      if (!i) p.glow(x, y, 12, C[3], back ? 0.15 : 0.45);
    }
  }
  burst(26, o.seed + 3, (r) => {
    const at = r.range(0.05, 0.6), L = r.range(0.35, 0.55), k = (t - at) / L; if (k < 0 || k >= 1) return;
    const x = r.range(-15, 15) * (up ? 1 - 0.4 * k : 0.7 + 0.5 * k), y0 = r.range(-6, -34), y = y0 + (up ? -18 : 20) * k;
    p.px(x, Math.min(y, 3), tone(C, (up ? 1 : 0.6) - k * 0.7)); if (k < 0.5) p.px(x, Math.min(y + (up ? 1 : -1), 3), C[1]);
  });
};
export const rise = { meta: meta("Light rising", [56, 84], [28, 66], 1.15), draw(p, t, o) { const C = fit(o.palette, 5); p.glow(0, -20, 30, C[2], 0.5 * Math.sin(Math.PI * clamp(t / 1.15))); ribbon(p, C, t, o, true); } };

// a curse settling: smoke gathers above the head, sinks round the body and closes at the feet
export const sink = {
  meta: meta("Curse settling", [64, 88], [32, 74], 1.3),
  draw(p, t, o) {
    const C = fit(o.palette, 5);
    burst(26, o.seed, (r) => {
      const at = r.range(0, 0.42), L = r.range(0.55, 0.85), k = (t - at) / L; if (k < 0 || k >= 1) return;
      const a = r.range(0, TAU) + k * 3.2, R = 15 * (1 - 0.35 * k), x = Math.cos(a) * R, y = -52 + 54 * k * k + Math.sin(a) * R * 0.4, rad = r.range(5, 9) * Math.sin(Math.PI * Math.min(1, k + 0.15));
      p.disc(x, y, rad, (d) => (d > 0.6 ? C[0] : C[1]), (d) => 0.6 * (1 - d * 0.6) * (1 - k * k));
    });
    ribbon(p, C, t * 1.1, o, false);
    const k = clamp((t - 0.7) / 0.5); if (k > 0 && k < 1) for (let i = 0; i < 70; i++) { const a = i / 70 * TAU, R = 20 * (1 - k * 0.7); if (noise(i * 0.4, 3) > k) p.dot(Math.cos(a) * R, Math.sin(a) * R / 2, tone(C, 0.9 - k * 0.6), 1 - k * 0.5); }
  },
};

// a ward closing over somebody: an egg of thin light, brightest at the rim, one gleam sliding across
export const shell = {
  meta: meta("Ward", [64, 84], [32, 68], 1.3),
  draw(p, t, o) {
    const C = fit(o.palette, 5), on = clamp(t / 0.28), off = clamp((t - 0.75) / 0.55), RX = 21, RY = 31, cy = -25, gleam = -1.4 + 3.4 * clamp((t - 0.12) / 0.7);
    p.each(-RX - 1, cy - RY - 1, RX + 1, cy + RY + 1, (x, y, X, Y) => {
      const u = x / RX, v = (y - cy) / RY, d = Math.hypot(u, v); if (d > 1 || (1 - v) / 2 > on) return;   // it closes from the ground up
      const rim = Math.pow(d, 6), g = clamp(1 - Math.abs(u * 0.8 + v * 0.6 - gleam) * 5), edge = clamp(1 - Math.abs((1 - v) / 2 - on) * 14) * (on < 1 ? 1 : 0), swirl = 0.16 * Math.sin(u * 5 + v * 9 + t * 5);
      const k = rim * 0.95 + g * 0.6 * (0.35 + d) + edge + swirl * d; if ((off > 0 && noise(X * 0.4 + Y * 3.7, 3) < off * 1.1)) return;
      if (k > 0.62) p.put(X, Y, tone(C, k), 1); else p.blendPx(X, Y, C[k > 0.3 ? 3 : 2], 0.16 + clamp(k) * 0.55);
    });
    p.glow(0, cy, 34, C[2], 0.16 * on * (1 - off));
    if (off > 0) burst(18, o.seed, (r) => { const a = r.range(0, TAU), y = cy + Math.sin(a) * RY - 14 * off, x = Math.cos(a) * RX * (1 + off * 0.2); if (r.next() > off * 0.7) p.px(x, y, tone(C, 1 - off)); });
  },
};

// smoke that swallows somebody and thins out (hiding, blinking, changing shape)
export const smoke = {
  meta: meta("Smoke", [80, 84], [40, 66], 1.2),
  draw(p, t, o) {
    const C = fit(o.palette, 5);
    burst(24, o.seed, (r, i) => {
      const at = r.range(0, 0.18), L = r.range(0.6, 0.98), k = (t - at) / L; if (k < 0 || k >= 1) return;
      const e = 1 - (1 - k) * (1 - k), x = r.range(-8, 8) + r.range(-16, 16) * e, y = r.range(-38, 0) - 14 * e, rad = r.range(5, 9) * (0.45 + 0.75 * e), sd = i * 7;
      p.disc(x, y, rad, (d, a) => { const lit = -Math.sin(a) * d * 0.5 - Math.cos(a) * d * 0.25 + noise(a * 2 + sd, d * 2) * 0.35; return tone(C, clamp(0.42 + lit * 0.7)); }, (d) => clamp((1 - d) * 2.2) * 0.6 * (1 - k) * (1 - k * 0.3));
    });
  },
};

// a handful of light thrown off something: a potion drunk, a lock that gives, a spell undone
export const glint = {
  meta: meta("Glint", [72, 64], [36, 38], 0.75),
  draw(p, t, o) {
    const C = fit(o.palette, 5); p.glow(0, 0, 26, C[3], 0.9 * Math.pow(1 - clamp(t / 0.4), 1.6)); if (t < 0.14) p.circle(0, 0, 5 - t * 20, C[4]);
    burst(30, o.seed, (r) => {
      const L = r.range(0.35, 0.72), k = t / L; if (k >= 1) return; const a = r.range(0, TAU), v = r.range(10, 32), e = 1 - Math.pow(1 - k, 2.4), x = Math.cos(a) * v * e, y = Math.sin(a) * v * 0.7 * e + 12 * k * k, tail = 7 * (1 - k);
      for (let j = 0; j <= tail; j++) p.dot(x - Math.cos(a) * j, y - Math.sin(a) * 0.7 * j, tone(C, 1 - k * 0.5 - j * 0.1), 1 - k * 0.5);
    });
  },
};

// a shaft of light from above with dust in it (raising the dead, recall, great summons)
export const shaft = {
  meta: meta("Shaft of light", [64, 150], [32, 136], 1.6),
  draw(p, t, o) {
    const C = fit(o.palette, 5), a = Math.sin(Math.PI * Math.pow(clamp(t / 1.6), 0.55)), W = 17 * (0.5 + 0.5 * a), H = 128;
    p.each(-20, -H, 20, 9, (x, y, X, Y) => {
      const w = W * (0.72 + 0.28 * (1 + y / H)), u = x / w; if (Math.abs(u) > 1) return; const foot = y > 0 ? Math.sqrt(Math.max(0, 1 - u * u)) * w / 2 : 99; if (y > foot) return;
      const ray = clamp(noise(u * 5 + 40 + t * 0.8, 9) * 0.75 + noise(u * 13 - t, 5) * 0.4), k = a * (0.12 + 0.75 * ray * ray) * Math.pow(clamp(1 + y / H), 0.65) * (1 - Math.pow(Math.abs(u), 3));
      if (k > 0.03) p.blendPx(X, Y, tone(C, 0.35 + ray * 0.55), clamp(k));
    });
    p.glow(0, 0, 30, C[3], 0.6 * a);
    burst(40, o.seed, (r) => { const at = r.range(0, 0.9), L = r.range(0.5, 0.75), k = (t - at) / L; if (k < 0 || k >= 1) return; p.px(r.range(-13, 13) + Math.sin(k * 6 + at * 9) * 2, 4 - r.range(30, 90) * k, tone(C, 1 - k * 0.6)); });
  },
};

// the ground struck hard: dust rolls outwards in a ring and clods jump (creature slams, earthquakes)
export const dust = {
  meta: meta("Ground dust", [176, 116], [88, 74], 1.1),
  draw(p, t, o) {
    const C = fit(o.palette, 5), puffs = [];
    burst(46, o.seed, (r, i) => {
      const L = r.range(0.7, 1.05), k = t / L; if (k >= 1) return;
      const a = i / 46 * TAU + r.range(-0.1, 0.1), e = 1 - Math.pow(1 - k, 2.6), R = r.range(48, 70) * e, y = Math.sin(a) * R / 2;
      puffs.push([Math.cos(a) * R, y, r.range(6, 11) * (0.4 + 0.8 * e), k, i, r.range(6, 16) * k]);
    });
    puffs.sort((a, b) => a[1] - b[1]);   // the far side first
    for (const [x, y, rad, k, sd, up] of puffs) p.disc(x, y - rad * 0.5 - up, rad, (d, a) => tone(C, clamp(0.45 - Math.sin(a) * d * 0.32 + (noise(a * 2 + sd, d * 2) - 0.5) * 0.35)), (d) => clamp((1 - d) * 2.4) * 0.72 * (1 - k) * (1 - k * 0.4));
    burst(26, o.seed + 9, (r) => {
      const a = r.range(0, TAU), v = r.range(25, 75), up = r.range(60, 125), g = 260, x = Math.cos(a) * v * t, z = up * t - g * t * t / 2, y = Math.sin(a) * v * t / 2; if (z < 0 || t > 1) return;
      const s = r.int ? r.int(1, 3) : 2; p.rect(x, y - z, s, s, C[1]); p.px(x, y - z, C[3]);
    });
  },
};
