/* Shardfall town price gaps (SF_TOWNTRADE, SBX-5, docs/design/TOWN_TRADE.md). Pure, shared by the game (build.sh puts it into
   the page; src/market.js prices offline) and the server (server/src/world/market.ts and economy.ts price online), so a counter
   quotes the same in both.
   Every town has goods it has plenty of and goods it lacks. Vespar lands fish, Mynoc digs and forges ore, Brackenwold fells timber
   and tans hides, Moonglen's mages keep reagents and scrolls, Abeerdoom is the crossroads where most things cost what they cost.
   A town's keepers sell what it has plenty of for less and pay less for it; what it lacks costs more and is paid for better. One
   factor per town and kind of good, the same for buying and selling, multiplied into the living market's own curve (src/world.js
   SIM.mktPrice / SIM.mktSellMul), so a scarce shelf in a town that lacks the good is dear twice over, and never past the curve's top
   (×1.5 of the list price).
   Why no shop-to-shop loop prints gold: a counter never sells below LO × FMIN = 0.85 × 0.8 = 0.68 of the list price, and never pays
   more than SELL_RATE × SELL_HI × FMAX = 0.4 × 1.1 × 1.25 = 0.55 of it for the plain goods shops sell, so buying anywhere and
   selling anywhere always loses (checked for every good and town pair by tests/server/unit/towntrade.test.ts). What hauling pays
   for is what players gather and make themselves: ore from Mynoc's veins, fish from Vespar's water, logs, hides, crafted arms. And
   every keeper pays only out of its purse (D-03 online: 1,000 gold, 150 an hour), so even that is bounded per counter.
   UO in spirit (the old towns' local trades and their vendors' differing prices), our own names. */
(function (root, factory) {
  const T = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = T; else root.SF_TOWNTRADE = T;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const T = { VERSION: '1.0.0', FMIN: 0.8, FMAX: 1.25 };
  /* the kinds of goods, with the words a keeper uses for them */
  T.KINDS = { fish: 'fish', metal: 'ore and metalwork', wood: 'timber, bows and arrows', hide: 'hides and leather', cloth: 'cloth and clothes',
    food: 'food', alchemy: 'reagents and potions', magic: 'scrolls and magic' };
  /* per town: below 1 the town has plenty (cheap to buy, poorly paid), above 1 it lacks it (dear to buy, well paid). A kind not listed is 1.
     Town ids are the game's (skara is Brackenwold; skaraland its fields). A keeper with no town (the Quay, the camps) trades at 1. */
  T.TOWNS = {
    abeerdoom: { fish: 0.95, cloth: 0.9, food: 0.95, metal: 1.05, magic: 1.05 },
    vespar: { fish: 0.8, cloth: 0.9, metal: 1.2, wood: 1.1, hide: 1.1, alchemy: 1.1, magic: 1.15 },
    mynoc: { metal: 0.8, hide: 0.9, fish: 1.2, cloth: 1.1, food: 1.1, alchemy: 1.15, magic: 1.2 },
    skara: { wood: 0.8, hide: 0.9, food: 0.95, metal: 1.15, fish: 1.1, alchemy: 1.05, magic: 1.1 },
    moonglen: { magic: 0.8, alchemy: 0.85, metal: 1.2, fish: 1.15, wood: 1.1, hide: 1.1, food: 1.1 }
  };
  T.ALIAS = { skaraland: 'skara' };
  T.townOf = town => (town && T.ALIAS[town]) || town || null;
  const FISH = { fish: 1, cookedfish: 1, seacod: 1, silverjack: 1, blackeel: 1, crownscale: 1, seasteak: 1, fishstew: 1 };
  const METAL_FAM = { ringmail: 1, chain: 1, plate: 1, helm: 1 };
  const METAL_SHIELD = { metal_shield: 1, kite_shield: 1, heater_shield: 1 };
  const HIDE_FAM = { leather: 1, studded: 1, bone: 1 };
  /* the kind of good: id, its item row (SF.ITEMS[id]) and its weapon row (SF.WEAPONS[id]) if any. null: no town cares (tools,
     jewellery, maps, keys, deeds…) */
  T.kindOf = (id, d, w) => {
    if (!d) return null; const cat = d.cat;
    if (FISH[id]) return 'fish';
    if (cat === 'food') return 'food';
    if (cat === 'ore' || cat === 'metal' || cat === 'fitting' || METAL_FAM[d.fam] || METAL_SHIELD[id]) return 'metal';
    if (cat === 'timber' || cat === 'ammo' || id === 'wooden_shield' || id === 'buckler') return 'wood';
    if (w) return w.mat === 'metal' ? (cat === 'weapon' ? 'metal' : null) : (cat === 'weapon' ? 'wood' : null);   // work tools (hatchet, pickaxe, crook…) stay neutral
    if (cat === 'hide' || HIDE_FAM[d.fam]) return 'hide';
    if (cat === 'cloth' || d.fam === 'cloth' || d.mat === 'cloth') return 'cloth';
    if (cat === 'reagent' || cat === 'potion' || cat === 'alch') return 'alchemy';
    if (cat === 'scroll' && /^scroll\./.test(id)) return 'magic';
    if (cat === 'magic') return 'magic';
    return null;
  };
  /* the factor for a kind in a town (1 when either is unknown), always inside FMIN..FMAX */
  T.mul = (town, kind) => { const P = T.TOWNS[T.townOf(town)]; const f = P && kind && P[kind]; return typeof f === 'number' && f > 0 ? Math.max(T.FMIN, Math.min(T.FMAX, f)) : 1; };
  /* SF-shaped helper: the factor for an item id in a town, reading the item and weapon rows from SF */
  T.mulOf = (SF, town, id) => T.mul(town, T.kindOf(id, SF && SF.ITEMS && SF.ITEMS[id], SF && SF.WEAPONS && SF.WEAPONS[id]));
  /* what the keeper says about the town's trade: "Plenty here: fish. Wanted here: ore and metalwork, scrolls and magic." ('' for a
     town without a profile) */
  T.note = town => {
    const P = T.TOWNS[T.townOf(town)]; if (!P) return '';
    const ks = Object.keys(P), lo = ks.filter(k => P[k] < 1).sort((a, b) => P[a] - P[b]), hi = ks.filter(k => P[k] > 1.05).sort((a, b) => P[b] - P[a]);
    const say = l => l.slice(0, 3).map(k => T.KINDS[k]).join(', ');
    return [lo.length ? 'Plenty here: ' + say(lo) + '.' : '', hi.length ? 'Wanted here: ' + say(hi) + '.' : ''].filter(Boolean).join(' ');
  };
  return T;
});
