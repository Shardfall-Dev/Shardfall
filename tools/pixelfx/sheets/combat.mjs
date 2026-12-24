// Blows, wounds, spells, creatures and states: src/pixelfx-art.js, drawn by src/spellfx.js
import { BLOOD, WATER, BONE, ICHOR, STEEL, EARTH, FLAME, MOON, PALE, EDGE, FROST, GRAVE, ROOT } from "./palettes.mjs";
const V = "./vendor/src/fx/";

// name: [module, options, { t0, t1, fps, light }]  — t0..t1 is the stretch of the effect that is baked; light scales its own glow; lazy sheets are
// decoded the first time they are asked for, the rest at the start; front leaves out what the effect
// lays on the ground, where that is drawn side-on and would not lie on our isometric ground
export const SHEETS = {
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
  slash: [V + "melee/sword-slash.js", { palette: EDGE, sparks: STEEL }, { t1: 0.32, fps: 24, light: 0.15 }],
  thrust: [V + "melee/thrust.js", { palette: EDGE, sparks: STEEL }, { t1: 0.3, fps: 24, light: 0.15 }],
  claw: [V + "melee/claw-swipe.js", { palette: BLOOD, sparks: BLOOD }, { t1: 0.5, fps: 24, light: 0 }],
  venom: ["./own/drip.js", { palette: ICHOR }, {}],
  snare: [V + "nature/root-snare.js", { palette: ROOT, glow: ROOT }, { t0: 0.15, t1: 1.75, fps: 18, light: 0, front: true, lazy: true }],
  gatein: [V + "spawn/spawn-portal.js", { palette: GRAVE }, { t0: 0.3, t1: 2.6, fps: 15, light: 0.4, lazy: true }],
  breath_fire: [V + "fire/fire-breath.js", { palette: FLAME }, { fps: 15, light: 0.5, lazy: true }],
  breath_frost: [V + "ice/frost-breath.js", { palette: FROST }, { fps: 15, light: 0.25, lazy: true }],
  breath_venom: [V + "ice/frost-breath.js", { palette: ICHOR, seed: 5 }, { fps: 15, light: 0.15, lazy: true }],
  flame: ["./own/flame.js", { palette: FLAME }, { fps: 15, light: 0.3 }],
  flame_pale: ["./own/flame.js", { palette: PALE, seed: 8 }, { fps: 15, light: 0.3, lazy: true }],
  // spell parts in greys, tinted by the game with each spell's own colours
  seal: ["./own/magic.js#seal", {}, { fps: 15, light: 0.5, tint: true }],
  rise: ["./own/magic.js#rise", {}, { fps: 15, light: 0.5, tint: true }],
  sink: ["./own/magic.js#sink", {}, { fps: 15, light: 0.3, tint: true }],
  shell: ["./own/magic.js#shell", {}, { fps: 15, light: 0.5, tint: true }],
  smoke: ["./own/magic.js#smoke", {}, { fps: 15, light: 0, tint: true }],
  glint: ["./own/magic.js#glint", {}, { fps: 15, light: 0.6, tint: true }],
  shaft: ["./own/magic.js#shaft", {}, { fps: 15, light: 0.5, tint: true }],
  missile: [V + "fire/fireball.js", { palette: ["#303030", "#606060", "#949494", "#cccccc", "#ffffff"] }, { fps: 20, light: 0.55 , tint: true }],
  dust: ["./own/magic.js#dust", {}, { fps: 15, light: 0, tint: true }],
  // each spell its own shape on the way (own/spells.js): Arcane Arrow, Aether Bolt, Mindburst; and the two great fires
  dart: ["./own/spells.js#dart", {}, { fps: 20, light: 0.55, tint: true }],
  orbit: ["./own/spells.js#orbit", {}, { fps: 20, light: 0.55, tint: true }],
  pulse: ["./own/spells.js#pulse", {}, { fps: 20, light: 0.45, tint: true }],
  column: ["./own/spells.js#column", {}, { fps: 15, light: 0.5, lazy: true }],
  blast: ["./own/spells.js#blast", {}, { fps: 18, light: 0.55, lazy: true }],
};
