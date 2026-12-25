<script>
/* Player economy, CRAFT-16a (Crafting Master Plan V2.0; docs/design/PLAYER_ECONOMY_ARCHITECTURE.md). Owner calls, 2026-12-16
   ("Yes, all three"): (1) gear and tools that NPCs sell are Poor iron; (2) plate armour and great weapons leave NPC shops;
   (3) reference prices come from recipe inputs, with a cap on what a shop pays back. Pure rules, loaded last of the rules modules
   (build.sh after src/alchemy.js; shared/game-rules-adapter.js MODULES; shared/release.js RULES_FILES), so the game and the server
   price every good the same way.
     · SF.PRICES stays the one list price. For a crafted good it is raised to its reference price, max(old price, round(expected input
       cost per success at the reference skill × markup)); the old hand price is the floor, so nothing gets cheaper. Inputs are priced
       at their own (derived) list price, so it is solved to a fixed point. SF.BASE_PRICES keeps the hand prices.
     · Buy-back: a shop pays from the old hand price (SF.BASE_PRICES), as before, so loot and gathering pay exactly what they did; and
       for a crafted good never more than SF.REF.capShare of its expected input cost at GM (SF.BUYBACK_CAP), after every premium,
       curve and town factor, so no recipe makes gold by selling to shops.
     · SF.npcPlayerOnly(id): goods no NPC shop sells; SF.shopItem(id, n): the item an NPC shop hands over (Poor, iron, shop-made).
   SF.applyRefPrices() is idempotent; SF.SK.addInscription calls it again once the scroll recipes exist. */
(function (G) {
const SF = G.SF;
const R = SF.REF = { skill: 80, over: 20, markup: 1.25, capShare: .7, coinFloor: .5, iterations: 12 };
SF.BASE_PRICES = SF.BASE_PRICES || {};
SF.BUYBACK_CAP = {};
SF.REF_COST = {};   // id -> { ref, gm }: expected input cost per unit at the reference skill and at GM (cheapest recipe)
const charAt = (skill, v) => { const s = SF.newSkills(); s[skill].v = Math.round(v * 10); return { name: 'Reference', id: 'ref', str: 100, dex: 50, int: 100, skills: s, statLocks: {} }; };
const EMPTY = { items: [], ver: 0 };
/* expected input cost of one unit at skill v, inputs at the prices in P (failed attempts lose SF.CRAFT_FAIL_LOSS of each line) */
const unitCost = (r, v, P) => { const p = SF.craftPlan(charAt(r.skill, v), EMPTY, r, r.defMat, r.defSec); if (!(p.chance > 0)) return Infinity;
  let all = 0, lost = 0; for (const l of p.lines) { const c = P[l.id] || 0; all += c * l.qty; lost += c * l.fail; }
  return (all + lost * (1 - p.chance) / p.chance) / (r.qty || 1); };
/* the reference skill of a recipe: 80, or 20 over its effective minimum when that is higher (a master's recipe), never over 100 */
const refSkill = r => Math.min(100, Math.max(R.skill, SF.craftPlan(charAt(r.skill, 100), EMPTY, r, r.defMat, r.defSec).effMin + R.over));
SF.applyRefPrices = () => {
  for (const id in SF.PRICES) if (!(id in SF.BASE_PRICES)) SF.BASE_PRICES[id] = SF.PRICES[id];
  const B = SF.BASE_PRICES, P = Object.assign({}, SF.PRICES);
  for (const id in B) P[id] = B[id];
  const rs = SF.RECIPES.filter(r => B[r.out] > 0 && SF.ITEMS[r.out]).map(r => ({ r, v: refSkill(r) }));
  let ref = {}, gm = {};
  for (let i = 0; i < R.iterations; i++) {
    ref = {}; gm = {}; let moved = 0;
    for (const { r, v } of rs) { const a = unitCost(r, v, P), g = unitCost(r, 100, P); if (!(ref[r.out] <= a)) ref[r.out] = a; if (!(gm[r.out] <= g)) gm[r.out] = g; }
    for (const id in ref) { const n = Number.isFinite(ref[id]) ? Math.max(B[id], Math.round(ref[id] * R.markup)) : B[id]; if (n !== P[id]) { P[id] = n; moved++; } }
    if (!moved) break;
  }
  SF.REF_COST = {}; SF.BUYBACK_CAP = {}; SF.LOT_RATE = {};
  for (const id in ref) { SF.PRICES[id] = P[id]; if (!Number.isFinite(gm[id])) continue;
    SF.REF_COST[id] = { ref: Math.round(ref[id] * 100) / 100, gm: Math.round(gm[id] * 100) / 100 };
    const c = Math.floor(gm[id] * R.capShare); SF.BUYBACK_CAP[id] = c >= 1 ? c : gm[id] >= R.coinFloor ? 1 : 0;   // a shop pays at least a coin; 0: under half a coin to make, so no shop buys it (arrows, bolts)
    if (c < 1 && gm[id] >= R.coinFloor) SF.LOT_RATE[id] = Math.floor(gm[id] * R.capShare * 1000) / 1000; }   // GP-01: under a coin each, paid by the lot
};
/* GP-01 (gameplay audit 2026-12-17; owner call "shops pay per lot"): a good worth under a coin to make at GM (bandages, cloth, lockpicks,
   nails) was paid a whole coin each, so 2 cloth bought at 2 gold made 5 bandages sold for 5. Now a shop pays for such a good by the
   lot: SF.LOT_RATE[id] gold a unit (its cap share of the GM input cost, under 1), the lot rounded down, never over a coin a unit; a
   lot worth under a coin is not bought. Every other good pays each × n as before. lotGold: gold for n at `each`; lotMin: the
   smallest lot a shop buys; lotFor: how many of n a purse of `gold` pays for. Magic and charmed pieces keep their own price. */
SF.LOT_RATE = SF.LOT_RATE || {};
const lotRate = it => it && !(it.magic || it.charm) ? SF.LOT_RATE[it.id] : undefined;
SF.lotGold = (it, n, each) => { const r = lotRate(it); return r === undefined ? each * n : Math.floor(n * Math.min(each, r) + 1e-9); };
SF.lotMin = it => { const r = lotRate(it); return r === undefined ? 1 : Math.ceil(1 / r - 1e-9); };
SF.lotFor = (it, n, each, gold) => { const r = lotRate(it); if (r === undefined) return each > 0 ? Math.min(n, Math.floor(gold / each)) : n;
  let k = Math.min(n, Math.floor((gold + 1) / Math.min(each, r))); while (k > 0 && SF.lotGold(it, k, each) > gold) k--; return Math.max(0, k); };
SF.lotLine = it => 'Merchants buy these by the lot, at least ' + SF.lotMin(it) + ' at a time.';
/* what a shop pays for one unit, capped (callers apply it after their curve and town factor too) */
SF.capBuyback = (id, each, it) => { const c = it ? SF.capFor(it) : SF.BUYBACK_CAP[id]; return c !== null && c !== undefined && each > c ? c : each; };
SF.npcBuys = id => SF.BUYBACK_CAP[id] !== 0;
/* QA-20 (QA PR #708): the one rule for whether a shop buys this backpack item, read by the Sell tab (offline and online), the
   offline sale (game.js ACT.sell) and the server (economy.ts sellPrice): null when it may be offered, else what the player is told.
   The architect's deed buy-back stays its own path (economy.ts deedBack). */
SF.npcSellRefusal = it => { const d = it && SF.ITEMS[it.id]; if (!d || it.id === 'gold' || !d.trade) return 'Merchants will not buy that.';
  if (it.starter) return 'Merchants do not buy back starter gear.';
  if (it.blessed) return 'Merchants will not buy that. It is blessed.';
  if (it.rhue) return 'Merchants will not buy that. Its colour is worth what another player will give.';
  if (d.playersOnly) return 'Merchants will not buy that. Smiths among the players work it.';   // dragon scales (docs/design/DRAGONS.md)
  if (d.lookDeed) return 'Merchants will not buy that. Another house owner will.';
  if (d.nosell) return 'Merchants will not buy that. Any banker cashes a bank note.';
  if (d.deed) return 'Only the architect buys back a house deed (Oswin Marl, Mynoc).';
  if (!SF.npcBuys(it.id)) return 'Merchants will not buy that.';
  return null; };
/* magic (UOR-7) is loot, never crafted: its premium is outside the cap */
SF.capFor = it => it && (it.magic || it.charm) ? null : SF.BUYBACK_CAP[it.id];
{ const prev = SF.sellPrice; SF.sellPrice = (it, rate) => { const p = prev(it, rate), c = SF.capFor(it); return c !== null && c !== undefined && p > c ? c : p; }; }

/* ---- NPC shops: a transparent safety net (economy doc section 3) ---- */
/* plate armour, chain tunic and leggings, helms beyond the bascinet, and great weapons (two-handed metal, strength 55 or more) come from
   players only; NPCs keep leather, studded, ringmail, the chain coif, the bascinet, shields and the simple weapons */
const KEEP = { chain_coif: 1, bascinet: 1 };
SF.npcPlayerOnly = id => { const d = SF.ITEMS[id]; if (!d || KEEP[id]) return false; if (d.lookDeed) return true;   // owner 2026-12-24: only crafters make them
 
  if (d.fam === 'plate' || d.fam === 'chain' || d.fam === 'helm' || d.fam === 'dragon' || d.fam === 'bone') return true;
  const w = d.wpn && SF.WEAPONS[d.wpn]; return !!(w && w.two && w.mat === 'metal' && (w.str || 0) >= 55 && !SF.WORK_TOOLS[id]); };
SF.npcStock = ids => (ids || []).filter(id => !SF.npcPlayerOnly(id));
/* the item a shop hands over: gear with a quality grade and work tools are Poor and shop-made (origin 'npc'), metal ones iron; a Poor
   work tool has SF.toolMaxFor(id, material, 'low') uses. Everything else is as it always was. */
SF.shopItem = (id, n) => { const d = SF.ITEMS[id];
  const T = SF.TOOL_DEF && SF.TOOL_DEF[id];
  if (T && !d.stack) { const mat = T.kind === 'metal' ? 'iron' : T.kind === 'wood' ? 'pine' : null, mx = SF.toolMaxFor(id, mat, 'low');
    const o = { cond: 100, origin: 'npc', quality: 'low', maxu: mx, uses: mx }; if (mat) o.material = mat; return SF.newItem(id, 1, o); }
  if (SF.EQ.isGear(id) || (SF.WEARABLE(id) && !d.stack)) return SF.EQ.make(id, SF.QUALITY_CATS[d.cat] ? { origin: 'npc', quality: 'low', material: d.prim === 'metal' ? 'iron' : undefined } : { origin: 'npc' });
  return SF.newItem(id, n, d.stack ? null : { cond: 100 }); };
SF.shopPoor = id => { const d = SF.ITEMS[id]; return !!(d && !d.stack && ((SF.TOOL_DEF && SF.TOOL_DEF[id]) || ((SF.EQ.isGear(id) || SF.WEARABLE(id)) && SF.QUALITY_CATS[d.cat]))); };

SF.applyRefPrices();
})(typeof globalThis !== 'undefined' ? globalThis : this);
</script>
