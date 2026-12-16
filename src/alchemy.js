<script>
/* Shardfall alchemy as a trade (CRAFT-09, Crafting Master Plan V2.0; docs/design/ALCHEMY.md).
   Pure, renderer-free, network-free. Extends the rules module (SF) with SF.ALCH:
     · the potion families in strengths: healing (lesser, regular, greater), cure (lesser, regular), refresh (regular, greater),
       mana, strength and agility (regular, greater), night sight, explosion (regular, greater); poison keeps its four strengths
       (src/skills.js). Every new potion is an SF.CONSUMABLES entry on its family's cooldown and the shared SF.CONSUME_GAP, read the
       same way by the game (game.js useConsumable) and the server (server/src/world/world.ts useItem).
     · empty vials blown at a forge from reed ash and shell dust (both gathered), so no potion depends on an NPC shelf.
     · the potion keg (Carpentry): up to SF.ALCH.KEG_CAP potions of one kind, one quality and one maker. Pouring in gives the vials
       back; drawing out needs an empty vial. A keg never mixes, so pouring never improves a potion (no quality upgrade).
     · the PvP review of exceptional potions (docs/design/ALCHEMY.md §4): only the restoring families (heal, refresh, mana) read
       quality, +5 %; cures, elixirs, night sight, flasks and poisons are prestige only. Cooldowns and the gap never change, and the
       strength and agility elixirs share the spells' one-strongest-boon rule (MG.applyStatMod), so they never stack with a spell.
   Item and recipe ids are new; no existing id changes meaning, and old saves load unchanged. */
(function (G) {
'use strict';
const SF = G.SF;
const A = { KEG_CAP: 100, KEG: 'potion_keg', EXC: { heal: 1.05, stam: 1.05, mana: 1.05 } };
const ITEM = (id, o) => { SF.ITEMS[id] = Object.assign({ id, trade: true }, o); };
const POT = (id, n, icon, kg) => ITEM(id, { n, kg: kg || .3, stack: 1, cat: 'potion', use: 'consume', icon });

/* ---------------- the families ---------------- */
POT('draught_lesser', 'Lesser healing draught', 'draught');
POT('antidote_lesser', 'Lesser antidote', 'antidote');
POT('stamtonic_greater', 'Greater stamina tonic', 'stamtonic');
POT('elixir_str', 'Strength elixir', 'greater_draught');
POT('elixir_str_greater', 'Greater strength elixir', 'greater_draught');
POT('elixir_agi', 'Agility elixir', 'stamtonic');
POT('elixir_agi_greater', 'Greater agility elixir', 'stamtonic');
POT('nightsight', 'Night sight potion', 'manatonic');
POT('cinder_greater', 'Greater cinder flask', 'cinder', .4);
Object.assign(SF.CONSUMABLES, {
  draught_lesser:     { n: 'Lesser healing draught', heal: 12, cd: 16, fam: 'heal' },
  antidote_lesser:    { n: 'Lesser antidote', cure: true, cureMax: 2, cd: 10, fam: 'cure' },   // lesser and regular poison only
  stamtonic_greater:  { n: 'Greater stamina tonic', stam: 60, cd: 14, fam: 'stam' },
  elixir_str:         { n: 'Strength elixir', stat: 'str', amt: 5, dur: 90, cd: 30, fam: 'str' },
  elixir_str_greater: { n: 'Greater strength elixir', stat: 'str', amt: 10, dur: 120, cd: 30, fam: 'str' },
  elixir_agi:         { n: 'Agility elixir', stat: 'dex', amt: 5, dur: 90, cd: 30, fam: 'agi' },
  elixir_agi_greater: { n: 'Greater agility elixir', stat: 'dex', amt: 10, dur: 120, cd: 30, fam: 'agi' },
  nightsight:         { n: 'Night sight potion', night: 300, cd: 10, fam: 'night' },
  cinder_greater:     { n: 'Greater cinder flask', blast: 24, radius: 2.4, fuse: 1.3, cd: 14, fam: 'flask' } });
SF.QPROFILE_ITEM.cinder_greater = 'consumable_combat';
/* reference prices: every one under 2.5 × its expected GM ingredient cost, so the 40 % buy-back never pays (CR-QA-003) */
Object.assign(SF.PRICES, { draught_lesser: 12, antidote_lesser: 8, stamtonic_greater: 32, elixir_str: 22, elixir_str_greater: 40, elixir_agi: 22,
  elixir_agi_greater: 40, nightsight: 18, cinder_greater: 40 });

SF.ITEMS.vial.qp = 'commodity';   // a blown vial can come out exceptional (prestige only, CRAFT-03 commodity)

/* ---------------- the keg ---------------- */
ITEM(A.KEG, { n: 'Potion keg', kg: 4, cat: 'alch', qp: 'placeable', icon: 'fn_keg' });
SF.PRICES[A.KEG] = 60;

/* ---------------- recipes (the existing crafting rules: SF.craftPlan) ---------------- */
const RX = o => SF.RECIPES.push(Object.assign({ skill: 'alchemy', station: 'still', qty: 1 }, o));
RX({ id: 'vial', name: 'Empty vials', out: 'vial', qty: 4, min: 20, diff: 35, station: 'forge', inputs: { reedash: 2, shelldust: 1 } });   // glass blown at a forge
RX({ id: 'draught_lesser', out: 'draught_lesser', min: 0, diff: 20, inputs: { marshroot: 1, vial: 1 } });
RX({ id: 'antidote_lesser', out: 'antidote_lesser', min: 0, diff: 15, inputs: { garlic: 1, vial: 1 } });
RX({ id: 'stamtonic', out: 'stamtonic', min: 10, diff: 25, inputs: { reedash: 2, marshroot: 1, vial: 1 } });
RX({ id: 'manatonic', out: 'manatonic', min: 30, diff: 45, inputs: { shelldust: 1, mandrake_root: 1, marshroot: 1, vial: 1 } });
RX({ id: 'stamtonic_greater', out: 'stamtonic_greater', min: 50, diff: 65, inputs: { reedash: 2, shelldust: 1, marshroot: 1, ginseng: 1, vial: 1 } });
RX({ id: 'elixir_str', out: 'elixir_str', min: 35, diff: 50, inputs: { mandrake_root: 1, blacksalt: 1, vial: 1 } });
RX({ id: 'elixir_str_greater', out: 'elixir_str_greater', min: 70, diff: 85, inputs: { mandrake_root: 2, blacksalt: 1, blood_moss: 1, vial: 1 } });
RX({ id: 'elixir_agi', out: 'elixir_agi', min: 35, diff: 50, inputs: { blood_moss: 1, reedash: 1, vial: 1 } });
RX({ id: 'elixir_agi_greater', out: 'elixir_agi_greater', min: 70, diff: 85, inputs: { blood_moss: 2, reedash: 1, spider_silk: 1, vial: 1 } });
RX({ id: 'nightsight', out: 'nightsight', min: 20, diff: 35, inputs: { spider_silk: 1, lanternoil: 1, vial: 1 } });
RX({ id: 'cinder_greater', out: 'cinder_greater', min: 75, diff: 90, inputs: { reedash: 3, lanternoil: 2, sulfurous_ash: 1, vial: 1 } });
RX({ id: A.KEG, name: 'Potion keg', out: A.KEG, skill: 'carpentry', min: 45, diff: 60, station: 'bench', tool: 'knife', inputs: { pine: 8, ironshard: 4 } });
for (const r of SF.RECIPES) if (!SF.RECIPE[r.id]) SF.RECIPE[r.id] = r;

/* ---------------- drinking ---------------- */
/* the potion's family factor for this very bottle: exceptional restores +5 % (heal, refresh, mana); everything else reads 1 */
A.mult = (it, c) => it && it.quality === 'exceptional' && c && A.EXC[c.fam] ? A.EXC[c.fam] : 1;
/* the stack a drink comes from: the one chosen (uid or server sid), else the last stack, as SF.removeQty spends */
A.pickDose = (pack, id, key) => {
  if (key !== undefined && key !== null) { const it = pack.items.find(i => (i.uid === key || i.sid === key) && i.id === id); if (it) return it; }
  for (let i = pack.items.length - 1; i >= 0; i--) if (pack.items[i].id === id) return pack.items[i];
  return null;
};
/* take one from that very stack */
A.spendDose = (pack, it) => { if (!it || !pack.items.includes(it) || !(it.qty >= 1)) return false; it.qty--; if (it.qty <= 0) pack.items.splice(pack.items.indexOf(it), 1); pack.ver++; return true; };
/* what a cure does to the poison now on the drinker: 'none' (nothing to cure), 'weak' (too strong for it), 'cured' */
A.cureOf = (c, poison) => !poison ? 'none' : c.cureMax && poison.tier > c.cureMax ? 'weak' : 'cured';
A.WEAK = 'The poison is too strong for a lesser antidote.';

/* ---------------- kegs ---------------- */
const isPotion = id => !!(SF.ITEMS[id] && SF.ITEMS[id].cat === 'potion');
A.kegPot = k => k && k.id === A.KEG && typeof k.pot === 'string' && isPotion(k.pot) && Number.isSafeInteger(k.n) && k.n > 0 ? k.pot : null;
A.kegN = k => A.kegPot(k) ? k.n : 0;
/* what a potion stack carries into the keg and back out: its quality and its maker's mark, nothing else */
const sameKind = (k, it) => (k.pq || 'normal') === (it.quality || 'normal') && (k.pm || null) === (it.maker || null);
const clearKeg = k => { delete k.pot; delete k.n; delete k.pq; delete k.pm; };
const capErr = (pack, cap, dKg, newSlots) => {
  if (!cap) return null;
  if (newSlots > 0 && pack.items.length + newSlots > cap.slots) return 'no free slot (' + cap.slots + ' stacks)';
  if (dKg > 0 && SF.containerKg(pack) + dKg > cap.kg + 1e-9) return 'too heavy to carry';
  return null;
};
/* pour a potion stack (all of it, or what still fits) into the keg; the vials come back to the pack */
A.kegFill = (pack, keg, it, cap) => {
  if (!keg || keg.id !== A.KEG || !pack.items.includes(keg)) return { ok: false, reason: 'Your potion keg is not in your pack.' };
  if (!it || !pack.items.includes(it) || !isPotion(it.id)) return { ok: false, reason: 'Only potions go into a keg.' };
  const cur = A.kegPot(keg), n = A.kegN(keg);
  if (cur && (cur !== it.id || !sameKind(keg, it))) return { ok: false, reason: 'The keg holds ' + A.kegLabel(keg) + '. One kind and one quality only: draw it empty first.' };
  const k = Math.min(it.qty, A.KEG_CAP - n); if (k <= 0) return { ok: false, reason: 'The keg is full.' };
  const vials = pack.items.find(i => i.id === 'vial' && SF.canStack(i, { id: 'vial', qty: 1 }));
  const why = capErr(pack, cap, SF.ITEMS.vial.kg * k, (vials ? 0 : 1) - (k === it.qty ? 1 : 0)); if (why) return { ok: false, reason: why };
  if (!cur) { keg.pot = it.id; keg.n = 0; if (it.quality === 'exceptional') keg.pq = 'exceptional'; if (it.maker) keg.pm = it.maker; }
  keg.n += k; it.qty -= k; if (it.qty <= 0) pack.items.splice(pack.items.indexOf(it), 1);
  SF.addItem(pack, SF.newItem('vial', k), null); pack.ver++;
  return { ok: true, pot: it.id, moved: k, n: keg.n };
};
/* draw up to qty potions (one empty vial each) */
A.kegDraw = (pack, keg, qty, cap) => {
  if (!keg || keg.id !== A.KEG || !pack.items.includes(keg)) return { ok: false, reason: 'Your potion keg is not in your pack.' };
  const pot = A.kegPot(keg); if (!pot) return { ok: false, reason: 'The keg is empty.' };
  qty = qty === undefined ? 1 : qty; if (!Number.isSafeInteger(qty) || qty < 1) return { ok: false, reason: 'Draw a whole number of potions.' };
  const k = Math.min(qty, keg.n, SF.count(pack, 'vial')); if (k <= 0) return { ok: false, reason: 'You need an empty vial to draw a potion.' };
  const x = {}; if (keg.pq) x.quality = keg.pq; if (keg.pm) x.maker = keg.pm;
  const out = SF.newItem(pot, k, Object.keys(x).length ? x : null), has = pack.items.some(i => SF.canStack(i, out));
  const vialsGone = SF.count(pack, 'vial') === k ? 1 : 0;
  const why = capErr(pack, cap, -SF.ITEMS.vial.kg * k, (has ? 0 : 1) - vialsGone); if (why) return { ok: false, reason: why };
  SF.removeQty(pack, 'vial', k); keg.n -= k; const left = keg.n; if (left <= 0) clearKeg(keg);
  SF.addItem(pack, out, null); pack.ver++;
  return { ok: true, pot, moved: k, n: left, item: out };
};
A.kegLabel = k => { const p = A.kegPot(k); if (!p) return 'nothing'; return k.n + ' × ' + SF.ITEMS[p].n.toLowerCase() + (k.pq === 'exceptional' ? ' (exceptional)' : '') + (k.pm ? ' by ' + k.pm : ''); };
/* stored-shape check for a keg's properties (the adapter's checkStoredItem): null when fine */
A.kegShape = p => {
  if (!p || p.pot === undefined) return p && (p.n !== undefined || p.pq !== undefined || p.pm !== undefined) ? 'bad keg' : null;
  if (typeof p.pot !== 'string' || !isPotion(p.pot)) return 'bad keg';
  if (!Number.isSafeInteger(p.n) || p.n < 1 || p.n > A.KEG_CAP) return 'bad keg';
  if (p.pq !== undefined && p.pq !== 'exceptional') return 'bad keg';
  if (p.pm !== undefined && (typeof p.pm !== 'string' || !p.pm || p.pm.length > 40)) return 'bad keg';
  return null;
};
/* the keg weighs its wood and what is in it */
{ const base = SF.itemKg; SF.itemKg = it => base(it) + (it && it.id === A.KEG && A.kegPot(it) ? SF.ITEMS[it.pot].kg * it.n : 0); }
{ const base = SF.itemName; SF.itemName = it => it && it.id === A.KEG ? 'Potion keg (' + (A.kegPot(it) ? A.kegLabel(it) : 'empty') + ')' : base(it); }

SF.ALCH = A;
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
