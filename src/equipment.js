<script>
/* Shardfall equipment module (SF.EQ) — equipment slots, armor families, material variants, weight and encumbrance,
   effective attributes, body-region armor, durability, and the validated item commands the UI calls.
   Pure, renderer-free, network-free: runs in the browser after the rules (SF) and Magery modules, and in node for tests.
   Spec: docs/equipment/STATUS.md (Equipment, Paper Doll, Inventory & Armor System v1.0). All numbers below are tuning data. */
(function (root) {
'use strict';
const SF = root.SF; if (!SF) throw new Error('equipment.js needs the rules module (SF) first');
const EQ = {};
const clamp = SF.clamp, r1 = v => Math.round(v * 10) / 10;

/* ---------------- slots and body regions ---------------- */
// weapon = main hand, shield = off hand (the keys stay so every existing caller keeps working)
EQ.SLOTS = [
  { id: 'head', n: 'Head', grp: 'armor', regions: ['head'] },
  { id: 'neck', n: 'Neck', grp: 'armor', regions: ['neck'] },
  { id: 'chest', n: 'Chest', grp: 'armor', regions: ['torso'] },
  { id: 'arms', n: 'Arms', grp: 'armor', regions: ['arms'] },
  { id: 'hands', n: 'Hands', grp: 'armor', regions: ['hands'] },
  { id: 'legs', n: 'Legs', grp: 'armor', regions: ['legs'] },
  { id: 'feet', n: 'Feet', grp: 'armor', regions: [] },
  { id: 'weapon', n: 'Main hand', grp: 'weapon', regions: [] },
  { id: 'shield', n: 'Off hand', grp: 'weapon', regions: [] },
  { id: 'cloak', n: 'Cloak', grp: 'accessory', regions: [] },
  { id: 'ring', n: 'Ring', grp: 'accessory', regions: [] },
  { id: 'bracelet', n: 'Bracelet', grp: 'accessory', regions: [] },
  { id: 'necklace', n: 'Necklace', grp: 'accessory', regions: [] },
  { id: 'belt', n: 'Belt', grp: 'accessory', regions: [] },
  { id: 'shirt', n: 'Shirt', grp: 'clothing', regions: ['torso', 'arms'] },
  { id: 'trousers', n: 'Trousers', grp: 'clothing', regions: ['legs'] },
  { id: 'robe', n: 'Robe', grp: 'clothing', regions: ['torso', 'arms', 'legs'] },
  { id: 'tunic', n: 'Tunic / tabard', grp: 'clothing', regions: ['torso'] }];
EQ.SLOT = {}; for (const s of EQ.SLOTS) EQ.SLOT[s.id] = s;
EQ.SLOT_IDS = EQ.SLOTS.map(s => s.id);
EQ.FUTURE_SLOTS = ['mount', 'quiver', 'hair', 'beard', 'cosmetic'];     // reserved keys, not shown or used in V1
// hit distribution (configurable). A blow lands on one region; only armor covering it mitigates. Sums to 1.
EQ.REGIONS = { torso: .40, legs: .20, arms: .15, head: .15, hands: .07, neck: .03 };
EQ.REGION_N = { torso: 'torso', legs: 'legs', arms: 'arms', head: 'head', hands: 'hands', neck: 'neck' };
EQ.coverage = slot => (EQ.SLOT[slot] ? EQ.SLOT[slot].regions : []).reduce((a, g) => a + (EQ.REGIONS[g] || 0), 0);
EQ.pickRegion = rng => { const x = (rng || Math.random)(); let acc = 0; for (const g in EQ.REGIONS) { acc += EQ.REGIONS[g]; if (x < acc - 1e-12) return g; } return 'neck'; };

/* future layered sprites (not drawn in V1): back to front */
EQ.RENDER_LAYERS = ['body', 'under', 'legs', 'feet', 'torso', 'arms', 'hands', 'outer', 'head', 'cloak', 'main', 'off'];
EQ.SLOT_LAYER = { shirt: 'under', trousers: 'under', legs: 'legs', feet: 'feet', chest: 'torso', neck: 'torso', arms: 'arms', hands: 'hands', robe: 'outer', tunic: 'outer', belt: 'outer', head: 'head', cloak: 'cloak', weapon: 'main', shield: 'off' };

/* ---------------- armor families (full-suit AR is spread by body coverage) ---------------- */
// ar: AR of a region covered by this family (= full-suit AR); med: meditation interference of a full suit (0–1);
// spd: movement slowdown of a full suit; dur: base maximum durability; repair: the skill that repairs it
EQ.FAMILIES = {
  cloth:    { n: 'Cloth', ar: 2, med: 0, spd: 0, dur: 25, repair: 'tailoring' },
  leather:  { n: 'Leather', ar: 12, med: 0, spd: 0, dur: 35, repair: 'tailoring' },
  studded:  { n: 'Studded leather', ar: 16, med: .10, spd: 0, dur: 40, repair: 'tailoring' },
  bone:     { n: 'Bone', ar: 22, med: .15, spd: .01, dur: 45, repair: 'tailoring' },
  ringmail: { n: 'Ringmail', ar: 20, med: .15, spd: .02, dur: 45, repair: 'blacksmithy' },
  chain:    { n: 'Chainmail', ar: 23, med: .20, spd: .03, dur: 50, repair: 'blacksmithy' },
  plate:    { n: 'Platemail', ar: 30, med: .35, spd: .06, dur: 50, repair: 'blacksmithy' },
  helm:     { n: 'Helmet', ar: 24, med: .30, spd: 0, dur: 45, repair: 'blacksmithy' },
  dragon:   { n: 'Dragon scale', ar: 35, med: .25, spd: .03, dur: 60, repair: 'blacksmithy' },
  shield:   { n: 'Shield', ar: 0, med: 0, spd: 0, dur: 50, repair: 'blacksmithy' },
  jewelry:  { n: 'Jewelry', ar: 0, med: 0, spd: 0, dur: 0, repair: null } };

/* ---------------- materials ---------------- */
// metals reuse SF.METAL (ores, ingots, smelting, mining gates); these are their ARMOR multipliers (spec §8 initial balance)
EQ.METAL_ARMOR = {
  iron:        { wt: 1.00, prot: 1.00, dur: 1.00, val: 1.0 },
  dull_copper: { wt: 1.00, prot: 1.02, dur: 1.10, val: 1.2 },
  shadow_iron: { wt: 1.05, prot: 1.05, dur: 1.25, val: 1.4 },
  copper:      { wt: 0.95, prot: 1.08, dur: 1.05, val: 1.5 },
  bronze:      { wt: 0.98, prot: 1.12, dur: 1.20, val: 1.8 },
  golden:      { wt: 1.30, prot: 1.10, dur: 0.90, val: 2.5 },
  agapite:     { wt: 0.90, prot: 1.18, dur: 1.25, val: 3.0 },
  verite:      { wt: 0.88, prot: 1.24, dur: 1.35, val: 3.5 },
  valorite:    { wt: 1.10, prot: 1.32, dur: 1.50, val: 4.5 },
  mithril:     { wt: 0.45, prot: 1.22, dur: 1.30, val: 6.0 } };
// hides and organics for Tailoring. item: the resource consumed; gate: Tailoring needed to work it; res: future elemental resistance
EQ.HIDES = {
  regular: { n: 'Regular', item: 'hide', gate: 0, wt: 1.00, prot: 1.00, dur: 1.00, val: 1.0, col: '#9a6a40' },
  thick:   { n: 'Thick', item: 'hide_thick', gate: 30, wt: 1.10, prot: 1.06, dur: 1.15, val: 1.3, col: '#6e4a2c' },
  wolf:    { n: 'Wolf', item: 'hide_wolf', gate: 40, wt: 0.92, prot: 1.05, dur: 1.05, val: 1.4, col: '#8c8a80', res: { cold: .05 } },
  spined:  { n: 'Spined', item: 'hide_spined', gate: 55, wt: 0.95, prot: 1.12, dur: 1.10, val: 1.8, col: '#5a7a4a', res: { poison: .05 } },
  horned:  { n: 'Horned', item: 'hide_horned', gate: 65, wt: 1.00, prot: 1.18, dur: 1.20, val: 2.3, col: '#a0603a', res: { fire: .05 } },
  troll:   { n: 'Troll', item: 'hide_troll', gate: 70, wt: 1.15, prot: 1.20, dur: 1.35, val: 2.6, col: '#5e6e52' },
  barbed:  { n: 'Barbed', item: 'hide_barbed', gate: 80, wt: 1.00, prot: 1.24, dur: 1.25, val: 3.2, col: '#6a3a5a', res: { energy: .05 } },
  dragon:  { n: 'Dragon', item: 'hide_dragon', gate: 95, wt: 0.85, prot: 1.35, dur: 1.50, val: 6.0, col: '#8a2a22', res: { fire: .10 }, rare: true } };
EQ.FIXED = {
  cloth:       { n: 'Cloth', wt: 1, prot: 1, dur: 1, val: 1, col: '#c8bca0' },
  bone:        { n: 'Bone', wt: 1, prot: 1, dur: 1, val: 1, col: '#e0d6bc' },
  dragonscale: { n: 'Dragon scale', wt: 1, prot: 1, dur: 1, val: 1, col: '#9a2c24', rare: true } };
EQ.hideItem = m => (EQ.HIDES[m] || EQ.HIDES.regular).item;
/* one multiplier record for any material key: metal, hide, wood or fixed */
EQ.mat = m => {
  if (!m) return { wt: 1, prot: 1, dur: 1, val: 1 };
  if (EQ.METAL_ARMOR[m]) return EQ.METAL_ARMOR[m];
  if (EQ.HIDES[m]) return EQ.HIDES[m];
  if (EQ.FIXED[m]) return EQ.FIXED[m];
  if (SF.WOOD && SF.WOOD[m]) return { wt: SF.WOOD[m].mass, prot: 1, dur: SF.WOOD[m].dur, val: 1 + (SF.WOOD[m].work || 0) / 40 };
  return { wt: 1, prot: 1, dur: 1, val: 1 };
};
EQ.matColor = m => (SF.METAL[m] && SF.METAL[m].col) || (EQ.HIDES[m] && EQ.HIDES[m].col) || (EQ.FIXED[m] && EQ.FIXED[m].col) || (SF.WOOD && SF.WOOD[m] && SF.WOOD[m].col) || '#9aa0a8';
EQ.matLabel = m => SF.METAL[m] ? SF.METAL[m].n : EQ.HIDES[m] ? (m === 'regular' ? 'Regular leather' : EQ.HIDES[m].n + (m === 'wolf' || m === 'troll' || m === 'dragon' ? ' hide' : ' leather')) : EQ.FIXED[m] ? EQ.FIXED[m].n : SF.matName(m) || '';
// crafting quality (configurable): exceptional pieces protect and last a little more; never so much that normal work is trash
EQ.QUALITY = { low: { n: 'Poor', prot: .92, dur: .85, val: .7 }, normal: { n: 'Normal', prot: 1, dur: 1, val: 1 }, exceptional: { n: 'Exceptional', prot: 1.08, dur: 1.10, val: 1.5 } };
EQ.qual = it => EQ.QUALITY[it && it.quality] || EQ.QUALITY.normal;

/* ---------------- resources ---------------- */
for (const k in EQ.HIDES) if (k !== 'regular') {
  const H = EQ.HIDES[k], nm = k === 'wolf' || k === 'troll' || k === 'dragon' ? H.n + ' hide' : H.n + ' leather';
  SF.ITEMS[H.item] = { id: H.item, n: nm, kg: .6, stack: 1, cat: 'hide', hide: k, trade: true }; SF.PRICES[H.item] = Math.round(4 * H.val);
}
Object.assign(SF.ITEMS.hide, { hide: 'regular' });
SF.ITEMS.bone = { id: 'bone', n: 'Bone', kg: .4, stack: 1, cat: 'hide', trade: true }; SF.PRICES.bone = 3;
SF.ITEMS.dragonscale = { id: 'dragonscale', n: 'Dragon scale', kg: .3, stack: 1, cat: 'hide', trade: true, rare: true, playersOnly: true }; SF.PRICES.dragonscale = 120;

/* ---------------- equipment definitions ---------------- */
// p(id, fam, slot, name, wt (weight units), str, dex, val, extra). AR comes from the family and the slot's coverage unless extra.ar is set.
const look = (id, slot) => ({ asset: 'eq.' + id, layer: EQ.SLOT_LAYER[slot] || null, tint: true, bodies: ['human'], dirs: 8, anims: ['idle', 'walk', 'run', 'attack', 'cast', 'die'] });
const DEFS = [];
const p = (id, fam, slot, n, wt, str, dex, val, x) => DEFS.push(Object.assign({ id, fam, slot, base: n, n: n[0].toUpperCase() + n.slice(1), wt, str: str || 0, dex: dex || 0, val }, x || {}));
// Cloth (Tailoring): minimal protection, no meditation penalty
p('cloth_cap', 'cloth', 'head', 'cloth cap', 1, 0, 0, 8, { prim: 'fixed', mat: 'cloth', cat: 'armor' });
p('shirt', 'cloth', 'shirt', 'shirt', 1, 0, 0, 10, { prim: 'fixed', mat: 'cloth', cat: 'clothing', icon: 'clothvest' });
p('trousers', 'cloth', 'trousers', 'trousers', 1, 0, 0, 10, { prim: 'fixed', mat: 'cloth', cat: 'clothing' });
p('robe', 'cloth', 'robe', 'robe', 2, 0, 0, 24, { prim: 'fixed', mat: 'cloth', cat: 'clothing' });
p('cloak', 'cloth', 'cloak', 'cloak', 2, 0, 0, 22, { prim: 'fixed', mat: 'cloth', cat: 'clothing' });
p('cape', 'cloth', 'cloak', 'cape', 2, 0, 0, 24, { prim: 'fixed', mat: 'cloth', cat: 'clothing', icon: 'cloak' });   // the UO-style back cape (src/cape.js): worn over any clothes or armour
p('cloth_gloves', 'cloth', 'hands', 'cloth gloves', .5, 0, 0, 8, { prim: 'fixed', mat: 'cloth', cat: 'armor' });
p('tabard', 'cloth', 'tunic', 'tabard', 1, 0, 0, 16, { prim: 'fixed', mat: 'cloth', cat: 'clothing' });
// Leather (Tailoring, any hide): low weight, no meditation or Dexterity penalty
p('leather_cap', 'leather', 'head', 'leather cap', 1, 0, 0, 14, { prim: 'hide', cat: 'armor' });
p('leather_gorget', 'leather', 'neck', 'leather gorget', 1, 0, 0, 14, { prim: 'hide', cat: 'armor' });
p('leather_tunic', 'leather', 'chest', 'leather tunic', 6, 0, 0, 40, { prim: 'hide', cat: 'armor', icon: 'leather' });
p('leather_sleeves', 'leather', 'arms', 'leather sleeves', 2, 0, 0, 26, { prim: 'hide', cat: 'armor' });
p('leather_gloves', 'leather', 'hands', 'leather gloves', 1, 0, 0, 16, { prim: 'hide', cat: 'armor' });
p('leather_leggings', 'leather', 'legs', 'leather leggings', 3, 0, 0, 30, { prim: 'hide', cat: 'armor' });
p('boots', 'leather', 'feet', 'boots', 2, 0, 0, 18, { prim: 'hide', cat: 'clothing' });
p('shoes', 'leather', 'feet', 'shoes', 1, 0, 0, 10, { prim: 'hide', cat: 'clothing' });
p('belt', 'leather', 'belt', 'belt', .5, 0, 0, 8, { prim: 'hide', cat: 'clothing' });
// Studded leather (Tailoring, hide + metal rivets as studs): moderate meditation interference
p('studded_gorget', 'studded', 'neck', 'studded gorget', 1.5, 10, 0, 22, { prim: 'hide', sec: 'metal', cat: 'armor' });
p('studded_tunic', 'studded', 'chest', 'studded tunic', 8, 20, 0, 60, { prim: 'hide', sec: 'metal', cat: 'armor' });
p('studded_sleeves', 'studded', 'arms', 'studded sleeves', 4, 15, 0, 38, { prim: 'hide', sec: 'metal', cat: 'armor' });
p('studded_gloves', 'studded', 'hands', 'studded gloves', 1, 10, 0, 22, { prim: 'hide', sec: 'metal', cat: 'armor' });
p('studded_leggings', 'studded', 'legs', 'studded leggings', 5, 15, 0, 44, { prim: 'hide', sec: 'metal', cat: 'armor' });
// Bone (Tailoring, bones + leather): monster-derived
p('bone_helm', 'bone', 'head', 'bone helmet', 3, 20, 0, 34, { prim: 'fixed', mat: 'bone', cat: 'armor' });
p('bone_chest', 'bone', 'chest', 'bone chest armor', 6, 40, -1, 80, { prim: 'fixed', mat: 'bone', cat: 'armor' });
p('bone_arms', 'bone', 'arms', 'bone arms', 2, 30, 0, 48, { prim: 'fixed', mat: 'bone', cat: 'armor' });
p('bone_gloves', 'bone', 'hands', 'bone gloves', 2, 25, 0, 30, { prim: 'fixed', mat: 'bone', cat: 'armor' });
p('bone_legs', 'bone', 'legs', 'bone leggings', 3, 35, 0, 54, { prim: 'fixed', mat: 'bone', cat: 'armor' });
// Ringmail (Blacksmithing): affordable metal between studded leather and chainmail
p('ringmail_tunic', 'ringmail', 'chest', 'ringmail tunic', 10, 30, -1, 55, { prim: 'metal', cat: 'armor' });
p('ringmail_sleeves', 'ringmail', 'arms', 'ringmail sleeves', 4, 20, 0, 35, { prim: 'metal', cat: 'armor' });
p('ringmail_gloves', 'ringmail', 'hands', 'ringmail gloves', 2, 20, 0, 22, { prim: 'metal', cat: 'armor' });
p('ringmail_leggings', 'ringmail', 'legs', 'ringmail leggings', 6, 25, 0, 40, { prim: 'metal', cat: 'armor' });
// Chainmail (Blacksmithing)
p('chain_coif', 'chain', 'head', 'chainmail coif', 2, 20, 0, 30, { prim: 'metal', cat: 'armor' });
p('chain_tunic', 'chain', 'chest', 'chainmail tunic', 12, 40, -2, 80, { prim: 'metal', cat: 'armor', icon: 'chain' });
p('chain_leggings', 'chain', 'legs', 'chainmail leggings', 8, 35, -1, 60, { prim: 'metal', cat: 'armor' });
// Platemail (Blacksmithing): very high protection, Strength requirements, Dexterity penalties
p('plate_gorget', 'plate', 'neck', 'plate gorget', 2, 30, 0, 35, { prim: 'metal', cat: 'armor' });
p('plate_chest', 'plate', 'chest', 'plate chest', 14, 45, -2, 95, { prim: 'metal', cat: 'armor', icon: 'plate' });
p('plate_arms', 'plate', 'arms', 'plate arms', 5, 40, -1, 60, { prim: 'metal', cat: 'armor' });
p('plate_gauntlets', 'plate', 'hands', 'plate gauntlets', 2, 30, -1, 40, { prim: 'metal', cat: 'armor' });
p('plate_leggings', 'plate', 'legs', 'plate leggings', 7, 45, -1, 70, { prim: 'metal', cat: 'armor' });
// Helmets (Blacksmithing): each its own head AR, weight and meditation interference
p('bascinet', 'helm', 'head', 'bascinet', 3, 10, 0, 30, { prim: 'metal', cat: 'armor', ar: 18, med: .02 });
p('open_helm', 'helm', 'head', 'open helm', 4, 25, 0, 38, { prim: 'metal', cat: 'armor', ar: 22, med: .03 });
p('norse_helm', 'helm', 'head', 'norse helm', 5, 35, 0, 44, { prim: 'metal', cat: 'armor', ar: 26, med: .04 });
p('closed_helm', 'helm', 'head', 'closed helm', 5, 40, -1, 48, { prim: 'metal', cat: 'armor', ar: 28, med: .05 });
p('plate_helm', 'helm', 'head', 'plate helm', 5, 40, -1, 50, { prim: 'metal', cat: 'armor', ar: 30, med: .05 });
p('great_helm', 'helm', 'head', 'great helm', 7, 50, -1, 60, { prim: 'metal', cat: 'armor', ar: 32, med: .06 });
// Dragon scale (Blacksmithing, dragon scales + leather straps): prepared for dragon hunting; never sold by vendors
p('dragon_helm', 'dragon', 'head', 'dragon helm', 4, 35, 0, 220, { prim: 'fixed', mat: 'dragonscale', cat: 'armor', rare: true });
p('dragon_chest', 'dragon', 'chest', 'dragon chest', 10, 50, -1, 520, { prim: 'fixed', mat: 'dragonscale', cat: 'armor', rare: true });
p('dragon_arms', 'dragon', 'arms', 'dragon arms', 4, 40, 0, 300, { prim: 'fixed', mat: 'dragonscale', cat: 'armor', rare: true });
p('dragon_gloves', 'dragon', 'hands', 'dragon gloves', 2, 30, 0, 180, { prim: 'fixed', mat: 'dragonscale', cat: 'armor', rare: true });
p('dragon_legs', 'dragon', 'legs', 'dragon leggings', 6, 45, -1, 360, { prim: 'fixed', mat: 'dragonscale', cat: 'armor', rare: true });
// Shields (Parrying): carpentry for wood, blacksmithing for metal. ar = shield AR before material and wear
p('wooden_shield', 'shield', 'shield', 'wooden shield', 5, 20, 0, 35, { prim: 'wood', cat: 'shield', ar: 8, repair: 'carpentry' });
p('metal_shield', 'shield', 'shield', 'metal shield', 6, 30, 0, 60, { prim: 'metal', cat: 'shield', ar: 11 });
p('kite_shield', 'shield', 'shield', 'kite shield', 7, 40, -1, 90, { prim: 'metal', cat: 'shield', ar: 14 });
p('heater_shield', 'shield', 'shield', 'heater shield', 8, 50, -1, 120, { prim: 'metal', cat: 'shield', ar: 18 });
// Accessories: no statistics in V1 (no affixes); weight and value only
p('ring', 'jewelry', 'ring', 'ring', .1, 0, 0, 20, { prim: 'metal', cat: 'jewelry' });
p('bracelet', 'jewelry', 'bracelet', 'bracelet', .2, 0, 0, 24, { prim: 'metal', cat: 'jewelry' });
p('necklace', 'jewelry', 'necklace', 'necklace', .2, 0, 0, 26, { prim: 'metal', cat: 'jewelry' });
for (const d of DEFS) {
  const F = EQ.FAMILIES[d.fam];
  Object.assign(d, { kg: d.wt / SF.WU, trade: true, look: look(d.id, d.slot), dur: d.dur || F.dur });
  if (d.prim === 'fixed') { d.fixedMat = d.mat; delete d.prim; }
  if (d.med === undefined) d.med = F.med * EQ.coverage(d.slot);
  d.spd = F.spd * EQ.coverage(d.slot);
  SF.ITEMS[d.id] = d; SF.PRICES[d.id] = d.val;
}
EQ.DEFS = DEFS;
// the existing pine buckler joins the shield family
Object.assign(SF.ITEMS.buckler, { fam: 'shield', ar: 7, str: 0, dex: 0, val: 40, dur: 100, wt: SF.ITEMS.buckler.kg * SF.WU, look: look('buckler', 'shield'), repair: 'carpentry' });
// the respawn tunic is outer clothing now (the old single armor slot is gone)
Object.assign(SF.ITEMS.garment, { slot: 'tunic' }); delete SF.ITEMS.garment.armor;
// weapons go in the main hand and carry future appearance data
for (const k in SF.ITEMS) { const d = SF.ITEMS[k]; if (d.slot === 'weapon' && !d.look) d.look = look(k, 'weapon'); }
// v0.24 one-piece suits: kept so old saves, chests and corpses can be read and converted; no longer worn, sold or crafted
EQ.LEGACY = { clothvest: ['shirt', 'trousers'], leather: ['leather_cap', 'leather_gorget', 'leather_tunic', 'leather_sleeves', 'leather_gloves', 'leather_leggings'],
  chain: ['chain_coif', 'chain_tunic', 'chain_leggings'], plate: ['plate_gorget', 'plate_chest', 'plate_arms', 'plate_gauntlets', 'plate_leggings'] };
for (const k in EQ.LEGACY) { const d = SF.ITEMS[k]; d.legacy = true; delete d.slot; d.n = d.n + ' (old)'; if (d.base) d.base = d.base + ' (old)'; }
SF.WEARABLE = id => !!SF.ITEMS[id] && ['weapon', 'shield', 'armor', 'clothing'].includes(SF.ITEMS[id].cat) && SF.ITEMS[id].trade;
SF.QUALITY_CATS.clothing = 1;

/* ---------------- material-aware names ---------------- */
const baseMatOf = SF.matOf;
SF.matOf = it => { if (!it) return null; const d = SF.ITEMS[it.id]; if (d && d.fam && !it.material) return d.prim === 'metal' ? 'iron' : d.prim === 'hide' ? 'regular' : d.prim === 'wood' ? 'pine' : d.fixedMat || null; return baseMatOf(it); };
const baseMatName = SF.matName;
SF.matName = m => EQ.HIDES[m] ? (m === 'regular' ? '' : EQ.HIDES[m].n) : EQ.FIXED[m] ? EQ.FIXED[m].n : baseMatName(m);
const baseItemName = SF.itemName;
SF.itemName = it => {
  const d = SF.ITEMS[it.id]; if (!d || !d.fam) return baseItemName(it);
  if (d.fixedMat || !d.prim) return d.n;
  const m = SF.matOf(it), pre = SF.matName(m); const s = (pre ? pre + ' ' : '') + d.base; return s[0].toUpperCase() + s.slice(1);
};
EQ.fullName = it => { const q = it.quality === 'exceptional' ? 'Exceptional ' : it.quality === 'low' ? 'Poor ' : ''; return q + SF.itemName(it); };

/* ---------------- instances: one definition, many individual items ---------------- */
EQ.isGear = id => !!(SF.ITEMS[id] && SF.ITEMS[id].fam);
EQ.maxDur = (id, mat, quality) => { const d = SF.ITEMS[id]; if (!d.dur) return undefined; return Math.max(1, Math.round(d.dur * EQ.mat(mat).dur * (EQ.QUALITY[quality] || EQ.QUALITY.normal).dur)); };
/* every field an equipment instance carries: definition id, material, secondary material, quality, durability, crafter, origin */
EQ.fields = (id, o) => {
  o = o || {}; const d = SF.ITEMS[id]; const f = { quality: o.quality || 'normal', origin: o.origin || 'unknown' };
  const m = o.material || (d.fixedMat ? null : SF.matOf({ id })); if (m && !d.fixedMat) f.material = m;
  if (d.sec) f.sec = o.sec || 'iron';
  const M = EQ.mat(d.fixedMat || m); if (M.wt !== 1) f.kgMul = M.wt;
  const om = EQ.maxDur(id, d.fixedMat || m, f.quality); if (om) { f.omax = om; f.maxc = om; f.cond = o.cond !== undefined ? Math.min(om, o.cond) : om; }
  if (o.creatorName) { f.creatorId = o.creatorId || o.creatorName; f.creatorName = o.creatorName; }
  return f;
};
/* weapons and clothes outside the gear families (EQ.fields is for the families): material, quality, durability and weight the way a
   crafted piece gets them (SF.craftOutputs): SF.MAT durability, +10 % when exceptional, kgMul from the material's mass. A material of the wrong
   kind (a hide on a sword) is ignored; items with no material (clothes) keep only the quality. */
EQ.looseFields = (id, o) => {
  o = o || {}; const d = SF.ITEMS[id], f = { origin: o.origin || 'unknown' };
  const M = d.prim && o.material && SF.MAT[o.material] && SF.MAT[o.material].kind === d.prim ? SF.MAT[o.material] : null;
  if (M) { f.material = M.id; if (M.mass !== 1) f.kgMul = M.mass; }
  const q = SF.QUALITY_CATS[d.cat] && EQ.QUALITY[o.quality] ? o.quality : 'normal';
  if (SF.QUALITY_CATS[d.cat]) f.quality = q;
  const om = Math.max(1, Math.round(100 * (M ? M.dur : 1) * EQ.QUALITY[q].dur));
  f.omax = om; f.maxc = om; f.cond = o.cond !== undefined ? Math.min(om, o.cond) : om;
  return f;
};
EQ.make = (id, o) => {
  const d = SF.ITEMS[id]; if (!d) throw new Error('unknown item ' + id);
  if (d.fam) return SF.newItem(id, 1, EQ.fields(id, o));
  if (SF.WEARABLE(id) && !d.stack) return SF.newItem(id, 1, EQ.looseFields(id, o));
  return SF.newItem(id, (o && o.qty) || 1);
};

/* ---------------- per-piece numbers ---------------- */
const broken = it => it.cond !== undefined && it.cond <= 0;
EQ.broken = broken;
/* AR of a region this piece covers, before wear */
EQ.baseRegionAR = it => { const d = SF.ITEMS[it.id]; if (!d || !d.fam || d.cat === 'shield' || d.cat === 'jewelry') return 0; const a = d.ar !== undefined ? d.ar : EQ.FAMILIES[d.fam].ar; return a * EQ.mat(d.fixedMat || SF.matOf(it)).prot * EQ.qual(it).prot; };
/* after wear: broken gives nothing; under 20 % condition the badly-worn −15 % (SF.condFactor) */
EQ.regionAR = (it, hideMagic) => broken(it) ? 0 : EQ.baseRegionAR(it) * SF.condFactor(it.cond, it.maxc) + (!hideMagic && it.magic && it.magic.k === 'def' ? it.magic.l : 0);   // hideMagic: an item card or total that must not reveal an unidentified level   // + a magic piece's defense level
/* the piece's share of the suit: what the tooltip calls its protection (region AR × body coverage) */
EQ.protection = (it, hideMagic) => { const d = SF.ITEMS[it.id]; return d && d.slot ? EQ.regionAR(it, hideMagic) * EQ.coverage(d.slot) : 0; };
EQ.baseProtection = it => { const d = SF.ITEMS[it.id]; return d && d.slot ? EQ.baseRegionAR(it) * EQ.coverage(d.slot) : 0; };
EQ.shieldAR = it => { if (!it || broken(it)) return 0; const d = SF.ITEMS[it.id]; const a = d.ar !== undefined ? d.ar : (SF.SHIELD_AR[it.id] || 7); return a * EQ.mat(SF.matOf(it)).prot * EQ.qual(it).prot * SF.condFactor(it.cond, it.maxc); };
EQ.strReq = it => { const d = SF.ITEMS[it.id]; if (!d) return 0; if (d.wpn) return SF.WEAPONS[d.wpn].str || 0; return d.str || 0; };
EQ.value = it => { const d = SF.ITEMS[it.id]; if (!d) return 0; const base = d.val || SF.PRICES[it.id] || 1; if (!d.fam) return base * (it.qty || 1);
  const c = it.cond === undefined ? 1 : .5 + .5 * clamp(0, 1, it.cond / (it.maxc || 1)); return Math.round(base * EQ.mat(d.fixedMat || SF.matOf(it)).val * EQ.qual(it).val * c); };
/* Merchant buy-back of gear (owner, 2026-12-03: better material and quality must pay more because the materials are hard to get, "but not superb"):
   the base-id price times a modest premium, 1 + 0.2 per step of the material-and-quality value above plain, never above x2, then reduced by wear
   (the same wear factor as EQ.value: down to half when the piece is worn out). Everything that is not gear keeps the old price. */
SF.GEAR_SELL = { step: .2, cap: 2 };
{ const baseSell = SF.sellPrice;
  /* gear is a `fam` piece (armour, shields, jewellery) or a crafted weapon (loose gear: material and quality, no family); playtest 2026-12-04:
     weapons ignored the premium and wear, so a worn iron sword paid the same as a fresh exceptional valorite one */
  const looseGear = d => !!d.wpn && d.cat === 'weapon' && !!d.prim;
  SF.sellPrice = (it, rate = .4) => { const d = SF.ITEMS[it.id], p = baseSell(it, rate); if (!d) return p;
    if (!(d.fam || looseGear(d))) return it.charm || it.magic ? Math.max(1, Math.floor(p * Math.min(SF.GEAR_SELL.cap, 1 + SF.GEAR_SELL.step * SF.MAGIC_LOOT.steps(it)))) : p;   // UOR-7: a charged wand
    const base = d.val || SF.PRICES[it.id] || 1, plain = Object.assign({}, it, { cond: undefined }),
      r = (d.fam ? EQ.value(plain) : base * EQ.mat(SF.matOf(it)).val * EQ.qual(it).val) / base, prem = Math.min(SF.GEAR_SELL.cap, 1 + SF.GEAR_SELL.step * (Math.max(0, r - 1) + SF.MAGIC_LOOT.steps(it))),   // UOR-7: identified magic counts as steps, inside the same x2 cap
      wear = it.cond === undefined ? 1 : .5 + .5 * clamp(0, 1, it.cond / (it.maxc || 1));
    return Math.max(1, Math.floor(p * prem * wear)); }; }
SF.itemWt = it => SF.itemKg(it) * SF.WU;
/* GA2-01: what ONE of an item really weighs, in stones: its own data (a material's kgMul, a keg's potions) at qty 1, plus whatever a
   container holds. Stealing's 10-stone cap and difficulty and the snoop panel use it, so a mithril plate chest weighs what it
   weighs and a golden ringmail tunic is not stolen as if it were iron. */
SF.unitWt = it => (SF.itemKg(Object.assign({}, it, { qty: 1 })) + (it.items ? SF.containerKg(it) : 0)) * SF.WU;
SF.repairSkill = id => { const d = SF.ITEMS[id]; if (d.repair) return d.repair; if (d.fam && EQ.FAMILIES[d.fam].repair) return EQ.FAMILIES[d.fam].repair;
  const w = d.wpn && SF.WEAPONS[d.wpn]; if (w && w.ammo) return 'bowcraft'; if (w && w.mat === 'wood') return 'carpentry'; if (d.armor === 'cloth' || d.armor === 'leather') return 'tailoring'; return 'blacksmithy'; };
/* Paid repairs at a keeper's counter (gold sinks, owner go-ahead 2026-12-12, docs/design/GOLD_SINKS.md): the keepers who work a craft
   mend what that craft mends, as Mynoc's armourer always did offline. The price is the condition missing × the item's list price ×
   perPoint (at least minPerPoint a point, at least min); the keeper repairs at skill 95 (SF.repairRisk), so a repair may cost
   maximum condition like any other and a piece worn under 40 % of its first maximum must be replaced. Game and server share this. */
SF.NPC_REPAIR = { skill: 95, perPoint: 1 / 200, minPerPoint: .1, min: 2,
  roles: { armourer: ['blacksmithy'], smith: ['blacksmithy'], weaponsmith: ['blacksmithy'], tailor: ['tailoring'], tanner: ['tailoring'],
    fletcher: ['bowcraft'], ranger: ['bowcraft'], workshop: ['bowcraft', 'carpentry'], carpenter: ['carpentry'] } };
SF.npcRepairs = (role, it) => !!(it && SF.ITEMS[it.id] && SF.WEARABLE(it.id) && (SF.NPC_REPAIR.roles[role] || []).includes(SF.repairSkill(it.id)));
SF.npcRepairCost = it => { const R = SF.NPC_REPAIR, mx = it.maxc === undefined ? 100 : it.maxc, lost = Math.max(0, mx - (it.cond === undefined ? mx : it.cond));
  return Math.max(R.min, Math.ceil(lost * Math.max(R.minPerPoint, ((SF.basePrice ? SF.basePrice(it.id) : SF.PRICES[it.id]) || 20) * R.perPoint))); };   // CRAFT-16a: from the hand price, so the gold sinks keep their owner-set size

/* ---------------- character totals ---------------- */
EQ.equipKg = ch => { let k = 0; for (const s in ch.equip || {}) if (ch.equip[s]) k += SF.itemKg(ch.equip[s]) + (ch.equip[s].items ? SF.containerKg(ch.equip[s]) : 0); return k; };
EQ.totalWt = ch => (SF.containerKg(ch.pack) + EQ.equipKg(ch)) * SF.WU;
EQ.capWt = ch => SF.carryCap(ch);
/* the pack's room left (kg) for addItem/transfer: equipped weight is counted, so moving gear in or out never changes the total */
EQ.capFor = ch => ({ slots: Infinity, kg: SF.carryKg(ch) - EQ.equipKg(ch) });
/* QA launch 2026-12-17 finding 3: a merchant's payout never takes a character past the carrying limit. The policy is one switch:
   'bank' (owner card, recommended; as the architect's deed buy-back, PR #596): the coins that fit go into the backpack, the rest into
   the bank, the sale itself unchanged; 'refuse': a sale whose coins would not fit is refused before anything moves.
   Game (game.js ACT.sell) and server (economy.ts sell) both pay through EQ.payGold and ask EQ.payRefused first. */
SF.PAYOUT_OVERFLOW = 'bank';
/* how many coins still fit in the backpack (0 when it is already at or past the limit) */
EQ.goldRoom = ch => { const each = SF.ITEMS.gold.kg, room = EQ.capFor(ch).kg - SF.containerKg(ch.pack); return each > 0 ? Math.max(0, Math.floor((room + 1e-9) / each)) : Infinity; };
/* pay g coins of a sale: { pack, bank } is where they went (pack + bank === g) */
EQ.payGold = (ch, g) => {
  if (!(g > 0)) return { pack: 0, bank: 0 };
  const p = SF.PAYOUT_OVERFLOW === 'bank' && ch.bank ? Math.min(g, EQ.goldRoom(ch)) : g;
  if (p) SF.addItem(ch.pack, SF.newItem('gold', p)); if (g - p) SF.addItem(ch.bank, SF.newItem('gold', g - p));
  return { pack: p, bank: g - p };
};
/* gold that is found or given rather than traded for (a hoard, alms, a fee, a quest purse, a contract reward): it never takes the character
   past the limit under either policy and is never refused for weight: the coins that fit go in the backpack, the rest into the bank */
EQ.payFound = (ch, g) => {
  if (!(g > 0)) return { pack: 0, bank: 0 };
  const p = ch.bank ? Math.min(g, EQ.goldRoom(ch)) : g;
  if (p) SF.addItem(ch.pack, SF.newItem('gold', p)); if (g - p) SF.addItem(ch.bank, SF.newItem('gold', g - p));
  return { pack: p, bank: g - p };
};
/* 'refuse' only: the reason to refuse selling n of it for at most maxGold, judged before anything changes (the n sold leave the pack
   first, so selling heavy goods makes room for their price); null when the sale may go ahead */
EQ.payRefused = (ch, it, n, maxGold) => {
  if (SF.PAYOUT_OVERFLOW !== 'refuse' || !(maxGold > 0)) return null;
  const freed = SF.ITEMS[it.id].kg * (it.kgMul || 1) * n + (it.items && n >= it.qty ? SF.containerKg(it) : 0), each = SF.ITEMS.gold.kg;
  return maxGold * each > EQ.capFor(ch).kg - SF.containerKg(ch.pack) + freed + 1e-9 ? 'You could not carry that much gold. Bank some first.' : null;
};
/* the line telling the seller where the coins went (empty when all of them are in the backpack) */
EQ.payNote = r => r && r.bank ? r.bank.toLocaleString('en-GB') + ' gold, more than you can carry, goes into your bank.' : '';
EQ.ENCUMBRANCE = [
  { upTo: .75, n: 'Unburdened', stam: 1, speed: 1, run: true },
  { upTo: 1.00, n: 'Burdened', stam: 4, speed: 1, run: true },              // a heavy pack is what tires a runner: 4× the run cost (1.5× until vNEXT, when running itself was dear)
  { upTo: 1.25, n: 'Overloaded', stam: 4, speed: .6, run: false },        // slower, no running
  { upTo: Infinity, n: 'Immobile', stam: 4, speed: 0, run: false }];      // drop something to move
EQ.encumbrance = ch => { const wt = EQ.totalWt(ch), cap = EQ.capWt(ch), ratio = cap > 0 ? wt / cap : Infinity; let i = 0; while (ratio > EQ.ENCUMBRANCE[i].upTo + 1e-9) i++; return Object.assign({ wt, cap, ratio, stage: i }, EQ.ENCUMBRANCE[i]); };
EQ.wouldFit = (ch, addKg) => EQ.totalWt(ch) + addKg * SF.WU <= EQ.capWt(ch) + 1e-9;

/* effective attributes and armor, computed fresh from base attributes and what is worn (never written into the base values) */
EQ.effective = (ch, o) => {   // o.hideUnid: leave out magic levels that are still unidentified (what the windows show; combat always uses them)
  const e = { str: ch.str, dex: ch.dex, int: ch.int, dexMod: 0, med: 0, spd: 0, ar: 0, eqWt: EQ.equipKg(ch) * SF.WU, region: {}, regionItem: {}, broken: [] };
  for (const g in EQ.REGIONS) { e.region[g] = 0; e.regionItem[g] = null; }
  for (const s in ch.equip || {}) {
    const it = ch.equip[s]; if (!it) continue; const d = SF.ITEMS[it.id]; if (!d) continue;
    e.dexMod += d.dex || 0; e.med += d.med || 0; e.spd += d.spd || 0;          // penalties stay while a piece is worn, broken or not
    if (broken(it)) { e.broken.push(s); continue; }
    const a = EQ.regionAR(it, o && o.hideUnid && it.unid); if (!a || !EQ.SLOT[s]) continue;
    for (const g of EQ.SLOT[s].regions) if (a > e.region[g]) { e.region[g] = a; e.regionItem[g] = it; }   // layers: the strongest piece over a region counts, never the sum
  }
  for (const g in EQ.REGIONS) e.ar += EQ.REGIONS[g] * e.region[g];
  e.dex = Math.max(1, ch.dex + e.dexMod); e.med = clamp(0, 1, e.med); e.spd = clamp(0, .5, e.spd); e.ar = r1(e.ar);
  return e;
};
/* the armor a blow meets on one region: whole-number AR for the mitigation roll, and the piece that takes the wear */
EQ.regionArmor = (ch, g) => { let best = 0, item = null; for (const s in ch.equip || {}) { const it = ch.equip[s]; if (!it || !EQ.SLOT[s] || !EQ.SLOT[s].regions.includes(g)) continue; const a = EQ.regionAR(it); if (a > best) { best = a; item = it; } } return { ar: Math.round(best), item, region: g }; };
/* transient modifiers the rest of the game reads; recomputed every time, so loading a save can never stack them */
EQ.refresh = ch => { const e = EQ.effective(ch); ch.eqDex = e.dexMod; if (ch.stam !== undefined) ch.stam = Math.min(ch.stam, SF.maxStam(ch)); return e; };
/* appearance for the future layered sprite renderer: ordered layers and a signature that changes only when the look does */
EQ.appearance = ch => { const out = []; for (const s in ch.equip || {}) { const it = ch.equip[s]; if (!it) continue; const d = SF.ITEMS[it.id]; const lk = d && d.look; if (!lk || !lk.layer) continue; out.push({ slot: s, layer: lk.layer, z: EQ.RENDER_LAYERS.indexOf(lk.layer), asset: lk.asset, tint: lk.tint ? EQ.matColor(d.fixedMat || SF.matOf(it)) : null, uid: it.uid }); } return out.sort((a, b) => a.z - b.z); };
EQ.signature = ch => EQ.SLOT_IDS.map(s => { const it = ch.equip && ch.equip[s]; return it ? it.uid + (broken(it) ? 'x' : '') : '-'; }).join('|');

/* ---------------- validated commands (atomic; the shape an authoritative server would accept) ---------------- */
// Each command takes the actor state and plain arguments and returns { ok, reason, ... }. On any failure the actor's pack and
// equipment are restored exactly (same item objects, same quantities), so nothing is lost or duplicated.
EQ.snapshot = ch => ({ items: ch.pack.items.slice(), qty: ch.pack.items.map(i => i.qty), equip: Object.assign({}, ch.equip), ver: ch.pack.ver });
EQ.restore = (ch, s) => { ch.pack.items.splice(0, ch.pack.items.length, ...s.items); s.items.forEach((it, i) => { it.qty = s.qty[i]; }); for (const k of Object.keys(ch.equip)) delete ch.equip[k]; Object.assign(ch.equip, s.equip); ch.pack.ver = s.ver + 1; };
/* tx: run a command on the actor's pack and equipment; commit only if it adds no new inventory problem, else restore exactly.
   A problem that was already there before the command (say an old save with a duplicate) does not block unrelated commands;
   commit(r) runs only after the audit passed, so a side effect outside the actor (the world) can never be rolled back after. */
const problemKeys = a => new Set(a.dups.map(u => 'd' + u).concat(a.bad.map(b => 'b' + b.uid + ':' + b.why)));
EQ.tx = (ch, fn, commit) => {
  const s = EQ.snapshot(ch), pre = problemKeys(EQ.audit(ch)); let r;
  try { r = fn(); } catch (e) { r = { ok: false, reason: 'internal error: ' + e.message }; }
  if (r && r.ok) { const a = EQ.audit(ch), fresh = [...problemKeys(a)].filter(k => !pre.has(k)); if (fresh.length) { const d = fresh.filter(k => k[0] === 'd').map(k => k.slice(1)), b = fresh.filter(k => k[0] === 'b').map(k => k.slice(1)); r = { ok: false, reason: d.length ? 'duplicate item ' + d.join(',') : 'invalid item ' + b.join(',') }; } }
  if (r && r.ok && commit) { try { if (commit(r) === false) r = { ok: false, reason: r.commitReason || 'failed' }; } catch (e) { r = { ok: false, reason: 'internal error: ' + e.message }; } }
  if (r) delete r.commitReason;
  if (!r || !r.ok) { EQ.restore(ch, s); return r || { ok: false, reason: 'failed' }; }
  ch.pack.ver++; return r;
};
/* every item instance exists exactly once across pack (nested), bank, equipment and any extra containers, and has a valid shape:
   a positive safe-integer uid, a known item id and a positive whole quantity. Runs on commands only, never per tick. */
EQ.audit = (ch, extra) => {
  const seen = new Set(), dups = [], bad = [];
  const see = it => { if (!it) return; if (seen.has(it.uid)) dups.push(it.uid); seen.add(it.uid);
    if (!Number.isSafeInteger(it.uid) || it.uid <= 0) bad.push({ uid: it.uid, why: 'uid' }); else if (!SF.ITEMS[it.id]) bad.push({ uid: it.uid, why: 'id' }); else if (!SF.validQty(it.qty) || (!SF.ITEMS[it.id].stack && it.qty !== 1)) bad.push({ uid: it.uid, why: 'qty' });
    if (Array.isArray(it.items)) it.items.forEach(see); };
  (ch.pack ? ch.pack.items : []).forEach(see); (ch.bank ? ch.bank.items : []).forEach(see); for (const s in ch.equip || {}) see(ch.equip[s]); for (const c of extra || []) (c.items || []).forEach(see);
  return { ok: !dups.length && !bad.length, dups, bad };
};
/* normalize: repair a loaded character without losing anything. A repeated uid gets a fresh one (both copies are kept, since we
   cannot know which is the original), a fractional quantity is floored, an empty or negative stack and an unknown id are removed.
   extra: further containers owned by the save (corpses, piles, chests) that share the uid space. */
EQ.normalize = (ch, extra) => {
  const seen = new Set(), out = { reassigned: 0, fixedQty: 0, removed: 0, unknown: [] };
  const fixList = list => { for (let i = list.length - 1; i >= 0; i--) if (!fixOne(list[i])) { list.splice(i, 1); out.removed++; } };
  const fixOne = it => {
    if (!it || typeof it !== 'object') return false;
    if (!SF.ITEMS[it.id]) { out.unknown.push(it.id); return false; }
    if (typeof it.qty !== 'number' || !isFinite(it.qty) || it.qty < 1) return false;
    if (!Number.isSafeInteger(it.qty)) { it.qty = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(it.qty)); out.fixedQty++; }
    if (!Number.isSafeInteger(it.uid) || it.uid <= 0 || seen.has(it.uid)) { it.uid = SF.newItem(it.id, 1).uid; out.reassigned++; }
    seen.add(it.uid); if (Array.isArray(it.items)) fixList(it.items); return true;
  };
  // a non-stacking item with several units becomes that many single items (no unit is lost; the first keeps the uid and ids)
  const splitMulti = list => { for (let i = list.length - 1; i >= 0; i--) { const it = list[i]; if (!it || !SF.ITEMS[it.id] || SF.ITEMS[it.id].stack || !(it.qty > 1)) continue; const n = Math.min(Math.floor(it.qty), 1000); it.qty = 1; for (let k = 1; k < n; k++) { const c = Object.assign({}, it, { uid: SF.newItem(it.id, 1).uid }); delete c.sid; list.splice(i + 1, 0, c); } out.fixedQty++; } };
  // the first pass registers every valid uid so the next-uid counter moves past them before anything is reassigned
  let max = 0; const scan = it => { if (it && Number.isSafeInteger(it.uid)) max = Math.max(max, it.uid); if (it && Array.isArray(it.items)) it.items.forEach(scan); };
  const lists = [ch.pack && ch.pack.items, ch.bank && ch.bank.items].concat((extra || []).map(c => c && c.items)).filter(Array.isArray);
  lists.forEach(l => l.forEach(scan)); for (const s in ch.equip || {}) scan(ch.equip[s]); SF.setUidBase(max + 1);
  for (const l of lists) splitMulti(l);
  for (const l of lists.slice(0, 2)) fixList(l);
  for (const s in ch.equip || {}) if (ch.equip[s] && !fixOne(ch.equip[s])) { ch.equip[s] = null; out.removed++; }
  for (const l of lists.slice(2)) fixList(l);
  if (out.reassigned + out.fixedQty + out.removed && ch.pack) ch.pack.ver = (ch.pack.ver || 0) + 1;
  return out;
};
EQ.find = (ch, uid) => { uid = +uid; const i = ch.pack.items.findIndex(it => it.uid === uid); if (i >= 0) return { where: 'pack', item: ch.pack.items[i], index: i }; for (const s in ch.equip || {}) if (ch.equip[s] && ch.equip[s].uid === uid) return { where: 'equip', slot: s, item: ch.equip[s] }; return null; };
EQ.canEquip = (ch, it, slot) => {
  const d = it && SF.ITEMS[it.id]; if (!d) return { ok: false, reason: 'unknown item' };
  if (!d.stack && it.qty !== 1) return { ok: false, reason: 'that item is damaged' };
  if (!d.slot) return { ok: false, reason: (d.legacy ? 'that old suit has to be converted first' : SF.itemName(it) + ' cannot be worn') };
  slot = slot || d.slot; if (!EQ.SLOT[slot]) return { ok: false, reason: 'no such equipment slot' };
  if (slot !== d.slot) return { ok: false, reason: `${SF.itemName(it)} does not go in the ${EQ.SLOT[slot].n.toLowerCase()} slot` };
  const need = EQ.strReq(it); if (need > ch.str) return { ok: false, reason: `you are not strong enough (${SF.itemName(it)} needs ${need} Strength)` };
  return { ok: true, slot };
};
/* overStrength: the worn slots whose Strength requirement is above the character's current (effective, buffs and hexes included)
   Strength. With `from` (the Strength before a drop) only the pieces that drop made too heavy: a weapon kept by the V1.1 migration
   above its new requirement (docs/combat/WEAPON_V1_1_MIGRATION.md) is not touched by a drop that never carried it.
   The one rule for every way Strength falls (a buff ending, Sap Strength, Curse, a point given up at the 225 cap): those pieces go
   back to the backpack (SF-QA-030). Pure, so a server can apply it the same way. */
EQ.overStrength = (ch, from) => EQ.SLOT_IDS.filter(s => { const it = ch.equip && ch.equip[s]; if (!it) return false; const need = EQ.strReq(it); return need > ch.str && !(from < need); });
const twoHanded = it => { const w = it && SF.weaponOf(it); return !!(w && w.two); };
EQ.twoHanded = twoHanded;
/* equipItem: from the pack into its slot. Displaced pieces (the slot's occupant; the shield for a two-handed weapon; a two-handed
   weapon for a shield) go back to the pack. Weight never changes, so no capacity check is needed. */
EQ.equipItem = (ch, a) => EQ.tx(ch, () => {
  const f = EQ.find(ch, a.uid); if (!f || f.where !== 'pack') return { ok: false, reason: 'that item is not in your backpack' };
  const it = f.item, v = EQ.canEquip(ch, it, a.slot); if (!v.ok) return v; const slot = v.slot, out = [];
  if (slot === 'weapon' && twoHanded(it) && ch.equip.shield) out.push('shield');
  if (slot === 'shield' && twoHanded(ch.equip.weapon)) out.push('weapon');
  if (ch.equip[slot]) out.push(slot);
  ch.pack.items.splice(ch.pack.items.indexOf(it), 1);
  const displaced = [];
  for (const s of out) { const o = ch.equip[s]; ch.equip[s] = null; ch.pack.items.push(o); displaced.push({ slot: s, uid: o.uid }); }
  ch.equip[slot] = it;
  return { ok: true, slot, displaced };
});
/* rewear: what a character took back from its own body goes back on (plan of missing features, wave 0). worn: { slot: uid } as the
   body remembers it (SF.deathTransaction); only pieces now in the backpack are looked at. A slot filled since is left alone (the
   respawn tunic is not a choice, so it makes way), and so are a two-handed weapon and a shield that would push each other off. Every
   piece goes through equipItem, with the checks of dressing by hand; may(it, slot) returns a further refusal or null (the server's
   sworn gear). A refused piece stays in the backpack. Returns { on: [{ slot, item }], why }, why: the first refusal. Game and server. */
EQ.rewear = (ch, worn, may) => {
  const on = []; let why = '';
  for (const s of worn ? EQ.SLOT_IDS : []) {
    const it = worn[s] && ch.pack.items.find(i => i.uid === worn[s]); if (!it) continue;
    if (ch.equip[s] && ch.equip[s].id !== 'garment') continue;
    if ((s === 'weapon' && twoHanded(it) && ch.equip.shield) || (s === 'shield' && twoHanded(ch.equip.weapon))) continue;
    const no = may ? may(it, s) : null, r = no ? { ok: false, reason: no } : EQ.equipItem(ch, { uid: it.uid, slot: s });
    if (r.ok) on.push({ slot: s, item: it }); else if (!why) why = r.reason;
  }
  return { on, why };
};
EQ.rewearLine = (n, id) => n === 1 && SF.ITEMS[id] ? 'You put your ' + SF.ITEMS[id].n.toLowerCase() + ' back on.' : 'You put ' + n + ' pieces of your gear back on.';
EQ.unequipItem = (ch, a) => EQ.tx(ch, () => { const it = ch.equip[a.slot]; if (!it) return { ok: false, reason: 'nothing is worn there' }; ch.equip[a.slot] = null; ch.pack.items.push(it); return { ok: true, uid: it.uid, slot: a.slot }; });
/* moveItem / pickupItem: container to container through the conserving transfer, with the carrying-capacity check when cap is given */
EQ.moveItem = (from, to, a) => SF.transfer(from, to, +a.uid, a.qty, { cap: a.cap, fromVer: a.fromVer });
EQ.pickupItem = (ch, from, a) => { if (a.qty !== undefined && !(a.qty > 0)) return { ok: false, reason: 'nothing to take' }; return SF.transfer(from, ch.pack, +a.uid, a.qty, { cap: EQ.capFor(ch) }); };
/* takeAll (launch QA 12-17): Take all from a pile or body. A refusal no longer stops it: every stack that fits whole comes first, in
   order (so a light valuable behind a heavy stack is not left), then the most of each stack still there that fits. Returns
   { took: [{ uid, id, qty, item }], why } (why: the first refusal, '' when everything came). item: the stack as it was (whole) or the
   part's source (partial), for the server's ledger. first: { slot: uid }, what one's own body wore, taken before the rest so a heavy
   load never keeps it out. Game and server. */
EQ.wornFirst = (items, worn) => { const u = new Set(Object.values(worn || {})); return u.size ? items.filter(i => u.has(i.uid)).concat(items.filter(i => !u.has(i.uid))) : items.slice(); };
EQ.takeAll = (ch, from, mayTake, first) => {
  const took = [], refused = []; let why = '';
  for (const it of EQ.wornFirst(from.items, first)) { if (mayTake && !mayTake(it)) continue; const q = it.qty, r = EQ.pickupItem(ch, from, { uid: it.uid }); if (r.ok) took.push({ uid: it.uid, id: it.id, qty: q, item: it }); else { refused.push(it); if (!why) why = r.reason; } }
  for (const it of refused) { if (!from.items.includes(it)) continue; const r = EQ.pickupMost(ch, from, { uid: it.uid }); if (r.ok) took.push({ uid: it.uid, id: it.id, qty: r.qty, item: it, partial: !!r.partial }); }
  if (refused.every(it => !from.items.includes(it))) why = '';
  return { took, why };
};
/* pickupMost (launch QA 12-17): what pickupItem would take, or, when that stack is too heavy to lift whole, the most of it that fits
   (a merged load from a dead or released pack animal comes up in legal trips). Never more than asked, never over the carrying limit,
   nothing when not one unit fits, and a non-stacking item never splits. { ok, qty, partial, asked } on success. Game and server. */
EQ.pickupMost = (ch, from, a) => {
  const r = EQ.pickupItem(ch, from, a); if (r.ok || !/too heavy/.test(r.reason || '')) return r;
  const it = from.items.find(i => i.uid === +a.uid); if (!it || !SF.ITEMS[it.id] || !SF.ITEMS[it.id].stack) return r;
  const want = a.qty === undefined ? it.qty : a.qty, cap = EQ.capFor(ch), unit = SF.itemKg(Object.assign({}, it, { qty: 1 }));
  if (!(unit > 0)) return r;
  let n = Math.min(want - 1, Math.floor((cap.kg - SF.containerKg(ch.pack)) / unit + 1e-9));
  for (let k = 0; k < 4 && n >= 1; k++, n--) {   // the float edge: one or two fewer at most
    const t = SF.transfer(from, ch.pack, it.uid, n, { cap }); if (t.ok) return Object.assign(t, { partial: true, asked: want });
    if (!/too heavy/.test(t.reason || '')) return t;
  }
  return r;
};
/* dropItem: out of the pack or a slot; place(item) puts it in the world and must return true, or the drop is undone.
   Validate → stage (pack/equip change) → audit pack, bank, equipment → commit (place) last, so a refused drop never reaches
   the world and a placed item is never also left behind. An item whose uid is repeated anywhere is not dropped at all. */
EQ.dropItem = (ch, a, place) => EQ.tx(ch, () => {
  const f = EQ.find(ch, a.uid); if (!f) return { ok: false, reason: 'item is gone' }; const it = f.item, d = SF.ITEMS[it.id];
  if (!SF.itemShapeOk(it)) return { ok: false, reason: 'that item is damaged' };
  if (!d.trade) return { ok: false, reason: 'that cannot be dropped' };
  const pre = EQ.audit(ch); if (pre.dups.includes(it.uid)) return { ok: false, reason: 'that item is listed twice; it cannot be dropped' };
  let q = it.qty; if (a.qty !== undefined) { q = a.qty; if (!SF.validQty(q) || q > it.qty) return { ok: false, reason: 'invalid quantity' }; }
  let out = it;
  if (q < it.qty) { if (!d.stack) return { ok: false, reason: 'that does not split' }; out = SF.newItem(it.id, q, EQ.copyFields(it)); it.qty -= q; }
  else if (f.where === 'pack') ch.pack.items.splice(ch.pack.items.indexOf(it), 1); else ch.equip[f.slot] = null;
  return { ok: true, item: out, qty: q, from: f.where === 'equip' ? f.slot : 'pack', commitReason: 'there is no room to drop it here' };
}, r => (place ? place(r.item) : true));
/* a split's fields: everything but the session uid, the quantity and the persistent id (a split is a new stack; SF-QA-014) */
EQ.copyFields = it => { const o = {}; for (const k in it) if (k !== 'uid' && k !== 'qty' && k !== 'sid') o[k] = it[k] && typeof it[k] === 'object' ? JSON.parse(JSON.stringify(it[k])) : it[k]; return o; };
/* splitStack / mergeStacks inside one container */
EQ.splitStack = (c, a) => { const it = c.items.find(i => i.uid === +a.uid); const q = Math.floor(a.qty); if (!it) return { ok: false, reason: 'item is gone' }; if (!SF.ITEMS[it.id].stack || !(q >= 1 && q < it.qty)) return { ok: false, reason: 'cannot split that' };
  const n = SF.newItem(it.id, q, EQ.copyFields(it)); it.qty -= q; c.items.splice(c.items.indexOf(it) + 1, 0, n); c.ver++; return { ok: true, uid: n.uid }; };
EQ.mergeStacks = (c, a) => { const f = c.items.find(i => i.uid === +a.from), t = c.items.find(i => i.uid === +a.into); if (!f || !t || f === t) return { ok: false, reason: 'item is gone' }; if (!SF.canStack(f, t)) return { ok: false, reason: 'those do not stack' };
  t.qty += f.qty; c.items.splice(c.items.indexOf(f), 1); c.ver++; return { ok: true, uid: t.uid, qty: t.qty }; };
/* tidy: merge every pair of stacks that could stack (after splits) */
EQ.mergeAll = c => { let n = 0; for (let i = 0; i < c.items.length; i++) for (let j = c.items.length - 1; j > i; j--) if (SF.canStack(c.items[i], c.items[j])) { c.items[i].qty += c.items[j].qty; c.items.splice(j, 1); n++; } if (n) c.ver++; return n; };
EQ.craftItem = (ch, a) => { const r = SF.RECIPE[a.rid]; if (!r) return { ok: false, reason: 'unknown recipe' }; const plan = SF.craftPlan(ch, ch.pack, r, a.mat, a.sec); return SF.craftAttempt(ch, ch.pack, plan, a.rng, a.cap || EQ.capFor(ch), a.opt || {}); };
EQ.repairItem = (ch, a) => { const f = EQ.find(ch, a.uid); if (!f) return { ok: false, reason: 'item is gone' }; if (!SF.WEARABLE(f.item.id)) return { ok: false, reason: 'that cannot be repaired' }; return SF.repair(f.item, { skill: a.skill, rng: a.rng }); };
EQ.COMMANDS = ['equipItem', 'unequipItem', 'moveItem', 'dropItem', 'pickupItem', 'splitStack', 'mergeStacks', 'craftItem', 'repairItem'];

/* ---------------- crafting: material variants from the shared registries ---------------- */
const baseWorkGate = SF.workGate;
SF.workGate = (r, m) => r.prim === 'hide' ? (EQ.HIDES[m] ? EQ.HIDES[m].gate : 0) : baseWorkGate(r, m);
const baseLineItem = SF.lineItem;
SF.lineItem = (ln, m, s) => ln.form === 'hide' ? { id: EQ.hideItem(m), mat: null } : ln.matchSec ? { id: ln.item, mat: s || 'iron' } : baseLineItem(ln, m);
EQ.recipeMats = r => r.prim === 'metal' ? SF.METALS.map(a => a[0]) : r.prim === 'hide' ? Object.keys(EQ.HIDES) : r.prim === 'wood' ? SF.WOODS.map(a => a[0]) : null;
EQ.recipeSecs = r => r.sec === 'metal' ? SF.METALS.map(a => a[0]) : null;
const baseOutputs = SF.craftOutputs;
SF.craftOutputs = (ch, plan, exceptional, opt, sim) => {
  const r = plan.r, d = SF.ITEMS[r.out]; if (!d.fam || d.stack) return baseOutputs(ch, plan, exceptional, opt, sim);
  const f = EQ.fields(r.out, { material: plan.mat, sec: plan.sec, quality: exceptional ? 'exceptional' : 'normal', origin: 'crafted', creatorId: ch.id || ch.pid || ch.name, creatorName: ch.name });
  if (exceptional && opt && opt.mark && plan.sk >= 100) f.maker = ch.name;
  const M = SF.METAL[plan.mat]; if (M && d.prim === 'metal') { const b = SF.ingotBasis(plan); if (b) f.salvage = { metal: plan.mat, num: b, den: 1 }; }
  return [sim ? Object.assign({ uid: 0, id: r.out, qty: r.qty }, f) : SF.newItem(r.out, r.qty, f)];
};
SF.craftTime = r => r.time || ({ weapon: 2, shield: 2.5, armor: 3, clothing: 2, jewelry: 2 }[SF.ITEMS[r.out].cat] || SF.CRAFT_TIME);
// recipes: [out, skill min, primary qty, extra lines]
const R = [];
const rec = (sub, out, skill, min, station, tool, lines, x) => R.push(Object.assign({ id: out, name: SF.ITEMS[out].n, out, qty: 1, skill, min, station, tool, cat: 'Armor', sub, lines }, x || {}));
const tailorCloth = (out, min, n) => rec('Cloth', out, 'tailoring', min, 'bench', 'sewkit', [{ item: 'cloth', qty: n }], { fixedMat: 'cloth' });
const tailorHide = (sub, out, min, n, extra) => rec(sub, out, 'tailoring', min, 'bench', 'sewkit', [{ form: 'hide', qty: n }].concat(extra || []), { prim: 'hide', defMat: 'regular' });
const smith = (sub, out, min, n, extra) => rec(sub, out, 'blacksmithy', min, 'anvil', 'tongs', [{ form: 'ingot', qty: n }].concat(extra || []), { prim: 'metal', defMat: 'iron' });
tailorCloth('cloth_cap', 0, 2); tailorCloth('shirt', 0, 4); tailorCloth('trousers', 0, 4); tailorCloth('cloth_gloves', 5, 2); tailorCloth('tabard', 10, 5); tailorCloth('cloak', 15, 7); tailorCloth('cape', 12, 6); tailorCloth('robe', 20, 8);
tailorHide('Leather', 'leather_cap', 10, 2); tailorHide('Leather', 'leather_gloves', 15, 3); tailorHide('Leather', 'leather_gorget', 20, 4); tailorHide('Leather', 'leather_sleeves', 25, 8);
tailorHide('Leather', 'leather_leggings', 30, 10); tailorHide('Leather', 'leather_tunic', 35, 12); tailorHide('Leather', 'shoes', 5, 2); tailorHide('Leather', 'boots', 15, 4); tailorHide('Leather', 'belt', 5, 2);
for (const [out, min, h, n] of [['studded_gorget', 40, 6, 2], ['studded_gloves', 42, 8, 2], ['studded_sleeves', 48, 10, 4], ['studded_leggings', 52, 12, 4], ['studded_tunic', 55, 14, 6]])
  tailorHide('Studded leather', out, min, h, [{ item: 'rivet', qty: n, matchSec: true }]), Object.assign(R[R.length - 1], { sec: 'metal', defSec: 'iron' });
for (const [out, min, b, h] of [['bone_helm', 55, 4, 4], ['bone_gloves', 58, 4, 2], ['bone_arms', 60, 8, 4], ['bone_legs', 62, 6, 6], ['bone_chest', 65, 10, 6]])
  rec('Bone', out, 'tailoring', min, 'bench', 'sewkit', [{ item: 'bone', qty: b }, { item: 'hide', qty: h }], { fixedMat: 'bone' });
smith('Ringmail', 'ringmail_gloves', 15, 10); smith('Ringmail', 'ringmail_sleeves', 20, 14); smith('Ringmail', 'ringmail_leggings', 25, 16); smith('Ringmail', 'ringmail_tunic', 28, 18);
smith('Chainmail', 'chain_coif', 30, 10); smith('Chainmail', 'chain_leggings', 38, 18); smith('Chainmail', 'chain_tunic', 42, 20);
smith('Platemail', 'plate_gorget', 55, 10); smith('Platemail', 'plate_gauntlets', 58, 12); smith('Platemail', 'plate_arms', 66, 18); smith('Platemail', 'plate_leggings', 68, 20); smith('Platemail', 'plate_chest', 75, 25);
smith('Helmets', 'bascinet', 10, 15); smith('Helmets', 'open_helm', 30, 15); smith('Helmets', 'norse_helm', 40, 15); smith('Helmets', 'closed_helm', 45, 15); smith('Helmets', 'plate_helm', 63, 15); smith('Helmets', 'great_helm', 70, 18);
smith('Shields', 'metal_shield', 25, 14, [{ item: 'strap', qty: 1 }]); smith('Shields', 'kite_shield', 45, 16, [{ item: 'strap', qty: 1 }]); smith('Shields', 'heater_shield', 65, 18, [{ item: 'strap', qty: 2 }]);
rec('Shields', 'wooden_shield', 'carpentry', 10, 'bench', 'knife', [{ form: 'log', qty: 6 }, { item: 'strap', qty: 1 }], { prim: 'wood', defMat: 'pine' });
for (const [out, min, n] of [['dragon_gloves', 85, 8], ['dragon_helm', 87, 10], ['dragon_arms', 90, 14], ['dragon_legs', 92, 18], ['dragon_chest', 95, 22]])
  rec('Dragon scale', out, 'blacksmithy', min, 'anvil', 'tongs', [{ item: 'dragonscale', qty: n }, { item: 'strap', qty: Math.ceil(n / 4) }], { fixedMat: 'dragonscale' });
smith('Accessories', 'ring', 20, 1); smith('Accessories', 'bracelet', 25, 2); smith('Accessories', 'necklace', 30, 2);
// woods: the generic lineItem knows ingots and ores; logs follow the same pattern
const baseLine2 = SF.lineItem; SF.lineItem = (ln, m, s) => ln.form === 'log' ? { id: SF.logId(m), mat: null } : baseLine2(ln, m, s);
// the old one-piece leather suit recipe gives way to the pieces
for (let i = SF.RECIPES.length - 1; i >= 0; i--) if (SF.RECIPES[i].out === 'leather') SF.RECIPES.splice(i, 1);
SF.RECIPES.push(...R); SF.reindexRecipes();
EQ.ARMOR_SUBS = ['Cloth', 'Leather', 'Studded leather', 'Bone', 'Ringmail', 'Chainmail', 'Platemail', 'Helmets', 'Shields', 'Dragon scale', 'Accessories'];

/* ---------------- death: the respawn tunic goes in the tunic slot ---------------- */
/* corpse.worn: { slot: uid } of the pieces that were worn, so they go back on when their owner takes them (EQ.rewear) */
/* kept(it): an item that stays with the character although it trades (BW-08, online: one's own sworn gear while sworn to its side) */
SF.deathTransaction = (ch, now, pos, kept) => {
  const corpse = SF.newContainer('corpse', ch.id); corpse.pos = pos; corpse.diedAt = now; corpse.expires = now + SF.CORPSE_LIFE; corpse.name = ch.name;
  const keep = [], stays = it => !SF.ITEMS[it.id].trade || it.blessed || (typeof kept === 'function' && kept(it));
  for (const it of ch.pack.items) (stays(it) ? keep : corpse.items).push(it);      // blessed clothes stay (src/furniture.js SF.BLESS)
  for (const s of Object.keys(ch.equip)) { const it = ch.equip[s]; if (!it) continue; if (!stays(it)) { corpse.items.push(it); (corpse.worn || (corpse.worn = {}))[s] = it.uid; ch.equip[s] = null; } }
  ch.pack.items = keep; ch.pack.ver++;
  if (!keep.some(i => i.id === 'garment') && !(ch.equip.tunic && ch.equip.tunic.id === 'garment')) { if (!ch.equip.tunic) ch.equip.tunic = SF.newItem('garment', 1); else keep.push(SF.newItem('garment', 1)); }
  if (!keep.some(i => i.id === 'journal')) keep.push(SF.newItem('journal', 1));
  return corpse;
};

/* ---------------- save migration: v0.24 one-slot armor → individual pieces ---------------- */
EQ.MIGRATION = 1;
/* one legacy suit item → its pieces, keeping material, quality, crafter, origin and the worn fraction */
EQ.expandLegacy = it => {
  const ids = EQ.LEGACY[it.id]; if (!ids) return [it];
  const frac = it.cond === undefined ? 1 : clamp(0, 1, it.cond / (it.maxc || 100));
  return ids.map((id, i) => { const d = SF.ITEMS[id]; const f = EQ.fields(id, { material: d.prim === 'metal' ? (it.material || 'iron') : undefined, quality: it.quality, origin: it.origin || 'legacy', creatorName: it.creatorName, creatorId: it.creatorId });
    if (f.omax) f.cond = Math.max(it.cond !== undefined && it.cond <= 0 ? 0 : 1, Math.round(f.omax * frac)); if (it.maker) f.maker = it.maker;
    const n = SF.newItem(id, 1, f); if (it.uid && d.slot === (ids.some(x => SF.ITEMS[x].slot === 'chest') ? 'chest' : SF.ITEMS[ids[0]].slot)) n.uid = it.uid; return n; });   // the chest piece keeps the suit's id
};
EQ.expandList = items => { if (!Array.isArray(items)) return 0; let n = 0; for (let i = items.length - 1; i >= 0; i--) if (EQ.LEGACY[items[i].id]) { const ps = EQ.expandLegacy(items[i]); items.splice(i, 1, ...ps); n++; } return n; };
/* char: a saved character or the ally save ({equip, pack: [] | {items}}). Idempotent. */
EQ.migrateActor = c => {
  if (!c || (c.eqMig || 0) >= EQ.MIGRATION) return { changed: false };
  const out = { changed: true, suits: 0 }; c.equip = c.equip || {};
  const packArr = Array.isArray(c.pack) ? c.pack : c.pack && c.pack.items ? c.pack.items : (c.pack = { items: [] }).items;
  const arm = c.equip.armor; delete c.equip.armor;
  if (arm) {
    if (arm.id === 'garment') { if (!c.equip.tunic) c.equip.tunic = arm; else packArr.push(arm); }
    else for (const pc of EQ.expandLegacy(arm)) { const s = SF.ITEMS[pc.id].slot; if (s && !c.equip[s]) c.equip[s] = pc; else packArr.push(pc); out.suits++; }
  }
  out.suits += EQ.expandList(packArr); if (c.bank && c.bank.items) out.suits += EQ.expandList(c.bank.items);
  for (const s of EQ.SLOT_IDS) if (c.equip[s] === undefined) c.equip[s] = null;
  c.eqMig = EQ.MIGRATION; return out;
};

/* ================= Magic loot breadth (UOR-7a / 7b / 7c; docs/design/MAGIC_LOOT.md) =================
   One rule set for the game and the server (server/src/world/items.ts, chests.ts, treasure.ts call it with their seeded streams).
   A magic weapon or armour piece carries it.magic = { k, l, a?, d?, s? }: k/l the first property and its level 1–5 ('dmg' damage,
   'acc' accuracy, 'def' armour; the older saves have only these), a: an accuracy level beside damage, d: a durability level (more
   maximum condition, set once when the item is made), s: a slayer family (double damage against those creatures, half again against
   a boss of them). A charged item carries it.charm = { s: spell id, c: charges left, p: power (the Magery the spell works at),
   l: its level }: a wand (any spell that aims: hits, hexes, mends, Drain Mana) used from the pack, or a ring, bracelet, necklace or
   worn clothing (boons, Night Sight, Mirror Ward, Veil of Invisibility, Blink Step) used while worn. A use spends one charge when the
   spell's own preparation ends: no reagents, mana, scroll or Magery, and it never fizzles. Loot is unidentified (it.unid) until
   Item Identification names it; an unidentified charged item cannot be used and merchants pay the plain price for it. The tier
   names are Shardfall's own. */
const ML = {};
ML.NAMES = {
  dmg: ['', 'honed', 'keen', 'rending', 'sundering', 'doomwrought'],
  acc: ['', 'steady', 'sure', 'unerring', 'hawkeyed', 'fated'],
  def: ['', 'stout', 'warded', 'bastion', 'aegis', 'adamant'],
  dur: ['', 'sturdy', 'seasoned', 'ironbound', 'enduring', 'everlasting'] };
ML.DUR_STEP = .2;   // each durability level: +20 % of the piece's maximum condition
/* slayer families: the creature factions they bite (population species `f`, game ecoP(type).f) */
ML.SLAY = {
  dead: { n: 'silvered', foe: 'the restless dead', f: ['undead'] },
  fiend: { n: 'consecrated', foe: 'daemons', f: ['daemons'] },
  stone: { n: 'shattering', foe: 'elementals and living stone', f: ['elementals', 'constructs'] },
  brute: { n: 'brutebane', foe: 'orcs and giants', f: ['orcs', 'giants'] },
  web: { n: 'webcutter', foe: 'spiders', f: ['arachnids'] },
  beast: { n: "huntsman's", foe: 'wild hunters, wyrms and harpies', f: ['predators', 'harpies', 'lizardfolk'] } };
ML.SLAY_IDS = Object.keys(ML.SLAY);
ML.SLAY_MUL = 2; ML.SLAY_BOSS = 1.5;
ML.slayMul = (it, fac, boss) => { const s = it && it.magic && ML.SLAY[it.magic.s]; return s && fac && s.f.includes(fac) ? (boss ? ML.SLAY_BOSS : ML.SLAY_MUL) : 1; };
/* charged items: [spell, lowest level it rolls at] */
ML.WAND_SPELLS = [['magery.05', 1], ['magery.12', 1], ['magery.01', 1], ['magery.03', 1], ['magery.08', 1], ['magery.04', 1], ['magery.18', 2], ['magery.31', 3], ['magery.29', 3], ['magery.30', 3]];
ML.CHARM_SPELLS = [['magery.06', 1], ['magery.09', 1], ['magery.10', 1], ['magery.16', 1], ['magery.15', 2], ['magery.36', 3], ['magery.22', 3], ['magery.44', 4]];
ML.CHARM_ITEMS = ['ring', 'bracelet', 'necklace', 'cloak', 'robe', 'boots', 'belt'];
ML.WAND_WOOD = ['pine', 'oak', 'ash', 'yew', 'heartwood', 'bloodwood'];   // a wand's wood shows its level (the tinted sceptre tile)
ML.power = l => Math.min(100, 40 + 12 * l);
ML.charges = (l, rng) => 5 + Math.floor(rng() * (5 * l + 1));
ML.MAX_CHARGES = 30;
SF.ITEMS.wand = { id: 'wand', n: 'Wand', base: 'wand', kg: .2, cat: 'magic', trade: true, icon: 'scepter', prim: 'wood', tintable: true };
if (SF.PRICES) SF.PRICES.wand = 60;
const mlv = (L, rng) => 1 + Math.floor(rng() * Math.max(1, Math.min(5, L)));
const mpick = (l, rng) => l[Math.floor(rng() * l.length)];
ML.rollCharm = (list, L, rng) => { const ok = list.filter(e => e[1] <= Math.max(1, L)), s = mpick(ok, rng)[0], l = mlv(L, rng); return { s, c: ML.charges(l, rng), p: ML.power(l), l }; };
/* the properties an item of this kind rolls up to level L: { magic } or { charm }, or null for an item that takes none */
ML.roll = (id, L, rng) => {
  const d = SF.ITEMS[id]; if (!d) return null;
  if (d.wpn) { const m = rng() < .6 ? { k: 'dmg', l: mlv(L, rng) } : { k: 'acc', l: mlv(L, rng) };
    if (m.k === 'dmg' && rng() < .4) m.a = mlv(L, rng);
    if (rng() < .35) m.d = mlv(L, rng);
    if (rng() < .15) m.s = mpick(ML.SLAY_IDS, rng);
    return { magic: m }; }
  if (id === 'wand') return { charm: ML.rollCharm(ML.WAND_SPELLS, L, rng) };
  if (d.cat === 'jewelry' || (ML.CHARM_ITEMS.includes(id) && rng() < .5)) return { charm: ML.rollCharm(ML.CHARM_SPELLS, L, rng) };
  if (d.slot && d.slot !== 'weapon') { const m = { k: 'def', l: mlv(L, rng) }; if (d.fam && rng() < .4) m.d = mlv(L, rng); return { magic: m }; }
  return null;
};
/* durability: once, when the property is set */
ML.applyDur = it => { const l = it.magic && it.magic.d; if (!l || it.maxc === undefined) return;
  const add = Math.round((it.omax || it.maxc) * ML.DUR_STEP * l); if (it.omax) it.omax += add; it.maxc += add; it.cond = Math.min(it.maxc, (it.cond === undefined ? it.maxc - add : it.cond) + add); };
/* give an item its hidden magic (unidentified); false when the kind takes none */
ML.enchant = (it, L, rng) => { if (!it) return false; const r = ML.roll(it.id, L, rng); if (!r) return false;
  if (r.magic) { it.magic = r.magic; ML.applyDur(it); } if (r.charm) it.charm = r.charm; it.unid = true; return true; };
/* the old single roll (SK.rollMagic's shape): the magic property alone */
if (SF.SK) {   // (some rules tests load this file without the skill engine)
  SF.SK.rollMagic = (id, L, rng) => { const r = ML.roll(id, L, rng); return r && r.magic ? r.magic : null; };
  SF.SK.magicAcc = it => it && it.magic ? (it.magic.k === 'acc' ? it.magic.l : it.magic.a || 0) * 5 : 0; }
/* ---- drop tables by tier ----
   A creature's tier comes from its difficulty (the dungeons' deeper levels and their scaled bosses are the hard ones): under 50 none,
   then 1 (50+), 2 (60+), 3 (70+), 4 (80+), 5 (90+), 6 (95+ or a boss). Each kill rolls once for one extra magic item at the tier's
   chance and highest level. */
ML.tierOf = d => !d ? 0 : d.boss ? 6 : d.diff >= 95 ? 6 : d.diff >= 90 ? 5 : d.diff >= 80 ? 4 : d.diff >= 70 ? 3 : d.diff >= 60 ? 2 : d.diff >= 50 ? 1 : 0;
ML.DROP = { chance: [0, .03, .05, .08, .11, .15, .5], lvl: [0, 1, 2, 3, 4, 5, 5] };
let MLPOOL = null;
ML.pool = () => MLPOOL || (MLPOOL = {
  weapon: Object.keys(SF.ITEMS).filter(k => { const d = SF.ITEMS[k]; return d.wpn && d.cat === 'weapon' && d.trade && !d.rare && !d.legacy; }),
  armour: EQ.DEFS.filter(d => (d.cat === 'armor' || d.cat === 'shield') && !d.rare && !d.legacy && SF.ITEMS[d.id] && !SF.ITEMS[d.id].legacy).map(d => d.id),
  charm: ML.CHARM_ITEMS.filter(k => SF.ITEMS[k]) });
/* one random magic item up to level L (always enchanted): a weapon 4 in 10, armour 3, a wand 1.5, jewellery or clothing 1.5 */
ML.randomItem = (L, rng) => {
  const P = ML.pool(), r = rng(); let it;
  if (r < .85 && r >= .7) { it = SF.newItem('wand', 1, {}); ML.enchant(it, L, rng); it.material = ML.WAND_WOOD[Math.min(5, it.charm.l) - 1] || 'pine'; return it; }
  const id = r < .4 ? mpick(P.weapon, rng) : r < .7 ? mpick(P.armour, rng) : mpick(P.charm, rng);
  it = EQ.make(id, { origin: 'loot' });
  if (r >= .85 && SF.ITEMS[id].cat !== 'jewelry') { it.charm = ML.rollCharm(ML.CHARM_SPELLS, L, rng); it.unid = true; return it; }   // clothing drawn here always carries a charge
  ML.enchant(it, L, rng); return it;
};
ML.tierDrop = (d, rng) => { const t = ML.tierOf(d); return t && rng() < ML.DROP.chance[t] ? ML.randomItem(ML.DROP.lvl[t], rng) : null; };
/* dungeon chests (tier 1 and 2 of game.js chestLoot) and dug treasure (level 1–5): now and then a charged or magic item */
ML.chestExtra = (tier, rng) => tier >= 2 ? (rng() < .15 ? ML.randomItem(3, rng) : null) : tier === 1 ? (rng() < .05 ? ML.randomItem(1, rng) : null) : null;
ML.treasureExtra = (lvl, rng) => rng() < .1 * lvl ? ML.randomItem(lvl, rng) : null;
/* ---- charged items ---- */
ML.charmOf = it => it && it.charm && SF.MAGERY && SF.MAGERY.SPELL[it.charm.s] && Number.isSafeInteger(it.charm.c) ? it.charm : null;
ML.isWand = it => !!it && it.id === 'wand';
ML.worn = (ch, it) => !!it && Object.values(ch.equip || {}).includes(it);
/* a worn charm casts on its wearer at once; a wand (and Blink Step) is held and aimed like any prepared spell */
ML.selfCast = it => { const c = ML.charmOf(it); if (!c || ML.isWand(it)) return false; const t = SF.MAGERY.SPELL[c.s].tgt; return t === 'self' || t === 'friend'; };
ML.find = (ch, key, by) => { const m = i => i && i[by || 'uid'] === key; return (ch.pack ? ch.pack.items : []).find(m) || Object.values(ch.equip || {}).find(m) || null; };
ML.useRefusal = (ch, it) => {
  if (!it) return 'That item is gone.'; const c = ML.charmOf(it); if (!c) return 'It holds no charged magic.';
  if (it.unid) return 'You do not know its magic yet. Identify it first.';
  if (c.c <= 0) return 'Its charges are spent.';
  if (ML.isWand(it)) { if (!(ch.pack && ch.pack.items.includes(it))) return 'The wand must be in your backpack.'; }
  else if (!ML.worn(ch, it)) return 'Wear it to use its magic.';
  return null;
};
/* ---- names and worth ---- */
ML.describe = it => { if (!it) return ''; const m = it.magic, N = ML.NAMES, out = [];
  if (m) { if (m.d) out.push(N.dur[m.d]); if (m.k === 'acc') out.push(N.acc[m.l]); if (m.a) out.push(N.acc[m.a]); if (m.k === 'dmg') out.push(N.dmg[m.l]); if (m.k === 'def') out.push(N.def[m.l]);
    if (m.s && ML.SLAY[m.s]) out.push(ML.SLAY[m.s].n + ' (bane of ' + ML.SLAY[m.s].foe + ')'); }
  const c = ML.charmOf(it); if (c) out.push(SF.MAGERY.SPELL[c.s].n + ', ' + c.c + ' charge' + (c.c === 1 ? '' : 's'));
  const s = out.filter(Boolean).join(', '); return s || (m || it.charm ? 'magic' : ''); };
/* the item card's lines (identified only) */
ML.lines = it => { const L = [], m = it.magic, N = ML.NAMES; if (!it || it.unid) return L;
  if (m) { if (m.k === 'dmg') L.push('Damage +' + Math.round(SF.MAGIC_DMG[m.l] * 100) + ' % (' + N.dmg[m.l] + ')');
    if (m.k === 'acc' || m.a) { const a = m.k === 'acc' ? m.l : m.a; L.push('Accuracy +' + a * 5 + ' skill (' + N.acc[a] + ')'); }
    if (m.k === 'def') L.push('Defense +' + m.l + ' armor (' + N.def[m.l] + ')');
    if (m.d) L.push('Durability +' + Math.round(ML.DUR_STEP * m.d * 100) + ' % (' + N.dur[m.d] + ')');
    if (m.s && ML.SLAY[m.s]) L.push(cap1s(ML.SLAY[m.s].n) + ': double damage to ' + ML.SLAY[m.s].foe); }
  const c = ML.charmOf(it); if (c) L.push(SF.MAGERY.SPELL[c.s].n + ' · ' + c.c + ' charge' + (c.c === 1 ? '' : 's') + ' · power ' + c.p + (ML.isWand(it) ? '' : ' · while worn'));
  return L; };
const cap1s = s => s.charAt(0).toUpperCase() + s.slice(1);
/* value steps for the merchant's premium (SF.GEAR_SELL: 0.2 a step, never above x2 with the material and quality); unidentified: none */
ML.steps = it => { if (!it || it.unid) return 0; let s = 0; const m = it.magic, c = ML.charmOf(it);
  if (m) s += (m.k === 'acc' ? .3 : .5) * (m.l || 0) + .3 * (m.a || 0) + .2 * (m.d || 0) + (m.s ? 1 : 0);
  if (c && c.c > 0) s += .25 * (c.l || 1) + .05 * Math.min(ML.MAX_CHARGES, c.c);
  return s; };
SF.MAGIC_LOOT = ML;

/* Starter kit (owner, 2026-12-13: "yes" to starter armour drops and mid-level creatures 200–350 m round Abeerdoom): a creature whose
   species carries `kit` (the footpads of Abeerdoom's outer fields, src/wilds.js wildsBand) leaves one worn piece of plain leather,
   now and then studded, with that chance, so a new character can kit up after the starter lessons. One table for the game
   (game.js killMon) and the server (server/src/world/items.ts rollLoot): [item id, weight]. Plain material, no magic, worn. */
/* a practice creature of the opening errands is as tough as the hand that must put it down is skilled (new-player QA 2026-12-27, NPE-10): the
   full hit points from skill 30 on, a little under half with none. Three rats took a swordsman 13 s, a smith or a bard over 45 */
SF.practiceHp = (hp, skill) => Math.max(1, Math.round(hp * Math.min(1, .45 + .55 * Math.max(0, +skill || 0) / 30)));
SF.STARTER_KIT = { pieces: [['leather_cap', 4], ['leather_gloves', 4], ['leather_gorget', 3], ['leather_sleeves', 3], ['leather_leggings', 3], ['leather_tunic', 2],
  ['studded_gloves', 1], ['studded_gorget', 1], ['studded_sleeves', .5], ['studded_leggings', .5], ['studded_tunic', .25]], cond: [35, 80],
  pick(rng) { const L = SF.STARTER_KIT.pieces; let t = 0; for (const p of L) t += p[1]; let r = rng() * t; for (const p of L) { r -= p[1]; if (r < 0) return p[0]; } return L[0][0]; },
  /* the piece for one kill, or null: the species' chance, then the piece, then its wear (per cent of new) */
  roll(d, rng) { const K = SF.STARTER_KIT; if (!d || !(d.kit > 0) || !(rng() < d.kit)) return null; const id = K.pick(rng);
    return { id, pct: K.cond[0] + Math.floor(rng() * (K.cond[1] - K.cond[0] + 1)) }; } };

SF.EQ = EQ;
if (typeof module !== 'undefined' && module.exports) module.exports = EQ;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
