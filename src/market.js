/* ================= THE MARKET: SHOP STOCK, PRICES AND PURSES (Living World phase 7, step 4, v0.92; master spec §21) =================
   Shops used to sell anything in any number at one fixed price and buy anything at a fixed rate with bottomless gold. Now every
   shopkeeper has a real stock and a purse (the rules are pure, in src/world.js: SIM.mktTouch, mktPrice, mktBuy, mktSell, …):
     · Buying takes from the shelf; selling adds to it. A keeper only has so many swords: when they are gone they are gone until
       the smith makes more (essentials such as bandages, arrows, reagents, food and the basic tools never run out; below a few
       the keeper sells from emergency stock at the top price).
     · Prices move within bounds around the usual price (×0.85 to ×1.5): scarce goods cost more, a glut less. What a keeper pays
       you follows the same curve, and only out of the purse: sell a shop forty hides and it runs out of gold and wants no more.
     · Restocking takes time (a quarter of the target per game hour) and, for goods made from a raw material, the town's own
       stores: the ore Mynoc's crews dig, haul and forge (its smith works from the forge's output), the logs of Brackenwold and
       Mynoc's woodcutters, Vespar's fish. A town whose miners are dead or idle soon runs short of metal goods.
     · The travelling merchant's cargo restocks the shops of the town he reaches; cargo lost to raiders never arrives.
     · The NPC adventurers buy their supplies from these shelves at these prices and sell their loot into them.
     · A shop is a store, not something its keeper carries (SF-QA-003, UO's vendors in spirit): a keeper who dies drops what he wore
       and a purse on his body, while the shelves and the shop's purse stay in the shop. While he is dead the counter is closed (nobody
       buys, sells or is quoted there), but the shop keeps restocking from the town's stores and can take the merchant's cargo that no
       living keeper deals in; the same keeper comes back to the same shop (src/npcdeath.js).
     · Towns differ (SBX-5, shared/towntrade.js): each town sells what it has plenty of for less and pays less for it, and pays
       better for what it lacks (Vespar's fish, Mynoc's metal, Brackenwold's timber, Moonglen's scrolls), so hauling goods pays.
   Saved as rows in the save's life.mkt (additive: an older save starts with every shop full; an older build ignores the rows).
   ?mkt=off brings back the fixed prices and endless shelves. */

const MKT = { on: !/[?&#]mkt=off\b/.test(location.search + location.hash), cfg: SIM.MKT_CFG, shops: {}, keepers: null, at: 0, defs: {},
  stats: { bought: 0, sold: 0, soldOut: 0, broke: 0, delivered: 0, advBought: 0, advSold: 0, extGold: 0, made: 0, used: {} } };
const MKT_ORE = /^(ringmail|chain|plate|bascinet|open_helm|closed_helm|metal_shield|kite_shield|ironbar|hammer|tongs|pickaxe|repairkit)/;
const MKT_WOOD = /^(pine|arrow|bolt|wooden_shield|buckler|shortbow|crossbow|heavycrossbow|strap)/;
/* what a good is made from: the town's stores key it consumes (Mynoc's smith works from the forge's output) */
function mktInputOf(id, town) {
  const w = SF.WEAPONS && SF.WEAPONS[id]; let k = null;
  if (id === 'fish' || id === 'cookedfish') k = 'fish'; else if (w) k = w.ammo || w.mat !== 'metal' ? 'pine' : 'ore'; else if (MKT_ORE.test(id)) k = 'ore'; else if (MKT_WOOD.test(id)) k = 'pine';
  if (!k) return null; const S = LIFE.stock && LIFE.stock[town]; if (!S) return null;
  if (k === 'ore' && town === 'mynoc' && typeof MYP !== 'undefined' && MYP.on) { if (S.forge === undefined) S.forge = 0; return 'forge'; }
  return S[k] !== undefined ? k : null;   // a town without that trade in its ledger is supplied from afar
}
const mktTownOf = n => n.town || (n.life && n.life.town) || 'quay';
/* SBX-5 town price gaps (shared/towntrade.js): the town's factor for a good; 1 with ?mkt=off or ?gaps=off */
const MKT_GAPS = !/[?&#]gaps=off\b/.test(location.search + location.hash);
const mktTownMul = (town, id) => MKT_GAPS && typeof SF_TOWNTRADE !== 'undefined' ? SF_TOWNTRADE.mulOf(SF, town, id) : 1;
/* what the keeper says about the town's trade (the shop panel) */
const mktTradeNote = n => MKT.on && MKT_GAPS && typeof SF_TOWNTRADE !== 'undefined' ? SF_TOWNTRADE.note(mktTownOf(n)) : '';
const mktKey = n => n.actorId || ('npc:' + n.id);
/* trade goods (shared/towntrade.js CARGO, docs/design/TOWN_TRADE.md): the ones this keeper sells (made in its town, its role), what a
   town wants them for, and each town's demand for them (MKT.demand, saved as life.mktd: a town paid for a flood pays less until it
   recovers). Bought at the home keeper's shelf like any good, at the curve × TRADE.BUY; sold anywhere, at the town's want × its
   demand where it is wanted, else the plain buy-back. */
const MKT_TT = typeof SF_TOWNTRADE !== 'undefined' ? SF_TOWNTRADE : null;
const mktCargoIds = n => MKT_TT ? MKT_TT.cargoFor(mktTownOf(n), n.role).filter(id => SF.ITEMS[id] && SF.PRICES[id] > 0) : [];
const mktShopIds = n => (SHOPS[n.role] || []).concat(mktCargoIds(n));
const mktHourLen = () => WS ? WS.clock.secondsPerHour() : 300;
const mktWant = (n, id) => MKT.on && MKT_TT ? MKT_TT.want(mktTownOf(n), id) : 0;
MKT.demand = {};
/* the shop's item rows (cached per keeper): { id, price, stack, input, ess } */
function mktDefs(n) {
  const k = mktKey(n); let d = MKT.defs[k]; if (d) return d; const town = mktTownOf(n), reg = SF.MAGERY && SF.MAGERY.REAGENTS || {};
  d = MKT.defs[k] = (SHOPS[n.role] || []).filter(id => SF.ITEMS[id] && SF.PRICES[id] > 0).map(id => ({ id, price: SF.PRICES[id], stack: !!SF.ITEMS[id].stack, input: mktInputOf(id, town), ess: SIM.mktEssential(id, !!reg[id]), tf: mktTownMul(town, id) }))
    .concat(mktCargoIds(n).map(id => ({ id, price: SF.PRICES[id], stack: !!SF.ITEMS[id].stack, input: null, ess: false, tf: MKT_TT.TRADE.BUY })));   // the home keeper's trade goods
  return d;
}
const mktDef = (n, id) => mktDefs(n).find(d => d.id === id) || null;
/* a keeper's shop brought up to now (created full the first time) */
function mktShop(n) {
  const k = mktKey(n); let s = MKT.shops[k]; if (!s) s = MKT.shops[k] = SIM.newShop(mktDefs(n), MKT.cfg);
  const town = mktTownOf(n), r = SIM.mktTouch(s, mktDefs(n), GT, WS ? WS.clock.secondsPerHour() : 300, LIFE.stock && LIFE.stock[town], MKT.cfg);
  if (r.made) MKT.stats.made += r.made; for (const i in r.used) MKT.stats.used[i] = (MKT.stats.used[i] || 0) + r.used[i];
  return s;
}
/* every shopkeeper, by town (found once). The dead are out of `ents` but their shops are not closed for good (SF-QA-003: a keeper who
   was dead when this list was first made, for instance at a reload, used to drop out of the town's market for the whole session) */
const mktOpen = n => !n.gone && !n.npcDead;   // the counter is open: the keeper is alive and here
function mktKeepers() { if (MKT.keepers) return MKT.keepers; MKT.keepers = {}; const dead = typeof NPCD !== 'undefined' ? NPCD.dead : [];
  for (const n of ents.concat(dead)) if (n.kind === 'npc' && SHOPS[n.role] && (!n.gone || n.npcDead) && !n.adv) { const t = mktTownOf(n), K = MKT.keepers[t] || (MKT.keepers[t] = []); if (!K.includes(n)) K.push(n); }
  return MKT.keepers; }
/* every 20 s every shop catches up, so the town's stores are drawn on as goods are made even with nobody shopping */
function mktTick() { if (!MKT.on || GT < MKT.at) return; MKT.at = GT + 20; const K = mktKeepers(); for (const t in K) for (const n of K[t]) mktShop(n); }

/* ---------- the shop panel and counter (src/game.js) ---------- */
function mktPriceOf(n, id) { if (!MKT.on) return SF.PRICES[id]; const d = mktDef(n, id); return d ? SIM.mktPrice(mktShop(n), d, MKT.cfg) : SF.PRICES[id]; }
/* the label beside the price: how many are left (only when few), or sold out */
function mktLeft(n, id) { if (!MKT.on) return ''; const d = mktDef(n, id); if (!d) return ''; const have = SIM.mktHave(mktShop(n), d, MKT.cfg), tg = SIM.mktTarget(d.price, d.stack);
  if (have <= 0) return 'sold out'; if (d.ess && have <= (d.stack ? MKT.cfg.minStack : MKT.cfg.min)) return 'last stock'; return have <= Math.max(2, tg * .34) ? have + ' left' : ''; }
/* buying: { ok, cost, reason } (does not move items: the caller does that only when ok, and calls mktBuyUndo if the pack refuses) */
function mktBuy(n, id, qty, gold) {
  if (!MKT.on) { const cost = SF.PRICES[id] * qty; return gold < cost ? { ok: false, reason: 'Not enough gold.' } : { ok: true, cost }; }
  const d = mktDef(n, id); if (!d) return { ok: false, reason: 'That is not for sale here.' };
  const s = mktShop(n), snap = { n: s.s[id], g: s.g }, r = SIM.mktBuy(s, d, qty, gold, MKT.cfg);
  if (!r.ok) { if (r.reason === 'sold out' || /left/.test(r.reason)) MKT.stats.soldOut++; return { ok: false, reason: r.reason === 'not enough gold' ? 'Not enough gold.' : r.reason === 'sold out' ? 'Sold out. Come back later.' : 'There ' + (r.have === 1 ? 'is' : 'are') + ' only ' + r.have + ' left.' }; }
  MKT.stats.bought += qty; return { ok: true, cost: r.cost, undo: () => { s.s[id] = snap.n; s.g = snap.g; MKT.stats.bought -= qty; } };
}
/* what the keeper pays for one of it (the usual buy-back rate × the town's factor × the market's curve). SBX-5: the town's factor
   goes into the rate, before SF.sellPrice rounds, so cheap raw goods (ore, fish, logs) still show the gap */
function mktSellPrice(n, it) { const w = mktWant(n, it.id); if (w) return MKT_TT.cargoEach(SF.PRICES[it.id], w, MKT_TT.demandOf(MKT.demand, mktTownOf(n), it.id, GT, mktHourLen()));   // a trade good where it is wanted
  const base = SF.sellPrice(it, mypSellRate(n.role, it.id) * (MKT.on ? mktTownMul(mktTownOf(n), it.id) : 1)); if (!MKT.on) return base; const d = mktDef(n, it.id); if (!d) return base;
  return SF.capBuyback(it.id, Math.max(1, Math.floor(base * SIM.mktSellMul(mktShop(n), d, MKT.cfg))), it); }   // CRAFT-16a: never over the buy-back cap (src/pricing.js)
/* selling: how many the keeper takes (its purse limits it) */
function mktSell(n, it, qty) {
  const w = mktWant(n, it.id);
  if (w) { const s = mktShop(n), town = mktTownOf(n), q = MKT_TT.cargoQuote(SF.PRICES[it.id], w, MKT_TT.demandOf(MKT.demand, town, it.id, GT, mktHourLen()), qty, s.g);   // each unit lowers the next one's pay; the purse pays
    if (q.qty < 1) { MKT.stats.broke++; return { ok: false, reason: 'I cannot afford that. Come back when I have sold some.' }; }
    s.g = Math.max(0, s.g - q.gold); MKT_TT.demandAdd(MKT.demand, town, it.id, q.qty, GT, mktHourLen()); MKT.stats.sold += q.qty; MKT.stats.cargo = (MKT.stats.cargo || 0) + q.qty;
    return { ok: true, qty: q.qty, gold: q.gold, short: q.qty < qty }; }
  const each = mktSellPrice(n, it); if (SF.lotGold(it, qty, each) < 1) return { ok: false, reason: SF.lotLine(it) };   // GP-01: under a coin each, by the lot (src/pricing.js)
  if (!MKT.on) return { ok: true, qty, gold: SF.lotGold(it, qty, each) };
  if (SF.LOT_RATE[it.id] !== undefined && !(it.magic || it.charm)) { const s = mktShop(n), d = mktDef(n, it.id), k = SF.lotFor(it, qty, each, Math.floor(s.g || 0)), g = SF.lotGold(it, k, each);
    if (k < 1 || g < 1) { MKT.stats.broke++; return { ok: false, reason: 'I cannot afford that. Come back when I have sold some.' }; }
    s.g = Math.max(0, (s.g || 0) - g); if (d) s.s[it.id] = (s.s[it.id] ?? SIM.mktTarget(d.price, d.stack)) + k;   // as SIM.mktSell: onto the shelf of a keeper who sells it
    MKT.stats.sold += k; return { ok: true, qty: k, gold: g, short: k < qty }; }
  const s = mktShop(n), d = mktDef(n, it.id) || { id: it.id, price: SF.PRICES[it.id] || 1, stack: !!SF.ITEMS[it.id].stack, untracked: true };
  const st = d.untracked ? s.s[it.id] : undefined, r = SIM.mktSell(s, d, qty, each, MKT.cfg); if (d.untracked) { if (st === undefined) delete s.s[it.id]; else s.s[it.id] = st; }   // only what the keeper sells is tracked
  if (!r.ok) { MKT.stats.broke++; return { ok: false, reason: 'I cannot afford that. Come back when I have sold some.' }; }
  MKT.stats.sold += r.qty; return { ok: true, qty: r.qty, gold: r.gold, short: r.qty < qty };
}
function mktPurse(n) { return MKT.on ? Math.floor(mktShop(n).g) : null; }

/* ---------- the town as one market (the adventurers, the merchant) ---------- */
/* the keeper in town with the best price for id (null if nobody there sells it) */
function mktSeller(town, id) { let best = null, bp = Infinity; for (const n of (mktKeepers()[town] || [])) { if (!mktOpen(n)) continue; const d = mktDef(n, id); if (!d) continue; const s = mktShop(n); if (SIM.mktHave(s, d, MKT.cfg) <= 0) continue; const p = SIM.mktPrice(s, d, MKT.cfg); if (p < bp) { bp = p; best = n; } } return best; }
/* today's prices in a town, for SIM.advShopping (what nobody there sells keeps the usual price) */
function mktTownPrices(town) { if (!MKT.on) return SF.PRICES; const out = Object.create(SF.PRICES); for (const n of (mktKeepers()[town] || [])) if (mktOpen(n)) for (const d of mktDefs(n)) { const s = mktShop(n); if (SIM.mktHave(s, d, MKT.cfg) <= 0) continue; const p = SIM.mktPrice(s, d, MKT.cfg); if (!(out.hasOwnProperty(d.id)) || p < out[d.id]) out[d.id] = p; } return out; }
/* an adventurer buys up to qty of id in town with at most `gold` (SF-QA-002). Returns null when the town's market does not deal in
   it (?mkt=off, or no keeper in town stocks it): the adventurer buys it the old flat way, from outside the town (a documented
   external source). Otherwise { qty, cost }: what it really got and really paid, cheapest living keeper first, each keeper at most
   once per order, each unit at its own price, never more than the shelves (and an essential's emergency stock) hold or the gold
   covers. qty may be short or 0: the adventurer goes without and tries again later; nothing is made up. Dead or departed keepers
   sell nothing. */
function mktAdvPurchase(town, id, qty, gold) {
  if (!MKT.on) return null; const ks = (mktKeepers()[town] || []).filter(n => mktDef(n, id)); if (!ks.length) return null;
  const out = { qty: 0, cost: 0 }, tried = new Set(); let left = gold === undefined ? Infinity : Math.max(0, gold);
  while (out.qty < qty) {
    let best = null, bp = Infinity; for (const n of ks) { if (tried.has(n) || !mktOpen(n)) continue; const s = mktShop(n), d = mktDef(n, id); if (SIM.mktHave(s, d, MKT.cfg) <= 0) continue; const p = SIM.mktPrice(s, d, MKT.cfg); if (p < bp) { bp = p; best = n; } }
    if (!best || bp > left) break; tried.add(best);
    const r = SIM.mktBuyUpTo(mktShop(best), mktDef(best, id), qty - out.qty, left, MKT.cfg); out.qty += r.qty; out.cost += r.cost; left -= r.cost; MKT.stats.advBought += r.qty; if (r.emergency) MKT.stats.emergency = (MKT.stats.emergency || 0) + r.emergency;
  }
  if (out.qty < qty) MKT.stats.advShort = (MKT.stats.advShort || 0) + (qty - out.qty);
  return out;
}
/* an adventurer sells loot in town: to a keeper who deals in it (gold from the purse), else at half price to the general market */
function mktAdvSell(town, it) {
  const half = Math.floor((SF.PRICES[it.id] || 0) * it.qty * .5); if (!MKT.on) return half;
  // stats.extGold: gold that comes from outside the town (the open-market fallback), apart from what keepers pay out of their purses
  for (const n of (mktKeepers()[town] || [])) { if (!mktOpen(n) || !mktDef(n, it.id)) continue; const r = mktSell(n, it, it.qty); if (r.ok) { MKT.stats.advSold += r.qty; const ext = Math.floor((SF.PRICES[it.id] || 0) * (it.qty - r.qty) * .25); MKT.stats.extGold += ext; return r.gold + ext; } }
  MKT.stats.extGold += half; return half;
}
/* the merchant arrives: his cargo goes onto the shelves of the town's keepers who sell those goods. SF-QA-003: living keepers first,
   and what one shelf has no room for goes to the next keeper who deals in it; a keeper who is dead keeps his shop (it is the same
   shop when he comes back, src/npcdeath.js), so when nobody living deals in a good it is stored on his shelves, to sell on his return */
function mktDeliver(town, cargo) {
  if (!MKT.on || !cargo) return 0; let n = 0; const ks = mktKeepers()[town] || [], order = ks.filter(mktOpen).concat(ks.filter(k => !mktOpen(k)));
  for (const it of cargo) { let left = Math.max(0, it.qty | 0); for (const k of order) { if (!left) break; const d = mktDef(k, it.id); if (!d) continue; const q = SIM.mktDeliver(mktShop(k), d, left); n += q; left -= q; } }
  MKT.stats.delivered += n; return n;
}

/* ---------- save ---------- */
function mktSave() { if (!MKT.on) return undefined; for (const t in mktKeepers()) for (const n of MKT.keepers[t]) mktShop(n); return SIM.mktRows(MKT.shops, id => !!SF.ITEMS[id]); }
/* the towns' demand for trade goods (life.mktd, additive: an older save has none, so every town starts wanting) */
function mktDemandSave() { return MKT_TT ? MKT_TT.demandSave(MKT.demand, GT, mktHourLen()) : undefined; }
function mktDemandLoad(d) { MKT.demand = MKT_TT ? MKT_TT.demandLoad(d) : {}; }
function mktLoad(rows) { MKT.shops = {}; MKT.defs = {}; MKT.keepers = null; if (!rows) return; const r = SIM.mktLoad(rows, id => !!SF.ITEMS[id], MKT.cfg); MKT.shops = r.shops; MKT.dropped = r.dropped; }

function mktDev() {
  if (!MKT.on) return 'market: off (fixed prices)'; const S = MKT.stats, K = mktKeepers(); let low = 0, n = 0; for (const t in K) for (const k of K[t]) { const s = MKT.shops[mktKey(k)]; if (!s) continue; n++; for (const d of mktDefs(k)) if (!d.ess && SIM.mktHave(s, d, MKT.cfg) <= 0) low++; }
  return `market: ${n} shops · bought ${S.bought}, sold ${S.sold} (sold out ${S.soldOut}, purse empty ${S.broke}) · adventurers bought ${S.advBought}, sold ${S.advSold} · cargo delivered ${S.delivered} · made ${Math.round(S.made)} from ${Object.entries(S.used).map(([k, v]) => v + ' ' + k).join('/') || 'nothing'} · goods sold out now ${low}`;
}
