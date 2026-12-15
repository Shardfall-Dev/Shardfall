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
  const T = { VERSION: '1.1.0', FMIN: 0.8, FMAX: 1.25 };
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
  /* ---------- trade goods (the trader's run, owner yes 2026-12-14, docs/design/TOWN_TRADE.md "Trade goods") ----------
     Plain shop goods never pay a hauler (above). A few goods are made for the road: each is sold only in the town that makes it, by
     one keeper there, cheap off a full shelf, and paid well only in the towns that want it, more the farther they are. Every unit sold
     into a town lowers what that town pays for the next one of the same good (its demand, `n`), and the demand recovers by DRAIN
     units a game hour; past DEPTH × (1 - BUY_TOP / want) units the run loses. The home shelf restocks a quarter of its target (10)
     a game hour, and every keeper pays only from its purse (D-03). So a run pays modestly, a flood of one good into one town stops
     paying within one load, and no number of traders can take more than the realm's bound out of it (TRADE.bound below, checked
     by tests/server/unit/towntrade.test.ts and tools/economy/trade_routes.ts). Elsewhere (the home town, a town that does not want
     it, a keeper with no town) a trade good is bought back as any good is, at 40 %: a loss. Item rows and list prices: src/rules.js. */
  T.CARGO = {
    tg_saltfish: { home: 'vespar', role: 'fishmonger', want: { skara: 1.55, mynoc: 1.5, abeerdoom: 1.45, moonglen: 1.3 } },
    tg_ironware: { home: 'mynoc', role: 'smith', want: { moonglen: 1.55, vespar: 1.45, skara: 1.45, abeerdoom: 1.35 } },
    tg_furs: { home: 'skara', role: 'ranger', want: { moonglen: 1.6, vespar: 1.5, mynoc: 1.3, abeerdoom: 1.2 } },
    tg_timber: { home: 'skara', role: 'workshop', want: { moonglen: 1.6, vespar: 1.5, mynoc: 1.35 } },
    tg_herbs: { home: 'moonglen', role: 'reagents', want: { abeerdoom: 1.6, skara: 1.6, mynoc: 1.5, vespar: 1.3 } },
    tg_linen: { home: 'abeerdoom', role: 'outfitter', want: { moonglen: 1.6, vespar: 1.5, mynoc: 1.45, skara: 1.15 } }
  };
  /* BUY: the home keeper's factor on the list price (the market's curve ×0.85..×1.5 on top: 0.55..0.98 of the list). DEPTH, FLOOR,
     DRAIN: a town's demand for one good (pays want × max(FLOOR, 1 - n / DEPTH), n recovering DRAIN units a game hour). WANT_MAX: no
     town pays more than this × the list. */
  T.TRADE = { BUY: 0.65, BUY_LO: 0.65 * 0.85, BUY_TOP: 0.65 * 1.5, DEPTH: 24, FLOOR: 0.25, DRAIN: 2, WANT_MAX: 1.6 };
  T.isCargo = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(T.CARGO, id);
  /* the trade goods a keeper sells: its town makes them and it is that town's keeper of the good */
  T.cargoFor = (town, role) => { const t = T.townOf(town); if (!t) return []; return Object.keys(T.CARGO).filter(id => T.CARGO[id].home === t && T.CARGO[id].role === role); };
  /* what a town pays over the list for a trade good (0: it does not want it, so the plain buy-back) */
  T.want = (town, id) => { if (!T.isCargo(id)) return 0; const t = T.townOf(town), w = t && T.CARGO[id].want[t]; return typeof w === 'number' && w > 0 ? Math.min(T.TRADE.WANT_MAX, w) : 0; };
  const fin = v => typeof v === 'number' && Number.isFinite(v);
  /* a town's demand now: rec { n, t } recovered at DRAIN units a game hour of hourLen seconds since t */
  T.demandNow = (rec, now, hourLen) => { if (!rec || !fin(rec.n) || !(rec.n > 0)) return 0; const h = fin(rec.t) && fin(now) && hourLen > 0 ? Math.max(0, now - rec.t) / hourLen : 0; return Math.max(0, rec.n - T.TRADE.DRAIN * h); };
  /* one unit's pay with n already sold (whole gold, at least 1) */
  T.cargoEach = (price, want, n) => Math.max(1, Math.round((price || 0) * want * Math.max(T.TRADE.FLOOR, 1 - Math.max(0, n) / T.TRADE.DEPTH)));
  /* selling up to qty, unit by unit, each at its own pay, while `gold` (the keeper's purse; undefined: no limit) covers the next one */
  T.cargoQuote = (price, want, n0, qty, gold) => {
    const out = { qty: 0, gold: 0 }; qty = Math.floor(qty); if (!(qty > 0) || !(want > 0)) return out;
    const g = gold === undefined ? Infinity : Math.max(0, +gold || 0);
    while (out.qty < qty) { const p = T.cargoEach(price, want, n0 + out.qty); if (out.gold + p > g) break; out.gold += p; out.qty++; }
    return out;
  };
  /* the demand book { town: { id: { n, t } } }: get, add, save, load */
  T.demandOf = (book, town, id, now, hourLen) => { const t = T.townOf(town), B = book && t && book[t]; return T.demandNow(B && B[id], now, hourLen); };
  T.demandAdd = (book, town, id, q, now, hourLen) => { const t = T.townOf(town); if (!book || !t || !(q > 0)) return; const n = T.demandOf(book, t, id, now, hourLen) + q; (book[t] || (book[t] = {}))[id] = { n: Math.min(1e4, n), t: now }; };
  T.demandSave = (book, now, hourLen) => { const out = {}; for (const t in book || {}) for (const id in book[t] || {}) { if (!T.isCargo(id)) continue; const n = T.demandNow(book[t][id], now, hourLen); if (n > 1e-3) (out[t] || (out[t] = {}))[id] = { n: Math.round(n * 1e3) / 1e3, t: Math.round(now * 10) / 10 }; } return out; };
  T.demandLoad = data => { const out = {}; if (!data || typeof data !== 'object') return out; for (const t in data) { const B = data[t]; if (!B || typeof B !== 'object' || !T.TOWNS[t]) continue;
    for (const id in B) { const r = B[id]; if (T.isCargo(id) && r && fin(r.n) && r.n > 0 && r.n <= 1e4 && fin(r.t)) (out[t] || (out[t] = {}))[id] = { n: r.n, t: r.t }; } } return out; };
  /* the bound (per game hour, in gold) on what all trade runs together can take out of one town's want for one good once its first
     DEPTH has been sold: DRAIN units a game hour, each at most (want - BUY_LO) × list over its cost */
  T.boundPerHour = (price, want) => want > 0 ? T.TRADE.DRAIN * price * Math.max(0, want - T.TRADE.BUY_LO) : 0;
  return T;
});
