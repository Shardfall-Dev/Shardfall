#!/usr/bin/env node
// Bake the pixelfx effects the game uses into flipbooks: node tools/pixelfx/bake.mjs [--set combat|world] [--preview DIR]
// Runs the vendored effects (vendor/, MIT, see vendor/LICENSE and README.md) with Anniabreen's palettes, crops every sheet to what
// is drawn and hands the frames to pack.py, which writes src/pixelfx-art.js (or src/pixelfx-art-<set>.js). The tables are in
// sheets/. The game only ever draws ready pictures: none of this code runs on a player's phone.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { createFrame, clearFrame, createFx, composite } from "./vendor/src/core/index.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = k => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null, set = arg("--set") || "combat";
const { SHEETS } = await import("./sheets/" + set + ".mjs");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1].split(",") : null;
const out = join(tmpdir(), "pixelfx-bake-" + process.pid);
mkdirSync(out, { recursive: true });
const index = {};
for (const [name, [file, options, b]] of Object.entries(SHEETS)) {
  if (only && !only.includes(name)) continue;
  const [path, part] = file.split("#"), all = await import(path), full = part ? all[part] : all, mod = b.front ? { ...full, drawBack: undefined } : full, m = mod.meta, [W, H] = m.size, [OX, OY] = m.origin, fps = b.fps ?? m.fps;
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
  index[name] = { w, h, n, cols, fps, ox: OX + pad - x0, oy: OY + pad - y0, loop: m.loop ? 1 : 0, lazy: b.lazy ? 1 : 0, tint: b.tint ? 1 : 0 };
}
writeFileSync(join(out, "index.json"), JSON.stringify(index));
const r = spawnSync("python3", [join(HERE, "pack.py"), out, ...process.argv.slice(2)], { stdio: "inherit" });
rmSync(out, { recursive: true, force: true });
process.exit(r.status ?? 1);
