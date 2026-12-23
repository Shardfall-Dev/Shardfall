// Anniabreen's own: a bare flame with no torch or bowl, for the fire props that are already painted. Built from the pixelfx fire
// parts (Sprite Fusion's recipe, MIT, Copyright (c) 2026 Hugo Duprez), the way its torch and brazier are.
import { fit } from "../vendor/src/core/index.js";
import { noiseFor, hotFirst, burn } from "../vendor/src/fx/fire/_lib.js";

export const meta = {
  name: "Bare flame", size: [56, 72], origin: [28, 60], duration: 2, loop: true, fps: 15,
  options: { palette: ["#571710", "#8c2a14", "#dd7424", "#efa23c", "#fbe8ae"], height: 22, seed: 3 },
};
const D = meta.duration, NL = noiseFor(D);
const TONGUES = [[-3, -1, 0.72, 2.2, 1], [3.1, -1, 0.68, 2.2, 1], [-4.6, 0.5, 0.42, 1.7, 0], [4.8, 0.5, 0.46, 1.7, 0], [0, 0, 1, 3.2, 0]];

export function draw(p, t, o) {
  const H = hotFirst(fit(o.palette, 9));
  burn(p, t, TONGUES, { H, D, NL, S: o.seed, x: 0, y: 0, height: o.height, lean: 0.1, spread: 5, puffs: 9, licks: 4, smoke: 3, smokeSize: 1.8, smokeLife: [0.9, 1.4], embers: 5, glowR: 30, glow: 0.6, wind: 1.5, mid: () => {} });
}
