#!/usr/bin/env node
// Bake the pixelfx effects the game uses into flipbooks: node tools/pixelfx/bake.mjs [--preview DIR]
// Runs the vendored effects (vendor/, MIT, see vendor/LICENSE and README.md) with Anniabreen's palettes, crops every sheet to what
// is drawn and hands the frames to pack.py, which writes src/pixelfx-art.js. The game only ever draws ready pictures: none of
// this code runs on a player's phone.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { createFrame, clearFrame, createFx, composite } from "./vendor/src/core/index.js";

const HERE = dirname(fileURLToPath(import.meta.url)), V = "./vendor/src/fx/";
const BLOOD = ["#26060a", "#480b10", "#6e1115", "#94191a", "#b8342c"], WATER = ["#0b1218", "#14222c", "#1f3542", "#2f4d5c", "#4a6d7c"];
const BONE = ["#3a3226", "#6a5d48", "#94866a", "#beb193", "#e2d8bc"], ICHOR = ["#141c0c", "#263a14", "#3f5c20", "#5f822e", "#8aa84a"];
const STEEL = ["#2e2620", "#6a4a2c", "#a87842", "#d6a860", "#f0d79a", "#faf0d2", "#ffffff"];
const EARTH = ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#8a7556", "#a89272", "#c8b690"];
const FLAME = ["#2a0d0a", "#571710", "#8c2a14", "#bd4a18", "#dd7424", "#efa23c", "#f6c968", "#fbe8ae", "#fff6dc"];
const MOON = ["#060a1c", "#0f1a42", "#1c3478", "#2f5cb4", "#5a90dc", "#94c0f2", "#d0e6fc", "#ffffff"];
const PALE = ["#141a28", "#28344c", "#465a7c", "#7088a8", "#a2b8ce", "#d2e0ea", "#ffffff"];

// name: [module, options, { t0, t1, fps, light }]  — t0..t1 is the stretch of the effect that is baked; light scales its own glow; front leaves out what the effect
// lays on the ground, where that is drawn side-on and would not lie on our isometric ground
const SHEETS = {
  spark_a: [V + "impacts/hit-spark.js", { palette: STEEL, aim: -0.15, seed: 4 }, { t1: 0.3, fps: 24, light: 0.3 }],
  spark_b: [V + "impacts/hit-spark.js", { palette: STEEL, aim: 0.35, seed: 11 }, { t1: 0.3, fps: 24, light: 0.3 }],
  thud: [V + "impacts/blunt-hit.js", { palette: EARTH, warm: "#c8a070", dust: "#a08e78" }, { t0: 0.03, t1: 0.7, fps: 20, light: 0.25 }],
  blood_a: ["./own/blood.js", { palette: BLOOD, seed: 3 }, {}],
  blood_b: ["./own/blood.js", { palette: BLOOD, seed: 8, n: 28 }, {}],
  blood_c: ["./own/blood.js", { palette: BLOOD, seed: 21, n: 64, power: 1.4 }, {}],
  water_a: ["./own/blood.js", { palette: WATER, seed: 3 }, {}],
  bone_a: ["./own/blood.js", { palette: BONE, seed: 5, n: 26, chips: true }, {}],
  ichor_a: ["./own/blood.js", { palette: ICHOR, seed: 3 }, {}],
  fall: ["./own/dust.js", {}, { light: 0 }],
  fireball: [V + "fire/fireball.js", { palette: FLAME }, { fps: 20, light: 0.55 }],
  bolt: [V + "lightning/lightning-strike.js", {}, { t0: 0.767, t1: 1.95, fps: 24, light: 0.6, front: true }],
  campfire: [V + "fire/campfire.js", { palette: FLAME }, { fps: 15, light: 0.35 }],
  moongate: [V + "arcane/portal.js", { palette: MOON, width: 17, height: 32 }, { fps: 15, light: 0.6, front: true }],
  soul: [V + "spawn/soul-rise.js", { palette: PALE }, { t0: 0.87, t1: 2.7, fps: 15, light: 0.1, front: true }],
};

const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const out = join(tmpdir(), "pixelfx-bake-" + process.pid);
mkdirSync(out, { recursive: true });
const index = {};
for (const [name, [file, options, b]] of Object.entries(SHEETS)) {
  if (only && !only.includes(name)) continue;
  const full = await import(file), mod = b.front ? { ...full, drawBack: undefined } : full, m = mod.meta, [W, H] = m.size, [OX, OY] = m.origin, fps = b.fps ?? m.fps;
  const t0 = b.t0 ?? 0, t1 = b.t1 ?? m.duration, n = Math.round((t1 - t0) * fps), pad = 10;
  const fx = createFx(mod, { x: OX + pad, y: OY + pad, light: b.light ?? 1, ...options }), f = createFrame(W + pad * 2, H + pad * 2);
  if (t0) fx.update(t0);
  const frames = [];
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    if (i) fx.update(1 / fps);
    clearFrame(f);
    fx.draw(f);
    const px = composite(f, new Uint8ClampedArray(f.w * f.h * 4), null);
    for (let j = 3; j < px.length; j += 4) {
      if (px[j] < 250) px[j] = px[j] < 14 ? 0 : Math.round(px[j] / 20) * 20;   // the glow in steps, not a smear
      if (!px[j]) { px[j - 1] = px[j - 2] = px[j - 3] = 0; continue; }
      const k = (j - 3) / 4, x = k % f.w, y = (k / f.w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    frames.push(px);
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, cols = Math.max(1, Math.min(n, Math.floor(2000 / w))), rows = Math.ceil(n / cols);
  const sheet = Buffer.alloc(cols * w * rows * h * 4);
  frames.forEach((px, i) => {
    const cx = (i % cols) * w, cy = ((i / cols) | 0) * h;
    for (let y = 0; y < h; y++) Buffer.from(px.buffer, ((y + y0) * f.w + x0) * 4, w * 4).copy(sheet, ((cy + y) * cols * w + cx) * 4);
  });
  writeFileSync(join(out, name + ".rgba"), sheet);
  index[name] = { w, h, n, cols, fps, ox: OX + pad - x0, oy: OY + pad - y0, loop: m.loop ? 1 : 0 };
}
writeFileSync(join(out, "index.json"), JSON.stringify(index));
const r = spawnSync("python3", [join(HERE, "pack.py"), out, ...process.argv.slice(2)], { stdio: "inherit" });
rmSync(out, { recursive: true, force: true });
process.exit(r.status ?? 1);
