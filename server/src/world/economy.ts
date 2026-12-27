/* Server Economy v1 — banks and shops online, on the server.
   The counters are the offline game's own bankers and shopkeepers, at the posts they keep (server/data/economy.json, exported
   from the build by tools/export-world.py): each is a body in the interest grid (actor.enter kind 'npc'), standing still. A
   character within reach (game.js atCounter: 4 tiles) asks the server to open one; every purchase, sale, deposit and
   withdrawal is then the game's own counter rule (game.js ACT.buy / sell / dep / depgold / depeq / wd) run on the server with
   the shared rules (src/rules.js SF.addItem, SF.removeQty, SF.transfer, SF.count; src/equipment.js SF.EQ.make, unequipItem,
   capFor) and the build's price list:
     · buy: only what this kind of shop sells (SHOPS), a whole quantity (SF.validQty), one at a time for anything that does not
       stack; the price is SF.PRICES × quantity, paid from the gold in the backpack; the goods must fit the carrying capacity;
     · sell: anything tradeable in the backpack except gold and starter gear, at 40 % of its price (a worn work tool by its uses
       left; gear with the owner's capped premium for material and quality, reduced by wear: SF.GEAR_SELL, MP-06-01), at least
       1 gold each; any shop buys, but only as many as its purse pays for (owner decision D-03: server/src/world/purses.ts);
     · bank: one account at every bank (game.js "one account at every bank"): deposit a backpack item, all gold or a worn piece;
       withdraw within the carrying capacity. The bank is kept and saved by the server (Server Items v1).
   Since Server Trainers v1 the townsfolk who teach keep their posts too ('trainer' posts: Master Vey, the healers, the mage, the
   stablehand…), and every teacher, shopkeepers among them, gives lessons by game.js ACT.train on the shared rules:
     · train: only a skill this keeper's role teaches (SK.TRAINERS), up to SK.TRAIN_CAP (33.0) at SK.TRAIN_PRICE gold per tenth,
       to the value the player chose (upTo, paid in full or refused) or, without one, as far as the purse goes, never past the 700 cap, never a skill on Hold or Lower, and never without its
       required skills (SK.trainQuote / SK.train). Online characters have no free lessons (new characters start with none).
   Gold is an item like any other (id 'gold', a server id, saved rows): buying removes units, selling adds a new stack. Nothing
   here trusts the client for a price, a quantity it does not hold, a keeper it is not beside or an item it does not own.
   Pure: no I/O, no timers. */
import BN = require('../../../shared/banner');
import TT = require('../../../shared/towntrade');   // trade goods: a home keeper sells them, the towns that want them pay by demand
import fs = require('node:fs');
import path = require('node:path');
import { PURSES, type Purse } from './purses';
import type { Market } from './market';   // MP-04-01: the living market (shelves, prices that follow them, restock)
import HS = require('../../../shared/housing');   // MP-08h-02: the deeds' plans and prices
import { SHIPWRIGHT } from './ships';   // UOR-6 step 2: Bram Keelson's counter (kind 'ship'), the server's own post

/* kind 'quest' (MP-05-10b): a guild officer who only gives work (the Quay's Dena and Mara, server/src/world/quests.ts) */
export interface Post { key: string; role: string; kind: 'bank' | 'shop' | 'trainer' | 'quest' | 'ship' | 'boat' | 'vendor' | 'talk'; name: string; x: number; y: number; town: string | null; route?: string }   // PL-09-01: 'talk', someone of Abeerdoom's court or crown offices who only talks   // UOR-1e: 'boat', a captain or ferry crew on route (voyages.ts)
export interface EconomyData { world: string; posts: Post[]; shops: Record<string, string[]>; prices: Record<string, number>; trainers: Record<string, string[]>; reach: number }
export interface Keeper { kind: 'npc'; nid: number; realmId: string; s: { x: number; y: number; sect: number }; speed: number; changed: boolean; cell: number; slot: number; post: Post }

export const ECONOMY = { sellRate: .4, maxBuy: 100 };
/* the keeper's words when the purse is short (the offline game's, src/market.js mktSell and game.js ACT.sell) */
export const SHORT_PURSE = 'I cannot afford that. Come back when I have sold some.', PART_PURSE = 'That is all I can pay for today.';

export function loadEconomy(repoRoot: string, worldHash?: string): EconomyData {
  const m = JSON.parse(fs.readFileSync(path.join(repoRoot, 'server', 'data', 'economy.json'), 'utf8'));
  if (worldHash && m.world !== worldHash) throw new Error(`economy.json was exported for world ${m.world}, the terrain is ${worldHash} — run python3 tools/export-world.py`);
  if (!Array.isArray(m.posts) || !m.shops || !m.prices) throw new Error('server/data/economy.json is malformed — run python3 tools/export-world.py');
  const posts: Post[] = m.posts.some((p: Post) => p.key === SHIPWRIGHT.key) ? m.posts : m.posts.concat([Object.assign({}, SHIPWRIGHT)]);   // UOR-6: the shipwright keeps his yard online too
  return { world: m.world, posts, shops: m.shops, prices: m.prices, trainers: m.trainers || {}, reach: m.reach || 4 };
}

const cap1 = (r: any) => { const m = String(r && r.reason || 'not possible'); return m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.'); };
const isGearLike = (SF: any, id: string) => SF.EQ.isGear(id) || (SF.WEARABLE(id) && !SF.ITEMS[id].stack);

/* what a keeper offers: a shop's stock with prices (and whether it stacks), or nothing for a bank. With the living market (MP-04-01)
   today's price of the next unit, how many are on the shelf, and the label beside it ('3 left', 'sold out') */
export function stockOf(SF: any, eco: EconomyData, post: Post, market?: Market | null) {
  if (post.kind !== 'shop') return [];
  if (post.role === ARCHITECT) {   // MP-08h-02: the deeds at their plan's price, never off a shelf; the rest (the surveyor's rod) as any shop
    const rest = market ? (market.view(post) as any[]).filter(r => !SF.ITEMS[r.itemDef] || !SF.ITEMS[r.itemDef].deed)
      : (eco.shops[post.role] || []).filter(id => SF.ITEMS[id] && !SF.ITEMS[id].deed && eco.prices[id] !== undefined).map(id => ({ itemDef: id, price: eco.prices[id], stack: !!SF.ITEMS[id].stack }));
    return deedStock(SF).concat(rest);
  }
  if (market) return market.view(post);
  return (eco.shops[post.role] || []).filter(id => SF.ITEMS[id] && eco.prices[id] !== undefined).map(id => ({ itemDef: id, price: eco.prices[id], stack: !!SF.ITEMS[id].stack }));
}
/* what a shop pays for one unit of an item, or null if it buys none (game.js ACT.sell) */
/* mul (MP-04-01): the market's curve for a good this keeper sells (src/market.js mktSellPrice: a glut pays less, a shortage more) */
/* tf (SBX-5, shared/towntrade.js): the keeper's town's factor for this good, in the rate itself before SF.sellPrice rounds (as the
   offline src/market.js mktSellPrice), so cheap raw goods still show the gap */
export function sellPrice(SF: any, eco: EconomyData, it: any, mul = 1, tf = 1): number | null {
  const d = SF.ITEMS[it.id]; if (SF.npcSellRefusal(it)) return null;   // QA-20: the one rule (src/pricing.js) the Sell tab and the offline sale read   // CRAFT-16a: a good worth under a coin to make is not bought   // nosell: a bank note (UOR-1a) is cashed at a bank, never sold; MP-08h-02: no shop buys a house deed (the architect's buy-back is MP-08h-06)
  /* MP-06-01: SF.sellPrice is the game's own buy-back: 40 % of the price (a work tool by its uses left), and for gear the owner's
     modest premium for material and quality (SF.GEAR_SELL, at most ×2) reduced by wear (src/equipment.js). The server's price
     list is the build's (tested), so the rule reads SF.PRICES. */
  void eco; const base = SF.sellPrice(it, ECONOMY.sellRate * (tf > 0 ? tf : 1));
  return SF.capBuyback(it.id, mul === 1 ? base : Math.max(1, Math.floor(base * mul)), it);   // CRAFT-16a: never over the good's buy-back cap, after the curve
}
/* the sale prices of everything in the backpack a shop would buy, by server id */
export function offersFor(SF: any, eco: EconomyData, ch: any, mul?: (id: string) => number, post?: Post, tf?: (id: string) => number, cargo?: (id: string) => number | null): Record<string, number> {
  const o: Record<string, number> = {}; for (const it of ch.pack.items) { const p = (post && deedBack(SF, post, it)) ?? (cargo && !it.starter && SF.ITEMS[it.id] && SF.ITEMS[it.id].trade ? cargo(it.id) : null) ?? sellPrice(SF, eco, it, mul && it.id !== 'gold' ? mul(it.id) : 1, tf && it.id !== 'gold' ? tf(it.id) : 1); if (p !== null && typeof it.sid === 'string') o[it.sid] = p; } return o;
}
/* MP-08h-06 (docs/design/HOUSING.md section 8): the architect buys a house deed back at HS.BUYBACK_RATE of its plan's price. Deeds are
   sold outside the keeper's purse and the market (deedStock), so they are bought back outside them too: the other 30 % stays a sink.
   null: not a deed this post buys. */
export function deedBack(SF: any, post: Post, it: any): number | null {
  if (!post || post.role !== ARCHITECT || !it || it.qty !== 1 || it.starter) return null;
  const pid = HS.planOfDeed(it.id); if (!pid || !SF.ITEMS[it.id]) return null;
  return HS.buyBack(pid);
}

/* coins: the gold a deposit put into the bank box (BK1 counts a deposit of gold only) */
export type Result = { ok: true; note?: string; gold?: number; tax?: number; skill?: string; from?: number; to?: number; full?: boolean; coins?: number } | { ok: false; reason: string };

/* what a keeper teaches: the skills of its role (SK.TRAINERS, the rules module's own table), or none */
export function teaches(SF: any, post: Post): string[] { return (SF.SK.TRAINERS[post.role] || []).slice(); }
/* the lessons this character could take from this keeper now (game.js trainerRows): per skill, the lesson or why not */
export function lessonsFor(SF: any, post: Post, ch: any) {
  const gold = SF.count(ch.pack, 'gold');
  return teaches(SF, post).map(k => { const q = SF.SK.trainQuote(ch, k, gold, false), v = ch.skills[k] ? ch.skills[k].v : 0;
    return q.ok ? { skill: k, value: v, to: q.to, price: q.price } : { skill: k, value: v, reason: q.reason }; });
}
/* Gold sinks (2026-12-12, docs/design/GOLD_SINKS.md): a paid repair at a keeper who works the piece's craft (SF.NPC_REPAIR, the
   offline Repair tab, src/mynoc-people.js mypRepair): the price from the backpack, all or nothing, then SF.repair at the keeper's skill
   with the server's stream. The price goes into the keeper's purse up to its cap, like a purchase (D-03); the rest leaves the world. */
export function repairAt(SF: any, ch: any, post: Post, it: any, rng: () => number, purse?: { g: number }): Result {
  if (post.kind !== 'shop' || !SF.NPC_REPAIR.roles[post.role]) return { ok: false, reason: 'This keeper mends nothing.' };
  if (!it) return { ok: false, reason: 'That item is not with you.' };
  if (!SF.npcRepairs(post.role, it)) return { ok: false, reason: 'That is not my trade.' };
  const plan = SF.repairPlan(it); if (!plan.ok) return { ok: false, reason: 'It is ' + plan.reason + '.' };
  const cost = SF.npcRepairCost(it); if (SF.count(ch.pack, 'gold') < cost) return { ok: false, reason: `That repair costs ${cost} gold.` };
  const r = SF.repair(it, { skill: SF.NPC_REPAIR.skill, rng }); if (!r.ok) return { ok: false, reason: r.reason };
  SF.removeQty(ch.pack, 'gold', cost); if (purse) purse.g = Math.min(PURSES.cap, purse.g + cost);
  return { ok: true, gold: -cost, note: `Mended to ${r.maxc}/${r.maxc} for ${cost} gold.` + (r.lost ? ` The maximum drops by ${r.lost}.` : '') };
}
/* one lesson (game.js ACT.train): to upTo (tenths) when the player chose one, all or nothing; else as far as this purse goes; the gold is taken in the same step */
export function train(SF: any, ch: any, post: Post, k: string, upTo?: number): Result {
  if (!teaches(SF, post).includes(k)) return { ok: false, reason: 'Speak to a teacher of that skill.' };
  const gold = SF.count(ch.pack, 'gold'), q = SF.SK.trainQuote(ch, k, gold, false, upTo); if (!q.ok) return { ok: false, reason: q.reason };
  if (!q.price || q.price > gold || !SF.removeQty(ch.pack, 'gold', q.price)) return { ok: false, reason: 'You cannot afford even a short lesson.' };
  const from = ch.skills[k].v; ch.skills[k].v += q.tenths;
  return { ok: true, gold: -q.price, skill: k, from, to: ch.skills[k].v, full: !!q.full };
}

/* buy n of an item from this shop (game.js ACT.buy, with the counter checks of atCounter / COUNTER_ACT) */
/* MP-04-01: with the living market, off the shelf at its prices (each unit its own, SIM.mktBuy), refused past the shelf */
/* BW-07: tax, a held town's tax in percent (shared/banner.js taxOn) and canFund(g), whether the holder's treasury pays a discount of g:
   the buyer pays the price plus the tax (r.tax: what goes into the treasury, negative what came out of it); the purse takes only what
   the buyer paid of the shop's own price */
export function buy(SF: any, eco: EconomyData, ch: any, post: Post, id: string, n: number, purse?: Purse, market?: Market | null, tax?: { pct: number; canFund: (g: number) => boolean }): Result {
  if (post.kind !== 'shop') return { ok: false, reason: 'This keeper sells nothing.' };
  if (!((eco.shops[post.role] || []).includes(id) || TT.cargoFor(post.town, post.role).includes(id)) || !SF.ITEMS[id] || eco.prices[id] === undefined || SF.npcPlayerOnly(id)) return { ok: false, reason: 'That is not for sale here.' };   // a trade good only at its home keeper; CRAFT-16a: never a player-only good
  if (!SF.validQty(n) || n > ECONOMY.maxBuy) return { ok: false, reason: 'That is not for sale here.' };
  const gear = isGearLike(SF, id); if ((gear || !SF.ITEMS[id].stack) && n !== 1) return { ok: false, reason: 'Buy that one at a time.' };
  const gold = SF.count(ch.pack, 'gold'), m = market ? market.buy(post, id, n, gold) : null;
  if (m && !m.ok) return { ok: false, reason: m.reason };
  const base = m ? m.cost : eco.prices[id] * n, undo = () => { if (m && m.ok) m.undo(); };
  let t = tax && tax.pct ? BN.taxOn(base, tax.pct) : 0; if (t < 0 && !tax!.canFund(-t)) t = 0;
  const price = base + t;
  if (gold < price) { undo(); return { ok: false, reason: 'Not enough gold.' }; }
  const it = SF.shopItem(id, n);   // CRAFT-16a (src/pricing.js): shop gear and work tools are Poor and shop-made, as offline
  /* GP-02 (gameplay audit 2026-12-17): pay first, then check the pack as it will really be (the coins weigh too), as the game's
     ACT.buy does; both happen or neither does: on a refusal the coins and the pack's order are put back exactly as they were */
  const pk = ch.pack, order = pk.items.slice(), coins = order.filter((i: any) => i.id === 'gold').map((i: any) => [i, i.qty] as [any, number]);
  const restore = () => { for (const [i, q] of coins) i.qty = q; pk.items.length = 0; pk.items.push(...order); pk.ver++; };
  if (!SF.removeQty(pk, 'gold', price)) { undo(); return { ok: false, reason: 'Not enough gold.' }; }   // cannot happen after the count
  const r = SF.addItem(pk, it, SF.EQ.capFor(ch)); if (!r.ok) { restore(); undo(); return { ok: false, reason: cap1(r) }; }   // the shelf keeps what the pack refused
  if (purse) purse.g = Math.min(PURSES.cap, purse.g + Math.min(base, price));   // D-03: the price goes into the keeper's purse, up to its cap (the rest leaves the economy); BW-07: never the tax
  return t ? { ok: true, gold: -price, tax: t } : { ok: true, gold: -price };
}
/* ---------- MP-08h-02: the architect's deeds (docs/design/HOUSING.md section 3, docs/server/HOUSING.md) ----------
   An architect is a shop counter (the build's 'architect' role: Oswin Marl of Beam & Measure in Mynoc). Its deeds are sold at the plan's
   price from shared/housing.js, one at a time, outside the living market (no shelf, no curve) and outside the keeper's purse: the
   whole price leaves the economy (journal category 'housing', owner decision H-5). Anything else it sells (the surveyor's rod) is an
   ordinary purchase. */
export const ARCHITECT = 'architect';
export function deedStock(SF: any) {
  const out: { itemDef: string; price: number; stack: boolean }[] = [];
  for (const pid of Object.keys(HS.PLANS)) { const p = HS.PLANS[pid], id = HS.deedId(pid); if (!p.later && SF.ITEMS[id]) out.push({ itemDef: id, price: p.price, stack: false }); }
  if (SF.ITEMS[HS.VENDOR.CONTRACT]) out.push({ itemDef: HS.VENDOR.CONTRACT, price: HS.VENDOR.PRICE, stack: false });   // UOR-4a: a vendor's contract of hire
  return out;
}
export const isDeedBuy = (post: Post, id: unknown) => post.role === ARCHITECT && (!!HS.planOfDeed(id) || id === HS.VENDOR.CONTRACT);   // UOR-4a: the vendor contract too (a 'housing' sink)
export function buyDeed(SF: any, ch: any, post: Post, id: string, n: number): Result {
  if (post.kind !== 'shop' || post.role !== ARCHITECT) return { ok: false, reason: 'That is not for sale here.' };
  const contract = id === HS.VENDOR.CONTRACT && !!SF.ITEMS[id];   // UOR-4a
  const pid = HS.planOfDeed(id), plan = pid ? HS.plan(pid) : contract ? { n: 'Vendor contract', price: HS.VENDOR.PRICE, later: false } : null;
  if (!plan || plan.later || !SF.ITEMS[id]) return { ok: false, reason: 'That is not for sale here.' };
  if (n !== 1) return { ok: false, reason: 'Buy that one at a time.' };
  const price = plan.price; if (!Number.isSafeInteger(price) || price <= 0) return { ok: false, reason: 'That is not for sale here.' };
  /* owner call 2026-12-13 (playtest): the price comes from the backpack, then the bank, as the lock change does; 30,000 gold carried
     in coin is 30 kg. counter() journals the pack and bank parts (detail { pack, bank }) */
  const inPack = SF.count(ch.pack, 'gold'), inBank = ch.bank ? SF.count(ch.bank, 'gold') : 0;
  if (inPack + inBank < price) return { ok: false, reason: 'Not enough gold. A ' + plan.n.toLowerCase() + ' costs ' + price.toLocaleString('en-GB') + ' gold, from your backpack, then your bank.' };
  const it = SF.newItem(id, 1, null), fp = Math.min(inPack, price);
  /* QA v0.311 P2: the carrying check is on the backpack as it will be, after the coins paid from it are gone (79,000 carried at STR 45
     is 197.5 of 197.5 wt; paying 30,000 of it leaves room for the deed). Checked before anything changes, so a refusal moves nothing */
  const room = SF.EQ.capFor(ch).kg - (SF.containerKg(ch.pack) - fp * SF.ITEMS.gold.kg);
  if (SF.itemKg(it) > room + 1e-9) return { ok: false, reason: 'Too heavy to carry.' };
  const r = SF.addItem(ch.pack, it); if (!r.ok) return { ok: false, reason: cap1(r) };
  if (fp && !SF.removeQty(ch.pack, 'gold', fp)) { SF.removeQty(ch.pack, id, 1); return { ok: false, reason: 'Not enough gold.' }; }   // cannot happen after the count; never a deed unpaid
  if (price - fp && !SF.removeQty(ch.bank, 'gold', price - fp)) { if (fp) SF.addItem(ch.pack, SF.newItem('gold', fp, null)); SF.removeQty(ch.pack, id, 1); return { ok: false, reason: 'Not enough gold.' }; }
  return { ok: true, gold: -price, note: contract ? 'Use the contract inside your house, where the vendor should stand.' : 'Choose your land well: use the deed where the house should stand.' };
}
/* QA v0.311 P2: how much of a deed's buy-back fits in the backpack (the rest goes to the bank; src/housing-offline.js hoSell the same) */
export function deedPayPack(SF: any, ch: any, gold: number): number {
  const room = SF.EQ.capFor(ch).kg - SF.containerKg(ch.pack), each = SF.ITEMS.gold.kg;
  return each > 0 ? Math.max(0, Math.min(gold, Math.floor((room + 1e-9) / each))) : gold;
}
/* sell qty of one backpack item to any shop (game.js ACT.sell) */
/* D-03 (docs/server/SHOP_PURSES.md): with a purse, the keeper pays out of it: as many as it covers, none when it covers not one */
/* MP-04-01: with the living market, at the market's curve for a good this keeper sells, which then goes on its shelf */
export function sell(SF: any, eco: EconomyData, ch: any, post: Post, it: any, qty?: number, purse?: Purse, market?: Market | null): Result {
  if (post.kind !== 'shop') return { ok: false, reason: 'This keeper buys nothing.' };
  if (!it || !ch.pack.items.includes(it)) return { ok: false, reason: 'That item is not in your backpack.' };
  if (it.starter) return { ok: false, reason: 'Merchants do not buy back starter gear.' };
  const back = deedBack(SF, post, it);   // MP-08h-06: the architect's buy-back of a deed, outside the purse and the market
  if (back !== null) {
    if (qty !== undefined && qty !== 1) return { ok: false, reason: 'Deeds are sold one at a time.' };
    const heavy = SF.EQ.payRefused(ch, it, 1, back); if (heavy) return { ok: false, reason: heavy };   // QA 12-17 F3 ('refuse' policy only)
    ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
    const paid = SF.EQ.payGold(ch, back);   // never past the carrying limit: the overflow goes to the bank (SF.PAYOUT_OVERFLOW)
    return { ok: true, gold: back, note: payNote(SF, paid, 'The architect buys the deed back for ' + back.toLocaleString('en-GB') + ' gold.') };
  }
  /* a trade good in a town that wants it: unit by unit at the town's demand, out of the purse, and the town wants the next one less */
  if (market && market.want(post, it.id) > 0 && SF.ITEMS[it.id] && SF.ITEMS[it.id].trade) {
    const n = qty === undefined ? 1 : qty; if (!SF.validQty(n) || n > it.qty) return { ok: false, reason: 'You do not have that many.' };
    const q = market.cargoQuote(post, it.id, n, purse ? purse.g : undefined); if (q.qty < 1) return { ok: false, reason: SHORT_PURSE };
    const heavy = SF.EQ.payRefused(ch, it, q.qty, q.gold); if (heavy) return { ok: false, reason: heavy };   // QA 12-17 F3: before anything moves
    if (purse) purse.g = Math.max(0, purse.g - q.gold);
    market.cargoSold(post, it.id, q.qty);
    it.qty -= q.qty; if (it.qty <= 0) ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
    const note = payNote(SF, SF.EQ.payGold(ch, q.gold), q.qty < n ? PART_PURSE : undefined);
    return note ? { ok: true, gold: q.gold, note } : { ok: true, gold: q.gold };
  }
  const each = sellPrice(SF, eco, it, market && it.id !== 'gold' ? market.sellMul(post, it.id) : 1, market && it.id !== 'gold' ? market.townMul(post, it.id) : 1); if (each === null) return { ok: false, reason: 'Merchants will not buy that.' };
  let n = qty === undefined ? 1 : qty; if (!SF.validQty(n) || n > it.qty) return { ok: false, reason: 'You do not have that many.' };
  if (SF.lotGold(it, n, each) < 1) return { ok: false, reason: SF.lotLine(it) };   // GP-01: a good under a coin each is paid by the lot (src/pricing.js)
  let note: string | undefined;
  if (purse) { const afford = SF.lotFor(it, n, each, Math.max(0, purse.g)); if (afford < 1 || SF.lotGold(it, afford, each) < 1) return { ok: false, reason: SHORT_PURSE };
    if (afford < n) { n = afford; note = PART_PURSE; } }
  const g = SF.lotGold(it, n, each), heavy = SF.EQ.payRefused(ch, it, n, g); if (heavy) return { ok: false, reason: heavy };   // QA 12-17 F3: before anything moves
  if (purse) purse.g = Math.max(0, purse.g - g);
  if (market) market.sold(post, it.id, n);
  it.qty -= n; if (it.qty <= 0) ch.pack.items.splice(ch.pack.items.indexOf(it), 1); ch.pack.ver++;
  note = payNote(SF, SF.EQ.payGold(ch, g), note);   // QA launch 2026-12-17 finding 3: coins past the carrying limit go into the bank (SF.PAYOUT_OVERFLOW)
  return note ? { ok: true, gold: g, note } : { ok: true, gold: g };
}
/* a sale's line: the purse's word, then where the coins went when some went to the bank */
function payNote(SF: any, paid: { pack: number; bank: number }, note?: string): string | undefined {
  const b = SF.EQ.payNote(paid); return b ? (note ? note + ' ' : '') + b : note;
}
/* the bank (game.js ACT.dep / depgold / depeq / wd) */
export function deposit(SF: any, ch: any, it: any): Result {
  if (!it || !ch.pack.items.includes(it)) return { ok: false, reason: 'That item is not in your backpack.' };
  { const no = SF.keepRefusal(it); if (no) return { ok: false, reason: no }; }   // QA356-05: the royal letter was banked and asked for again
  const q = it.qty, r = SF.transfer(ch.pack, ch.bank, it.uid, q); return r.ok ? { ok: true, ...(it.id === 'gold' ? { coins: q } : {}) } : { ok: false, reason: cap1(r) };
}
export function depositGold(SF: any, ch: any): Result {
  let g = 0, n = 0; for (const it of ch.pack.items.filter((i: any) => i.id === 'gold')) { const q = it.qty; if (SF.transfer(ch.pack, ch.bank, it.uid, it.qty).ok) { g += q; n++; } }
  return n ? { ok: true, gold: g, coins: g } : { ok: false, reason: 'You carry no gold.' };
}
export function depositWorn(SF: any, ch: any, slot: string): Result {
  if (!Object.hasOwn(SF.EQ.SLOT, slot)) return { ok: false, reason: 'No such slot.' };
  if (!ch.equip[slot]) return { ok: false, reason: 'Nothing is worn there.' };
  { const no = SF.keepRefusal(ch.equip[slot]); if (no) return { ok: false, reason: no }; }
  const r = SF.EQ.unequipItem(ch, { slot }); if (!r.ok) return { ok: false, reason: cap1(r) };
  const t = SF.transfer(ch.pack, ch.bank, r.uid); return t.ok ? { ok: true } : { ok: false, reason: cap1(t) };
}
/* UOR-1a, bank notes (game.js ACT.notewrite / notecash; rules SF.writeNote / SF.cashNote): a note for amount out of the bank into
   the backpack, within the carrying limits; a note in the backpack or the bank cashed into the bank */
export function writeNote(SF: any, ch: any, amount: number): Result {
  const r = SF.writeNote(ch.bank, ch.pack, amount, SF.EQ.capFor(ch)); return r.ok ? { ok: true, gold: -r.gold } : { ok: false, reason: r.reason };
}
export function cashNote(SF: any, ch: any, it: any): Result {
  const from = it && ch.pack.items.includes(it) ? ch.pack : it && ch.bank.items.includes(it) ? ch.bank : null;
  if (!from) return { ok: false, reason: 'That note is not with you.' };
  const r = SF.cashNote(from, it, ch.bank); return r.ok ? { ok: true, gold: r.gold } : { ok: false, reason: r.reason };
}
/* qty (#492): part of a stack. SF.transfer checks it (a whole number from 1 to the stack, only for stacking goods) before anything
   changes and does the split and the move in one step: the remainder keeps its id, the part is a new stack that is stamped one */
export function withdraw(SF: any, ch: any, it: any, qty?: number): Result {
  if (!it || !ch.bank.items.includes(it)) return { ok: false, reason: 'That item is not in your bank.' };
  const r = SF.transfer(ch.bank, ch.pack, it.uid, qty === undefined ? it.qty : qty, { cap: SF.EQ.capFor(ch) }); return r.ok ? { ok: true } : { ok: false, reason: cap1(r) };
}
